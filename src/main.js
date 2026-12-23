import { Clay } from './clay.js';
import { ClayAppearance } from './clayMaterial.js';
import { WorkshopScene } from './scene.js';
import { GestureController } from './gesture.js';
import { UI } from './ui.js';
import { takePhoto } from './photo.js';

const canvas = document.getElementById('stage');
const clay = new Clay();
const appearance = new ClayAppearance();
const scene = new WorkshopScene(canvas, clay, appearance);

let ui;
const gesture = new GestureController({
  canvas,
  scene,
  onModeChange: (mode) => ui?.setHandState(mode === 'hand' ? 'on' : 'off'),
});

ui = new UI({
  appearance,
  onModeChange: (mode) => {
    gesture.setPointerMode(mode);
    ui.setStatus(mode === 'paint' ? `上色模式 · ${ui.brushName()}，拖动涂写` : '按住屏幕拖动即可塑形');
  },
  onHandToggle: async () => {
    if (gesture.mode === 'hand') {
      gesture.disableHand();
      ui.setStatus(gesture.pointerMode === 'paint' ? `上色模式 · ${ui.brushName()}，拖动涂写` : '按住屏幕拖动即可塑形');
      ui.showToast('已切换为手指拖动塑形');
      return;
    }
    ui.setHandState('loading');
    try {
      await gesture.enableHand();
      ui.setHandState('on');
      ui.showToast('双指捏合塑形 · 握拳涂写，颜色在下方选');
    } catch (err) {
      console.error('[空气捏陶] 手势启用失败:', err?.original || err);
      ui.setHandState('off');
      ui.showToast(`${err?.message || '无法开启摄像头'}，可改用手指拖动`, 4500);
    }
  },
  onPhoto: async () => {
    ui.showToast('正在生成合照…', 1200);
    try {
      const result = await takePhoto({ scene, reticle: ui.reticle });
      ui.showToast(result.withPortrait
        ? '合照已保存到本地'
        : '已保存陶器作品图 · 授权摄像头可拍人器同框合照', 3200);
    } catch {
      ui.showToast('保存失败，请重试');
    }
  },
});

window.addEventListener('resize', () => scene.resize());

const STATUS = {
  compress: ['正在压缩 · 变细', true],
  expand: ['正在撑开 · 变宽', true],
  lift: ['正在向上拉高', true],
  press: ['正在向下压矮', true],
  grab: ['已抓握 · 内外推拉 / 上下拽', true],
  ready: ['双指捏合塑形 · 握拳涂写', false],
};

let last = performance.now();
function loop(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  const cmd = gesture.poll();
  if (cmd.paint && cmd.paintTo) {
    appearance.paintStroke(cmd.paintFrom, cmd.paintTo);
  }
  const sculptT = cmd.anchorT ?? cmd.t;
  if (cmd.active && (cmd.dRadius || cmd.dHeight)) {
    clay.deform(sculptT, cmd.dRadius);
    clay.stretch(sculptT, cmd.dHeight);
    scene.syncClay();
  }

  scene.setActionPoint(sculptT, cmd.active, cmd.visible && !cmd.paint);
  ui.updateReticle(cmd);

  if (cmd.paint) {
    ui.setStatus(`正在涂写 · ${ui.brushName()}，松开手掌即停`, true);
  } else if (cmd.kind !== 'idle') {
    const [text, active] = STATUS[cmd.kind] || ['', false];
    if (text) ui.setStatus(text, active);
  } else if (cmd.mode === 'hand') {
    ui.setStatus('双指捏合塑形 · 握拳涂写', false);
  } else if (!cmd.visible) {
    ui.setStatus(gesture.pointerMode === 'paint'
      ? `上色模式 · ${ui.brushName()}，拖动涂写`
      : '按住屏幕拖动即可塑形', false);
  }

  scene.update(dt);
  scene.render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
