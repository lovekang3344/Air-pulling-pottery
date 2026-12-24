export const SWATCHES = [
  { name: '陶红', hex: '#c26b4a' },
  { name: '米白', hex: '#e8dcc8' },
  { name: '灰陶', hex: '#8f8b84' },
  { name: '黑陶', hex: '#3b3633' },
  { name: '青瓷', hex: '#9dbdb2' },
  { name: '赭石', hex: '#a85a38' },
  { name: '靛蓝', hex: '#4f6885' },
  { name: '抹茶', hex: '#8fa07a' },
];

const TEXTURES = [
  { key: 'rings', name: '拉坯旋纹', desc: '一圈圈手工拉坯的痕迹' },
  { key: 'speckles', name: '颗粒斑点', desc: '整件陶坯均匀铺满矿物点' },
  { key: 'glaze', name: '釉面光泽', desc: '温润透亮的釉感' },
];

import { comicMarkup } from './comic.js';

export class UI {
  constructor({ appearance, onHandToggle, onPhoto, onModeChange, onChange }) {
    this.appearance = appearance;
    this.onHandToggle = onHandToggle;
    this.onPhoto = onPhoto;
    this.onModeChange = onModeChange;
    this.onChange = onChange;
    this.pointerMode = 'sculpt';

    this.status = document.getElementById('status');
    this.toast = document.getElementById('toast');
    this.reticle = document.getElementById('reticle');
    this.handToggle = document.getElementById('hand-toggle');
    this.handToggleLabel = document.getElementById('hand-toggle-label');
    this.modeBtn = document.getElementById('btn-mode');
    this.modeLabel = document.getElementById('mode-label');
    this.intro = document.getElementById('intro');
    this.panels = {
      color: document.getElementById('panel-color'),
      texture: document.getElementById('panel-texture'),
    };

    this.swatches = [];
    this.speckleItem = null;
    this._buildSwatches();
    this._buildBrushToggles();
    this._buildTextures();
    document.getElementById('comic-steps').innerHTML = comicMarkup();
    this._bind();
    this.syncBrush();
    this.syncTextures();
  }

  _buildSwatches() {
    const host = document.getElementById('swatches');
    SWATCHES.forEach(({ name, hex }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch';
      btn.style.background = hex;
      btn.title = name;
      btn.setAttribute('aria-label', name);
      btn.addEventListener('click', () => {
        this.appearance.setBrushColor(hex);
        document.getElementById('custom-color').value = hex;
        this.syncBrush();
        this.onChange?.();
      });
      host.appendChild(btn);
      this.swatches.push({ hex, btn });
    });

    document.getElementById('custom-color').addEventListener('input', (e) => {
      this.appearance.setBrushColor(e.target.value);
      this.syncBrush();
      this.onChange?.();
    });
  }

  _buildBrushToggles() {
    const host = document.getElementById('brush-toggles');
    this.speckleItem = document.createElement('div');
    this.speckleItem.className = 'texture-item brush';
    this.speckleItem.innerHTML = '<div><strong>颗粒笔</strong><small>握拳涂写时撒颗粒，而不是涂颜色</small></div><span class="switch"></span>';
    this.speckleItem.addEventListener('click', () => {
      this.appearance.speckleBrush = !this.appearance.speckleBrush;
      this.syncBrush();
      this.onChange?.();
    });
    host.appendChild(this.speckleItem);
  }

  _buildTextures() {
    const host = document.getElementById('texture-toggles');
    this.textureItems = [];
    TEXTURES.forEach(({ key, name, desc }) => {
      const item = document.createElement('div');
      item.className = 'texture-item' + (this.appearance.textures[key] ? ' on' : '');
      item.innerHTML = `<div><strong>${name}</strong><small>${desc}</small></div><span class="switch"></span>`;
      item.addEventListener('click', () => {
        const next = !this.appearance.textures[key];
        this.appearance.setTexture(key, next);
        item.classList.toggle('on', next);
        this.onChange?.();
      });
      host.appendChild(item);
      this.textureItems.push({ key, item });
    });
  }

  _bind() {
    document.getElementById('btn-color').addEventListener('click', () => this.togglePanel('color'));
    document.getElementById('btn-texture').addEventListener('click', () => this.togglePanel('texture'));
    document.getElementById('btn-base-color').addEventListener('click', () => {
      this.appearance.setColor(this.appearance.brushColor, false);
      this.closePanels();
      this.showToast('已把当前颜色铺满整件');
    });
    document.getElementById('btn-photo').addEventListener('click', () => {
      this.closePanels();
      this.onPhoto();
    });
    this.modeBtn.addEventListener('click', () => {
      this.setPointerMode(this.pointerMode === 'sculpt' ? 'paint' : 'sculpt');
      this.onModeChange?.(this.pointerMode);
    });
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closePanels()));
    this.handToggle.addEventListener('click', () => this.onHandToggle());
    document.getElementById('btn-guide').addEventListener('click', () => {
      this.closePanels();
      this.intro.hidden = false;
    });
    document.getElementById('btn-reset').addEventListener('click', () => this.onReset?.());

    document.getElementById('intro-start').addEventListener('click', () => {
      this.hideIntro();
      this.setStatus('按住屏幕拖动即可塑形');
    });
    document.getElementById('intro-hand').addEventListener('click', async () => {
      this.hideIntro();
      await this.onHandToggle();
    });
  }

  setPointerMode(mode) {
    this.pointerMode = mode;
    this.modeLabel.textContent = mode === 'paint' ? '上色' : '塑形';
    this.modeBtn.classList.toggle('active', mode === 'paint');
  }

  syncBrush() {
    const current = this.appearance.brushColor.toLowerCase();
    this.swatches.forEach(({ hex, btn }) => {
      btn.classList.toggle('selected', hex.toLowerCase() === current);
    });
    this.speckleItem.classList.toggle('on', this.appearance.speckleBrush);
    document.getElementById('custom-color').value = this.appearance.color;
  }

  syncTextures() {
    this.textureItems?.forEach(({ key, item }) => {
      item.classList.toggle('on', !!this.appearance.textures[key]);
    });
  }

  brushName() {
    if (this.appearance.speckleBrush) return '颗粒笔';
    const hit = SWATCHES.find((s) => s.hex.toLowerCase() === this.appearance.brushColor.toLowerCase());
    return hit ? `${hit.name}画笔` : '自定义画笔';
  }

  togglePanel(name) {
    const target = this.panels[name];
    const willOpen = target.hidden;
    this.closePanels();
    target.hidden = !willOpen;
  }

  closePanels() {
    Object.values(this.panels).forEach((p) => { p.hidden = true; });
  }

  hideIntro() {
    this.intro.hidden = true;
  }

  setStatus(text, active = false) {
    if (this.status.textContent !== text) this.status.textContent = text;
    this.status.classList.toggle('active', active);
  }

  setHandState(state) {
    this.handToggle.classList.toggle('on', state === 'on');
    this.handToggle.classList.toggle('loading', state === 'loading');
    this.handToggleLabel.textContent = state === 'on' ? '手势已开启' : state === 'loading' ? '正在加载…' : '开启手势';
  }

  showToast(text, ms = 2600) {
    this.toast.textContent = text;
    this.toast.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { this.toast.hidden = true; }, ms);
  }

  updateReticle(cmd) {
    this.reticle.classList.toggle('visible', cmd.visible);
    this.reticle.classList.toggle('grabbing', cmd.active || cmd.paint);
    if (cmd.visible) {
      this.reticle.style.left = `${cmd.focusX * window.innerWidth}px`;
      this.reticle.style.top = `${cmd.focusY * window.innerHeight}px`;
    }
  }
}
