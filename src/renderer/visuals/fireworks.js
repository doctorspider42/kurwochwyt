// 2D overlay canvas: fireworks particle bursts + a screen flash, layered on top
// of the WebGL cosmos. Triggered on each swear detection.

export class Fireworks {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.flash = 0;
    this._resize();
    window.addEventListener('resize', () => this._resize());
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _resize() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.canvas.width = this.canvas.clientWidth * dpr;
    this.canvas.height = this.canvas.clientHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  get w() { return this.canvas.clientWidth; }
  get h() { return this.canvas.clientHeight; }

  /** Launch several bursts and flash the screen. */
  blast() {
    this.flash = 1;
    const bursts = 4 + Math.floor(Math.random() * 3);
    for (let b = 0; b < bursts; b++) {
      const x = this.w * (0.2 + Math.random() * 0.6);
      const y = this.h * (0.2 + Math.random() * 0.5);
      const hue = Math.floor(Math.random() * 360);
      this._burst(x, y, hue);
    }
  }

  _burst(x, y, hue) {
    const n = 90 + Math.floor(Math.random() * 60);
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n + Math.random() * 0.2;
      const speed = 2 + Math.random() * 7;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.008 + Math.random() * 0.02,
        hue: hue + (Math.random() * 40 - 20),
        size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  _loop() {
    const ctx = this.ctx;
    if (this.particles.length || this.flash > 0.01) {
      // Trailing fade — only while there's something on the overlay. The fill is
      // semi-opaque, so running it every idle frame would build up into a solid
      // layer that hides the cosmos behind this canvas.
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(5, 2, 14, 0.22)';
      ctx.fillRect(0, 0, this.w, this.h);
    } else {
      // Idle — keep the overlay fully transparent so the starfield shows through.
      ctx.clearRect(0, 0, this.w, this.h);
    }

    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 0.06;            // gravity
      p.vx *= 0.99;
      p.vy *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.fillStyle = `hsla(${p.hue}, 100%, ${50 + p.life * 30}%, ${p.life})`;
      ctx.arc(p.x, p.y, p.size * (0.5 + p.life), 0, Math.PI * 2);
      ctx.fill();
    }

    // Red detection flash.
    if (this.flash > 0.01) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(255, 30, 60, ${this.flash * 0.35})`;
      ctx.fillRect(0, 0, this.w, this.h);
      this.flash *= 0.88;
    }

    requestAnimationFrame(this._loop);
  }
}
