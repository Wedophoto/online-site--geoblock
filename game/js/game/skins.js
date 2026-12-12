// Скины героя: базовые (бесплатные) + платные за собранные детали.
// Скин — это та же фигурка LEGO, но с другой палитрой и головным убором.
import { COLORS } from './materials.js';

// match: какому базовому персонажу соответствует силуэт (hat)
export const SKINS = [
  // --- бесплатные, открыты сразу ---
  { id: 'builder',  name: 'Строитель',       price: 0,    torso: COLORS.blue,   acc: COLORS.yellow, legs: COLORS.dark,  hat: 'helmet', hatC: COLORS.yellow, tag: 'базовый' },
  { id: 'engineer', name: 'Инженер',         price: 0,    torso: COLORS.orange, acc: COLORS.white,  legs: COLORS.blue,  hat: 'helmet', hatC: COLORS.white,  tag: 'базовый' },
  { id: 'cosmo',    name: 'Космонавт',       price: 0,    torso: COLORS.white,  acc: COLORS.orange, legs: COLORS.white, hat: 'dome',   hatC: COLORS.white,  tag: 'базовый' },
  { id: 'robo',     name: 'Робототехник',    price: 0,    torso: COLORS.teal,   acc: COLORS.dark,   legs: COLORS.gray,  hat: 'goggles',hatC: COLORS.dark,   tag: 'базовый' },
  { id: 'mech',     name: 'Механик',         price: 0,    torso: COLORS.dark,   acc: COLORS.red,    legs: COLORS.gray,  hat: 'cap',    hatC: COLORS.red,    tag: 'базовый' },
  { id: 'explorer', name: 'Исследователь',   price: 0,    torso: COLORS.green,  acc: COLORS.brown,  legs: COLORS.brown, hat: 'hat',    hatC: COLORS.brown,  tag: 'базовый' },

  // --- платные ---
  { id: 'neon',     name: 'НЕОН',            price: 900,  torso: COLORS.neon,   acc: COLORS.purple, legs: COLORS.navy,  hat: 'goggles',hatC: COLORS.neon,   tag: 'редкий' },
  { id: 'gold',     name: 'ЗОЛОТОЙ',         price: 1500, torso: COLORS.gold,   acc: COLORS.cream,  legs: COLORS.brown, hat: 'helmet', hatC: COLORS.gold,   tag: 'элитный' },
  { id: 'ice',      name: 'ЛЕДЯНОЙ',         price: 1200, torso: COLORS.sky,    acc: COLORS.white,  legs: COLORS.steel, hat: 'dome',   hatC: COLORS.white,  tag: 'редкий' },
  { id: 'lava',     name: 'ЛАВОВЫЙ',         price: 1400, torso: COLORS.rust,   acc: COLORS.orange, legs: COLORS.black, hat: 'helmet', hatC: COLORS.orange, tag: 'эпический' },
  { id: 'acid',     name: 'КИСЛОТНЫЙ',       price: 1100, torso: COLORS.lime,   acc: COLORS.teal,   legs: COLORS.dark,  hat: 'goggles',hatC: COLORS.teal,   tag: 'редкий' },
  { id: 'royal',    name: 'КОРОЛЕВСКИЙ',     price: 2000, torso: COLORS.purple, acc: COLORS.gold,   legs: COLORS.navy,  hat: 'hat',    hatC: COLORS.gold,   tag: 'легендарный' },
  { id: 'candy',    name: 'КАРАМЕЛЬНЫЙ',     price: 1300, torso: COLORS.hotpink,acc: COLORS.mint,   legs: COLORS.white, hat: 'cap',    hatC: COLORS.mint,   tag: 'эпический' },
  { id: 'stealth',  name: 'НЕВИДИМЫЙ',       price: 2500, torso: COLORS.black,  acc: COLORS.steel,  legs: COLORS.black, hat: 'goggles',hatC: COLORS.steel,  tag: 'легендарный' },
];

export const SKIN_BY_ID = SKINS.reduce((m, s) => { m[s.id] = s; return m; }, {});

// Список для стрелок в меню: сначала базовые, затем открытые платные (некупленные тоже
// показываем — по ним видно цену; выбрать можно только купленный скин).
export function skinList() { return SKINS; }

export function isFree(id) {
  const s = SKIN_BY_ID[id];
  return !!s && s.price === 0;
}
