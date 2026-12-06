// Fully synthesised audio (Web Audio API). No samples: every effect, ambience bed
// and creature voice is generated at run time. The SFX bus runs through a
// bit-reducer and low-pass to imitate 1990s console sample compression.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.volumes = { master: 0.85, sfx: 0.9, music: 0.55, voice: 1 };
    this.amb = null;
    this.ambName = null;
    this.ducked = false;
  }

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(c.destination);
    this.master = c.createGain(); this.master.connect(comp);
    this.sfx = c.createGain();
    const crush = c.createWaveShaper(); crush.curve = AudioEngine.crushCurve(7.5);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 10500;
    this.sfx.connect(crush); crush.connect(lp); lp.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    this.ambBus = c.createGain(); this.ambBus.connect(this.master);
    this.voiceBus = c.createGain(); this.voiceBus.connect(this.master);
    this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(2.6, 2.6);
    const wet = c.createGain(); wet.gain.value = 0.55;
    this.reverb.connect(wet); wet.connect(this.master);
    this.send = c.createGain(); this.send.gain.value = 0.35; this.send.connect(this.reverb);
    this.noise = this.makeNoise(3);
    this.applyVolumes();
    if (this.ambName) { const n = this.ambName; this.ambName = null; this.ambience(n); }
    this.onUnlock?.();
  }

  static crushCurve(bits) {
    const n = 4096, curve = new Float32Array(n), steps = Math.pow(2, bits);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.round(x * steps) / steps; }
    return curve;
  }

  static driveCurve(k) {
    const n = 1024, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x)); }
    return curve;
  }

  makeNoise(sec) {
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  impulse(sec, decay) {
    const c = this.ctx, len = (c.sampleRate * sec) | 0, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 400 ? i / 400 : 1);
    }
    return b;
  }

  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, v = this.volumes, d = this.ducked ? 0.45 : 1;
    this.master.gain.setTargetAtTime(v.master, t, 0.05);
    this.sfx.gain.setTargetAtTime(v.sfx, t, 0.05);
    this.music.gain.setTargetAtTime(v.music * d, t, 0.15);
    this.ambBus.gain.setTargetAtTime(v.sfx * 0.8 * d, t, 0.15);
    this.voiceBus.gain.setTargetAtTime(v.voice, t, 0.05);
  }

  duck(on) { this.ducked = on; this.applyVolumes(); }

  get now() { return this.ctx.currentTime; }

  _out(dest, { pan = 0, rev = 0 } = {}) {
    const c = this.ctx;
    let node = dest || this.sfx;
    if (rev > 0) {
      const split = c.createGain(); const s = c.createGain(); s.gain.value = rev;
      split.connect(node); split.connect(s); s.connect(this.send); node = split;
    }
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(node); node = p; }
    return node;
  }

  env(g, t, a, peak, d, sustain = 0) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + d);
  }

  /** Filtered noise burst. */
  burst({ t = 0, dur = 0.2, a = 0.002, gain = 0.5, type = 'lowpass', f = 2000, f1, q = 0.8, pan = 0, rev = 0, rate = 1, dest } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (f1) fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = c.createGain(); this.env(g, t0, a, gain, dur);
    s.connect(fl); fl.connect(g); g.connect(this._out(dest, { pan, rev }));
    s.start(t0, Math.random() * 2); s.stop(t0 + a + dur + 0.05);
  }

  /** Oscillator with pitch glide. */
  tone({ t = 0, dur = 0.2, a = 0.005, gain = 0.3, type = 'sine', f = 440, f1, pan = 0, rev = 0, lp, dest, vib = 0, vibF = 6 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + t;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vibF; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + dur + 0.2); }
    const g = c.createGain(); this.env(g, t0, a, gain, dur);
    let n = o;
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
    n.connect(g); g.connect(this._out(dest, { pan, rev }));
    o.start(t0); o.stop(t0 + a + dur + 0.05);
  }

  /** Formant-filtered growl: the basis of creature voices. */
  voice({ t = 0, dur = 1, f = 90, f1, formants = [600, 1000], formants1, gain = 0.3, pan = 0, rev = 0.5, rough = 0, vib = 4, vibF = 5, breath = 0.2, dest } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t0 = c.currentTime + t;
    const out = c.createGain(); this.env(out, t0, dur * 0.18, gain, dur * 0.82);
    out.connect(this._out(dest, { pan, rev }));
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t0);
    if (f1) o.frequency.linearRampToValueAtTime(f1, t0 + dur);
    const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vibF; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency);
    const src = c.createGain(); o.connect(src);
    const nz = c.createBufferSource(); nz.buffer = this.noise; nz.loop = true; const ng = c.createGain(); ng.gain.value = breath; nz.connect(ng); ng.connect(src);
    let head = src;
    if (rough) {
      const am = c.createGain(); am.gain.value = 1 - rough * 0.5;
      const r = c.createOscillator(); r.type = 'square'; r.frequency.value = 23 + Math.random() * 14; const rg = c.createGain(); rg.gain.value = rough * 0.5;
      r.connect(rg); rg.connect(am.gain); src.connect(am); head = am; r.start(t0); r.stop(t0 + dur + 0.1);
    }
    formants.forEach((fm, i) => {
      const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.setValueAtTime(fm, t0); b.Q.value = 5 + i * 2;
      if (formants1) b.frequency.linearRampToValueAtTime(formants1[i], t0 + dur);
      const g = c.createGain(); g.gain.value = 2.2 / (i + 1);
      head.connect(b); b.connect(g); g.connect(out);
    });
    o.start(t0); l.start(t0); nz.start(t0, Math.random());
    o.stop(t0 + dur + 0.1); l.stop(t0 + dur + 0.1); nz.stop(t0 + dur + 0.1);
  }

  // ---------------------------------------------------------------- effects
  play(name, o = {}) {
    if (!this.ctx) return;
    const pan = o.pan || 0, k = o.gain ?? 1, R = Math.random;
    const B = (p) => this.burst({ pan, ...p, gain: (p.gain ?? 0.5) * k });
    const T = (p) => this.tone({ pan, ...p, gain: (p.gain ?? 0.3) * k });
    const Vx = (p) => this.voice({ pan, ...p, gain: (p.gain ?? 0.3) * k });
    switch (name) {
      case 'step': {
        const s = o.surface || 'marble';
        if (s === 'marble') { B({ dur: 0.07, f: 1900 + R() * 500, type: 'bandpass', q: 1.2, gain: 0.22, rev: 0.45 }); T({ dur: 0.05, f: 130, f1: 70, gain: 0.16 }); }
        else if (s === 'wood') { T({ dur: 0.09, f: 190 + R() * 40, f1: 80, type: 'triangle', gain: 0.24, rev: 0.2 }); B({ dur: 0.05, f: 900, gain: 0.14 }); }
        else if (s === 'metal') { T({ dur: 0.16, f: 420 + R() * 90, f1: 380, type: 'square', gain: 0.045, lp: 1800, rev: 0.5 }); B({ dur: 0.06, f: 3200, type: 'bandpass', gain: 0.13 }); }
        else if (s === 'carpet') B({ dur: 0.08, f: 420, gain: 0.2 });
        else if (s === 'water') { B({ dur: 0.2, f: 1400, f1: 500, type: 'bandpass', gain: 0.26 }); }
        else { B({ dur: 0.07, f: 800, gain: 0.26, rev: 0.25 }); T({ dur: 0.05, f: 95, f1: 55, gain: 0.16 }); }
        break;
      }
      case 'pistol': B({ dur: 0.22, f: 5200, f1: 500, gain: 1.15, rev: 0.7 }); T({ dur: 0.14, f: 210, f1: 42, type: 'triangle', gain: 0.9 }); B({ dur: 0.03, f: 6500, type: 'highpass', gain: 0.5 }); this.burst({ t: 0.38 + R() * 0.15, dur: 0.05, f: 7200, type: 'bandpass', q: 9, gain: 0.07, pan }); break;
      case 'shotgun': B({ dur: 0.55, f: 3400, f1: 180, gain: 1.5, rev: 0.9 }); T({ dur: 0.35, f: 130, f1: 28, type: 'sawtooth', gain: 0.75, lp: 600 }); B({ t: 0.55, dur: 0.08, f: 1700, type: 'bandpass', q: 3, gain: 0.4 }); B({ t: 0.76, dur: 0.09, f: 2400, type: 'bandpass', q: 4, gain: 0.45 }); break;
      case 'magnum': B({ dur: 0.65, f: 4200, f1: 150, gain: 1.6, rev: 1 }); T({ dur: 0.45, f: 100, f1: 22, type: 'sine', gain: 1.1 }); B({ dur: 0.05, f: 7800, type: 'highpass', gain: 0.7 }); break;
      case 'dry': B({ dur: 0.035, f: 3300, type: 'bandpass', q: 6, gain: 0.4 }); break;
      case 'reload': B({ dur: 0.05, f: 1900, type: 'bandpass', q: 5, gain: 0.36 }); B({ t: 0.42, dur: 0.07, f: 1100, type: 'bandpass', q: 3, gain: 0.4 }); B({ t: 0.74, dur: 0.05, f: 3100, type: 'bandpass', q: 5, gain: 0.42 }); break;
      case 'shell': B({ dur: 0.05, f: 1500, type: 'bandpass', q: 5, gain: 0.34 }); T({ t: 0.04, dur: 0.05, f: 900, f1: 600, type: 'square', gain: 0.05 }); break;
      case 'pump': B({ dur: 0.09, f: 1500, type: 'bandpass', q: 3, gain: 0.45 }); B({ t: 0.2, dur: 0.1, f: 2200, type: 'bandpass', q: 4, gain: 0.5 }); break;
      case 'swish': B({ dur: 0.18, a: 0.07, f: 700, f1: 3500, type: 'bandpass', q: 2, gain: 0.26 }); break;
      case 'flesh': B({ dur: 0.13, f: 950, f1: 180, gain: 0.62 }); T({ dur: 0.1, f: 140, f1: 55, gain: 0.35 }); break;
      case 'burst': B({ dur: 0.4, f: 2200, f1: 120, gain: 1 }); B({ t: 0.05, dur: 0.3, f: 600, type: 'bandpass', gain: 0.6 }); break;
      case 'moan': Vx({ dur: 1.4 + R(), f: 72 + R() * 34, f1: 58 + R() * 30, formants: [420 + R() * 200, 850 + R() * 250], formants1: [520, 760], rough: 0.5, gain: 0.34 }); break;
      case 'snarl': Vx({ dur: 0.65, f: 130 + R() * 40, f1: 80, formants: [700, 1500, 2500], rough: 0.9, gain: 0.42, breath: 0.5 }); break;
      case 'bite': B({ dur: 0.12, f: 1500, f1: 200, gain: 0.8 }); B({ t: 0.1, dur: 0.25, f: 520, type: 'bandpass', gain: 0.55 }); Vx({ dur: 0.5, f: 110, formants: [650, 1100], rough: 0.8, gain: 0.3 }); break;
      case 'zdie': Vx({ dur: 1.5, f: 110, f1: 40, formants: [600, 1000], formants1: [250, 600], rough: 0.7, gain: 0.34, breath: 0.6 }); break;
      case 'thud': T({ dur: 0.24, f: 92, f1: 32, gain: 0.75, rev: 0.4 }); B({ dur: 0.18, f: 420, gain: 0.5, rev: 0.3 }); break;
      case 'keen': Vx({ dur: 1.9, f: 520, f1: 940, formants: [1300, 2600, 3600], formants1: [1900, 3100, 4100], rough: 0.65, vib: 55, vibF: 11, gain: 0.5, breath: 0.8, rev: 0.9 }); T({ dur: 1.7, f: 1180, f1: 2100, type: 'sawtooth', gain: 0.07, vib: 90, vibF: 17, rev: 0.8 }); break;
      case 'clicks': for (let i = 0; i < 7; i++) B({ t: i * 0.055 + R() * 0.03, dur: 0.02, f: 1600 + R() * 1500, type: 'bandpass', q: 12, gain: 0.35, rev: 0.6 }); break;
      case 'roar': Vx({ dur: 2.4, f: 68, f1: 44, formants: [380, 720, 1900], formants1: [620, 1100, 1500], rough: 0.85, gain: 0.72, breath: 0.9, rev: 0.9 }); T({ dur: 2, f: 46, f1: 30, type: 'sawtooth', gain: 0.35, lp: 300 }); break;
      case 'bossStep': T({ dur: 0.32, f: 70, f1: 24, gain: 0.8, rev: 0.4 }); B({ dur: 0.2, f: 260, gain: 0.4 }); break;
      case 'slam': T({ dur: 0.7, f: 85, f1: 20, gain: 1.2, rev: 0.7 }); B({ dur: 0.55, f: 1200, f1: 90, gain: 1.1, rev: 0.7 }); break;
      case 'squelch': B({ dur: 0.35, f: 380, f1: 1400, type: 'bandpass', q: 4, gain: 0.5 }); B({ t: 0.1, dur: 0.25, f: 900, f1: 240, type: 'bandpass', q: 6, gain: 0.35 }); break;
      case 'door': B({ dur: 0.07, f: 1800, type: 'bandpass', q: 4, gain: 0.45, rev: 0.4 }); Vx({ t: 0.18, dur: 1.15, f: 38, f1: 62, formants: [720, 1650, 2400], formants1: [980, 1300, 2900], rough: 0.35, vib: 11, vibF: 3, breath: 0.12, gain: 0.2 }); T({ t: 1.45, dur: 0.35, f: 90, f1: 35, gain: 0.7, rev: 0.7 }); B({ t: 1.45, dur: 0.16, f: 700, gain: 0.5, rev: 0.7 }); break;
      case 'locked': for (let i = 0; i < 3; i++) B({ t: i * 0.11, dur: 0.05, f: 1250, type: 'bandpass', q: 5, gain: 0.45, rev: 0.3 }); break;
      case 'unlock': B({ dur: 0.04, f: 3400, type: 'bandpass', q: 8, gain: 0.4 }); B({ t: 0.2, dur: 0.09, f: 1300, type: 'bandpass', q: 4, gain: 0.6, rev: 0.5 }); T({ t: 0.2, dur: 0.2, f: 220, f1: 110, type: 'square', gain: 0.08, lp: 900 }); break;
      case 'item': T({ dur: 0.18, f: 740, type: 'triangle', gain: 0.2 }); T({ t: 0.08, dur: 0.3, f: 1110, type: 'triangle', gain: 0.18, rev: 0.4 }); break;
      case 'key': [660, 880, 1320].forEach((f, i) => T({ t: i * 0.09, dur: 0.4, f, type: 'triangle', gain: 0.16, rev: 0.6 })); break;
      case 'ui': T({ dur: 0.045, f: 880, type: 'square', gain: 0.045, lp: 3000 }); break;
      case 'ok': T({ dur: 0.07, f: 620, type: 'square', gain: 0.07, lp: 2600 }); T({ t: 0.055, dur: 0.1, f: 930, type: 'square', gain: 0.06, lp: 2600 }); break;
      case 'cancel': T({ dur: 0.09, f: 520, f1: 300, type: 'square', gain: 0.07, lp: 2000 }); break;
      case 'deny': T({ dur: 0.22, f: 130, type: 'sawtooth', gain: 0.14, lp: 800 }); break;
      case 'heart': T({ dur: 0.12, f: 62, f1: 40, gain: 0.55 }); T({ t: 0.2, dur: 0.14, f: 54, f1: 34, gain: 0.4 }); break;
      case 'glass': for (let i = 0; i < 22; i++) T({ t: R() * 0.45, dur: 0.05 + R() * 0.2, f: 2100 + R() * 5200, type: 'triangle', gain: 0.07, rev: 0.4 }); B({ dur: 0.35, f: 4200, type: 'highpass', gain: 0.75, rev: 0.5 }); break;
      case 'thunder': B({ t: 0.05, dur: 2.8, a: 0.06, f: 900, f1: 55, gain: 0.95, rev: 0.6 }); B({ t: 0.4, dur: 2.2, a: 0.2, f: 220, gain: 0.6 }); break;
      case 'radio': B({ dur: 0.13, f: 2100, type: 'bandpass', q: 1.2, gain: 0.34 }); T({ dur: 0.05, f: 1250, type: 'square', gain: 0.05 }); break;
      case 'bell': { const f0 = o.f || 196; [[0.5, 0.5], [1, 0.42], [1.19, 0.3], [1.5, 0.2], [2, 0.26], [2.74, 0.14], [3.76, 0.08], [4.07, 0.05]].forEach(([m, g], i) => T({ dur: 5.5 - i * 0.45, f: f0 * m * (1 + (R() - 0.5) * 0.004), gain: g * 0.55, rev: 0.8 })); B({ dur: 0.06, f: 2600, type: 'bandpass', gain: 0.4 }); break; }
      case 'power': T({ dur: 1.9, a: 1.2, f: 28, f1: 120, type: 'sawtooth', gain: 0.3, lp: 700, rev: 0.4 }); T({ t: 0.4, dur: 1.6, a: 1, f: 56, f1: 240, type: 'square', gain: 0.07, lp: 900 }); B({ t: 1.9, dur: 0.15, f: 1900, type: 'bandpass', gain: 0.6, rev: 0.6 }); break;
      case 'steam': B({ dur: 1.1, a: 0.04, f: 4200, type: 'highpass', gain: 0.35, rev: 0.3 }); break;
      case 'valve': Vx({ dur: 0.4, f: 190, f1: 240, formants: [1800, 3100], gain: 0.13, rough: 0.2, breath: 0.1 }); B({ t: 0.36, dur: 0.05, f: 900, type: 'bandpass', gain: 0.3 }); break;
      case 'dial': B({ dur: 0.025, f: 2900, type: 'bandpass', q: 10, gain: 0.45 }); break;
      case 'safe': B({ dur: 0.12, f: 900, type: 'bandpass', q: 3, gain: 0.7, rev: 0.4 }); T({ t: 0.1, dur: 0.6, f: 150, f1: 70, type: 'sawtooth', gain: 0.15, lp: 500, rev: 0.5 }); break;
      case 'drawer': B({ dur: 0.45, a: 0.1, f: 600, f1: 1100, type: 'bandpass', q: 2, gain: 0.36 }); T({ t: 0.48, dur: 0.16, f: 105, f1: 60, gain: 0.5, rev: 0.4 }); break;
      case 'tape': B({ dur: 0.06, f: 2000, type: 'bandpass', q: 4, gain: 0.45 }); B({ t: 0.18, dur: 1.4, a: 0.1, f: 5200, type: 'bandpass', q: 1.5, gain: 0.07 }); for (let i = 0; i < 9; i++) B({ t: 0.25 + i * 0.13, dur: 0.025, f: 1500, type: 'bandpass', q: 6, gain: 0.18 }); B({ t: 1.65, dur: 0.07, f: 1700, type: 'bandpass', q: 4, gain: 0.5 }); break;
      case 'spray': B({ dur: 0.85, a: 0.03, f: 5400, type: 'highpass', gain: 0.25 }); break;
      case 'heal': [523, 659, 784].forEach((f, i) => T({ t: i * 0.1, dur: 0.55, f, gain: 0.12, rev: 0.6 })); break;
      case 'solve': [392, 523, 622, 784].forEach((f, i) => T({ t: i * 0.14, dur: 0.9, f, type: 'triangle', gain: 0.17, rev: 0.7 })); break;
      case 'hurt': Vx({ dur: 0.32, f: 290, f1: 200, formants: [850, 1400, 2800], gain: 0.26, rough: 0.2, rev: 0.2, vib: 8 }); break;
      case 'death': Vx({ dur: 1.5, f: 300, f1: 120, formants: [800, 1300, 2700], formants1: [400, 900, 2400], gain: 0.3, breath: 0.5 }); break;
      case 'gate': for (let i = 0; i < 14; i++) B({ t: i * 0.11, dur: 0.07, f: 700 + R() * 600, type: 'bandpass', q: 4, gain: 0.4, rev: 0.4 }); T({ t: 1.6, dur: 0.4, f: 80, f1: 30, gain: 0.8, rev: 0.6 }); break;
      case 'stinger': [58, 61.7, 87, 92.5].forEach((f) => T({ dur: 2.2, a: 0.01, f, type: 'sawtooth', gain: 0.13, lp: 1400, rev: 0.7 })); [1244, 1318, 1865].forEach((f) => T({ dur: 1.1, f, type: 'sawtooth', gain: 0.045, vib: 14, rev: 0.7 })); B({ dur: 0.5, f: 3000, f1: 200, gain: 0.55, rev: 0.7 }); break;
      case 'rifle': break;
      default: break;
    }
  }

  // ---------------------------------------------------------------- ambience
  _loop(nodes, { f, type = 'lowpass', q = 0.7, gain, rate = 1, lfo, lfoDepth }, out) {
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = rate;
    const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(fl); fl.connect(g); g.connect(out); s.start(0, Math.random() * 2); nodes.push(s);
    if (lfo) { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = lfo; og.gain.value = lfoDepth; o.connect(og); og.connect(fl.frequency); o.start(); nodes.push(o); }
  }

  _drone(nodes, f, gain, out, type = 'sine', lp = 400) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
    o.type = type; o.frequency.value = f; g.gain.value = gain; fl.frequency.value = lp;
    o.connect(fl); fl.connect(g); g.connect(out); o.start(); nodes.push(o);
  }

  ambience(name) {
    if (this.ambName === name) return;
    this.ambName = name;
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (this.amb) {
      const old = this.amb;
      old.out.gain.setTargetAtTime(0.0001, t, 0.35);
      setTimeout(() => { old.nodes.forEach((n) => { try { n.stop(); } catch (e) { /* done */ } }); old.timers.forEach(clearInterval); old.out.disconnect(); }, 1600);
      this.amb = null;
    }
    if (!name) return;
    const out = c.createGain(); out.gain.value = 0.0001; out.connect(this.ambBus);
    out.gain.setTargetAtTime(1, t, 0.6);
    const nodes = [], timers = [];
    const every = (ms, jitter, fn) => { const loop = () => { if (!this.amb || this.amb.out !== out) return; fn(); timers.push(setTimeout(loop, ms + Math.random() * jitter)); }; timers.push(setTimeout(loop, ms * 0.6)); };
    this.amb = { out, nodes, timers };
    const drip = () => this.tone({ dur: 0.09, f: 900 + Math.random() * 900, f1: 1900 + Math.random() * 900, gain: 0.07, rev: 1, pan: Math.random() * 2 - 1, dest: this.ambBus });
    const creak = () => this.voice({ dur: 0.9, f: 40 + Math.random() * 20, f1: 55, formants: [500 + Math.random() * 500, 1500], gain: 0.045, rough: 0.2, pan: Math.random() * 2 - 1, rev: 1, dest: this.ambBus });
    const farMoan = () => this.voice({ dur: 2.2, f: 66 + Math.random() * 30, f1: 52, formants: [350, 700], gain: 0.07, rough: 0.4, pan: Math.random() * 2 - 1, rev: 1.4, dest: this.ambBus });
    switch (name) {
      case 'rain':
        this._loop(nodes, { f: 5200, type: 'lowpass', gain: 0.17 }, out); this._loop(nodes, { f: 700, type: 'bandpass', gain: 0.14, rate: 0.7 }, out);
        this._drone(nodes, 44, 0.05, out); every(9000, 12000, () => this.play('thunder', { gain: 0.45 })); break;
      case 'hall':
        this._drone(nodes, 49, 0.07, out); this._drone(nodes, 49.45, 0.07, out); this._loop(nodes, { f: 280, gain: 0.1, lfo: 0.07, lfoDepth: 130 }, out); this._loop(nodes, { f: 4800, gain: 0.018 }, out);
        every(5200, 8000, creak); every(15000, 16000, farMoan); break;
      case 'office':
        this._drone(nodes, 58, 0.045, out); this._loop(nodes, { f: 210, gain: 0.1 }, out); this._loop(nodes, { f: 3800, gain: 0.012 }, out);
        every(1000, 0, () => this.burst({ dur: 0.02, f: 3300, type: 'bandpass', q: 12, gain: 0.07, rev: 0.4, dest: this.ambBus })); every(8000, 9000, creak); break;
      case 'basement':
        this._drone(nodes, 41, 0.1, out, 'sawtooth', 130); this._drone(nodes, 82.4, 0.025, out, 'sawtooth', 220); this._loop(nodes, { f: 150, gain: 0.25, lfo: 0.23, lfoDepth: 70 }, out);
        every(2600, 4200, drip); every(7000, 8000, () => this.burst({ dur: 0.6, f: 3800, type: 'highpass', gain: 0.07, rev: 0.7, dest: this.ambBus })); every(11000, 9000, () => this.tone({ dur: 1.2, f: 220 + Math.random() * 60, f1: 200, type: 'triangle', gain: 0.07, rev: 1.2, dest: this.ambBus })); break;
      case 'morgue':
        this._drone(nodes, 100, 0.025, out, 'square', 260); this._drone(nodes, 50, 0.07, out); this._loop(nodes, { f: 900, type: 'bandpass', q: 3, gain: 0.025 }, out);
        every(1900, 2600, drip); every(13000, 9000, creak); break;
      case 'roof':
        this._loop(nodes, { f: 520, type: 'bandpass', q: 1.4, gain: 0.34, lfo: 0.13, lfoDepth: 270 }, out); this._loop(nodes, { f: 5600, gain: 0.1 }, out); this._drone(nodes, 37, 0.09, out);
        every(10000, 9000, () => this.play('thunder', { gain: 0.5 })); break;
      case 'safe':
        this._drone(nodes, 65.4, 0.025, out); this._loop(nodes, { f: 3400, gain: 0.008 }, out); break;
      case 'dawn':
        this._loop(nodes, { f: 380, gain: 0.18, lfo: 0.1, lfoDepth: 120 }, out); break;
      default: break;
    }
  }

  /** Continuous helicopter rotor; returns a handle with set(level) and stop(). */
  rotor() {
    if (!this.ctx) return { set() {}, stop() {} };
    const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(this.sfx);
    const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    const am = c.createGain(); am.gain.value = 0.5;
    const l = c.createOscillator(); l.type = 'sawtooth'; l.frequency.value = 12.5; const lg = c.createGain(); lg.gain.value = 0.5; l.connect(lg); lg.connect(am.gain);
    s.connect(f); f.connect(am); am.connect(g); s.start(); l.start();
    return { set: (v) => g.gain.setTargetAtTime(v, c.currentTime, 0.4), stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.3); setTimeout(() => { try { s.stop(); l.stop(); } catch (e) { /* done */ } }, 1500); } };
  }
}
