// Визуальные эффекты забега: следы от ног, турбо-полосы на дороге,
// скоростные штрихи и защитный пузырь
import * as THREE from '../lib/three.module.js';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';
import { LANE_X } from './config.js';

// ---------- Следы от ног ----------
function footTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const x = c.getContext('2d');
  const rr = (px, py, w, h, r) => {
    x.beginPath();
    x.moveTo(px + r, py);
    x.lineTo(px + w - r, py); x.arcTo(px + w, py, px + w, py + r, r);
    x.lineTo(px + w, py + h - r); x.arcTo(px + w, py + h, px + w - r, py + h, r);
    x.lineTo(px + r, py + h); x.arcTo(px, py + h, px, py + h - r, r);
    x.lineTo(px, py + r); x.arcTo(px, py, px + r, py, r);
    x.closePath();
  };
  try { x.filter = 'blur(2.5px)'; } catch (e) { /* без размытия — тоже нормально */ }
  rr(16, 6, 34, 84, 14);
  x.fillStyle = 'rgba(255,255,255,0.92)'; x.fill();
  x.filter = 'none';
  // «носок» чуть шире — силуэт ботинка
  rr(20, 68, 26, 20, 9);
  x.fillStyle = 'rgba(255,255,255,0.5)'; x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let _footGeo = null;
function footGeo() {
  if (!_footGeo) _footGeo = new THREE.PlaneGeometry(0.34, 0.58);
  return _footGeo;
}

// Прикрепляется к полу под ногами бегущего человечка и медленно тает
export class FootprintPool {
  constructor(scene, count) {
    count = count || 26;
    this.tex = footTexture();
    this.items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(footGeo(), new THREE.MeshBasicMaterial({
        map: this.tex, transparent: true, opacity: 0, depthWrite: false,
      }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      m.visible = false;
      scene.add(m);
      this.items.push({ m, t: 1, dur: 1 });
    }
    this.idx = 0;
    this.light = false; // светлые отпечатки для тёмных локаций
  }
  setLight(v) { this.light = !!v; }
  spawn(x, y, z, side) {
    const it = this.items[this.idx]; this.idx = (this.idx + 1) % this.items.length;
    it.m.visible = true;
    it.m.position.set(x, y + 0.03 + (this.idx % 8) * 0.004, z);
    it.m.rotation.z = (side || 1) * 0.14 + (Math.random() - 0.5) * 0.14;
    it.m.material.color.set(this.light ? 0xcfe0ff : 0x272b33);
    it.t = 0; it.dur = 1.5;
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      const e = it.t / it.dur;
      if (e >= 1) { it.m.visible = false; continue; }
      it.m.material.opacity = 0.42 * (1 - e) * (1 - e);
      const s = 1 + e * 0.14;
      it.m.scale.set(s, s, s);
    }
  }
}

// ---------- Скоростные штрихи (турбо и околорекордная скорость) ----------
export class SpeedStreaks {
  constructor(scene, count) {
    count = count || 18;
    this.geo = new THREE.BoxGeometry(0.055, 0.055, 1);
    this.items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
        color: 0x9fdcff, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      m.visible = false;
      scene.add(m);
      this.items.push({ m, t: 1, dur: 1, vz: 0 });
    }
    this.idx = 0;
  }
  spawn(playerZ, turbo) {
    const it = this.items[this.idx]; this.idx = (this.idx + 1) % this.items.length;
    const side = Math.random() < 0.5 ? -1 : 1;
    it.m.visible = true;
    it.m.position.set(
      side * (1.2 + Math.random() * 7),
      0.7 + Math.random() * 7,
      playerZ + 30 + Math.random() * 24,
    );
    it.m.scale.set(1, 1, turbo ? 7 + Math.random() * 6 : 3.2);
    it.m.material.color.set(turbo ? (Math.random() < 0.5 ? 0xffd21f : 0x9fe8ff) : 0xbfe4ff);
    it.m.material.opacity = turbo ? 0.85 : 0.45;
    it.t = 0; it.dur = 1.6;
    it.vz = -(16 + Math.random() * 12);
  }
  update(dt, playerZ) {
    for (const it of this.items) {
      if (!it.m.visible) continue;
      it.t += dt;
      it.m.position.z += it.vz * dt;
      const e = it.t / it.dur;
      if (e >= 1 || it.m.position.z < playerZ - 12) { it.m.visible = false; continue; }
      if (e > 0.55) it.m.material.opacity *= Math.max(0, 1 - dt * 4);
    }
  }
}

// ---------- Турбо-полосы: светящиеся шевроны на дороге ----------
function chevronGeo() {
  const bar = new THREE.BoxGeometry(1.05, 0.06, 0.3);
  const a = bar.clone(); a.rotateY(0.9); a.translate(-0.3, 0, 0.05);
  const b = bar.clone(); b.rotateY(-0.9); b.translate(0.3, 0, 0.05);
  bar.dispose();
  return mergeGeometries([a, b], false);
}

// Поток стрелок «по направлению бега» включается на турбо
export class TrackChevrons {
  constructor(scene, count) {
    count = count || 10;
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xff7b1f, transparent: true, opacity: 0,
      depthWrite: false, fog: false,
    });
    this.geo = chevronGeo();
    this.items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.visible = false;
      scene.add(m);
      this.items.push(m);
    }
    this.alpha = 0; this.phase = 0; this.active = false; this.x = 0;
  }
  setActive(on) { this.active = !!on; }
  update(dt, player, speed, supportAt) {
    const target = this.active ? 1 : 0;
    this.alpha += (target - this.alpha) * Math.min(1, dt * 6);
    this.mat.opacity = this.alpha * 1.0;
    if (this.alpha < 0.02) {
      for (const m of this.items) m.visible = false;
      return;
    }
    this.phase += dt * (speed * 1.5 + 8);
    const span = 30;
    this.x += (LANE_X[player.lane] - this.x) * Math.min(1, dt * 8);
    for (let i = 0; i < this.items.length; i++) {
      const m = this.items[i];
      const rel = (i * (span / this.items.length) + this.phase) % span;
      const z = player.z - 6 + rel;
      const sup = supportAt(this.x, z);
      const ok = sup > -1 && sup < 1.5;
      m.visible = ok;
      if (!ok) continue;
      m.position.set(this.x, sup + 0.07, z);
      const s = 1 + (rel / span) * 0.35;
      m.scale.setScalar(s);
    }
  }
}

// ---------- Защитный пузырь вокруг человечка ----------
export class ShieldBubble {
  constructor(parentRoot) {
    this.g = new THREE.Group();
    this.g.position.y = 0.95;
    this.g.visible = false;
    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(1.02, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0x4fb6ff, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    this.grid = new THREE.Mesh(
      new THREE.SphereGeometry(1.09, 14, 10),
      new THREE.MeshBasicMaterial({
        color: 0x9fdcff, transparent: true, opacity: 0.16,
        wireframe: true, depthWrite: false,
      }),
    );
    this.g.add(this.core, this.grid);
    parentRoot.add(this.g);
    this.on = false;
  }
  setOn(on) { this.on = !!on; }
  update(dt, time) {
    this.g.visible = this.on;
    if (!this.on) return;
    const s = 1 + Math.sin(time * 6.2) * 0.05;
    this.g.scale.setScalar(s);
    this.g.rotation.y += dt * 1.3;
    this.grid.rotation.x += dt * 0.6;
  }
}
