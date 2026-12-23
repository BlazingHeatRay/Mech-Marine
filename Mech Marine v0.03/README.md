# Mech Marine — how the code is organised

A 2D metroidvania that runs in a web browser. There is no build step and nothing to install: open
`index.html` and the browser loads the files below in order.

## Folders at a glance

```
index.html            The page. Holds the game's <canvas> and loads every script, in order.
css/style.css         Page layout: centres the game and keeps the pixels sharp.
audio/                Music (mp3).
fonts/                The blocky pixel font (so it works without internet).
tools/                make-share-file.js: packs the game into one file for friends.
js/
  core/               Basic numbers, helper functions and saved settings.
  physics/            Everything about movement and collision.
  weapons/            The marine's guns: energy rifle, shotgun, machine gun, and switching between them.
  enemies/            The creatures: how each one looks and moves, and what it does.
  data/               Level data (room maps and how rooms connect).
  world/              Turning level data into playable rooms; platforms, breakable walls, pickups.
  graphics/           Everything that draws: colours, terrain, trees, the marine, backdrops, the CRT effect.
  input/              Keyboard, mouse and touch buttons.
  audio/              The music player.
  ui/                 Menus and the in-level HUD.
  scenes/             The screens: title menu, settings, controls, and playing a level.
  main.js             Starts the game and runs the main loop.
```

## Sending the game to friends

Don't send `index.html` by itself: it needs the folders next to it, and so it can't start when it is sent alone or
opened from inside a zip. Pack everything into one file instead and send that. With Node.js installed, run this from
the game's folder:

```
node tools/make-share-file.js "Mech Marine.html"
```

Make a new one after every change to the game: the packed file is a copy and doesn't update itself.

## Every file, in load order

| File | What it does |
|---|---|
| `js/core/constants.js` | Tile size (32 px), screen size (960×540), step length (1/60 s), and small maths helpers. |
| `js/physics/tuning.js` | **All movement numbers**: run speed, jump strength, gravity, wall slide, dash. Change the feel here. |
| `js/core/settings.js` | The player's options (music volume, touch buttons, debug), saved in the browser. |
| `js/graphics/palettes.js` | Shared colour data: menu greens, ground/grass/cave colours, rock colours. |
| `js/audio/music.js` | Plays the menu song and the level song, fading between them. |
| `js/audio/sfx.js` | The marine's sound effects (jets, landings, ground slam), made in code: no sound files. |
| `js/input/keyboard-mouse.js` | Turns keys into actions like `jump`, `left`, `dash`, and tracks the mouse. |
| `js/input/touch.js` | On-screen buttons for phones. |
| `js/graphics/screen.js` | The drawing canvases and the `text()` helper. |
| `js/graphics/pixel-art.js` | The shared tool that paints all the menu art on one grid of chunky 2x2 pixels: plates, stepped glows, beams. |
| `js/graphics/menu-planet.js` | The turning planet along the bottom of the menus. |
| `js/graphics/menu-warship.js` | The title menu's side-on battleship, its guns and laser, and the explosions. |
| `js/graphics/menu-marine.js` | The ghostly marine facing us on the title menu, and his moving eye. |
| `js/graphics/menu-colony.js` | The wrecked, spinning colony on the left of the title menu, and its debris. |
| `js/graphics/menu-scenery.js` | Puts the menu's space scene together: stars, marine, planet, wrecked colony, warship. |
| `js/ui/list-menu.js` | The up/down menu used on the title, settings and controls screens. |
| `js/graphics/jungle-backdrop.js` | The night jungle behind jungle rooms (remade Dec 20): sky, moon and moonbeams, four parallax layers (far ridge, mid jungle, near jungle, huge near trees), mist, fires with soft glows. Also the shared `PixBuf`, `seeded`, `drawGlow` and `flame` helpers. |
| `js/graphics/hive-bunker.js` | The Hive Bunker look: honeycomb steel plates, amber resin, egg cells, acid, and the hive background (girders, pipes, cocoons). |
| `js/world/mechanisms.js` | Moving platforms, breakable walls, hidden areas and pickups. |
| `js/data/levels.js` | **All level data**: every room's map and where its door gaps lead. |
| `js/world/room-builder.js` | Turns a text map into a grid of tiles the game can use, and works out each door gap's side (wall, ceiling or floor). |
| `js/graphics/terrain.js` | Paints a room's ground, grass, rocks and vines once into an image. Jungle rock texture (Dec 20): patches of blue-grey and brown, darker grey mottling, faint strata, rocks set into the rock, thin cracks, worn uneven edges and corners of different roundness (`ROCK`, `rockCol()`, `erode()`). |
| `js/graphics/flora.js` | Plants on jungle ground (Dec 20), grown from the tile grid: swaying grass and large ferns that bend as the marine and bugs pass, hanging vines, bushes, ferns, roots, burnt stalks near fire, short tufts in front of the marine, large shrubs, vines trailing a few tiles down grassy cliff faces, vines hanging from the grass down over the ground blocks below (fading into the dark rock), vines that loop down and back up into the grass, all vines thick and thorny, vines snaking across cave back walls, fireflies and falling leaves. Settings in `FLORA`, colours in `FL_COL`. Bioluminescence (Dec 20): plants glow blue and green (grass and fern tips, vine pods, specks in bushes, shrubs and trees); pink is only for the blue and pink glowing mushrooms on cave floors (`FL_COL.bio`, `FL_COL.shroom`).  Damage (Dec 20): plasma hits char nearby plants and burn away the ones right under the hit (`Flora.burn()`); claw slashes cut grass and ferns to stubs and sever vines (`Flora.cut()`). |
| `js/graphics/foreground.js` | The layer in front of the level (Dec 20): tall dark grass (scrolls 1.18×), large shrubs (1.3×) and tree trunks (1.5×). Grass and shrubs only rise where the bottom of the screen is solid ground outdoors; trees only cross outdoors; all fade in front of the marine, bugs and platforms. Settings in `FORE`. |
| `js/physics/collision.js` | How the marine bumps into walls, floors and ceilings. |
| `js/world/camera.js` | The camera: follows the marine, or locks onto an elevator, cargo pad or arena while the screen edges hold him in. |
| `js/world/room-cache.js` | Paints the rooms next door early (a few ms per frame), warms a room up while the screen is black, and frees old room pictures to stay inside a memory budget. |
| `js/world/decals.js` | Claw marks: three gouges left in walls, floors and ceilings where a claw attack strikes terrain. Numbers in `CLAW`. |
| `js/graphics/trees.js` | The big jungle trees you can place in levels (`T`), remade Dec 20 from Amazon trees: kapok (plank buttresses, umbrella crown), Brazil nut (tall bare column), strangler fig (root lattice, aerial roots), walking palm (stilt roots) and cecropia (candelabra branches, umbrella leaves). Their light comes from glowing blue or green veins in the bark, branches and roots (a separate light image added with a slow pulse). |
| `js/graphics/canopy.js` | The dark canopy and vines hanging in front over the top of open-sky jungle rooms. |
| `js/graphics/marine-sprite.js` | Draws and animates the marine from about 40 armour plates with ink outlines; the claw attack's timing and hit box. |
| `js/physics/player-movement.js` | Running, jumping, wall jumps, the dash — one step at a time. |
| `js/weapons/energy-rifle.js` | The energy rifle: tap fire for blue plasma shots, hold it about 2 s and let go for a charged blast that bursts on the first bug it hits. Numbers in `RIFLE` at the top. |
| `js/world/casings.js` | Spent shotgun shells, machine gun brass and belt links: they bounce, settle and lie on the ground for a while. Numbers in `CASING`. |
| `js/weapons/kinetic-guns.js` | The double-barrel shotgun and the belt-fed machine gun: firing, pellets and bullets, damage falloff with distance, the break-open reload, ejecting casings. Numbers in `GUNS`. |
| `js/weapons/weapons.js` | The arsenal: which gun is out, switching (Q, 1/2/3, mouse wheel, SWAP on phones), and the weapon panel in the HUD. |
| `js/graphics/plate-painter.js` | The brushes that paint enemies out of plates, in the marine's style. |
| `js/graphics/drop-pod.js` | The marine's drop pod behind the start of the campaign, and the harmless fires around it (scenery only). |
| `js/enemies/hive-warrior-sprite.js` | The hive bugs' look and animations: Warrior (claws), Gunner (red blasters) and Wasp (wings, flies). Each frame is painted once, then reused. |
| `js/enemies/hive-mind.js` | What the bugs do together (Dec 21): shared alert, attack turns, spacing, flanking, the knight's command. Numbers in `MIND`. |
| `js/enemies/enemies.js` | How each bug behaves: senses, flinching, wind-ups, hunting (`huntWarrior`, `huntGunner`, `huntKnight`, `fly`), fire; and the test room's signs, labels and screen. Numbers in `ENEMY` and `BUGS`. |
| `js/world/health.js` | The marine's health and shield: taking hits (shield first), shield recharge, going down, and the health pickups dead bugs sometimes drop. Numbers in `VITALS`, `SHIELD`, `DROPS`. |
| `js/enemies/tyrant-sprite.js` | The Hive Tyrant boss's look and animations. |
| `js/enemies/tyrant.js` | What the Hive Tyrant does: its attacks (cannons, missiles, tail), getting angry, dying, its health bar. Numbers in `TYRANT`. |
| `js/world/keys.js` | The key a boss drops and the locked doors keys open (`lock` on a door in `levels.js`). |
| `js/scenes/scene-manager.js` | Keeps track of which screen is showing. |
| `js/ui/hud.js` | Room name, power-cell counter, centre messages, and the health and shield bars (top left) during a level. |
| `js/scenes/menu-scenes.js` | Title menu, Settings and Controls screens, and the pause menu (`PauseMenu`). |
| `js/scenes/game-scene.js` | Playing a level: ties rooms, the marine, platforms, pickups and the camera together. Also checkpoints and saving (`activateCheckpoint`, `save`, `restore`). |
| `js/graphics/crt.js` | The green retro-monitor effect on top of everything. |
| `js/main.js` | Starts on the title menu and runs the loop: update 60 times a second, then draw. |

## Why the order matters

These are plain scripts (not modules), so they all share one set of global names. For example
`ctx` (the drawing surface) is created in `screen.js` and used by every drawing file. Code that
runs **while a file is loading** can only use things from files listed **above** it in
`index.html`. Code inside functions runs later, so it can use anything.

## How a frame works

1. `main.js` asks the browser to call `frame()` about 60 times a second.
2. The game is updated in fixed 1/60-second steps (`scene.update(DT)`), so physics behave the
   same on every computer.
3. The current scene draws into a hidden 960×540 canvas (`scene.draw()`).
4. `crt.js` copies that canvas to the screen with the scanline effect.

## Common changes

- **Make the marine jump higher, run faster, etc.:** edit `js/physics/tuning.js`.
- **Give a room the Hive Bunker look:** add `theme: "hive"` to its entry in `WORLDS` in `js/data/levels.js`
  (rooms without a theme are jungle). Fire tiles become acid there, and vine walls become resin webbing.
- **Platforms inside caves or the bunker:** use `_` instead of `=`; it's the same one-way platform, with the back wall
  behind it instead of open sky. The player drops through any platform by pressing Down (or Down + Jump).
- **Cargo lift:** put `+` track beside a platform. It waits at its end until you step on it, carries you to the other
  end, and comes back when you stand near the far end. 8+ tiles wide, it draws as a big cargo pad. Blocks of `Q` on a
  moving platform are crates that ride along with it (speed: `PAD` in mechanisms.js).
- **Bottomless pit:** `X` tiles (they can replace the room's edge too). Falling in defeats the marine: he goes back to
  the last checkpoint (`defeat()` in game-scene.js, ready for enemies later).
- **Loop elevator:** draw a closed rectangle of `o` tiles. Cars ride up the left side, across the top, down the right
  side and back along the bottom, nonstop (speed and spacing: `LOOP`, `LOOP_CAR`, `LOOP_GAP` in mechanisms.js).
- **Giant tree:** `K` tiles are its trunk (drawn as bark, in the background) and `~` tiles are its branches (one-way
  ledges drawn as wooden limbs with leaves). Leaves grow automatically on the tops of the trunk and limbs.
- **Doors in the ceiling or floor:** put the `D` in the room's top or bottom row; it becomes a 3-wide hole (the `D`
  is its middle tile). Jumping up into a ceiling hole pops you up through the floor hole of the room above, and
  dropping into a floor hole drops you in through the ceiling of the room below. Leave open space above a floor
  hole and floor on both sides of it, so the marine has somewhere to land when he comes up through it.
- **Add or change a room:** make it in the level editor, export it, and paste the map into
  `MAPS` and an entry into `WORLDS` in `js/data/levels.js`. The tile letters are listed at the top
  of that file and in `js/world/mechanisms.js`.
- **Change ground or grass colours:** `GC` in `js/graphics/palettes.js`.
- **Change the title menu scene:** `GHOST` in `js/graphics/menu-marine.js` is how see-through the marine is; `SHIP`,
  `CANNON` and `LANCE` at the top of `js/graphics/menu-warship.js` are the ship's place and how often it fires; `PL` in
  `js/graphics/menu-planet.js` is the planet's size and position. Menu art must stay pixelated: draw it with the helpers
  in `js/graphics/pixel-art.js`, never with smooth lines, circles or blurs.
- **Add a song:** put the mp3 in `audio/`, add it to `TRACKS` in `js/audio/music.js`, and give a
  world or room `music: "yourName"` in `js/data/levels.js`. Hive Bunker rooms (theme "hive") play `hive` (Machine Room March)
  unless they name their own.
- **Change how the marine looks:** edit `js/graphics/marine-sprite.js`. Colours and armour shapes are lists near the
  top; `STRIDE` sets how long and slow his steps are.
- **Change how he aims:** the keys-to-direction rule is `aim()` in `js/graphics/marine-sprite.js`; `RIFLE_POSES` in the
  same file says where his arm goes for each direction.
- **Change a sound effect:** edit its recipe in `SOUNDS` in `js/audio/sfx.js` (pitch, length and volume of each layer).
- **Change the dash attack** (claws during a dash): `ATKS.x` (angles), `ATX` (timing), `hitbox()` (reach) and
  `drawBigTrail()` (the slash effect) in `js/graphics/marine-sprite.js`.
- **Change the ground slam:** `SLAM` (falling speed), `SLAMWAIT` and `RECOVER` (the pause afterwards) in `js/physics/tuning.js`.
  It smashes breakable floor he lands on and walls or floor within `SHOCK` tiles (`slamHits()` in `js/world/mechanisms.js`).
- **Close off a room over open sky:** use the `!` tile (sky barrier). It is solid but invisible, so the backdrop shows
  through, and it can replace the room's edge tiles. Shots fly out through it, and claws, scorch and wall grip ignore it
  (`rockAt()` in `js/physics/collision.js`). Keep it 8+ open rows above anywhere he can stand; if he does reach it, he
  glides to a stop under it (`SKYSOFT`, `SKYEASE` in `js/physics/tuning.js`).
- **Change the jungle plants** (Dec 20): `FLORA` at the top of `js/graphics/flora.js` (how many tufts, large ferns, bushes,
  ferns and vines; burn range near fire; foreground spacing and scroll speed; how the grass springs back; firefly
  density). Colours: `FL_COL`. Backdrop layer colours: `JUNGLE` in `js/graphics/jungle-backdrop.js`. Foreground grass, shrubs and trees: `FORE` in
  `js/graphics/foreground.js` (scroll speed `k`, spacing `gap`, see-through amount `fade`, colours `col`).
- **Change the version number on the title menu:** `GAME_VERSION` in `js/core/constants.js`.
- **Change how room pictures are kept and painted early:** `ROOMCACHE` at the top of `js/world/room-cache.js`
  (`budget` = most picture pixels kept, `slice` / `fadeSlice` = milliseconds of painting per frame, `nearer` = how much
  nearer a door must be before its room may push out another room next door, `slow` / `spare` = when painting rests).
  Early painting runs once per picture shown (`FrameClock` in `js/core/constants.js`). Rooms are painted in
  pieces by `bakeJob()` in `js/graphics/terrain.js` (`BAKE_PIECE` sets the piece sizes); `bakeRoom()` paints one all at once.
- **Change the canopy over open-sky rooms:** colours, `BAND` and `VINE_GAP` at the top of `js/graphics/canopy.js`. It
  hangs wherever a jungle room's top row is `!` with open air under it.
- **Ceiling corners:** a jump that clips a ceiling corner by up to `CORNER` (8) pixels slides around it (`tuning.js`).
- **Change the wall grip:** `WALLSTICK` (how long he holds on after you let go) and `WALLGRACE` (how long a late jump
  still counts) in `js/physics/tuning.js`.
- **Lock the camera to something:** rides do it by themselves. A room's `rideCam` list in `js/data/levels.js` says which
  kinds (normally `["loop", "hl"]`; add `"v"` or `"h"` for small elevators or ferries, or use `[]` for none). For a boss
  arena or set piece call `this.cam.lock(target, options)` and `this.cam.release()`; see the top of `js/world/camera.js`.
- **Change how the jungle backdrop scrolls up and down:** `FLOOR` and `RISE` in `js/graphics/jungle-backdrop.js`. It is
  tied to the bottom of each room.
- **Put an enemy in a room:** add `enemies: [{ kind: "warrior", x: 12, y: 15 }]` to the room's entry in `WORLDS` in
  `js/data/levels.js` (x, y = the tile it stands in). `respawn: 3` makes it grow back after 3 seconds.
- **Change the Hive Warrior:** size (`SCALE`), the wasp eye (`eye()`), colours, shapes (`SH`), animation speeds (`ANIMS`) and poses (`POSES`) are in
  `js/enemies/hive-warrior-sprite.js`; health and how far it sees are in `ENEMY` in `js/enemies/enemies.js`.
- **Change the energy rifle:** `RIFLE` at the top of `js/weapons/energy-rifle.js` (shot speed, damage, fire rate, charge
  time, `reach`); the shots' look in `drawBolt()` / `drawBall()`; the sounds `zap`, `blast`, `charge`, `charged`, `fizz` in
  `js/audio/sfx.js`. The barrel's end is `MUZZLE` in `js/graphics/marine-sprite.js`.
- **Change health, the shield or health pickups:** `VITALS` (full health, health lost per hit, where the bar turns
  yellow and red, the safe moment after a hit), `SHIELD` (size, how much a hit takes, recharge wait and speed) and
  `DROPS` (odds per bug, heal amount, how long a pickup lies there) at the top of `js/world/health.js`. The bars are
  `drawVitals()` in `js/ui/hud.js`; sounds `shieldHit`, `shieldBreak`, `shieldUp`, `shieldFull`, `hurt`, `heal` and
  `marineDown` in `js/audio/sfx.js`.
- **Change the controls:** the `map` list near the top of `js/input/keyboard-mouse.js`.

## Checkpoints and saving

Stepping on a checkpoint (the `E` tile) lights it green and saves the game in the browser
(localStorage key `mm-save-campaign`): which checkpoint, power cells found, abilities, walls already
smashed and play time. The title menu then shows **Continue**. `goToCheckpoint()` in
`game-scene.js` is what future enemy attacks will call when the marine is defeated.

## Words used in the comments

- **Tile**: one 32×32 block of a level. Maps are written one character per tile.
- **Grid**: the room as numbers, one per tile: 0 air, 1 solid, 2 fire, 3 cave wall (background).
- **Hitbox / AABB**: the invisible rectangle used for collisions (the marine's is 28×52 px).
- **Scene**: one screen of the game (title, settings, controls, or a level).
- **Bake**: draw something once into an image, then reuse the image each frame (much faster).
- **Parallax**: background layers that scroll slower than the level, so they look far away.
- **dt**: the time one step or frame lasts, in seconds.
