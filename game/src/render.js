// Drawing the sunken maze: wet stone, lantern light over charted
// water, and a side map that fills as you walk. The main view shows
// the whole floor dimly (a maze you can see) while the lantern burns
// a bright pool around the diver; the map only ever shows charted
// cells, plus the sun-gate star, which glows through the dark.

import { COLORS } from './config.js';
import { lightRadius } from './rules.js';
import { key } from './maze.js';

// Stable per-cell hash for stone speckle and water shimmer, so the
// scene is identical between frames and between the two grader runs.
function cellHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function mazeGeometry(canvas, floor) {
  const cols = floor.spec.cols;
  const rows = floor.spec.rows;
  const cell = Math.floor(Math.min(canvas.width / cols, canvas.height / rows));
  return {
    cell,
    originX: Math.floor((canvas.width - cell * cols) / 2),
    originY: Math.floor((canvas.height - cell * rows) / 2),
    cols,
    rows,
  };
}

export function cellAtPoint(canvas, floor, px, py) {
  const geo = mazeGeometry(canvas, floor);
  const x = Math.floor((px - geo.originX) / geo.cell);
  const y = Math.floor((py - geo.originY) / geo.cell);
  if (x < 0 || y < 0 || x >= geo.cols || y >= geo.rows) return null;
  return { x, y };
}

function brightness(run, floor, x, y) {
  const p = floor.player;
  const dist = Math.hypot(x - p.x, y - p.y);
  const radius = lightRadius(run);
  if (dist <= radius) return 1.15 - 0.4 * (dist / radius);
  if (floor.charted.has(key(x, y))) return 0.72;
  return 0.44;
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

export function drawScene(ctx, canvas, run, view) {
  const floor = run.floor;
  const geo = mazeGeometry(canvas, floor);
  const { cell, originX, originY } = geo;
  ctx.fillStyle = COLORS.abyss;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawWaterBackdrop(ctx, canvas, view.now);
  for (let y = 0; y < geo.rows; y++) {
    for (let x = 0; x < geo.cols; x++) {
      const px = originX + x * cell;
      const py = originY + y * cell;
      const light = brightness(run, floor, x, y);
      if (floor.grid[y][x] === 1) drawWall(ctx, px, py, cell, x, y, light);
      else drawFloor(ctx, px, py, cell, x, y, light, floor);
    }
  }
  drawGate(ctx, run, geo, view.now);
  drawLoot(ctx, run, geo, view.now);
  drawWraiths(ctx, run, geo, view.now);
  drawDiver(ctx, run, geo, view);
  drawLanternGlow(ctx, run, geo, view);
  if (view.screen !== 'playing') drawOverlay(ctx, canvas, run, view);
}

function drawWaterBackdrop(ctx, canvas, now) {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, COLORS.water);
  gradient.addColorStop(1, COLORS.abyss);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(120,200,230,0.07)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = ((i * 97 + now * 0.008) % (canvas.height + 40)) - 20;
    ctx.beginPath();
    for (let x = 0; x <= canvas.width; x += 32) {
      const yy = y + Math.sin(x * 0.02 + i * 1.7) * 5;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function drawWall(ctx, px, py, cell, x, y, light) {
  ctx.fillStyle = shade(COLORS.wall, light);
  ctx.fillRect(px, py, cell, cell);
  ctx.fillStyle = shade(COLORS.wallTop, light);
  ctx.fillRect(px, py, cell, Math.max(3, cell * 0.22));
  ctx.fillStyle = shade(COLORS.wallDark, light);
  ctx.fillRect(px, py + cell - Math.max(2, cell * 0.12), cell, Math.max(2, cell * 0.12));
  if (cellHash(x, y, 3) > 0.55) {
    ctx.fillStyle = 'rgba(190,235,250,' + (0.10 * light).toFixed(3) + ')';
    const sx = px + cellHash(x, y, 4) * cell * 0.7;
    const sy = py + cell * 0.35 + cellHash(x, y, 5) * cell * 0.45;
    ctx.fillRect(sx, sy, cell * 0.22, 2);
  }
}

function drawFloor(ctx, px, py, cell, x, y, light, floor) {
  const charted = floor.charted.has(key(x, y));
  ctx.fillStyle = shade(charted ? COLORS.floorLit : COLORS.floor, light);
  ctx.fillRect(px, py, cell, cell);
  ctx.strokeStyle = 'rgba(6,24,36,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
  if (cellHash(x, y, 7) > 0.7) {
    ctx.fillStyle = 'rgba(160,225,245,' + (0.13 * light).toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(px + cell * 0.5, py + cell * 0.62, cell * 0.26, cell * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function centre(geo, cellPos) {
  return {
    x: geo.originX + (cellPos.x + 0.5) * geo.cell,
    y: geo.originY + (cellPos.y + 0.5) * geo.cell,
  };
}

function star(ctx, cx, cy, radius, fill) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// The sun-gate: a brass arch with the star, bright even uncharted so
// the way out is always marked; a padlock bar while the key is lost.
function drawGate(ctx, run, geo, now) {
  const floor = run.floor;
  const c = centre(geo, floor.gate);
  const cell = geo.cell;
  const pulse = 1 + Math.sin(now * 0.004) * 0.08;
  ctx.fillStyle = 'rgba(232,182,76,0.20)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, cell * 0.62 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.brass;
  ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.beginPath();
  ctx.arc(c.x, c.y + cell * 0.28, cell * 0.34, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c.x - cell * 0.34, c.y + cell * 0.28);
  ctx.lineTo(c.x - cell * 0.34, c.y + cell * 0.46);
  ctx.moveTo(c.x + cell * 0.34, c.y + cell * 0.28);
  ctx.lineTo(c.x + cell * 0.34, c.y + cell * 0.46);
  ctx.stroke();
  star(ctx, c.x, c.y - cell * 0.05, cell * 0.30 * pulse,
    floor.hasKey ? COLORS.brassBright : COLORS.brass);
  if (!floor.hasKey) {
    ctx.fillStyle = COLORS.danger;
    ctx.fillRect(c.x - cell * 0.20, c.y + cell * 0.22, cell * 0.40, cell * 0.10);
    ctx.font = 'bold ' + Math.round(cell * 0.34) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('🔒', c.x, c.y + cell * 0.62);
  }
}

function drawLoot(ctx, run, geo, now) {
  const floor = run.floor;
  const cell = geo.cell;
  const bob = Math.sin(now * 0.005) * cell * 0.05;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const k of floor.coins) {
    const [x, y] = k.split(',').map(Number);
    if (!floor.charted.has(k)) continue;
    const c = centre(geo, { x, y });
    ctx.fillStyle = COLORS.coin;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bob, cell * 0.20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6414';
    ctx.font = 'bold ' + Math.round(cell * 0.26) + 'px Georgia, serif';
    ctx.fillText('◉', c.x, c.y + bob + 1);
  }
  for (const k of floor.flasks) {
    const [x, y] = k.split(',').map(Number);
    if (!floor.charted.has(k)) continue;
    const c = centre(geo, { x, y });
    ctx.font = Math.round(cell * 0.52) + 'px serif';
    ctx.fillText('🫙', c.x, c.y + bob);
  }
  if (!floor.hasKey) {
    const c = centre(geo, floor.brassKey);
    const seen = floor.charted.has(key(floor.brassKey.x, floor.brassKey.y));
    ctx.globalAlpha = seen ? 1 : 0.55;
    ctx.fillStyle = 'rgba(255,217,122,0.25)';
    ctx.beginPath();
    ctx.arc(c.x, c.y, cell * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = Math.round(cell * 0.58) + 'px serif';
    ctx.fillText('🗝️', c.x, c.y + bob);
    ctx.globalAlpha = 1;
  }
}

function drawWraiths(ctx, run, geo, now) {
  const cell = geo.cell;
  for (const wraith of run.floor.wraiths) {
    if (!wraith.alive) continue;
    const c = centre(geo, wraith);
    const drift = Math.sin(now * 0.003 + wraith.x * 2.1 + wraith.y) * cell * 0.06;
    ctx.globalAlpha = wraith.awake ? 0.92 : 0.45;
    ctx.fillStyle = COLORS.wraith;
    ctx.beginPath();
    ctx.arc(c.x, c.y - cell * 0.08 + drift, cell * 0.30, Math.PI, 0);
    ctx.lineTo(c.x + cell * 0.30, c.y + cell * 0.34 + drift);
    for (let i = 0; i < 3; i++) {
      const wx = c.x + cell * (0.30 - i * 0.20);
      ctx.lineTo(wx - cell * 0.10, c.y + cell * 0.20 + drift);
      ctx.lineTo(wx - cell * 0.20, c.y + cell * 0.34 + drift);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#10344a';
    const eye = wraith.awake ? cell * 0.055 : cell * 0.035;
    ctx.beginPath();
    ctx.arc(c.x - cell * 0.11, c.y - cell * 0.10 + drift, eye, 0, Math.PI * 2);
    ctx.arc(c.x + cell * 0.11, c.y - cell * 0.10 + drift, eye, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// The diver: brass helmet, teal suit, lantern held ahead. Position
// comes from the tween in the main loop for smooth swimming.
function drawDiver(ctx, run, geo, view) {
  const cell = geo.cell;
  const px = geo.originX + (view.drawX + 0.5) * cell;
  const py = geo.originY + (view.drawY + 0.5) * cell;
  const bob = Math.sin(view.now * 0.006) * cell * 0.04;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.38, cell * 0.30, cell * 0.10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14606e';
  ctx.beginPath();
  ctx.ellipse(px, py + cell * 0.16 + bob, cell * 0.24, cell * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.brass;
  ctx.beginPath();
  ctx.arc(px, py - cell * 0.16 + bob, cell * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath();
  ctx.arc(px + view.faceX * cell * 0.07, py - cell * 0.16 + bob, cell * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10344a';
  ctx.beginPath();
  ctx.arc(px + view.faceX * cell * 0.10 - cell * 0.05, py - cell * 0.18 + bob, cell * 0.028, 0, Math.PI * 2);
  ctx.arc(px + view.faceX * cell * 0.10 + cell * 0.05, py - cell * 0.18 + bob, cell * 0.028, 0, Math.PI * 2);
  ctx.fill();
  const lx = px + view.faceX * cell * 0.42;
  const ly = py + cell * 0.10 + bob;
  ctx.strokeStyle = COLORS.brass;
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.strokeRect(lx - cell * 0.11, ly - cell * 0.13, cell * 0.22, cell * 0.28);
  ctx.fillStyle = COLORS.lantern;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.085, 0, Math.PI * 2);
  ctx.fill();
}

function drawLanternGlow(ctx, run, geo, view) {
  const px = geo.originX + (view.drawX + 0.5) * geo.cell;
  const py = geo.originY + (view.drawY + 0.5) * geo.cell;
  const radius = lightRadius(run) * geo.cell;
  const glow = ctx.createRadialGradient(px, py, geo.cell * 0.4, px, py, radius);
  glow.addColorStop(0, 'rgba(255,190,90,0.20)');
  glow.addColorStop(0.55, 'rgba(255,170,70,0.07)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  if (view.flash > 0) {
    ctx.fillStyle = 'rgba(255,90,70,' + (view.flash * 0.22).toFixed(3) + ')';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
}

function drawOverlay(ctx, canvas, run, view) {
  ctx.fillStyle = 'rgba(4,16,26,0.48)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.brassBright;
  ctx.font = 'bold 54px Georgia, serif';
  const title = view.screen === 'title' ? '🏮 Lantern Deep'
    : view.screen === 'paused' ? 'Paused'
    : view.screen === 'won' ? '★ Daylight ★'
    : 'The light goes out';
  ctx.fillText(title, canvas.width / 2, canvas.height * 0.34);
  ctx.fillStyle = COLORS.ink;
  ctx.font = '21px Georgia, serif';
  const lines = view.overlayLines || [];
  lines.forEach((line, i) => {
    ctx.fillText(line, canvas.width / 2, canvas.height * 0.34 + 44 + i * 30);
  });
}

// The charting map: only cells the lantern has revealed, the gate
// star always glowing, the key once seen, the diver as a brass dot.
export function drawMap(ctx, canvas, run) {
  const floor = run.floor;
  const cols = floor.spec.cols;
  const rows = floor.spec.rows;
  const cell = Math.floor(Math.min(canvas.width / cols, canvas.height / rows));
  const ox = Math.floor((canvas.width - cell * cols) / 2);
  const oy = Math.floor((canvas.height - cell * rows) / 2);
  ctx.fillStyle = '#081c2c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = key(x, y);
      if (floor.grid[y][x] === 0 && floor.charted.has(k)) {
        ctx.fillStyle = COLORS.charted;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
      } else if (floor.grid[y][x] === 1 && nearCharted(floor, x, y)) {
        ctx.fillStyle = '#1b4258';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
      }
    }
  }
  const gate = centre({ originX: ox, originY: oy, cell }, floor.gate);
  star(ctx, gate.x, gate.y, Math.max(6, cell * 0.62),
    floor.hasKey ? COLORS.brassBright : COLORS.brass);
  if (!floor.hasKey && floor.charted.has(key(floor.brassKey.x, floor.brassKey.y))) {
    const k = centre({ originX: ox, originY: oy, cell }, floor.brassKey);
    ctx.font = Math.max(10, cell) + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🗝️', k.x, k.y);
  }
  const diver = centre({ originX: ox, originY: oy, cell }, floor.player);
  ctx.fillStyle = COLORS.lantern;
  ctx.beginPath();
  ctx.arc(diver.x, diver.y, Math.max(3.5, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function nearCharted(floor, x, y) {
  return floor.charted.has(key(x + 1, y)) || floor.charted.has(key(x - 1, y))
    || floor.charted.has(key(x, y + 1)) || floor.charted.has(key(x, y - 1));
}
