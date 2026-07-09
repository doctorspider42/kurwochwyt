import { createModel } from 'vosk-browser';
import { BaseDetector, DEFAULT_STEMS } from './base-detector.js';

// Re-export so existing imports keep working.
export { DEFAULT_STEMS };

// Vosk engine: Kaldi compiled to WASM, fully offline, streaming. Does full
// Polish recognition; recognized words are matched by trigger stems. Partials
// stream live (no confidence); finals carry per-word confidence.
export class Detector extends BaseDetector {
  constructor() {
    super();
    this.model = null;
    this.recognizer = null;
  }

  async load(archiveBytes, sampleRate) {
    if (sampleRate) this.sampleRate = sampleRate;
    // Keep the model bytes in-memory via a blob: URL — reachable from the vosk
    // worker (same origin) without touching the filesystem or webSecurity.
    const blob = new Blob([archiveBytes], { type: 'application/gzip' });
    const url = URL.createObjectURL(blob);

    this.emit('status', { state: 'loading', message: 'Ładowanie modelu Vosk…' });
    this.model = await createModel(url);
    URL.revokeObjectURL(url);

    this._buildRecognizer();
    this._ready = true;
    this.emit('status', { state: 'ready', message: 'Vosk gotowy' });
  }

  setSampleRate(sr) {
    if (sr && sr !== this.sampleRate) {
      this.sampleRate = sr;
      if (this.model) this._buildRecognizer();
    }
  }

  _buildRecognizer() {
    if (this.recognizer) {
      try { this.recognizer.remove(); } catch { /* ignore */ }
    }
    this.recognizer = new this.model.KaldiRecognizer(this.sampleRate);
    this.recognizer.setWords(true);

    // Partials stream live (no confidence). Finals arrive after a short silence
    // and carry per-word confidence. instant mode fires on partials; accurate
    // mode fires only on finals with the confidence gate.
    this.recognizer.on('partialresult', (msg) => {
      const text = msg?.result?.partial || '';
      this.emit('partial', { text });
      if (this.instant) this._scanText(text, false);
    });
    this.recognizer.on('result', (msg) => {
      const text = msg?.result?.text || '';
      this.emit('partial', { text });
      const words = (msg && msg.result && msg.result.result) || [];
      let swears = 0;
      for (const w of words) {
        const conf = typeof w.conf === 'number' ? w.conf : 1;
        this._fire(w.word, conf, text, !this.instant);
        if (this._match((w.word || '').toLowerCase())) swears++;
      }
      // Cumulative purity stats: every recognized word counts toward the
      // denominator; matched swears toward the numerator.
      this.emit('words', { total: words.length, swears });
      this.endUtterance();
    });
  }

  accept(float32, sampleRate) {
    if (!this.recognizer) return;
    this.recognizer.acceptWaveformFloat(float32, sampleRate);
  }

  dispose() {
    try { this.recognizer && this.recognizer.remove(); } catch { /* ignore */ }
    this.recognizer = null;
  }
}
