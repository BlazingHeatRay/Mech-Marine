/*
 * bunker-works.js — what the Hive Bunker is for (Dec 22 2026).
 *
 * It was an ore mine and refinery. The hive took it over and made it an orbital cannon base. So:
 *   ore rooms (low infection):    conveyor belts, rail lines with hopper carts, bucket lines, silos, chutes, crushers, furnaces
 *   hive rooms (high infection):  the same old lines, dead and overgrown or put to work for the guns: shells on racks, belts
 *                                 and carts, hoists up to the cannons, coils; eggs, cocoons, sleeping cells and crops
 *
 * It is scenery only: nothing here collides or hurts. It is kept darker than the platforms so it can't be mistaken for one.
 * WORKS lists the pieces of each room, in tiles. A line (belt, rail, buckets) that meets rock is cut there by itself.
 *
 * BunkerWorks.bake(g, r, x0, y0, x1, y1)  the parts that stand still, painted into the room's picture (terrain.js)
 * BunkerWorks.draw(r, t, cx, cy)          the parts that move, over the walls and behind everything alive
 * BunkerWorks.far(t, cx, cy, r)           lines far away in the background (called by drawHive)
 * BunkerWorks.fore(r, t, cx, cy, game)    near-black shapes in front of everything, seen through near the marine and bugs
 */

// Pieces: k = kind, x, y = tile. For things that stand, y is the floor row under them; for lines, the row they run on.
//   belt  { w, legs, dir, load: "ore" | "shell", dead }     rail { w, n carts, dir, load, dead, legs }     buckets { w, dir }
//   silo { h }  chute { h }  crusher  furnace  heap { w }  ingots { w }  press  wreck (an overgrown cart)
//   shells { w }  hoist { h, load }  coil { h }  eggs { w }  pods { w } (hang from y)  cells { w, h }  crops { w }  tube { to: [x, y] }
const WORKS = {
  h1: [
    { k: "belt", x: 14, y: 21, w: 74, legs: 11, dir: 1 }, { k: "silo", x: 40, y: 20, h: 9 }, { k: "rail", x: 92, y: 18, w: 120, n: 7, dir: -1, legs: 14 },
    { k: "silo", x: 130, y: 17, h: 8 }, { k: "buckets", x: 214, y: 16, w: 78, dir: 1 }, { k: "belt", x: 222, y: 22, w: 66, legs: 10, dir: -1 }, { k: "chute", x: 256, y: 12, h: 10 },
    { k: "rail", x: 292, y: 20, w: 94, n: 6, dir: 1, legs: 12 }, { k: "silo", x: 340, y: 19, h: 8 }, { k: "ingots", x: 6, y: 27, w: 5 },
  ],
  h2: [
    { k: "hoist", x: 14, y: 12, h: 92, load: "shell" }, { k: "hoist", x: 14, y: 112, h: 118, load: "ore" }, { k: "rail", x: 1, y: 40, w: 28, n: 2, dir: 1, load: "shell" },
    { k: "belt", x: 1, y: 60, w: 28, dead: 1 }, { k: "rail", x: 1, y: 92, w: 28, n: 1, dir: -1, load: "shell" }, { k: "belt", x: 1, y: 122, w: 28, dir: 1 }, { k: "rail", x: 1, y: 142, w: 28, n: 2, dir: -1 },
    { k: "belt", x: 1, y: 156, w: 28, dir: -1 }, { k: "rail", x: 1, y: 186, w: 28, n: 2, dir: 1 }, { k: "belt", x: 1, y: 200, w: 28, dir: 1 }, { k: "rail", x: 1, y: 222, w: 28, n: 2, dir: -1 },
    { k: "pods", x: 2, y: 28, w: 5 }, { k: "eggs", x: 2, y: 77, w: 3 }, { k: "ingots", x: 24, y: 167, w: 4 }, { k: "eggs", x: 2, y: 207, w: 3 },
  ],
  h3: [
    { k: "buckets", x: 13, y: 4, w: 48, dir: 1 }, { k: "heap", x: 33, y: 17, w: 13 }, { k: "chute", x: 38, y: 5, h: 9 }, { k: "belt", x: 1, y: 25, w: 64, legs: 8, dir: 1 },
    { k: "silo", x: 40, y: 24, h: 5 }, { k: "rail", x: 1, y: 40, w: 78, n: 5, dir: -1 }, { k: "heap", x: 27, y: 49, w: 8 }, { k: "belt", x: 14, y: 57, w: 50, legs: 8, dir: -1 },
    { k: "crusher", x: 34, y: 56 }, { k: "rail", x: 1, y: 70, w: 78, n: 5, dir: 1 }, { k: "heap", x: 44, y: 77, w: 12 }, { k: "ingots", x: 8, y: 77, w: 8 },
  ],
  h11: [
    { k: "furnace", x: 3, y: 27 }, { k: "silo", x: 22, y: 9, h: 8 }, { k: "chute", x: 25, y: 9, h: 3 }, { k: "crusher", x: 23, y: 17 }, { k: "belt", x: 19, y: 18, w: 15, dir: 1 },
    { k: "rail", x: 39, y: 7, w: 19, n: 2, dir: 1 }, { k: "belt", x: 39, y: 18, w: 19, dir: 1 }, { k: "furnace", x: 72, y: 27 }, { k: "rail", x: 63, y: 6, w: 16, n: 2, dir: -1 }, { k: "chute", x: 67, y: 7, h: 8 },
    { k: "ingots", x: 28, y: 27, w: 8 }, { k: "heap", x: 38, y: 27, w: 8 },
  ],
  h12: [
    { k: "rail", x: 21, y: 18, w: 108, n: 8, dir: 1, legs: 58 }, { k: "belt", x: 54, y: 32, w: 74, legs: 44, dir: -1 }, { k: "buckets", x: 21, y: 46, w: 108, dir: 1 }, { k: "chute", x: 54, y: 33, h: 34 },
    { k: "heap", x: 47, y: 76, w: 28 }, { k: "heap", x: 100, y: 76, w: 22 }, { k: "silo", x: 74, y: 31, h: 11 }, { k: "silo", x: 104, y: 31, h: 11 }, { k: "ingots", x: 2, y: 76, w: 16 },
    { k: "rail", x: 1, y: 56, w: 20, n: 2, dir: -1 }, { k: "ingots", x: 28, y: 76, w: 10 }, { k: "wreck", x: 80, y: 76 }, { k: "buckets", x: 1, y: 27, w: 128, dir: -1 },
  ],
  h4: [
    { k: "shells", x: 48, y: 27, w: 8 }, { k: "shells", x: 60, y: 27, w: 8 }, { k: "shells", x: 23, y: 37, w: 24 }, { k: "shells", x: 53, y: 37, w: 7 }, { k: "hoist", x: 14, y: 1, h: 27, load: "shell" },
    { k: "belt", x: 1, y: 20, w: 38, dead: 1 }, { k: "rail", x: 39, y: 20, w: 40, n: 3, dir: -1, load: "shell" }, { k: "wreck", x: 67, y: 37 }, { k: "eggs", x: 73, y: 37, w: 4 }, { k: "pods", x: 42, y: 1, w: 30 }, { k: "pods", x: 42, y: 15, w: 14 }, { k: "eggs", x: 40, y: 27, w: 4 }, { k: "tube", x: 38, y: 29, to: [24, 35] },
  ],
  h7: [
    { k: "rail", x: 1, y: 9, w: 64, n: 4, dir: 1, load: "shell" }, { k: "shells", x: 24, y: 27, w: 6 }, { k: "shells", x: 1, y: 27, w: 4 }, { k: "shells", x: 72, y: 27, w: 7 }, { k: "hoist", x: 45, y: 1, h: 36, load: "shell" },
    { k: "belt", x: 1, y: 18, w: 28, dead: 1 }, { k: "eggs", x: 35, y: 39, w: 5 }, { k: "wreck", x: 52, y: 39 }, { k: "pods", x: 34, y: 1, w: 9 },
  ],
  h9: [
    { k: "rail", x: 1, y: 8, w: 54, n: 3, dir: -1, load: "shell" }, { k: "belt", x: 1, y: 17, w: 54, dead: 1 }, { k: "shells", x: 6, y: 25, w: 12 }, { k: "shells", x: 13, y: 33, w: 12 }, { k: "shells", x: 19, y: 41, w: 7 },
    { k: "shells", x: 44, y: 25, w: 8 }, { k: "shells", x: 44, y: 33, w: 8 }, { k: "eggs", x: 6, y: 49, w: 8 }, { k: "wreck", x: 20, y: 49 }, { k: "shells", x: 40, y: 49, w: 12 }, { k: "hoist", x: 65, y: 1, h: 47, load: "shell" }, { k: "pods", x: 26, y: 1, w: 20 },
  ],
  h5: [{ k: "coil", x: 33, y: 29, h: 19 }, { k: "hoist", x: 21, y: 7, h: 21, load: "shell" }, { k: "shells", x: 27, y: 29, w: 5 }, { k: "eggs", x: 18, y: 29, w: 3 }, { k: "tube", x: 33, y: 12, to: [19, 18] }, { k: "pods", x: 26, y: 6, w: 6 }],
  h8: [{ k: "coil", x: 19, y: 29, h: 19 }, { k: "hoist", x: 35, y: 7, h: 21, load: "shell" }, { k: "shells", x: 28, y: 29, w: 6 }, { k: "tube", x: 34, y: 10, to: [20, 20] }, { k: "pods", x: 25, y: 6, w: 8 }, { k: "wreck", x: 22, y: 29 }],
  h10: [{ k: "coil", x: 34, y: 29, h: 17 }, { k: "coil", x: 19, y: 29, h: 14 }, { k: "hoist", x: 27, y: 7, h: 21, load: "shell" }, { k: "shells", x: 29, y: 29, w: 4 }, { k: "tube", x: 33, y: 13, to: [20, 16] }, { k: "eggs", x: 36, y: 29, w: 2 }],
  h6: [
    { k: "rail", x: 1, y: 15, w: 69, n: 5, dir: 1 }, { k: "chute", x: 64, y: 16, h: 26 }, { k: "belt", x: 61, y: 50, w: 80, legs: 7, dir: 1, load: "shell" }, { k: "press", x: 66, y: 49 }, { k: "press", x: 88, y: 49 }, { k: "press", x: 110, y: 49 },
    { k: "belt", x: 76, y: 22, w: 16, dead: 1 }, { k: "belt", x: 98, y: 30, w: 16, dead: 1 }, { k: "pods", x: 77, y: 1, w: 14 }, { k: "pods", x: 99, y: 1, w: 14 }, { k: "hoist", x: 122, y: 1, h: 47, load: "shell" },
    { k: "shells", x: 3, y: 57, w: 22 }, { k: "rail", x: 1, y: 38, w: 28, n: 2, dir: -1, load: "shell" }, { k: "shells", x: 156, y: 57, w: 11 }, { k: "eggs", x: 128, y: 57, w: 8 }, { k: "eggs", x: 152, y: 33, w: 7 }, { k: "wreck", x: 40, y: 69 }, { k: "shells", x: 46, y: 69, w: 9 },
  ],
  h13: [
    ...[33, 50, 66, 82, 98, 114, 130, 142].map((x) => ({ k: "crops", x, y: 17, w: 5 })), { k: "crops", x: 2, y: 29, w: 11 }, { k: "crops", x: 18, y: 29, w: 5 }, { k: "belt", x: 32, y: 9, w: 117, dir: -1, load: "egg" },
    { k: "tube", x: 2, y: 6, to: [30, 14] }, { k: "tube", x: 60, y: 5, to: [71, 12] }, { k: "tube", x: 100, y: 5, to: [92, 12] }, { k: "pods", x: 40, y: 5, w: 12 }, { k: "pods", x: 104, y: 5, w: 16 }, { k: "eggs", x: 24, y: 29, w: 4 },
  ],
  h14: [
    { k: "cells", x: 2, y: 8, w: 10, h: 12 }, { k: "cells", x: 16, y: 24, w: 12, h: 14 }, { k: "cells", x: 2, y: 40, w: 12, h: 16 }, { k: "cells", x: 15, y: 58, w: 13, h: 12 }, { k: "cells", x: 3, y: 74, w: 12, h: 16 }, { k: "cells", x: 14, y: 76, w: 14, h: 18 }, { k: "cells", x: 18, y: 6, w: 10, h: 12 }, { k: "cells", x: 14, y: 42, w: 14, h: 10 },
    { k: "pods", x: 14, y: 1, w: 13 }, { k: "eggs", x: 2, y: 99, w: 5 }, { k: "tube", x: 1, y: 22, to: [16, 39] }, { k: "tube", x: 28, y: 52, to: [13, 73] }, { k: "wreck", x: 21, y: 99 },
  ],
  h15: [
    { k: "eggs", x: 27, y: 16, w: 3 }, { k: "eggs", x: 37, y: 16, w: 3 }, { k: "eggs", x: 47, y: 16, w: 3 }, { k: "eggs", x: 3, y: 17, w: 7 }, { k: "eggs", x: 14, y: 17, w: 5 }, { k: "eggs", x: 52, y: 17, w: 5 },
    { k: "tube", x: 22, y: 1, to: [28, 13] }, { k: "tube", x: 42, y: 1, to: [38, 13] }, { k: "tube", x: 54, y: 1, to: [48, 13] }, { k: "pods", x: 27, y: 1, w: 24 }, { k: "belt", x: 1, y: 8, w: 24, dir: 1, load: "egg" },
  ],
  h16: [
    { k: "eggs", x: 2, y: 67, w: 11 }, { k: "eggs", x: 19, y: 67, w: 10 }, { k: "eggs", x: 45, y: 67, w: 15 }, { k: "eggs", x: 63, y: 67, w: 14 }, { k: "eggs", x: 66, y: 47, w: 7 }, { k: "pods", x: 10, y: 14, w: 9 }, { k: "pods", x: 32, y: 22, w: 13 }, { k: "pods", x: 56, y: 11, w: 7 },
    { k: "tube", x: 14, y: 15, to: [8, 60] }, { k: "tube", x: 36, y: 23, to: [24, 60] }, { k: "tube", x: 41, y: 23, to: [52, 60] }, { k: "tube", x: 59, y: 12, to: [70, 42] }, { k: "cells", x: 2, y: 24, w: 10, h: 12 }, { k: "cells", x: 64, y: 14, w: 14, h: 12 }, { k: "belt", x: 1, y: 44, w: 58, dead: 1 },
  ],
};

const BunkerWorks = (() => {
  const T = TILE;
  // Colours: [dark edge, shade, base, light]. A mode scales them: in the room, far away, or a near-black front shape.
  const MODES = { room: 0.66, far: 0.36, fore: 0.13 };
  const C = {
    ink: [9, 10, 10], steel: [74, 82, 86], steelD: [42, 48, 51], steelL: [112, 121, 124], rust: [120, 70, 38], rustD: [74, 44, 26], rustL: [158, 98, 54],
    ore: [92, 76, 62], oreD: [56, 47, 40], oreL: [128, 106, 84], glint: [226, 142, 70], shell: [86, 88, 80], shellD: [50, 53, 49], shellL: [132, 134, 120], brass: [150, 112, 40], brassL: [196, 152, 62],
    chit: [44, 54, 38], chitD: [18, 23, 16], chitL: [72, 92, 58], glow: [120, 255, 110], glowD: [44, 150, 60], egg: [92, 150, 74], eggL: [190, 255, 150], hot: [255, 150, 50],
  };
  // A small painter for one place and mode: b = box, p = shape
  function pen(g, ox, oy, mode = "room") {
    const m = MODES[mode], css = (c, k = 1) => {
      const q = C[c], lit = c === "glow" || c === "eggL" || c === "hot" || c === "glint" ? (mode === "fore" ? 1.6 : mode === "far" ? 1.7 : 1.4) : 1;
      return `rgb(${q.map((v) => Math.min(255, Math.round(v * m * k * lit)))})`;
    };
    return {
      b: (x, y, w, h, c, k) => ((g.fillStyle = css(c, k)), g.fillRect(ox + x, oy + y, w, h)),
      p: (P, c, k) => ((g.fillStyle = css(c, k)), pixelPoly(g, P.map(([x, y]) => [ox + x, oy + y]))),
    };
  }

  // ---------- small things that move: painted once per mode ----------
  const cache = {};
  function sprite(name, mode = "room") {
    const key = name + mode;
    if (cache[key]) return cache[key];
    const [w, h, paint] = ART[name], c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(pen(c.getContext("2d"), 0, 0, mode));
    return (cache[key] = c);
  }
  function lumps(q, x, y, w, n, seed) {
    // a mound of ore: n rows of chunks, coppery glints in some
    for (let j = 0; j < n; j++) {
      const half = (w / 2) * Math.sqrt((j + 1) / n);
      for (let i = -half; i < half - 3; i += 6) {
        const h = hsh(seed + j * 131 + Math.round(i) * 17), s = 6 + (h % 3) * 2, X = ev(x + w / 2 + i), Y = ev(y + j * 5 - (h % 4));
        q.b(X, Y, s, 6, "oreD");
        q.b(X, Y, s - 2, 4, h % 4 ? "ore" : "oreL");
        if (h % 7 === 0) q.b(X + 2, Y, 2, 2, "glint");
      }
    }
  }
  function cartBody(q, dead) {
    q.p([[2, 14], [54, 14], [46, 36], [10, 36]], "ink");
    q.p([[4, 16], [52, 16], [45, 34], [11, 34]], dead ? "rustD" : "rust");
    q.b(4, 14, 48, 4, dead ? "rust" : "rustL");
    for (const x of [16, 27, 38]) q.b(x, 18, 2, 16, "rustD");
    q.b(8, 36, 40, 4, "ink");
    q.b(10, 36, 36, 2, "steelD");
    for (const x of [10, 36]) q.b(x, 38, 10, 10, "ink"), q.b(x + 2, 40, 6, 6, "steel"), q.b(x + 4, 42, 2, 2, "ink");
    q.b(0, 34, 6, 4, "steelD");
    q.b(50, 34, 6, 4, "steelD");
  }
  function shellAt(q, x, y, s = 1) {
    // an orbital cannon shell, standing, y = its foot: 14 wide, 38 tall
    q.p([[x, y], [x, y - 24], [x + 3, y - 32], [x + 7, y - 38], [x + 11, y - 32], [x + 14, y - 24], [x + 14, y]], "ink");
    q.p([[x + 2, y - 2], [x + 2, y - 24], [x + 7, y - 36], [x + 12, y - 24], [x + 12, y - 2]], "shell");
    q.b(x + 2, y - 24, 2, 22, "shellL");
    q.b(x + 10, y - 24, 2, 22, "shellD");
    q.b(x + 2, y - 8, 10, 4, "brass");
    q.b(x + 2, y - 8, 4, 2, "brassL");
    q.b(x + 2, y - 22, 10, 2, "chitD");
    q.b(x + 6, y - 22, 2, 2, "glow"); // the hive's mark on it
  }
  // a smooth egg, broad at the foot, in 2-pixel rows; y = the ground under it
  function eggAt(q, x, y, w, open) {
    const h = ev(w * 1.4), m = w / 2, half = (u) => m * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.84)) ** 0.62 * (1 - u * 0.22); // u: 0 foot .. 1 top
    for (let k = 0; k < h; k += 2) {
      const u = k / h, a = Math.max(2, half(u)), Y = y - k - 2, X = x + m;
      q.b(ev(X - a), Y, Math.max(2, ev(a * 2)), 2, "ink");
      if (k < 2 || k > h - 6) continue;
      q.b(ev(X - a) + 2, Y, Math.max(0, ev(a * 2) - 4), 2, "chit");
      q.b(ev(X - a) + 2, Y, 2, 2, "chitL");
      if (u > 0.2 && u < 0.82) {
        const g = ev(a * 1.05) - 2; // the glowing sac inside
        q.b(ev(X - g / 2), Y, g, 2, open ? "ink" : u > 0.42 && u < 0.62 ? "egg" : "glowD", open ? 1 : 0.8);
      }
    }
    if (!open) q.b(ev(x + m) - 2, ev(y - h * 0.58), 4, 4, "eggL");
    else q.p([[x + m * 0.5, y - h * 0.9], [x + m * 0.2, y - h * 1.08], [x + m, y - h * 0.86], [x + m * 1.8, y - h * 1.08], [x + m * 1.5, y - h * 0.9]], "chitL"); // hatched: its tip peeled open
  }
  const ART = {
    cartOre: [56, 48, (q) => (lumps(q, 7, 4, 42, 3, 5), cartBody(q))],
    cartEmpty: [56, 48, (q) => cartBody(q)],
    cartShell: [56, 60, (q) => {
      for (const x of [10, 22, 34]) shellAt(q, x, 44); // (their feet are hidden in the cart)
      const g = { b: (x, y, w, h, c) => q.b(x, y + 12, w, h, c), p: (P, c) => q.p(P.map(([x, y]) => [x, y + 12]), c) };
      cartBody(g, true);
      q.p([[2, 26], [18, 26], [14, 40], [6, 46]], "chitD"); // growth over its side
      q.p([[4, 28], [15, 28], [12, 37], [7, 42]], "chit");
      q.b(8, 32, 2, 2, "glow");
    }],
    bucket: [36, 52, (q) => {
      q.b(16, 0, 4, 18, "ink");
      q.b(10, 0, 16, 6, "ink");
      q.b(12, 2, 4, 2, "steelL");
      q.b(20, 2, 4, 2, "steelL");
      q.p([[4, 18], [32, 18], [32, 16], [4, 16]], "steelD");
      lumps(q, 7, 20, 22, 2, 9);
      q.p([[2, 26], [34, 26], [28, 50], [8, 50]], "ink");
      q.p([[4, 28], [32, 28], [27, 48], [9, 48]], "steelD");
      q.b(4, 26, 28, 2, "steel");
      q.b(2, 16, 2, 14, "steelD");
      q.b(32, 16, 2, 14, "steelD");
    }],
    shell: [14, 38, (q) => shellAt(q, 0, 38)],
    egg: [20, 28, (q) => eggAt(q, 0, 28, 20)],
    lump0: [14, 10, (q) => (q.b(0, 2, 14, 8, "ink"), q.b(2, 2, 10, 6, "ore"), q.b(4, 0, 6, 4, "oreL"), q.b(6, 4, 2, 2, "glint"))],
    lump1: [18, 14, (q) => (q.b(0, 4, 18, 10, "ink"), q.b(2, 4, 14, 8, "oreD"), q.b(4, 0, 8, 8, "ore"), q.b(4, 0, 6, 2, "oreL"))],
    lump2: [10, 8, (q) => (q.b(0, 0, 10, 8, "ink"), q.b(2, 0, 6, 6, "ore"), q.b(2, 0, 4, 2, "oreL"))],
  };

  // ---------- things that stand still ----------
  function growth(q, x, y, w, seed) {
    // chitin crawling over a dead machine, with drips
    for (let i = 0; i < w; i += 8) {
      const h = hsh(seed + i * 37);
      if (h % 5 < 2) continue;
      const d = 4 + (h % 4) * 4;
      q.b(x + i, y - 4, 10, 8, "chitD");
      q.b(x + i, y - 4, 8, 4, "chit");
      q.b(x + i + 2, y + 4, 4, d, "chitD");
      if (h % 3 === 0) q.b(x + i + 2, y + 2 + d, 4, 4, "glow");
    }
  }
  function legs(q, w, n) {
    // trestles down to the floor, crossed with bars
    for (let x = 32; x < w - 8; x += 256) {
      q.b(x, 10, 8, n * T - 10, "ink");
      q.b(x + 2, 10, 4, n * T - 10, "steelD");
      q.b(x + 48, 10, 8, n * T - 10, "ink");
      q.b(x + 50, 10, 4, n * T - 10, "steelD");
      for (let y = 20; y < n * T - 44; y += 52) for (let k = 0; k < 44; k += 4) q.b(x + 6 + k, y + k, 4, 4, "steelD", 0.7), q.b(x + 46 - k, y + k, 4, 4, "steelD", 0.7);
    }
  }
  function brackets(q, w, y) {
    for (let x = 48; x < w - 20; x += 160) {
      q.b(x, y, 6, 34, "ink");
      q.b(x + 2, y, 2, 32, "steelD");
      for (let k = 0; k < 24; k += 4) q.b(x + 6 + k, y + 26 - k, 4, 4, "steelD");
    }
  }
  const STILL = {
    belt(q, o, w) {
      if (o.legs) legs(q, w, o.legs);
      else brackets(q, w, 14);
      q.b(0, 0, w, 16, "ink");
      q.b(0, 2, w, 4, "steelD");
      q.b(0, 12, w, 2, "steelD");
      for (let x = 6; x < w - 8; x += 24) q.b(x, 5, 8, 8, "steelD"), q.b(x + 2, 7, 4, 4, "steel");
      if (o.dead) growth(q, 0, 2, w, o.x * 91 + o.y);
    },
    rail(q, o, w) {
      if (o.legs) legs(q, w, o.legs);
      else brackets(q, w, 8);
      q.b(0, 0, w, 10, "ink");
      q.b(0, 0, w, 2, "steel");
      q.b(0, 6, w, 2, "rustD");
      for (let x = 4; x < w; x += 20) q.b(x, 2, 8, 6, "rustD");
      if (o.load === "shell") growth(q, 0, 8, w, o.x * 77 + o.y);
    },
    buckets(q, o, w) {
      q.b(0, 0, w, 4, "ink");
      q.b(0, 0, w, 2, "steelD");
      for (let x = 60; x < w; x += 320) q.b(x, -14, 20, 18, "ink"), q.b(x + 2, -12, 16, 4, "steelD"), q.b(x + 6, -4, 8, 6, "steel");
    },
    silo(q, o) {
      // y = the row its mouth pours onto
      const h = o.h * T, w = 160;
      q.p([[0, -h], [w, -h], [w, -70], [96, -22], [64, -22], [0, -70]], "ink");
      q.p([[4, 4 - h], [w - 4, 4 - h], [w - 4, -72], [94, -26], [66, -26], [4, -72]], "steelD");
      q.b(4, 4 - h, 10, h - 76, "steel");
      for (let y = 30 - h; y < -76; y += 40) q.b(4, y, w - 8, 4, "ink"), q.b(4, y + 4, w - 8, 2, "steel");
      q.b(40, 44 - h, 80, 24, "rustD");
      q.b(40, 44 - h, 80, 2, "rust");
      lumps(q, 14, -h - 14, 132, 4, o.x);
      q.b(66, -26, 28, 12, "ink");
      q.b(68, -24, 24, 8, "steel");
    },
    chute(q, o) {
      q.p([[-8, 0], [40, 0], [28, 26], [4, 26]], "ink");
      q.p([[-4, 2], [36, 2], [26, 24], [6, 24]], "steelD");
      q.b(-4, 2, 40, 2, "steel");
    },
    crusher(q) {
      q.b(0, -96, 160, 96, "ink");
      q.b(4, -92, 152, 88, "steelD");
      q.p([[24, -92], [136, -92], [104, -40], [56, -40]], "ink");
      q.b(4, -92, 152, 4, "steel");
      for (const x of [10, 146]) for (const y of [-80, -52, -24]) q.b(x, y, 4, 4, "steelL");
      q.b(14, -30, 132, 6, "rust");
      for (let x = 16; x < 144; x += 16) q.b(x, -30, 8, 6, "ink");
    },
    furnace(q) {
      // a smelter: brick stack, glowing door, a pipe up
      q.b(18, -330, 44, 130, "ink");
      q.b(22, -330, 36, 130, "steelD");
      q.b(22, -330, 6, 130, "steel");
      for (let y = -310; y < -210; y += 32) q.b(18, y, 44, 6, "rustD");
      q.p([[0, 0], [0, -150], [18, -210], [62, -210], [190, -150], [190, 0]], "ink");
      q.p([[4, -2], [4, -148], [22, -204], [60, -204], [186, -146], [186, -2]], "rustD");
      for (let y = -140; y < -4; y += 14) for (let x = 6 + ((y / 14) & 1 ? 0 : 12); x < 176; x += 24) q.b(x, y, 20, 2, "ink", 0.8), q.b(x, y, 2, 12, "ink", 0.8);
      q.b(40, -104, 110, 76, "ink");
      q.b(4, -150, 182, 6, "steelD");
      q.b(4, -20, 182, 6, "steelD");
    },
    heap(q, o, w) {
      const h = Math.min(130, w * 0.34);
      q.p([[0, 0], [w * 0.14, -h * 0.45], [w * 0.34, -h * 0.86], [w * 0.5, -h], [w * 0.7, -h * 0.74], [w * 0.88, -h * 0.34], [w, 0]], "oreD", 0.75);
      for (let y = -h; y < -4; y += 7) {
        const k = 1 + y / h, half = (w / 2) * (0.06 + 0.92 * k);
        for (let x = -half; x < half - 6; x += 11) {
          const s = hsh(o.x * 7 + Math.round(x) * 31 + Math.round(y) * 17), z = 6 + (s % 4) * 2, X = ev(w / 2 + x + (s % 5)), Y = ev(y + ((s >> 3) % 5));
          q.b(X, Y, z, z - 2, "oreD");
          q.b(X, Y, z - 2, z - 4, (s >> 2) % 4 ? "ore" : "oreL");
          if (s % 23 === 0) q.b(X + 2, Y + 2, 2, 2, "glint");
        }
      }
    },
    ingots(q, o, w) {
      for (let r = 0; r < 4; r++)
        for (let x = r * 14 + 4; x < w - 28 - r * 14; x += 30) {
          if (hsh(o.x + r * 7 + x) % 9 === 0 && r === 3) continue;
          q.p([[x, -r * 12], [x + 3, -r * 12 - 12], [x + 25, -r * 12 - 12], [x + 28, -r * 12]], "ink");
          q.p([[x + 2, -r * 12 - 2], [x + 5, -r * 12 - 10], [x + 23, -r * 12 - 10], [x + 26, -r * 12 - 2]], "rust");
          q.b(x + 5, -r * 12 - 10, 18, 2, "rustL");
        }
    },
    press(q) {
      // a stamping press over a belt: the hive has it making shells
      q.b(0, -150, 14, 150, "ink");
      q.b(2, -150, 8, 150, "steelD");
      q.b(98, -150, 14, 150, "ink");
      q.b(100, -150, 8, 150, "steelD");
      q.b(-6, -176, 124, 36, "ink");
      q.b(-2, -172, 116, 28, "steelD");
      q.b(-2, -172, 116, 4, "steel");
      growth(q, 0, -142, 110, 7);
    },
    wreck(q, o) {
      const g = { b: (x, y, w, h, c) => q.b(x, y - 46, w, h, c), p: (P, c) => q.p(P.map(([x, y]) => [x, y - 44 + x * 0.1]), c) };
      cartBody(g, true);
      q.p([[22, 0], [26, -34], [44, -42], [60, -26], [64, 0]], "chitD");
      q.p([[26, -2], [30, -30], [44, -37], [56, -24], [60, -2]], "chit");
      for (const [x, y] of [[34, -26], [46, -18], [38, -10], [52, -8]]) q.b(x, y, 4, 4, "glow");
    },
    shells(q, o, w) {
      // shells standing in a chitin cradle grown over an old ore rack
      q.b(0, -52, w, 4, "steelD");
      for (let x = 0; x <= w - 6; x += 96) q.b(x, -58, 6, 58, "ink"), q.b(x + 2, -58, 2, 58, "steelD");
      for (let x = 10; x < w - 18; x += 20) if (hsh(o.x * 3 + x * 7 + o.y) % 8) shellAt(q, x, -6);
      for (let x = 0; x < w; x += 10) {
        const h = 10 + (hsh(o.x + x * 13) % 3) * 4;
        q.b(x, -h, 10, h, "chitD");
        q.b(x + 2, -h + 2, 6, h - 4, "chit");
        if (hsh(o.x + x) % 9 === 0) q.b(x + 4, -h + 4, 2, 2, "glow");
      }
    },
    hoist(q, o) {
      const h = o.h * T;
      for (const x of [0, 58]) q.b(x, 0, 8, h, "ink"), q.b(x + 2, 0, 4, h, o.load === "shell" ? "chit" : "steelD");
      for (let y = 20; y < h; y += 64) q.b(6, y, 54, 4, "ink"), q.b(6, y, 54, 2, o.load === "shell" ? "chitD" : "steelD");
      if (o.load === "shell") for (let y = 30; y < h; y += 46) q.b(-4, y, 14, 8, "chitD"), q.b(56, y + 20, 14, 8, "chitD");
    },
    coil(q, o) {
      const h = o.h * T;
      q.b(16, -h, 40, h, "ink");
      q.b(20, -h, 32, h, "steelD");
      q.b(20, -h, 6, h, "steel");
      for (let y = -h + 16; y < -20; y += 36) q.b(4, y, 64, 18, "ink"), q.b(6, y + 2, 60, 6, "steel"), q.b(6, y + 8, 60, 8, "chitD");
      q.p([[-8, 0], [6, -34], [66, -34], [80, 0]], "chitD");
      q.p([[-2, -2], [10, -30], [62, -30], [74, -2]], "chit");
    },
    eggs(q, o, w) {
      q.p([[0, 0], [w * 0.1, -8], [w * 0.5, -12], [w * 0.9, -8], [w, 0]], "chitD");
      for (const row of [1, 0])
        for (let x = 6 + row * 16; x < w - 26 - row * 8; x += 32) {
          const h = hsh(o.x * 5 + x * 11 + row), s = ev(20 + (h % 4) * 4 + row * 6);
          eggAt(q, ev(x + (h % 7)), -4 - row * 8, s, h % 11 === 0);
        }
      for (let x = 0; x < w; x += 12) if (hsh(o.x + x * 3) % 3) q.b(x, -6, 10, 6, "chit");
    },
    pods(q, o, w) {
      // cocoons on strands
      for (let x = 10; x < w - 20; x += 44) {
        const h = hsh(o.x * 13 + x * 7), l = 16 + (h % 6) * 14, s = 18 + ((h >> 3) % 3) * 4;
        if (h % 4 === 0) continue;
        q.b(x + s / 2 - 2, 0, 4, l, "chitD");
        q.p([[x, l + s * 0.8], [x + s * 0.3, l], [x + s * 0.7, l], [x + s, l + s * 0.8], [x + s * 0.7, l + s * 2], [x + s * 0.3, l + s * 2]], "ink");
        q.p([[x + 2, l + s * 0.8], [x + s * 0.35, l + 2], [x + s * 0.65, l + 2], [x + s - 2, l + s * 0.8], [x + s * 0.65, l + s * 2 - 2], [x + s * 0.35, l + s * 2 - 2]], "chit");
        q.b(x + s / 2 - 3, ev(l + s * 0.7), 6, 10, h % 3 ? "egg" : "chitD");
        for (let k = 8; k < s * 2 - 6; k += 8) q.b(x + 4, ev(l + k), s - 8, 2, "chitD");
      }
    },
    cells(q, o, w, h) {
      // honeycomb bunks: a bug sleeps in most of them
      eachCell(o, w, h, (x, y, s) => {
        const hex = (r) => [[x - r, y - r * 0.55], [x, y - r * 1.1], [x + r, y - r * 0.55], [x + r, y + r * 0.55], [x, y + r * 1.1], [x - r, y + r * 0.55]];
        q.p(hex(34), "ink");
        q.p(hex(32), "chitL", 0.8);
        q.p(hex(27), "chitD");
        q.p(hex(24), "ink");
        if (s % 5 === 0) return; // empty
        // a bug curled up asleep: striped abdomen tucked round, black back, spike blades folded flat
        for (let k = -18; k <= 18; k += 2) {
          const h2 = ev(Math.sqrt(18 * 18 - k * k) * 0.72);
          q.b(ev(x + k), ev(y + 6 - h2), 2, h2 * 2, "ink");
          if (h2 > 4) q.b(ev(x + k), ev(y + 8 - h2), 2, h2 * 2 - 4, k < 4 ? (((k + 18) >> 2) % 3 ? "brass" : "ink") : "shellD", 0.75);
        }
        q.p([[x + 2, y - 6], [x + 14, y - 2], [x + 19, y + 6], [x + 6, y + 8]], "shell", 0.8); // its head
        q.p([[x - 14, y - 2], [x + 4, y - 12], [x + 2, y - 6]], "shell", 0.9);
        q.p([[x - 18, y + 4], [x - 2, y - 7], [x - 6, y - 1]], "shell", 0.7);
      });
    },
    crops(q, o, w) {
      // the farm's old trays, now growing hive fungus
      q.b(0, -14, w, 14, "ink");
      q.b(2, -12, w - 4, 8, "steelD");
      q.b(2, -12, w - 4, 2, "steel");
      for (let x = 8; x < w - 8; x += 14) {
        const h = hsh(o.x * 17 + x * 5), l = 24 + (h % 5) * 8;
        q.b(x, -14 - l, 4, l, "chitD");
        q.b(x, -14 - l, 2, l, "chit");
        q.p([[x - 8, -12 - l], [x - 4, -22 - l], [x + 8, -22 - l], [x + 12, -12 - l]], "ink");
        q.p([[x - 6, -14 - l], [x - 3, -20 - l], [x + 7, -20 - l], [x + 10, -14 - l]], h % 3 ? "egg" : "chitL");
        if (h % 3) q.b(x, -18 - l, 4, 2, "eggL");
        if (h % 2) q.b(x - 6, -10 - (l >> 1), 6, 4, "chit");
      }
    },
    tube(q, o) {
      path(o, (x, y, k) => {
        q.b(x - 6, y - 6, 12, 12, "chitD");
        if (k % 3 === 0) q.b(x - 6, y - 4, 12, 4, "chitL", 0.8);
        else q.b(x - 4, y - 4, 6, 8, "chit");
      });
    },
  };
  function eachCell(o, w, h, fn) {
    for (let j = 0, y = 40; y < h - 34; y += 58, j++)
      for (let x = 38 + (j & 1) * 34; x < w - 34; x += 68) {
        const s = hsh(o.x * 31 + o.y * 7 + x * 13 + y * 5);
        if (s % 7) fn(x, y, s);
      }
  }
  function path(o, fn) {
    // a sagging tube from (x, y) to "to", in steps of about 8 px, relative to its start
    const X = (o.to[0] - o.x) * T, Y = (o.to[1] - o.y) * T, n = Math.ceil(Math.hypot(X, Y) / 8), sag = Math.min(90, Math.abs(X) * 0.4);
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      fn(ev(X * u + Math.sin(u * 9 + o.x) * 6), ev(Y * u + Math.sin(u * Math.PI) * sag * (Math.abs(X) > Math.abs(Y) ? 1 : 0.2)), k);
    }
  }

  // ---------- a room's pieces, worked out once ----------
  const LINES = { belt: 1, rail: 2, buckets: 2 };
  function pieces(r) {
    if (r.works) return r.works;
    const out = [], g = shownGrid(r), open = (x, y) => x >= 0 && y >= 0 && x < r.w && y < r.h && g[y * r.w + x] !== 1 && g[y * r.w + x] !== 2;
    for (const o of WORKS[r.id] || []) {
      if (!LINES[o.k]) {
        out.push(o);
        continue;
      }
      // cut a line where rock stands in its way
      let from = -1;
      for (let x = o.x; x <= o.x + o.w; x++) {
        const ok = x < o.x + o.w && open(x, o.y) && open(x, o.y + (o.k === "buckets" ? 1 : -1));
        if (ok && from < 0) from = x;
        if (!ok && from >= 0) {
          if (x - from > 2) out.push({ ...o, x: from, w: x - from, n: o.n && Math.max(1, Math.round((o.n * (x - from)) / o.w)) });
          from = -1;
        }
      }
    }
    return (r.works = out);
  }
  function bake(g, r, x0, y0, x1, y1) {
    const list = pieces(r);
    if (!list.length) return;
    const sg = shownGrid(r);
    g.save();
    g.beginPath();
    for (let j = Math.max(0, y0); j < Math.min(r.h, y1); j++)
      for (let i = Math.max(0, x0), a = -1; i <= Math.min(r.w, x1); i++) {
        const v = i < Math.min(r.w, x1) ? sg[j * r.w + i] : 1, ok = v === 0 || v === 3;
        if (ok && a < 0) a = i;
        if (!ok && a >= 0) g.rect(a * T, j * T, (i - a) * T, T), (a = -1);
      }
    g.clip(); // never over solid ground
    for (const o of list) STILL[o.k](pen(g, o.x * T, o.y * T), o, (o.w || 0) * T, (o.h || 0) * T);
    g.restore();
  }

  // ---------- what moves ----------
  function draw(r, t, cx, cy) {
    if (r.theme !== "hive") return;
    const seen = (x, y, w, h) => x < cx + VW && x + w > cx && y < cy + VH && y + h > cy;
    for (const o of pieces(r)) {
      const x = o.x * T, y = o.y * T, w = (o.w || 0) * T, dir = o.dir || 1;
      if (o.k === "belt" && !o.dead && seen(x, y - 40, w, 60)) {
        const v = (t * 46 * dir) % 96;
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.max(x, cx - 8), y - 44, Math.min(x + w, cx + VW + 8) - Math.max(x, cx - 8), 60);
        ctx.clip();
        ctx.fillStyle = "#4a5052";
        for (let q = Math.floor((cx - x) / 24) * 24 - 24; q < cx - x + VW + 24; q += 24) ctx.fillRect(ev(x + q + (((t * 46 * dir) % 24) + 24) % 24), y, 6, 2); // the belt's cleats
        const step = o.load ? 72 : 32, m = (((t * 46 * dir) % step) + step) % step, n0 = Math.floor((cx - x - m) / step) - 1, turn = Math.floor((t * 46 * dir) / step);
        for (let n = n0; n * step + m < cx - x + VW + 20; n++) {
          const h = hsh((n - turn) * 7919 + o.y * 31), s = o.load ? sprite(o.load) : sprite("lump" + (h % 3));
          if (h % 6 === 0) continue; // a gap
          ctx.drawImage(s, ev(x + n * step + m + (o.load ? 0 : h % 9)), y - s.height + 2);
        }
        ctx.restore();
      } else if (o.k === "rail" && seen(x, y - 60, w, 70)) {
        const L = w + 160, s = sprite(o.load === "shell" ? "cartShell" : "cartOre"), e = sprite("cartEmpty");
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.max(x, cx - 8), y - 60, Math.min(x + w, cx + VW + 8) - Math.max(x, cx - 8), 62);
        ctx.clip();
        for (let i = 0; i < o.n; i++) {
          // trains of two or three carts; a slight rattle
          const u = (((t * 74 + (i * L) / o.n) % L) + L) % L, k = dir > 0 ? u : L - u, len = 2 + (hsh(o.y + i) % 2);
          for (let c = 0; c < len; c++) {
            const X = ev(x - 80 + k - c * 58 * dir), img = !o.load && hsh(i * 7 + c + o.y) % 4 === 0 ? e : s;
            if (X > cx - 60 && X < cx + VW) ctx.drawImage(img, X, y - img.height + (Math.sin(t * 19 + c * 2 + i) > 0.86 ? -2 : 0));
          }
        }
        ctx.restore();
      } else if (o.k === "buckets" && seen(x, y - 4, w, 64)) {
        const s = sprite("bucket"), step = 200, m = (((t * 38 * dir) % step) + step) % step;
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.max(x, cx - 8), y - 4, Math.min(x + w, cx + VW + 8) - Math.max(x, cx - 8), 64);
        ctx.clip();
        for (let n = Math.floor((cx - x - m) / step) - 1; n * step + m < cx - x + VW; n++) ctx.drawImage(s, ev(x + n * step + m + Math.sin(t * 1.7 + n) * 2), y - 2);
        ctx.restore();
      } else if (o.k === "chute" && seen(x - 10, y, 60, o.h * T)) {
        const h = o.h * T - 26;
        for (let n = 0; n < h / 26; n++) {
          const u = (t * 0.9 + n / (h / 26)) % 1, d = hsh(n * 77 + o.x), s = sprite("lump" + (d % 3)); // ore falling, faster and faster
          ctx.drawImage(s, ev(x + 4 + (d % 14)), ev(y + 22 + u * u * h));
        }
        ctx.fillStyle = "rgba(120,100,80,.10)";
        ctx.fillRect(x - 2, y + 26, 36, h);
        ctx.fillRect(x - 18, y + h - 10, 68, 34);
      } else if (o.k === "hoist" && seen(x, y, 70, o.h * T)) {
        const L = o.h * T, step = 150, m = (t * 44) % step;
        for (let n = 0; n * step - m < L - 60; n++) {
          const Y = ev(y + n * step - m + 40);
          if (Y < y + 2 || Y < cy - 60 || Y > cy + VH) continue;
          ctx.fillStyle = "#0a0b0a";
          ctx.fillRect(x + 6, Y + 38, 54, 8);
          ctx.fillStyle = o.load === "shell" ? "#1d2419" : "#262b2d";
          ctx.fillRect(x + 8, Y + 38, 50, 4);
          if (o.load === "shell") for (const q of [14, 38]) ctx.drawImage(sprite("shell"), x + q, Y);
          else for (const [q, k] of [[10, 0], [22, 1], [40, 2], [32, 0]]) ctx.drawImage(sprite("lump" + k), x + q, Y + 40 - sprite("lump" + k).height - (q === 32 ? 8 : 0));
        }
      } else if (o.k === "crusher" && seen(x, y - 100, 170, 100)) {
        const j = ev(4 + 5 * Math.sin(t * 7)); // the jaws
        ctx.fillStyle = "#343a3c";
        pixelPoly(ctx, [[x + 26 + j, y - 90], [x + 50 + j, y - 90], [x + 74 + j, y - 44], [x + 60 + j, y - 44]]);
        pixelPoly(ctx, [[x + 134 - j, y - 90], [x + 110 - j, y - 90], [x + 86 - j, y - 44], [x + 100 - j, y - 44]]);
        for (let n = 0; n < 5; n++) {
          const u = (t * 0.8 + n / 5) % 1;
          ctx.drawImage(sprite("lump" + (n % 3)), ev(x + 72 + Math.sin(n * 4) * 14 * (1 - u)), ev(y - 100 + u * 60));
        }
      } else if (o.k === "furnace" && seen(x - 60, y - 340, 320, 340)) {
        const f = 0.8 + 0.12 * Math.sin(t * 5) + 0.08 * Math.sin(t * 13);
        for (let k = 0; k < 7; k++) {
          const h = 24 + 20 * (0.5 + 0.5 * Math.sin(t * (4 + k) + k * 2));
          ctx.fillStyle = k % 2 ? "#8a3a12" : "#b85a18";
          ctx.fillRect(x + 44 + k * 14, ev(y - 30 - h), 16, ev(h));
          ctx.fillStyle = "#e89838";
          ctx.fillRect(x + 48 + k * 14, ev(y - 30 - h * 0.5), 8, ev(h * 0.5));
        }
        ctx.fillStyle = "#0a0a09";
        for (let k = 0; k < 4; k++) ctx.fillRect(x + 56 + k * 24, y - 104, 4, 76); // the grate
        drawGlow(ctx, x + 95, y - 60, 130, [255, 120, 36], 0.4 * f);
      } else if (o.k === "press" && seen(x, y - 180, 120, 180)) {
        const u = (t * 0.75 + o.x * 0.13) % 1, d = u < 0.12 ? u / 0.12 : u < 0.3 ? 1 : Math.max(0, 1 - (u - 0.3) / 0.4), Y = ev(y - 142 + d * 88);
        ctx.fillStyle = "#0a0b0b";
        ctx.fillRect(x + 48, y - 142, 16, Y - y + 142);
        ctx.fillRect(x + 18, Y, 76, 20);
        ctx.fillStyle = "#3a4143";
        ctx.fillRect(x + 20, Y + 2, 72, 10);
        if (u > 0.1 && u < 0.24) drawGlow(ctx, x + 56, y - 24, 50, [255, 150, 60], 0.7 * (1 - (u - 0.1) / 0.14));
      } else if (o.k === "coil" && seen(x, y - o.h * T, 80, o.h * T)) {
        // charge climbing up the coil, for the cannon
        const h = o.h * T, rings = Math.floor((h - 36) / 36), at = (t * 0.45 + o.x * 0.1) % 1.3;
        for (let k = 0; k < rings; k++) {
          const near = Math.max(0, 1 - Math.abs(at - k / rings) * 5), Y = y - 36 - k * 36 - ((h - 36) % 36);
          ctx.globalAlpha = 0.25 + 0.75 * near;
          ctx.fillStyle = near > 0.5 ? "#c8ffb8" : "#3fae4c";
          ctx.fillRect(x + 8, ev(Y), 56, 4);
          if (near > 0.2) drawGlow(ctx, x + 36, Y + 2, 60, [90, 255, 110], 0.5 * near);
        }
        ctx.globalAlpha = 1;
      } else if (o.k === "eggs" && seen(x, y - 50, w, 50)) {
        for (let q = 50; q < w; q += 130) drawGlow(ctx, x + q, y - 18, 64, [80, 255, 100], 0.2 + 0.1 * Math.sin(t * 1.6 + q));
      } else if (o.k === "crops" && seen(x, y - 80, w, 80)) {
        for (let q = 30; q < w; q += 70) drawGlow(ctx, x + q, y - 50, 54, [110, 255, 120], 0.17 + 0.07 * Math.sin(t * 1.2 + q));
      } else if (o.k === "cells" && seen(x, y, w, o.h * T)) {
        eachCell(o, w, o.h * T, (X, Y, s) => {
          if (s % 5 === 0) return;
          const nap = Math.sin(t * 0.5 + s) > 0.93; // now and then one opens an eye
          ctx.fillStyle = nap ? "#ffd23c" : "#4a3a12";
          ctx.fillRect(ev(x + X + 10), ev(y + Y), 4, nap ? 4 : 2);
          if (nap) drawGlow(ctx, x + X + 10, y + Y + 2, 20, [255, 206, 40], 0.5);
        });
      } else if (o.k === "tube") {
        const n = Math.ceil(Math.hypot(o.to[0] - o.x, o.to[1] - o.y) * 4), at = (t * 14 + o.x) % (n + 14);
        path(o, (X, Y, k) => {
          const d = at - k; // a gulp of something bright going down it
          if (d < 0 || d > 5) return;
          ctx.fillStyle = d < 3 ? "#8dff8a" : "#3fae4c";
          ctx.fillRect(x + X - 4, y + Y - 4, 8, 8);
        });
      }
    }
  }

  // ---------- far away, in the open halls ----------
  // Shapes that repeat are painted once: painting them block by block every frame costs too much.
  const kept = {};
  function keep(key, w, h, paint) {
    if (kept[key]) return kept[key];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    paint(c.getContext("2d"));
    return (kept[key] = c);
  }
  // a stretch of truss with its towers (it repeats); in hive halls chitin hangs from it
  const truss = (kind) => keep("truss" + kind, 1440, 290, (g) => {
    const q = pen(g, 0, 6, "far");
    q.b(0, 0, 1440, 4, "steel");
    q.b(0, 26, 1440, 4, "steelD");
    for (let x = 0; x < 1440; x += 40) {
      q.b(x, 4, 4, 22, "steelD");
      for (let a = 0; a < 20; a += 4) q.b(ev(x + 6 + a * 1.6), 4 + a, 4, 4, "steelD");
    }
    for (let x = 0; x < 1440; x += 480) q.b(x, 30, 12, 220, "steelD", 0.7), q.b(x + 30, 30, 12, 220, "steelD", 0.7);
    if (kind === "hive")
      for (let i = 0; i < 15; i++) {
        const h = hsh(i * 131 + 17), x = i * 96 + (h % 40), l = 20 + (h % 7) * 8;
        if (h % 3 === 0) continue;
        q.b(x, -4, 26 + (h % 5) * 6, 12, "chitD");
        q.b(x + 8, 8, 6, l, "chitD");
        if (h % 2) q.b(x + 8, 8 + l, 6, 4, "glow");
      }
  });
  function far(t, cx, cy, r) {
    const rot = hiveRot(r), k = 0.5, ox = cx * k, oy = cy * k * 0.7;
    const cart = sprite(rot > 0.6 ? "cartShell" : "cartOre", "far"), low = rot < 0.6;
    if (rot > 0.6 && WORKS[r.id].some((o) => o.k === "hoist" || o.k === "coil")) guns(t, ox, oy);
    for (let n = Math.floor((oy - 60) / 250); n <= Math.floor((oy + VH) / 250) + 1; n++) {
      const y = ev(n * 250 + 90 - oy), rail = n & 1, dir = hsh(n * 7) & 1 ? 1 : -1, run = low || rail; // in hive rooms only the rail still runs
      const strip = truss(low ? "ore" : "hive"); // a truss right across the hall
      for (let x = ev(-(ox % strip.width)); x < VW; x += strip.width) ctx.drawImage(strip, x, y - 6);
      if (rail) {
        for (let i = 0; i < 3; i++) {
          const L = 1500, u = (((t * 40 * dir + i * 500 - ox) % L) + L) % L - 240;
          for (let c = 0; c < 3; c++) ctx.drawImage(cart, ev(u + c * 58), y - cart.height);
        }
      } else if (run) {
        const m = t * 30 * dir - ox, n0 = Math.floor(-m / 26) - 1;
        for (let i = n0; i * 26 + m < VW; i++) {
          const h = hsh(i * 7919 + n);
          if (h % 5) ctx.drawImage(sprite("lump" + (h % 3), "far"), ev(i * 26 + m), y - 8);
        }
      }
    }
  }
  const gun = () => keep("gun", 260, 470, (g) => {
    const q = pen(g, 120, 340, "far");
    q.p([[-26, 0], [70, -330], [116, -318], [34, 14]], "ink");
    q.p([[-20, -2], [74, -324], [108, -315], [28, 8]], "steelD");
    q.p([[-20, -2], [74, -324], [82, -322], [-8, 2]], "steel");
    for (const u of [0.2, 0.4, 0.6, 0.8]) q.p([[-32 + 96 * u, -330 * u], [44 + 84 * u, 20 - 334 * u], [40 + 84 * u, 34 - 334 * u], [-36 + 96 * u, 14 - 330 * u]], u > 0.5 ? "chit" : "chitD");
    q.p([[-110, 120], [-70, 6], [70, 6], [110, 120]], "ink");
    q.p([[-102, 120], [-64, 12], [64, 12], [102, 120]], "chitD");
    q.b(-40, 40, 80, 6, "glowD");
  });
  // the orbital guns, huge and far off, aimed at the sky; one fires now and then
  function guns(t, ox, oy) {
    for (let n = Math.floor(ox / 620) - 1; n * 620 - ox < VW + 300; n++) {
      const x = ev(n * 620 - ox + 260), y = ev(430 - oy * 0.3), f = (t * 0.16 + (hsh(n * 3) % 100) / 100) % 1;
      ctx.drawImage(gun(), x - 120, y - 340);
      if (f > 0.82) drawGlow(ctx, x + 92, y - 324, 60 + (f - 0.82) * 300, [110, 255, 120], ((f - 0.82) / 0.18) * 0.8); // charging
      if (f < 0.05) {
        ctx.globalAlpha = (1 - f / 0.05) * 0.7;
        ctx.fillStyle = "#c8ffb8";
        pixelPoly(ctx, [[x + 84, y - 320], [x + 100, y - 316], [x + 290, y - 980], [x + 270, y - 986]]);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- in front of everything ----------
  function fore(r, t, cx, cy, game) {
    if (r.theme !== "hive" || !WORKS[r.id]) return;
    const k = 1.28, ox = cx * k, p = game.p, who = p.downT > 0 ? [] : [[p.x - cx, p.y - cy, p.w, p.h]], hive = infectionAt(r, cx + VW / 2, cy + VH / 2) > 0.55;
    for (const e of r.enemies || []) if (e.hp > 0 && e.x !== undefined) who.push([e.x - cx, e.y - cy, e.w, e.h]);
    const fade = (x0, y0, x1, y1) => {
      let a = 1;
      for (const [x, y, w, h] of who) {
        const d = Math.max(x0 - x - w, x - x1, y0 - y - h, y - y1); // see-through near anyone, coming back over 60 px
        a = Math.min(a, 0.3 + 0.7 * clamp(d / 60, 0, 1));
      }
      return a;
    };
    const tile = (sx, sy) => tileAt(r, Math.floor((cx + sx) / T), Math.floor((cy + sy) / T));
    // hanging from above: chains with hooks, or strands of chitin
    for (let n = Math.floor(ox / 330) - 1; n * 330 - ox < VW; n++) {
      const h = hsh(n * 911 + r.id.charCodeAt(1) * 7), x = ev(n * 330 - ox + (h % 170)), l = 70 + ((h >> 4) % 90), sway = Math.sin(t * 0.9 + h) * 3;
      if (x < -40 || x > VW) continue;
      ctx.globalAlpha = fade(x - 8, 0, x + 24, l + 30);
      const len = ev(l), c = keep((hive ? "strand" : "chain") + len, 24, len + 26, (g) => {
        const q = pen(g, 6, 0, "fore");
        if (hive) {
          for (let y = 0; y < len; y += 6) q.b(0, y, y < len * 0.6 ? 10 : 6, 6, y % 18 ? "chit" : "chitL");
          q.b(-2, len, 12, 16, "chit");
          q.b(2, len + 6, 4, 4, "glow", 2.4);
        } else {
          for (let y = 0; y < len; y += 10) q.b(0, y, 6, 8, "steelL", 0.9), q.b(2, y + 2, 2, 4, "ink");
          q.b(-4, len, 14, 8, "steel");
          q.b(6, len + 8, 6, 12, "steel");
          q.b(-4, len + 18, 14, 6, "steel");
        }
      });
      const mid = ev(len / 2); // it sways: the lower half swings further
      ctx.drawImage(c, 0, 0, 24, mid, x - 6 + ev(sway / 2), 0, 24, mid);
      ctx.drawImage(c, 0, mid, 24, c.height - mid, x - 6 + ev(sway), mid, 24, c.height - mid);
    }
    // along the bottom, only over solid floor: carts and spilled ore, or eggs and spikes
    for (let n = Math.floor(ox / 520) - 1; n * 520 - ox < VW; n++) {
      const h = hsh(n * 577 + r.id.length * 31 + (r.id.charCodeAt(2) || 0)), x = ev(n * 520 - ox + (h % 260)), y = VH;
      if (x < -130 || x > VW || [0, 40, 80, 120].some((q) => tile(x + q, VH - 6) !== 1 || tile(x + q, VH - 70) === 2)) continue;
      ctx.globalAlpha = fade(x, y - 70, x + 130, y);
      if (hive) {
        const v = h % 3;
        ctx.drawImage(keep("clutch" + v, 150, 90, (g) => {
          const q = pen(g, 12, 80, "fore");
          for (const [a, s] of [[0, 34], [30, 44], [70, 36], [100, 26]]) eggAt(q, a, 10, s);
          for (const a of [-10, 62, 122]) q.p([[a, 6], [a + 6, -56 - v * 8], [a + 14, 6]], "chitL");
        }), x - 12, y - 80);
      } else if (h % 2) ctx.drawImage(sprite("cartOre", "fore"), x, y - 74, 112, 96); // a parked cart, close to the eye
      else ctx.drawImage(keep("spill" + (h % 3), 140, 60, (g) => lumps(pen(g, 4, 44, "fore"), 0, -34, 130, 9, h % 3)), x - 4, y - 44);
    }
    // an overhead bucket line across the top of the view, in the ore rooms
    if (!hive) {
      const s = sprite("bucket", "fore"), q = pen(ctx, 0, 0, "fore");
      ctx.globalAlpha = fade(0, 0, VW, 20);
      q.b(0, 44, VW, 4, "steel");
      for (let i = Math.floor((ox - t * 60) / 620) - 1; i * 620 - ox + t * 60 < VW; i++) {
        const x = ev(i * 620 - ox + t * 60);
        if (x < -80) continue;
        ctx.globalAlpha = fade(x, 40, x + 72, 146);
        ctx.drawImage(s, x, 42, 72, 104);
      }
    }
    ctx.globalAlpha = 1;
  }
  return { bake, draw, far, fore, pieces };
})();
