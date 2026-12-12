// Интерфейс: HUD, меню, пауза, экран проигрыша, всплывающие подсказки,
// прогресс уровня, задания забега, бейджи и топ-5
import { CHARACTERS } from './player.js';
import { SKINS } from './skins.js';
import { store } from './storage.js';
import { xpNeed, PET_LEVEL, BADGES } from './progress.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.el = {
      hud: $('hud'), score: $('hud-score'), dist: $('hud-dist'), parts: $('hud-parts'), best: $('hud-best'),
      menu: $('menu'), menuBest: $('menu-best'), charName: $('char-name'), charDots: $('char-dots'),
      pause: $('pause'), gameover: $('gameover'),
      goScore: $('go-score'), goDist: $('go-dist'), goParts: $('go-parts'), goBest: $('go-best'),
      goRecord: $('go-record'), banner: $('theme-banner'), powerups: $('powerups'), combo: $('combo-layer'),
      btnMusic: $('btn-music'), btnSfx: $('btn-sfx'),
      hintTouch: $('hint-touch'), hintDesktop: $('hint-desktop'),
      // жизни, охотник, сенсорные кнопки
      hearts: $('hearts'), huntHud: $('hunt-hud'), huntFill: $('hunt-fill'),
      huntAlert: $('hunt-alert'), touchUi: $('touch-ui'), goReason: $('go-reason'),
      btnFullscreen: $('btn-fullscreen'),
      sideWarn: $('side-warn'), swArrow: $('sw-arrow'), swText: $('sw-text'),
      // новшества
      lvlNum: $('lvl-num'), lvlBar: $('lvl-bar'), lvlXp: $('lvl-xp'),
      perkBadges: $('perk-badges'), perkPet: $('perk-pet'),
      missions: $('missions'), msToggle: $('ms-toggle'),
      badgePop: $('badge-pop'), bpName: $('bp-name'), bpDesc: $('bp-desc'),
      goXp: $('go-xp'), goXpBar: $('go-xpbar'), goLvl: $('go-lvl'),
      goLevelup: $('go-levelup'), goTop: $('go-top'), goTopList: $('go-top-list'),
      // полировка v2: комбо-чип и заставка
      chipCombo: $('chip-combo'), hudCombo: $('hud-combo'), boot: $('boot'),
    };
    this.pwEls = {};
    this.msRows = [];
    this.charIndex = 0;
    this._buildDots();
    this._detectTouch();
    this._heartsBuilt = 0;
    // сворачивание заданий на телефоне: тап по чипу разворачивает на 6 сек
    this.el.msToggle.addEventListener('click', () => {
      this._expandMissions(false);
    });
  }

  _detectTouch() {
    this.isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    const compact = window.innerWidth < 900;
    if (this.isTouch && compact) {
      this.el.hintDesktop.classList.add('hidden');
      this.el.hintTouch.classList.remove('hidden');
    }
  }

  // ---------- Жизни (сердечки) ----------
  setLives(n, max) {
    const el = this.el.hearts;
    if (this._heartsBuilt !== max) {
      el.innerHTML = '';
      for (let i = 0; i < max; i++) {
        const s = document.createElement('span');
        s.className = 'hh';
        s.textContent = '♥';
        el.appendChild(s);
      }
      this._heartsBuilt = max;
    }
    [...el.children].forEach((h, i) => {
      const was = h.classList.contains('off');
      h.classList.toggle('off', i >= n);
      if (was && i < n) { // новая жизнь — подпрыгнула
        h.classList.remove('pop'); void h.offsetWidth; h.classList.add('pop');
      }
    });
  }

  // ---------- Индикация ОХОТНИКА ----------
  setHunt(frac) {
    this.el.huntHud.classList.remove('hidden');
    this.el.huntFill.style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
  }
  hideHunt() { this.el.huntHud.classList.add('hidden'); }
  huntAlert(on) {
    const el = this.el.huntAlert;
    if (on) {
      el.classList.remove('hidden');
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      clearTimeout(this._haT);
      this._haT = setTimeout(() => el.classList.add('hidden'), 3600);
    } else {
      clearTimeout(this._haT);
      el.classList.add('hidden');
    }
  }

  // ---------- Предупреждение о фланговом выстреле ----------
  // side: 'left'/'right' — с какого края экрана стреляет охотник; null — скрыть.
  // Баннер мигает у соответствующего края и показывает, КУДА уворачиваться.
  sideWarn(side) {
    const el = this.el.sideWarn;
    if (!el) return;
    if (!side) { clearTimeout(this._swT); el.classList.add('hidden'); return; }
    const left = side === 'left';
    this.el.swArrow.textContent = left ? '▶' : '◀';
    this.el.swText.textContent = left
      ? 'СТРЕЛЯЕТ СЛЕВА — УВОРАЧИВАЙСЯ ВПРАВО!'
      : 'СТРЕЛЯЕТ СПРАВА — УВОРАЧИВАЙСЯ ВЛЕВО!';
    el.classList.toggle('sw-left', left);
    el.classList.toggle('sw-right', !left);
    el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    clearTimeout(this._swT);
    this._swT = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  // ---------- Экранные кнопки управления ----------
  setTouchControls(on) {
    if (on && !this.isTouch) return;
    this.el.touchUi.classList.toggle('hidden', !on);
  }
  _buildDots() {
    this.el.charDots.innerHTML = '';
    this._available().forEach(() => {
      const d = document.createElement('i');
      this.el.charDots.appendChild(d);
    });
  }

  /* Доступные скины: бесплатные + купленные в магазине */
  _available() {
    return SKINS.filter(s => s.price === 0 || store.owns(s.id));
  }

  setCharIndex(i) {
    const list = this._available();
    if (!list.length) return 'builder';
    this.charIndex = ((i % list.length) + list.length) % list.length;
    const ch = list[this.charIndex];
    this.el.charName.textContent = ch.name;
    if (this.el.charDots.children.length !== list.length) this._buildDots();
    [...this.el.charDots.children].forEach((d, j) => d.classList.toggle('on', j === this.charIndex));
    return ch.id;
  }
  /* Поставить курсор выбора на конкретный скин (например, только что купленный) */
  syncCharIndex(id) {
    const list = this._available();
    const i = list.findIndex(s => s.id === id);
    return this.setCharIndex(i < 0 ? 0 : i);
  }
  currentCharId() { return this._available()[this.charIndex] ? this._available()[this.charIndex].id : 'builder'; }

  /* Баланс деталей в меню */
  updateCoins() {
    const el = document.getElementById('menu-coins');
    if (el) el.textContent = store.get().coins || 0;
  }

  /* Плашка «ЗАДАНИЯ ДНЯ: n/3» в меню */
  setDailyBadge(done, total) {
    const el = document.getElementById('daily-badge');
    if (el) el.textContent = done + '/' + total;
    const btn = document.getElementById('btn-daily');
    if (btn) btn.classList.toggle('daily-done', done >= total && total > 0);
  }

  /* Список ежедневных заданий в панели */
  renderDaily(state, resetIn) {
    const list = document.getElementById('daily-list');
    const rEl = document.getElementById('daily-reset');
    if (rEl) rEl.textContent = resetIn;
    if (!list) return;
    list.innerHTML = '';
    for (const it of state.items) {
      const row = document.createElement('div');
      row.className = 'dl-row' + (it.done ? ' done' : '');
      const pct = Math.min(100, (it.prog / it.target) * 100);
      row.innerHTML =
        '<div class="dl-top"><span class="dl-text">' + it.text + '</span>' +
        '<span class="dl-n">' + it.prog + '/' + it.target + '</span></div>' +
        '<div class="dl-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="dl-reward">награда: <b>' + it.reward + '</b> 🪙 + 40 XP' + (it.done ? ' · ВЫПОЛНЕНО' : '') + '</div>';
      list.appendChild(row);
    }
  }

  // ---------- Прогресс уровня и перки (меню) ----------
  renderProgress(d) {
    const need = xpNeed(d.level);
    this.el.lvlNum.textContent = 'УР. ' + d.level;
    this.el.lvlBar.style.width = Math.min(100, (d.xp / need) * 100) + '%';
    this.el.lvlXp.textContent = d.xp + '/' + need + ' XP';
    this.el.perkBadges.textContent = '★ Бейджи: ' + d.badges.length + '/' + BADGES.length;
    const petOn = d.level >= PET_LEVEL;
    this.el.perkPet.textContent = petOn ? 'Питомец: с тобой!' : 'Питомец: с ' + PET_LEVEL + '-го уровня';
    this.el.perkPet.classList.toggle('on2', petOn);
  }

  // ---------- Задания забега ----------
  // На телефонах панель заданий большая и накрывает поле — поэтому она
  // компактнее и через 7 секунд сама сворачивается в маленький чип.
  setMissions(list) {
    this.el.missions.innerHTML = '';
    this.msRows = [];
    for (const m of list) {
      const row = document.createElement('div');
      row.className = 'ms';
      row.innerHTML = `<span class="ms-t">${m.text}</span><div class="ms-bar"><i></i></div><span class="ms-n">0/${m.target}</span>`;
      this.el.missions.appendChild(row);
      this.msRows.push({ row, bar: row.querySelector('.ms-bar i'), n: row.querySelector('.ms-n') });
    }
    clearTimeout(this._msT); clearTimeout(this._msRe);
    this._msCompact = this.isTouch || window.innerWidth < 620;
    if (this._msCompact) {
      this._expandMissions(true);
      this._msT = setTimeout(() => this._collapseMissions(), 7000);
    } else {
      this._expandMissions(true);
    }
  }
  _expandMissions(sticky) {
    this.el.missions.classList.remove('hidden');
    this.el.msToggle.classList.add('hidden');
    clearTimeout(this._msRe);
    if (!sticky && this._msCompact) {
      this._msRe = setTimeout(() => this._collapseMissions(), 6000);
    }
  }
  _collapseMissions() {
    this.el.missions.classList.add('hidden');
    this._msLabel();
    this.el.msToggle.classList.remove('hidden');
  }
  _msLabel() {
    const done = this.msRows.filter(r => r.row.classList.contains('done')).length;
    this.el.msToggle.textContent = `ЗАДАНИЯ ${done}/${this.msRows.length}`;
  }
  updateMissions(list) {
    list.forEach((m, i) => {
      const r = this.msRows[i];
      if (!r) return;
      r.bar.style.width = Math.min(100, (m.prog / m.target) * 100) + '%';
      r.n.textContent = m.prog + '/' + m.target;
      r.row.classList.toggle('done', m.done);
    });
    if (this._msCompact && this.el.msToggle && !this.el.msToggle.classList.contains('hidden')) {
      this._msLabel();
      this.el.msToggle.classList.remove('bump'); void this.el.msToggle.offsetWidth;
      this.el.msToggle.classList.add('bump');
    }
  }

  // ---------- Попап бейджа ----------
  badgePop(badge) {
    this.el.bpName.textContent = badge.name;
    this.el.bpDesc.textContent = badge.desc;
    const el = this.el.badgePop;
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(this._bpT);
    this._bpT = setTimeout(() => el.classList.add('hidden'), 3150);
  }

  // ---------- Экраны ----------
  showMenu(data) {
    this.el.menu.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    this.el.pause.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.menuBest.textContent = `Рекорд: ${data.bestScore} · Деталей собрано: ${data.totalParts} · Забегов: ${data.runs}`;
    this.renderProgress(data);
    this.clearPowerups();
    this.el.combo.innerHTML = '';
    this.hideHunt(); this.huntAlert(false);
    this.setTouchControls(false);
  }
  showHud(bestScore) {
    this.el.menu.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.pause.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.best.textContent = bestScore;
    this.clearPowerups();
    this.el.combo.innerHTML = '';
    this.hideHunt(); this.huntAlert(false);
    this.setTouchControls(true);
  }
  showPause() { this.el.pause.classList.remove('hidden'); this.setTouchControls(false); }
  hidePause() { this.el.pause.classList.add('hidden'); this.setTouchControls(true); }
  showGameOver(res) {
    this.el.hud.classList.add('hidden');
    this.el.gameover.classList.remove('hidden');
    this.setTouchControls(false);
    this.el.goScore.textContent = res.score;
    this.el.goDist.textContent = res.dist + ' м';
    this.el.goParts.textContent = res.parts;
    this.el.goBest.textContent = `Рекорд: ${res.bestScore} · Дистанция: ${res.bestDist} м`;
    this.el.goRecord.classList.toggle('hidden', !res.isRecord);
    /* добытые за забег детали (валюта) + задания дня */
    const gc = document.getElementById('go-coins');
    if (gc) {
      gc.classList.toggle('hidden', !(res.coins || res.daily));
      if (res.coins) gc.innerHTML = 'Добыто деталей: <b>' + res.coins + '</b> 🪙' + (res.daily && res.daily.claimed ? ' · Задания дня +' + res.daily.coins + ' 🪙' : '');
    }
    // причина поражения
    const REASONS = {
      crash: 'Жизни кончились: препятствия победили',
      fall: 'Жизни кончились: падение с трассы',
      shot: 'ОХОТНИК ПОПАЛ В ТЕБЯ ИЗ ОРУЖИЯ — все жизни сгорели!',
      push: 'ОХОТНИК ТОЛКНУЛ ТЕБЯ НА ПРЕПЯТСТВИЕ',
    };
    if (res.reason && REASONS[res.reason]) {
      this.el.goReason.textContent = REASONS[res.reason];
      this.el.goReason.classList.remove('hidden');
    } else this.el.goReason.classList.add('hidden');
    // опыт и уровень
    this.el.goXp.textContent = '+' + res.xp + ' ОПЫТА';
    this.el.goXpBar.style.width = Math.min(100, res.xpFrac * 100) + '%';
    this.el.goLvl.textContent = 'УР. ' + res.level + ' · ' + res.xpNow + '/' + res.xpNext;
    this.el.goLevelup.classList.toggle('hidden', !(res.levelUp > 0));
    if (res.levelUp > 0) this.el.goLevelup.textContent = 'НОВЫЙ УРОВЕНЬ: ' + res.level + '!';
    // топ-5 забегов
    if (res.top && res.top.length) {
      this.el.goTop.classList.remove('hidden');
      this.el.goTopList.innerHTML = res.top.map((t, i) =>
        `<div class="gt-row${i === res.rank ? ' cur' : ''}"><span>${i + 1}.</span><span>${t.s}</span><span>${t.d} м</span></div>`
      ).join('');
    } else {
      this.el.goTop.classList.add('hidden');
    }
  }

  // ---------- HUD ----------
  updateHud(dist, parts, score) {
    this.el.dist.textContent = Math.floor(dist) + ' м';
    this.el.parts.textContent = parts;
    this.el.score.textContent = score;
  }
  setBest(best) { this.el.best.textContent = best; }

  /* Комбо-множитель: чип появляется с серии от 5, «горит» от ×2 */
  setCombo(n, mult) {
    const chip = this.el.chipCombo;
    if (!chip) return;
    const show = n >= 5;
    chip.classList.toggle('hidden', !show);
    if (!show) return;
    const lbl = '×' + (Math.round(mult * 10) / 10);
    if (this.el.hudCombo.textContent !== lbl) {
      this.el.hudCombo.textContent = lbl;
      chip.classList.remove('bump'); void chip.offsetWidth;
      chip.classList.add('bump');
    }
    chip.classList.toggle('hot', mult >= 2);
  }
  /* Короткая вспышка на чипе очков — заметно, когда прилетает крупная награда */
  flashScore() {
    const el = this.el.score && this.el.score.parentElement;
    if (!el) return;
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }
  /* Снять заставку загрузки (после первого кадра) */
  hideBoot() {
    const b = this.el.boot;
    if (!b) return;
    b.classList.add('done');
    setTimeout(() => { if (b.parentNode) b.parentNode.removeChild(b); }, 600);
  }

  toast(text) {
    const b = this.el.banner;
    b.textContent = text;
    b.classList.remove('hidden');
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = '';
    clearTimeout(this._bannerT);
    this._bannerT = setTimeout(() => b.classList.add('hidden'), 2700);
  }
  pop(text, cls) {
    const p = document.createElement('div');
    p.className = 'pop' + (cls ? ' ' + cls : '');
    p.textContent = text;
    this.el.combo.appendChild(p);
    setTimeout(() => p.remove(), 950);
    while (this.el.combo.children.length > 6) this.el.combo.firstChild.remove();
  }

  // Причина: классы «danger» — красные попапы урона
  // (используется для «−1 ЖИЗНЬ», выстрелов охотника и т.п.)

  // Индикаторы бонусов
  setPowerup(type, label, frac) {
    let el = this.pwEls[type];
    if (!el) {
      el = document.createElement('div');
      el.className = 'pw pw-' + type;
      el.innerHTML = `<span>${label}</span><div class="bar"><i></i></div>`;
      this.el.powerups.appendChild(el);
      this.pwEls[type] = el;
    }
    el.querySelector('.bar i').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%';
    el.style.display = 'flex';
  }
  hidePowerup(type) {
    const el = this.pwEls[type];
    if (el) el.style.display = 'none';
  }
  clearPowerups() {
    for (const k of Object.keys(this.pwEls)) this.hidePowerup(k);
  }

  // Кнопки звука
  refreshSoundButtons(sfx, music) {
    this.el.btnSfx.textContent = 'Звук: ' + (sfx ? 'вкл' : 'выкл');
    this.el.btnSfx.classList.toggle('off', !sfx);
    this.el.btnMusic.textContent = '♪ Музыка: ' + (music ? 'вкл' : 'выкл');
    this.el.btnMusic.classList.toggle('off', !music);
  }
}
