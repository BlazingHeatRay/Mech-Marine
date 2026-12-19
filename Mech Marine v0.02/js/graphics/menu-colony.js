/*
 * menu-colony.js — the wrecked O'Neill cylinder on the left of the title menu: a spinning space colony torn in half
 * around a burning breach, shedding debris.
 *
 *   buildShell()   the parts that don't spin: frame rings, end caps, broken mirror panels, the spine and torn decks
 *                  inside the breach. Painted once with the same steel as the warship (pixel-art.js).
 *   drawHull(t)    the two spinning halves. Their outside is a wrapped map of land strips and window strips, drawn
 *                  fresh each frame so the strips roll past as the cylinder turns.
 *   drawDebris()   the wreckage drifting around it
 * Numbers are art pixels (2x2 on screen) measured from the middle of the cylinder, unless they say otherwise.
 */

const COLONY = { x: 136, y: 252 }; // screen position of the middle
const Colony = (() => {
  const HALF = 46, // half its length
    R = 17, // radius
    TEAR = 10, // half the width of the gap
    SPIN = 0.35,
    AROUND = 108; // pixels around the circumference of the map: 6 strips, land and window by turns
  // how far each torn edge sticks into the gap, row by row
  const jag = [0, 1].map((s) => Array.from({ length: R * 2 }, (_, y) => (hsh((y >> 1) * 31 + s * 977) % 6) + (hsh(y * 7 + s) % 2)));
  const edgeL = (row) => -TEAR - jag[0][row] + 3,
    edgeR = (row) => TEAR + jag[1][row] - 3;

  // ===== The map of the outside =====
  const LAND = ["#4f7a44", "#3f6a3c", "#2f5733", "#8a6a3e", "#6d5232"],
    map = [];
  for (let v = 0; v < AROUND; v++)
    for (let u = 0; u < HALF * 2; u++) {
      const strip = Math.floor(v / 18),
        q = v % 18,
        r = hsh(u * 131 + v * 7919) % 100;
      let c;
      if (q === 0 || q === 17) c = "#657483"; // steel beam between strips
      else if (u % 12 === 0) c = "#4d5a68"; // ribs
      else if (strip % 2) {
        const pane = hsh(Math.floor(u / 12) * 17 + strip * 5 + (q > 8 ? 3 : 0)) % 10; // window strip: some panes are dead
        c = pane < 3 ? "#141b25" : pane < 5 ? "#23364a" : (u + q) % 9 < 2 ? "#8fc4e0" : "#4a7896";
      } else {
        const patch = hsh(Math.floor(u / 5) * 73 + Math.floor(q / 4) * 37 + strip) % 5;
        c = r < 6 ? "#ffd98a" : r < 14 ? LAND[(patch + 1) % 5] : LAND[patch]; // fields, woods and town lights
      }
      map.push(rgbOf(c));
    }

  const hull = document.createElement("canvas");
  hull.width = HALF * 2;
  hull.height = R * 2;
  hull.ox = HALF;
  hull.oy = R;
  const hc = hull.getContext("2d"),
    img = hc.createImageData(HALF * 2, R * 2);
  const SHADE = [0.2, 0.36, 0.55, 0.78, 1.05]; // five steps of light, so it stays pixel art
  function drawHull(t, x, y) {
    const turn = ((t * SPIN) / 6.2832) * AROUND;
    for (let row = 0; row < R * 2; row++) {
      const s = (row + 0.5 - R) / R,
        a = Math.asin(s),
        v = Math.floor((((a / 6.2832) * AROUND + AROUND - turn) % AROUND) + AROUND) % AROUND,
        light = 0.62 - 0.55 * s - 0.5 * s * s; // lit from above
      for (let u = 0; u < HALF * 2; u++) {
        const i = (row * HALF * 2 + u) * 4,
          px = u - HALF;
        if (px >= edgeL(row) && px < edgeR(row)) {
          img.data[i + 3] = 0;
          continue;
        }
        const c = map[v * HALF * 2 + u],
          k = SHADE[clamp(Math.floor(light * 5 + dither(u, row) * 0.8), 0, 4)],
          soot = Math.min(Math.abs(px - edgeL(row)), Math.abs(px - edgeR(row) + 1)), // blackened near the tear
          d = k * (soot < 2 ? 0.35 : soot < 6 && dither(u, row) > soot / 7 ? 0.5 : 1),
          blue = row > R * 2 - 4 ? 34 : 0; // the planet's light underneath
        img.data.set([c[0] * d, c[1] * d + blue * 0.6, c[2] * d + blue, 255], i);
      }
    }
    hc.putImageData(img, 0, 0);
    putArt(hull, x, y);
  }

  // ===== The parts that don't spin =====
  let behind = null,
    front = null;
  function buildShell() {
    // behind the hull: spine, torn decks, mirrors
    let a = new PixelArt(130, 90, 65, 45);
    const P = (...q) => a.plate(...q),
      B = (...q) => a.box(...q);
    // upper mirror, hanging torn off its strut
    B(-1, -27, 2, 11, 2, "steel");
    P([[-27, -36], [-9, -32], [-9, -28], [-28, -32]], 4, "pale");
    P([[-6, -30], [17, -24], [16, -20], [-7, -26]], 3.6, "pale");
    for (const x of [-22, -16, -2, 4, 10]) a.seam([[x, -36], [x, -19]], -1.6);
    // lower mirror, snapped in half
    B(-1, 16, 2, 11, 2, "steel");
    P([[-24, 25], [-2, 24], [0, 28], [-23, 29]], 3.4, "pale");
    for (const x of [-18, -12, -6]) a.seam([[x, 24], [x, 29]], -1.6);
    // inside the breach: dark rooms, broken spine, bent girders
    B(-13, -14, 26, 28, 0.4, "dark");
    for (const y of [-10, -4, 5, 11]) a.seam([[-13, y], [13, y]], 1.6);
    B(-14, -2, 11, 4, 3, "steel");
    P([[4, -3], [14, -2], [14, 2], [6, 2]], 3, "steel");
    P([[-9, -13], [-7, -13], [0, -6], [-2, -5]], 3, "steel");
    P([[8, 13], [6, 13], [1, 6], [3, 5]], 2.6, "steel");
    behind = a.bake();
    // in front: frame rings, rails and end caps
    a = new PixelArt(130, 50, 65, 25);
    for (const x of [-46, -34, -22, 21, 33, 44]) a.box(x, -R - 1, 2, R * 2 + 2, 2.4, "steel");
    for (const y of [-12, -5, 3, 10]) for (const x of [-46, -34, -22, 21, 33, 44]) a.dot(x, y, "#1c242e", 2, 1);
    for (const s of [-1, 1]) {
      const X = (x) => x * s;
      a.plate([[X(46), -14], [X(50), -10], [X(50), 10], [X(46), 14]], 2.4, "steel");
      a.plate([[X(50), -6], [X(54), -4], [X(54), 4], [X(50), 6]], 2.8, "pale");
    }
    a.box(-60, -1, 7, 2, 3, "steel"); // docking spike; the other one is sheared off
    a.plate([[54, -2], [57, -2], [56, 0], [57, 2], [54, 2]], 2, "dark");
    for (const [x, y] of [[-48, -5], [-48, 4], [48, 1]]) a.dot(x, y, "#ffd98a");
    front = a.bake();
  }

  // ===== Wreckage =====
  const junk = Array.from({ length: 46 }, () => ({
    a: rnd() * 6.283,
    s: 1.5 + rnd() * 5,
    p: rnd() * 180,
    k: (rnd() * 4) | 0,
    spin: (rnd() - 0.5) * 1.6,
    o: rnd() * 6,
    hot: rnd() < 0.14,
    big: rnd() < 0.3,
    c: rnd() < 0.5 ? "#586573" : "#3d4855", // the hull's own steel
  }));
  const SHAPES = [
    [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [1, 1], [2, 2], [1, 0]],
    [[0, 0], [0, 1], [0, 2], [1, 1]],
    [[2, 0], [1, 1], [0, 2], [2, 1]],
  ]; // one scrap of plating at four turn angles
  function drawDebris(t, half, x0, y0) {
    junk.forEach((p, i) => {
      if (i % 2 !== half) return;
      const dist = (p.p + p.s * t) % 180,
        x = x0 + Math.cos(p.a) * dist * 1.05,
        y = y0 + Math.sin(p.a) * dist * 0.6,
        al = Math.min(1, dist / 24) * Math.min(1, (180 - dist) / 40);
      if (al <= 0) return;
      const turn = ((Math.floor(t * p.spin + p.o) % 4) + 4) % 4,
        z = p.big ? PX * 2 : PX;
      ctx.globalAlpha = Math.ceil(al * 4) / 4;
      ctx.fillStyle = p.hot && dist < 70 ? (dist < 35 ? "#ffb347" : "#c46a3a") : p.c;
      for (const [dx, dy] of SHAPES[(p.k + turn) % 4]) ctx.fillRect(snap(x) + dx * z, snap(y) + dy * z, z, z);
      if (p.big) {
        ctx.fillStyle = "#aebbc6"; // lit edge
        ctx.fillRect(snap(x), snap(y), PX, PX);
      }
    });
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    if (!front) buildShell();
    const { x, y } = COLONY,
      dotAt = (u, v, c, w = 1, h = 1) => {
        ctx.fillStyle = c;
        ctx.fillRect(x + u * PX, y + v * PX, w * PX, h * PX);
      };
    drawDebris(t, 0, x, y);
    putArt(behind, x, y);
    // fire deep in the breach, in three flickering steps
    const f = 0.75 + 0.25 * Math.sin(t * 5) * Math.sin(t * 2.3);
    pixelGlow(x, y, 44, "255,110,40", 0.55 * f);
    pixelGlow(x - 4, y + 6, 20, "255,190,110", 0.7 * f);
    for (let i = 0; i < 9; i++) {
      const h = 1 + (hsh(i * 53 + Math.floor(t * 9)) % 4);
      dotAt(-9 + i * 2, 10 - h, i % 3 ? "#ff8a3a" : "#ffd27a", 1, h); // flames along the lowest deck
    }
    drawHull(t, x, y);
    for (let row = 0; row < R * 2; row += 1)
      if (hsh(row * 91 + Math.floor(t * 3 + row)) % 5 < 2) {
        dotAt(edgeL(row) - 1, row - R, row % 3 ? "#d8602c" : "#ffb35a"); // molten edges
        dotAt(edgeR(row), row - R, row % 4 ? "#d8602c" : "#ffb35a");
      }
    putArt(front, x, y);
    if (Math.sin(t * 7) * Math.sin(t * 1.3) > 0.25) dotAt(47, -11, "#ff4b4b"); // dying warning light
    for (let k = 0; k < 3; k++)
      if (Math.random() < 0.3) dotAt(((Math.random() * 18) | 0) - 9, ((Math.random() * 28) | 0) - 14, Math.random() < 0.5 ? "#fff1c0" : "#ff9a40"); // sparks
    // a small secondary blast now and then
    const ph = (t % 6.4) / 0.5;
    if (ph < 1) {
      const s = 4 + ph * 14;
      ctx.globalAlpha = 1 - ph;
      sq(x + 40, y - 14, s * 1.8, "rgba(255,120,40,.4)");
      sq(x + 40, y - 14, s, "#ffb347");
      sq(x + 40, y - 14, s * 0.4, "#fff6d0");
      ctx.globalAlpha = 1;
    }
    drawDebris(t, 1, x, y);
  }
  return { draw };
})();
