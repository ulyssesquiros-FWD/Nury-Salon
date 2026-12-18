import logoSquare from '../assets/brand/logo-square.png';

export function LoadingScreen({ message = "Cargando Nury's Salon..." }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-ivory px-4 text-center">
      <div className="mb-4 h-16 w-16 animate-pulse overflow-hidden rounded-3xl bg-obsidian p-1 shadow-brand ring-1 ring-crimson-500/40">
        <img src={logoSquare} alt="Nury's Salon" className="h-full w-full rounded-2xl object-contain" />
      </div>
      <p className="text-sm font-medium text-mutedgray">{message}</p>
    </div>
  );
}
