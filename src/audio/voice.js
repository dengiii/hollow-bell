// Voice direction on top of the Web Speech API.
//
// Browser limitation, stated plainly: speechSynthesis output is rendered by the
// operating system and cannot be routed into a Web Audio graph. So "processing"
// is done two ways:
//   1. Layered treatment - radio static, squelch, P.A. hum, ghost whispers and
//      sub-harmonic growls generated in Web Audio and keyed to the speech word
//      boundaries, while ambience and music are ducked.
//   2. A built-in formant "synth voice" used when no TTS voice is available (or
//      by choice). Because we synthesise it, it runs through real band-pass,
//      bit-crush, distortion and convolution filters.

export const SPEAKERS = {
  mara: { name: 'MARA', color: '#f0d9b5', pitch: 1.04, rate: 1.0, gender: 'f', slot: 0, fx: 'clean', f0: 205 },
  teddy: { name: 'DISPATCH (radio)', color: '#9fd8a8', pitch: 0.96, rate: 1.08, gender: 'm', slot: 0, fx: 'radio', f0: 130 },
  dunne: { name: 'SGT. DUNNE', color: '#a9c4ee', pitch: 0.72, rate: 0.9, gender: 'm', slot: 1, fx: 'clean', f0: 98 },
  ashby: { name: 'DR. ASHBY', color: '#e3a0a0', pitch: 0.62, rate: 0.85, gender: 'm', slot: 2, fx: 'eerie', f0: 105 },
  pa: { name: 'P.A. SYSTEM', color: '#cfcf9a', pitch: 1.12, rate: 0.9, gender: 'f', slot: 1, fx: 'pa', f0: 190 },
  magistrate: { name: 'THE MAGISTRATE', color: '#ff7a66', pitch: 0.1, rate: 0.7, gender: 'm', slot: 3, fx: 'demon', f0: 58 },
  pilot: { name: 'PILOT (radio)', color: '#bfe0ff', pitch: 1.18, rate: 1.12, gender: 'm', slot: 4, fx: 'radio', f0: 145 },
  narrator: { name: '', color: '#d8d8d8', pitch: 0.84, rate: 0.9, gender: 'm', slot: 5, fx: 'tape', f0: 110 },
  reader: { name: 'READING', color: '#d8d8d8', pitch: 0.96, rate: 0.98, gender: 'f', slot: 2, fx: 'tape', f0: 175 },
};

const FEMALE = /female|samantha|zira|jenny|aria|karen|moira|tessa|victoria|susan|fiona|serena|allison|ava|joanna|salli|kimberly|libby|sonia|natasha|catherine|hazel|heera|kate|veena|ivy|emma|amy|nicky|siri.*female/i;
const MALE = /\bmale\b|david|mark|daniel|george|guy|james|alex|fred|aaron|arthur|rishi|oliver|ryan|eric|christopher|roger|steffan|brian|matthew|joey|justin|tom|ravi|sean|william|liam|gordon|lee|albert|ralph/i;

export function splitSpeech(text, max = 170) {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?…]+[.!?…]+["'”]?|[^.!?…]+$/g) || [text];
  const out = [];
  let cur = '';
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (cur && (cur.length + s.length + 1) > max) { out.push(cur); cur = ''; }
    if (s.length > max) {
      const words = s.split(' ');
      for (const w of words) { if (cur.length + w.length + 1 > max) { out.push(cur); cur = ''; } cur = cur ? `${cur} ${w}` : w; }
    } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

export class VoiceDirector {
  constructor(audio) {
    this.audio = audio;
    this.settings = { mode: 'tts', overrides: {}, rate: 1, volume: 1 };
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voices = [];
    this.token = 0;
    this.failures = 0;
    this.layer = null;
    this.pending = null;
    this.speaking = false;
    if (this.synth) {
      const load = () => { this.voices = this.synth.getVoices() || []; this.onVoices?.(this.voices); };
      load();
      try { this.synth.addEventListener('voiceschanged', load); } catch (e) { this.synth.onvoiceschanged = load; }
      setTimeout(load, 600); setTimeout(load, 2500);
    }
  }

  get nativeAvailable() { return !!this.synth && typeof window.SpeechSynthesisUtterance === 'function'; }

  /** iOS/Safari only allow speech after an utterance started by a gesture. */
  unlock() {
    if (this.unlocked || !this.nativeAvailable) return;
    this.unlocked = true;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.synth.speak(u); } catch (e) { /* ignore */ }
  }

  englishVoices() {
    const en = this.voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
    return en.length ? en : this.voices;
  }

  profile(id) {
    const base = SPEAKERS[id] || SPEAKERS.narrator;
    return { ...base, ...(this.settings.overrides[id] || {}) };
  }

  pickVoice(prof) {
    const list = this.englishVoices();
    if (!list.length) return null;
    if (prof.voice) { const v = this.voices.find((x) => x.voiceURI === prof.voice); if (v) return v; }
    const female = list.filter((v) => FEMALE.test(v.name));
    const male = list.filter((v) => !FEMALE.test(v.name) && MALE.test(v.name));
    let pool = prof.gender === 'f' ? female : male;
    if (!pool.length) pool = list;
    // prefer higher quality / local voices first
    pool = [...pool].sort((a, b) => (/natural|neural|enhanced|premium/i.test(b.name) ? 1 : 0) - (/natural|neural|enhanced|premium/i.test(a.name) ? 1 : 0));
    return pool[prof.slot % pool.length];
  }

  estimate(text, rate = 1) { return Math.max(1500, (text.split(/\s+/).length * 390) / Math.max(0.5, rate) + 550); }

  stop() {
    this.token++;
    if (this.synth) { try { this.synth.cancel(); } catch (e) { /* ignore */ } }
    if (this.pending) { const p = this.pending; this.pending = null; p(); }
    this._stopLayer();
    if (this.speaking) { this.speaking = false; this.audio.duck(false); }
  }

  pause() { try { this.synth?.pause(); } catch (e) { /* ignore */ } }
  resume() { try { this.synth?.resume(); } catch (e) { /* ignore */ } }

  /**
   * Speak a line. Resolves when finished or cancelled.
   * hooks: onChunk(text, index, total), onWord(charIndex)
   */
  async say(id, text, hooks = {}) {
    this.stop();
    const token = this.token;
    const prof = this.profile(id);
    const chunks = splitSpeech(text);
    this.speaking = true;
    if (this.settings.mode !== 'off') { this.audio.duck(true); this._startLayer(prof.fx); }
    for (let i = 0; i < chunks.length; i++) {
      if (token !== this.token) return false;
      const chunk = chunks[i];
      hooks.onChunk?.(chunk, i, chunks.length);
      let ok = false;
      if (this.settings.mode === 'tts' && this.nativeAvailable && this.failures < 2) ok = await this._native(chunk, prof, token, hooks);
      if (token !== this.token) return false;
      if (!ok) {
        if (this.settings.mode !== 'off' && this.audio.ctx) await this._synthetic(chunk, prof, token, hooks);
        else await this._wait(this.estimate(chunk, prof.rate * this.settings.rate), token);
      }
    }
    if (token !== this.token) return false;
    this._stopLayer();
    this.speaking = false;
    this.audio.duck(false);
    return true;
  }

  _wait(ms, token) {
    return new Promise((res) => {
      if (token !== this.token) return res();
      const t = setTimeout(done, ms);
      const self = this;
      function done() { clearTimeout(t); if (self.pending === done) self.pending = null; res(); }
      this.pending = done;
    });
  }

  _native(text, prof, token, hooks) {
    return new Promise((resolve) => {
      let u;
      try { u = new SpeechSynthesisUtterance(text); } catch (e) { return resolve(false); }
      const v = this.pickVoice(prof);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
      u.pitch = Math.max(0, Math.min(2, prof.pitch));
      u.rate = Math.max(0.5, Math.min(1.8, prof.rate * this.settings.rate));
      u.volume = Math.max(0, Math.min(1, this.settings.volume * this.audio.volumes.master));
      let started = false, settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(startTimer); clearTimeout(watchdog);
        if (this.pending === cancel) this.pending = null;
        resolve(ok);
      };
      const cancel = () => finish(true);
      this.pending = cancel;
      u.onstart = () => { started = true; this.failures = 0; clearTimeout(startTimer); };
      u.onboundary = (e) => { if (token === this.token) { this._pulse(); hooks.onWord?.(e.charIndex); } };
      u.onend = () => finish(started || true);
      u.onerror = (e) => { const benign = e.error === 'interrupted' || e.error === 'canceled'; if (!benign) this.failures++; finish(benign); };
      this.current = u; // keep a reference: some engines drop events on GC'd utterances
      const startTimer = setTimeout(() => { if (!started) { this.failures++; try { this.synth.cancel(); } catch (e) { /* ignore */ } finish(false); } }, 3200);
      const watchdog = setTimeout(() => { try { this.synth.cancel(); } catch (e) { /* ignore */ } finish(true); }, this.estimate(text, u.rate) * 1.9 + 3500);
      // Chrome drops an utterance queued in the same tick as cancel().
      setTimeout(() => {
        if (token !== this.token) return finish(true);
        try { this.synth.resume(); this.synth.speak(u); } catch (e) { this.failures++; finish(false); }
      }, 70);
    });
  }

  /** Formant babble voice processed through real Web Audio filters. */
  _synthetic(text, prof, token, hooks) {
    const a = this.audio, c = a.ctx;
    const out = c.createGain(); out.gain.value = 0.9;
    let head = out;
    const chain = (node) => { head.connect(node); head = node; };
    if (prof.fx === 'radio' || prof.fx === 'pa') {
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450; chain(hp);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2700; chain(lp);
      const ws = c.createWaveShaper(); ws.curve = a.constructor.crushCurve(prof.fx === 'radio' ? 3.2 : 4.5); chain(ws);
    } else if (prof.fx === 'demon') {
      const ws = c.createWaveShaper(); ws.curve = a.constructor.driveCurve(14); chain(ws);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; chain(lp);
    }
    head.connect(a.voiceBus);
    if (prof.fx === 'eerie' || prof.fx === 'pa' || prof.fx === 'demon') { const s = c.createGain(); s.gain.value = 0.55; head.connect(s); s.connect(a.reverb); }
    const vowels = [[730, 1090], [270, 2290], [530, 1840], [570, 840], [300, 870], [660, 1720], [440, 1020]];
    const words = text.split(/\s+/);
    const rate = prof.rate * this.settings.rate;
    let t = 0.05, ci = 0;
    const timers = [];
    for (const w of words) {
      const syl = Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length);
      const at = ci;
      timers.push(setTimeout(() => { if (token === this.token) { this._pulse(); hooks.onWord?.(at); } }, t * 1000));
      for (let s = 0; s < syl; s++) {
        const v = vowels[(w.charCodeAt(s % w.length) + s) % vowels.length];
        const dur = (0.12 + Math.random() * 0.05) / rate;
        const f = prof.f0 * (0.92 + Math.random() * 0.2) * (/\?$/.test(w) ? 1.15 : 1);
        a.voice({ t, dur: dur * 1.15, f, f1: f * (/[.!]$/.test(w) ? 0.82 : 0.98), formants: v, gain: 0.2, rev: 0, vib: 2, breath: prof.fx === 'eerie' ? 0.45 : 0.1, rough: prof.fx === 'demon' ? 0.8 : 0, dest: out });
        t += dur;
      }
      t += (/[,;]$/.test(w) ? 0.2 : /[.!?…]$/.test(w) ? 0.36 : 0.05) / rate;
      ci += w.length + 1;
    }
    return this._wait(t * 1000 + 250, token).then(() => { timers.forEach(clearTimeout); out.disconnect(); });
  }

  _startLayer(fx) {
    this._stopLayer();
    const a = this.audio, c = a.ctx;
    if (!c || fx === 'clean') return;
    const g = c.createGain(); g.gain.value = 1; g.connect(a.voiceBus);
    const nodes = [], timers = [];
    const bed = c.createGain(); bed.connect(g);
    const noise = (type, f, q, gain) => {
      const s = c.createBufferSource(); s.buffer = a.noise; s.loop = true;
      const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      bed.gain.value = gain; s.connect(fl); fl.connect(bed); s.start(); nodes.push(s);
    };
    const osc = (type, f, gain, lp = 600) => {
      const o = c.createOscillator(), og = c.createGain(), fl = c.createBiquadFilter();
      o.type = type; o.frequency.value = f; og.gain.value = gain; fl.frequency.value = lp; o.connect(fl); fl.connect(og); og.connect(g); o.start(); nodes.push(o);
    };
    let base = 0;
    if (fx === 'radio') {
      base = 0.032; noise('bandpass', 1950, 0.7, base);
      a.burst({ dur: 0.12, f: 1900, type: 'bandpass', gain: 0.35, dest: g });
      timers.push(setInterval(() => { if (Math.random() < 0.55) a.burst({ dur: 0.015 + Math.random() * 0.04, f: 900 + Math.random() * 3000, type: 'bandpass', q: 3, gain: 0.12 + Math.random() * 0.12, dest: g }); }, 210));
    } else if (fx === 'pa') {
      base = 0.008; noise('bandpass', 900, 2, base); osc('square', 100, 0.006, 500);
      a.tone({ dur: 0.5, f: 880, gain: 0.09, rev: 0.9, dest: g }); a.tone({ t: 0.22, dur: 0.7, f: 660, gain: 0.09, rev: 0.9, dest: g });
    } else if (fx === 'eerie') {
      base = 0.006; noise('bandpass', 1400, 6, base); osc('sine', 58, 0.055); osc('sine', 58.8, 0.055); osc('triangle', 311.5, 0.006); osc('triangle', 329, 0.005);
    } else if (fx === 'demon') {
      base = 0.02; noise('lowpass', 240, 1, 0.14); osc('sawtooth', 36.7, 0.13, 190); osc('sawtooth', 55.3, 0.07, 240);
    } else if (fx === 'tape') { base = 0.007; noise('highpass', 4200, 0.7, base); }
    this.layer = { g, bed, nodes, timers, fx, base };
  }

  /** Called on each spoken word to key the treatment layer to the speech. */
  _pulse() {
    const l = this.layer, a = this.audio;
    if (!l || !a.ctx) return;
    const t = a.ctx.currentTime;
    if (l.fx === 'radio' || l.fx === 'tape' || l.fx === 'pa') { l.bed.gain.cancelScheduledValues(t); l.bed.gain.setValueAtTime(l.base * 2.2, t); l.bed.gain.setTargetAtTime(l.base, t + 0.03, 0.08); }
    if (l.fx === 'eerie') a.burst({ dur: 0.34, a: 0.08, f: 800 + Math.random() * 2600, type: 'bandpass', q: 9, gain: 0.11, rev: 1.4, pan: Math.random() * 1.6 - 0.8, dest: l.g });
    if (l.fx === 'demon') a.voice({ dur: 0.34, f: 41 + Math.random() * 14, f1: 34, formants: [280 + Math.random() * 200, 640], gain: 0.22, rough: 0.9, rev: 0.7, dest: l.g });
  }

  _stopLayer() {
    const l = this.layer, a = this.audio;
    if (!l) return;
    this.layer = null;
    l.timers.forEach(clearInterval);
    if (l.fx === 'radio') a.burst({ dur: 0.16, f: 1600, type: 'bandpass', gain: 0.32 });
    l.g.gain.setTargetAtTime(0.0001, a.ctx.currentTime, 0.08);
    setTimeout(() => { l.nodes.forEach((n) => { try { n.stop(); } catch (e) { /* done */ } }); l.g.disconnect(); }, 600);
  }
}
