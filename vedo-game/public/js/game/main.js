// ВЕДО.РФ — СОЗДАЙ СВОЙ МИР :: главный игровой модуль
import * as THREE from '../lib/three.module.js';
import { Engine } from './engine.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { UI } from './ui.js';
import { store } from './storage.js';
import { PuffPool, BurstPool, COLORS } from './materials.js';
import {
  BASE_SPEED, SPEED_ACC, SPEED_MAX, PLAYER_H, clamp, lerp,
} from './config.js';
import { THEMES } from './themes.js';

const ACCENT_OF = {
  city: 0xe23636, machine: 0xffd21f, factory: 0x22b8a8, islands: 0x3fb550,
  space: 0x8a52cf, ocean: 0x2aa7e8, gears: 0xc96f3b, junction: 0x8e959e,
};

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.engine = new Engine(this.canvas);
    this.audio = new AudioSys();
    this.ui = new UI();
    this.fx = {
      puff: new PuffPool(this.engine.scene, 46, this.engine.camera),
      burst: new BurstPool(this.engine.scene, 70),
    };
    this.player = new Player(this.engine.scene);
    this.world = new World(this.engine, this.fx, {
      onCollect: (it) => this.onCollect(it),
      onSnap: () => this.audio.snap(),
      onForkChoose: (themeId) => {
        this.audio.fork();
        this.ui.toast('МАРШРУТ: ' + THEMES[themeId].name);
        this.ui.pop('НОВЫЙ МИР СТРОИТСЯ!', 'power');
      },
      onThemeChange: (name) => this.ui.toast(name),
    });

    this.state = 'menu';
    this.time = 0;
    this.runTime = 0;
    this.speed = 0;
    this.dist = 0;
    this.score = 0;
    this.parts = 0;
    this.comboN = 0;
    this.comboT = 0;
    this.magnetT = 0; this.turboT = 0; this.goldT = 0;
    this.shieldOn = false; this.invulnT = 0;
    this.shakeT = 0;
    this.camBlend = 1;
    this.hudT = 0;
    this.overPending = false;

    const save = store.get();
    this.ui.setCharIndex(CHAR_INDEX(save.charId));
    this.player.setModel(save.charId);
    this.ui.refreshSoundButtons(save.sfx, save.music);
    this.audio.setSfx(save.sfx); this.audio.setMusic(save.music);

    this.ui.showMenu(store.get());
    this.world.update(0.016, 0, this.player, 0, false, false);

    this._wire();
    this.input = new Input({
      left: () => this.act('left'),
      right: () => this.act('right'),
      jump: () => this.act('jump'),
      slide: () => this.act('slide'),
      pause: () => this.togglePause(),
      any: (k) => { if (this.state === 'menu' && (k === 'Space' || k === 'Enter')) this.start(); },
    });
    this.input.enabled = true;

    this._last = performance.now();
    const loop = (t) => {
      requestAnimationFrame(loop);
      const dt = clamp((t - this._last) / 1000, 0, 0.05);
      this._last = t;
      this.frame(dt);
    };
    requestAnimationFrame(loop);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'run') this.togglePause();
    });
  }

  _wire() {
    const $ = (id) => document.getElementById(id);
    $('btn-play').onclick = () => { this.audio.init(); this.audio.ui(); this.start(); };
    $('char-prev').onclick = () => { this.audio.init(); this.audio.ui(); this.cycleChar(-1); };
    $('char-next').onclick = () => { this.audio.init(); this.audio.ui(); this.cycleChar(1); };
    $('btn-pause').onclick = () => this.togglePause();
    $('btn-resume').onclick = () => this.togglePause();
    $('btn-restart').onclick = () => { this.ui.hidePause(); this.start(); };
    $('btn-menu').onclick = () => this.toMenu();
    $('btn-again').onclick = () => this.start();
    $('btn-gomenu').onclick = () => this.toMenu();
    $('btn-music').onclick = () => {
      this.audio.init();
      const v = !this.audio.musicOn;
      this.audio.setMusic(v); store.setMusic(v);
      this.ui.refreshSoundButtons(this.audio.sfxOn, v);
    };
    $('btn-sfx').onclick = () => {
      this.audio.init();
      const v = !this.audio.sfxOn;
      this.audio.setSfx(v); store.setSfx(v);
      this.ui.refreshSoundButtons(v, this.audio.musicOn);
    };
    const unlock = () => { this.audio.init(); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  cycleChar(d) {
    const id = this.ui.setCharIndex(this.ui.charIndex + d);
    store.setChar(id);
    this.player.setModel(id);
    this.audio.ui();
  }

  // ---------- Управление состоянием ----------
  start() {
    const save = store.get();
    this.world.reset(Math.floor(Math.random() * 100000) + 1);
    this.player.reset();
    this.player.setModel(save.charId);
    this.runTime = 0;
    this.speed = BASE_SPEED;
    this.dist = 0; this.score = 0; this.parts = 0;
    this.comboN = 0;
    this.magnetT = 0; this.turboT = 0; this.goldT = 0;
    this.shieldOn = false; this.invulnT = 0;
    this.overPending = false;
    this.camBlend = 0;
    this.world.update(0.016, this.time, this.player, 0, false, false);
    this.state = 'run';
    this.ui.showHud(store.get().bestScore);
    this.ui.toast('БЕГИ, СОБИРАЙ, СТРОЙ!');
    this.audio.init();
  }
  toMenu() {
    this.state = 'menu';
    this.world.reset(Math.floor(Math.random() * 100000) + 1);
    this.player.reset();
    this.player.setModel(store.get().charId);
    this.world.update(0.016, this.time, this.player, 0, false, false);
    this.ui.showMenu(store.get());
  }
  togglePause() {
    if (this.state === 'run') { this.state = 'paused'; this.ui.showPause(); }
    else if (this.state === 'paused') { this.state = 'run'; this.ui.hidePause(); this._last = performance.now(); }
  }

  act(a) {
    if (this.state !== 'run' || this.player.dead) return;
    if (a === 'left') this.player.move(-1);
    else if (a === 'right') this.player.move(1);
    else if (a === 'jump') { if (this.player.jump()) this.audio.jump(); }
    else if (a === 'slide') { if (this.player.slide()) this.audio.slide(); }
  }

  // ---------- Сбор деталей ----------
  onCollect(it) {
    this.parts++;
    const mult = this.turboT > 0 ? 2 : 1;
    this.score += it.points * mult;
    switch (it.type) {
      case 'brick':
        this.comboN++; this.comboT = 1.1;
        this.audio.collect(this.comboN);
        if (this.comboN % 10 === 0) this.ui.pop('СЕРИЯ ×' + this.comboN, 'power');
        break;
      case 'gold': this.audio.gold(); this.ui.pop('+50 ЗОЛОТАЯ ДЕТАЛЬ', 'gold'); break;
      case 'gear': this.audio.gear(); this.ui.pop('+30 ШЕСТЕРЁНКА', 'gear'); break;
      case 'rare': this.audio.rare(); this.ui.pop('+150 РЕДКАЯ ДЕТАЛЬ!', 'rare');
        this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x8a52cf, 10, 1);
        break;
      case 'magnet': this.magnetT = 9; this.audio.power(); this.ui.pop('МАГНИТ!', 'power'); break;
      case 'turbo': this.turboT = 6; this.audio.power(); this.ui.pop('ТУРБО!', 'power'); break;
      case 'shield': this.shieldOn = true; this.audio.power(); this.ui.pop('ЗАЩИТНЫЙ БЛОК!', 'power'); break;
      case 'special':
        this.goldT = 13; this.audio.record();
        this.world.activateGoldMode(this.player.z);
        this.ui.pop('ЗОЛОТОЙ МАРШРУТ!', 'gold');
        this.ui.toast('СПЕЦИАЛЬНАЯ ДЕТАЛЬ: ЗОЛОТОЙ МАРШРУТ!');
        break;
    }
    this.fx.puff.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xffffff, 0.7, 0.35);
  }

  // ---------- Столкновения ----------
  _collisions() {
    if (this.player.dead) return;
    const p = this.player.box();
    const turbo = this.turboT > 0;
    let hit = null;
    this.world.forEachObstacle(this.player.z, (o) => {
      if (hit || o.broken) return;
      if (Math.abs(o.worldZ - this.player.z) < 4 && o.hitTest(p)) hit = o;
    });
    if (!hit) return;
    if (this.invulnT > 0) return;
    if (turbo || hit.smashable && this.turboT > 0) {
      this._smash(hit);
      return;
    }
    if (this.shieldOn) {
      this.shieldOn = false;
      this.invulnT = 1.1;
      this._smash(hit);
      this.audio.power();
      this.ui.pop('БЛОК ЗАЩИТИЛ!', 'power');
      return;
    }
    this._crash(hit);
  }
  _smash(o) {
    o.smash();
    this.audio.smash();
    const pos = new THREE.Vector3(o.x || 0, 0.8, o.worldZ);
    const col = 0xe23636;
    this.fx.burst.spawn(pos, col, 12, 1.2);
    this.score += 25;
    this.shakeT = Math.max(this.shakeT, 0.25);
  }
  _crash(o) {
    this.player.kill('crash');
    this.audio.crash();
    this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd21f, 16, 1.4);
    this.shakeT = 0.7;
    this.overPending = 1.25;
  }

  // ---------- Камера ----------
  _camera(dt) {
    const cam = this.engine.camera;
    const p = this.player;
    if (this.state === 'menu') {
      const a = this.time * 0.24;
      const tx = Math.sin(a) * 6.8, tz = Math.cos(a) * 6.8 + 0.8;
      cam.position.lerp(new THREE.Vector3(tx, 3.0 + Math.sin(this.time * 0.5) * 0.3, tz), Math.min(1, dt * 3));
      cam.lookAt(0, 1.25, 0.6);
      cam.fov = lerp(cam.fov, 52, dt * 3);
      cam.updateProjectionMatrix();
      return;
    }
    this.camBlend = Math.min(1, this.camBlend + dt * 1.8);
    const sf = clamp((this.speed - BASE_SPEED) / (SPEED_MAX - BASE_SPEED), 0, 1);
    const portrait = this.engine.camera.aspect < 0.8;
    const baseFov = portrait ? 74 : 62;
    const bx = p.x * 0.55, by = Math.max(2.6, p.y * 0.35 + 3.85), bz = p.z - 7.0 - sf * 1.1;
    const lx = p.x * 0.8, ly = Math.max(1.0, p.y * 0.5 + 1.15), lz = p.z + 7.6;
    const tmp = new THREE.Vector3(bx, by, bz);
    if (this.camBlend < 1) {
      const a = this.time * 0.24;
      const orbit = new THREE.Vector3(Math.sin(a) * 6.8, 3.0, Math.cos(a) * 6.8 + 0.8);
      tmp.lerpVectors(orbit, tmp, this.camBlend);
    }
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const s = Math.max(0, this.shakeT) * 0.45;
      tmp.x += (Math.random() - 0.5) * s;
      tmp.y += (Math.random() - 0.5) * s;
    }
    cam.position.lerp(tmp, Math.min(1, dt * 7));
    cam.lookAt(lx, ly, lz);
    const fovT = baseFov + sf * 7 + (this.turboT > 0 ? 9 : 0);
    cam.fov = lerp(cam.fov, fovT, Math.min(1, dt * 5));
    cam.updateProjectionMatrix();
    // солнце следует за игроком
    const sun = this.engine.sun;
    sun.position.set(p.x + 26, 55, p.z - 38);
    sun.target.position.set(p.x, 0, p.z + 10);
  }

  // ---------- Кадр ----------
  frame(dt) {
    this.time += dt;
    const p = this.player;
    this.engine.autoQuality(dt);

    if (this.state === 'menu') {
      p.update(dt, 0, 0);
      this.world.update(dt, this.time, p, 0, false, false);
      this.fx.puff.update(dt);
      this.fx.burst.update(dt);
      this._camera(dt);
      this.engine.render();
      return;
    }

    if (this.state === 'paused') { this.engine.render(); return; }

    // сложность и скорость
    if (!p.dead) {
      this.runTime += dt;
      this.speed = Math.min(SPEED_MAX, BASE_SPEED + this.runTime * SPEED_ACC);
      if (this.turboT > 0) this.speed = Math.min(SPEED_MAX + 6, this.speed * 1.5);
    } else {
      this.speed *= Math.max(0, 1 - dt * 3);
    }

    // физика игрока
    if (!p.dead) p.z += this.speed * dt;
    const supportY = p.dead ? -Infinity : this.world.supportAt(p.x, p.z);
    p.update(dt, p.dead ? 0 : this.speed, supportY);
    if (!p.dead && p.y < -4.2) {
      p.kill('fall');
      this.audio.fall();
      this.overPending = 1.15;
    }
    if (!p.dead && p.grounded && p.y <= 0.02 && this.player.squash > 0.9) this.audio.land();

    // столкновения
    if (this.state === 'run') this._collisions();

    // таймеры бонусов
    if (this.magnetT > 0) {
      this.magnetT -= dt;
      this.ui.setPowerup('magnet', 'МАГНИТ', this.magnetT / 9);
      if (this.magnetT <= 0) this.ui.hidePowerup('magnet');
    }
    if (this.turboT > 0) {
      this.turboT -= dt;
      this.ui.setPowerup('turbo', 'ТУРБО', this.turboT / 6);
      if (this.turboT <= 0) this.ui.hidePowerup('turbo');
    }
    if (this.goldT > 0) {
      this.goldT -= dt;
      this.ui.setPowerup('gold', 'ЗОЛОТОЙ МАРШРУТ', this.goldT / 13);
      if (this.goldT <= 0) { this.world.deactivateGoldMode(); this.ui.hidePowerup('gold'); }
    }
    if (this.shieldOn) this.ui.setPowerup('shield', 'ЗАЩИТА', 1);
    else this.ui.hidePowerup('shield');
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.comboN = 0; }

    // мир
    this.world.update(dt, this.time, p, this.speed, this.magnetT > 0, true);
    this.fx.puff.update(dt);
    this.fx.burst.update(dt);

    // счёт за дистанцию
    if (!p.dead) {
      this.dist = p.z;
      this.score += this.speed * dt * (this.goldT > 0 ? 2 : 1);
    }

    // HUD
    this.hudT -= dt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.ui.updateHud(this.dist, this.parts, Math.floor(this.score));
    }

    // конец забега
    if (this.overPending > 0) {
      this.overPending -= dt;
      if (this.overPending <= 0) this._gameOver();
    }

    this._camera(dt);
    this.engine.render();
  }

  _gameOver() {
    this.state = 'over';
    const isRec = store.isRecord(Math.floor(this.score));
    store.addRun(this.score, this.dist, this.parts);
    const d = store.get();
    this.ui.showGameOver({
      score: Math.floor(this.score),
      dist: Math.floor(this.dist),
      parts: this.parts,
      bestScore: d.bestScore,
      bestDist: d.bestDist,
      isRecord: isRec,
    });
    this.ui.setBest(d.bestScore);
    if (isRec) this.audio.record();
  }
}

function CHAR_INDEX(id) {
  const order = ['builder', 'engineer', 'cosmo', 'robo', 'mech', 'explorer'];
  const i = order.indexOf(id);
  return i < 0 ? 0 : i;
}

// Запуск
const game = new Game();
window.__vedoGame = game;

// Service Worker (автономная работа)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
