import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '../services/api';
import { speechRecognitionProvider } from '../services/voice/speechRecognition.provider';
import { ttsProvider } from '../services/voice/tts.provider';
import {
  cancelVoiceAction,
  confirmVoiceAction,
  fetchVoiceCapabilities,
  interpretVoiceUtterance,
  transcribeAudioBlob,
  type VoiceAmbiguousClient,
  type VoiceCapabilities,
  type VoicePendingAction,
} from '../services/voice/voiceApi';

export type VoiceAssistantState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'confirmation'
  | 'speaking'
  | 'error'
  | 'completed';

export function useVoiceAssistant() {
  const [state, setState] = useState<VoiceAssistantState>('idle');
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [responseText, setResponseText] = useState(
    'Toca el micrófono para hablar con Nury AI o escribe tu instrucción.'
  );
  const [pendingAction, setPendingAction] = useState<VoicePendingAction | null>(null);
  const [ambiguousClients, setAmbiguousClients] = useState<VoiceAmbiguousClient[]>([]);
  const [errorMessage, setErrorMessage] = useState('');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechRate, setSpeechRate] = useState(1);
  const [capabilities, setCapabilities] = useState<VoiceCapabilities | null>(null);

  const sessionIdRef = useRef<string>(`voice-${Date.now()}`);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const lastTranscriptRef = useRef<string>('');
  const stateRef = useRef<VoiceAssistantState>('idle');

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    fetchVoiceCapabilities()
      .then((caps) => setCapabilities(caps))
      .catch(() => {});

    return () => {
      speechRecognitionProvider.stop();
      ttsProvider.stop();
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopMediaRecorder = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const speakResponse = useCallback(
    (text: string, fallbackState: VoiceAssistantState = 'idle') => {
      if (!voiceEnabled || !ttsProvider.isSupported() || !text) {
        setState(fallbackState);
        return;
      }

      const started = ttsProvider.speak(text, {
        rate: speechRate,
        onStart: () => {
          // Mantener visible tarjeta de confirmación mientras habla si existe una acción pendiente
          if (fallbackState !== 'confirmation') {
            setState('speaking');
          }
        },
        onEnd: () => setState(fallbackState),
        onError: () => setState(fallbackState),
      });

      if (!started) {
        setState(fallbackState);
      }
    },
    [speechRate, voiceEnabled]
  );

  const sendTranscript = useCallback(
    async (text: string, selectedClientId?: number) => {
      const clean = text.trim();
      if (!clean) return;

      lastTranscriptRef.current = clean;
      setTranscript(clean);
      setInterimTranscript('');
      setErrorMessage('');
      setState('processing');

      try {
        const res = await interpretVoiceUtterance({
          transcript: clean,
          sessionId: sessionIdRef.current,
          selectedClientId,
        });

        setResponseText(res.displayText || res.spokenText);
        setAmbiguousClients(res.ambiguousClients || []);
        setPendingAction(res.pendingAction || null);

        const nextState: VoiceAssistantState = res.pendingAction
          ? 'confirmation'
          : res.status === 'completed'
            ? 'completed'
            : 'idle';

        speakResponse(res.spokenText, nextState);
      } catch (err) {
        const msg = getApiErrorMessage(err, 'No pude procesar tu solicitud de voz.');
        setErrorMessage(msg);
        setState('error');
      }
    },
    [speakResponse]
  );

  const startFallbackRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (chunks.length === 0) {
          setState('idle');
          return;
        }
        setState('processing');
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const stt = await transcribeAudioBlob(blob);
          await sendTranscript(stt.transcript);
        } catch (err) {
          setErrorMessage(
            getApiErrorMessage(
              err,
              'Este dispositivo requiere usar el campo de texto para consultar a Nury AI.'
            )
          );
          setState('error');
        }
      };

      setErrorMessage('');
      setInterimTranscript('Grabando audio (toca para detener)...');
      setState('listening');
      recorder.start();
    } catch {
      setErrorMessage(
        'No se pudo acceder al micrófono. Verifica los permisos o escribe tu consulta abajo.'
      );
      setState('error');
    }
  }, [sendTranscript]);

  const startListening = useCallback(() => {
    ttsProvider.stop();
    setErrorMessage('');
    setInterimTranscript('');

    if (speechRecognitionProvider.isSupported()) {
      setState('listening');
      const ok = speechRecognitionProvider.start({
        onInterim: (partial) => setInterimTranscript(partial),
        onResult: (finalText) => {
          void sendTranscript(finalText);
        },
        onError: (msg) => {
          setErrorMessage(msg);
          setState('error');
        },
        onEnd: () => {
          if (stateRef.current === 'listening') {
            setState(pendingAction ? 'confirmation' : 'idle');
          }
        },
      });
      if (!ok) {
        setState('error');
      }
      return;
    }

    if (capabilities?.backendSttConfigured && speechRecognitionProvider.canRecordFallbackAudio()) {
      void startFallbackRecording();
      return;
    }

    setErrorMessage(
      'Este navegador no incluye reconocimiento de voz nativo. Escribe tu instrucción en el cuadro de texto para hablar con Nury AI.'
    );
    setState('error');
  }, [capabilities?.backendSttConfigured, pendingAction, sendTranscript, startFallbackRecording]);

  const stopListening = useCallback(() => {
    speechRecognitionProvider.stop();
    stopMediaRecorder();
    if (stateRef.current === 'listening') {
      setState(pendingAction ? 'confirmation' : 'idle');
    }
  }, [pendingAction, stopMediaRecorder]);

  const selectAmbiguousClient = useCallback(
    async (clientId: number) => {
      const baseText = lastTranscriptRef.current || transcript || 'confirmar clienta';
      setAmbiguousClients([]);
      await sendTranscript(baseText, clientId);
    },
    [sendTranscript, transcript]
  );

  const confirmAction = useCallback(
    async (overrides?: Record<string, unknown>) => {
      if (!pendingAction) return;
      ttsProvider.stop();
      setState('processing');
      setErrorMessage('');

      try {
        const res = await confirmVoiceAction({
          actionToken: pendingAction.actionToken,
          overrides,
        });
        setPendingAction(null);
        setAmbiguousClients([]);
        setResponseText(res.displayText || res.spokenText);
        speakResponse(res.spokenText, 'completed');
      } catch (err) {
        const msg = getApiErrorMessage(err, 'No se pudo completar la operación.');
        setErrorMessage(msg);
        setState('error');
      }
    },
    [pendingAction, speakResponse]
  );

  const cancelAction = useCallback(async () => {
    ttsProvider.stop();
    speechRecognitionProvider.stop();
    stopMediaRecorder();

    try {
      const res = await cancelVoiceAction({
        actionToken: pendingAction?.actionToken,
        sessionId: sessionIdRef.current,
      });
      setPendingAction(null);
      setAmbiguousClients([]);
      setErrorMessage('');
      setResponseText(res.displayText || 'Operación cancelada.');
      setState('idle');
    } catch {
      setPendingAction(null);
      setAmbiguousClients([]);
      setState('idle');
    }
  }, [pendingAction?.actionToken, stopMediaRecorder]);

  const repeatLastResponse = useCallback(() => {
    if (!responseText) return;
    speakResponse(responseText, pendingAction ? 'confirmation' : 'idle');
  }, [pendingAction, responseText, speakResponse]);

  const stopSpeaking = useCallback(() => {
    ttsProvider.stop();
    setState(pendingAction ? 'confirmation' : 'idle');
  }, [pendingAction]);

  const toggleVoiceEnabled = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      ttsProvider.setMuted(!next);
      return next;
    });
  }, []);

  const updateSpeechRate = useCallback((rate: number) => {
    setSpeechRate(rate);
    ttsProvider.setRate(rate);
  }, []);

  const reset = useCallback(() => {
    ttsProvider.stop();
    speechRecognitionProvider.stop();
    stopMediaRecorder();
    setPendingAction(null);
    setAmbiguousClients([]);
    setTranscript('');
    setInterimTranscript('');
    setErrorMessage('');
    setResponseText('Toca el micrófono para hablar con Nury AI o escribe tu instrucción.');
    setState('idle');
    sessionIdRef.current = `voice-${Date.now()}`;
  }, [stopMediaRecorder]);

  return {
    state,
    transcript,
    interimTranscript,
    responseText,
    pendingAction,
    ambiguousClients,
    errorMessage,
    voiceEnabled,
    speechRate,
    recognitionSupported: speechRecognitionProvider.isSupported(),
    ttsSupported: ttsProvider.isSupported(),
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
  };
}
