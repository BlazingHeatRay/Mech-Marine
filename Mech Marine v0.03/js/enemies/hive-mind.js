/*
 * hive-mind.js — what the bugs do TOGETHER (Dec 21 2026). One bug's own behaviour is in enemies.js.
 *
 *   Shared alert     a bug that screams (or survives a hit) sends out a yellow pulse; every bug within MIND.alert
 *                    pixels wakes up when the pulse reaches it, and knows where the marine is. A bug killed in one
 *                    blow sends nothing, so a clean kill stays quiet.
 *   Attack turns     at most MIND.melee bugs may chop, pounce or dive, and MIND.shots may wind up or fire, at once.
 *                    A bug asks with ask(); the one that has waited longest goes first. The others take position.
 *   Spacing          bugs push apart, and every wasp gets its own hovering place around the marine (SLOTS).
 *   Flanking         when two or more warriors are all on one side of him, the second one is told to jump over.
 *   Pursuit          when the marine runs from a knight or runs past it (PURSUIT.notice seconds of it), the knight breaks into
 *                    a run after him and orders the bugs it commands to do the same, waking any that were calm. It lasts
 *                    until he has stopped running for PURSUIT.time seconds. What each kind does then is in enemies.js.
 *   Command node     small bugs within MIND.command pixels of a living knight recover from their attacks faster
 *                    (MIND.haste). When the knight dies they are stunned for MIND.stun seconds.
 *
 * Pens: a room may have  pens: [{ x, y, w, h }]  in tiles (levels.js; only the Hive Test room does). A bug in a pen
 * only notices the marine while he is in there too, and only links up with bugs from the same pen.
 */

const MIND = {
  alert: 320, // pixels a scream carries (10 tiles)
  pulse: 700, // how fast the pulse spreads, pixels per second
  melee: 2, // how many may attack up close at once
  shots: 2, // how many may shoot at once
  command: 320, // how far a knight's command reaches
  haste: 1.4, // how much faster bugs under a knight recover between attacks
  stun: 1.5, // seconds they are stunned when it dies
  spread: 110, // how hard bugs on the ground push apart, pixels per second
};
const PURSUIT = {
  notice: 0.2, // seconds he has to be running away before the knight reacts (running past it counts at once)
  speed: 140, // how fast he has to be going, pixels per second
  time: 2.5, // seconds it goes on after he stops running away
  command: 480, // bugs already in the chase stay linked to the knight this far out
  lose: 800, // a chasing bug can see him this far away (normally ENEMY.lose)
  memory: 5, // seconds it keeps looking after losing sight of him
  pace: 1.3, // how much faster small bugs run
  fly: 330, // a wasp's top speed
  lead: 0.45, // leaps aim where he will be this many seconds from now
  leap: 620, // fastest sideways speed of a chasing leap
  leapCool: 1.8, // seconds between the knight's chasing leaps
  lunge: 400, // how hard the knight lunges into a chop
};
// where wasps like to hover, from the middle of the marine (pixels)
const SLOTS = [[-170, -60], [170, -60], [-115, -130], [115, -130], [-235, -110], [235, -110],
  [-210, -5], [210, -5], [-45, -170], [45, -170], [-285, -50], [285, -50]];
const TURN_OF = { slash: "melee", pounce: "melee", leap: "melee", rear: "melee", dive: "melee", aim: "shots", shoot: "shots",
  swell: "bombs", drop: "bombs" }; // (bombers take turns by whole runs instead: see bomber.js)

const HiveMind = (() => {
  const mid = (e) => [e.x + e.w / 2, e.y + e.h / 2],
    alive = (e) => !e.gone && e.anim !== "death",
    mates = (a, b) => a !== b && alive(b) && a.pen === b.pen;

  // Is there open air all the way between two points? (a ray in 10-pixel steps; it stops at solid tiles)
  function clear(r, x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
    for (let i = 0; i <= n; i++)
      if (rockAt(r, Math.floor((x0 + ((x1 - x0) * i) / n) / TILE), Math.floor((y0 + ((y1 - y0) * i) / n) / TILE))) return false;
    return true;
  }
  // Can something at (x, y) see the marine? His head, chest or knees will do.
  const sees = (r, x, y, p) => [0.45, 0.1, 0.85].some((k) => clear(r, x, y, p.x + p.w / 2, p.y + p.h * k));

  function add(r, o) {
    (r.pulses || (r.pulses = [])).push({ t: 0, ...o });
  }
  // A scream: a ring spreads out, and a spark runs to every bug in reach and wakes it.
  function scream(r, from, game) {
    const [x, y] = mid(from), p = game.p;
    add(r, { ring: true, x, y, R: MIND.alert, life: MIND.alert / MIND.pulse });
    for (const e of r.enemies) {
      if (!mates(from, e)) continue;
      const [ex, ey] = mid(e), d = Math.hypot(ex - x, ey - y);
      if (d <= MIND.alert) add(r, { from, to: e, life: Math.max(0.08, d / MIND.pulse), wake: !e.angry, spot: { ...from.spot } });
    }
    Sfx.play("hivePulse", clamp(1 - Math.hypot(p.x - x, p.y - y) / 900, 0, 1));
  }
  // A knight has died: the small bugs it commanded are cut off for a moment.
  function cut(r, knight, game) {
    const [x, y] = mid(knight);
    let n = 0;
    for (const e of r.enemies) {
      if (!mates(knight, e) || e.kind.tough) continue;
      const [ex, ey] = mid(e);
      if (Math.hypot(ex - x, ey - y) > MIND.command) continue;
      e.stun(MIND.stun);
      add(r, { from: knight, to: e, life: 0.35, dead: true });
      n++;
    }
    add(r, { ring: true, dead: true, x, y, R: MIND.command, life: 0.5 });
    if (n) Sfx.play("hiveCut", clamp(1 - Math.hypot(game.p.x - x, game.p.y - y) / 900, 0, 1));
  }
  // May this bug start an attack now? kind = "melee" or "shots". (Ask again next step if not.)
  function ask(r, b, kind, game) {
    b.askT = game.time;
    b.askKind = kind;
    let busy = 0;
    for (const e of r.enemies) {
      if (!mates(b, e)) continue;
      if (TURN_OF[e.anim] === kind && !e.flanking) busy++;
      else if (e.askKind === kind && game.time - e.askT < 0.1 && e.lastTurn < b.lastTurn) busy++; // it has waited longer
    }
    if (busy >= MIND[kind]) return false;
    b.lastTurn = game.time;
    b.askKind = null;
    return true;
  }
  // Is another chopping bug standing close in front of this one, on the same ground?
  const queue = (r, b) =>
    r.enemies.some((e) => {
      const ahead = (e.x + e.w / 2 - b.x - b.w / 2) * b.face;
      return mates(b, e) && e.kind.melee && ahead > 4 && ahead < (e.w + b.w) / 2 + 10 && Math.abs(e.y + e.h - b.y - b.h) < 30;
    });
  // The place a wasp should hover right now (world pixels). It keeps its place until move() gives it a new one.
  function slot(r, b, game) {
    const p = game.p, x = p.x + p.w / 2, y = p.y + p.h / 2;
    b.slotT = (b.slotT || 0) - DT;
    if (b.slot === undefined || (b.slotT <= 0 && !open(r, b.slot, x, y))) move(r, b, game);
    if (b.slotT <= 0) b.slotT = 0.4;
    return [x + SLOTS[b.slot][0], y + SLOTS[b.slot][1]];
  }
  const open = (r, i, x, y) => {
    const [ax, ay] = SLOTS[i];
    return !rectSolid(r, x + ax - 16, y + ay - 20, 32, 40) && clear(r, x + ax, y + ay, x, y);
  };
  function move(r, b, game) {
    const p = game.p, x = p.x + p.w / 2, y = p.y + p.h / 2, [bx, by] = mid(b),
      taken = new Set(r.enemies.filter((e) => mates(b, e) && e.S.flying && e.angry).map((e) => e.slot)),
      free = SLOTS.map((_, i) => i).filter((i) => i !== b.slot && !taken.has(i)),
      good = free.filter((i) => open(r, i, x, y)),
      near = (i) => Math.hypot(x + SLOTS[i][0] - bx, y + SLOTS[i][1] - by),
      list = (good.length ? good : free).sort((a, c) => near(a) - near(c)).slice(0, 4);
    if (list.length) b.slot = list[(Math.random() * list.length) | 0];
    else if (b.slot === undefined) b.slot = 0;
  }

  // Is he running away from this knight, or past it? Then the chase is on, for it and the bugs it leads.
  function pursue(r, k, L, dt, game) {
    const p = game.p, dx = p.x + p.w / 2 - k.x - k.w / 2, side = Math.sign(dx) || 1, fast = Math.abs(p.vx) > PURSUIT.speed,
      past = k.lastSide && side !== k.lastSide && fast && Math.abs(dx) < 80;
    k.lastSide = side;
    if (!k.angry || !k.sight || k.stunT > 0) return void (k.fleeT = 0);
    k.fleeT = fast && Math.sign(p.vx) === side ? (k.fleeT || 0) + dt : 0;
    if (!past && k.fleeT < PURSUIT.notice) return;
    const fresh = k.chaseT <= 0, [x, y] = mid(k);
    k.chaseT = PURSUIT.time;
    if (fresh) {
      add(r, { ring: true, x, y, R: MIND.command, life: 0.4 });
      Sfx.play("hiveHunt", clamp(1 - Math.hypot(dx, p.y - y) / 900, 0, 1));
    }
    for (const e of L) {
      if (e.led !== k) continue;
      if (e.chaseT <= 0) add(r, { from: k, to: e, life: 0.25, wake: !e.angry, spot: { ...k.spot } });
      e.chaseT = PURSUIT.time;
    }
  }

  function update(r, dt, game) {
    const L = r.enemies.filter(alive), p = game.p, px = p.x + p.w / 2;
    // sparks and rings on their way
    for (const u of r.pulses || []) {
      u.t += dt;
      if (u.t >= u.life && u.wake && alive(u.to)) u.to.wake(u.spot, true);
    }
    if (r.pulses) r.pulses = r.pulses.filter((u) => u.t < u.life);
    // who is under a knight's command
    for (const e of L) e.led = null;
    for (const k of L)
      if (k.home.kind === "knight") {
        const [x, y] = mid(k);
        let any = false;
        for (const e of L) {
          if (!mates(k, e) || e.kind.tough) continue;
          const [ex, ey] = mid(e);
          if (Math.hypot(ex - x, ey - y) > (e.chaseT > 0 ? PURSUIT.command : MIND.command)) continue;
          e.led = k;
          if (e.angry && k.orderT <= 0) add(r, { from: k, to: e, life: 0.4 }), (any = true);
        }
        pursue(r, k, L, dt, game);
        k.orderT = any ? 1.2 : Math.max(0, (k.orderT || 0) - dt);
      }
    // flanking: warriors that can see him, nearest first; if they are all on one side, the second goes over
    for (const e of L) e.flank = false;
    const packs = new Map();
    for (const e of L)
      if (e.kind.melee && e.kind.melee.leap && e.angry && e.sight) packs.has(e.pen) ? packs.get(e.pen).push(e) : packs.set(e.pen, [e]);
    for (const W of packs.values()) {
      if (W.length < 2) continue;
      const side = (e) => Math.sign(px - e.x - e.w / 2) || 1;
      W.sort((a, b) => Math.abs(px - a.x) - Math.abs(px - b.x));
      if (W.every((e) => side(e) === side(W[0]))) W[1].flank = true;
    }
    // spacing
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j], air = a.S.flying;
        if (air !== b.S.flying) continue;
        const dx = b.x + b.w / 2 - a.x - a.w / 2, dy = b.y + b.h - a.y - a.h;
        if (air) {
          const d = Math.hypot(dx, dy) || 1;
          if (d > 52 || a.anim === "dive" || b.anim === "dive" || a.anim === "stuck" || b.anim === "stuck") continue;
          const f = (1 - d / 52) * 1500 * dt, ux = d > 1 ? dx / d : i % 2 ? 1 : -1, uy = d > 1 ? dy / d : 0;
          a.vx -= ux * f; a.vy -= uy * f;
          b.vx += ux * f; b.vy += uy * f;
        } else {
          const room = (a.w + b.w) / 2 + 6;
          if (Math.abs(dx) >= room || Math.abs(dy) > 40 || !a.grounded || !b.grounded) continue;
          if ((a.kind.tough && a.chasing) || (b.kind.tough && b.chasing)) continue; // a knight in pursuit barges through
          const way = Math.sign(dx) || (i % 2 ? 1 : -1), step = MIND.spread * dt;
          a.shove(r, -way * step);
          b.shove(r, way * step);
        }
      }
  }

  // ===== Drawing: rings and sparks in 2 and 4 pixel blocks, hive yellow (dull amber when a link is cut) =====
  function draw(c, r) {
    if (!r.pulses || !r.pulses.length) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const u of r.pulses) {
      const k = u.t / u.life;
      if (u.ring) {
        const R = u.R * (u.dead ? 1 - k * 0.8 : k), n = Math.max(12, Math.round(R / 7));
        c.globalAlpha = 0.65 * (1 - k);
        c.fillStyle = u.dead ? "#b3601e" : "#ffd23c";
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283;
          c.fillRect(ev(u.x + Math.cos(a) * R), ev(u.y + Math.sin(a) * R), 4, 4);
        }
      } else {
        const [ax, ay] = mid(u.from), [bx, by] = mid(u.to);
        for (let i = 0; i < 7; i++) {
          const q = k - i * 0.045;
          if (q < 0) break;
          const wob = Math.sin(q * 14) * 6 * (1 - q); // the spark wavers on its way
          c.globalAlpha = (1 - i / 7) * (u.dead ? 0.7 * (1 - k) : 0.95);
          c.fillStyle = i ? (u.dead ? "#b3601e" : "#ffd23c") : u.dead ? "#ffb060" : "#fff6d0";
          const s = i < 2 ? 6 : 4;
          c.fillRect(ev(ax + (bx - ax) * q) - s / 2, ev(ay + (by - ay) * q + wob) - s / 2, s, s);
        }
      }
    }
    c.restore();
  }
  return { clear, sees, scream, cut, ask, queue, slot, move, update, draw };
})();
