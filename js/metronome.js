// Clicks are placed on the audio clock ahead of time, so they stay steady
// even when the page is busy. Screen timers are never used for the beat.
export const BPM = { min: 30, max: 220 };
export const BEATS = [2, 3, 4, 6];
export const clampBpm = (v) => Math.min(BPM.max, Math.max(BPM.min, Math.round(v)));

export class Metronome {
  bpm = 80; beats = 3; on = false;
  constructor(isHidden = () => false) { this.isHidden = isHidden; }

  start(ctx) {
    this.stop();
    this.ctx = ctx;
    this.on = true;
    this.beat = 0;
    this.shown = [];
    this.next = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() { clearInterval(this.timer); this.on = false; }

  setBeats(n) { this.beats = n; this.beat = 0; }

  tick() {
    // Browsers slow down timers in hidden tabs, so queue further ahead there.
    const now = this.ctx.currentTime, until = now + (this.isHidden() ? 1.6 : 0.12);
    if (this.next < now) this.next = now + 0.05; // after a pause, do not rush to catch up
    while (this.next < until) {
      this.click(this.next, this.beat);
      this.shown.push({ time: this.next, beat: this.beat });
      this.beat = (this.beat + 1) % this.beats;
      this.next += 60 / this.bpm;
    }
  }

  // The beat to light up now, or null if it has not changed.
  due() {
    const t = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    let b = null;
    while (this.shown.length && this.shown[0].time <= t) b = this.shown.shift().beat;
    return b;
  }

  // Woodblock-like knock: high for "one", middle for four of six, else low.
  click(time, beat) {
    const strong = beat === 0, middle = this.beats === 6 && beat === 3;
    const f = strong ? 1900 : middle ? 1500 : 1150;
    for (const [mul, amp, life] of [[1, strong ? 0.9 : 0.6, 0.07], [2.7, strong ? 0.3 : 0.15, 0.025]]) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.frequency.value = f * mul;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(amp, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + life);
      o.connect(g).connect(this.ctx.destination);
      o.start(time); o.stop(time + life + 0.01);
    }
  }
}

// Speed from tapping. Returns null until there are two taps in a row.
export class Tapper {
  taps = [];
  tap(ms) {
    if (this.taps.length && ms - this.taps.at(-1) > 2200) this.taps = [];
    this.taps.push(ms);
    if (this.taps.length > 5) this.taps.shift();
    if (this.taps.length < 2) return null;
    return clampBpm((60000 * (this.taps.length - 1)) / (ms - this.taps[0]));
  }
}
