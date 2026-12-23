/*
 * keys.js — the key a boss drops, and the locked doors keys open (Dec 21 2026).
 *
 * A door gap with  lock: "bunker"  (levels.js) is shut by a heavy hive door until the marine walks up to it with that key.
 * It then slides open for good. Only the way in is shut: coming the other way he can always step out.
 *   Now: the Hive Tyrant (room c6) drops the bunker key; it opens the door in the Forward Outpost's tunnel (w2, gap e).
 *
 * The way out: a room's  bossLift  (levels.js) is an elevator that stays dead until the room's boss is. It then runs from the
 * arena floor up to the exit, and can be called back from either end. Its look is drawExit() in mechanisms.js.
 *
 * Saved in game.got, the same list as the power cells:  "boss:c6" the boss of c6 is dead · "key:bunker" he has the key ·
 * "open:w2:e" that door is open. A dead boss's key waits in its arena if he left without it. In Dev test nothing is
 * remembered: leave the room and the boss is back.
 */

const KEYS = {
  bunker: { boss: "tyrant", name: "BUNKER KEY", found: "It opens the sealed door in the Forward Outpost tunnel.", out: "The lift on the right is running: it goes up to the exit.", shut: "The Hive Tyrant carries the key." },
};

const Keys = (() => {
  const bossId = (r) => "boss:" + r.id,
    openId = (r, d) => "open:" + r.id + ":" + d.id,
    keyOf = (kind) => Object.keys(KEYS).find((k) => KEYS[k].boss === kind),
    isOpen = (game, r, d) => !d.lock || game.got.has(openId(r, d));
  const keep = (game) => {
    if (game.checkpoint) game.save(); // (with no checkpoint yet there is nowhere to come back to)
  };
  const drop = (r, id, x, y, vx, vy) => (r.key = { id, x: x - 13, y, w: 26, h: 20, vx, vy, grounded: false, t: 0 });

  // Entering a room: a beaten boss stays gone, and its key lies there if he hasn't got it.
  function enter(game, r) {
    r.key = null;
    for (const d of r.doors) (d.openT = isOpen(game, r, d) ? 1 : 0), (d.told = false);
    for (const e of r.enemies) {
      if (!e.kind.boss || !game.got.has(bossId(r))) continue;
      e.gone = true;
      const id = keyOf(e.home.kind);
      if (id && !game.got.has("key:" + id)) drop(r, id, (e.home.x + 0.5) * TILE, (e.home.y + 1) * TILE - 20, 0, 0);
    }
    if (r.exitLift) r.exitLift.locked = r.enemies.some((e) => e.kind.boss && !e.gone);
  }
  function bossDown(game, e) {
    const r = game.room, id = keyOf(e.home.kind);
    if (r.exitLift) {
      const p = game.p, L = r.exitLift;
      L.locked = false; // the way out comes alive
      if (p.grounded && Math.abs(p.y + p.h - L.y) < 2 && p.x + p.w > L.x && p.x < L.x + L.w) {
        p.plat = L; // he happens to stand on it: he has to step off and on again before it takes him
        L.armed = false;
      }
      Sfx.play("liftOn");
    }
    if (game.key !== "dev") game.got.add(bossId(r));
    if (id && !game.got.has("key:" + id)) drop(r, id, e.x + e.w / 2, e.y + 90, (Math.sign(game.p.x - e.x - e.w / 2) || 1) * 90, -420);
    keep(game);
  }
  function update(game, dt) {
    const r = game.room, p = game.p, k = r.key, L = r.exitLift;
    if (L && L.moving !== L.was) {
      if (L.moving) Sfx.play("liftGo");
      else if (L.was) Sfx.play("liftStop");
      L.was = L.moving;
    }
    if (k) {
      k.t += dt;
      if (!k.grounded) {
        k.vy = Math.min(k.vy + 1200 * dt, 700);
        moveBody(k, r, k.vx * dt, k.vy * dt);
        if (k.grounded) Sfx.play("keyLand");
      }
      if (k.t > 0.6 && p.downT <= 0 && p.x < k.x + k.w + 6 && p.x + p.w > k.x - 6 && p.y < k.y + k.h + 6 && p.y + p.h > k.y - 16) {
        r.key = null;
        if (game.key !== "dev") game.got.add("key:" + k.id);
        game.say(KEYS[k.id].name, KEYS[k.id].found, r.exitLift ? KEYS[k.id].out : null, 5, "#ffd23c");
        Sfx.play("keyTaken");
        for (let n = 0; n < 26; n++) {
          const a = Math.random() * 6.283, v = 60 + Math.random() * 200;
          game.fx.push({ x: k.x + 13, y: k.y + 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: 0, life: 0.4 + Math.random() * 0.4, s: n % 3 ? 2 : 4, c: n % 2 ? "#ffd23c" : "#fff6d0" });
        }
        keep(game);
      }
    }
    for (const d of r.doors) {
      if (!d.lock) continue;
      const out = d.x + d.w / 2 < r.w / 2 ? -1 : 1, edge = (out > 0 ? d.x : d.x + d.w) * TILE - out * 14, // the door's face
        level = p.y < (d.y + d.h) * TILE && p.y + p.h > d.y * TILE, gap = out > 0 ? edge - p.x - p.w : p.x - edge;
      if (isOpen(game, r, d)) {
        d.openT = Math.min(1, d.openT + dt / (r.gate && r.gate.door === d.id ? GATE.time : 1.1));
      } else if (level && gap < 70 && game.got.has("key:" + d.lock)) {
        game.got.add(openId(r, d));
        Sfx.play(r.gate && r.gate.door === d.id ? "gateOpen" : "doorOpen");
        game.shake = Math.max(game.shake, 0.25);
        keep(game);
      } else if (level && gap < 30 && !d.told) {
        d.told = true;
        game.say("SEALED", KEYS[d.lock].shut, null, 3, "#ff9a3c");
        Sfx.play("doorShut");
      }
      if (gap > 240) d.told = false;
      if (d.openT < 0.75 && level && gap < 0) {
        // shut (or still sliding): it holds him back
        p.x = out > 0 ? edge - p.w : edge;
        p.vx = 0;
        p.dashT = 0;
      }
    }
  }
  const shut = (d) => !!d.lock && d.openT < 0.75;

  // ===== Drawing =====
  // the key: a black hexagon head with a glowing honeycomb cell, and a toothed yellow shaft
  function drawKeyShape(c, x, y) {
    const b = (X, Y, w, h, col) => ((c.fillStyle = col), c.fillRect(x + X, y + Y, w, h));
    b(2, 0, 10, 2, "#0a0a0d"); b(0, 2, 14, 12, "#0a0a0d"); b(2, 14, 10, 2, "#0a0a0d"); b(12, 5, 16, 6, "#0a0a0d"); b(18, 9, 10, 6, "#0a0a0d");
    b(2, 2, 10, 12, "#4d4c55"); b(2, 2, 10, 2, "#8a8890"); b(4, 4, 6, 8, "#ffd23c"); b(4, 4, 6, 2, "#fff27a"); b(6, 6, 2, 4, "#ffffff");
    b(12, 7, 14, 2, "#ffd23c"); b(12, 9, 14, 1, "#b37810"); b(20, 9, 2, 4, "#ffd23c"); b(24, 9, 2, 4, "#ffd23c");
  }
  function draw(c, r, t) {
    const k = r.key;
    if (r.exitLift && !r.exitLift.locked) Mech.drawExit(c, r.exitLift, t);
    if (k) {
      const y = ev(k.y + (k.grounded ? Math.sin(t * 2.6) * 3 - 8 : 0)), x = ev(k.x);
      c.save();
      c.globalCompositeOperation = "lighter";
      drawGlow(c, x + 13, y + 8, 46, [255, 206, 40], 0.55 + 0.2 * Math.sin(t * 4));
      if (k.grounded) for (let q = 0; q < 5; q++) (c.fillStyle = `rgba(255,214,80,${0.3 - q * 0.055})`), c.fillRect(x + 5, y - 30 - q * 30, 16, 30); // a shaft of light, so it can't be missed
      c.restore();
      drawKeyShape(c, x, y);
    }
    for (const d of r.doors) if (d.lock) drawDoor(c, r, d, t);
  }
  function drawDoor(c, r, d, t) {
    if (r.gate && r.gate.door === d.id) return BunkerGate.drawDoor(c, r, d, t); // the gear gate draws its own
    const out = d.x + d.w / 2 < r.w / 2 ? -1 : 1, x = d.x * TILE - (out > 0 ? 14 : 0), y = d.y * TILE, w = d.w * TILE + 14, h = d.h * TILE, half = h / 2,
      e = d.openT * d.openT * (3 - 2 * d.openT), lift = Math.round((e * (half - 6)) / 2) * 2, live = d.openT > 0;
    c.save();
    c.translate(x, y);
    if (out < 0) c.translate(w, 0), c.scale(-1, 1); // always drawn with its face on the left
    const b = (X, Y, W, H, col) => ((c.fillStyle = col), c.fillRect(X, Y, W, H));
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    for (const m of [0, 1]) {
      // upper half slides up, lower half slides down; their teeth lock together in the middle
      const y0 = m ? half + lift : -lift;
      b(4, y0, w - 4, half, "#0a0a0d");
      b(6, y0 + 2, w - 8, half - 4, "#1f1e24");
      b(6, y0 + 2, 4, half - 4, "#6c6a70");
      b(6, y0 + (m ? half - 10 : 4), w - 8, 6, "#34333a");
      for (let q = 0; q < 4; q++) b(12 + q * 10, y0 + (m ? half - 10 : 4), 5, 6, "#f0b419"); // warning stripes
      for (let q = 0; q < 3; q++) b(16 + q * 10, y0 + 16, 2, half - 32, "#0a0a0d");
      for (let q = 0; q < 4; q++) b(8 + q * 10, m ? y0 - 4 : y0 + half - 2, 6, 6, m ? "#34333a" : "#1f1e24");
    }
    if (d.openT < 0.5) {
      // the lock: a honeycomb cell over the seam, red while it is shut
      const g = 1 - d.openT * 2, on = live ? "#fff27a" : Math.sin(t * 3) > -0.4 ? "#ff3b2e" : "#8a1a12";
      c.globalAlpha = g;
      b(13, half - 13, 20, 26, "#0a0a0d"); b(9, half - 8, 28, 16, "#0a0a0d");
      b(15, half - 11, 16, 22, "#4d4c55"); b(11, half - 6, 24, 12, "#4d4c55"); b(15, half - 11, 16, 2, "#8a8890");
      b(18, half - 7, 10, 14, on); b(16, half - 4, 14, 8, on); b(21, half - 3, 4, 6, "#0a0a0d");
      c.globalAlpha = 1;
    }
    c.restore();
    // the frame
    b(0, -8, w, 10, "#0a0a0d"); b(2, -6, w - 2, 6, "#4d4c55"); b(2, -6, w - 2, 2, "#8a8890");
    b(0, h - 4, w, 6, "#0a0a0d"); b(2, h - 2, w - 2, 2, "#4d4c55");
    b(4, -4, 8, 2, live ? "#fff27a" : "#ff3b2e");
    c.restore();
    c.save();
    c.globalCompositeOperation = "lighter";
    if (d.openT < 1) drawGlow(c, d.x * TILE + (out > 0 ? 8 : 24), y + half, 60, live ? [255, 206, 40] : [255, 50, 30], 0.35 + 0.1 * Math.sin(t * 3));
    c.restore();
  }
  // top right, beside the power cells: the keys he carries that still have a door to open
  function drawHud(game) {
    let x = VW - 150 - 16 - 14;
    for (const id of Object.keys(KEYS)) {
      if (!game.got.has("key:" + id)) continue;
      const used = Object.values(game.rooms).some((r) => r.doors.some((d) => d.lock === id && isOpen(game, r, d)));
      if (used) continue;
      x -= 48;
      ctx.fillStyle = "#8a6a14";
      ctx.fillRect(x - 2, 0, 52, 38);
      ctx.fillStyle = "rgba(7,16,12,.92)";
      ctx.fillRect(x, 0, 48, 36);
      drawKeyShape(ctx, x + 10, 10);
    }
  }
  return { enter, bossDown, update, shut, draw, drawHud };
})();
