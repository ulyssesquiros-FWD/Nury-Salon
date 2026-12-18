export interface RecognitionCallbacks {
  onInterim?: (text: string) => void;
  onResult: (finalText: string) => void;
  onError: (message: string, permissionDenied?: boolean) => void;
  onEnd?: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechConstructor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export class WebSpeechRecognitionProvider {
  private instance: SpeechRecognitionInstance | null = null;
  private language: 'es-CR' | 'es-ES' = 'es-CR';

  isSupported(): boolean {
    return Boolean(getSpeechConstructor());
  }

  canRecordFallbackAudio(): boolean {
    return (
      typeof window !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined'
    );
  }

  setLanguage(lang: 'es-CR' | 'es-ES') {
    this.language = lang;
  }

  start(callbacks: RecognitionCallbacks): boolean {
    const Ctor = getSpeechConstructor();
    if (!Ctor) {
      callbacks.onError(
        'Este navegador no admite dictado directo. Puedes escribir tu instrucción abajo o usar un navegador compatible.'
      );
      return false;
    }

    this.stop();

    try {
      const recognition = new Ctor();
      recognition.lang = this.language;
      recognition.continuous = false; // Nunca deja el micrófono abierto de forma continua
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let emittedFinal = false;

      recognition.onresult = (event) => {
        let interim = '';
        let finalText = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }

        if (interim && callbacks.onInterim) {
          callbacks.onInterim(interim.trim());
        }
        if (finalText.trim()) {
          emittedFinal = true;
          callbacks.onResult(finalText.trim());
        }
      };

      recognition.onerror = (ev) => {
        const code = ev?.error || 'unknown';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          callbacks.onError(
            'Permiso de micrófono denegado. Habilita el acceso al micrófono en tu navegador para hablar con Nury AI.',
            true
          );
          return;
        }
        if (code === 'language-not-supported' && this.language === 'es-CR') {
          this.language = 'es-ES';
          callbacks.onError('Se cambió al idioma español alternativo (es-ES). Intenta tocar el micrófono de nuevo.');
          return;
        }
        if (code === 'no-speech') {
          callbacks.onError('No escuché ninguna instrucción. Toca el micrófono e intenta de nuevo.');
          return;
        }
        if (code === 'audio-capture') {
          callbacks.onError('No se detectó un micrófono disponible en este dispositivo.');
          return;
        }
        if (code === 'aborted') {
          return;
        }
        callbacks.onError('No pude completar el dictado por voz. Puedes intentarlo de nuevo o escribirlo.');
      };

      recognition.onend = () => {
        if (this.instance === recognition) {
          this.instance = null;
        }
        if (!emittedFinal && callbacks.onEnd) {
          callbacks.onEnd();
        }
      };

      this.instance = recognition;
      recognition.start();
      return true;
    } catch {
      callbacks.onError('No se pudo iniciar el micrófono en este dispositivo.');
      return false;
    }
  }

  stop() {
    if (this.instance) {
      try {
        this.instance.stop();
      } catch {
        // Ignorar errores al detener instancia ya cerrada
      }
      this.instance = null;
    }
  }
}

export const speechRecognitionProvider = new WebSpeechRecognitionProvider();
