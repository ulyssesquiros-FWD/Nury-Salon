import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, Calendar, Info } from 'lucide-react';
import api, { getApiErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { VoiceAssistant } from '../components/voice/VoiceAssistant';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  highlights?: string[];
  suggestedAction?: string | null;
  provider?: 'deepseek' | 'fallback';
}

const SUGGESTED_QUESTIONS = [
  '¿Cuánto dinero he recibido hoy?',
  '¿Cuánto he ganado esta semana?',
  '¿Cuáles clientas tienen pagos pendientes?',
  '¿Qué citas tengo mañana?',
  '¿Cuáles son los servicios más solicitados?',
  '¿Cuánto he gastado en productos este mes?',
  '¿Qué días tengo más disponibilidad?',
  '¿Qué clientas han venido más veces?',
];

export function NuryAiPage() {
  const { showToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        '¡Hola! Soy Nury AI, tu asistente de gestión. Pregúntame sobre tus citas de hoy o mañana, cobros, saldos pendientes, gastos o disponibilidad.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const [tomorrowBrief, setTomorrowBrief] = useState<string>('');
  const [tomorrowLoading, setTomorrowLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const askQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: clean,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const historyPayload = nextMessages
        .filter((m) => m.id !== 'welcome')
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await api.post('/ai/chat', {
        message: clean,
        history: historyPayload.slice(0, -1),
      });

      const reply: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.data.answer,
        highlights: res.data.highlights || [],
        suggestedAction: res.data.suggestedAction || null,
        provider: res.data.provider,
      };
      setMessages((prev) => [...prev, reply]);
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo consultar a Nury AI.'), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    askQuestion(input);
  };

  const loadTomorrowSummary = async () => {
    setTomorrowLoading(true);
    try {
      const res = await api.get('/ai/tomorrow-summary');
      setTomorrowBrief(res.data.summary?.welcomeMessage || 'Sin datos para mañana.');
    } catch (err) {
      showToast(getApiErrorMessage(err, 'No se pudo consultar el resumen de mañana.'), 'error');
    } finally {
      setTomorrowLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-serif-brand text-2xl font-semibold text-espresso">
            Nury AI — Asistente de Gestión
          </h1>
          <p className="text-sm text-taupe">
            Consulta información real de tu salón en lenguaje cotidiano.
          </p>
        </div>

        <button
          type="button"
          disabled={tomorrowLoading}
          onClick={loadTomorrowSummary}
          className="inline-flex items-center gap-2 rounded-xl border border-nude bg-warmwhite px-4 py-2 text-xs font-semibold text-espresso shadow-sm transition hover:bg-beige disabled:opacity-60"
        >
          <Calendar className="h-4 w-4 text-dustyrose-500" />
          <span>{tomorrowLoading ? 'Consultando...' : 'Ver resumen de mañana'}</span>
        </button>
      </div>

      {tomorrowBrief && (
        <div className="rounded-2xl border border-crimson-500/30 bg-crimson-50 px-4 py-3 text-sm text-charcoal">
          <p className="mb-0.5 text-xs font-semibold uppercase tracking-wider text-crimson-600">
            Agenda de mañana
          </p>
          <p>{tomorrowBrief}</p>
        </div>
      )}

      {/* Asistente de voz bidireccional Nury AI */}
      <VoiceAssistant embedded />

      {/* Preguntas de ejemplo */}
      <div className="rounded-2xl border border-nude bg-warmwhite p-4 shadow-soft">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-taupe">
          Preguntas rápidas
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={sending}
              onClick={() => askQuestion(q)}
              className="rounded-xl border border-nude bg-ivory px-3 py-1.5 text-xs font-medium text-espresso transition hover:border-dustyrose-400 hover:bg-dustyrose-50 disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Área de conversación */}
      <div className="flex flex-col rounded-3xl border border-nude bg-warmwhite shadow-soft">
        <div className="max-h-[420px] space-y-4 overflow-y-auto p-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-dustyrose-500 text-white'
                    : 'border border-nude/80 bg-ivory text-espresso'
                }`}
              >
                {msg.role === 'assistant' && (
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-champagne-600">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Nury AI</span>
                  </div>
                )}

                <p>{msg.content}</p>

                {msg.highlights && msg.highlights.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.highlights.map((h, idx) => (
                      <span
                        key={idx}
                        className="rounded-lg bg-warmwhite px-2.5 py-1 text-[11px] font-medium text-espresso"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                )}

                {msg.suggestedAction && (
                  <p className="mt-2 text-xs font-medium text-dustyrose-600">
                    Sugerencia: {msg.suggestedAction}
                  </p>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-nude/80 bg-ivory px-4 py-3 text-xs text-taupe">
                Consultando tus datos reales...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-nude/80 p-3 sm:p-4"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribe tu pregunta aquí (ej. ¿Cuánto he ganado esta semana?)..."
            className="flex-1 rounded-xl border border-nude bg-ivory/60 px-4 py-2.5 text-sm text-espresso outline-none focus:border-dustyrose-400 focus:bg-warmwhite"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-dustyrose-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dustyrose-600 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Preguntar</span>
          </button>
        </form>
      </div>

      <div className="flex items-start gap-2 rounded-2xl bg-beige/60 px-4 py-3 text-xs text-taupe">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-champagne-600" />
        <p>
          Nury AI analiza y resume los datos reales de tu negocio. Por seguridad, no registra pagos,
          no cancela citas ni modifica registros automáticamente.
        </p>
      </div>
    </div>
  );
}
