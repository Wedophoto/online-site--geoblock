// Пластиковые материалы и фабрика геометрии деталей конструктора
import * as THREE from '../lib/three.module.js';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';

export const COLORS = {
  red: 0xe23636, orange: 0xff8b1f, yellow: 0xffd21f, lime: 0x9ed42c,
  green: 0x3fb550, teal: 0x22b8a8, azure: 0x2aa7e8, blue: 0x2f5fd7,
  purple: 0x8a52cf, pink: 0xf26fb1, white: 0xf4f6f8, cream: 0xf0e6c8,
  light: 0xc7cdd6, gray: 0x8e959e, dark: 0x3c414a, black: 0x23272d,
  brown: 0x8a5a32, tan: 0xd9c39a, skin: 0xffc93c, gold: 0xffc135,
  silver: 0xb9c2cc, coral: 0xff7a66, mint: 0x7fe3c1, sky: 0x9ad9ff,
  navy: 0x1d2a5e, neon: 0x54ffc8, hotpink: 0xff4f9a, copper: 0xc96f3b,
  steel: 0x9aa6b2, rust: 0xb0552e,
};

const matCache = new Map();
export function getMat(color, opts) {
  opts = opts || {};
  const key = color + '|' + (opts.rough ?? 0.42) + '|' + (opts.metal ? 1 : 0) +
    '|' + (opts.emissive || 0) + '|' + (opts.eInt ?? 0) + '|' +
    (opts.transparent ? 1 : 0) + '|' + (opts.opacity ?? 1) + '|' + (opts.flat ? 1 : 0) +
    '|' + (opts.depthWrite === false ? 0 : 1);
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color: color,
    roughness: opts.rough ?? 0.42,
    metalness: opts.metal ? 0.65 : 0.05,
    emissive: opts.emissive || 0x000000,
    emissiveIntensity: opts.eInt ?? 1,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    flatShading: !!opts.flat,
  });
  if (opts.depthWrite === false) m.depthWrite = false;
  if (opts.metal) m.envMapIntensity = 1.4;
  matCache.set(key, m);
  return m;
}
export const goldMat = () => getMat(COLORS.gold, { metal: true, rough: 0.22 });
export const glowMat = (c, i = 1.4) => getMat(c, { emissive: c, eInt: i, rough: 0.5 });
export const glassMat = () => getMat(0xbfe6ff, { transparent: true, opacity: 0.35, rough: 0.1, metal: true });

// ---------- Геометрия кирпичиков (кэш по ключу) ----------
const geoCache = new Map();
function cacheGeo(key, builder) {
  if (geoCache.has(key)) return geoCache.get(key);
  const g = builder();
  geoCache.set(key, g);
  return g;
}
function strip(groups) { while (groups.length) groups.shift(); }

// Кирпичик w×d в «шпильках», высота h (по умолчанию 1.2 как у настоящего кубика).
// Основание в y=0, шпильки сверху.
export function brickGeo(w, d, h, studs) {
  w = w || 1; d = d || 1; h = h ?? 1.2; studs = studs === undefined ? true : studs;
  const key = 'b' + w + 'x' + d + 'x' + h + (studs ? 's' : '');
  return cacheGeo(key, () => {
    const parts = [];
    const box = new THREE.BoxGeometry(w, h, d);
    strip(box.groups); box.translate(0, h / 2, 0); box.deleteAttribute('uv');
    parts.push(box);
    if (studs) {
      const nX = Math.max(1, Math.round(w)), nZ = Math.max(1, Math.round(d));
      const studR = Math.max(0.1, Math.min(0.3, w * 0.26, d * 0.26));
      for (let i = 0; i < nX; i++) for (let j = 0; j < nZ; j++) {
        const c = new THREE.CylinderGeometry(studR, studR, 0.24, 9);
        strip(c.groups); c.deleteAttribute('uv');
        c.translate(-w / 2 + (i + 0.5) * (w / nX), h + 0.12, -d / 2 + (j + 0.5) * (d / nZ));
        parts.push(c);
      }
    }
    const g = mergeGeometries(parts, false);
    return g;
  });
}
// Плита (низкий кирпичик)
export function plateGeo(w, d, studs) { return brickGeo(w, d, 0.4, studs !== false); }
export function cylGeo(r, h, seg) {
  const key = 'c' + r + 'x' + h + 'x' + (seg || 12);
  return cacheGeo(key, () => {
    const g = new THREE.CylinderGeometry(r, r, h, seg || 12);
    strip(g.groups); g.translate(0, h / 2, 0); g.deleteAttribute('uv'); return g;
  });
}
export function coneGeo(r, h, seg) {
  const key = 'k' + r + 'x' + h + 'x' + (seg || 10);
  return cacheGeo(key, () => {
    const g = new THREE.ConeGeometry(r, h, seg || 10);
    strip(g.groups); g.translate(0, h / 2, 0); g.deleteAttribute('uv'); return g;
  });
}
export function sphGeo(r, seg) {
  const key = 's' + r + 'x' + (seg || 12);
  return cacheGeo(key, () => {
    const g = new THREE.SphereGeometry(r, seg || 12, Math.max(8, (seg || 12) - 2));
    strip(g.groups); g.deleteAttribute('uv'); return g;
  });
}
export function boxGeo(w, h, d) {
  const key = 'x' + w + 'x' + h + 'x' + d;
  return cacheGeo(key, () => {
    const g = new THREE.BoxGeometry(w, h, d);
    strip(g.groups); g.deleteAttribute('uv'); return g;
  });
}
// Шестерёнка: диск + зубья
export function gearGeo(r, teeth, thick) {
  const key = 'g' + r + 'x' + teeth + 'x' + (thick || 0.5);
  return cacheGeo(key, () => {
    const parts = [];
    const disc = new THREE.CylinderGeometry(r, r, thick || 0.5, 16);
    strip(disc.groups); disc.deleteAttribute('uv');
    disc.rotateX(Math.PI / 2);
    parts.push(disc);
    const hole = new THREE.CylinderGeometry(r * 0.3, r * 0.3, (thick || 0.5) + 0.06, 10);
    strip(hole.groups); hole.deleteAttribute('uv'); hole.rotateX(Math.PI / 2);
    parts.push(hole);
    for (let i = 0; i < teeth; i++) {
      const t = new THREE.BoxGeometry(r * 0.34, r * 0.34, (thick || 0.5) * 0.9);
      strip(t.groups); t.deleteAttribute('uv');
      const a = (i / teeth) * Math.PI * 2;
      t.translate(Math.cos(a) * (r + r * 0.14), Math.sin(a) * (r + r * 0.14), 0);
      t.rotateZ(a);
      parts.push(t);
    }
    const hub = new THREE.BoxGeometry(r * 0.5, r * 0.5, (thick || 0.5) * 0.7);
    strip(hub.groups); hub.deleteAttribute('uv');
    parts.push(hub);
    const g = mergeGeometries(parts, false);
    g.rotateX(Math.PI / 2); // ось Y — крутится вокруг Y, зубья в плоскости XZ
    return g;
  });
}

// ---------- Сборка списков деталей в объединённые меши ----------
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(),
  _s = new THREE.Vector3(), _m4 = new THREE.Matrix4();

/*
  spec: { g: geometry, c: colorHex | m: material, x,y,z, rx,ry,rz, s | sx,sy,sz }
*/
export function specsToMeshes(specs, opts) {
  opts = opts || {};
  const groups = new Map();
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const mat = sp.m || getMat(sp.c);
    let arr = groups.get(mat.uuid);
    if (!arr) { arr = { mat, geos: [] }; groups.set(mat.uuid, arr); }
    const g = sp.g.clone();
    _e.set(sp.rx || 0, sp.ry || 0, sp.rz || 0);
    _q.setFromEuler(_e);
    _p.set(sp.x || 0, sp.y || 0, sp.z || 0);
    if (sp.s !== undefined) _s.set(sp.s, sp.s, sp.s);
    else _s.set(sp.sx || 1, sp.sy || 1, sp.sz || 1);
    _m4.compose(_p, _q, _s);
    g.applyMatrix4(_m4);
    arr.geos.push(g);
  }
  const meshes = [];
  groups.forEach((arr) => {
    const merged = mergeGeometries(arr.geos, false);
    for (let i = 0; i < arr.geos.length; i++) arr.geos[i].dispose();
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, arr.mat);
    mesh.castShadow = !!opts.cast;
    mesh.receiveShadow = !!opts.receive;
    mesh.userData.ownGeo = true;
    meshes.push(mesh);
  });
  return { meshes, mesh: meshes[0] };
}
export function disposeMeshes(meshes) {
  for (const m of meshes) { if (m.geometry) m.geometry.dispose(); }
  meshes.length = 0;
}

export const ghostMat = new THREE.MeshBasicMaterial({
  color: 0x9fd4ff, transparent: true, opacity: 0.15, depthWrite: false,
});

// ---------- Эффекты: облачко пыли / искры ----------
function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export class PuffPool {
  constructor(scene, count, camera) {
    count = count || 46;
    this.cam = camera || null;
    this.tex = puffTexture();
    this.items = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, opacity: 0 });
      const s = new THREE.Sprite(m);
      s.visible = false;
      scene.add(s);
      this.items.push({ s, t: 1, dur: 1, size: 1, vy: 0 });
    }
    this.idx = 0;
  }
  spawn(pos, color, size, dur) {
    const it = this.items[this.idx]; this.idx = (this.idx + 1) % this.items.length;
    it.s.visible = true; it.s.position.copy(pos);
    it.s.material.color.set(color == null ? 0xffffff : color);
    it.t = 0; it.dur = dur || 0.5; it.size = size || 1;
    it.vy = (Math.random() * 1.4 + 0.6);
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.s.visible) continue;
      if (this.cam && it.s.position.distanceTo(this.cam.position) < 3.5) { it.s.visible = false; continue; }
      it.t += dt;
      const e = it.t / it.dur;
      if (e >= 1) { it.s.visible = false; continue; }
      const sc = it.size * (0.5 + e * 1.6);
      it.s.scale.set(sc, sc, sc);
      it.s.material.opacity = 0.85 * (1 - e);
      it.s.position.y += it.vy * dt;
    }
  }
}

// Разлетающиеся кубики (разрушение препятствий в турбо, краш)
export class BurstPool {
  constructor(scene, count) {
    count = count || 70;
    this.geo = brickGeo(1, 1, 1.2, false);
    this.items = [];
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.geo, getMat(COLORS.red));
      mesh.visible = false;
      scene.add(mesh);
      this.items.push({ mesh, t: 1, dur: 1, v: new THREE.Vector3(), rv: new THREE.Vector3() });
    }
    this.idx = 0;
  }
  spawn(pos, color, count, power) {
    for (let i = 0; i < (count || 8); i++) {
      const it = this.items[this.idx]; this.idx = (this.idx + 1) % this.items.length;
      it.mesh.visible = true;
      it.mesh.material = getMat(color || COLORS.red);
      it.mesh.position.copy(pos);
      it.mesh.scale.setScalar(0.18 + Math.random() * 0.22);
      it.t = 0; it.dur = 0.7 + Math.random() * 0.5;
      it.v.set((Math.random() - 0.5) * 7, Math.random() * 7 + 2, (Math.random() - 0.3) * 5).multiplyScalar(power || 1);
      it.rv.set(Math.random() * 9, Math.random() * 9, Math.random() * 9);
    }
  }
  update(dt) {
    for (const it of this.items) {
      if (!it.mesh.visible) continue;
      it.t += dt;
      if (it.t >= it.dur) { it.mesh.visible = false; continue; }
      it.v.y += -18 * dt;
      it.mesh.position.addScaledVector(it.v, dt);
      it.mesh.rotation.x += it.rv.x * dt;
      it.mesh.rotation.y += it.rv.y * dt;
      it.mesh.rotation.z += it.rv.z * dt;
      if (it.mesh.position.y < 0.1 && it.v.y < 0) { it.v.y *= -0.4; it.v.x *= 0.7; it.v.z *= 0.7; }
    }
  }
}
