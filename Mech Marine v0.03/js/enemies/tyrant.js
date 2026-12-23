/*
 * tyrant.js — what the Hive Tyrant boss does (Dec 21 2026). Its look is in tyrant-sprite.js; the key it drops and the
 * locked door that key opens are in js/world/keys.js.
 *
 * Place it with kind "tyrant" in a room that has an arena zone (levels.js, room c6).
 *   asleep     stands still until the marine is inside the arena and closer than TYRANT.wake, or hits it
 *   the fight  it roars, the arena shuts (game.sealArena) and its health bar appears. It walks after him, IN FRONT of the
 *              ledges (Blaze's choice: they never stop it and it never breaks them), and attacks in turns:
 *                cannons   braces for 0.6 s with both muzzles glowing, then fires one shell from each arm. The guns
 *                          point at most AIMS degrees up or down: higher up he only has missiles to fear
 *                missiles  the hatches flip open, then 8 missiles climb out and come down around him. Every landing spot
 *                          is marked in red from launch to impact
 *                tail      when he is behind it or right under it, on or near the ground: the tail lifts, then the blades smash down
 *                          from its back out to the tip. The blow also runs along the ground under its feet, for less
 *                          damage, so standing right under it is no hiding place. Jump it or get clear.
 *   half dead  it roars again and gets angry: shorter rests, two cannon volleys in a row, quicker missiles
 *   dead       it sinks to its knees in a chain of explosions, blows out, leaves its wreck, drops the bunker key and the
 *              arena opens. A saved game remembers it: it does not come back.
 *   It never flinches and can't be shoved. At two thirds and one third of its health it sheds a health pickup.
 * If the marine goes down, the boss is whole and asleep again when he comes back.
 */

const TYRANT = {
  hp: 180, // (240 until Blaze found it hard for a first boss, Dec 21) rifle taps it takes (a charged blast is 4, a claw slash 1, a dash attack or ground slam 3)
  wake: 600, // pixels
  rest: [1.3, 0.7], // seconds between attacks: normal, angry
  near: 230, // it walks closer than this only when he is right at its feet
  shell: { size: 2.6, dmg: 3, speed: 520 }, // damage points, see health.js
  swing: 14, // degrees a shell may leave off the barrel's angle, to aim true
  missile: { dmg: 2, blast: 46, time: [1.35, 1.1], up: 150, gap: 46 }, // time = seconds in the air: normal, angry
  missileRest: 3.2, // seconds before it may launch again
  tail: { dmg: 4, splash: 2, under: 95, reach: 330, tall: 96, rest: 1.6 }, // splash: damage under its feet, out to `under` pixels from its middle; reach: how far behind its middle he can be; tall: how high the blades hit
  sheds: [2 / 3, 1 / 3], // health shares at which it drops a health pickup
};

BUGS.tyrant = { S: HiveTyrantLook, J: HiveTyrantJungle, tough: true, boss: true, hp: TYRANT.hp, make: (...a) => new HiveTyrant(...a) };

class HiveTyrant extends HiveBug {
  reset() {
    super.reset();
    this.face = this.home.face || 1;
    this.awake = this.fury = false;
    this.rest = 0.5;
    this.missileCool = 2;
    this.tailCool = 0;
    this.last = ""; // the attack before this one
    this.did = -1; // the last animation frame whose shot or blow was handled
    this.step = 2; // which gun angle (AIMS)
    this.volleys = 0;
    this.shed = 0;
    this.foot = 0;
    this.blown = false; // the last explosion has gone off
    this.warmT = 0;
    this.missiles = [];
    this.set("idle");
  }
  get anger() {
    return this.fury ? 1 : 0;
  }
  get aimStep() {
    return this.step;
  }
  shove() {}
  stun() {}
  wake() {}
  // a point of the current frame (marks in tyrant-sprite.js), in the room
  mark(name) {
    const m = this.S.marks(this.anim, this.t, this.step)[name];
    return [this.x + this.w / 2 + m[0] * this.face, this.y + this.h + m[1]];
  }

  begin(game) {
    if (this.awake || this.anim === "death") return;
    this.awake = true;
    this.face = Math.sign(game.p.x + game.p.w / 2 - this.x - this.w / 2) || this.face;
    game.sealArena(true);
    this.roar(game);
    game.say("HIVE TYRANT", "It guards the way into the Hive Bunker", null, 3, "#ffd23c");
  }
  roar(game) {
    this.set("roar");
    Sfx.play("tyrantRoar", loud(game, this.x, this.y));
    game.shake = Math.max(game.shake, 0.5);
  }

  hit(dmg, dir, game, o = {}) {
    if (this.anim === "death" || this.gone) return;
    this.begin(game);
    this.hp -= dmg;
    this.hitT = 0.07;
    const p = game.p, x = clamp(p.x + p.w / 2, this.x + 20, this.x + this.w - 20), y = clamp(p.y + p.h * 0.4, this.y + 40, this.y + this.h - 30);
    if (!o.light && !o.shot) game.shake = Math.max(game.shake, 0.1);
    for (let k = 0; k < (o.light ? 3 : 9); k++)
      game.fx.push({ x: o.shot ? (dir > 0 ? this.x : this.x + this.w) : x, y: o.shot ? this.shotY(game, y) : y, vx: -dir * Math.random() * 260 + (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 220, a: 0,
        life: 0.2 + Math.random() * 0.3, s: k % 3 ? 2 : 4, g: 1, c: ["#fff6d0", "#ffd23c", "#a5a9b4"][k % 3] });
    if (this.hp <= 0) return this.die(game);
    const share = this.hp / (this.home.hp || TYRANT.hp);
    while (this.shed < TYRANT.sheds.length && share <= TYRANT.sheds[this.shed]) {
      this.shed++;
      this.pickup(game);
    }
    if (share <= 0.5 && !this.fury) this.wantFury = true; // it gets angry as soon as it has finished what it is doing
  }
  shotY(game, y) {
    return clamp(y, this.y + 30, this.y + this.h - 20);
  }
  pickup(game) {
    const r = game.room, way = Math.sign(game.p.x - this.x - this.w / 2) || 1;
    (r.drops || (r.drops = [])).push({ x: this.x + this.w / 2 - 10, y: this.y + 80, w: 20, h: 20, vx: way * 190, vy: -380, grounded: false, t: 0, seed: Math.random() * 10 });
  }
  die(game) {
    const r = game.room;
    this.hp = 0;
    this.vx = 0;
    for (const m of this.missiles) Goo.boom(m.x, m.y, 24, false); // whatever is still in the air goes off harmlessly
    this.missiles = [];
    r.bolts = [];
    this.boomT = 0;
    this.set("death");
    Sfx.play("tyrantRoar", 0.8);
    game.shake = Math.max(game.shake, 0.4);
  }

  // ===== One step =====
  update(r, dt, game) {
    if (this.gone) return;
    const p = game.p;
    this.t += dt;
    this.hitT = Math.max(0, this.hitT - dt);
    this.fly(r, dt, game); // its missiles
    if (this.anim === "death") return this.dying(r, dt, game);
    this.rest = Math.max(0, this.rest - dt);
    this.missileCool = Math.max(0, this.missileCool - dt);
    this.tailCool = Math.max(0, this.tailCool - dt);

    // the claws, or the ground slam's shockwave
    const hb = Marine.hitbox(p), cx = this.x + this.w / 2, px = p.x + p.w / 2;
    if (hb && this.struckBy !== p.atk && hb.x < this.x + this.w && hb.x + hb.w > this.x && hb.y < this.y + this.h && hb.y + hb.h > this.y) {
      this.struckBy = p.atk;
      this.hit(p.atk.dir === "x" ? 3 : 1, Math.sign(cx - px) || p.face, game);
    } else if (game.slammed && Math.abs(cx - px) < 60 + this.w / 2 && Math.abs(p.y + p.h - this.y - this.h) < 110) this.hit(3, Math.sign(cx - px) || 1, game);
    if (this.anim === "death") return;

    if (!this.awake) {
      // asleep: get its pictures painted while he is still on his way down, one every few steps
      if (++this.warmT % 3 === 0) this.S.warm();
      const a = r.arena;
      if ((!a || (px > a.x * TILE && px < (a.x + a.w) * TILE && p.y > a.y * TILE)) && Math.hypot(px - cx, p.y + p.h - this.y - this.h) < TYRANT.wake && p.downT <= 0) this.begin(game);
    } else this.fight(r, dt, game, px - cx);

    // it only moves when its feet do
    this.vx = this.anim === "walk" ? this.face * this.S.walkSpeed * (this.fury ? 1.25 : 1) : 0;
    if (this.anim === "walk" && this.fury) this.t += dt * 0.25;
    this.vy = Math.min(this.vy + ENEMY.gravity * dt, ENEMY.maxFall);
    this.grounded = false;
    moveBody(this, r, this.vx * dt, this.vy * dt);
  }

  fight(r, dt, game, dx) {
    const p = game.p, S = this.S, i = S.index(this.anim, this.t), fresh = i !== this.did, cx = this.x + this.w / 2,
      dy = p.y + p.h - this.y - this.h, behind = dx * this.face < 0, d = Math.abs(dx), rest = TYRANT.rest[this.anger];
    this.did = i;
    const end = (name) => {
      this.last = name;
      this.rest = rest;
      this.go("idle");
    };
    switch (this.anim) {
      case "roar":
        if (this.done) this.go("idle");
        return;
      case "turn":
        if (this.done) {
          this.face = -this.face;
          this.go("idle");
        }
        return;
      case "brace":
        // follows him until just before the shot
        if (this.t < S.length("brace") - 0.15) this.aim(p);
        if (this.done) this.go("cannon");
        return;
      case "cannon":
        if (fresh && i === 0) this.shell(r, game, "gunN");
        if (fresh && i === S.FIRE.far) this.shell(r, game, "gunF");
        if (this.done) {
          if (--this.volleys > 0 && !behind) this.go("brace"), Sfx.play("hiveCannonCharge", loud(game, cx, this.y));
          else end("cannon");
        }
        return;
      case "missile":
        if (fresh && i >= S.FIRE.missile && i < S.FIRE.missile + 8) this.launchMissile(r, game, i - S.FIRE.missile);
        if (this.done) {
          this.missileCool = TYRANT.missileRest;
          end("missile");
        }
        return;
      case "tail":
        if (fresh && i === S.FIRE.tail) this.smash(r, game);
        if (this.done) {
          this.tailCool = TYRANT.tail.rest;
          end("tail");
        }
        return;
    }
    // ===== Idle or walking: what next? =====
    if (++this.warmT % 6 === 0) this.S.warm(); // (any pictures still missing if he got here fast)
    if (p.downT > 0) return this.keepGoing("idle");
    if (this.wantFury) {
      this.wantFury = false;
      this.fury = true;
      this.missileCool = 0;
      return this.roar(game);
    }
    const under = d < TYRANT.tail.under;
    if (under || behind) {
      if (d < TYRANT.tail.reach && dy > -TYRANT.tail.tall - 30 && this.tailCool <= 0) {
        this.go("tail");
        Sfx.play("tyrantTail", loud(game, cx, this.y));
        return;
      }
      if (behind && d > 20) return this.go("turn");
    }
    if (this.rest <= 0) {
      const up = this.lift(p), guns = d > 130 && up > S.AIMS[0] - TYRANT.swing && up < S.AIMS[S.AIMS.length - 1] + TYRANT.swing,
        tubes = this.missileCool <= 0;
      if (guns && !(tubes && this.last === "cannon")) {
        this.volleys = this.fury ? 2 : 1;
        this.aim(p);
        this.go("brace");
        Sfx.play("hiveCannonCharge", loud(game, cx, this.y));
        return;
      }
      if (tubes) {
        this.go("missile");
        Sfx.play("tyrantHatch", loud(game, cx, this.y));
        return;
      }
    }
    // close in; or, with him right at its feet, walk on over him, so that he ends up behind it
    const way = (d > TYRANT.near || d < 130) && this.free(r);
    this.keepGoing(way ? "walk" : "idle");
    if (this.anim === "walk") {
      const foot = Math.floor((S.index("walk", this.t) / S.ANIMS.walk.n) * 2);
      if (foot !== this.foot) {
        this.foot = foot;
        const k = loud(game, cx, this.y + this.h);
        Sfx.play("tyrantStep", k);
        game.shake = Math.max(game.shake, 0.1 * k * k);
      }
    }
  }
  go(name) {
    this.set(name);
    this.did = -1;
  }
  keepGoing(name) {
    if (this.anim !== name) this.go(name);
  }
  // room for one more step: no rock in front, floor under it, and still inside the arena
  free(r) {
    const x = this.face > 0 ? this.x + this.w + 6 : this.x - 6, a = r.arena;
    if (a && (x < a.x * TILE + 8 || x > (a.x + a.w) * TILE - 8)) return false;
    return !rectSolid(r, this.x + this.face * 6, this.y, this.w, this.h - 2) && solidAt(r, Math.floor(x / TILE), Math.floor((this.y + this.h + 4) / TILE));
  }
  // the angle down from its shoulder to him, in degrees (minus = up)
  lift(p) {
    const x = this.x + this.w / 2 + this.face * 20, y = this.y + this.h - 130;
    return (Math.atan2(p.y + p.h * 0.45 - y, Math.max(30, (p.x + p.w / 2 - x) * this.face)) * 180) / Math.PI;
  }
  aim(p) {
    const up = this.lift(p), A = this.S.AIMS;
    this.step = A.reduce((b, a, i) => (Math.abs(a - up) < Math.abs(A[b] - up) ? i : b), 0);
  }

  // ===== Attacks =====
  shell(r, game, gun) {
    const [x, y] = this.mark(gun), p = game.p, B = TYRANT.shell, along = this.S.AIMS[this.step] + (gun === "gunF" ? -4 : 0), // (the far gun sits 4 degrees higher)
      want = (Math.atan2(p.y + p.h * 0.5 - y, Math.max(20, (p.x + p.w / 2 - x) * this.face)) * 180) / Math.PI,
      a = (clamp(want, along - TYRANT.swing, along + TYRANT.swing) * Math.PI) / 180, dx = Math.cos(a) * this.face, dy = Math.sin(a);
    r.bolts.push({ x, y, vx: dx * B.speed, vy: dy * B.speed, life: 3, size: B.size, dmg: B.dmg });
    r.flashes.push({ x, y, dx, dy, t: 0, life: 0.16, size: B.size * 0.8 });
    for (let k = 0; k < 18; k++) {
      const q = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.1, v = 160 + Math.random() * 620;
      game.fx.push({ x, y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, a: 0, life: 0.15 + Math.random() * 0.2, s: k % 3 ? 2 : 4, g: 0.2, c: k % 3 ? "#ff5a3c" : "#ffe2d8" });
    }
    const near = loud(game, x, y);
    Sfx.play("tyrantCannon", near);
    game.shake = Math.max(game.shake, 0.16 * near);
  }
  launchMissile(r, game, n) {
    const p = game.p, M = TYRANT.missile, [x, y] = this.mark(n % 2 ? "podF" : "podN"),
      // one straight at him, the rest spread to both sides of where he is and where he is heading
      side = n === 0 ? 0 : (n % 2 ? 1 : -1) * Math.ceil(n / 2), tx = p.x + p.w / 2 + clamp(p.vx, -RUN, RUN) * 0.35 + side * M.gap;
    this.missiles.push({ x, y, x0: x, y0: y, tx, ty: this.ground(r, tx, p.y + p.h - 10), t: 0, up: M.up + (n % 3) * 30, time: M.time[this.anger], a: -Math.PI / 2, trail: [] });
    for (let k = 0; k < 10; k++) game.fx.push({ x, y: y + 10, vx: (Math.random() - 0.5) * 120, vy: 20 + Math.random() * 90, a: 0, life: 0.3 + Math.random() * 0.3, s: 4, c: k % 3 ? "rgba(150,160,165,.5)" : "#ffb03c" });
    Sfx.play("tyrantLaunch", loud(game, x, y));
  }
  // the first floor or platform top at or under a height
  ground(r, x, y) {
    let best = this.y + this.h;
    for (let ty = Math.max(0, Math.floor(y / TILE)); ty < r.h; ty++) if (rockAt(r, Math.floor(x / TILE), ty)) { best = ty * TILE; break; }
    for (const q of r.plats) if (x > q.x && x < q.x + q.w && q.y >= y - 4 && q.y < best) best = q.y;
    return best;
  }
  // missiles in the air
  fly(r, dt, game) {
    const p = game.p, M = TYRANT.missile;
    for (const m of this.missiles) {
      const ox = m.x, oy = m.y;
      m.t += dt / m.time;
      const u = Math.min(1, m.t);
      m.x = m.x0 + (m.tx - m.x0) * u * u * (3 - 2 * u);
      m.y = m.y0 + (m.ty - m.y0) * u * u - Math.sin(u * Math.PI) * m.up;
      m.a = Math.atan2(m.y - oy, m.x - ox);
      m.trail.push([m.x, m.y]);
      if (m.trail.length > 13) m.trail.shift();
      const rock = u > 0.2 && u < 1 && rockAt(r, Math.floor(m.x / TILE), Math.floor(m.y / TILE)),
        onHim = p.downT <= 0 && m.x > p.x - 4 && m.x < p.x + p.w + 4 && m.y > p.y - 4 && m.y < p.y + p.h + 4;
      if (u >= 1 || rock || onHim) {
        m.dead = true;
        this.blast(r, game, m.x, m.y, M.blast, M.dmg, u >= 1);
      }
    }
    this.missiles = this.missiles.filter((m) => !m.dead);
  }
  blast(r, game, x, y, R, dmg, ground) {
    const p = game.p, k = loud(game, x, y), cy = ground ? y - 8 : y;
    Goo.boom(x, cy, R, ground);
    Sfx.play("tyrantBlast", k);
    game.shake = Math.max(game.shake, 0.14 * k * k);
    if (ground && rockAt(r, Math.floor(x / TILE), Math.floor((y + 4) / TILE))) {
      Rifle.scorch(r, x, y, 0, -1, true, [30, 14]);
      Flora.burn(game, x, y, true);
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * 6.283, v = 80 + Math.random() * 300;
      game.fx.push({ x, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 100, a: 0, life: 0.3 + Math.random() * 0.4, s: i % 3 ? 2 : 4, g: 1, c: ["#ffd05a", "#ff7a1e", "#6b5a48"][i % 3] });
    }
    if (dmg && Math.hypot(x - clamp(x, p.x, p.x + p.w), cy - clamp(cy, p.y, p.y + p.h)) < R) this.wound(game, dmg, Math.sign(p.x + p.w / 2 - x) || 1, 260);
  }
  // hurt the marine and throw him away from it
  wound(game, dmg, dir, push) {
    const p = game.p;
    if (!Health.hurt(game, dmg, dir)) return;
    game.marineHits = (game.marineHits || 0) + dmg;
    p.vx = dir * push;
    p.vy = Math.min(p.vy, -240);
  }
  // the blades come down
  smash(r, game) {
    const p = game.p, T = TYRANT.tail, [x] = this.mark("tail"), y = this.y + this.h, cx = this.x + this.w / 2, back = cx - this.face * 60, front = cx + this.face * T.under,
      inside = (a, b) => p.x < Math.max(a, b) && p.x + p.w > Math.min(a, b) && p.y + p.h > y - T.tall && p.y < y;
    game.shake = Math.max(game.shake, 0.34 * loud(game, x, y));
    Sfx.play("tyrantSmash", loud(game, x, y));
    if (rockAt(r, Math.floor(x / TILE), Math.floor((y + 4) / TILE))) {
      Rifle.kick(game, x, y, 0, -1, true);
      for (const q of [-34, 0, 34]) Decals.claw(r, x + q, y, 0, -1, -this.face, true); // the blades score the ground
    }
    for (let i = 0; i < 34; i++)
      game.fx.push({ x: x + (Math.random() - 0.5) * 120, y: y - 2, vx: (Math.random() - 0.5) * 420, vy: -80 - Math.random() * 360, a: 0, life: 0.35 + Math.random() * 0.5, s: i % 3 ? 4 : 2, g: 1, c: ["#6b5a48", "#4a4440", "#8a7a62", "#fff6d0"][i % 4] });
    // the shockwave: earth bursting up along the ground, from the blades to its front foot
    for (let i = 0; i < 60; i++) {
      const u = i / 59, near = 1 - 0.5 * u;
      game.fx.push({ x: x + (front - x) * u + (Math.random() - 0.5) * 14, y: y - 2, vx: this.face * (60 + Math.random() * 120), vy: -(120 + Math.random() * 300) * near, a: 0, life: 0.25 + u * 0.2 + Math.random() * 0.3, s: i % 3 ? 4 : 6, g: 1, c: ["#6b5a48", "#8a7a62", "#ffd23c", "#4a4440"][i % 4] });
    }
    if (inside(x - this.face * 70, back)) this.wound(game, T.dmg, -this.face, 430); // the blades and the tail
    else if (inside(back, front)) this.wound(game, T.splash, Math.sign(p.x + p.w / 2 - cx) || this.face, 360); // the splash under its feet
  }

  // ===== Dying =====
  dying(r, dt, game) {
    const x = this.x + this.w / 2, y = this.y + this.h, L = this.S.length("death");
    this.vy = Math.min(this.vy + ENEMY.gravity * dt, ENEMY.maxFall);
    moveBody(this, r, 0, this.vy * dt);
    if (this.blown) {
      if (Math.random() < 0.12) game.fx.push({ x: x + (Math.random() - 0.5) * 90, y: y - 120 - Math.random() * 90, vx: (Math.random() - 0.5) * 20, vy: -40 - Math.random() * 30, a: 0, life: 1 + Math.random(), s: 6, c: "rgba(70,74,78,.5)" }); // the wreck smokes
      return;
    }
    this.boomT -= dt;
    if (this.boomT <= 0) {
      this.boomT = 0.2;
      this.blast(r, game, x + (Math.random() - 0.5) * 150, y - 40 - Math.random() * 210, 26 + ((Math.random() * 6) | 0) * 4, 0, false);
    }
    if (this.t < L) return;
    this.blown = true;
    for (const [q, h, R] of [[0, 130, 120], [-60, 70, 70], [60, 80, 70]]) this.blast(r, game, x + q, y - h, R, 0, false);
    Sfx.play("tyrantDeath");
    game.shake = 0.7;
    game.sealArena(false);
    for (let k = 0; k < 2; k++) this.pickup(game);
    Keys.bossDown(game, this);
  }

  // ===== Drawing =====
  draw(c, time) {
    if (this.gone) return;
    const x = this.x + this.w / 2, y = this.y + this.h, look = [this.face, this.anim, this.t, time];
    this.S.draw(c, x, y, ...look, 1, this.step);
    if (this.hitT > 0) {
      c.save();
      c.globalCompositeOperation = "lighter";
      this.S.draw(c, x, y, ...look, 0.35, this.step);
      c.restore();
    }
    if (this.anim === "brace") for (const g of ["gunN", "gunF"]) Enemies.drawCharge(c, ...this.mark(g), this.t / this.S.length("brace"), TYRANT.shell.size, time, "255,60,40", "#ff3b2e");
    // where the missiles will land, then the missiles
    for (const m of this.missiles) {
      c.fillStyle = Math.floor(time * 12) % 2 ? "#ff3b2e" : "#98170f";
      for (const q of [-14, -10, 8, 12]) c.fillRect(ev(m.tx + q), ev(m.ty - 2), 4, 4);
      for (const q of [-14, 12]) c.fillRect(ev(m.tx + q), ev(m.ty - 8), 2, 6);
      c.globalAlpha = 0.25 + 0.5 * m.t;
      c.fillRect(ev(m.tx - 2), ev(m.ty - 2), 4, 4);
      c.globalAlpha = 1;
    }
    for (const m of this.missiles) {
      m.trail.forEach(([tx, ty], i) => {
        const hot = i > m.trail.length - 4;
        c.globalAlpha = (i + 1) / 18;
        c.fillStyle = hot ? "#ffb03c" : "#8a8f88";
        c.fillRect(ev(tx) - 3, ev(ty) - 3, hot ? 6 : 8, hot ? 6 : 8);
      });
      c.globalAlpha = 1;
      c.save();
      c.translate(ev(m.x), ev(m.y));
      c.rotate(m.a);
      c.fillStyle = "#0a0a0d";
      c.fillRect(-14, -6, 24, 12);
      c.fillStyle = "#34333a";
      c.fillRect(-12, -4, 16, 8);
      c.fillStyle = "#ffd23c";
      c.fillRect(-4, -4, 4, 8);
      c.fillStyle = "#ff3b2e";
      c.fillRect(4, -4, 6, 8);
      c.fillRect(10, -2, 4, 4);
      c.restore();
    }
  }
}

// The boss's health bar, at the top of the screen, under the room's name, while the fight is on.
function drawBossBar(game) {
  const e = game.room.enemies.find((q) => q.kind.boss && q.awake && !q.gone && !q.blown);
  if (!e) return;
  const w = 360, h = 12, x = (VW - w) / 2, y = 68, f = clamp(e.hp / (e.home.hp || TYRANT.hp), 0, 1);
  if (e.t < 0.1 && e.anim === "roar" && !e.fury) e.barTrail = 1; // a new fight
  e.barTrail = Math.max(f, (e.barTrail ?? 1) - 0.012);
  ctx.fillStyle = G.dim;
  ctx.fillRect(x - 12, y - 26, w + 24, h + 36);
  ctx.fillStyle = "rgba(7,16,12,.92)";
  ctx.fillRect(x - 10, y - 24, w + 20, h + 32);
  text("HIVE TYRANT", VW / 2, y - 11, 16, "#ffd23c", "center");
  drawVitalBar(x, y, w, h, f, e.barTrail, e.fury ? VITAL_COLS.red : VITAL_COLS.yellow, 20, { flash: e.hitT > 0.05 });
}
