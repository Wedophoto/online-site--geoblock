// Прогресс игрока в стиле Roblox: уровни и опыт, бейджи-достижения,
// задания на забег. Чистые функции без побочных эффектов — хранит storage.js

// Сколько опыта нужно, чтобы перейти с уровня level на следующий
export const xpNeed = (level) => 150 + (level - 1) * 75;

// Уровень, с которого открывается питомец-спутник
export const PET_LEVEL = 3;

// ---------- Бейджи (достижения) ----------
export const BADGES = [
  { id: 'first', name: 'ПЕРВЫЙ ЗАБЕГ', desc: 'Заверши свой первый забег' },
  { id: 'parts500', name: 'СБОРОЧНЫЙ ЦЕХ', desc: 'Собери 500 деталей (всего)' },
  { id: 'dist1000', name: 'СПИДСТЕР', desc: 'Пробеги 1000 м за один забег' },
  { id: 'combo20', name: 'МАСТЕР СЕРИЙ', desc: 'Собери серию ×20 без промаха' },
  { id: 'smash10', name: 'РАЗРУШИТЕЛЬ', desc: 'Разбей 10 препятствий (всего)' },
  { id: 'level5', name: 'ПРОФИ-БИЛДЕР', desc: 'Достигни 5-го уровня' },
  { id: 'score10k', name: 'ЗОЛОТОЙ ГЕНИЙ', desc: 'Набери 10000 очков за забег' },
  { id: 'allworlds', name: 'ИССЛЕДОВАТЕЛЬ', desc: 'Посети все 7 миров' },
  { id: 'hunter', name: 'ОХОТНИК ПОВЕРЖЕН', desc: 'Уничтожь охотника защитным блоком' },
  { id: 'med3', name: 'ПОЛЕВОЙ ВРАЧ', desc: 'Подбери 3 аптечки (всего)' },
];

// Возвращает список НОВЫХ бейджей (объекты BADGES) по данным сохранения
// и событиям забега. ev: { runs, totalParts, bestDist, maxCombo, smashed,
// level, bestScore, themes, hunterWins, medkits }
export function newBadges(data, ev) {
  const has = (id) => data.badges && data.badges.includes(id);
  const test = {
    first: ev.runs >= 1,
    parts500: ev.totalParts >= 500,
    dist1000: ev.bestDist >= 1000,
    combo20: ev.maxCombo >= 20,
    smash10: ev.smashed >= 10,
    level5: ev.level >= 5,
    score10k: ev.bestScore >= 10000,
    allworlds: ev.themes >= 7,
    hunter: ev.hunterWins >= 1,
    med3: ev.medkits >= 3,
  };
  const out = [];
  for (const b of BADGES) if (test[b.id] && !has(b.id)) out.push(b);
  return out;
}

// ---------- Задания на забег (3 штуки, случайно из пула) ----------
const MISSION_POOL = [
  { track: 'parts', min: 20, max: 35, bonus: 150, text: (n) => `Собери ${n} деталей` },
  { track: 'dist', min: 300, max: 550, step: 50, bonus: 150, text: (n) => `Пробеги ${n} м` },
  { track: 'combo', min: 10, max: 16, bonus: 200, text: (n) => `Собери серию ×${n}` },
  { track: 'smash', min: 2, max: 4, bonus: 200, text: (n) => `Разбей ${n} препятствия` },
  { track: 'gold', min: 3, max: 5, bonus: 200, text: (n) => `Найди ${n} золотых деталей` },
];

export function rollMissions(rand) {
  const pool = MISSION_POOL.slice();
  const out = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const idx = Math.floor(rand() * pool.length);
    const t = pool.splice(idx, 1)[0];
    let target = t.min + Math.floor(rand() * (t.max - t.min + 1));
    if (t.step) target = Math.max(t.step, Math.round(target / t.step) * t.step);
    out.push({ track: t.track, text: t.text(target), target, bonus: t.bonus, prog: 0, done: false });
  }
  return out;
}
