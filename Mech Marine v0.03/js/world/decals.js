/*
 * decals.js — marks left on the terrain by the marine's attacks (environmental damage).
 *
 *   Decals.claw(r, x, y, nx, ny, face, big)   three parallel claw gouges where a slash struck the terrain.
 *        (x, y) = the point on the surface, (nx, ny) = the way the surface faces (-1, 0 or 1 each),
 *        face = the way the marine faces, big = the dash attack (longer, deeper, wider apart).
 *   Decals.hole(r, x, y, nx, ny, big)   a bullet hole where a machine gun round or shotgun pellet hit terrain
 *   Decals.update(dt), Decals.draw(c), Decals.reset()   called from game-scene.js
 *
 * A mark is painted once into a small image, only on solid tiles, so it never hangs in the air past a corner.
 * Each gouge is a dark groove with a pale lip of freshly exposed rock along one edge; a fresh mark shines like
 * scraped metal for a moment. Rifle scorch marks live in energy-rifle.js.
 *
 * CLAW below: gouge length and spacing, how long marks stay, how many at once.
 */

const CLAW = { len: 26, gap: 6, bigLen: 46, bigGap: 9, stay: 12, fade: 2, shine: 0.35, max: 30 };
const HOLE = { stay: 10, fade: 2, max: 160, hot: 0.25 }; // bullet holes: how long they stay, how many at once

const Decals = (() => {
  let marks = [],
    holes = [];
  // A bullet hole: a dark pit pushed a pixel or two into the surface, a pale chipped rim, and a hot spark for an
  // instant. big = a slug-sized hole (not used yet; for heavier rounds).
  function hole(r, x, y, nx, ny, big) {
    const ix = Math.round((x - nx * 2) / 2) * 2,
      iy = Math.round((y - ny * 2) / 2) * 2;
    if (!rockAt(r, Math.floor((ix + 1) / TILE), Math.floor((iy + 1) / TILE))) return;
    const chips = [];
    for (const [dx, dy] of [
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2],
    ])
      if (Math.random() < 0.6 && rockAt(r, Math.floor((ix + dx + 1) / TILE), Math.floor((iy + dy + 1) / TILE)))
        chips.push([dx, dy]);
    holes.push({ x: ix, y: iy, chips, big, a: 0 });
    if (holes.length > HOLE.max) holes.shift();
  }

  function claw(r, x, y, nx, ny, face, big) {
    // which way the gouges run: down a wall (slanting a little), or raked along a floor or ceiling
    let dx, dy;
    if (nx) [dx, dy] = [nx * 0.3, 1];
    else [dx, dy] = [-face, ny < 0 ? 0.35 : -0.35];
    const dl = Math.hypot(dx, dy);
    dx /= dl;
    dy /= dl;
    const px = -dy,
      py = dx, // across the gouges
      L = big ? CLAW.bigLen : CLAW.len,
      gap = big ? CLAW.bigGap : CLAW.gap,
      sink = gap + 4, // push the set into the surface so all three gouges land on rock
      cx = x - nx * sink,
      cy = y - ny * sink,
      R = Math.ceil(L / 2 + gap * 2 + 6),
      size = R * 2,
      c = document.createElement("canvas"),
      glint = document.createElement("canvas");
    c.width = c.height = glint.width = glint.height = size;
    const g = c.getContext("2d"),
      gg = glint.getContext("2d"),
      x0 = Math.round((cx - R) / 2) * 2,
      y0 = Math.round((cy - R) / 2) * 2,
      solid = (wx, wy) => rockAt(r, Math.floor(wx / TILE), Math.floor(wy / TILE)),
      put = (ctx, wx, wy, w, colour) => {
        const qx = Math.round((wx - x0) / 2) * 2,
          qy = Math.round((wy - y0) / 2) * 2;
        if (qx < 0 || qy < 0 || qx >= size || qy >= size || !solid(x0 + qx + 1, y0 + qy + 1)) return;
        ctx.fillStyle = colour;
        ctx.fillRect(qx, qy, w, w);
      };
    for (let k = -1; k <= 1; k++) {
      // each claw a little different: the middle one longest, the outer ones shifted along
      const len = L * (k ? 0.82 : 1),
        shift = k * L * 0.08 + (Math.random() - 0.5) * 3,
        ox = cx + px * k * gap + dx * shift,
        oy = cy + py * k * gap + dy * shift;
      for (let s = -len / 2; s <= len / 2; s += 1) {
        const f = 1 - Math.abs(s) / (len / 2), // 1 in the middle, 0 at the ends
          wx = ox + dx * s,
          wy = oy + dy * s,
          w = f > 0.35 ? (big ? 4 : 2) : 2;
        put(g, wx + px * 2, wy + py * 2, 2, "rgba(190,200,190,.3)"); // pale lip of exposed rock
        put(g, wx, wy, w, f > 0.25 ? "rgba(6,6,5,.85)" : "rgba(14,12,10,.55)"); // the groove
        put(g, wx - px * 2, wy - py * 2, 2, "rgba(0,0,0,.25)"); // shadow on the other edge
        if (f > 0.15) put(gg, wx, wy, 2, f > 0.6 ? "#ffffff" : "#d8f6ff"); // fresh scrape shine
      }
    }
    marks.push({ img: c, glint, x: x0, y: y0, a: 0 });
    if (marks.length > CLAW.max) marks.shift();
  }

  function update(dt) {
    for (const m of marks) m.a += dt;
    marks = marks.filter((m) => m.a < CLAW.stay + CLAW.fade);
    for (const h of holes) h.a += dt;
    holes = holes.filter((h) => h.a < HOLE.stay + HOLE.fade);
  }
  function draw(c) {
    for (const h of holes) {
      c.globalAlpha = clamp((HOLE.stay + HOLE.fade - h.a) / HOLE.fade, 0, 1);
      c.fillStyle = "rgba(190,195,185,.35)";
      for (const [dx, dy] of h.chips) c.fillRect(h.x + dx, h.y + dy, 2, 2);
      c.fillStyle = h.a < HOLE.hot ? "#ffd27a" : "rgba(5,5,4,.9)";
      c.fillRect(h.x, h.y, h.big ? 4 : 2, h.big ? 4 : 2);
    }
    for (const m of marks) {
      c.globalAlpha = clamp((CLAW.stay + CLAW.fade - m.a) / CLAW.fade, 0, 1);
      c.drawImage(m.img, m.x, m.y);
      if (m.a < CLAW.shine) {
        c.globalAlpha = 1 - m.a / CLAW.shine;
        c.drawImage(m.glint, m.x, m.y);
      }
    }
    c.globalAlpha = 1;
  }
  return {
    claw,
    hole,
    update,
    draw,
    reset: () => {
      marks = [];
      holes = [];
    },
  };
})();
