// The whole of a playthrough is one plain object: easy to save, load and checkpoint.
import { newBag } from './inventory.js';
import { store, fmtTime } from '../core/util.js';

export const VERSION = 1;
export const SLOTS = 3;
const key = (i) => `hollowbell.save.${i}`;

export function newState(difficulty = 'standard') {
  const bag = newBag();
  bag.items.push({ id: 'knife', qty: 1, at: 0 });
  bag.items.push({ id: 'spray', qty: 1, at: 1 });
  if (difficulty === 'merciful') bag.items.push({ id: 'saline', qty: 1, at: 2 });
  return {
    version: VERSION, difficulty, room: 'forecourt', entry: 'start',
    player: { x: 0, z: 0, yaw: 0, hp: 100, poison: false },
    inventory: bag, box: [], equipped: 'knife',
    flags: {}, taken: {}, enemies: {}, files: [], loot: {}, visited: {},
    stats: { time: 0, shots: 0, hits: 0, kills: 0, saves: 0, heals: 0, retries: 0 },
    puzzles: { gauges: [0, 0, 0], drawers: {}, wrongDrawers: 0 },
  };
}

export const clone = (s) => JSON.parse(JSON.stringify(s));

export function slotInfo(i) {
  const d = store.get(key(i));
  if (!d || d.state?.version !== VERSION) return null;
  return d;
}

export function writeSlot(i, state, roomName) {
  return store.set(key(i), { state, roomName, when: Date.now(), label: `${roomName} · ${fmtTime(state.stats.time)} · save ${state.stats.saves}` });
}

export function readSlot(i) { const d = slotInfo(i); return d ? clone(d.state) : null; }

export function anySave() { for (let i = 0; i < SLOTS; i++) if (slotInfo(i)) return true; return false; }

export const SETTINGS_KEY = 'hollowbell.settings';
export const defaultSettings = () => ({
  video: { resolution: 'crisp', dither: true, scanlines: true, jitter: true, affine: true, grain: true, brightness: 1 },
  audio: { master: 0.85, sfx: 0.9, music: 0.55, voice: 1 },
  voice: { mode: 'tts', overrides: {}, rate: 1, volume: 1, readDocs: true, readNotes: false },
  controls: { vibration: true, touchOpacity: 0.75 },
  subtitles: true,
});

export function loadSettings() {
  const d = defaultSettings(), s = store.get(SETTINGS_KEY);
  if (!s) return d;
  for (const k of Object.keys(d)) if (typeof d[k] === 'object') Object.assign(d[k], s[k] || {}); else if (s[k] !== undefined) d[k] = s[k];
  return d;
}
export const saveSettings = (s) => store.set(SETTINGS_KEY, s);

/** Final grade, in the spirit of the era's results screens. */
export function grade(state) {
  const s = state.stats;
  let score = 100;
  const minutes = s.time / 60;
  score -= Math.max(0, minutes - 25) * 0.9;
  score -= s.saves * 3 + s.heals * 2 + s.retries * 5;
  if (state.difficulty === 'merciful') score -= 14;
  if (state.difficulty === 'lethal') score += 10;
  if (!state.flags.dunneCured) score -= 6;
  const rank = score >= 92 ? 'S' : score >= 78 ? 'A' : score >= 60 ? 'B' : score >= 40 ? 'C' : 'D';
  return { rank, score: Math.round(score) };
}
