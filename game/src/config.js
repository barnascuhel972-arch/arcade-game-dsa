// Tuning and palette for LUMENFALL. One place for every number the game feels with:
// sizes, speeds, cadences, score values and the neon colour set the renderer paints from.

export const VIEW_W = 1200;
export const VIEW_H = 750;
export const STEP = 1 / 60;

/** Arena inset: the playable rectangle keeps a margin for the HUD and wall glow. */
export const ARENA = { x: 46, y: 96, w: VIEW_W - 92, h: VIEW_H - 150 };

export const COLORS = {
  bg: '#04060d',
  bgDeep: '#010208',
  ink: '#eafff7',
  dim: '#6f90a2',
  faint: '#20303c',
  mint: '#8dffd0',
  cyan: '#5ce6ff',
  blue: '#3d7bff',
  amber: '#ffd166',
  magenta: '#ff5ed2',
  violet: '#b18cff',
  red: '#ff4d6d',
  lime: '#c6ff5c',
  white: '#ffffff',
};

/** Every enemy type: colour, hit points, contact damage, score, radius and wave it unlocks at. */
export const ENEMY = {
  drifter: { color: COLORS.mint, hp: 2, r: 22, score: 100, speed: 62, unlock: 1 },
  wisp: { color: COLORS.amber, hp: 3, r: 25, score: 150, speed: 54, unlock: 2 },
  shard: { color: COLORS.magenta, hp: 2, r: 21, score: 180, speed: 40, unlock: 3 },
  spark: { color: COLORS.magenta, hp: 1, r: 11, score: 60, speed: 210, unlock: 4 },
  spinner: { color: COLORS.violet, hp: 5, r: 32, score: 260, speed: 44, unlock: 4 },
  boss: { color: COLORS.cyan, hp: 30, r: 88, score: 3000, speed: 26, unlock: 5 },
};

export const PLAYER = {
  speed: 360,
  radius: 18,
  fireRate: 0.13,
  bulletSpeed: 1020,
  bulletDamage: 1,
  bulletLife: 0.9,
  aimRange: 640,
  dashSpeed: 1250,
  dashTime: 0.16,
  dashCooldown: 1.05,
  dashDamage: 2,
  iframes: 1.7,
  lives: 3,
  novaMax: 100,
  novaGain: 6,
  novaRadius: 310,
  novaDamage: 8,
};

export const SCORE = {
  comboWindow: 2.7,
  comboStep: 4,
  maxMultiplier: 8,
  dashKillBonus: 1.5,
  grazePoints: 6,
  grazeRadius: 30,
  waveClear: 240,
  novaPerBullet: 8,
};

export const BEST_KEY = 'lumenfall.best.v2';

export const FONT = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
export const FONT_DISPLAY = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
