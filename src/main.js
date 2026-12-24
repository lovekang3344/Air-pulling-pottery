import { Clay } from './clay.js';
import { ClayAppearance } from './clayMaterial.js';
import { WorkshopScene } from './scene.js';
import { GestureController } from './gesture.js';
import { UI } from './ui.js';
import { PhotoPreview } from './photo.js';

const canvas = document.getElementById('stage');
const clay = new Clay();
const appearance = new ClayAppearance();
const scene = new WorkshopScene(canvas, clay, appearance);

let ui;
let photoActive = false;
const brokenEl = document.getElementById('broken');

const gesture = new GestureController({
  canvas,
  scene,
  onModeChange: (mode) => ui?.setHandState(mode === 'hand' ? 'on' : 'off'),
});

const photo = new PhotoPreview({
  scene,
  onStateChange: (active) => {
    photoActive = active;
    if (active) {
      scene.setActionPoint(0, false, false);
      ui.updateReticle({ visible: false, active: false, paint: false });
      ui.closePanels();
    }
  },
  onSaved: (hasPortrait) => {
    ui.showToast(hasPortrait ? '合照已保存到本地' : '已保存陶器作品图', 3200);
  },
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
  onPhoto: () => {
    if (clay.broken) {
      ui.showToast('先重新捏一个陶坯再合照吧');
      return;
    }
    ui.closePanels();
    photo.open();
  },
});



document.getElementById('broken-restart').addEventListener('click', () => {
  clay.reset();
  scene.syncClay();
  brokenEl.hidden = true;
  ui.setStatus('双指捏合塑形 · 握拳涂写', false);
  ui.showToast('重新揉好了一团陶土');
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
  try {
    tick(dt);
  } catch (err) {
    console.error('[空气捏陶] 渲染帧出错:', err);
  }
  requestAnimationFrame(loop);
}

function tick(dt) {

  if (photoActive) {
    scene.update(dt);
    scene.render();
    return;
  }

  if (!clay.broken) {
    const cmd = gesture.poll();
    if (cmd.paint && cmd.paintTo) {
      appearance.paintStroke(cmd.paintFrom, cmd.paintTo);
    }
    const sculptT = cmd.anchorT ?? cmd.t;
    if (cmd.active && (cmd.dRadius || cmd.dHeight)) {
      clay.deform(sculptT, cmd.dRadius);
      clay.stretch(sculptT, cmd.dHeight);
      scene.syncClay();
      if (clay.broken) {
        brokenEl.hidden = false;
        scene.setActionPoint(sculptT, false, false);
        ui.updateReticle({ visible: false, active: false, paint: false });
        ui.setStatus('捏断了', false);
        scene.update(dt);
        scene.render();
        return;
      }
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
  }

  scene.update(dt);
  scene.render();
}
requestAnimationFrame(loop);
