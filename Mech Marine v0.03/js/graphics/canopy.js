/*
 * canopy.js — the dark jungle canopy hanging over the top of open-sky jungle rooms, in FRONT of everything.
 *
 * Where a jungle room's top edge is sky barrier (the ! tile), the screen would end at a straight line of empty sky.
 * Hollow Knight and other 2D games frame the edges of a scene with dark foreground shapes instead. Here a ragged band
 * of near-black leaves hangs from the top of the room, with clumps that dip lower and vines that sway. It gives the
 * eye a reason for the room to end up there. It stays in the top tile or two (the sky barrier is kept 8+ rows above
 * any floor), so it never hides the marine on the ground.
 *
 * Canopy.draw(ctx, room, t) is called in world space (after the marine and shots). The band is drawn once per room
 * into an image (built the first time it is needed); only the vines are drawn every frame, so they can sway.
 */
const Canopy = (() => {
  const COL = {
      dark: "#06100a", // the body of the canopy
      mid: "#0c2013", // leaves just inside the edge
      rim: "#1c3f27", // moonlit edge of the leaves
      vine: "#0a1a0e",
      leaf: "#17361f",
    },
    BAND = 160, // how tall the baked image is (pixels)
    VINE_GAP = 46; // about how far apart the vines hang (pixels)
  const hash = (n) => {
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
  };
  // smooth 1D noise: 0..1
  const noise = (x, s) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return hash(i * 977 + s) * (1 - u) + hash((i + 1) * 977 + s) * u;
  };

  function build(r) {
    if (r.theme === "hive") return null;
    // columns (in tiles) along the top that are open sky: sky barrier on top, not rock under it
    const open = (i) => i >= 0 && i < r.w && r.grid[i] === 5 && r.grid[r.w + i] !== 1;
    if (![...Array(r.w).keys()].some(open)) return null;
    const W = r.w * TILE,
      c = document.createElement("canvas");
    c.width = W;
    c.height = BAND;
    const g = c.getContext("2d"),
      depth = new Float32Array(W / 2 + 1),
      vines = [];
    for (let x = 0; x < W; x += 2) {
      const i = Math.floor(x / TILE);
      if (!open(i)) {
        depth[x / 2] = 0;
        continue;
      }
      // fade out toward rock reaching the top, so the leaves don't end in a straight cut
      let edge = 1;
      for (let k = 1; k <= 2; k++)
        if (!open(Math.floor((x - k * 24) / TILE)) || !open(Math.floor((x + k * 24) / TILE))) edge = Math.min(edge, 0.35 + 0.3 * (k - 1));
      const clump = Math.max(0, noise(x / 70, 11) - 0.4) * 110, // big clumps hanging lower
        rag = noise(x / 9, 23) * 7 + (hash(x * 31) < 0.12 ? 5 : 0); // ragged bottom edge
      depth[x / 2] = Math.round(((28 + noise(x / 31, 5) * 16 + clump + rag) * edge) / 2) * 2;
    }
    for (let x = 0; x < W; x += 2) {
      const d = depth[x / 2];
      if (!d) continue;
      for (let y = 0; y < d; y += 2) {
        const fromEdge = d - y,
          h = hash(x * 7919 + y * 104729);
        let col = COL.dark;
        if (fromEdge <= 2) col = h < 0.55 ? COL.rim : COL.mid;
        else if (fromEdge <= 8 && h < 0.3) col = COL.mid; // leaf shapes just inside the edge
        else if (h < 0.025) col = COL.rim; // a few leaves catching the moon
        else if (h > 0.9975) col = ["#46f096", "#4696ff"][Math.floor(h * 1e6) % 2]; // glowing specks (alien night)
        g.fillStyle = col;
        g.fillRect(x, y, 2, 2);
      }
      // the odd single leaf hanging under the edge
      if (hash(x * 13 + 7) < 0.08) {
        g.fillStyle = COL.mid;
        g.fillRect(x, d, 2, 2 + (hash(x) < 0.5 ? 2 : 0));
      }
      // a vine hangs from here?
      if (x % VINE_GAP === 0 || (hash(x * 3 + 1) < 0.02 && d > 20)) {
        const x2 = x + Math.round(hash(x * 5) * 10) * 2;
        if (x2 < W && depth[x2 / 2])
          vines.push({
            x: x2,
            top: depth[x2 / 2] - 2,
            len: 24 + Math.round(hash(x * 17) * 36) * 2, // pixels below the leaves
            ph: hash(x * 29) * 6.28,
          });
      }
    }
    return { img: c, vines };
  }

  function draw(ctx, r, t) {
    if (r.canopy === undefined) r.canopy = build(r);
    const cv = r.canopy;
    if (!cv) return;
    ctx.drawImage(cv.img, 0, 0); // the band (only the part on screen ends up visible)
    for (const v of cv.vines) {
      // vines sway a little, more toward the tip
      for (let y = 0; y < v.len; y += 2) {
        const k = y / v.len,
          sx = Math.round((Math.sin(t * 0.9 + v.ph) * 3 * k * k) / 2) * 2;
        ctx.fillStyle = COL.vine;
        ctx.fillRect(v.x + sx, v.top + y, 2, 2);
        if (y % 10 === 6) {
          ctx.fillStyle = COL.leaf;
          ctx.fillRect(v.x + sx + ((y / 10) % 2 ? 2 : -2), v.top + y, 2, 2); // small leaves on alternate sides
        }
      }
    }
  }
  return { draw, build };
})();
