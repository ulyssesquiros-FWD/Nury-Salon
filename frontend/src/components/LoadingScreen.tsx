import { Sparkles } from 'lucide-react';

export function LoadingScreen({ message = "Cargando Nury's Salon..." }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ivory px-4 text-center">
      <div className="mb-4 flex h-14 w-14 animate-pulse items-center justify-center rounded-3xl bg-dustyrose-100 text-dustyrose-500">
        <Sparkles className="h-7 w-7" />
      </div>
      <p className="text-sm font-medium text-taupe">{message}</p>
    </div>
  );
}
