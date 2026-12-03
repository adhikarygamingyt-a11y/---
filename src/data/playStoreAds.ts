export interface PlayStoreAd {
  id: string;
  appName: string;
  developer: string;
  category: string;
  rating: string;
  downloads: string;
  tagline: string;
  playUrl: string;
  accentFrom: string;
  accentTo: string;
  badgeText: string;
  logoUrl: string;
}

function toSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function buildFallbackAdvertiserLogo(ad: {
  appName: string;
  badgeText?: string;
  accentFrom?: string;
  accentTo?: string;
}): string {
  const from = ad.accentFrom || '#10b981';
  const to = ad.accentTo || '#0284c7';
  const initials = (ad.badgeText || ad.appName.slice(0, 3) || 'AD')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 4)
    .toUpperCase();

  return toSvgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${from}"/>
          <stop offset="100%" stop-color="${to}"/>
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="26" fill="url(#bg)"/>
      <circle cx="60" cy="46" r="22" fill="rgba(255,255,255,0.16)"/>
      <path d="M51 37l22 9-22 9V37z" fill="#ffffff"/>
      <text x="60" y="96" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="22" fill="#ffffff" letter-spacing="1">${initials}</text>
    </svg>
  `.trim());
}

const FFMAX_LOGO = toSvgDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="ffg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ff6b00"/>
        <stop offset="100%" stop-color="#b91c1c"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="26" fill="url(#ffg)"/>
    <path d="M62 18c8 16-2 25 8 36 7 8 14 14 10 29-3 12-14 21-24 21-15 0-24-13-22-27 2-14 12-22 14-35 2-9 5-16 14-24z" fill="#fde047"/>
    <path d="M59 45c4 10-1 17 5 24 5 5 8 10 5 18-3 7-9 11-15 10-8-1-12-8-10-17 2-9 9-14 10-23 1-5 2-8 5-12z" fill="#ffffff"/>
    <rect x="20" y="88" width="80" height="20" rx="6" fill="rgba(15,23,42,0.82)"/>
    <text x="60" y="102" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="12" fill="#fde047" letter-spacing="1.2">FF MAX</text>
  </svg>
`.trim());

const BGMI_LOGO = toSvgDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="bgmi" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#78350f"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="26" fill="url(#bgmi)"/>
    <path d="M32 58c0-18 12-32 28-32s28 14 28 32v14H32V58z" fill="#0f172a"/>
    <rect x="36" y="49" width="48" height="13" rx="4" fill="#38bdf8"/>
    <rect x="22" y="84" width="76" height="22" rx="6" fill="#0f172a"/>
    <text x="60" y="99" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="14" fill="#fbbf24" letter-spacing="1.5">BGMI</text>
  </svg>
`.trim());

const CODM_LOGO = toSvgDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="codm" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0284c7"/>
        <stop offset="100%" stop-color="#1e1b4b"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="26" fill="url(#codm)"/>
    <circle cx="60" cy="52" r="24" fill="none" stroke="#38bdf8" stroke-width="5"/>
    <path d="M60 22v14M60 68v14M30 52h14M76 52h14" stroke="#e0f2fe" stroke-width="5" stroke-linecap="round"/>
    <circle cx="60" cy="52" r="7" fill="#fbbf24"/>
    <rect x="20" y="86" width="80" height="20" rx="6" fill="rgba(2,6,23,0.85)"/>
    <text x="60" y="100" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="13" fill="#ffffff" letter-spacing="1.4">CODM</text>
  </svg>
`.trim());

const BRAWLSTARS_LOGO = toSvgDataUri(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="bs" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#9333ea"/>
        <stop offset="100%" stop-color="#312e81"/>
      </linearGradient>
    </defs>
    <rect width="120" height="120" rx="26" fill="url(#bs)"/>
    <polygon points="60,18 71,41 96,44 77,61 82,86 60,74 38,86 43,61 24,44 49,41" fill="#facc15" stroke="#0f172a" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="52" cy="53" r="4" fill="#0f172a"/>
    <circle cx="68" cy="53" r="4" fill="#0f172a"/>
    <path d="M51 64h18" stroke="#0f172a" stroke-width="4" stroke-linecap="round"/>
    <rect x="24" y="90" width="72" height="18" rx="6" fill="rgba(15,23,42,0.85)"/>
    <text x="60" y="103" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="12" fill="#fde047" letter-spacing="1.2">BRAWL</text>
  </svg>
`.trim());

export const DEFAULT_PLAY_STORE_ADS: PlayStoreAd[] = [
  {
    id: 'ffmax',
    appName: 'Free Fire MAX',
    developer: 'GARENA INTERNATIONAL I',
    category: 'Action · Battle Royale',
    rating: '4.3',
    downloads: '500M+',
    tagline: 'Ultra HD Battle Royale designed exclusively for intense 50-player survivor battles.',
    playUrl: 'https://play.google.com/store/apps/details?id=com.dts.freefiremax',
    accentFrom: '#f97316',
    accentTo: '#dc2626',
    badgeText: 'FFM',
    logoUrl: FFMAX_LOGO,
  },
  {
    id: 'bgmi',
    appName: 'BATTLEGROUNDS MOBILE INDIA',
    developer: 'KRAFTON, Inc.',
    category: 'Action · Tactical Shooter',
    rating: '4.2',
    downloads: '100M+',
    tagline: 'Drop into Erangel, gear up fast, and claim victory in squad esports showdowns.',
    playUrl: 'https://play.google.com/store/apps/details?id=com.pubg.imobile',
    accentFrom: '#eab308',
    accentTo: '#b45309',
    badgeText: 'BGMI',
    logoUrl: BGMI_LOGO,
  },
  {
    id: 'codm',
    appName: 'Call of Duty®: Mobile',
    developer: 'Activision Publishing, Inc.',
    category: 'Action · FPS Multiplayer',
    rating: '4.4',
    downloads: '100M+',
    tagline: 'Console-quality HD multiplayer & 100-player Battle Royale on mobile.',
    playUrl: 'https://play.google.com/store/apps/details?id=com.activision.callofduty.shooter',
    accentFrom: '#0ea5e9',
    accentTo: '#1d4ed8',
    badgeText: 'CODM',
    logoUrl: CODM_LOGO,
  },
  {
    id: 'brawlstars',
    appName: 'Brawl Stars',
    developer: 'Supercell',
    category: 'Action · 3v3 Arena',
    rating: '4.5',
    downloads: '500M+',
    tagline: 'Fast-paced 3v3 multiplayer & battle royale arenas with instant matchmaking.',
    playUrl: 'https://play.google.com/store/apps/details?id=com.supercell.brawlstars',
    accentFrom: '#8b5cf6',
    accentTo: '#4f46e5',
    badgeText: 'BS',
    logoUrl: BRAWLSTARS_LOGO,
  },
];
