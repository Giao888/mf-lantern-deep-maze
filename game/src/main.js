// Lantern Deep — main loop. Owns the run, the swim tween between
// cells, the HUD and the screens (title, pause, win, lose), and
// routes input intent into the rules. Rendering and rules live in
// their own modules; this file only keeps time and state together.

import { FLOORS, OIL_MAX, STEP_MS, HURRY_DIVISOR } from './config.js';
import { freshSeed } from './random.js';
import {
  newRun, stepPlayer, chartedRoute, chartedPercent, currentScore, formatTime,
} from './rules.js';
import { drawScene, drawMap, cellAtPoint } from './render.js';
import { Input } from './input.js';
import { LanternAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('sea');
const ctx = canvas.getContext('2d');
const mapCanvas = document.getElementById('chart');
const mapCtx = mapCanvas.getContext('2d');
const hud = {
  floor: document.getElementById('hud-floor'),
  hearts: document.getElementById('hud-hearts'),
  oil: document.getElementById('hud-oil-fill'),
  oilText: document.getElementById('hud-oil-text'),
  coins: document.getElementById('hud-coins'),
  key: document.getElementById('hud-key'),
  time: document.getElementById('hud-time'),
  steps: document.getElementById('hud-steps'),
  score: document.getElementById('hud-score'),
  charted: document.getElementById('hud-charted'),
  message: document.getElementById('hud-message'),
  objective: document.getElementById('hud-objective'),
};

const params = new URLSearchParams(window.location.search);
const stagedShot = params.get('shot');
const seed = params.get('seed') ? Number(params.get('seed')) : freshSeed();

let run = newRun(seed);
let screen = 'title';
const view = { drawX: 1, drawY: 1, faceX: 1, now: 0, flash: 0, screen, overlayLines: [] };
let tween = null; // { fromX, fromY, toX, toY, startedAt, duration }
let autoRoute = [];
const audio = new LanternAudio();

if (stagedShot) {
  screen = stageShot(run, stagedShot);
  syncViewToPlayer();
}

function syncViewToPlayer() {
  view.drawX = run.floor.player.x;
  view.drawY = run.floor.player.y;
  tween = null;
  autoRoute = [];
}

function overlayLines() {
  if (screen === 'title') {
    return [
      'Five sunken floors. One lantern. A brass key on every floor,',
      'and a locked sun-gate ★ that only the key will open.',
      '',
      'Arrows / WASD swim · Shift hurry · click a charted cell to auto-walk',
      'P pause · R restart · M mute',
      '',
      'Press Enter to dive',
    ];
  }
  if (screen === 'paused') return ['The water holds its breath.', 'Press P to swim on'];
  if (screen === 'won' || screen === 'lost') {
    return [
      'Score ' + currentScore(run) + ' · coins ' + run.coins
        + ' · charted ' + chartedPercent(run) + '%',
      'Time ' + formatTime(run.elapsedMs) + ' · steps ' + run.steps
        + ' · floor ' + (run.floorIndex + 1) + ' of ' + FLOORS.length,
      '',
      'Press R or Enter to dive again',
    ];
  }
  return [];
}

function startRun() {
  run = newRun(stagedShot ? seed : freshSeed());
  screen = 'playing';
  syncViewToPlayer();
}

const input = new Input(
  canvas,
  (px, py) => cellAtPoint(canvas, run.floor, px, py),
  (command, cell) => {
    if (command === 'start') {
      if (screen === 'title' || screen === 'won' || screen === 'lost') startRun();
    } else if (command === 'restart') {
      startRun();
    } else if (command === 'pause') {
      if (screen === 'playing') screen = 'paused';
      else if (screen === 'paused') screen = 'playing';
    } else if (command === 'mute') {
      hud.message.textContent = audio.toggleMute() ? 'Sound off' : 'Sound on';
    } else if (command === 'walk-to' && screen === 'playing') {
      autoRoute = chartedRoute(run, cell);
      if (!autoRoute.length) {
        run.message = 'That water is uncharted — swim there to chart it first';
      }
    }
  },
  () => audio.wake(),
);

// Ask the rules for one step and, if it lands, tween the diver over.
function tryStep(dx, dy, now) {
  const fromX = run.floor.player.x;
  const fromY = run.floor.player.y;
  const floorBefore = run.floor;
  const events = stepPlayer(run, dx, dy);
  audio.playAll(events);
  if (events.includes('hurt')) view.flash = 1;
  if (run.floor !== floorBefore || run.status !== 'playing') {
    syncViewToPlayer();
    if (run.status === 'won') screen = 'won';
    if (run.status === 'lost') screen = 'lost';
    return;
  }
  if (events.includes('step')) {
    const duration = STEP_MS / (input.hurry ? HURRY_DIVISOR : 1);
    tween = {
      fromX, fromY,
      toX: run.floor.player.x, toY: run.floor.player.y,
      startedAt: now, duration,
    };
    if (dx !== 0) view.faceX = dx;
  }
}

function update(now, deltaMs) {
  view.now = now;
  view.screen = screen;
  view.overlayLines = overlayLines();
  view.flash = Math.max(0, view.flash - deltaMs / 450);
  if (screen !== 'playing') return;
  run.elapsedMs += deltaMs;
  if (tween) {
    const t = Math.min(1, (now - tween.startedAt) / tween.duration);
    const eased = t * t * (3 - 2 * t);
    view.drawX = tween.fromX + (tween.toX - tween.fromX) * eased;
    view.drawY = tween.fromY + (tween.toY - tween.fromY) * eased;
    if (t >= 1) tween = null;
    return;
  }
  const dir = input.direction();
  if (dir) {
    autoRoute = [];
    tryStep(dir.dx, dir.dy, now);
  } else if (autoRoute.length) {
    const next = autoRoute.shift();
    const dx = next.x - run.floor.player.x;
    const dy = next.y - run.floor.player.y;
    // A refused step (locked gate, wraith shove) voids the rest of
    // the route rather than letting the diver leap a cell.
    if (Math.abs(dx) + Math.abs(dy) === 1) tryStep(dx, dy, now);
    else autoRoute = [];
  }
}

function refreshHud() {
  const floor = run.floor;
  hud.floor.textContent = 'Floor ' + (run.floorIndex + 1) + ' / ' + FLOORS.length
    + ' — ' + floor.spec.name;
  hud.hearts.textContent = '♥'.repeat(Math.max(0, run.hearts))
    + '♡'.repeat(Math.max(0, 6 - run.hearts));
  const oilPct = Math.round((100 * run.oil) / OIL_MAX);
  hud.oil.style.width = oilPct + '%';
  hud.oil.style.background = run.oil <= 30 ? '#ff7a5c' : '#ffb84d';
  hud.oilText.textContent = 'Lantern oil ' + run.oil + ' / ' + OIL_MAX;
  hud.coins.textContent = '◉ ' + run.coins + ' coins';
  hud.key.textContent = floor.hasKey ? '🗝️ Brass key — gate open' : '🗝️ Brass key lost in the dark';
  hud.key.style.color = floor.hasKey ? '#ffd97a' : '#8fb8c9';
  hud.time.textContent = '⏱ ' + formatTime(run.elapsedMs);
  hud.steps.textContent = 'Steps ' + run.steps;
  hud.score.textContent = 'Score ' + currentScore(run);
  hud.charted.textContent = 'MAP — fills as you walk · ' + chartedPercent(run) + '% charted';
  hud.message.textContent = run.message;
  hud.objective.textContent = floor.hasKey
    ? 'Objective: reach the sun-gate ★'
    : 'Objective: find the brass key, then the sun-gate ★';
}

let lastFrame = performance.now();
function frame(now) {
  const deltaMs = Math.min(100, now - lastFrame);
  lastFrame = now;
  update(now, deltaMs);
  drawScene(ctx, canvas, run, view);
  drawMap(mapCtx, mapCanvas, run);
  refreshHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
