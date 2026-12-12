// Рекорды, прогресс (уровни/бейджи/топ-5) и настройки в localStorage
import { newBadges } from './progress.js';

const KEY = 'vedo_world_save_v1';
const def = {
  bestScore: 0, bestDist: 0, totalParts: 0, runs: 0,
  charId: 'builder', sfx: true, music: true, seenHint: false,
  level: 1, xp: 0, badges: [], top: [], smashed: 0, themesSeen: [], luckyOpened: 0,
  medkits: 0, hunterWins: 0,
  // экономика: «детали» как валюта, открытые скины и выбранный скин
  coins: 0, owned: [], skin: 'builder',
  // ежедневные испытания: { date:'YYYY-MM-DD', items:[...], done:[] }
  daily: null, dailyDoneDays: 0,
};
let data = null;
function load() {
  if (data) return data;
  try { data = Object.assign({}, def, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { data = Object.assign({}, def); }
  return data;
}
export const store = {
  get: () => load(),
  save() { try { localStorage.setItem(KEY, JSON.stringify(load())); } catch (e) {} },
  addRun(score, dist, parts, smashed) {
    const d = load();
    d.runs++; d.totalParts += parts;
    d.smashed += smashed || 0;
    const rec = score > d.bestScore;
    if (rec) d.bestScore = Math.floor(score);
    if (dist > d.bestDist) d.bestDist = Math.floor(dist);
    // топ-5 забегов (как таблица лидеров)
    const entry = { s: Math.floor(score), d: Math.floor(dist), p: parts };
    d.top.push(entry);
    d.top.sort((a, b) => b.s - a.s);
    d.top = d.top.slice(0, 5);
    const rank = d.top.indexOf(entry);
    this.save();
    return { rec, bestScore: d.bestScore, bestDist: d.bestDist, rank };
  },
  // Начисление опыта: возвращает { level, xp, gained }
  applyXp(gain) {
    const d = load();
    d.xp += Math.max(0, Math.floor(gain));
    let gained = 0;
    while (d.xp >= 150 + (d.level - 1) * 75) {
      d.xp -= 150 + (d.level - 1) * 75;
      d.level++; gained++;
      if (gained > 50) break; // защита от бесконечного цикла
    }
    this.save();
    return { level: d.level, xp: d.xp, gained };
  },
  // Проверка бейджей по событиям; возвращает список НОВЫХ (объекты)
  checkBadges(ev) {
    const d = load();
    const fresh = newBadges(d, ev);
    if (fresh.length) { d.badges.push(...fresh.map(b => b.id)); this.save(); }
    return fresh;
  },
  markTheme(id) {
    const d = load();
    if (!d.themesSeen.includes(id)) { d.themesSeen.push(id); this.save(); }
  },
  addLucky() { const d = load(); d.luckyOpened++; this.save(); },
  addStat(key, n) { const d = load(); d[key] = (d[key] || 0) + (n || 1); this.save(); },
  isRecord(score) { return score > load().bestScore; },
  setChar(id) { load().charId = id; this.save(); },
  setSfx(v) { load().sfx = v; this.save(); },
  setMusic(v) { load().music = v; this.save(); },
  setHint() { load().seenHint = true; this.save(); },

  // ---------- экономика скинов ----------
  addCoins(n) { const d = load(); d.coins = Math.max(0, (d.coins || 0) + Math.floor(n || 0)); this.save(); return d.coins; },
  spendCoins(n) {
    const d = load();
    n = Math.floor(n || 0);
    if ((d.coins || 0) < n) return false;
    d.coins -= n; this.save(); return true;
  },
  ownSkin(id) {
    const d = load();
    d.owned = d.owned || [];
    if (!d.owned.includes(id)) { d.owned.push(id); this.save(); }
  },
  owns(id) { const d = load(); return !!d && ((d.owned || []).includes(id)); },
  setSkin(id) { const d = load(); d.skin = id; d.charId = id; this.save(); },
  getSkin() { return load().skin || load().charId || 'builder'; },

  // ---------- ежедневные испытания ----------
  getDaily() { return load().daily; },
  setDaily(obj) { const d = load(); d.daily = obj; this.save(); },
  bumpDailyDays() { const d = load(); d.dailyDoneDays = (d.dailyDoneDays || 0) + 1; this.save(); },
};
