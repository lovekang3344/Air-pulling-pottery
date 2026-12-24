const W = 1080;
const H = 1920;

function drawWorkshopBackground(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f8efe2');
  g.addColorStop(0.52, '#f0dfc9');
  g.addColorStop(1, '#e3c9ab');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.3, h * 0.12, 10, w * 0.3, h * 0.12, w * 0.8);
  glow.addColorStop(0, 'rgba(255, 246, 228, 0.9)');
  glow.addColorStop(1, 'rgba(255, 246, 228, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawCoverMirrored(ctx, video, w, h) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;
  const s = Math.max(w / vw, h / vh);
  const dw = vw * s;
  const dh = vh * s;
  ctx.save();
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.restore();
  return true;
}

function waitForFrame(video) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('摄像头画面等待超时')), 3500);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    if (video.readyState >= 2 && video.videoWidth) return done();
    video.addEventListener('loadeddata', done, { once: true });
  });
}

function download(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      a.href = url;
      a.download = `空气捏陶-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      resolve(true);
    }, 'image/png');
  });
}

function composite(ctx, w, h, video, scene, placement) {
  let hasPortrait = false;
  if (video && video.readyState >= 2) {
    hasPortrait = drawCoverMirrored(ctx, video, w, h);
  }
  if (!hasPortrait) {
    drawWorkshopBackground(ctx, w, h);
  } else {
    const wash = ctx.createLinearGradient(0, h * 0.4, 0, h);
    wash.addColorStop(0, 'rgba(243, 230, 214, 0)');
    wash.addColorStop(1, 'rgba(243, 230, 214, 0.28)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
  }

  const src = scene.renderer.domElement;
  const base = Math.min(w / src.width, (h * 0.72) / src.height);
  const s = base * placement.scale;
  const dw = src.width * s;
  const dh = src.height * s;
  ctx.drawImage(src, placement.x * w - dw / 2, placement.y * h - dh / 2, dw, dh);

  ctx.fillStyle = 'rgba(74, 52, 42, 0.72)';
  ctx.font = `600 ${Math.round(w * 0.031)}px -apple-system, "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('空气捏陶', w / 2, h - w * 0.09);
  return hasPortrait;
}

export class PhotoPreview {
  constructor({ scene, onStateChange, onSaved }) {
    this.scene = scene;
    this.onStateChange = onStateChange;
    this.onSaved = onSaved;
    this.modal = document.getElementById('photo-modal');
    this.canvas = document.getElementById('photo-preview');
    this.ctx = this.canvas.getContext('2d');
    this.scaleInput = document.getElementById('photo-scale');
    this.placement = { x: 0.5, y: 0.6, scale: 0.7 };
    this.stream = null;
    this.video = null;
    this.raf = 0;
    this.dragging = false;
    this.canvas.width = 540;
    this.canvas.height = 960;

    this.scaleInput.addEventListener('input', (e) => {
      this.placement.scale = parseFloat(e.target.value);
    });
    document.getElementById('photo-cancel').addEventListener('click', () => this.close());
    document.getElementById('photo-save').addEventListener('click', () => this.save());
    this._bindDrag();
  }

  _bindDrag() {
    const toNorm = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / r.width,
        y: (e.clientY - r.top) / r.height,
      };
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      const p = toNorm(e);
      this.placement.x = Math.max(0.15, Math.min(0.85, p.x));
      this.placement.y = Math.max(0.15, Math.min(0.85, p.y));
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const p = toNorm(e);
      this.placement.x = Math.max(0.15, Math.min(0.85, p.x));
      this.placement.y = Math.max(0.15, Math.min(0.85, p.y));
    });
    const stop = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
  }

  async open() {
    this.placement = { x: 0.5, y: 0.6, scale: 0.7 };
    this.scaleInput.value = '0.7';
    this.modal.hidden = false;
    this.onStateChange?.(true);
    this._loop();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } },
        audio: false,
      });
      this.video = document.createElement('video');
      this.video.autoplay = true;
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.srcObject = this.stream;
      await this.video.play();
      await waitForFrame(this.video);
    } catch {
      this._stopStream();
    }
  }

  _loop() {
    composite(this.ctx, this.canvas.width, this.canvas.height, this.video, this.scene, this.placement);
    this.raf = requestAnimationFrame(() => this._loop());
  }

  async save() {
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const hasPortrait = composite(out.getContext('2d'), W, H, this.video, this.scene, this.placement);
    await download(out);
    this.close();
    this.onSaved?.(hasPortrait);
  }

  _stopStream() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video = null;
  }

  close() {
    cancelAnimationFrame(this.raf);
    this._stopStream();
    this.modal.hidden = true;
    this.onStateChange?.(false);
  }
}
