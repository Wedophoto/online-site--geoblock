// Генераторы декораций локаций: деталь за деталью, часть — анимированная
import * as THREE from '../lib/three.module.js';
import { COLORS, getMat, brickGeo, plateGeo, cylGeo, coneGeo, sphGeo, boxGeo, gearGeo, glowMat } from './materials.js';

const P = (pal, rng) => pal[Math.floor(rng() * pal.length)];
const R = (rng, a, b) => a + rng() * (b - a);
const RI = (rng, a, b) => Math.floor(R(rng, a, b + 1));
const chance = (rng, p) => rng() < p;

let bbMat = null;
function billboardMat() {
  if (bbMat) return bbMat;
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 192);
  g.addColorStop(0, '#ffd21f'); g.addColorStop(1, '#ff9d1f');
  x.fillStyle = g; x.fillRect(0, 0, 512, 192);
  x.strokeStyle = '#23272d'; x.lineWidth = 14; x.strokeRect(7, 7, 498, 178);
  x.fillStyle = '#e23636'; x.font = 'bold 92px Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('ВЕДО.РФ', 256, 66);
  x.fillStyle = '#23272d'; x.font = 'bold 44px Arial, sans-serif';
  x.fillText('СОЗДАЙ СВОЙ МИР!', 256, 140);
  bbMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) });
  bbMat.map.colorSpace = THREE.SRGBColorSpace;
  return bbMat;
}

// Подиум + опора вниз (мир стоит на «стилтах» над бесконечной далью)
function base(out, rng, x, z, w, d, color) {
  out.specs.push({ g: plateGeo(w + 1.2, d + 1.2), c: color, x, y: -0.2, z });
  out.specs.push({ g: boxGeo(1.4, 17, 1.4), c: COLORS.gray, x, y: -18.4, z });
  out.specs.push({ g: plateGeo(2.4, 2.4, false), c: COLORS.light, x, y: -18.6, z });
}

// Многоэтажная башня из кирпичиков с окнами
function tower(out, rng, x, z, pal, o) {
  o = o || {};
  let w = o.w || R(rng, 3, 5), d = o.d || R(rng, 3, 5);
  const floors = o.floors || RI(rng, 5, 14);
  const main = o.main || P(pal, rng);
  const winC = o.win || COLORS.dark;
  let y = 0;
  base(out, rng, x, z, w, d, COLORS.gray);
  for (let f = 0; f < floors; f++) {
    const hh = chance(rng, 0.2) ? 0.4 : 1.2;
    out.specs.push({ g: brickGeo(w, d, hh), c: f % 3 === 2 ? P(pal, rng) : main, x, y, z });
    y += hh;
    if (f > 0 && f % 2 === 0) {
      const wy = y - 0.7;
      out.specs.push({ g: boxGeo(0.7, 0.7, 0.12), c: winC, x: x - w / 2 + 0.6, y: wy, z: z + d / 2 + 0.02, m: o.glow ? glowMat(winC, 1.2) : null });
      out.specs.push({ g: boxGeo(0.7, 0.7, 0.12), c: winC, x: x + w / 2 - 0.6, y: wy, z: z + d / 2 + 0.02, m: o.glow ? glowMat(winC, 1.2) : null });
      if (chance(rng, 0.6)) out.specs.push({ g: boxGeo(0.12, 0.7, 0.7), c: winC, x: x + w / 2 + 0.02, y: wy, z: z - d / 4, m: o.glow ? glowMat(winC, 1.2) : null });
    }
    if (chance(rng, 0.12) && w > 3.4) { // уступ
      w -= 0.8; d = Math.max(2.4, d - 0.4);
      out.specs.push({ g: plateGeo(w + 1, d + 1), c: COLORS.light, x, y, z });
      y += 0.4;
    }
  }
  // крыша
  if (o.roof === 'cone') {
    out.specs.push({ g: plateGeo(w + 0.8, d + 0.8), c: COLORS.dark, x, y, z });
    y += 0.4;
    out.specs.push({ g: coneGeo(Math.min(w, d) * 0.72, R(rng, 1.4, 2.4), 4), c: o.roofC || COLORS.red, x, y, z, ry: Math.PI / 4 });
  } else if (o.roof !== 'none') {
    out.specs.push({ g: plateGeo(w + 0.6, d + 0.6), c: P(pal, rng), x, y, z });
    y += 0.4;
    if (chance(rng, 0.55)) {
      out.specs.push({ g: cylGeo(0.1, R(rng, 1.2, 2.6), 6), c: COLORS.gray, x, y, z });
      out.specs.push({ g: sphGeo(0.18, 8), c: COLORS.red, x, y: y + 2, z, m: glowMat(COLORS.red) });
    }
  }
}

// Дерево
function tree(out, rng, x, y, z, s) {
  s = s || 1;
  out.specs.push({ g: cylGeo(0.22 * s, 1.3 * s, 8), c: COLORS.brown, x, y, z });
  const lc = P([COLORS.green, COLORS.lime, COLORS.teal], rng);
  out.specs.push({ g: coneGeo(1.1 * s, 1.5 * s, 8), c: lc, x, y: y + 1.2 * s, z });
  if (chance(rng, 0.7)) out.specs.push({ g: coneGeo(0.8 * s, 1.1 * s, 8), c: lc, x, y: y + 2.2 * s, z });
  if (chance(rng, 0.4)) out.specs.push({ g: sphGeo(0.35 * s, 8), c: lc, x: x + 0.5 * s, y: y + 1.4 * s, z });
}

// Арка над дорогой
function arch(out, rng, z, pal, stripe) {
  const h = 5.4, span = 11.4;
  const c = P(pal, rng);
  out.specs.push({ g: brickGeo(1.4, 1.4, h, false), c, x: -span / 2, y: 0, z });
  out.specs.push({ g: brickGeo(1.4, 1.4, h, false), c, x: span / 2, y: 0, z });
  out.specs.push({ g: brickGeo(span + 1.4, 1.6, 1.3, false), c: stripe || P(pal, rng), x: 0, y: h, z });
  out.specs.push({ g: brickGeo(span + 2.2, 1.2, 0.5, false), c: COLORS.dark, x: 0, y: h + 1.3, z });
  for (let i = 0; i < 5; i++) {
    out.specs.push({ g: brickGeo(0.9, 0.9, 0.9), c: P(pal, rng), x: -4 + i * 2, y: h + 1.8, z });
  }
}

// Рекламный щит ВЕДО.РФ
function billboard(out, rng, x, z, ry) {
  const y = R(rng, 4.5, 6.5);
  out.specs.push({ g: cylGeo(0.16, y, 8), c: COLORS.gray, x: x - 1.6, y: 0, z });
  out.specs.push({ g: cylGeo(0.16, y, 8), c: COLORS.gray, x: x + 1.6, y: 0, z });
  out.specs.push({ g: boxGeo(5.2, 2, 0.2), c: COLORS.yellow, x, y: y + 1, z, ry, m: billboardMat() });
}

// ------- Анимированные пропсы (отдельные меши) -------
function gearProp(out, rng, x, y, z, r, teeth, c, speed, axis) {
  out.anims.push({
    mode: 'rotate', x, y, z, speed: speed || 0.7, axis: axis || 'y',
    specs: [{ g: gearGeo(r, teeth, 0.6), c: c, x: 0, y: 0, z: 0, m: getMat(c, { metal: true, rough: 0.35 }) }],
  });
}

// ================= ЛОКАЦИИ =================
const DECOR = {};

DECOR.city = function (out, rng, pal, menuZone) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10, 26);
      const roll = rng();
      if (roll < 0.62 && !(menuZone && z < 13)) tower(out, rng, x, z, pal, { glow: false, roof: chance(rng, 0.5) ? 'cone' : 'flat' });
      else if (roll < 0.72) tree(out, rng, side * R(rng, 6.4, 9), 0, z, R(rng, 1, 1.7));
      else if (roll < 0.8) { // фонарь
        const lx = side * 6.2;
        out.specs.push({ g: cylGeo(0.12, 3.6, 8), c: COLORS.gray, x: lx, y: 0, z });
        out.specs.push({ g: boxGeo(0.9, 0.25, 0.3), c: COLORS.dark, x: lx - side * 0.4, y: 3.7, z });
        out.specs.push({ g: boxGeo(0.5, 0.16, 0.26), c: COLORS.yellow, x: lx - side * 0.7, y: 3.52, z, m: glowMat(COLORS.yellow, 1.5) });
      }
      else if (roll < 0.86 && !(menuZone && z < 13)) billboard(out, rng, side * R(rng, 9, 13), z, side * -0.4);
      else if (roll < 0.94 && !(menuZone && z < 13)) { // жилой домик
        tower(out, rng, x, z, pal, { w: R(rng, 2.6, 3.4), d: R(rng, 2.6, 3.4), floors: RI(rng, 2, 4), roof: 'cone', roofC: COLORS.red });
      } else { // клумба
        out.specs.push({ g: plateGeo(2.2, 2.2, false), c: COLORS.brown, x: side * 7, y: 0.1, z });
        tree(out, rng, side * 7, 0.3, z, 0.8);
      }
      z += R(rng, 6, 10);
    }
  }
  if (chance(rng, 0.5) && !menuZone) arch(out, rng, R(rng, 4, 12), pal, COLORS.yellow);
};

DECOR.machine = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10.5, 24);
      const roll = rng();
      if (roll < 0.4) { // недострой с каркасом
        tower(out, rng, x, z, pal, { floors: RI(rng, 3, 7), roof: 'none' });
        const h = RI(rng, 3, 7) * 1.2;
        for (let i = 0; i < 4; i++) {
          out.specs.push({ g: boxGeo(0.16, h + 1, 0.16), c: COLORS.orange, x: x + (i % 2 ? 1 : -1) * 1.9, y: 0, z: z + (i < 2 ? 1.9 : -1.9) });
        }
        out.specs.push({ g: boxGeo(4, 0.16, 0.16), c: COLORS.orange, x, y: h + 0.8, z: z + 1.9 });
      } else if (roll < 0.52) { // кран
        const h = R(rng, 7, 10);
        out.specs.push({ g: brickGeo(1.6, 1.6, h, false), c: COLORS.yellow, x, y: 0, z });
        out.anims.push({
          mode: 'rotate', x, y: h + 0.4, z, speed: R(rng, 0.25, 0.5) * (chance(rng, 0.5) ? 1 : -1), axis: 'y',
          specs: [
            { g: boxGeo(14, 0.5, 0.5), c: COLORS.yellow, x: 3, y: 0, z: 0 },
            { g: boxGeo(3, 0.4, 0.4), c: COLORS.dark, x: -4, y: 0, z: 0 },
            { g: boxGeo(0.4, 1.2, 0.4), c: COLORS.dark, x: 5.5, y: -0.8, z: 0 },
          ],
        });
      } else if (roll < 0.62) { // штабель балок
        for (let i = 0; i < RI(rng, 2, 4); i++)
          out.specs.push({ g: boxGeo(4.4, 0.5, 0.5), c: P(pal, rng), x, y: i * 0.55, z, ry: R(rng, -0.3, 0.3) });
      } else if (roll < 0.7) { // бочка / труба
        out.specs.push({ g: cylGeo(0.8, 2, 12), c: COLORS.orange, x, y: 0, z, rz: Math.PI / 2 });
      } else if (roll < 0.78) { // конусы
        for (let i = 0; i < 3; i++)
          out.specs.push({ g: coneGeo(0.32, 0.7, 8), c: COLORS.orange, x: side * R(rng, 6.4, 8), y: 0, z: z + i * 1.2 });
        out.specs.push({ g: brickGeo(2.2, 0.5, 0.12, false), c: COLORS.white, x: side * 7.2, y: 0.06, z: z + 1.2 });
      } else if (roll < 0.88) tower(out, rng, x, z, pal, { floors: RI(rng, 4, 9) });
      else billboard(out, rng, side * R(rng, 9, 13), z, side * -0.4);
      z += R(rng, 5.5, 9);
    }
  }
  if (chance(rng, 0.55)) arch(out, rng, R(rng, 4, 12), pal, COLORS.black);
};

DECOR.factory = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 11, 24);
      const roll = rng();
      if (roll < 0.35) { // цех с зубчатой крышей
        const w = R(rng, 4, 6), h = R(rng, 3.4, 5), len = R(rng, 6, 12);
        base(out, rng, x, z, w, len, COLORS.gray);
        out.specs.push({ g: brickGeo(w, len, h, false), c: P(pal, rng), x, y: 0, z });
        for (let i = 0; i < Math.floor(len / 2); i++) {
          out.specs.push({ g: coneGeo(w * 0.4, 1.2, 3), c: COLORS.silver, x, y: h, z: z - len / 2 + 1 + i * 2, ry: Math.PI / 4 });
        }
        out.specs.push({ g: boxGeo(w * 0.5, 1.2, 0.1), c: glowMat(COLORS.neon, 1), x, y: h * 0.5, z: z + len / 2 + 0.03 });
      } else if (roll < 0.5) { // труба
        const h = R(rng, 8, 13);
        out.specs.push({ g: cylGeo(1, h, 12), c: COLORS.silver, x, y: 0, z });
        out.specs.push({ g: cylGeo(1.2, 0.5, 12), c: COLORS.red, x, y: h, z });
        out.specs.push({ g: sphGeo(0.7, 8), c: COLORS.light, x, y: h + 0.8, z, m: glowMat(COLORS.light, 0.5) });
        out.anims.push({
          mode: 'bob', x, y: h + 2.2, z, speed: R(rng, 0.8, 1.4), amp: R(rng, 0.6, 1.4),
          specs: [{ g: sphGeo(R(rng, 0.5, 1), 8), c: COLORS.white, x: 0, y: 0, z: 0, m: getMat(COLORS.white, { transparent: true, opacity: 0.4 }) }],
        });
      } else if (roll < 0.65) { // робот-манипулятор
        out.specs.push({ g: brickGeo(1.4, 1.4, 1.6, false), c: COLORS.dark, x, y: 0, z });
        out.anims.push({
          mode: 'rotate', x, y: 1.8, z, speed: R(rng, 0.5, 1.1) * (chance(rng, 0.5) ? 1 : -1), axis: 'y',
          specs: [
            { g: boxGeo(0.4, 2.4, 0.4), c: COLORS.orange, x: 0, y: 1.1, z: 0 },
            { g: boxGeo(2.2, 0.35, 0.35), c: COLORS.orange, x: 1, y: 2.2, z: 0 },
            { g: boxGeo(0.5, 0.5, 0.5), c: glowMat(COLORS.neon, 1.4), x: 2, y: 2.1, z: 0 },
          ],
        });
      } else if (roll < 0.78) { // трубы вдоль стены
        for (let i = 0; i < 3; i++)
          out.specs.push({ g: cylGeo(0.28, 14, 10), c: [COLORS.teal, COLORS.yellow, COLORS.silver][i], x: side * (6.4 + i * 0.55), y: R(rng, 1, 3), z: 8, rx: Math.PI / 2 });
        z += 4;
      } else if (roll < 0.9) {
        gearProp(out, rng, side * R(rng, 8, 12), R(rng, 3, 6), z, R(rng, 1.6, 2.8), 10, COLORS.steel, R(rng, 0.4, 1));
      } else tower(out, rng, x, z, pal, { floors: RI(rng, 4, 10), glow: chance(rng, 0.4), win: COLORS.neon });
      z += R(rng, 5, 9);
    }
  }
  if (chance(rng, 0.45)) arch(out, rng, R(rng, 4, 12), pal, COLORS.neon);
};

DECOR.islands = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10.5, 26);
      const roll = rng();
      const isY = R(rng, -3, 5);
      if (roll < 0.75) { // парящий остров
        const w = R(rng, 3.4, 6), d = R(rng, 3.4, 6);
        const anim = {
          mode: 'bob', x, y: isY, z, speed: R(rng, 0.3, 0.7), amp: R(rng, 0.3, 0.8),
          specs: [],
        };
        anim.specs.push({ g: coneGeo(Math.max(w, d) * 0.6, 3.2, 7), c: COLORS.brown, x: 0, y: -2.8, z: 0, ry: Math.PI });
        anim.specs.push({ g: plateGeo(w, d, false), c: COLORS.green, x: 0, y: -0.2, z: 0 });
        for (let i = 0; i < RI(rng, 1, 3); i++)
          anim.specs.push({ g: brickGeo(R(rng, 1.4, 2.4), R(rng, 1.4, 2.4), 1.2), c: P(pal, rng), x: R(rng, -w / 3, w / 3), y: 0.2, z: R(rng, -d / 3, d / 3) });
        if (chance(rng, 0.75)) anim.specs.push({ g: coneGeo(0.9, 1.6, 8), c: COLORS.lime, x: R(rng, -1, 1), y: 0.2, z: R(rng, -1, 1) });
        if (chance(rng, 0.4)) { // водопад
          anim.specs.push({ g: boxGeo(0.8, 4, 0.3), c: COLORS.sky, x: w / 2 - 0.4, y: -2.6, z: 0, m: getMat(COLORS.sky, { transparent: true, opacity: 0.75 }) });
        }
        out.anims.push(anim);
      } else if (roll < 0.85) { // дальний остров-город
        tower(out, rng, x, isY + 2, z, pal, { floors: RI(rng, 3, 6) });
      } else if (roll < 0.94) { // мостик в сторону
        out.specs.push({ g: boxGeo(R(rng, 3, 6), 0.3, 0.9), c: COLORS.tan, x: side * R(rng, 7, 12), y: R(rng, 0, 2), z });
      } else {
        tree(out, rng, side * R(rng, 6.6, 9), 0, z, R(rng, 1.1, 1.6));
      }
      z += R(rng, 4.5, 8);
    }
  }
  if (chance(rng, 0.4)) arch(out, rng, R(rng, 4, 12), pal, COLORS.orange);
};

DECOR.space = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 11, 26);
      const roll = rng();
      const fy = R(rng, 1, 6);
      if (roll < 0.3) { // планета с кольцом
        const pc = P([COLORS.orange, COLORS.azure, COLORS.pink, COLORS.teal, COLORS.gold], rng);
        const anim = {
          mode: 'rotate', x, y: fy + 3, z, speed: R(rng, 0.2, 0.5), axis: 'y', specs: [],
        };
        anim.specs.push({ g: sphGeo(R(rng, 1.6, 2.6), 14), c: pc, x: 0, y: 0, z: 0 });
        anim.specs.push({ g: cylGeo(R(rng, 3, 4), 0.16, 20), c: COLORS.silver, x: 0, y: 0, z: 0, rx: 0.5 });
        out.anims.push(anim);
        out.specs.push({ g: boxGeo(1, 3, 1), c: COLORS.dark, x, y: 0, z });
      } else if (roll < 0.5) { // ракета
        const anim = {
          mode: 'bob', x, y: fy + 1, z, speed: R(rng, 0.5, 1), amp: R(rng, 0.4, 1), specs: [],
        };
        anim.specs.push({ g: cylGeo(0.8, 2.6, 12), c: COLORS.white, x: 0, y: 0, z: 0 });
        anim.specs.push({ g: coneGeo(0.8, 1.4, 12), c: COLORS.red, x: 0, y: 2.6, z: 0 });
        anim.specs.push({ g: coneGeo(0.6, 1, 8), c: COLORS.red, x: -0.7, y: 0.4, z: 0, rz: 0.6 });
        anim.specs.push({ g: coneGeo(0.6, 1, 8), c: COLORS.red, x: 0.7, y: 0.4, z: 0, rz: -0.6 });
        anim.specs.push({ g: sphGeo(0.45, 10), c: glowMatSafe(COLORS.orange, 1.6), x: 0, y: -0.9, z: 0 });
        out.anims.push(anim);
        out.specs.push({ g: boxGeo(0.8, fy + 1, 0.8), c: COLORS.dark, x, y: 0, z });
      } else if (roll < 0.68) { // купол-лаборатория
        out.specs.push({ g: cylGeo(2.4, 0.5, 14), c: COLORS.dark, x, y: 0, z });
        out.specs.push({ g: sphGeo(2.2, 14), c: 0xbfe6ff, x, y: 0.4, z, m: getMat(0xbfe6ff, { transparent: true, opacity: 0.3, rough: 0.1 }) });
        out.specs.push({ g: boxGeo(0.8, 1.2, 0.8), c: COLORS.silver, x: x + 0.6, y: 0.8, z });
        out.specs.push({ g: sphGeo(0.25, 8), c: glowMatSafe(COLORS.neon, 2), x: x + 0.6, y: 1.6, z });
      } else if (roll < 0.82) { // тарелка НЛО
        const anim = {
          mode: 'rotate', x, y: fy + 4, z, speed: R(rng, 0.6, 1.6), axis: 'y', specs: [
            { g: sphGeo(1.4, 12), c: COLORS.silver, x: 0, y: 0, z: 0, sy: 0.4 },
            { g: sphGeo(0.8, 10), c: 0xbfe6ff, x: 0, y: 0.4, z: 0, m: getMat(0xbfe6ff, { transparent: true, opacity: 0.4 }) },
          ],
        };
        out.anims.push(anim);
        out.specs.push({ g: boxGeo(0.8, fy + 4, 0.8), c: COLORS.dark, x, y: 0, z });
      } else if (roll < 0.92) {
        tower(out, rng, x, z, pal, { floors: RI(rng, 3, 8), glow: true, win: COLORS.neon, roof: 'none' });
      } else { // антенна
        const h = R(rng, 6, 9);
        out.specs.push({ g: cylGeo(0.14, h, 6), c: COLORS.silver, x, y: 0, z });
        for (let i = 1; i <= 3; i++)
          out.specs.push({ g: cylGeo(0.6 + i * 0.5, 0.08, 10), c: COLORS.azure, x, y: h * 0.3 * i, z });
        out.specs.push({ g: sphGeo(0.3, 8), c: glowMatSafe(COLORS.hotpink, 2), x, y: h, z });
      }
      z += R(rng, 5, 9);
    }
  }
  if (chance(rng, 0.4)) arch(out, rng, R(rng, 4, 12), pal, COLORS.neon);
};
function glowMatSafe(c, i) { return glowMat(c, i); }

DECOR.ocean = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10.5, 24);
      const roll = rng();
      if (roll < 0.3) { // коралловая башня
        const h = R(rng, 3, 7);
        const c = P([COLORS.coral, COLORS.pink, COLORS.mint, COLORS.orange], rng);
        let cx = x, cy = 0, r = 1.6;
        for (let i = 0; i < Math.floor(h * 2); i++) {
          out.specs.push({ g: cylGeo(r, 0.55, 8), c, x: cx, y: cy, z });
          cy += 0.5; r = Math.max(0.4, r * 0.9);
          cx += R(rng, -0.3, 0.3);
        }
        out.specs.push({ g: sphGeo(0.4, 8), c: COLORS.yellow, x: cx, y: cy, z, m: glowMat(COLORS.yellow, 0.8) });
      } else if (roll < 0.45) { // водоросли (качаются)
        const anim = {
          mode: 'sway', x, y: 0, z, speed: R(rng, 0.8, 1.6), amp: R(rng, 0.25, 0.5), specs: [],
        };
        const n = RI(rng, 2, 4);
        for (let i = 0; i < n; i++) {
          const hh = R(rng, 2.5, 5.5);
          anim.specs.push({ g: boxGeo(0.3, hh, 0.3), c: COLORS.green, x: R(rng, -1, 1), y: hh / 2, z: R(rng, -1, 1) });
          anim.specs.push({ g: sphGeo(0.4, 8), c: COLORS.mint, x: R(rng, -1, 1), y: hh, z: R(rng, -1, 1) });
        }
        out.anims.push(anim);
      } else if (roll < 0.6) { // купол-дом
        out.specs.push({ g: cylGeo(2, 1, 12), c: COLORS.white, x, y: 0, z });
        out.specs.push({ g: sphGeo(1.9, 14), c: 0xbfe6ff, x, y: 1, z, m: getMat(0xbfe6ff, { transparent: true, opacity: 0.35, rough: 0.15 }) });
        out.specs.push({ g: sphGeo(0.3, 8), c: glowMatSafe(COLORS.azure, 1.6), x, y: 3, z });
      } else if (roll < 0.72) { // рыбка плывёт
        const anim = {
          mode: 'swim', x, y: R(rng, 2, 6), z, speed: R(rng, 0.5, 1.2), amp: R(rng, 3, 7),
          dir: side, specs: [],
        };
        const fc = P([COLORS.orange, COLORS.yellow, COLORS.azure, COLORS.coral, COLORS.pink], rng);
        anim.specs.push({ g: brickGeo(1.3, 0.6, 0.9, false), c: fc, x: 0, y: 0, z: 0 });
        anim.specs.push({ g: coneGeo(0.45, 0.7, 4), c: fc, x: -0.85, y: 0, z: 0, rz: Math.PI / 2 });
        anim.specs.push({ g: sphGeo(0.12, 6), c: COLORS.black, x: 0.5, y: 0.15, z: 0.28 });
        out.anims.push(anim);
      } else if (roll < 0.84) {
        tower(out, rng, x, z, pal, { floors: RI(rng, 3, 7), glow: chance(rng, 0.5), win: COLORS.mint });
      } else if (roll < 0.92) { // ракушка/якорь
        out.specs.push({ g: cylGeo(1.2, 0.5, 10), c: COLORS.cream, x, y: 0, z, rz: 0.4 });
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          out.specs.push({ g: boxGeo(0.5, 0.3, 0.3), c: COLORS.silver, x: x + Math.cos(a) * 0.9, y: 1 + Math.sin(a) * 0.9, z, rz: a + Math.PI / 2 });
        }
      } else {
        out.specs.push({ g: boxGeo(1.6, 1.6, 1.6), c: P(pal, rng), x, y: 0, z, ry: rng() * 0.6 });
        out.specs.push({ g: sphGeo(0.5, 8), c: COLORS.mint, x, y: 1.9, z, m: glowMat(COLORS.mint, 0.9) });
      }
      z += R(rng, 4.5, 8);
    }
  }
};
DECOR.gears = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10.5, 26);
      const roll = rng();
      if (roll < 0.35) { // гигантская шестерня
        gearProp(out, rng, x, R(rng, 2, 5), z, R(rng, 2.5, 4.5), RI(rng, 8, 14), P([COLORS.copper, COLORS.gold, COLORS.steel, COLORS.rust], rng), R(rng, 0.3, 0.9));
        out.specs.push({ g: boxGeo(1.2, 12, 1.2), c: COLORS.dark, x, y: -6, z });
      } else if (roll < 0.5) { // поршень
        out.specs.push({ g: brickGeo(2, 2, 1.6, false), c: COLORS.dark, x, y: 0, z });
        out.anims.push({
          mode: 'piston', x, y: 1.6, z, speed: R(rng, 1.2, 2.4), amp: R(rng, 0.8, 1.6),
          specs: [{ g: cylGeo(0.6, 3, 10), c: COLORS.silver, x: 0, y: 0, z: 0, m: getMat(COLORS.silver, { metal: true, rough: 0.3 }) }],
        });
      } else if (roll < 0.62) { // пар из трубы
        const h = R(rng, 3, 6);
        out.specs.push({ g: cylGeo(0.7, h, 10), c: COLORS.copper, x, y: 0, z });
        out.anims.push({
          mode: 'bob', x, y: h + 1, z, speed: R(rng, 0.8, 1.3), amp: R(rng, 0.8, 1.6),
          specs: [{ g: sphGeo(0.8, 8), c: COLORS.white, x: 0, y: 0, z: 0, m: getMat(COLORS.white, { transparent: true, opacity: 0.4 }) }],
        });
      } else if (roll < 0.76) { // стальная ферма
        const h = R(rng, 6, 10);
        for (let i = 0; i < 2; i++)
          out.specs.push({ g: boxGeo(0.5, h, 0.5), c: COLORS.rust, x: x + (i ? 2 : -2), y: 0, z });
        for (let i = 0; i <= 3; i++)
          out.specs.push({ g: boxGeo(4.6, 0.3, 0.3), c: COLORS.rust, x, y: (h / 3) * i, z });
      } else if (roll < 0.88) {
        tower(out, rng, x, z, pal, { floors: RI(rng, 4, 9), main: P([COLORS.dark, COLORS.rust, COLORS.gray], rng), roof: 'none' });
        gearProp(out, rng, x, R(rng, 6, 9), z + 2, 1.6, 8, COLORS.gold, 1.2);
      } else {
        gearProp(out, rng, side * 6.5, R(rng, 1.5, 3), z, R(rng, 1.2, 2), 8, COLORS.copper, R(rng, 0.8, 1.6), 'x');
      }
      z += R(rng, 5, 8.5);
    }
  }
  if (chance(rng, 0.5)) arch(out, rng, R(rng, 4, 12), pal, COLORS.gold);
};

DECOR.junction = function (out, rng, pal) {
  for (const side of [-1, 1]) {
    let z = R(rng, 0, 3);
    while (z < 15) {
      const x = side * R(rng, 10, 22);
      const roll = rng();
      if (roll < 0.35) { // каркас здания
        const w = R(rng, 3, 5), floors = RI(rng, 2, 6);
        for (let i = 0; i < 4; i++)
          out.specs.push({ g: boxGeo(0.3, floors * 1.2, 0.3), c: COLORS.orange, x: x + (i % 2 ? w / 2 : -w / 2), y: 0, z: z + (i < 2 ? w / 2 : -w / 2) });
        for (let f = 1; f <= floors; f++)
          out.specs.push({ g: boxGeo(w + 0.3, 0.2, w + 0.3), c: COLORS.orange, x, y: f * 1.2, z });
        if (chance(rng, 0.6)) tower(out, rng, x, z, pal, { floors: Math.max(1, floors - 1), roof: 'none' });
      } else if (roll < 0.5) { // кран
        const h = R(rng, 7, 10);
        out.specs.push({ g: brickGeo(1.6, 1.6, h, false), c: COLORS.yellow, x, y: 0, z });
        out.anims.push({
          mode: 'rotate', x, y: h + 0.4, z, speed: R(rng, 0.25, 0.5) * (chance(rng, 0.5) ? 1 : -1), axis: 'y',
          specs: [
            { g: boxGeo(14, 0.5, 0.5), c: COLORS.yellow, x: 3, y: 0, z: 0 },
            { g: boxGeo(0.4, 1.4, 0.4), c: COLORS.dark, x: 5, y: -0.9, z: 0 },
            { g: boxGeo(1, 0.8, 1), c: COLORS.red, x: 5, y: -1.6, z: 0 },
          ],
        });
      } else if (roll < 0.62) { // штабель кирпичиков
        for (let i = 0; i < RI(rng, 3, 6); i++)
          out.specs.push({ g: brickGeo(1.6, 0.8, 0.96), c: P([COLORS.red, COLORS.yellow, COLORS.azure, COLORS.white], rng), x: x + R(rng, -1.5, 1.5), y: i * 0.98, z: z + R(rng, -1.5, 1.5), ry: R(rng, -0.4, 0.4) });
      } else if (roll < 0.72) { // конусы и ограждение
        for (let i = 0; i < 3; i++)
          out.specs.push({ g: coneGeo(0.32, 0.7, 8), c: COLORS.orange, x: side * R(rng, 6.4, 8), y: 0, z: z + i * 1.3 });
        for (let i = 0; i < 2; i++)
          out.specs.push({ g: boxGeo(3, 0.12, 0.12), c: COLORS.yellow, x: side * 7.2, y: 0.6 + i * 0.5, z: z + 0.6 });
      } else if (roll < 0.82) { // чертёж-каркас (голограф)
        const w = R(rng, 2.5, 4), h = R(rng, 3, 6);
        out.specs.push({ g: boxGeo(w, h, w), c: 0x9fd4ff, x, y: h / 2, z, m: getMat(0x9fd4ff, { transparent: true, opacity: 0.13, emissive: 0x4a9fe8, eInt: 0.5, depthWrite: false }) });
        out.specs.push({ g: boxGeo(w + 0.4, 0.15, 0.15), c: 0x4a9fe8, x, y: h, z: z + w / 2, m: glowMatSafe(0x4a9fe8, 1) });
      } else {
        billboard(out, rng, side * R(rng, 8.5, 12), z, side * -0.4);
      }
      z += R(rng, 5, 8);
    }
  }
  if (chance(rng, 0.6)) arch(out, rng, R(rng, 4, 12), pal, COLORS.yellow);
};

// Точка входа: декор одного чанка в локальных координатах (z: 0..CHUNK_LEN)
export function generateDecor(themeId, palette, rng, density, menuZone) {
  const out = { specs: [], anims: [] };
  DECOR[themeId](out, rng, palette, menuZone);
  if (density < 1) {
    out.specs = out.specs.filter((s, i) => i % 3 !== 2 || chance(rng, density));
  }
  return out;
}

// Миниатюрный ориентир темы для ворот развилки
export function miniLandmark(themeId, palette, rng) {
  const out = { specs: [], anims: [] };
  const c = P(palette, rng);
  if (themeId === 'city') {
    for (let f = 0; f < 4; f++) out.specs.push({ g: brickGeo(1.6, 1.6, 1.2), c: f % 2 ? palette[1] || c : c, x: 0, y: f * 1.2, z: 0 });
    out.specs.push({ g: coneGeo(1.1, 1.6, 4), c: COLORS.red, x: 0, y: 4.8, z: 0, ry: Math.PI / 4 });
  } else if (themeId === 'machine' || themeId === 'junction') {
    out.specs.push({ g: brickGeo(1.2, 1.2, 2.4, false), c: COLORS.yellow, x: 0, y: 0, z: 0 });
    out.specs.push({ g: boxGeo(4, 0.4, 0.4), c: COLORS.yellow, x: 1.4, y: 2.6, z: 0 });
    out.specs.push({ g: boxGeo(0.3, 1, 0.3), c: COLORS.dark, x: 3, y: 2, z: 0 });
  } else if (themeId === 'factory') {
    out.specs.push({ g: brickGeo(2.4, 2.4, 1.6, false), c: COLORS.silver, x: 0, y: 0, z: 0 });
    out.specs.push({ g: cylGeo(0.4, 2, 10), c: COLORS.teal, x: 0, y: 1.6, z: 0 });
    out.specs.push({ g: sphGeo(0.35, 8), c: COLORS.neon, x: 0, y: 3.7, z: 0, m: glowMatSafe(COLORS.neon, 1.5) });
  } else if (themeId === 'islands') {
    out.specs.push({ g: coneGeo(1.6, 2.4, 7), c: COLORS.brown, x: 0, y: 0.6, z: 0, ry: Math.PI });
    out.specs.push({ g: plateGeo(2.6, 2.6, false), c: COLORS.green, x: 0, y: 1.9, z: 0 });
    out.specs.push({ g: coneGeo(0.7, 1.3, 8), c: COLORS.lime, x: 0.4, y: 2.1, z: 0.3 });
  } else if (themeId === 'space') {
    out.specs.push({ g: cylGeo(0.5, 1.6, 10), c: COLORS.white, x: 0, y: 0.6, z: 0 });
    out.specs.push({ g: coneGeo(0.5, 1, 10), c: COLORS.red, x: 0, y: 2.2, z: 0 });
    out.specs.push({ g: cylGeo(1.4, 0.1, 14), c: COLORS.azure, x: 0, y: 1.2, z: 0 });
  } else if (themeId === 'ocean') {
    out.specs.push({ g: cylGeo(0.5, 2.2, 8), c: COLORS.coral, x: 0, y: 0, z: 0 });
    out.specs.push({ g: sphGeo(0.5, 8), c: COLORS.mint, x: 0, y: 2.4, z: 0, m: glowMatSafe(COLORS.mint, 1) });
    out.specs.push({ g: sphGeo(0.35, 8), c: COLORS.yellow, x: 0.5, y: 2.1, z: 0.2 });
  } else {
    out.specs.push({ g: gearGeo(1.3, 9, 0.5), c: COLORS.gold, x: 0, y: 2, z: 0, m: getMat(COLORS.gold, { metal: true, rough: 0.3 }) });
    out.specs.push({ g: boxGeo(0.5, 2, 0.5), c: COLORS.dark, x: 0, y: 0, z: 0 });
  }
  return out;
}
