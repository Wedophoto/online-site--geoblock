// 7 локаций вселенной ВЕДО.РФ: окружение, палитры, стиль дороги
export const THEMES = {
  city: {
    id: 'city', name: 'РАДУЖНЫЙ ГОРОД', icon: 'city',
    env: {
      skyTop: 0x4da6f0, skyLow: 0xcfeaff, fog: 0xcfe8ff, fogNear: 78, fogFar: 240,
      sun: 0xfff3d9, sunInt: 2.6, hemiSky: 0xbfe3ff, hemiGround: 0x7f8f66, hemiInt: 0.85,
      ground: 0x8fc26a, stars: 0, clouds: 1,
    },
    palette: ['red', 'yellow', 'azure', 'green', 'orange', 'white', 'pink', 'blue', 'lime', 'purple'],
    track: { floor: 0xbfc7d2, edge: 'red', stripe: 'yellow' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'robot', 'falling', 'tunnel', 'slideGate'],
  },
  machine: {
    id: 'machine', name: 'МИР СТРОИТЕЛЬНЫХ МЕХАНИЗМОВ', icon: 'crane',
    env: {
      skyTop: 0x63b8e8, skyLow: 0xffe3b0, fog: 0xf2d7ac, fogNear: 72, fogFar: 228,
      sun: 0xffeec2, sunInt: 2.5, hemiSky: 0xcfe8ff, hemiGround: 0xb08d55, hemiInt: 0.8,
      ground: 0xd8b36a, stars: 0, clouds: 1,
    },
    palette: ['yellow', 'orange', 'dark', 'gray', 'light', 'black', 'silver', 'red'],
    track: { floor: 0xc9b48c, edge: 'yellow', stripe: 'black' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'spinner', 'crane', 'falling', 'slideGate', 'platform'],
  },
  factory: {
    id: 'factory', name: 'ФАБРИКА РОБОТОВ', icon: 'robot',
    env: {
      skyTop: 0x2e8fb8, skyLow: 0x9be3e0, fog: 0x8fd8d8, fogNear: 70, fogFar: 222,
      sun: 0xd8fff2, sunInt: 2.3, hemiSky: 0x9be6e0, hemiGround: 0x4a7f7a, hemiInt: 0.8,
      ground: 0x5a8f96, stars: 0, clouds: 1,
    },
    palette: ['silver', 'gray', 'dark', 'teal', 'orange', 'neon', 'yellow', 'light'],
    track: { floor: 0x9fb2ba, edge: 'teal', stripe: 'neon' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'spinner', 'robot', 'tunnel', 'bridge', 'slideGate'],
  },
  islands: {
    id: 'islands', name: 'ПАРЯЩИЕ ОСТРОВА', icon: 'island',
    env: {
      skyTop: 0x3f9ff0, skyLow: 0xe8f6ff, fog: 0xd9efff, fogNear: 82, fogFar: 250,
      sun: 0xfff6de, sunInt: 2.7, hemiSky: 0xcfeaff, hemiGround: 0x6f9a6a, hemiInt: 0.9,
      ground: 0x79b6e8, stars: 0, clouds: 2,
    },
    palette: ['green', 'lime', 'brown', 'tan', 'sky', 'orange', 'white', 'pink'],
    track: { floor: 0xa8886a, edge: 'lime', stripe: 'tan' },
    obstacles: ['barrier', 'wall', 'gap', 'gap', 'overhang', 'platform', 'spinner', 'falling', 'slideGate'],
  },
  space: {
    id: 'space', name: 'КОСМИЧЕСКИЙ МИР КОНСТРУКТОРА', icon: 'rocket',
    env: {
      skyTop: 0x070b22, skyLow: 0x1c2a5e, fog: 0x121a38, fogNear: 72, fogFar: 232,
      sun: 0xbfd0ff, sunInt: 1.9, hemiSky: 0x33406e, hemiGround: 0x14182c, hemiInt: 0.75,
      ground: 0x10142a, stars: 1, clouds: 0,
    },
    palette: ['navy', 'purple', 'azure', 'neon', 'silver', 'hotpink', 'white', 'dark'],
    track: { floor: 0x3a4266, edge: 'neon', stripe: 'purple' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'spinner', 'platform', 'tunnel', 'robot', 'slideGate'],
  },
  ocean: {
    id: 'ocean', name: 'ПОДВОДНЫЙ ГОРОД', icon: 'fish',
    env: {
      skyTop: 0x05516e, skyLow: 0x0e93b3, fog: 0x0d7fa0, fogNear: 56, fogFar: 188,
      sun: 0xa8f0ff, sunInt: 1.7, hemiSky: 0x2ea8c9, hemiGround: 0x0a4a60, hemiInt: 0.9,
      ground: 0x0a5e7a, stars: 0, clouds: 0,
    },
    palette: ['teal', 'azure', 'mint', 'coral', 'yellow', 'white', 'pink', 'sky'],
    track: { floor: 0x7fb6c9, edge: 'coral', stripe: 'mint' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'robot', 'tunnel', 'spinner', 'bridge', 'slideGate'],
  },
  gears: {
    id: 'gears', name: 'ГИГАНТСКИЙ МИР МЕХАНИЗМОВ', icon: 'gear',
    env: {
      skyTop: 0xb85c2a, skyLow: 0xffc98a, fog: 0xe8b489, fogNear: 72, fogFar: 228,
      sun: 0xffd9a8, sunInt: 2.4, hemiSky: 0xf0c090, hemiGround: 0x6e4a30, hemiInt: 0.8,
      ground: 0x8a6a48, stars: 0, clouds: 1,
    },
    palette: ['copper', 'rust', 'steel', 'gray', 'dark', 'gold', 'orange', 'silver'],
    track: { floor: 0xa89880, edge: 'copper', stripe: 'gold' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'spinner', 'spinner', 'crane', 'bridge', 'falling', 'slideGate'],
  },
  junction: {
    id: 'junction', name: 'РАЗВИЛКА', icon: 'crane',
    env: {
      skyTop: 0x7f9fbb, skyLow: 0xe0e8ee, fog: 0xd4dde4, fogNear: 72, fogFar: 222,
      sun: 0xf2f4f6, sunInt: 2.2, hemiSky: 0xcfd8e0, hemiGround: 0x8a8a80, hemiInt: 0.8,
      ground: 0x9aa5ad, stars: 0, clouds: 1,
    },
    palette: ['light', 'gray', 'silver', 'white', 'yellow', 'dark', 'orange', 'azure'],
    track: { floor: 0xb0b8c0, edge: 'yellow', stripe: 'white' },
    obstacles: ['barrier', 'wall', 'overhang', 'gap', 'spinner', 'slideGate'],
  },
};

export const THEME_ORDER = ['city', 'machine', 'factory', 'islands', 'space', 'ocean', 'gears'];
export const themeById = (id) => THEMES[id];

// Палитры: имена → hex-значения COLORS
import { COLORS } from './materials.js';
for (const k of Object.keys(THEMES)) {
  THEMES[k].palette = THEMES[k].palette.map((n) => (typeof COLORS[n] === 'number' ? COLORS[n] : 0x888888));
}
