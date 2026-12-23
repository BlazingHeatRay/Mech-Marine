/*
 * jungle-camo.js — the jungle variant of the hive bugs (Dec 19 2026).
 * In jungle rooms the bugs wear ragged green camo cloth over their backs, and their black armour is daubed
 * with grey and green splotches. The bug underneath is the same: yellow shell and lights still show.
 * Rooms with theme "hive" (the bunker) use the plain look.
 *
 * makeCamo(P, on, nearBlack, farBlack) wraps a plate painter (plate-painter.js) for one sprite:
 *   begin(scale)       use in place of P.begin
 *   plate(...)         use in place of P.plate: black armour plates get splotched when `on`
 *   cloth(top, o)      a piece of cloth (only when `on`): top = points along its upper edge (start to end);
 *                      the hem is torn into strips that hang along o.hang [x, y] by about o.len, o.n strips.
 *                      o.far = shaded far-side colours, o.folds = [[x0, y0, x1, y1], ...] fold lines,
 *                      o.holes = small shapes torn out of it, showing colour o.under (the shell behind)
 */

const CAMO = (() => {
  const dark = (L, k) =>
    L.map((h) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join(""));
  // each list: bright edge, light, base, shadow, deep shadow
  const GREY = ["#8e918a", "#66695f", "#4f524b", "#3b3d38", "#282a26"], // paint daubs on the armour
    MOSS = ["#7a8c56", "#56683c", "#42512e", "#313c22", "#212916"],
    CLOTH = ["#a3ab78", "#7f8a57", "#646f43", "#4b5432", "#323920"], // olive cloth
    DKCLOTH = ["#6f7f4e", "#53633a", "#3f4e2c", "#2f3a20", "#1f2715"], // dark green blotches
    BROWN = ["#9c8a5c", "#7a6a43", "#5f5233", "#463c25", "#2e2718"]; // brown blotches
  return { GREY, MOSS, CLOTH, DKCLOTH, BROWN, FGREY: dark(GREY, 0.7), FMOSS: dark(MOSS, 0.7), FCLOTH: dark(CLOTH, 0.72), FDKCLOTH: dark(DKCLOTH, 0.72), FBROWN: dark(BROWN, 0.72) };
})();

function camoHash(n) {
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
// smooth blobby noise 0-1: two layers of value noise; size = blob size in pixels
function camoNoise(x, y, seed, size) {
  const layer = (sz, sd) => {
    const fx = x / sz + sd * 3.17,
      fy = y / sz + sd * 1.93,
      ix = Math.floor(fx),
      iy = Math.floor(fy),
      u = fx - ix,
      v = fy - iy,
      e = (t) => t * t * (3 - 2 * t),
      r = (a, b) => camoHash(a * 374761393 + b * 668265263 + sd * 1442695),
      top = r(ix, iy) + (r(ix + 1, iy) - r(ix, iy)) * e(u),
      bot = r(ix, iy + 1) + (r(ix + 1, iy + 1) - r(ix, iy + 1)) * e(u);
    return top + (bot - top) * e(v);
  };
  return layer(size, seed) * 0.7 + layer(size * 0.5, seed + 31) * 0.3;
}

function makeCamo(P, on, nearBlack, farBlack, grain = 1) { // grain = size of the splotches (bigger for the boss)
  let n = 0; // plates painted so far in this frame: gives each plate its own pattern, the same every frame
  const begin = (scale) => {
    n = 0;
    P.begin(scale);
  };
  if (!on) return { begin, plate: P.plate, cloth: () => {} };
  const plate = (pts, cols, o = {}) => {
    P.plate(pts, cols, o);
    n++;
    const far = farBlack.includes(cols);
    if (o.alpha || !(far || nearBlack.includes(cols))) return;
    const sd = n * 7 + 3;
    // grey and green daubs: about a third of the armour each, the black shows through between them
    P.stain(pts, (x, y) => {
      const v = camoNoise(x, y, sd, 2.4 * grain);
      return v < 0.37 ? (far ? CAMO.FGREY : CAMO.GREY) : v > 0.63 ? (far ? CAMO.FMOSS : CAMO.MOSS) : null;
    });
  };
  // a torn hem: from the last top point back to the first, with strips hanging along `hang`
  function rag(top, hang, len, strips, sd) {
    const [x0, y0] = top[0],
      [x1, y1] = top[top.length - 1],
      out = [],
      N = strips * 2;
    for (let i = 0; i <= N; i++) {
      const t = 1 - i / N,
        bx = x0 + (x1 - x0) * t,
        by = y0 + (y1 - y0) * t,
        h = i % 2 ? len * (0.55 + 0.45 * camoHash(sd * 97 + i)) : len * (0.1 + 0.2 * camoHash(sd * 53 + i));
      out.push([bx + hang[0] * h, by + hang[1] * h]);
    }
    return out;
  }
  function cloth(top, o = {}) {
    const sd = ++n * 11 + 5,
      pts = [...top, ...rag(top, o.hang || [0, 1], o.len || 8, o.n || 5, sd)],
      far = !!o.far;
    P.plate(pts, far ? CAMO.FCLOTH : CAMO.CLOTH, { l: 1, d: 2, cast: 1 });
    P.stain(pts, (x, y) => {
      const v = camoNoise(x, y, sd, 3 * grain);
      return v < 0.36 ? (far ? CAMO.FDKCLOTH : CAMO.DKCLOTH) : v > 0.68 ? (far ? CAMO.FBROWN : CAMO.BROWN) : null;
    });
    // tears in the cloth, with the bug's shell showing through (o.under = colour behind)
    for (const h of o.holes || []) P.patch(h, o.under);
    for (const [a, b, c, d] of o.folds || []) P.line(a, b, c, d, (far ? CAMO.FDKCLOTH : CAMO.DKCLOTH)[4]); // folds
    // a few loose threads and a frayed light edge along the top
    for (let i = 1; i < top.length; i++) {
      const [a, b] = top[i - 1], [c, d] = top[i];
      P.line(a + (c - a) * 0.2, b + (d - b) * 0.2 + 1, a + (c - a) * 0.5, b + (d - b) * 0.5 + 1, (far ? CAMO.FCLOTH : CAMO.CLOTH)[0]);
    }
  }
  return { begin, plate, cloth };
}
