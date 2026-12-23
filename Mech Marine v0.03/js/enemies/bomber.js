/*
 * bomber.js — what the Hive Bomber does, and its goo bombs (Dec 21 2026). Its look is in bomber-sprite.js.
 *
 * The Bomber (kind "bomber") is a big, tough flyer. Senses, screaming, being hit and fire are the same as for every other
 * bug (enemies.js); its flying is flyBomber() below, which HiveBug.update() calls because BUGS.bomber.move names it.
 *   calm      drifts along BOMBER.range tiles either side of its spot
 *   waiting   hovers off to one side of the marine, high up, for BOMBER.rest seconds
 *   the run   flies straight over him and drops BOMBER.drops bombs: one before him, one on him, one past him. Before each
 *             one its abdomen swells, the hole opens and the bomb bulges out ("swell"). Then it waits on the other side.
 *             Only one bomber makes a run at a time.
 *   It only flinches from heavy blows, like the knight. A flinch ends its run.
 *
 * Goo bombs (r.goo, handled by Goo):
 *   fall, splat and stick to the ground (or a platform, and ride along with it), blink faster and faster, and burst GOO.fuse seconds
 *   later. In fire or acid they burst at once.
 *   A claw hit rips one loose, in the air or off the ground, and knocks it away the way the claws swing. A clawed bomb
 *   bursts on the first thing it hits, and that blast hurts bugs (GOO.bugDmg; 0 turns that off). The blast hurts the
 *   marine whoever sent it, unless rock is in the way.
 */

const BOMBER = {
  height: 290, // how far above his feet it flies, pixels
  side: 250, // how far to the side it waits
  range: 5, // tiles it drifts either side of its spot when calm
  cruise: 70, // speed when calm, pixels per second
  hurry: 290, // speed when getting into place
  run: 200, // speed of a bombing run...
  chase: 0.75, // ...plus this much of his own speed when he runs away from it
  rest: 1.7, // seconds it waits between runs
  drops: 3, // bombs in one run...
  gap: 92, // ...and how far apart they land, pixels
  past: 215, // the run ends this far past him
  longest: 4, // it gives up a run after this many seconds (he outran it)
};
const GOO = {
  gravity: 760,
  maxFall: 560,
  r: 13, // size for the claws and for hitting things, pixels
  fuse: 2.8, // seconds from sticking to bursting
  swell: 0.9, // it swells and blinks fast for the last part of that
  blast: 72, // radius of the burst, pixels
  dmg: 2, // damage points to the marine (health.js): breaks a full shield, or 20 health
  bugDmg: 4, // damage a clawed bomb does to every bug in its blast (0 = none)
  max: 16, // at most this many in a room
  // how the claws send it flying: forward slash, up slash, down slash, dash attack [sideways, up]
  knock: { f: [430, 270], u: [130, 640], d: [380, 220], x: [640, 260] },
};

BUGS.bomber = { S: HiveBomber, J: HiveBomberJungle, fly: true, tough: true, hp: 5, move: "flyBomber", sight: 440, feel: 340 }; // it sees farther than the others, because it flies so high

HiveBug.prototype.flyBomber = function (r, dt, game) {
  const B = BOMBER, p = game.p, S = this.S, cx = this.x + this.w / 2, cy = this.y + this.h / 2, dx = this.spot.x - cx,
    hx = (this.home.x + 0.5) * TILE, hy = (this.home.y + 1) * TILE - this.h / 2, bob = Math.sin(game.time * 2 + this.home.x) * 7;
  this.runCool = Math.max(0, (this.runCool ?? 0.8) - dt);
  const sink = (pull, top) => {
    this.vx *= Math.pow(0.05, dt);
    this.vy = Math.min(this.vy + pull * dt, top);
    this.grounded = false;
    moveBody(this, r, this.vx * dt, this.vy * dt);
  };
  const endRun = () => {
    this.run = null;
    this.runCool = B.rest;
  };
  if (this.anim === "death") {
    this.run = null;
    return sink(ENEMY.gravity, ENEMY.maxFall);
  }
  if (this.anim === "hurt") {
    if (this.run) endRun();
    if (this.done) this.set("fly", 0.3);
  } else if (this.stunT > 0) {
    if (this.run) endRun();
    if (this.anim !== "stun") this.set("stun");
    return sink(260, 90);
  } else if (this.anim === "stun") this.set("fly", 0.2);

  let tx = cx, ty = cy, k = 2.5, top = B.hurry, vx = null;
  if (this.anim === "turn") {
    if (this.done) {
      this.face = -this.face;
      this.set("fly", 0.2);
    }
  } else if (this.anim === "alert") {
    if (this.t > 0.35 && !this.called) {
      this.called = true;
      HiveMind.scream(r, this, game); // wakes the bugs around it
    }
    if (this.done) this.set("fly", 0.1);
  } else if (this.run) {
    // ===== The bombing run =====
    const R = this.run, mx = p.x + p.w / 2;
    R.t += dt;
    const fall = 0.2 + B.height / 560, // about how long a bomb takes to land
      flee = Math.max(0, p.vx * R.dir), speed = B.run + flee * B.chase;
    vx = R.dir * speed;
    ty = Math.min(this.spot.y, p.y + p.h) - B.height + this.h / 2;
    // how far the hole still has to go to the next drop: bombs land around where he will be when this one lands
    const hole = this.x + this.w / 2 + S.muzzle()[0] * this.face,
      aim = mx + clamp(p.vx, -RUN, RUN) * fall + R.dir * (R.n - (B.drops - 1) / 2) * B.gap,
      togo = (aim - hole) * R.dir;
    if (this.anim === "swell") {
      if (this.done) {
        Goo.drop(r, this, game);
        R.n++;
        this.set("drop");
      }
    } else if (R.n < B.drops && togo < (speed - p.vx * R.dir) * S.length("swell") && (this.anim === "fly" || this.done)) {
      if (togo < -B.gap) R.n++; // too late for this one
      else {
        this.set("swell");
        Sfx.play("gooSwell", loud(game, cx, cy));
      }
    } else if (this.anim === "drop" && this.done) this.set("fly", 0.2);
    const past = (cx - mx) * R.dir > B.past;
    R.stuck = Math.abs(this.vx) < 30 && R.t > 0.4 ? (R.stuck || 0) + dt : 0; // a wall is in the way
    if (this.anim === "fly" && ((past && R.n > 0) || R.t > B.longest || R.stuck > 0.25)) endRun();
  } else if (this.angry && this.sight) {
    // ===== Waiting off to one side =====
    const side = Math.sign(-dx) || 1;
    if (this.anim === "fly" && Math.sign(dx) !== this.face && Math.abs(dx) > 30) this.set("turn");
    else if (this.anim === "fly" && this.scream) {
      this.scream = this.called = false;
      this.voice = ENEMY.voice;
      this.set("alert");
    }
    tx = this.spot.x + side * B.side;
    ty = this.spot.y - B.height + this.h / 2 + bob;
    const busy = r.enemies.some((e) => e !== this && e.run && e.pen === this.pen && !e.gone && e.anim !== "death");
    if (this.anim === "fly" && this.face === Math.sign(dx) && this.runCool <= 0 && !busy && cy < p.y) this.run = { dir: this.face, n: 0, t: 0 };
  } else if (this.angry) {
    // look for him where he was
    tx = this.spot.x;
    ty = this.spot.y - B.height + this.h / 2 + bob;
    if (this.anim === "fly" && Math.sign(dx) !== this.face && Math.abs(dx) > 30) this.set("turn");
  } else {
    // calm: drift along, turn at the end of the beat or at a wall
    const wall = rectSolid(r, this.x + this.face * 14, this.y, this.w, this.h);
    if (this.anim === "fly" && (wall || (cx - hx) * this.face > B.range * TILE)) this.set("turn");
    tx = cx + this.face * B.cruise;
    ty = hy + bob;
    k = 1;
    top = B.cruise;
  }
  const want = (a, b, m) => clamp((a - b) * k, -m, m);
  this.vx += ((vx === null ? want(tx, cx, top) : vx) - this.vx) * Math.min(1, dt * 3.5); // heavy: slow to change its mind
  this.vy += (want(ty, cy, 150) - this.vy) * Math.min(1, dt * 3.5);
  moveBody(this, r, this.vx * dt, this.vy * dt);
};

const Goo = (() => {
  let booms = []; // bursts being drawn
  const AMBER = ["#fffbd0", "#ffd05a", "#ff9a1e", "#c05a0c"],
    any = (L) => L[(Math.random() * L.length) | 0];
  function reset(r) {
    r.goo = [];
    booms = [];
  }
  function splash(game, x, y, n, up = 150, wide = 200) {
    for (let k = 0; k < n; k++)
      game.fx.push({ x: x + (Math.random() - 0.5) * 14, y, vx: (Math.random() - 0.5) * wide * 2, vy: -30 - Math.random() * up, a: 0,
        life: 0.3 + Math.random() * 0.35, s: k % 3 ? 2 : 4, g: 1, c: any(AMBER) });
  }
  // A bomb leaves the bomber's hole.
  function drop(r, bug, game) {
    const m = bug.S.muzzle(), x = bug.x + bug.w / 2 + m[0] * bug.face, y = bug.y + bug.h + m[1];
    r.goo.push({ x, y, vx: bug.vx * 0.13, vy: 40, fuse: GOO.fuse, stuck: false, knocked: false, by: null, plat: null, off: 0, t: 0 });
    if (r.goo.length > GOO.max) r.goo.shift();
    splash(game, x, y, 6, 20, 70);
    Sfx.play("gooDrop", loud(game, x, y));
  }
  function burst(r, g, game, nx, ny) {
    const p = game.p, k = loud(game, g.x, g.y), R = GOO.blast,
      cy = g.stuck ? g.y - 10 : g.y; // the middle of the blast, clear of the ground
    g.dead = true;
    booms.push({ x: g.x, y: cy, t: 0, r: R, ground: ny === -1, seed: (Math.random() * 1000) | 0 });
    Sfx.play("gooBurst", k);
    game.shake = Math.max(game.shake, 0.26 * k * k);
    if (nx !== undefined && !g.plat) {
      Rifle.scorch(r, g.x, g.y, nx, ny, true, [50, 18]);
      Rifle.kick(game, g.x, g.y, nx, ny, true);
      Flora.burn(game, g.x, g.y, true);
    }
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * 6.283, v = 90 + Math.random() * 420;
      game.fx.push({ x: g.x, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, a: 0, life: 0.35 + Math.random() * 0.6, s: i % 3 ? 4 : 2, g: 1, c: any(AMBER) });
    }
    // the marine: hurt if any part of him is inside the blast and no rock is between
    const near = (b) => Math.hypot(g.x - clamp(g.x, b.x, b.x + b.w), cy - clamp(cy, b.y, b.y + b.h)) < R &&
      [0.2, 0.55, 0.9].some((q) => HiveMind.clear(r, g.x, cy, b.x + b.w / 2, b.y + b.h * q));
    if (near(p)) {
      const dir = Math.sign(p.x + p.w / 2 - g.x) || 1;
      if (Health.hurt(game, GOO.dmg, dir)) {
        game.marineHits = (game.marineHits || 0) + GOO.dmg;
        p.vx = dir * 330;
        p.vy = Math.min(p.vy, -260);
      }
    }
    // the hive: only when the marine sent the bomb
    if (g.knocked && GOO.bugDmg)
      for (const e of r.enemies)
        if (!e.gone && e.anim !== "death" && near(e)) e.hit(GOO.bugDmg, Math.sign(e.x + e.w / 2 - g.x) || 1, game);
  }
  function update(r, dt, game) {
    const p = game.p, hb = Marine.hitbox(p), rock = (x, y) => rockAt(r, Math.floor(x / TILE), Math.floor(y / TILE));
    for (const g of r.goo || []) {
      g.t += dt;
      // clawed? one swing hits it once
      if (hb && g.by !== p.atk && g.x + GOO.r > hb.x && g.x - GOO.r < hb.x + hb.w && g.y - (g.stuck ? 24 : GOO.r) < hb.y + hb.h && g.y + (g.stuck ? 0 : GOO.r) > hb.y) {
        const [kx, ky] = GOO.knock[p.atk.dir] || GOO.knock.f;
        g.by = p.atk;
        if (g.stuck) g.y -= GOO.r + 3;
        g.stuck = false;
        g.plat = null;
        g.knocked = true;
        g.t = 0;
        g.vx = p.atk.face * kx;
        g.vy = -ky;
        splash(game, g.x, g.y, 14, 220, 220);
        game.shake = Math.max(game.shake, 0.08);
        Sfx.play("gooHit");
      }
      if (g.stuck) {
        if (g.plat) (g.x = g.plat.x + g.off), (g.y = g.plat.y); // rides the platform it landed on
        const was = g.fuse;
        g.fuse -= dt;
        if (was > GOO.swell && g.fuse <= GOO.swell) Sfx.play("gooFuse", loud(game, g.x, g.y));
        if (g.fuse <= 0 || (!g.plat && !rock(g.x, g.y + 4))) burst(r, g, game, 0, -1); // (or the ground under it was smashed)
        continue;
      }
      // in the air: in small steps, so it can't skip through a floor
      g.vy = Math.min(g.vy + GOO.gravity * dt, GOO.maxFall);
      const steps = Math.ceil((Math.hypot(g.vx, g.vy) * dt) / 6) || 1;
      for (let i = 0; i < steps && !g.dead && !g.stuck; i++) {
        const y0 = g.y, sx = (g.vx * dt) / steps, sy = (g.vy * dt) / steps, tile = tileAt(r, Math.floor(g.x / TILE), Math.floor(g.y / TILE));
        if (tile === 4 || g.y > r.h * TILE + 60 || g.x < -60 || g.x > r.w * TILE + 60 || g.y < -900 || g.t > 8) {
          g.dead = true; // gone: a bottomless pit, or out of the room
          break;
        }
        if (tile === 2) {
          burst(r, g, game); // fire or acid sets it off
          break;
        }
        const edge = Math.sign(sx) * (GOO.r - 4);
        if (rock(g.x + sx + edge, g.y)) {
          if (g.knocked) burst(r, g, game, -Math.sign(sx), 0);
          else g.vx = 0; // slides down the wall
        } else g.x += sx;
        if (g.dead) break;
        if (sy < 0 && rock(g.x, g.y + sy - GOO.r + 4)) {
          g.vy = 0;
          if (g.knocked) burst(r, g, game, 0, 1);
          break;
        }
        g.y += sy;
        // the ground, or the top of a platform
        const pl = sy > 0 && r.plats.find((q) => g.x > q.x && g.x < q.x + q.w && y0 <= q.y + 3 && g.y >= q.y - 1);
        if (pl || (sy > 0 && rock(g.x, g.y + 1))) {
          g.y = pl ? pl.y : Math.floor((g.y + 1) / TILE) * TILE;
          if (pl) (g.plat = pl), (g.off = g.x - pl.x);
          if (g.knocked) burst(r, g, game, 0, -1);
          else {
            g.stuck = true;
            splash(game, g.x, g.y - 4, 12);
            Sfx.play("gooStick", loud(game, g.x, g.y));
          }
          break;
        }
        // a clawed bomb bursts on the first bug it meets
        if (g.knocked && r.enemies.some((e) => !e.gone && e.anim !== "death" && g.x + GOO.r > e.x && g.x - GOO.r < e.x + e.w && g.y + GOO.r > e.y && g.y - GOO.r < e.y + e.h))
          burst(r, g, game);
      }
    }
    if (r.goo) r.goo = r.goo.filter((g) => !g.dead);
    for (const b of booms) b.t += dt;
    booms = booms.filter((b) => b.t < 0.85);
  }

  // ===== Drawing =====
  // the core blinks slowly at first, then fast
  const hot = (f) => f < GOO.fuse && Math.floor(f * (f < GOO.swell ? 14 : f < GOO.swell * 2 ? 7 : 3)) % 2 === 0;
  function drawBombs(c, r, time) {
    for (const g of r.goo || [])
      if (g.stuck) HiveBomber.drawGoo(c, g.x, g.y, time, { stuck: true, hot: hot(g.fuse), swell: clamp(1 - g.fuse / GOO.swell, 0, 1) });
      else HiveBomber.drawGoo(c, g.x, g.y, time, { turn: Math.atan2(g.vy, g.vx), hot: g.knocked && Math.floor(g.t * 14) % 2 === 0 });
  }
  // A burst: stepped discs of 4 px blocks (white-hot, gold, orange, dark red), breaking up into smoke, a flash of
  // light, and a shockwave running along the ground.
  function drawBooms(c) {
    for (const e of booms) {
      const k = e.t / 0.85, R = e.r * (0.5 + 0.5 * Math.min(1, k * 4));
      if (k < 0.35) {
        c.save();
        c.globalCompositeOperation = "lighter";
        drawGlow(c, e.x, e.y, e.r * 2, [255, 150, 40], 0.8 * (1 - k / 0.35));
        c.restore();
      }
      const disc = (rad, col, seed) => {
        c.fillStyle = col;
        for (let y = -Math.ceil(rad / 4) * 4; y <= (e.ground ? 8 : rad); y += 4)
          for (let x = -Math.ceil(rad / 4) * 4; x <= rad; x += 4) {
            const n = (hsh((x + 400) * 911 + (y + 400) * 37 + seed + e.seed) % 1000) / 1000;
            if (Math.hypot(x, y) < rad * (0.8 + n * 0.25) && n > k * 1.3 - 0.35) c.fillRect(ev(e.x + x), ev(e.y + y - k * 12), 4, 4);
          }
      };
      if (k < 0.95) disc(R, k < 0.4 ? "#c03a0c" : "#2a2422", 1);
      if (k < 0.6) disc(R * 0.82, k < 0.4 ? "#ff7a1e" : "#6a2c08", 2);
      if (k < 0.4) disc(R * 0.6, "#ffd05a", 3);
      if (k < 0.2) disc(R * 0.4, "#fffbd0", 4);
      if (e.ground && k < 0.3) {
        c.fillStyle = k < 0.15 ? "#fffbd0" : "#ff9a1e";
        const w = e.r * (0.8 + k * 3);
        for (const m of [-1, 1]) for (let q = 0; q < 5; q++) c.fillRect(ev(e.x + m * (w - q * 6)), ev(e.y + 8 - q), 6, 2);
      }
    }
  }
  // just the picture of a burst, for other explosions (the Hive Tyrant's)
  const boom = (x, y, r, ground) => booms.push({ x, y, t: 0, r, ground, seed: (Math.random() * 1000) | 0 });
  return { reset, drop, update, drawBombs, drawBooms, boom };
})();
