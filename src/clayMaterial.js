import * as THREE from 'three';

const W = 1024;
const H = 512;
const SAMPLES = 64;

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  return c;
}

export class ClayAppearance {
  constructor() {
    this.color = '#c26b4a';
    this.brushColor = '#c26b4a';
    this.speckleBrush = false;
    this.textures = { rings: true, speckles: false, glaze: false };

    this.canvas = makeCanvas();
    this.ctx = this.canvas.getContext('2d');
    this.baseCanvas = makeCanvas();
    this.baseCtx = this.baseCanvas.getContext('2d');
    this.paintCanvas = makeCanvas();
    this.paintCtx = this.paintCanvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.anisotropy = 4;

    this.material = new THREE.MeshPhysicalMaterial({
      map: this.texture,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.0,
      clearcoatRoughness: 0.22,
      side: THREE.DoubleSide,
    });

    this.drawBase();
    this.composite();
  }

  setColor(hex, alsoBrush = true) {
    this.color = hex;
    if (alsoBrush) this.brushColor = hex;
    this.drawBase();
    this.composite();
  }

  setBrushColor(hex) {
    this.brushColor = hex;
    this.speckleBrush = false;
  }

  setTexture(key, enabled) {
    this.textures[key] = enabled;
    this.drawBase();
    this.composite();
  }

  indexToV(index) {
    return (1 + THREE.MathUtils.clamp(index, 0, SAMPLES - 1)) / (SAMPLES + 1);
  }

  paintStroke(from, to) {
    const a = from || to;
    const b = to;
    const ux = a.u * W;
    const uy = (1 - this.indexToV(a.index ?? 1 + THREE.MathUtils.clamp(a.t, 0, 1) * (SAMPLES - 1))) * H;
    const vx = b.u * W;
    const vy = (1 - this.indexToV(b.index ?? 1 + THREE.MathUtils.clamp(b.t, 0, 1) * (SAMPLES - 1))) * H;

    let dx = vx - ux;
    if (dx > W / 2) dx -= W;
    if (dx < -W / 2) dx += W;
    const dy = vy - uy;
    const dist = Math.hypot(dx, dy);
    const avgScale = Math.min(
      ((a.scaleU ?? 1) + (b.scaleU ?? 1)) / 2,
      ((a.scaleV ?? 1) + (b.scaleV ?? 1)) / 2,
    );
    const steps = Math.max(1, Math.ceil(dist / Math.max(4, 10 * avgScale)));

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      let px = (ux + dx * f) % W;
      if (px < 0) px += W;
      const py = uy + dy * f;
      const su = THREE.MathUtils.lerp(a.scaleU ?? 1, b.scaleU ?? 1, f);
      const sv = THREE.MathUtils.lerp(a.scaleV ?? 1, b.scaleV ?? 1, f);
      this._dab(px, py, su, sv);
    }
    this.composite();
  }

  _dab(px, py, scaleU = 1, scaleV = 1) {
    const rx = 22 * scaleU;
    const ry = 17 * scaleV;
    for (const shift of [-W, 0, W]) {
      const x = px + shift;
      if (x < -rx - 4 || x > W + rx + 4) continue;
      if (this.speckleBrush) {
        this._speckleDab(x, py, scaleU, scaleV);
      } else {
        const g = this.paintCtx.createRadialGradient(x, py, 2, x, py, Math.max(rx, ry));
        g.addColorStop(0, this.brushColor);
        g.addColorStop(0.75, this.brushColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        this.paintCtx.save();
        this.paintCtx.globalAlpha = 0.85;
        this.paintCtx.fillStyle = g;
        this.paintCtx.beginPath();
        this.paintCtx.ellipse(x, py, rx, ry, 0, 0, Math.PI * 2);
        this.paintCtx.fill();
        this.paintCtx.restore();
      }
    }
  }

  _speckleDab(x, y, scaleU = 1, scaleV = 1) {
    const spread = (scaleU + scaleV) / 2;
    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 24 * spread;
      const sx = x + Math.cos(a) * r;
      const sy = y + Math.sin(a) * r * 0.75;
      const dot = (0.7 + Math.random() * 2.1) * THREE.MathUtils.clamp(spread, 0.6, 1.4);
      this.paintCtx.fillStyle = Math.random() > 0.45
        ? `rgba(45, 28, 18, ${0.18 + Math.random() * 0.35})`
        : `rgba(255, 244, 226, ${0.18 + Math.random() * 0.35})`;
      this.paintCtx.beginPath();
      this.paintCtx.arc(sx, sy, dot, 0, Math.PI * 2);
      this.paintCtx.fill();
    }
  }

  drawBase() {
    const ctx = this.baseCtx;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = this.color;
    ctx.fillRect(0, 0, W, H);

    if (this.textures.rings) {
      const rand = seededRandom(42);
      for (let y = 0; y < H; y += 3) {
        const wave = Math.sin(y * 0.22) * 0.5 + Math.sin(y * 0.07 + 1.3) * 0.5;
        const alpha = 0.04 + 0.06 * Math.abs(wave) + rand() * 0.02;
        ctx.fillStyle = wave > 0 ? `rgba(255, 246, 232, ${alpha})` : `rgba(58, 32, 20, ${alpha})`;
        ctx.fillRect(0, y, W, 1.6);
      }
    }

    if (this.textures.speckles) {
      const rand = seededRandom(1337);
      for (let i = 0; i < 2600; i++) {
        const x = rand() * W;
        const y = rand() * H;
        const r = 0.6 + rand() * 1.9;
        ctx.fillStyle = rand() > 0.45
          ? `rgba(45, 28, 18, ${0.08 + rand() * 0.2})`
          : `rgba(255, 244, 226, ${0.08 + rand() * 0.22})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.textures.glaze) {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(40, 24, 16, 0.10)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    this.material.roughness = this.textures.glaze ? 0.34 : 0.78;
    this.material.clearcoat = this.textures.glaze ? 0.9 : 0.0;
    this.material.needsUpdate = true;
  }

  composite() {
    this.ctx.clearRect(0, 0, W, H);
    this.ctx.drawImage(this.baseCanvas, 0, 0);
    this.ctx.drawImage(this.paintCanvas, 0, 0);
    this.texture.needsUpdate = true;
  }
}
