import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';

interface ModulePreviewPageProps {
  title: string;
  description: string;
  phase: string;
}

export function ModulePreviewPage({ title, description, phase }: ModulePreviewPageProps) {
  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-nude bg-warmwhite p-6 shadow-soft sm:p-8">
      <span className="mb-3 inline-block rounded-full bg-champagne-100 px-3 py-1 text-xs font-semibold text-champagne-600">
        {phase}
      </span>
      <h1 className="font-serif-brand mb-2 text-2xl font-semibold text-espresso">{title}</h1>
      <p className="mb-6 text-sm leading-relaxed text-taupe">{description}</p>

      <div className="mb-6 flex items-start gap-3 rounded-2xl bg-beige/60 p-4 text-sm text-espresso">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-dustyrose-500" />
        <span>
          Las tablas de base de datos, migraciones y modelos de este módulo ya quedaron creados y
          verificados en la Fase 1.
        </span>
      </div>

      <Link
        to="/"
        className="inline-flex items-center gap-2 rounded-xl border border-nude bg-ivory px-4 py-2.5 text-sm font-semibold text-espresso transition hover:bg-beige"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver al inicio</span>
      </Link>
    </div>
  );
}
