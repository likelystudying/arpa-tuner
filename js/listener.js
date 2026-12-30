// Turns a stream of audio into calm advice for one string at a time.
// No browser APIs here, so it can be tested with plain Node.
import { pitchNear, pitchAny, rms, RANGE } from './pitch.js';

export const windowFor = (freq) => (freq < 120 ? 8192 : 4096);
export const toleranceFor = (freq) => (freq < 110 ? 7 : 5);
const holdFor = (freq) => (freq > 900 ? 0.2 : 0.5);

const median = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];

export class Listener {
  noise = 0.002;
  constructor(freq) { this.setTarget(freq); }

  setTarget(freq) {
    this.freq = freq;
    this.tol = toleranceFor(freq);
    this.mute();
  }

  // Forget everything and wait for a fresh pluck, so that a string still
  // ringing from before is never judged as the new one.
  mute() {
    this.armed = false;
    this.pluckedAt = 0;
    this.energy = [];
    this.recent = [];
    this.goodTime = 0;
    this.far = 0;
    this.last = null;
  }

  // near: audio filtered around the target. raw: unfiltered audio.
  // Returns null when there is nothing new to say, else
  // { state: 'low' | 'high' | 'good' | 'done' | 'farLow' | 'farHigh', cents }
  feed(near, raw, rate, t) {
    const span = Math.min(near.length, this.freq < 120 ? 2048 : 1024);
    const e = Math.max(rms(near, near.length - span), rms(raw, raw.length - span) * 0.7);
    this.noise = Math.min(0.01, e < this.noise ? e : this.noise * 1.01 + 1e-6);
    const gate = Math.max(0.0012, 2.5 * this.noise);

    const before = this.energy.length ? Math.min(...this.energy) : Infinity;
    this.energy.push(e);
    if (this.energy.length > 5) this.energy.shift();
    if (e > gate && e > 1.8 * before) {
      if (!this.armed || t - this.pluckedAt > 0.25) {
        this.pluckedAt = t;
        this.recent = [];
        this.far = 0;
      }
      this.armed = true;
    }
    const dt = this.last === null ? 0 : Math.min(0.1, t - this.last);
    this.last = t;
    if (!this.armed || e < gate * 0.5) return null;
    // Let the pluck fill the window; the first instant is always sharp.
    if (t - this.pluckedAt < near.length / rate + 0.03) return null;

    const p = pitchNear(near, rate, this.freq);
    if (!p) return this.#farAway(raw, rate);
    this.far = 0;
    this.recent.push(p.cents);
    if (this.recent.length > 5) this.recent.shift();
    if (this.recent.length < 3) return null;

    const cents = median(this.recent);
    const off = Math.abs(cents);
    if (off <= this.tol) {
      this.goodTime += dt;
      return { state: this.goodTime >= holdFor(this.freq) ? 'done' : 'good', cents };
    }
    if (off > this.tol * 1.6) this.goodTime = 0;
    return { state: cents < 0 ? 'low' : 'high', cents };
  }

  #farAway(raw, rate) {
    const f = pitchAny(raw, rate);
    if (!f) return null;
    const cents = 1200 * Math.log2(f / this.freq);
    if (Math.abs(cents) < RANGE) return null;
    if (++this.far < 4) return null;
    return { state: cents < 0 ? 'farLow' : 'farHigh', cents };
  }
}
