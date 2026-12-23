const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const PINCH_ENTER = 0.42;
const PINCH_EXIT = 0.60;
const PINCH_CONFIRM = 3;
const MAX_STEP_RADIUS = 0.12;
const MAX_STEP_HEIGHT = 0.06;
const HAND_RADIUS_SENS = 1.5;
const HAND_HEIGHT_SENS = 1.8;
const POINTER_RADIUS_SENS = 1.35;
const POINTER_HEIGHT_SENS = 1.6;

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function isCurled(lm, tip, mcp) {
  return dist(lm[tip], lm[0]) < dist(lm[mcp], lm[0]) * 1.30;
}

function isFist(lm) {
  return isCurled(lm, 12, 9) && isCurled(lm, 16, 13) && isCurled(lm, 20, 17);
}

function isPinchPose(lm) {
  return !isCurled(lm, 12, 9) || !isCurled(lm, 16, 13);
}

const CAMERA_ERROR_TEXT = {
  NotAllowedError: '摄像头权限被拒绝，请点地址栏左侧摄像头图标改为允许',
  PermissionDeniedError: '摄像头权限被拒绝，请点地址栏左侧摄像头图标改为允许',
  NotFoundError: '没有检测到摄像头设备，可先用手指拖动塑形',
  DevicesNotFoundError: '没有检测到摄像头设备，可先用手指拖动塑形',
  NotReadableError: '摄像头被其他程序占用，请关闭视频软件后重试',
  TrackStartError: '摄像头被其他程序占用，请关闭视频软件后重试',
  OverconstrainedError: '摄像头分辨率不受支持，请重试',
  SecurityError: '浏览器安全策略禁止访问摄像头',
};

export class GestureController {
  constructor({ canvas, scene, onModeChange }) {
    this.canvas = canvas;
    this.scene = scene;
    this.onModeChange = onModeChange;

    this.mode = 'pointer';
    this.pointerMode = 'sculpt';
    this.gesture = 'idle';
    this.blocked = false;
    this.pinchFrames = 0;
    this.active = false;
    this.painting = false;
    this.visible = false;
    this.focusX = 0.5;
    this.focusY = 0.5;
    this.prevX = 0.5;
    this.prevY = 0.5;
    this.grabSide = 1;
    this.actionT = 0.5;
    this.grabIndex = 0;
    this.lastPaintUV = null;

    this.command = {
      active: false,
      anchorT: null,
      paint: false,
      paintFrom: null,
      paintTo: null,
      visible: false,
      dRadius: 0,
      dHeight: 0,
      t: 0.5,
      focusX: 0.5,
      focusY: 0.5,
      kind: 'idle',
      mode: 'pointer',
    };

    this.landmarker = null;
    this.video = null;
    this.stream = null;
    this.lastVideoTime = -1;

    this._setupPointer();
  }

  setPointerMode(mode) {
    this.pointerMode = mode;
    this.active = false;
    this.painting = false;
    this.lastPaintUV = null;
  }

  _setupPointer() {
    const toNorm = (e) => ({
      x: e.clientX / window.innerWidth,
      y: e.clientY / window.innerHeight,
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'pointer') return;
      const p = toNorm(e);
      this.canvas.setPointerCapture(e.pointerId);
      this.visible = true;
      this.focusX = p.x;
      this.focusY = p.y;
      if (this.pointerMode === 'paint') {
        this.painting = true;
        this.lastPaintUV = null;
      } else {
        this.active = true;
        this.prevX = p.x;
        this.prevY = p.y;
        this.grabSide = p.x >= 0.5 ? 1 : -1;
        this.actionT = this._tFromY(p.y);
        this.grabIndex = Math.round(this.scene.clay.anchorIndex(this.actionT));
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (this.mode !== 'pointer') return;
      const p = toNorm(e);
      this.visible = true;
      this.focusX = p.x;
      this.focusY = p.y;
      if (this.active) this.actionT = this._tFromY(p.y);
    });

    const stop = () => {
      if (this.mode !== 'pointer') return;
      this.active = false;
      this.painting = false;
      this.lastPaintUV = null;
      this.visible = false;
    };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
    this.canvas.addEventListener('pointerleave', stop);
  }

  _tFromY(y) {
    const { top, bottom } = this.scene.clayVerticalRange();
    return Math.max(0, Math.min(1, (bottom - y) / Math.max(bottom - top, 0.05)));
  }

  async enableHand() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('当前页面不是安全上下文（需 HTTPS 或 localhost），浏览器禁用了摄像头');
    }
    if (!this.stream) {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch (err) {
        const text = CAMERA_ERROR_TEXT[err?.name] || `无法打开摄像头（${err?.name || '未知错误'}）`;
        const wrapped = new Error(text);
        wrapped.original = err;
        throw wrapped;
      }
      this.stream = stream;
      this.video = document.createElement('video');
      this.video.autoplay = true;
      this.video.playsInline = true;
      this.video.muted = true;
      this.video.srcObject = this.stream;
      await this.video.play();
    }
    if (!this.landmarker) {
      try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
        try {
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        } catch {
          this.landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        }
      } catch (err) {
        this.disableHand();
        const wrapped = new Error('手势模型加载失败，请检查网络能否访问 jsDelivr 与 Google CDN');
        wrapped.original = err;
        throw wrapped;
      }
    }
    this.mode = 'hand';
    this.active = false;
    this.painting = false;
    this.onModeChange?.('hand');
  }

  disableHand() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video = null;
    this.gesture = 'idle';
    this.pinchFrames = 0;
    this.active = false;
    this.painting = false;
    this.lastPaintUV = null;
    this.visible = false;
    this.mode = 'pointer';
    this.onModeChange?.('pointer');
  }

  poll() {
    const cmd = this.command;
    cmd.active = false;
    cmd.anchorT = null;
    cmd.paint = false;
    cmd.paintFrom = null;
    cmd.paintTo = null;
    cmd.visible = false;
    cmd.dRadius = 0;
    cmd.dHeight = 0;
    cmd.kind = 'idle';
    cmd.mode = this.mode;

    if (this.mode === 'pointer') {
      cmd.visible = this.visible;
      cmd.focusX = this.focusX;
      cmd.focusY = this.focusY;
      if (this.painting) {
        const uv = this.scene.paintUVFromScreen(this.focusX, this.focusY);
        cmd.paint = true;
        cmd.paintFrom = this.lastPaintUV;
        cmd.paintTo = uv;
        cmd.t = uv.t;
        cmd.kind = 'paint';
        this.lastPaintUV = uv;
      } else if (this.active) {
        const dx = this.focusX - this.prevX;
        const dy = this.focusY - this.prevY;
        cmd.dRadius = dx * this.grabSide * POINTER_RADIUS_SENS;
        cmd.dHeight = -dy * POINTER_HEIGHT_SENS;
        cmd.t = this.actionT;
        cmd.anchorT = this.scene.clay.indexToT(this.grabIndex);
        cmd.active = true;
        cmd.kind = this._kindOf(cmd.dRadius, cmd.dHeight);
        this.prevX = this.focusX;
        this.prevY = this.focusY;
      } else {
        cmd.t = this._tFromY(this.focusY);
      }
      return cmd;
    }

    if (!this.landmarker || !this.video || this.video.readyState < 2) return cmd;
    if (this.video.currentTime === this.lastVideoTime) return cmd;
    this.lastVideoTime = this.video.currentTime;

    let result;
    try {
      result = this.landmarker.detectForVideo(this.video, performance.now());
    } catch {
      return cmd;
    }
    const lm = result.landmarks?.[0];
    if (!lm) {
      this.gesture = 'idle';
      this.blocked = false;
      this.pinchFrames = 0;
      this.active = false;
      this.painting = false;
      this.lastPaintUV = null;
      return cmd;
    }

    const fist = isFist(lm);
    const palm = dist(lm[0], lm[9]) || 0.001;
    const pinch = dist(lm[4], lm[8]) / palm;
    const pinchFocusX = 1 - (lm[4].x + lm[8].x) / 2;
    const pinchFocusY = (lm[4].y + lm[8].y) / 2;
    const openHand = !fist && pinch > PINCH_EXIT;

    cmd.visible = true;
    cmd.focusX = pinchFocusX;
    cmd.focusY = pinchFocusY;

    if (openHand) {
      this.gesture = 'idle';
      this.blocked = false;
      this.pinchFrames = 0;
    } else if (fist) {
      this.gesture = 'fist';
      this.blocked = true;
      this.pinchFrames = 0;
    } else if (this.gesture === 'fist') {
      this.gesture = 'idle';
      this.pinchFrames = 0;
    } else if (this.gesture === 'pinch') {
      // 保持捏合塑形，直到张开手掌（由 openHand 退出）
    } else if (!this.blocked && pinch < PINCH_ENTER && isPinchPose(lm)) {
      this.pinchFrames++;
      if (this.pinchFrames >= PINCH_CONFIRM) {
        this.gesture = 'pinch';
      }
    } else {
      this.pinchFrames = 0;
    }

    if (this.gesture === 'fist') {
      this.active = false;
      const uv = this.scene.paintUVFromScreen(pinchFocusX, pinchFocusY);
      cmd.paint = true;
      cmd.paintFrom = this.lastPaintUV;
      cmd.paintTo = uv;
      cmd.t = uv.t;
      cmd.kind = 'paint';
      this.lastPaintUV = uv;
      this.painting = true;
      return cmd;
    }

    this.painting = false;
    this.lastPaintUV = null;
    cmd.t = this._tFromY(pinchFocusY);

    if (this.gesture === 'pinch') {
      if (!this.active) {
        this.active = true;
        this.prevX = pinchFocusX;
        this.prevY = pinchFocusY;
        this.grabSide = pinchFocusX >= 0.5 ? 1 : -1;
        this.grabIndex = Math.round(this.scene.clay.anchorIndex(this._tFromY(pinchFocusY)));
      }
      const dx = pinchFocusX - this.prevX;
      const dy = pinchFocusY - this.prevY;
      cmd.dRadius = clamp(dx * this.grabSide * HAND_RADIUS_SENS, -MAX_STEP_RADIUS, MAX_STEP_RADIUS);
      cmd.dHeight = clamp(-dy * HAND_HEIGHT_SENS, -MAX_STEP_HEIGHT, MAX_STEP_HEIGHT);
      cmd.anchorT = this.scene.clay.indexToT(this.grabIndex);
      cmd.active = true;
      cmd.kind = this._kindOf(cmd.dRadius, cmd.dHeight);
      this.prevX = pinchFocusX;
      this.prevY = pinchFocusY;
    } else {
      this.active = false;
      cmd.kind = 'ready';
    }
    return cmd;
  }

  _kindOf(dRadius, dHeight) {
    if (Math.abs(dHeight) > Math.abs(dRadius) * 1.3 && Math.abs(dHeight) > 0.008) {
      return dHeight > 0 ? 'lift' : 'press';
    }
    if (Math.abs(dRadius) > 0.002) {
      return dRadius > 0 ? 'expand' : 'compress';
    }
    return 'grab';
  }
}
