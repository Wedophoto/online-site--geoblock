// Интерфейс: HUD, меню, пауза, экран проигрыша, всплывающие подсказки
import { CHARACTERS } from './player.js';
import { store } from './storage.js';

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
    };
    this.pwEls = {};
    this.charIndex = 0;
    this._buildDots();
    this._detectTouch();
  }

  _detectTouch() {
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (isTouch && window.innerWidth < 900) {
      this.el.hintDesktop.classList.add('hidden');
      this.el.hintTouch.classList.remove('hidden');
    }
  }
  _buildDots() {
    this.el.charDots.innerHTML = '';
    CHARACTERS.forEach(() => {
      const d = document.createElement('i');
      this.el.charDots.appendChild(d);
    });
  }

  setCharIndex(i) {
    this.charIndex = (i + CHARACTERS.length) % CHARACTERS.length;
    const ch = CHARACTERS[this.charIndex];
    this.el.charName.textContent = ch.name;
    [...this.el.charDots.children].forEach((d, j) => d.classList.toggle('on', j === this.charIndex));
    return ch.id;
  }
  currentCharId() { return CHARACTERS[this.charIndex].id; }

  // ---------- Экраны ----------
  showMenu(data) {
    this.el.menu.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    this.el.pause.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.menuBest.textContent = `Рекорд: ${data.bestScore} · Деталей собрано: ${data.totalParts} · Забегов: ${data.runs}`;
    this.clearPowerups();
    this.el.combo.innerHTML = '';
  }
  showHud(bestScore) {
    this.el.menu.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
    this.el.pause.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.el.best.textContent = bestScore;
    this.clearPowerups();
    this.el.combo.innerHTML = '';
  }
  showPause() { this.el.pause.classList.remove('hidden'); }
  hidePause() { this.el.pause.classList.add('hidden'); }
  showGameOver(res) {
    this.el.gameover.classList.remove('hidden');
    this.el.goScore.textContent = res.score;
    this.el.goDist.textContent = res.dist + ' м';
    this.el.goParts.textContent = res.parts;
    this.el.goBest.textContent = `Рекорд: ${res.bestScore} · Дистанция: ${res.bestDist} м`;
    this.el.goRecord.classList.toggle('hidden', !res.isRecord);
  }

  // ---------- HUD ----------
  updateHud(dist, parts, score) {
    this.el.dist.textContent = Math.floor(dist) + ' м';
    this.el.parts.textContent = parts;
    this.el.score.textContent = score;
  }
  setBest(best) { this.el.best.textContent = best; }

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
