import { Sparkles } from 'lucide-react';

interface BrandMarkProps {
  businessName?: string;
  compact?: boolean;
}

export function BrandMark({ businessName = "Nury's Salon", compact = false }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-dustyrose-500 text-white shadow-sm">
        <Sparkles className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <p className="font-serif-brand truncate text-lg font-semibold leading-tight text-espresso">
            {businessName}
          </p>
          <p className="text-xs text-taupe">Gestión diaria del salón</p>
        </div>
      )}
    </div>
  );
}
