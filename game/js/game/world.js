// Мир: чанки, локации, развилки, живая стройка на глазах у игрока
import * as THREE from '../lib/three.module.js';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';
import {
  COLORS, getMat, goldMat, ghostMat, glowMat, brickGeo, plateGeo, cylGeo, coneGeo, sphGeo, boxGeo, specsToMeshes,
} from './materials.js';
import {
  LANE_X, CHUNK_LEN, GEN_AHEAD, RECYCLE_BEHIND, BUILD_LEAD, mulberry32, clamp, lerp,
} from './config.js';
import { THEMES, THEME_ORDER } from './themes.js';
import { generateDecor, miniLandmark } from './decor.js';
import { OBSTACLE_MAKERS, planObstacles, makeCollectible, laneOf, updateWarnFx } from './objects.js';

// Табличка развилки: название маршрута на полотне цвета темы (до 2 строк,
// ширина по полосе — таблички соседних ворот не пересекаются)
const labelCache = new Map();
function themeLabelMat(text, accentHex) {
  const key = text + '_' + accentHex;
  if (labelCache.has(key)) return labelCache.get(key);
  const c = document.createElement('canvas'); c.width = 512; c.height = 200;
  const x = c.getContext('2d');
  x.fillStyle = '#' + accentHex.toString(16).padStart(6, '0');
  x.fillRect(0, 0, 512, 200);
  x.strokeStyle = '#ffffff'; x.lineWidth = 12; x.strokeRect(6, 6, 500, 188);
  // перенос на 2 строки (баланс по длине)
  const words = text.split(' ');
  let l1 = words[0] || '', l2 = '';
  if (words.length > 1) {
    let best = 1, bestDiff = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const d = Math.abs(a.length - b.length);
      if (d < bestDiff) { bestDiff = d; best = i; l1 = a; l2 = b; }
    }
  }
  const fit = (s) => {
    let size = 74;
    x.font = `bold ${size}px Arial, sans-serif`;
    while (x.measureText(s).width > 460 && size > 26) { size -= 4; x.font = `bold ${size}px Arial, sans-serif`; }
    return size;
  };
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (l2) {
    fit(l1); x.fillText(l1, 256, 70);
    fit(l2); x.fillText(l2, 256, 132);
  } else {
    fit(l1); x.fillText(l1, 256, 100);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t });
  labelCache.set(key, m);
  return m;
}

const ACCENT = {
  city: COLORS.red, machine: COLORS.yellow, factory: COLORS.teal, islands: COLORS.green,
  space: COLORS.purple, ocean: COLORS.azure, gears: COLORS.copper, junction: COLORS.gray,
};

export class World {
  constructor(engine, fx, cb) {
    this.engine = engine;
    this.scene = engine.scene;
    this.fx = fx;
    this.cb = cb;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.chunks = [];
    this.flyPool = new Map();
    this.activeFlights = 0;
    this.buildingChunks = 0;
    this.retrofitQueue = [];
    this.rethemeId = 'city';
    this.snapT = 0;
    this._buildEnv();
    this.reset(1);
  }

  // ---------- Окружение: небо, земля, звёзды, облака ----------
  _buildEnv() {
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { top: { value: new THREE.Color(0x4da6f0) }, bottom: { value: new THREE.Color(0xcfeaff) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 bottom; void main(){ float h = clamp(normalize(vP).y * 0.5 + 0.5, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }',
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.skyMat = skyMat;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(460, 24, 14), skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);

    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 900),
      new THREE.MeshBasicMaterial({ color: 0x8fc26a }));
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -18.6;
    this.scene.add(this.ground);

    // звёзды
    const starPos = [];
    for (let i = 0; i < 550; i++) {
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * Math.PI * 0.48 + 0.03;
      const r = 430;
      starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.1, sizeAttenuation: false, transparent: true, opacity: 0, fog: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.scene.add(this.stars);

    // облака
    this.cloudGroups = [];
    for (let g = 0; g < 2; g++) {
      const grp = new THREE.Group();
      const specs = [];
      for (let i = 0; i < 11; i++) {
        const cx = (Math.random() - 0.5) * 190;
        const cy = 12 + Math.random() * 26;
        const cz = Math.random() * 360 - 40;
        const n = 3 + Math.floor(Math.random() * 3);
        for (let j = 0; j < n; j++) {
          specs.push({
            g: boxGeo(3 + Math.random() * 4, 1.4, 2.4 + Math.random() * 3),
            c: 0xffffff,
            x: cx + (Math.random() - 0.5) * 5, y: cy + Math.random() * 1.2, z: cz + (Math.random() - 0.5) * 5,
          });
        }
      }
      const m = specsToMeshes(specs).mesh;
      m.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88, fog: false });
      grp.add(m);
      this.scene.add(grp);
      this.cloudGroups.push(grp);
    }

    // дальние декорации (фантастические города и острова на горизонте)
    this.scenery = [];
    for (let g = 0; g < 2; g++) {
      const grp = new THREE.Group();
      const scSpecs = [];
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (34 + Math.random() * 75);
        const h = 24 + Math.random() * 55;
        const w = 5 + Math.random() * 9;
        const c = [COLORS.azure, COLORS.red, COLORS.yellow, COLORS.green, COLORS.purple, COLORS.pink, COLORS.orange][i % 7];
        const z = i * 18 + Math.random() * 12;
        scSpecs.push({ g: boxGeo(w, h, w), c, x, y: -18 + h / 2, z });
        scSpecs.push({ g: boxGeo(w * 0.6, h * 0.4, w * 0.6), c, x, y: -18 + h + h * 0.2, z });
        scSpecs.push({ g: plateGeo(w + 1.6, w + 1.6, false), c: COLORS.white, x, y: -18 + h, z });
      }
      for (let i = 0; i < 7; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (55 + Math.random() * 70);
        const y = 16 + Math.random() * 26;
        const w = 7 + Math.random() * 8;
        const z = 30 + i * 66;
        scSpecs.push({ g: coneGeo(w, w * 1.6, 7), c: COLORS.brown, x, y: y - w * 0.8, z, ry: Math.PI });
        scSpecs.push({ g: plateGeo(w * 1.4, w * 1.4, false), c: COLORS.green, x, y, z });
        scSpecs.push({ g: coneGeo(w * 0.3, 3, 8), c: COLORS.lime, x, y: y + 0.2, z });
      }
      const scMesh = specsToMeshes(scSpecs).mesh;
      grp.add(scMesh);
      grp.userData.base = g * 460 - 160;
      grp.position.z = grp.userData.base;
      this.scene.add(grp);
      this.scenery.push(grp);
    }
  }

  _applyEnvInstant(env) {
    this.env = this._copyEnv(env);
    this.envFrom = this._copyEnv(env);
    this.envT = 1;
    this._blendEnv(1);
  }
  _copyEnv(e) {
    return {
      skyTop: new THREE.Color(e.skyTop), skyLow: new THREE.Color(e.skyLow), fog: new THREE.Color(e.fog),
      fogNear: e.fogNear, fogFar: e.fogFar, sun: new THREE.Color(e.sun), sunInt: e.sunInt,
      hemiSky: new THREE.Color(e.hemiSky), hemiGround: new THREE.Color(e.hemiGround), hemiInt: e.hemiInt,
      ground: new THREE.Color(e.ground), stars: e.stars, clouds: e.clouds,
    };
  }
  setTheme(id, instant) {
    if (!THEMES[id]) return;
    this.theme = id;
    const target = this._copyEnv(THEMES[id].env);
    if (instant || !this.env) { this._applyEnvInstant(THEMES[id].env); return; }
    this.envFrom = this._copyEnv(this._envState());
    this.envTo = target;
    this.envT = 0;
    this.cb.onThemeChange && this.cb.onThemeChange(THEMES[id].name, id);
  }
  _envState() {
    const e = this.env;
    return {
      skyTop: '#' + e.skyTop.getHexString(), skyLow: '#' + e.skyLow.getHexString(), fog: '#' + e.fog.getHexString(),
      fogNear: e.fogNear, fogFar: e.fogFar, sun: '#' + e.sun.getHexString(), sunInt: e.sunInt,
      hemiSky: '#' + e.hemiSky.getHexString(), hemiGround: '#' + e.hemiGround.getHexString(), hemiInt: e.hemiInt,
      ground: '#' + e.ground.getHexString(), stars: e.stars, clouds: e.clouds,
    };
  }
  _blendEnv(k) {
    const f = this.envFrom, t = this.envTo || this.envFrom, e = this.env;
    e.skyTop.lerpColors(f.skyTop, t.skyTop, k);
    e.skyLow.lerpColors(f.skyLow, t.skyLow, k);
    e.fog.lerpColors(f.fog, t.fog, k);
    e.sun.lerpColors(f.sun, t.sun, k);
    e.hemiSky.lerpColors(f.hemiSky, t.hemiSky, k);
    e.hemiGround.lerpColors(f.hemiGround, t.hemiGround, k);
    e.ground.lerpColors(f.ground, t.ground, k);
    e.fogNear = lerp(f.fogNear, t.fogNear, k);
    e.fogFar = lerp(f.fogFar, t.fogFar, k);
    e.sunInt = lerp(f.sunInt, t.sunInt, k);
    e.hemiInt = lerp(f.hemiInt, t.hemiInt, k);
    e.stars = lerp(f.stars, t.stars, k);
    e.clouds = lerp(f.clouds, t.clouds, k);
    // применение
    this.skyMat.uniforms.top.value.copy(e.skyTop);
    this.skyMat.uniforms.bottom.value.copy(e.skyLow);
    this.scene.fog.color.copy(e.fog);
    this.scene.fog.near = e.fogNear;
    this.scene.fog.far = e.fogFar;
    this.engine.sun.color.copy(e.sun);
    this.engine.sun.intensity = e.sunInt;
    this.engine.hemi.color.copy(e.hemiSky);
    this.engine.hemi.groundColor.copy(e.hemiGround);
    this.engine.hemi.intensity = e.hemiInt;
    this.ground.material.color.copy(e.ground);
    this.starMat.opacity = e.stars * 0.9;
    this.cloudGroups[0].visible = e.clouds > 0.3;
    this.cloudGroups[1].visible = e.clouds > 1.3;
  }

  // ---------- Сброс забега ----------
  reset(seed) {
    for (const c of this.chunks) this._disposeChunk(c);
    this.chunks.length = 0;
    for (const arr of this.flyPool.values()) for (const m of arr) m.visible = false;
    this.nextIndex = 0;
    this.seed = seed || 1;
    this.rng = mulberry32(seed * 7919 + 13);
    this.theme = 'city';
    this.pendingFork = null;
    this.nextForkIdx = 15 + Math.floor(this.rng() * 4);
    this.lastObsZ = 20;
    this.lastSlideGateZ = 40;   // ворота-подкат: гарантированный интервал ~200 м
    this.nextPowerupZ = 70;
    this.powerupType = 0;
    this.goldMode = false;
    this.goldUntilZ = -1;
    this.retrofitQueue.length = 0;
    this.forkCount = 0;
    this.buildingChunks = 0;
    this.activeFlights = 0;
    this._applyEnvInstant(THEMES.city.env);
    this.scenery[0].userData.base = -160;
    this.scenery[1].userData.base = 300;
    for (const g of this.scenery) g.position.z = g.userData.base;
    this.time = 0;
  }

  // ---------- Генерация чанка ----------
  _genChunk(index) {
    const L = CHUNK_LEN;
    const z0 = index * L;
    const isFork = index === this.nextForkIdx;
    const inJunction = this.pendingFork && index > this.pendingFork.index && index <= this.pendingFork.index + 16;
    const themeId = (isFork || inJunction) ? 'junction' : this.theme;
    const theme = THEMES[themeId];
    const rng = mulberry32(this.seed * 9176 + index * 7919);
    const density = this.engine.quality === 0 ? 0.7 : this.engine.quality === 1 ? 0.85 : 1;

    const chunk = {
      index, z0, z1: z0 + L, theme: themeId, group: new THREE.Group(),
      obstacles: [], items: [], anims: [], merged: [], ghost: null,
      build: null, built: false, retrofitted: !inJunction, cuts: [],
      isFork, forkDone: false,
    };
    chunk.group.position.z = z0;
    this.root.add(chunk.group);

    // --- препятствия (план до пола) ---
    const dist = z0;
    const tier = dist < 130 ? 0 : dist < 350 ? 1 : dist < 700 ? 2 : 3;
    const minGap = [9, 11, 14, 16][tier];
    let plan = [];
    // без препятствий: старт, ворота развилки и 2 чанка после них (передышка на выбор маршрута)
    const graceAfterFork = this.pendingFork &&
      (index === this.pendingFork.index + 1 || index === this.pendingFork.index + 2);
    if (isFork || index === 0 || graceAfterFork) plan = [];
    else {
      plan = planObstacles(rng, tier, theme.obstacles, z0, this.lastObsZ, minGap);
      for (const p of plan) {
        if (z0 + p.dz > this.lastObsZ) this.lastObsZ = z0 + p.dz;
        const maker = OBSTACLE_MAKERS[p.type];
        if (!maker) continue;
        const obs = maker(rng);
        obs.dz = p.dz;
        obs.worldZ = z0 + p.dz;
        obs.group.position.z = p.dz;
        chunk.group.add(obs.group);
        chunk.obstacles.push(obs);
        if (obs.type === 'gap' || obs.type === 'gapWide' || obs.type === 'platform' || obs.type === 'bridge') {
          chunk.cuts.push({ a: obs.worldZ - obs.zHalf, b: obs.worldZ + obs.zHalf, lanes: obs.lanes, obs });
        }
      }
      // Гарантия подката: ворота на все полосы не реже ~раза в 200 м
      const gatePlanned = plan.find(p => p.type === 'slideGate');
      if (gatePlanned) {
        this.lastSlideGateZ = z0 + gatePlanned.dz;
      } else if (!isFork && !inJunction && z0 - this.lastSlideGateZ > 200) {
        for (const dz of [7, 11.5, 4]) {
          const wz = z0 + dz;
          if (chunk.obstacles.some(o => Math.abs(o.worldZ - wz) < o.halfLen + 5.5)) continue;
          const obs = OBSTACLE_MAKERS.slideGate(rng);
          obs.dz = dz; obs.worldZ = wz; obs.group.position.z = dz;
          chunk.group.add(obs.group);
          chunk.obstacles.push(obs);
          if (wz > this.lastObsZ) this.lastObsZ = wz;
          this.lastSlideGateZ = wz;
          break;
        }
      }
    }

    // --- пол: 3 полосы, разрезы на пропастях ---
    const tSpecs = [];
    const floorC = theme.track.floor;
    for (let lane = 0; lane < 3; lane++) {
      const cutsHere = chunk.cuts.filter(c => c.lanes.includes(lane)).sort((a, b) => a.a - b.a);
      let cursor = 0;
      for (const c of cutsHere) {
        const a = clamp(c.a - z0, 0, L), b = clamp(c.b - z0, 0, L);
        if (a > cursor + 0.3) this._floorSeg(tSpecs, lane, cursor, a, floorC, theme);
        cursor = Math.max(cursor, b);
      }
      if (cursor < L - 0.3) this._floorSeg(tSpecs, lane, cursor, L, floorC, theme);
    }
    for (const s of [-4.15, 4.15]) tSpecs.push({ g: brickGeo(0.55, L, 0.6, false), c: getMat(COLORS[theme.track.edge]), x: s, y: -0.6, z: L / 2 });
    for (const cz of [4.5, 12.5]) {
      tSpecs.push({ g: boxGeo(1.7, 16, 1.7), c: COLORS.gray, x: 0, y: -18.5, z: cz });
      tSpecs.push({ g: plateGeo(3.4, 3.4, false), c: COLORS.light, x: 0, y: -18.7, z: cz });
    }
    tSpecs.push({ g: boxGeo(9.0, 1.6, L), c: COLORS.dark, x: 0, y: -1.3, z: L / 2 });
    const trackMeshes = specsToMeshes(tSpecs, { cast: false, receive: true });
    for (const m of trackMeshes.meshes) { m.receiveShadow = true; chunk.group.add(m); }

    // --- детали и бонусы ---
    this._addItems(chunk, rng, isFork);

    // --- декорации локации (у спавна — чистая зона для меню) ---
    this._applyDecor(chunk, themeId, rng, density, false, index === 0);

    // --- ворота развилки ---
    if (isFork) {
      const opts = this._nextOptions(rng);
      this._buildForkGates(chunk, rng, opts);
      this.pendingFork = { index, z: z0 + 9, options: opts };
      this.nextForkIdx = index + 24 + Math.floor(rng() * 8);
    }

    this.chunks.push(chunk);
    chunk.group.updateMatrixWorld(true);
    return chunk;
  }

  _floorSeg(specs, lane, a, b, color, theme) {
    const len = b - a;
    specs.push({ g: brickGeo(2.7, len, 0.5, false), c: color, x: LANE_X[lane], y: -0.5, z: (a + b) / 2 });
    if (len > 5) {
      specs.push({ g: plateGeo(2.7, 0.6, false), c: COLORS[theme.track.stripe], x: LANE_X[lane], y: 0.01, z: a + 1.2 });
      specs.push({ g: plateGeo(2.7, 0.6, false), c: COLORS[theme.track.stripe], x: LANE_X[lane], y: 0.01, z: b - 1.2 });
    }
  }

  _nextOptions(rng) {
    const cur = THEME_ORDER.indexOf(this.theme);
    const opts = [];
    for (let i = 1; i <= 6 && opts.length < 3; i++) {
      const t = THEME_ORDER[(cur + i) % THEME_ORDER.length];
      opts.push(t);
    }
    if (rng() < 0.5) opts.reverse();
    return opts;
  }

  _buildForkGates(chunk, rng, options) {
    const specs = [];
    const anims = [];
    const L = CHUNK_LEN;
    for (let i = 0; i < 3; i++) {
      const tid = options[i];
      const x = LANE_X[i];
      const c = ACCENT[tid];
      // широкая площадка
      specs.push({ g: plateGeo(2.7, 7, false), c: COLORS.light, x, y: 0.03, z: 8 });
      // ворота
      specs.push({ g: brickGeo(0.8, 0.8, 4.6, false), c, x: x - 1.15, y: 0, z: 8 });
      specs.push({ g: brickGeo(0.8, 0.8, 4.6, false), c, x: x + 1.15, y: 0, z: 8 });
      specs.push({ g: brickGeo(3.3, 0.9, 1.1, false), c, x, y: 4.6, z: 8 });
      specs.push({ g: brickGeo(3.7, 0.7, 0.5, false), c: COLORS.white, x, y: 5.7, z: 8 });
      // мини-ориентир темы за воротами
      const lm = miniLandmark(tid, THEMES[tid].palette, rng);
      for (const s of lm.specs) { s.x += x; s.z += 12.5; specs.push(s); }
      // маячок на воротах
      specs.push({ g: sphGeo(0.2, 8), c, y: 6.35, z: 8, m: glowMat(c, 2.4) });
      // табличка с названием маршрута над воротами (ширина полосы, не перекрывает соседей)
      const label = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.25), themeLabelMat(THEMES[tid].name, c));
      label.position.set(x, 7.25, 8);
      label.rotation.y = Math.PI;
      chunk.group.add(label);
      chunk.merged.push(label);
      // парящие маркеры над полосой
      for (let j = 0; j < 3; j++) {
        anims.push({
          mode: 'bob', x: x, y: 3.1 + j * 0.8, z: 4.5 + j * 3.2, speed: 1.6 + j * 0.4, amp: 0.2,
          specs: [{ g: brickGeo(0.9, 0.9, 1.08), c, x: 0, y: 0, z: 0 }],
        });
      }
    }
    const meshes = specsToMeshes(specs, { cast: true });
    for (const m of meshes.meshes) chunk.group.add(m);
    chunk.merged.push(...meshes.meshes);
    for (const a of anims) this._addAnim(chunk, a, true);
  }

  _addAnim(chunk, a, visibleNow) {
    const res = specsToMeshes(a.specs, { cast: true });
    const mesh = res.mesh;
    mesh.position.set(a.x, a.y, a.z);
    mesh.userData.anim = a;
    mesh.visible = !!visibleNow;
    chunk.group.add(mesh);
    chunk.anims.push(mesh);
    return mesh;
  }

  // Декорации: призрак (чертёж) + детали для стройки
  _applyDecor(chunk, themeId, rng, density, isRetrofit, menuZone) {
    // отменить незавершённую стройку
    if (chunk.build && chunk.build.flies) {
      for (const f of chunk.build.flies) this._releaseFly(f.mesh);
      this.activeFlights -= chunk.build.flies.length;
      chunk.build.flies = null;
      if (!chunk.build.revealed) this.buildingChunks--;
    }
    const decor = generateDecor(themeId, THEMES[themeId].palette, rng, density, menuZone);
    chunk.decor = decor;
    // анимированные пропсы
    chunk.anims.length = 0;
    for (const a of decor.anims) this._addAnim(chunk, a, false);
    // итоговые объединённые меши (скрыты до сборки)
    for (const m of chunk.merged) { chunk.group.remove(m); m.geometry.dispose(); }
    chunk.merged.length = 0;
    const res = specsToMeshes(decor.specs, { cast: this.engine.quality === 2 });
    for (const m of res.meshes) { m.visible = false; chunk.group.add(m); chunk.merged.push(m); }
    // призрачный чертёж
    if (chunk.ghost) { chunk.group.remove(chunk.ghost); chunk.ghost.geometry.dispose(); chunk.ghost = null; }
    if (decor.specs.length) {
      const geos = [];
      const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(),
        _p = new THREE.Vector3(), _s = new THREE.Vector3();
      for (const sp of decor.specs) {
        const g = sp.g.clone();
        _e.set(sp.rx || 0, sp.ry || 0, sp.rz || 0);
        _q.setFromEuler(_e);
        _p.set(sp.x || 0, sp.y || 0, sp.z || 0);
        if (sp.s !== undefined) _s.set(sp.s, sp.s, sp.s); else _s.set(sp.sx || 1, sp.sy || 1, sp.sz || 1);
        _m4.compose(_p, _q, _s);
        g.applyMatrix4(_m4);
        geos.push(g);
      }
      const merged = geos.length > 1 ? mergeGeos(geos) : geos[0];
      if (geos.length > 1) for (const g of geos) g.dispose();
      const ghost = new THREE.Mesh(merged, ghostMat);
      ghost.userData.ownGeo = true;
      chunk.group.add(ghost);
      chunk.ghost = ghost;
    }
    // запуск стройки
    chunk.build = {
      total: decor.specs.length, done: 0, flies: null, started: false, revealed: false,
      revealT: 0,
    };
    chunk.built = false;
    if (isRetrofit) chunk.retrofitted = true;
  }

  // ---------- Детали/бонусы чанка ----------
  _addItems(chunk, rng, isFork) {
    const L = CHUNK_LEN;
    const z0 = chunk.z0;
    if (chunk.index === 0) return; // стартовая площадка без деталей
    const blocked = chunk.obstacles.map(o => ({ a: o.worldZ - o.halfLen - 1.3, b: o.worldZ + o.halfLen + 1.3, lanes: o.lanes }));
    const patternRoll = rng();
    const laneMode = patternRoll < 0.4 ? 'line' : patternRoll < 0.75 ? 'zigzag' : 'wide';
    let fixedLane = RI(rng, 0, 2);
    let zig = RI(rng, 0, 2);
    let gold = (this.goldCount = (this.goldCount || 0) + 1) % 2 === 0;
    // умеренная плотность: деталь раз в ~2.3 м, не более 8 на чанк
    let spawned = 0;
    for (let z = 1.5; z < L - 0.5 && spawned < 8; z += 2.3) {
      const lane = laneMode === 'line' ? fixedLane : laneMode === 'zigzag' ? (zig = (zig + (z % 4.6 < 2.3 ? 1 : 0)) % 3) : RI(rng, 0, 2);
      const wz = z0 + z;
      // над пропастью — дуга деталей
      const cut = chunk.cuts.find(c => wz >= c.a && wz <= c.b && c.lanes.includes(lane));
      let y = 1.05;
      let inCut = false;
      if (cut) {
        inCut = true;
        const t = (wz - cut.a) / (cut.b - cut.a);
        y = 1.05 + Math.sin(t * Math.PI) * 2.3;
      }
      if (!inCut) {
        const b = blocked.find(bl => wz >= bl.a && wz <= bl.b && bl.lanes.includes(lane));
        if (b) continue;
        if (rng() < 0.2) continue; // не застилать дорогу сплошным ковром
      }
      let type = 'brick';
      const r = rng();
      if (this.goldMode && r < 0.45) type = 'gold';
      else if (gold && r < 0.18) { type = 'gold'; }
      else if (r < 0.06) type = 'gear';
      else if (r < 0.08) type = 'rare';
      gold = false;
      this._addItem(chunk, type, lane, z, y, rng);
      spawned++;
    }
    // бонус по расписанию
    if (!isFork && z0 + 8 >= this.nextPowerupZ && z0 + 8 < this.nextPowerupZ + CHUNK_LEN) {
      const types = ['magnet', 'turbo', 'shield', 'special'];
      const type = types[this.powerupType % 4];
      this.powerupType++;
      const lane = RI(rng, 0, 2);
      this._addItem(chunk, type, lane, 8, 1.1, rng);
      this.nextPowerupZ = z0 + 8 + 90 + rng() * 50;
    }
    // счастливый кубик — редкая приятная неожиданность (~раз в 120 м)
    if (!isFork && chunk.index > 2 && rng() < 0.13) {
      const lane = RI(rng, 0, 2);
      this._addItem(chunk, 'lucky', lane, 3 + rng() * (L - 6), 1.15, rng);
    }
    // аптечка: +1 жизнь (до максимума). Ставим её на свободное место —
    // не в кучу деталей и не в препятствие, чтобы крест-маяк читался издалека
    if (!isFork && chunk.index > 2 && rng() < 0.13) {
      for (let tries = 0; tries < 5; tries++) {
        const lane = RI(rng, 0, 2);
        const lz = 2.5 + rng() * (L - 5);
        const wz = z0 + lz;
        const busyObst = blocked.some(b => wz >= b.a - 1 && wz <= b.b + 1 && b.lanes.includes(lane));
        const busyItem = chunk.items.some(it => it.lane === lane && Math.abs(it.lz - lz) < 3.4);
        if (busyObst || busyItem) continue;
        this._addItem(chunk, 'medkit', lane, lz, 1.3, rng);
        break;
      }
    }
  }

  // Экстренный спавн предмета впереди бегуна (щит для спасения от ОХОТНИКА)
  spawnItemAhead(type, playerZ, distMin = 26, distMax = 42) {
    const z = playerZ + distMin + Math.random() * (distMax - distMin);
    for (const c of this.chunks) {
      if (z < c.z0 || z >= c.z1) continue;
      const free = [0, 1, 2].filter(L => !c.obstacles.some(o =>
        !o.broken && o.lanes.includes(L) && Math.abs(o.worldZ - z) < o.halfLen + 2.6));
      const lane = free.length ? free[Math.floor(Math.random() * free.length)] : 1;
      this._addItem(c, type, lane, z - c.z0, 1.1, Math.random);
      return true;
    }
    return false;
  }
  _addItem(chunk, type, lane, lz, y, rng) {
    const item = makeCollectible(type, rng);
    item.lane = lane;
    item.lz = lz;
    item.baseY = y;
    item.mesh.position.set(LANE_X[lane], y, lz);
    chunk.group.add(item.mesh);
    chunk.items.push(item);
  }

  // ---------- Система стройки ----------
  _obtainFly(spec) {
    let arr = this.flyPool.get(spec.g.uuid);
    if (!arr) { arr = []; this.flyPool.set(spec.g.uuid, arr); }
    let mesh = arr.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(spec.g, spec.m || getMat(spec.c));
      this.scene.add(mesh);
    }
    mesh.material = spec.m || getMat(spec.c);
    mesh.visible = true;
    return mesh;
  }
  _releaseFly(mesh) { mesh.visible = false; const arr = this.flyPool.get(mesh.geometry.uuid); if (arr) arr.push(mesh); }

  _startBuild(chunk, playerZ) {
    const b = chunk.build;
    b.started = true;
    this.buildingChunks++;
    const specs = chunk.decor.specs;
    const flies = [];
    let maxDelay = 0;
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const delay = (sp.y || 0) * 0.055 + Math.abs(sp.x || 0) * 0.02 + (i % 6) * 0.05;
      maxDelay = Math.max(maxDelay, delay);
      const mesh = this._obtainFly(sp);
      const target = new THREE.Vector3(sp.x || 0, sp.y || 0, sp.z || 0);
      chunk.group.localToWorld(target);
      const from = target.clone();
      const side = from.x >= 0 ? 1 : -1;
      from.x += side * (8 + Math.random() * 9);
      from.y += 4.5 + Math.random() * 7;
      from.z += (Math.random() - 0.5) * 5;
      flies.push({
        mesh, spec: sp, target,
        from, t: -delay, dur: 0.5 + Math.random() * 0.35,
        ry: (Math.random() - 0.5) * 7, rx: (Math.random() - 0.5) * 3, rz: (Math.random() - 0.5) * 3,
        s0: 0.4 + Math.random() * 0.5,
      });
    }
    b.dur = maxDelay + 0.9;
    b.flies = flies;
    this.activeFlights += flies.length;
    if (chunk.ghost) chunk.ghost.visible = true;
    for (const m of chunk.merged) m.visible = false;
    for (const m of chunk.anims) m.visible = false;
  }
  _finishBuildInstant(chunk) {
    const b = chunk.build;
    if (b.flies) {
      for (const f of b.flies) this._releaseFly(f.mesh);
      this.activeFlights -= b.flies.length;
      b.flies = null;
    }
    b.done = b.total;
    this._reveal(chunk);
  }
  _reveal(chunk) {
    const b = chunk.build;
    if (b.revealed) return;
    b.revealed = true;
    chunk.built = true;
    this.buildingChunks--;
    if (chunk.ghost) chunk.ghost.visible = false;
    for (const m of chunk.merged) { m.visible = true; m.revealPop = 0.001; }
    for (const m of chunk.anims) m.visible = true;
    this.cb.onReveal && this.cb.onReveal(chunk);
  }
  _updateBuild(chunk, dt, playerZ) {
    const b = chunk.build;
    if (!b.started) {
      if (chunk.z0 - playerZ < BUILD_LEAD && this.buildingChunks < 3) this._startBuild(chunk, playerZ);
      else return;
    }
    if (chunk.z0 - playerZ < 26) { this._finishBuildInstant(chunk); return; }
    if (b.flies) {
      for (const f of b.flies) {
        f.t += dt;
        const m = f.mesh;
        if (f.t < 0) { m.visible = false; continue; }
        const e = Math.min(1, f.t / f.dur);
        const k = 1 - Math.pow(1 - e, 3);
        m.position.lerpVectors(f.from, f.target, k);
        m.rotation.set(f.rx * (1 - k), f.ry * (1 - k), f.rz * (1 - k));
        const s = f.s0 + (1.06 - f.s0) * k + (e > 0.85 ? (e - 0.85) * 0.5 : 0);
        m.scale.setScalar(Math.min(1.12, s));
        if (e >= 1) {
          m.visible = false;
          this._releaseFly(m);
          b.done++;
          if (b.done % 4 === 0) {
            this.fx.puff.spawn(m.position, 0xffffff, 0.5, 0.35);
          }
          if (b.done % 3 === 0) this.cb.onSnap && this.cb.onSnap();
        }
      }
      if (b.done >= b.total) {
        this.activeFlights -= b.flies.length;
        b.flies = null;
        this._reveal(chunk);
      }
    }
    if (b.revealed && b.revealT < 1) {
      b.revealT += dt * 5;
      const s = Math.min(1, 0.82 + b.revealT * 0.18);
      for (const m of chunk.merged) { m.scale.setScalar(s); m.updateMatrix(); }
    }
  }

  // Ретрофит: перестройка зоны развилки под выбранный маршрут
  _processRetrofits(playerZ, dt) {
    let budget = 1;
    for (let i = this.retrofitQueue.length - 1; i >= 0 && budget > 0; i--) {
      const chunk = this.retrofitQueue[i];
      if (!chunk.group.parent) { this.retrofitQueue.splice(i, 1); continue; }
      if (playerZ > chunk.z0 - 120) {
        this.retrofitQueue.splice(i, 1);
        const rng = mulberry32(this.seed * 3313 + chunk.index * 7717);
        this._applyDecor(chunk, this.rethemeId, rng, this.engine.quality === 0 ? 0.7 : this.engine.quality === 1 ? 0.85 : 1, true);
        budget--;
      }
    }
  }

  // ---------- Обновление мира ----------
  // petPos — позиция питомца-спутника (собирает детали рядом с собой)
  update(dt, time, player, speed, magnetActive, allowCollect, petPos) {
    this.time = time;
    updateWarnFx(time);
    const pz = player.z;
    // генерация вперёд
    while (this.nextIndex * CHUNK_LEN < pz + GEN_AHEAD) this._genChunk(this.nextIndex++);
    // уборка позади
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      if (c.z1 < pz - RECYCLE_BEHIND) { this._disposeChunk(c); this.chunks.splice(i, 1); }
    }
    // развилка: выбор маршрута
    if (this.pendingFork && !this.pendingFork.done && pz > this.pendingFork.z) {
      this.pendingFork.done = true;
      const lane = laneOf(player.x);
      const chosen = this.pendingFork.options[clamp(lane, 0, 2)];
      this.rethemeId = chosen;
      this.setTheme(chosen, false);
      this.retrofitQueue = this.chunks.filter(c => c.theme === 'junction' && c.z0 > pz - 10 && !c.isFork);
      this.forkCount++;
      this.cb.onForkChoose && this.cb.onForkChoose(chosen);
    }
    this._processRetrofits(pz, dt);
    // стройка и анимации чанков
    for (const c of this.chunks) {
      if (!c.built || c.build) this._updateBuild(c, dt, pz);
      for (const m of c.anims) {
        const a = m.userData.anim;
        if (!a || !m.visible) continue;
        switch (a.mode) {
          case 'rotate': m.rotation[a.axis || 'y'] = time * a.speed + (a.phase || 0); break;
          case 'bob': m.position.y = a.y + Math.sin(time * a.speed + (a.phase || 0)) * (a.amp || 0.4); break;
          case 'sway': m.rotation.z = Math.sin(time * a.speed) * (a.amp || 0.3); break;
          case 'piston': m.position.y = a.y + (Math.sin(time * a.speed) * 0.5 + 0.5) * (a.amp || 1); break;
          case 'swim':
            m.position.x = a.x + Math.sin(time * a.speed) * a.amp * (a.dir || 1);
            m.rotation.y = Math.cos(time * a.speed) > 0 ? 0 : Math.PI;
            break;
        }
      }
      // препятствия
      for (const o of c.obstacles) {
        if (!o.broken && Math.abs(o.worldZ - pz) < 60) o.update(dt, time, player, speed);
        if (o.warnSprite && !o.broken) o.warnSprite.position.y = o.warnBaseY + Math.sin(time * 4.4 + o.worldZ * 0.7) * 0.15;
      }
      // детали
      for (const it of c.items) {
        if (it.taken) continue;
        const wx = it.mesh.position.x, wy = it.mesh.position.y, wz = c.z0 + it.lz;
        it.mesh.rotation.y += dt * (it.beamMats ? 1.4 : 2.6);
        it.mesh.position.y = it.baseY + Math.sin(time * 3 + it.phase) * 0.12;
        // маяк аптечки: пульсация столба света, кольца и знака «+»
        if (it.beamMats) {
          const k = 0.5 + Math.sin(time * 3.6 + it.phase) * 0.5;
          it.beamMats[0].opacity = 0.14 + k * 0.18;
          it.beamMats[1].opacity = 0.18 + k * 0.26;
          const rs = 1 + k * 0.4;
          it.ring.scale.set(rs, rs, 1);
          const ps = 0.85 + k * 0.22;
          it.plus.scale.set(ps, ps, 1);
        }
        const dx = player.x - wx, dy = (player.y + 0.85) - wy, dz2 = pz - wz;
        const d2 = dx * dx + dz2 * dz2;
        if (allowCollect === false) continue;
        if (magnetActive && d2 < 60 && Math.abs(dy) < 4.5) {
          const d = Math.sqrt(d2 + dy * dy) || 1;
          const pull = (16 / d) * dt;
          it.mesh.position.x += dx * pull;
          it.mesh.position.y += dy * pull;
          it.mesh.position.z += dz2 * pull;
          it.lz = it.mesh.position.z;
          it.baseY = it.mesh.position.y;
        }
        const cr = it.r + (magnetActive ? 0.25 : 0);
        if (d2 < cr * cr && Math.abs(dy) < 1.7) {
          it.taken = true;
          c.group.remove(it.mesh);
          this.cb.onCollect && this.cb.onCollect(it);
          continue;
        }
        // питомец подбирает то, что проплыло мимо бегуна
        if (petPos) {
          const px = petPos.x - wx, py = petPos.y - wy, pz = petPos.z - wz;
          if (px * px + pz * pz < 1.9 && Math.abs(py) < 1.9) {
            it.taken = true;
            it.viaPet = true;
            c.group.remove(it.mesh);
            this.cb.onCollect && this.cb.onCollect(it);
          }
        }
      }
    }
    // окружение
    if (this.envT < 1) {
      this.envT = Math.min(1, this.envT + dt / 2.6);
      this._blendEnv(this.envT < 1 ? (this.envT * this.envT * (3 - 2 * this.envT)) : 1);
    }
    // небо/земля/декорации следуют за игроком
    this.sky.position.set(this.engine.camera.position.x, this.engine.camera.position.y, this.engine.camera.position.z);
    this.stars.position.copy(this.sky.position);
    this.ground.position.x = player.x;
    this.ground.position.z = pz + 100;
    for (const g of this.scenery) {
      if (pz - g.userData.base > 520) { g.userData.base += 920; g.position.z = g.userData.base; }
    }
    for (let g = 0; g < this.cloudGroups.length; g++) {
      const grp = this.cloudGroups[g];
      if (pz - grp.position.z > 320) grp.position.z += 640;
    }
  }

  // Пол/опоры под игроком
  supportAt(x, z) {
    let support = -Infinity;
    for (const c of this.chunks) {
      if (z < c.z0 || z > c.z1) continue;
      let gap = false;
      for (const o of c.obstacles) {
        if (o.broken) continue;
        if (o.inGap && o.inGap(x, z)) gap = true;
        const s = o.supportAt(x, z);
        if (s > support) support = s;
      }
      if (gap) return support;
      return Math.max(0, support);
    }
    return 0;
  }
  forEachObstacle(z, fn) {
    for (const c of this.chunks) {
      if (z + 2 < c.z0 || z - 2 > c.z1) continue;
      for (const o of c.obstacles) if (!o.broken) fn(o);
    }
  }
  // Золотой режим: наводим мосты через пропасти
  activateGoldMode(playerZ) {
    this.goldMode = true;
    for (const c of this.chunks) {
      for (const o of c.obstacles) {
        if ((o.type === 'gap' || o.type === 'gapWide') && o.worldZ > playerZ + 2 && !o.broken && !o._bridged) {
          o._bridged = true;
          const len = o.zHalf * 2;
          const bridge = specsToMeshes([
            { g: brickGeo(8.6, len, 0.5, false), c: COLORS.gold, x: 0, y: -0.5, z: o.worldZ - o.zHalf + len / 2, m: goldMat() },
            { g: brickGeo(0.4, len, 0.9, false), c: COLORS.gold, x: -4.1, y: -0.5, z: o.worldZ - o.zHalf + len / 2, m: goldMat() },
            { g: brickGeo(0.4, len, 0.9, false), c: COLORS.gold, x: 4.1, y: -0.5, z: o.worldZ - o.zHalf + len / 2, m: goldMat() },
          ]).mesh;
          this.root.add(bridge);
          o.goldBridge = bridge;
          o.group.visible = false;
          o.broken = true;
        }
      }
    }
  }
  deactivateGoldMode() {
    this.goldMode = false;
  }
  _disposeChunk(c) {
    if (c.build && c.build.flies) {
      for (const f of c.build.flies) this._releaseFly(f.mesh);
      this.activeFlights -= c.build.flies.length;
      if (!c.build.revealed) this.buildingChunks--;
    }
    for (const o of c.obstacles) {
      if (o.goldBridge) {
        this.root.remove(o.goldBridge);
        o.goldBridge.geometry.dispose();
        o.goldBridge = null;
      }
    }
    c.group.traverse(o => {
      if (o.isMesh && o.userData.ownGeo && o.geometry) o.geometry.dispose();
    });
    for (const m of c.merged) if (m.geometry) m.geometry.dispose();
    if (c.ghost && c.ghost.geometry) c.ghost.geometry.dispose();
    this.root.remove(c.group);
  }
}

// локальный merge для призрака
function mergeGeos(geos) {
  const g = mergeGeometries(geos, false);
  return g;
}
function RI(rng, a, b) { return Math.floor(a + rng() * (b - a + 1)); }
