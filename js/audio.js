// 全部由 WebAudio 合成，无外部音源文件（传统脚本）
(function () {
  'use strict';

class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.rub = null;
    this.lastTick = 0;
    this.lastRoll = 0;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.16;
    this.master.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 2);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.16;
  }

  noise(dur = 0.1, { freq = 1200, q = 0.8, gain = 0.2, type = 'bandpass' } = {}) {
    if (!this.ctx || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.03);
  }

  tick() {
    const now = performance.now();
    if (now - this.lastTick < 70) return;
    this.lastTick = now;
    this.noise(0.045, { freq: 2400, q: 1.4, gain: 0.1 });
  }

  roll() {
    const now = performance.now();
    if (now - this.lastRoll < 90) return;
    this.lastRoll = now;
    this.noise(0.08, { freq: 900, q: 0.7, gain: 0.06, type: 'lowpass' });
  }

  stamp() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.32);
    this.noise(0.08, { freq: 760, q: 0.7, gain: 0.1 });
  }

  paper() {
    this.noise(0.5, { freq: 1000, q: 0.5, gain: 0.16, type: 'highpass' });
    setTimeout(() => this.noise(0.3, { freq: 600, q: 0.6, gain: 0.1, type: 'highpass' }), 120);
  }

  peel() {
    this.noise(0.42, { freq: 700, q: 0.5, gain: 0.15, type: 'highpass' });
    setTimeout(() => this.noise(0.32, { freq: 1300, q: 0.4, gain: 0.1, type: 'highpass' }), 150);
    setTimeout(() => this.noise(0.26, { freq: 500, q: 0.6, gain: 0.11, type: 'highpass' }), 330);
  }

  rubStart() {
    if (!this.ctx || !this.noiseBuf || this.muted || this.rub) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1600;
    f.Q.value = 0.55;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
    this.rub = { src, g };
  }

  rubSet(v) {
    if (!this.rub || !this.ctx) return;
    this.rub.g.gain.setTargetAtTime(clamp(v, 0, 1) * 0.13, this.ctx.currentTime, 0.05);
  }

  rubStop() {
    if (!this.rub || !this.ctx) return;
    const { src, g } = this.rub;
    const now = this.ctx.currentTime;
    g.gain.setTargetAtTime(0, now, 0.05);
    try {
      src.stop(now + 0.26);
    } catch (e) {
      /* ignore */
    }
    this.rub = null;
  }

  stopAll() {
    this.rubStop();
  }
}

const sfx = new Sfx();

  window.sfx = sfx;
})();
