# Architecture

Hollow Bell is plain ES modules bundled by esbuild into one HTML file. Three.js is the only dependency. About
13,700 lines in `src/`, no binary assets: every texture, model, sound and piece of music is generated in code.

```
src/
  core/util.js            maths, seeded RNG, noise, storage wrapper
  engine/                 renderer, fixed cameras, collision, input, PS1 shader hooks
  audio/                  Web Audio engine + synthesised SFX, music, voice direction (Web Speech)
  art/                    procedural sculpting, rig + animation, characters, creatures, props, items, FX
  game/                   state, inventory, player, enemies, bosses, director, story, game loop
  world/                  Room builder and the twelve room definitions
  ui/                     DOM layer: screens, inventory, puzzles, gallery, touch controls, 3D item viewer
  main.js                 boot
build.mjs                 bundle + inline into index.html
tools/                    headless playtest harness and model/room previewers
```

## Frame loop

`Game.start()` runs `requestAnimationFrame`. Each frame: `input.poll(dt)` → `Game.update(dt)` → `Game.render(dt)`.

`update` first lets the UI consume input (`ui.update`). The UI exposes `ui.modal`: `'menu'` pauses the world,
`'dialog'` freezes actors but lets the room and effects tick, `null` is live play. Everything async (cutscenes,
timers, speech callbacks) is stamped with an `epoch`; resetting the game bumps the epoch so nothing from the old
session can fire into the new one.

Game mode is derived, not stored: title / transition / menu / dialog / cutscene / dead / play.

## Rendering

`engine/renderer.js` implements "pre-rendered backgrounds" for a 3D world:

1. On a camera cut, the room's **static** group renders once into a 2× colour + depth target with soft shadows.
2. Every frame, a composite pass copies that into the low-resolution frame buffer *and writes its depth*
   (`gl_FragDepth`). Up to six dynamic "fx lights" (muzzle flash, lightning, flicker) are reconstructed from
   depth and relight the cached backdrop.
3. Dynamic actors, items and particles render on top and depth-test against the backdrop.
4. A post pass applies ACES tone-mapping, sRGB, a 15-bit ordered dither, scanlines, grain, vignette, and
   gameplay tints (pain, poison, fade).

`engine/ps1.js` patches `MeshLambertMaterial` via `onBeforeCompile` for **vertex snapping** to a coarse grid and
**affine texture mapping** (blended by uniforms so the options menu can turn them down).

`engine/cameras.js` selects among a room's fixed cameras by the player's position (rectangles with hysteresis),
calls `onCut` (which invalidates the cached background), and supports scripted overrides for cutscenes.

The static background requires static cameras, so the title screen uses one hero camera and the door transition
(`game/transition.js`) is a separate first-person scene that renders directly.

## Procedural art

* `art/loft.js` is the sculpting toolkit: cross-section lofts along paths (tubes, ellipsoids, slabs, loops) with
  UV rect mapping into shared atlases. Bodies, props and items are assembled from these, not boxes.
* `art/rig.js` builds a skeleton and skinned mesh from joint definitions, and provides `Pose`, the layered
  `Animator` (crossfades, additive layers), and `instanceModel` so many bodies share one geometry and atlas.
  Two-bone analytic IK keeps feet planted and hands on weapons.
* `art/anim/*` hold the clip libraries: human (walk/run/aim/reload/hurt/grab/...), Hollow (shamble, lunge, crawl,
  rise), quadruped, Magistrate and Colossus. Clips are functions of `(pose, time, params)`, and gait phase is
  advanced by the actor from its real ground speed, so feet match the speed at every cadence.
* `art/characters/*` build Mara, Dunne, Ashby, five Hollow archetypes, the Keener, and the three bosses.
  `cachedModel(key, build)` paints each atlas once and instances after.

## World

`world/builder.js` (`Room`) is the single API a room definition uses: shell/floor/wall helpers, props, lamps,
cameras, doors, interactables, items, files, triggers, enemies and effects. A room is a plain object
`{ id, name, ambience, music, map, build(r, g) }` in `world/rooms/*`. Rooms are rebuilt whenever they are entered
and read `g.state.flags`, so the world reflects progress (power on, shelves open, shutters down) without any
separate scene-state system.

## Game state

All progress is one plain JSON object (`game/state.js`): room, player, bag, box, flags, taken items, enemy
snapshots, files, loot, visited rooms, stats, puzzle state. Saving writes a clone to `localStorage`;
checkpoints keep a clone in memory. Living enemies are snapshotted when you leave a room and restored when you
return; dead bodies stay dead. Bosses resume through trigger + flag logic (`bossBegun`, `towerBegun`, `beastDown`).

## Gameplay

* `game/player.js`: a state machine (`free, quickturn, aim, attack, reload, busy, hurt, grabbed, shove, stunned,
  dead`) with tank movement, auto-target while aiming, vertical aim states, recoil layers, button-mash grab escape.
* `game/combat.js`: hit resolution (shotgun spread with falloff, magnum piercing, head zones).
* `game/enemies.js`: `Hollow` and `Keener` states as `s_<state>(dt)` methods; navigation through `engine/physics.js`
  (grid A*, line-of-sight, collision resolution). Keeners are blind and react to `game.noise(x, z, r)`.
* `game/bosses.js`: Magistrate, Beast and Colossus with phases, telegraphed strikes with floor markers,
  exposure windows and the bell mechanic.
* `game/inventory.js`: pure data operations (fit, stack, repack, move, combine, store) so they are unit-testable.
* `game/puzzles.js`: DOM-free puzzle rules (safe code, balance weights, manifold gauges, drawer tags).
* `game/director.js`: async cutscene runner. A cutscene is an `async` function over a context (`shot`, `say`, `move`,
  `anim`, `tween`, `fadeOut`...). Skipping sets `skipping` so waits resolve instantly, then the `finalize` callback
  puts the world in the correct end state. Subtitles and speech run through the same `say`.
* `game/story.js`: every scripted beat, keyed by name and called from rooms (`g.script('bossIntro')`).

## Audio

* `audio/engine.js`: Web Audio graph (master → sfx/music/voice buses, reverb, ducking) and procedural SFX built from
  noise bursts and tones. Surface-aware footsteps, distance panning from the camera projection.
* `audio/music.js`: a small step-sequencer that plays generated tracks for title, safe room, tension, boss, ending.
* `audio/voice.js`: the voice director (see the README note). `say(id, text, { onChunk, onWord })` splits text into
  sentence chunks, drives either `SpeechSynthesisUtterance` or the formant fallback, ducks the mix, runs the
  speaker's treatment layer, and reports chunks and word boundaries to subtitles and the document reader.

## Input

`engine/input.js` merges keyboard, mouse, Xbox/standard gamepad (with dual-rumble) and touch into one action
state with edge detection and key repeat. The last device used wins, which also changes on-screen prompts.
Touch controls (`ui/touch.js`) call `touchStick`/`touchPress`, so the game sees one input model.

## UI layer

`ui/ui.js` owns window layout (a 4:3 stage; in portrait the stage sits at the top and controls below), the HUD,
and a stack of `Screen` objects. A `Screen` registers focusable items and gets keyboard/pad/pointer navigation for
free; screens return promises (`await ui.ask(...)`, `await g.puzzle('safe')`) which is how the async story code
talks to the DOM.

Item icons and the 3D examine/pickup/gallery views (`ui/viewer.js`) render the real item models through the same
retro renderer (`renderer.renderScene`), via `ui.renderOverride`.

## Tooling

`tools/run.py` runs scripts against the built page in headless Chrome with helpers for keys, evaluation and
screenshots (`python3 tools/run.py index.html script.py 1200x900`). `tools/preview*.html` are developer harnesses
for inspecting models, props and rooms with plain lighting.
