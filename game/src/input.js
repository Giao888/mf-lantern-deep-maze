// Keyboard and mouse intent, translated into plain actions the main
// loop understands: a held direction, a hurry flag, and one-shot
// commands (pause, restart, mute, start). Mouse clicks report the
// maze cell under the pointer for charted auto-walk.

const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  W: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  A: { dx: -1, dy: 0 },
  D: { dx: 1, dy: 0 },
};

export class Input {
  constructor(canvas, cellAtPoint, onCommand, onAnyGesture) {
    this.held = [];
    this.hurry = false;
    this.onCommand = onCommand;
    window.addEventListener('keydown', (event) => {
      onAnyGesture();
      const dir = KEY_DIRECTIONS[event.key];
      if (dir) {
        event.preventDefault();
        if (!this.held.some((h) => h.dx === dir.dx && h.dy === dir.dy)) {
          this.held.push(dir);
        }
        return;
      }
      if (event.key === 'Shift') this.hurry = true;
      else if (event.key === 'p' || event.key === 'P') onCommand('pause');
      else if (event.key === 'r' || event.key === 'R') onCommand('restart');
      else if (event.key === 'm' || event.key === 'M') onCommand('mute');
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onCommand('start');
      }
    });
    window.addEventListener('keyup', (event) => {
      const dir = KEY_DIRECTIONS[event.key];
      if (dir) {
        this.held = this.held.filter((h) => !(h.dx === dir.dx && h.dy === dir.dy));
      }
      if (event.key === 'Shift') this.hurry = false;
    });
    canvas.addEventListener('click', (event) => {
      onAnyGesture();
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const cell = cellAtPoint(
        (event.clientX - rect.left) * scaleX,
        (event.clientY - rect.top) * scaleY,
      );
      if (cell) onCommand('walk-to', cell);
    });
  }

  // The most recently pressed direction still held, or null.
  direction() {
    return this.held.length ? this.held[this.held.length - 1] : null;
  }

  clearHeld() {
    this.held = [];
  }
}
