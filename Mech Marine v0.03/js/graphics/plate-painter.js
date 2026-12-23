/*
 * plate-painter.js — the tool that paints enemies out of plates (the same look as the marine).
 *
 * makePlatePainter(width, height, originX, originY) gives you a small pixel canvas and these brushes:
 *   begin(scale)               wipe the canvas and start a new picture. scale 0.5 = shapes come out half size
 *                              (outlines, lines and dots stay one pixel wide, so small creatures stay crisp)
 *   at(x, y, angle, fn)        do fn() with everything moved to (x, y) and turned by angle (radians)
 *   plate(points, colours, o)  one solid plate: dark ink outline, then flat bands of light and shadow.
 *                              colours = [bright edge, light, base, shadow, deep shadow]
 *                              o.l / o.d = width of the light / shadow bands, o.ink = false: no outline,
 *                              o.cast = n: drop a shadow n pixels down onto what is behind it
 *   patch(points, colour)      a flat shape painted on the last plate (never spills outside it)
 *   line / dot                 pixel details on the last plate
 *   stain(points, fn)          recolour the last plate inside a shape, keeping its light and shadow bands:
 *                              fn(x, y) gives a new 5-colour list (or null to leave that pixel); used for camo
 *   texture(points, fn)        ask fn(x, y) for the colour of every pixel in a shape on the last plate;
 *                              x, y = whole pixels from the current (0,0), so fn can draw a fine pattern
 *   hose(points, r, colours)   a rubber hose or cable through some points (a smooth curve), drawn on top
 *   glow(x, y, r, "r,g,b", a)  remember a soft light; the game adds it after the picture, so it can pulse
 *   o.alpha (in plate)        see-through plate, 0-1 (wings): blends over what is already painted
 *   mark(name, x, y)           remember where a point ends up (a gun's muzzle); finish() returns them as marks
 *   finish(flash)              add the heavier outline; returns { canvas, glows }. flash 0-1 = turn it white
 *
 * (0,0) is the ground under the creature, +x is the way it faces, -y is up. 1 unit = 1 game pixel.
 * The marine has his own older copy of these brushes inside marine-sprite.js.
 */

const INK_LINE = "#070b08";

function makePlatePainter(CW, CH, OX, OY) {
  const px = new Uint32Array(CW * CH), // one colour per pixel: 0 = empty
    mask = new Int32Array(CW * CH), // which plate owns each pixel (so details stay inside their plate)
    shaded = new Int32Array(CW * CH);
  let id = 0,
    last = 0,
    lastS = [], // the last plate's colours (as pixels), so stain() can keep its bands
    marks = {},
    M = [1, 0, 0, 1, 0, 0], // current position + rotation
    glows = [];
  const rgb = {};
  const col = (h) =>
    rgb[h] ||
    (rgb[h] =
      (0xff000000 |
        (parseInt(h.slice(5, 7), 16) << 16) |
        (parseInt(h.slice(3, 5), 16) << 8) |
        parseInt(h.slice(1, 3), 16)) >>>
      0);
  const tx = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];

  function begin(scale = 1) {
    px.fill(0);
    mask.fill(0);
    shaded.fill(0);
    id = last = 0;
    glows = [];
    marks = {};
    M = [scale, 0, 0, scale, 0, 0];
  }
  function at(x, y, r, fn) {
    const o = M,
      c = Math.cos(r),
      s = Math.sin(r),
      [e, f] = tx(x, y);
    M = [o[0] * c + o[2] * s, o[1] * c + o[3] * s, o[2] * c - o[0] * s, o[3] * c - o[1] * s, e, f];
    fn();
    M = o;
  }
  // visit every pixel inside a shape (points are already on the canvas); returns its pixel box
  function fillShape(P, each) {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const [x, y] of P) {
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    x0 = Math.max(4, Math.floor(x0));
    y0 = Math.max(4, Math.floor(y0));
    x1 = Math.min(CW - 5, Math.ceil(x1));
    y1 = Math.min(CH - 5, Math.ceil(y1));
    for (let y = y0; y <= y1; y++) {
      const cy = y + 0.5,
        xs = [];
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [ax, ay] = P[i],
          [bx, by] = P[j];
        if (ay > cy !== by > cy) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2)
        for (let x = Math.max(x0, Math.ceil(xs[k] - 0.5)); x <= x1 && x + 0.5 < xs[k + 1]; x++) each(y * CW + x);
    }
    return [x0, y0, x1, y1];
  }
  const onCanvas = (pts) =>
    pts.map(([x, y]) => {
      const q = tx(x, y);
      return [q[0] + OX, q[1] + OY];
    });

  function plate(pts, colours, o = {}) {
    const me = ++id,
      [x0, y0, x1, y1] = fillShape(onCanvas(pts), (i) => (mask[i] = me)),
      S = colours.map(col),
      k = col(INK_LINE),
      lw = o.l === undefined ? 3 : o.l,
      dw = o.d === undefined ? 3 : o.d,
      on = (x, y) => mask[y * CW + x] === me;
    if (o.cast)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if (on(x, y))
            for (let n = 1; n <= o.cast + 1; n++) {
              const i = (y + n) * CW + x - (n >> 1);
              if (y + n < CH && mask[i] !== me && px[i] && shaded[i] !== me) {
                const c = px[i];
                shaded[i] = me;
                px[i] =
                  (0xff000000 |
                    ((((c >> 16) & 255) * 0.5) << 16) |
                    ((((c >> 8) & 255) * 0.5) << 8) |
                    ((c & 255) * 0.5)) >>>
                  0;
              }
            }
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        if (!on(x, y)) continue;
        const i = y * CW + x;
        if (o.ink !== false) for (const j of [i - 1, i + 1, i - CW, i + CW]) if (mask[j] !== me) px[j] = k;
        // light comes from above and slightly in front
        let c = S[2];
        if (!on(x, y - 1) || !on(x + 1, y - 1)) c = S[0];
        else if (!on(x + (lw >> 1), y - lw)) c = S[1];
        else if (!on(x - 1, y) || !on(x, y + 1) || !on(x - 1, y + 1)) c = S[4];
        else if (!on(x - dw, y) || !on(x - (dw >> 1), y + dw)) c = S[3];
        if (!o.alpha) px[i] = c;
        else {
          // blend: a see-through plate keeps some of what is behind it
          const A = o.alpha,
            b = px[i];
          if (!b) px[i] = ((c & 0xffffff) | (Math.round(A * 255) << 24)) >>> 0;
          else {
            const ch = (s) => Math.round(((c >> s) & 255) * A + ((b >> s) & 255) * (1 - A));
            px[i] = ((Math.max(b >>> 24, Math.round(A * 255)) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)) >>> 0;
          }
        }
      }
    last = me;
    lastS = S;
  }
  const put = (x, y, k) => {
    x = Math.floor(x + OX);
    y = Math.floor(y + OY);
    const i = y * CW + x;
    if (x >= 0 && y >= 0 && x < CW && y < CH && mask[i] === last) px[i] = k;
  };
  function line(x0, y0, x1, y1, c) {
    const [ax, ay] = tx(x0, y0),
      [bx, by] = tx(x1, y1),
      n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))) || 1,
      k = col(c);
    for (let i = 0; i <= n; i++) put(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, k);
  }
  const dot = (x, y, c) => line(x, y, x, y, c);
  function patch(pts, c) {
    const k = col(c);
    fillShape(onCanvas(pts), (i) => {
      if (mask[i] === last) px[i] = k;
    });
  }
  function texture(pts, fn) {
    const [ox, oy] = tx(0, 0),
      cx = Math.round(ox + OX),
      cy = Math.round(oy + OY);
    fillShape(onCanvas(pts), (i) => {
      if (mask[i] !== last) return;
      const c = fn((i % CW) - cx, Math.floor(i / CW) - cy);
      if (c) px[i] = col(c);
    });
  }
  function stain(pts, fn) {
    const [ox, oy] = tx(0, 0),
      cx = Math.round(ox + OX),
      cy = Math.round(oy + OY),
      S = lastS;
    fillShape(onCanvas(pts), (i) => {
      if (mask[i] !== last) return;
      const j = S.indexOf(px[i]);
      if (j < 0) return;
      const pal = fn((i % CW) - cx, Math.floor(i / CW) - cy);
      if (pal) px[i] = col(pal[j]);
    });
  }
  function hose(pts, r, colours) {
    // a curve through the points, stamped as small squares: outline first, then the body, then a highlight
    const P = pts.map(([x, y]) => tx(x, y)),
      path = [];
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[Math.max(0, i - 1)],
        b = P[i],
        c = P[i + 1],
        d = P[Math.min(P.length - 1, i + 2)],
        n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])) || 1;
      for (let j = 0; j <= n; j++) {
        const t = j / n,
          f = (q) =>
            0.5 *
            (2 * b[q] +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t +
              (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
        path.push([Math.floor(f(0) + OX), Math.floor(f(1) + OY)]);
      }
    }
    const me = ++id,
      stamp = (z, dy, c) => {
        for (const [x, y] of path)
          for (let j = -z; j <= z; j++)
            for (let i = -z; i <= z; i++) {
              if (z > 0 && Math.abs(i) === z && Math.abs(j) === z) continue;
              const q = (y + j + dy) * CW + x + i;
              if (q < 0 || q >= px.length) continue;
              px[q] = c;
              mask[q] = me;
            }
      };
    stamp(r + 1, 0, col(INK_LINE));
    stamp(r, 0, col(colours[2]));
    if (r > 0) path.forEach(([x, y], i) => {
      if (i % 4 < 2) px[(y - r) * CW + x] = col(colours[0]); // ribs catching the light
    });
    last = me;
  }
  const glow = (x, y, r, c, a) => {
    const [gx, gy] = tx(x, y);
    glows.push([gx, gy, r, c, a, id]);
  };
  const mark = (name, x, y) => (marks[name] = tx(x, y));
  function finish(flash = 0) {
    // heavier ink on the underside and back of the outline, like a brushed line
    const k = col(INK_LINE),
      add = [];
    for (let y = 2; y < CH - 2; y++)
      for (let x = 2; x < CW - 2; x++) {
        const i = y * CW + x;
        if (!px[i] && (px[i - CW] || px[i + 1])) add.push(i);
      }
    for (const i of add) px[i] = k;
    // a light that ended up behind a later plate only leaks out a little
    glows = glows.map(([x, y, r, c, a, own]) => {
      const i = Math.floor(y + OY) * CW + Math.floor(x + OX);
      return [x, y, r, c, mask[i] > own + 2 ? a * 0.35 : a];
    });
    const canvas = document.createElement("canvas");
    canvas.width = CW;
    canvas.height = CH;
    const c = canvas.getContext("2d"),
      img = c.createImageData(CW, CH);
    new Uint32Array(img.data.buffer).set(px);
    if (flash)
      for (let i = 0; i < img.data.length; i++)
        if (i % 4 !== 3 && img.data[i | 3]) img.data[i] += (255 - img.data[i]) * flash;
    c.putImageData(img, 0, 0);
    return { canvas, glows, marks };
  }
  return { W: CW, H: CH, OX, OY, begin, at, plate, mark, patch, texture, stain, line, dot, hose, glow, finish };
}

// Bend a two-part limb so it reaches from a to b. bend = +1 or -1 picks which way the joint points.
function reachLimb(ax, ay, bx, by, l1, l2, bend) {
  let dx = bx - ax,
    dy = by - ay,
    d = Math.hypot(dx, dy) || 0.01;
  const D = Math.min(l1 + l2 - 0.3, Math.max(Math.abs(l1 - l2) + 2, d));
  dx *= D / d;
  dy *= D / d;
  const a = Math.atan2(dy, dx),
    k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))),
    a1 = a + bend * k,
    jx = ax + Math.cos(a1) * l1,
    jy = ay + Math.sin(a1) * l1;
  return { jx, jy, ex: ax + dx, ey: ay + dy, a1, a2: Math.atan2(ay + dy - jy, ax + dx - jx) };
}
