/*
 * pixel-art.js — the shared tool that paints the title menu's pixel art: the warship, the colony and the big marine.
 *
 * EVERYTHING ON THE MENU SITS ON ONE GRID OF CHUNKY PIXELS. One art pixel is PX x PX screen pixels, colours come
 * from short lists, and nothing is smoothed or blurred. Keep it that way when adding to the menu: draw through
 * these helpers, and never with plain smooth lines, circles or gradients.
 *
 *   PixelArt(w, h, ox, oy)  a blank picture, w x h art pixels, with the point (0,0) at (ox, oy)
 *     .plate(...)           one armour plate: an outline shape, its brightness, its material
 *     .box(...)             the same for a plain rectangle
 *     .seam(...)            a thin line across plates
 *     .dot(...)             a flat-coloured pixel or small block (windows, lamps, stripes)
 *     .bake(...)            shades it all and returns the finished image
 *   putArt(image, x, y)     draws a finished image at screen position x, y, snapped to the grid
 *   pixelGlow(...)          a soft light made of stepped, dotted rings
 *   pixelRay(...)           a beam made of blocks
 */

const PX = 2; // screen pixels per art pixel

// Materials, deep shadow to bright edge. The ship and the colony share STEEL so they look like one fleet.
const PAINTS = {
  steel: ["#0a0d12", "#171d25", "#28303b", "#3d4855", "#586573", "#7d8b99", "#aebbc6"],
  pale: ["#12171e", "#252d37", "#3c4753", "#586574", "#7c8a99", "#a3b1be", "#d3dde4"],
  dark: ["#05070a", "#0b0e13", "#141920", "#1f262f", "#2e3742", "#444f5c", "#667382"],
  green: ["#0a1a12", "#122a1c", "#1d4029", "#2e5c38", "#47804a", "#6ca862", "#a9dc8e"],
  grey: ["#0d1518", "#19262a", "#2a3b40", "#415559", "#5f777a", "#88a09f", "#c8dcd6"],
  black: ["#050a0b", "#0a1213", "#111d1e", "#1b2a2b", "#2a3d3e", "#3f5758", "#5f7c7b"],
  red: ["#240506", "#3f0a0a", "#62100f", "#8a1a15", "#b32a1f", "#d84a38", "#ff9c86"],
  glass: ["#0a0203", "#160405", "#240607", "#360a0b", "#4c0f0f", "#661514", "#861d1a"],
};
const PAINT_NAMES = Object.keys(PAINTS);
const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const dither = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16; // the 4x4 dot pattern, 0..1

class PixelArt {
  constructor(w, h, ox, oy) {
    Object.assign(this, { w, h, ox, oy, n: 0 });
    this.layer = new Int16Array(w * h); // which plate covers each pixel (0 = empty); later plates lie on top
    this.tone = new Float32Array(w * h);
    this.mat = new Uint8Array(w * h);
    this.flat = {}; // pixels with a fixed colour
  }
  fill(pts, fn) {
    let y0 = 1e9,
      y1 = -1e9;
    for (const p of pts) {
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
    for (let y = Math.max(-this.oy, Math.floor(y0)); y <= Math.min(this.h - this.oy - 1, Math.ceil(y1)); y++) {
      const xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [ax, ay] = pts[i],
          [bx, by] = pts[j];
        if (ay > y + 0.5 !== by > y + 0.5) xs.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.ceil(xs[k] - 0.5); x + 0.5 < xs[k + 1] + 0.001; x++)
          if (x >= -this.ox && x < this.w - this.ox) fn((y + this.oy) * this.w + x + this.ox);
    }
  }
  // tone: 0 dark .. 6 bright. facets: [[shape, how much lighter or darker], ...] painted inside the plate
  plate(pts, tone, paint, facets = []) {
    const me = ++this.n,
      m = PAINT_NAMES.indexOf(paint);
    this.fill(pts, (i) => {
      this.layer[i] = me;
      this.tone[i] = tone;
      this.mat[i] = m;
      delete this.flat[i];
    });
    for (const [shape, d] of facets)
      this.fill(shape, (i) => {
        if (this.layer[i] === me) this.tone[i] = tone + d;
      });
  }
  box(x, y, w, h, tone, paint) {
    this.plate([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], tone, paint);
  }
  seam(pts, d, paint) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1],
        n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))) || 1;
      for (let k = 0; k <= n; k++) {
        const q =
          (Math.floor(ay + ((by - ay) * k) / n) + this.oy) * this.w + Math.floor(ax + ((bx - ax) * k) / n) + this.ox;
        if (!this.layer[q]) continue;
        this.tone[q] = paint ? d : this.tone[q] + d;
        if (paint) this.mat[q] = PAINT_NAMES.indexOf(paint);
      }
    }
  }
  dot(x, y, colour, w = 1, h = 1) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const q = (y + j + this.oy) * this.w + x + i + this.ox;
        if (this.layer[q]) this.flat[q] = colour;
      }
  }
  /*
   * o.lines  = true: a dark line around every plate (the marine). false: only around the whole shape (ship, colony)
   * o.ink    = colour of those lines, [red, green, blue, solidness 0..255]
   * o.rim    = colour of the line around the whole shape (defaults to ink)
   * o.bounce = colour of the planet's light on undersides
   * o.mist   = [red, green, blue, strength 0..1], a pale colour everything is mixed with
   * o.fade   = function (x, y) -> 0..1; below 1 the picture breaks up into dots
   */
  bake(o = {}) {
    const { w, h, layer: L } = this,
      out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const g = out.getContext("2d"),
      img = g.createImageData(w, h),
      ink = o.ink || [5, 7, 10, 255],
      rim = o.rim || ink,
      bounce = o.bounce || [70, 130, 200],
      ramps = PAINT_NAMES.map((k) => PAINTS[k].map(rgbOf));
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x,
          me = L[i],
          around = [L[i - 1], L[i + 1], L[i - w], L[i + w]];
        let c;
        if (o.fade && o.fade(x - this.ox, y - this.oy) <= dither(x, y)) continue;
        if (!me) {
          if (!around.some((v) => v)) continue;
          c = rim;
        } else if (this.flat[i]) c = rgbOf(this.flat[i]);
        else if (o.lines && around.some((v) => v > me)) c = ink;
        else {
          let s = this.tone[i];
          if (L[i - w] < me) s += 1; // top edges catch the light
          if (L[i + 1] < me) s += 0.4; // so do edges facing the sun, off to the right
          const under = L[i + w] !== me;
          if (under) s -= 1;
          if (L[i - w] > me || (y > 2 && L[i - 2 * w] > me)) s -= 1; // shadow under whatever lies on top
          c = ramps[this.mat[i]][clamp(Math.round(s), 0, 6)];
          if (under) c = c.map((v, k) => v + (bounce[k] - v) * 0.15);
        }
        if (o.mist && me && c !== ink) c = c.map((v, k) => v + (o.mist[k] - v) * o.mist[3]);
        img.data.set([c[0], c[1], c[2], c[3] === undefined ? 255 : c[3]], i * 4);
      }
    g.putImageData(img, 0, 0);
    out.ox = this.ox;
    out.oy = this.oy;
    return out;
  }
}

const snap = (v) => Math.round(v / PX) * PX;
function putArt(art, x, y) {
  const was = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(art, snap(x) - art.ox * PX, snap(y) - art.oy * PX, art.width * PX, art.height * PX);
  ctx.imageSmoothingEnabled = was;
}
// Light as pixel art: five steps of brightness with dotted edges between them. rgb = "255,90,60", a = strength 0..1
const glowArt = {};
function pixelGlow(x, y, r, rgb, a, flatness = 1) {
  const n = Math.max(2, Math.round(r / PX)),
    key = n + rgb + flatness;
  let c = glowArt[key];
  if (!c) {
    c = glowArt[key] = document.createElement("canvas");
    c.width = c.height = n * 2;
    c.ox = c.oy = n;
    const g = c.getContext("2d"),
      img = g.createImageData(n * 2, n * 2),
      col = rgb.split(",").map(Number);
    for (let v = 0; v < n * 2; v++)
      for (let u = 0; u < n * 2; u++) {
        const d = Math.hypot(u + 0.5 - n, (v + 0.5 - n) / flatness) / n;
        if (d >= 1) continue;
        const k = Math.floor((1 - d) ** 2 * 5 + dither(u, v)) / 5;
        img.data.set([...col, k * 255], (v * n * 2 + u) * 4);
      }
    g.putImageData(img, 0, 0);
  }
  ctx.globalAlpha = clamp(a, 0, 1);
  putArt(c, x, y);
  ctx.globalAlpha = 1;
}
// layers: [[how wide compared to w, colour], ...] widest first. For beams that run mostly downward.
function pixelRay(x0, y0, x1, y1, w, layers) {
  for (const [k, c] of layers) {
    ctx.fillStyle = c;
    const ww = Math.max(PX, snap(w * k));
    for (let y = snap(y0); y < y1; y += PX)
      ctx.fillRect(snap(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0) - ww / 2), y, ww, PX);
  }
}

// a square snapped to the 2-pixel grid
const sq = (cx, cy, s, c) => {
  ctx.fillStyle = c;
  const h = Math.round(s / 2) * 2;
  ctx.fillRect(Math.round((cx - h / 2) / 2) * 2, Math.round((cy - h / 2) / 2) * 2, h, h);
};
// repeatable random numbers: the same list every visit
const rnd = (() => {
  let s = 11;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
})();
