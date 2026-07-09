// Ominous buzz synthesized entirely in Web Audio — no sample files needed.
// A detuned low cluster + a downward pitch sweep + bandpassed noise burst gives
// a dread-inducing "BWOOM"/horror-sting that lands when a swear is detected.

export class Buzzer {
  constructor() {
    this.context = null;
    this.master = null;
    this.volume = 0.9;
  }

  _ensure() {
    if (this.context) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(this.context.destination);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  async resume() {
    this._ensure();
    if (this.context.state === 'suspended') await this.context.resume();
  }

  /** Fire the ominous sting. */
  buzz() {
    this._ensure();
    const ctx = this.context;
    const t = ctx.currentTime;
    const dur = 1.6;

    const bus = ctx.createGain();
    bus.gain.value = 1;
    bus.connect(this.master);

    // Slight distortion for menace.
    const shaper = ctx.createWaveShaper();
    shaper.curve = this._distortionCurve(40);
    shaper.oversample = '4x';
    shaper.connect(bus);

    // 1) Detuned low drone cluster.
    const baseFreqs = [55, 55.6, 82.4, 110];
    baseFreqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g).connect(shaper);
      osc.start(t);
      osc.stop(t + dur);
    });

    // 2) Downward "doom" pitch sweep.
    const sweep = ctx.createOscillator();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(420, t);
    sweep.frequency.exponentialRampToValueAtTime(48, t + dur * 0.9);
    const sweepGain = ctx.createGain();
    sweepGain.gain.setValueAtTime(0.0001, t);
    sweepGain.gain.exponentialRampToValueAtTime(0.35, t + 0.06);
    sweepGain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(200, t + dur);
    sweep.connect(sweepGain).connect(lp).connect(shaper);
    sweep.start(t);
    sweep.stop(t + dur);

    // 3) Noise impact burst at the very front.
    const noiseDur = 0.5;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * noiseDur, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 220;
    bp.Q.value = 0.7;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.6, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + noiseDur);
    noise.connect(bp).connect(noiseGain).connect(bus);
    noise.start(t);
  }

  _distortionCurve(amount) {
    const n = 256;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }
}
