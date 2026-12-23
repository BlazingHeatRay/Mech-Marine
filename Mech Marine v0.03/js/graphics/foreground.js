/*
 * foreground.js — the jungle layer IN FRONT of the level (Dec 20 2026): tall grass, large shrubs and tree trunks
 * that pass between the camera and the marine, like the foreground in Hollow Knight, Ori and Dead Cells.
 *
 * Three depths, each scrolling faster than the level ("parallax" above 1), nearer = faster and darker:
 *   grass    1.18  a fringe of tall dark grass blades along the bottom of the screen, swaying in the wind
 *   shrubs   1.3   big round shrubs with broad leaves poking out, rising from the bottom edge
 *   trees    1.5   tall trunks with lianas and moss that cross the whole screen now and then
 * All three are near-black silhouettes with a thin moonlit rim, so they read as "close to the camera" and never
 * compete with the level, which keeps the strongest contrast.
 *
 * Rules that keep the play area readable (FORE has the numbers):
 *   1. Grass and shrubs only grow where the bottom of the screen shows solid ground, outdoors. Over a pit, fire, an
 *      open drop or inside a cave they sink out of view, so a hazard or a landing spot is never hidden.
 *   2. Trees only cross the screen outdoors (open air or sky in the middle of their column), never in caves, and
 *      never where a pit or fire is in their column.
 *   3. Anything in front of the marine or a living bug fades to see-through; trees also fade over moving platforms.
 *   4. Grass and shrubs keep to the bottom edge; trees are rare (one every few screens).
 * Hive rooms (theme "hive") have no foreground.
 *
 * Foreground.draw(ctx, room, t, cameraX, cameraY, game) is called in screen space after the level is drawn.
 * Each design is painted once into an image; the layout of each room is worked out the first time it is drawn.
 */
const FORE = {
  grass: { k: 1.18, gap: [16, 30], fade: 0.6 },
  shrubs: { k: 1.3, gap: [380, 760], fade: 0.45 },
  trees: { k: 1.5, gap: [1500, 2600], fade: 0.55 },
  col: {
    grass: [[4, 10, 8], [7, 16, 13], [11, 25, 20], [20, 40, 31]],
    shrub: [[3, 8, 6], [5, 12, 10], [9, 20, 16], [18, 36, 28]],
    tree: { body: [3, 7, 6], bark: [7, 14, 12], shade: [2, 5, 4], rim: [17, 34, 27], vine: [5, 12, 10] },
  },
};

const Foreground = (() => {
  const LEANS = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
  let art = null;

  // ---------- art, painted once ----------
  function grassTuft(v, lean) {
    const W = 48,
      H = 84,
      B = PixBuf(W, H),
      R = seeded(700 + v * 41),
      C = FORE.col.grass,
      n = 9 + Math.floor(R() * 6);
    for (let b = 0; b < n; b++) {
      const x0 = W / 2 + (R() - 0.5) * 26,
        h = 24 + R() * 52,
        curve = (R() - 0.5) * 16,
        wide = R() < 0.4, // a broad blade
        lit = R() < 0.35;
      for (let s = 0; s <= h; s += 2) {
        const k = s / h,
          x = x0 + (curve + lean * 1.4) * k * k,
          y = H - 2 - s,
          c = lit && k > 0.6 ? C[3] : k < 0.3 ? C[0] : k < 0.7 ? C[1] : C[2];
        B.blk(x, y, c);
        if (wide && k < 0.7) B.blk(x + 2, y, k < 0.3 ? C[0] : C[1]);
      }
      if (h > 60 && R() < 0.5) {
        // a seed head on the tallest blades
        const tx = x0 + curve + lean * 1.4,
          ty = H - 2 - h;
        for (let q = 0; q < 5; q++) B.blk(tx + (q % 2 ? 2 : -2), ty + q * 2, C[2]);
      }
    }
    if (v % 2 === 0) bioScatter(B, 2, 0, W, 0, H - 30, 0.35, R, BIO_COLS, 4);
    return B.canvas();
  }
  // broad, round-tipped leaves (banana and elephant-ear shapes) from a point near the bottom
  function broadLeaves(B, cx, by, n, C, R) {
    for (let l = 0; l < n; l++) {
      const dir = (l % 2 ? 1 : -1) * (R() < 0.8 ? 1 : -1),
        a0 = -Math.PI / 2 + dir * (0.2 + R() * 0.7),
        len = 90 + R() * 60,
        wid = 16 + R() * 14,
        droop = 0.3 + R() * 0.7,
        split = R() < 0.5 ? 0.45 + R() * 0.3 : 2; // where a tear in the blade starts (2 = none)
      let x = cx + (R() - 0.5) * 60,
        y = by;
      for (let s = 0; s < len; s += 2) {
        const k = s / len,
          a = a0 + dir * k * droop,
          ww = k < 0.22 ? 2 : Math.sqrt(Math.max(0, Math.sin(((k - 0.22) / 0.78) * Math.PI))) * wid;
        x += Math.cos(a) * 2;
        y += Math.sin(a) * 2;
        const nx = -Math.sin(a),
          ny = Math.cos(a);
        for (let w = -ww; w <= ww; w += 1.5) {
          if (k > split && Math.abs(w - ww * 0.3) < 1.6) continue;
          B.blk(x + nx * w, y + ny * w, w < -ww + 2.5 ? C[3] : Math.abs(w) < 1.6 ? C[2] : C[1]);
        }
      }
    }
  }
  function shrub(v) {
    const W = 340,
      H = 230,
      B = PixBuf(W, H),
      R = seeded(800 + v * 59),
      C = FORE.col.shrub;
    if (v % 3 === 2) broadLeaves(B, W / 2, H + 6, 6 + Math.floor(R() * 3), C, R); // a clump of big leaves only
    else {
      shrubMass(B, W / 2, H, 220 + R() * 90, 130 + R() * 60, C, R);
      broadLeaves(B, W / 2 + (R() - 0.5) * 80, H - 40, 2 + Math.floor(R() * 2), C, R); // big leaves poking out
    }
    bioScatter(B, 10, 0, W, 0, H - 10, 0.4, R, BIO_COLS, 6);
    return B.canvas();
  }
  function tree(v) {
    const C = FORE.col.tree,
      W = 260,
      H = 900,
      B = PixBuf(W, H),
      R = seeded(950 + v * 71),
      tw = ev(40 + R() * 24),
      lean = (R() - 0.5) * 50;
    const tx = (y) => W / 2 + lean * (1 - y / H);
    for (let y = 120; y < H; y += 2) {
      const f = Math.max(0, (y - (H - 110)) / 110),
        w = tw + ev(f * f * 70),
        x0 = ev(tx(y) - w / 2);
      B.rect(x0, y, w, 2, C.body);
      B.rect(x0, y, 2, 2, C.shade);
      B.rect(x0 + w - 4, y, 2, 2, C.rim); // moonlit right edge
      for (let x = x0 + 4; x < x0 + w - 6; x += 2) if (hsh(x * 31 + Math.floor(y / 18) * 977 + v) % 7 === 0) B.blk(x, y, C.bark); // bark furrows
    }
    // knots and a broken branch stub
    for (let k = 0; k < 3; k++) {
      const y = 260 + R() * 420,
        x = tx(y) + (R() - 0.5) * tw * 0.5;
      B.rect(ev(x - 4), ev(y - 6), 8, 12, C.shade);
      B.rect(ev(x - 2), ev(y - 4), 2, 8, C.bark);
    }
    const sy = 300 + R() * 200,
      sd = R() < 0.5 ? -1 : 1;
    for (let s = 0; s < 44; s += 2) B.rect(ev(tx(sy) + sd * (tw / 2 + s)), ev(sy - s * 0.4), 2, ev(10 - s * 0.15), C.body);
    // moss and small shrubs clinging to the trunk
    for (let k = 0; k < 3; k++) {
      const y = 280 + R() * 420,
        side = R() < 0.5 ? -1 : 1;
      shrubMass(B, tx(y) + side * tw * 0.45, y, 34 + R() * 26, 18 + R() * 12, FORE.col.shrub, R);
    }
    // leaves where the trunk leaves the top of the screen
    for (let k = 0; k < 7; k++) shrubMass(B, tx(200) + (R() - 0.5) * 220, 210 + R() * 120, 70 + R() * 60, 40 + R() * 30, FORE.col.shrub, R);
    // lianas hanging down past the trunk
    for (let k = 0; k < 3; k++) {
      const x0 = tx(240) + (R() - 0.5) * 160,
        len = 220 + R() * 300;
      for (let y = 0; y < len; y += 2) {
        const x = x0 + Math.sin(y * 0.015 + k) * 10;
        B.blk(x, 240 + y, C.vine);
        if (y % 16 === 10) B.blk(x + (y % 32 ? 2 : -2), 240 + y, FORE.col.shrub[2]);
      }
    }
    // faint light from the wood: veins up the trunk (no dots in the leaves)
    for (const off of [-0.2, 0.18]) {
      const vp = [];
      for (let y = 140; y < H - 20; y += 3) vp.push([tx(y) + off * tw + Math.sin(y * 0.04 + off * 7) * tw * 0.1, y]);
      glowVein(B, vp, BIO_COLS[v % 2], 0.4, 5);
    }
    return B.canvas();
  }
  function getArt() {
    if (!art)
      art = {
        grass: [0, 1, 2, 3, 4, 5].map((v) => LEANS.map((l) => grassTuft(v, l))),
        shrubs: [0, 1, 2, 3, 4, 5].map(shrub),
        trees: [0, 1, 2].map(tree),
      };
    return art;
  }

  // ---------- layout of one room ----------
  function build(r) {
    if (r.theme === "hive") return null;
    getArt();
    const out = {};
    for (const [name, L] of Object.entries({ grass: FORE.grass, shrubs: FORE.shrubs, trees: FORE.trees })) {
      const R = seeded(r.w * 7919 + r.h * 31 + name.length * 977),
        len = r.w * TILE * L.k + VW,
        list = [];
      for (let x = (R() * L.gap[1]) | 0; x < len; x += L.gap[0] + R() * (L.gap[1] - L.gap[0]))
        list.push({ x: ev(x), v: Math.floor(R() * (name === "trees" ? 3 : 6)), s: 0, a: 1, ph: R() * 6 });
      out[name] = list;
    }
    return out;
  }

  // ---------- drawing ----------
  function draw(g, r, t, cx, cy, game) {
    if (r.fore === undefined) r.fore = build(r);
    const F = r.fore;
    if (!F) return;
    const A = getArt(),
      T = (sx, sy) => tileAt(r, Math.floor((cx + sx) / TILE), Math.floor((cy + sy) / TILE)),
      p = game.p,
      who = p.downT > 0 ? [] : [[p.x - cx, p.y - cy, p.w, p.h]];
    for (const e of r.enemies || []) if (e.hp > 0 && e.x !== undefined) who.push([e.x - cx, e.y - cy, e.w, e.h]);
    const covers = (x0, y0, x1, y1) => who.some(([x, y, w, h]) => x + w > x0 && x < x1 && y + h > y0 && y < y1);
    // is the bottom of the screen solid ground from x0 to x1, with no pit or fire near it?
    const ground = (x0, x1) => {
      let n = 0,
        ok = 0;
      for (let x = x0; x <= x1; x += 16) {
        n++;
        if (T(x, VH - 6) === 1) ok++;
        for (const y of [VH - 150, VH - 110, VH - 70, VH - 30, VH + 30]) {
          const v = T(x, y);
          if (v === 2 || v === 4) return false;
        }
        if (T(x, VH - 140) === 3) return false; // inside a cave: no grass or shrubs
      }
      return ok >= n * 0.8;
    };
    const ease = (o, show, alpha) => {
      o.s += ((show ? 1 : 0) - o.s) * 0.12;
      o.a += (alpha - o.a) * 0.12;
    };
    // grass fringe
    const G = FORE.grass;
    for (const o of F.grass) {
      const sx = ev(o.x - cx * G.k);
      if (sx < -48 || sx > VW) continue;
      const img0 = A.grass[o.v][4],
        top = VH - img0.height + 22;
      ease(o, ground(sx + 12, sx + 36), covers(sx + 8, top + 10, sx + 40, VH) ? G.fade : 1);
      if (o.s < 0.03) continue;
      const lean = 3 * Math.sin(t * 1.1 + o.x * 0.006) + 1.6 * Math.sin(t * 2.2 + o.x * 0.03 + o.ph) + 3 * Math.max(0, Math.sin(t * 0.37 - o.x * 0.002)) ** 6;
      g.globalAlpha = o.a;
      g.drawImage(A.grass[o.v][clamp(Math.round(lean / 2) + 4, 0, 8)], sx, ev(top + (1 - o.s) * img0.height));
    }
    // large shrubs
    const S = FORE.shrubs;
    for (const o of F.shrubs) {
      const img = A.shrubs[o.v],
        sx = ev(o.x - cx * S.k);
      if (sx < -img.width || sx > VW) continue;
      const top = VH - img.height + 50;
      ease(o, ground(sx + img.width * 0.2, sx + img.width * 0.8), covers(sx + 50, top + 50, sx + img.width - 50, VH) ? S.fade : 1);
      if (o.s < 0.03) continue;
      g.globalAlpha = o.a;
      g.drawImage(img, sx, ev(top + (1 - o.s) * img.height));
    }
    // trees crossing the screen
    const TR = FORE.trees;
    for (const o of F.trees) {
      const img = A.trees[o.v],
        sx = ev(o.x - cx * TR.k);
      if (sx < -img.width || sx > VW) continue;
      const mid = sx + img.width / 2,
        outdoors = [60, 200].every((y) => [0, 5].includes(T(mid, y))),
        safe = [VH - 150, VH - 110, VH - 70, VH - 30, VH + 30].every((y) => ![2, 4].includes(T(mid, y)));
      // see-through in front of the marine, a bug or a platform (so a landing spot is never hidden)
      const onPlat = (r.plats || []).some((pl) => pl.x - cx + pl.w > mid - 50 && pl.x - cx < mid + 50 && pl.y - cy > -20 && pl.y - cy < VH);
      ease(o, outdoors && safe, onPlat || covers(mid - 50, -999, mid + 50, VH) ? TR.fade : 1);
      if (o.s < 0.03) continue;
      g.globalAlpha = o.a * o.s; // trees fade in and out rather than sinking
      g.drawImage(img, sx, VH + 60 - img.height);
    }
    g.globalAlpha = 1;
  }
  return { draw, build };
})();
