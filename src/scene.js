import * as THREE from 'three';

const SEGMENTS = 72;
const WHEEL_TOP = 0.08;

function makeWheelTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b98b66';
  ctx.fillRect(0, 0, 512, 512);
  for (let r = 250; r > 4; r -= 3) {
    const t = r / 250;
    const alpha = 0.05 + 0.08 * Math.abs(Math.sin(r * 0.35));
    ctx.strokeStyle = t > 0.7
      ? `rgba(92, 58, 36, ${alpha})`
      : `rgba(255, 238, 214, ${alpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  g.addColorStop(0, 'rgba(92, 56, 34, 0.34)');
  g.addColorStop(0.6, 'rgba(92, 56, 34, 0.14)');
  g.addColorStop(1, 'rgba(92, 56, 34, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

export class WorkshopScene {
  constructor(canvas, clay, appearance) {
    this.clay = clay;
    this.appearance = appearance;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    this.camera.position.set(0, 1.62, 5.2);
    this.camera.lookAt(0, 0.86, 0);
    this.camera.updateMatrixWorld();

    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0xb98a68, 1.25));
    const key = new THREE.DirectionalLight(0xfff1dc, 1.85);
    key.position.set(3.2, 6.0, 4.2);
    this.scene.add(key);
    const fill = new THREE.PointLight(0xffd8b0, 0.9);
    fill.position.set(-3.0, 2.8, 2.5);
    this.scene.add(fill);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.015;
    this.scene.add(shadow);

    this.turntable = new THREE.Group();
    this.scene.add(this.turntable);

    const wheelMat = new THREE.MeshStandardMaterial({
      map: makeWheelTexture(),
      roughness: 0.72,
      metalness: 0.04,
    });
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.68, 0.16, 64), wheelMat);
    wheel.position.y = 0;
    this.turntable.add(wheel);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.63, 0.028, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0x8f6444, roughness: 0.65 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = WHEEL_TOP;
    this.turntable.add(rim);

    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.42, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: 0x7a533a, roughness: 0.8 })
    );
    axle.position.y = -0.19;
    this.turntable.add(axle);

    this.clayMesh = new THREE.Mesh(
      new THREE.LatheGeometry(clay.buildPoints(), SEGMENTS),
      appearance.material
    );
    this.clayMesh.position.y = WHEEL_TOP;
    this.turntable.add(this.clayMesh);

    this.actionRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.018, 12, 80),
      new THREE.MeshBasicMaterial({
        color: 0xffd69a,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      })
    );
    this.actionRing.rotation.x = Math.PI / 2;
    this.actionRing.renderOrder = 10;
    this.actionRing.visible = false;
    this.scene.add(this.actionRing);

    this.resize();
  }

  syncClay() {
    const points = this.clay.buildPoints();
    const pos = this.clayMesh.geometry.attributes.position;
    let k = 0;
    for (let i = 0; i <= SEGMENTS; i++) {
      const phi = (i / SEGMENTS) * Math.PI * 2;
      const sin = Math.sin(phi);
      const cos = Math.cos(phi);
      for (let j = 0; j < points.length; j++) {
        pos.setXYZ(k++, points[j].x * sin, points[j].y, points[j].x * cos);
      }
    }
    pos.needsUpdate = true;
    this.clayMesh.geometry.computeVertexNormals();
  }

  setActionPoint(t, grabbing, visible = true) {
    this.actionRing.visible = visible;
    if (!visible) return;
    const y = WHEEL_TOP + this.clay.heightAt(t);
    const r = this.clay.radiusAt(t) + 0.035;
    this.actionRing.position.set(0, y, 0);
    this.actionRing.scale.set(r, r, 1);
    this.actionRing.material.color.setHex(grabbing ? 0xffc27a : 0xffe4bb);
    this.actionRing.material.opacity = grabbing ? 1.0 : 0.72;
  }

  clayVerticalRange() {
    const project = (y) => {
      const v = new THREE.Vector3(0, y, 0).project(this.camera);
      return (1 - v.y) / 2;
    };
    return {
      top: project(WHEEL_TOP + this.clay.height),
      bottom: project(WHEEL_TOP),
    };
  }

  paintUVFromScreen(focusX, focusY) {
    const { top, bottom } = this.clayVerticalRange();
    const t = THREE.MathUtils.clamp((bottom - focusY) / Math.max(bottom - top, 0.05), 0, 1);
    const y = WHEEL_TOP + this.clay.heightAt(t);
    const r = this.clay.radiusAt(t);
    const center = new THREE.Vector3(0, y, 0).project(this.camera);
    const edge = new THREE.Vector3(r, y, 0).project(this.camera);
    const screenRadius = Math.max(Math.abs(edge.x - center.x) / 2, 0.03);
    const phiWorld = Math.asin(THREE.MathUtils.clamp((focusX - 0.5) / screenRadius, -1, 1));
    const phiLocal = phiWorld - this.turntable.rotation.y;
    const u = ((phiLocal / (Math.PI * 2)) % 1 + 1) % 1;

    const index = this.clay.anchorIndex(t);
    const idx = THREE.MathUtils.clamp(Math.round(index), 0, this.clay.samples - 1);
    const i0 = Math.max(0, idx - 1);
    const i1 = Math.min(this.clay.samples - 1, idx + 1);
    const dyLocal = Math.max((this.clay.ys[i1] - this.clay.ys[i0]) / (i1 - i0), 1e-4);
    const rLocal = Math.max(this.clay.radii[idx], 0.02);
    const scaleU = THREE.MathUtils.clamp(0.8 / rLocal, 0.35, 2.5);
    const scaleV = THREE.MathUtils.clamp(0.0214 / dyLocal, 0.3, 2.5);

    return { u, t, index, scaleU, scaleV };
  }

  update(dt) {
    this.turntable.rotation.y += dt * 0.38;
    const extra = Math.max(0, this.clay.height - 1.35);
    const targetY = 0.86 + extra * 0.35;
    const targetZ = 5.2 + extra * 1.35;
    const k = 1 - Math.exp(-dt * 6);
    this.camera.position.z += (targetZ - this.camera.position.z) * k;
    this.camera.position.y += (targetY + 0.76 - this.camera.position.y) * k;
    this.camera.lookAt(0, targetY, 0);
    this.camera.updateMatrixWorld();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
}
