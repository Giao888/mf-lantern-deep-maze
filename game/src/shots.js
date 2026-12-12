// Screenshot staging: ?shot=start|play|deep|end&seed=N replays real
// rules through an autopilot that swims the shortest route to the
// brass key and then to the sun-gate, so every screenshot is a true
// render of a state the game itself reached. Normal play ignores it.

import { findPath } from './maze.js';
import { stepPlayer } from './rules.js';

// Swim to a target cell one honest step at a time. Returns the
// number of steps taken; stops early if the run ends.
export function autopilotTo(run, target, maxSteps) {
  let taken = 0;
  while (run.status === 'playing' && taken < maxSteps) {
    const floor = run.floor;
    if (floor.player.x === target.x && floor.player.y === target.y) break;
    // Route around the locked gate, exactly as a player must.
    const grid = floor.hasKey ? floor.grid
      : floor.grid.map((row, y) => row.map((cell, x) =>
        x === floor.gate.x && y === floor.gate.y ? 1 : cell));
    const path = findPath(grid, floor.player, target);
    if (!path.length) break;
    const next = path[0];
    const events = stepPlayer(run, next.x - floor.player.x, next.y - floor.player.y);
    if (!events.includes('step') && !events.includes('gate')) break;
    taken++;
    run.elapsedMs += 640; // a believable swim pace for the HUD clock
  }
  return taken;
}

// Clear the current floor the way a player would: key, then gate.
export function autopilotFloor(run) {
  const floor = run.floor;
  autopilotTo(run, floor.brassKey, 600);
  if (run.status === 'playing' && run.floor === floor) {
    autopilotTo(run, floor.gate, 600);
  }
}

// Stage the named screenshot on a fresh run and return the screen
// the main loop should show over it.
export function stageShot(run, shot) {
  if (shot === 'start') {
    // A few steps in, so the lantern pool and first charted cells show.
    autopilotTo(run, run.floor.brassKey, 7);
    return 'title';
  }
  if (shot === 'play') {
    // Mid-floor: key in hand, heading for the gate, map half drawn.
    autopilotTo(run, run.floor.brassKey, 600);
    autopilotTo(run, run.floor.gate, 9);
    return 'playing';
  }
  if (shot === 'deep') {
    // Down to Wraithwater, then part-way across it.
    let guard = 0;
    while (run.status === 'playing' && run.floorIndex < 3 && guard++ < 6) {
      autopilotFloor(run);
    }
    autopilotTo(run, run.floor.brassKey, 26);
    return 'playing';
  }
  if (shot === 'end') {
    let guard = 0;
    while (run.status === 'playing' && guard++ < 8) autopilotFloor(run);
    return run.status === 'won' ? 'won' : 'lost';
  }
  return 'playing';
}
