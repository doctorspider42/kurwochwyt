// Shared detector logic for the recognition engine: the swear matching rules,
// per-utterance dedup, cooldown and the event surface. The engine subclass
// (Vosk) implements load()/accept() and feeds recognized tokens into _fire().

// Strong stems — kept short so they cover the whole inflection family.
export const DEFAULT_STEMS = [
  'kurw',    // kurwa, kurwy, kurwami, skurwysyn, wkurw…
  'jeb',     // jebać, jebany, zajebać, najebany, wyjebać…
  'pierdol', // pierdolić, rozpierdol, opierdol…
  'pierdal', // spierdalaj, wypierdalaj…
  'chuj', 'huj',
  'pizd',    // pizda, spizdolić…
  'cwel',
  'ciul',
  'dziwk',   // dziwka
  'gówn', 'gown', // gówno
];

export class BaseDetector extends EventTarget {
  constructor() {
    super();
    // Matching config. Detection is stem-based on full Polish recognition:
    // each recognized token is matched by "contains a trigger stem".
    this.stems = [...DEFAULT_STEMS];
    this.cooldownMs = 700;
    this.minConf = 0.5;          // confidence gate (accurate mode only)
    this.instant = true;         // fire on partials vs final-only
    this.sampleRate = 16000;
    this._lastHit = new Map();
    this._firedInUtterance = new Set();
    this._ready = false;
  }

  get ready() { return this._ready; }

  // --- config setters (UI-driven) ---
  setStems(stems) { this.stems = stems.map((s) => s.trim().toLowerCase()).filter(Boolean); }
  setCooldown(ms) { this.cooldownMs = ms; }
  setMatchThreshold(v) { this.minConf = Math.max(0, Math.min(1, v)); }
  setInstant(on) { this.instant = !!on; }
  setSampleRate(sr) { if (sr) this.sampleRate = sr; }

  // Returns the matched trigger stem, or null.
  _match(token) {
    for (const stem of this.stems) if (token.includes(stem)) return stem;
    return null;
  }

  /**
   * Try to fire on one recognized word.
   * @param conf  number | null (null = no confidence available, e.g. partial)
   * @param gate  apply the confidence threshold (accurate mode)
   */
  _fire(rawWord, conf, text, gate) {
    const tok = (rawWord || '').toLowerCase();
    const trigger = this._match(tok);
    if (!trigger) return;
    if (this._firedInUtterance.has(trigger)) return;        // one boom per utterance
    if (gate && conf < this.minConf) {
      this.emit('rejected', { word: tok, conf });
      return;
    }
    const now = performance.now();
    const last = this._lastHit.get(trigger) || 0;
    if (now - last < this.cooldownMs) return;               // anti machine-gun
    this._lastHit.set(trigger, now);
    this._firedInUtterance.add(trigger);
    this.emit('swear', { word: tok, trigger, conf, text });
  }

  /** Scan a chunk of text token-by-token (used for instant / windowed paths). */
  _scanText(text, gate) {
    // Split on anything that isn't a letter so punctuation doesn't break
    // exact-word matches like "kurwa,".
    for (const tok of (text || '').toLowerCase().split(/[^\p{L}]+/u).filter(Boolean)) {
      this._fire(tok, null, text, gate);
    }
  }

  endUtterance() { this._firedInUtterance.clear(); }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
}
