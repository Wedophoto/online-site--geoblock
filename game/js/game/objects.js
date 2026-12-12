// Детали, бонусы и препятствия
import * as THREE from '../lib/three.module.js';
import {
  COLORS, getMat, goldMat, glowMat, brickGeo, plateGeo, cylGeo, coneGeo, sphGeo, boxGeo, gearGeo,
  specsToMeshes,
} from './materials.js';
import { LANE_X } from './config.js';

const R = (rng, a, b) => a + rng() * (b - a);
const RI = (rng, a, b) => Math.floor(R(rng, a, b + 1));
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const coin = (rng) => rng() < 0.5;
const lanesX = (lanes) => lanes.reduce((s, L) => s + LANE_X[L], 0) / Math.max(1, lanes.length);

// ------------------ Маркировка опасности (единый «язык опасности») ------------------
// Правила: любая опасность = красно-белые метки на полу + парящий знак «!» над ней.
let warnTex = null;
function getWarnTex() {
  if (warnTex) return warnTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(64, 10); x.lineTo(119, 110); x.lineTo(9, 110); x.closePath();
  x.fillStyle = '#ffd21f'; x.fill();
  x.lineWidth = 11; x.strokeStyle = '#23272d'; x.stroke();
  x.fillStyle = '#23272d';
  x.fillRect(57, 42, 14, 38);
  x.beginPath(); x.arc(64, 94, 9, 0, Math.PI * 2); x.fill();
  warnTex = new THREE.CanvasTexture(c);
  warnTex.colorSpace = THREE.SRGBColorSpace;
  return warnTex;
}
let _warnMat = null;
function warnMat() {
  if (!_warnMat) _warnMat = new THREE.SpriteMaterial({ map: getWarnTex(), transparent: true, depthWrite: false });
  return _warnMat;
}
// Пульсация всех знаков (вызывается из World.update)
export function updateWarnFx(time) {
  if (_warnMat) _warnMat.opacity = 0.78 + Math.sin(time * 5.2) * 0.22;
}
// Парящий знак «!» над препятствием; target — движущаяся часть (робот/кран)
export function attachWarn(o, x, y, target) {
  const s = new THREE.Sprite(warnMat());
  s.scale.set(1.15, 1.15, 1);
  s.position.set(x, y, 0);
  (target || o.group).add(s);
  o.warnSprite = s;
  o.warnBaseY = y;
  return s;
}
// Красно-белые метки на полу перед/после опасности (как у пропасти)
function hazardMarks(specs, x, halfLen, w = 2.7) {
  for (const s of [-1, 1]) {
    specs.push({ g: plateGeo(w, 0.5, false), c: COLORS.red, x, y: 0.03, z: s * (halfLen + 0.42) });
    specs.push({ g: plateGeo(w, 0.38, false), c: COLORS.white, x, y: 0.05, z: s * (halfLen + 0.82) });
  }
}
// Полноширинная разметка (опасность движется по всем полосам)
function hazardMarksFull(specs, halfLen) { hazardMarks(specs, 0, halfLen, 9.2); }

// ------------------ Собираемые детали ------------------
let rareGeo = null;
function getRareGeo() { if (!rareGeo) rareGeo = new THREE.OctahedronGeometry(0.42); return rareGeo; }

export const ITEM_POINTS = { brick: 10, gold: 50, gear: 30, rare: 150, magnet: 20, turbo: 20, shield: 20, special: 20, lucky: 60, medkit: 20 };

// Текстура красного креста для аптечки
let crossTex = null;
function getCrossTex() {
  if (crossTex) return crossTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
  x.fillStyle = '#e23636';
  x.fillRect(44, 22, 40, 84);
  x.fillRect(22, 44, 84, 40);
  crossTex = new THREE.CanvasTexture(c);
  crossTex.colorSpace = THREE.SRGBColorSpace;
  return crossTex;
}
let _crossMat = null;
function crossMat() {
  if (!_crossMat) _crossMat = new THREE.MeshBasicMaterial({ map: getCrossTex() });
  return _crossMat;
}

// Плавающий знак «+» над аптечкой — всегда повернут к камере
let plusTex = null;
function getPlusTex() {
  if (plusTex) return plusTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  // белая обводка
  x.strokeStyle = '#ffffff'; x.lineWidth = 30;
  x.beginPath(); x.moveTo(64, 28); x.lineTo(64, 100); x.moveTo(28, 64); x.lineTo(100, 64); x.stroke();
  // красный крест
  x.strokeStyle = '#e23636'; x.lineWidth = 18;
  x.beginPath(); x.moveTo(64, 30); x.lineTo(64, 98); x.moveTo(30, 64); x.lineTo(98, 64); x.stroke();
  plusTex = new THREE.CanvasTexture(c);
  plusTex.colorSpace = THREE.SRGBColorSpace;
  return plusTex;
}
let _plusSprMat = null;
function plusSprMat() {
  if (!_plusSprMat) _plusSprMat = new THREE.SpriteMaterial({ map: getPlusTex(), transparent: true, depthWrite: false });
  return _plusSprMat;
}

// Текстура «?» для счастливого кубика
let luckyTex = null;
function getLuckyTex() {
  if (luckyTex) return luckyTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.font = '900 96px Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 14; x.strokeStyle = '#23272d'; x.lineJoin = 'round';
  x.strokeText('?', 64, 72);
  x.fillStyle = '#ffe98a'; x.fillText('?', 64, 72);
  luckyTex = new THREE.CanvasTexture(c);
  luckyTex.colorSpace = THREE.SRGBColorSpace;
  return luckyTex;
}
let _luckySprMat = null;
function luckySprMat() {
  if (!_luckySprMat) _luckySprMat = new THREE.SpriteMaterial({ map: getLuckyTex(), transparent: true, depthWrite: false });
  return _luckySprMat;
}

export function makeCollectible(type, rng) {
  let mesh, r = 1.15;
  const result = { type, mesh: null, r, points: ITEM_POINTS[type], taken: false, phase: rng() * Math.PI * 2, baseY: 0 };
  if (type === 'brick') {
    const c = pick(rng, [COLORS.red, COLORS.yellow, COLORS.azure, COLORS.green, COLORS.orange, COLORS.pink]);
    mesh = new THREE.Mesh(brickGeo(0.72, 0.72, 0.86), glowMat(c, 0.3));
    mesh.castShadow = true;
  } else if (type === 'gold') {
    mesh = new THREE.Mesh(brickGeo(0.72, 0.72, 0.86), goldMat());
    mesh.castShadow = true; r = 1.2;
  } else if (type === 'gear') {
    mesh = new THREE.Mesh(gearGeo(0.4, 8, 0.28), getMat(COLORS.silver, { metal: true, rough: 0.3 }));
  } else if (type === 'rare') {
    mesh = new THREE.Mesh(getRareGeo(), glowMat(COLORS.purple, 1.8)); r = 1.3;
  } else if (type === 'magnet') {
    mesh = specsToMeshes([
      { g: boxGeo(0.18, 0.55, 0.18), c: COLORS.red, x: -0.28, y: 0.55, z: 0 },
      { g: boxGeo(0.18, 0.55, 0.18), c: COLORS.red, x: 0.28, y: 0.55, z: 0 },
      { g: boxGeo(0.74, 0.2, 0.18), c: COLORS.red, x: 0, y: 0.92, z: 0 },
      { g: boxGeo(0.2, 0.16, 0.2), c: COLORS.white, x: -0.28, y: 0.22, z: 0 },
      { g: boxGeo(0.2, 0.16, 0.2), c: COLORS.white, x: 0.28, y: 0.22, z: 0 },
    ]).mesh;
  } else if (type === 'turbo') {
    mesh = specsToMeshes([
      { g: coneGeo(0.3, 0.5, 4), c: COLORS.yellow, x: 0, y: 0.85, z: 0, ry: Math.PI / 4 },
      { g: coneGeo(0.22, 0.42, 4), c: COLORS.yellow, x: 0.08, y: 0.3, z: 0, ry: Math.PI / 4, rz: Math.PI },
    ]).mesh;
  } else if (type === 'shield') {
    mesh = new THREE.Mesh(sphGeo(0.42, 12), getMat(COLORS.azure, { transparent: true, opacity: 0.55, rough: 0.15 }));
    mesh.position.y = 0.6;
    const core = new THREE.Mesh(sphGeo(0.2, 10), glowMat(COLORS.azure, 1.6));
    mesh.add(core);
  } else if (type === 'medkit') {
    // АПТЕЧКА «+1 ЖИЗНЬ»: видно издалека — крупный белый блок с красным
    // крестом на всех гранях, столб света-маяк, пульсирующее кольцо
    // на земле и парящий знак «+» лицом к камере
    mesh = new THREE.Mesh(brickGeo(1.2, 1.2, 1.0, false), getMat(COLORS.white, { rough: 0.28 }));
    mesh.castShadow = true;
    for (const s of [-1, 1]) {
      const cf = new THREE.Mesh(boxGeo(0.74, 0.74, 0.07), crossMat());
      cf.position.set(0, 0.42, s * 0.55);
      mesh.add(cf);
      const cs = new THREE.Mesh(boxGeo(0.07, 0.74, 0.74), crossMat());
      cs.position.set(s * 0.64, 0.42, 0);
      mesh.add(cs);
    }
    const heart = new THREE.Mesh(sphGeo(0.17, 8), glowMat(COLORS.red, 2.4));
    heart.position.set(0, 1.12, 0);
    mesh.add(heart);
    // маяк-столб света над аптечкой (пульсирует — см. update в world.js)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xff4a4a, transparent: true, opacity: 0.3,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(cylGeo(0.34, 6.5, 10, true), beamMat);
    beam.position.y = 3.7;
    mesh.add(beam);
    const beamInMat = beamMat.clone(); beamInMat.color.set(0xffffff); beamInMat.opacity = 0.34;
    const beamIn = new THREE.Mesh(cylGeo(0.17, 6.5, 10, true), beamInMat);
    beamIn.position.y = 3.7;
    mesh.add(beamIn);
    // пульсирующее кольцо-подсветка на земле
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.94, 26),
      new THREE.MeshBasicMaterial({
        color: 0xff5a5a, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    mesh.add(ring);
    // знак «+», всегда обращён к камере
    const plus = new THREE.Sprite(plusSprMat());
    plus.scale.set(0.95, 0.95, 1);
    plus.position.y = 2.1;
    mesh.add(plus);
    r = 1.5;
    result.beamMats = [beamMat, beamInMat];
    result.ring = ring;
    result.plus = plus;
  } else if (type === 'lucky') {
    // Счастливый кубик: золотой блок с «?» — случайный приз при сборе
    mesh = new THREE.Mesh(brickGeo(0.88, 0.88, 1.0, false), goldMat());
    mesh.castShadow = true;
    const q = new THREE.Sprite(luckySprMat());
    q.scale.set(0.66, 0.66, 1);
    q.position.y = 0.62;
    mesh.add(q);
    const halo = new THREE.Mesh(sphGeo(0.62, 12), getMat(COLORS.gold, { transparent: true, opacity: 0.3, rough: 0.3 }));
    halo.position.y = 0.55;
    mesh.add(halo);
    r = 1.3;
  } else { // special — звезда
    mesh = specsToMeshes([
      { g: boxGeo(0.85, 0.24, 0.24), c: COLORS.purple, x: 0, y: 0.6, z: 0, m: glowMat(COLORS.purple, 1.4), rz: 0 },
      { g: boxGeo(0.85, 0.24, 0.24), c: COLORS.purple, x: 0, y: 0.6, z: 0, m: glowMat(COLORS.purple, 1.4), rz: Math.PI / 4 },
    ]).mesh; r = 1.3;
  }
  result.mesh = mesh;
  result.r = r;
  return result;
}

// ------------------ Препятствия ------------------
class Obstacle {
  constructor(type) {
    this.type = type;
    this.group = new THREE.Group();
    this.worldZ = 0; this.dz = 0; this.lanes = [];
    this.smashable = false; this.broken = false;
    this.halfLen = 0.5;
  }
  supportAt(x, z) { return -Infinity; }
  update(dt, time, player, speed) {}
  hitTest(p) { return false; }
  smash() { this.broken = true; this.group.visible = false; }
}

// Барьер — перепрыгнуть
function makeBarrier(rng) {
  const o = new Obstacle('barrier');
  o.smashable = true;
  const lanes = coin(rng) ? [RI(rng, 0, 2)] : (coin(rng) ? [0, 1] : [1, 2]);
  o.lanes = lanes;
  const specs = [];
  for (const L of lanes) {
    const x = LANE_X[L];
    specs.push(
      { g: plateGeo(2.3, 0.55, false), c: COLORS.red, x, y: 0, z: 0 },
      { g: plateGeo(2.3, 0.5, false), c: COLORS.white, x, y: 0.5, z: 0 },
      { g: plateGeo(2.3, 0.5, false), c: COLORS.red, x, y: 0.86, z: 0 },
      { g: boxGeo(2.3, 0.14, 0.12), c: COLORS.yellow, x, y: 1.3, z: -0.28, m: glowMat(COLORS.yellow, 1.3) },
    );
    hazardMarks(specs, x, 0.5);
  }
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
  attachWarn(o, lanesX(lanes), 2.1);
  o.hitTest = (p) => {
    if (o.broken) return false;
    for (const L of lanes) {
      if (Math.abs(p.x - LANE_X[L]) < 1.1 + 0.42 && p.y < 1.1 && Math.abs(p.z - o.worldZ) < 0.4 + p.d / 2) return true;
    }
    return false;
  };
  o.halfLen = 0.5;
  return o;
}

// Стена — объехать
function makeWall(rng) {
  const o = new Obstacle('wall');
  o.smashable = true;
  const L = RI(rng, 0, 2);
  o.lanes = [L];
  const x = LANE_X[L];
  // стена всегда в «опасной» раскраске: красный + белая полоса + шевроны
  const specs = [
    { g: brickGeo(2.3, 1.1, 1.07, false), c: COLORS.red, x, y: 0, z: 0 },
    { g: brickGeo(2.3, 1.1, 1.07, false), c: COLORS.white, x, y: 1.07, z: 0 },
    { g: brickGeo(2.3, 1.1, 1.07, false), c: COLORS.red, x, y: 2.14, z: 0 },
    { g: plateGeo(2.5, 1.3, false), c: COLORS.yellow, x, y: 3.21, z: 0 },
    { g: boxGeo(0.62, 0.24, 0.14), c: COLORS.dark, x: x - 0.5, y: 1.62, z: -0.57, rz: 0.6 },
    { g: boxGeo(0.62, 0.24, 0.14), c: COLORS.dark, x: x + 0.5, y: 1.62, z: -0.57, rz: -0.6 },
    { g: boxGeo(0.62, 0.24, 0.14), c: COLORS.dark, x: x - 0.5, y: 2.5, z: -0.57, rz: -0.6 },
    { g: boxGeo(0.62, 0.24, 0.14), c: COLORS.dark, x: x + 0.5, y: 2.5, z: -0.57, rz: 0.6 },
  ];
  hazardMarks(specs, x, 0.7);
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
  attachWarn(o, x, 4.2);
  o.hitTest = (p) => !o.broken && Math.abs(p.x - LANE_X[L]) < 1.15 + 0.42 && p.y < 3.2 &&
    Math.abs(p.z - o.worldZ) < 0.55 + p.d / 2;
  o.halfLen = 0.7;
  return o;
}

// Перекладина (подкат) или низкий тоннель
function makeOverhang(rng, long) {
  const o = new Obstacle(long ? 'tunnel' : 'overhang');
  const L = RI(rng, 0, 2);
  o.lanes = [L];
  const len = long ? 6.5 : 2.6;
  o.halfLen = len / 2 + 0.3;
  const specs = [];
  for (const dz of [-len / 2, len / 2]) {
    specs.push({ g: boxGeo(0.35, 2.7, 0.35), c: COLORS.red, x: LANE_X[L] - 1.0, y: 0, z: dz });
    specs.push({ g: boxGeo(0.35, 2.7, 0.35), c: COLORS.red, x: LANE_X[L] + 1.0, y: 0, z: dz });
  }
  specs.push({ g: brickGeo(2.7, len, 1.2, false), c: COLORS.yellow, x: LANE_X[L], y: 1.1, z: 0 });
  // чёрные полосы на жёлтой балке — читается как «опасность, подкат»
  const stripes = long ? 4 : 2;
  for (let i = 0; i < stripes; i++) {
    specs.push({ g: boxGeo(2.74, 0.6, 0.16), c: COLORS.dark, x: LANE_X[L], y: 1.7, z: -len / 2 + (i + 0.5) * (len / stripes) });
  }
  for (const dz of [-len / 2, len / 2]) {
    specs.push({ g: sphGeo(0.17, 8), c: COLORS.red, x: LANE_X[L], y: 2.48, z: dz, m: glowMat(COLORS.red, 2.2) });
  }
  if (long) {
    for (let i = 0; i < 4; i++) specs.push({ g: plateGeo(2.7, 0.4, false), c: COLORS.yellow, x: LANE_X[L], y: 1.0, z: -len / 2 + 0.8 + i * 1.6 });
  }
  hazardMarks(specs, LANE_X[L], len / 2 + 0.25);
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
  attachWarn(o, LANE_X[L], 3.5);
  o.hitTest = (p) => {
    if (p.y + p.h <= 1.05) return false; // подкат прошёл
    return Math.abs(p.x - LANE_X[L]) < 1.0 + 0.42 && Math.abs(p.z - o.worldZ) < len / 2 + p.d / 2;
  };
  return o;
}

// Пропасть — перепрыгнуть (пол здесь не строится)
function makeGap(rng, wide) {
  const o = new Obstacle('gap');
  const len = wide ? R(rng, 4.2, 5) : R(rng, 4.5, 6.2);
  o.halfLen = len / 2;
  o.zHalf = len / 2;
  o.lanes = wide ? [0, 1, 2] : (coin(rng) ? [RI(rng, 0, 2)] : (coin(rng) ? [0, 1] : [1, 2]));
  const specs = [];
  for (const s of [-1, 1]) {
    for (const L of o.lanes) {
      specs.push({ g: plateGeo(2.8, 0.5, false), c: COLORS.red, x: LANE_X[L], y: 0.04, z: s * (len / 2 + 0.25) });
      specs.push({ g: plateGeo(2.8, 0.35, false), c: COLORS.white, x: LANE_X[L], y: 0.07, z: s * (len / 2 + 0.62) });
      // сигнальные огни на кромке
      specs.push({ g: sphGeo(0.15, 8), c: COLORS.red, x: LANE_X[L] - 1.2, y: 0.4, z: s * (len / 2 + 0.25), m: glowMat(COLORS.red, 2.4) });
      specs.push({ g: sphGeo(0.15, 8), c: COLORS.red, x: LANE_X[L] + 1.2, y: 0.4, z: s * (len / 2 + 0.25), m: glowMat(COLORS.red, 2.4) });
    }
  }
  for (const L of o.lanes) specs.push({ g: boxGeo(2.7, 0.5, len), c: COLORS.black, x: LANE_X[L], y: -0.95, z: 0 });
  o.group.add(specsToMeshes(specs).mesh);
  attachWarn(o, lanesX(o.lanes), 2.9);
  o.inGap = (x, z) => {
    if (z < o.worldZ - o.zHalf + 0.15 || z > o.worldZ + o.zHalf - 0.15) return false;
    for (const L of o.lanes) if (Math.abs(x - LANE_X[L]) < 1.3) return true;
    return false;
  };
  return o;
}

// Вращающийся механизм — прыжок по таймингу
function makeSpinner(rng) {
  const o = new Obstacle('spinner');
  const side = coin(rng) ? -1 : 1;
  const postX = side * 4.7;
  const len = 5.7;
  const speed = R(rng, 1.7, 2.6) * (coin(rng) ? 1 : -1);
  const specs = [
    { g: cylGeo(0.42, 2.4, 10), c: COLORS.dark, x: postX, y: 0, z: 0 },
    { g: cylGeo(0.3, 0.6, 8), c: COLORS.yellow, x: postX, y: 2.4, z: 0 },
  ];
  o.group.add(specsToMeshes(specs).mesh);
  const bar = specsToMeshes([
    { g: boxGeo(len, 0.42, 0.42), c: COLORS.red, x: 0, y: 0, z: 0 },
    { g: boxGeo(0.66, 0.56, 0.56), c: COLORS.yellow, x: -len / 2 + 0.3, y: 0, z: 0 },
    { g: boxGeo(0.66, 0.56, 0.56), c: COLORS.yellow, x: len / 2 - 0.3, y: 0, z: 0 },
  ], { cast: true }).mesh;
  bar.position.set(postX + side * len / 2, 0.58, 0);
  o.group.add(bar);
  hazardMarksFull(o.specs = [], 3.5);
  o.group.add(specsToMeshes(o.specs).mesh);
  attachWarn(o, 0, 2.9);
  o.bar = bar;
  o.speed = speed;
  o.angle = 0;
  o.update = (dt, time) => {
    bar.rotation.y = time * speed;
    o.angle = time * speed;
  };
  o.hitTest = (p) => {
    if (p.y > 0.9) return false; // перепрыгнул
    const relX = p.x - (postX + side * len / 2);
    const relZ = p.z - o.worldZ;
    const a = o.angle || 0;
    const c = Math.cos(a), s = Math.sin(a);
    const lx = relX * c - relZ * s;
    const lz = relX * s + relZ * c;
    return Math.abs(lz) < 0.45 + p.d / 2 && Math.abs(lx) < len / 2 + p.w / 2;
  };
  o.halfLen = len / 2;
  return o;
}

// Падающий кирпич — уйти с полосы или перепрыгнуть
function makeFalling(rng) {
  const o = new Obstacle('falling');
  const L = RI(rng, 0, 2);
  o.lanes = [L];
  o.smashable = true;
  const brick = new THREE.Mesh(brickGeo(1.5, 1.5, 1.3), getMat(pick(rng, [COLORS.red, COLORS.orange, COLORS.purple])));
  brick.castShadow = true;
  brick.position.set(LANE_X[L], 13, 0);
  o.group.add(brick);
  const warn = new THREE.Mesh(plateGeo(2.3, 2.3, false),
    new THREE.MeshBasicMaterial({ color: COLORS.red, transparent: true, opacity: 0.5, depthWrite: false }));
  warn.position.set(LANE_X[L], 0.06, 0);
  o.group.add(warn);
  const warnBorder = new THREE.Mesh(plateGeo(2.7, 2.7, false),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  warnBorder.position.set(LANE_X[L], 0.04, 0);
  o.group.add(warnBorder);
  attachWarn(o, LANE_X[L], 3.4);
  o.brick = brick; o.warn = warn;
  o.state = 'idle'; o.y = 13; o.vy = 0;
  o.update = (dt, time, player, speed) => {
    const dz = o.worldZ - player.z;
    if (o.state === 'idle' && dz < 18) o.state = 'warn';
    if (o.state === 'warn') {
      warn.material.opacity = 0.35 + Math.abs(Math.sin(time * 10)) * 0.45;
      if (dz < speed * 1.0 + 2) { o.state = 'drop'; o.vy = -2; }
    } else if (o.state === 'drop') {
      o.vy += -30 * dt;
      o.y += o.vy * dt;
      brick.position.y = o.y;
      brick.rotation.y += dt * 3;
      if (o.y <= 0) { o.y = 0; o.state = 'landed'; o.timer = 2.6; brick.rotation.y = 0; }
    } else if (o.state === 'landed') {
      o.timer -= dt;
      if (o.timer <= 0) o.state = 'gone';
    }
    brick.visible = o.state !== 'gone';
    warn.visible = o.state === 'warn' || o.state === 'drop';
    if (o.state === 'gone') o.broken = true;
  };
  o.hitTest = (p) => {
    if (o.state !== 'drop' && o.state !== 'landed') return false;
    if (o.state === 'drop' && o.y > 2.2) return false;
    return Math.abs(p.x - LANE_X[L]) < 0.85 + 0.42 && p.y < o.y + 1.3 && Math.abs(p.z - o.worldZ) < 0.85 + p.d / 2;
  };
  o.halfLen = 1;
  return o;
}

// Робот — прыжок или смена полосы
function makeRobot(rng) {
  const o = new Obstacle('robot');
  o.smashable = true;
  const c = pick(rng, [COLORS.azure, COLORS.red, COLORS.purple, COLORS.teal]);
  const specs = [
    { g: boxGeo(0.95, 0.85, 0.8), c, x: 0, y: 0.45, z: 0 },
    { g: boxGeo(0.6, 0.45, 0.55), c: COLORS.dark, x: 0, y: 1.1, z: 0 },
    { g: boxGeo(0.44, 0.12, 0.1), c: COLORS.neon, x: 0, y: 1.14, z: 0.3, m: glowMat(COLORS.neon, 1.8) },
    { g: boxGeo(0.18, 0.4, 0.18), c: COLORS.dark, x: -0.3, y: 0, z: 0.15 },
    { g: boxGeo(0.18, 0.4, 0.18), c: COLORS.dark, x: 0.3, y: 0, z: 0.15 },
    { g: cylGeo(0.05, 0.35, 6), c: COLORS.silver, x: 0, y: 1.3, z: 0 },
    { g: sphGeo(0.09, 6), c: COLORS.red, x: 0, y: 1.65, z: 0, m: glowMat(COLORS.red, 2) },
  ];
  const body = specsToMeshes(specs, { cast: true }).mesh;
  o.group.add(body);
  o.body = body;
  attachWarn(o, 0, 2.0, body);
  hazardMarksFull(o.specs = [], 1.25);
  o.group.add(specsToMeshes(o.specs).mesh);
  o.speed = R(rng, 0.9, 1.5);
  o.phase = rng() * Math.PI * 2;
  o.x = 0;
  o.update = (dt, time) => {
    const x = Math.sin(time * o.speed + o.phase) * 2.6;
    o.x = x;
    body.position.x = x;
    body.rotation.y = Math.cos(time * o.speed + o.phase) * 0.5;
  };
  o.hitTest = (p) => !o.broken && Math.abs(p.x - o.x) < 0.55 + 0.42 && p.y < 1.35 &&
    Math.abs(p.z - o.worldZ) < 0.5 + p.d / 2;
  o.halfLen = 0.7;
  return o;
}

// Кран с грузом-маятником
function makeCrane(rng) {
  const o = new Obstacle('crane');
  o.smashable = true;
  const specs = [
    { g: boxGeo(0.6, 5.4, 0.6), c: COLORS.yellow, x: -4.8, y: 0, z: 0 },
    { g: boxGeo(0.6, 5.4, 0.6), c: COLORS.yellow, x: 4.8, y: 0, z: 0 },
    { g: boxGeo(10.2, 0.5, 0.7), c: COLORS.dark, x: 0, y: 5.4, z: 0 },
  ];
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
  const trolley = new THREE.Group();
  const cab = new THREE.Mesh(boxGeo(0.7, 0.5, 0.6), getMat(COLORS.orange));
  trolley.add(cab);
  const cable = new THREE.Mesh(boxGeo(0.08, 3.9, 0.08), getMat(COLORS.dark));
  cable.position.y = -2.2;
  trolley.add(cable);
  const load = new THREE.Mesh(brickGeo(1.5, 1.5, 1.2, false), getMat(COLORS.red));
  load.position.y = -4.5; load.castShadow = true;
  trolley.add(load);
  trolley.position.set(0, 5.15, 0);
  o.group.add(trolley);
  o.trolley = trolley;
  attachWarn(o, 0, -2.6, trolley);
  hazardMarksFull(o.specs = [], 1.5);
  o.group.add(specsToMeshes(o.specs).mesh);
  o.speed = R(rng, 0.8, 1.3);
  o.phase = rng() * Math.PI * 2;
  o.x = 0;
  o.update = (dt, time) => {
    const x = Math.sin(time * o.speed + o.phase) * 3.1;
    o.x = x;
    trolley.position.x = x;
    trolley.rotation.z = Math.cos(time * o.speed + o.phase) * 0.12;
  };
  o.hitTest = (p) => !o.broken && Math.abs(p.x - o.x) < 0.85 + 0.42 && p.y < 1.35 &&
    Math.abs(p.z - o.worldZ) < 0.85 + p.d / 2;
  o.halfLen = 1;
  return o;
}

// Движущаяся платформа над пропастью
function makePlatform(rng) {
  const o = new Obstacle('platform');
  const gapLen = 5.6;
  o.zHalf = gapLen / 2;
  o.lanes = [0, 1, 2];
  const lane = RI(rng, 0, 2);
  o.lane = lane;
  const plat = specsToMeshes([
    { g: plateGeo(2.6, 3.1, false), c: COLORS.gold, x: 0, y: -0.4, z: 0, m: goldMat() },
    { g: plateGeo(2.2, 2.7, false), c: COLORS.yellow, x: 0, y: -0.32, z: 0 },
    { g: boxGeo(0.3, 0.3, 0.3), c: COLORS.orange, x: -1, y: -0.12, z: 0 },
    { g: boxGeo(0.3, 0.3, 0.3), c: COLORS.orange, x: 1, y: -0.12, z: 0 },
  ], { cast: true }).mesh;
  plat.position.set(LANE_X[lane], 0, 0);
  o.group.add(plat);
  const edge = specsToMeshes([
    { g: plateGeo(9.4, 0.5, false), c: COLORS.red, x: 0, y: 0.04, z: -gapLen / 2 - 0.25 },
    { g: plateGeo(9.4, 0.5, false), c: COLORS.red, x: 0, y: 0.04, z: gapLen / 2 + 0.25 },
  ]).mesh;
  o.group.add(edge);
  o.plat = plat;
  o.speed = R(rng, 0.7, 1.1);
  o.phase = rng() * Math.PI * 2;
  o.zoff = 0;
  o.update = (dt, time) => {
    o.zoff = Math.sin(time * o.speed + o.phase) * 1.75;
    plat.position.z = o.zoff;
  };
  o.inGap = (x, z) => z > o.worldZ - gapLen / 2 + 0.15 && z < o.worldZ + gapLen / 2 - 0.15;
  o.supportAt = (x, z) => {
    if (Math.abs(x - LANE_X[o.lane]) < 1.35 && Math.abs(z - (o.worldZ + o.zoff)) < 1.6) return 0.02;
    return -Infinity;
  };
  o.halfLen = gapLen / 2;
  return o;
}

// ВОРОТА ПОДКАТА на все полосы: объехать нельзя, прыгнуть нельзя — только подкат
function makeSlideGate(rng) {
  const o = new Obstacle('slideGate');
  o.lanes = [0, 1, 2];
  const len = 2.3;
  o.halfLen = len / 2 + 0.2;
  const specs = [
    // стойки по краям дороги
    { g: boxGeo(0.6, 2.9, 0.6), c: COLORS.red, x: -4.3, y: 0, z: -len / 2 },
    { g: boxGeo(0.6, 2.9, 0.6), c: COLORS.red, x: -4.3, y: 0, z: len / 2 },
    { g: boxGeo(0.6, 2.9, 0.6), c: COLORS.red, x: 4.3, y: 0, z: -len / 2 },
    { g: boxGeo(0.6, 2.9, 0.6), c: COLORS.red, x: 4.3, y: 0, z: len / 2 },
    // низкая перекладина на всех полосах: просвет только подкатом
    { g: brickGeo(9.2, len, 1.15, false), c: COLORS.red, x: 0, y: 1.15, z: 0 },
    { g: brickGeo(9.2, len, 0.55, false), c: COLORS.white, x: 0, y: 2.3, z: 0 },
  ];
  // стрелки вниз — прямая подсказка «подкат!»
  for (let i = -2; i <= 2; i++) {
    specs.push({ g: coneGeo(0.26, 0.55, 4), c: COLORS.yellow, x: i * 1.7, y: 1.62, z: 0, rx: Math.PI, m: glowMat(COLORS.yellow, 1.5) });
  }
  // мигающие лампы
  for (const x of [-3.3, 0, 3.3]) {
    specs.push({ g: sphGeo(0.17, 8), c: COLORS.red, x, y: 2.92, z: 0, m: glowMat(COLORS.red, 2.6) });
  }
  hazardMarksFull(specs, len / 2 + 0.3);
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
  attachWarn(o, 0, 3.7);
  o.hitTest = (p) => !o.broken && p.y + p.h > 1.08 && Math.abs(p.z - o.worldZ) < len / 2 + p.d / 2 - 0.05;
  return o;
}

// Разрушающийся мост — бежать без остановки!
function makeBridge(rng) {
  const o = new Obstacle('bridge');
  o.lanes = [0, 1, 2];
  const tileLen = 1.9;
  const n = 3;
  o.tiles = [];
  const specs = [];
  const bridgeHalf = (n * tileLen) / 2;
  specs.push({ g: plateGeo(9.2, 0.5, false), c: COLORS.red, x: 0, y: 0.03, z: -bridgeHalf - 0.42 });
  specs.push({ g: plateGeo(9.2, 0.38, false), c: COLORS.white, x: 0, y: 0.05, z: -bridgeHalf - 0.82 });
  attachWarn(o, 0, 2.6);
  for (let i = 0; i < n; i++) {
    const tz = (i - (n - 1) / 2) * tileLen;
    const tile = new THREE.Group();
    const m = specsToMeshes([
      { g: plateGeo(9.0, tileLen, false), c: i % 2 ? COLORS.orange : COLORS.yellow, x: 0, y: -0.4, z: 0 },
      { g: boxGeo(1.2, 0.3, 0.3), c: COLORS.dark, x: -2.5, y: -0.65, z: 0 },
      { g: boxGeo(1.2, 0.3, 0.3), c: COLORS.dark, x: 2.5, y: -0.65, z: 0 },
    ], { cast: true }).mesh;
    tile.add(m);
    tile.position.z = tz;
    o.group.add(tile);
    o.tiles.push({ mesh: tile, z: tz, state: 0, y: 0, vy: 0, delay: 0.12 * i + 0.1 });
  }
  o.zHalf = (n * tileLen) / 2;
  o.triggered = false;
  o.update = (dt, time, player) => {
    if (!o.triggered && player.z > o.worldZ - 9) o.triggered = true;
    if (!o.triggered) return;
    let any = false;
    for (const t of o.tiles) {
      if (t.state === 0) {
        t.delay -= dt;
        if (t.delay <= 0) t.state = 1;
        any = true;
      } else if (t.state === 1) {
        t.vy -= 30 * dt;
        t.y += t.vy * dt;
        t.mesh.position.y = t.y;
        t.mesh.rotation.x += dt * 0.8;
        if (t.y < -14) t.state = 2;
        any = true;
      }
    }
    if (!any) o.broken = true;
  };
  o.supportAt = (x, z) => {
    for (const t of o.tiles) {
      if (t.state !== 0) continue;
      if (Math.abs(z - (o.worldZ + t.z)) < tileLen / 2 + 0.1 && Math.abs(x) < 4.5) return 0;
    }
    return -Infinity;
  };
  o.halfLen = o.zHalf;
  return o;
}

export const OBSTACLE_MAKERS = {
  barrier: makeBarrier,
  wall: makeWall,
  overhang: (rng) => makeOverhang(rng, false),
  tunnel: (rng) => makeOverhang(rng, true),
  slideGate: makeSlideGate,
  gap: (rng) => makeGap(rng, false),
  gapWide: (rng) => makeGap(rng, true),
  spinner: makeSpinner,
  falling: makeFalling,
  robot: makeRobot,
  crane: makeCrane,
  platform: makePlatform,
  bridge: makeBridge,
};

// План препятствий чанка: minGap гарантирует честные интервалы на скорости
export function planObstacles(rng, difficulty, themeObstacles, chunkZ0, lastWorldZ, minGap) {
  const plan = [];
  let cursor = Math.max(chunkZ0 - 4, lastWorldZ + minGap);
  const maxN = difficulty < 1 ? (rng() < 0.6 ? 1 : 0)
    : difficulty < 2 ? (rng() < 0.5 ? 1 : 2)
    : difficulty < 3 ? (rng() < 0.25 ? 1 : 2)
    : 2;
  for (let i = 0; i < maxN; i++) {
    let z = cursor + (i === 0 ? R(rng, 0, 4) : minGap * R(rng, 0.9, 1.4));
    if (z > chunkZ0 + 14) break;
    const roll = rng();
    let type;
    if (roll < 0.21) type = 'barrier';
    else if (roll < 0.35) type = pick(rng, ['wall', 'barrier']);
    else if (roll < 0.49) type = pick(rng, ['overhang', 'tunnel']);
    else if (roll < 0.60) type = 'slideGate';           // только подкат!
    else if (roll < 0.72) type = difficulty >= 1 ? pick(rng, ['gap', 'gapWide']) : 'barrier';
    else if (roll < 0.81) type = difficulty >= 1 ? 'spinner' : 'overhang';
    else if (roll < 0.89) type = difficulty >= 2 ? 'falling' : 'wall';
    else if (roll < 0.94) type = difficulty >= 2 ? 'robot' : 'barrier';
    else type = difficulty >= 2 ? pick(rng, ['crane', 'bridge', 'platform']) : 'gap';
    if (rng() < 0.45) type = pick(rng, themeObstacles);
    if (type === 'bridge' && difficulty < 2) type = 'gap';
    if (type === 'gapWide' && difficulty < 1) type = 'gap';
    plan.push({ type, dz: z - chunkZ0 });
    cursor = z;
  }
  return plan;
}

export function laneOf(x) {
  // LANE_X = [2.6, 0, -2.6]: мировая +X — ЭКРАН СЛЕВА (камера смотрит вдоль +Z)
  if (x > 1.3) return 0;
  if (x > -1.3) return 1;
  return 2;
}
