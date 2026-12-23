/*
 * bunker-gate.js — the way into the Hive Bunker, at the end of the Forward Outpost (Dec 22 2026).
 *
 * A human bunker's gate that the hive is infecting: a steel portal set into the cliff, a short tunnel with crossed
 * braces and lime lamps, and a giant gear that is the lock. With the bunker key the gear turns, a small gear beside it
 * drives the toothed door up, and its core changes from red to yellow.
 *
 * A room gets one with  gate: { x, y, door }  in levels.js: x, y = the tile at the top left of the tunnel, door = the id of
 * the locked door gap at its end. The art fits this shape of map (all in tiles from x, y):
 *   tunnel 12 wide, 3 high · the gear's bay: 2 rows higher, columns 4 to 9 · the porch roof: column -1, rows -2 and -1
 * If the map's tunnel moves, move x and y with it. The level editor does not know about the gate: keep it when plugging
 * w2 back in.
 *
 * BunkerGate.place(d)                 called by buildRoom(): the gate's data, and the tiles where no plants grow
 * BunkerGate.draw(c, r, t, cx, cy)    walls, floor, gear and lamps: over the terrain, behind everything that moves
 * BunkerGate.drawDoor(c, r, d, t)     the door itself (called by keys.js, which opens it)
 */
const GATE = {
  turn: 2.4, // how far the big gear turns while the door opens, in radians
  time: 2.2, // seconds the door takes to open (keys.js)
  gear: { x: 232, y: 16, R: 74 }, // the big gear: its middle, in pixels from the tunnel's top left, and its size
  small: { x: 320, y: 60, R: 18 }, // the small gear that drives the door
  door: 338, // where the door's face is
};

const BunkerGate = (() => {
  const L = 32, // how far the porch sticks out of the cliff (one tile)
    TOP = 176, // how far the picture reaches above the tunnel
    W = 416, H = TOP + 96 + 70,
    LAMPS = [[-14, -44], [34, 14], [98, 14], [142, -44], [304, -44]];
  let art = null;

  const inBay = (x, y) => x >= 128 && x < 320 && y >= -64 && y < 0;
  // distance in tiles to the nearest open space, for the same fade into darkness as the rock (terrain.js)
  function deep(x, y) {
    const box = (x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
    return Math.min(box(-L, 0, 384, 96), box(128, -64, 320, 0), x < 0 ? 0 : x + 1) / TILE;
  }
  // The steel cladding: plates with bright upper edges, crossed braces on every other one.
  function cladding(x, y) {
    const p = (x + 32) % 64, q = (y + 256) % 64, u = Math.abs(p - 33), v = Math.abs(q - 33);
    let c = shade3(steelCol(x + 600, y + 300), 0.95);
    if (p < 2 || q < 2) return [10, 12, 13];
    if (p < 4 || q < 4) c = shade3(c, 1.5);
    else if ((((x + 32) >> 6) + ((y + 256) >> 6)) % 2 === 0 && v < 24 && Math.abs(u - v) < 4) c = Math.abs(u - v) < 3 ? shade3(c, 1.6) : [16, 18, 19];
    return c;
  }
  function growth(x, y) {
    // how much hive there is: it spills out from behind the gear and thins out toward the open air
    const G = GATE.gear, d = Math.hypot(x - G.x, y - G.y);
    return vnoise(x + 77, y + 531, 34, 71) * 0.6 + vnoise(x + 7, y + 503, 11, 72) * 0.24 + Math.max(-0.4, 0.42 - Math.abs(d - G.R) / 190) - (x < 60 ? 0.22 : 0);
  }
  const chitin = (x, y) => {
    const b = hexAt(x + 1, y + 1, 5);
    return b.id % 17 === 0 && b.e > 3 ? HC.glow : b.e < 1.5 ? HC.resinD : b.lx + b.ly < -2 ? [44, 54, 38] : [30, 37, 27];
  };

  function build() {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const g = c.getContext("2d"), I = g.createImageData(W, H), D = I.data;
    for (let py = 0; py < H; py += 2)
      for (let px = 0; px < W; px += 2) {
        const x = px - L, y = py - TOP;
        let col = null, lit = 1;
        const room = (y >= 0 && y < 96) || inBay(x, y);
        if (room) {
          // the back wall
          const p = (x + 64) % 64, q = (y + 96) % 48;
          col = x >= 338 ? shade3(hiveWallAt(x, y), 1.5) : shade3(steelCol(x, y), 0.62);
          if (x < 338) {
            if (p < 2 || q < 2) col = [10, 12, 13];
            else if (p < 4 || q < 4) col = shade3(col, 1.5);
          }
          col = shade3(col, y < 0 ? 0.92 + y / 400 : 1.06 - y / 320);
          if ((y >= 0 && y < 6 && !(x >= 128 && x < 320)) || y < -58) col = shade3(col, 0.5); // shadow under the ceiling
          const k = growth(x, y);
          if (k > 0.7) col = k < 0.725 ? HC.resinD : chitin(x, y);
          else if (k > 0.5 && Math.abs(vnoise(x + 40, y + 400, 30, 73) - 0.5) < 0.05) col = [20, 25, 18]; // its veins
        } else if (y >= 96) {
          // the floor: a lip of bright steel, then chevrons pointing the way in, on a slab that ends in broken edges
          const f = y - 96, under = 40 + vnoise(x + 900, 5, 13, 74) * 14 + vnoise(x + 900, 9, 4, 75) * 6;
          if (f > under || (x < 0 && x < -L + (f > 30 ? f - 30 : 0))) continue;
          const v = (((x + 40 + Math.abs(f - 17) * 1.2) % 48) + 48) % 48;
          col = f < 2 ? [126, 136, 136] : f < 4 ? [70, 78, 80] : f > 30 ? shade3(concreteCol(x, y + 2, 64, 200), 0.62) : shade3([58, 64, 68], 0.8 + vnoise(x + 90, y, 20, 3) * 0.3);
          if (f > 3 && f < 31 && ((x + L) % 96 < 2 || f > 28)) col = [14, 16, 17];
          else if (f > 4 && f < 28 && v < 14 && vnoise(x + 300, y, 7, 6) > 0.2) col = [120, 126, 114];
          if (f > under - 4) col = [18, 17, 15];
          const k = growth(x, y);
          if (k > 0.74) col = f < 2 ? HC.resinHi : chitin(x, y);
        } else {
          // the front, set into the cliff. The porch (x < 0) ends in a clean roof edge: nothing of it hangs in the open
          // air. Further in, the cliff's soil lies on top of it in a ragged line that climbs away from the edge.
          if (x < 0) {
            if (y < -64) continue;
          } else {
            const roof = -64 - Math.min(66, Math.max(0, x - 6) * 1.1) - (vnoise(x + 700, 3, 17, 76) - 0.5) * 20 * Math.min(1, x / 24) - (vnoise(x + 700, 8, 5, 77) - 0.5) * 8 * Math.min(1, x / 24);
            if (y < roof) continue;
            if (y < roof + 4) col = [30, 25, 20]; // soil pressed against the steel
            else if (y < roof + 8) lit = 0.6;
          }
          if (!col) {
            col = cladding(x, y);
            if (x < 0 && y < -56) col = y < -62 ? [150, 160, 160] : y < -58 ? [84, 93, 95] : [14, 16, 17]; // the roof slab he can stand on
            else if (y >= -8 && !(x >= 128 && x < 320)) col = y < -6 ? [104, 114, 117] : y < -2 ? ((x + y) >> 3) & 1 ? [150, 116, 30] : [22, 22, 20] : [11, 13, 14]; // hazard lintel
            else if (x < -L + 4) col = [140, 150, 152]; // the porch's outer edge catches the light
            else if (x < -L + 6) col = [14, 16, 17];
            else if (x >= 120 && x < 328 && y >= -72) col = y < -66 || x < 122 || x >= 326 ? [104, 114, 117] : [22, 25, 26]; // the bay's frame
            const k = growth(x, y);
            if (k > 0.76 && x > 40) col = k < 0.78 ? HC.resinD : chitin(x, y);
          }
        }
        // into the dark, like the rock around it
        const dk = Math.pow(clamp((deep(x, y) - 1.1) / 2.6, 0, 1), 1.2);
        if (!room && dk > 0) lit *= 1 - Math.min(1, Math.floor(dk * 8 + BAYER[((py >> 1) & 3) * 4 + ((px >> 1) & 3)] / 16) / 8);
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            const o = ((py + a) * W + px + b) * 4;
            D[o] = col[0] * lit;
            D[o + 1] = col[1] * lit;
            D[o + 2] = col[2] * lit;
            D[o + 3] = 255;
          }
      }
    g.putImageData(I, 0, 0);
    g.translate(L, TOP);
    const b = (x, y, w, h, q) => ((g.fillStyle = q), g.fillRect(x, y, w, h));
    const bar = (x, y, X, Y, w, q) => {
      const a = Math.atan2(Y - y, X - x), u = (-Math.sin(a) * w) / 2, v = (Math.cos(a) * w) / 2;
      g.fillStyle = q;
      pixelPoly(g, [[x + u, y + v], [X + u, Y + v], [X - u, Y - v], [x - u, y - v]]);
    };
    for (const x of [2, 66]) {
      // crossed braces
      for (const [w, q] of [[12, "#0a0c0d"], [8, "#555f62"]]) bar(x + 8, 8, x + 54, 88, w, q), bar(x + 54, 8, x + 8, 88, w, q);
      for (const [p, q] of [[8, 8], [52, 8], [8, 86], [52, 86], [30, 46]]) b(x + p - 2, q, 4, 4, "#0c0e0f"), b(x + p - 2, q, 2, 2, "#9aa4a6");
    }
    for (const x of [-30, 0, 64, 128]) {
      // posts
      const y = x === 128 ? -58 : 0;
      b(x - 2, y, 14, 96 - y, "#090b0c");
      b(x, y, 10, 96 - y, "#454e51");
      b(x, y, 2, 96 - y, "#87949a");
      for (let q = y + 8; q < 92; q += 12) b(x + 4, q, 2, 4, "#14181a");
    }
    // the ring the gear sits in
    const G = GATE.gear;
    for (const [R, q] of [[78, "#07090a"], [76, "#4c5659"], [70, "#0a0c0d"]]) {
      g.fillStyle = q;
      for (let y = -R; y < R; y += 2) {
        const w = ev(Math.sqrt(Math.max(0, R * R - (y + 1) * (y + 1)))), top = G.y + y;
        if (top >= -62 && top < 94) g.fillRect(G.x - w, top, w * 2, 2);
      }
    }
    // old blood on the floor
    for (const [x, y, w] of [[176, 96, 22], [184, 98, 14], [186, 100, 6], [206, 96, 6], [158, 96, 4]]) b(x, y, w, 2, y > 96 ? "#4a0f0c" : "#7a1c14");
    // growth hanging from the bay's ceiling and the lintel
    for (let i = 0; i < 26; i++) {
      const x = 60 + i * 11 + (hsh(i * 91) % 6), y = x >= 128 && x < 320 ? -58 : x < 334 ? 0 : 999, l = 6 + (hsh(i * 37) % 9) * 2;
      if (y > 99 || hsh(i * 13) % 5 < 2) continue;
      b(ev(x), y, 4, l, "#0b0e0a");
      b(ev(x), y, 2, l, "#26301f");
      if (i % 3 === 0) b(ev(x), y + l - 2, 4, 4, "#78ff6e");
    }
    for (const [x, y] of LAMPS) {
      b(x - 6, y - 2, 14, 20, "#0a0c0a");
      b(x - 4, y, 10, 16, "#98d820");
      b(x - 2, y + 2, 6, 10, "#f0ffb0");
    }
    return c;
  }
  const hiveWallAt = (x, y) => {
    const h = hexAt(x + 400, y + 400, 15);
    return h.e < 2 ? HC.wallSeam : h.e < 4 && h.lx + h.ly < 0 ? HC.wallRim : HC.wall[h.id & 1];
  };

  // The gears are painted again only when they have turned.
  const wheels = {};
  function wheel(name, R, a) {
    const w = wheels[name] || (wheels[name] = { a: NaN });
    if (w.a !== a) {
      if (!w.c) (w.c = document.createElement("canvas")), (w.c.width = w.c.height = ev(R * 2 + 8));
      const g = w.c.getContext("2d"), m = w.c.width / 2;
      g.clearRect(0, 0, w.c.width, w.c.height);
      bunkerGear(g, m, m, R, a);
      w.a = a;
    }
    return w.c;
  }

  function place(d) {
    if (!d.gate) return null;
    const q = d.gate;
    return { ...q, bare: (i, j) => i >= q.x - 1 && i < q.x + 12 && j >= q.y - 3 && j <= q.y + 3 };
  }
  const ease = (k) => k * k * (3 - 2 * k);
  function draw(c, r, t, cx, cy) {
    if (!r.gate) return;
    const X = r.gate.x * TILE, Y = r.gate.y * TILE;
    if (!art) art = build();
    if (X - L > cx + VW || X + W < cx || Y - TOP > cy + VH || Y + H < cy) return;
    const d = r.doors.find((q) => q.id === r.gate.door), k = d ? d.openT : 0, a = 0.12 + ease(k) * GATE.turn, G = GATE.gear, S = GATE.small;
    c.save();
    c.translate(X, Y);
    c.drawImage(art, -L, -TOP);
    const big = wheel("big", G.R, a);
    c.drawImage(big, G.x - big.width / 2, G.y - big.height / 2);
    // the core: a honeycomb cell, red while the gate is shut
    const open = k > 0, on = open ? [255, 206, 40] : [255, 50, 30], beat = open ? 1 : 0.8 + 0.2 * Math.sin(t * 3);
    const cell = (s, q) => ((c.fillStyle = q), pixelPoly(c, [[G.x - 12 * s, G.y - 6 * s], [G.x, G.y - 13 * s], [G.x + 12 * s, G.y - 6 * s], [G.x + 12 * s, G.y + 6 * s], [G.x, G.y + 13 * s], [G.x - 12 * s, G.y + 6 * s]]));
    cell(1.15, "#0a0c0d");
    cell(1, open ? "#f0b419" : "#e0301f");
    cell(0.5, open ? "#fff6c0" : "#ffb09a");
    drawGlow(c, G.x, G.y, 64, on, 0.5 * beat);
    const sm = wheel("small", S.R, -a * (G.R / S.R) + 0.3);
    c.drawImage(sm, S.x - sm.width / 2, S.y - sm.height / 2);
    LAMPS.forEach(([x, y], i) => drawGlow(c, x + 1, y + 8, 70, [150, 230, 30], i === 2 && Math.sin(t * 13) + Math.sin(t * 3.7) < -0.9 ? 0.15 : 0.62));
    c.restore();
  }
  function drawDoor(c, r, d, t) {
    const x = r.gate.x * TILE + GATE.door, y = d.y * TILE, w = 384 - GATE.door, k = ease(d.openT), up = ev(k * 90);
    const b = (X, Y, w2, h2, q) => ((c.fillStyle = q), c.fillRect(x + X, y + Y, w2, h2));
    c.save();
    c.beginPath();
    c.rect(x - 12, y, w + 12, 96);
    c.clip();
    b(0, -up, w, 96, "#0a0c0d");
    b(2, -up, w - 2, 94, "#2a3033");
    b(2, -up, 4, 94, "#7a868a");
    for (let q = -96; q < 96; q += 12) b(-6, q + 2 - up, 10, 8, "#0a0c0d"), b(-5, q + 3 - up, 8, 5, "#59646a"), b(-5, q + 3 - up, 8, 2, "#93a0a5"); // the rack the small gear drives
    for (let q = 10; q < 80; q += 22) b(14, q - up, 26, 4, "#0c0e0f"), b(14, q + 4 - up, 26, 2, "#4a5458");
    for (let q = 0; q < 6; q++) b(8 + q * 8, 84 - up, 5, 6, "#c79a24");
    c.restore();
    b(-8, -6, w + 8, 8, "#0a0c0d");
    b(-6, -4, w + 6, 4, "#59646a");
    b(-6, -4, w + 6, 2, "#93a0a5");
    b(2, 0, 8, 2, d.openT > 0 ? "#ffd23c" : "#ff3b2e");
    if (d.openT > 0.05) drawGlow(c, x + 30, y + 60, 70, [70, 255, 90], 0.5 * k); // the hive's light comes out from under it
  }
  return { place, draw, drawDoor };
})();
