import { DEFAULT_LOGO_URL } from '../firebase';

interface BrandHeaderProps {
  appName: string;
  logoUrl?: string;
  subtitle?: string;
  size?: 'sm' | 'lg';
}

export function BrandHeader({
  appName,
  logoUrl,
  subtitle = 'FREE FIRE ESPORTS',
  size = 'sm',
}: BrandHeaderProps) {
  const effectiveLogo = logoUrl || DEFAULT_LOGO_URL;
  const parts = (appName || 'AG BATTLE').trim().split(/\s+/);
  const first = parts[0] || 'AG';
  const rest = parts.slice(1).join(' ');

  if (size === 'lg') {
    return (
      <div className="flex flex-col items-center gap-2">
        <img
          src={effectiveLogo}
          alt={`${appName} Logo`}
          className="w-24 h-24 rounded-full object-cover border-2 border-[#22345c] shadow-[0_0_28px_rgba(47,123,255,0.28)]"
        />
        <div className="ag-logo text-center" style={{ fontSize: 24 }}>
          {first}
          {rest ? (
            <>
              {' '}
              <b>{rest}</b>
            </>
          ) : null}
          <small>{subtitle}</small>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <img
        src={effectiveLogo}
        alt={`${appName} Logo`}
        className="w-11 h-11 rounded-full object-cover border border-[#22345c] shrink-0"
      />
      <div className="ag-logo truncate">
        {first}
        {rest ? (
          <>
            {' '}
            <b>{rest}</b>
          </>
        ) : null}
        <small>{subtitle}</small>
      </div>
    </div>
  );
}
