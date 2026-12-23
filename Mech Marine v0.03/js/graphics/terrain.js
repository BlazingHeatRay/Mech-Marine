/*
 * terrain.js — draws ("bakes") a room's ground, caves, grass, rocks and vines into one big image.
 *
 * Drawing thousands of tiles every frame would be slow, so when you first enter a room
 * bakeRoom() paints the whole room once into a hidden canvas. Each frame the game just copies
 * the part that is on screen. When a wall breaks, rebakeRegion() repaints only the area around it.
 *
 * The art is made pixel by pixel in 2x2 blocks (to match the marine's pixel size):
 *   terrainPixels()  ground colour, grass on top, lit/shaded edges, rounded corners and the fade
 *                    into darkness deep inside the rock
 *   drawRocks()      loose rocks on surfaces
 *   drawGrip()       jungle vines on climbable grip walls
 *   drawCracks()     cracks on breakable "B" walls
 *   Flora.bake()     bushes, ferns, roots and creepers on jungle ground (flora.js); Flora.build() sets up the grass
 * Hive Bunker rooms (theme "hive") swap in the metal-honeycomb look from hive-bunker.js.
 * Colours come from palettes.js.
 */

// Look carried over from the top-down maps: muted blue-grey ground with minimal texture, green grass with a darker rim,
// chunky lit-top rocks, rounded corners, and solid ground fading into darkness the further it is from open air.
const vnoise = (x, y, s, seed) => {
  x /= s;
  y /= s;
  const i = Math.floor(x),
    j = Math.floor(y);
  let fx = x - i,
    fy = y - j;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const r = (a, b) =>
    hsh(Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 974634221)) / 4294967296;
  const a = r(i, j),
    b = r(i + 1, j),
    c = r(i, j + 1),
    d = r(i + 1, j + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
// ---------- rock texture (jungle ground and cave walls), remade Dec 20 2026 ----------
// Colour varies in large patches between blue-grey and brown, with darker grey mottling, faint layering (strata),
// fine grain, rocks set into the rock (lit on the upper left, dark on the lower right), and thin dark cracks.
// Everything is worked out from the pixel position, so any part of a room can be repainted and still match.
const ROCK = {
  ground: { grey: [88, 96, 102], brown: [100, 84, 68], stone: [[118, 120, 118], [108, 92, 76]], stones: 38 },
  cave: { grey: [40, 44, 50], brown: [50, 42, 35], stone: [[60, 62, 64], [62, 52, 42]], stones: 26 },
  crack: 0.5, // how dark cracks are (share of the rock colour)
  cell: 24, // one rock at most per cell of this size (pixels)
};
function rockCol(bx, by, cave, stones = true) {
  const P = cave ? ROCK.cave : ROCK.ground,
    big = vnoise(bx, by, 110, 21),
    mid = vnoise(bx, by, 34, 22),
    fine = vnoise(bx, by, 10, 23),
    br = clamp((big - 0.42) * 3.2, 0, 1),
    brown = br * br * (3 - 2 * br);
  let c = [P.grey[0] + (P.brown[0] - P.grey[0]) * brown, P.grey[1] + (P.brown[1] - P.grey[1]) * brown, P.grey[2] + (P.brown[2] - P.grey[2]) * brown];
  // darker grey patches, faint strata and fine grain, cut into dithered steps (pixel style)
  let f = 1 - clamp((mid - 0.58) * 4, 0, 1) * 0.3 + Math.sin(by * 0.09 + big * 9) * 0.035 + (fine - 0.5) * 0.09;
  f = Math.floor(f / 0.055 + BAYER[((by >> 1) & 3) * 4 + ((bx >> 1) & 3)] / 16) * 0.055;
  c = [c[0] * f, c[1] * f, c[2] * f];
  // a rock set into the rock
  if (stones) {
    const S = ROCK.cell,
      ci = Math.floor(bx / S),
      cj = Math.floor(by / S),
      h = hsh(Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663) ^ (cave ? 77 : 3));
    if (h % 100 < P.stones) {
      const cx = ci * S + 8 + ((h >> 8) % 9),
        cy = cj * S + 8 + ((h >> 12) % 9),
        rx = 3 + ((h >> 16) % 6),
        ry = rx * (0.55 + ((h >> 20) % 4) * 0.12),
        dx = (bx + 1 - cx) / rx,
        dy = (by + 1 - cy) / ry,
        d = Math.hypot(dx, dy);
      if (d < 1) {
        let k = 1;
        if (d > 0.55 && dx + dy < -0.25) k = 1.2; // lit upper left
        else if (d > 0.55 && dx + dy > 0.25) k = 0.62; // shadowed lower right
        const sc = P.stone[(h >> 24) & 1];
        return [sc[0] * k * f, sc[1] * k * f, sc[2] * k * f];
      }
    }
  }
  // cracks: thin dark lines in some areas
  const cr = vnoise(bx + Math.sin(by * 0.05) * 6, by, 22, 31);
  if (Math.abs(cr - 0.5) < 0.017 && vnoise(bx, by, 90, 32) > 0.48) return [c[0] * ROCK.crack, c[1] * ROCK.crack, c[2] * ROCK.crack];
  return c;
}
// how far an exposed rock face is worn back at this point along it (0..6 px, in 2 px steps): edges look natural
const erode = (along, face, seed) => Math.max(0, Math.round((vnoise(along, face, 14, seed) - 0.45) * 12) * 2);
function rockBlock(g, x, y, w, h, R) {
  // one chunky rock, (x,y) = bottom-left; lit top face over a dark front face, rounded corners
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const top = y - h,
    th = Math.max(3, Math.round(h * (0.45 + R() * 0.15))),
    rr = Math.min(7, Math.round(w / 3.2), h >> 2);
  const box = (x0, y0, ww, hh, r, c) => {
    g.fillStyle = c;
    for (let k = 0; k < hh; k++) {
      const e = k < r ? r - k : k >= hh - r ? k - (hh - r - 1) : 0;
      g.fillRect(x0 + e, y0 + k, ww - 2 * e, 1);
    }
  };
  g.fillStyle = "rgba(8,10,12,.4)";
  g.fillRect(x + 3, y - 2, w, 4); // ground shadow, lower right
  box(x - 1, top - 1, w + 2, h + 2, rr + 1, RK[0]); // outline
  box(x, top, w, h, rr, RK[2]); // front face
  g.fillStyle = RK[1];
  g.fillRect(x + rr, y - 2, w - 2 * rr, 2);
  g.fillRect(x + w - 2, top + th, 2, h - th - rr); // darker base and right side
  g.fillStyle = RK[1];
  g.fillRect(x + rr, y - Math.max(2, ((h - th) * 0.4) | 0), w - 2 * rr, Math.max(2, ((h - th) * 0.4) | 0)); // shaded lower half of the front
  g.fillStyle = RK[3];
  g.fillRect(x + 1, top + th + 1, 2, Math.max(0, h - th - rr - 2)); // lit left edge of the front
  for (let k = 0; k < w >> 3; k++) {
    const cx = x + 3 + ((R() * (w - 6)) | 0);
    g.fillStyle = RK[1];
    g.fillRect(cx, top + th + 2, 1, Math.max(1, ((h - th) * 0.5) | 0));
  } // cracks
  box(x, top, w, th, rr, RK[5]); // top face
  g.fillStyle = RK[4];
  g.fillRect(x + rr, top + th - 1, w - 2 * rr, 1); // top/front edge
  g.fillStyle = RK[6];
  g.fillRect(x + rr, top, Math.max(1, ((w - 2 * rr) * 0.6) | 0), 1);
  g.fillRect(x, top + rr, 1, Math.max(1, th - rr - 1)); // top-left rim light
  for (let k = 0; k < w >> 2; k++) {
    g.fillStyle = R() < 0.5 ? RK[7] : RK[4];
    g.fillRect(x + 2 + ((R() * (w - 4)) | 0), top + 1 + ((R() * (th - 2)) | 0), 1, 1);
  }
} // specks
function terrainPixels(grid, W, H, x0, y0, x1, y1, theme, bark, room) {
  // pixels for tiles [x0,x1) x [y0,y1) of a room grid, drawn in 2x2 blocks to match the marine's pixel size
  // theme "hive" uses the Hive Bunker colours and patterns from hive-bunker.js
  const hive = theme === "hive";
  if (hive) setTaint(room); // how far the hive has taken this room over
  const S = TILE,
    ox = x0 * S,
    oy = y0 * S,
    cw = (x1 - x0) * S,
    ch = (y1 - y0) * S;
  const v = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1 : grid[j * W + i]),
    open = (i, j) => v(i, j) !== 1;
  // distance (in tiles) from every solid tile to the nearest open tile -> how dark it gets
  // distance (in tiles) from every solid tile to the nearest open tile -> how dark it gets. Worked out once per grid
  // (a room painted in pieces passes the same grid for every piece).
  let dark = terrainPixels.memo && terrainPixels.memo.grid === grid ? terrainPixels.memo.dark : null;
  if (!dark) {
    const N = W * H,
      dist = new Float32Array(N);
    for (let k = 0; k < N; k++) dist[k] = grid[k] === 1 ? 1e6 : 0;
    const Dd = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1e6 : dist[j * W + i]);
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const k = j * W + i;
        if (dist[k])
          dist[k] = Math.min(
            dist[k],
            Dd(i - 1, j) + 1,
            Dd(i, j - 1) + 1,
            Dd(i - 1, j - 1) + 1.414,
            Dd(i + 1, j - 1) + 1.414
          );
      }
    for (let j = H - 1; j >= 0; j--)
      for (let i = W - 1; i >= 0; i--) {
        const k = j * W + i;
        if (dist[k])
          dist[k] = Math.min(
            dist[k],
            Dd(i + 1, j) + 1,
            Dd(i, j + 1) + 1,
            Dd(i + 1, j + 1) + 1.414,
            Dd(i - 1, j + 1) + 1.414
          );
      }
    dark = new Float32Array(N);
    for (let k = 0; k < N; k++) dark[k] = clamp((dist[k] - 1.1) / 2.6, 0, 1) ** 1.2;
    terrainPixels.memo = { grid, dark };
  }
  const DK = (i, j) => dark[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)];
  const img = new ImageData(cw, ch),
    D = img.data;
  const put = (bx, by, col) => {
    for (let dy = 0; dy < 2; dy++) {
      let o = ((by - oy + dy) * cw + bx - ox) * 4;
      for (let dx = 0; dx < 2; dx++, o += 4) {
        D[o] = col[0];
        D[o + 1] = col[1];
        D[o + 2] = col[2];
        D[o + 3] = 255;
      }
    }
  };
  const RR = 8; // corner rounding radius (px)
  for (let by = oy; by < oy + ch; by += 2)
    for (let bx = ox; bx < ox + cw; bx += 2) {
      const i = bx >> 5,
        j = by >> 5,
        t = v(i, j),
        lx = bx & 31,
        ly = by & 31,
        hb = hsh(Math.imul(bx, 2654435761) ^ Math.imul(by, 40503) ^ 7) & 255;
      if (t === 1) {
        const oU = open(i, j - 1),
          oD = open(i, j + 1),
          oL = open(i - 1, j),
          oR = open(i + 1, j);
        // round off outer corners where two open sides meet; the cut shows cave wall if there is one, else the sky behind
        let cut = 0;
        const cx = lx + 1,
          cy = ly + 1;
        // jungle corners get a different radius each (8 to 16 px), so they look worn, not machined
        const corner = (a, b, dx, dy, ni, nj, mi, mj, id) => {
          const rr = hive ? RR : 8 + (hsh(i * 7919 + j * 104729 + id) % 5) * 2;
          if (a && b && dx > 0 && dy > 0 && dx * dx + dy * dy > rr * rr)
            cut = v(ni, nj) === 3 || v(mi, mj) === 3 ? 3 : -1;
        };
        const RC = (id) => (hive ? RR : 8 + (hsh(i * 7919 + j * 104729 + id) % 5) * 2);
        corner(oU, oL, RC(1) - cx, RC(1) - cy, i, j - 1, i - 1, j, 1);
        corner(oU, oR, cx - (32 - RC(2)), RC(2) - cy, i, j - 1, i + 1, j, 2);
        corner(oD, oL, RC(3) - cx, cy - (32 - RC(3)), i, j + 1, i - 1, j, 3);
        corner(oD, oR, cx - (32 - RC(4)), cy - (32 - RC(4)), i, j + 1, i + 1, j, 4);
        if (cut === -1) continue;
        if (cut === 3) {
          put(bx, by, hive ? HC.wall[0] : rockCol(bx, by, true));
          continue;
        }
        const up = v(i, j - 1);
        // deep inside the rock it is fully dark: skip the texture work there
        const fx0 = (bx + 1) / S - 0.5,
          fy0 = (by + 1) / S - 0.5,
          i0 = Math.floor(fx0),
          j0 = Math.floor(fy0);
        if (DK(i0, j0) >= 1 && DK(i0 + 1, j0) >= 1 && DK(i0, j0 + 1) >= 1 && DK(i0 + 1, j0 + 1) >= 1) {
          put(bx, by, [0, 0, 0]);
          continue;
        }
        let col;
        if (hive) col = hiveSolid(bx, by, lx, ly, i, j, oU, oD, oL, oR, up, hb);
        else {
          const gd = oU && up !== 3 ? 10 + Math.round((vnoise(bx, j * 7, 9, 5) - 0.5) * 4) * 2 : 0; // grass depth wobbles along the surface
          // worn edges: side faces and undersides are eaten back a little, unevenly (never through the grass)
          const eL = oL && !(gd && ly < gd + 6) ? erode(by, i * 3, 41) : 0,
            eR = oR && !(gd && ly < gd + 6) ? erode(by, i * 3 + 1, 42) : 0,
            eD = oD ? erode(bx, j * 3 + 2, 43) : 0;
          if (lx < eL || lx >= 32 - eR || ly >= 32 - eD) {
            const side = lx < eL ? v(i - 1, j) : lx >= 32 - eR ? v(i + 1, j) : v(i, j + 1);
            if (side === 3) put(bx, by, rockCol(bx, by, true));
            continue;
          }
          const nearEdge = (oL && lx < eL + 6) || (oR && lx >= 26 - eR) || (oD && ly >= 26 - eD) || (oU && ly < 10);
          col = rockCol(bx, by, false, !nearEdge);
          const sh = (k) => [col[0] * k, col[1] * k, col[2] * k];
          if (gd && ly < gd)
            col =
              ly < 2
                ? GC.grassHi
                : ly >= gd - 2
                  ? GC.rim
                  : vnoise(bx, by, 16, 8) > 0.5
                    ? GC.grass[1]
                    : GC.grass[0];
          else if (oU && up === 3 && ly < 4)
            col = ly < 2 ? GC.moss : GC.rim; // damp moss on cave floors
          else {
            if (oL && lx < eL + 2) col = sh(1.18);
            else if (oR && lx >= 30 - eR) col = sh(0.7); // lit left faces, shaded right faces
            if (oD && ly >= 28 - eD) col = ly >= 30 - eD ? sh(0.55) : sh(0.75); // underside of ledges
            if (gd && ((oL && lx < 4) || (oR && lx >= 28)) && ly < gd + 4 + ((hb & 3) << 1))
              col = GC.rim; // grass draping over the edge
            else if (hb < 4) col = sh(1.12);
            else if (hb > 251) col = sh(0.8);
          }
        }
        const fx = (bx + 1) / S - 0.5,
          fy = (by + 1) / S - 0.5,
          ii = Math.floor(fx),
          jj = Math.floor(fy),
          ax = fx - ii,
          ay = fy - jj;
        let a =
          (DK(ii, jj) * (1 - ax) + DK(ii + 1, jj) * ax) * (1 - ay) +
          (DK(ii, jj + 1) * (1 - ax) + DK(ii + 1, jj + 1) * ax) * ay;
        if (a > 0) {
          a = Math.min(1, Math.floor(a * 8 + BAYER[((by >> 1) & 3) * 4 + ((bx >> 1) & 3)] / 16) / 8);
          const k = 1 - a;
          col = [col[0] * k, col[1] * k, col[2] * k];
        } // 8 dithered steps into black
        put(bx, by, col);
      } else if (t === 4) {
        // bottomless pit: the darkness thickens toward the bottom (dithered, the background shows through above)
        let top = j;
        while (top > 0 && v(i, top - 1) === 4) top--;
        const f = (by - top * S) / (S * 2.2);
        if (f * 16 > BAYER[((by >> 1) & 3) * 4 + ((bx >> 1) & 3)])
          put(bx, by, f > 1.6 ? [0, 0, 0] : [4, 3, 2]);
      } else if (t === 3 && bark && bark[j * W + i]) put(bx, by, barkPixel(bx, by, i, j, W, grid, bark));
      else if (t === 3 && hive) put(bx, by, hiveWall(bx, by, i, j, lx, ly, v(i, j - 1) === 1));
      else if (t === 3) {
        let col = rockCol(bx, by, true);
        if (hb < 3) col = [col[0] * 1.25, col[1] * 1.25, col[2] * 1.25];
        if (v(i, j - 1) === 1 && ly < 6) col = [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7]; // shadow under the cave ceiling
        put(bx, by, col);
      } else if (t === 2 && hive) {
        const c = hiveAcid(ly, hb);
        if (c) put(bx, by, c);
      } else if (t === 2) {
        if (ly >= 18) put(bx, by, ly < 22 ? [70, 30, 14] : (hb & 7) < 2 ? [150, 70, 24] : [48, 22, 12]);
      } // ember bed of a fire pit
      else if (hive) {
        if (v(i, j - 1) === 1) {
          const c = hiveDrip(bx, j, ly); // resin dripping from the ledge above
          if (c) put(bx, by, c);
        }
      } else if (v(i, j + 1) === 1 && ly >= 24) {
        const th = (hsh(bx * 131 + j * 7) % 4) * 2,
          hh = 31 - ly; // grass tufts poking up from the surface
        if (hh < th) put(bx, by, hh >= th - 2 ? GC.rim : GC.grass[0]);
      }
    }
  return img;
}
function drawCracks(g, r, x0 = 0, y0 = 0, x1 = r.w, y1 = r.h) {
  // hairline cracks on 'B' walls hint that they will break; (x0,y0) = tile at the canvas origin
  for (const wl of r.walls)
    if (wl.hint && !wl.broken)
      for (const [x, y] of wl.cells) {
        if (x < x0 || y < y0 || x >= x1 || y >= y1) continue;
        const h = hsh(x * 7919 + y * 104729),
          px = (x - x0) * TILE,
          py = (y - y0) * TILE;
        let cx = px + 8 + ((h % 14) & ~1);
        for (let k = 0; k < 16; k++) {
          const cy = py + k * 2;
          g.fillStyle = "#14181b";
          g.fillRect(cx, cy, 2, 2);
          g.fillStyle = "#7c858b";
          g.fillRect(cx + 2, cy, 2, 2);
          if ((h >> k) & 1) cx += (h >> (k + 5)) & 1 ? 2 : -2;
          cx = clamp(cx, px + 2, px + 26);
          if (k === 6 || k === 11) {
            let bx = cx;
            for (let m = 1; m < 4; m++) {
              bx += (h >> m) & 1 ? 2 : -2;
              g.fillStyle = "#14181b";
              g.fillRect(bx, cy + m * 2, 2, 2);
            }
          }
        }
      }
}
function drawGrip(g, r, x0 = 0, y0 = 0, x1 = r.w, y1 = r.h) {
  // a thick mat of jungle vines on the open faces of grip walls, so you can read which walls you can climb
  if (!r.grip) return;
  const S = TILE,
    v = (i, j) => (i < 0 || j < 0 || i >= r.w || j >= r.h ? 1 : r.grid[j * r.w + i]);
  g.save();
  g.beginPath();
  g.rect(x0 * S, y0 * S, (x1 - x0) * S, (y1 - y0) * S);
  g.clip();
  const swap = r.theme === "hive" ? HIVE_GRIP : null; // in the hive the vines become resin webbing
  const px = (x, y, c) => {
    g.fillStyle = swap ? swap[c] || c : c;
    g.fillRect(x, y, 2, 2);
  };
  for (let j = Math.max(0, y0 - 1); j < Math.min(r.h, y1 + 1); j++)
    for (let i = Math.max(0, x0 - 1); i < Math.min(r.w, x1 + 1); i++) {
      if (!r.grip[j * r.w + i] || v(i, j) !== 1) continue;
      const top = v(i, j - 1) !== 1 && !r.grip[(j - 1) * r.w + i]; // vines spill over the top of the wall
      for (const sd of [-1, 1]) {
        if (v(i + sd, j) === 1) continue; // only faces that open onto air or cave
        const fx = sd > 0 ? (i + 1) * S : i * S,
          at = (d) => (sd > 0 ? fx - d - 2 : fx + d); // at(d): the 2px column d pixels in from the face (negative = sticking out)
        for (let y = j * S; y < (j + 1) * S; y += 2) {
          const h = hsh(i * 7919 + y * 31 + (sd > 0 ? 5 : 0)) & 255,
            depth = 10 + ((h >> 3) & 1) * 2;
          for (let d = 0; d < depth; d += 2) px(at(d), y, (h >> (d >> 1)) & 1 ? "#1f4d24" : "#245a2a"); // leafy mat
          px(at(depth), y, "#163a1c"); // its shadowed inner edge
          const a = 2 + (Math.round(Math.sin(y * 0.11 + i) * 1.4) + 1) * 2,
            b = 6 + (Math.round(Math.sin(y * 0.07 + i * 3 + 2) * 1.4) + 1) * 2;
          px(at(b), y, "#2e7a34");
          px(at(a), y, "#4c9e44");
          px(at(a - 2), y, "#6cc05a"); // two wavy stems
          const L = (y >> 1) % 7;
          if (L === ((i * 3) & 7) % 7) {
            px(at(-2), y, "#4fae4a");
            px(at(-4), y, "#6cc05a");
            px(at(-6), y - 2, "#9be07e");
            px(at(-4), y + 2, "#2e7a34");
          } // leaves poking out past the face
          else if (L === ((i * 3 + 3) & 7) % 7) px(at(-2), y, "#3e8f3a");
          if ((y >> 1) % 11 === ((i * 5) & 7)) {
            for (let d = -2; d < 10; d += 2) px(at(d), y, d < 2 ? "#a87a44" : "#8a6338");
            for (let d = 0; d < 8; d += 2) px(at(d), y + 2, "#3b2814");
          } // root rung: a handhold
          if (h < 7) px(at(a - 2), y, "#e8533a");
        } // the odd red berry
        if (top)
          for (let d = -4; d < 12; d += 2) {
            px(at(d), j * S - 2, "#4fae4a");
            if (d < 2) px(at(d), j * S - 4 + ((d >> 1) & 1) * 2, "#6cc05a");
          }
      }
      if (top) {
        const y = j * S;
        for (let x = i * S; x < (i + 1) * S; x += 2) {
          const h = hsh(x * 13 + j);
          px(x, y, h & 1 ? "#3e8f3a" : "#4fae4a");
          if (h % 5 === 0) px(x, y - 2, "#6cc05a");
        }
      }
    }
  g.restore();
}
function shownGrid(r) {
  // the grid as drawn: secret areas that are still closed look like solid rock
  const g = r.grid.slice();
  for (const s of r.secrets) if (!s.open) for (const [x, y] of s.cells) g[y * r.w + x] = 1;
  return g;
}
function drawRocks(g, r, v, x0, y0, x1, y1) {
  // chunky rocks on surfaces (more in caves), seeded per tile so any region can be redrawn the same
  const S = TILE,
    W = r.w,
    H = r.h,
    open = (i, j) => v(i, j) !== 1;
  g.save();
  g.beginPath();
  g.rect(x0 * S, y0 * S, (x1 - x0) * S, (y1 - y0) * S);
  g.clip();
  for (let j = Math.max(1, y0); j < Math.min(H, y1 + 1); j++)
    for (let i = x0; i < x1; i++) {
      const up = v(i, j - 1);
      if (
        v(i, j) !== 1 ||
        !open(i, j - 1) ||
        up === 2 ||
        r.doors.some((d) => i >= d.x && i < d.x + d.w && j - 1 >= d.y && j - 1 < d.y + d.h) ||
        r.near.has(i + "," + j) ||
        r.near.has(i + "," + (j - 1))
      )
        continue;
      let sd = (hsh(i * 7919 + j * 104729 + W) % 2147483646) + 1;
      const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      if (R() < (up === 3 ? 0.22 : 0.1)) {
        const n = R() < 0.25 ? 2 + ((R() * 2) | 0) : 1;
        for (let k = 0; k < n; k++) {
          const w = 6 + R() * 10,
            h = w * (0.6 + R() * 0.3);
          rockBlock(g, i * S + 2 + R() * (S - 4 - w), j * S + 3, w, h, R);
        }
      }
    }
  g.restore();
}
// The giant tree's trunk (K tiles): bark with vertical grain, shaded like a round trunk (lit on the left).
function barkPixel(bx, by, i, j, W, grid, bark) {
  const isB = (a) => a >= 0 && a < W && bark[j * W + a];
  let l = i,
    r = i;
  while (isB(l - 1)) l--;
  while (isB(r + 1)) r++;
  const x0 = l * TILE,
    x1 = (r + 1) * TILE,
    u = (bx + 1 - x0) / (x1 - x0); // 0 at the trunk's left edge, 1 at its right edge
  const grain = vnoise(bx, by / 7, 6, 41),
    big = vnoise(bx, by, 48, 42);
  let k = 0.75 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.35 * u; // round, lit from the left
  if (grain > 0.62)
    k *= 0.72; // deep furrows in the bark
  else if (grain < 0.3) k *= 1.12;
  if (big > 0.7) k *= 0.85;
  if (bx - x0 < 4 || x1 - bx <= 4) k = 0.35; // dark outline down both sides
  const h = hsh(Math.floor(bx / 22) * 7919 + Math.floor(by / 30) * 104729);
  if (h % 23 === 0) {
    const cx = Math.floor(bx / 22) * 22 + 11,
      cy = Math.floor(by / 30) * 30 + 15,
      d = Math.hypot((bx - cx) / 6, (by - cy) / 9);
    if (d < 1) k = d < 0.55 ? 0.3 : 0.55; // a knot
  }
  // light from the wood: glowing green veins winding up the bark, with a soft glow beside them
  const vn = vnoise(bx + Math.sin(by * 0.021) * 14, by / 6, 22, 77),
    dv = Math.abs(vn - 0.5);
  const base = [Math.min(255, 96 * k), Math.min(255, 64 * k), Math.min(255, 38 * k)];
  if (bx - x0 >= 6 && x1 - bx > 6) {
    if (dv < 0.018 && Math.sin(by * 0.05 + bx * 0.02) > -0.6) return [120, 230, 170];
    if (dv < 0.05) {
      const a = 0.35 * (1 - (dv - 0.018) / 0.032);
      return [base[0] + (70 - base[0]) * a, base[1] + (240 - base[1]) * a, base[2] + (150 - base[2]) * a];
    }
  }
  return base;
}
// Leaves on the giant tree: big clumps over the top of the trunk and its limbs (drawn over open air, behind the marine).
function drawCanopy(g, r) {
  if (!r.bark || !r.bark.some((v) => v)) return;
  const S = TILE,
    B = (i, j) => i >= 0 && j >= 0 && i < r.w && j < r.h && r.bark[j * r.w + i];
  const cols = ["#163a1c", "#1f4d24", "#245a2a", "#2e7a34", "#3e8f3a", "#4c9e44"];
  const clump = (cx, cy, rad, seed) => {
    for (let y = -rad; y <= rad; y += 4)
      for (let x = -rad * 1.4; x <= rad * 1.4; x += 4) {
        const h = hsh(seed + (x + 999) * 31 + (y + 999) * 977);
        const d = Math.hypot(x / 1.4, y) + (h % 9);
        if (d > rad) continue;
        const shade = Math.max(
          0,
          Math.min(5, Math.round(3 - (y / rad) * 2.4 - (x / rad) * 0.8 + (h % 3) - 1))
        );
        g.fillStyle = cols[shade];
        g.fillRect(ev(cx + x), ev(cy + y), 4, 4);
      }
  };
  for (let j = 1; j < r.h; j++)
    for (let i = 0; i < r.w; i++)
      if (B(i, j) && !B(i, j - 1) && r.grid[(j - 1) * r.w + i] !== 1) {
        // the top of the trunk or of a limb: a crown of leaves
        const h = hsh(i * 7919 + j * 104729);
        if (B(i - 1, j) && B(i + 1, j) && h % 3) continue;
        clump((i + 0.5) * S, j * S - 10, 42 + (h % 20), h);
      }
}
// Paint a whole room into one picture, in small pieces. bakeJob(r) is a generator: every next() paints one piece
// (BAKE_PIECE tiles, a few milliseconds) and the last one returns { canvas, glow, lamps }. room-cache.js runs it a
// little at a time while you play; bakeRoom(r) runs it all at once. The result is the same either way.
const BAKE_PIECE = { w: 8, h: 8, plantTiles: 700 }; // terrain pieces of 8x8 tiles; plant bands of about 700 tiles (3 rows at least)
function* bakeJob(r) {
  const S = TILE,
    W = r.w,
    H = r.h,
    c = document.createElement("canvas");
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext("2d"),
    sg = shownGrid(r),
    jungle = r.theme !== "hive",
    pieces = [];
  g.fillRect(0, 0, 2, 2); // (makes the browser set up the canvas memory now, which takes a moment: its own step; painted over later)
  yield;
  const full = jungle ? new ImageData(W * S, H * S) : null; // all the terrain pixels, for the plants to take their light from
  yield;
  terrainPixels(sg, W, H, 0, 0, 1, 1, r.theme, r.bark, r); // works out the room's darkness map once (kept for the pieces)
  yield;
  for (let y0 = 0; y0 < H; y0 += BAKE_PIECE.h)
    for (let x0 = 0; x0 < W; x0 += BAKE_PIECE.w) pieces.push([x0, y0, Math.min(W, x0 + BAKE_PIECE.w), Math.min(H, y0 + BAKE_PIECE.h)]);
  // 1. the rock and cave walls
  for (const [x0, y0, x1, y1] of pieces) {
    const px = terrainPixels(sg, W, H, x0, y0, x1, y1, r.theme, r.bark, r);
    g.putImageData(px, x0 * S, y0 * S);
    if (full)
      for (let y = 0; y < px.height; y++)
        full.data.set(px.data.subarray(y * px.width * 4, (y + 1) * px.width * 4), ((y0 * S + y) * full.width + x0 * S) * 4);
    yield;
  }
  const v = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1 : sg[j * W + i]);
  r.near = new Set(); // no loose rocks or glow-worms right beside breakable walls and secrets
  for (const cl of [...r.walls.map((w) => w.cells), ...r.secrets.map((s) => s.cells)])
    for (const [x, y] of cl)
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) r.near.add(x + a + "," + (y + b));
  // 2. jungle plants in bigger pieces (each piece also repaints the plants reaching into it from around it), then
  // loose rocks. Hive pods in one go (they are quick).
  const tex = full && { data: full.data, w: full.width, h: full.height, ox: 0, oy: 0 };
  // (Full-width bands: cutting the room into columns too left a seam in one wide plant in Burning Canopy.)
  const band = clamp(Math.round(BAKE_PIECE.plantTiles / W), 3, 16);
  if (jungle) {
    Flora.bake(g, r, 0, 0, 0, 0, tex); // an empty region: only works out the room's plant map and cave vines (its own step)
    yield;
  }
  if (jungle)
    for (let y0 = 0; y0 < H; y0 += band) {
      Flora.bake(g, r, 0, y0, W, Math.min(H, y0 + band), tex); // (flora.js)
      yield;
    }
  else drawHivePods(g, r, v, 0, 0, W, H);
  if (jungle)
    for (const [x0, y0, x1, y1] of pieces) {
      drawRocks(g, r, v, x0, y0, x1, y1);
      yield;
    }
  // 3. the rest is quick
  drawGrip(g, r);
  drawCracks(g, r);
  drawCanopy(g, r);
  const glow = [];
  if (r.theme === "hive") setTaint(r);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      if (v(i, j) === 3 && !r.near.has(i + "," + j) && !(r.bark && r.bark[j * W + i])) {
        const h = hsh(i * 7919 + j * 104729);
        if (h % (r.theme === "hive" ? 53 : 29) === 0 && (r.theme !== "hive" || taint(i * S + 16, j * S + 16) > 0.03))
          glow.push([i * S + ((h >> 6) & 3) * 8 + 2, j * S + ((h >> 9) & 3) * 8 + 2, h]);
      }
  const bulbs = []; // hive only: the old bunker's lamps that still burn (drawBulbs in hive-bunker.js)
  if (r.theme === "hive") drawBunkerFixtures(g, r, v, null, 0, 0, W, H, bulbs);
  const lamps = []; // hive only: green lamps hanging under ledges and ceilings
  if (r.theme === "hive")
    for (let j = 0; j < H - 1; j++)
      for (let i = 1; i < W - 1; i++)
        if (v(i, j) === 1 && v(i, j + 1) !== 1 && v(i - 1, j) === 1 && v(i + 1, j) === 1) {
          const h = hsh(i * 104729 + j * 7919 + 3);
          if (h % 9 === 0) {
            const x = i * S + 10,
              y = (j + 1) * S;
            g.fillStyle = "#070808";
            g.fillRect(x - 2, y, 16, 6); // the lamp's housing
            g.fillStyle = "#26302a";
            g.fillRect(x, y, 12, 4);
            const old = taint(x, y - 8) < 0; // under concrete: one of the bunker's own lamps
            if (old) (g.fillStyle = "#ffe9a0"), g.fillRect(x + 2, y + 4, 8, 2);
            (old ? bulbs : lamps).push([x + 2 - (old ? 4 : 0), y + 4, h]);
          }
        }
  // the grass and vines that move (flora.js). Built once per game: a room painted again keeps its plants' damage.
  if (!r.flora) r.flora = Flora.build(r);
  return { canvas: c, glow, lamps, bulbs };
}
function bakeRoom(r) {
  const it = bakeJob(r);
  let s;
  while (!(s = it.next()).done);
  return s.value;
}
function rebakeRegion(r, x0, y0, x1, y1) {
  // redraw part of the baked terrain after the grid changed (a wall broke, a secret opened)
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(r.w, x1);
  y1 = Math.min(r.h, y1);
  if (x1 <= x0 || y1 <= y0 || !r.art) return; // (a room whose picture was freed is painted afresh when shown)
  const g = r.art.canvas.getContext("2d"),
    sg = shownGrid(r),
    v = (i, j) => (i < 0 || j < 0 || i >= r.w || j >= r.h ? 1 : sg[j * r.w + i]);
  const px = terrainPixels(sg, r.w, r.h, x0, y0, x1, y1, r.theme, r.bark, r);
  g.putImageData(px, x0 * TILE, y0 * TILE);
  if (r.theme === "hive") drawHivePods(g, r, v, x0, y0, x1, y1);
  else {
    Flora.bake(g, r, x0, y0, x1, y1, { data: px.data, w: px.width, h: px.height, ox: x0 * TILE, oy: y0 * TILE });
    drawRocks(g, r, v, x0, y0, x1, y1);
  }
  drawGrip(g, r, x0, y0, x1, y1);
  drawCracks(g, r);
}
function snapshot(r, x0, y0, x1, y1) {
  // copy of part of the baked terrain (crossfaded out when a secret opens)
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(r.w, x1);
  y1 = Math.min(r.h, y1);
  const c = document.createElement("canvas");
  c.width = (x1 - x0) * TILE;
  c.height = (y1 - y0) * TILE;
  c.getContext("2d").drawImage(
    r.art.canvas,
    x0 * TILE,
    y0 * TILE,
    c.width,
    c.height,
    0,
    0,
    c.width,
    c.height
  );
  return { canvas: c, x: x0 * TILE, y: y0 * TILE };
}
