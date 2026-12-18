import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  RotateCcw,
  Check,
  X,
  Edit3,
  Send,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import logoSquare from '../../assets/brand/logo-square.png';
import { useVoiceAssistant, type VoiceAssistantState } from '../../hooks/useVoiceAssistant';

interface VoiceAssistantProps {
  onClose?: () => void;
  embedded?: boolean;
  onActionCompleted?: () => void;
}

const STATE_LABELS: Record<VoiceAssistantState, string> = {
  idle: 'Listo para escucharte',
  listening: 'Escuchando...',
  processing: 'Procesando...',
  confirmation: 'Esperando tu confirmación',
  speaking: 'Nury respondiendo...',
  error: 'Atención requerida',
  completed: 'Operación confirmada',
};

const QUICK_VOICE_EXAMPLES = [
  '¿Qué citas tengo hoy?',
  '¿Cuánto dinero he recibido hoy?',
  '¿Cuáles clientas tienen pagos pendientes?',
  'Agenda a María para mañana a las diez',
];

export function VoiceAssistant({
  onClose,
  embedded = false,
  onActionCompleted,
}: VoiceAssistantProps) {
  const {
    state,
    transcript,
    interimTranscript,
    responseText,
    pendingAction,
    ambiguousClients,
    errorMessage,
    voiceEnabled,
    speechRate,
    recognitionSupported,
    capabilities,
    startListening,
    stopListening,
    sendTranscript,
    selectAmbiguousClient,
    confirmAction,
    cancelAction,
    repeatLastResponse,
    stopSpeaking,
    toggleVoiceEnabled,
    updateSpeechRate,
    reset,
  } = useVoiceAssistant();

  const [manualInput, setManualInput] = useState('');
  const [editing, setEditing] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState('cash');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');

  const handleMicToggle = () => {
    if (state === 'listening') {
      stopListening();
    } else if (state === 'speaking') {
      stopSpeaking();
    } else {
      startListening();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const val = manualInput;
    setManualInput('');
    void sendTranscript(val);
  };

  const openEditor = () => {
    if (!pendingAction) return;
    setEditAmount(
      pendingAction.editableData?.amount !== undefined
        ? String(pendingAction.editableData.amount)
        : ''
    );
    setEditMethod(pendingAction.editableData?.paymentMethod || 'cash');
    setEditDate(pendingAction.editableData?.appointmentDate || '');
    setEditTime(pendingAction.editableData?.startTime || '');
    setEditing(true);
  };

  const handleConfirm = async () => {
    const overrides: Record<string, unknown> = {};
    if (editing) {
      if (editAmount) overrides.amount = Number(editAmount);
      if (editMethod) overrides.paymentMethod = editMethod;
      if (editDate) overrides.appointmentDate = editDate;
      if (editTime) overrides.startTime = editTime;
    }
    setEditing(false);
    await confirmAction(Object.keys(overrides).length > 0 ? overrides : undefined);
    onActionCompleted?.();
  };

  const isListening = state === 'listening';
  const isSpeaking = state === 'speaking';
  const isProcessing = state === 'processing';

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-3xl border border-stonegray bg-warmwhite shadow-soft ${
        embedded ? '' : 'mx-auto w-full max-w-lg'
      }`}
    >
      {/* Cabecera Black & Red con logotipo oficial */}
      <div className="flex items-center justify-between gap-3 border-b border-crimson-500/40 bg-obsidian px-5 py-4 text-ivory">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 shrink-0 overflow-hidden rounded-2xl bg-obsidian ring-1 ring-crimson-500/50">
            <img src={logoSquare} alt="Nury AI" className="h-full w-full object-contain" />
          </div>
          <div>
            <p className="font-serif-brand text-base font-semibold leading-tight text-ivory">
              Nury AI Voz
            </p>
            <p className="flex items-center gap-1.5 text-xs text-crimson-400">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  isListening || isSpeaking
                    ? 'animate-ping bg-crimson-500'
                    : state === 'error'
                      ? 'bg-amber-400'
                      : state === 'completed'
                        ? 'bg-emerald-400'
                        : 'bg-crimson-400'
                }`}
              />
              <span>{STATE_LABELS[state]}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleVoiceEnabled}
            aria-label={voiceEnabled ? 'Silenciar voz' : 'Activar voz'}
            title={voiceEnabled ? 'Silenciar voz' : 'Activar voz'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 text-ivory transition hover:bg-white/10"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-mutedgray" />}
          </button>
          <select
            aria-label="Velocidad de voz"
            value={speechRate}
            onChange={(e) => updateSpeechRate(Number(e.target.value))}
            className="h-10 rounded-xl border border-white/15 bg-charcoal px-2 text-xs font-medium text-ivory outline-none"
          >
            <option value={0.9}>0.9x</option>
            <option value={1}>1.0x</option>
            <option value={1.15}>1.15x</option>
          </select>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopListening();
                stopSpeaking();
                onClose();
              }}
              aria-label="Cerrar asistente de voz"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 text-ivory transition hover:bg-crimson-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Área principal de micrófono + ondas */}
      <div className="space-y-4 bg-ivory/60 px-5 py-6">
        <div className="flex flex-col items-center justify-center gap-3">
          <div className="relative flex items-center justify-center">
            {(isListening || isSpeaking) && (
              <>
                <span className="animate-voice-ring absolute h-24 w-24 rounded-full bg-crimson-500/25" />
                <span className="animate-voice-ring absolute h-28 w-28 rounded-full border border-crimson-500/35" />
              </>
            )}
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleMicToggle}
              aria-label={isListening ? 'Detener escucha' : 'Hablar con Nury AI'}
              className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full text-white shadow-brand transition active:scale-95 disabled:opacity-60 ${
                isListening
                  ? 'bg-obsidian ring-4 ring-crimson-500'
                  : 'bg-crimson-500 hover:bg-crimson-600'
              }`}
            >
              {isProcessing ? (
                <Loader2 className="h-8 w-8 animate-spin" />
              ) : isListening ? (
                <MicOff className="h-8 w-8" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>

          <p className="text-center text-xs font-medium text-mutedgray">
            {isListening
              ? 'Escuchando en español... toca de nuevo para detener.'
              : isSpeaking
                ? 'Reproduciendo respuesta de Nury (toca para interrumpir).'
                : recognitionSupported
                  ? 'Presiona el micrófono solo cuando quieras hablar.'
                  : capabilities?.backendSttConfigured
                    ? 'Dictado por audio temporal habilitado.'
                    : 'Usa el campo de texto inferior o un navegador compatible para dictado.'}
          </p>

          {/* Aviso de privacidad cuando usa transcripción en servidor */}
          {!recognitionSupported && capabilities?.backendSttConfigured && (
            <p className="rounded-xl border border-stonegray bg-warmwhite px-3 py-1.5 text-center text-[11px] text-mutedgray">
              El audio se procesa únicamente durante esta consulta y no se almacena.
            </p>
          )}
        </div>

        {/* Transcripción reconocida */}
        {(interimTranscript || transcript) && (
          <div className="rounded-2xl border border-stonegray bg-warmwhite px-4 py-3">
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-mutedgray">
              Tú dijiste
            </p>
            <p className="text-sm font-medium text-charcoal">
              {interimTranscript || transcript}
            </p>
          </div>
        )}

        {/* Respuesta de Nury */}
        <div
          className={`rounded-2xl border px-4 py-3.5 ${
            state === 'error'
              ? 'border-crimson-500/40 bg-crimson-50 text-crimson-600'
              : state === 'completed'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-charcoal/15 bg-warmwhite text-charcoal'
          }`}
        >
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-crimson-500">
              {state === 'error' ? (
                <AlertCircle className="h-3.5 w-3.5" />
              ) : state === 'completed' ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : null}
              <span>Respuesta de Nury</span>
            </span>

            <div className="flex items-center gap-2">
              {isSpeaking && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="text-xs font-semibold text-crimson-500 hover:underline"
                >
                  Detener
                </button>
              )}
              <button
                type="button"
                onClick={repeatLastResponse}
                className="inline-flex items-center gap-1 text-xs font-semibold text-charcoal hover:text-crimson-500"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Repetir</span>
              </button>
            </div>
          </div>

          <p className="text-sm leading-relaxed">
            {state === 'error' && errorMessage ? errorMessage : responseText}
          </p>
        </div>

        {/* Desambiguación cuando coinciden varias clientas */}
        {ambiguousClients.length > 0 && (
          <div className="rounded-2xl border border-crimson-500/30 bg-warmwhite p-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-charcoal">
              Elige la clienta correcta
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ambiguousClients.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => void selectAmbiguousClient(client.id)}
                  className="flex flex-col items-start rounded-xl border border-stonegray bg-ivory px-3.5 py-2.5 text-left transition hover:border-crimson-500 hover:bg-crimson-50"
                >
                  <span className="text-sm font-semibold text-charcoal">{client.fullName}</span>
                  <span className="text-xs text-mutedgray">{client.phone}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Tarjeta de confirmación obligatoria */}
        {pendingAction && (
          <div className="rounded-2xl border-2 border-crimson-500 bg-warmwhite p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="font-serif-brand text-base font-semibold text-charcoal">
                {pendingAction.title}
              </p>
              <span className="rounded-full bg-crimson-50 px-2.5 py-0.5 text-[11px] font-semibold text-crimson-600">
                Requiere autorización
              </span>
            </div>

            <dl className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pendingAction.summaryFields.map((field) => (
                <div key={field.label} className="rounded-xl bg-ivory px-3 py-2">
                  <dt className="text-[11px] font-medium text-mutedgray">{field.label}</dt>
                  <dd className="text-sm font-semibold text-charcoal">{field.value}</dd>
                </div>
              ))}
            </dl>

            {editing && (
              <div className="mb-4 grid gap-3 rounded-xl border border-stonegray bg-ivory p-3 sm:grid-cols-2">
                {pendingAction.editableData?.amount !== undefined && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-charcoal">
                        Monto (₡)
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        value={editAmount}
                        onChange={(e) => setEditAmount(e.target.value)}
                        className="w-full rounded-lg border border-stonegray bg-warmwhite px-3 py-2 text-sm text-charcoal"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-charcoal">
                        Método de pago
                      </label>
                      <select
                        value={editMethod}
                        onChange={(e) => setEditMethod(e.target.value)}
                        className="w-full rounded-lg border border-stonegray bg-warmwhite px-3 py-2 text-sm text-charcoal"
                      >
                        <option value="cash">Efectivo</option>
                        <option value="sinpe_movil">SINPE Móvil</option>
                        <option value="bank_transfer">Transferencia</option>
                        <option value="card">Tarjeta</option>
                        <option value="other">Otro</option>
                      </select>
                    </div>
                  </>
                )}
                {pendingAction.editableData?.appointmentDate !== undefined && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-charcoal">
                        Fecha
                      </label>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full rounded-lg border border-stonegray bg-warmwhite px-3 py-2 text-sm text-charcoal"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-charcoal">
                        Hora inicio
                      </label>
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="w-full rounded-lg border border-stonegray bg-warmwhite px-3 py-2 text-sm text-charcoal"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={isProcessing}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-crimson-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-crimson-600 disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>Confirmar</span>
              </button>
              <button
                type="button"
                onClick={() => (editing ? setEditing(false) : openEditor())}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-stonegray bg-ivory px-4 py-2.5 text-sm font-semibold text-charcoal transition hover:bg-stonegray/50"
              >
                <Edit3 className="h-4 w-4" />
                <span>{editing ? 'Listo' : 'Corregir'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  void cancelAction();
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-stonegray bg-warmwhite px-4 py-2.5 text-sm font-semibold text-mutedgray transition hover:border-crimson-500 hover:text-crimson-600"
              >
                <X className="h-4 w-4" />
                <span>Cancelar</span>
              </button>
            </div>
          </div>
        )}

        {/* Ejemplos rápidos tocables */}
        {!pendingAction && state === 'idle' && (
          <div className="flex flex-wrap gap-1.5">
            {QUICK_VOICE_EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => void sendTranscript(ex)}
                className="rounded-xl border border-stonegray bg-warmwhite px-3 py-1.5 text-xs font-medium text-charcoal transition hover:border-crimson-500 hover:text-crimson-600"
              >
                {ex}
              </button>
            ))}
          </div>
        )}

        {/* Entrada manual alternativa / silenciosa */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
            placeholder="O escribe aquí (ej. María pagó 5000)..."
            className="min-h-[44px] flex-1 rounded-xl border border-stonegray bg-warmwhite px-3.5 py-2.5 text-sm text-charcoal outline-none transition focus:border-crimson-500"
          />
          <button
            type="submit"
            disabled={isProcessing || !manualInput.trim()}
            aria-label="Enviar instrucción a Nury AI"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-obsidian px-4 text-sm font-semibold text-ivory transition hover:bg-crimson-500 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
          {(transcript || pendingAction || state === 'completed') && (
            <button
              type="button"
              onClick={reset}
              title="Nueva consulta"
              aria-label="Reiniciar asistente"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-stonegray bg-warmwhite px-3 text-xs font-semibold text-mutedgray hover:text-charcoal"
            >
              Limpiar
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
