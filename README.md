# HOLLOW BELL

A fixed-camera survival-horror game for the browser, built in the style of late-90s 32-bit games:
pre-rendered-looking backgrounds, low-poly characters with vertex wobble and affine texture warping,
tank controls, scarce ammunition, a grid inventory, safe-room item boxes, lock-and-key puzzles, and three
boss fights. It is a complete, self-contained game with an opening, a middle, three boss fights and an ending.

**Everything is original.** The setting (Port Calder, 29 October 1998), the characters, the creatures,
the story, the documents, the music and every model and texture are made for this project and
generated procedurally at load time. There are no binary assets in the repository at all. It borrows the
*genre* of 1998 survival horror, not any specific game's characters, places, names or art.

> Night. A flu quarantine. The Hall's bell has not been rung since 1971, and it will not stop ringing.
> You are Mara Voss, Unit 9, and you have been sent into Vesper Hall.

## Play

* **Single file:** open `index.html` in any modern browser (desktop, Android, iOS). It works from `file://`,
  from GitHub Pages, or from any static host. No network access is needed after it loads.
* **Requirements:** WebGL 2. Headphones are recommended.
* **Devices:** keyboard and mouse, Xbox (or any standard-mapping) gamepad, phones and tablets with on-screen
  controls. The interface switches automatically to whichever you touch last.

### Controls

| Action | Keyboard | Xbox pad | Touch |
|---|---|---|---|
| Turn | ← → / A D | Left stick / D-pad | Left pad ← → |
| Walk / back up | ↑ ↓ / W S | Left stick / D-pad | Left pad ↑ ↓ |
| Run | Shift | B / stick click | Push the pad fully up |
| Examine / confirm | E / Enter | A | ACT |
| Raise weapon | Space / right mouse | RB / LT | AIM (hold) |
| Aim high / low | ↑ ↓ while aiming | Stick while aiming | Pad ↑ ↓ while aiming |
| Fire | E / K / left click | A or RT while aiming | FIRE |
| Reload | R | X | RELOAD |
| Quick turn | Q / Z | LB / right-stick click | ↺ |
| Inventory / map | I or Tab / M | Y / View | ITEMS / MAP |
| Pause | Esc / P | Menu | ☰ |
| Skip cutscene | Esc / Enter | Menu | SKIP |

Movement is *tank style*: left/right rotates Mara on the spot, up/down moves along the way she faces, and the
fixed camera cuts as she crosses the room. Controls stay relative to Mara, never to the screen.

## What is in the game

* **12 hand-built locations** across five floors of Vesper Hall, each with several fixed camera angles and a
  floor map that fills in as you explore.
* **Resource survival.** Limited ammunition, manual aim states (up, straight, down), melee knife, hit
  reactions, poison, a heart monitor for your condition, difficulty-scaled supplies.
* **Grid inventory** with weapons that occupy two slots, stackable ammo, item examination in a 3D viewer,
  combination crafting (powder + casings, saline + coagulant, seal halves, antigen + syringe, loading
  weapons), a satchel upgrade, and a **safe-room item box**.
* **Puzzles and backtracking.** Four hands-on puzzles (a four-dial safe, a balance scale, a pressure
  manifold, a drawer morgue), a chain of key items and electrically locked doors, 14 collectable documents.
* **Enemies with real AI states:** the Hollow (dormant, feed, idle, patrol, alert, chase, lunge, bite,
  stagger, fall, crawl, rise), the blind Keener that hunts by sound, and an allied/at-risk NPC.
* **Three multi-phase bosses:** the Magistrate, the Beast, and the Bellwright Colossus, with a finale at
  the bell rope.
* **Cutscenes** scripted in-engine (camera, actors, subtitles and voices in sync), skippable at any time.
* **Retry rules by difficulty:** Merciful checkpoints at doorways, Standard at boss encounters, Lethal
  only at the dictation recorder (which costs a blank tape).
* **Model Gallery** on the title screen: every character and creature with its complete animation set,
  plus every weapon and item.

## Voices, and an honest note about Web Speech

All dialogue, radio chatter, cutscene lines and documents are narrated with the browser's
`speechSynthesis` (Web Speech API). Each speaker has its own voice choice, pitch and rate, editable in
**Options → Voice cast**. A document can be read aloud with the word being spoken highlighted.

**The limitation:** browsers render `speechSynthesis` output outside the page, so it *cannot* be routed
through a Web Audio graph and cannot be filtered with a `BiquadFilterNode` or convolver. Rather than fake it,
the game does two things:

1. **Layered treatment.** While a line is spoken, Web Audio builds the character of the channel around it:
   radio squelch and static, P.A. hum and chime, tape hiss, an eerie beating drone, or a sub-harmonic growl for
   the Magistrate. Music and ambience are ducked, and the layers pulse on the speech word boundaries.
2. **A built-in formant synth voice.** When the browser has no voices, or when you choose it in Options, the
   same lines are performed by a synthesiser made in Web Audio, which does pass through real band-pass,
   bit-crush, distortion and reverb stages.

Voice mode can be switched between *Browser speech*, *Built-in synth voices* and *Subtitles only*.
Voice availability and quality differ per operating system and browser. iOS requires a user gesture before
speech, which the first tap provides.

## Retro rendering, briefly

* The static part of each room is rendered once per camera cut at 2× resolution into colour and depth
  buffers, like a pre-rendered background. Every frame it is composited with its depth, so characters walk
  *behind* furniture, and muzzle flashes and lightning relight the backdrop from the depth buffer.
* Characters are low-poly skinned meshes with PS1-style vertex snapping and affine texture warping, drawn on
  top. They cast blob shadows.
* The final pass tone-maps, quantises to 15-bit colour with an ordered Bayer dither, and adds scanlines and
  film grain. *Options → Video* turns each of these on or off and can drop to a true 320×240 mode.
* Slow devices are detected automatically and moved to the 320×240 mode.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for how everything fits together.

## Build from source

```bash
npm install
node build.mjs          # writes ./index.html (one self-contained file)
node build.mjs --dev    # unminified
```

Three.js is the only runtime dependency, and esbuild the only build tool. To play without building, open the
committed `index.html`.

### Testing

`tools/run.py` is a headless Chrome harness (Playwright, SwiftShader) that drives the real built page. The
checks used during development covered a full tour of all rooms, pickups, the document reader, the four
puzzles, the item box, saving, death and loading, a pistol fight, all three boss fights through to the
results screen, a scripted run of the key-item critical path, door and entry consistency, a simulated Xbox
controller, and phone portrait and landscape layouts.

```bash
python3 tools/run.py index.html my_script.py 1200x900          # desktop
python3 tools/run.py index.html my_script.py 390x844 mobile    # phone
```

## Known limits

* Voices depend on the browser; the *treatments* are layered, not applied to the browser's own voice (see above).
* Gamepad access can be blocked inside sandboxed iframes by the host page.
* Performance has been verified for correctness in software rendering only; real GPU frame rates will vary.
  The 320×240 mode exists for older phones.
* Saves live in `localStorage` (three tape slots), so they belong to one browser and one origin.

## Licence

Code and generated assets: MIT. Three.js is © its authors, MIT.
