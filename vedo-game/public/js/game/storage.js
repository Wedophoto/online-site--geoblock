// Рекорды и настройки в localStorage
const KEY = 'vedo_world_save_v1';
const def = {
  bestScore: 0, bestDist: 0, totalParts: 0, runs: 0,
  charId: 'builder', sfx: true, music: true, seenHint: false,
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
  addRun(score, dist, parts) {
    const d = load();
    d.runs++; d.totalParts += parts;
    const rec = score > d.bestScore;
    if (rec) d.bestScore = Math.floor(score);
    if (dist > d.bestDist) d.bestDist = Math.floor(dist);
    this.save();
    return { newScore: rec && d.runs > 0 && score >= d.bestScore && rec, bestScore: d.bestScore, bestDist: d.bestDist };
  },
  isRecord(score) { return score > load().bestScore; },
  setChar(id) { load().charId = id; this.save(); },
  setSfx(v) { load().sfx = v; this.save(); },
  setMusic(v) { load().music = v; this.save(); },
  setHint() { load().seenHint = true; this.save(); },
};
