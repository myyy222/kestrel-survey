// WebAudio synthesis only — no sound files. Everything is guarded: in a
// headless run (screenshots) there may be no audio device at all.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.hum = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch { this.ctx = null; }
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* audio is decoration; never break the game */ }
  }

  ping() { this._tone(880, 0.5, 'sine', 0.12, 1760); }
  chime() { this._tone(660, 0.18, 'triangle', 0.14); setTimeout(() => this._tone(990, 0.3, 'triangle', 0.12), 90); }
  tick() { this._tone(1400, 0.05, 'square', 0.05); }
  hurt() { this._tone(140, 0.25, 'sawtooth', 0.16, 60); }
  dock() { this._tone(440, 0.15, 'sine', 0.1, 660); }
  buy() { this._tone(520, 0.1, 'triangle', 0.12); setTimeout(() => this._tone(780, 0.16, 'triangle', 0.1), 70); }
  alarm() { this._tone(220, 0.3, 'square', 0.06, 180); }
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 0.35, 'triangle', 0.12), i * 120));
  }

  thrust(on) {
    if (!this.ctx || this.muted) { this._stopHum(); return; }
    try {
      if (on && !this.hum) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.value = 55;
        g.gain.value = 0.035;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 220;
        o.connect(f).connect(g).connect(this.ctx.destination);
        o.start();
        this.hum = { o, g };
      } else if (!on && this.hum) {
        this._stopHum();
      }
    } catch { this._stopHum(); }
  }

  _stopHum() {
    if (!this.hum) return;
    try { this.hum.g.gain.setValueAtTime(0.0001, this.ctx.currentTime + 0.05); this.hum.o.stop(this.ctx.currentTime + 0.08); } catch { /* ignore */ }
    this.hum = null;
  }
}
