/*
 * hive-bunker.js — the look of the Hive Bunker: a human bunker that the hive is infecting (Dec 22 2026).
 * Underneath: poured concrete, steel posts and beams, orange conduits, painted stripes and stencils, yellow lamps.
 * Over it: near-black plates laid out like honeycomb, dark chitin growth with glowing green nodules, green-lit egg
 * cells, green beams and lights, and acid where the jungle has fire. The bunker shows through in patches, with dark
 * veins of chitin creeping over it from the hive's edge.
 *
 * How much is taken over: HIVE_ROT, one number per room (0 = all human, 1 = all hive). Where: taint(x, y), a slow
 * noise field: below 0 the concrete shows, above 0 the hive has covered it. Change a room's look with its number.
 *
 * Rooms with theme: "hive" (set in levels.js) use this instead of the jungle look:
 *   hexAt()          which honeycomb cell a pixel is in, and how close it is to the cell's edge
 *   hiveSolid()      colour of one 2x2 pixel block of solid ground (used by terrainPixels in terrain.js)
 *   hiveWall()       colour of the background wall (the "cave" tiles)
 *   hiveAcid()       colour of an acid pool (the "fire" tiles)
 *   hiveDrip()       resin drips hanging under ledges
 *   bunkerSolid(), bunkerWall()  the same for ground and walls that are still human
 *   drawBunkerFixtures()  lamps, boxes, screens and stencils on the human walls; drawBulbs() lights the lamps
 *   bunkerGear()     a big gear, face on (also the lock of the gate in bunker-gate.js)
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

// ---------------------------------------------------------------- the human bunker underneath
// How far the hive has taken over each room. The way in is still mostly a bunker; the egg chamber is nearly all hive.
// Dec 22, second pass (Blaze): the base was an ore mine and refinery; the hive made it an orbital cannon base.
//   LOW: everything about ore. HIGH: guns, ammo, eggs, food, sleep. The Central Shaft joins them: infected at the top
//   (under the guns), nearly clean at the bottom (by the Ore Warehouse).
const HIVE_ROT = {
  h12: 0.12, h11: 0.14, h3: 0.16, h1: 0.22, // low: Ore Warehouse, Ore Processing, Conveyor Belts, Bunker Entrance (cargo)
  h2: [0.78, 0.18], // Central Shaft: [top, bottom]
  h6: 0.7, h4: 0.74, h7: 0.74, h9: 0.74, // high: Ammo Factory, Ammo Storage 1 to 3
  h14: 0.76, h13: 0.78, h5: 0.8, h8: 0.8, h10: 0.8, h15: 0.86, h16: 0.92, // Sleeping Area, Agricultural Chamber, Orbital Cannons, Nursery, Egg Chamber
};
const hiveRot = (r) => {
  const q = HIVE_ROT[r.id] ?? 0.5;
  return Array.isArray(q) ? (q[0] + q[1]) / 2 : q;
};
// Words stencilled on the walls that are still concrete: what the rooms were for when this was a mine.
const HIVE_STENCIL = { h1: "CARGO", h3: "BELTS", h4: "STORE 1", h6: "SMELTER", h7: "STORE 2", h9: "STORE 3", h11: "REFINERY", h12: "ORE", h13: "FARM", h14: "BUNKS" };

let taintT = 0.5, taintV = 0, taintS = 0, taintNear = []; // the room being painted: where the hive's edge lies in the noise, how that changes with depth, its own pattern, its doors
const TAINT_K = 0.62, // how strongly infection moves the edge
  TAINT_DOOR = 12 * TILE; // how far a neighbour's infection reaches in through a door
function setTaint(r) {
  const q = r ? HIVE_ROT[r.id] ?? 0.5 : 0.5, top = Array.isArray(q) ? q[0] : q, end = Array.isArray(q) ? q[1] : q;
  taintT = 0.5 + (0.5 - top) * TAINT_K;
  taintV = r ? ((top - end) * TAINT_K) / (r.h * TILE) : 0;
  taintS = ((r && parseInt(r.id.slice(1))) || 0) * 1777;
  taintNear = [];
  if (r) for (const d of r.doors) {
    const next = HIVE_ROT[d.to], y = (d.y + d.h / 2) * TILE, here = top + ((end - top) * y) / (r.h * TILE);
    if (next !== undefined && !Array.isArray(next)) taintNear.push([(d.x + d.w / 2) * TILE, y, (next - here) * 0.55 * TAINT_K]);
  }
}
// Below 0: the bunker still shows. 0 and up: covered. (Smooth over about 5 tiles, with a ragged edge.)
// (Far from the edge the finer noise can't change the answer, so it is skipped: that saves most of the time.)
const taint = (x, y) => {
  let k = vnoise(x + taintS, y, 150, 33) * 0.66 - taintT - taintV * y;
  for (const [dx, dy, s] of taintNear) {
    const a = Math.abs(x - dx), b = Math.abs(y - dy);
    if (a < TAINT_DOOR && b < TAINT_DOOR) k += s * Math.max(0, 1 - Math.hypot(a, b) / TAINT_DOOR);
  }
  if (k > 0.07 || k < -0.48) return k > 0 ? k : k + 0.34;
  return k + vnoise(x + taintS, y, 44, 34) * 0.24 + vnoise(x, y, 14, 35) * 0.1;
};
// How infected a place in a room is, 0 to 1, without the noise (for the foreground).
const infectionAt = (r, x, y) => {
  const q = HIVE_ROT[r.id] ?? 0.5;
  return Array.isArray(q) ? q[0] + (q[1] - q[0]) * clamp(y / (r.h * TILE), 0, 1) : q;
};
const shade3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// Poured concrete: blotches, grain, water stains, pour seams.
function concreteCol(x, y, seamX = 64, seamY = 32) {
  let m = 0.8 + vnoise(x, y, 26, 5) * 0.32 + vnoise(x, y, 6, 9) * 0.14;
  const row = Math.floor(y / seamY);
  if (y - row * seamY < 2 || (((x + (row & 1) * (seamX >> 1)) % seamX) + seamX) % seamX < 2) m *= 0.68;
  if (vnoise(x, y * 0.12, 9, 12) > 0.68) m *= 0.78; // streaks run down from the seams
  return [84 * m, 87 * m, 82 * m];
}
// Gunmetal plate with patches of rust.
function steelCol(x, y) {
  const m = 0.84 + vnoise(x, y, 22, 3) * 0.32;
  return vnoise(x, y, 15, 8) > 0.76 ? [72 * m, 52 * m, 38 * m] : [58 * m, 64 * m, 68 * m];
}
// Veins of black chitin feeling their way over the concrete ahead of the hive's edge. d = taint. Returns a colour or null.
function hiveVein(x, y, d) {
  if (d < -0.13) return null;
  const w = Math.abs(vnoise(x, y, 42, 71) - 0.5) - 0.018 - (d + 0.13) * 0.22;
  if (w > 0) return null;
  if (w > -0.008) return HC.resinD;
  return hsh((x >> 1) * 131 + (y >> 1) * 977) % 61 === 0 ? HC.glow : w > -0.02 ? HC.resin[1] : HC.resin[0];
}
// One 2x2 block of ground that is still human: concrete with a steel deck on top (same arguments as hiveSolid).
function bunkerSolid(bx, by, lx, ly, i, j, oU, oD, oL, oR, up) {
  if (oU) {
    const back = up === 3 ? 0.8 : 1; // floors inside, in front of a wall: a little darker
    if (ly < 2) return shade3([132, 138, 130], back);
    if (ly < 6) {
      if ((oL && lx < 28) || (oR && lx >= 4)) return ((bx + by) >> 3) & 1 ? shade3([146, 112, 30], back) : [22, 22, 20]; // worn hazard paint at a ledge's end
      return shade3((bx & 63) < 2 ? [20, 22, 22] : [70, 77, 78], back);
    }
    if (ly < 8) return [16, 18, 18];
  }
  let col;
  const patch = hsh((i >> 1) * 7919 + j * 104729) % 9 === 0; // a riveted steel repair plate, 2 tiles wide
  if (patch) {
    const X = (i & 1) * 32 + lx;
    col = shade3(steelCol(bx, by), 1.02);
    if (X < 2 || X >= 62 || ly < 2 || ly >= 30) col = [14, 16, 17];
    else if (X < 4 || ly < 4) col = [92, 100, 104];
    else if ((X === 6 || X === 56) && (ly === 6 || ly === 24)) col = [140, 148, 150];
  } else {
    col = shade3(concreteCol(bx, by), 0.86);
    const hole = vnoise(bx, by, 24, 61);
    if (hole > 0.86) col = hole < 0.88 ? [110, 112, 104] : ly % 12 < 2 ? [104, 58, 32] : [26, 26, 24]; // broken out, rusty bars inside
  }
  if (oL && lx < 2) col = shade3(col, 1.4);
  else if (oR && lx >= 30) col = shade3(col, 0.5);
  if (oD && ly >= 26) col = ly >= 30 ? [12, 13, 13] : ly < 28 ? [92, 98, 98] : [48, 53, 55]; // the beam that carries it
  return col;
}
// One 2x2 block of back wall that is still human. Storeys of 6 tiles, posts every 4 tiles.
function bunkerWall(bx, by, ceil, ly) {
  const X = ((bx % 128) + 128) % 128, Y = ((by % 192) + 192) % 192, bay = hsh(Math.floor(bx / 128) * 613 + Math.floor(by / 192) * 977);
  let col;
  const corner = Y >= 8 && (X - 10 < 26 - Y || 128 - X < 26 - Y); // bent corners between post and beam
  if (Y < 8 || X < 10 || corner) {
    col = shade3(steelCol(bx, by), 0.62);
    if (Y < 2 || (X < 2 && Y >= 8)) col = [66, 73, 74];
    else if (Y === 6 || X === 8 || (corner && (Math.abs(X - 10 - (24 - Y)) < 2 || Math.abs(128 - X - (24 - Y)) < 2))) col = [11, 12, 12];
    else if (X === 4 && Y % 24 === 12) col = [92, 98, 98]; // bolts
  } else {
    col = shade3(concreteCol(bx, by, 128, 48), Y > 128 ? 0.33 : 0.42);
    if (bay % 4 === 0) {
      // a gunmetal bay with crossed braces
      col = shade3(steelCol(bx, by), 0.4);
      const u = Math.abs(X - 69), v2 = Math.abs(Y - 100) * 0.66, q = Math.abs(u - v2);
      if (q < 5) col = q < 3 ? [54, 60, 62] : [12, 13, 14];
    } else {
      if (Y >= 120 && Y < 128 && vnoise(bx, by, 7, 15) < 0.68) col = [74, 57, 20]; // a painted stripe, worn through
      if (bay % 4 === 2 && Y > 60 && Y < 96 && X > 40 && X < 98) col = Y % 6 < 2 ? [8, 9, 9] : Y % 6 < 4 ? [40, 44, 45] : [24, 27, 28]; // a vent
    }
    if (Y >= 34 && Y < 38) col = Y < 36 ? [118, 66, 34] : [72, 38, 20]; // orange conduits
    if (Y >= 42 && Y < 44) col = [84, 46, 24];
    if ((Y >= 32 && Y < 46) && X % 60 < 4) col = [34, 36, 35]; // their clamps
  }
  if (ceil && ly < 6) col = shade3(col, 0.6);
  return col;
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
  const d = taint(bx, by);
  if (d < 0) return hiveVein(bx, by, d) || bunkerSolid(bx, by, lx, ly, i, j, oU, oD, oL, oR, up);
  if (d < 0.05) {
    // the hive's edge: chitin crawling over the concrete
    if (d < 0.008) return HC.resinD;
    if (oU && ly < 2) return HC.resinHi;
    const b = hexAt(bx + 1, by + 1, 5);
    if (b.id % 13 === 0 && b.e > 2) return b.e > 3.2 ? HC.glow : HC.glowD;
    return b.e < 1.5 ? HC.resinD : b.lx + b.ly < -2 ? HC.resin[0] : HC.resin[1];
  }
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
  const d = taint(bx, by);
  if (d < 0) {
    const vein = hiveVein(bx, by, d);
    return vein ? shade3(vein, vein === HC.glow ? 0.8 : 0.62) : bunkerWall(bx, by, ceil, ly);
  }
  if (d < 0.035) {
    if (d < 0.007) return [5, 6, 5];
    const b = hexAt(bx + 1, by + 1, 5);
    return b.id % 23 === 0 && b.e > 3 ? HC.glowD : b.e < 1.5 ? [7, 9, 7] : b.lx + b.ly < -2 ? [30, 37, 27] : [20, 25, 18];
  }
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
  if (h % 5 || taint(bx, j * TILE) < 0) return null; // only some columns drip
  const len = 4 + ((h >> 4) % 6) * 2;
  if (ly >= len) return null;
  return ly >= len - 2 ? HC.glow : HC.resin[(h >> 9) & 1]; // dark ichor with a glowing drop on the end
}

// 3x5 stencil letters, one number per row (bits: left, middle, right)
const STENCIL = {
  A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7],
  I: [7, 2, 2, 2, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], Y: [5, 5, 2, 2, 2],
  "-": [0, 0, 7, 0, 0], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6], 6: [3, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 6],
};
// What still hangs on the concrete walls: switch boxes with red beacons, dead screens, stencils and caged lamps.
// One spot per bay of bunkerWall(), only where the whole spot is back wall that the hive has not reached.
// lamps = a list to fill with the caged lamps that still burn: [x, y, random] (see drawBulbs).
function drawBunkerFixtures(g, r, v, px, x0, y0, x1, y1, lamps) {
  for (let b = Math.floor((x0 * TILE) / 128) - 1; b <= (x1 * TILE) / 128; b++)
    for (let s = Math.floor((y0 * TILE) / 192) - 1; s <= (y1 * TILE) / 192; s++) {
      const X = b * 128, Y = s * 192, h = hsh(b * 7919 + s * 104729 + 5), bay = hsh(b * 613 + s * 977);
      const free = (x, y, w, hh) => {
        for (let q = y; q <= y + hh; q += 16) for (let p = x; p <= x + w; p += 16) if (v(p >> 5, q >> 5) !== 3 || p < 0 || q < 0 || taint(p, q) > -0.02) return false;
        return true;
      };
      if (h % 3 && free(X + 56, Y + 8, 26, 24)) {
        // a caged lamp under the beam
        if (lamps) {
          if (h % 5) lamps.push([X + 60, Y + 14, h]);
        } else {
          px(X + 56, Y + 8, 26, 10, "#0b0c0b");
          px(X + 58, Y + 10, 22, 2, "#5a605c");
          px(X + 60, Y + 12, 18, 4, h % 5 ? "#ffe9a0" : "#2c2c26");
          for (let k = 0; k < 3; k++) px(X + 62 + k * 6, Y + 12, 2, 6, "#1a1c1a");
        }
      }
      if (lamps || bay % 4 === 0 || bay % 4 === 2) continue; // braced bays and vents stay as they are
      if (bay % 4 === 1 && h % 5 < 3 && free(X + 22, Y + 56, 90, 40)) {
        // stencil: the room's name, or its number
        const word = (h >> 4) % 2 && HIVE_STENCIL[r.id] ? HIVE_STENCIL[r.id] : "B-" + r.id.slice(1), z = word.length > 5 ? 4 : 6;
        let x = X + 69 - ev((word.length * 4 * z - z) / 2);
        for (const ch of word) {
          (STENCIL[ch] || []).forEach((row, q) => {
            for (let k = 0; k < 3; k++)
              if (row & (4 >> k))
                for (let a = 0; a < z; a += 2) for (let c = 0; c < z; c += 2) if (vnoise(x + k * z + a, Y + 60 + q * z + c, 5, 17) < 0.86) px(x + k * z + a, Y + 60 + q * z + c, 2, 2, "#8c8a78");
          });
          x += 4 * z;
        }
      } else if (bay % 4 === 3 && free(X + 24, Y + 52, 80, 48)) {
        px(X + 24, Y + 58, 40, 30, "#08090a"); // a dead screen
        px(X + 26, Y + 60, 36, 26, "#171b1e");
        px(X + 26, Y + 60, 36, 2, "#343c41");
        px(X + 32, Y + 64, 12, 2, "#56636a");
        px(X + 80, Y + 58, 24, 32, "#0b0c0c"); // a switch box
        px(X + 82, Y + 60, 20, 28, "#7c817a");
        px(X + 82, Y + 60, 20, 2, "#a6aba2");
        px(X + 86, Y + 66, 6, 6, "#b89c2c");
        px(X + 96, Y + 70, 2, 8, "#33362f");
        px(X + 90, Y + 44, 2, 14, "#8a4a24");
        for (let k = 0; k < 3; k++) {
          px(X + 80 + k * 9, Y + 48, 7, 8, "#160807"); // red beacons, one still lit
          px(X + 82 + k * 9, Y + 50, 3, 4, k === h % 3 ? "#ff4a30" : "#5a1812");
        }
      }
    }
}
// The lamps of the old bunker that still burn: warm yellow, some of them flickering. (art.bulbs, from terrain.js)
function drawBulbs(list, cx, cy, t) {
  for (const [x, y, h] of list) {
    if (x < cx - 100 || x > cx + VW + 100 || y < cy - 100 || y > cy + VH + 100) continue;
    const bad = h % 7 < 2, on = bad ? (Math.sin(t * 17 + h) + Math.sin(t * 5.3 + h) > -0.2 ? 0.9 : 0.12) : 1;
    drawGlow(ctx, x + 9, y + 10, 84, [255, 186, 74], 0.42 * on);
    ctx.globalAlpha = 0.05 * on;
    ctx.fillStyle = "#ffcf6a";
    ctx.fillRect(x - 10, y + 4, 38, 60);
    ctx.fillRect(x - 24, y + 4, 66, 92);
    ctx.globalAlpha = on;
    ctx.fillStyle = "#fff2c4";
    ctx.fillRect(x + 4, y, 10, 2);
    ctx.globalAlpha = 1;
  }
}
// A bunker gear, face on, cx, cy = its middle. a = how far it has turned. dim = 0..1 darker (for the background).
function bunkerGear(g, cx, cy, R, a, dim = 1) {
  const col = (c) => (g.fillStyle = `rgb(${c.map((q) => Math.round(q * dim))})`);
  const disc = (r, c) => {
    col(c);
    for (let y = -ev(r); y < r; y += 2) {
      const w = ev(Math.sqrt(Math.max(0, r * r - (y + 1) * (y + 1))));
      g.fillRect(cx - w, cy + y, w * 2, 2);
    }
  };
  const poly = (P, c) => (col(c), pixelPoly(g, P));
  const at = (r, q) => [cx + Math.cos(q) * r, cy + Math.sin(q) * r];
  for (let i = 0; i < 10; i++) {
    const q = a + (i * Math.PI) / 5;
    poly([at(R * 0.7, q - 0.26), at(R, q - 0.17), at(R, q + 0.17), at(R * 0.7, q + 0.26)], [11, 13, 14]);
    poly([at(R * 0.7, q - 0.2), at(R * 0.96, q - 0.13), at(R * 0.96, q + 0.13), at(R * 0.7, q + 0.2)], [107, 118, 121]);
    poly([at(R * 0.7, q - 0.14), at(R * 0.9, q - 0.08), at(R * 0.9, q + 0.08), at(R * 0.7, q + 0.14)], [62, 71, 74]);
  }
  disc(R * 0.79, [11, 13, 14]);
  disc(R * 0.76, [91, 102, 106]);
  disc(R * 0.7, [52, 60, 63]);
  for (const [w, c] of [[0.24, [11, 13, 14]], [0.16, [102, 114, 118]]])
    for (let i = 0; i < 3; i++) {
      const q = a - 0.5 + (i * Math.PI * 2) / 3, [x, y] = at(R * 0.67, q), u = (-Math.sin(q) * R * w) / 2, k = (Math.cos(q) * R * w) / 2;
      poly([[cx + u, cy + k], [x + u, y + k], [x - u, y - k], [cx - u, cy - k]], c);
    }
  disc(R * 0.37, [11, 13, 14]);
  disc(R * 0.33, [91, 102, 106]);
  disc(R * 0.25, [21, 25, 26]);
}
// Fill a shape in 2-pixel rows, so slanted edges stay blocky.
function pixelPoly(g, P) {
  const y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1]));
  for (let y = ev(y0); y < y1; y += 2) {
    const X = [], m = y + 1;
    for (let i = 0; i < P.length; i++) {
      const [a, b] = P[i], [c, d] = P[(i + 1) % P.length];
      if (b <= m !== d <= m) X.push(a + ((m - b) * (c - a)) / (d - b));
    }
    X.sort((p, q) => p - q);
    for (let i = 0; i + 1 < X.length; i += 2) {
      const l = ev(X[i]), r = ev(X[i + 1]);
      if (r > l) g.fillRect(l, y, r - l, 2);
    }
  }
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
  setTaint(r);
  drawBunkerFixtures(g, r, v, px, x0, y0, x1, y1);
  BunkerWorks.bake(g, r, x0, y0, x1, y1); // machinery, shell racks, eggs (bunker-works.js)
  for (let j = Math.max(1, y0); j < Math.min(r.h, y1 + 1); j++)
    for (let i = x0; i < x1; i++) {
      const up = v(i, j - 1);
      if (v(i, j) !== 1 || up === 1 || up === 2 || r.near.has(i + "," + j) || r.near.has(i + "," + (j - 1)))
        continue;
      if (r.doors.some((d) => i >= d.x && i < d.x + d.w && j - 1 >= d.y && j - 1 < d.y + d.h)) continue;
      const h = hsh(i * 7919 + j * 104729 + 17);
      const x = i * S + 4 + ((h >> 8) % 12) * 2,
        y = j * S;
      if (taint(x, y) < 0) {
        // still human here: an ammo tin left on the floor
        if (h % 100 < 7) {
          px(x, y - 12, 18, 12, "#0c0e0c");
          px(x + 2, y - 10, 14, 8, "#3d4630");
          px(x + 2, y - 10, 14, 2, "#66724c");
          px(x + 6, y - 14, 6, 2, "#4a4f48");
          px(x + 4, y - 6, 8, 2, "#a88a2c");
        } else if (h % 100 > 94) {
          px(x, y - 4, 16, 4, "#1c1d1b"); // broken concrete
          px(x + 2, y - 8, 8, 6, "#5c605a");
          px(x + 2, y - 8, 8, 2, "#7c8078");
          px(x + 12, y - 4, 4, 2, "#5c605a");
        }
        continue;
      }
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
// It is part bunker, part hive too: hiveTiles holds one picture for each level of takeover (0 = little, 1, 2 = most).
const hiveTiles = [];
function makeHiveTile(level) {
  const R = 36,
    P = Math.round((R * SQ3) / 2) * 2, // repeat width of one column of cells
    W = P * 16,
    H = R * 3 * 8,
    c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d"),
    img = g.createImageData(W, H),
    D = img.data,
    sx = (R * SQ3) / P; // stretch so the pattern repeats exactly
  // noise that wraps round at the picture's edges: nx by ny cells
  const wrap = (x, y, nx, ny, seed) => {
    const fx = (x / W) * nx, fy = (y / H) * ny, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j,
      n = (p, q) => (hsh((p % nx) * 7919 + (q % ny) * 104729 + seed) % 1000) / 1000, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
    return (n(i, j) * (1 - u) + n(i + 1, j) * u) * (1 - w) + (n(i, j + 1) * (1 - u) + n(i + 1, j + 1) * u) * w;
  };
  const edge = [0.6, 0.5, 0.36][level], bay = W / 8, storey = H / 4;
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const h = hexAt((x + 1) * sx, y + 1, R);
      let col = [11, 12, 13];
      const d = wrap(x, y, 5, 4, 3) * 0.72 + wrap(x, y, 18, 16, 4) * 0.2 + wrap(x, y, 60, 52, 5) * 0.08 - edge;
      if (d < 0) {
        // the far wall of the old bunker: concrete bays, posts, a stripe, slit windows
        const X = ev(x % bay), Y = y % storey, id = hsh(Math.floor(x / bay) * 31 + Math.floor(y / storey) * 977 + 9), m = 0.8 + wrap(x, y, 40, 36, 6) * 0.4;
        col = [17 * m, 18 * m, 17 * m];
        if (Y < 10 || X < 12 || (Y < 34 && (X - 12 < 34 - Y || bay - X < 34 - Y))) col = Y < 2 || (X < 2 && Y >= 10) ? [38, 42, 42] : [25 * m, 28 * m, 28 * m];
        else if (id % 3 === 0 && Math.abs(Math.abs(X - bay / 2 - 6) - Math.abs(Y - 122) * 0.62) < 4) col = [28, 31, 32];
        else if (id % 3 === 1 && Y > 70 && Y < 86 && X > 30 && X < bay - 18) col = X % 20 < 3 ? [8, 9, 9] : id % 2 ? [92, 68, 26] : [6, 7, 7]; // lit or dead slit windows
        else if (Y > 150 && Y < 158) col = [36, 28, 11];
        else if (y % 54 < 2) col = [10, 11, 10];
        if (d > -0.07 && Math.abs(wrap(x, y, 22, 20, 8) - 0.5) < 0.03 + (d + 0.07) * 0.5) col = [6, 8, 6];
      } else if (d < 0.02) col = [4, 5, 4];
      else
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
function drawHive(t, cx, cy, r) {
  const rot = r ? hiveRot(r) : 0.5;
  const level = rot < 0.4 ? 0 : rot < 0.6 ? 1 : 2;
  // 1. far honeycomb wall (scrolls at 15% of the camera)
  const T = hiveTiles[level] || (hiveTiles[level] = makeHiveTile(level)),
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
    if ((h >> 5) % 10 > rot * 13 - 1.5) {
      // a steel lattice mast of the old bunker, still clean
      ctx.fillStyle = "#060707";
      ctx.fillRect(x - 2, 0, 32, VH);
      ctx.fillStyle = "#2b3031";
      ctx.fillRect(x, 0, 6, VH);
      ctx.fillRect(x + 22, 0, 6, VH);
      ctx.fillStyle = "#434b4b";
      ctx.fillRect(x, 0, 2, VH);
      for (let y = ev((-y2 % 32) + 32) - 32; y < VH; y += 32) {
        ctx.fillStyle = "#22272a";
        for (let k = 0; k < 16; k += 2) ctx.fillRect(x + 6 + k, y + k * 2, 2, 4), ctx.fillRect(x + 20 - k, y + k * 2, 2, 4);
        ctx.fillRect(x + 6, y, 16, 2);
      }
      continue;
    }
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
      if (hsh(Math.round((x + o2) / 160) * 37 + ph) % 10 > rot * 12) {
        ctx.fillStyle = "#4a2a18"; // a length of the bunker's own orange pipe
        ctx.fillRect(x + 10, y, 150, 14);
        ctx.fillStyle = "#74442a";
        ctx.fillRect(x + 10, y + 2, 150, 2);
      }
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
  // trusses with belts and rail lines, and the orbital guns in the hive's own halls (bunker-works.js)
  if (r && WORKS[r.id]) BunkerWorks.far(t, cx, cy, r);
  // 4. hanging cocoons with something alive glowing inside (60%)
  const k3 = 0.6,
    o3 = cx * k3,
    y3 = ev(cy * k3 * 0.4);
  for (let n = Math.floor(o3 / 170) - 1; n <= Math.floor((o3 + VW) / 170) + 1; n++) {
    const h = hsh(n * 4241 + 11);
    if (h % 3 === 2) {
      if ((h >> 5) % 10 < rot * 10) continue;
      // a work lamp on a cable, some of them failing
      const x = ev(n * 170 - o3 + (h % 80)), y = ev(30 + ((h >> 4) % 90) - y3), bad = (h >> 9) % 3 === 0,
        on = bad ? (Math.sin(t * 15 + h) + Math.sin(t * 4.1 + h) > 0 ? 0.8 : 0.1) : 1;
      ctx.fillStyle = "#070807";
      ctx.fillRect(x + 8, 0, 2, Math.max(0, y));
      ctx.fillStyle = "#23282a";
      ctx.fillRect(x + 4, y, 10, 4);
      ctx.fillRect(x, y + 4, 18, 4);
      ctx.fillStyle = on > 0.5 ? "#ffe0a0" : "#4a3a1c";
      ctx.fillRect(x + 4, y + 8, 10, 2);
      drawGlow(ctx, x + 9, y + 12, 70, [255, 180, 70], 0.3 * on);
      continue;
    }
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
