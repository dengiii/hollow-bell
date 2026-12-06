// Grid inventory with limited slots, two-cell weapons, stacking, combining and
// the safe-room storage box. Operates directly on plain data so saves are trivial.
//
//   bag = { cols, rows, items: [{ id, qty, at }] }   at = top-left cell index
//   For firearms `qty` is the number of rounds loaded.
import { ITEMS, WEAPONS, RECIPES, itemWidth, stackSize, itemName } from './data.js';

export const newBag = () => ({ cols: 4, rows: 2, items: [] });
const isStack = (id) => !!ITEMS[id]?.stack;

export class Inventory {
  constructor(bag) { this.bag = bag; }

  get cols() { return this.bag.cols; }
  get rows() { return this.bag.rows; }
  get size() { return this.bag.cols * this.bag.rows; }
  get items() { return this.bag.items; }

  /** cell -> item (or null) */
  grid(ignore = null) {
    const g = new Array(this.size).fill(null);
    for (const it of this.items) if (it !== ignore) for (let k = 0; k < itemWidth(it.id); k++) g[it.at + k] = it;
    return g;
  }

  itemAt(cell) { return this.grid()[cell]; }

  fits(id, at, ignore = null) {
    const w = itemWidth(id);
    if (at < 0 || at + w > this.size || (at % this.cols) + w > this.cols) return false;
    const g = this.grid(ignore);
    for (let k = 0; k < w; k++) if (g[at + k]) return false;
    return true;
  }

  findSpot(id) {
    for (let i = 0; i < this.size; i++) if (this.fits(id, i)) return i;
    return -1;
  }

  freeCells() { return this.grid().filter((c) => !c).length; }

  /** Compact the bag so that a wide item can be placed. Returns false if impossible. */
  repack(extra = null) {
    const list = [...this.items];
    if (extra) list.push(extra);
    list.sort((a, b) => itemWidth(b.id) - itemWidth(a.id) || a.at - b.at);
    const g = new Array(this.size).fill(false), at = [];
    for (const it of list) {
      const w = itemWidth(it.id);
      let spot = -1;
      for (let i = 0; i + w <= this.size; i++) {
        if ((i % this.cols) + w > this.cols) continue;
        let ok = true;
        for (let k = 0; k < w; k++) if (g[i + k]) ok = false;
        if (ok) { spot = i; break; }
      }
      if (spot < 0) return false;
      for (let k = 0; k < w; k++) g[spot + k] = true;
      at.push(spot);
    }
    list.forEach((it, i) => { it.at = at[i]; });
    if (extra) this.items.push(extra);
    return true;
  }

  /** How many of `qty` could be added right now. */
  room(id, qty = 1) {
    let space = 0;
    if (isStack(id)) {
      for (const it of this.items) if (it.id === id) space += stackSize(id) - it.qty;
      const probe = { cols: this.cols, rows: this.rows, items: this.items.map((i) => ({ ...i })) };
      const inv = new Inventory(probe);
      while (space < qty && inv.repack({ id, qty: 0, at: 0 })) space += stackSize(id);
      return Math.min(qty, space);
    }
    const probe = new Inventory({ cols: this.cols, rows: this.rows, items: this.items.map((i) => ({ ...i })) });
    return probe.repack({ id, qty, at: 0 }) ? qty : 0;
  }

  /** Adds as much as fits; returns the quantity left over. */
  add(id, qty = 1) {
    if (isStack(id)) {
      let left = qty;
      for (const it of this.items) {
        if (it.id !== id) continue;
        const n = Math.min(left, stackSize(id) - it.qty);
        it.qty += n; left -= n;
      }
      while (left > 0) {
        const n = Math.min(left, stackSize(id));
        if (!this._place({ id, qty: n, at: 0 })) break;
        left -= n;
      }
      return left;
    }
    return this._place({ id, qty, at: 0 }) ? 0 : qty;
  }

  _place(item) {
    const spot = this.findSpot(item.id);
    if (spot >= 0) { item.at = spot; this.items.push(item); return true; }
    return this.repack(item);
  }

  removeItem(item) { const i = this.items.indexOf(item); if (i >= 0) this.items.splice(i, 1); }

  /** Remove up to n units of an id. Returns the number removed. */
  remove(id, n = 1) {
    let left = n;
    for (const it of [...this.items].reverse()) {
      if (it.id !== id || left <= 0) continue;
      if (isStack(id)) {
        const k = Math.min(left, it.qty);
        it.qty -= k; left -= k;
        if (it.qty <= 0) this.removeItem(it);
      } else { this.removeItem(it); left--; }
    }
    return n - left;
  }

  find(id) { return this.items.find((i) => i.id === id) || null; }
  has(id) { return !!this.find(id); }
  count(id) { return this.items.reduce((s, i) => s + (i.id === id ? (isStack(id) ? i.qty : 1) : 0), 0); }

  /** Move an item to another cell, swapping or compacting as needed. */
  move(item, cell) {
    if (this.fits(item.id, cell, item)) { item.at = cell; return true; }
    const other = this.grid(item)[cell];
    if (other && itemWidth(other.id) === itemWidth(item.id)) { [item.at, other.at] = [other.at, item.at]; return true; }
    return false;
  }

  /** Try to combine b into a. Returns { ok, msg, result } */
  combine(a, b) {
    if (!a || !b || a === b) return { ok: false, msg: 'Nothing happens.' };
    // load a weapon
    for (const [w, ammo] of [[a, b], [b, a]]) {
      const def = WEAPONS[w.id];
      if (def?.ammo === ammo.id) {
        const n = Math.min(def.mag - w.qty, ammo.qty);
        if (n <= 0) return { ok: false, msg: 'It is already fully loaded.' };
        w.qty += n; ammo.qty -= n;
        if (ammo.qty <= 0) this.removeItem(ammo);
        return { ok: true, msg: `Loaded ${n} round${n > 1 ? 's' : ''} into the ${itemName(w.id)}.`, result: w, sfx: 'reload' };
      }
    }
    if (a.id === b.id && isStack(a.id)) {
      const n = Math.min(stackSize(a.id) - a.qty, b.qty);
      if (n <= 0) return { ok: false, msg: 'That stack is full.' };
      a.qty += n; b.qty -= n;
      if (b.qty <= 0) this.removeItem(b);
      return { ok: true, msg: 'Stacked.', result: a };
    }
    const r = RECIPES.find(([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id));
    if (!r) return { ok: false, msg: 'Those do not go together.' };
    const [, , out, qty] = r;
    const at = a.at;
    this.removeItem(a); this.removeItem(b);
    let result;
    if (isStack(out)) {
      result = { id: out, qty: Math.min(qty, stackSize(out)), at };
      const existing = this.items.find((i) => i.id === out && i.qty + result.qty <= stackSize(out));
      if (existing) { existing.qty += result.qty; result = existing; } else this.items.push(result);
    } else { result = { id: out, qty: 1, at }; this.items.push(result); }
    return { ok: true, msg: `You made: ${itemName(out)}${isStack(out) ? ` ×${qty}` : ''}.`, result, sfx: ITEMS[out].kind === 'ammo' ? 'reload' : 'item', made: out };
  }

  upgrade() { if (this.bag.cols < 5) { const old = this.bag.cols; for (const it of this.items) it.at = Math.floor(it.at / old) * 5 + (it.at % old); this.bag.cols = 5; } }
}

/** The shared storage box: an unlimited list of stacks. */
export const Box = {
  capacity: 48,
  store(box, inv, item) {
    if (isStack(item.id)) {
      let left = item.qty;
      for (const b of box) if (b.id === item.id) { const n = Math.min(left, 999 - b.qty); b.qty += n; left -= n; }
      if (left > 0) { if (box.length >= this.capacity) { item.qty = left; return false; } box.push({ id: item.id, qty: left }); }
    } else {
      if (box.length >= this.capacity) return false;
      box.push({ id: item.id, qty: item.qty });
    }
    inv.removeItem(item);
    return true;
  },
  take(box, inv, index) {
    const b = box[index];
    if (!b) return false;
    const want = isStack(b.id) ? Math.min(b.qty, stackSize(b.id)) : b.qty;
    const left = inv.add(b.id, want);
    const moved = want - left;
    if (isStack(b.id)) { b.qty -= moved; if (b.qty <= 0) box.splice(index, 1); return moved > 0; }
    if (left === 0) { box.splice(index, 1); return true; }
    return false;
  },
};
