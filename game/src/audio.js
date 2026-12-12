// Tiny WebAudio voice for the descent: soft blips for loot, a low
// knock for walls, a shiver for wraiths. No audio files, everything
// is synthesised, and nothing starts until the first key or click.

const NOTES = {
  step: [220, 0.03, 'sine', 0.015],
  bump: [90, 0.07, 'triangle', 0.05],
  locked: [140, 0.12, 'square', 0.03],
  coin: [1180, 0.09, 'sine', 0.05],
  flask: [520, 0.14, 'sine', 0.05],
  key: [880, 0.2, 'triangle', 0.06],
  wake: [340, 0.25, 'sawtooth', 0.02],
  hurt: [160, 0.3, 'sawtooth', 0.07],
  dry: [200, 0.18, 'triangle', 0.04],
  gate: [660, 0.3, 'triangle', 0.06],
  floor: [440, 0.35, 'triangle', 0.06],
  won: [990, 0.6, 'triangle', 0.07],
};

export class LanternAudio {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  // Browsers require a user gesture before audio; call on first input.
  wake() {
    if (!this.context) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) this.context = new Ctor();
    }
    if (this.context && this.context.state === 'suspended') {
      this.context.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  play(eventName) {
    if (this.muted || !this.context) return;
    const note = NOTES[eventName];
    if (!note) return;
    const [frequency, seconds, wave, gain] = note;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(frequency, now);
    if (eventName === 'coin' || eventName === 'key' || eventName === 'won') {
      osc.frequency.exponentialRampToValueAtTime(frequency * 1.5, now + seconds);
    }
    if (eventName === 'hurt' || eventName === 'wake') {
      osc.frequency.exponentialRampToValueAtTime(frequency * 0.6, now + seconds);
    }
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(amp).connect(this.context.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  playAll(events) {
    for (const eventName of events) {
      if (eventName !== 'step') this.play(eventName);
    }
  }
}
