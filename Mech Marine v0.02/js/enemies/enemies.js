/*
 * enemies.js — the creatures living in a room: where they stand, how they move, and what they react to.
 *
 * A room lists its enemies in levels.js:   enemies: [{ kind: "warrior", x: 12, y: 15 }]
 *   x, y = the tile it stands in. respawn: 3 = grows back 3 seconds after it dies (used in the test room).
 * They are put back at their starting places every time the marine enters the room.
 *
 * The three hive bugs (looks in hive-warrior-sprite.js):
 *   warrior  patrols, turns at walls and ledges, rears up and screams when it sees the marine, then hunts him
 *            (Dec 19): runs at him, chops with both claws when close, and pounces: a leap at him when he is up on a
 *            ledge, across a gap, or a few tiles away. It drops off ledges after him (never into fire).
 *   gunner   the same, but once it has seen him it stops and fires red energy bolts straight ahead.
 *   knight   a bigger, tougher bug (6 hits): at range it fires aimed bursts from its cannon and walks after him;
 *            close up it chops at him with its scythe blade (Dec 19).
 *   wasp     flies: patrols back and forth around its spot, bobbing; when it sees him it hovers at a distance,
 *            keeps facing him and fires bolts aimed at him. A dead one drops to the ground.
 * A claw or blade that connects shoves him back with sparks, a clang and a shake, and does its damage (shield
 * first, then health: health.js); bolts burst on him and do theirs. Dead bugs sometimes drop a health pickup. The claws hurt them (2 hits; a dash attack, or a ground slam on walkers, kills outright).
 *
 * Also here, for the Enemy Test room only:
 *   specimens  one bug playing a single animation over and over, with a name sign
 *   screens    a big monitor that shows every animation in turn, close up
 *   signs      plain text in the level
 */

const ENEMY = {
  gravity: 2000,
  maxFall: 900,
  sight: 240, // how far ahead it notices the marine (pixels)
  feel: 120, // how close he can get behind its back before it notices
  lose: 360, // he has to get this far away before it goes back to patrolling
  health: 2, // claw hits it can take
  corpse: 2.5, // seconds a dead one lies there before it fades
  reload: 1.6, // seconds between a gunner's shots
  waspReload: 1.3,
  bolt: 430, // bolt speed (pixels per second)
  flySpeed: 70, // a wasp's patrol speed
  flyRange: 4, // tiles a patrolling wasp strays from its spot
  hover: 170, // how far from the marine an angry wasp likes to hover
};
// which picture each kind uses, and what it can do
// S = the plain look (hive bunker rooms), J = the jungle variant in camo cloth (jungle rooms; see jungle-camo.js)
// melee: reach = how far past its body the chop reaches; tall = how far above/below its feet he can be;
// from / to = the part of the slash animation where the blow lands; cool = rest after a chop; lunge = step forward;
// dmg = damage (for when the marine has health); leap = it pounces; close = (knight) walks in when he is this near
const BUGS = {
  warrior: { S: HiveWarrior, J: HiveWarriorJungle,
    melee: { reach: 26, tall: 40, from: 0.34, to: 0.56, cool: 0.45, lunge: 170, dmg: 1, leap: true } },
  gunner: { S: HiveGunner, J: HiveGunnerJungle, ranged: true },
  wasp: { S: HiveWasp, J: HiveWaspJungle, ranged: true, fly: true },
  // the tough one: 6 claw hits, chases the marine to keep him in range, and fires bursts of 4 big cannon bolts
  // 0.22 s apart, then pauses 1 s (in the pause it closes in). Its bolts are bigger, faster and hit 3 times as hard.
  knight: { S: HiveKnight, J: HiveKnightJungle, ranged: true, aim: true, hp: 6, reload: 1.0, burst: 4, gap: 0.22, chase: true,
    melee: { reach: 46, tall: 60, from: 0.36, to: 0.56, cool: 0.7, lunge: 150, dmg: 3, close: 110 },
    bolt: { size: 2.2, dmg: 3, speed: 560, sound: "hiveCannon", shake: 0.08 } },
};
// a normal hive bolt. size = how big it is drawn; dmg = how much it will hurt (the marine has no health yet)
const BOLT = { size: 1.4, dmg: 1, speed: ENEMY.bolt, sound: "hiveBolt", shake: 0 };
// Which picture a bug uses: the jungle variant in jungle rooms. A bug's own camo: true / false overrides the room.
const bugLook = (kind, theme, camo) => ((camo ?? (theme || "jungle") === "jungle") ? kind.J : kind.S);

class HiveBug {
  constructor(d, theme) {
    this.home = d;
    this.kind = BUGS[d.kind];
    this.S = bugLook(this.kind, theme, d.camo);
    this.reset();
  }
  reset() {
    const d = this.home;
    this.w = this.S.W;
    this.h = this.S.H;
    this.x = (d.x + 0.5) * TILE - this.w / 2;
    this.y = (d.y + 1) * TILE - this.h;
    this.vx = this.vy = 0;
    this.face = d.face || 1;
    this.hp = this.kind.hp || ENEMY.health;
    this.grounded = false;
    this.calm = 0; // seconds until it may scream again
    this.struckBy = null; // the claw swing that last hit it (one swing = one hit)
    this.gone = false;
    this.cool = 0; // seconds until it may shoot again
    this.fired = false;
    this.atkCool = 0; // seconds until it may chop again
    this.leapCool = 0; // seconds until it may pounce again
    this.swung = this.lunged = false; // this chop has landed / stepped in
    this.set(this.S.flying ? "fly" : "idle", 1 + Math.random() * 2);
  }
  // Switch animation. time = how long to stay in it (looping ones; the others end by themselves).
  set(name, time = 0) {
    this.anim = name;
    this.t = 0;
    this.left = time;
  }
  get done() {
    return this.t >= this.S.length(this.anim);
  }
  // Is there floor under its front feet, and no wall in the way?
  clearAhead(r) {
    const x = this.face > 0 ? this.x + this.w + 4 : this.x - 4,
      feet = Math.floor((this.y + this.h + 2) / TILE),
      tx = Math.floor(x / TILE);
    return (
      solidAt(r, tx, feet) &&
      tileAt(r, tx, feet - 1) !== 2 &&
      !solidAt(r, tx, feet - 1) &&
      !solidAt(r, tx, feet - 2) &&
      !r.doors.some((d) => Math.abs((d.x + 0.5) * TILE - x) < TILE * 2) // stay out of the doorways
    );
  }
  // While hunting: no wall ahead, no fire, and floor under its front feet, or a safe drop when he is below it.
  chaseClear(r, drop) {
    const x = this.face > 0 ? this.x + this.w + 4 : this.x - 4,
      feet = Math.floor((this.y + this.h + 2) / TILE),
      tx = Math.floor(x / TILE);
    if (solidAt(r, tx, feet - 1) || solidAt(r, tx, feet - 2) || tileAt(r, tx, feet - 1) === 2) return false;
    if (r.doors.some((d) => Math.abs((d.x + 0.5) * TILE - x) < TILE * 2)) return false;
    if (solidAt(r, tx, feet)) return true;
    if (!drop) return false;
    for (let y = feet; y < feet + 8; y++) {
      if (tileAt(r, tx, y) === 2) return false;
      if (solidAt(r, tx, y)) return true;
    }
    return false;
  }
  // A claw or blade connects with the marine. He has no health yet: he is shoved back, with sparks, a clang and a shake.
  strike(game, dmg, dir) {
    const p = game.p;
    game.marineHits = (game.marineHits || 0) + dmg;
    Health.hurt(game, dmg, dir); // the shield takes it first, then his health (health.js)
    game.shake = Math.max(game.shake, dmg > 1 ? 0.2 : 0.12);
    if (!(p.dashT > 0)) {
      p.vx = dir * (240 + dmg * 50);
      p.vy = Math.min(p.vy, -150 - dmg * 30);
    }
    const x = p.x + p.w / 2 - dir * 6, y = p.y + p.h * 0.45;
    for (let k = 0; k < 10 + dmg * 6; k++)
      game.fx.push({ x, y: y + (Math.random() - 0.5) * 20, vx: dir * (80 + Math.random() * 300), vy: -80 - Math.random() * 240,
        a: 0, life: 0.2 + Math.random() * 0.25, s: 2, g: 1, c: k % 3 ? "#ffd84a" : "#ffffff" });
    Sfx.play("bugHit", dmg > 1 ? 1 : 0.7);
  }
  // The pounce: jump so it comes down on him (at most about 4.5 tiles up), and fly with claws out (see update()).
  launch(game) {
    const p = game.p,
      g = ENEMY.gravity,
      cx = this.x + this.w / 2,
      cy = this.y + this.h,
      tx = p.x + p.w / 2,
      ty = p.y + p.h,
      up = clamp(cy - ty + 50, 50, 150),
      vy = -Math.sqrt(2 * g * up),
      T = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (ty - cy)))) / g || 0.5;
    this.vx = clamp((tx - cx) / T, -460, 460);
    this.vy = vy;
    this.grounded = false;
    this.leapCool = 1.6;
    this.swung = false;
    this.set("leap");
    Sfx.play("bugLeap", clamp(1 - Math.abs(tx - cx) / 900, 0, 1));
  }
  // o.push = how hard the hit shoves it (default 190), o.light = a bullet: no screen shake and fewer splashes unless
  // it kills, so a stream of machine gun rounds doesn't shake the screen apart
  hit(dmg, dir, game, o = {}) {
    if (this.anim === "death") return;
    this.hp -= dmg;
    this.face = -dir || this.face; // it turns to face what hit it
    const kill = this.hp <= 0;
    if (kill) Health.drop(game, this); // sometimes leaves a health pickup (health.js)
    this.vx = dir * (kill ? 260 : o.push !== undefined ? o.push : 190);
    if (this.S.flying && !o.light) this.vy = -80;
    this.set(kill ? "death" : "hurt");
    if (!o.light || kill) game.shake = Math.max(game.shake, kill ? 0.16 : 0.08);
    const cx = this.x + this.w / 2,
      cy = this.y + 10;
    for (let k = 0; k < (kill ? 24 : o.light ? 3 : 10); k++) {
      const spark = Math.random() < 0.35; // glowing blood, and sparks off the machinery
      game.fx.push({
        x: cx + (Math.random() - 0.5) * 24,
        y: cy + (Math.random() - 0.5) * 14,
        vx: dir * Math.random() * 320 + (Math.random() - 0.5) * 160,
        vy: -60 - Math.random() * 280,
        a: 0,
        life: spark ? 0.3 : 0.5 + Math.random() * 0.5,
        s: spark ? 2 : 4,
        g: 1,
        c: spark ? "#fff6d0" : ["#c8f04a", "#ffd84a", "#7fae2e"][(Math.random() * 3) | 0],
      });
    }
  }
  // Fire one bolt from the blaster's muzzle: straight ahead (gunner) or at the marine (wasp, knight).
  shoot(r, game) {
    const m = this.S.muzzle("shoot", 0) || [30, -30], // the first frame: the barrel still level, before the recoil
      x = this.x + this.w / 2 + m[0] * this.face,
      y = this.y + this.h + m[1],
      p = game.p;
    let dx = this.face,
      dy = 0;
    if (this.S.flying || this.kind.aim) {
      // wasps and the knight aim at him (forward only)
      const tx = p.x + p.w / 2 - x,
        ty = p.y + p.h / 2 - y,
        d = Math.hypot(tx, ty) || 1;
      if (Math.sign(tx) === this.face) [dx, dy] = [tx / d, ty / d];
    }
    const B = this.kind.bolt || BOLT;
    (r.bolts || (r.bolts = [])).push({ x, y, vx: dx * B.speed, vy: dy * B.speed, life: 2.5, size: B.size, dmg: B.dmg });
    // the shot's kick: a muzzle flash, sparks thrown forward, the sound (quieter far away), and for the knight a shake
    (r.flashes || (r.flashes = [])).push({ x, y, dx, dy, t: 0, life: 0.1 + B.size * 0.03, size: B.size });
    for (let k = 0; k < 5 + B.size * 4; k++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.1, v = 120 + Math.random() * 260 * B.size;
      game.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 0, life: 0.12 + Math.random() * 0.15, s: 2,
        g: 0.2, c: k % 3 ? "#ff5a3c" : "#ffe2d8" });
    }
    const far = Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y);
    Sfx.play(B.sound, clamp(1 - far / 900, 0, 1));
    if (B.shake && far < 420) game.shake = Math.max(game.shake, B.shake);
  }
  // Hunting (melee bugs, Dec 19). Warrior: run at him, chop when close, pounce when he is up a ledge, across a gap or
  // a few tiles off. Knight: chop when close, walk in when he is near, else fire its bursts and walk after him.
  hunt(r, game, dx, ahead) {
    const p = game.p,
      M = this.kind.melee,
      gap = Math.abs(dx) - (this.w + p.w) / 2, // space between them
      dy = p.y + p.h - (this.y + this.h), // his feet below (+) or above (-) its feet
      drop = dy > 20,
      path = () => this.chaseClear(r, drop),
      go = (anim) => (this.anim !== anim ? this.set(anim, 0.4) : (this.left = Math.max(this.left, 0.25)));
    this.calm = Math.max(this.calm, 1.5); // stays angry while he is near
    if (!ahead && Math.abs(dx) > 16) return this.set("turn");
    if (gap < M.reach && Math.abs(dy) < M.tall && this.atkCool <= 0) {
      this.set("slash");
      this.swung = this.lunged = false;
      return;
    }
    // only pounce at him when he stands on solid ground (not on a ferry or elevator over fire)
    const land = solidAt(r, Math.floor((p.x + p.w / 2) / TILE), Math.floor((p.y + p.h + 4) / TILE));
    if (M.leap && land && this.grounded && this.leapCool <= 0 && this.atkCool <= 0 &&
      ((dy < -40 && Math.abs(dx) < 260) || (gap > 70 && gap < 190 && Math.abs(dy) < 80) || (!path() && gap < 220 && dy < 60)))
      return this.set("pounce");
    if (this.kind.ranged) {
      if (gap < M.close && gap > M.reach * 0.6 && path()) return go("walk"); // closes in for the chop rather than shoot point blank
      if (this.cool <= 0 && gap >= M.close) {
        this.set("shoot");
        this.fired = false;
        this.shots = (this.shots || 0) + 1;
        this.cool = this.kind.burst && this.shots % this.kind.burst ? this.kind.gap : this.kind.reload || ENEMY.reload;
        return;
      }
      if (gap > 170 && path()) return go("walk");
    } else if (gap > M.reach * 0.5 && path()) return go("run");
    if (this.anim !== "idle") this.set("idle", 0.3);
    else this.left = Math.max(this.left, 0.2);
  }
  update(r, dt, game) {
    if (this.gone) {
      this.left -= dt;
      if (this.home.respawn && this.left <= 0) this.reset();
      return;
    }
    const p = game.p,
      dx = p.x + p.w / 2 - (this.x + this.w / 2),
      near = Math.abs(p.y + p.h - (this.y + this.h)) < 110 ? Math.abs(dx) : 1e9,
      ahead = Math.sign(dx) === this.face,
      loops = this.S.ANIMS[this.anim].loop;
    this.t += dt;
    this.left -= dt;
    this.calm = Math.max(0, this.calm - dt);

    // Struck by the claws, or caught by the ground slam's shockwave?
    const hb = Marine.hitbox(p);
    if (
      hb &&
      this.struckBy !== p.atk &&
      hb.x < this.x + this.w &&
      hb.x + hb.w > this.x &&
      hb.y < this.y + this.h &&
      hb.y + hb.h > this.y
    ) {
      this.struckBy = p.atk;
      this.hit(p.atk.dir === "x" ? 3 : 1, Math.sign(dx) ? -Math.sign(dx) : p.face, game);
    } else if (game.slammed && near < 110 && this.grounded && !this.S.flying) this.hit(3, -Math.sign(dx) || 1, game);

    this.cool = Math.max(0, this.cool - dt);
    if (this.anim === "shoot" && !this.fired) {
      this.fired = true;
      this.shoot(r, game);
    }
    if (this.S.flying) return this.fly(r, dt, game);
    this.atkCool = Math.max(0, this.atkCool - dt);
    this.leapCool = Math.max(0, this.leapCool - dt);
    const M = this.kind.melee;
    if (this.anim === "slash") {
      const k = this.t / this.S.length("slash");
      if (k >= M.from && !this.lunged) {
        this.lunged = true;
        this.vx = this.face * M.lunge; // steps into the blow
        Sfx.play("bugSwipe", clamp(1 - Math.abs(dx) / 700, 0, 1));
        (r.swipes || (r.swipes = [])).push({ e: this, t: 0, life: 0.16, big: M.dmg > 1 });
      }
      if (k >= M.from && k <= M.to && !this.swung) {
        const cx = this.x + this.w / 2,
          bw = this.w / 2 + M.reach + 8,
          bx = this.face > 0 ? cx : cx - bw,
          by = this.y - 8,
          bh = this.h + 8;
        if (p.x < bx + bw && p.x + p.w > bx && p.y < by + bh && p.y + p.h > by) {
          this.swung = true;
          this.strike(game, M.dmg, this.face);
        }
      }
    }
    if (this.anim === "leap" && !this.swung &&
      p.x < this.x + this.w + 6 && p.x + p.w > this.x - 6 && p.y < this.y + this.h + 6 && p.y + p.h > this.y - 6) {
      this.swung = true; // claws out: hits him on contact
      this.strike(game, M.dmg, Math.sign(this.vx) || this.face);
    }
    const speed = this.anim === "walk" ? this.S.walkSpeed : this.anim === "run" ? this.S.runSpeed : 0;
    if (speed) this.vx = this.face * speed;
    else if (this.anim !== "leap") this.vx *= Math.pow(this.anim === "slash" ? 0.02 : 0.002, dt); // slides to a stop

    if (this.anim === "death") {
      if (this.t > this.S.length("death") + ENEMY.corpse + 0.8) {
        this.gone = true;
        this.left = this.home.respawn || 0;
        return;
      }
    } else if (this.anim === "leap") {
      // lands: a thump; it chops at once if he is right there
      if (this.grounded && this.t > 0.08) {
        this.vx *= 0.25;
        game.shake = Math.max(game.shake, 0.05);
        const gap = Math.abs(dx) - (this.w + p.w) / 2;
        if (gap < M.reach && ahead) {
          this.set("slash");
          this.swung = this.lunged = false;
        } else this.set("idle", 0.25);
      }
    } else if (this.anim === "pounce") {
      if (this.done) this.launch(game);
    } else if (this.anim === "slash") {
      if (this.done) {
        this.atkCool = M.cool;
        this.set("idle", 0.15);
      }
    } else if (!this.grounded && this.vy > 80) {
      if (this.anim !== "fall" && this.anim !== "hurt") this.set("fall");
    } else if (this.anim === "fall") this.set("idle", 0.6);
    else if (this.anim === "turn") {
      if (this.done) {
        this.face = -this.face;
        this.set(near < ENEMY.lose ? "idle" : "walk", near < ENEMY.lose ? 0.2 : 3);
      }
    } else if (!loops) {
      if (this.done) this.set("idle", 1.5);
    } else if (near < (ahead ? ENEMY.sight : ENEMY.feel) && this.calm <= 0) {
      if (!ahead) this.set("turn");
      else {
        this.calm = 9;
        this.set("alert");
      }
    } else if (M && this.calm > 0 && Math.hypot(dx, p.y + p.h - (this.y + this.h)) < ENEMY.lose * 1.4) {
      this.hunt(r, game, dx, ahead);
    } else if (near < ENEMY.lose && this.calm > 0) {
      // it knows he is there: stand and watch him
      if (!ahead && Math.abs(dx) > 30) this.set("turn");
      else if (this.kind.ranged && this.cool <= 0) {
        this.set("shoot");
        this.fired = false;
        // a burst (knight): short gaps between shots, the full reload after the last one
        this.shots = (this.shots || 0) + 1;
        this.cool = this.kind.burst && this.shots % this.kind.burst ? this.kind.gap : this.kind.reload || ENEMY.reload;
      } else if (this.kind.chase && Math.abs(dx) > 170 && this.clearAhead(r)) {
        // the knight closes in when he backs off
        if (this.anim !== "walk") this.set("walk", 0.5);
        else this.left = Math.max(this.left, 0.3);
      } else if (this.anim !== "idle") this.set("idle", 1);
      else this.left = Math.max(this.left, 0.5);
    } else if (this.anim === "walk" && !this.clearAhead(r)) this.set("turn");
    else if (this.left <= 0)
      this.anim === "walk" ? this.set("idle", 2 + Math.random() * 2) : this.set(this.clearAhead(r) ? "walk" : "turn", 3 + Math.random() * 4);

    // ledge guard: a chop's lunge or a slide never carries it off a ledge (walking and running check their own path;
    // being knocked back by the marine can still send it over)
    if (this.grounded && Math.abs(this.vx) > 1 && !["walk", "run", "leap", "hurt", "death"].includes(this.anim)) {
      const fx = this.vx > 0 ? this.x + this.w + 2 : this.x - 2;
      if (!solidAt(r, Math.floor(fx / TILE), Math.floor((this.y + this.h + 2) / TILE))) this.vx = 0;
    }
    this.vy = Math.min(this.vy + ENEMY.gravity * dt, ENEMY.maxFall);
    this.grounded = false;
    moveBody(this, r, this.vx * dt, this.vy * dt);
  }
  // The wasp's own movement: no gravity until it dies.
  fly(r, dt, game) {
    const p = game.p,
      cx = this.x + this.w / 2,
      cy = this.y + this.h / 2,
      dx = p.x + p.w / 2 - cx,
      dy = p.y + p.h / 2 - cy,
      dist = Math.hypot(dx, dy),
      hx = (this.home.x + 0.5) * TILE,
      hy = (this.home.y + 1) * TILE - this.h / 2,
      bob = Math.sin(game.time * 2.2 + this.home.x) * 10;
    let tx, ty, k;
    if (this.anim === "death") {
      this.vx *= Math.pow(0.05, dt);
      this.vy = Math.min(this.vy + ENEMY.gravity * dt, ENEMY.maxFall);
      this.grounded = false;
      moveBody(this, r, this.vx * dt, this.vy * dt);
      if (this.t > this.S.length("death") + ENEMY.corpse + 0.8) {
        this.gone = true;
        this.left = this.home.respawn || 0;
      }
      return;
    }
    if (this.anim === "turn") {
      if (this.done) {
        this.face = -this.face;
        this.set("fly", 1);
      }
    } else if (this.anim !== "fly") {
      if (this.done) this.set("fly", 1);
    } else if (dist < ENEMY.sight * 1.3 && this.calm <= 0) {
      this.calm = 9;
      this.set(Math.sign(dx) === this.face ? "alert" : "turn");
    } else if (this.calm > 0 && dist < ENEMY.lose * 1.2) {
      this.calm = Math.max(this.calm, 2); // stays angry while he is close
      if (Math.sign(dx) !== this.face && Math.abs(dx) > 20) this.set("turn");
      else if (this.cool <= 0) {
        this.set("shoot");
        this.fired = false;
        this.cool = ENEMY.waspReload;
      }
    }
    if (this.calm > 0 && dist < ENEMY.lose * 1.2) {
      // hover off to his side and a little above him
      tx = p.x + p.w / 2 - this.face * ENEMY.hover;
      ty = p.y - 40 + bob;
      k = 2.5;
    } else {
      // patrol: drift along, turn at the end of the beat or at a wall
      const ahead = rectSolid(r, this.x + this.face * 12, this.y, this.w, this.h);
      if (this.anim === "fly" && (ahead || (this.x + this.w / 2 - hx) * this.face > ENEMY.flyRange * TILE)) this.set("turn");
      tx = cx + this.face * ENEMY.flySpeed;
      ty = hy + bob;
      k = 1;
    }
    const want = (a, b, top) => clamp((a - b) * k, -top, top);
    this.vx += (want(tx, cx, 150) - this.vx) * Math.min(1, dt * 4);
    this.vy += (want(ty, cy, 110) - this.vy) * Math.min(1, dt * 4);
    moveBody(this, r, this.vx * dt, this.vy * dt);
  }
  draw(c, time) {
    if (this.gone) return;
    const over = this.t - this.S.length("death") - ENEMY.corpse,
      alpha = this.anim === "death" ? clamp(1 - over / 0.8, 0, 1) : 1;
    this.S.draw(c, this.x + this.w / 2, this.y + this.h, this.face, this.anim, this.t, time, alpha);
  }
}



const Enemies = {
  // Build a room's creatures from its levels.js entry (called by room-builder.js).
  make: (d) => (d.enemies || []).map((e) => new HiveBug(e, d.theme)),
  reset(r) {
    for (const e of r.enemies) e.reset();
    r.bolts = [];
    r.flashes = [];
    r.swipes = [];
    Health.resetRoom(r);
  },
  update(r, dt, game) {
    for (const e of r.enemies) e.update(r, dt, game);
    // bolts: fly straight, burst on walls and on the marine (harmless for now)
    const p = game.p;
    for (const b of r.bolts || []) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      const onMarine = b.x > p.x && b.x < p.x + p.w && b.y > p.y && b.y < p.y + p.h;
      if (onMarine || rockAt(r, Math.floor(b.x / TILE), Math.floor(b.y / TILE))) {
        b.life = 0;
        if (onMarine) Health.hurt(game, b.dmg || 1, Math.sign(b.vx) || 1); // shield first, then health
        const s = b.size || 1;
        (r.flashes || (r.flashes = [])).push({ x: b.x, y: b.y, dx: 0, dy: 0, t: 0, life: 0.08 + s * 0.03, size: s * 0.8 });
        for (let k = 0; k < 6 + s * 6; k++)
          game.fx.push({
            x: b.x, y: b.y,
            vx: -Math.sign(b.vx) * Math.random() * 160 * s + (Math.random() - 0.5) * 120 * s,
            vy: (Math.random() - 0.5) * 200 * s,
            a: 0, life: 0.25 + Math.random() * 0.2, s: 2, g: 0.3,
            c: k % 3 ? "#ff3b2e" : "#ffd6c8",
          });
      }
    }
    if (r.bolts) r.bolts = r.bolts.filter((b) => b.life > 0);
    for (const f of r.flashes || []) f.t += dt;
    for (const w of r.swipes || []) w.t += dt;
    if (r.swipes) r.swipes = r.swipes.filter((w) => w.t < w.life && !w.e.gone);
    if (r.flashes) r.flashes = r.flashes.filter((f) => f.t < f.life);
  },
  // a red energy bolt: stepped red glow, a long red streak, a white-hot core and a bright head. b.size scales it.
  drawBolt(c, b) {
    const a = Math.atan2(b.vy, b.vx),
      s = b.size || 1,
      flick = 0.85 + 0.15 * Math.sin(b.life * 90); // a fast shimmer
    c.save();
    c.translate(Math.round(b.x), Math.round(b.y));
    c.globalCompositeOperation = "lighter";
    c.rotate(a);
    c.fillStyle = `rgba(255,50,30,${0.16 * flick})`; // stepped glow, in blocks like the rest of the art
    c.fillRect(-26 * s, -9 * s, 36 * s, 18 * s);
    c.fillStyle = `rgba(255,60,40,${0.22 * flick})`;
    c.fillRect(-20 * s, -6 * s, 28 * s, 12 * s);
    c.fillStyle = "#c0180e"; // the trailing streak
    c.fillRect(-30 * s, -2 * s, 22 * s, 4 * s);
    c.fillStyle = "#ff3b2e";
    c.fillRect(-18 * s, -3 * s, 24 * s, 6 * s);
    c.fillStyle = "#ffd6c8"; // white-hot core
    c.fillRect(-10 * s, -1.5 * s, 16 * s, 3 * s);
    c.fillStyle = "#ffffff"; // the head
    c.fillRect(2 * s, -2 * s, 5 * s, 4 * s);
    c.restore();
  },
  // a claw or blade swipe: a bright crescent in front of the bug that fades fast
  drawSwipe(c, w) {
    const e = w.e,
      k = w.t / w.life,
      R = w.big ? 40 : 26,
      cx = e.x + e.w / 2 + e.face * (e.w / 2 - 4),
      cy = e.y + e.h * (w.big ? 0.35 : 0.45);
    c.save();
    c.translate(Math.round(cx), Math.round(cy));
    c.scale(e.face, 1);
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 1 - k;
    for (const [rad, wid, col] of [[R, 5, "rgba(255,216,74,.5)"], [R - 2, 2, "#fff6d0"]]) {
      c.strokeStyle = col;
      c.lineWidth = wid;
      c.beginPath();
      c.arc(0, 0, rad, -1.2 + k * 0.6, 1.1 + k * 0.6);
      c.stroke();
    }
    c.restore();
  },
  // a muzzle flash or impact: a big red light, a star of spikes along the shot, and a white-hot centre
  drawFlash(c, f) {
    const k = f.t / f.life,
      s = f.size,
      A = 1 - k,
      ang = f.dx || f.dy ? Math.atan2(f.dy, f.dx) : 0,
      L = (16 + 22 * s) * (0.6 + 0.6 * (1 - k)); // the spikes shoot out then shrink
    c.save();
    c.translate(Math.round(f.x), Math.round(f.y));
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 30 * s);
    g.addColorStop(0, `rgba(255,120,90,${0.7 * A})`);
    g.addColorStop(0.35, `rgba(255,50,30,${0.35 * A})`);
    g.addColorStop(1, "rgba(255,40,20,0)");
    c.fillStyle = g;
    c.fillRect(-30 * s, -30 * s, 60 * s, 60 * s);
    c.rotate(ang);
    c.globalAlpha = A;
    c.fillStyle = "#ff3b2e";
    c.fillRect(f.dx || f.dy ? 0 : -L * 0.6, -2.5 * s, f.dx || f.dy ? L : L * 1.2, 5 * s); // spike along the shot
    c.fillRect(-1.5 * s, -L * 0.45, 3 * s, L * 0.9); // the cross spike
    c.fillStyle = "#ffd6c8";
    c.fillRect(f.dx || f.dy ? 0 : -L * 0.4, -1 * s, f.dx || f.dy ? L * 0.7 : L * 0.8, 2 * s);
    c.fillStyle = "#ffffff";
    c.fillRect(-4 * s * A, -4 * s * A, 8 * s * A, 8 * s * A); // white-hot centre
    c.restore();
  },
  draw(c, r, time, boxes) {
    for (const s of r.screens) this.drawScreen(c, s, time, r.theme);
    for (const s of r.signs) this.sign(c, s.text, (s.x + 0.5) * TILE, (s.y + 0.5) * TILE, s.size || 16);
    for (const s of r.specimens) {
      const S = bugLook(BUGS[s.kind || "warrior"], r.theme, s.camo),
        x = (s.x + 0.5) * TILE,
        y = (s.y + 1) * TILE,
        lift = S.flying && s.anim !== "death" ? 40 : s.anim === "fall" ? 14 : 0;
      S.draw(c, x, y - lift, s.face || 1, s.anim, this.replay(S, s.anim, time), time);
      this.sign(c, s.anim.toUpperCase(), x, y - 100, 16);
    }
    for (const b of r.bolts || []) this.drawBolt(c, b);
    for (const f of r.flashes || []) this.drawFlash(c, f);
    for (const w of r.swipes || []) this.drawSwipe(c, w);
    for (const e of r.enemies) {
      e.draw(c, time);
      if (boxes && !e.gone) {
        c.strokeStyle = "#ffb347";
        c.lineWidth = 1;
        c.strokeRect(Math.round(e.x) + 0.5, Math.round(e.y) + 0.5, e.w - 1, e.h - 1);
      }
    }
  },
  // Animations that don't loop play, hold their last frame for a second, then start again.
  replay(S, name, t) {
    return S.ANIMS[name].loop ? t : t % (S.length(name) + 1);
  },
  sign(c, s, x, y, size) {
    c.font = `${size}px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#04100a";
    c.fillText(s, x + 2, y + 2);
    c.fillStyle = G.bright;
    c.fillText(s, x, y);
  },
  // A wall monitor showing every animation in turn, three times life size. x, y, w, h in tiles.
  drawScreen(c, s, time, theme) {
    const x = s.x * TILE,
      y = s.y * TILE,
      w = s.w * TILE,
      h = s.h * TILE,
      list = Object.values(BUGS).flatMap((k) => Object.keys(k.S.ANIMS).map((n) => [bugLook(k, theme, s.camo), n])),
      each = 3, // seconds per animation
      [S, n] = list[Math.floor(time / each) % list.length];
    c.fillStyle = G.dim;
    c.fillRect(x - 4, y - 4, w + 8, h + 8);
    c.fillStyle = "#0a1510";
    c.fillRect(x, y, w, h);
    c.fillStyle = "#12261a";
    for (let i = 1; i < w / 32; i++) c.fillRect(x + i * 32, y, 2, h);
    for (let i = 1; i < h / 32; i++) c.fillRect(x, y + i * 32, w, 2);
    c.fillStyle = G.dim;
    c.fillRect(x, y + h - 34, w, 2);
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.imageSmoothingEnabled = false;
    c.translate(x + w / 2 - 10, y + h - 34);
    c.scale(3, 3);
    S.draw(c, 0, S.flying && n !== "death" ? -12 : 0, 1, n, this.replay(S, n, time % each), time);
    c.restore();
    this.sign(c, ("HIVE " + S.name + ": " + n).toUpperCase(), x + w / 2, y + h - 16, 16);
  },
};
