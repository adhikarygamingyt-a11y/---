export type GmailLabelFilter = 'INBOX' | 'SENT' | 'STARRED' | 'DRAFT' | 'TRASH';

export interface GmailProfileInfo {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  snippet: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  internalDateMs: number;
  isUnread: boolean;
  isStarred: boolean;
}

export interface GmailMessageDetail extends GmailMessageSummary {
  bodyText: string;
  messageIdHeader?: string;
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Google session expired. Please sign in with Google again.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

function decodeBase64UrlUtf8(data?: string): string {
  if (!data) return '';
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function stripHtmlToPlainText(html: string): string {
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(html, 'text/html');
    return (parsed.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

interface RawGmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart & { headers?: GmailHeader[] };
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  return headers.find((h) => h.name?.toLowerCase() === target)?.value || '';
}

function extractBodyText(payload?: GmailMessagePart): string {
  if (!payload) return '';

  const findPart = (part: GmailMessagePart, mime: string): string | null => {
    if (part.mimeType?.toLowerCase() === mime && part.body?.data) {
      return decodeBase64UrlUtf8(part.body.data);
    }
    if (part.parts) {
      for (const child of part.parts) {
        const found = findPart(child, mime);
        if (found) return found;
      }
    }
    return null;
  };

  const plain = findPart(payload, 'text/plain');
  if (plain) return plain.trim();

  const html = findPart(payload, 'text/html');
  if (html) return stripHtmlToPlainText(html);

  if (payload.body?.data) {
    const decoded = decodeBase64UrlUtf8(payload.body.data);
    if (payload.mimeType?.toLowerCase().includes('html')) {
      return stripHtmlToPlainText(decoded);
    }
    return decoded.trim();
  }
  return '';
}

function toSummary(raw: RawGmailMessage): GmailMessageSummary {
  const headers = raw.payload?.headers;
  const labelIds = raw.labelIds || [];
  return {
    id: raw.id,
    threadId: raw.threadId,
    labelIds,
    snippet: raw.snippet || '',
    subject: getHeader(headers, 'Subject') || '(No subject)',
    from: getHeader(headers, 'From') || 'Unknown sender',
    to: getHeader(headers, 'To') || '',
    date: getHeader(headers, 'Date') || '',
    internalDateMs: Number(raw.internalDate) || Date.now(),
    isUnread: labelIds.includes('UNREAD'),
    isStarred: labelIds.includes('STARRED'),
  };
}

async function gmailFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 401) {
    throw new GmailAuthExpiredError();
  }
  if (res.status === 204) {
    return undefined as T;
  }

  const json = (await res.json().catch(() => null)) as
    | (T & { error?: { message?: string; status?: string } })
    | null;

  if (!res.ok) {
    const msg =
      json?.error?.message || `Gmail request failed (${res.status})`;
    if (res.status === 403 && msg.toLowerCase().includes('insufficient')) {
      throw new GmailAuthExpiredError(
        'Gmail permissions are missing. Please reconnect your Google account and grant Gmail access.'
      );
    }
    throw new Error(msg);
  }

  return json as T;
}

export async function fetchGmailProfile(accessToken: string): Promise<GmailProfileInfo> {
  const data = await gmailFetch<{
    emailAddress?: string;
    messagesTotal?: number;
    threadsTotal?: number;
  }>(accessToken, '/profile');

  return {
    emailAddress: data.emailAddress || '',
    messagesTotal: Number(data.messagesTotal) || 0,
    threadsTotal: Number(data.threadsTotal) || 0,
  };
}

export async function listGmailMessages(
  accessToken: string,
  options: {
    labelId?: GmailLabelFilter;
    query?: string;
    maxResults?: number;
  } = {}
): Promise<GmailMessageSummary[]> {
  const params = new URLSearchParams();
  params.set('maxResults', String(Math.min(20, Math.max(1, options.maxResults || 15))));
  if (options.labelId && !options.query?.trim()) {
    params.set('labelIds', options.labelId);
  }
  if (options.query?.trim()) {
    params.set('q', options.query.trim());
  }

  const listData = await gmailFetch<{ messages?: { id: string; threadId: string }[] }>(
    accessToken,
    `/messages?${params.toString()}`
  );
  const refs = listData.messages || [];
  if (refs.length === 0) return [];

  const summaries = await Promise.all(
    refs.map((ref) =>
      gmailFetch<RawGmailMessage>(
        accessToken,
        `/messages/${encodeURIComponent(
          ref.id
        )}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`
      ).then(toSummary)
    )
  );
  return summaries;
}

export async function getGmailMessageDetail(
  accessToken: string,
  messageId: string
): Promise<GmailMessageDetail> {
  const raw = await gmailFetch<RawGmailMessage>(
    accessToken,
    `/messages/${encodeURIComponent(messageId)}?format=full`
  );
  const summary = toSummary(raw);
  const bodyText = extractBodyText(raw.payload) || summary.snippet || '(Empty message)';
  const messageIdHeader = getHeader(raw.payload?.headers, 'Message-ID');
  return {
    ...summary,
    bodyText,
    messageIdHeader: messageIdHeader || undefined,
  };
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function buildRawMimeEmail(input: {
  to: string;
  subject: string;
  body: string;
  inReplyTo?: string;
}): string {
  const cleanTo = sanitizeHeaderValue(input.to);
  const cleanSubject = sanitizeHeaderValue(input.subject);
  if (!cleanTo || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(extractEmailAddress(cleanTo))) {
    throw new Error('Enter a valid recipient email address');
  }
  if (!cleanSubject) {
    throw new Error('Email subject is required');
  }

  const lines = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
  ];
  if (input.inReplyTo) {
    const cleanReply = sanitizeHeaderValue(input.inReplyTo);
    if (cleanReply) {
      lines.push(`In-Reply-To: ${cleanReply}`);
      lines.push(`References: ${cleanReply}`);
    }
  }
  lines.push('', input.body);
  return encodeBase64UrlUtf8(lines.join('\r\n'));
}

export function extractEmailAddress(rawAddress: string): string {
  const match = rawAddress.match(/<([^>]+)>/);
  return (match ? match[1] : rawAddress).trim();
}

export async function sendGmailMessage(
  accessToken: string,
  input: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
    inReplyTo?: string;
  }
): Promise<{ id: string; threadId: string }> {
  const raw = buildRawMimeEmail(input);
  return gmailFetch<{ id: string; threadId: string }>(accessToken, '/messages/send', {
    method: 'POST',
    body: JSON.stringify({
      raw,
      ...(input.threadId ? { threadId: input.threadId } : {}),
    }),
  });
}

export async function createGmailDraft(
  accessToken: string,
  input: {
    to: string;
    subject: string;
    body: string;
    threadId?: string;
  }
): Promise<{ id: string }> {
  const raw = buildRawMimeEmail(input);
  return gmailFetch<{ id: string }>(accessToken, '/drafts', {
    method: 'POST',
    body: JSON.stringify({
      message: {
        raw,
        ...(input.threadId ? { threadId: input.threadId } : {}),
      },
    }),
  });
}

export async function modifyGmailMessageLabels(
  accessToken: string,
  messageId: string,
  changes: { addLabelIds?: string[]; removeLabelIds?: string[] }
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/modify`, {
    method: 'POST',
    body: JSON.stringify({
      addLabelIds: changes.addLabelIds || [],
      removeLabelIds: changes.removeLabelIds || [],
    }),
  });
}

export async function trashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/trash`, {
    method: 'POST',
  });
}

export async function untrashGmailMessage(accessToken: string, messageId: string): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}/untrash`, {
    method: 'POST',
  });
}

export async function deleteGmailMessagePermanently(
  accessToken: string,
  messageId: string
): Promise<void> {
  await gmailFetch(accessToken, `/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}
