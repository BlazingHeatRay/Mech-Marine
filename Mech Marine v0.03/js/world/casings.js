/*
 * casings.js — spent shotgun shells, machine gun brass and belt links.
 *
 *   Casings.eject(kind, x, y, vx, vy)   throw one out of a gun: kind "shell" (big red shotgun shell),
 *                                       "brass" (machine gun case) or "link" (the belt link that held it)
 *   Casings.update(dt, room), Casings.draw(c), Casings.reset()   called from js/weapons/weapons.js
 *
 * They tumble through the air, bounce off walls and floors with a tink, skid to a stop and lie where they land
 * for CASING.stay seconds, then fade. Drawn as tiny pixel sprites in 4 tumble angles (flat, tilted, upright,
 * tilted the other way). The oldest go first once there are more than CASING.max.
 */

const CASING = {
  gravity: 1500,
  bounce: 0.35, // how much speed a bounce keeps
  friction: 0.82, // how fast they skid to a stop on the ground (per bounce / landing)
  stay: 14, // seconds they lie on the ground
  fade: 2,
  max: 220,
};

const Casings = (() => {
  // pixel sprites, one row per tumble angle, 2-pixel blocks. Letters: colour keys below.
  const ART = {
    // red plastic hull with a brass base
    shell: [
      ["bRRRR", "bRRRr"], // flat
      ["  RR", " RRr", "bRr ", "bb  "], // tilted
      ["Rr", "RR", "RR", "bb"], // upright
      ["RR  ", "rRR ", " rRb", "  bb"], // tilted the other way
    ],
    brass: [["Bbb"], [" B", "Bb"], ["B", "b"], ["B ", "bB"]],
    link: [["LL"], [" L", "L "], ["L", "L"], ["L ", " L"]],
  };
  const COLS = { R: "#d8352a", r: "#8e1d15", b: "#c9a640", B: "#f0d27a", L: "#59605d" };
  const SIZE = { shell: 5, brass: 3, link: 2 }; // half-width of the collision box, pixels
  let list = [];

  function eject(kind, x, y, vx, vy) {
    list.push({
      kind,
      x,
      y,
      vx,
      vy,
      spin: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 14), // tumbles per second
      ang: Math.random() * 4,
      rest: false,
      a: 0, // seconds since it came to rest
      tink: 0,
    });
    if (list.length > CASING.max) list.shift();
  }

  const solid = (r, x, y) => solidAt(r, Math.floor(x / TILE), Math.floor(y / TILE));

  function update(dt, r) {
    for (const k of list) {
      if (k.rest) {
        k.a += dt;
        // the ground under it was smashed (breakable floor): fall again
        if (!solid(r, k.x, k.y + 2)) k.rest = false;
        continue;
      }
      k.tink -= dt;
      k.vy += CASING.gravity * dt;
      k.ang += k.spin * dt;
      const h = SIZE[k.kind];
      // move one axis at a time and bounce off whatever it hits
      let nx = k.x + k.vx * dt;
      if (solid(r, nx + Math.sign(k.vx) * h, k.y - 1)) {
        k.vx *= -CASING.bounce;
        k.spin *= -0.6;
        nx = k.x;
        clink(k);
      }
      k.x = nx;
      let ny = k.y + k.vy * dt;
      if (k.vy > 0 && solid(r, k.x, ny)) {
        // hit the floor: settle on its top
        ny = Math.floor(ny / TILE) * TILE;
        if (k.vy > 140) clink(k);
        k.vy = -k.vy * CASING.bounce;
        k.vx *= CASING.friction;
        k.spin *= 0.7;
        if (Math.abs(k.vy) < 60) {
          k.vy = 0;
          if (Math.abs(k.vx) < 25) {
            // at rest: lie flat (or, now and then, a shell stands on its brass end)
            k.rest = true;
            k.vx = 0;
            k.ang = k.kind === "shell" && Math.random() < 0.15 ? 2 : 0;
          }
        }
      } else if (k.vy < 0 && solid(r, k.x, ny - 2 * h)) {
        k.vy = 0; // hit a ceiling
        ny = k.y;
      }
      k.y = ny;
      if (k.y > r.h * TILE + 200) k.a = CASING.stay + CASING.fade; // fell out of the room
    }
    list = list.filter((k) => k.a < CASING.stay + CASING.fade);
  }
  // the sound of metal and plastic bouncing; quiet, and never more than a few at once (Sfx.play throttles)
  function clink(k) {
    if (k.tink > 0) return;
    k.tink = 0.08;
    Sfx.play(k.kind === "shell" ? "shellDrop" : k.kind === "brass" ? "tink" : "linkTink");
  }

  function draw(c) {
    for (const k of list) {
      const rows = ART[k.kind][((Math.round(k.ang) % 4) + 4) % 4],
        w = rows[0].length * 2,
        h = rows.length * 2,
        x0 = Math.round((k.x - w / 2) / 2) * 2,
        y0 = Math.round((k.y - h) / 2) * 2;
      c.globalAlpha = clamp((CASING.stay + CASING.fade - k.a) / CASING.fade, 0, 1);
      for (let j = 0; j < rows.length; j++)
        for (let i = 0; i < rows[j].length; i++) {
          const ch = rows[j][i];
          if (ch === " ") continue;
          c.fillStyle = COLS[ch];
          c.fillRect(x0 + i * 2, y0 + j * 2, 2, 2);
        }
      // a glint on fresh brass while it is still flying
      if (!k.rest && k.kind !== "link" && Math.sin(k.ang * 3) > 0.7) {
        c.fillStyle = "#fff6d0";
        c.fillRect(x0, y0, 2, 2);
      }
    }
    c.globalAlpha = 1;
  }
  return { eject, update, draw, reset: () => (list = []), get count() { return list.length; } };
})();
