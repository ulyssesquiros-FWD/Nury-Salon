import logoSquare from '../assets/brand/logo-square.png';

interface BrandMarkProps {
  businessName?: string;
  compact?: boolean;
  theme?: 'light' | 'dark';
}

export function BrandMark({
  businessName = "Nury's Salon",
  compact = false,
  theme = 'light',
}: BrandMarkProps) {
  const isDark = theme === 'dark';

  return (
    <div className="flex items-center gap-3">
      <div
        className={`h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-obsidian p-0.5 shadow-sm ring-1 ${
          isDark ? 'ring-crimson-500/50' : 'ring-charcoal/20'
        }`}
      >
        <img
          src={logoSquare}
          alt={businessName}
          className="h-full w-full rounded-[14px] object-contain"
        />
      </div>
      {!compact && (
        <div className="min-w-0">
          <p
            className={`font-serif-brand truncate text-lg font-semibold leading-tight ${
              isDark ? 'text-ivory' : 'text-charcoal'
            }`}
          >
            {businessName}
          </p>
          <p
            className={`text-[11px] font-medium uppercase tracking-wider ${
              isDark ? 'text-crimson-400' : 'text-mutedgray'
            }`}
          >
            Belleza &amp; Gestión
          </p>
        </div>
      )}
    </div>
  );
}
