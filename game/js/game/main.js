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
import { FootprintPool, SpeedStreaks, TrackChevrons, ShieldBubble } from './effects.js';
import { Hunter } from './hunter.js';
import { Pet } from './player.js';
import {
  BASE_SPEED, SPEED_ACC, SPEED_MAX, PLAYER_H, clamp, lerp,
} from './config.js';
import { THEMES } from './themes.js';
import { rollMissions, xpNeed, PET_LEVEL } from './progress.js';
import { Shop } from './shop.js';
import { ensureDaily, dailyAdd, claimDaily, dailyState, dailyResetIn } from './daily.js';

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
      puff: new PuffPool(this.engine.scene, 90, this.engine.camera),
      burst: new BurstPool(this.engine.scene, 70),
      prints: new FootprintPool(this.engine.scene, 26),
      streaks: new SpeedStreaks(this.engine.scene, 18),
      chev: new TrackChevrons(this.engine.scene, 10),
    };
    this.player = new Player(this.engine.scene);
    this.fx.shield = new ShieldBubble(this.player.root);
    // жизни героя (3, максимум 4) и враг-ОХОТНИК
    this.lives = 3; this.maxLives = 4;
    this.overReason = '';
    this.hunter = new Hunter(this.engine.scene, this.fx, this.audio, {
      isShielded: () => this.shieldOn,
      onWarn: (v) => { this.ui.huntAlert(v); if (v) this.vibrate(120); },
      onHuntStart: () => {
        // пока охотник гонится — на дороге гарантированно появляется щит
        this.world.spawnItemAhead('shield', this.player.z, 24, 42);
        this.ui.toast('ОХОТНИК: УНИЧТОЖЬ ЕГО ЩИТОМ!');
      },
      onHuntProgress: (f) => this.ui.setHunt(f),
      onHuntEnd: () => this.ui.hideHunt(),
      onShoot: () => this._bulletWarn(),
      onSideWarn: (side) => this.ui.sideWarn(side),
      hitByBullet: () => this._bulletHit(),
      onCatch: () => this._enemyPush(),
      onDefeated: () => {
        this.score += 300; this.xpBonus += 50;
        store.addStat('hunterWins');
        dailyAdd('hunter', 1);
        this.ui.pop('ОХОТНИК УНИЧТОЖЕН +300', 'power');
        this._checkBadges({});
      },
    });
    this._slEl = document.getElementById('speed-lines');
    this.world = new World(this.engine, this.fx, {
      onCollect: (it) => this.onCollect(it),
      onSnap: () => this.audio.snap(),
      onForkChoose: (themeId) => {
        this.audio.fork();
        this.ui.toast('МАРШРУТ: ' + THEMES[themeId].name);
        this.ui.pop('НОВЫЙ МИР СТРОИТСЯ!', 'power');
        store.markTheme(themeId); // для бейджа «ИССЛЕДОВАТЕЛЬ»
        this._checkBadges({});
      },
      onThemeChange: (name, id) => {
        this.ui.toast(name);
        // на тёмных локациях следы светлые, на светлых — тёмные
        this.fx.prints.setLight(id === 'space' || id === 'ocean');
      },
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
    // таймеры эффектов
    this.dustT = 0; this.trailT = 0; this.streakT = 0;
    this.goldSpT = 0; this.magSpT = 0; this.skidT = 0;
    this.fpPhase = 0; this._landFx = false;
    // новшества Roblox-стиля
    this.pet = null;
    this.missions = [];
    this.runSmashed = 0; this.runGold = 0; this.maxCombo = 0; this.xpBonus = 0;

    const save = store.get();
    this.ui.syncCharIndex(store.getSkin());
    this.player.setModel(store.getSkin());
    this.ui.refreshSoundButtons(save.sfx, save.music);
    this.ui.updateCoins();
    this.shop = new Shop({ onChange: () => this.applySkin() });
    const d0 = ensureDaily();
    this.ui.setDailyBadge(d0.items.filter(i => i.done).length, d0.items.length);
    if (this.engine.isMobile || this.ui.isTouch) {
      document.getElementById('btn-fullscreen').classList.remove('hidden');
    }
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
    $('btn-daily').onclick = () => { this.audio.init(); this.audio.ui(); this.openDaily(); };
    $('daily-close').onclick = () => $('daily-panel').classList.add('hidden');
    $('btn-shop').onclick = () => { this.audio.init(); this.audio.ui(); this.shop.show(); };
    $('btn-pause').onclick = () => this.togglePause();
    $('btn-resume').onclick = () => this.togglePause();
    $('btn-restart').onclick = () => { this.ui.hidePause(); this.start(); };
    $('btn-menu').onclick = () => this.toMenu();
    $('btn-again').onclick = () => this.start();
    $('btn-gomenu').onclick = () => this.toMenu();
    $('btn-fullscreen').onclick = () => {
      this.audio.init(); this.audio.ui();
      const d = document.documentElement;
      const cur = document.fullscreenElement || document.webkitFullscreenElement;
      if (!cur) {
        const fn = d.requestFullscreen || d.webkitRequestFullscreen;
        if (fn) fn.call(d);
      } else {
        const fn = document.exitFullscreen || document.webkitExitFullscreen;
        if (fn) fn.call(document);
      }
    };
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
    store.setSkin(id);
    this.player.setModel(id);
    this.audio.ui();
  }

  /* Применить выбранный скин (из магазина или меню) к герою и селектору */
  applySkin() {
    const id = store.getSkin();
    this.player.setModel(id);
    this.ui.syncCharIndex(id);
    this.ui.updateCoins();
  }

  /* Открыть панель ежедневных испытаний */
  openDaily() {
    const d = ensureDaily();
    this.ui.renderDaily(d, dailyResetIn());
    this.ui.setDailyBadge(d.items.filter(i => i.done).length, d.items.length);
    const p = document.getElementById('daily-panel');
    if (p) p.classList.remove('hidden');
  }

  // ---------- Управление состоянием ----------
  start() {
    const save = store.get();
    this.world.reset(Math.floor(Math.random() * 100000) + 1);
    this.player.reset();
    this.player.setModel(store.getSkin());
    this.runTime = 0;
    this.speed = BASE_SPEED;
    this.dist = 0; this.score = 0; this.parts = 0;
    this.comboN = 0;
    this.magnetT = 0; this.turboT = 0; this.goldT = 0;
    this.shieldOn = false; this.invulnT = 0;
    this.overPending = false;
    this.lives = 3; this.overReason = '';
    this.hunter.resetForRun();
    this.ui.setLives(this.lives, this.maxLives);
    this.dustT = 0; this.trailT = 0; this.streakT = 0;
    this.goldSpT = 0; this.magSpT = 0; this.skidT = 0;
    this.fpPhase = 0; this._landFx = false;
    this.camBlend = 0;
    // задания на забег
    this.runSmashed = 0; this.runGold = 0; this.maxCombo = 0; this.xpBonus = 0; this.runJumps = 0;
    this.missions = rollMissions(Math.random);
    this.ui.setMissions(this.missions);
    // питомец (открывается на PET_LEVEL уровне)
    if (save.level >= PET_LEVEL) {
      if (!this.pet) this.pet = new Pet(this.engine.scene);
      this.pet.reset(0, 0);
    }
    this.world.update(0.016, this.time, this.player, 0, false, false);
    this.state = 'run';
    this.ui.showHud(store.get().bestScore);
    this.ui.setCombo(0, 1);
    this.ui.toast('БЕГИ, СОБИРАЙ, СТРОЙ!');
    this.audio.init();
  }
  toMenu() {
    this.state = 'menu';
    this.fx.chev.setActive(false);
    this.hunter.resetForRun();
    if (this._slEl) this._slEl.classList.remove('on');
    if (this.pet) this.pet.hide();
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
    const turboMult = this.turboT > 0 ? 2 : 1;

    /* Серия: обычные кирпичики (не с питомца) наращивают комбо,
       и комбо теперь реально умножает очки — есть смысл не рвать серию. */
    if (it.type === 'brick' && !it.viaPet) {
      this.comboN++;
      this.comboT = 1.1;
      this.maxCombo = Math.max(this.maxCombo, this.comboN);
    }
    const comboMult = this.comboMult();
    const scoreMult = turboMult * (it.type === 'brick' ? comboMult : 1);
    this.score += it.points * scoreMult;
    if (it.type === 'brick') this.ui.setCombo(this.comboN, comboMult);

    if (it.type === 'brick') {
      if (this.comboN === 15) {
        this.score += 100; this.xpBonus += 20;
        this.ui.pop('МЕГА-СЕРИЯ +100', 'gold');
        this.ui.flashScore();
        this.audio.power();
      }
      if (this.comboN === 20) this._checkBadges({ maxCombo: this.maxCombo });
      this.audio.collect(this.comboN);
      if (this.comboN % 10 === 0 && this.comboN > 0) this.ui.pop('СЕРИЯ ×' + this.comboN, 'power');
    } else {
      switch (it.type) {
        case 'gold': this.runGold++; this.audio.gold(); this.ui.pop('+50 ЗОЛОТАЯ ДЕТАЛЬ', 'gold'); break;
        case 'gear': this.audio.gear(); this.ui.pop('+30 ШЕСТЕРЁНКА', 'gear'); break;
        case 'rare': this.audio.rare(); this.ui.pop('+150 РЕДКАЯ ДЕТАЛЬ!', 'rare');
          this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x8a52cf, 10, 1);
          break;
        case 'magnet': this.magnetT = 9; this.audio.power(); this.ui.pop('МАГНИТ!', 'power'); break;
        case 'turbo': this.turboT = 6; this.audio.power(); this.ui.pop('ТУРБО!', 'power'); break;
        case 'shield':
          this.shieldOn = true; this.audio.power();
          if (this.hunter.isActive()) this.ui.pop('ЩИТ: ОХОТНИК УНИЧТОЖЕН!', 'power');
          else this.ui.pop('ЗАЩИТНЫЙ БЛОК!', 'power');
          this.hunter.defeat();
          break;
        case 'medkit':
          store.addStat('medkits');
          if (this.lives < this.maxLives) {
            this.lives++;
            this.ui.setLives(this.lives, this.maxLives);
            this.audio.heal();
            this.ui.pop('АПТЕЧКА: ЖИЗНЬ +1', 'power');
            this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xff6a7a, 10, 1);
          } else {
            this.score += 100;
            this.audio.gold();
            this.ui.pop('АПТЕЧКА: ЖИЗНИ ПОЛНЫ +100', 'gold');
          }
          this._checkBadges({});
          break;
        case 'special':
          this.goldT = 13; this.audio.record();
          this.world.activateGoldMode(this.player.z);
          this.ui.pop('ЗОЛОТОЙ МАРШРУТ!', 'gold');
          this.ui.toast('СПЕЦИАЛЬНАЯ ДЕТАЛЬ: ЗОЛОТОЙ МАРШРУТ!');
          break;
        case 'lucky': this._openLucky(); break;
      }
    }
    if (it.viaPet) this.ui.pop('ПИТОМЕЦ +' + it.points, 'pet');
    this.fx.puff.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xffffff, 0.7, 0.35);
  }

  /* Множитель серии: ×1 → ×3. Каждые 6 деталей подряд дают +0.5 (максимум +2). */
  comboMult() {
    return 1 + Math.min(2, Math.floor(Math.max(0, this.comboN - 1) / 6) * 0.5);
  }

  /* ---------- Бонусы за мастерство: прыжок через препятствие и проезд «вплотную» ---------- */
  _skillBonuses() {
    const p = this.player;
    if (this.state !== 'run' || p.dead) return;
    this.world.forEachObstacle(p.z, (o) => {
      if (!o || o.broken) return;
      const dz = o.worldZ - p.z;
      if (dz > 5) { o._passed = false; return; }   /* объект ещё далеко — сбрасываем метку */
      if (o._passed || dz > 0.6 || dz < -2.6) return;
      o._passed = true;
      const ox = (typeof o.x === 'number') ? o.x : 0;
      const dx = Math.abs(ox - p.x);
      if (p.y > 1.0 && dx < 1.5) {
        /* перепрыгнул сверху */
        this.score += 30; this.xpBonus += 2;
        this.runJumps = (this.runJumps || 0) + 1;
        this.ui.pop('ПРЫЖОК ЧЕРЕЗ ПРЕПЯТСТВИЕ +30', 'power');
        this.ui.flashScore();
        this.fx.burst.spawn(new THREE.Vector3(p.x, 1.0, p.z), 0x54ffc8, 8, 0.9);
      } else if (dx > 1.45 && dx < 3.1) {
        /* прошёл в соседней полосе впритык — награда за риск */
        this.score += 20;
        this.ui.pop('ВПЛОТНУЮ +20', 'gold');
        this.ui.flashScore();
      }
    });
  }

  // ---------- Счастливый кубик: случайный приз ----------
  _openLucky() {
    store.addLucky();
    this.audio.lucky();
    this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffd21f, 14, 1.2);
    const roll = Math.floor(Math.random() * 5);
    if (roll === 0) {
      this.score += 300;
      this.ui.pop('СЧАСТЛИВЫЙ КУБИК: +300!', 'gold');
    } else if (roll === 1) {
      this.magnetT = 12;
      this.ui.pop('СЧАСТЛИВЫЙ КУБИК: СУПЕР-МАГНИТ!', 'power');
    } else if (roll === 2) {
      this.turboT = 7;
      this.ui.pop('СЧАСТЛИВЫЙ КУБИК: ОГНЕННОЕ ТУРБО!', 'power');
    } else if (roll === 3) {
      this.xpBonus += 150;
      this.ui.pop('СЧАСТЛИВЫЙ КУБИК: +150 ОПЫТА!', 'xp');
    } else {
      this.goldT = 13;
      this.world.activateGoldMode(this.player.z);
      this.ui.pop('СЧАСТЛИВЫЙ КУБИК: ЗОЛОТОЙ МАРШРУТ!', 'gold');
      this.ui.toast('ЗОЛОТОЙ МАРШРУТ!');
    }
  }

  // ---------- Бейджи ----------
  _checkBadges(extra) {
    const d = store.get();
    const fresh = store.checkBadges(Object.assign({
      runs: d.runs, totalParts: d.totalParts, bestDist: d.bestDist, maxCombo: 0,
      smashed: d.smashed, level: d.level, bestScore: d.bestScore, themes: d.themesSeen.length,
      hunterWins: d.hunterWins || 0, medkits: d.medkits || 0,
    }, extra || {}));
    if (fresh.length) {
      this.audio.badge();
      fresh.forEach((b, i) => setTimeout(() => this.ui.badgePop(b), 400 * (i + 1)));
    }
    return fresh;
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
    this.runSmashed++;
    this.shakeT = Math.max(this.shakeT, 0.25);
  }
  // ---------- Жизни и ОХОТНИК ----------
  // Столкновение с препятствием: −1 жизнь (старт 3, максимум 4)
  _crash(o) {
    this.lives--;
    this._smash(o); // препятствие разлетается — повторного удара не будет
    this.audio.crash();
    this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0xffd21f, 16, 1.4);
    this.shakeT = 0.7;
    this.vibrate(70);
    if (this.lives <= 0) {
      this.overReason = 'crash';
      this.player.kill('crash');
      this.overPending = 1.25;
    } else {
      this.invulnT = 2.4; // короткая неуязвимость и бег дальше
      this.ui.setLives(this.lives, this.maxLives);
      this.audio.heartLost();
      this.ui.pop('−1 ЖИЗНЬ! ОСТАЛОСЬ: ' + this.lives, 'danger');
    }
  }

  // Пуля охотника: ВСЕ жизни сгорают — игра начинается с начала
  _bulletHit() {
    if (this.player.dead) return;
    // после столкновения/спасения действует краткая неуязвимость —
    // пуля отскакивает, чтобы забег не обрывался «нечестно»
    if (this.invulnT > 0) {
      this.audio.power();
      this.ui.pop('НЕУЯЗВИМОСТЬ: ВЫСТРЕЛ ОТСКОЧИЛ!', 'power');
      return;
    }
    if (this.shieldOn) {
      this.shieldOn = false;
      this.invulnT = 0.6;
      this.audio.power();
      this.ui.pop('ЩИТ ПОГЛАТИЛ ВЫСТРЕЛ!', 'power');
      return;
    }
    this.lives = 0;
    this.ui.setLives(0, this.maxLives);
    this.overReason = 'shot';
    this.player.kill('shot');
    this.audio.crash();
    this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xff4030, 20, 1.6);
    this.shakeT = 0.9;
    this.vibrate(140);
    this.overPending = 1.35;
  }

  // Охотник настиг (щит так и не взят): толкает героя на препятствие, −1 жизнь
  _enemyPush() {
    if (this.player.dead) return;
    this.lives--;
    this.audio.catchPush();
    this.fx.burst.spawn(this.player.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x3c414a, 12, 1.2);
    this.shakeT = 0.8;
    this.vibrate(90);
    if (this.lives <= 0) {
      this.lives = 0;
      this.ui.setLives(0, this.maxLives);
      this.overReason = 'push';
      this.player.kill('push');
      this.overPending = 1.3;
    } else {
      this.invulnT = 2.4;
      this.ui.setLives(this.lives, this.maxLives);
      this.audio.heartLost();
      this.ui.pop('ОХОТНИК ТОЛКНУЛ ТЕБЯ: −1 ЖИЗНЬ', 'danger');
    }
  }

  // Красная вспышка по краям экрана на выстреле охотника
  _bulletWarn() {
    if (!this._slEl) return;
    this._slEl.classList.add('danger');
    clearTimeout(this._slT);
    this._slT = setTimeout(() => this._slEl.classList.remove('danger'), 520);
  }

  vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* вибрации нет — не беда */ } }

  // ---------- Живые эффекты забега ----------
  _updateEffects(dt, speed, supportY) {
    const p = this.player;
    const fx = this.fx;
    const turbo = this.turboT > 0;
    const gy = Math.max(0, supportY);

    // --- следы от ног (по тактам шага из фазы анимации) ---
    if (p.grounded && supportY > -1 && speed > 4) {
      if (p.sliding) {
        // подкат: «тормозной след» обоими ботинками + пыль
        this.skidT -= dt;
        if (this.skidT <= 0) {
          this.skidT = 0.06;
          fx.prints.spawn(p.x - 0.19 - p.lean * 0.5, gy, p.z - 0.3, -1);
          fx.prints.spawn(p.x + 0.19 - p.lean * 0.5, gy, p.z - 0.3, 1);
          fx.puff.spawn(new THREE.Vector3(p.x, gy + 0.25, p.z - 0.45), 0xe8e8e8, 0.5, 0.3);
        }
      } else {
        const k0 = Math.floor(this.fpPhase / Math.PI);
        const k1 = Math.floor(p.runPhase / Math.PI);
        let spawned = 0;
        for (let k = k0 + 1; k <= k1 && spawned < 2; k++) {
          const foot = (k % 2 === 0) ? -1 : 1;
          fx.prints.spawn(p.x + foot * 0.19 - p.lean * 0.5, gy, p.z - 0.15, foot);
          spawned++;
          if (speed > 15 && Math.random() < 0.5) {
            fx.puff.spawn(new THREE.Vector3(p.x + foot * 0.2, gy + 0.2, p.z - 0.3), 0xffffff, 0.34, 0.28);
          }
        }
        this.fpPhase = p.runPhase;
      }
    } else this.fpPhase = p.runPhase;

    // --- приземление: пыль по сторонам ---
    if (p.grounded && p.squash > 0.9 && !this._landFx && supportY > -1) {
      this._landFx = true;
      for (let i = 0; i < 3; i++) {
        fx.puff.spawn(new THREE.Vector3(p.x + (i - 1) * 0.55, gy + 0.25, p.z + (i % 2 ? 0.3 : -0.3)), 0xf2f2f2, 0.6, 0.4);
      }
    }
    if (p.squash < 0.35) this._landFx = false;

    // --- турбо: огненный след, штрихи скорости, полосы на дороге ---
    fx.chev.setActive(turbo);
    if (turbo) {
      this.trailT -= dt;
      if (this.trailT <= 0) {
        this.trailT = 0.045;
        const col = Math.random() < 0.5 ? 0xffd21f : 0xff8b1f;
        fx.puff.spawn(new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.5 + Math.random() * 0.8, p.z - 0.8), col, 0.5, 0.3);
      }
      this.streakT -= dt;
      if (this.streakT <= 0) {
        this.streakT = 0.03;
        fx.streaks.spawn(p.z, true);
      }
    } else if (speed > 27 && Math.random() < dt * 6) {
      fx.streaks.spawn(p.z, false);
    }

    // --- золотой маршрут: искры за человечком ---
    if (this.goldT > 0) {
      this.goldSpT -= dt;
      if (this.goldSpT <= 0) {
        this.goldSpT = 0.09;
        fx.puff.spawn(new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.8, p.y + 0.3 + Math.random() * 1.2, p.z - 0.4), 0xffd21f, 0.32, 0.4);
      }
    }

    // --- магнит: лёгкая аура вокруг человечка ---
    if (this.magnetT > 0) {
      this.magSpT -= dt;
      if (this.magSpT <= 0) {
        this.magSpT = 0.24;
        const a = this.time * 7;
        fx.puff.spawn(new THREE.Vector3(p.x + Math.cos(a) * 0.9, p.y + 0.9 + Math.sin(a * 1.7) * 0.35, p.z + Math.sin(a) * 0.9), 0x4fb6ff, 0.3, 0.45);
      }
    }

    // --- защитный пузырь ---
    fx.shield.setOn(this.shieldOn);

    // --- экранные скоростные линии на турбо ---
    if (this._slEl) this._slEl.classList.toggle('on', turbo);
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
    // камера чуть выше и «дальновиднее»: препятствия видно заранее
    const bx = p.x * 0.6, by = Math.max(3.0, p.y * 0.35 + 4.3), bz = p.z - 7.5 - sf * 1.1;
    const lx = p.x * 0.8, ly = Math.max(1.05, p.y * 0.5 + 1.2), lz = p.z + 9.8;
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
    if (!this._booted) { this._booted = true; this.ui.hideBoot(); }
    const p = this.player;
    this.engine.autoQuality(dt);

    if (this.state === 'menu') {
      p.update(dt, 0, 0);
      this.world.update(dt, this.time, p, 0, false, false);
      this.fx.puff.update(dt);
      this.fx.burst.update(dt);
      this.fx.prints.update(dt);
      this.fx.streaks.update(dt, p.z);
      this.fx.chev.update(dt, p, 0, (x, z) => this.world.supportAt(x, z));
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
      // падение с трассы: −1 жизнь; если жизни остались — спасение на трассе
      this.lives--;
      this.audio.heartLost();
      if (this.lives <= 0) {
        this.overReason = 'fall';
        p.kill('fall');
        this.audio.fall();
        this.overPending = 1.15;
      } else {
        let z = p.z + 7;
        for (let i = 0; i < 14 && this.world.supportAt(p.x, z) < -1; i++) z += 2;
        p.z = z; p.y = 0.4; p.vy = 0; p.grounded = true; p.sliding = false; p.slideT = 0;
        this.invulnT = 2.6;
        this.ui.setLives(this.lives, this.maxLives);
        this.fx.burst.spawn(new THREE.Vector3(p.x, 1, p.z), 0x54ffc8, 12, 1.1);
        this.ui.pop('СПАСЕНИЕ: −1 ЖИЗНЬ (ОСТАЛОСЬ ' + this.lives + ')', 'danger');
        this.audio.rescue();
        this.shakeT = 0.35;
        this.vibrate(60);
      }
    }
    if (!p.dead && p.grounded && p.y <= 0.02 && this.player.squash > 0.9) this.audio.land();

    // столкновения
    if (this.state === 'run') { this._collisions(); this._skillBonuses(); }

    // ОХОТНИК: погоня, стрельба, толчок
    if (this.state === 'run' && !p.dead) {
      this.hunter.update(dt, this.time, p, this.speed);
    } else if (p.dead) {
      this.hunter.flee();
    }
    this.hunter.animate(this.time);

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
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.comboN = 0; this.ui.setCombo(0, 1); } }

    // мир
    if (this.pet && !p.dead) {
      this.pet.update(dt, p, this.time);
      this.world.update(dt, this.time, p, this.speed, this.magnetT > 0, true, this.pet.pos);
    } else {
      this.world.update(dt, this.time, p, this.speed, this.magnetT > 0, true);
    }
    this.fx.puff.update(dt);
    this.fx.burst.update(dt);

    // живые эффекты забега
    if (this.state === 'run' && !p.dead) this._updateEffects(dt, this.speed, supportY);
    else {
      this.fx.chev.setActive(false);
      if (this._slEl) this._slEl.classList.remove('on');
    }
    this.fx.prints.update(dt);
    this.fx.streaks.update(dt, p.z);
    this.fx.shield.update(dt, this.time);
    this.fx.chev.update(dt, p, this.speed, (x, z) => this.world.supportAt(x, z));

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
      // прогресс заданий забега
      if (this.missions.length && this.state === 'run' && !p.dead) {
        const stats = { parts: this.parts, dist: Math.floor(this.dist), combo: this.maxCombo, smash: this.runSmashed, gold: this.runGold };
        let changed = false;
        for (const m of this.missions) {
          if (m.done) continue;
          const v = Math.min(m.target, stats[m.track] || 0);
          if (v !== m.prog) { m.prog = v; changed = true; }
          if (v >= m.target) {
            m.done = true; changed = true;
            this.score += m.bonus;
            this.xpBonus += 30;
            this.ui.pop('ЗАДАНИЕ ВЫПОЛНЕНО +' + m.bonus, 'power');
            this.audio.quest();
          }
        }
        if (changed) this.ui.updateMissions(this.missions);
      }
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
    this.hunter.flee();
    const isRec = store.isRecord(Math.floor(this.score));
    const r = store.addRun(this.score, this.dist, this.parts, this.runSmashed);

    /* ---- ЭКОНОМИКА: собранные детали становятся валютой магазина ---- */
    const coinsEarned = this.parts + Math.floor(this.score / 400);
    store.addCoins(coinsEarned);
    this.ui.updateCoins();

    /* ---- ЕЖЕДНЕВНЫЕ ИСПЫТАНИЯ: копим прогресс за забег ---- */
    dailyAdd('parts', this.parts);
    dailyAdd('dist', Math.floor(this.dist));
    dailyAdd('combo', this.maxCombo);
    dailyAdd('smash', this.runSmashed);
    dailyAdd('gold', this.runGold);
    dailyAdd('jumps', this.runJumps || 0);
    dailyAdd('runs', 1);
    const claimed = claimDaily();
    const dq = dailyState();
    this.ui.setDailyBadge(dq.items.filter(i => i.done).length, dq.items.length);

    // опыт за забег: очки + детали + бонусы заданий/кубиков
    const xpGain = Math.floor(this.score / 10) + this.parts * 2 + this.xpBonus;
    const lvl = store.applyXp(xpGain);
    const d = store.get();
    this._checkBadges({ maxCombo: this.maxCombo });
    this.ui.showGameOver({
      score: Math.floor(this.score),
      dist: Math.floor(this.dist),
      parts: this.parts,
      reason: this.overReason || this.player.deathType,
      bestScore: d.bestScore,
      bestDist: d.bestDist,
      isRecord: isRec,
      xp: xpGain,
      level: d.level,
      levelUp: lvl.gained,
      xpFrac: d.xp / xpNeed(d.level),
      xpNow: d.xp,
      xpNext: xpNeed(d.level),
      top: d.top,
      rank: r.rank,
      coins: coinsEarned,
      daily: claimed.claimed ? claimed : null,
    });
    this.ui.setBest(d.bestScore);
    if (lvl.gained > 0) this.audio.levelup();
    if (isRec) this.audio.record();
    if (claimed.claimed) this.ui.pop('ЗАДАНИЯ ВЫПОЛНЕНЫ: +' + claimed.coins + ' 🪙', 'gold');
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
