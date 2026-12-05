import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  FileEdit,
  Inbox,
  Mail,
  MailOpen,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  setGmailAccessToken,
  signInWithGoogleForGmail,
  subscribeGmailAccessToken,
} from '../firebase';
import { formatAuthError } from '../services/agBattleService';
import {
  createGmailDraft,
  deleteGmailMessagePermanently,
  extractEmailAddress,
  fetchGmailProfile,
  getGmailMessageDetail,
  GmailAuthExpiredError,
  GmailLabelFilter,
  GmailMessageDetail,
  GmailMessageSummary,
  GmailProfileInfo,
  listGmailMessages,
  modifyGmailMessageLabels,
  sendGmailMessage,
  trashGmailMessage,
  untrashGmailMessage,
} from '../services/gmailService';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GmailWorkspacePanelProps {
  title?: string;
  subtitle?: string;
  defaultToEmail?: string;
  defaultSubject?: string;
  mode?: 'player' | 'admin';
  onBack?: () => void;
  showToast: (msg: string) => void;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  execute: () => Promise<void>;
}

const LABELS: { id: GmailLabelFilter; label: string }[] = [
  { id: 'INBOX', label: 'Inbox' },
  { id: 'SENT', label: 'Sent' },
  { id: 'STARRED', label: 'Starred' },
  { id: 'DRAFT', label: 'Drafts' },
  { id: 'TRASH', label: 'Trash' },
];

export function GmailWorkspacePanel({
  title = 'Gmail Inbox & Support Mail',
  subtitle = 'Read, compose, and reply to emails using your Google account',
  defaultToEmail = '',
  defaultSubject = '',
  mode = 'player',
  onBack,
  showToast,
}: GmailWorkspacePanelProps) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [gmailProfile, setGmailProfile] = useState<GmailProfileInfo | null>(null);
  const [activeLabel, setActiveLabel] = useState<GmailLabelFilter>('INBOX');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<GmailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Compose state
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState(defaultToEmail);
  const [composeSubject, setComposeSubject] = useState(defaultSubject);
  const [composeBody, setComposeBody] = useState('');
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);
  const [composeInReplyTo, setComposeInReplyTo] = useState<string | undefined>(undefined);

  // Mandatory confirmation dialog state for mutating/destructive operations
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    return subscribeGmailAccessToken((token) => {
      setAccessToken(token);
      if (!token) {
        setGmailProfile(null);
        setMessages([]);
        setSelectedId(null);
        setSelectedDetail(null);
      }
    });
  }, []);

  useEffect(() => {
    if (defaultToEmail) setComposeTo(defaultToEmail);
  }, [defaultToEmail]);

  const handleAuthExpired = useCallback(
    (err: unknown) => {
      if (err instanceof GmailAuthExpiredError) {
        setGmailAccessToken(null);
        setErrorMsg(err.message);
        showToast(err.message);
        return true;
      }
      return false;
    },
    [showToast]
  );

  const loadMailbox = useCallback(
    async (token: string, label: GmailLabelFilter, queryText: string) => {
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const [profileData, listData] = await Promise.all([
          fetchGmailProfile(token),
          listGmailMessages(token, { labelId: label, query: queryText, maxResults: 15 }),
        ]);
        setGmailProfile(profileData);
        setMessages(listData);
      } catch (err) {
        if (!handleAuthExpired(err)) {
          const msg = err instanceof Error ? err.message : 'Could not load Gmail messages';
          setErrorMsg(msg);
        }
      } finally {
        setLoadingList(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    if (!accessToken) return;
    void loadMailbox(accessToken, activeLabel, appliedQuery);
  }, [accessToken, activeLabel, appliedQuery, loadMailbox]);

  const handleConnectGoogle = async () => {
    setConnecting(true);
    setErrorMsg(null);
    try {
      const res = await signInWithGoogleForGmail();
      if (!res.accessToken) {
        const msg = 'Google sign-in completed, but Gmail permission token was not granted. Please try again and allow Gmail access.';
        setErrorMsg(msg);
        showToast(msg);
      } else {
        showToast(`Connected Gmail (${res.user.email || 'Google Account'})`);
      }
    } catch (err) {
      const msg = formatAuthError(err);
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleSelectMessage = async (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setSelectedId(msg.id);
    setLoadingDetail(true);
    try {
      const detail = await getGmailMessageDetail(accessToken, msg.id);
      setSelectedDetail(detail);
    } catch (err) {
      if (!handleAuthExpired(err)) {
        showToast(err instanceof Error ? err.message : 'Could not open message');
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const openComposeNew = (prefill?: { to?: string; subject?: string; body?: string }) => {
    setComposeTo(prefill?.to ?? defaultToEmail);
    setComposeSubject(prefill?.subject ?? defaultSubject);
    setComposeBody(prefill?.body ?? '');
    setComposeThreadId(undefined);
    setComposeInReplyTo(undefined);
    setComposeOpen(true);
  };

  const openReply = (msg: GmailMessageDetail) => {
    const replyTarget = extractEmailAddress(msg.from);
    const subj = /^re:/i.test(msg.subject) ? msg.subject : `Re: ${msg.subject}`;
    setComposeTo(replyTarget);
    setComposeSubject(subj);
    setComposeBody('');
    setComposeThreadId(msg.threadId);
    setComposeInReplyTo(msg.messageIdHeader);
    setComposeOpen(true);
  };

  const runConfirmed = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.execute();
      setPendingConfirm(null);
    } catch (err) {
      if (!handleAuthExpired(err)) {
        showToast(err instanceof Error ? err.message : 'Gmail action failed');
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestSendEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const recipient = composeTo.trim();
    const subject = composeSubject.trim();
    if (!recipient || !subject) {
      return showToast('Enter a recipient email and subject');
    }
    setPendingConfirm({
      title: 'Send Email via Gmail?',
      description: `Send email to "${recipient}" with subject "${subject}" from your Google account?`,
      confirmLabel: 'Confirm & Send',
      execute: async () => {
        await sendGmailMessage(accessToken, {
          to: recipient,
          subject,
          body: composeBody,
          threadId: composeThreadId,
          inReplyTo: composeInReplyTo,
        });
        setComposeOpen(false);
        setComposeBody('');
        showToast(`Email sent to ${recipient}`);
        await loadMailbox(accessToken, activeLabel, appliedQuery);
      },
    });
  };

  const requestSaveDraft = () => {
    if (!accessToken) return;
    const recipient = composeTo.trim();
    const subject = composeSubject.trim();
    if (!recipient || !subject) {
      return showToast('Enter a recipient email and subject to save a draft');
    }
    setPendingConfirm({
      title: 'Save Gmail Draft?',
      description: `Save a draft addressed to "${recipient}" with subject "${subject}" in your Gmail Drafts?`,
      confirmLabel: 'Save Draft',
      execute: async () => {
        await createGmailDraft(accessToken, {
          to: recipient,
          subject,
          body: composeBody,
          threadId: composeThreadId,
        });
        setComposeOpen(false);
        showToast('Draft saved to Gmail');
        if (activeLabel === 'DRAFT') {
          await loadMailbox(accessToken, activeLabel, appliedQuery);
        }
      },
    });
  };

  const requestToggleRead = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    const markRead = msg.isUnread;
    setPendingConfirm({
      title: markRead ? 'Mark Email as Read?' : 'Mark Email as Unread?',
      description: `Update "${msg.subject}" to ${markRead ? 'read' : 'unread'} in your Gmail account?`,
      confirmLabel: markRead ? 'Mark as Read' : 'Mark as Unread',
      execute: async () => {
        await modifyGmailMessageLabels(accessToken, msg.id, {
          addLabelIds: markRead ? [] : ['UNREAD'],
          removeLabelIds: markRead ? ['UNREAD'] : [],
        });
        showToast(markRead ? 'Marked as read' : 'Marked as unread');
        await loadMailbox(accessToken, activeLabel, appliedQuery);
        if (selectedId === msg.id) {
          const refreshed = await getGmailMessageDetail(accessToken, msg.id);
          setSelectedDetail(refreshed);
        }
      },
    });
  };

  const requestToggleStar = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    const addStar = !msg.isStarred;
    setPendingConfirm({
      title: addStar ? 'Star Email?' : 'Remove Star?',
      description: `${addStar ? 'Add star to' : 'Remove star from'} "${msg.subject}" in Gmail?`,
      confirmLabel: addStar ? 'Add Star' : 'Remove Star',
      execute: async () => {
        await modifyGmailMessageLabels(accessToken, msg.id, {
          addLabelIds: addStar ? ['STARRED'] : [],
          removeLabelIds: addStar ? [] : ['STARRED'],
        });
        showToast(addStar ? 'Email starred' : 'Star removed');
        await loadMailbox(accessToken, activeLabel, appliedQuery);
        if (selectedId === msg.id) {
          const refreshed = await getGmailMessageDetail(accessToken, msg.id);
          setSelectedDetail(refreshed);
        }
      },
    });
  };

  const requestArchive = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setPendingConfirm({
      title: 'Archive Email?',
      description: `Archive "${msg.subject}" and remove it from your Gmail Inbox?`,
      confirmLabel: 'Confirm Archive',
      execute: async () => {
        await modifyGmailMessageLabels(accessToken, msg.id, {
          removeLabelIds: ['INBOX'],
        });
        showToast('Email archived');
        if (selectedId === msg.id) {
          setSelectedId(null);
          setSelectedDetail(null);
        }
        await loadMailbox(accessToken, activeLabel, appliedQuery);
      },
    });
  };

  const requestTrash = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setPendingConfirm({
      title: 'Move Email to Trash?',
      description: `Move "${msg.subject}" from ${msg.from} to Gmail Trash?`,
      confirmLabel: 'Move to Trash',
      danger: true,
      execute: async () => {
        await trashGmailMessage(accessToken, msg.id);
        showToast('Moved to Trash');
        if (selectedId === msg.id) {
          setSelectedId(null);
          setSelectedDetail(null);
        }
        await loadMailbox(accessToken, activeLabel, appliedQuery);
      },
    });
  };

  const requestUntrash = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setPendingConfirm({
      title: 'Restore Email from Trash?',
      description: `Restore "${msg.subject}" back out of Gmail Trash?`,
      confirmLabel: 'Restore Email',
      execute: async () => {
        await untrashGmailMessage(accessToken, msg.id);
        showToast('Email restored');
        if (selectedId === msg.id) {
          setSelectedId(null);
          setSelectedDetail(null);
        }
        await loadMailbox(accessToken, activeLabel, appliedQuery);
      },
    });
  };

  const requestDeleteForever = (msg: GmailMessageSummary) => {
    if (!accessToken) return;
    setPendingConfirm({
      title: 'Permanently Delete Email?',
      description: `Permanently delete "${msg.subject}" from Gmail? This action cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      danger: true,
      execute: async () => {
        await deleteGmailMessagePermanently(accessToken, msg.id);
        showToast('Email permanently deleted');
        if (selectedId === msg.id) {
          setSelectedId(null);
          setSelectedDetail(null);
        }
        await loadMailbox(accessToken, activeLabel, appliedQuery);
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="rounded-2xl border border-[#1d315c] bg-[#0b1530] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-full bg-[#131e3d] border border-[#223564] flex items-center justify-center text-white shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          ) : null}
          <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-400/30 text-red-400 flex items-center justify-center shrink-0">
            <Mail className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-white truncate">{title}</h2>
            <p className="text-xs text-[#94a3b8] truncate">
              {gmailProfile?.emailAddress ? `Connected: ${gmailProfile.emailAddress}` : subtitle}
            </p>
          </div>
        </div>

        {accessToken ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openComposeNew()}
              className="h-9 px-3.5 rounded-xl bg-[#1ea1ff] hover:bg-[#0d82f0] text-xs font-extrabold text-white inline-flex items-center gap-1.5"
            >
              <FileEdit className="w-3.5 h-3.5" />
              <span>Compose</span>
            </button>
            <button
              type="button"
              disabled={loadingList}
              onClick={() => void loadMailbox(accessToken, activeLabel, appliedQuery)}
              className="h-9 px-3 rounded-xl border border-[#243966] bg-[#101c3b] hover:bg-[#172852] text-xs font-bold text-slate-200 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              disabled={connecting}
              onClick={() => void handleConnectGoogle()}
              className="h-9 px-3 rounded-xl border border-[#243966] bg-[#101c3b] hover:bg-[#172852] text-xs font-bold text-sky-300"
            >
              Switch Account
            </button>
          </div>
        ) : null}
      </div>

      {/* Auth Gate when in-memory token is unavailable */}
      {!accessToken ? (
        <div className="rounded-2xl border border-[#1d315c] bg-[#0b1530] p-6 max-w-md mx-auto text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-[#38bdf8] mx-auto flex items-center justify-center">
            <Inbox className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-extrabold text-white">
              Sign in with Google to Use Gmail
            </h3>
            <p className="text-xs text-[#94a3b8] leading-relaxed">
              Connect your Google account with Gmail permission to view your inbox, read emails, and
              send support or tournament messages directly inside AG BATTLE.
            </p>
          </div>

          {errorMsg ? (
            <div className="rounded-xl border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200 text-left">
              {errorMsg}
            </div>
          ) : null}

          <GoogleSignInButton
            label="Sign in with Google"
            loading={connecting}
            onClick={() => void handleConnectGoogle()}
          />
        </div>
      ) : (
        <>
          {/* Search + Label Filter */}
          <div className="rounded-2xl border border-[#1d315c] bg-[#0b1530] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {LABELS.map((lbl) => (
                <button
                  key={lbl.id}
                  type="button"
                  onClick={() => {
                    setActiveLabel(lbl.id);
                    setAppliedQuery('');
                    setSearchInput('');
                    setSelectedId(null);
                    setSelectedDetail(null);
                  }}
                  className={`h-8 px-3 rounded-lg text-xs font-extrabold transition-colors ${
                    activeLabel === lbl.id && !appliedQuery
                      ? 'bg-[#2563eb] text-white'
                      : 'bg-[#101c3d] text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  {lbl.label}
                </button>
              ))}

              {mode === 'player' && defaultToEmail ? (
                <button
                  type="button"
                  onClick={() =>
                    openComposeNew({
                      to: defaultToEmail,
                      subject: 'AG BATTLE Support Request',
                      body: 'Hello AG BATTLE Support Team,\n\n',
                    })
                  }
                  className="ml-auto h-8 px-3 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-xs font-extrabold text-emerald-300 hover:bg-emerald-600/30"
                >
                  Email AG BATTLE Support
                </button>
              ) : null}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedQuery(searchInput.trim());
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#7d8db0] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search Gmail messages (sender, subject, keyword)..."
                  className="w-full h-10 rounded-xl border border-[#20396e] bg-[#070d1d] pl-9 pr-3 text-xs text-white placeholder-[#7c8eb2] outline-none focus:border-[#1ea1ff]"
                />
              </div>
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] text-xs font-extrabold text-white"
              >
                Search
              </button>
            </form>

            {errorMsg ? (
              <div className="rounded-xl border border-red-800/70 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                {errorMsg}
              </div>
            ) : null}
          </div>

          {/* Messages List + Reader */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-5 rounded-2xl border border-[#1d315c] bg-[#0b1530] p-3 space-y-2 max-h-[540px] overflow-y-auto">
              {loadingList ? (
                <p className="text-xs text-[#94a3b8] text-center py-8">Loading Gmail messages...</p>
              ) : messages.length > 0 ? (
                messages.map((m) => {
                  const selected = selectedId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => void handleSelectMessage(m)}
                      className={`w-full text-left rounded-xl border p-3 transition-colors space-y-1 ${
                        selected
                          ? 'border-[#1ea1ff] bg-[#112046]'
                          : 'border-[#192b54] bg-[#070e22] hover:border-[#2a4585]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs truncate ${
                            m.isUnread ? 'font-black text-white' : 'font-semibold text-[#cbd5e1]'
                          }`}
                        >
                          {m.from}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {m.isUnread ? (
                            <span className="w-2 h-2 rounded-full bg-[#1ea1ff]" title="Unread" />
                          ) : null}
                          {m.isStarred ? (
                            <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          ) : null}
                        </div>
                      </div>
                      <p
                        className={`text-xs truncate ${
                          m.isUnread ? 'font-extrabold text-sky-200' : 'font-bold text-slate-200'
                        }`}
                      >
                        {m.subject}
                      </p>
                      <p className="text-[11px] text-[#7d8db0] line-clamp-2">{m.snippet}</p>
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-[#7d8db0] text-center py-8">
                  No messages found in {appliedQuery ? `"${appliedQuery}"` : activeLabel}.
                </p>
              )}
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#1d315c] bg-[#0b1530] p-4 min-h-[300px]">
              {loadingDetail ? (
                <p className="text-xs text-[#94a3b8] text-center py-12">Loading email content...</p>
              ) : selectedDetail ? (
                <div className="space-y-4">
                  <div className="space-y-1.5 border-b border-[#192b54] pb-3">
                    <h3 className="text-base font-extrabold text-white break-words">
                      {selectedDetail.subject}
                    </h3>
                    <p className="text-xs text-[#cbd5e1] break-all">
                      <span className="text-[#7d8db0]">From:</span> {selectedDetail.from}
                    </p>
                    {selectedDetail.to ? (
                      <p className="text-xs text-[#94a3b8] break-all">
                        <span className="text-[#7d8db0]">To:</span> {selectedDetail.to}
                      </p>
                    ) : null}
                    <p className="text-[11px] font-mono text-[#7d8db0]">{selectedDetail.date}</p>
                  </div>

                  {/* Action Toolbar */}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openReply(selectedDetail)}
                      className="h-8 px-3 rounded-lg bg-[#1ea1ff] hover:bg-[#0d82f0] text-xs font-extrabold text-white inline-flex items-center gap-1.5"
                    >
                      <Reply className="w-3.5 h-3.5" />
                      <span>Reply</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestToggleRead(selectedDetail)}
                      className="h-8 px-3 rounded-lg border border-[#243966] bg-[#101c3b] text-xs font-bold text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <MailOpen className="w-3.5 h-3.5" />
                      <span>{selectedDetail.isUnread ? 'Mark Read' : 'Mark Unread'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestToggleStar(selectedDetail)}
                      className="h-8 px-3 rounded-lg border border-[#243966] bg-[#101c3b] text-xs font-bold text-amber-300 inline-flex items-center gap-1.5"
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>{selectedDetail.isStarred ? 'Unstar' : 'Star'}</span>
                    </button>
                    {selectedDetail.labelIds.includes('INBOX') ? (
                      <button
                        type="button"
                        onClick={() => requestArchive(selectedDetail)}
                        className="h-8 px-3 rounded-lg border border-[#243966] bg-[#101c3b] text-xs font-bold text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                    ) : null}
                    {activeLabel === 'TRASH' || selectedDetail.labelIds.includes('TRASH') ? (
                      <>
                        <button
                          type="button"
                          onClick={() => requestUntrash(selectedDetail)}
                          className="h-8 px-3 rounded-lg border border-emerald-500/40 bg-emerald-950/40 text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteForever(selectedDetail)}
                          className="h-8 px-3 rounded-lg border border-red-500/40 bg-red-950/50 text-xs font-bold text-red-300 inline-flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Forever</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => requestTrash(selectedDetail)}
                        className="h-8 px-3 rounded-lg border border-red-500/40 bg-red-950/40 text-xs font-bold text-red-300 inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Trash</span>
                      </button>
                    )}
                  </div>

                  {/* Safe plain-text body rendering (no raw HTML injection) */}
                  <div className="rounded-xl border border-[#192b54] bg-[#070e22] p-4 text-xs text-[#e2e8f0] whitespace-pre-wrap leading-relaxed max-h-[340px] overflow-y-auto break-words">
                    {selectedDetail.bodyText}
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2 text-[#7d8db0]">
                  <Mail className="w-8 h-8 text-[#38bdf8]/70" />
                  <p className="text-xs font-semibold">Select an email to read or click Compose</p>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Compose / Reply Modal */}
      {composeOpen ? (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setComposeOpen(false);
          }}
        >
          <form
            onSubmit={requestSendEmail}
            className="w-full max-w-lg rounded-2xl border border-[#20396e] bg-[#0b142b] p-5 space-y-3 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {composeThreadId ? 'Reply via Gmail' : 'Compose Gmail Message'}
              </h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#111f42] text-slate-300 flex items-center justify-center"
                aria-label="Close compose"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-[#94a3b8] block mb-1">To</label>
              <input
                type="email"
                value={composeTo}
                onChange={(e) => setComposeTo(e.target.value)}
                placeholder="recipient@gmail.com"
                className="w-full h-10 rounded-xl border border-[#20396e] bg-[#070d1d] px-3 text-xs text-white outline-none focus:border-[#1ea1ff]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#94a3b8] block mb-1">Subject</label>
              <input
                type="text"
                value={composeSubject}
                onChange={(e) => setComposeSubject(e.target.value)}
                placeholder="Subject line"
                className="w-full h-10 rounded-xl border border-[#20396e] bg-[#070d1d] px-3 text-xs text-white outline-none focus:border-[#1ea1ff]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[#94a3b8] block mb-1">Message</label>
              <textarea
                rows={6}
                value={composeBody}
                onChange={(e) => setComposeBody(e.target.value)}
                placeholder="Write your email message..."
                className="w-full rounded-xl border border-[#20396e] bg-[#070d1d] p-3 text-xs text-white outline-none focus:border-[#1ea1ff]"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={requestSaveDraft}
                className="h-10 px-4 rounded-xl border border-[#243966] bg-[#101c3b] text-xs font-bold text-slate-200"
              >
                Save Draft
              </button>
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#1ea1ff] hover:bg-[#0d82f0] text-xs font-extrabold text-white inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Email</span>
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Mandatory Confirmation Dialog for Mutating / Destructive Gmail Operations */}
      {pendingConfirm ? (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (!confirmBusy && e.target === e.currentTarget) setPendingConfirm(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#22396e] bg-[#0b142b] p-5 space-y-3 text-white shadow-2xl">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.danger
                    ? 'bg-red-500/20 text-red-400'
                    : 'bg-sky-500/20 text-[#38bdf8]'
                }`}
              >
                {pendingConfirm.danger ? (
                  <Trash2 className="w-4 h-4" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
              </span>
              <h3 className="text-sm font-extrabold">{pendingConfirm.title}</h3>
            </div>
            <p className="text-xs text-[#cbd5e1] leading-relaxed break-words">
              {pendingConfirm.description}
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="flex-1 h-10 rounded-xl border border-[#243966] bg-[#101c3b] text-xs font-bold text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmed()}
                className={`flex-1 h-10 rounded-xl text-xs font-extrabold text-white ${
                  pendingConfirm.danger
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-[#1ea1ff] hover:bg-[#0d82f0]'
                }`}
              >
                {confirmBusy ? 'Processing...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
