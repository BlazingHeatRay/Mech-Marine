/*
 * game-scene.js — playing a level. This is the "conductor" that ties everything together.
 *
 * constructor()  builds every room of the chosen world and places the marine at the start
 * loadRoom()     enters a room (through a door gap or at the start point)
 * update(dt)     one game step: platforms, the marine, claws vs walls, rifle shots, pickups, fire,
 *                walking through door gaps, and the camera following the marine
 * draw()         paints the backdrop, trees, terrain, platforms, pickups, the marine and the HUD
 * The camera itself is camera.js.
 * Also: breakWall() (smash a breakable wall and reveal secrets), collect() (pickups),
 * pause() / resume() / quit() (the pause menu, PauseMenu in menu-scenes.js: while it is open, update() does nothing else),
 * say() (show a banner) and music() (which song this room uses).
 */

class GameScene {
  // Build every room of this world ("campaign" or "dev") and put the marine at the start.
  // save = a saved game to continue from (see restore()), or nothing for a new game.
  constructor(key, save = null) {
    this.key = key;
    this.world = WORLDS[key];
    this.rooms = {};
    for (const id in this.world.rooms) this.rooms[id] = buildRoom(id, this.world.rooms[id]);
    this.p = newPlayer({ ...this.world.abil });
    Health.refill(this.p); // full health and shield
    this.cam = new GameCamera();
    this.punch = { x: 0, y: 0 }; // camera kick from the jets
    this.paused = null; // the open pause menu, or null while playing
    this.fade = 1;
    this.trans = { phase: 1 };
    this.fps = 60;
    this.t = 0;
    this.fx = [];
    this.banner = null;
    this.time = 0;
    this.cells = 0;
    this.got = new Set();
    this.shake = 0;
    this.checkpoint = null; // the last checkpoint stepped on: { room, x, y }
    this.totalCells = Object.values(this.rooms).reduce(
      (n, r) => n + r.pickups.filter((k) => k.kind === "P").length,
      0
    );
    this.loadRoom(this.world.start, null);
    if (save) this.restore(save);
  }
  // Enter a room. doorId = the gap we arrive through (null at the very start: use the spawn tile).
  loadRoom(id, doorId) {
    const r = (this.room = this.rooms[id]),
      p = this.p;
    RoomCache.enter(this, r); // its picture: painted early, or now (hidden by the fade); old rooms freed (room-cache.js)
    Mech.reset(r.plats);
    if (this.lastRoom && this.lastRoom !== r) for (const e of this.lastRoom.enemies) if (e.kind.boss) e.S.free(); // a boss's pictures are big: let them go
    this.lastRoom = r;
    Enemies.reset(r);
    Keys.enter(this, r); // a beaten boss stays gone; locked doors (keys.js)
    Weapons.reset(); // no shots or dropped casings carry over between rooms
    Decals.reset(); // claw marks stay behind in the room you left
    Health.resetRoom(r); // health pickups nobody took stay behind too
    this.sealed = false; // a boss arena only stays shut while its fight is on
    p.plat = null; // platforms start from their home positions every time you enter
    const keep = p.vx,
      d = doorId && r.doors.find((o) => o.id === doorId);
    if (d && d.side === "n") {
      // dropped in through a hole in the ceiling: keep falling into the room
      p.x = (d.x + d.w / 2) * TILE - p.w / 2;
      p.y = (d.y + d.h) * TILE + 2;
      p.vy = Math.max(p.vy, 200);
    } else if (d && d.side === "s") {
      // jumped up through a hole in the floor: pop up out of it and hop onto the floor beside it
      const side = p.face || 1;
      p.x = (d.x + d.w / 2) * TILE - p.w / 2;
      p.y = d.y * TILE - p.h - 6;
      p.vy = -900;
      p.vx = side * RUN;
      p.face = side;
      p.lock = 0.3; // keep drifting sideways so he lands beside the hole, not back in it
      p.airDash = 1;
    } else if (d) {
      const out = d.x + d.w / 2 < r.w / 2 ? 1 : -1; // step out of the gap, into the room
      p.x = out > 0 ? (d.x + d.w) * TILE + 4 : d.x * TILE - p.w - 4;
      p.y = (d.y + d.h) * TILE - p.h;
      p.face = out;
    } else if (r.spawn) {
      p.x = r.spawn[0] * TILE + (TILE - p.w) / 2;
      p.y = r.spawn[1] * TILE - p.h;
    }
    const vert = d && (d.side === "n" || d.side === "s");
    if (!(d && d.side === "n")) p.slam = 0; // a ground slam carries on down through a hole in the floor, but nowhere else
    p.recT = 0;
    if (!vert) {
      p.vx = d ? keep : 0;
      p.vy = 0;
      p.lock = 0;
    }
    p.safe = { x: p.x, y: p.y };
    this.snapCam();
  }
  // After touching fire: back to the last safe spot.
  respawn() {
    const p = this.p;
    p.x = p.safe.x;
    p.y = p.safe.y;
    p.vx = p.vy = 0;
    p.lock = 0;
    p.plat = null;
    p.dashT = 0;
    p.slam = p.recT = 0;
    this.snapCam();
    this.fade = 1;
    this.trans = { phase: 1 };
  }
  snapCam() {
    this.cam.snap(this.p, this.room);
  }
  // which song this room plays: its own, else Machine Room March in the Hive Bunker, else the world's song
  music() {
    return this.room.music || (this.room.theme === "hive" ? "hive" : null) || this.world.music || "jungle";
  }
  say(title, sub, sub2, dur, col) {
    this.banner = { title, sub, sub2, t: 0, dur: dur || (sub ? 4.5 : 1.6), col };
  }
  // Smash breakable wall number i in room r: dust and debris, open any hidden area it sealed, repaint the terrain.
  // quiet = true is used when loading a saved game: the wall is simply gone, with no dust and no repaint
  // (the room hasn't been drawn yet, so it will be drawn without the wall anyway).
  breakWall(r, i, quiet = false) {
    const wl = r.walls[i];
    if (wl.broken) return;
    wl.broken = true;
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1,
      y1 = -1;
    const grow = (x, y) => {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    };
    const opening = r.secrets.filter((s) => s.walls.has(i) && !s.open);
    for (const [x, y] of wl.cells) grow(x, y);
    for (const s of opening) {
      grow(s.x0, s.y0);
      grow(s.x1, s.y1);
    }
    const R = 5;
    if (!quiet) for (const s of opening) s.cover = snapshot(r, x0 - R, y0 - R, x1 + R + 1, y1 + R + 1); // what it looked like before: fades out over the new terrain
    const G = (x, y) => (x < 0 || y < 0 || x >= r.w || y >= r.h ? 1 : r.grid[y * r.w + x]);
    for (const [x, y] of wl.cells) {
      let n3 = 0,
        n0 = 0;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const t = G(x + a, y + b);
        if (t === 3) n3++;
        else if (t === 0 || t === 2) n0++;
      }
      r.grid[y * r.w + x] = n3 > n0 ? 3 : 0; // the hole shows cave wall if it opened between caves
      if (quiet) continue;
      for (let k = 0; k < 6; k++)
        this.fx.push({
          x: (x + Math.random()) * TILE,
          y: (y + Math.random()) * TILE,
          vx: (Math.random() - 0.5) * 260,
          vy: -60 - Math.random() * 240,
          a: 0,
          life: 0.6 + Math.random() * 0.6,
          s: Math.random() < 0.4 ? 6 : 4,
          g: 1,
          c: Math.random() < 0.5 ? "#58606a" : Math.random() < 0.5 ? "#7c858b" : "#3e464c",
        });
      for (let k = 0; k < 3; k++)
        this.fx.push({
          x: (x + Math.random()) * TILE,
          y: (y + Math.random()) * TILE,
          vx: (Math.random() - 0.5) * 60,
          vy: -20 - Math.random() * 30,
          a: 0,
          life: 0.8 + Math.random() * 0.6,
          s: 8,
          c: "rgba(150,160,165,.35)",
        });
    }
    for (const s of opening) {
      s.open = true;
      s.fade = quiet ? 0 : 1;
    }
    if (quiet) return;
    rebakeRegion(r, x0 - R, y0 - R, x1 + R + 1, y1 + R + 1);
    this.shake = 0.2;
  }
  // ===== Checkpoints and saving =====
  // Stepping on a checkpoint makes it the active one (only one is lit at a time) and saves the game.
  activateCheckpoint(k) {
    for (const r of Object.values(this.rooms)) for (const q of r.pickups) if (q.kind === "E") q.on = false;
    k.on = true;
    this.checkpoint = { room: this.room.id, x: k.x, y: k.y };
    this.save();
    this.say("CHECKPOINT", "Progress saved. Fall in battle and you'll come back here.", null, 3.5, "#7dff8f");
    const cx = (k.x + 0.5) * TILE,
      cy = (k.y + 1) * TILE - 60;
    for (let n = 0; n < 24; n++) {
      const a = Math.random() * 6.283,
        sp = 60 + Math.random() * 160;
      this.fx.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        a: 0,
        life: 0.5,
        s: 4,
        c: "#7dff8f",
      });
    }
  }
  // Boss arena camera. A room with an "arena" zone (levels.js, in tiles) locks the view to it as soon as the marine
  // is down inside it: the view eases after him but never shows outside the zone, and the zone's sides hold him in.
  // While the arena is sealed (sealArena(), for the boss fight) the top holds him in too; open, he can climb out
  // the top and the camera goes back to following him.
  arenaCam(p, r) {
    const a = r.arena;
    if (!a) return;
    const z = { x: a.x * TILE, y: a.y * TILE, w: a.w * TILE, h: a.h * TILE },
      inside = p.x >= z.x && p.x + p.w <= z.x + z.w && p.y >= z.y && p.y + p.h <= z.y + z.h,
      mine = this.cam.locked && this.cam.opts.zone && this.cam.opts.arena === r.id;
    if (!mine && inside) this.cam.lock(this.cam.zone(), { zone: z, arena: r.id, edges: this.sealed ? "lrtb" : "lrb" });
    else if (mine) {
      this.cam.opts.edges = this.sealed ? "lrtb" : "lrb";
      if (!this.sealed && p.y + p.h < z.y) this.cam.release(); // climbed out of the arena
    }
  }
  // For the boss fight: shut the arena (sealArena(true)) when the boss wakes, open it (false) when it is beaten.
  sealArena(on) {
    this.sealed = on;
  }
  // What gets saved: where the checkpoint is, power cells found, abilities, walls already smashed, play time.
  // It goes in the browser's localStorage (one save per world), so "Continue" on the title menu can pick it up.
  save() {
    const broken = {},
      layouts = {};
    for (const [id, r] of Object.entries(this.rooms)) {
      const list = r.walls.map((w, i) => (w.broken ? i : -1)).filter((i) => i >= 0);
      if (list.length) {
        broken[id] = list;
        layouts[id] = wallLayout(r); // so a later room redesign can't smash the wrong walls
      }
    }
    const data = {
      v: 2,
      checkpoint: this.checkpoint,
      cells: this.cells,
      got: [...this.got],
      abil: this.p.abil,
      broken,
      layouts,
      time: this.time,
    };
    try {
      localStorage.setItem("mm-save-" + this.key, JSON.stringify(data));
    } catch (e) {} // storage can be switched off in some browsers: the game still plays, it just can't save
  }
  static loadSave(key) {
    try {
      const d = JSON.parse(localStorage.getItem("mm-save-" + key));
      if (d && d.v === 1) {
        // Saves from before Dec 19 2026: some rooms got extra sky rows on top since (ROOMS_GROWN in levels.js),
        // so their checkpoints and collected pickups sit that many rows lower now.
        const down = (room, y) => y + (ROOMS_GROWN[room] || 0);
        if (d.checkpoint) d.checkpoint.y = down(d.checkpoint.room, d.checkpoint.y);
        d.got = (d.got || []).map((k) => k.replace(/^([^:]+):(\d+),(\d+)$/, (m, room, x, y) => room + ":" + x + "," + down(room, +y)));
        d.v = 2;
      }
      return d && d.v === 2 && d.checkpoint && WORLDS[key].rooms[d.checkpoint.room] ? d : null;
    } catch (e) {
      return null;
    }
  }
  // Put everything back the way the save describes, then stand the marine on the checkpoint.
  restore(d) {
    Object.assign(this.p.abil, d.abil);
    this.got = new Set(d.got);
    // count the power cells that still exist (a redesigned room may have lost one since the save)
    this.cells = Object.values(this.rooms).reduce(
      (n, r) => n + r.pickups.filter((k) => k.kind === "P" && this.got.has(r.id + ":" + k.x + "," + k.y)).length,
      0
    );
    this.time = d.time || 0;
    for (const [id, list] of Object.entries(d.broken || {})) {
      const r = this.rooms[id];
      if (!r) continue;
      // walls are saved by number, so only reopen them if the room's walls are still laid out the same way
      if (d.layouts ? d.layouts[id] !== wallLayout(r) : ROOMS_REDRAWN.includes(id)) continue;
      for (const i of list) if (r.walls[i]) this.breakWall(r, i, true);
    }
    this.checkpoint = d.checkpoint;
    const k = this.rooms[d.checkpoint.room].pickups.find(
      (q) => q.kind === "E" && q.x === d.checkpoint.x && q.y === d.checkpoint.y
    );
    if (k) k.on = true;
    this.goToCheckpoint();
  }
  // The marine is defeated (fell into a bottomless pit; later: killed by enemies): back to the last checkpoint.
  defeat() {
    this.say("MARINE DOWN", this.checkpoint ? "Back to the last checkpoint" : "No checkpoint yet: back to solid ground", null, 2.2, "#ff5c5c");
    this.shake = 0.3;
    const r = this.room;
    this.goToCheckpoint();
    if (this.room === r && r.enemies.some((e) => e.kind.boss && e.awake && e.anim !== "death")) {
      Enemies.reset(r); // came back inside the arena: the boss starts over
      Keys.enter(this, r);
      this.sealArena(false);
    }
    Health.refill(this.p); // he comes back with full health and shield
  }
  // Move the marine onto the active checkpoint (used by Continue, and when the marine is defeated).
  goToCheckpoint() {
    const c = this.checkpoint;
    if (!c) return this.respawn(); // no checkpoint yet: just the last safe spot
    if (this.room !== this.rooms[c.room]) this.loadRoom(c.room, null);
    else Mech.reset(this.room.plats); // same room: platforms go home too (a cargo pad left out over the pit would take minutes to come back)
    const p = this.p;
    p.x = (c.x + 0.5) * TILE - p.w / 2 + 40; // stand just beside the mast, not inside the lamp's glow
    p.y = (c.y + 1) * TILE - p.h;
    p.vx = p.vy = 0;
    p.plat = null;
    p.safe = { x: p.x, y: p.y };
    p.slam = p.recT = 0;
    this.snapCam();
    this.fade = 1;
    this.trans = { phase: 1 };
  }
  // The marine touched pickup k: P = power cell, U = wall-grip upgrade, E = checkpoint.
  collect(k, key) {
    const p = this.p;
    if (k.kind === "E") {
      if (!k.on) this.activateCheckpoint(k); // checkpoints switch on when you step on them
      return;
    }
    this.got.add(key);
    const cx = (k.x + 0.5) * TILE,
      cy = (k.y + 0.5) * TILE;
    for (let n = 0; n < 18; n++) {
      const a = Math.random() * 6.283,
        sp = 60 + Math.random() * 180;
      this.fx.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        a: 0,
        life: 0.4 + Math.random() * 0.3,
        s: 4,
        c: k.kind === "P" ? "#8ffaff" : "#ffb347",
      });
    }
    if (k.kind === "P") {
      this.cells++;
      this.say("+1 POWER CELL   " + this.cells + " / " + this.totalCells, null, null, 1.8, "#8ffaff");
    } else if (k.kind === "U") {
      p.abil.wallJump = true;
      this.say(
        "WALL GRIP ONLINE",
        "Every wall is a vine wall now: slide down it and jump to kick off.",
        null,
        5,
        "#ffb347"
      );
    }
  }
  // ===== The pause menu =====
  pause() {
    this.paused = new PauseMenu(this);
    Sfx.hold(true);
  }
  resume() {
    this.paused = null;
    Sfx.hold(false);
  }
  quit() {
    Sfx.stopCharge(); // these two would otherwise ring on over the title menu
    Sfx.stopDive();
    this.resume();
    setScene(new MenuScene());
  }
  // ===== One game step (called 60 times a second) =====
  update(dt) {
    if (this.paused) return this.paused.update(); // paused: nothing in the level moves, no timer runs
    if (Input.hit("pause")) return this.pause();
    this.t += dt;
    skyStep(dt);
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }
    for (const f of this.fx) {
      f.a += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.g) f.vy += 900 * dt;
    }
    this.fx = this.fx.filter((f) => f.a < f.life);
    this.shake = Math.max(0, this.shake - dt);
    // Gone down (health at 0): everything holds while the sparks fly, then back to the checkpoint.
    if (this.p.downT > 0 && !this.trans) {
      this.p.downT -= dt;
      if (this.p.downT <= 0) {
        this.p.downT = 0;
        this.defeat();
      }
      return;
    }
    // While fading between rooms nothing else moves.
    if (this.trans) {
      // fading out to a door: paint (and warm up) the room behind it
      if (!this.trans.phase && this.trans.door) RoomCache.step(this, ROOMCACHE.fadeSlice, this.rooms[this.trans.door.to]);
      this.fade += ((this.trans.phase ? -1 : 1) * dt) / 0.18;
      if (!this.trans.phase && this.fade >= 1) {
        this.fade = 1;
        this.loadRoom(this.trans.door.to, this.trans.door.toId);
        this.trans.phase = 1;
      } else if (this.trans.phase && this.fade <= 0) {
        this.fade = 0;
        this.trans = null;
      }
      return;
    }
    RoomCache.step(this, ROOMCACHE.slice); // paint the rooms next door early, a little each frame
    this.time += dt;
    const p = this.p,
      r = this.room;
    // Moving platforms first, then the marine (so the marine can ride them).
    Mech.update(r.plats, dt, p);
    // Ground slam: crash through breakable floor just before he reaches it, and let the shockwave break walls beside him.
    const solid = (x, y) => solidAt(r, x, y);
    if (p.slam && p.slam + dt >= SLAMWAIT)
      for (const i of Mech.slamHits(p, r, solid, SLAM * dt + 2)) this.breakWall(r, i);
    updatePlayer(p, r, dt);
    if (p.slamHit) for (const i of Mech.slamHits(p, r, solid, 0)) this.breakWall(r, i);
    this.slammed = !!p.slamHit; // did a ground slam land on this very step? (it also hits enemies)
    Marine.tick(p, dt);
    // The jets lighting shoves the camera: it lags behind the launch for a moment, then catches up.
    if (p.kick) {
      this.punch.x += p.kick.x;
      this.punch.y += p.kick.y;
      this.shake = Math.max(this.shake, p.kick.shake ?? 0.07); // shake: 0 = a kick with no shake (machine gun)
      p.kick = null;
    }
    this.punch.x *= 0.86;
    this.punch.y *= 0.86;
    if (p.grip && !p.abil.wallJump && !this.gripTip) {
      this.gripTip = true;
      this.say(
        "VINE WALL",
        "Hold toward it to slide. Press jump to kick off, then steer back to climb.",
        null,
        5,
        "#7cf0b0"
      );
    }
    for (const s of r.secrets) if (s.open && s.fade > 0) s.fade = Math.max(0, s.fade - dt / 0.7);
    Decals.update(dt);
    {
      // Claws: if the attack's hit box touches a breakable wall, smash it.
      const hb = Marine.hitbox(p); // claws: smash breakable walls, else throw sparks off terrain (enemies will use the same hit area)
      if (hb) Flora.cut(this, hb, p.atk); // claws cut grass, ferns, vines and bushes in their path (flora.js)
      if (hb && !p.atk.hit) {
        const ws = Mech.wallsHit(hb, r);
        if (ws.length) {
          p.atk.hit = true;
          for (const i of ws) this.breakWall(r, i);
        } else {
          const cx0 = p.x + p.w / 2,
            cy0 = p.y + p.h / 2;
          let best = null,
            bd = 1e9;
          // Only the down slash strikes the ground he stands over. The other swings (the dash attack's tall hit box
          // above all) reach below his feet, but marking or sparking the floor there looks like a stray hit.
          const yEnd = p.atk.dir === "d" ? hb.y + hb.h : Math.min(hb.y + hb.h, p.y + p.h - 6);
          for (let y = hb.y; y <= yEnd; y += 6)
            for (let x = hb.x; x <= hb.x + hb.w; x += 6)
              if (rockAt(r, Math.floor(x / TILE), Math.floor(y / TILE))) { // (claws pass through the sky barrier)
                const d = (x - cx0) ** 2 + (y - cy0) ** 2;
                if (d < bd) {
                  bd = d;
                  best = [x, y];
                }
              }
          if (best) {
            p.atk.hit = true;
            // which face of the block did the claws strike? the open side that faces the marine
            const tx = Math.floor(best[0] / TILE),
              ty = Math.floor(best[1] / TILE),
              faces = [
                [-1, 0],
                [1, 0],
                [0, -1],
                [0, 1],
              ].sort((a, b) => (b[0] * (cx0 - best[0]) + b[1] * (cy0 - best[1])) - (a[0] * (cx0 - best[0]) + a[1] * (cy0 - best[1])));
            const [nx, ny] = faces.find(([a, b]) => !rockAt(r, tx + a, ty + b)) || [-p.face, 0];
            const sx = nx ? (nx < 0 ? tx * TILE : (tx + 1) * TILE) : best[0],
              sy = ny ? (ny < 0 ? ty * TILE : (ty + 1) * TILE) : best[1],
              big = p.atk.dir === "x";
            Decals.claw(r, sx, sy, nx, ny, p.atk.face, big); // claw gouges in the rock
            Marine.sparks(p, sx, sy, nx, ny, big);
            this.shake = Math.max(this.shake, big ? 0.12 : 0.05);
          }
        }
      }
    }
    Weapons.update(this, dt); // the current gun, switching, shots in flight, falling casings
    Enemies.update(r, dt, this);
    Keys.update(this, dt); // boss keys and locked doors
    Health.update(this, dt); // shield recharge, the health bar's trail, health pickups
    if (p.downT > 0) return; // just went down
    // Pickups: collect any the marine overlaps.
    for (const k of r.pickups) {
      const key = r.id + ":" + k.x + "," + k.y;
      if (this.got.has(key)) continue; // pickups
      const kx = (k.x + 0.5) * TILE,
        ky =
          k.kind === "E"
            ? (k.y + 1) * TILE - 30
            : k.kind === "U"
              ? (k.y + 1) * TILE - 40
              : (k.y + 1) * TILE - 12,
        rx = k.kind === "E" ? 24 : 14,
        ry = k.kind === "E" ? 34 : 16;
      if (p.x < kx + rx && p.x + p.w > kx - rx && p.y < ky + ry && p.y + p.h > ky - ry) this.collect(k, key);
    }
    const hy = Math.floor((p.y + p.h - 2) / TILE),
      fx = Math.floor(p.x / TILE),
      fx2 = Math.floor((p.x + p.w - 1) / TILE);
    // Fell into a bottomless pit? Defeated: back to the last checkpoint.
    if (
      tileAt(r, Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h / 2) / TILE)) === 4 ||
      p.y > r.h * TILE
    ) {
      this.defeat();
      return;
    }
    // Fell into fire? Back to the last safe spot. Otherwise remember this spot if it is safe ground.
    if (tileAt(r, Math.floor((p.x + p.w / 2) / TILE), hy) === 2) {
      this.respawn();
      return;
    } // fell into fire
    if (
      p.grounded &&
      !p.plat &&
      solidAt(r, fx, hy + 1) &&
      solidAt(r, fx2, hy + 1) &&
      tileAt(r, fx - 1, hy) !== 2 &&
      tileAt(r, fx2 + 1, hy) !== 2
    ) {
      p.safe.x = p.x;
      p.safe.y = p.y;
    }
    const pc = p.x + p.w / 2; // walking into a gap carries you to the next area
    // Walking into a door gap starts the fade to the next room.
    const gap = r.doors.find(
      (d) => pc > d.x * TILE && pc < (d.x + d.w) * TILE && p.y < (d.y + d.h) * TILE && p.y + p.h > d.y * TILE
    );
    if (gap && this.rooms[gap.to] && !Keys.shut(gap)) {
      this.trans = { door: gap, phase: 0 };
      return;
    }
    this.arenaCam(p, r);
    // The camera: follows the marine, or stays fixed to the elevator he is riding.
    this.cam.step(p, r, dt, (dx, dy) => moveBody(p, r, dx, dy));
    Flora.update(r, this, dt); // grass and vines: wind, and bending as the marine and the bugs pass (flora.js)
  }
  // ===== Draw everything, back to front =====
  draw() {
    if (this.paused) this.paused.draw();
    else this.drawLevel();
  }
  drawLevel() {
    const r = this.room,
      p = this.p,
      sk = this.shake > 0 ? 4 : 0,
      // the kick never shows past the room's edges
      kx = r.w * TILE <= VW ? 0 : clamp(this.cam.x + this.punch.x, 0, r.w * TILE - VW) - this.cam.x,
      ky = r.h * TILE <= VH ? 0 : clamp(this.cam.y + this.punch.y, 0, r.h * TILE - VH) - this.cam.y,
      // Standing on a platform, round the view together with it: rounded apart, the two twitch against each other.
      pl0 = p.plat || { x: 0, y: 0 },
      // Screen shake never shows past the room's edges either: there is nothing drawn out there (no gap over the ceiling)
      cx = r.w * TILE <= VW ? ev(pl0.x) + ev(this.cam.x - pl0.x + kx) : clamp(ev(pl0.x) + ev(this.cam.x - pl0.x + kx + (Math.random() - 0.5) * sk), 0, r.w * TILE - VW),
      cy = r.h * TILE <= VH ? ev(pl0.y) + ev(this.cam.y - pl0.y + ky) : clamp(ev(pl0.y) + ev(this.cam.y - pl0.y + ky + (Math.random() - 0.5) * sk), 0, r.h * TILE - VH),
      t = this.t;
    if (r.theme === "hive") drawHive(t, cx, cy, r);
    else drawJungle(t, cx, cy, r.h * TILE);
    ctx.save();
    ctx.translate(-cx, -cy);
    for (const tr of r.trees) {
      const bx = (tr.x + 0.5) * TILE,
        by = (tr.y + 1) * TILE; // trees stand behind the terrain and the player
      if (bx > cx - Trees.reach.side && bx < cx + VW + Trees.reach.side && by > cy && by - Trees.reach.up < cy + VH) Trees.draw(ctx, bx, by, tr.v, t);
    }
    DropPod.drawBack(r, t, cx, cy); // the pod he came down in, behind the start (drop-pod.js)
    for (const pl of r.plats) Mech.drawTrack(ctx, pl); // platform rails, behind the terrain
    const A = r.art.canvas,
      sx = clamp(cx, 0, A.width),
      sy = clamp(cy, 0, A.height),
      sw = Math.min(A.width, cx + VW) - sx,
      sh = Math.min(A.height, cy + VH) - sy;
    if (sw > 0 && sh > 0) ctx.drawImage(A, sx, sy, sw, sh, sx, sy, sw, sh); // baked terrain, only the part on screen
    for (const [gx, gy, h] of r.art.glow)
      if (gx > cx - 8 && gx < cx + VW && gy > cy - 8 && gy < cy + VH) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + h);
        ctx.fillStyle = r.theme === "hive" ? "#5dff7a" : "#7cf0b0"; // glow-worms in the jungle, larva lights in the hive
        ctx.fillRect(gx, gy, 2, 2);
        ctx.globalAlpha *= 0.25;
        ctx.fillRect(gx - 2, gy - 2, 6, 6);
      }
    ctx.globalAlpha = 1;
    for (const [lx, ly, h] of r.art.lamps || [])
      if (lx > cx - 60 && lx < cx + VW + 60 && ly > cy - 60 && ly < cy + VH + 60) {
        // hive lamps: a green light with a cone of glow below, flickering now and then
        const fl = Math.sin(t * 13 + h) > 0.93 ? 0.3 : 1;
        ctx.globalAlpha = 0.1 * fl;
        ctx.fillStyle = "#5dff7a";
        ctx.fillRect(lx - 26, ly, 60, 40);
        ctx.fillRect(lx - 14, ly, 36, 70);
        ctx.globalAlpha = 0.9 * fl;
        ctx.fillRect(lx, ly, 8, 2);
        ctx.fillStyle = "#e0ffd8";
        ctx.fillRect(lx + 2, ly, 4, 2);
      }
    ctx.globalAlpha = 1;
    if (r.art.bulbs) drawBulbs(r.art.bulbs, cx, cy, t); // the old bunker's yellow lamps (hive-bunker.js)
    BunkerWorks.draw(r, t, cx, cy); // belts, carts, hoists, furnaces (bunker-works.js)
    BunkerGate.draw(ctx, r, t, cx, cy); // the gear gate at the end of the Forward Outpost (bunker-gate.js)
    Flora.drawBack(ctx, r, t, cx, cy); // tall grass, flowers and hanging vines, behind everything that moves
    const x0 = Math.max(0, Math.floor(cx / TILE)),
      x1 = Math.min(r.w - 1, Math.floor((cx + VW) / TILE)),
      y0 = Math.max(0, Math.floor(cy / TILE)),
      y1 = Math.min(r.h - 1, Math.floor((cy + VH) / TILE));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++)
        if (tileAt(r, i, j) === 2) {
          const x = i * TILE,
            y = j * TILE,
            h = hsh(i * 7919 + j * 104729); // fire pits
          if (r.theme === "hive") {
            drawAcid(x, y, t, h); // the hive has acid where the jungle has fire
            continue;
          }
          drawGlow(ctx, x + TILE / 2, y + TILE - 12, 64, [255, 110, 35], 0.75 + 0.2 * Math.sin(t * 8 + h));
          for (let k = 0; k < 2; k++) flame(x + k * 16, y + TILE, 16, 28, t, h + k * 5);
        }
    DropPod.drawFire(r, t, cx, cy); // harmless fires around the drop pod
    for (const k of r.pickups)
      if (!this.got.has(r.id + ":" + k.x + "," + k.y) && (k.secret < 0 || r.secrets[k.secret].open))
        Mech.drawPickup(ctx, k, t); // (pickups in closed secrets stay hidden)
    for (const s of r.secrets)
      if (s.open && s.cover && s.fade > 0) {
        ctx.globalAlpha = s.fade;
        ctx.drawImage(s.cover.canvas, s.cover.x, s.cover.y);
      } // the old rock fades away
    ctx.globalAlpha = 1;
    Rifle.drawScorches(ctx); // burn marks from rifle shots, on the terrain and under everything else
    Decals.draw(ctx); // claw marks and bullet holes
    Weapons.drawGround(ctx); // spent shells, brass and links lying on the ground
    Health.drawDrops(ctx, r, t); // health pickups dropped by bugs
    for (const pl of r.plats) // only those on or near the screen (200 px spare for leaves, lamps and jets)
      if (pl.x + pl.w > cx - 200 && pl.x < cx + VW + 200 && pl.y + pl.h > cy - 200 && pl.y < cy + VH + 200) Mech.drawPlat(ctx, pl, t);
    Enemies.draw(ctx, r, t, Settings.debug || this.key === "dev");
    const chev = r.theme === "hive" ? "#5dff7a" : "#7cf0b0"; // the arrows' colour
    for (const d of r.doors) {
      if (d.side === "n" || d.side === "s") {
        // a hole in the ceiling or floor: dark shaft, with arrows pointing up or down
        const x = d.x * TILE,
          y = d.y * TILE,
          w = d.w * TILE,
          h = d.h * TILE,
          up = d.side === "n" ? -1 : 1;
        const g = ctx.createLinearGradient(0, up < 0 ? y + h : y, 0, up < 0 ? y : y + h);
        g.addColorStop(0, "rgba(2,5,4,.5)");
        g.addColorStop(1, "#010302");
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
        for (let k = 0; k < 2; k++) {
          ctx.globalAlpha = 0.2 + 0.3 * Math.max(0, Math.sin(t * 4 - k * 1.2));
          ctx.fillStyle = chev;
          const cy2 = (up < 0 ? y + h + 22 : y - 22) + up * k * 8 - 2,
            cx2 = x + w / 2 - 2;
          ctx.fillRect(cx2, cy2 + up * 4, 4, 4);
          ctx.fillRect(cx2 - 4, cy2, 4, 4);
          ctx.fillRect(cx2 + 4, cy2, 4, 4);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      // passage: a dark gap in the wall, darkest toward the exit
      const x = d.x * TILE,
        y = d.y * TILE,
        w = d.w * TILE,
        h = d.h * TILE,
        out = d.x + d.w / 2 < r.w / 2 ? -1 : 1;
      const g = ctx.createLinearGradient(out < 0 ? x + w : x, 0, out < 0 ? x : x + w, 0);
      g.addColorStop(0, "rgba(2,5,4,.5)");
      g.addColorStop(1, "#010302");
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.2 + 0.3 * Math.max(0, Math.sin(t * 4 - k * 1.2));
        ctx.fillStyle = chev;
        const cx2 = x + w / 2 - 2 + out * (k * 6 - 6);
        ctx.fillRect(cx2, y + h / 2 - 6, 4, 4);
        ctx.fillRect(cx2 + out * 4, y + h / 2 - 2, 4, 4);
        ctx.fillRect(cx2, y + h / 2 + 2, 4, 4);
      } // pulsing chevrons point the way
      ctx.globalAlpha = 1;
    }
    Keys.draw(ctx, r, t); // a boss's key, and locked doors over their gaps
    for (const f of this.fx) {
      const k = f.a / f.life;
      ctx.globalAlpha = Math.min(1, (1 - k) * 1.4);
      ctx.fillStyle = f.c;
      ctx.fillRect(Math.round(f.x / 2) * 2, Math.round(f.y / 2) * 2, f.s, f.s);
    } // debris and sparkle
    ctx.globalAlpha = 1;
    const px = p.x,
      py = p.y;
    if (p.plat) {
      p.x += ev(p.plat.x) - p.plat.x; // planted on the deck exactly where the deck is drawn
      p.y += ev(p.plat.y) - p.plat.y;
    }
    // gone down: not drawn; just hurt: he flickers while he can't be hurt again
    const hide = p.downT > 0 || (p.flicker > 0 && Math.floor(p.flicker * 20) % 2 === 1);
    if (!hide) Marine.draw(ctx, p, t);
    if (p.downT <= 0) Health.drawShieldFx(ctx, p, t); // the shield's ripple and recharge shimmer
    p.x = px;
    p.y = py;
    Flora.drawFront(ctx, r, t, cx, cy); // short grass tufts in front of his feet
    if (p.downT <= 0) Weapons.draw(ctx, this, t); // shots, muzzle flashes and the charge glow, in front of him
    Flora.drawAir(ctx, r, t, cx, cy); // fireflies
    if (cy < 160) Canopy.draw(ctx, r, t); // dark leaves hanging over the top of an open-sky jungle room (canopy.js)
    if (Settings.debug || this.key === "dev") {
      ctx.strokeStyle = "#ff5c5c";
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
      ctx.strokeStyle = "#59d0ff";
      for (const d of r.doors)
        ctx.strokeRect(d.x * TILE + 0.5, d.y * TILE + 0.5, d.w * TILE - 1, d.h * TILE - 1);
      const hb = Marine.hitbox(p);
      if (hb) {
        ctx.strokeStyle = "#ffe14a";
        ctx.strokeRect(hb.x + 0.5, hb.y + 0.5, hb.w - 1, hb.h - 1);
      }
    }
    ctx.restore();
    Flora.drawFore(ctx, r, t, cx, cy); // falling leaves
    Foreground.draw(ctx, r, t, cx, cy, this); // grass, shrubs and trees in front of everything (foreground.js)
    BunkerWorks.fore(r, t, cx, cy, this); // chains, carts and eggs in front of everything, in the bunker
    if (r.theme === "hive") drawHiveShade(t); // dark, hostile vignette
    if (Sky.flash > 0 && r.theme !== "hive") {
      ctx.fillStyle = `rgba(255,220,160,${Sky.flash * 0.07})`;
      ctx.fillRect(0, 0, VW, VH);
    }
    Health.drawHurtFlash(p, t); // red screen edges after a hit, pulsing while health is red
    drawRoomBar(r.name);
    // top left: health and shield, the weapon panel under them
    const hudX = 16,
      vitalsH = drawVitals(p, hudX, t);
    drawWeaponPanel(p, hudX, vitalsH + 6);
    if (this.totalCells) drawCellCount(this.cells, this.totalCells);
    Keys.drawHud(this);
    drawBossBar(this); // (tyrant.js)
    // the numbers (not in the Hive Test room, where they would cover the signs, unless the debug overlay is on)
    if (Settings.debug || (this.key === "dev" && !r.pens.length)) {
      const l = [
        `fps ${this.fps | 0}   room ${r.id}`,
        `pos ${p.x.toFixed(0)}, ${p.y.toFixed(0)}   vel ${p.vx.toFixed(0)}, ${p.vy.toFixed(0)}`,
        `grounded ${p.grounded}   wall ${p.wall}   on platform ${!!p.plat}`,
        `wallJump ${p.abil.wallJump}   doubleJump ${p.abil.doubleJump}`,
      ];
      l.push(`hp ${p.hp.toFixed(0)}   shield ${p.shield.toFixed(0)}   guard ${p.guard.toFixed(2)}`);
      l.forEach((s, i) => text(s, 24, 120 + i * 22, 16, "#59d0ff", "left"));
    }
    if (this.banner) drawBanner(this.banner);
    if (TouchUI.active) drawTouchUI();
    if (this.fade > 0) {
      ctx.fillStyle = `rgba(10,13,20,${clamp(this.fade, 0, 1)})`;
      ctx.fillRect(0, 0, VW, VH);
    }
  }
}

// A short fingerprint of a room's breakable walls (which tiles each one covers), stored with the save.
function wallLayout(r) {
  let h = 0;
  for (const w of r.walls) for (const [x, y] of w.cells) h = (h * 31 + x * 977 + y) | 0;
  return r.walls.length + ":" + h;
}
