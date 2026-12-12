// ВЕДО.РФ — СОЗДАЙ СВОЙ МИР :: общие константы
// ВАЖНО: камера смотрит вдоль +Z, поэтому мировая +X видна СЛЕВА на экране.
// Индекс 0 — левая полоса на экране, 2 — правая.
export const LANE_X = [2.6, 0, -2.6];
export const CHUNK_LEN = 16;
export const GEN_AHEAD = 240;      // генерировать мир на столько метров вперёд
export const RECYCLE_BEHIND = 55;  // удалять чанки позади
export const BUILD_LEAD = 150;     // дистанция запуска «живой стройки» декораций
export const TRACK_HALF_W = 4.4;
export const GRAVITY = -42;
export const JUMP_V = 14.6;
export const SLIDE_TIME = 0.78;
export const BASE_SPEED = 13;
export const SPEED_ACC = 0.16;     // ускорение в секунду
export const SPEED_MAX = 35;
export const PLAYER_H = 1.75;
export const PLAYER_SLIDE_H = 0.85;
export const PLAYER_HALF_W = 0.42;

// Детерминированный генератор случайных чисел
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t) => { const c = 1.70158; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
export const easeInCubic = (t) => t * t * t;
