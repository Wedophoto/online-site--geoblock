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

// ------------------ Собираемые детали ------------------
let rareGeo = null;
function getRareGeo() { if (!rareGeo) rareGeo = new THREE.OctahedronGeometry(0.42); return rareGeo; }

export const ITEM_POINTS = { brick: 10, gold: 50, gear: 30, rare: 150, magnet: 20, turbo: 20, shield: 20, special: 20 };

export function makeCollectible(type, rng) {
  let mesh, r = 1.15;
  if (type === 'brick') {
    mesh = new THREE.Mesh(brickGeo(0.72, 0.72, 0.86), getMat(pick(rng, [COLORS.red, COLORS.yellow, COLORS.azure, COLORS.green, COLORS.orange, COLORS.pink])));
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
  } else { // special — звезда
    mesh = specsToMeshes([
      { g: boxGeo(0.85, 0.24, 0.24), c: COLORS.purple, x: 0, y: 0.6, z: 0, m: glowMat(COLORS.purple, 1.4), rz: 0 },
      { g: boxGeo(0.85, 0.24, 0.24), c: COLORS.purple, x: 0, y: 0.6, z: 0, m: glowMat(COLORS.purple, 1.4), rz: Math.PI / 4 },
    ]).mesh; r = 1.3;
  }
  return { type, mesh, r, points: ITEM_POINTS[type], taken: false, phase: rng() * Math.PI * 2, baseY: 0 };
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
  for (const L of lanes) {
    const m = specsToMeshes([
      { g: plateGeo(2.3, 0.55, false), c: COLORS.dark, x: LANE_X[L], y: 0, z: 0 },
      { g: plateGeo(2.3, 0.5, false), c: COLORS.yellow, x: LANE_X[L], y: 0.5, z: 0 },
      { g: plateGeo(2.3, 0.5, false), c: COLORS.red, x: LANE_X[L], y: 0.86, z: 0 },
    ], { cast: true });
    o.group.add(m.mesh);
  }
  o.hitTest = (p) => {
    if (o.broken) return false;
    for (const L of lanes) {
      if (Math.abs(p.x - LANE_X[L]) < 1.1 + 0.42 && p.y < 0.95 && Math.abs(p.z - o.worldZ) < 0.4 + p.d / 2) return true;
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
  const c = pick(rng, [COLORS.red, COLORS.blue, COLORS.green, COLORS.orange, COLORS.purple]);
  const m = specsToMeshes([
    { g: brickGeo(2.3, 1.1, 1.07, false), c, x: LANE_X[L], y: 0, z: 0 },
    { g: brickGeo(2.3, 1.1, 1.07, false), c: COLORS.light, x: LANE_X[L], y: 1.07, z: 0 },
    { g: brickGeo(2.3, 1.1, 1.07, false), c, x: LANE_X[L], y: 2.14, z: 0 },
    { g: plateGeo(2.5, 1.3, false), c: COLORS.yellow, x: LANE_X[L], y: 3.21, z: 0 },
  ], { cast: true });
  o.group.add(m.mesh);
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
  const c = pick(rng, [COLORS.gray, COLORS.silver, COLORS.orange, COLORS.teal]);
  for (const dz of [-len / 2, len / 2]) {
    specs.push({ g: boxGeo(0.35, 2.7, 0.35), c: COLORS.dark, x: LANE_X[L] - 1.0, y: 0, z: dz });
    specs.push({ g: boxGeo(0.35, 2.7, 0.35), c: COLORS.dark, x: LANE_X[L] + 1.0, y: 0, z: dz });
  }
  specs.push({ g: brickGeo(2.7, len, 1.2, false), c, x: LANE_X[L], y: 1.1, z: 0 });
  if (long) {
    for (let i = 0; i < 4; i++) specs.push({ g: plateGeo(2.7, 0.4, false), c: COLORS.yellow, x: LANE_X[L], y: 1.0, z: -len / 2 + 0.8 + i * 1.6 });
  }
  o.group.add(specsToMeshes(specs, { cast: true }).mesh);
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
    }
  }
  for (const L of o.lanes) specs.push({ g: boxGeo(2.7, 0.5, len), c: COLORS.black, x: LANE_X[L], y: -0.95, z: 0 });
  o.group.add(specsToMeshes(specs).mesh);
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
    { g: boxGeo(len, 0.42, 0.42), c: COLORS.orange, x: 0, y: 0, z: 0 },
    { g: boxGeo(0.6, 0.5, 0.5), c: COLORS.yellow, x: -len / 2 + 0.3, y: 0, z: 0 },
    { g: boxGeo(0.6, 0.5, 0.5), c: COLORS.yellow, x: len / 2 - 0.3, y: 0, z: 0 },
  ], { cast: true }).mesh;
  bar.position.set(postX + side * len / 2, 0.58, 0);
  o.group.add(bar);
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

// Разрушающийся мост — бежать без остановки!
function makeBridge(rng) {
  const o = new Obstacle('bridge');
  o.lanes = [0, 1, 2];
  const tileLen = 1.9;
  const n = 3;
  o.tiles = [];
  const specs = [];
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
    if (roll < 0.24) type = 'barrier';
    else if (roll < 0.42) type = pick(rng, ['wall', 'barrier']);
    else if (roll < 0.54) type = pick(rng, ['overhang', 'tunnel']);
    else if (roll < 0.68) type = difficulty >= 1 ? pick(rng, ['gap', 'gapWide']) : 'barrier';
    else if (roll < 0.78) type = difficulty >= 1 ? 'spinner' : 'overhang';
    else if (roll < 0.86) type = difficulty >= 2 ? 'falling' : 'wall';
    else if (roll < 0.92) type = difficulty >= 2 ? 'robot' : 'barrier';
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
  if (x < -1.3) return 0;
  if (x < 1.3) return 1;
  return 2;
}
