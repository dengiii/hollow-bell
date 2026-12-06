// A tiny step sequencer with synthesised instruments, and the original score.
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function seq(str, step, dur, vel = 1) {
  // "62 . 65 69" -> notes on a grid; '.' is a rest.
  return str.trim().split(/\s+/).map((tok, i) => (tok === '.' ? null : [i * step, Number(tok), dur, vel])).filter(Boolean);
}
const chord = (beat, notes, dur, vel = 1) => notes.map((n) => [beat, n, dur, vel]);

export const TRACKS = {
  title: {
    bpm: 58, beats: 32,
    parts: [
      { inst: 'pad', notes: [...chord(0, [38, 50, 57, 65], 8), ...chord(8, [34, 46, 53, 62], 8), ...chord(16, [36, 48, 55, 63], 8), ...chord(24, [33, 45, 52, 61], 8)] },
      { inst: 'bell', notes: [[0, 74, 4, 0.8], [5, 77, 2, 0.5], [7, 76, 3, 0.5], [12, 69, 4, 0.6], [16, 75, 4, 0.7], [21, 74, 2, 0.4], [23, 72, 2, 0.4], [28, 73, 4, 0.7]] },
      { inst: 'sub', notes: [[0, 26, 7, 1], [8, 22, 7, 1], [16, 24, 7, 1], [24, 21, 7, 1]] },
    ],
  },
  safe: {
    bpm: 72, beats: 48,
    parts: [
      { inst: 'keys', notes: [...seq('53 60 65 69 65 60 52 60 64 67 64 60 50 57 62 65 62 57 46 53 58 62 58 53 55 58 62 67 62 58 48 55 60 64 60 55 53 60 65 69 65 60 53 60 65 69 72 69', 1, 2.4, 0.45)] },
      { inst: 'keys', notes: [[0, 77, 3, 0.8], [3, 76, 1, 0.6], [4, 72, 2, 0.6], [6, 76, 4, 0.7], [10, 74, 2, 0.5], [12, 74, 3, 0.7], [15, 72, 1, 0.5], [16, 69, 2, 0.6], [18, 70, 4, 0.7], [22, 69, 2, 0.5], [24, 74, 3, 0.7], [27, 70, 3, 0.6], [30, 72, 4, 0.7], [34, 67, 2, 0.5], [36, 69, 3, 0.7], [39, 72, 3, 0.6], [42, 77, 6, 0.6]] },
      { inst: 'pad', notes: [...chord(0, [53, 60, 65], 6, 0.35), ...chord(6, [52, 60, 64], 6, 0.35), ...chord(12, [50, 57, 62], 6, 0.35), ...chord(18, [46, 53, 58], 6, 0.35), ...chord(24, [55, 58, 62], 6, 0.35), ...chord(30, [48, 55, 60], 6, 0.35), ...chord(36, [53, 60, 65], 12, 0.35)] },
    ],
  },
  tension: {
    bpm: 66, beats: 64,
    parts: [
      { inst: 'strings', notes: [[0, 38, 14, 0.5], [16, 39, 14, 0.45], [32, 38, 14, 0.5], [48, 44, 14, 0.4], [20, 63, 10, 0.18], [52, 62, 10, 0.16]] },
      { inst: 'keys', notes: [[9, 86, 3, 0.2], [11, 85, 4, 0.16], [27, 80, 4, 0.18], [41, 87, 2, 0.14], [42.5, 86, 4, 0.2], [59, 68, 5, 0.18]] },
      { inst: 'sub', notes: [[0, 26, 2, 0.7], [1, 26, 2, 0.5], [32, 27, 2, 0.7], [33, 27, 2, 0.5]] },
    ],
  },
  boss: {
    bpm: 148, beats: 32,
    parts: [
      { inst: 'bass', notes: [...seq('36 36 48 36 36 47 36 36 36 36 48 36 42 41 39 37', 0.5, 0.42, 0.9), ...seq('36 36 48 36 36 47 36 36 44 44 56 44 43 43 55 43', 0.5, 0.42, 0.9).map((n) => [n[0] + 8, n[1], n[2], n[3]]), ...seq('34 34 46 34 34 45 34 34 34 34 46 34 40 39 37 35', 0.5, 0.42, 0.9).map((n) => [n[0] + 16, n[1], n[2], n[3]]), ...seq('32 32 44 32 32 43 32 32 31 31 43 31 31 43 42 41', 0.5, 0.42, 0.9).map((n) => [n[0] + 24, n[1], n[2], n[3]])] },
      { inst: 'brass', notes: [...chord(0, [60, 63, 66], 0.7, 0.8), ...chord(3, [60, 63, 66], 0.4, 0.5), ...chord(7, [61, 64, 67], 0.8, 0.7), ...chord(12, [60, 63, 68], 2.5, 0.6), ...chord(16, [58, 61, 64], 0.7, 0.8), ...chord(19, [58, 61, 64], 0.4, 0.5), ...chord(24, [56, 60, 63], 3, 0.7), ...chord(28, [55, 59, 62, 65], 3.6, 0.85)] },
      { inst: 'strings', notes: [...seq('72 75 78 75 72 75 78 75 73 76 79 76 73 76 79 76', 0.25, 0.22, 0.35).map((n) => [n[0] + 4, n[1], n[2], n[3]]), ...seq('70 73 76 73 70 73 76 73 68 72 75 72 68 72 75 72', 0.25, 0.22, 0.35).map((n) => [n[0] + 20, n[1], n[2], n[3]])] },
      { inst: 'kick', notes: Array.from({ length: 32 }, (_, i) => [i, 36, 0.3, i % 4 === 0 ? 1 : 0.55]).concat([[3.5, 36, 0.2, 0.6], [11.5, 36, 0.2, 0.6], [19.5, 36, 0.2, 0.6], [27.5, 36, 0.2, 0.7]]) },
      { inst: 'snare', notes: Array.from({ length: 16 }, (_, i) => [i * 2 + 1, 38, 0.2, 0.7]).concat([[30.5, 38, 0.1, 0.5], [31.5, 38, 0.1, 0.8]]) },
      { inst: 'hat', notes: Array.from({ length: 64 }, (_, i) => [i * 0.5, 42, 0.05, i % 2 ? 0.5 : 0.25]) },
    ],
  },
  ending: {
    bpm: 70, beats: 32,
    parts: [
      { inst: 'pad', notes: [...chord(0, [50, 57, 62, 66], 8, 0.7), ...chord(8, [43, 55, 59, 62], 8, 0.7), ...chord(16, [47, 54, 59, 62], 8, 0.7), ...chord(24, [45, 57, 61, 64], 8, 0.7)] },
      { inst: 'keys', notes: [[0, 74, 2, 0.8], [2, 78, 2, 0.7], [4, 81, 4, 0.8], [8, 79, 3, 0.7], [11, 78, 1, 0.5], [12, 74, 4, 0.7], [16, 71, 2, 0.7], [18, 74, 2, 0.6], [20, 78, 4, 0.7], [24, 76, 3, 0.8], [27, 74, 1, 0.5], [28, 73, 4, 0.7]] },
      { inst: 'sub', notes: [[0, 38, 7, 0.7], [8, 31, 7, 0.7], [16, 35, 7, 0.7], [24, 33, 7, 0.7]] },
    ],
  },
};

export class MusicPlayer {
  constructor(audio) { this.audio = audio; this.name = null; this.timer = null; }

  play(name) {
    if (this.name === name) return;
    this.stop();
    this.name = name;
    const a = this.audio;
    if (!a.ctx || !TRACKS[name]) return;
    const tr = TRACKS[name];
    const out = a.ctx.createGain(); out.gain.value = 0.0001; out.connect(a.music);
    out.gain.setTargetAtTime(1, a.now, 0.4);
    const rv = a.ctx.createGain(); rv.gain.value = 0.35; out.connect(rv); rv.connect(a.reverb);
    this.out = out;
    const events = tr.parts.flatMap((p) => p.notes.map((n) => ({ inst: p.inst, beat: n[0], midi: n[1], dur: n[2], vel: n[3] }))).sort((x, y) => x.beat - y.beat);
    const spb = 60 / tr.bpm;
    let loopStart = a.now + 0.12, idx = 0;
    const tick = () => {
      if (this.out !== out) return;
      while (true) {
        if (idx >= events.length) { idx = 0; loopStart += tr.beats * spb; }
        const e = events[idx], at = loopStart + e.beat * spb;
        if (at > a.now + 0.35) break;
        if (at > a.now - 0.05) this._note(e.inst, at, e.midi, e.dur * spb, e.vel, out);
        idx++;
      }
    };
    tick();
    this.timer = setInterval(tick, 90);
  }

  /** Call after the AudioContext unlocks so a pending track starts. */
  resume() { const n = this.name; if (n && !this.out) { this.name = null; this.play(n); } }

  stop() {
    clearInterval(this.timer);
    this.name = null;
    if (this.out) {
      const o = this.out; this.out = null;
      o.gain.setTargetAtTime(0.0001, this.audio.now, 0.25);
      setTimeout(() => o.disconnect(), 1500);
    }
  }

  _note(inst, t, midi, dur, vel, out) {
    const a = this.audio, c = a.ctx;
    const osc = (type, f, g, detune = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(g); o.start(t); o.stop(t + dur + 1.2); return o; };
    const gain = c.createGain(); gain.gain.value = 0.0001;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; gain.connect(lp); lp.connect(out);
    const adsr = (atk, peak, rel, sus = peak * 0.75) => {
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(peak * vel + 0.0002, t + atk);
      gain.gain.exponentialRampToValueAtTime(sus * vel + 0.0001, t + Math.max(atk + 0.01, dur));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(atk + 0.01, dur) + rel);
    };
    const f = hz(midi);
    switch (inst) {
      case 'pad': lp.frequency.value = 900; adsr(Math.min(1.6, dur * 0.35), 0.05, 1.1); osc('sawtooth', f, gain, -7); osc('sawtooth', f, gain, 8); osc('triangle', f / 2, gain); break;
      case 'strings': lp.frequency.value = 2100; adsr(Math.min(0.9, dur * 0.4), 0.065, 0.5); { const o1 = osc('sawtooth', f, gain, -12); osc('sawtooth', f, gain, 11); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.2; lg.gain.value = f * 0.006; l.connect(lg); lg.connect(o1.frequency); l.start(t); l.stop(t + dur + 1); } break;
      case 'keys': lp.frequency.value = 3200; adsr(0.008, 0.17, 0.9, 0.015); osc('triangle', f, gain); osc('sine', f * 2.001, gain); break;
      case 'bell': lp.frequency.value = 6000; adsr(0.004, 0.11, 1.4, 0.004); osc('sine', f, gain); osc('sine', f * 2.76, gain); osc('sine', f * 0.5, gain); break;
      case 'sub': lp.frequency.value = 200; adsr(0.12, 0.24, 0.4); osc('sine', f, gain); osc('triangle', f * 2, gain); break;
      case 'bass': lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(220, t + dur); adsr(0.006, 0.17, 0.06); osc('sawtooth', f, gain); osc('square', f / 2, gain); break;
      case 'brass': lp.frequency.setValueAtTime(500, t); lp.frequency.exponentialRampToValueAtTime(3200, t + 0.09); lp.frequency.exponentialRampToValueAtTime(900, t + dur); adsr(0.035, 0.075, 0.22); osc('sawtooth', f, gain, -6); osc('sawtooth', f, gain, 7); break;
      case 'kick': a.tone({ t: t - c.currentTime, dur: 0.22, f: 115, f1: 36, gain: 0.55 * vel, dest: out }); break;
      case 'snare': a.burst({ t: t - c.currentTime, dur: 0.13, f: 2100, type: 'bandpass', q: 0.8, gain: 0.3 * vel, dest: out }); a.tone({ t: t - c.currentTime, dur: 0.08, f: 190, f1: 120, type: 'triangle', gain: 0.2 * vel, dest: out }); break;
      case 'hat': a.burst({ t: t - c.currentTime, dur: 0.035, f: 8200, type: 'highpass', gain: 0.1 * vel, dest: out }); break;
      default: break;
    }
  }
}
