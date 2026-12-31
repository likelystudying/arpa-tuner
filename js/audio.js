// Microphone in, reference notes and chime out.
import { windowFor } from './listener.js';

export class Audio {
  quietUntil = 0;

  async open() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch { /* older iOS */ }
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    const resumed = this.ctx.resume();
    if (!this.live) {
      this.stream?.getTracks().forEach((t) => t.stop());
      // Voice processing would bend and gate the harp's sound, so turn it off.
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.src?.disconnect();
      this.src = this.ctx.createMediaStreamSource(this.stream);
      this.hp = this.ctx.createBiquadFilter(); this.hp.type = 'highpass';
      this.lp = this.ctx.createBiquadFilter(); this.lp.type = 'lowpass';
      this.near = this.ctx.createAnalyser(); this.near.fftSize = 8192;
      this.raw = this.ctx.createAnalyser(); this.raw.fftSize = 8192;
      this.src.connect(this.hp).connect(this.lp).connect(this.near);
      this.src.connect(this.raw);
      this.a = new Float32Array(8192); this.b = new Float32Array(8192);
      if (this.freq) this.focus(this.freq);
    }
    await resumed;
  }

  // Sound only, no microphone. "playback" is also heard when the iPhone's
  // silent switch is on.
  async openOut() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iOS */ }
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    await this.ctx.resume();
    return this.ctx;
  }

  get live() { return this.stream?.getAudioTracks()[0]?.readyState === 'live'; }
  get running() { return this.live && this.ctx.state === 'running'; }
  get quiet() { return performance.now() < this.quietUntil; }
  hush(ms) { this.quietUntil = Math.max(this.quietUntil, performance.now() + ms); }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  focus(freq) {
    this.freq = freq;
    if (!this.hp) return;
    this.hp.frequency.value = Math.max(30, freq * 0.6);
    this.lp.frequency.value = Math.min(12000, freq * 8);
  }

  read() {
    this.near.getFloatTimeDomainData(this.a);
    this.raw.getFloatTimeDomainData(this.b);
    return { near: this.a.subarray(8192 - windowFor(this.freq)), raw: this.b, rate: this.ctx.sampleRate, t: performance.now() / 1000 };
  }

  #tone(freq, amp, at, life) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = this.ctx.currentTime + at;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + life);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + life);
  }

  // Bass notes are heard through their overtones on a phone speaker.
  playNote(freq) {
    const low = freq < 200;
    for (let h = 1; h <= (low ? 10 : 5); h++) {
      if (freq * h < 9000) this.#tone(freq * h, 0.35 / h ** (low ? 0.6 : 1.4) / (low ? 2 : 1), 0, 2.2 / h ** 0.4);
    }
    this.hush(2300);
  }

  chime() {
    this.#tone(1318.5, 0.16, 0, 0.35);
    this.#tone(1975.5, 0.14, 0.11, 0.5);
    this.hush(750);
  }
}
