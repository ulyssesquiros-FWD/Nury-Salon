export interface SpeakOptions {
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

const PREFERRED_SPANISH_LANGS = ['es-cr', 'es-mx', 'es-419', 'es-es', 'es-us', 'es'];

export class BrowserTextToSpeechProvider {
  private rate = 1;
  private muted = false;

  isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  setRate(nextRate: number) {
    this.rate = Math.min(1.4, Math.max(0.75, nextRate));
  }

  getRate(): number {
    return this.rate;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private pickSpanishVoice(): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    for (const targetLang of PREFERRED_SPANISH_LANGS) {
      const exact = voices.find(
        (v) => v.lang.toLowerCase() === targetLang && !v.name.toLowerCase().includes('compact')
      );
      if (exact) return exact;
    }
    return voices.find((v) => v.lang.toLowerCase().startsWith('es')) || null;
  }

  speak(text: string, options: SpeakOptions = {}): boolean {
    const clean = String(text || '').trim();
    if (!clean || this.muted || !this.isSupported()) {
      options.onEnd?.();
      return false;
    }

    try {
      // Interrupción inmediata de cualquier respuesta previa
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(clean);
      const voice = this.pickSpanishVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'es-CR';
      }

      utterance.rate = options.rate ?? this.rate;
      utterance.pitch = 1;
      utterance.volume = 1;

      utterance.onstart = () => options.onStart?.();
      utterance.onend = () => options.onEnd?.();
      utterance.onerror = () => options.onError?.();

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      options.onError?.();
      return false;
    }
  }

  stop() {
    if (this.isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Sin acción
      }
    }
  }
}

export const ttsProvider = new BrowserTextToSpeechProvider();
