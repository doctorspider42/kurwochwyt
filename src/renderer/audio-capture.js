// Microphone capture: getUserMedia -> AudioContext -> AudioWorklet that
// forwards mono float frames, plus an AnalyserNode tap for the visualizers.

// The worklet runs on the audio thread. It accumulates ~1024-sample blocks and
// posts copies to the main thread, where they're handed to vosk. Embedded as a
// string + blob URL so there's no separate file path to resolve in a packaged
// app.
const WORKLET_SRC = `
class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buf = new Float32Array(2048);
    this._n = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0]) {
      const ch = input[0];
      for (let i = 0; i < ch.length; i++) {
        this._buf[this._n++] = ch[i];
        if (this._n === this._buf.length) {
          // transfer a copy so the audio thread keeps its buffer
          const out = this._buf.slice(0);
          this.port.postMessage(out, [out.buffer]);
          this._n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('capture-processor', CaptureProcessor);
`;

export class AudioCapture extends EventTarget {
  constructor() {
    super();
    this.context = null;
    this.stream = null;
    this.source = null;
    this.gain = null;
    this.worklet = null;
    this.analyser = null;
    this.running = false;
    this._onSamples = null;
    // User-configurable audio settings (see the Settings panel).
    this.settings = {
      deviceId: '',          // '' = system default
      gain: 1.0,             // post-mic software gain
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: true, // browser AGC — helps quiet/distant mics
    };
  }

  get sampleRate() {
    return this.context ? this.context.sampleRate : 16000;
  }

  /** List available microphones. Labels require a prior permission grant. */
  async listDevices() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'audioinput')
      .map((d) => ({ deviceId: d.deviceId, label: d.label || 'Mikrofon' }));
  }

  applySettings(partial) {
    Object.assign(this.settings, partial);
  }

  /** Live software-gain change (no restart needed). */
  setGain(v) {
    this.settings.gain = v;
    if (this.gain) this.gain.gain.value = v;
  }

  _constraints() {
    const s = this.settings;
    const audio = {
      channelCount: 1,
      echoCancellation: s.echoCancellation,
      noiseSuppression: s.noiseSuppression,
      autoGainControl: s.autoGainControl,
    };
    if (s.deviceId) audio.deviceId = { exact: s.deviceId };
    return { audio, video: false };
  }

  async start(onSamples) {
    if (this.running) return;
    if (onSamples) this._onSamples = onSamples;

    this.stream = await navigator.mediaDevices.getUserMedia(this._constraints());

    this.context = new AudioContext();
    await this.context.resume();

    const blobUrl = URL.createObjectURL(
      new Blob([WORKLET_SRC], { type: 'application/javascript' })
    );
    await this.context.audioWorklet.addModule(blobUrl);
    URL.revokeObjectURL(blobUrl);

    this.source = this.context.createMediaStreamSource(this.stream);

    // Software gain stage between mic and the rest of the graph.
    this.gain = this.context.createGain();
    this.gain.gain.value = this.settings.gain;
    this.source.connect(this.gain);

    // Analyser tap for spectrum + scope visuals.
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.78;
    this.gain.connect(this.analyser);

    this.worklet = new AudioWorkletNode(this.context, 'capture-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 0,
      channelCount: 1,
    });
    this.worklet.port.onmessage = (e) => {
      if (this._onSamples) this._onSamples(e.data, this.context.sampleRate);
    };
    this.gain.connect(this.worklet);

    this.running = true;
    this.emit('state', { running: true });
  }

  /** Restart capture to apply device/constraint changes (if currently running). */
  async restart() {
    if (!this.running) return;
    await this.stop();
    await this.start();
  }

  async stop() {
    if (!this.running) return;
    try { this.worklet && (this.worklet.port.onmessage = null); } catch {}
    try { this.source && this.source.disconnect(); } catch {}
    try { this.stream && this.stream.getTracks().forEach((t) => t.stop()); } catch {}
    try { this.context && (await this.context.close()); } catch {}
    this.context = null;
    this.stream = null;
    this.source = null;
    this.gain = null;
    this.worklet = null;
    this.analyser = null;
    this.running = false;
    this.emit('state', { running: false });
  }

  /** Current peak level [0,1] from the analyser, for VU metering. */
  getLevel() {
    if (!this.analyser) return 0;
    const buf = new Uint8Array(this.analyser.fftSize);
    this.analyser.getByteTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = Math.abs(buf[i] - 128) / 128;
      if (v > peak) peak = v;
    }
    return peak;
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
