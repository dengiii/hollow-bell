// Title, difficulty, options, save / load, pause, death, results and help screens.
import { h, clear } from './dom.js';
import { Screen } from './ui.js';
import { DIFFICULTY, ITEMS } from '../game/data.js';
import { SLOTS, slotInfo, anySave } from '../game/state.js';
import { SPEAKERS } from '../audio/voice.js';
import { fmtTime } from '../core/util.js';

const VERSION = '1.0';

// ----------------------------------------------------------------------------- helpers
function titleBar(text, sub) {
  return h('header', { class: 'bar' }, h('h2', { text }), sub ? h('span', { class: 'sub', text: sub }) : null);
}

function backButton(screen) {
  const b = h('button', { class: 'back', type: 'button', 'aria-label': 'Back', text: '✕', onclick: () => screen.cancel() });
  screen.el.append(b);
}

function hint(screen, text) { screen.el.append(h('footer', { class: 'hint', text })); }

const deviceHint = (ui, kb, pad, touch) => { const d = ui.game.input.device; return d === 'pad' ? pad : d === 'touch' ? touch : kb; };

// ----------------------------------------------------------------------------- title
export class TitleScreen extends Screen {
  constructor(ui) {
    super(ui, 'title-screen');
    const g = ui.game;
    const logo = h('div', { class: 'logo' }, h('div', { class: 'l1', text: 'HOLLOW' }), h('div', { class: 'l2', text: 'BELL' }), h('div', { class: 'tag', text: 'PORT CALDER — OCTOBER 29, 1998' }));
    const list = h('nav', { class: 'menu-list' });
    this.el.append(logo, list);
    const latest = [...Array(SLOTS).keys()].map((i) => ({ i, d: slotInfo(i) })).filter((x) => x.d).sort((a, b) => b.d.when - a.d.when)[0];
    this.cont = this.button('CONTINUE', () => { if (latest) g.loadGame(latest.i); }, { parent: list, disabled: !latest, sub: latest ? latest.d.label : null });
    this.button('NEW GAME', () => ui.open('difficulty'), { parent: list });
    this.button('LOAD GAME', () => ui.open('load'), { parent: list, disabled: !anySave() });
    this.button('OPTIONS', () => ui.open('options'), { parent: list });
    this.button('CONTROLS', () => ui.open('controls'), { parent: list });
    this.button('MODEL GALLERY', () => ui.open('gallery'), { parent: list });
    this.el.append(h('footer', { class: 'legal', html: `v${VERSION} &nbsp;·&nbsp; An original work of fiction. Headphones recommended.` }));
    this.hintEl = h('div', { class: 'hint' });
    this.el.append(this.hintEl);
  }
  onShow() { this.hintEl.textContent = deviceHint(this.ui, 'Up / Down to choose · Enter to confirm', 'D-pad to choose · A to confirm', 'Tap an entry'); }
  cancel() { /* nothing to go back to */ }
  ready() { this.select(this.firstEnabled(0), false); }
}

// ----------------------------------------------------------------------------- difficulty
export class DifficultyScreen extends Screen {
  constructor(ui) {
    super(ui, 'panel-screen difficulty');
    this.el.append(titleBar('SELECT DIFFICULTY'));
    const list = h('div', { class: 'stack' });
    this.el.append(list);
    for (const [key, d] of Object.entries(DIFFICULTY)) {
      const sub = [`Damage taken ×${d.taken}`, `Enemy health ×${d.enemyHp}`, `Supplies ×${d.supply}`].join('  ·  ');
      const el = h('button', { class: `btn big diff ${key}`, type: 'button' }, h('span', { class: 'bl', text: d.label.toUpperCase() }), h('span', { class: 'bd', text: d.blurb }), h('span', { class: 'bs', text: sub }));
      list.append(el);
      this.focusable(el, { onAccept: () => ui.game.newGame(key) });
    }
    backButton(this);
    hint(this, 'Hollow Bell can be completed on any difficulty. The ending is the same.');
  }
  ready() { this.select(1, false); }
}

// ----------------------------------------------------------------------------- save / load
class SlotScreen extends Screen {
  constructor(ui, mode) {
    super(ui, 'panel-screen slots');
    this.mode = mode;
    const g = ui.game;
    this.el.append(titleBar(mode === 'save' ? 'DICTATION RECORDER' : 'LOAD GAME', mode === 'save' ? `Blank tapes: ${g.inv.count('tape')}` : null));
    const list = h('div', { class: 'stack' });
    this.el.append(list);
    for (let i = 0; i < SLOTS; i++) {
      const d = slotInfo(i);
      const st = d?.state;
      const el = h('button', { class: `btn slot ${d ? '' : 'empty'}`, type: 'button' },
        h('span', { class: 'sn', text: `TAPE ${i + 1}` }),
        d ? h('span', { class: 'si' }, h('b', { text: d.roomName }), h('span', { text: ` · ${fmtTime(st.stats.time)} · ${DIFFICULTY[st.difficulty]?.label || ''} · saved ${st.stats.saves}×` }), h('span', { class: 'when', text: new Date(d.when).toLocaleString() })) : h('span', { class: 'si', text: '— empty —' }));
      list.append(el);
      this.focusable(el, { onAccept: () => this.pick(i, !!d), disabled: mode === 'load' && !d });
    }
    backButton(this);
    hint(this, mode === 'save' ? 'Saving uses one blank tape.' : 'Unsaved progress will be lost.');
  }

  async pick(i, filled) {
    const g = this.ui.game;
    if (this.mode === 'save') {
      if (filled && !(await this.ui.ask(`Record over tape ${i + 1}?`))) return;
      g.inv.remove('tape', 1);
      g.saveToSlot(i);
      g.sfx('save');
      this.close(true);
      await g.msg(`Progress recorded to tape ${i + 1}.`);
    } else {
      if (g.playing && !(await this.ui.ask('Load this tape? Anything unsaved will be lost.'))) return;
      g.loadGame(i);
    }
  }
}
export const SaveScreen = (ui) => new SlotScreen(ui, 'save');
export const LoadScreen = (ui) => new SlotScreen(ui, 'load');

// ----------------------------------------------------------------------------- pause
export class PauseScreen extends Screen {
  constructor(ui) {
    super(ui, 'panel-screen pause');
    const g = ui.game;
    this.el.append(titleBar('PAUSED', g.room?.name));
    const list = h('div', { class: 'menu-list' });
    this.el.append(list);
    this.button('RESUME', () => this.close(), { parent: list });
    this.button('INVENTORY', () => { this.close(); ui.open('inventory'); }, { parent: list });
    this.button('MAP', () => { this.close(); ui.open('inventory', { tab: 'map' }); }, { parent: list });
    this.button('LOAD GAME', () => ui.open('load'), { parent: list, disabled: !anySave() });
    this.button('OPTIONS', () => ui.open('options'), { parent: list });
    this.button('CONTROLS', () => ui.open('controls'), { parent: list });
    this.button('QUIT TO TITLE', async () => { if (await ui.ask('Quit to the title screen? Unsaved progress will be lost.')) { g.toTitle(); } }, { parent: list });
    const s = g.state.stats;
    this.el.append(h('div', { class: 'statline', text: `${DIFFICULTY[g.state.difficulty].label} · ${fmtTime(s.time)} · saved ${s.saves}× · kills ${s.kills}` }));
    backButton(this);
  }
}

// ----------------------------------------------------------------------------- death
export class DeathScreen extends Screen {
  constructor(ui) {
    super(ui, 'death-screen');
    const g = ui.game;
    this.el.append(h('div', { class: 'dead' }, h('div', { class: 'big', text: 'YOU ARE DEAD' }), h('div', { class: 'sm', text: g.canRetry ? 'The Hall is patient. Try again from the last doorway.' : 'No checkpoint. Only tape remembers.' })));
    const list = h('nav', { class: 'menu-list' });
    this.el.append(list);
    this.button('RETRY', () => g.retry(), { parent: list, disabled: !g.canRetry });
    this.button('LOAD GAME', () => ui.open('load'), { parent: list, disabled: !anySave() });
    this.button('GIVE UP', () => g.toTitle(), { parent: list });
  }
  cancel() { }
  ready() { this.select(this.firstEnabled(0), false); }
}

// ----------------------------------------------------------------------------- results
export class ResultsScreen extends Screen {
  constructor(ui, { grade, state }) {
    super(ui, 'results-screen');
    const s = state.stats;
    const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
    const rows = [['Time', fmtTime(s.time)], ['Difficulty', DIFFICULTY[state.difficulty].label], ['Saves', s.saves], ['Items used to heal', s.heals], ['Retries', s.retries], ['Kills', s.kills], ['Accuracy', s.shots ? `${acc}%` : '—'], ['Documents', `${state.files.length}`], ['Sergeant Dunne', state.flags.dunneCured ? 'cured' : 'lost']];
    this.el.append(
      h('div', { class: 'res' },
        h('h2', { text: 'DAWN' }),
        h('p', { class: 'epi', text: 'The bell has stopped. Port Calder will count its dead for a long time.' }),
        h('table', {}, rows.map(([a, b]) => h('tr', {}, h('td', { text: a }), h('td', { text: String(b) })))),
        h('div', { class: 'rank' }, h('span', { text: 'RANK' }), h('b', { class: `r-${grade.rank}`, text: grade.rank }), h('span', { class: 'sc', text: `${grade.score} pts` }))));
    const list = h('nav', { class: 'menu-list' });
    this.el.append(list);
    this.button('RETURN TO TITLE', () => ui.game.toTitle(), { parent: list });
  }
  cancel() { }
}

// ----------------------------------------------------------------------------- controls help
export class ControlsScreen extends Screen {
  constructor(ui) {
    super(ui, 'panel-screen controls');
    this.el.append(titleBar('CONTROLS', 'Keyboard · Xbox / standard gamepad · Touch'));
    const t = (rows) => h('table', { class: 'ctl' }, rows.map(([a, b, c, d]) => h('tr', {}, h('th', { text: a }), h('td', { text: b }), h('td', { text: c }), h('td', { text: d }))));
    const table = h('table', { class: 'ctl' },
      h('thead', {}, h('tr', {}, h('th'), h('th', { text: 'KEYBOARD' }), h('th', { text: 'XBOX PAD' }), h('th', { text: 'TOUCH' }))),
      h('tbody', {}, [
        ['Turn', '← →  /  A D', 'Left stick / D-pad', 'Left pad ← →'],
        ['Walk / back', '↑ ↓  /  W S', 'Left stick / D-pad', 'Left pad ↑ ↓'],
        ['Run', 'Shift', 'B  /  stick click', 'Push pad fully up'],
        ['Examine / confirm', 'E  /  Enter', 'A', 'ACT'],
        ['Raise weapon', 'Space  /  right mouse', 'RB  /  LT', 'AIM (hold)'],
        ['Aim high / low', '↑ ↓ while aiming', 'Stick while aiming', 'Pad ↑ ↓ while aiming'],
        ['Fire', 'E · K · left click', 'A or RT while aiming', 'FIRE'],
        ['Reload', 'R', 'X', 'RELOAD'],
        ['Quick turn', 'Q  /  Z', 'LB  /  right stick click', 'TURN'],
        ['Inventory', 'I  /  Tab', 'Y', 'ITEMS'],
        ['Map', 'M', 'View', 'MAP'],
        ['Pause', 'Esc  /  P', 'Menu', 'MENU'],
        ['Skip cutscene', 'Esc / Enter', 'Menu', 'SKIP'],
        ['Struggle (grabbed)', 'Mash any key', 'Mash any button', 'Mash any button'],
      ].map(([a, b, c, d]) => h('tr', {}, h('th', { text: a }), h('td', { text: b }), h('td', { text: c }), h('td', { text: d })))));
    this.el.append(h('div', { class: 'scroll' }, table, h('p', { class: 'note', text: 'Tank controls: turning rotates her where she stands, walking moves along the way she faces. Cameras change as you cross the room; the controls stay relative to Mara, not to the screen. In the menus, quick-turn and aim buttons (LB / RB) switch tabs.' })));
    void t;
    backButton(this);
  }
  handle(input) { if (input.consume('accept') || input.consume('cancel')) this.close(); }
}

// ----------------------------------------------------------------------------- options
const pct = (v) => `${Math.round(v * 100)}%`;

export class OptionsScreen extends Screen {
  constructor(ui) {
    super(ui, 'panel-screen options');
    const g = ui.game, s = g.settings;
    this.el.append(titleBar('OPTIONS'));
    const scroll = h('div', { class: 'scroll list' });
    this.el.append(scroll);
    const apply = () => g.applySettings();
    const section = (t) => scroll.append(h('div', { class: 'sec', text: t }));
    const toggle = (label, obj, key, hintText) => this.cycler(label, () => obj[key], () => { obj[key] = !obj[key]; apply(); }, { parent: scroll, render: (v) => (v ? 'ON' : 'OFF'), hint: hintText });
    const slider = (label, obj, key, min, max, step, fmt = pct) => this.cycler(label, () => obj[key], (d) => { obj[key] = Math.round(Math.max(min, Math.min(max, obj[key] + d * step)) * 100) / 100; apply(); }, { parent: scroll, render: fmt });
    const choice = (label, obj, key, options) => this.cycler(label, () => obj[key], (d) => { const i = options.findIndex((o) => o[0] === obj[key]); obj[key] = options[(i + d + options.length) % options.length][0]; apply(); }, { parent: scroll, render: (v) => options.find((o) => o[0] === v)?.[1] ?? v });

    section('VIDEO');
    choice('Resolution', s.video, 'resolution', [['crisp', 'CRISP  (2× PS1)'], ['authentic', 'AUTHENTIC  (320×240)']]);
    toggle('Dithering', s.video, 'dither');
    toggle('Scanlines', s.video, 'scanlines');
    toggle('Vertex wobble', s.video, 'jitter');
    toggle('Affine texture warp', s.video, 'affine');
    toggle('Film grain', s.video, 'grain');
    slider('Brightness', s.video, 'brightness', 0.6, 1.6, 0.05);

    section('AUDIO');
    slider('Master volume', s.audio, 'master', 0, 1, 0.05);
    slider('Effects', s.audio, 'sfx', 0, 1, 0.05);
    slider('Music', s.audio, 'music', 0, 1, 0.05);
    slider('Voices', s.audio, 'voice', 0, 1, 0.05);

    section('VOICES & SUBTITLES');
    const native = g.voice.nativeAvailable;
    choice('Voice mode', s.voice, 'mode', [['tts', native ? 'BROWSER SPEECH (WEB SPEECH API)' : 'BROWSER SPEECH — UNAVAILABLE, USING SYNTH'], ['synth', 'BUILT-IN SYNTH VOICES'], ['off', 'SUBTITLES ONLY']]);
    slider('Speech rate', s.voice, 'rate', 0.6, 1.5, 0.05);
    toggle('Subtitles', s, 'subtitles');
    toggle('Read documents aloud', s.voice, 'readDocs');
    toggle('Read notices aloud', s.voice, 'readNotes');
    this.button('VOICE CAST…', () => ui.open('cast'), { parent: scroll });
    this.button('TEST ALL VOICES', () => this.testVoices(), { parent: scroll });

    section('CONTROLS');
    toggle('Vibration', s.controls, 'vibration');
    slider('Touch controls opacity', s.controls, 'touchOpacity', 0.2, 1, 0.05);
    this.button('DEFAULT SETTINGS', async () => { if (await ui.ask('Restore default settings?')) { const { defaultSettings } = await import('../game/state.js'); Object.assign(g.settings, defaultSettings()); g.applySettings(); this.close(); ui.open('options'); } }, { parent: scroll });
    backButton(this);
  }

  async testVoices() {
    const g = this.ui.game;
    const lines = [['mara', 'Dispatch, this is Voss. I am inside the Hall.'], ['teddy', 'Copy, Voss. Watch the stairwell. Over.'], ['dunne', 'Keep your voice down. They hear everything.'], ['ashby', 'Listen. Do you hear it? How marvellous.'], ['pa', 'Attention. All personnel. Please proceed to the council chamber.'], ['magistrate', 'You may not leave.']];
    this.testing = (this.testing || 0) + 1;
    const me = this.testing;
    for (const [id, text] of lines) {
      if (this.testing !== me || !this.ui.stack.includes(this)) return;
      this.ui.subtitle(id, text);
      await g.voice.say(id, text);
    }
    this.ui.subtitle(null);
  }
  onHide() { this.testing++; this.ui.game.voice.stop(); this.ui.subtitle(null); }
}

// ----------------------------------------------------------------------------- voice cast
export class CastScreen extends Screen {
  constructor(ui) {
    super(ui, 'panel-screen options cast');
    const g = ui.game, vs = g.settings.voice;
    this.el.append(titleBar('VOICE CAST', 'Choose a browser voice, pitch and rate for each speaker'));
    this.ids = Object.keys(SPEAKERS).filter((k) => SPEAKERS[k].name || k === 'narrator');
    this.who = 0;
    const scroll = h('div', { class: 'scroll list' });
    this.el.append(scroll);
    const ov = () => (vs.overrides[this.ids[this.who]] ||= {});
    const prof = () => g.voice.profile(this.ids[this.who]);
    const apply = () => g.applySettings();
    const voices = () => [null, ...g.voice.englishVoices()];
    this.speaker = this.cycler('Speaker', () => this.ids[this.who], (d) => { this.who = (this.who + d + this.ids.length) % this.ids.length; this.refresh(); }, { parent: scroll, render: (id) => `${SPEAKERS[id].name || 'NARRATOR'}  ·  ${SPEAKERS[id].fx.toUpperCase()}` });
    this.voiceRow = this.cycler('Voice', () => ov().voice || '', (d) => { const list = voices(); const cur = list.findIndex((v) => (v?.voiceURI || '') === (ov().voice || '')); const nx = list[(cur + d + list.length) % list.length]; if (nx) ov().voice = nx.voiceURI; else delete ov().voice; apply(); }, { parent: scroll, render: (u) => (u ? (g.voice.voices.find((v) => v.voiceURI === u)?.name || u) : (g.voice.nativeAvailable ? `AUTO (${g.voice.pickVoice(prof())?.name || 'default'})` : 'AUTO')) });
    this.pitchRow = this.cycler('Pitch', () => prof().pitch, (d) => { ov().pitch = Math.round(Math.max(0.05, Math.min(2, prof().pitch + d * 0.05)) * 100) / 100; apply(); }, { parent: scroll, render: (v) => v.toFixed(2) });
    this.rateRow = this.cycler('Rate', () => prof().rate, (d) => { ov().rate = Math.round(Math.max(0.5, Math.min(1.6, prof().rate + d * 0.05)) * 100) / 100; apply(); }, { parent: scroll, render: (v) => v.toFixed(2) });
    this.button('TEST THIS VOICE', () => { const id = this.ids[this.who]; g.voice.say(id, ({ mara: 'Voss. Unit nine. I am going in.', teddy: 'Dispatch to Unit nine. Do you copy?', dunne: 'Keep your voice down.', ashby: 'Do you hear it? How marvellous.', pa: 'Please remain calm and proceed to the council chamber.', magistrate: 'You may not leave.', pilot: 'Rooftop, I see you. Come on.', narrator: 'Port Calder, October 1998.', reader: 'Evidence intake sheet, page one.' })[id] || 'Testing.'); }, { parent: scroll });
    this.button('RESET THIS SPEAKER', () => { delete vs.overrides[this.ids[this.who]]; apply(); this.refresh(); }, { parent: scroll });
    this.el.append(h('p', { class: 'note', text: g.voice.nativeAvailable ? 'Browser voices differ by device. The game layers its own radio, tape, P.A. and demonic treatments around each line.' : 'This browser has no speech synthesis, so the built-in synthetic voices are used.' }));
    backButton(this);
    g.voice.onVoices = () => this.refresh();
  }
  refresh() { for (const it of this.items) it.refresh?.(); }
  onHide() { this.ui.game.voice.stop(); this.ui.game.voice.onVoices = null; }
}

export function registerBasic(ui) {
  Object.assign(ui.registry, {
    title: (u) => new TitleScreen(u),
    difficulty: (u) => new DifficultyScreen(u),
    options: (u) => new OptionsScreen(u),
    cast: (u) => new CastScreen(u),
    controls: (u) => new ControlsScreen(u),
    pause: (u) => new PauseScreen(u),
    save: (u) => SaveScreen(u),
    load: (u) => LoadScreen(u),
    death: (u) => new DeathScreen(u),
    results: (u, o) => new ResultsScreen(u, o),
  });
  void ITEMS; void clear;
}
