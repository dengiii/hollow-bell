// Puzzle rules, kept free of any DOM so they can be tested headlessly.

export const SAFE_CODE = '0417';
export const safeSolved = (digits) => digits.join('') === SAFE_CODE;

export const WEIGHTS = [1, 2, 3, 5, 8];
export const SCALE_TARGET = 14;
export const panSum = (picked) => picked.reduce((s, on, i) => s + (on ? WEIGHTS[i] : 0), 0);
export const balanceSolved = (picked) => panSum(picked) === SCALE_TARGET;

// Three gauges reading 0-III. Each wheel feeds two of them; the drain zeroes all.
export const VALVES = { A: [0, 1], B: [1, 2], C: [2, 0] };
export const GAUGE_TARGET = [3, 1, 2];
export function turnValve(gauges, wheel) {
  if (wheel === 'drain') return [0, 0, 0];
  const next = [...gauges];
  for (const i of VALVES[wheel]) next[i] = (next[i] + 1) % 4;
  return next;
}
export const gaugesSolved = (g) => GAUGE_TARGET.every((v, i) => g[i] === v);

export const DRAWERS = [
  { n: 1, tag: 'HALLORAN, E.' }, { n: 2, tag: 'UNKNOWN MALE' }, { n: 3, tag: '(NO TAG)' }, { n: 4, tag: 'PRIDDY, A.' },
  { n: 5, tag: 'OKONKWO, T.' }, { n: 6, tag: 'UNKNOWN FEMALE' }, { n: 7, tag: 'LUND, R. - ELEC.' }, { n: 8, tag: 'VACANT' },
  { n: 9, tag: 'SAUNDERS, J.' }, { n: 10, tag: '(TAG TORN)' }, { n: 11, tag: 'VACANT' }, { n: 12, tag: 'DO NOT OPEN' },
];
export const FUSE_DRAWER = 7;
export const LIVE_DRAWERS = [3, 10, 12];
export const DRAWER_TEXT = {
  1: 'The Mayor\'s nephew. His ears have been sealed with candle wax.',
  2: 'Empty but for a single shoe.',
  4: 'A woman in an office cardigan. Her hands are clasped as if she was asked to be patient.',
  5: 'He was a bell-ringer at St. Agatha\'s, according to the tag. Someone has broken both his hands.',
  6: 'The sheet is damp and warm. You close it, quickly.',
  8: 'Vacant. Scratches on the inside of the door.',
  9: 'A boy\'s raincoat, folded. No boy.',
  11: 'Vacant.',
};
