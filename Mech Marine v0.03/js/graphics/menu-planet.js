/*
 * menu-planet.js — the planet along the bottom of the title menu, centred on the screen.
 *
 * Its surface is a map made once from layered noise: deep sea, shallows, green lowland, orange desert and
 * rust mountains, plus a separate cloud map. Every frame each visible pixel looks up its place on that map,
 * squeezed toward the horizon the way a real globe is, so the land slides past as if we were in orbit.
 *
 *   PL          size and position: R = radius, top = height of the horizon, cx / cy = centre
 *   surfY(x)    height of the horizon at screen position x (the ship's weapons use it to know where to hit)
 */

const PL = { R: 700, top: VH - 98, cx: VW / 2, spin: 5 }; // spin = how fast the land drifts, pixels per second
PL.cy = PL.top + PL.R;
const surfY = (x) => {
  const d = x - PL.cx;
  return Math.abs(d) < PL.R ? PL.cy - Math.sqrt(PL.R * PL.R - d * d) : VH + 99;
};

const Planet = (() => {
  const TW = 1024, // the map: 1024 x 200, one map pixel per 2x2 screen block; it wraps around sideways
    TH = 200;
  const W = VW / 2,
    H = Math.ceil((VH - PL.top) / 2) + 1;
  const land = new Uint32Array(TW * TH), // surface colour
    cloud = new Uint8Array(TW * TH), // cloud thickness 0..3
    city = new Uint8Array(TW * TH); // 1 = city light, only seen on the night side

  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  // smooth noise that repeats every `wrap` cells sideways
  const grid = (ix, iy, wrap, seed) => hsh(((ix % wrap) + wrap) % wrap + iy * 8191 + seed * 131071) / 4294967296;
  function noise(x, y, wrap, seed) {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    let u = x - ix,
      v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const a = grid(ix, iy, wrap, seed),
      b = grid(ix + 1, iy, wrap, seed),
      c = grid(ix, iy + 1, wrap, seed),
      d = grid(ix + 1, iy + 1, wrap, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function layers(x, y, cells, n, seed) {
    let sum = 0,
      amp = 0.5;
    for (let i = 0; i < n; i++) {
      sum += amp * noise((x / TW) * cells, (y / TW) * cells, cells, seed + i);
      cells *= 2;
      amp *= 0.5;
    }
    return sum / (1 - amp * 2);
  }

  // height steps, low to high: sea colours, coast, then either green land or orange desert
  const SEA = ["#0c2547", "#12386a", "#1b5496", "#2f7cc4"].map(hex),
    GREEN = ["#6f9a4a", "#3f8a45", "#2b6d39", "#1d4f2d"].map(hex),
    SAND = ["#d98a4a", "#c4652f", "#9c4522", "#6b2c1a"].map(hex);
  const pack = (c) => (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  let built = false;
  function build() {
    built = true;
    for (let y = 0; y < TH; y++)
      for (let x = 0; x < TW; x++) {
        const i = y * TW + x,
          dith = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.9; // blends neighbouring colours in pixel steps
        const h = layers(x, y, 8, 5, 3),
          dry = layers(x, y, 5, 3, 40);
        let c;
        if (h < 0.49) c = SEA[clamp(Math.floor((h - 0.3) / 0.048 + dith), 0, 3)];
        else {
          const k = clamp(Math.floor((h - 0.49) / 0.06 + dith), 0, 3);
          c = (dry + dith * 0.05 > 0.51 ? SAND : GREEN)[k];
          if (h < 0.6 && hsh(i * 7 + 5) % 100 < 4 && noise((x / TW) * 40, (y / TW) * 40, 40, 90) > 0.52) city[i] = 1;
        }
        land[i] = pack(c);
        const w = layers(x + h * 60, y * 2.1, 10, 4, 70);
        cloud[i] = clamp(Math.floor((w - 0.55) / 0.045 + dith), 0, 3);
      }
  }

  // Where each visible pixel sits on the map, and how brightly the sun (off to the right) lights it
  const cells = []; // [pixel index, map column, map row, light]
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x * 2 + 1 - PL.cx,
        dy = PL.top + y * 2 + 1 - PL.cy,
        r = Math.hypot(dx, dy);
      if (r >= PL.R) continue;
      const along = (Math.atan2(dx, -dy) * PL.R) / 2,
        deep = (Math.acos(r / PL.R) * PL.R) / 2; // squeezed near the horizon
      const sun = clamp(0.62 + dx / 620 + (deep - 60) / 900, 0, 1),
        dith = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.16;
      cells.push([y * W + x, along + TW, Math.min(TH - 1, Math.floor(deep)), clamp(Math.round((sun + dith) * 7) / 7, 0.1, 1), PL.R - r]);
    }
  const cv2 = document.createElement("canvas");
  cv2.width = W;
  cv2.height = H;
  cv2.ox = cv2.oy = 0;
  const c2 = cv2.getContext("2d"),
    img = c2.createImageData(W, H),
    px = new Uint32Array(img.data.buffer);

  // the glow of the atmosphere and the bright line along the horizon, in stepped and dotted bands of blue
  const halo = document.createElement("canvas");
  halo.width = W;
  halo.height = H + 32;
  halo.ox = halo.oy = 0;
  {
    const g = halo.getContext("2d"),
      im = g.createImageData(W, H + 32);
    for (let y = 0; y < H + 32; y++)
      for (let x = 0; x < W; x++) {
        const r = Math.hypot(x * 2 + 1 - PL.cx, PL.top - 64 + y * 2 + 1 - PL.cy) - PL.R;
        if (r < -2 || r > 60) continue;
        if (r < 2) im.data.set([176, 220, 250, 235], (y * W + x) * 4);
        else im.data.set([70, 145, 235, (Math.floor((1 - r / 60) ** 2.2 * 7 + dither(x, y)) / 7) * 150], (y * W + x) * 4);
      }
    g.putImageData(im, 0, 0);
  }

  function draw(t) {
    if (!built) build();
    putArt(halo, 0, PL.top - 64);
    const ground = Math.floor((t * PL.spin) / 2),
      sky = Math.floor((t * PL.spin * 1.7) / 2),
      blink = Math.floor(t * 3);
    for (const [i, u, v, lit, edge] of cells) {
      const a = v * TW + ((Math.floor(u) + ground) % TW),
        b = v * TW + ((Math.floor(u) + sky) % TW),
        c = land[a],
        k = cloud[b] * 0.26;
      let r = c & 255,
        g = (c >> 8) & 255,
        bl = (c >> 16) & 255;
      r += (226 - r) * k;
      g += (228 - g) * k;
      bl += (236 - bl) * k;
      const s = lit * 0.96;
      r *= s;
      g *= s;
      bl = bl * s + 10;
      if (edge < 26) {
        const e = (1 - (Math.floor(edge / 4) * 4) / 26) ** 1.6 * (0.3 + 0.55 * lit); // blue haze toward the horizon, in steps
        r += (120 - r) * e;
        g += (190 - g) * e;
        bl += (255 - bl) * e;
      }
      if (lit < 0.5 && city[a] && !cloud[b] && (a + blink) % 9) {
        r = 255;
        g = 205;
        bl = 110;
      }
      px[i] = (0xff000000 | (bl << 16) | (g << 8) | r) >>> 0;
    }
    c2.putImageData(img, 0, 0);
    putArt(cv2, 0, PL.top);
  }
  return { draw };
})();
