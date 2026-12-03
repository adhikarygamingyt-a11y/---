import { ExternalLink, ShieldCheck, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  buildFallbackAdvertiserLogo,
  DEFAULT_PLAY_STORE_ADS,
  PlayStoreAd,
} from '../data/playStoreAds';
import { PublicSettings } from '../types/ag';

export function resolvePlayStoreAds(pubSet?: PublicSettings): PlayStoreAd[] {
  if (pubSet?.customPlayAdTitle && pubSet?.customPlayAdUrl) {
    const title = pubSet.customPlayAdTitle.trim();
    const customLogo = pubSet.customPlayAdLogoUrl?.trim();
    const fallbackAdvertiserIcon = buildFallbackAdvertiserLogo({
      appName: title,
      badgeText: title.slice(0, 4).toUpperCase(),
      accentFrom: '#10b981',
      accentTo: '#0284c7',
    });

    const custom: PlayStoreAd = {
      id: 'custom_admin_ad',
      appName: title,
      developer: 'Featured Google Play Partner',
      category: 'Featured App · Google Play',
      rating: '4.8',
      downloads: 'Featured',
      tagline:
        pubSet.customPlayAdSubtitle ||
        'Install this featured partner app from Google Play Store.',
      playUrl: pubSet.customPlayAdUrl,
      accentFrom: '#10b981',
      accentTo: '#0284c7',
      badgeText: title.slice(0, 4).toUpperCase() || 'APP',
      logoUrl: customLogo || fallbackAdvertiserIcon,
    };
    return [custom, ...DEFAULT_PLAY_STORE_ADS];
  }
  return DEFAULT_PLAY_STORE_ADS;
}

function GooglePlayLogoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#00D2FF" d="M3.6 2.1c-.4.4-.6 1-.6 1.7v16.4c0 .7.2 1.3.6 1.7l.1.1 9.2-9.2v-.2L3.7 2l-.1.1z" />
      <path fill="#00F076" d="M16 15.8l-3.1-3.1v-.2l3.1-3.1.1.1 3.7 2.1c1 .6 1 1.6 0 2.2l-3.7 2.1-.1-.1z" />
      <path fill="#FF3A44" d="M16.1 15.7L12.9 12.5 3.6 21.8c.3.4 1 .4 1.7 0l10.8-6.1z" />
      <path fill="#FFD500" d="M16.1 8.3L5.3 2.2C4.6 1.8 3.9 1.8 3.6 2.2l9.3 9.3 3.2-3.2z" />
    </svg>
  );
}

function AdvertiserIcon({
  ad,
  sizeClass,
}: {
  ad: PlayStoreAd;
  sizeClass: string;
}) {
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    setUseFallback(false);
  }, [ad.id, ad.logoUrl]);

  const fallbackLogo = buildFallbackAdvertiserLogo(ad);
  const src = useFallback ? fallbackLogo : ad.logoUrl || fallbackLogo;

  return (
    <div
      className={`relative ${sizeClass} overflow-hidden border border-white/15 bg-[#071024] shrink-0 shadow-md`}
    >
      <img
        src={src}
        alt={`${ad.appName} advertiser icon`}
        className="w-full h-full object-cover"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!useFallback) {
            setUseFallback(true);
          }
        }}
      />
    </div>
  );
}

interface PlayStoreBannerAdProps {
  pubSet?: PublicSettings;
  seedIndex?: number;
  lightSurface?: boolean;
}

export function PlayStoreBannerAd({
  pubSet,
  seedIndex = 0,
  lightSurface = false,
}: PlayStoreBannerAdProps) {
  const ads = resolvePlayStoreAds(pubSet);
  const [idx, setIdx] = useState(seedIndex % ads.length);

  useEffect(() => {
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % ads.length);
    }, 12000);
    return () => clearInterval(timer);
  }, [ads.length]);

  if (pubSet?.playAdsEnabled === false) return null;

  const ad = ads[idx % ads.length];

  return (
    <div
      className={`rounded-2xl border p-3.5 shadow-sm transition-colors ${
        lightSurface
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-[#0b1530] border-[#1f3466] text-white'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="inline-flex items-center gap-1.5 min-w-0">
          <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-[10px] font-black tracking-wider text-amber-400 uppercase shrink-0">
            AD
          </span>
          <GooglePlayLogoIcon />
          <span
            className={`text-[11px] font-bold truncate ${
              lightSurface ? 'text-slate-600' : 'text-slate-300'
            }`}
          >
            {ad.developer} · Google Play
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 text-[10px] font-semibold shrink-0 ${
            lightSurface ? 'text-emerald-700' : 'text-emerald-400'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Sponsored
        </span>
      </div>

      <div className="flex items-center gap-3">
        <AdvertiserIcon ad={ad} sizeClass="w-12 h-12 rounded-xl" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-extrabold truncate">{ad.appName}</h3>
          <p
            className={`text-[11px] truncate ${
              lightSurface ? 'text-slate-500' : 'text-[#94a3b8]'
            }`}
          >
            {ad.developer} · {ad.category}
          </p>
          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-0.5 text-amber-400 tabular-nums">
              {ad.rating}
              <Star className="w-3 h-3 fill-amber-400" />
            </span>
            <span className={lightSurface ? 'text-slate-500' : 'text-slate-400'}>
              {ad.downloads} downloads · Free
            </span>
          </div>
        </div>
        <a
          href={ad.playUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 px-3.5 h-9 rounded-lg bg-[#01875f] hover:bg-[#017351] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors shadow"
        >
          <span>Install</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}

interface PlayStoreRewardedAdModalProps {
  open: boolean;
  pubSet: PublicSettings;
  secondsLeft: number;
  totalSeconds?: number;
  title: string;
  subtitle: string;
  onCancel: () => void;
}

export function PlayStoreRewardedAdModal({
  open,
  pubSet,
  secondsLeft,
  totalSeconds = 5,
  title,
  subtitle,
  onCancel,
}: PlayStoreRewardedAdModalProps) {
  const ads = resolvePlayStoreAds(pubSet);
  const [adIndex] = useState(() => Math.floor(Math.random() * ads.length));
  const safeTotal = Math.max(1, totalSeconds);

  if (!open) return null;

  const ad = ads[adIndex % ads.length];

  return (
    <div className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl border border-[#2a437d] bg-[#0a1329] p-5 space-y-4 shadow-2xl">
        {/* Top Ad Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-[10px] font-black text-amber-400 uppercase shrink-0">
              Sponsored Ad
            </span>
            <GooglePlayLogoIcon />
            <span className="text-[11px] font-bold text-slate-300 truncate">
              {ad.developer}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-[#13244a] border border-[#27468a] text-xs font-extrabold text-[#f5b727] tabular-nums">
              {secondsLeft > 0 ? `Reward in ${secondsLeft}s` : 'Unlocking...'}
            </span>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close ad"
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Play Store App Showcase Card */}
        <div className="rounded-2xl border border-[#1d3263] bg-gradient-to-br from-[#101e42] to-[#080f24] p-4 space-y-3">
          <div className="flex items-center gap-3">
            <AdvertiserIcon ad={ad} sizeClass="w-16 h-16 rounded-2xl" />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white leading-tight">{ad.appName}</h3>
              <p className="text-[11px] text-emerald-400 font-semibold mt-0.5">{ad.developer}</p>
              <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-300 font-bold">
                <span className="inline-flex items-center gap-0.5 text-amber-400">
                  {ad.rating}
                  <Star className="w-3 h-3 fill-amber-400" />
                </span>
                <span>·</span>
                <span>{ad.downloads} Downloads</span>
              </div>
            </div>
          </div>
          <p className="text-xs text-[#cbd5e1] leading-relaxed">{ad.tagline}</p>
          <a
            href={ad.playUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-10 rounded-xl bg-[#01875f] hover:bg-[#017351] text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors shadow"
          >
            <GooglePlayLogoIcon />
            <span>Install on Google Play</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Reward Status */}
        <div className="text-center space-y-1">
          <p className="text-sm font-extrabold text-white">{title}</p>
          <p className="text-xs text-[#94a3b8]">{subtitle}</p>
          <div className="h-1.5 rounded-full bg-[#132245] overflow-hidden mt-2">
            <div
              className="h-full bg-gradient-to-r from-[#1ea1ff] to-[#00f076] transition-all duration-1000"
              style={{
                width: `${Math.min(100, Math.max(0, ((safeTotal - secondsLeft) / safeTotal) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
