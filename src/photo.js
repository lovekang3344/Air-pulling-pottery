const W = 1080;
const H = 1920;

function drawWorkshopBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#f8efe2');
  g.addColorStop(0.52, '#f0dfc9');
  g.addColorStop(1, '#e3c9ab');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.3, H * 0.12, 10, W * 0.3, H * 0.12, W * 0.8);
  glow.addColorStop(0, 'rgba(255, 246, 228, 0.9)');
  glow.addColorStop(1, 'rgba(255, 246, 228, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
}

function drawCoverMirrored(ctx, video) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return false;
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s;
  const dh = vh * s;
  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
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

export async function takePhoto({ scene, reticle }) {
  const prevRing = scene.actionRing.visible;
  const prevReticleOpacity = reticle.style.opacity;
  scene.actionRing.visible = false;
  reticle.style.opacity = '0';

  let stream = null;
  let video = null;
  let hasPortrait = false;

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1080 }, height: { ideal: 1920 } },
      audio: false,
    });
    video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    await video.play();
    await waitForFrame(video);
  } catch {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    video = null;
  }

  try {
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d');

    if (video) {
      hasPortrait = drawCoverMirrored(ctx, video);
    }
    if (!hasPortrait) {
      drawWorkshopBackground(ctx);
    } else {
      const wash = ctx.createLinearGradient(0, H * 0.4, 0, H);
      wash.addColorStop(0, 'rgba(243, 230, 214, 0)');
      wash.addColorStop(1, 'rgba(243, 230, 214, 0.28)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);
    }

    scene.render();
    const src = scene.renderer.domElement;
    const scale = Math.min(W / src.width, (H * 0.7) / src.height);
    const dw = src.width * scale;
    const dh = src.height * scale;
    ctx.drawImage(src, (W - dw) / 2, H * 0.26, dw, dh);

    ctx.fillStyle = 'rgba(74, 52, 42, 0.72)';
    ctx.font = '600 34px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('空气捏陶', W / 2, H - 96);

    const ok = await download(out);
    return { saved: ok, withPortrait: hasPortrait };
  } finally {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    scene.actionRing.visible = prevRing;
    reticle.style.opacity = prevReticleOpacity;
  }
}
