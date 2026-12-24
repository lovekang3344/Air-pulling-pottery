import * as THREE from 'three';

const SAMPLES = 64;
const TIP_RADIUS = 0.012;
const BREAK_RADIUS = 0.05;
const MAX_RADIUS = 1.45;
const MIN_HEIGHT = 0.85;
const MAX_HEIGHT = 2.85;
const MIN_DY = 0.004;
const SIGMA_T = 0.075;

export class Clay {
  constructor() {
    this.samples = SAMPLES;
    this.radii = new Float32Array(SAMPLES);
    this.ys = new Float32Array(SAMPLES);
    this.broken = false;
    this.reset();
  }

  get height() {
    return this.ys[SAMPLES - 1];
  }

  reset() {
    this.broken = false;
    const h = 1.35;
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / (SAMPLES - 1);
      this.ys[i] = t * h;
      const bulge = Math.sin(Math.PI * Math.pow(t, 0.82));
      const cap = Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * t)), 0.28);
      this.radii[i] = THREE.MathUtils.clamp((0.42 + 0.44 * bulge) * cap, TIP_RADIUS, MAX_RADIUS);
    }
  }

  anchorIndex(t) {
    const target = THREE.MathUtils.clamp(t, 0, 1) * this.height;
    if (target <= 0) return 0;
    for (let i = 1; i < SAMPLES; i++) {
      if (this.ys[i] >= target) {
        const span = this.ys[i] - this.ys[i - 1] || 1e-5;
        return (i - 1) + (target - this.ys[i - 1]) / span;
      }
    }
    return SAMPLES - 1;
  }

  heightAt(t) {
    const idx = this.anchorIndex(t);
    const i = Math.floor(idx);
    const j = Math.min(i + 1, SAMPLES - 1);
    return THREE.MathUtils.lerp(this.ys[i], this.ys[j], idx - i);
  }

  radiusAt(t) {
    const idx = this.anchorIndex(t);
    const i = Math.floor(idx);
    const j = Math.min(i + 1, SAMPLES - 1);
    return THREE.MathUtils.lerp(this.radii[i], this.radii[j], idx - i);
  }

  indexToT(index) {
    const i = Math.round(THREE.MathUtils.clamp(index, 0, SAMPLES - 1));
    return this.ys[i] / this.height;
  }

  deform(t, delta) {
    if (!delta || this.broken) return;
    const center = this.anchorIndex(t);
    const sigma = SIGMA_T * (SAMPLES - 1);
    for (let i = 0; i < SAMPLES; i++) {
      const d = (i - center) / sigma;
      const weight = Math.exp(-0.5 * d * d);
      this.radii[i] = THREE.MathUtils.clamp(this.radii[i] + delta * weight, TIP_RADIUS, MAX_RADIUS);
    }
    this._smoothRadii(0.18);
    this._checkBreak();
  }

  _checkBreak() {
    for (let i = 2; i < SAMPLES - 2; i++) {
      if (this.radii[i] >= BREAK_RADIUS) continue;
      let upperMass = 0;
      for (let j = i + 3; j < SAMPLES; j++) {
        upperMass = Math.max(upperMass, this.radii[j]);
      }
      if (upperMass > BREAK_RADIUS * 3) {
        this._breakAt(i);
        return;
      }
    }
  }

  _breakAt(i) {
    this.broken = true;
    const y = this.ys[i];
    const r = Math.max(this.radii[i] * 0.6, TIP_RADIUS);
    for (let j = i; j < SAMPLES; j++) {
      this.ys[j] = y + (j - i) * 1e-4;
      this.radii[j] = r;
    }
  }

  stretch(t, deltaHeight) {
    if (!deltaHeight || this.broken) return;
    const h = this.height;
    const nextH = THREE.MathUtils.clamp(h + deltaHeight, MIN_HEIGHT, MAX_HEIGHT);
    const actual = nextH - h;
    if (Math.abs(actual) < 1e-5) return;

    const center = this.anchorIndex(t);
    const sigma = SIGMA_T * (SAMPLES - 1) * 0.7;
    const oldYs = Float32Array.from(this.ys);
    const segs = SAMPLES - 1;

    const dys = new Float32Array(segs);
    const weights = new Float32Array(segs);
    let wsum = 0;
    for (let i = 0; i < segs; i++) {
      dys[i] = Math.max(oldYs[i + 1] - oldYs[i], MIN_DY);
      const d = ((i + 0.5) - center) / sigma;
      weights[i] = Math.exp(-0.5 * d * d);
      wsum += weights[i];
    }
    for (let i = 0; i < segs; i++) {
      dys[i] = Math.max(dys[i] + actual * (weights[i] / wsum), MIN_DY);
    }
    let sum = 0;
    for (let i = 0; i < segs; i++) sum += dys[i];
    const extra = Math.max(sum - MIN_DY * segs, 1e-5);
    const target = Math.max(nextH - MIN_DY * segs, 0);
    for (let i = 0; i < segs; i++) {
      dys[i] = MIN_DY + (dys[i] - MIN_DY) * (target / extra);
    }

    this.ys[0] = 0;
    for (let i = 0; i < segs; i++) this.ys[i + 1] = this.ys[i] + dys[i];

    for (let i = 0; i < SAMPLES; i++) {
      const i0 = Math.max(i - 1, 0);
      const i1 = Math.min(i + 1, SAMPLES - 1);
      const dyOld = Math.max(oldYs[i1] - oldYs[i0], 1e-4);
      const dyNew = Math.max(this.ys[i1] - this.ys[i0], 1e-4);
      const ratio = THREE.MathUtils.clamp(Math.sqrt(dyOld / dyNew), 0.45, 1.45);
      this.radii[i] = THREE.MathUtils.clamp(this.radii[i] * THREE.MathUtils.lerp(1, ratio, 0.7), MIN_RADIUS, MAX_RADIUS);
    }
    this._smoothRadii(0.15);
  }

  _smoothRadii(blend = 0.5) {
    const tmp = Float32Array.from(this.radii);
    for (let i = 1; i < SAMPLES - 1; i++) {
      const avg = (tmp[i - 1] + tmp[i + 1]) / 2;
      this.radii[i] = THREE.MathUtils.lerp(tmp[i], avg, blend);
    }
  }

  buildPoints() {
    const points = [new THREE.Vector2(0, 0)];
    for (let i = 0; i < SAMPLES; i++) {
      points.push(new THREE.Vector2(this.radii[i], this.ys[i]));
    }
    points.push(new THREE.Vector2(0, this.height));
    return points;
  }
}
