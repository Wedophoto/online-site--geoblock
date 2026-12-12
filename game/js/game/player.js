// LEGO-человечек: 6 персонажей, процедурные анимации, физика
import * as THREE from '../lib/three.module.js';
import { SKIN_BY_ID } from './skins.js';
import { getMat, COLORS, brickGeo, cylGeo, sphGeo, boxGeo, glassMat, glowMat } from './materials.js';
import { LANE_X, GRAVITY, JUMP_V, SLIDE_TIME, PLAYER_H, PLAYER_SLIDE_H, clamp, lerp } from './config.js';

export const CHARACTERS = [
  { id: 'builder', name: 'СТРОИТЕЛЬ', torso: COLORS.blue, acc: COLORS.yellow, legs: COLORS.dark, hat: 'helmet', hatC: COLORS.yellow },
  { id: 'engineer', name: 'ИНЖЕНЕР', torso: COLORS.orange, acc: COLORS.white, legs: COLORS.blue, hat: 'helmet', hatC: COLORS.white },
  { id: 'cosmo', name: 'КОСМОНАВТ', torso: COLORS.white, acc: COLORS.orange, legs: COLORS.white, hat: 'dome', hatC: COLORS.white },
  { id: 'robo', name: 'РОБОТОТЕХНИК', torso: COLORS.teal, acc: COLORS.dark, legs: COLORS.gray, hat: 'goggles', hatC: COLORS.dark },
  { id: 'mech', name: 'МЕХАНИК', torso: COLORS.dark, acc: COLORS.red, legs: COLORS.gray, hat: 'cap', hatC: COLORS.red },
  { id: 'explorer', name: 'ИССЛЕДОВАТЕЛЬ', torso: COLORS.green, acc: COLORS.brown, legs: COLORS.brown, hat: 'hat', hatC: COLORS.brown },
];

const faceCache = new Map();
function faceTexture(id) {
  if (faceCache.has(id)) return faceCache.get(id);
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffc93c'; x.fillRect(0, 0, 256, 128);
  x.fillStyle = '#1b1f23';
  const eye = (cx) => { x.beginPath(); x.ellipse(cx, 52, 11, 14, 0, 0, Math.PI * 2); x.fill(); };
  eye(98); eye(158);
  x.lineWidth = 9; x.strokeStyle = '#1b1f23'; x.lineCap = 'round';
  x.beginPath(); x.arc(128, 74, 34, 0.25 * Math.PI, 0.75 * Math.PI); x.stroke();
  if (id === 'robo') {
    x.fillStyle = 'rgba(20,24,30,0.92)'; x.fillRect(58, 30, 140, 34);
    x.fillStyle = '#54ffc8'; x.beginPath(); x.ellipse(98, 47, 13, 9, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(158, 47, 13, 9, 0, 0, Math.PI * 2); x.fill();
  }
  if (id === 'mech') { // щетина-улыбка
    x.strokeStyle = '#3c414a'; x.lineWidth = 3;
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(104 + i * 10, 108); x.lineTo(104 + i * 10, 116); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(id, t);
  return t;
}

export function buildMinifig(charId) {
  const ch = SKIN_BY_ID[charId] || CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
  const root = new THREE.Group();
  const parts = {};

  const legGeo = new THREE.BoxGeometry(0.32, 0.74, 0.44);
  legGeo.translate(0, -0.37, 0); legGeo.deleteAttribute('uv');
  const mkLeg = (sx) => {
    const g = new THREE.Group(); g.position.set(sx, 0.76, 0);
    const m = new THREE.Mesh(legGeo, getMat(ch.legs));
    m.castShadow = true; g.add(m);
    const foot = new THREE.Mesh(boxGeo(0.34, 0.14, 0.6), getMat(ch.legs));
    foot.position.set(0, -0.72, 0.06); foot.castShadow = true; g.add(foot);
    return g;
  };
  parts.legL = mkLeg(-0.19); parts.legR = mkLeg(0.19);
  root.add(parts.legL, parts.legR);

  const hip = new THREE.Mesh(boxGeo(0.66, 0.22, 0.46), getMat(ch.legs));
  hip.position.y = 0.82; hip.castShadow = true; root.add(hip);

  const torso = new THREE.Mesh(boxGeo(0.88, 0.62, 0.5), getMat(ch.torso));
  torso.position.y = 1.24; torso.castShadow = true; root.add(torso);
  const acc = new THREE.Mesh(boxGeo(0.9, 0.16, 0.52), getMat(ch.acc));
  acc.position.y = 1.05; root.add(acc);
  const acc2 = new THREE.Mesh(boxGeo(0.9, 0.1, 0.52), getMat(ch.acc));
  acc2.position.y = 1.4; root.add(acc2);
  parts.torso = torso;

  const armGeo = new THREE.BoxGeometry(0.22, 0.52, 0.26);
  armGeo.translate(0, -0.22, 0); armGeo.deleteAttribute('uv');
  const mkArm = (sx) => {
    const g = new THREE.Group(); g.position.set(sx, 1.44, 0);
    g.rotation.z = sx > 0 ? -0.12 : 0.12;
    const m = new THREE.Mesh(armGeo, getMat(ch.torso));
    m.castShadow = true; g.add(m);
    const hand = new THREE.Mesh(cylGeo(0.11, 0.16, 8), getMat(COLORS.skin));
    hand.rotation.x = Math.PI / 2; hand.position.set(0, -0.5, 0.05); g.add(hand);
    return g;
  };
  parts.armL = mkArm(-0.52); parts.armR = mkArm(0.52);
  root.add(parts.armL, parts.armR);

  const headG = new THREE.Group(); headG.position.y = 1.58;
  const headGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.44, 16);
  headGeo.translate(0, 0.22, 0);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTexture(ch.id), roughness: 0.4, metalness: 0.05 });
  const head = new THREE.Mesh(headGeo, faceMat);
  head.castShadow = true; head.rotation.y = Math.PI / 2;
  headG.add(head);
  const stud = new THREE.Mesh(cylGeo(0.2, 0.14, 10), faceMat);
  stud.position.y = 0.46; headG.add(stud);
  root.add(headG);
  parts.head = headG;

  // Головные уборы
  if (ch.hat === 'helmet') {
    const h = new THREE.Mesh(cylGeo(0.4, 0.24, 14), getMat(ch.hatC));
    h.position.y = 0.5; h.castShadow = true; headG.add(h);
    const brim = new THREE.Mesh(cylGeo(0.46, 0.06, 14), getMat(ch.hatC));
    brim.position.y = 0.42; headG.add(brim);
  } else if (ch.hat === 'cap') {
    const h = new THREE.Mesh(cylGeo(0.38, 0.18, 14), getMat(ch.hatC));
    h.position.y = 0.5; headG.add(h);
    const brim = new THREE.Mesh(boxGeo(0.4, 0.05, 0.3), getMat(ch.hatC));
    brim.position.set(0, 0.42, 0.3); headG.add(brim);
  } else if (ch.hat === 'dome') {
    const d = new THREE.Mesh(sphGeo(0.44, 14), glassMat());
    d.position.y = 0.28; headG.add(d);
    const collar = new THREE.Mesh(cylGeo(0.4, 0.1, 14), getMat(ch.hatC));
    collar.position.y = 0.0; headG.add(collar);
    const ant = new THREE.Mesh(cylGeo(0.03, 0.3, 6), getMat(COLORS.red));
    ant.position.set(0.2, 0.68, 0); headG.add(ant);
    const tip = new THREE.Mesh(sphGeo(0.06, 8), glowMatSafe(COLORS.red));
    tip.position.set(0.2, 0.85, 0); headG.add(tip);
  } else if (ch.hat === 'goggles') {
    const band = new THREE.Mesh(boxGeo(0.78, 0.16, 0.78), getMat(ch.hatC));
    band.position.y = 0.28; headG.add(band);
    const lens = new THREE.Mesh(boxGeo(0.8, 0.1, 0.2), glowMatSafe(COLORS.neon));
    lens.position.set(0, 0.28, 0.38); headG.add(lens);
  } else if (ch.hat === 'hat') {
    const h = new THREE.Mesh(cylGeo(0.34, 0.26, 12), getMat(ch.hatC));
    h.position.y = 0.52; headG.add(h);
    const brim = new THREE.Mesh(cylGeo(0.52, 0.05, 14), getMat(ch.hatC));
    brim.position.y = 0.42; headG.add(brim);
  }
  // Рюкзак у исследователя и космонавта
  if (ch.id === 'explorer' || ch.id === 'cosmo') {
    const bp = new THREE.Mesh(brickGeo(0.6, 0.3, 0.5, false), getMat(ch.id === 'cosmo' ? COLORS.orange : COLORS.brown));
    bp.position.set(0, 1.2, -0.34); bp.castShadow = true; root.add(bp);
  }
  // Гаечный ключ у механика
  if (ch.id === 'mech') {
    const wr = new THREE.Group();
    const w1 = new THREE.Mesh(boxGeo(0.07, 0.5, 0.07), getMat(COLORS.silver, { metal: true }));
    w1.position.y = -0.2; wr.add(w1);
    const w2 = new THREE.Mesh(boxGeo(0.2, 0.1, 0.07), getMat(COLORS.silver, { metal: true }));
    w2.position.y = -0.44; wr.add(w2);
    wr.position.set(0, -0.5, 0.1); wr.rotation.x = 0.3;
    parts.armR.add(wr);
  }
  root.traverse(o => { if (o.isMesh) o.matrixAutoUpdate = true; });
  return { root, parts };
}
function glowMatSafe(c) { return getMat(c, { emissive: c, eInt: 1.6, rough: 0.4 }); }

export class Player {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.charId = null;
    this.lane = 1;
    this.x = 0; this.y = 0; this.z = 0;
    this.vy = 0;
    this.grounded = true;
    this.sliding = false; this.slideT = 0;
    this.dead = false; this.deadT = 0; this.deathType = '';
    this.runPhase = 0;
    this.lean = 0;
    this.squash = 0;
    this.buffer = null; this.bufferT = 0;
    this.setModel('builder');
  }
  setModel(id) {
    if (this.fig) this.root.remove(this.fig.root);
    this.charId = id;
    this.fig = buildMinifig(id);
    this.root.add(this.fig.root);
  }
  reset() {
    this.lane = 1; this.x = 0; this.y = 0; this.z = 0; this.vy = 0;
    this.grounded = true; this.sliding = false; this.slideT = 0;
    this.dead = false; this.deadT = 0; this.deathType = '';
    this.runPhase = 0; this.lean = 0; this.buffer = null;
    this.root.visible = true;
    this.root.rotation.set(0, 0, 0);
    this.root.position.set(0, 0, 0);
  }
  get height() { return this.sliding ? PLAYER_SLIDE_H : PLAYER_H; }
  box() {
    return {
      x: this.x - 0.42, y: this.y, z: this.z - 0.35,
      w: 0.84, h: this.height, d: 0.75,
    };
  }
  // --- Действия ---
  move(dir) {
    if (this.dead) return;
    const n = clamp(this.lane + dir, 0, 2);
    if (n !== this.lane) { this.lane = n; }
  }
  jump() {
    if (this.dead) return;
    if (this.grounded) {
      this.vy = JUMP_V; this.grounded = false; this.sliding = false; this.slideT = 0;
      return true;
    }
    this.buffer = 'jump'; this.bufferT = 0.16;
    return false;
  }
  slide() {
    if (this.dead) return;
    if (!this.grounded) { this.vy = Math.min(this.vy, -24); this.buffer = 'slide'; this.bufferT = 0.2; return false; }
    this.sliding = true; this.slideT = SLIDE_TIME;
    return true;
  }
  kill(type) {
    if (this.dead) return;
    this.dead = true; this.deadT = 0; this.deathType = type;
    this.vy = type === 'fall' ? -6 : 8.5;
    this.grounded = false;
  }
  update(dt, speed, supportY) {
    if (this.dead) {
      this.deadT += dt;
      if (this.deathType === 'fall') {
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        this.root.rotation.x -= dt * 2.4;
      } else {
        this.vy += GRAVITY * dt;
        this.y += this.vy * dt;
        if (this.y < 0.25 && this.vy < 0) { this.y = 0.25; this.vy = 0; } // лежит на полу
        this.root.rotation.z += dt * 7.5;
        this.root.rotation.x += dt * 2.2;
        this.z += speed * dt * 0.25;
      }
      this.root.position.set(this.x, this.y, this.z);
      return;
    }
    // Буфер действия
    if (this.buffer) {
      this.bufferT -= dt;
      if (this.bufferT <= 0) this.buffer = null;
      else if (this.buffer === 'jump' && this.grounded) { this.buffer = null; this.jump(); }
      else if (this.buffer === 'slide' && this.grounded) { this.buffer = null; this.slide(); }
    }
    // Поперечное движение
    const tx = LANE_X[this.lane];
    const dx = tx - this.x;
    const k = Math.min(1, dt * 12);
    const prevX = this.x;
    this.x += dx * k;
    this.lean = lerp(this.lean, clamp((this.x - prevX) * 28, -0.35, 0.35), Math.min(1, dt * 10));

    // Вертикальная физика
    const groundNow = this.grounded && this.y <= supportY + 0.02;
    if (!this.grounded || this.y > supportY + 0.02) {
      this.vy += GRAVITY * dt;
      this.y += this.vy * dt;
      this.grounded = false;
      if (this.y <= supportY && this.vy <= 0) {
        this.y = supportY; this.vy = 0; this.grounded = true;
        this.squash = 1;
        if (this.buffer === 'slide') { this.buffer = null; this.sliding = true; this.slideT = SLIDE_TIME; }
      }
    }
    // Подкат
    if (this.sliding) {
      this.slideT -= dt;
      if (this.slideT <= 0 || (!this.grounded && this.vy > 2)) this.sliding = false;
    }
    // Анимации
    const fig = this.fig;
    if (this.grounded && !this.sliding && speed < 1.5) {
      // покой: лёгкое дыхание
      const t = this.runPhase + dt * 2.4;
      this.runPhase = t;
      fig.parts.legL.rotation.x = 0;
      fig.parts.legR.rotation.x = 0;
      fig.parts.armL.rotation.x = Math.sin(t) * 0.08;
      fig.parts.armR.rotation.x = -Math.sin(t) * 0.08;
      fig.root.position.y = Math.sin(t * 2) * 0.03;
      fig.root.rotation.x = 0;
    } else if (this.grounded && !this.sliding) {
      this.runPhase += dt * (6 + speed * 0.62);
      const s = Math.sin(this.runPhase);
      fig.parts.legL.rotation.x = s * 0.95;
      fig.parts.legR.rotation.x = -s * 0.95;
      fig.parts.armL.rotation.x = -s * 0.8;
      fig.parts.armR.rotation.x = s * 0.8;
      fig.root.position.y = Math.abs(Math.cos(this.runPhase)) * 0.07;
      fig.root.rotation.x = 0.1 + Math.min(0.14, speed * 0.004);
    } else if (this.sliding) {
      fig.parts.legL.rotation.x = -1.2;
      fig.parts.legR.rotation.x = -1.0;
      fig.parts.armL.rotation.x = 2.4;
      fig.parts.armR.rotation.x = 2.6;
      fig.root.rotation.x = -1.15;
      fig.root.position.y = 0.1;
    } else {
      // в воздухе
      const t = clamp((this.vy + 14) / 28, 0, 1);
      fig.parts.legL.rotation.x = -0.5 - t * 0.7;
      fig.parts.legR.rotation.x = 0.3 - t * 0.5;
      fig.parts.armL.rotation.x = -2.4 * t - 0.3;
      fig.parts.armR.rotation.x = -2.0 * t - 0.2;
      fig.root.rotation.x = 0.05 - t * 0.1;
      fig.root.position.y = 0;
    }
    if (this.grounded) fig.root.rotation.x = this.sliding ? fig.root.rotation.x : lerp(fig.root.rotation.x, 0.1, dt * 8);
    // Приседание при приземлении
    this.squash = Math.max(0, this.squash - dt * 5);
    const sq = 1 - this.squash * 0.18;
    fig.root.scale.set(1 + this.squash * 0.14, sq, 1 + this.squash * 0.14);

    this.root.rotation.z = -this.lean * 0.9;
    if (!this.sliding && this.grounded) fig.root.rotation.x = 0.1 + Math.min(0.14, speed * 0.004);
    this.root.position.set(this.x, this.y, this.z);
  }
}

// ---------- Питомец-спутник (новшество в стиле Roblox) ----------
// Открывается на 3-м уровне. Летит за бегуном, весело покачивается и
// подбирает детали, мимо которых пробежал игрок (маленький радиус сбора).
let petFaceMatCache = null;
function petFaceMat() {
  if (petFaceMatCache) return petFaceMatCache;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#2aa7e8'; x.fillRect(0, 0, 128, 64);
  // глаза
  const eye = (cx) => {
    x.fillStyle = '#ffffff';
    x.beginPath(); x.ellipse(cx, 26, 13, 15, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1b1f23';
    x.beginPath(); x.ellipse(cx + 3, 28, 6, 8, 0, 0, Math.PI * 2); x.fill();
  };
  eye(44); eye(84);
  // улыбка
  x.lineWidth = 6; x.strokeStyle = '#1b1f23'; x.lineCap = 'round';
  x.beginPath(); x.arc(64, 38, 18, 0.2 * Math.PI, 0.8 * Math.PI); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  petFaceMatCache = new THREE.MeshBasicMaterial({ map: t });
  return petFaceMatCache;
}

export class Pet {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    // корпус-кирпичик
    const body = new THREE.Mesh(brickGeo(0.62, 0.62, 0.55, false), getMat(COLORS.azure));
    this.root.add(body);
    // мордочка (смотрит на камеру, которая позади)
    const face = new THREE.Mesh(boxGeo(0.5, 0.3, 0.05), petFaceMat());
    face.position.set(0, 0.28, -0.33);
    this.root.add(face);
    // антенна с огоньком
    const ant = new THREE.Mesh(cylGeo(0.03, 0.24, 6), getMat(COLORS.dark));
    ant.position.set(0, 0.72, 0);
    this.root.add(ant);
    const tip = new THREE.Mesh(sphGeo(0.08, 8), glowMat(COLORS.yellow, 2));
    tip.position.set(0, 0.9, 0);
    this.root.add(tip);
    // крылышки-лопасти
    this.wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(boxGeo(0.34, 0.05, 0.22), getMat(COLORS.yellow));
      w.position.set(s * 0.44, 0.3, 0);
      this.root.add(w);
      this.wings.push(w);
    }
    this.x = 0; this.y = 1; this.z = -3;
    this.phase = 0;
    this.pos = new THREE.Vector3(0, 1, -3);
    this.root.visible = false;
  }
  reset(px, pz) {
    this.x = px || 0;
    this.z = (pz || 0) - 2.1;
    this.y = 1;
    this.pos.set(this.x, this.y, this.z);
    this.root.position.set(this.x, this.y, this.z);
  }
  update(dt, player, time) {
    this.phase += dt * 9;
    const k = Math.min(1, dt * 5);
    this.x += (player.x - this.x) * k;
    this.z += ((player.z - 2.1) - this.z) * Math.min(1, dt * 6);
    const baseY = Math.max(0, player.y);
    this.y = baseY + 0.95 + Math.sin(time * 5.2) * 0.12;
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = Math.sin(this.phase * 0.4) * 0.14;
    this.root.rotation.z = Math.sin(this.phase) * 0.07;
    for (let i = 0; i < 2; i++) {
      this.wings[i].rotation.z = (i ? -1 : 1) * (0.25 + Math.sin(this.phase * 2.1) * 0.42);
    }
    this.pos.set(this.x, this.y + 0.15, this.z + 0.35);
    this.root.visible = true;
  }
  hide() { this.root.visible = false; }
}
