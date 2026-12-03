import { useEffect, useState } from 'react';

interface MethodPhotoProps {
  src?: string;
  alt?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<MethodPhotoProps['size']>, string> = {
  xs: 'w-7 h-7 rounded-lg p-1',
  sm: 'w-10 h-10 rounded-xl p-1.5',
  md: 'w-12 h-11 rounded-xl p-1.5',
  lg: 'w-20 h-14 rounded-2xl p-2',
};

export function UpiMethodPhoto({
  src,
  alt = 'UPI Logo',
  className = '',
  size = 'md',
}: MethodPhotoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showCustom = Boolean(src && src.trim() && !imgFailed);

  return (
    <div
      className={`bg-white border border-slate-200/90 shadow-sm flex items-center justify-center overflow-hidden shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      {showCustom ? (
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <svg
          viewBox="0 0 120 56"
          className="w-full h-full"
          role="img"
          aria-label="UPI Unified Payments Interface"
        >
          <text
            x="8"
            y="34"
            fill="#1f2937"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontStyle="italic"
            fontSize="28"
            letterSpacing="-1"
          >
            UPI
          </text>
          {/* Saffron / Orange forward arrow */}
          <polygon points="73,10 92,28 73,46 79,28" fill="#f97316" />
          {/* Emerald forward arrow */}
          <polygon points="87,10 106,28 87,46 93,28" fill="#16a34a" />
          <text
            x="8"
            y="47"
            fill="#64748b"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="700"
            fontSize="6.5"
            letterSpacing="0.4"
          >
            UNIFIED PAYMENTS INTERFACE
          </text>
        </svg>
      )}
    </div>
  );
}

export function RedeemCodePhoto({
  src,
  alt = 'Google Play Redeem Code',
  className = '',
  size = 'md',
}: MethodPhotoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const showCustom = Boolean(src && src.trim() && !imgFailed);

  return (
    <div
      className={`bg-white border border-slate-200/90 shadow-sm flex items-center justify-center overflow-hidden shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      {showCustom ? (
        <img
          src={src}
          alt={alt}
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <svg
          viewBox="0 0 120 56"
          className="w-full h-full"
          role="img"
          aria-label="Google Play Gift Code"
        >
          {/* Google Play 4-color prism */}
          <polygon points="10,10 31,28 10,46" fill="#0ea5e9" />
          <polygon points="10,10 38,22 31,28" fill="#22c55e" />
          <polygon points="31,28 38,22 45,28 38,34" fill="#facc15" />
          <polygon points="10,46 31,28 38,34" fill="#ef4444" />
          <text
            x="51"
            y="24"
            fill="#0f172a"
            fontFamily="system-ui, -apple-system, sans-serif"
            fontWeight="900"
            fontSize="13.5"
            letterSpacing="-0.3"
          >
            PLAY
          </text>
          <rect x="51" y="29" width="59" height="15" rx="4" fill="#0f172a" />
          <text
            x="80.5"
            y="39.5"
            textAnchor="middle"
            fill="#4ade80"
            fontFamily="ui-monospace, monospace"
            fontWeight="800"
            fontSize="8.5"
            letterSpacing="0.8"
          >
            REDEEM
          </text>
        </svg>
      )}
    </div>
  );
}
