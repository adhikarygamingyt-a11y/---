interface AgCoinIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AgCoinIconProps['size']>, string> = {
  xs: 'w-4 h-4 text-[7px]',
  sm: 'w-6 h-6 text-[10px]',
  md: 'w-8 h-8 text-xs',
  lg: 'w-10 h-10 text-sm',
};

export function AgCoinIcon({ size = 'sm', className = '' }: AgCoinIconProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#fde047] via-[#f5b727] to-[#d97706] border border-[#fef08a]/80 text-slate-950 font-black tracking-tighter leading-none shadow-[0_2px_8px_rgba(245,183,39,0.4)] select-none shrink-0 ${SIZE_CLASSES[size]} ${className}`}
    >
      𝐀𝐆
    </span>
  );
}
