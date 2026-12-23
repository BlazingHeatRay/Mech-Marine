/*
 * tyrant-sprite.js — draws and animates the Hive Tyrant boss (Dec 21 2026). What it does is in tyrant.js.
 *
 * Design picked by Blaze over two concept rounds (the "Hive Tyrant concepts" artifact): a hunched giant on two legs,
 * about 288 px tall (4 times the marine), black plate over its whole body with painted yellow edges, hexagon eyes in
 * one visor slit, twin artillery sunk into short arms, launch tubes on the shoulders, and a cybernetic tail that ends in
 * a mass of blades. Yellow and black, yellow lights, red only on the weapons, ant jaws, never a spider.
 *
 * Parts: leg(), head(), tail() / blade(), GUNS.twin, arm(), PODS.silo, colossus() (the body). pose() turns an animation
 * name and a frame number into the handful of numbers the parts use. ANIMS = frames and speed of each animation:
 *   idle, walk, turn · brace (aiming) and cannon (near gun on frame 0, far gun on frame 5), painted once per gun angle
 *   (AIMS, degrees down) · missile (hatches open, tubes empty from frame FIRE.missile) · tail (hits on frame FIRE.tail)
 *   · roar · death (sinks to its knees, lights out; the last frame is the wreck)
 * Every frame is painted once, when first needed (about 20 ms), then kept. warm() paints one missing frame and returns
 * false when there is nothing left: tyrant.js calls it while the boss is still asleep, so the fight never stutters.
 * free() drops the pictures (leaving the arena).
 * marks(name, t, step): gunN, gunF (muzzles), podN, podF (launch tubes), tail (the blades), in pixels from the ground
 * under it, facing right.
 */
function makeHiveTyrant(camo) {
  const YEL = ["#fff2a6", "#ffd23c", "#f0b419", "#b37810", "#6a430c"],
    FYEL = ["#c9a24a", "#b08530", "#8f6620", "#654515", "#3e2a0e"],
    BLK = ["#6c6a70", "#34333a", "#1f1e24", "#141318", "#0a0a0d"],
    FBLK = ["#3c3b42", "#232228", "#17161b", "#0f0e12", "#08080a"],
    PLT = ["#a3a1aa", "#62616b", "#45444d", "#2e2d35", "#17171c"], // second armour tone, so that plates read apart
    FPLT = ["#4c4b53", "#2e2d34", "#201f25", "#151419", "#0b0b0e"],
    STEEL = ["#a4a6ac", "#6b6d74", "#4a4b52", "#313238", "#1c1c21"], // bare gun metal and weld seams
    FSTEEL = ["#66686e", "#45464c", "#323338", "#222327", "#141418"],
    EYE = ["#fffde0", "#fff27a", "#ffd23c", "#c98a12", "#7a4a0a"],
    REDP = ["#ffb09a", "#ff6a4c", "#e0301f", "#98170f", "#560c08"],
    FLASH = ["#ffffff", "#ffe2d8", "#ff7a5c", "#ff3b2e", "#b3160e"],
    HOLE = "#050507", HOT = "#ffd6c8", L_YEL = "255,206,40", L_RED = "255,60,40";
  let LIGHT = "#fff27a", RED = "#ff3b2e", dead = false; // the lights go out when it dies
  const D = Math.PI / 180, TAU = Math.PI * 2, sin = (k) => Math.sin(k * TAU);
  const P = makePlatePainter(530, 350, 256, 334), { at, patch, line, dot, hose, mark } = P,
    glow = (x, y, r, c, a) => dead || P.glow(x, y, r, c, a),
    C = makeCamo(P, camo, [BLK, PLT], [FBLK, FPLT], 2.6), plate = C.plate;
  const S = (pts, k = 1, m = 1) => pts.map(([x, y]) => [x * k, y * k * m]);
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };
  // pits and flecks on the shell, the same every frame
  function speckle(seed, n, x0, y0, x1, y1, cols) {
    for (let i = 0; i < n; i++) {
      const h = hash(seed * 977 + i * 131), x = x0 + ((h & 255) / 255) * (x1 - x0), y = y0 + (((h >>> 8) & 255) / 255) * (y1 - y0), c = cols[(h >>> 16) % cols.length], L = 2 + ((h >>> 20) % 5);
      line(x, y, x + L, y + L * 0.4, c); if (L > 4) line(x + 1, y + 1, x + L, y + 1 + L * 0.4, c);
    }
  }
  const rivet = (x, y, c = BLK) => { patch([[x - 1.5, y - 1.5], [x + 1.5, y - 1.5], [x + 1.5, y + 1.5], [x - 1.5, y + 1.5]], c[4]); dot(x - 1, y - 1, c[0]); dot(x, y - 1, c[0]); };
  const seam = (x0, y0, x1, y1, c = BLK) => { line(x0, y0, x1, y1, c[4]); line(x0 + 1, y0 + 1, x1 + 1, y1 + 1, c[0]); };
  const lamp = (x, y, w, h, c = LIGHT, g = L_YEL) => { patch([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c); glow(x + w / 2, y + h / 2, 9 + w, g, 0.4); };
  // yellow paint along part of a plate's edge: P = the plate's points, i..j = which corners, k = how far inside the edge
  function trim(P, i, j, k = 0.88, c = YEL) {
    const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length, q = (n) => { const p = P[((n % P.length) + P.length) % P.length]; return [mx + (p[0] - mx) * k, my + (p[1] - my) * k]; };
    for (let n = i; n < j; n++) { const [a, b] = q(n), [e, d] = q(n + 1); for (const [u, v, t] of [[0, 0, c[1]], [1, 0, c[2]], [0, 1, c[2]], [1, 1, c[2]], [0, 2, c[3]]]) line(a + u, b + v, e + u, d + v, t); }
  }
  // a lumpy bead of weld metal along a line: how the guns are fixed to the bug
  function weld(x0, y0, x1, y1, n, near) {
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n, r = 3 + (hash(i * 7 + n) % 3) * 0.6;
      plate([[x - r, y - 1], [x - 1, y - r], [x + r, y - 1], [x + r - 1, y + 2], [x, y + r], [x - r, y + 2]], near ? STEEL : FSTEEL, { l: 1, d: 1, ink: i % 2 === 0 });
    }
  }
  const poly = (x, y, r, n = 6, a0 = 0) => Array.from({ length: n }, (_, j) => [x + Math.cos(a0 + (j * TAU) / n) * r, y + Math.sin(a0 + (j * TAU) / n) * r]);

  // ===== Shared parts =====
  function spine(x, y, a, L, w, near = true) {
    const c = near ? BLK : FBLK;
    at(x, y, a * D, () => {
      plate([[-4, -w], [L * 0.35, -w * 0.85], [L, 0], [L * 0.3, w * 0.8], [-4, w]], c, { l: 2, d: 3, cast: 2 });
      seam(L * 0.28, -w * 0.8, L * 0.26, w * 0.7, c);
      if (near) { line(L * 0.34, -w * 0.3, L * 0.7, -w * 0.1, LIGHT); line(L * 0.34, -w * 0.3 + 1, L * 0.6, -w * 0.12 + 1, LIGHT); }
    });
  }
  function horn(x, y, a, bend, L, w, cols) {
    const top = [], bot = [], mid = [], N = 10;
    let cx = x, cy = y, g = a;
    for (let i = 0; i <= N; i++) {
      const hw = w * (1 - (i / N) * 0.93), nx = -Math.sin(g), ny = Math.cos(g);
      top.push([cx + nx * hw, cy + ny * hw]); bot.push([cx - nx * hw, cy - ny * hw]); mid.push([cx, cy, nx * hw, ny * hw]);
      cx += Math.cos(g) * (L / N); cy += Math.sin(g) * (L / N); g += bend / N;
    }
    plate([...top, ...bot.reverse()], cols, { l: 2, d: 3, cast: 2 });
    for (const i of [1, 2, 3, 5]) { const [p, q, nx, ny] = mid[i]; line(p + nx, q + ny, p - nx, q - ny, cols[3]); } // growth rings
  }
  // a pillar leg: thigh plate under a guard, armoured shin, knee pad and a splayed, clawed foot
  function leg(hx, hy, fx, fy, L1, L2, w, bend, near) {
    const y = near ? PLT : FPLT, b = near ? BLK : FBLK, L = reachLimb(hx, hy, fx, fy - 14, L1, L2, bend), f = (p) => p.map(([u, v]) => [u, -v * bend]);
    at(L.ex, L.ey, 0, () => { // foot first, so that the shin sits on it
      for (const [q, r] of [[-1, 0.8], [1, 1.15]]) plate([[q * 4, -6], [q * w * 1.0 * r, -3], [q * w * 1.7 * r, 14], [q * w * 0.8 * r, 9], [q * 2, 13]], b, { l: 2, d: 3 });
      plate([[-w * 0.75, -8], [w * 0.75, -8], [w * 0.95, 6], [w * 0.5, 14], [-w * 0.5, 14], [-w * 0.95, 6]], b, { l: 2, d: 3, cast: 1 });
      line(-w * 0.6, 1, w * 0.6, 1, b[0]);
    });
    at(hx, hy, L.a1, () => {
      plate(f([[-w, -w * 0.9], [L1 * 0.35, -w * 1.15], [L1 + 6, -w * 0.75], [L1 + 6, w * 0.7], [L1 * 0.35, w * 0.95], [-w * 0.8, w * 0.8]]), y, { l: 3, d: 5, cast: near ? 3 : 0 });
      speckle(Math.round(hx) + 300, 7, 0, -w * 0.4, L1, w * 0.8, [y[3], y[4], y[1]]);
      plate(f([[-w * 0.6, -w * 1.15], [L1 * 0.4, -w * 1.5], [L1 * 0.86, -w * 1.1], [L1 * 0.78, -w * 0.1], [L1 * 0.3, w * 0.25], [-w * 0.4, -w * 0.1]]), b, { l: 3, d: 4, cast: 2 });
      if (near) trim(f([[-w * 0.6, -w * 1.15], [L1 * 0.4, -w * 1.5], [L1 * 0.86, -w * 1.1], [L1 * 0.78, -w * 0.1], [L1 * 0.3, w * 0.25], [-w * 0.4, -w * 0.1]]), 2, 5, 0.8);
      if (near) { rivet(4, bend * w * 0.6); rivet(L1 * 0.66, bend * w * 0.6); }
    });
    at(L.jx, L.jy, L.a2, () => {
      plate(f([[-6, -w * 0.8], [L2 * 0.3, -w * 0.95], [L2 * 0.8, -w * 0.62], [L2, -w * 0.5], [L2, w * 0.5], [L2 * 0.5, w * 0.62], [-6, w * 0.75]]), b, { l: 3, d: 5, cast: near ? 2 : 0 });
      patch(f([[L2 * 0.36, w * 0.1], [L2 * 0.72, w * 0.05], [L2 * 0.72, w * 0.9], [L2 * 0.36, w * 0.9]]), y[2]); // calf plate
      line(L2 * 0.36, -bend * w * 0.1, L2 * 0.36, -bend * w * 0.8, b[0]); line(L2 * 0.72, -bend * w * 0.05, L2 * 0.72, -bend * w * 0.7, b[4]);
      for (const q of [0.45, 0.58]) line(L2 * q, -bend * w * 0.15, L2 * q, -bend * w * 0.7, y[3]);
      seam(L2 * 0.8, -w * 0.6, L2 * 0.8, w * 0.55, b);
      if (near) { line(L2 * 0.4, bend * w * 0.45, L2 * 0.68, bend * w * 0.36, LIGHT); line(L2 * 0.4, bend * w * 0.45 + 1, L2 * 0.68, bend * w * 0.36 + 1, LIGHT); }
      plate(f([[-w * 0.8, -w * 0.8], [-w * 0.1, -w * 1.9], [w * 0.5, -w * 1.1], [w * 0.75, -w * 0.2], [w * 0.4, w * 0.6], [-w * 0.6, w * 0.5]]), b, { l: 3, d: 4, cast: 2 }); // spiked knee
      if (near) { trim(f([[-w * 0.8, -w * 0.8], [-w * 0.1, -w * 1.9], [w * 0.5, -w * 1.1], [w * 0.75, -w * 0.2], [w * 0.4, w * 0.6], [-w * 0.6, w * 0.5]]), 1, 4, 0.78); rivet(0, 0); }
    });
  }
  // the head: a closed black helmet with one visor slit across where both eyes would be, filled with hexagon eyes, toothed ant
  // jaws, horns. SLIT is the visor's outline: one piece, from the temple round to the front (Blaze, Dec 21)
  const FACE = [[-13, -27], [2, -37], [25, -34], [42, -19], [50, 0], [45, 15], [26, 22], [4, 20], [-10, 12], [-17, -6]];
  const SLIT = [[-15, -17], [6, -21], [30, -19], [47, -11], [53, 1], [47, 5], [28, -1], [4, -4], [-13, -7]];
  function head(x, y, a, k, jaw, horns) {
    at(x, y, a, () => {
      const jawP = [[-4, -4], [12, -5], [16, -12], [21, -5], [27, -14], [32, -6], [38, -14], [42, -5], [58, -15], [54, 0], [38, 7], [10, 7], [-4, 4]];
      at(22 * k, 14 * k, 0.28 - jaw * 0.4, () => plate(S(jawP, k, -1), FBLK, { l: 2, d: 2 }));
      if (jaw > 0.3) { patch(S([[14, 8], [48, 4], [46, 30], [16, 28]], k), "#ff9a1e"); glow(30 * k, 20 * k, 26, "255,150,30", jaw * 0.7); }
      horns(0);
      plate(S([[-24, 6], [-32, -14], [-22, -34], [2, -44], [28, -40], [47, -21], [55, 0], [48, 19], [26, 27], [0, 25], [-18, 16]], k), BLK, { l: 3, d: 5, cast: 4 }); // helmet rim
      line(-24 * k, -26 * k, -16 * k, -33 * k, BLK[0]); rivet(-21 * k, -12 * k); rivet(-14 * k, 8 * k);
      plate(S(FACE, k), PLT, { l: 3, d: 5, cast: 1 }); // the faceplate
      seam(4 * k, -36 * k, 5 * k, -22 * k, PLT); seam(4 * k, -3 * k, 6 * k, 20 * k, PLT);
      for (const q of [5, 9, 13]) { line(22 * k, q * k, 42 * k, (q + 2) * k, HOLE); line(22 * k, (q + 1) * k, 42 * k, (q + 3) * k, PLT[0]); } // breathing grille
      rivet(-6 * k, 5 * k, PLT); rivet(14 * k, -30 * k, PLT); rivet(14 * k, 14 * k, PLT);
      plate(S(SLIT, k), ["#5a3608", "#3a2408", "#2a1a06", "#22160a", "#160e05"], { l: 1, d: 1 });
      // the honeycomb: hexagons cut off by the edges of the slit
      const R = 5.2;
      for (let i = -3; i <= 8; i++) for (let j = -5; j <= 2; j++) {
        const p = 1 + i * R * 1.5, q = -2 + (j + (i & 1) / 2) * R * 1.732, dark = Math.hypot(p - 32, q + 8) < 5;
        const lit = q < -13 ? 0 : q < -5 ? 1 : 2, c = dead ? (dark ? "#1f1808" : "#3a2e12") : dark ? "#8a5a0e" : ["#fff27a", "#ffd23c", "#e0a01c"][lit];
        patch(S(poly(p, q, R - 0.8), k), dead ? "#1a1408" : dark ? "#5a3608" : "#b37810");
        patch(S(poly(p - 0.4, q - 0.5, R - 1.6), k), c);
        if (!dark && !dead) patch(S(poly(p - 1.1, q - 1.3, 1.5), k), "#fffde0");
      }
      plate(S([[-18, -19], [6, -25], [32, -23], [50, -13], [47, -10], [30, -18], [6, -20], [-15, -14]], k), BLK, { l: 1, d: 2, cast: 2 }); // brow over the slit
      glow(24 * k, -9 * k, 48 * k, L_YEL, 0.6);
      at(16 * k, 23 * k, 0.4 + jaw * 0.55, () => { plate(S(jawP, k * 1.05), BLK, { l: 2, d: 3, cast: 2 }); line(4 * k, 2 * k, 38 * k, 2 * k, BLK[0]); });
      horns(1);
    });
  }
  // the cybernetic tail: steel vertebrae under black plates, a cable on each side, and a mass of blades on a hub.
  // a0 = heading at the root, turn = degrees each link bends (bigger = lifts higher), flare = how far the blades spread
  // one curved scythe blade: heading a, length L, width w, bend = how much it curls, with barbs along its back
  function blade(a, L, w, bend, near) {
    const c = near ? ["#f4f6fa", "#b4b8c2", "#7c808b", "#43454e", "#1c1d22"] : ["#74777f", "#4a4c54", "#34353c", "#222329", "#131417"], N = 9, A = [], B = [], m = [], sg = Math.sign(bend) || 1;
    let x = 0, y = 0, g = a * D;
    for (let i = 0; i <= N; i++) {
      const t = i / N, hw = w * (t < 0.25 ? 0.6 + t * 1.8 : 1.05 * (1 - (t - 0.25) / 0.75)) + 0.3, nx = -Math.sin(g) * sg, ny = Math.cos(g) * sg;
      A.push([x + nx * hw, y + ny * hw]); m.push([x - nx * hw * 0.1, y - ny * hw * 0.1]);
      B.push([x - nx * hw, y - ny * hw]);
      if (i === 3 || i === 5) B.push([x - nx * (hw + w * 0.95) - Math.cos(g) * w * 0.5, y - ny * (hw + w * 0.95) - Math.sin(g) * w * 0.5]); // barb
      x += (Math.cos(g) * L) / N; y += (Math.sin(g) * L) / N; g += (bend * D) / N;
    }
    plate([...A, ...B.reverse()], c, { l: 2, d: 3, cast: 2 });
    for (let i = 1; i < 7; i++) line(...m[i], ...m[i + 1], c[4]); // groove
    for (let i = 2; i < N; i++) line(A[i][0] * 0.985, A[i][1] * 0.985, A[i + 1][0] * 0.985, A[i + 1][1] * 0.985, c[0]); // honed inner edge
  }
  function tail(x, y, a0, turn, flare) {
    const N = 9, J = [];
    let px = x, py = y, a = a0 * D;
    for (let i = 0; i < N; i++) { J.push([px, py, a]); const l = 21 - i * 0.7; px += Math.cos(a) * l; py += Math.sin(a) * l; a += turn[Math.min(i, turn.length - 1)] * D; }
    at(px, py, a, () => {
      mark("tail", 50, 0);
      // far blades, then the hub, then near blades
      const K = 0.72 + flare * 0.28;
      for (const [q, L, w, h] of [[-142, 58, 7, 50], [-88, 88, 7, 44], [-30, 100, 7, 26], [34, 98, 7, -30], [92, 80, 7, -48]]) blade(q * K, L, w, h, false);
      plate(poly(2, 0, 21, 8, 0.4), BLK, { l: 3, d: 5, cast: 2 });
      for (const [q, L, w, h] of [[-118, 72, 8, 60], [124, 64, 8, -64], [-62, 108, 9, 46], [64, 96, 9, -52], [6, 124, 10, -24]]) blade(q * K, L, w, h, true);
      plate(poly(2, 0, 14, 8, 0.4), PLT, { l: 2, d: 3, cast: 2 });
      patch(poly(2, 0, 6), LIGHT); glow(2, 0, 26, L_YEL, 0.6);
      for (let j = 0; j < 6; j++) rivet(2 + Math.cos(j * 1.05) * 10, Math.sin(j * 1.05) * 10);
    });
    for (let i = N - 1; i >= 0; i--) {
      const r = 29 - i * 1.6, l = 21 - i * 0.7;
      at(...J[i], () => { // (points backwards, so +y is its top)
        plate([[-4, -r * 0.62], [l + 4, -r * 0.56], [l + 4, r * 0.56], [-4, r * 0.62]], STEEL, { l: 2, d: 4 }); // the joint
        patch([[l - 3, -r * 0.4], [l, -r * 0.4], [l, r * 0.4], [l - 3, r * 0.4]], LIGHT); glow(l, 0, 12, L_YEL, 0.3);
        plate([[-3, -r * 0.86], [l * 0.55, -r], [l * 0.74, -r * 0.5], [l * 0.74, r * 0.5], [l * 0.55, r], [-3, r * 0.9]], i % 2 ? PLT : BLK, { l: 2, d: 4, cast: 2 });
        plate([[-2, r * 0.7], [l * 0.6, r * 0.8], [l * 1.25, r + 11], [l * 0.1, r + 4]], BLK, { l: 1, d: 2, cast: 1 }); // back fin
        rivet(l * 0.28, -r * 0.45); if (i < 6) line(l * 0.1, r * 0.2, l * 0.55, r * 0.2, BLK[0]);
      });
    }
    hose(J.filter((_, i) => i % 2 === 0).map(([p, q, g], i) => [p + Math.sin(g) * (13 - i * 1.4), q - Math.cos(g) * (13 - i * 1.4)]), 1, STEEL);
  }

  // ===== Cannons, pointing along +x from the wrist; k = 0 at rest, f = muzzle flash 0-1, spin = barrel turn =====
  function flash(x, y, w, f) { // a jagged burst: a long prong along the shot, shorter ones to the sides
    if (f <= 0) return;
    const R = 34 + 56 * f, star = (k) => [[-80, 0.5], [-58, 0.2], [-36, 0.72], [-18, 0.3], [0, 1.35], [18, 0.3], [36, 0.72], [58, 0.2], [80, 0.5]].map(([a, r]) => [x - 2 + Math.cos(a * D) * R * r * k, y + Math.sin(a * D) * R * r * k]);
    plate([[x - 4, y + w * 0.6], [x - 4, y - w * 0.6], ...star(1)], ["#ff7a5c", "#ff5a3c", "#ff3b2e", "#d8261a", "#b3160e"], { l: 2, d: 2, ink: false });
    patch(star(0.68), "#ff9a5c"); patch(star(0.42), "#ffffff");
    glow(x + 20, y, 90, L_RED, f);
  }
  const GUNS = {
    twin(near, f) { // two stacked artillery barrels with a recoil sleeve and an ammunition drum
      const b = near ? BLK : FBLK, st = near ? STEEL : FSTEEL;
      [-12, 12].forEach((y, i) => {
        const back = f > 0 && i === (near ? 0 : 1) ? -12 * f : 0;
        at(back, y, 0, () => {
          plate([[78, -7], [150, -6], [150, 6], [78, 7]], st, { l: 2, d: 3 });
          for (const x of [96, 116]) seam(x, -6, x, 6, st);
          plate([[80, -10], [108, -9], [108, 9], [80, 10]], b, { l: 2, d: 3 });
          plate([[146, -10], [166, -10], [166, 10], [146, 10]], b, { l: 2, d: 3 });
          patch([[152, -7], [155, -7], [155, 7], [152, 7]], HOLE); patch([[162, -5], [168, -5], [168, 5], [162, 5]], f > 0 ? HOT : RED);
        });
        glow(164, y, 20, L_RED, near ? 0.7 : 0.3);
      });
      plate([[4, -24], [22, -32], [70, -31], [88, -22], [88, 22], [70, 28], [20, 28], [4, 20]], b, { l: 4, d: 6, cast: 3 });
      seam(70, -30, 70, 27, b); line(24, -25, 66, -24, b[0]);
      for (let x = 28; x < 62; x += 9) patch([[x, -18], [x + 5, -18], [x + 1, -10], [x - 4, -10]], YEL[2]); // hazard stripes
      patch([[74, -3], [84, -3], [84, 3], [74, 3]], RED); glow(79, 0, 16, L_RED, 0.5);
      plate(poly(42, 22, 21, 10, 0.3), st, { l: 3, d: 5, cast: 2 }); // drum
      plate(poly(42, 22, 12, 8), b, { l: 2, d: 2 }); patch(poly(42, 22, 4), RED);
      for (let j = 0; j < 5; j++) { const a = j * 1.26 + 0.5; rivet(42 + Math.cos(a) * 16.5, 22 + Math.sin(a) * 16.5, st); }
      return 168;
    },
  };
  // an arm: the gun is sunk back through a plated forearm, so its breech sits behind the elbow and only the barrels
  // stick out. SUNK = how far back (0 = round 1's long arms)
  const SUNK = 62;
  function arm(x, y, a1, L1, a2, L2, aim, near, f, spin, kick) {
    const yl = near ? PLT : FPLT, b = near ? BLK : FBLK, st = near ? STEEL : FSTEEL, w = 23,
      ex = x + Math.cos(a1 * D) * L1, ey = y + Math.sin(a1 * D) * L1, wx = ex + Math.cos(a2 * D) * L2, wy = ey + Math.sin(a2 * D) * L2;
    at(x, y, a1 * D, () => {
      plate([[-14, -w], [L1 * 0.4, -w * 1.1], [L1 + 8, -w * 0.8], [L1 + 8, w * 0.8], [L1 * 0.4, w], [-14, w * 0.9]], yl, { l: 3, d: 5, cast: near ? 4 : 0 });
      for (const q of [0.35, 0.62]) seam(L1 * q, -w, L1 * q, w * 0.9, yl);
    });
    at(wx, wy, aim * D, () => {
      at(-SUNK - kick, 0, 0, () => { const mz = GUNS.twin(near, f); mark(near ? "gunN" : "gunF", mz + 4, near ? -12 : 12); flash(mz, near ? -12 : 12, 16, f); });
      // the forearm: a plated sleeve closed round the gun
      plate([[-42, -25], [-20, -33], [14, -31], [26, -24], [26, 22], [12, 30], [-22, 31], [-42, 23]], b, { l: 4, d: 6, cast: near ? 4 : 0 });
      seam(-16, -32, -16, 30, b); line(-36, -22, -18, -28, b[0]); line(-10, -27, 12, -26, b[0]);
      plate([[-10, -12], [16, -11], [16, 10], [-10, 12]], yl, { l: 2, d: 3 });
      for (let q = -5; q < 12; q += 8) patch([[q, -7], [q + 4, -7], [q, 6], [q - 4, 6]], near ? YEL[2] : FYEL[2]);
      plate([[18, -27], [30, -29], [35, -21], [35, 19], [30, 27], [18, 25]], st, { l: 3, d: 4, cast: 2 }); // steel collar round the barrels
      if (near) for (const q of [-15, 0, 14]) rivet(27, q, STEEL);
      weld(17, -25, 17, 24, 8, near);
      if (near) { rivet(-34, 14); rivet(6, 22); rivet(6, -22); }
    });
    at(ex, ey, a2 * D, () => { plate(poly(0, 0, 20, 8, 0.3), b, { l: 3, d: 5, cast: 2 }); if (near) { plate(poly(0, 0, 9, 6), STEEL, { l: 1, d: 2 }); dot(-2, -2, "#ffffff"); } }); // elbow joint
  }

  // ===== Missile arrays. (0,0) = the mount on the shoulder. fired = how many missiles have left, open 0-1 = hatches =====
  function missile(x, y, r) { patch(poly(x, y, r + 1.5, 8), HOLE); patch(poly(x, y, r, 8), REDP[2]); patch(poly(x - 1, y - 1, r * 0.55, 6), REDP[1]); dot(x - 1, y - 2, REDP[0]); }
  const PODS = {
    silo(near, open, fired) { // upright tubes, like a warship's launch cells; hatches flip open one after another
      const b = near ? BLK : FBLK, st = near ? STEEL : FSTEEL;
      at(0, 0, -7 * D, () => {
        for (let i = 0; i < 4; i++) { // back row of tubes
          const x = -39 + i * 23; plate([[x, -58], [x + 17, -58], [x + 17, -40], [x, -40]], st, { l: 1, d: 2 });
        }
        for (let i = 0; i < 4; i++) {
          const x = -46 + i * 23, up = clamp(open * 5 - i, 0, 1);
          if (up > 0.5 && i >= fired) { plate([[x + 3, -48], [x + 4, -62], [x + 9, -72], [x + 14, -62], [x + 15, -48]], REDP, { l: 2, d: 2 }); patch([[x + 2, -53], [x + 16, -53], [x + 16, -50], [x + 2, -50]], "#fff2a6"); }
          plate([[x, -52], [x + 18, -52], [x + 18, -4], [x, -4]], st, { l: 2, d: 3, cast: 1 });
          patch([[x + 6, -40], [x + 12, -40], [x + 12, -34], [x + 6, -34]], i >= fired ? RED : HOLE);
          seam(x, -46, x + 18, -46, st);
          at(x, -52, -up * 1.9, () => plate([[-1, -6], [19, -6], [19, 1], [-1, 1]], b, { l: 1, d: 2 }));
        }
        glow(0, -38, 44, L_RED, near ? 0.5 + open * 0.3 : 0.2);
        plate([[-56, -28], [52, -28], [58, -8], [44, 10], [-46, 10], [-60, -8]], b, { l: 4, d: 6, cast: 3 });
        seam(-20, -27, -22, 9, b); seam(20, -27, 22, 9, b); line(-50, -22, 46, -22, b[0]);
        for (let q = -14; q < 12; q += 9) patch([[q, -16], [q + 5, -16], [q + 1, -4], [q - 4, -4]], YEL[near ? 2 : 3]);
        rivet(-44, -10, b); rivet(-30, 2, b); rivet(34, 2, b); rivet(46, -12, b);
        mark(near ? "podN" : "podF", 0, -70);
      });
    },
  };
  const pod = (x, y, near, s) => at(x, y, 0, () => PODS.silo(near, s.open, Math.max(0, Math.floor(near ? s.fired : s.fired - 0.5))));

  // ===== The body =====
  // glowing seam between two plates
  const crack = (x0, y0, x1, y1) => { line(x0, y0, x1, y1, "#c98a12"); line(x0, y0 + 1, x1, y1 + 1, LIGHT); glow((x0 + x1) / 2, (y0 + y1) / 2, 16, L_YEL, 0.3); };
  function colossus(s) {
    const b = s.bob, F = s.feet;
    pod(30, -240 + b, false, s);
    arm(48, -204 + b, 74, 48, 40, 22, s.aim - 4, false, s.fF, s.spin, s.kF);
    leg(8, -112 + b, 46 + F[0].x, -F[0].y, 62, 68, 27, -1, false);
    tail(-40, -122 + b, s.tail[0], s.tail[1], s.flare);
    for (const [x, y, a, L] of [[-58, -152, 186, 38], [-68, -178, 200, 52], [-66, -204, 216, 62], [-48, -226, 234, 56]]) spine(x, y + b, a, L, 13);
    // waist: three overlapping bands
    [[-96, 0], [-113, 4], [-130, 8]].forEach(([y, w], i) => {
      plate([[-46 - w, y - 18 + b], [-28, y - 23 + b], [18, y - 22 + b], [28 + w, y - 16 + b], [24 + w, y + 2 + b], [10, y + 7 + b], [-34, y + 7 + b], [-44 - w, y + 1 + b]], i % 2 ? BLK : PLT, { l: 3, d: 5, cast: 3 });
      for (const q of [0, 1]) line(-40, y + 3 + q + b, 30, y + 3 + q + b, YEL[1 + q]);
      rivet(-34, y - 8 + b); rivet(18, y - 8 + b);
    });
    // chest: a full cuirass
    plate([[-70, -170 + b], [-72, -210 + b], [-42, -242 + b], [14, -250 + b], [66, -232 + b], [88, -196 + b], [76, -158 + b], [36, -138 + b], [-26, -138 + b], [-56, -150 + b]], BLK, { l: 5, d: 8, cast: 6 });
    plate([[-70, -186 + b], [-34, -190 + b], [-24, -166 + b], [-28, -139 + b], [-56, -150 + b], [-69, -168 + b]], PLT, { l: 3, d: 5, cast: 3 }); trim([[-70, -186 + b], [-34, -190 + b], [-24, -166 + b], [-28, -139 + b], [-56, -150 + b], [-69, -168 + b]], 2, 5, 0.84); // flank plates
    seam(-66, -170 + b, -28, -168 + b, PLT); rivet(-54, -178 + b, PLT); rivet(-40, -154 + b, PLT);
    plate([[-28, -190 + b], [16, -192 + b], [18, -164 + b], [8, -138 + b], [-26, -138 + b], [-22, -166 + b]], BLK, { l: 3, d: 5, cast: 3 }); seam(-22, -164 + b, 16, -164 + b); rivet(-10, -176 + b); rivet(-10, -150 + b);
    plate([[14, -206 + b], [84, -208 + b], [90, -190 + b], [78, -168 + b], [22, -166 + b]], PLT, { l: 4, d: 6, cast: 3 }); trim([[14, -206 + b], [84, -208 + b], [90, -190 + b], [78, -168 + b], [22, -166 + b]], 2, 5, 0.88); // breastplate
    seam(50, -207 + b, 46, -168 + b, PLT); rivet(28, -196 + b, PLT); rivet(74, -184 + b, PLT);
    plate([[20, -170 + b], [78, -172 + b], [68, -150 + b], [40, -136 + b], [14, -138 + b]], BLK, { l: 3, d: 5, cast: 3 });
    crack(-20, -139 + b, 34, -139 + b); 
    plate([[-76, -190 + b], [-46, -246 + b], [14, -255 + b], [66, -238 + b], [88, -206 + b], [44, -212 + b], [-10, -208 + b], [-44, -178 + b]], BLK, { l: 5, d: 8, cast: 5 }); trim([[-76, -190 + b], [-46, -246 + b], [14, -255 + b], [66, -238 + b], [88, -206 + b], [44, -212 + b], [-10, -208 + b], [-44, -178 + b]], 0, 4, 0.92); // shell over the hump
    plate([[-34, -238 + b], [10, -249 + b], [12, -216 + b], [-12, -212 + b], [-26, -198 + b]], PLT, { l: 3, d: 5, cast: 2 });
    seam(48, -242 + b, 44, -214 + b); line(-68, -194 + b, -44, -238 + b, BLK[0]); line(18, -248 + b, 60, -235 + b, BLK[0]);
    for (const [x, y] of [[-56, -204], [-22, -224], [2, -238], [30, -226], [66, -220]]) rivet(x, y + b);
    // power core behind a barred plate on the belly
    plate([[12, -160 + b], [54, -163 + b], [46, -134 + b], [16, -130 + b]], STEEL, { l: 3, d: 4, cast: 2 }); patch([[20, -154 + b], [46, -156 + b], [41, -140 + b], [21, -137 + b]], LIGHT);
    for (const x of [26, 33, 40]) patch([[x, -160 + b], [x + 3, -160 + b], [x + 2, -132 + b], [x - 1, -132 + b]], BLK[2]);
    glow(33, -147 + b, 26, L_YEL, 0.6);
    C.cloth([[-76, -186 + b], [-48, -246 + b], [-14, -253 + b], [18, -255 + b], [54, -244 + b]], { hang: [-0.12, 1], len: 62, n: 10, folds: [[-52, -234 + b, -62, -172 + b], [-20, -248 + b, -28, -190 + b], [18, -250 + b, 14, -204 + b]], holes: [[[-44, -204 + b], [-28, -212 + b], [-24, -194 + b], [-40, -188 + b]]], under: PLT[2] });
    // small folded limbs on the chest, armoured too
    for (const [x, y, n] of [[60, -166, false], [48, -158, true]]) { const c = n ? BLK : FBLK; at(x, y + b, (40 + s.nod * 120) * D, () => plate([[-6, -6], [24, -5], [26, 5], [-6, 6]], n ? PLT : FPLT, { l: 2, d: 3 })); at(x + 19, y + 16 + b, (-58 + s.nod * 160) * D, () => plate([[-5, -5], [14, -7], [40, 0], [14, 5], [-5, 5]], c, { l: 2, d: 2, cast: 1 })); }
    // armoured neck, then the head
    plate([[60, -222 + b], [86, -226 + b], [100, -196 + b], [82, -176 + b], [58, -184 + b]], BLK, { l: 3, d: 5, cast: 2 }); for (const q of [0, 10, 20]) seam(66 + q * 0.8, -221 + q + b, 64 + q, -186 + q * 0.3 + b);
    head(102, -200 + b * 1.4, 0.18 + s.nod, 0.98, s.jaw, (n) => { if (n) { horn(-8, -38, -1.9, 1.5, 62, 11, YEL); horn(20, -39, -0.8, -0.9, 36, 8, YEL); } else horn(-16, -28, -2.3, 1.3, 58, 10, FYEL); });
    leg(-16, -108 + b, -34 + F[2].x, -F[2].y, 62, 70, 32, -1, true);
    plate([[-58, -132 + b], [-30, -154 + b], [20, -152 + b], [36, -124 + b], [10, -114 + b], [-14, -120 + b], [-42, -108 + b]], BLK, { l: 4, d: 5, cast: 4 }); trim([[-58, -132 + b], [-30, -154 + b], [20, -152 + b], [36, -124 + b], [10, -114 + b], [-14, -120 + b], [-42, -108 + b]], 3, 7, 0.86);
    line(-28, -148 + b, 16, -146 + b, BLK[0]); lamp(-14, -138 + b, 18, 5); rivet(-40, -130 + b); rivet(18, -132 + b);
    C.cloth([[-50, -138 + b], [-30, -152 + b], [-4, -153 + b]], { hang: [0.04, 1], len: 60, n: 5, folds: [[-34, -146 + b, -36, -110 + b], [-16, -150 + b, -14, -112 + b]] });
    pod(-14, -247 + b, true, s);
    arm(4, -204 + b, 84, 52, 34, 24, s.aim, true, s.fN, s.spin, s.kN);
    plate([[-48, -206 + b], [-34, -242 + b], [6, -250 + b], [44, -228 + b], [44, -190 + b], [18, -170 + b], [-30, -174 + b]], BLK, { l: 5, d: 8, cast: 5 }); trim([[-48, -206 + b], [-34, -242 + b], [6, -250 + b], [44, -228 + b], [44, -190 + b], [18, -170 + b], [-30, -174 + b]], 0, 3, 0.88); // shoulder guard
    plate([[-34, -196 + b], [36, -200 + b], [34, -188 + b], [15, -176 + b], [-24, -179 + b]], PLT, { l: 3, d: 4, cast: 2 });
    line(-30, -235 + b, 4, -242 + b, BLK[0]); rivet(-32, -210 + b); rivet(30, -218 + b); lamp(-6, -190 + b, 24, 4);
    spine(-42, -200 + b, 196, 38, 10);
    C.cloth([[-46, -214 + b], [-33, -243 + b], [-2, -249 + b]], { hang: [0.05, 1], len: 46, n: 4, folds: [[-30, -236 + b, -32, -200 + b]] });
  }

  // ===== Poses =====
  const SIZE = 0.92; // makes it about 288 px tall, launch tubes included
  const ANIMS = {
    idle: { n: 8, fps: 4.5, loop: true },
    walk: { n: 12, fps: 10, loop: true },
    turn: { n: 6, fps: 11 },
    brace: { n: 3, fps: 5 }, // 0.6 s of aiming before the first shell
    cannon: { n: 10, fps: 15 },
    missile: { n: 16, fps: 9 },
    tail: { n: 16, fps: 14 },
    roar: { n: 9, fps: 6 },
    death: { n: 14, fps: 6 },
  };
  const AIMS = [-34, -14, 5, 20]; // gun angles that are painted, in degrees (minus = up)
  const STEP = 26; // half a stride, before SIZE
  const aimed = (name) => name === "brace" || name === "cannon";
  function pose(act, i, aim) {
    const A = ANIMS[act], k = i / A.n,
      s = { bob: Math.round(sin(k) * 2), nod: sin(k + 0.1) * 0.03, jaw: 0.12 + sin(k) * 0.05, open: 0, fired: 0, fN: 0, fF: 0, kN: 0, kF: 0, spin: 0,
        aim: 9 + sin(k + 0.3) * 1.2, feet: [0, 1, 2, 3].map(() => ({ x: 0, y: 0 })), flare: 0.5 + sin(k) * 0.3,
        tail: [152 + sin(k) * 3, [4, 6 + sin(k - 0.15) * 1.5, 8 + sin(k - 0.3) * 2.5, 10]] };
    if (act === "walk" || act === "turn") {
      const O = [0.5, 0.5, 0, 0], R = act === "turn" ? 9 : STEP, kk = act === "turn" ? k * 0.9 : k;
      s.feet.forEach((f, j) => {
        const u = (kk + O[j]) % 1;
        if (u < 0.62) f.x = R - (2 * R * u) / 0.62;
        else {
          const v = (u - 0.62) / 0.38;
          f.x = -R + 2 * R * v * v * (3 - 2 * v);
          f.y = Math.sin(v * Math.PI) * 20;
        }
      });
      s.bob = Math.round(-Math.abs(sin(kk + 0.06)) * 4) + 3;
      s.aim += sin(kk * 2) * 1.5;
    }
    if (act === "brace") (s.aim = aim), (s.bob = 2 + i), (s.jaw = 0.25 + i * 0.05), (s.nod = 0.02);
    if (act === "cannon") {
      const F = (a) => (i >= a ? clamp(1 - (i - a) / 3, 0, 1) : 0);
      s.aim = aim;
      s.fN = F(0) > 0.4 ? F(0) : 0;
      s.fF = F(5) > 0.4 ? F(5) : 0;
      s.kN = F(0) * 14;
      s.kF = F(5) * 14;
      s.jaw = 0.4;
      s.bob = 3 + Math.round((s.kN + s.kF) / 7);
    }
    if (act === "tail") {
      // draws the tail up high, holds, then smashes the blades into the ground behind it
      const up = clamp(i / 5, 0, 1) * (i < 7 ? 1 : 0), hit = i >= 8 && i < 12 ? 1 : i === 7 ? 0.5 : i >= 12 ? (16 - i) / 5 : 0, m = (a, u, h) => a + (u - a) * up + (h - a) * hit;
      s.tail = [m(152, 178, 176), [m(4, 9, -5), m(6, 12, -5), m(8, 14, -5), m(10, 12, -5)]];
      s.flare = m(0.5, 1.2, 1);
      s.bob = Math.round(m(0, -2, 5));
      s.jaw = 0.5;
      s.nod = m(0, -0.1, 0.06);
    }
    if (act === "missile") {
      s.open = clamp(i / 5, 0, 1) * clamp((15.5 - i) / 2, 0, 1);
      s.fired = i < 6 ? 0 : i < 14 ? (i - 5) * 0.75 : 4;
      s.bob = i > 5 && i < 14 ? 3 + (i % 2) : 2;
      s.jaw = 0.75 * s.open;
      s.nod = -0.12 * s.open;
    }
    if (act === "roar") {
      const q = clamp(i / 2, 0, 1) * clamp((A.n - i) / 2, 0, 1);
      s.jaw = 0.1 + 0.9 * q;
      s.nod = -0.28 * q;
      s.bob = Math.round(-4 * q) + (i % 2);
      s.aim = 9 + 16 * q;
      s.flare = 0.5 + 0.9 * q;
      s.tail = [152 + 20 * q, [4 + 4 * q, 6 + 5 * q, 8 + 5 * q, 10 + 3 * q]];
    }
    if (act === "death") {
      const q = i / (A.n - 1), e = q * q * (3 - 2 * q);
      s.dead = i > 9;
      s.bob = Math.round(38 * e + (i % 2) * 3 * (1 - q));
      s.nod = 0.5 * e;
      s.jaw = 0.8 - 0.4 * e;
      s.aim = 9 + 44 * e;
      s.tail = [152 + 10 * e, [4 - 6 * e, 6 - 8 * e, 8 - 10 * e, 10 - 12 * e]];
      s.flare = 0.5 + 0.4 * e;
      s.feet[2].x = -14 * e;
      s.feet[0].x = 10 * e;
    }
    return s;
  }
  let cache = {};
  function frame(name, i, step = 0) {
    const key = name + i + (aimed(name) ? "a" + step : "");
    if (!cache[key]) {
      const s = pose(name, i, AIMS[step]);
      dead = !!s.dead;
      LIGHT = dead ? "#3a3218" : "#fff27a";
      RED = dead ? "#3e1a14" : "#ff3b2e";
      C.begin(SIZE);
      colossus(s);
      cache[key] = P.finish();
    }
    return cache[key];
  }
  // every frame, the ones the fight opens with first
  const ORDER = [];
  for (const name of ["idle", "roar", "walk", "turn", "brace", "missile", "tail", "cannon", "death"])
    for (let step = 0; step < (aimed(name) ? AIMS.length : 1); step++) for (let i = 0; i < ANIMS[name].n; i++) ORDER.push([name, i, step]);
  let warmed = 0;
  function warm() {
    for (; warmed < ORDER.length; warmed++) {
      const [name, i, step] = ORDER[warmed];
      if (cache[name + i + (aimed(name) ? "a" + step : "")]) continue;
      frame(name, i, step);
      return true;
    }
    return false;
  }
  const lamps = {};
  function light(c, x, y, r, colour, a) {
    let L = lamps[colour];
    if (!L) {
      L = lamps[colour] = document.createElement("canvas");
      L.width = L.height = 64;
      const q = L.getContext("2d"), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${colour},1)`);
      gr.addColorStop(0.4, `rgba(${colour},.35)`);
      gr.addColorStop(1, `rgba(${colour},0)`);
      q.fillStyle = gr;
      q.fillRect(0, 0, 64, 64);
    }
    c.globalAlpha = clamp(a, 0, 1);
    c.drawImage(L, x - r, y - r, r * 2, r * 2);
  }
  const pick = (name, t) => {
    const A = ANIMS[name], i = Math.floor(t * A.fps + 1e-6);
    return A.loop ? i % A.n : Math.min(A.n - 1, i);
  };
  return {
    name: "tyrant",
    W: 128, // its hit box: the body and legs, without the tail and the gun barrels
    H: 268,
    ANIMS,
    AIMS,
    FIRE: { missile: 6, tail: 8, far: 5 }, // the frames things happen on
    walkSpeed: (2 * STEP * SIZE * ANIMS.walk.fps) / (0.62 * ANIMS.walk.n), // goes with the stride, so the feet never slide
    runSpeed: 0,
    backSpeed: 0,
    length: (name) => ANIMS[name].n / ANIMS[name].fps,
    index: pick,
    marks: (name, t, step) => frame(name, pick(name, t), step).marks,
    muzzle: () => null,
    warm,
    free() {
      cache = {};
      warmed = 0;
    },
    // (x, y) = the ground under it. face = 1 right, -1 left; t = seconds into the animation; step = which gun angle
    draw(c, x, y, face, name, t, time, alpha = 1, step = 0) {
      const i = pick(name, t);
      if (name === "turn" && i >= ANIMS.turn.n / 2) face = -face;
      const f = frame(name, i, step);
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(face, 1);
      c.globalAlpha = alpha;
      c.drawImage(f.canvas, -P.OX, -P.OY);
      c.globalCompositeOperation = "lighter";
      f.glows.forEach(([gx, gy, r, col, a], n) => light(c, gx, gy, r, col, a * alpha * (0.82 + 0.18 * Math.sin(time * 4 + n))));
      c.restore();
    },
  };
}

const HiveTyrantLook = makeHiveTyrant(false),
  HiveTyrantJungle = makeHiveTyrant(true);
