// ОХОТНИК — враг-преследователь в стиле Roblox.
// Логика (по ТЗ):
//  • внезапно появляется «из ниоткуда» и преследует героя сзади;
//  • вечно «почти догоняет» — рывки к самому бегуну, но урона не наносит;
//  • изредка стреляет красными снарядами: уворачивайся сменой полосы,
//    прыжком или подкатом; ПОПАДАНИЕ = все жизни сгорают, игра с начала;
//  • ФЛАНГОВЫЙ ВЫСТРЕЛ (слева/справа) всегда с предупреждением: лазерный
//    прицел-луч по полосе бегуна + звук заряда + красный баннер сбоку экрана;
//    снаряд летит к ТОЧКЕ, где стоял герой в момент захвата — смена полосы,
//    прыжок или подкат гарантированно спасают;
//  • спастись и уничтожить охотника можно ТОЛЬКО защитным блоком (щитом);
//  • если щит так и не взят — охотник настигает героя и толкает его
//    на препятствие (−1 жизнь);
//  • пока охотник активен, на дороге гарантированно появляется щит.
import * as THREE from '../lib/three.module.js';
import { getMat, glowMat, COLORS, brickGeo, boxGeo, cylGeo, coneGeo, sphGeo, specsToMeshes } from './materials.js';
import { clamp } from './config.js';

const HUNT_TIME = 24;      // секунд до настигающего рывка, если не взять щит
const CATCH_TIME = 0.9;    // длительность рывка-толчка
const WARN_TIME = 1.5;     // «выход из ниоткуда»
const LEAVE_TIME = 1.2;    // отступление/уничтожение
const BOLT_Y = 1.18;       // высота полёта снаряда (подкат 0.85 и прыжок >1.44 спокойно спасают)
const BOLT_HALF = 0.26;
const SIDE_X = 3.3;        // вылет на фланг: столько сбоку от героя
const SIDE_AHEAD = 5.4;    // на фланге охотник летит ВПЕРЕДИ-сбоку (видно на экране)
const BOLT_CLOSING = 3.1;  // фланговый снаряд «встречный»: герой набегает на него ~1.45 с — время увернуться
const CHARGE_TIME = 0.85;  // прицеливание перед фланговым выстрелом (лазер + звук + баннер)

export class Hunter {
  constructor(scene, fx, audio, cb) {
    this.scene = scene;
    this.fx = fx;
    this.audio = audio;
    this.cb = cb || {};
    this.root = new THREE.Group();
    this.root.visible = false;
    scene.add(this.root);
    this._build();
    // геометрия/материал снаряда (крупный и заметный)
    this.boltGeo = new THREE.BoxGeometry(0.3, 0.3, 1.5);
    this.boltMat = glowMat(COLORS.red, 3);
    this.bolts = [];
    // лазерный прицел перед фланговым выстрелом
    this.beam = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.13, 1),
      new THREE.MeshBasicMaterial({
        color: 0xff3b30, transparent: true, opacity: 0.6,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.beam.visible = false;
    scene.add(this.beam);
    // свечение ствола на заряде
    this.chargeGlow = new THREE.Sprite(this._haloMat());
    this.chargeGlow.position.set(0, 1.05, 0.95);
    this.chargeGlow.scale.set(0.01, 0.01, 1);
    this.root.add(this.chargeGlow);
    this.state = 'idle';           // idle → warn → chase → catch → leave
    this.stateT = 0;
    this.nextAtZ = 170 + Math.random() * 90;
    this.huntT = 0;
    this.shootT = 0;
    this.autoDefeatT = -1;
    this.zOff = 5.6;               // дистанция позади бегуна
    this.zTarget = 5.6;
    this.lungeT = 2.6;
    this.x = 0;
    this.chargeT = 0;              // > 0 — идёт прицеливание флангового выстрела
    this.lockX = 0;                // полоса, захваченная прицелом (не следит за бегуном!)
    // фланги: охотник не только сзади, но и слева/справа
    this.spot = 'behind';          // behind | left | right
    this.spotT = 6;                // до смены позиции
    this.rz = 0;                   // крен корпуса
    this.ry = 0;                   // разворот морды к бегуну на фланге
  }

  _build() {
    const specs = [
      // корпус и «плечи» — тёмная туша
      { g: brickGeo(1.15, 1.05, 0.85, false), c: COLORS.black, x: 0, y: 0.72, z: 0 },
      { g: brickGeo(1.4, 0.5, 0.5, false), c: COLORS.dark, x: 0, y: 1.57, z: 0 },
      { g: boxGeo(0.95, 0.34, 0.5), c: COLORS.dark, x: 0, y: 1.13, z: 0.34 },
      // злые глаза (смотрят вперёд, на убегающего)
      { g: boxGeo(0.36, 0.11, 0.09), c: COLORS.red, x: -0.3, y: 1.22, z: 0.58, m: glowMat(COLORS.red, 2.8) },
      { g: boxGeo(0.36, 0.11, 0.09), c: COLORS.red, x: 0.3, y: 1.22, z: 0.58, m: glowMat(COLORS.red, 2.8) },
      // руки-манипуляторы с красными хватами
      { g: boxGeo(0.26, 0.62, 0.26), c: COLORS.black, x: -0.85, y: 1.05, z: 0 },
      { g: boxGeo(0.26, 0.62, 0.26), c: COLORS.black, x: 0.85, y: 1.05, z: 0 },
      { g: boxGeo(0.32, 0.28, 0.32), c: COLORS.red, x: -0.85, y: 0.66, z: 0, m: glowMat(COLORS.red, 1.7) },
      { g: boxGeo(0.32, 0.28, 0.32), c: COLORS.red, x: 0.85, y: 0.66, z: 0, m: glowMat(COLORS.red, 1.7) },
      // центральная пушка
      { g: cylGeo(0.15, 0.6, 8), c: COLORS.dark, x: 0, y: 1.05, z: 0.66 },
      { g: sphGeo(0.11, 8), c: COLORS.red, x: 0, y: 1.05, z: 0.97, m: glowMat(COLORS.red, 2.4) },
      // реактивные сопла
      { g: cylGeo(0.17, 0.3, 8), c: COLORS.dark, x: -0.42, y: 0.3, z: 0 },
      { g: cylGeo(0.17, 0.3, 8), c: COLORS.dark, x: 0.42, y: 0.3, z: 0 },
    ];
    const body = specsToMeshes(specs, { cast: true }).mesh;
    this.root.add(body);
    this.body = body;
    // «стоп-сигналы» на спине (видны камере) + пламя сопел
    const back = specsToMeshes([
      { g: boxGeo(0.22, 0.12, 0.08), c: COLORS.red, x: -0.3, y: 1.22, z: -0.55, m: glowMat(COLORS.red, 2.4) },
      { g: boxGeo(0.22, 0.12, 0.08), c: COLORS.red, x: 0.3, y: 1.22, z: -0.55, m: glowMat(COLORS.red, 2.4) },
      { g: boxGeo(0.6, 0.2, 0.2), c: COLORS.red, x: 0, y: 0.72, z: -0.6, m: glowMat(COLORS.red, 1.5) },
    ]).mesh;
    this.root.add(back);
    this.jets = [];
    for (const s of [-0.42, 0.42]) {
      const f = new THREE.Mesh(coneGeo(0.14, 0.5, 6), glowMat(0xff8b1f, 2.2));
      f.position.set(s, 0.02, 0);
      f.rotation.x = Math.PI;
      this.root.add(f);
      this.jets.push(f);
    }
    // тревожная аура-«!:» над охотником
    this.mark = new THREE.Sprite(this._markMat());
    this.mark.scale.set(0.55, 0.55, 1);
    this.mark.position.set(0, 2.2, 0);
    this.root.add(this.mark);
  }
  _markMat() {
    if (this._mm) return this._mm;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.font = '900 100px Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 14; x.strokeStyle = '#23272d'; x.lineJoin = 'round';
    x.strokeText('!', 64, 68);
    x.fillStyle = '#ff4030'; x.fillText('!', 64, 68);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this._mm = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false });
    return this._mm;
  }

  // радиальное свечение (снаряды, заряд ствола)
  _haloMat() {
    if (this._hm) return this._hm;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,80,60,0.85)');
    g.addColorStop(1, 'rgba(255,40,30,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this._hm = new THREE.SpriteMaterial({
      map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    return this._hm;
  }

  isActive() { return this.state === 'warn' || this.state === 'chase' || this.state === 'catch'; }

  // ---------- Появление ----------
  _startWarn(player) {
    this.state = 'warn';
    this.stateT = WARN_TIME;
    this.root.visible = true;
    this.x = player.x * 0.6;
    this.zOff = 7.2;
    this.zTarget = 5.6;
    this.lungeT = 2.6 + Math.random() * 1.6;
    this.root.position.set(this.x, 0.55, player.z - this.zOff);
    this.root.scale.setScalar(0.01);
    this.fx.burst.spawn(this.root.position.clone().add(new THREE.Vector3(0, 1, 0)), COLORS.red, 14, 1.2);
    this.audio.alarm();
    this.cb.onWarn && this.cb.onWarn(true);
    this.mark.material.opacity = 1;
  }

  _beginChase(player) {
    this.state = 'chase';
    this.huntT = HUNT_TIME;
    this.shootT = 2.4 + Math.random() * 1.6;
    this.autoDefeatT = (this.cb.isShielded && this.cb.isShielded()) ? 1.4 : -1;
    this.spot = 'behind';
    this.spotT = 5.5 + Math.random() * 2.5;
    this.zTarget = 5.6;
    this.lockX = player.x;
    this.cb.onHuntStart && this.cb.onHuntStart();
  }

  // Смена боевой позиции: сзади ↔ левый фланг ↔ правый фланг
  _relocate(player) {
    if (this.chargeT > 0) { this.spotT = 1.2; return; } // прицеливание не прерываем
    const burst = this.root.position.clone().add(new THREE.Vector3(0, 1, 0));
    this.fx.burst.spawn(burst, COLORS.dark, 6, 0.7); // хлопок на старом месте
    if (this.spot === 'behind') {
      // уходит на фланг — чередуем сторону
      this.spot = this._lastSide === 'left' ? 'right' : (this._lastSide === 'right' ? 'left'
        : (Math.random() < 0.5 ? 'left' : 'right'));
      this._lastSide = this.spot;
      this.zTarget = -SIDE_AHEAD;
      this.lungeT = 1.2;
      this.shootT = Math.min(this.shootT, 3.2 + Math.random() * 1.4); // прибыв на фланг — сразу бьёт
    } else {
      // с фланга: возвращается в хвост или перелетает на другой борт
      this.spot = Math.random() < 0.42 ? 'behind' : (this.spot === 'left' ? 'right' : 'left');
      this.zTarget = this.spot === 'behind' ? 5.6 : -SIDE_AHEAD;
      this.lungeT = 2.2 + Math.random() * 1.5;
    }
    this.spotT = 6.5 + Math.random() * 3;
  }

  _leave(player, defeated) {
    if (this.state === 'leave') return;
    this.state = 'leave';
    this.stateT = LEAVE_TIME;
    this.zTarget = 12;
    this._cancelCharge();
    this.cb.onHuntEnd && this.cb.onHuntEnd();
    this.cb.onWarn && this.cb.onWarn(false);
    if (defeated) {
      this.nextAtZ = player.z + 460 + Math.random() * 260;
    } else {
      this.nextAtZ = player.z + 380 + Math.random() * 240;
    }
  }

  // Щит подобран — охотник уничтожен (единственный способ спасения)
  defeat() {
    if (!this.isActive()) return;
    const p = this.root.position.clone().add(new THREE.Vector3(0, 1, 0));
    this.fx.burst.spawn(p, COLORS.red, 16, 1.5);
    this.fx.burst.spawn(p, COLORS.dark, 12, 1.3);
    this.audio.enemyDown();
    this.cb.onDefeated && this.cb.onDefeated();
    this._leave(this._pl || { z: this.root.position.z }, true);
    this.root.visible = false;
    this._cancelCharge();
    for (const b of this.bolts) this.scene.remove(b.m);
    this.bolts.length = 0;
  }

  // Отмена прицеливания (щит/сброс)
  _cancelCharge() {
    this.chargeT = 0;
    this.beam.visible = false;
    this.chargeGlow.scale.set(0.01, 0.01, 1);
    this.cb.onSideWarn && this.cb.onSideWarn(null);
  }

  // ---------- Прицеливание флангового выстрела ----------
  // Захват текущей полосы: лазер показывает, откуда и КУДА полетит снаряд.
  // Уворот — смена полосы (лазер «заперт» на старой), прыжок или подкат.
  _beginCharge(player) {
    this.chargeT = CHARGE_TIME;
    this.lockX = player.x;
    this.audio.charge();
    const side = this.root.position.x > 0 ? 'left' : 'right'; // мировая +X видна слева на экране
    this.cb.onSideWarn && this.cb.onSideWarn(side);
    this.fx.burst.spawn(this.root.position.clone().add(new THREE.Vector3(0, 1.1, 0.8)), COLORS.red, 6, 0.6);
  }

  _updateChargeBeam(player, time) {
    const from = this.root.position.clone(); from.y += 1.1;
    const to = new THREE.Vector3(this.lockX, BOLT_Y, player.z);
    this.beam.position.copy(from.clone().add(to).multiplyScalar(0.5));
    this.beam.lookAt(to);
    const len = from.distanceTo(to);
    const w = 1 + Math.sin(time * 30) * 0.4;
    this.beam.scale.set(w, w, len);
    this.beam.material.opacity = 0.4 + Math.abs(Math.sin(time * 22)) * 0.45;
    this.beam.visible = true;
    const gs = 0.55 + Math.abs(Math.sin(time * 24)) * 0.75;
    this.chargeGlow.scale.set(gs, gs, 1);
  }

  // Игрок погиб — охотник улетает
  flee() {
    if (!this.isActive()) return;
    this._leave({ z: this.root.position.z }, false);
  }

  _fire(player, speed) {
    const m = new THREE.Mesh(this.boltGeo, this.boltMat);
    const halo = new THREE.Sprite(this._haloMat());
    halo.scale.set(1.25, 1.25, 1);
    m.add(halo);
    let bx, bz, vz, vx = 0;
    if (this.spot !== 'behind') {
      // ФЛАНГОВЫЙ ВЫСТРЕЛ: охотник впереди-сбоку, снаряд «встречный» —
      // герой набегает на него ~1.45 с. Прицел захвачен в начале зарядки
      // (this.lockX): смена полосы, прыжок или подкат гарантированно спасают.
      bx = this.root.position.x;
      bz = this.root.position.z - 0.9;          // ствол развёрнут к бегуну
      const dzAhead = bz - player.z;
      if (dzAhead > 1.2) {
        vz = speed - BOLT_CLOSING;
        const t = dzAhead / BOLT_CLOSING;       // время до встречи с бегуном
        vx = (this.lockX - bx) / t;             // сходится к захваченной полосе
      } else {
        // слишком близко — обычный выстрел вслед
        bx = player.x; bz = this.root.position.z + 0.9; vz = speed + 4.6;
      }
    } else {
      bx = player.x; bz = this.root.position.z + 0.9; vz = speed + 4.6;
    }
    m.position.set(bx, BOLT_Y, bz);
    this.scene.add(m);
    this.bolts.push({ m, vz, vx, t: 0, trailT: 0 });
    this.audio.shoot();
    this.fx.burst.spawn(new THREE.Vector3(bx, BOLT_Y, bz), COLORS.red, 4, 0.4);
    this.cb.onShoot && this.cb.onShoot();
  }

  _removeBolt(i) {
    this.scene.remove(this.bolts[i].m);
    this.bolts.splice(i, 1);
  }

  _updateBolts(dt, player) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.m.position.z += b.vz * dt;
      if (b.vx) b.m.position.x += b.vx * dt;
      b.m.rotation.y = Math.atan2(b.vx || 0, b.vz);
      b.t += dt;
      b.trailT -= dt;
      if (b.trailT <= 0) {
        b.trailT = 0.032;
        this.fx.puff.spawn(b.m.position.clone(), COLORS.red, 0.42, 0.34);
      }
      const dz = b.m.position.z - player.z;
      if (!player.dead && dz > -0.65 && dz < 0.7) {
        const top = player.y + player.height;
        const overlap = top > BOLT_Y - BOLT_HALF + 0.02 && player.y < BOLT_Y + BOLT_HALF;
        if (overlap && Math.abs(b.m.position.x - player.x) < 0.78) {
          this.fx.burst.spawn(b.m.position.clone(), COLORS.red, 10, 1.1);
          this._removeBolt(i);
          this.cb.hitByBullet && this.cb.hitByBullet();
          continue;
        }
      }
      if (dz > 16 || dz < -14 || Math.abs(b.m.position.x - player.x) > 9 || b.t > 6) this._removeBolt(i);
    }
  }

  // ---------- Основной апдейт ----------
  update(dt, time, player, speed) {
    this._pl = player;
    this._updateBolts(dt, player);
    const r = this.root;

    if (this.state === 'idle') {
      if (!player.dead && player.z > this.nextAtZ) this._startWarn(player);
      return;
    }

    if (this.state === 'warn') {
      this.stateT -= dt;
      const k = clamp(1 - this.stateT / WARN_TIME, 0, 1);
      r.scale.setScalar(0.01 + k * 0.99);
      this.x += (player.x - this.x) * Math.min(1, dt * 4);
      r.position.set(this.x, 0.55 + Math.sin(time * 6) * 0.1, player.z - this.zOff);
      if (this.stateT <= 0) { r.scale.setScalar(1); this._beginChase(player); }
      return;
    }

    if (this.state === 'chase') {
      // вечная погоня «почти догнал»: отстаёт при смене полосы, делает рывки,
      // время от времени перелетает на фланг (слева/справа) и бьёт оттуда
      this.spotT -= dt;
      if (this.spotT <= 0) this._relocate(player);
      const side = this.spot === 'left' ? -1 : this.spot === 'right' ? 1 : 0;
      const xGoal = side === 0 ? player.x : player.x + side * SIDE_X;
      if (this.chargeT > 0) {
        // ЗАРЯД: охотник замер, лазер заперт на захваченной полосе —
        // бегун видит, откуда и куда прилетит снаряд, и уходит с полосы
        this.chargeT -= dt;
        this._updateChargeBeam(player, time);
        if (this.chargeT <= 0) {
          // луч гасим, а боковой баннер остаётся до конца полёта снаряда
          this.beam.visible = false;
          this.chargeGlow.scale.set(0.01, 0.01, 1);
          this._fire(player, speed);
          this.shootT = 4.5 + Math.random() * 2.6;
        }
      } else {
        const chase = Math.abs(xGoal - this.x) > 1 ? 3.4 : 2.6;
        this.x += (xGoal - this.x) * Math.min(1, dt * chase);
        if (side === 0) {
          this.lungeT -= dt;
          if (this.lungeT <= 0) {
            if (this.zTarget > 4.6) { this.zTarget = 3.8; this.lungeT = 1.15; }       // рывок к самому бегуну
            else { this.zTarget = 5.6 + Math.random() * 0.8; this.lungeT = 2.4 + Math.random() * 1.8; } // отступить и снова
          }
        } else {
          this.zTarget = -SIDE_AHEAD + Math.sin(time * 1.8) * 0.5; // висит впереди-сбоку, покачиваясь
        }
        this.zOff += (this.zTarget - this.zOff) * Math.min(1, dt * (this.zTarget < this.zOff ? 2.4 : 1.7));
      }
      r.position.set(this.x, 0.55 + Math.sin(time * 5.5) * 0.13, player.z - this.zOff);
      // на фланге разворачивается мордой к бегуну и кренится к трассе
      const ryGoal = side === 0 ? 0 : -side * Math.PI * 0.72;
      this.ry += (ryGoal - this.ry) * Math.min(1, dt * 2.5);
      r.rotation.y = this.ry + Math.sin(time * 3.2) * 0.07;
      const rzGoal = side === 0 ? 0 : -side * 0.16;
      this.rz += (rzGoal - this.rz) * Math.min(1, dt * 3);
      r.rotation.z = this.rz;
      // щит уже надет — охотник погибает сам
      if (this.autoDefeatT > 0) {
        this.autoDefeatT -= dt;
        if (this.autoDefeatT <= 0) { this.defeat(); return; }
      }
      // стрельба
      this.shootT -= dt;
      if (this.chargeT <= 0 && this.shootT <= 0 && this.autoDefeatT < 0) {
        // с фланга бьёт только прибыв на позицию (впереди-сбоку)
        const ready = this.spot === 'behind' || (this.zOff < -2 && Math.abs(this.zOff - this.zTarget) < 1.6);
        if (ready) {
          if (this.spot !== 'behind') {
            this._beginCharge(player);       // фланговый: сначала предупреждение
            this.shootT = 99;                // выстрел произойдёт по окончании заряда
          } else {
            this._fire(player, speed);
            this.shootT = 4.5 + Math.random() * 2.6;
          }
        } else this.shootT = 0.5;
      }
      // таймер настигающего рывка
      this.huntT -= dt;
      this.cb.onHuntProgress && this.cb.onHuntProgress(clamp(1 - this.huntT / HUNT_TIME, 0, 1));
      if (this.huntT <= 0) {
        this.state = 'catch';
        this.stateT = CATCH_TIME;
        this._cancelCharge();
        this.audio.huntStrike();
      }
      return;
    }

    if (this.state === 'catch') {
      // настигающий рывок: толкает героя на препятствие
      this.stateT -= dt;
      this.x += (player.x - this.x) * Math.min(1, dt * 8);
      this.zOff += (1.1 - this.zOff) * Math.min(1, dt * 7);
      r.position.set(this.x, 0.4, player.z - this.zOff);
      if (this.stateT <= 0) {
        this.cb.onCatch && this.cb.onCatch();
        this.fx.burst.spawn(r.position.clone().add(new THREE.Vector3(0, 1, 0)), 0x3c414a, 10, 1.1);
        this._leave(player, false);
      }
      return;
    }

    if (this.state === 'leave') {
      this.stateT -= dt;
      const k = clamp(this.stateT / LEAVE_TIME, 0, 1);
      r.position.y += dt * 7;
      r.position.z -= dt * 16;
      r.scale.setScalar(Math.max(0.01, k));
      r.rotation.y += dt * 5;
      r.rotation.z *= Math.max(0, 1 - dt * 4);
      if (this.stateT <= 0) {
        this.state = 'idle';
        r.visible = false;
        r.scale.setScalar(1);
        r.rotation.y = 0;
      }
    }
  }

  // Пламя сопел и пульс метки — вызывать каждый кадр
  animate(time) {
    if (!this.root.visible) return;
    const f = 0.6 + Math.abs(Math.sin(time * 21)) * 0.55;
    for (const j of this.jets) j.scale.set(1, f, 1);
    if (this._mm) this._mm.opacity = this.isActive() ? 0.65 + Math.abs(Math.sin(time * 6)) * 0.35 : 0;
  }

  resetForRun() {
    this.state = 'idle';
    this.root.visible = false;
    this.nextAtZ = 170 + Math.random() * 90;
    this.zOff = 5.6;
    this.zTarget = 5.6;
    this.spot = 'behind';
    this.spotT = 6;
    this.rz = 0;
    this.ry = 0;
    this.root.rotation.z = 0;
    this._cancelCharge();
    for (const b of this.bolts) this.scene.remove(b.m);
    this.bolts.length = 0;
    this.cb.onHuntEnd && this.cb.onHuntEnd();
    this.cb.onWarn && this.cb.onWarn(false);
  }
}
