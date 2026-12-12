// The rules of the descent: floors, lantern oil, the brass key, the
// locked sun-gate, wraiths, loot and scoring. Pure state transitions
// with no DOM, so the same code drives play, autopilot staging and
// headless balance checks. Every move returns the events it caused
// ('coin', 'key', 'hurt', ...) for sound and on-screen messages.

import {
  FLOORS, START_HEARTS, MAX_HEARTS, HEARTS_PER_FLOOR,
  OIL_MAX, OIL_START, OIL_PER_FLASK, LIGHT_FULL, LIGHT_EMPTY,
  WRAITH_WAKE_RADIUS, WRAITH_PERIOD,
  SCORE_COIN, SCORE_FLOOR, SCORE_CHARTED, SCORE_HEART_LEFT,
} from './config.js';
import { makeRng } from './random.js';
import {
  carveMaze, distancesFrom, deadEnds, farthestCell, findPath,
  isOpen, key, scatter,
} from './maze.js';

export function newRun(seed) {
  const run = {
    seed,
    floorIndex: 0,
    hearts: START_HEARTS,
    oil: OIL_START,
    coins: 0,
    steps: 0,
    elapsedMs: 0,
    chartedCells: 0,
    totalCells: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    message: '',
    floor: null,
  };
  loadFloor(run, 0);
  return run;
}

// Build one floor: entrance near the top-left, the sun-gate at the
// farthest cell, the brass key in a distant dead end, then loot and
// wraiths scattered away from the entrance.
export function loadFloor(run, floorIndex) {
  const spec = FLOORS[floorIndex];
  const rng = makeRng(run.seed * 7919 + floorIndex * 104729 + 17);
  const { grid, openCells } = carveMaze(rng, spec.cols, spec.rows, spec.loops);
  const entrance = { x: 1, y: 1 };
  const dist = distancesFrom(grid, entrance);
  const gate = farthestCell(dist, openCells);
  const ends = deadEnds(grid, openCells)
    .filter((c) => !(c.x === gate.x && c.y === gate.y) && !(c.x === 1 && c.y === 1))
    .sort((a, b) => (dist.get(key(b.x, b.y)) ?? 0) - (dist.get(key(a.x, a.y)) ?? 0));
  const brassKey = ends.length ? ends[Math.min(1, ends.length - 1)] : gate;
  const reserved = [entrance, gate, brassKey];
  const coinCells = scatter(rng, openCells, dist, spec.coins, reserved, 4);
  const flaskCells = scatter(rng, openCells, dist, spec.flasks, reserved.concat(coinCells), 5);
  const wraithCells = scatter(rng, openCells, dist, spec.wraiths,
    reserved.concat(coinCells, flaskCells), 8);
  run.floorIndex = floorIndex;
  run.floor = {
    spec,
    grid,
    openCells,
    entrance,
    gate,
    brassKey,
    player: { x: entrance.x, y: entrance.y },
    hasKey: false,
    coins: new Set(coinCells.map((c) => key(c.x, c.y))),
    flasks: new Set(flaskCells.map((c) => key(c.x, c.y))),
    wraiths: wraithCells.map((c) => ({ x: c.x, y: c.y, awake: false, alive: true })),
    charted: new Set(),
    stepsOnFloor: 0,
  };
  run.totalCells += openCells.length;
  chartAround(run);
  run.message = floorIndex === 0
    ? 'Find the brass key, then reach the sun-gate ★'
    : spec.name + ' — the gate is locked again';
  return run.floor;
}

// How far the lantern reaches right now, in cells.
export function lightRadius(run) {
  const fraction = Math.max(0, Math.min(1, run.oil / OIL_MAX));
  return LIGHT_EMPTY + (LIGHT_FULL - LIGHT_EMPTY) * fraction;
}

// Mark every open cell inside the lantern's reach as charted; the
// side map fills from this set and never un-fills.
export function chartAround(run) {
  const floor = run.floor;
  const radius = lightRadius(run);
  const reach = Math.ceil(radius);
  const p = floor.player;
  for (let y = p.y - reach; y <= p.y + reach; y++) {
    for (let x = p.x - reach; x <= p.x + reach; x++) {
      if (!isOpen(floor.grid, x, y)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= radius && !floor.charted.has(key(x, y))) {
        floor.charted.add(key(x, y));
        run.chartedCells++;
      }
    }
  }
}

export function chartedPercent(run) {
  if (!run.totalCells) return 0;
  return Math.round((100 * run.chartedCells) / run.totalCells);
}

export function currentScore(run) {
  let score = run.coins * SCORE_COIN
    + run.floorIndex * SCORE_FLOOR
    + chartedPercent(run) * SCORE_CHARTED;
  if (run.status === 'won') {
    score += SCORE_FLOOR + run.hearts * SCORE_HEART_LEFT;
  }
  return score;
}

// One grid step. Returns event names; an empty list means the step
// was refused (wall, locked gate, or the run already ended).
export function stepPlayer(run, dx, dy) {
  if (run.status !== 'playing') return [];
  const floor = run.floor;
  const nx = floor.player.x + dx;
  const ny = floor.player.y + dy;
  if (!isOpen(floor.grid, nx, ny)) return ['bump'];
  const atGate = nx === floor.gate.x && ny === floor.gate.y;
  if (atGate && !floor.hasKey) {
    run.message = 'The sun-gate is locked — fetch the brass key first';
    return ['locked'];
  }
  const events = ['step'];
  floor.player = { x: nx, y: ny };
  run.steps++;
  floor.stepsOnFloor++;
  if (run.oil > 0) run.oil--;
  chartAround(run);
  collectLoot(run, events);
  if (atGate) {
    descend(run, events);
    return events;
  }
  moveWraiths(run, events);
  checkLantern(run, events);
  return events;
}

function collectLoot(run, events) {
  const floor = run.floor;
  const here = key(floor.player.x, floor.player.y);
  if (floor.coins.delete(here)) {
    run.coins++;
    run.message = 'A drowned coin (+' + SCORE_COIN + ')';
    events.push('coin');
  }
  if (floor.flasks.delete(here)) {
    run.oil = Math.min(OIL_MAX, run.oil + OIL_PER_FLASK);
    run.message = 'Lantern oil +' + OIL_PER_FLASK;
    events.push('flask');
    chartAround(run);
  }
  if (!floor.hasKey && floor.player.x === floor.brassKey.x
      && floor.player.y === floor.brassKey.y) {
    floor.hasKey = true;
    run.message = 'Brass key in hand — the sun-gate ★ will open';
    events.push('key');
  }
}

// Wraiths sleep until the light comes near, then glide along the
// shortest path toward the player. Touching one costs a heart and
// banishes that wraith for the rest of the floor.
function moveWraiths(run, events) {
  const floor = run.floor;
  let hurtThisStep = false;
  for (const wraith of floor.wraiths) {
    if (!wraith.alive) continue;
    const gap = Math.abs(wraith.x - floor.player.x) + Math.abs(wraith.y - floor.player.y);
    if (!wraith.awake && gap <= WRAITH_WAKE_RADIUS) {
      wraith.awake = true;
      events.push('wake');
    }
    if (wraith.awake && floor.stepsOnFloor % WRAITH_PERIOD === 0) {
      const path = findPath(floor.grid, wraith, floor.player);
      if (path.length) {
        wraith.x = path[0].x;
        wraith.y = path[0].y;
      }
    }
    if (!hurtThisStep && wraith.x === floor.player.x && wraith.y === floor.player.y) {
      hurtThisStep = true;
      wraith.alive = false;
      run.hearts = Math.max(0, run.hearts - 1);
      events.push('hurt');
      run.message = run.hearts > 0
        ? 'A wraith claws the light — heart lost, wraith banished'
        : 'The last heart gutters out in the deep';
      if (run.hearts <= 0) run.status = 'lost';
    }
  }
}

// An empty lantern is not instant death, but the dark bites: every
// step at zero oil has to be paid for, so flasks matter.
function checkLantern(run, events) {
  if (run.oil > 0 || run.status !== 'playing') return;
  if (run.steps % 12 === 0) {
    run.hearts--;
    events.push('hurt');
    run.message = 'The lantern is dry — the dark is costing hearts';
    if (run.hearts <= 0) run.status = 'lost';
  } else if (!run.message.includes('dry')) {
    run.message = 'Lantern dry! Find an oil flask';
    events.push('dry');
  }
}

function descend(run, events) {
  events.push('gate');
  if (run.floorIndex >= FLOORS.length - 1) {
    run.status = 'won';
    run.message = 'Daylight, through the last sun-gate';
    events.push('won');
    return;
  }
  run.hearts = Math.min(MAX_HEARTS, run.hearts + HEARTS_PER_FLOOR);
  run.oil = Math.min(OIL_MAX, run.oil + 40);
  loadFloor(run, run.floorIndex + 1);
  events.push('floor');
}

// Walk the shortest charted route toward a target cell (mouse play).
// Only charted cells may be routed through, so the map you have
// drawn is exactly the map you can auto-walk.
export function chartedRoute(run, target) {
  const floor = run.floor;
  if (!floor.charted.has(key(target.x, target.y))) return [];
  const masked = floor.grid.map((row, y) => row.map((cell, x) =>
    cell === 0 && floor.charted.has(key(x, y)) ? 0 : 1));
  masked[floor.player.y][floor.player.x] = 0;
  // A locked gate is a wall for routing: never auto-walk through it.
  if (!floor.hasKey) masked[floor.gate.y][floor.gate.x] = 1;
  return findPath(masked, floor.player, target);
}

export function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes + ':' + String(seconds).padStart(2, '0');
}
