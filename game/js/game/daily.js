// Ежедневные испытания: 3 задания на день, прогресс копится между забегами,
// награда — детали (валюта магазина) и опыт. Сброс в полночь по местному времени.
import { store } from './storage.js';

// Шаблоны: track — что считаем, tiers — цели по возрастанию
const POOL = [
  { id: 'parts',   track: 'parts',  text: 'Собери {n} деталей',            tiers: [40, 70, 100],  reward: 140 },
  { id: 'dist',    track: 'dist',   text: 'Пробеги {n} метров',            tiers: [900, 1600, 2400], reward: 160 },
  { id: 'combo',   track: 'combo',  text: 'Дойди до серии ×{n} деталей',   tiers: [10, 15, 22],   reward: 150 },
  { id: 'smash',   track: 'smash',  text: 'Разбей {n} препятствий',        tiers: [6, 12, 20],    reward: 130 },
  { id: 'gold',    track: 'gold',   text: 'Собери {n} золотых деталей',    tiers: [5, 10, 16],    reward: 170 },
  { id: 'runs',    track: 'runs',   text: 'Сделай {n} забега',             tiers: [3, 5, 8],      reward: 120 },
  { id: 'jumps',   track: 'jumps',  text: 'Перепрыгни {n} препятствий',    tiers: [8, 14, 22],    reward: 140 },
  { id: 'hunter',  track: 'hunter', text: 'Победи охотника {n} раз',       tiers: [1, 2, 3],      reward: 200 },
];

function todayKey() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

// Детерминированный «случайный» выбор по дате: у всех игроков дня одинаковые задания
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ensureDaily() {
  const day = todayKey();
  let d = store.getDaily();
  if (d && d.date === day && Array.isArray(d.items) && d.items.length) return d;

  const rnd = mulberry(hash(day));
  const pool = POOL.slice();
  const items = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const idx = Math.floor(rnd() * pool.length);
    const tpl = pool.splice(idx, 1)[0];
    const tier = tpl.tiers[Math.floor(rnd() * tpl.tiers.length)];
    items.push({
      id: tpl.id + '-' + tier,
      track: tpl.track,
      target: tier,
      reward: tpl.reward + (tier >= tpl.tiers[2] ? 60 : 0),
      prog: 0,
      done: false,
      text: tpl.text.replace('{n}', tier),
    });
  }
  d = { date: day, items, done: [], claimed: 0 };
  store.setDaily(d);
  return d;
}

// Дневной прогресс по одной метрике (накопление)
export function dailyAdd(track, value) {
  if (!value) return;
  const d = ensureDaily();
  let changed = false;
  for (const it of d.items) {
    if (it.track !== track || it.done) continue;
    it.prog = Math.min(it.target, it.prog + value);
    if (it.prog >= it.target) { it.done = true; changed = true; }
  }
  if (changed) store.setDaily(d);
  return changed ? d : null;
}

// Начислить награды за выполненные и ещё не полученные задания
export function claimDaily() {
  const d = ensureDaily();
  let coins = 0, xp = 0, claimed = 0;
  for (const it of d.items) {
    if (it.done && !d.done.includes(it.id)) {
      d.done.push(it.id);
      coins += it.reward;
      xp += 40;
      claimed++;
    }
  }
  if (claimed) {
    store.setDaily(d);
    store.addCoins(coins);
    store.bumpDailyDays();
    store.applyXp(xp);
  }
  return { coins, xp, claimed };
}

export function dailyState() { return ensureDaily(); }

// Сколько осталось до полуночи (для подписи «сброс через …»)
export function dailyResetIn() {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  const ms = end - now;
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h + ' ч ' + m + ' мин';
}

export function dailyDoneCount() {
  const d = ensureDaily();
  return d.items.filter(i => i.done).length;
}
