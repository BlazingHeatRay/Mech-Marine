/*
 * enemies.js — the creatures living in a room: where they stand, how they move, and what they react to.
 *
 * A room lists its enemies in levels.js:   enemies: [{ kind: "warrior", x: 12, y: 15 }]
 *   x, y = the tile it stands in. face: -1 = looks left. respawn: 3 = grows back 3 seconds after it dies.
 *   post: true = a sentry: it stays where it is until it is angry (no patrolling).
 *   hp: 40 = tougher than usual (test rooms). camo: true / false = overrides the room's look.
 * They are put back at their starting places every time the marine enters the room.
 *
 * All bugs (Dec 21 rework; group behaviour is in hive-mind.js):
 *   senses    a bug notices the marine only if nothing solid is between them. Once angry it hunts him; when it loses
 *             sight of him it goes to where it last saw him, and gives up after ENEMY.memory seconds. Any hit makes it
 *             angry. Noticing him makes it scream, which wakes the bugs around it.
 *   flinching a hit makes a small bug flinch, then it shrugs off flinching for ENEMY.flinchRest seconds. The knight
 *             only flinches from heavy blows: a charged blast, dash attack, ground slam or close shotgun blast.
 *   wind-up   every shot starts with the "aim" animation: a red glow growing at the muzzle and a climbing tone. The
 *             barrel follows him until ENEMY.lock seconds before the shot.
 *   fire      fire and acid kill small bugs and hurt the knight.
 * The four hive bugs (looks in hive-warrior-sprite.js), each with its own hunt function below:
 *   warrior   runs at him and chops; pounces up ledges and across gaps; with a mate in front, jumps over him to
 *             attack from behind.
 *   gunner    backs off when he comes close, aims up to 45 degrees up or down, and takes turns between low bolts
 *             (jump them) and high ones (stay down).
 *   wasp      hovers, shoots, moves to a new place after each shot, and sometimes rears up and dives sting first. If
 *             it misses it is stuck in the ground for a second.
 *   knight    fires bursts (up to almost straight up), leaps onto ledges, chops up close, and between bursts holds
 *             its scythe up as a shield: small shots from the front bounce off.
 *   bomber    (Dec 21) a big flyer that drops sticky goo bombs: bomber.js.
 *   tyrant    (Dec 21) the first boss, with its own class: tyrant.js.
 *   pursuit   run from a knight, or past it, and it runs him down: no guard, no shooting, quick turns, leaps aimed
 *             ahead of him and lunging chops. The bugs it leads join in: warriors run faster and leap ahead of him,
 *             gunners follow and fire instead of backing off, wasps fly faster and get in front (PURSUIT, hive-mind.js).
 * A claw, blade, sting or bolt that connects does its damage through health.js. Dead bugs sometimes drop a pickup.
 *
 * Also here, for test rooms only: specimens (one animation over and over), screens (a monitor showing every
 * animation), signs (text), and the labels over live bugs in Dev test (what each one is doing).
 */

const ENEMY = {
  gravity: 2000,
  maxFall: 900,
  sight: 260, // how far ahead it notices the marine (pixels)
  feel: 120, // how close he can get behind its back before it notices
  lose: 520, // an angry bug can't see him farther away than this
  memory: 3, // seconds it keeps looking for him after losing sight of him
  voice: 8, // seconds before the same bug screams again
  health: 2, // claw hits it can take
  flinchRest: 0.6, // after a flinch, seconds before it can flinch again
  heavy: 2.5, // damage in one blow (or within 0.12 s: shotgun pellets) that counts as a heavy hit
  burn: 0.6, // seconds between burns when the knight stands in fire (1 damage each)
  corpse: 2.5, // seconds a dead one lies there before it fades
  range: 440, // how far they shoot
  lock: 0.1, // the aim is fixed this long before the shot leaves
  reload: 1.4, // seconds between a gunner's shots (the wind-up comes on top)
  waspReload: 1.4,
  bolt: 430, // bolt speed (pixels per second)
  backOff: 128, // a gunner backs away when he is closer than this (4 tiles)
  flySpeed: 70, // a wasp's patrol speed
  flyFast: 210, // its top speed when angry
  flyRange: 4, // tiles a patrolling wasp strays from its spot
  dive: { every: [4, 7], speed: 640, dmg: 2, stuck: 1 }, // sting dive: seconds between dives, speed, damage, seconds stuck
};
// which picture each kind uses, and what it can do
// S = the plain look (hive bunker rooms), J = the jungle variant in camo cloth (jungle rooms; see jungle-camo.js)
// melee: reach = how far past its body the chop reaches; tall = how far above/below its feet he can be;
// from / to = the part of the slash animation where the blow lands; cool = rest after a chop; lunge = step forward;
// leap = it pounces; close = (knight) walks in when he is this near; leapDmg = damage when a leap lands on him
// tilt = how far down / up it can point its barrel, in degrees; up = how high it can leap, in pixels
const BUGS = {
  warrior: { S: HiveWarrior, J: HiveWarriorJungle, hunt: "huntWarrior", up: 140,
    melee: { reach: 26, tall: 40, from: 0.34, to: 0.56, cool: 0.45, lunge: 170, dmg: 1, leap: true } },
  gunner: { S: HiveGunner, J: HiveGunnerJungle, hunt: "huntGunner", ranged: true, tilt: [-45, 45], charge: "hiveCharge" },
  wasp: { S: HiveWasp, J: HiveWaspJungle, ranged: true, fly: true, tilt: [-80, 45], charge: "hiveCharge", reload: ENEMY.waspReload },
  // the tough one: 6 claw hits, bursts of 4 big cannon bolts, then a pause behind its raised scythe
  knight: { S: HiveKnight, J: HiveKnightJungle, hunt: "huntKnight", ranged: true, tough: true, hp: 6, reload: 1.0, burst: 4, gap: 0.24,
    tilt: [-60, 85], charge: "hiveCannonCharge", up: 145,
    melee: { reach: 46, tall: 60, from: 0.36, to: 0.56, cool: 0.7, lunge: 150, dmg: 3, close: 110, leapDmg: 2 },
    bolt: { size: 2.2, dmg: 3, speed: 560, sound: "hiveCannon", shake: 0.08 } },
};
// a normal hive bolt. size = how big it is drawn; dmg = damage points (health.js)
const BOLT = { size: 1.4, dmg: 1, speed: ENEMY.bolt, sound: "hiveBolt", shake: 0 };
// Which picture a bug uses: the jungle variant in jungle rooms. A bug's own camo: true / false overrides the room.
const bugLook = (kind, theme, camo) => ((camo ?? (theme || "jungle") === "jungle") ? kind.J : kind.S);
const loud = (game, x, y) => clamp(1 - Math.hypot(game.p.x + game.p.w / 2 - x, game.p.y + game.p.h / 2 - y) / 900, 0, 1); // quieter far away

class HiveBug {
  constructor(d, theme, pens) {
    this.home = d;
    this.kind = BUGS[d.kind];
    this.S = bugLook(this.kind, theme, d.camo);
    this.pen = (pens || []).find((q) => d.x >= q.x && d.x < q.x + q.w && d.y >= q.y && d.y < q.y + q.h) || null;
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
    this.hp = d.hp || this.kind.hp || ENEMY.health;
    this.grounded = this.gone = false;
    this.struckBy = null; // the claw swing that last hit it (one swing = one hit)
    // senses
    this.angry = this.sight = this.scream = this.called = false; // scream = wants to; called = the scream has gone out
    this.memory = this.voice = 0;
    this.look = Math.floor(Math.random() * 6); // steps until it looks again (not every bug on the same step)
    this.spot = { x: this.x, y: this.y + this.h }; // where it last saw his feet
    // being hurt
    this.resist = this.stunT = this.tally = this.tallyT = this.hitT = this.burnT = 0;
    // attacks: seconds until the next shot, chop, leap, flanking jump, dive
    this.cool = 0.3;
    this.atkCool = this.leapCool = this.flankCool = 0;
    this.diveCool = 2 + Math.random() * 3;
    this.swung = this.lunged = this.flanking = false;
    this.aimA = 0; // where the barrel points: degrees up from level
    this.left4 = 0; // shots left in this burst
    this.high = false; // the gunner's next bolt goes high
    this.stuckT = 0;
    this.run = null; // the bomber's bombing run (bomber.js)
    this.runCool = 0.8;
    this.lastTurn = this.askT = -9;
    this.askKind = this.led = null;
    this.flank = false;
    this.slot = undefined;
    this.orderT = 0;
    this.chaseT = this.fleeT = this.lastSide = 0; // pursuit: seconds left, how long he has been running away, which side he is on
    this.set(this.S.flying ? "fly" : "idle", 1 + Math.random() * 2);
  }
  // Switch animation. time = how long to stay in it (looping ones; the others end by themselves).
  set(name, time = 0) {
    this.anim = name;
    this.t = 0;
    this.left = time;
  }
  keep(name) {
    this.anim !== name ? this.set(name, 0.3) : (this.left = Math.max(this.left, 0.2));
  }
  get done() {
    return this.t >= this.S.length(this.anim);
  }
  get aimStep() {
    return this.anim === "aim" || this.anim === "shoot" ? Math.round(this.aimA / AIM_STEP) : 0;
  }
  get chasing() {
    return this.chaseT > 0 && this.angry;
  }
  get guarding() {
    return this.anim === "guard" || this.anim === "guardwalk";
  }
  // Can it take a step that way (dir)? No wall, no fire, no doorway, and floor under it, or (drop) a safe way down.
  pathClear(r, dir, drop) {
    const x = dir > 0 ? this.x + this.w + 4 : this.x - 4,
      feet = Math.floor((this.y + this.h + 2) / TILE),
      tx = Math.floor(x / TILE),
      bad = (y) => tileAt(r, tx, y) === 2 || tileAt(r, tx, y) === 4;
    if (solidAt(r, tx, feet - 1) || solidAt(r, tx, feet - 2) || bad(feet - 1)) return false;
    if (r.doors.some((d) => Math.abs((d.x + 0.5) * TILE - x) < TILE * 2)) return false; // stay out of the doorways
    if (solidAt(r, tx, feet)) return true;
    if (!drop) return false;
    for (let y = feet; y < feet + 8 && y < r.h; y++) {
      if (bad(y)) return false;
      if (solidAt(r, tx, y)) return true;
    }
    return false;
  }
  // Pushed sideways a little (by its neighbours, hive-mind.js): never off a ledge.
  shove(r, dx) {
    if (["death", "leap", "pounce"].includes(this.anim)) return;
    const x = dx > 0 ? this.x + this.w + dx : this.x + dx;
    if (!solidAt(r, Math.floor(x / TILE), Math.floor((this.y + this.h + 2) / TILE))) return;
    const vx = this.vx;
    moveBody(this, r, dx, 0);
    this.vx = vx;
  }

  // ===== Senses =====
  // The hive has told it (or a hit has): he is over there.
  wake(spot, told) {
    this.angry = true;
    this.memory = ENEMY.memory;
    if (!this.sight) this.spot = { ...spot };
    if (told) {
      this.scream = false; // no need to scream again
      this.voice = ENEMY.voice;
      this.hitT = 0.12; // its lights blink as the signal arrives
      if (["idle", "walk"].includes(this.anim)) this.set("idle", 0.2);
    }
  }
  sense(r, dt, game) {
    const p = game.p, x = this.x + this.w / 2, y = this.y + (this.h > 50 ? 12 : 8),
      px = p.x + p.w / 2, py = p.y + p.h / 2, q = this.pen,
      away = p.downT > 0 || (q && !(px > q.x * TILE && px < (q.x + q.w) * TILE && py > q.y * TILE && py < (q.y + q.h) * TILE)),
      d = Math.hypot(px - x, py - y);
    if (away || d > (this.chasing ? PURSUIT.lose : ENEMY.lose)) this.sight = false;
    else if (--this.look <= 0) {
      this.look = 6; // looks ten times a second
      this.sight = HiveMind.sees(r, x, y, p);
    }
    this.voice = Math.max(0, this.voice - dt);
    if (this.sight && (this.angry || d < (Math.sign(px - x) === this.face ? this.kind.sight || ENEMY.sight : this.kind.feel || ENEMY.feel))) {
      this.spot = { x: px, y: p.y + p.h };
      this.memory = this.chasing ? PURSUIT.memory : ENEMY.memory;
      if (!this.angry) {
        this.angry = true;
        this.scream = this.voice <= 0;
      }
    } else if (this.angry && (this.memory -= dt) <= 0) this.angry = this.scream = false; // lost him: back to patrolling
  }

  // ===== Being hit =====
  // o.push = how hard the hit shoves it, o.light = a bullet: no screen shake and fewer splashes unless it kills,
  // o.shot = a shot of any kind (the knight's scythe can stop it), o.vx / o.vy = which way the shot was flying
  hit(dmg, dir, game, o = {}) {
    if (this.anim === "death" || this.gone) return;
    const cx = this.x + this.w / 2, cy = this.y + 10;
    if (game.time - this.tallyT > 0.12) (this.tally = 0), (this.tallyT = game.time);
    this.tally += dmg;
    const heavy = this.tally >= ENEMY.heavy;
    // the raised scythe stops small shots from the front (not ones dropping in from above, and not heavy ones)
    if (this.guarding && o.shot && !heavy && o.vx * this.face < 0 && Math.abs(o.vy) < Math.abs(o.vx) * 1.2) {
      const x = cx + this.face * 30;
      for (let k = 0; k < 6; k++)
        game.fx.push({ x, y: this.y + 8 + Math.random() * 36, vx: this.face * (60 + Math.random() * 240), vy: -Math.random() * 220 + 40,
          a: 0, life: 0.15 + Math.random() * 0.2, s: 2, g: 0.6, c: k % 3 ? "#ffe9a0" : "#ffffff" });
      Sfx.play("guardClang", loud(game, cx, cy));
      return;
    }
    this.hp -= dmg;
    const kill = this.hp <= 0,
      flinch = kill || (this.resist <= 0 && (heavy || !this.kind.tough)),
      push = o.push !== undefined ? o.push : dmg >= 3 ? 190 : 300; // (a claw swipe shoves a small bug about 1.5 tiles)
    if (kill) Health.drop(game, this); // sometimes leaves a health pickup (health.js)
    if (kill) this.vx = dir * 260;
    else if (this.kind.tough) this.vx += dir * push * (flinch ? 0.6 : 0.1);
    else this.vx = o.light ? clamp(this.vx + dir * push, -360, 360) : dir * push;
    if (this.S.flying && !o.light && this.anim !== "stuck") this.vy = -80;
    this.hitT = 0.09;
    if (flinch) {
      if (!this.kind.tough) this.face = -dir || this.face; // a small bug spins round to what hit it
      this.resist = this.S.length("hurt") + ENEMY.flinchRest;
      this.left4 = 0;
      this.set(kill ? "death" : "hurt");
    }
    if (kill && this.home.kind === "knight") HiveMind.cut(game.room, this, game); // its command link breaks
    if (!kill) {
      const p = game.p, news = !this.angry;
      this.wake({ x: p.x + p.w / 2, y: p.y + p.h });
      if (news) {
        this.voice = ENEMY.voice;
        HiveMind.scream(game.room, this, game); // hurt: the hive feels it at once
      }
    }
    if (!o.light || kill) game.shake = Math.max(game.shake, kill ? 0.16 : 0.08);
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
  stun(time) {
    if (this.anim === "death" || this.gone) return;
    this.stunT = time;
    this.left4 = 0;
    if (this.anim !== "leap") this.set("stun");
  }
  // Fire and acid: small bugs die in it, the knight burns slowly. A bottomless pit swallows anything.
  hazards(r, dt, game) {
    const cx = this.x + this.w / 2, y = this.y + this.h - 4, v = tileAt(r, Math.floor(cx / TILE), Math.floor(y / TILE));
    if (v === 4) {
      this.gone = true;
      this.left = this.home.respawn || 0;
      return;
    }
    this.burnT = Math.max(0, this.burnT - dt);
    if (v !== 2 || this.anim === "death" || this.burnT > 0) return;
    this.burnT = ENEMY.burn;
    this.hp -= this.kind.tough ? 1 : this.hp;
    this.hitT = 0.12;
    const hive = r.theme === "hive";
    for (let k = 0; k < 26; k++)
      game.fx.push({ x: cx + (Math.random() - 0.5) * this.w, y: y - Math.random() * 20, vx: (Math.random() - 0.5) * 160, vy: -80 - Math.random() * 260,
        a: 0, life: 0.4 + Math.random() * 0.5, s: k % 3 ? 2 : 4, g: 0.4, c: (hive ? ["#c8ff5a", "#5dff7a", "#e8ffd0"] : ["#ffb347", "#ff5c2c", "#ffe9a0"])[k % 3] });
    Sfx.play("bugBurn", loud(game, cx, y));
    if (this.hp <= 0) {
      Health.drop(game, this, Math.sign(game.p.x - cx) * 170); // the pickup pops out toward him, clear of the fire
      this.vx = 0;
      this.set("death");
      if (this.home.kind === "knight") HiveMind.cut(r, this, game);
    }
  }

  // ===== Attacks =====
  // A claw, blade or sting connects with the marine: damage, a shove, sparks, a clang and a shake.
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
  // Work out a jump whose feet land on (tx, ty), rising at least `extra` above the higher end. Null if it is too high,
  // too far, or a wall or ceiling is in the way.
  arc(r, tx, ty, extra = 50, fastest = 460) {
    const g = ENEMY.gravity, cx = this.x + this.w / 2, cy = this.y + this.h, up = Math.max(cy - ty, 0) + extra;
    if (cy - ty > this.kind.up) return null;
    const vy = -Math.sqrt(2 * g * up), T = (-vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (ty - cy)))) / g, vx = (tx - cx) / T;
    if (Math.abs(vx) > fastest) return null;
    for (let t = 0.03; t < T * 0.86; t += 0.03)
      if (rectSolid(r, this.x + vx * t, this.y - 2 + vy * t + (g * t * t) / 2, this.w, this.h)) return null;
    return { vx, vy };
  }
  // Is this a place it can come down on: solid floor under it, open air above, no fire?
  landing(r, x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor((y + 4) / TILE);
    return solidAt(r, tx, ty) && !solidAt(r, tx, ty - 1) && tileAt(r, tx, ty - 1) !== 2;
  }
  // Where a chasing leap should come down: ahead of him, the way he is running. The jump, or null if it can't.
  // wait = seconds until it leaves the ground (asked before the crouch, so it doesn't crouch for a leap that will fall short).
  ahead(r, game, wait = 0) {
    const p = game.p, x = this.spot.x + (this.sight ? clamp(p.vx, -300, 300) * (PURSUIT.lead + wait) : 0);
    if (wait && (!this.landing(r, x, this.spot.y) || !this.arc(r, x, this.spot.y, 80, PURSUIT.leap))) return null;
    for (const to of [x, this.spot.x]) {
      const J = this.landing(r, to, this.spot.y) && this.arc(r, to, this.spot.y, 80, PURSUIT.leap);
      if (J) return J;
    }
    return null;
  }
  // the crouch is over: leap onto him, or (flanking) over him to land behind his back
  launch(r, game) {
    const cx = this.x + this.w / 2, s = this.spot, side = Math.sign(s.x - cx) || this.face,
      to = this.flanking ? s.x + side * 78 : s.x,
      J = (this.chasing && !this.flanking && this.ahead(r, game)) || this.landing(r, to, s.y) && this.arc(r, to, s.y, this.flanking ? 122 : 50);
    if (!J) {
      this.flanking = false;
      this.leapCool = 0.6;
      return this.set("idle", 0.2);
    }
    this.vx = J.vx;
    this.vy = J.vy;
    this.grounded = false;
    this.leapCool = this.kind.tough ? (this.chasing ? PURSUIT.leapCool : 3.2) : 1.6;
    this.flankCool = this.flanking ? 3 : this.flankCool;
    this.swung = this.flanking; // the jump over him doesn't strike
    this.set("leap");
    Sfx.play("bugLeap", loud(game, cx, this.y));
  }
  slash() {
    this.set("slash");
    this.swung = this.lunged = false;
  }
  // Start winding up a shot (or a burst).
  windUp(game) {
    this.set("aim");
    this.left4 = this.kind.burst || 1;
    this.aimA = clamp(this.wanted(game), ...this.kind.tilt);
    Sfx.play(this.kind.charge, loud(game, this.x, this.y));
  }
  // The barrel's end, for the way it points now (world pixels).
  muzzle() {
    const m = this.S.muzzle("shoot", 0, Math.round(this.aimA / AIM_STEP)) || [30, -30]; // first frame: before the recoil
    return [this.x + this.w / 2 + m[0] * this.face, this.y + this.h + m[1]];
  }
  // The angle it would like to fire at, in degrees up from level. On even ground a gunner takes turns: a low bolt at his
  // shins (jump it), then a high one that passes just over his head (it catches a jump; stay down).
  wanted(game) {
    const p = game.p, [x, y] = this.muzzle(), level = Math.abs(p.y + p.h - this.y - this.h) < 44,
      ty = this.home.kind === "gunner" && level ? (this.high ? p.y - 26 : p.y + p.h - 12) : p.y + p.h * 0.45,
      dx = Math.max(6, (p.x + p.w / 2 - x) * this.face);
    return (Math.atan2(y - ty, dx) * 180) / Math.PI;
  }
  track(game, rate) {
    if (!this.sight) return; // it fires where it last had him
    this.aimA = approach(this.aimA, clamp(this.wanted(game), ...this.kind.tilt), rate);
  }
  // Fire one bolt out of the barrel, the way it points.
  shoot(r, game) {
    const [x, y] = this.muzzle(), p = game.p, a0 = (this.aimA * Math.PI) / 180, dx = Math.cos(a0) * this.face, dy = -Math.sin(a0), B = this.kind.bolt || BOLT;
    (r.bolts || (r.bolts = [])).push({ x, y, vx: dx * B.speed, vy: dy * B.speed, life: 2.5, size: B.size, dmg: B.dmg });
    // the shot's kick: a muzzle flash, sparks thrown forward, the sound (quieter far away), and for the knight a shake
    (r.flashes || (r.flashes = [])).push({ x, y, dx, dy, t: 0, life: 0.1 + B.size * 0.03, size: B.size });
    for (let k = 0; k < 5 + B.size * 4; k++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.1, v = 120 + Math.random() * 260 * B.size;
      game.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 0, life: 0.12 + Math.random() * 0.15, s: 2,
        g: 0.2, c: k % 3 ? "#ff5a3c" : "#ffe2d8" });
    }
    Sfx.play(B.sound, loud(game, x, y));
    if (B.shake && Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) < 420) game.shake = Math.max(game.shake, B.shake);
    this.left4--;
    this.high = !this.high;
    this.set("shoot");
  }
  // The aim and shoot animations: the same for every shooter. True while one of them is playing.
  firing(r, dt, game) {
    if (this.anim === "aim") {
      if (this.t < this.S.length("aim") - ENEMY.lock) this.track(game, 300 * dt);
      if (this.done) this.shoot(r, game);
      return true;
    }
    if (this.anim !== "shoot") return false;
    if (this.left4 > 0) {
      this.track(game, 70 * dt); // a burst follows him only slowly
      if (this.t >= this.kind.gap) this.shoot(r, game);
    } else if (this.done) {
      this.cool = this.kind.reload || ENEMY.reload;
      if (this.S.flying) HiveMind.move(r, this, game); // a wasp never shoots twice from the same place
      this.set(this.S.flying ? "fly" : "idle", 0.2);
    }
    return true;
  }

  // ===== Hunting, one function per kind. h = { dx, dy: from it to his feet, gap: space between them, dist } =====
  huntWarrior(r, game, h) {
    const M = this.kind.melee, path = this.pathClear(r, this.face, h.dy > 20);
    if (!this.sight) return Math.abs(h.dx) > 20 && path ? this.keep("run") : this.keep("idle"); // go and look for him
    const free = () => HiveMind.ask(r, this, "melee", game);
    if (h.gap < M.reach && Math.abs(h.dy) < M.tall) return this.atkCool <= 0 && free() ? this.slash() : this.keep("idle");
    if (this.flank && this.flankCool <= 0 && this.grounded && Math.abs(h.dy) < 40 && h.gap > 36 && h.gap < 190) {
      const to = this.spot.x + Math.sign(h.dx) * 78;
      if (this.landing(r, to, this.spot.y) && this.arc(r, to, this.spot.y, 122)) {
        this.flanking = true;
        return this.set("pounce");
      }
      this.flankCool = 0.5;
    }
    // only pounce when he stands on solid ground (not on a ferry or elevator over fire), and it can really get there
    if (this.grounded && this.leapCool <= 0 && this.atkCool <= 0 && !this.flank && this.landing(r, this.spot.x, this.spot.y) &&
      ((h.dy < -40 && Math.abs(h.dx) < 260) || (h.gap > 70 && h.gap < 190 && Math.abs(h.dy) < 80) || (!path && h.gap < 220 && h.dy < 60)) &&
      this.arc(r, this.spot.x, this.spot.y) && free()) return this.set("pounce");
    if (this.chasing && this.grounded && this.leapCool <= 0 && h.gap > 60 && h.gap < 260 && Math.abs(h.dy) < 80 && this.ahead(r, game, 0.2) && free())
      return this.set("pounce"); // a chasing leap, ahead of him
    // two others are at him already: wait just out of reach
    const busy = r.enemies.filter((e) => e !== this && e.pen === this.pen && !e.gone && TURN_OF[e.anim] === "melee").length;
    if (busy >= MIND.melee && h.gap < 110) return this.keep("idle");
    if (h.dy > 40 && path) return this.keep("run"); // he is below: run off the ledge after him
    if (h.gap < 130 && HiveMind.queue(r, this)) return this.keep("idle"); // a mate is right in front: don't climb over it
    if (h.gap > M.reach * 0.5 && path) return this.keep("run");
    this.keep("idle");
  }
  huntGunner(r, game, h) {
    const fwd = () => this.pathClear(r, this.face, h.dy > 20), back = () => this.pathClear(r, -this.face, false);
    if (!this.sight) return Math.abs(h.dx) > 24 && fwd() ? this.keep("run") : this.keep("idle");
    const steep = Math.abs(h.dy) > Math.abs(h.dx) + 40; // more than 45 degrees: it can't point the barrel at him from here
    if (this.chasing && this.cool > 0 && h.gap > 170 && fwd()) return this.keep("run"); // keeps up with him between shots
    if (steep || (h.gap < ENEMY.backOff && this.cool > 0 && !this.chasing)) if (back()) return this.keep("back");
    if (!steep && this.cool <= 0 && h.dist < ENEMY.range && HiveMind.ask(r, this, "shots", game)) return this.windUp(game);
    if (h.dist > ENEMY.range - 40 && fwd()) return this.keep("run");
    this.keep("idle");
  }
  huntKnight(r, game, h) {
    const M = this.kind.melee, path = () => this.pathClear(r, this.face, h.dy > 20), level = Math.abs(h.dy) < M.tall;
    if (!this.sight) return Math.abs(h.dx) > 24 && path() ? this.keep(this.chasing ? "run" : "walk") : this.keep("idle");
    if (this.chasing && this.pursueKnight(r, game, h, path())) return;
    if (h.gap < M.reach && level && this.atkCool <= 0 && HiveMind.ask(r, this, "melee", game)) return this.slash();
    // he is up on a ledge: leap onto it
    if (h.dy < -40 && Math.abs(h.dx) < 240 && this.leapCool <= 0 && this.grounded && this.landing(r, this.spot.x, this.spot.y) &&
      this.arc(r, this.spot.x, this.spot.y) && HiveMind.ask(r, this, "melee", game)) return this.set("pounce");
    if (h.dy > 40 && Math.abs(h.dx) < 150 && path()) return this.keep("guardwalk"); // too steep to shoot down at: step off the ledge
    if (level && h.gap < M.close) return h.gap > M.reach * 0.6 && path() ? this.keep("guardwalk") : this.keep("guard"); // closes in behind its scythe
    if (this.cool <= 0 && h.dist < ENEMY.range && HiveMind.ask(r, this, "shots", game)) return this.windUp(game);
    h.gap > 170 && path() ? this.keep("guardwalk") : this.keep("guard");
  }

  // The knight running him down. True if it has decided what to do; false = nothing here fits, fight as usual.
  pursueKnight(r, game, h, path) {
    const M = this.kind.melee, level = Math.abs(h.dy) < M.tall;
    if (level && h.gap < M.reach + 34 && this.atkCool <= 0 && HiveMind.ask(r, this, "melee", game)) return this.slash(), true;
    if (this.grounded && this.leapCool <= 0 && h.gap > 90 && h.gap < 300 && h.dy < 80 && this.ahead(r, game, 0.27) && HiveMind.ask(r, this, "melee", game))
      return this.set("pounce"), true;
    if (path && (h.gap > M.reach * 0.6 || h.dy > 40)) return this.keep("run"), true;
    return false;
  }

  // ===== One step =====
  update(r, dt, game) {
    if (this.gone) {
      this.left -= dt;
      if (this.home.respawn && this.left <= 0) this.reset();
      return;
    }
    const p = game.p, dead = this.anim === "death", haste = this.led ? MIND.haste : 1;
    // a chase quickens its turns and crouches, and a small bug's running legs (its speed goes with them, see walk())
    const rush = !this.chasing ? 1 : this.anim === "turn" ? 1.8 : this.anim === "pounce" ? 1.5 : this.anim === "run" && !this.kind.tough ? PURSUIT.pace : 1;
    this.t += dt * rush;
    this.left -= dt;
    this.chaseT = Math.max(0, this.chaseT - dt);
    this.resist = Math.max(0, this.resist - dt);
    this.hitT = Math.max(0, this.hitT - dt);
    this.stunT = Math.max(0, this.stunT - dt);
    for (const k of ["cool", "atkCool", "leapCool", "flankCool", "diveCool"]) this[k] = Math.max(0, this[k] - dt * haste);
    if (!dead) this.sense(r, dt, game);

    // Struck by the claws, or caught by the ground slam's shockwave?
    const hb = Marine.hitbox(p), side = Math.sign(this.x + this.w / 2 - p.x - p.w / 2);
    if (hb && this.struckBy !== p.atk && hb.x < this.x + this.w && hb.x + hb.w > this.x && hb.y < this.y + this.h && hb.y + hb.h > this.y) {
      this.struckBy = p.atk;
      this.hit(p.atk.dir === "x" ? 3 : 1, side || p.face, game);
    } else if (game.slammed && this.grounded && (!this.S.flying || this.anim === "stuck") &&
      Math.abs(this.x + this.w / 2 - p.x - p.w / 2) < 110 && Math.abs(p.y + p.h - this.y - this.h) < 110) this.hit(3, side || 1, game);

    if (this.anim === "death" && this.t > this.S.length("death") + ENEMY.corpse + 0.8) {
      this.gone = true;
      this.left = this.home.respawn || 0;
      return;
    }
    this[this.kind.move || (this.S.flying ? "fly" : "walk")](r, dt, game);
    if (!this.gone) this.hazards(r, dt, game);
  }
  // Ground bugs: finish what they are doing, else decide what to do next, then move.
  walk(r, dt, game) {
    const p = game.p, M = this.kind.melee, S = this.S,
      cx = this.x + this.w / 2, dx = this.spot.x - cx, ahead = Math.sign(dx) === this.face;
    if (this.anim === "slash") {
      const k = this.t / S.length("slash");
      if (k >= M.from && !this.lunged) {
        this.lunged = true;
        this.vx = this.face * (this.chasing && this.kind.tough ? PURSUIT.lunge : M.lunge); // steps into the blow
        Sfx.play("bugSwipe", loud(game, cx, this.y));
        (r.swipes || (r.swipes = [])).push({ e: this, t: 0, life: 0.16, big: M.dmg > 1 });
      }
      if (k >= M.from && k <= M.to && !this.swung) {
        const bw = this.w / 2 + M.reach + 8, bx = this.face > 0 ? cx : cx - bw;
        if (p.x < bx + bw && p.x + p.w > bx && p.y < this.y + this.h && p.y + p.h > this.y - 8) {
          this.swung = true;
          this.strike(game, M.dmg, this.face);
        }
      }
    }
    if (this.anim === "leap" && !this.swung &&
      p.x < this.x + this.w + 6 && p.x + p.w > this.x - 6 && p.y < this.y + this.h + 6 && p.y + p.h > this.y - 6) {
      this.swung = true; // claws out: hits him on contact
      this.strike(game, M.leapDmg || M.dmg, Math.sign(this.vx) || this.face);
    }

    if (this.anim === "death") {
      // lies where it fell
    } else if (this.anim === "leap") {
      if (this.grounded && this.t > 0.08) {
        // lands: a thump; it chops at once if he is right there
        this.vx *= 0.25;
        game.shake = Math.max(game.shake, this.kind.tough ? 0.14 : 0.05);
        const over = this.flanking;
        this.flanking = false;
        if (over || !ahead) this.set("turn");
        else if (Math.abs(dx) - (this.w + p.w) / 2 < M.reach && this.sight && this.stunT <= 0) this.slash();
        else this.set("idle", 0.2);
      }
    } else if (this.anim === "hurt") {
      if (this.done) this.set("idle", 0.05);
    } else if (this.stunT > 0) {
      if (this.anim !== "stun") this.set("stun");
    } else if (this.anim === "stun") this.set("idle", 0.1);
    else if (this.anim === "pounce") {
      if (this.done) this.launch(r, game);
    } else if (this.anim === "slash") {
      if (this.done) {
        this.atkCool = M.cool;
        this.set("idle", 0.15);
      }
    } else if (this.firing(r, dt, game)) {
      // busy
    } else if (this.anim === "turn") {
      if (this.done) {
        this.face = -this.face;
        this.angry ? this.set("idle", 0.05) : this.set("walk", 3);
      }
    } else if (this.anim === "alert") {
      if (this.t > 0.35 && !this.called) {
        this.called = true;
        HiveMind.scream(r, this, game); // the scream goes out and wakes the others
      }
      if (this.done) this.set("idle", 0.1);
    } else if (!this.grounded && this.vy > 80) {
      if (this.anim !== "fall") this.set("fall");
    } else if (this.anim === "fall") this.set("idle", 0.1);
    else if (this.angry) {
      if (!ahead && Math.abs(dx) > 16) this.set("turn");
      else if (this.scream) {
        this.scream = this.called = false;
        this.voice = ENEMY.voice;
        this.set("alert");
      } else {
        const h = { dx, dy: this.spot.y - this.y - this.h };
        h.gap = Math.abs(dx) - (this.w + p.w) / 2;
        h.dist = Math.hypot(dx, h.dy);
        this[this.kind.hunt](r, game, h);
      }
    } else if (!["idle", "walk"].includes(this.anim)) this.set("idle", 1);
    else if (this.home.post && this.anim === "idle") this.left = 1; // a sentry stays put
    else if (this.anim === "walk" && !this.pathClear(r, this.face)) this.set("turn");
    else if (this.left <= 0)
      this.anim === "walk" ? this.set("idle", 2 + Math.random() * 2) : this.set(this.pathClear(r, this.face) ? "walk" : "turn", 3 + Math.random() * 4);

    // speed: feet that step carry it along; otherwise it slides to a stop
    const A = this.anim, speed = A === "walk" || A === "guardwalk" ? S.walkSpeed : A === "run" ? S.runSpeed * (this.chasing && !this.kind.tough ? PURSUIT.pace : 1) : A === "back" ? -S.backSpeed : 0;
    if (speed) this.vx = this.face * speed;
    else if (A !== "leap") this.vx *= Math.pow(A === "slash" ? 0.02 : A === "hurt" ? 0.01 : 0.002, dt);
    // ledge guard: a lunge, a recoil or a slide never carries it off a ledge (stepping and leaping check their own path;
    // being knocked back by the marine can still send it over)
    if (this.grounded && Math.abs(this.vx) > 1 && !speed && !["leap", "hurt", "death"].includes(A)) {
      const fx = this.vx > 0 ? this.x + this.w + 2 : this.x - 2;
      if (!solidAt(r, Math.floor(fx / TILE), Math.floor((this.y + this.h + 2) / TILE))) this.vx = 0;
    }
    this.vy = Math.min(this.vy + ENEMY.gravity * dt, ENEMY.maxFall);
    this.grounded = false;
    moveBody(this, r, this.vx * dt, this.vy * dt);
  }
  // The wasp's own movement: no gravity until it dies or is stunned.
  fly(r, dt, game) {
    const p = game.p, cx = this.x + this.w / 2, cy = this.y + this.h / 2, dx = this.spot.x - cx, D = ENEMY.dive,
      hx = (this.home.x + 0.5) * TILE, hy = (this.home.y + 1) * TILE - this.h / 2, bob = Math.sin(game.time * 2.2 + this.home.x) * 10;
    const sink = (pull, top) => {
      this.vx *= Math.pow(0.05, dt);
      this.vy = Math.min(this.vy + pull * dt, top);
      this.grounded = false;
      moveBody(this, r, this.vx * dt, this.vy * dt);
    };
    if (this.anim === "death") return sink(ENEMY.gravity, ENEMY.maxFall);
    if (this.anim === "dive") {
      const vx = this.vx;
      this.grounded = false;
      moveBody(this, r, this.vx * dt, this.vy * dt);
      if (p.x < this.x + this.w + 4 && p.x + p.w > this.x - 4 && p.y < this.y + this.h + 8 && p.y + p.h > this.y) {
        this.strike(game, D.dmg, Math.sign(vx) || this.face);
        this.vx = -Math.sign(vx) * 130; // bounces off him, back into the air
        this.vy = -280;
        this.set("fly", 0.5);
      } else if (this.grounded) {
        this.stuckT = D.stuck;
        this.vx = this.vy = 0;
        this.set("stuck");
        game.shake = Math.max(game.shake, 0.06);
        Sfx.play("stingStuck", loud(game, cx, cy));
        for (let k = 0; k < 12; k++)
          game.fx.push({ x: cx, y: this.y + this.h - 2, vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 200, a: 0, life: 0.3 + Math.random() * 0.3, s: k % 3 ? 2 : 4, g: 1, c: ["#6b5a48", "#4a4440", "#8a7a62"][k % 3] });
      } else if ((vx && !this.vx) || this.t > 0.9) this.set("fly", 0.5);
      return;
    }
    if (this.anim === "hurt" && this.done) this.set(this.stuckT > 0 ? "stuck" : "fly", 0.5);
    if (this.stuckT > 0) {
      this.stuckT -= dt;
      this.grounded = true;
      if (this.stuckT <= 0) {
        this.vy = -160; // pulls free
        this.set("fly", 0.5);
      }
      return;
    }
    if (this.anim !== "hurt" && this.stunT > 0) {
      if (this.anim !== "stun") this.set("stun");
      return sink(260, 90);
    }
    if (this.anim === "stun") this.set("fly", 0.2);
    let tx = cx, ty = cy, k = 2.5, top = ENEMY.flyFast;
    if (this.angry && this.sight) {
      [tx, ty] = HiveMind.slot(r, this, game);
      if (this.chasing) (tx += clamp(p.vx, -300, 300) * 0.6), (top = PURSUIT.fly); // gets in front of him
    }
    else if (this.angry) (tx = this.spot.x), (ty = this.spot.y - 110); // look for him where he was
    else {
      // patrol: drift along, turn at the end of the beat or at a wall
      const wall = rectSolid(r, this.x + this.face * 12, this.y, this.w, this.h);
      if (this.anim === "fly" && (wall || (cx - hx) * this.face > ENEMY.flyRange * TILE)) this.set("turn");
      tx = cx + this.face * ENEMY.flySpeed;
      ty = hy;
      k = 1;
      top = 110;
    }
    ty += bob;
    if (this.anim === "turn") {
      if (this.done) {
        this.face = -this.face;
        this.set("fly", 0.3);
      }
    } else if (this.anim === "alert") {
      if (this.t > 0.35 && !this.called) {
        this.called = true;
        HiveMind.scream(r, this, game);
      }
      if (this.done) this.set("fly", 0.1);
    } else if (this.anim === "rear") {
      ty = cy - 14; // rises a little as it winds up
      tx = cx;
      if (this.done) {
        // the dive: straight at where his feet are now
        const ex = p.x + p.w / 2 - cx, ey = p.y + p.h - cy, d = Math.hypot(ex, ey) || 1;
        this.vx = (ex / d) * D.speed;
        this.vy = (Math.max(ey, 20) / d) * D.speed;
        if (ex) this.face = Math.sign(ex);
        this.diveCool = D.every[0] + Math.random() * (D.every[1] - D.every[0]);
        this.set("dive");
        Sfx.play("bugLeap", loud(game, cx, cy));
        return;
      }
    } else if (this.firing(r, dt, game)) {
      tx = cx; // holds still while it shoots, so the warning is easy to read
      ty = cy + bob * 0.3;
    } else if (this.anim === "fly" && this.angry) {
      if (Math.sign(dx) !== this.face && Math.abs(dx) > 20) this.set("turn");
      else if (this.scream) {
        this.scream = this.called = false;
        this.voice = ENEMY.voice;
        this.set("alert");
      } else if (this.sight) {
        const drop = this.spot.y - cy, floor = solidAt(r, Math.floor(this.spot.x / TILE), Math.floor((this.spot.y + 4) / TILE));
        if (this.diveCool <= 0 && floor && drop > 70 && drop < 260 && Math.abs(dx) < 230 && HiveMind.ask(r, this, "melee", game)) {
          this.set("rear");
          Sfx.play("stingRear", loud(game, cx, cy));
        } else if (this.cool <= 0 && Math.hypot(dx, drop) < ENEMY.range && HiveMind.ask(r, this, "shots", game)) this.windUp(game);
      }
    }
    const want = (a, b, m) => clamp((a - b) * k, -m, m);
    this.vx += (want(tx, cx, top) - this.vx) * Math.min(1, dt * 4);
    this.vy += (want(ty, cy, Math.min(top, 170)) - this.vy) * Math.min(1, dt * 4);
    moveBody(this, r, this.vx * dt, this.vy * dt);
  }

  // ===== Drawing =====
  draw(c, time) {
    if (this.gone) return;
    const over = this.t - this.S.length("death") - ENEMY.corpse,
      alpha = this.anim === "death" ? clamp(1 - over / 0.8, 0, 1) : 1,
      x = this.x + this.w / 2, y = this.y + this.h, look = [this.face, this.anim, this.t, time];
    this.S.draw(c, x, y, ...look, alpha, this.aimStep);
    if (this.hitT > 0 && this.anim !== "hurt" && this.anim !== "death") {
      // hit without flinching (or woken by the hive): a quick bright blink
      c.save();
      c.globalCompositeOperation = "lighter";
      this.S.draw(c, x, y, ...look, 0.7, this.aimStep);
      c.restore();
    }
    if (this.anim === "aim") Enemies.drawCharge(c, ...this.muzzle(), this.t / this.S.length("aim"), (this.kind.bolt || BOLT).size, time, "255,60,40", "#ff3b2e");
    if (this.anim === "rear") Enemies.drawCharge(c, x + this.face * 6, y + 2, this.t / this.S.length("rear"), 1.2, time, "255,206,40", "#ffd23c");
  }
}

const Enemies = {
  // Build a room's creatures from its levels.js entry (called by room-builder.js).
  make: (d) => (d.enemies || []).map((e) => (BUGS[e.kind].make ? BUGS[e.kind].make(e, d.theme, d.pens) : new HiveBug(e, d.theme, d.pens))),
  reset(r) {
    for (const e of r.enemies) e.reset();
    r.bolts = [];
    r.flashes = [];
    r.swipes = [];
    r.pulses = [];
    Goo.reset(r);
    Health.resetRoom(r);
  },
  update(r, dt, game) {
    HiveMind.update(r, dt, game); // signals, attack turns, spacing (hive-mind.js)
    for (const e of r.enemies) e.update(r, dt, game);
    Goo.update(r, dt, game); // the bomber's goo bombs (bomber.js)
    // bolts: fly straight, burst on walls and on the marine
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
  // Winding up: a stepped glow growing at (x, y) with sparks drawn into it, and a white blink as the aim locks.
  // k = 0 to 1, size = the bolt's size
  drawCharge(c, x, y, k, size, time, rgb, col) {
    const R = (6 + 16 * k) * Math.sqrt(size);
    x = ev(x);
    y = ev(y);
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const [q, a] of [[1, 0.16], [0.7, 0.22], [0.42, 0.4]]) {
      // two crossed blocks look round enough at this size
      const w = ev(R * q), h = ev(R * q * 0.6);
      c.fillStyle = `rgba(${rgb},${a * (0.4 + 0.6 * k)})`;
      c.fillRect(x - w, y - h, w * 2, h * 2);
      c.fillRect(x - h, y - w, h * 2, w * 2);
    }
    c.fillStyle = col;
    for (let i = 0; i < 6; i++) {
      const u = (time * 3 + i / 6) % 1, a = i * 1.05 + time * 2, d = (1 - u) * R * 1.8;
      c.fillRect(ev(x + Math.cos(a) * d), ev(y + Math.sin(a) * d), 2, 2);
    }
    const w = ev(2 + 4 * k * size);
    c.fillStyle = k > 0.72 ? "#ffffff" : "#ffd6c8";
    c.fillRect(x - w / 2, y - w / 2, w, w);
    c.restore();
  },
  // What a live bug is doing (Dev test and the debug overlay): its hit points and state, * when a knight leads it, ! in a pursuit.
  label(c, e) {
    const s = `${Math.ceil(e.hp)} ${e.anim.toUpperCase()}${e.led ? "*" : ""}${e.chasing ? "!" : ""}`,
      col = e.anim === "death" ? "#5c6864" : TURN_OF[e.anim] ? "#ff5c5c" : e.angry ? (e.sight ? "#ffd23c" : "#ff9a3c") : "#7cf0b0",
      x = Math.round(e.x + e.w / 2), y = Math.round(e.y - (e.h > 50 ? 30 : 34));
    c.font = `8px ${FONT}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#04100a";
    c.fillText(s, x + 1, y + 1);
    c.fillStyle = col;
    c.fillText(s, x, y);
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
    HiveMind.draw(c, r);
    Goo.drawBombs(c, r, time);
    for (const e of r.enemies) {
      e.draw(c, time);
      if (boxes && !e.gone) {
        c.strokeStyle = "#ffb347";
        c.lineWidth = 1;
        c.strokeRect(Math.round(e.x) + 0.5, Math.round(e.y) + 0.5, e.w - 1, e.h - 1);
        this.label(c, e);
      }
    }
    Goo.drawBooms(c);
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
      list = Object.values(BUGS).filter((k) => !k.boss).flatMap((k) => Object.keys(k.S.ANIMS).map((n) => [bugLook(k, theme, s.camo), n])),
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
