// Boot: build the DOM layer, the game, and the touch controls, then start the loop.
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { registerBasic } from './ui/screens.js';
import { registerInventory } from './ui/inventory.js';
import { registerPuzzles } from './ui/puzzles.js';
import { registerGallery } from './ui/gallery.js';
import { TouchControls } from './ui/touch.js';

const $ = (s) => document.querySelector(s);

function fail(err) {
  console.error(err);
  const boot = $('#boot');
  if (!boot) return;
  boot.classList.remove('gone');
  boot.querySelector('.bt').textContent = 'Something went wrong while starting.';
  boot.querySelector('.bm').textContent = String(err?.stack || err?.message || err).slice(0, 1200);
}

function start() {
  try {
    const ui = new UI({ app: $('#app'), stage: $('#stage'), overlay: $('#overlay'), menus: $('#menus') });
    registerBasic(ui); registerInventory(ui); registerPuzzles(ui); registerGallery(ui);
    const game = new Game({ canvas: $('#c'), ui });
    ui.touch = new TouchControls(ui, game, $('#app'));
    window.hollowBell = { game, ui };
    game.start();
    requestAnimationFrame(() => requestAnimationFrame(() => $('#boot').classList.add('gone')));
  } catch (e) { fail(e); }
}

window.addEventListener('error', (e) => { if (!window.hollowBell) fail(e.error || e.message); });
// let the loading card paint before the heavy procedural generation begins
requestAnimationFrame(() => requestAnimationFrame(start));
