/*
 * hive-bunker.js — the look of the Hive Bunker: an alien hive grown into and around a military bunker.
 * Near-black gunmetal plates laid out like honeycomb, dark chitin growth with glowing green nodules
 * creeping over the metal, green-lit egg cells in the walls, green beams and lights in the dark, and
 * acid where the jungle has fire. It should feel foreign and hostile.
 *
 * Rooms with theme: "hive" (set in levels.js) use this instead of the jungle look:
 *   hexAt()          which honeycomb cell a pixel is in, and how close it is to the cell's edge
 *   hiveSolid()      colour of one 2x2 pixel block of solid ground (used by terrainPixels in terrain.js)
 *   hiveWall()       colour of the background wall (the "cave" tiles)
 *   hiveAcid()       colour of an acid pool (the "fire" tiles)
 *   hiveDrip()       resin drips hanging under ledges
 *   drawHivePods()   egg pods and scrap on the floors (instead of the jungle's rocks)
 *   drawHive()       the moving background behind the room: honeycomb wall, girders and pipes,
 *                    hanging cocoons and drifting spores
 *   drawAcid()       the bubbling glow over acid pools
 *   drawHiveShade()  a dark green vignette over the view, so the place feels hostile
 *   HIVE_GRIP        colours that turn the jungle vines on grip walls into resin webbing with steel rungs
 */

const SQ3 = Math.sqrt(3);

// Pointy-top honeycomb with cell "radius" R. Returns the pixel's offset from its cell's centre (lx, ly),
// e = how far inside the cell it is (0 right on the edge) and id = a number unique to the cell.
function hexAt(x, y, R) {
  const fq = ((SQ3 / 3) * x - y / 3) / R,
    fr = ((2 / 3) * y) / R,
    fs = -fq - fr;
  let q = Math.round(fq),
    r = Math.round(fr),
    s = Math.round(fs);
  const dq = Math.abs(q - fq),
    dr = Math.abs(r - fr),
    ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  const cx = R * SQ3 * (q + r / 2),
    cy = R * 1.5 * r,
    lx = x - cx,
    ly = y - cy;
  const m = Math.max(Math.abs(lx), Math.abs(lx * 0.5 + ly * 0.866), Math.abs(lx * 0.5 - ly * 0.866));
  return { lx, ly, e: R * 0.866 - m, id: hsh(Math.imul(q, 73856093) ^ Math.imul(r, 19349663)) };
}

// Colours (r, g, b)
const HC = {
  plate: [
    [46, 50, 54],
    [40, 44, 48],
    [52, 56, 60],
    [36, 40, 44],
  ],
  seam: [10, 12, 13],
  bevel: [78, 86, 88],
  bevelD: [22, 25, 27],
  rivet: [90, 255, 120], // glowing green studs
  deckHi: [104, 112, 114],
  deck: [58, 64, 66],
  deckSlot: [40, 150, 62], // green light through the grating
  deckRim: [14, 16, 17],
  resin: [
    [34, 40, 31],
    [26, 31, 24],
  ], // dark chitin growth
  resinHi: [74, 124, 62],
  resinD: [11, 13, 10],
  glow: [120, 255, 110], // bioluminescent nodules
  glowD: [44, 150, 60],
  lit: [66, 72, 75],
  shade: [20, 22, 24],
  wall: [
    [20, 22, 22],
    [17, 19, 19],
  ],
  wallSeam: [6, 7, 7],
  wallRim: [30, 34, 33],
  egg: [40, 150, 60],
  eggHi: [170, 255, 140],
  eggD: [16, 60, 24],
  acid: [
    [70, 130, 24],
    [56, 108, 20],
  ],
  acidHi: [200, 255, 90],
  acidBub: [150, 230, 60],
};

// One 2x2 block of solid ground. bx/by = pixel, lx/ly = pixel inside its tile, oU/oD/oL/oR = open on that side,
// up = the tile above, hb = a random byte for this block.
function hiveSolid(bx, by, lx, ly, i, j, oU, oD, oL, oR, up, hb) {
  const h = hexAt(bx + 1, by + 1, 18);
  const base = HC.plate[h.id & 3],
    sh = 1.08 - (h.ly + 15) / 150; // each plate is a little lighter at the top, like curved metal
  let col = [base[0] * sh, base[1] * sh, base[2] * sh];
  if (h.e < 2) col = HC.seam;
  else if (h.e < 4)
    col = h.lx + h.ly < 0 ? HC.bevel : HC.bevelD; // lit upper-left edge, shaded lower-right edge
  else if (h.id % 9 === 0 && Math.abs(h.lx) < 9 && Math.abs(h.ly) < 7)
    col = ((by >> 1) & 1) === 0 ? HC.seam : HC.bevelD; // a vent grille
  else if (h.id % 9 === 4 && h.e < 9)
    col = [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8]; // a recessed hatch
  else if ((h.id & 7) === 1 && Math.abs(h.lx) < 2.5 && Math.abs(h.ly) < 2.5) col = HC.rivet; // a bolt in some plates
  // patches where the hive has grown over the metal: ribbed chitin with glowing green nodules
  const grow = vnoise(bx, by, 64, 33);
  if (grow > 0.66) {
    const b = hexAt(bx + 1, by + 1, 5);
    col = grow > 0.69 ? (b.e < 1.5 ? HC.resinD : b.lx + b.ly < -2 ? HC.resin[0] : HC.resin[1]) : HC.resinD;
    if (grow > 0.71 && b.id % 11 === 0 && b.e > 2) col = b.e > 3.2 ? HC.glow : HC.glowD;
  }
  // top surface: a steel walkway, or a crust of resin where the hive has grown over it
  if (oU && up !== 3) {
    const crust = vnoise(bx, 0, 70, 21) > 0.55,
      cd = crust ? 8 + Math.round((vnoise(bx, j * 5, 8, 4) - 0.5) * 6) * 2 : 0;
    if (crust && ly < cd)
      return ly < 2
        ? (bx >> 1) % 13 === 0
          ? HC.glow
          : HC.resinHi
        : ly >= cd - 2
          ? HC.resinD
          : vnoise(bx, by, 10, 6) > 0.5
            ? HC.resin[0]
            : HC.resin[1];
    if (!crust && ly < 8) {
      if (ly < 2) return HC.deckHi;
      if (ly >= 6) return HC.deckRim;
      return (bx & 15) < 4 && ly >= 2 && ly < 6 ? HC.deckSlot : HC.deck; // grating slots
    }
  } else if (oU && up === 3 && ly < 4) return ly < 2 ? HC.wallRim : HC.seam; // floor inside the hive walls
  if (oL && lx < 2) col = HC.lit;
  else if (oR && lx >= 30) col = HC.shade;
  if (oD && ly >= 28) col = ly >= 30 ? HC.resinD : HC.resin[1]; // chitin creeping along the underside of ledges
  return col;
}
// The background wall: a near-black honeycomb, some cells holding a green-glowing egg.
function hiveWall(bx, by, i, j, lx, ly, ceil) {
  const h = hexAt(bx + 1, by + 1, 15);
  let col = HC.wall[h.id & 1];
  if (h.e < 2) col = HC.wallSeam;
  else if (h.e < 4 && h.lx + h.ly < 0) col = HC.wallRim;
  else if (h.id % 37 === 0) {
    const d = Math.hypot(h.lx, h.ly * 1.2); // an egg in this cell
    col = d < 4 ? HC.eggHi : d < 8 ? HC.egg : d < 11 ? HC.eggD : col;
  }
  if (ceil && ly < 6) col = [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7]; // shadow under the ceiling
  return col;
}
function hiveAcid(ly, hb) {
  if (ly < 18) return null;
  if (ly < 20) return HC.acidHi;
  return (hb & 15) < 2 ? HC.acidBub : hb & 1 ? HC.acid[0] : HC.acid[1];
}
// Ichor drips under a ledge: (bx, ly) inside the open tile below the ledge. Returns a colour or null.
function hiveDrip(bx, j, ly) {
  const h = hsh(bx * 131 + j * 977);
  if (h % 5) return null; // only some columns drip
  const len = 4 + ((h >> 4) % 6) * 2;
  if (ly >= len) return null;
  return ly >= len - 2 ? HC.glow : HC.resin[(h >> 9) & 1]; // dark ichor with a glowing drop on the end
}

// Egg pods and bits of scrap lying on the floors (seeded per tile, so a region can be redrawn the same).
function drawHivePods(g, r, v, x0, y0, x1, y1) {
  const S = TILE;
  g.save();
  g.beginPath();
  g.rect(x0 * S, y0 * S, (x1 - x0) * S, (y1 - y0) * S);
  g.clip();
  const px = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  for (let j = Math.max(1, y0); j < Math.min(r.h, y1 + 1); j++)
    for (let i = x0; i < x1; i++) {
      const up = v(i, j - 1);
      if (v(i, j) !== 1 || up === 1 || up === 2 || r.near.has(i + "," + j) || r.near.has(i + "," + (j - 1)))
        continue;
      if (r.doors.some((d) => i >= d.x && i < d.x + d.w && j - 1 >= d.y && j - 1 < d.y + d.h)) continue;
      const h = hsh(i * 7919 + j * 104729 + 17);
      const x = i * S + 4 + ((h >> 8) % 12) * 2,
        y = j * S;
      if (h % 100 < (up === 3 ? 14 : 5)) {
        // an egg pod: green-glowing sac in a black, ribbed husk
        const w = 10 + ((h >> 4) & 3) * 2,
          hh = w + 4;
        px(x - 2, y - hh, w + 4, hh, "#070908");
        px(x, y - hh - 2, w, hh, "#1a2418");
        px(x + 2, y - hh, w - 4, hh - 4, "#2a7a36");
        px(x + 4, y - hh + 4, w - 8, hh - 10, "#7dff8f");
        px(x + 2, y - hh + 2, 2, 4, "#d8ffd0");
        px(x, y - hh / 2, w, 2, "#0c120b"); // ribs
        px(x - 4, y - 4, w + 8, 4, "#141a12"); // the chitin it grows out of
      } else if (h % 100 > 93) {
        // scrap: a bent steel plate with a bolt
        const w = 10 + ((h >> 5) & 3) * 4;
        px(x, y - 6, w, 6, "#0c0d0e");
        px(x + 2, y - 8, w - 4, 6, "#33383b");
        px(x + 2, y - 8, w - 4, 2, "#565c60");
        px(x + 4, y - 6, 2, 2, "#5dff7a");
      }
    }
  g.restore();
}

// Grip walls in the hive: the jungle vine colours swapped for black chitin webbing with green veins and steel rungs.
const HIVE_GRIP = {
  "#1f4d24": "#151b14",
  "#245a2a": "#1b2318",
  "#163a1c": "#0b0f0a",
  "#2e7a34": "#24402a",
  "#4c9e44": "#2f6a3a",
  "#6cc05a": "#5dff7a",
  "#4fae4a": "#3a8a46",
  "#9be07e": "#b8ffb0",
  "#3e8f3a": "#2a5a32",
  "#a87a44": "#4a5054",
  "#8a6338": "#33383b",
  "#3b2814": "#0c0d0e",
  "#e8533a": "#7dff8f",
};

// ---------------------------------------------------------------- the background behind hive rooms
// The far honeycomb wall is drawn once into a tile that repeats, then scrolled slowly (parallax).
let hiveTile = null;
function makeHiveTile() {
  const R = 36,
    P = Math.round((R * SQ3) / 2) * 2, // repeat width of one column of cells
    W = P * 8,
    H = R * 3 * 4,
    c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d"),
    img = g.createImageData(W, H),
    D = img.data,
    sx = (R * SQ3) / P; // stretch so the pattern repeats exactly
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const h = hexAt((x + 1) * sx, y + 1, R);
      let col = [11, 12, 13];
      if (h.e < 3) col = [3, 4, 4];
      else if (h.e < 6 && h.lx + h.ly < 0) col = [17, 19, 19];
      else if (h.id % 7 === 0) {
        const d = Math.hypot(h.lx, h.ly);
        col = d < 8 ? [40, 130, 52] : d < 16 ? [18, 64, 26] : [10, 30, 14]; // a cell lit green from inside
      } else if (h.id % 5 === 0) col = [7, 8, 8]; // an empty, black cell
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const o = ((y + dy) * W + x + dx) * 4;
          D[o] = col[0];
          D[o + 1] = col[1];
          D[o + 2] = col[2];
          D[o + 3] = 255;
        }
    }
  g.putImageData(img, 0, 0);
  return c;
}
function drawHive(t, cx, cy) {
  if (!hiveTile) hiveTile = makeHiveTile();
  // 1. far honeycomb wall (scrolls at 15% of the camera)
  const T = hiveTile,
    ox = ev(-((cx * 0.15) % T.width)),
    oy = ev(-((cy * 0.15) % T.height));
  for (let y = oy - (oy > 0 ? T.height : 0); y < VH; y += T.height)
    for (let x = ox - (ox > 0 ? T.width : 0); x < VW; x += T.width) ctx.drawImage(T, x, y);
  // darkness from above, a sickly green haze rising from below
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, "rgba(0,0,0,.6)");
  g.addColorStop(0.6, "rgba(2,6,3,.3)");
  g.addColorStop(1, "rgba(20,80,30,.28)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  // 2. green energy beams far away: thin vertical shafts of light that flicker (20%)
  const kb = 0.2,
    ob = cx * kb;
  for (let n = Math.floor(ob / 520) - 1; n <= Math.floor((ob + VW) / 520) + 1; n++) {
    const h = hsh(n * 613 + 5);
    if (h % 3) continue;
    const x = ev(n * 520 - ob + (h % 200)),
      fl = 0.55 + 0.25 * Math.sin(t * 9 + h) + 0.2 * Math.sin(t * 23 + n);
    ctx.globalAlpha = 0.08 * fl;
    ctx.fillStyle = "#5dff7a";
    ctx.fillRect(x - 18, 0, 40, VH);
    ctx.globalAlpha = 0.22 * fl;
    ctx.fillRect(x - 6, 0, 16, VH);
    ctx.globalAlpha = 0.8 * fl;
    ctx.fillStyle = "#d8ffd0";
    ctx.fillRect(x, 0, 4, VH);
    for (let y = (t * 300 + h) % 40; y < VH; y += 40) {
      ctx.fillRect(x + ((((y + h) / 40) | 0) % 2 ? -4 : 6), ev(y), 2, 6); // crackling arcs
    }
    ctx.globalAlpha = 1;
  }
  // 3. girders and pipes (35%)
  const k2 = 0.35,
    o2 = cx * k2,
    y2 = ev(cy * k2 * 0.5);
  for (let n = Math.floor(o2 / 240) - 1; n <= Math.floor((o2 + VW) / 240) + 1; n++) {
    const h = hsh(n * 977 + 3),
      x = ev(n * 240 - o2 + (h % 60));
    // a black I-beam column, ribbed with chitin
    ctx.fillStyle = "#050606";
    ctx.fillRect(x - 2, 0, 28, VH);
    ctx.fillStyle = "#131517";
    ctx.fillRect(x, 0, 24, VH);
    ctx.fillStyle = "#1c1f22";
    ctx.fillRect(x, 0, 4, VH);
    ctx.fillRect(x + 20, 0, 4, VH);
    ctx.fillStyle = "#0b0c0d";
    ctx.fillRect(x + 8, 0, 8, VH);
    for (let y = ev((-y2 % 48) + 48) - 48; y < VH; y += 48) {
      ctx.fillStyle = "#0e130d";
      ctx.fillRect(x - 4, y, 32, 6); // chitin ribs wrapped round it
      ctx.fillStyle = "#3a8a46";
      ctx.fillRect(x + 1, y + 2, 2, 2);
    }
    if (h % 3 === 0) {
      // something organic oozing down the column, with a glowing drop
      const ry = ev((h >> 6) % 200) - y2,
        len = 100 + ((h >> 3) % 40);
      ctx.fillStyle = "#0e140c";
      ctx.fillRect(x + 6, ry, 12, 90);
      ctx.fillStyle = "#1a2a18";
      ctx.fillRect(x + 8, ry, 6, len);
      ctx.fillStyle = "#7dff8f";
      ctx.fillRect(x + 8, ry + len, 6, 4);
    }
  }
  for (const [py, ph] of [
    [120, 1],
    [380, 2],
  ]) {
    // long pipes with joints and blinking green lights
    const y = ev(py - y2);
    ctx.fillStyle = "#060707";
    ctx.fillRect(0, y - 2, VW, 20);
    ctx.fillStyle = "#16181b";
    ctx.fillRect(0, y, VW, 14);
    ctx.fillStyle = "#23272a";
    ctx.fillRect(0, y + 2, VW, 2);
    for (let x = ev(-(o2 * 1.0) % 160) - 160; x < VW; x += 160) {
      ctx.fillStyle = "#0b0c0d";
      ctx.fillRect(x, y - 4, 10, 22);
      const on = Math.sin(t * 2 + x * 0.01 + ph) > 0.4;
      ctx.fillStyle = on ? "#5dff7a" : "#123a1a";
      ctx.fillRect(x + 4, y + 4, 2, 2);
      if (on) {
        ctx.globalAlpha = 0.25;
        ctx.fillRect(x - 2, y - 2, 14, 14);
        ctx.globalAlpha = 1;
      }
    }
  }
  // 4. hanging cocoons with something alive glowing inside (60%)
  const k3 = 0.6,
    o3 = cx * k3,
    y3 = ev(cy * k3 * 0.4);
  for (let n = Math.floor(o3 / 170) - 1; n <= Math.floor((o3 + VW) / 170) + 1; n++) {
    const h = hsh(n * 4241 + 11);
    if (h % 3 === 2) continue;
    const x = ev(n * 170 - o3 + (h % 80)),
      len = 40 + ((h >> 4) % 120),
      top = -y3 - 20;
    ctx.fillStyle = "#070907";
    ctx.fillRect(x + 6, top, 4, len + 20); // the strand it hangs from
    const y = ev(top + len + 20),
      w = 16 + ((h >> 8) & 3) * 4,
      hh = w * 2;
    ctx.fillStyle = "#030403";
    ctx.fillRect(x + 8 - w / 2 - 2, y, w + 4, hh);
    ctx.fillStyle = "#0f170e";
    ctx.fillRect(x + 8 - w / 2, y + 2, w, hh - 4);
    ctx.fillStyle = "#070907";
    for (let r2 = y + 8; r2 < y + hh - 4; r2 += 8) ctx.fillRect(x + 8 - w / 2, r2, w, 2); // ribs
    const glow = 0.35 + 0.3 * Math.sin(t * 1.3 + h);
    ctx.globalAlpha = glow;
    ctx.fillStyle = "#5dff7a";
    ctx.fillRect(x + 8 - w / 4, y + hh / 3, w / 2, hh / 3);
    ctx.globalAlpha = glow * 0.3;
    ctx.fillRect(x + 8 - w / 2 - 6, y + hh / 4, w + 12, hh / 2);
    ctx.globalAlpha = 1;
  }
  // 5. drifting spores
  for (let k = 0; k < 30; k++) {
    const hx = hsh(k * 31 + 7),
      x = (hx % VW) + Math.sin(t * 0.6 + k) * 18,
      y = VH - ((t * (8 + (hx % 14)) + (hx % VH)) % VH);
    ctx.globalAlpha = 0.3 + 0.35 * Math.sin(t * 3 + k);
    ctx.fillStyle = k % 4 ? "#5dff7a" : "#c8ffb8";
    ctx.fillRect(ev(x), ev(y), 2, 2);
  }
  ctx.globalAlpha = 1;
}
// A hostile dark-green vignette over the whole view in hive rooms (drawn after the level, before the HUD).
function drawHiveShade(t) {
  const g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VW * 0.65);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,10,4,${0.55 + 0.04 * Math.sin(t * 1.7)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
}
// Glow and bubbles over an acid pool tile at (x, y).
function drawAcid(x, y, t, h) {
  ctx.fillStyle = "rgba(110,255,90,.12)";
  ctx.fillRect(x, y - 12, TILE, TILE + 12);
  for (let k = 0; k < 2; k++) {
    const ph = (t * (0.7 + ((h >> k) & 3) * 0.2) + k * 0.5 + (h % 7) / 7) % 1,
      bx = x + 6 + k * 14 + ((h >> (k + 4)) & 3) * 2;
    ctx.globalAlpha = 1 - ph;
    ctx.fillStyle = "#b8ff90";
    ctx.fillRect(bx, ev(y + 18 - ph * 22), 4, 4); // a bubble rising and popping
    ctx.globalAlpha = 1;
  }
}
