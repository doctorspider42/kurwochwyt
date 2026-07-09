import * as THREE from 'three';

// WebGL cosmic background: a deep starfield + drifting colored nebula clouds.
// Reacts to mic level (gentle pulsing) and to swear detections (a violent
// shockwave + red flash + camera kick).

export class Cosmos {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x05020e, 0.0006);

    this.camera = new THREE.PerspectiveCamera(70, 1, 1, 4000);
    this.camera.position.z = 600;

    this.level = 0;
    this.shock = 0;          // 0..1 decaying impulse
    this.flash = 0;          // red flash amount
    this.shakeSeed = 0;
    this._t = 0;

    this._buildStars();
    this._buildNebula();

    this._onResize = this._resize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._resize();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _buildStars() {
    const COUNT = 9000;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const baseR = new Float32Array(COUNT);
    const c = new THREE.Color();
    for (let i = 0; i < COUNT; i++) {
      const r = 200 + Math.random() * 1600;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta);
      const z = r * Math.cos(phi);
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      baseR[i] = r;
      c.setHSL(0.55 + Math.random() * 0.2, 0.7, 0.6 + Math.random() * 0.3);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.starBaseR = baseR;
    this.starGeo = geo;

    // Per-star twinkle: keep an immutable copy of the base colors and give each
    // star a random phase + speed. Each frame we modulate the live color buffer
    // so the whole field shimmers continuously — visible even on a still window.
    this.starColors = colors;                  // live (mutated each frame)
    this.starColorAttr = geo.getAttribute('color');
    this.starBaseColors = colors.slice();      // pristine brightness reference
    this.starPhase = new Float32Array(COUNT);
    this.starTwSpeed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      this.starPhase[i] = Math.random() * Math.PI * 2;
      this.starTwSpeed[i] = 0.6 + Math.random() * 1.7;
    }
    this._tw = 0;
    const mat = new THREE.PointsMaterial({
      size: 3.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starMat = mat;
    this.stars = new THREE.Points(geo, mat);
    this.scene.add(this.stars);
  }

  _buildNebula() {
    this.nebulae = [];
    const palettes = [0x6a2cff, 0xff2c7a, 0x2cffe1, 0xffb52c];
    for (let n = 0; n < 4; n++) {
      const COUNT = 1400;
      const positions = new Float32Array(COUNT * 3);
      const cx = (Math.random() - 0.5) * 1400;
      const cy = (Math.random() - 0.5) * 900;
      const cz = -200 - Math.random() * 900;
      for (let i = 0; i < COUNT; i++) {
        positions[i * 3] = cx + (Math.random() - 0.5) * 600;
        positions[i * 3 + 1] = cy + (Math.random() - 0.5) * 600;
        positions[i * 3 + 2] = cz + (Math.random() - 0.5) * 400;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size: 26,
        color: palettes[n],
        transparent: true,
        opacity: 0.05,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const cloud = new THREE.Points(geo, mat);
      this.scene.add(cloud);
      this.nebulae.push({ cloud, mat, baseOpacity: 0.05 });
    }
  }

  setLevel(v) {
    this.level = v;
  }

  /** Trigger the detection reaction. */
  shockwave() {
    this.shock = 1;
    this.flash = 1;
    this.shakeSeed = Math.random() * 1000;
  }

  _resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _loop() {
    this._t += 0.0025;
    const t = this._t;

    // Slow camera drift + shake on shock.
    const shake = this.shock * 18;
    this.camera.position.x = Math.sin(t * 0.6) * 40 + (Math.sin(this.shakeSeed + t * 50) * shake);
    this.camera.position.y = Math.cos(t * 0.5) * 30 + (Math.cos(this.shakeSeed + t * 47) * shake);
    this.camera.lookAt(0, 0, 0);

    // Stars rotate; pulse outward with mic level and shock. A touch faster than
    // before so the drift reads as alive even with no mic input.
    this.stars.rotation.y += 0.0007 + this.level * 0.002;
    this.stars.rotation.x += 0.00015;
    const expand = 1 + this.level * 0.05 + this.shock * 0.35;
    this.stars.scale.setScalar(expand);

    this.starMat.size = 3.6 + this.level * 6 + this.shock * 10;

    // Continuous per-star twinkle (+ a brightness lift on mic level / shock).
    this._tw += 0.05;
    const tw = this._tw;
    const base = this.starBaseColors;
    const col = this.starColors;
    const lift = this.level * 0.5 + this.shock * 0.8;
    for (let i = 0; i < this.starPhase.length; i++) {
      const b = 0.75 + 0.55 * Math.sin(tw * this.starTwSpeed[i] + this.starPhase[i]) + lift;
      const j = i * 3;
      col[j]     = base[j]     * b;
      col[j + 1] = base[j + 1] * b;
      col[j + 2] = base[j + 2] * b;
    }
    this.starColorAttr.needsUpdate = true;

    // Nebula breathing.
    for (const n of this.nebulae) {
      n.cloud.rotation.z += 0.0006;
      n.mat.opacity = n.baseOpacity + this.level * 0.06 + this.shock * 0.18;
    }

    // Background flashes red on detection.
    const bg = new THREE.Color(0x05020e).lerp(new THREE.Color(0x2a0008), this.flash);
    this.scene.background = bg;
    this.scene.fog.color = bg;

    this.shock *= 0.92;
    this.flash *= 0.90;

    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }
}
