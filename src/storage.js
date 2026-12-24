const KEY = 'air-clay-state-v1';
const DEBOUNCE = 600;

function toArray(typed) {
  return Array.from(typed, (v) => Math.round(v * 10000) / 10000);
}

export class ClayStorage {
  constructor({ clay, appearance, onPaintRestored }) {
    this.clay = clay;
    this.appearance = appearance;
    this.onPaintRestored = onPaintRestored;
    this.timer = 0;
  }

  scheduleSave() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.save(), DEBOUNCE);
  }

  save() {
    try {
      const state = {
        ys: toArray(this.clay.ys),
        radii: toArray(this.clay.radii),
        color: this.appearance.color,
        brushColor: this.appearance.brushColor,
        speckleBrush: this.appearance.speckleBrush,
        textures: this.appearance.textures,
        paint: this.appearance.paintCanvas.toDataURL('image/png'),
      };
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('[空气捏陶] 保存失败:', err);
    }
  }

  clear() {
    clearTimeout(this.timer);
    try {
      localStorage.removeItem(KEY);
    } catch (err) {
      console.warn('[空气捏陶] 清除缓存失败:', err);
    }
  }

  restore() {
    let state;
    try {
      state = JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      return false;
    }
    if (!state || !Array.isArray(state.ys) || !Array.isArray(state.radii)) return false;
    if (state.ys.length !== this.clay.samples || state.radii.length !== this.clay.samples) return false;
    if (!state.ys.every(Number.isFinite) || !state.radii.every(Number.isFinite)) return false;

    this.clay.ys.set(state.ys);
    this.clay.radii.set(state.radii);
    this.clay.broken = false;

    if (typeof state.color === 'string') this.appearance.color = state.color;
    if (typeof state.brushColor === 'string') this.appearance.brushColor = state.brushColor;
    if (typeof state.speckleBrush === 'boolean') this.appearance.speckleBrush = state.speckleBrush;
    if (state.textures && typeof state.textures === 'object') {
      Object.assign(this.appearance.textures, state.textures);
    }
    this.appearance.drawBase();

    if (typeof state.paint === 'string' && state.paint.startsWith('data:image/png')) {
      const img = new Image();
      img.onload = () => {
        this.appearance.paintCtx.clearRect(0, 0, this.appearance.paintCanvas.width, this.appearance.paintCanvas.height);
        this.appearance.paintCtx.drawImage(img, 0, 0);
        this.appearance.composite();
        this.onPaintRestored?.();
      };
      img.src = state.paint;
    } else {
      this.appearance.composite();
    }
    return true;
  }
}
