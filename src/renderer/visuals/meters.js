// VST-style meters drawn from the AnalyserNode: a frequency spectrum bar
// display and an oscilloscope waveform. Both render to small 2D canvases inside
// the control panel.

export class Meters {
  constructor(spectrumCanvas, scopeCanvas, getAnalyser) {
    this.spectrumCanvas = spectrumCanvas;
    this.scopeCanvas = scopeCanvas;
    this.getAnalyser = getAnalyser;
    this.sctx = spectrumCanvas.getContext('2d');
    this.octx = scopeCanvas.getContext('2d');
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    for (const c of [this.spectrumCanvas, this.scopeCanvas]) {
      c.width = c.clientWidth * dpr;
      c.height = c.clientHeight * dpr;
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  _drawSpectrum(analyser) {
    const ctx = this.sctx;
    const W = this.spectrumCanvas.clientWidth;
    const H = this.spectrumCanvas.clientHeight;
    ctx.clearRect(0, 0, W, H);
    if (!analyser) return;
    const bins = analyser.frequencyBinCount;
    const data = new Uint8Array(bins);
    analyser.getByteFrequencyData(data);

    // Reserve a strip at the bottom for the frequency axis.
    const axisH = 18;
    const plotH = H - axisH;
    const nyquist = (analyser.context && analyser.context.sampleRate)
      ? analyser.context.sampleRate / 2 : 24000;

    // The bars span the full bin range, so x maps linearly to 0..nyquist.
    const freqToX = (f) => (f / nyquist) * W;

    // Faint vertical gridlines behind the bars at each labelled frequency.
    const step = this._niceFreqStep(nyquist);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    for (let f = step; f < nyquist; f += step) {
      const x = Math.round(freqToX(f)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, plotH);
    }
    ctx.stroke();

    // Spectrum bars (drawn in the plot area above the axis).
    const bars = 64;
    const binStep = Math.floor(bins / bars);
    const bw = W / bars;
    for (let i = 0; i < bars; i++) {
      let sum = 0;
      for (let j = 0; j < binStep; j++) sum += data[i * binStep + j];
      const v = sum / binStep / 255;
      const bh = Math.pow(v, 0.8) * plotH;
      const hue = 280 - (i / bars) * 200;
      const grad = ctx.createLinearGradient(0, plotH, 0, plotH - bh);
      grad.addColorStop(0, `hsla(${hue}, 90%, 55%, 0.95)`);
      grad.addColorStop(1, `hsla(${hue + 40}, 100%, 70%, 0.95)`);
      ctx.fillStyle = grad;
      ctx.fillRect(i * bw + 1, plotH - bh, bw - 2, bh);
    }

    // Frequency axis: baseline, ticks and readable kHz labels.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, plotH, W, axisH);
    ctx.strokeStyle = 'rgba(176,107,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, plotH + 0.5);
    ctx.lineTo(W, plotH + 0.5);
    ctx.stroke();

    ctx.font = '600 10px Segoe UI, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cdbff5';
    ctx.strokeStyle = 'rgba(44,255,225,0.7)';
    for (let f = 0; f <= nyquist + 1; f += step) {
      let x = freqToX(f);
      // ticks
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, plotH);
      ctx.lineTo(Math.round(x) + 0.5, plotH + 4);
      ctx.stroke();
      // labels — keep the first/last fully inside the canvas
      ctx.textAlign = f === 0 ? 'left' : (x > W - 12 ? 'right' : 'center');
      if (f === 0) x += 2;
      else if (x > W - 12) x = W - 2;
      ctx.fillText(this._fmtFreq(f), x, plotH + 11);
    }
  }

  // Pick a "nice" axis step (Hz) so the axis shows ~6 labels.
  _niceFreqStep(nyquist) {
    const candidates = [500, 1000, 2000, 2500, 5000, 10000];
    for (const s of candidates) if (nyquist / s <= 6) return s;
    return 10000;
  }

  _fmtFreq(hz) {
    if (hz === 0) return '0';
    const k = hz / 1000;
    return (Number.isInteger(k) ? k : k.toFixed(1)) + 'k';
  }

  _drawScope(analyser) {
    const ctx = this.octx;
    const W = this.scopeCanvas.clientWidth;
    const H = this.scopeCanvas.clientHeight;
    ctx.clearRect(0, 0, W, H);
    if (!analyser) return;
    const len = analyser.fftSize;
    const data = new Uint8Array(len);
    analyser.getByteTimeDomainData(data);

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#2cffe1';
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#2cffe1';
    ctx.beginPath();
    for (let i = 0; i < len; i++) {
      const x = (i / len) * W;
      const y = (data[i] / 255) * H;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  _loop() {
    const analyser = this.getAnalyser();
    this._drawSpectrum(analyser);
    this._drawScope(analyser);
    requestAnimationFrame(this._loop);
  }
}
