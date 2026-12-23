/*
 * jungle-backdrop.js — the night sky and jungle drawn behind every jungle room (remade Dec 20 2026).
 *
 * Layers, back to front (the number is how fast each one scrolls compared with the level, "parallax"):
 *   sky        0     dark gradient, stars, the moon with a stepped halo, faint moonbeams, tracer fire
 *   far ridge  0.08  2-tone jungle crowns close to the sky colour, orange glow of distant fires on the horizon
 *   mid        0.2   jungle crowns, palms and tall trees, burning treetops, ground mist
 *   near-mid   0.38  crowns with moonlit edges, trunks, hanging vines, undergrowth, mist
 *   near       0.72  huge rainforest trees with buttress roots and lianas, fern undergrowth, fires at their roots
 * Farther layers are lighter and bluer (closer to the sky colour) and have less detail; nearer layers are darker with
 * more contrast. All of them stay darker than the level itself, so the marine, the bugs and the ground stand out.
 *
 * Every layer is painted ONCE into an image (a "strip" that repeats sideways) when the game starts; each frame only
 * copies the strips and draws what moves: fires, smoke, stars, embers and tracer fire. The plants that grow on the
 * level itself (grass, bushes, vines, foreground leaves, fireflies) are in flora.js.
 *
 * The scenery is tied to the LOWEST part of the room: with the camera at the bottom, the jungle floor sits at the
 * bottom of the screen. Climbing lets it sink away, by at most RISE pixels however tall the room is.
 *
 * Shared helpers made here and used by other files:
 *   PixBuf(w, h)              a pixel buffer for painting art in code (fast), turned into a canvas with .canvas()
 *   drawGlow(g, x, y, r, rgb, a)  a soft round light made of a few stepped rings (fires, the moon, fireflies)
 *   flame(x, y, w, h, t, seed)    a pixel flame (also used for the fire pits in levels)
 * drawJungle(t, cameraX, cameraY, roomHeight) draws it all; roomHeight is in pixels.
 */

// ---------- shared helpers ----------
function PixBuf(w, h) {
  const img = new ImageData(w, h),
    D = new Uint32Array(img.data.buffer);
  const pack = (c) => ((c[3] === undefined ? 255 : c[3]) << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
  const B = {
    w,
    h,
    D,
    px(x, y, c) {
      x |= 0;
      y |= 0;
      if (x >= 0 && y >= 0 && x < w && y < h) D[y * w + x] = pack(c);
    },
    blk(x, y, c, s = 2) {
      // an s×s block (the art is made of 2×2 "pixels")
      const v = pack(c);
      x |= 0;
      y |= 0;
      for (let j = y; j < y + s; j++) if (j >= 0 && j < h) for (let i = x; i < x + s; i++) if (i >= 0 && i < w) D[j * w + i] = v;
    },
    rect(x, y, ww, hh, c) {
      const v = pack(c);
      x |= 0;
      y |= 0;
      for (let j = Math.max(0, y); j < Math.min(h, y + hh); j++)
        for (let i = Math.max(0, x); i < Math.min(w, x + ww); i++) D[j * w + i] = v;
    },
    get(x, y) {
      return x >= 0 && y >= 0 && x < w && y < h ? D[y * w + x] : 0;
    },
    canvas() {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      c.getContext("2d").putImageData(img, 0, 0);
      return c;
    },
  };
  return B;
}
// seeded random numbers (same art every time)
function seeded(s) {
  s = (s % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
// A big leafy shrub: several round lobes with leaf-tip edges, sitting on baseY, lit on its upper right.
// cols = [shadow, body, lit, rim]. Used by the backdrop layers, the level's own plants and the foreground.
function shrubMass(B, cx, baseY, w, h, cols, R, wrap = 0) {
  const n = 4 + Math.floor(w / 28),
    lobes = [];
  for (let k = 0; k < n; k++) {
    const f = (k + 0.5) / n,
      lr = h * (0.28 + R() * 0.2) * (0.7 + 0.5 * Math.sin(f * Math.PI)),
      lx = cx + (f - 0.5) * w * 0.8 + (R() - 0.5) * 10,
      ly = baseY - lr * 0.7 - Math.sin(f * Math.PI) * (h - lr * 1.7) * (0.6 + R() * 0.4);
    lobes.push([lx, ly, lr, R() * 9]);
  }
  for (const [lx, ly, lr, ph] of lobes) {
    for (let y = -lr - 8; y <= lr; y += 2) {
      if (ly + y > baseY) break;
      for (let x = -lr - 8; x <= lr + 8; x += 2) {
        const a = Math.atan2(y, x),
          edge = lr * (0.84 + 0.16 * Math.abs(Math.sin(a * 6 + ph))) + (hsh((x + 99) * 31 + (y + 99) * 977 + (ph * 100) | 0) % 3),
          d = Math.hypot(x, y);
        if (d > edge) continue;
        const lit = (x - y) / lr,
          c = d > edge - 3 && lit > 0.55 ? cols[3] : lit > 0.3 && d > edge - 7 ? cols[2] : lit < -0.35 ? cols[0] : cols[1];
        const px = ev(lx + x),
          py = ev(ly + y);
        B.blk(px, py, hsh(px * 7919 + py * 31) % 11 === 0 ? cols[0] : c);
        if (wrap) B.blk(px + (px < wrap / 2 ? wrap : -wrap), py, c);
      }
    }
    // pointed leaf tips sticking out of the upper edge
    for (let t = 0; t < 4; t++) {
      const a = -Math.PI * (0.15 + R() * 0.7),
        len = 6 + R() * 10;
      for (let s = 0; s < len; s += 2) {
        const px = ev(lx + Math.cos(a) * (lr * 0.9 + s)),
          py = ev(ly + Math.sin(a) * (lr * 0.9 + s));
        if (py > baseY) continue;
        B.blk(px, py, Math.cos(a) > 0.2 ? cols[2] : cols[1]);
        if (wrap) B.blk(px + (px < wrap / 2 ? wrap : -wrap), py, cols[1]);
      }
    }
  }
}
// Bioluminescent specks on the backdrop's plants (alien night): a bright dot with a halo blended into the art around
// it (never into empty sky). strength: how bright, lower for farther layers.
const BIO_COLS = [
  [70, 240, 150],
  [70, 150, 255],
]; // green and blue only: pink belongs to the cave mushrooms
function bioSpeck(B, x, y, col, strength, r = 6) {
  x = ev(x);
  y = ev(y);
  if (!B.get(x, y)) return false;
  for (let dy = -r; dy <= r; dy += 2)
    for (let dx = -r; dx <= r; dx += 2) {
      const d = Math.hypot(dx, dy) / r;
      if (d > 1) continue;
      const v = B.get(x + dx, y + dy);
      if (!v) continue;
      const a = d < 0.2 ? strength : strength * 0.35 * (1 - d),
        o = [v & 255, (v >> 8) & 255, (v >> 16) & 255];
      B.blk(x + dx, y + dy, [o[0] + (col[0] - o[0]) * a, o[1] + (col[1] - o[1]) * a, o[2] + (col[2] - o[2]) * a]);
    }
  return true;
}
// light coming from the wood: a vein along a list of points, each spreading a little glow into the art around it
function glowVein(B, pts, col, strength, r = 4) {
  pts.forEach(([x, y], i) => {
    if (Math.sin(i * 0.37 + x * 0.05) < -0.75) return; // short gaps where the vein dives under the bark
    bioSpeck(B, x, y, col, strength, r);
  });
}
function bioScatter(B, n, x0, x1, y0, y1, strength, R, cols = BIO_COLS, r = 6) {
  for (let k = 0, tries = 0; k < n && tries < n * 6; tries++)
    if (bioSpeck(B, x0 + R() * (x1 - x0), y0 + R() * (y1 - y0), cols[Math.floor(R() * cols.length)], strength, r)) k++;
}
// Soft light: 4 stepped rings in 4px steps, cached per size and colour. Drawn added on top ("lighter").
const GLOWS = new Map();
function glowSprite(r, rgb) {
  r = Math.max(4, Math.round(r / 4) * 4);
  const key = r + ":" + rgb;
  let c = GLOWS.get(key);
  if (c) return c;
  const B = PixBuf(r * 2, r * 2),
    steps = [0.32, 0.2, 0.11, 0.05];
  for (let y = 0; y < r * 2; y += 4)
    for (let x = 0; x < r * 2; x += 4) {
      const d = Math.hypot(x + 2 - r, y + 2 - r) / r;
      if (d >= 1) continue;
      const a = steps[Math.min(3, Math.floor(d * 4))];
      B.blk(x, y, [rgb[0], rgb[1], rgb[2], Math.round(a * 255)], 4);
    }
  c = B.canvas();
  GLOWS.set(key, c);
  return c;
}
function drawGlow(g, x, y, r, rgb, a = 1) {
  const c = glowSprite(r, rgb);
  const op = g.globalCompositeOperation,
    al = g.globalAlpha;
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = al * a;
  g.drawImage(c, ev(x - c.width / 2), ev(y - c.height / 2));
  g.globalCompositeOperation = op;
  g.globalAlpha = al;
}

// ---------- tracer fire across the sky ----------
const Sky = { next: 1, list: [], flash: 0 };
function skyStep(dt) {
  // tracer streams cross the sky now and then and light it up
  Sky.next -= dt;
  Sky.flash = Math.max(0, Sky.flash - dt * 1.6);
  if (Sky.next <= 0) {
    Sky.next = 1.5 + Math.random() * 4;
    Sky.flash = 1;
    const dir = Math.random() < 0.5 ? -1 : 1,
      n = 4 + Math.floor(Math.random() * 5),
      sp = 520 + Math.random() * 300,
      x = dir > 0 ? -20 + Math.random() * 300 : VW - 280 + Math.random() * 300,
      y = 80 + Math.random() * 150,
      ang = dir > 0 ? -Math.random() * 0.7 : Math.PI + Math.random() * 0.7,
      c = ["#ffef9a", "#ff8a3a", "#9dff7a"][Math.floor(Math.random() * 3)];
    for (let k = 0; k < n; k++)
      Sky.list.push({
        x: x + Math.random() * 12,
        y: y + Math.random() * 12,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        age: -k * 0.07,
        life: 0.8 + Math.random() * 0.3,
        c,
      });
  }
  for (const s of Sky.list) {
    s.age += dt;
    if (s.age > 0) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }
  Sky.list = Sky.list.filter((s) => s.age < s.life);
}
function drawSky() {
  if (Sky.flash > 0) {
    ctx.fillStyle = `rgba(255,190,120,${Sky.flash * 0.16})`;
    ctx.fillRect(0, 0, VW, VH * 0.6);
  }
  for (const s of Sky.list) {
    if (s.age < 0) continue;
    for (let k = 0; k < 8; k++) {
      ctx.globalAlpha = Math.max(0, (1 - k / 8) * (1 - s.age / s.life));
      sq(s.x - s.vx * 0.012 * k, s.y - s.vy * 0.012 * k, k ? 4 : 6, s.c);
    }
  }
  ctx.globalAlpha = 1;
}
function flame(x, y, w, hh, t, s) {
  // pixel flame rising from (x,y); w in multiples of 4
  for (let k = 0; k < w / 4; k++) {
    const f = 0.5 + 0.5 * Math.sin(t * 9 + s + k * 1.7),
      h = Math.round((hh * (0.45 + 0.55 * f)) / 2) * 2,
      h2 = Math.round((h * 0.55) / 2) * 2;
    ctx.fillStyle = "#ff6a1a";
    ctx.fillRect(x + k * 4, y - h, 4, h);
    ctx.fillStyle = "#ffd23a";
    ctx.fillRect(x + k * 4, y - h2, 4, h2);
  }
}

// ---------- layout ----------
const FLOOR = 500, // how far down the screen the near jungle floor is when the camera is at the bottom of the room
  RISE = 170; // how much further down it has sunk when the camera is at the top
// How far the near scenery has sunk, 0 (bottom of the room) to RISE (top). Never scrolls faster than 55% of the camera.
function jungleSink(cy, roomH) {
  const range = roomH - VH; // how far the camera can travel
  return range <= 0 ? 0 : clamp(range - cy, 0, range) * Math.min(0.55, RISE / range);
}

// Colours of each layer, far to near. [r,g,b]
const JUNGLE = {
  sky: [
    [3, 5, 12],
    [6, 12, 22],
    [10, 22, 30],
    [14, 30, 36],
  ], // top to horizon, 4 bands with dithered steps between them
  star: "#cfe3ff",
  moon: ["#e8f0de", "#bfcbb4", "#9aa892"],
  far: { body: [13, 28, 36], top: [20, 40, 50], glow: [255, 120, 50] },
  mid: { body: [10, 24, 27], lit: [24, 48, 48], dim: [15, 33, 35], mist: [24, 46, 50] },
  near: {
    body: [7, 19, 18],
    lit: [30, 60, 50],
    dim: [11, 27, 25],
    trunk: [6, 15, 14],
    trunkLit: [22, 44, 39],
    vine: [10, 28, 23],
    mist: [20, 40, 42],
  },
  front: {
    body: [4, 10, 8],
    bark: [10, 21, 18],
    lit: [28, 54, 44],
    shade: [7, 15, 13],
    leaf: [[4, 11, 9], [7, 19, 15], [12, 30, 24], [24, 48, 38]],
    vine: [9, 22, 17],
    ground: [3, 8, 6],
  },
  smoke: "#151513",
};

const P = 2048, // width of each repeating strip (pixels)
  TOPPAD = 190; // room above a layer's base line for the tallest tree crowns
const STRIP_H = TOPPAD + VH + 140;

// Crowns: a row of rounded treetops (bumps). Returns the top edge per 2px column and which bump made it.
function crownProfile(R, base, n, rMin, rMax, hMin, hMax, quant) {
  const bumps = [];
  for (let k = 0; k < n; k++)
    bumps.push({
      x: R() * P,
      r: rMin + R() * (rMax - rMin),
      h: hMin + R() * (hMax - hMin),
    });
  const top = new Float32Array(P / 2),
    side = new Int8Array(P / 2); // +1: the right (moonlit) half of a crown, -1: the left half
  for (let i = 0; i < P / 2; i++) top[i] = TOPPAD + base * 0 + 9999;
  for (const b of bumps)
    for (const off of [-P, 0, P]) {
      const cx = b.x + off,
        cy = TOPPAD - b.h + b.r;
      for (let x = Math.floor((cx - b.r) / 2) * 2; x <= cx + b.r; x += 2) {
        if (x < 0 || x >= P) continue;
        const dx = x + 1 - cx;
        if (Math.abs(dx) > b.r) continue;
        // lumpy crowns: small leaf clumps along the edge
        const y = cy - Math.sqrt(b.r * b.r - dx * dx) + Math.abs(Math.sin(x * 0.21 + b.x)) * 3;
        if (y < top[x / 2]) {
          top[x / 2] = y;
          side[x / 2] = dx > b.r * 0.15 ? 1 : dx < -b.r * 0.35 ? -1 : 0;
        }
      }
    }
  for (let i = 0; i < P / 2; i++) {
    if (top[i] > TOPPAD + 40) top[i] = TOPPAD + 40; // no gaps down to the ground
    top[i] = Math.round(top[i] / quant) * quant;
  }
  return { top, side };
}
// a palm silhouette: thin bent trunk and drooping fronds
function palm(B, x, y, hgt, col, lit, R) {
  const lean = (R() - 0.5) * 30;
  let tx = x,
    ty = y;
  for (let k = 0; k <= hgt; k += 2) {
    const f = k / hgt;
    tx = x + lean * f * f;
    ty = y - k;
    B.blk(tx, ty, col);
    B.blk(tx + 2, ty, col);
  }
  for (let f = 0; f < 6; f++) {
    const a = -Math.PI / 2 + (f - 2.5) * 0.55,
      len = 22 + R() * 14;
    for (let s = 0; s < len; s += 2) {
      const px = tx + Math.cos(a) * s * 1.2,
        py = ty + Math.sin(a) * s * 0.5 + (s * s) / len / 2.2;
      B.blk(px, py, lit && a > -Math.PI / 2 && s > 6 ? lit : col);
      B.blk(px, py + 2, col);
    }
  }
}
function mist(B, y0, y1, c, cov) {
  // dithered ground mist: thickest at y1, fading out toward y0
  for (let y = Math.max(0, y0 & ~1); y < Math.min(B.h, y1); y += 2) {
    const lvl = ((y - y0) / (y1 - y0)) * cov * 16;
    for (let x = 0; x < B.w; x += 2) {
      if (!B.get(x, y)) continue; // only over the layer itself
      if (BAYER[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] < lvl) B.blk(x, y, c);
    }
  }
}

// ---------- the strips (painted once) ----------
const JLayers = (() => {
  let built = null;
  function far() {
    const R = seeded(101),
      C = JUNGLE.far,
      B = PixBuf(P, STRIP_H),
      { top } = crownProfile(R, 0, 70, 26, 70, 6, 62, 4);
    // orange glow of distant fires along the horizon, in 4 stepped bands, only in some places
    for (let x = 0; x < P; x += 4) {
      const heat = Math.max(0, Math.sin((x / P) * Math.PI * 6 + 1.3) * 0.7 + Math.sin((x / P) * Math.PI * 14) * 0.5 - 0.35);
      if (!heat) continue;
      const t0 = top[x / 2];
      for (let k = 0; k < 4; k++) {
        const a = Math.round(heat * [44, 30, 18, 9][k]);
        if (a > 2) B.rect(x, t0 - 14 * (k + 1), 4, 14, [C.glow[0], C.glow[1], C.glow[2], a]);
      }
    }
    // a few tall trees rising out of the canopy
    for (let k = 0; k < 9; k++) {
      const x = ev(R() * P),
        t0 = top[x / 2],
        h = 50 + R() * 60;
      B.rect(x, t0 - h, 4, h, C.body);
      const r = 10 + R() * 10;
      for (let y = -r; y <= r; y += 4) for (let xx = -r * 1.6; xx <= r * 1.6; xx += 4) if ((xx / 1.6) ** 2 + y * y < r * r) B.blk(x + xx, t0 - h + y, C.body, 4);
    }
    for (let x = 0; x < P; x += 2) {
      const t0 = top[x / 2];
      B.rect(x, t0, 2, STRIP_H - t0, C.body);
      B.rect(x, t0, 2, 2, C.top);
    }
    return { img: B.canvas(), k: 0.08, base: 215, fires: [] };
  }
  function mid() {
    const R = seeded(202),
      C = JUNGLE.mid,
      B = PixBuf(P, STRIP_H),
      { top, side } = crownProfile(R, 0, 90, 18, 52, 4, 54, 2);
    for (let k = 0; k < 7; k++) {
      const x = ev(R() * P);
      palm(B, x, top[x / 2] + 6, 50 + R() * 40, C.body, C.dim, R);
    }
    for (let x = 0; x < P; x += 2) {
      const t0 = top[x / 2];
      B.rect(x, t0, 2, STRIP_H - t0, C.body);
      if (side[x / 2] > 0) B.rect(x, t0, 2, 2, C.lit);
      else if (side[x / 2] === 0) B.rect(x, t0, 2, 2, C.dim);
      // dark gaps between crowns hint at the trunks below
      if (hsh(x * 7 + 1) % 9 === 0) B.rect(x, t0 + 18 + (hsh(x) % 30), 2, 30, [6, 16, 18]);
    }
    mist(B, TOPPAD + 30, TOPPAD + 170, C.mist, 0.42);
    const fires = [];
    for (let k = 0; k < 10; k++) {
      const x = ev(((k + R() * 0.6) / 10) * P);
      fires.push({ x, y: top[x / 2] + 2, w: 12, h: 22, s: k * 13 + 1 });
    }
    return { img: B.canvas(), k: 0.2, base: 272, fires };
  }
  function near() {
    const R = seeded(303),
      C = JUNGLE.near,
      B = PixBuf(P, STRIP_H),
      { top, side } = crownProfile(R, 0, 70, 20, 44, 0, 40, 2);
    const GROUND = TOPPAD + 200; // undergrowth line of this layer
    // trunks first (they hang below the crowns); faint light runs up their bark (painted after the crowns)
    const trunkVeins = [];
    for (let x = 30; x < P; x += 70 + Math.floor(R() * 110)) {
      const w = ev(8 + R() * 10),
        xx = ev(x);
      const vp = [];
      for (let y = TOPPAD + 40; y < STRIP_H; y += 2) {
        const flare = y > GROUND - 30 ? Math.round(((y - GROUND + 30) / 30) ** 2 * 6) * 2 : 0;
        B.rect(xx - flare / 2, y, w + flare, 2, C.trunk);
        B.rect(xx + w + flare / 2 - 2, y, 2, 2, C.trunkLit);
        if (y < GROUND + 20 && y % 4 === 0) vp.push([xx + w / 2 + Math.sin(y * 0.08 + x) * (w * 0.3), y]);
      }
      trunkVeins.push([vp, BIO_COLS[x % 2]]);
    }
    // the crown band: from the treetops down to a ragged lower edge, with vines hanging out of it
    for (let x = 0; x < P; x += 2) {
      const t0 = top[x / 2],
        bot = TOPPAD + 56 + Math.round((Math.sin(x * 0.031) * 14 + Math.sin(x * 0.11) * 6 + (hsh(x * 3) % 8)) / 2) * 2;
      B.rect(x, t0, 2, bot - t0, C.body);
      if (side[x / 2] > 0) {
        B.rect(x, t0, 2, 2, C.lit);
        if (hsh(x * 11) % 3 === 0) B.rect(x, t0 + 2, 2, 2, C.dim);
      } else B.rect(x, t0, 2, 2, C.dim);
      for (let y = t0 + 6; y < bot - 4; y += 2) if (hsh(x * 7919 + y * 31) % 23 === 0) B.blk(x, y, C.dim); // leaf texture
      if (hsh(x * 13 + 5) % 15 === 0) {
        const len = 20 + (hsh(x * 17) % 70);
        for (let y = 0; y < len; y += 2) B.blk(x, bot + y, C.vine);
        if (len > 40) B.blk(x - 2, bot + len - 4, C.vine), B.blk(x + 2, bot + len - 8, C.vine);
      }
    }
    // undergrowth: fern and bush bumps along this layer's ground, then solid ground below
    const und = crownProfile(seeded(304), 0, 160, 8, 26, -2, 22, 2);
    for (let x = 0; x < P; x += 2) {
      const t0 = und.top[x / 2] - TOPPAD + GROUND - 20;
      B.rect(x, t0, 2, STRIP_H - t0, C.body);
      if (und.side[x / 2] > 0) B.rect(x, t0, 2, 2, C.dim);
    }
    for (const [vp, col] of trunkVeins) glowVein(B, vp, col, 0.22, 4);
    // big shrubs along this layer's ground
    const S = seeded(305);
    for (let k = 0; k < 16; k++) shrubMass(B, S() * P, GROUND - 8, 50 + S() * 70, 34 + S() * 30, [C.body, C.body, C.dim, C.lit], S, P);
    for (let k = 0; k < 5; k++) {
      const x = ev(R() * P);
      palm(B, x, GROUND - 10, 70 + R() * 50, C.body, C.dim, R);
    }
    mist(B, GROUND - 60, GROUND + 10, C.mist, 0.3);
    bioScatter(B, 120, 0, P, GROUND - 30, GROUND + 30, 0.45, seeded(313)); // glowing specks in the undergrowth (not the trees: their light is in the wood)
    const fires = [];
    for (let k = 0; k < 6; k++) {
      const x = ev(((k + 0.3 + R() * 0.5) / 6) * P);
      fires.push({ x, y: top[x / 2] + 2, w: 16, h: 30, s: k * 7 + 3 });
    }
    for (let k = 0; k < 4; k++) {
      const x = ev(((k + 0.5) / 4) * P + 200);
      fires.push({ x, y: GROUND - 14, w: 20, h: 34, s: k * 5 + 9, ground: 1 });
    }
    return { img: B.canvas(), k: 0.38, base: 330, fires };
  }
  // the near layer's undergrowth: a band of fern fronds and bushes along its ground line
  function frontGround() {
    const C = JUNGLE.front,
      H = 190, // the band is drawn with its ground line (y = GL) on the layer's floor
      GL = 150,
      B = PixBuf(P, H),
      R = seeded(404);
    // large shrubs first, so the ferns and undergrowth grow over their feet
    const S = seeded(405);
    for (let k = 0; k < 13; k++) shrubMass(B, S() * P, GL + 4, 80 + S() * 110, 60 + S() * 70, [C.leaf[0], C.body, C.leaf[1], C.leaf[2]], S, P);
    const und = crownProfile(R, 0, 170, 10, 30, -4, 34, 2);
    for (let x = 0; x < P; x += 2) {
      const t0 = und.top[x / 2] - TOPPAD + GL - 10;
      B.rect(x, t0, 2, H - t0, C.body);
      if (und.side[x / 2] > 0) B.rect(x, t0, 2, 2, C.leaf[2]);
      else if (hsh(x * 5) % 3 === 0) B.rect(x, t0, 2, 2, C.leaf[1]);
    }
    // fern fronds poking up
    for (let k = 0; k < 90; k++) {
      const x = R() * P,
        y = GL - 6 + R() * 10,
        len = 16 + R() * 26,
        dir = R() < 0.5 ? -1 : 1;
      for (let s = 0; s < len; s += 2) {
        const px = x + dir * s * 0.7,
          py = y - s + (s * s) / len / 1.3;
        B.blk(px, py, C.body);
        if (s % 4 === 0 && s > 2) {
          B.blk(px + dir * 2, py + 2, C.body);
          B.blk(px - dir * 2, py - 2, s > len * 0.5 ? C.leaf[1] : C.body);
        }
      }
    }
    bioScatter(B, 170, 0, P, 0, H - 20, 0.7, seeded(406));
    return B.canvas();
  }
  // huge rainforest trees for the near layer: 6 designs, each painted once
  function bigTree(v) {
    const C = JUNGLE.front,
      W = 280,
      H = 620,
      B = PixBuf(W, H),
      R = seeded(500 + v * 37),
      cx = W / 2,
      tw = ev(24 + R() * 20),
      bend = (R() - 0.5) * 24;
    const trunkX = (y) => cx + Math.sin((y / H) * Math.PI) * bend,
      rootVeins = [];
    // trunk with buttress roots flaring out at the bottom
    for (let y = 150; y < H; y += 2) {
      const f = Math.max(0, (y - (H - 70)) / 70),
        w = tw + Math.round(f * f * 70 / 2) * 2,
        x0 = ev(trunkX(y) - w / 2);
      B.rect(x0, y, w, 2, C.body);
      B.rect(x0, y, 2, 2, C.shade);
      B.rect(x0 + w - 4, y, 2, 2, C.lit); // moonlit right edge
      B.rect(x0 + w - 2, y, 2, 2, C.bark);
      for (let x = x0 + 4; x < x0 + w - 6; x += 2) if (hsh(x * 31 + Math.floor(y / 14) * 977 + v) % 9 === 0) B.blk(x, y, C.bark); // bark furrows
      if (f > 0.2) for (const s of [-1, 1]) B.rect(ev(trunkX(y) + s * (w / 4)), y, 2, 2, C.shade); // the root ridges
      if (f > 0.15 && y % 4 === 0) rootVeins.push([trunkX(y) - w / 2 + 6, y], [trunkX(y) + w / 2 - 6, y]);
    }
    // branches with leaf masses at the ends
    const masses = [],
      branchVeins = [];
    const nb = 2 + Math.floor(R() * 2);
    for (let b = 0; b < nb; b++) {
      const y0 = 190 + R() * 170,
        dir = b % 2 ? 1 : -1,
        len = 50 + R() * 60,
        up = 30 + R() * 50,
        th = ev(6 + R() * 4);
      const bp = [];
      for (let s = 0; s <= len; s += 2) {
        const f = s / len,
          x = trunkX(y0) + dir * s,
          y = y0 - up * f * f;
        B.rect(ev(x), ev(y), 2, Math.max(2, ev(th * (1 - f * 0.6))), C.body);
        if (dir > 0) B.blk(x, y, C.lit);
        if (s % 4 === 0) bp.push([x, y + 2]);
      }
      branchVeins.push(bp);
      masses.push([trunkX(y0) + dir * len, y0 - up, 26 + R() * 14, dir]);
    }
    masses.push([trunkX(150), 110, 56 + R() * 16, 0], [trunkX(150) - 50, 140, 38, -1], [trunkX(150) + 50, 130, 40, 1]);
    // lianas sagging down from the branches
    for (const [mx, my, mr, d] of masses) {
      if (R() < 0.35) continue;
      const len = 120 + R() * 220,
        sx = mx + (R() - 0.5) * mr;
      for (let y = 0; y < len; y += 2) {
        const x = sx + Math.sin(y * 0.02 + mx) * 6 + d * y * 0.05;
        B.blk(x, my + mr * 0.4 + y, C.vine);
        if (y % 14 === 8) B.blk(x + (y % 28 ? 2 : -2), my + mr * 0.4 + y, C.leaf[1]);
      }
    }
    // leaf masses: clusters of round clumps, lit along their upper-right edges
    for (const [mx, my, mr] of masses)
      for (let c = 0; c < 9; c++) {
        const a = R() * Math.PI * 2,
          d = R() * mr * 0.7,
          bx = mx + Math.cos(a) * d * 1.3,
          by = my + Math.sin(a) * d * 0.6,
          br = mr * (0.35 + R() * 0.3);
        for (let y = -br; y <= br; y += 2)
          for (let x = -br; x <= br; x += 2) {
            const e = Math.hypot(x, y) + (hsh((bx + x) * 31 + (by + y) * 977) % 5);
            if (e > br) continue;
            const lit = (x - y) / br; // toward the top right
            const col = e > br - 3 && lit > 0.6 ? C.leaf[3] : lit > 0.35 && e > br - 5 ? C.leaf[2] : lit < -0.2 ? C.leaf[0] : C.leaf[1];
            B.blk(bx + x, by + y, col);
          }
      }
    // a few epiphyte ferns on the trunk
    for (let k = 0; k < 3; k++) {
      const y = 260 + R() * 260,
        x = trunkX(y) + (R() < 0.5 ? -tw / 2 : tw / 2);
      for (let f = -2; f <= 2; f++)
        for (let s = 0; s < 14; s += 2) B.blk(x + f * s * 0.5, y - s * 0.8 + Math.abs(f) * s * 0.2, C.leaf[1]);
    }
    // light from the wood: veins running up the trunk, out along the branches and over the buttress roots
    const col = BIO_COLS[v % 2];
    for (const off of [-0.22, 0.2]) {
      const vp = [];
      for (let y = 160; y < H - 4; y += 3) vp.push([trunkX(y) + off * tw + Math.sin(y * 0.05 + off * 9) * tw * 0.12, y]);
      glowVein(B, vp, col, 0.42, 4);
    }
    for (const bp of branchVeins) glowVein(B, bp, col, 0.4, 4);
    glowVein(B, rootVeins, col, 0.35, 4);
    return B.canvas();
  }
  function get() {
    if (!built) built = { strips: [far(), mid(), near()], ground: frontGround(), trees: [0, 1, 2, 3, 4, 5].map(bigTree), sky: skyImage(), beams: beamImage() };
    return built;
  }
  // the sky gradient: 4 colour bands with dithered steps between them
  function skyImage() {
    const B = PixBuf(VW, VH + RISE),
      S = JUNGLE.sky,
      n = S.length - 1,
      H = B.h;
    for (let y = 0; y < H; y += 2) {
      const f = Math.min(0.999, (y / H) * 1.15) * n,
        i = Math.floor(f),
        fr = (f - i) * 16;
      for (let x = 0; x < VW; x += 2) B.blk(x, y, BAYER[((y >> 1) & 3) * 4 + ((x >> 1) & 3)] < fr ? S[Math.min(n, i + 1)] : S[i]);
    }
    return B.canvas();
  }
  // faint moonbeams slanting down from the top right, with stepped edges
  function beamImage() {
    const B = PixBuf(VW, VH);
    for (const [x0, w] of [
      [640, 60],
      [500, 34],
      [780, 26],
    ])
      for (let y = 0; y < VH; y += 4) {
        const x = Math.round((x0 - y * 0.55) / 4) * 4,
          a = Math.round(22 * (1 - y / VH));
        if (a > 2) B.rect(x, y, w, 4, [150, 190, 200, a]);
      }
    return B.canvas();
  }
  return { get };
})();

function drawMoon(cx, sink) {
  const mx = ev(VW - 170 - cx * 0.01),
    my = ev(70 + sink * 0.1),
    M = JUNGLE.moon;
  drawGlow(ctx, mx, my, 96, [120, 160, 190], 0.55);
  for (let y = -24; y < 24; y += 4)
    for (let x = -24; x < 24; x += 4)
      if (x * x + y * y <= 24 * 24 - 20) {
        ctx.fillStyle =
          (x > 4 && y > 4 && x < 14 && y < 12) || (x < -8 && y < -6 && x > -18 && y > -14)
            ? M[1]
            : x + y > 18
              ? M[2]
              : M[0];
        ctx.fillRect(mx + x, my + y, 4, 4);
      }
}
function smoke(x, y, t, s, n = 3) {
  for (let k = 0; k < n; k++) {
    const ph = (t * 0.22 + k / n + s / 97) % 1;
    ctx.globalAlpha = 0.4 * (1 - ph);
    ctx.fillStyle = JUNGLE.smoke;
    const r = ev(8 + ph * 14);
    ctx.fillRect(ev(x + Math.sin(ph * 3 + s) * 8 + ph * 18 - r / 2), ev(y - ph * 110), r, r);
  }
  ctx.globalAlpha = 1;
}
function drawStrip(L, cx, sink, t) {
  const o = cx * L.k,
    yo = ev((RISE / 2 - sink) * L.k * 0.8), // far layers move less; half way up the room they sit at their own base
    y = L.base - TOPPAD - yo,
    off = ev(o % P);
  for (let x = -off; x < VW; x += P) ctx.drawImage(L.img, x, y);
  if (y + STRIP_H < VH) {
    // (never expected) fill under the strip
    ctx.fillStyle = "#050c0b";
    ctx.fillRect(0, y + STRIP_H, VW, VH - y - STRIP_H);
  }
  for (const f of L.fires)
    for (let x = f.x - off; x < VW + 60; x += P) {
      if (x < -60) continue;
      const fy = y + f.y;
      drawGlow(ctx, x + f.w / 2, fy - f.h * 0.4, f.ground ? 70 : 56, [255, 110, 40], 0.7 + 0.2 * Math.sin(t * 7 + f.s));
      flame(x, fy, f.w, f.h, t, f.s);
      smoke(x + f.w / 2, fy - f.h, t, f.s);
    }
}
function drawBigTrees(t, cx, sink) {
  // the nearest backdrop layer: huge rainforest trees and the fern undergrowth around their roots
  const J = JLayers.get(),
    k = 0.72,
    o = cx * k,
    base = ev(FLOOR + sink),
    S = 260;
  for (let s = Math.floor((o - 160) / S) - 1; s <= Math.floor((o + VW + 160) / S) + 1; s++) {
    const h = hsh(s * 97 + 3);
    if (h % 4 === 0) continue;
    const img = J.trees[h % 6],
      x = ev(s * S + (h % 140) - o);
    if (h % 9 === 0) drawGlow(ctx, x + img.width / 2, base - 30, 110, [255, 100, 35], 0.8 + 0.2 * Math.sin(t * 6 + h));
    ctx.drawImage(img, x, base - img.height + 4);
    if (h % 9 === 0) {
      flame(x + img.width / 2 - 30, base, 24, 40, t, h);
      flame(x + img.width / 2 + 14, base, 16, 30, t, h + 3);
      smoke(x + img.width / 2, base - 40, t, h, 4);
    }
  }
  const G = J.ground,
    off = ev(o % P);
  for (let x = -off; x < VW; x += P) ctx.drawImage(G, x, base - 150);
  const gb = base - 150 + G.height;
  if (gb < VH) {
    ctx.fillStyle = "#040a08";
    ctx.fillRect(0, gb, VW, VH - gb);
  }
}
function drawJungle(t, cx, cy, roomH) {
  const J = JLayers.get(),
    sink = jungleSink(cy, roomH);
  ctx.drawImage(J.sky, 0, -ev(RISE - sink));
  for (let k = 0; k < 70; k++) {
    const hs = hsh(k * 7 + 1);
    ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 1.5 + k);
    ctx.fillStyle = JUNGLE.star;
    ctx.fillRect(ev(hs % VW), ev((hs >> 10) % 250), 2, 2);
  }
  ctx.globalAlpha = 0.6 + 0.15 * Math.sin(t * 0.3);
  ctx.drawImage(J.beams, 0, 0);
  ctx.globalAlpha = 1;
  drawMoon(cx, sink);
  drawSky();
  for (const L of J.strips) drawStrip(L, cx, sink, t);
  drawBigTrees(t, cx, sink);
  ctx.fillStyle = "#ffb04a"; // drifting embers
  for (let k = 0; k < 18; k++) {
    const hx = hsh(k * 13 + 5),
      x = (hx % VW) + Math.sin(t * 0.8 + k) * 14,
      y = VH - ((t * (20 + (hx % 25)) + (hx % VH)) % VH);
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 5 + k);
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 2, 2);
  }
  ctx.globalAlpha = 1;
}
