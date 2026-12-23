/*
 * kinetic-guns.js — the marine's two bullet weapons: the double-barrel shotgun and the belt-fed machine gun.
 *
 *   Shotgun       a double barrel: two quick blasts (top barrel, then bottom, GUNS.shotgun.gap apart), then a
 *                 slower reload: the barrels break open on the hinge, both spent red shells flip out, two fresh
 *                 ones go in and it snaps shut. Each blast is GUNS.shotgun.pellets pellets in a wide cone:
 *                 devastating up close, weaker with distance. Fire one barrel and wait GUNS.shotgun.topUp seconds
 *                 and it reloads that one barrel by itself. Holding fire fires both, reloads, and keeps going.
 *   Machine gun   hold fire for a stream of bullets (about 800 a minute, like an M240). The longer the burst, the
 *                 wider the cone (bloom); bullets also lose damage with distance, so it lays down a lot of fire
 *                 but is weak and scattered far away. Every 3rd round is a tracer. Each shot throws out a brass
 *                 case and a belt link, and the barrel glows when it runs hot.
 *
 * Bullets that hit terrain leave a bullet hole (Decals.hole) and kick up a little ground; on a bug they hit with
 * a light push, so a stream of rounds doesn't knock it across the room. Spent shells, brass and links fly out and
 * lie on the ground for a while (js/world/casings.js).
 *
 * Where to change things: GUNS below (rates, damage, range, spread, pellets, ejection); drawRound() and
 * drawFlash() for the look; SOUNDS.shotgun / breakOpen / shellIn / breakShut / mg / bulletHit / tink / linkTink / shellDrop
 * in js/audio/sfx.js for the sound.
 */

const GUNS = {
  shotgun: {
    gap: 0.22, // seconds between the two barrels
    reload: [0.12, 0.2, 0.42, 0.68, 0.8, 0.95], // break open, shells out, first shell in, second in, start shut, shut
    topUp: 1.0, // one barrel fired and no shot for this long: reload that barrel
    pellets: 9,
    spread: 12, // half-width of the cone, degrees
    speed: 1050, // pellet speed, pixels per second (each pellet varies by +-15%)
    range: 620, // pixels before a pellet is spent (about 19 tiles)
    damage: 0.6, // per pellet up close (a point-blank blast does about 5: a hive warrior has 2 HP, the knight 6)
    near: 220, // full damage out to here (about 7 tiles)...
    farMul: 0.25, // ...falling to this fraction at full range
    push: 70, // how hard each pellet shoves a bug
    kick: 14, // camera kick
  },
  mg: {
    rate: 0.075, // seconds per shot (800 rounds a minute)
    speed: 1500,
    range: 900,
    damage: 0.7, // per round up close
    near: 140, // full damage out to here...
    far: 620, // ...falling to farMul by here
    farMul: 0.25,
    spread: 1.2, // cone half-width with the first round, degrees
    bloom: 0.55, // added per round in a burst...
    bloomMax: 6, // ...up to this
    settle: 14, // degrees per second the cone tightens back when not firing
    tracer: 3, // every 3rd round is a tracer
    push: 22,
    kick: 0.7, // a small camera nudge per round, and no screen shake
    heat: 0.016, // barrel heat per round: it starts to glow after about 3 s of constant fire, red hot by about 9 s
    cool: 0.1, // heat lost per second (a red-hot barrel takes about 10 s to go dark)
  },
};

const Guns = (() => {
  let rounds = [],
    flashes = [];
  const rnd = (a, b) => a + Math.random() * (b - a);

  // one shotgun blast or machine gun round
  function fire(game, kind) {
    const p = game.p,
      G = GUNS[kind];
    p.aimA = p.aimT || 0; // the arm snaps to the shot, like the rifle
    const m = Marine.muzzle(p, p.aimA),
      base = Math.atan2(m.dy, m.dx),
      r = game.room;
    if (kind === "shotgun") {
      for (let i = 0; i < G.pellets; i++) {
        // spread evenly across the cone, then jittered, so the pattern is wide but never has big holes
        const an = base + ((i / (G.pellets - 1) - 0.5) * 2 * G.spread + rnd(-3, 3)) * (Math.PI / 180),
          sp = G.speed * rnd(0.85, 1.15);
        rounds.push({ kind, x: m.x, y: m.y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, dist: 0, a: 0 });
      }
      p.gunKick = 1;
      p.kick = { x: -m.dx * G.kick, y: -m.dy * G.kick, shake: 0.12 };
      flashes.push({ x: m.x, y: m.y, ang: base, r: 16, a: 0, life: 0.08 });
      smoke(game, m, 6);
      Sfx.play("shotgun");
    } else {
      const g = p.mgState,
        an = base + rnd(-1, 1) * (G.spread + g.bloom) * (Math.PI / 180);
      g.bloom = Math.min(G.bloomMax, g.bloom + G.bloom);
      g.n++;
      rounds.push({
        kind,
        x: m.x,
        y: m.y,
        vx: Math.cos(an) * G.speed,
        vy: Math.sin(an) * G.speed,
        dist: 0,
        a: 0,
        tracer: g.n % G.tracer === 0,
      });
      p.gunKick = Math.max(p.gunKick || 0, 0.4);
      p.kick = { x: -m.dx * G.kick, y: -m.dy * G.kick, shake: 0 };
      p.heat = Math.min(1, (p.heat || 0) + G.heat);
      flashes.push({ x: m.x, y: m.y, ang: base, r: 9 + Math.random() * 4, a: 0, life: 0.04 });
      if (g.n % 3 === 0) smoke(game, m, 1);
      // the empty case flips up and back out of the gun; its belt link drops out underneath
      eject(game, "brass", rnd(140, 240), rnd(90, 180));
      eject(game, "link", rnd(-60, 10), rnd(-10, 40), true);
      Sfx.play("mg");
    }
    // barrel already inside a wall: the rounds burst on the spot
    for (const q of rounds)
      if (q.a === 0 && rockAt(r, Math.floor(q.x / TILE), Math.floor(q.y / TILE))) impact(game, q, ...facing(q));
  }
  // throw a spent case out of the gun's port. up = speed out of the top of the gun, back = speed toward the stock;
  // under = drop it from the bottom instead (belt links)
  function eject(game, kind, up, back, under) {
    const p = game.p,
      d = p.aimA || 0,
      a = Marine.port(p, d),
      b = Marine.muzzle(p, d, [0, -1]), // a point straight "up" from the port, through the gun
      o = Marine.muzzle(p, d, [0, 0]),
      ux = b.x - o.x,
      uy = b.y - o.y,
      x = under ? a.x - ux * 12 : a.x,
      y = under ? a.y - uy * 12 : a.y,
      s = under ? -1 : 1;
    Casings.eject(
      kind,
      x,
      y,
      ux * up * s - a.dx * back + (p.vx || 0) * 0.4 + rnd(-20, 20),
      uy * up * s - a.dy * back + (p.vy || 0) * 0.3
    );
  }
  function smoke(game, m, n) {
    for (let k = 0; k < n; k++)
      game.fx.push({
        x: m.x + m.dx * rnd(0, 10),
        y: m.y + m.dy * rnd(0, 10),
        vx: m.dx * rnd(20, 70) + rnd(-15, 15),
        vy: m.dy * rnd(20, 70) - rnd(20, 45),
        a: 0,
        life: rnd(0.35, 0.7),
        s: Math.random() < 0.5 ? 6 : 4,
        c: "rgba(150,150,140,.3)",
      });
  }
  const facing = (q) => (Math.abs(q.vx) > Math.abs(q.vy) ? [-Math.sign(q.vx), 0] : [0, -Math.sign(q.vy)]);

  // damage falls off with the distance the round has flown
  function damage(q) {
    const G = GUNS[q.kind],
      far = q.kind === "shotgun" ? G.range : G.far,
      k = clamp((q.dist - G.near) / (far - G.near), 0, 1);
    return G.damage * (1 - k * (1 - G.farMul));
  }
  // a round stops: on terrain (nx, ny = the face it hit) a hole, a puff of ground and a few sparks; on a bug
  // (nx undefined) sparks only
  function impact(game, q, nx, ny) {
    q.a = 1e9;
    for (let k = 0; k < (q.kind === "shotgun" ? 2 : 3); k++)
      game.fx.push({
        x: q.x,
        y: q.y,
        vx: (nx || -Math.sign(q.vx)) * rnd(60, 220) + rnd(-80, 80),
        vy: (ny || 0) * rnd(60, 220) + rnd(-140, 40),
        a: 0,
        life: rnd(0.08, 0.2),
        s: 2,
        g: 1,
        c: Math.random() < 0.5 ? "#fff1b8" : "#ffb347",
      });
    if (nx !== undefined) {
      Decals.hole(game.room, q.x, q.y, nx, ny);
      Rifle.kick(game, q.x, q.y, nx, ny, false, q.kind === "shotgun" ? 0.3 : 0.35);
      Sfx.play("bulletHit");
    }
  }

  // ===== One game step =====
  function update(game, dt, weapon, ready) {
    const p = game.p,
      r = game.room,
      free = ready && !p.atk && !p.slam && !(p.recT > 0);
    p.gcool = (p.gcool || 0) - dt;
    p.heat = Math.max(0, (p.heat || 0) - dt * GUNS.mg.cool);
    // a hot barrel smokes: faint wisps rising off the shroud, more the hotter it is
    if (weapon === "mg" && p.heat > 0.45 && Math.random() < (p.heat - 0.4) * dt * 14) {
      const m = Marine.muzzle(p, p.aimA || 0, [44, -18]); // the top of the shroud
      game.fx.push({
        x: m.x + rnd(-8, 8),
        y: m.y,
        vx: rnd(-10, 10),
        vy: rnd(-40, -20),
        a: 0,
        life: rnd(0.6, 1.1),
        s: 4,
        c: "rgba(170,170,160,.22)",
      });
    }
    const g = p.mgState || (p.mgState = { bloom: 0, n: 0 });
    // the double barrel: two loaded barrels, fire top then bottom, then break open and reload
    const sg = p.sg || (p.sg = { loaded: 2, barrel: 0, reloadT: null, idle: 0, spent: 0, show: 0 });
    sg.idle += dt;
    if (sg.reloadT !== null && weapon === "shotgun") {
      // (switching away pauses the reload; it carries on when the shotgun comes back out)
      const [open, out, in1, in2, shut0, shut] = GUNS.shotgun.reload,
        was = sg.reloadT;
      sg.reloadT += dt;
      const t = sg.reloadT,
        past = (k) => was < k && t >= k;
      p.breakK = t < open ? t / open : t < shut0 ? 1 : t < shut ? 1 - (t - shut0) / (shut - shut0) : 0;
      if (past(0.0001)) Sfx.play("breakOpen");
      if (past(out)) {
        // the spent shells flip out of the breech, up and back
        for (let k = 0; k < sg.spent; k++) eject(game, "shell", rnd(180, 280), rnd(70, 160));
        sg.show = 2 - sg.spent; // a barrel that wasn't fired keeps its shell
      }
      if (past(in1)) {
        sg.show = Math.min(2, sg.show + 1);
        Sfx.play("shellIn");
      }
      if (past(in2) && sg.spent > 1) {
        sg.show = 2;
        Sfx.play("shellIn");
      }
      if (past(shut0)) Sfx.play("breakShut");
      if (t >= shut) {
        sg.reloadT = null;
        sg.loaded = 2;
        sg.barrel = 0;
        sg.spent = 0;
        p.breakK = 0;
      }
    }
    const startReload = () => {
      sg.spent = 2 - sg.loaded;
      sg.reloadT = 0;
      sg.show = 2; // the breech opens on two shells: the spent ones still in it
    };
    if (weapon === "shotgun" && sg.reloadT === null) {
      if (free && p.gcool <= 0 && sg.loaded > 0 && (Input.hit("fire") || Input.held("fire"))) {
        fire(game, "shotgun");
        sg.loaded--;
        sg.barrel = 1; // the next shot comes from the bottom barrel
        sg.idle = 0;
        p.gcool = GUNS.shotgun.gap;
      } else if (free && sg.loaded === 0 && p.gcool <= 0) startReload(); // both fired: reload
      else if (free && sg.loaded === 1 && sg.idle > GUNS.shotgun.topUp) startReload(); // one fired, then a pause
    }
    if (weapon === "mg" && free && Input.held("fire")) {
      if (p.gcool <= 0) {
        fire(game, "mg");
        p.gcool += GUNS.mg.rate; // keep a steady beat even when a frame runs late
        if (p.gcool < 0) p.gcool = GUNS.mg.rate;
      }
    } else {
      g.bloom = Math.max(0, g.bloom - GUNS.mg.settle * dt);
      if (g.bloom === 0) g.n = 0;
    }

    // move the rounds in short steps, so fast ones can't skip through a thin bug or a corner
    for (const q of rounds) {
      q.a += dt;
      const G = GUNS[q.kind],
        steps = Math.ceil((Math.hypot(q.vx, q.vy) * dt) / 10);
      for (let i = 0; i < steps && q.a < 1e8; i++) {
        const ox = q.x,
          oy = q.y,
          sx = (q.vx * dt) / steps,
          sy = (q.vy * dt) / steps;
        q.x += sx;
        q.y += sy;
        q.dist += Math.hypot(sx, sy);
        if (q.dist > G.range) {
          q.a = 1e9; // spent
          break;
        }
        const tx = Math.floor(q.x / TILE),
          ty = Math.floor(q.y / TILE);
        if (!inRoom(r, tx, ty)) {
          q.a = 1e9; // flew out through the open sky
          break;
        }
        if (rockAt(r, tx, ty)) {
          const px = Math.floor(ox / TILE),
            py = Math.floor(oy / TILE);
          let nx = 0,
            ny = 0;
          if (px !== tx && (py === ty || !rockAt(r, px, ty))) nx = px < tx ? -1 : 1;
          else if (py !== ty) ny = py < ty ? -1 : 1;
          else [nx, ny] = facing(q);
          if (nx) q.x = nx < 0 ? tx * TILE : (tx + 1) * TILE;
          if (ny) q.y = ny < 0 ? ty * TILE : (ty + 1) * TILE;
          impact(game, q, nx, ny);
          break;
        }
        for (const e of r.enemies) {
          if (e.gone || e.anim === "death") continue;
          if (q.x > e.x && q.x < e.x + e.w && q.y > e.y - RIFLE.reach && q.y < e.y + e.h) {
            e.hit(damage(q), Math.sign(q.vx) || p.face, game, { push: G.push, light: true, shot: true, vx: q.vx, vy: q.vy });
            impact(game, q);
            break;
          }
        }
      }
    }
    rounds = rounds.filter((q) => q.a < 1e8);
    for (const f of flashes) f.a += dt;
    flashes = flashes.filter((f) => f.a < f.life);
  }

  // ===== Drawing (2-pixel blocks, like everything else) =====
  const ev = (v) => Math.round(v / 2) * 2;
  // A round: a bright 4-pixel head with a streak behind it, and a soft glow around the head so it stands out against
  // the jungle. Pellets: short and white-gold. Bullets: longer and gold. Tracers: long, orange-red, with a bigger glow.
  function drawRound(c, q) {
    const sp = Math.hypot(q.vx, q.vy),
      dx = q.vx / sp,
      dy = q.vy / sp,
      G = GUNS[q.kind],
      fade = clamp((G.range - q.dist) / 60, 0, 1),
      len = q.kind === "shotgun" ? 12 : q.tracer ? 34 : 18,
      hx = ev(q.x),
      hy = ev(q.y);
    // the glow: stepped, roughly round blocks that overlap brightest in the middle (pixel style, no blur)
    const gr = q.tracer ? 10 : q.kind === "shotgun" ? 7 : 8,
      gc = q.tracer ? "#ff5a1e" : "#ffb347";
    c.fillStyle = gc;
    c.globalAlpha = 0.07 * fade;
    for (const [w, h] of [
      [4, 2],
      [2, 4],
      [3, 3],
    ])
      c.fillRect(hx - ev((gr * w) / 2), hy - ev((gr * h) / 2), ev(gr * w), ev(gr * h));
    c.globalAlpha = 0.18 * fade;
    c.fillRect(hx - ev(gr * 0.6), hy - ev(gr * 0.6), ev(gr * 1.2), ev(gr * 1.2));
    // the streak: 4 pixels wide near the head, thinning to 2 at the tail
    for (let s = len; s >= 0; s -= 2) {
      const k = s / len,
        w = k < 0.5 ? 4 : 2;
      c.globalAlpha = fade * (1 - k * 0.85);
      c.fillStyle = q.tracer ? (k < 0.2 ? "#fff0c8" : k < 0.55 ? "#ff8a3a" : "#d2381c") : k < 0.25 ? "#fffbe8" : k < 0.6 ? "#ffd27a" : "#e0902a";
      c.fillRect(ev(q.x - dx * s) - w / 2, ev(q.y - dy * s) - w / 2, w, w);
    }
    c.globalAlpha = fade;
    c.fillStyle = "#ffffff";
    c.fillRect(hx - 2, hy - 2, 4, 4); // white-hot head
  }
  // the muzzle flash: a bright core and a few jagged spikes pointing down the barrel
  function drawFlash(c, f) {
    const k = 1 - f.a / f.life,
      ca = Math.cos(f.ang),
      sa = Math.sin(f.ang);
    c.globalAlpha = k;
    c.fillStyle = "#ffb347";
    for (let s = 0; s < f.r * 1.6; s += 2) {
      const w = Math.max(2, ev((f.r * 0.7 * (1 - s / (f.r * 1.6))) / 2) * 2);
      c.fillRect(ev(f.x + ca * s) - w / 2, ev(f.y + sa * s) - w / 2, w, w);
    }
    for (const spread of [-0.8, 0.8]) {
      // side spikes
      for (let s = 2; s < f.r * 0.8; s += 2)
        c.fillRect(ev(f.x + Math.cos(f.ang + spread) * s) - 1, ev(f.y + Math.sin(f.ang + spread) * s) - 1, 2, 2);
    }
    c.fillStyle = "#fff6d0";
    const w = Math.max(2, ev(f.r * 0.5));
    c.fillRect(ev(f.x) - w / 2, ev(f.y) - w / 2, w, w);
  }
  function draw(c) {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const q of rounds) drawRound(c, q);
    for (const f of flashes) drawFlash(c, f);
    c.restore();
  }
  return {
    update,
    draw,
    reset: () => {
      rounds = [];
      flashes = [];
    },
    get rounds() {
      return rounds;
    },
  };
})();
