// Maze carving and pathfinding. A floor is a grid of cells, 1 for
// wet stone wall and 0 for open water-floor, carved by a recursive
// backtracker over the odd coordinates, then softened with loops so
// a wrong turn is a detour rather than a death sentence.

import { pick, randInt, shuffle } from './random.js';

export const WALL = 1;
export const OPEN = 0;

export const DIRS = [
  { dx: 1, dy: 0, name: 'east' },
  { dx: -1, dy: 0, name: 'west' },
  { dx: 0, dy: 1, name: 'south' },
  { dx: 0, dy: -1, name: 'north' },
];

export function key(x, y) {
  return x + ',' + y;
}

export function inBounds(grid, x, y) {
  return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
}

export function isOpen(grid, x, y) {
  return inBounds(grid, x, y) && grid[y][x] === OPEN;
}

// Carve one floor. Returns the grid plus every open cell.
export function carveMaze(rng, cols, rows, loops) {
  const grid = [];
  for (let y = 0; y < rows; y++) grid.push(new Array(cols).fill(WALL));
  const stack = [{ x: 1, y: 1 }];
  grid[1][1] = OPEN;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx * 2;
      const ny = cur.y + d.dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === WALL) {
        options.push({ nx, ny, wx: cur.x + d.dx, wy: cur.y + d.dy });
      }
    }
    if (!options.length) {
      stack.pop();
      continue;
    }
    const step = pick(rng, options);
    grid[step.wy][step.wx] = OPEN;
    grid[step.ny][step.nx] = OPEN;
    stack.push({ x: step.nx, y: step.ny });
  }
  knockLoops(rng, grid, loops);
  const openCells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (grid[y][x] === OPEN) openCells.push({ x, y });
    }
  }
  return { grid, openCells };
}

// Punch extra openings through walls that join two corridors, so the
// maze has rings to flee around instead of only dead ends.
function knockLoops(rng, grid, loops) {
  const rows = grid.length;
  const cols = grid[0].length;
  let knocked = 0;
  let guard = loops * 40;
  while (knocked < loops && guard-- > 0) {
    const x = 1 + randInt(rng, cols - 2);
    const y = 1 + randInt(rng, rows - 2);
    if (grid[y][x] !== WALL) continue;
    const horizontal = isOpen(grid, x - 1, y) && isOpen(grid, x + 1, y);
    const vertical = isOpen(grid, x, y - 1) && isOpen(grid, x, y + 1);
    if (horizontal !== vertical) {
      grid[y][x] = OPEN;
      knocked++;
    }
  }
}

// Breadth-first distances from one cell over open floor. Cells the
// water cannot reach are simply absent from the map.
export function distancesFrom(grid, start) {
  const dist = new Map();
  const queue = [start];
  dist.set(key(start.x, start.y), 0);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(key(cur.x, cur.y));
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      if (isOpen(grid, nx, ny) && !dist.has(key(nx, ny))) {
        dist.set(key(nx, ny), d + 1);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

// Shortest open path from start to goal, excluding start, including
// goal. Empty when goal is unreachable or already reached.
export function findPath(grid, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Map();
  const seen = new Set([key(start.x, start.y)]);
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (const dir of DIRS) {
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      const k = key(nx, ny);
      if (!isOpen(grid, nx, ny) || seen.has(k)) continue;
      seen.add(k);
      cameFrom.set(k, cur);
      if (nx === goal.x && ny === goal.y) {
        const path = [];
        let node = { x: nx, y: ny };
        while (!(node.x === start.x && node.y === start.y)) {
          path.push(node);
          node = cameFrom.get(key(node.x, node.y));
        }
        return path.reverse();
      }
      queue.push({ x: nx, y: ny });
    }
  }
  return [];
}

// Open cells with exactly one open neighbour: the maze's dead ends,
// where keys and treasure like to hide.
export function deadEnds(grid, openCells) {
  return openCells.filter((cell) => {
    let neighbours = 0;
    for (const d of DIRS) if (isOpen(grid, cell.x + d.dx, cell.y + d.dy)) neighbours++;
    return neighbours === 1;
  });
}

// The farthest reachable cell from start, by walking distance.
export function farthestCell(dist, openCells) {
  let best = openCells[0];
  let bestDist = -1;
  for (const cell of openCells) {
    const d = dist.get(key(cell.x, cell.y));
    if (d !== undefined && d > bestDist) {
      bestDist = d;
      best = cell;
    }
  }
  return best;
}

// Scatter distinct loot cells away from reserved spots, preferring
// cells a decent swim from the entrance so loot rewards exploring.
export function scatter(rng, openCells, dist, count, reserved, minDist) {
  const taken = new Set(reserved.map((c) => key(c.x, c.y)));
  const pool = shuffle(rng, openCells.slice());
  const placed = [];
  for (const cell of pool) {
    if (placed.length >= count) break;
    const k = key(cell.x, cell.y);
    if (taken.has(k)) continue;
    if ((dist.get(k) ?? 0) < minDist) continue;
    taken.add(k);
    placed.push({ x: cell.x, y: cell.y });
  }
  return placed;
}
