// Lantern Deep — tuning constants for the five sunken floors.
// Every number that shapes difficulty lives here so a floor can be
// rebalanced without touching the rules that consume it.

export const GAME_TITLE = 'Lantern Deep';
export const GAME_SUBTITLE = 'The Sunken Maze';

// One entry per floor, shallow to deep. Mazes grow, loops multiply,
// wraiths thicken, and the lantern starts a little thirstier.
export const FLOORS = [
  { name: 'The Shallows', cols: 17, rows: 13, loops: 6, wraiths: 1, coins: 8, flasks: 3 },
  { name: 'Drowned Halls', cols: 19, rows: 13, loops: 8, wraiths: 2, coins: 10, flasks: 3 },
  { name: 'The Brass Vaults', cols: 21, rows: 15, loops: 10, wraiths: 3, coins: 12, flasks: 4 },
  { name: 'Wraithwater', cols: 23, rows: 15, loops: 12, wraiths: 3, coins: 14, flasks: 4 },
  { name: 'The Sunken Heart', cols: 25, rows: 17, loops: 14, wraiths: 4, coins: 16, flasks: 5 },
];

export const START_HEARTS = 4;
export const MAX_HEARTS = 6;
export const HEARTS_PER_FLOOR = 1;

// Lantern oil: each step burns one drop; a flask pours this much back.
// The light radius (in cells) shrinks as the oil gauge falls.
export const OIL_MAX = 220;
export const OIL_START = 170;
export const OIL_PER_FLASK = 70;
export const LIGHT_FULL = 4.6;
export const LIGHT_EMPTY = 1.7;

// A wraith wakes when the lantern comes this close, then glides one
// cell toward the player every WRAITH_PERIOD player steps.
export const WRAITH_WAKE_RADIUS = 4;
export const WRAITH_PERIOD = 3;

// Scoring, shown live in the HUD and totalled on the end screen.
export const SCORE_COIN = 50;
export const SCORE_FLOOR = 500;
export const SCORE_CHARTED = 4; // per percent of the whole descent charted
export const SCORE_HEART_LEFT = 150;

// Movement feel: milliseconds for one cell tween, and the hurry divisor.
export const STEP_MS = 118;
export const HURRY_DIVISOR = 1.9;

// Palette: deep water teals, wet stone, brass and lantern amber.
// The exit star and the key share the brass so the eye links them.
export const COLORS = {
  abyss: '#06121c',
  water: '#0a2233',
  floor: '#0e2f42',
  floorLit: '#1a5a76',
  wall: '#3a6d84',
  wallTop: '#63a0ba',
  wallDark: '#17394c',
  charted: '#2e7d99',
  brass: '#e8b64c',
  brassBright: '#ffd97a',
  lantern: '#ffb84d',
  heart: '#ff6b7a',
  coin: '#f4c542',
  wraith: '#bfe9ff',
  ink: '#eaf6fb',
  muted: '#8fb8c9',
  panel: '#0b2436',
  danger: '#ff7a5c',
};
