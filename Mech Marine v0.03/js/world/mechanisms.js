/*
 * mechanisms.js — the moving and breakable parts of a level ("Mech"):
 *   moving platforms (ferries that glide sideways, elevators that go up and down),
 *   breakable walls, hidden areas behind them, and pickups (power cells, the wall-grip upgrade,
 *   the checkpoint).
 *
 * Mech.parse(rows) reads a room's map and finds all of these.
 * Mech.update / carry / land move the platforms and let the marine ride them.
 * Mech.draw... functions draw them.
 * The level editor uses an identical copy of this file, so the editor's play test behaves the same.
 */

// Map characters (in addition to # . c F S D T):
//   =  moving platform (2-4 tiles wide, one row). With no track beside it, it's a fixed one-way ledge.
//   _  the same platform with the back wall (cave / hive wall) behind it, for platforms inside caves and the bunker
//   ~  a tree branch: a fixed one-way ledge drawn as a wooden limb with leaves (used with K, the giant tree trunk)
//   +  CARGO LIFT track beside a platform: like an elevator, but sideways. It waits at its end until you step on,
//      then carries you to the other end; stand near the far end to call it back. 8+ tiles wide = a big cargo pad.
//   Q  cargo crate: a block of Q tiles sitting on a moving platform rides along with it (you can stand on top)
//   X  bottomless pit (handled by the room builder): fall in and you're defeated
//   o  LOOP ELEVATOR rail: draw a closed rectangle of o tiles. Cars ride UP the left side, across the top,
//      DOWN the right side and back across the bottom, round and round without stopping (a paternoster).
//   -  horizontal track beside a platform: a FERRY that glides back and forth along it, pausing at each end
//   |  vertical track above/below a platform: an ELEVATOR that waits until you step on (or call it from the other end)
//   B  breakable wall with cracks (a hint)      b  breakable wall with no hint      (claw it, or ground slam on or beside it, to smash the whole connected wall)
//   H  hidden open space    h  hidden cave space  (drawn as solid rock until a breakable wall touching it is smashed)
//   P  power cell (collectible)    U  wall-grip upgrade (unlocks wall jumping on every wall)    E  checkpoint (step on it to save your progress; you come back here after a defeat)
//   W  grip wall: solid rock overgrown with vines that anyone can wall-slide and wall-jump on, upgrade or not (handled by the room builder)
const Mech = (() => {
  const T = 32,
    FERRY = 80,
    LIFT = 110,
    LOOP = 170, // loop elevator speed (px/s)
    PAD = 100, // cargo lift speed (px/s)
    LOOP_CAR = 4, // loop elevator car width (tiles)
    LOOP_GAP = 10, // about this many tiles between cars
    WAIT = 0.6,
    PLH = 14;
  // Where a loop-elevator car is when it is s pixels along its loop (measured from the bottom of the left rail):
  // up the left rail, right along the top, down the right rail, left along the bottom.
  function loopPos(pl, s) {
    const L = pl.loop;
    s = ((s % L.per) + L.per) % L.per;
    pl.s = s;
    if (s < L.up) {
      pl.x = L.lx;
      pl.y = L.by - s;
    } else if ((s -= L.up) < L.across) {
      pl.x = L.lx + s;
      pl.y = L.ty;
    } else if ((s -= L.across) < L.up) {
      pl.x = L.rx;
      pl.y = L.ty + s;
    } else {
      s -= L.up;
      pl.x = L.rx - s;
      pl.y = L.by;
    }
  }
  function parse(rows) {
    const H = rows.length,
      W = Math.max(...rows.map((r) => r.length)),
      ch = (x, y) => (y < 0 || y >= H || x < 0 || x >= W ? "#" : rows[y][x] || ".");
    const plats = [],
      pickups = [],
      seen = new Set(),
      isPl = (c) => c === "=" || c === "_" || c === "~";
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const c = ch(x, y);
        if (isPl(c) && !seen.has(x + "," + y)) {
          let x1 = x,
            branch = c === "~";
          while (isPl(ch(x1 + 1, y))) {
            x1++;
            if (ch(x1, y) === "~") branch = true;
          }
          for (let i = x; i <= x1; i++) seen.add(i + "," + y);
          const w = x1 - x + 1,
            col = (k) => {
              for (let i = x; i <= x1; i++) if (ch(i, k) === "|") return true;
              return false;
            };
          let a = x,
            b = x1,
            top = y,
            bot = y;
          while (ch(a - 1, y) === "-") a--;
          while (ch(b + 1, y) === "-") b++;
          while (col(top - 1)) top--;
          while (col(bot + 1)) bot++;
          const pl = {
            x: x * T,
            y: y * T,
            w: w * T,
            h: PLH,
            sx: x * T,
            sy: y * T,
            axis: null,
            min: 0,
            max: 0,
            dx: 0,
            dy: 0,
            wait: 0,
            style: branch ? "branch" : "metal",
          };
          if (branch) {
            // which end grows out of the trunk (K)? that end is drawn thick, the other end tapers to leaves
            const trunk = (i) => ch(i, y - 1) === "K" || ch(i, y + 1) === "K" || ch(i, y) === "K";
            let l = 0,
              r = 0;
            for (let i = x; i <= x1; i++) if (trunk(i)) i - x < (x1 - x) / 2 ? l++ : r++;
            pl.root = r > l ? 1 : -1;
          }
          let la = x,
            lb = x1;
          while (ch(la - 1, y) === "+") la--;
          while (ch(lb + 1, y) === "+") lb++;
          if (a < x || b > x1) {
            pl.axis = "h";
            pl.min = a * T;
            pl.max = (b - w + 1) * T;
          } else if (la < x || lb > x1) {
            pl.axis = "hl"; // cargo lift: rides sideways when you step on
            pl.min = la * T;
            pl.max = (lb - w + 1) * T;
            if (w >= 8) {
              pl.style = "pad";
              pl.noDrop = true; // Down never drops you through a cargo pad (it often hangs over a pit)
            }
          } else if (top < y || bot > y) {
            pl.axis = "v";
            pl.min = top * T;
            pl.max = bot * T;
          }
          plats.push(pl);
        } else if (c === "P" || c === "U" || c === "E") pickups.push({ kind: c, x, y });
      }
    // loop elevators: each closed rectangle of o tiles gets a ring of cars spaced evenly around it
    const loopSeen = new Set();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (ch(x, y) === "o" && !loopSeen.has(x + "," + y)) {
          let x0 = x,
            y0 = y,
            x1 = x,
            y1 = y;
          const st = [[x, y]];
          loopSeen.add(x + "," + y);
          while (st.length) {
            const [i, j] = st.pop();
            x0 = Math.min(x0, i);
            x1 = Math.max(x1, i);
            y0 = Math.min(y0, j);
            y1 = Math.max(y1, j);
            for (const [a, b] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ])
              if (ch(i + a, j + b) === "o" && !loopSeen.has(i + a + "," + (j + b))) {
                loopSeen.add(i + a + "," + (j + b));
                st.push([i + a, j + b]);
              }
          }
          if (x1 - x0 < 2 || y1 - y0 < 2) continue; // too small to be a loop
          const cw = LOOP_CAR * T,
            lx = x0 * T + T / 2 - cw / 2, // car's left edge on the left rail
            rx = x1 * T + T / 2 - cw / 2, // ... and on the right rail
            ty = y0 * T,
            by = y1 * T,
            up = by - ty,
            across = rx - lx,
            per = 2 * (up + across),
            n = Math.max(2, Math.round(per / (LOOP_GAP * T))),
            loop = { lx, rx, ty, by, up, across, per, x0, x1, y0, y1 };
          for (let k = 0; k < n; k++) {
            const pl = {
              x: 0,
              y: 0,
              w: cw,
              h: PLH,
              axis: "loop",
              loop,
              s0: (k * per) / n,
              s: 0,
              dx: 0,
              dy: 0,
              wait: 0,
              style: "metal",
              lead: k === 0,
            };
            loopPos(pl, pl.s0);
            pl.sx = pl.x;
            pl.sy = pl.y;
            plats.push(pl);
          }
        }
    // cargo crates: each block of Q tiles rides on the moving platform it sits on
    const qSeen = new Set();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (ch(x, y) === "Q" && !qSeen.has(x + "," + y)) {
          let x1 = x,
            y1 = y;
          while (ch(x1 + 1, y) === "Q") x1++;
          while ([...Array(x1 - x + 1)].every((_, k) => ch(x + k, y1 + 1) === "Q")) y1++;
          for (let j = y; j <= y1; j++) for (let i = x; i <= x1; i++) qSeen.add(i + "," + j);
          const host = plats.find(
            (q) => q.sy === (y1 + 1) * T && q.sx <= x * T && q.sx + q.w >= (x1 + 1) * T && q.axis !== "loop"
          );
          const cr = {
            x: x * T,
            y: y * T,
            w: (x1 - x + 1) * T,
            h: PLH,
            vh: (y1 - y + 1) * T, // how tall it looks (only the top is solid, like any platform)
            sx: x * T,
            sy: y * T,
            axis: host ? "child" : null,
            parent: host || null,
            ox: host ? x * T - host.sx : 0,
            oy: host ? y * T - host.sy : 0,
            dx: 0,
            dy: 0,
            wait: 0,
            style: "crate",
            seed: x * 31 + y * 7,
            noDrop: !!(host && host.noDrop), // nor through crates riding on one
          };
          plats.push(cr);
        }
    // breakable walls: 4-connected clusters of B/b; hidden areas: 4-connected clusters of H/h, each linked to the walls it touches
    const walls = [],
      wallAt = new Map(),
      secrets = [],
      key = (x, y) => x + "," + y,
      N4 = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
    const flood = (x, y, ok) => {
      const out = [],
        st = [[x, y]],
        vis = new Set([key(x, y)]);
      while (st.length) {
        const [i, j] = st.pop();
        out.push([i, j]);
        for (const [a, b] of N4) {
          const k = key(i + a, j + b);
          if (!vis.has(k) && ok(ch(i + a, j + b))) {
            vis.add(k);
            st.push([i + a, j + b]);
          }
        }
      }
      return out;
    };
    const isW = (c) => c === "B" || c === "b",
      isH = (c) => c === "H" || c === "h";
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (isW(ch(x, y)) && !wallAt.has(key(x, y))) {
          const cells = flood(x, y, isW),
            i = walls.length;
          walls.push({ cells, hint: cells.some(([i2, j2]) => ch(i2, j2) === "B"), broken: false });
          for (const [i2, j2] of cells) wallAt.set(key(i2, j2), i);
        }
    const hs = new Set();
    const inH = (c) => isH(c) || c === "P" || c === "U" || c === "E"; // a pickup tucked inside a hidden area belongs to it
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (isH(ch(x, y)) && !hs.has(key(x, y))) {
          const cells = flood(x, y, inH),
            ws = new Set();
          let x0 = 1e9,
            y0 = 1e9,
            x1 = -1,
            y1 = -1;
          for (const [i, j] of cells) {
            hs.add(key(i, j));
            x0 = Math.min(x0, i);
            y0 = Math.min(y0, j);
            x1 = Math.max(x1, i);
            y1 = Math.max(y1, j);
            for (const [a, b] of N4) {
              const w = wallAt.get(key(i + a, j + b));
              if (w !== undefined) ws.add(w);
            }
          }
          secrets.push({
            cells,
            walls: ws,
            x0,
            y0,
            x1,
            y1,
            open: false,
            fade: 1,
            cave: cells.some(([i, j]) => ch(i, j) === "h"),
          });
        }
    for (const k of pickups)
      k.secret = secrets.findIndex((s) => s.cells.some(([i, j]) => i === k.x && j === k.y)); // -1 = out in the open
    return { plats, pickups, walls, wallAt, secrets };
  }

  function reset(plats) {
    for (const pl of plats) {
      pl.x = pl.sx;
      pl.y = pl.sy;
      pl.wait = 0;
      pl.dx = pl.dy = 0;
      pl.moving = false;
      pl.callT = 0;
      pl.armed = true;
      if (pl.axis === "loop") loopPos(pl, pl.s0);
      if (pl.axis === "hl") pl.at = pl.x <= pl.min ? "min" : "max";
      if (pl.axis === "child") {
        pl.x = pl.parent.x + pl.ox;
        pl.y = pl.parent.y + pl.oy;
      }
      if (pl.axis === "h") pl.dir = pl.x >= pl.max ? -1 : 1;
      else if (pl.axis === "v") pl.at = pl.y <= pl.min ? "min" : pl.y >= pl.max ? "max" : "min";
    }
  }
  const CALL_ABOVE = 40, // how far above an elevator's empty end you can stand and still call it (pixels)
    CALL_BELOW = 6 * 32; // and how far below it (6 tiles)
  // ferries glide back and forth; elevators move only when ridden, or when called by standing at the end they aren't at
  function update(plats, dt, p) {
    for (const pl of plats) {
      pl.dx = pl.dy = 0;
      if (!pl.axis || pl.locked) continue; // (locked: a boss arena's way out, until the boss is dead)
      if (pl.axis === "child") {
        // a crate riding on a platform (its platform has already moved this step)
        pl.dx = pl.parent.dx;
        pl.dy = pl.parent.dy;
        pl.x = pl.parent.x + pl.ox;
        pl.y = pl.parent.y + pl.oy;
        continue;
      }
      if (pl.axis === "hl") {
        // cargo lift: waits until ridden (on its deck or on a crate), then glides to its other end
        const riding = p && (p.plat === pl || (p.plat && p.plat.parent === pl));
        if (pl.moving) {
          const tg = pl.target === "min" ? pl.min : pl.max,
            sg = Math.sign(tg - pl.x);
          let n = pl.x + sg * PAD * dt;
          if ((tg - n) * sg <= 0) {
            n = tg;
            pl.moving = false;
            pl.at = pl.target;
            pl.wait = 0.4;
            pl.armed = !riding; // step off before it will take you back
          }
          pl.dx = n - pl.x;
          pl.x = n;
          continue;
        }
        if (p && !riding) pl.armed = true;
        if (pl.wait > 0) {
          pl.wait -= dt;
          continue;
        }
        const other = pl.at === "min" ? "max" : "min";
        if (riding) {
          pl.rideT = (pl.rideT || 0) + dt;
          if (pl.armed && pl.rideT > 0.6) {
            pl.moving = true;
            pl.target = other;
            pl.rideT = 0;
          }
          continue;
        }
        pl.rideT = 0;
        const ex = other === "min" ? pl.min : pl.max; // call it from where it would stop
        if (
          p &&
          p.grounded &&
          !p.plat &&
          Math.abs(p.y + p.h - pl.y) < 40 &&
          p.x + p.w > ex - 200 &&
          p.x < ex + pl.w + 200
        ) {
          pl.callT = (pl.callT || 0) + dt;
          if (pl.callT > 0.35) {
            pl.moving = true;
            pl.target = other;
            pl.callT = 0;
          }
        } else pl.callT = 0;
        continue;
      }
      if (pl.axis === "loop") {
        // loop elevator cars never stop
        const ox = pl.x,
          oy = pl.y;
        loopPos(pl, pl.s + LOOP * dt);
        pl.dx = pl.x - ox;
        pl.dy = pl.y - oy;
        continue;
      }
      if (pl.axis === "h") {
        if (pl.wait > 0) {
          pl.wait -= dt;
          continue;
        }
        let n = pl.x + FERRY * dt * pl.dir;
        if (n >= pl.max) {
          n = pl.max;
          pl.dir = -1;
          pl.wait = WAIT;
        } else if (n <= pl.min) {
          n = pl.min;
          pl.dir = 1;
          pl.wait = WAIT;
        }
        pl.dx = n - pl.x;
        pl.x = n;
        continue;
      }
      if (pl.moving) {
        const tg = pl.target === "min" ? pl.min : pl.max,
          s = Math.sign(tg - pl.y);
        let n = pl.y + s * (pl.speed || LIFT) * dt;
        if ((tg - n) * s <= 0) {
          n = tg;
          pl.moving = false;
          pl.at = pl.target;
          pl.wait = 0.4;
          pl.armed = !(p && p.plat === pl);
        }
        pl.dy = n - pl.y;
        pl.y = n;
        continue;
      }
      if (p && p.plat !== pl) pl.armed = true; // a rider has to step off before it will carry them back
      if (pl.wait > 0) {
        pl.wait -= dt;
        continue;
      }
      const other = pl.at === "min" ? "max" : "min";
      if (p && p.plat === pl) {
        pl.rideT = (pl.rideT || 0) + dt;
        if (pl.armed && pl.rideT > (pl.delay || 0.2)) {
          pl.moving = true;
          pl.target = other;
          pl.rideT = 0;
        }
        continue;
      } // a short beat so you can step fully on
      pl.rideT = 0;
      const ey = other === "min" ? pl.min : pl.max,
        feet = p ? p.y + p.h : 0;
      // Call it by coming near the end it is NOT at: standing (on the ground or on another platform) beside that end,
      // or up to CALL_BELOW pixels under it, and nearer to that end than to the elevator. So a rider who falls off at
      // the top can always fetch it back from the ground under the bottom end (Fire Gorge soft lock, Dec 20 2026).
      if (
        p &&
        p.grounded &&
        p.plat !== pl &&
        feet > ey - CALL_ABOVE &&
        feet < ey + CALL_BELOW &&
        Math.abs(feet - ey) < Math.abs(feet - pl.y) &&
        p.x + p.w > pl.x - 200 &&
        p.x < pl.x + pl.w + 200
      ) {
        pl.callT = (pl.callT || 0) + dt;
        if (pl.callT > 0.35) {
          pl.moving = true;
          pl.target = other;
          pl.callT = 0;
        }
      } else pl.callT = 0;
    }
  }
  // before the player moves: ride along with the platform stood on last frame
  function carry(p, plats, move) {
    const pl = p.plat;
    p.carried = null;
    if (!pl) return;
    if (p.x + p.w <= pl.x || p.x >= pl.x + pl.w) {
      p.plat = null;
      return;
    }
    if (pl.dx) move(pl.dx, 0);
    if (pl.dy) move(0, pl.dy);
    p.carried = pl;
  }
  // after the player's vertical move: land on a platform top they came down onto (one-way: you can jump up through them)
  function land(p, plats, prevBottom) {
    p.plat = null;
    if (p.vy < 0) return;
    for (const pl of plats) {
      if (pl.locked) continue;
      if (p.dropT > 0 && pl === p.dropPl) continue; // dropping down through this one
      const top = pl.y;
      if (
        prevBottom <= (pl === p.carried ? top : top - pl.dy) + 1 &&
        p.y + p.h >= top &&
        p.x + p.w > pl.x + 3 &&
        p.x < pl.x + pl.w - 3
      ) {
        p.y = top - p.h;
        p.vy = 0;
        p.grounded = true;
        p.plat = pl;
        return;
      }
    }
  }
  // indices of unbroken walls overlapping a world-space hit box
  function wallsHit(hb, M) {
    const s = new Set();
    for (let j = Math.floor(hb.y / T); j <= Math.floor((hb.y + hb.h) / T); j++)
      for (let i = Math.floor(hb.x / T); i <= Math.floor((hb.x + hb.w) / T); i++) {
        const w = M.wallAt.get(i + "," + j);
        if (w !== undefined && !M.walls[w].broken) s.add(w);
      }
    return [...s];
  }

  // Ground slam: the unbroken walls it smashes. solid(x, y) says whether a tile stops him.
  //   drop > 0   still diving: whatever is under his feet within the next "drop" pixels (he crashes right through it)
  //   drop = 0   the moment he hits the ground: the shockwave runs SHOCK tiles each way along the floor, and breaks
  //              cracked floor it crosses and the first breakable wall it meets. Solid rock stops it.
  const SHOCK = 3;
  function slamHits(p, M, solid, drop) {
    const s = new Set(),
      hit = (i, j) => {
        const w = M.wallAt.get(i + "," + j);
        if (w === undefined || M.walls[w].broken) return false;
        s.add(w);
        return true;
      },
      l = Math.floor(p.x / T),
      r = Math.floor((p.x + p.w - 0.001) / T),
      feet = p.y + p.h;
    if (drop) {
      for (let j = Math.floor(feet / T); j <= Math.floor((feet + drop) / T); j++)
        for (let i = l; i <= r; i++) hit(i, j);
      return [...s];
    }
    const row = Math.floor((feet - 1) / T); // the row his feet are in; the floor is the one below
    for (const d of [-1, 1])
      for (let k = 1; k <= SHOCK; k++) {
        const i = (d < 0 ? l : r) + d * k;
        if (hit(i, row) || hit(i, row - 1) || solid(i, row)) break;
        if (!p.plat) hit(i, row + 1);
      }
    return [...s];
  }

  // ---- drawing (world space, 2px pixel grid) ----
  const ev = (v) => Math.round(v / 2) * 2;
  // the loop elevator's rails: a steel channel all the way round, with chain links that run the way the cars go
  function drawLoop(c, pl) {
    const L = pl.loop,
      half = pl.w / 2,
      xl = ev(L.lx + half),
      xr = ev(L.rx + half),
      yt = ev(L.ty + PLH / 2),
      yb = ev(L.by + PLH / 2);
    c.fillStyle = "rgba(8,10,12,.6)";
    c.fillRect(xl - 8, yt - 8, 16, yb - yt + 16);
    c.fillRect(xr - 8, yt - 8, 16, yb - yt + 16);
    c.fillRect(xl - 8, yt - 8, xr - xl + 16, 16);
    c.fillRect(xl - 8, yb - 8, xr - xl + 16, 16);
    c.fillStyle = "rgba(170,190,200,.7)"; // rail edges
    for (const x of [xl, xr]) {
      c.fillRect(x - 8, yt - 8, 2, yb - yt + 16);
      c.fillRect(x + 6, yt + 8, 2, yb - yt - 16);
    }
    c.fillRect(xl - 8, yt - 8, xr - xl + 16, 2);
    c.fillRect(xl + 8, yt + 6, xr - xl - 16, 2);
    c.fillRect(xl + 8, yb - 8, xr - xl - 16, 2);
    c.fillRect(xl - 8, yb + 6, xr - xl + 16, 2);
    const tmp = { loop: L },
      lead = pl.s; // chain links, moving with the cars
    c.fillStyle = pl.theme === "hive" ? "rgba(93,255,122,.55)" : "rgba(240,196,58,.55)";
    for (let d = lead % 24; d < L.per; d += 24) {
      loopPos(tmp, d);
      c.fillRect(ev(tmp.x + half) - 2, ev(tmp.y + PLH / 2) - 2, 4, 4);
    }
    // arrows: up on the left, down on the right
    c.fillStyle = "rgba(125,255,143,.7)";
    for (let y = yt + 96; y < yb - 64; y += 256) {
      c.fillRect(xl - 2, y, 4, 2);
      c.fillRect(xl - 4, y + 2, 8, 2);
      c.fillRect(xr - 4, y, 8, 2);
      c.fillRect(xr - 2, y + 2, 4, 2);
    }
  }
  // cargo lift: a mag-rail under the whole run, glowing where the pad is
  function drawRail(c, pl) {
    const y = ev(pl.y + 52),
      a = ev(pl.min),
      b = ev(pl.max + pl.w);
    c.fillStyle = "#0c0d0f";
    c.fillRect(a, y - 2, b - a, 12);
    c.fillStyle = "#3a3e43";
    c.fillRect(a, y, b - a, 4);
    c.fillStyle = "#5d6265";
    c.fillRect(a, y, b - a, 2);
    c.fillStyle = "#24272b";
    for (let x = a; x < b; x += 64) c.fillRect(x, y + 4, 4, 6); // rail ties
    c.fillStyle = pl.theme === "hive" ? "rgba(93,255,122,.6)" : "rgba(255,179,71,.5)";
    c.fillRect(ev(pl.x) + 8, y + 4, pl.w - 16, 2); // field glow under the pad
    c.fillStyle = "rgba(150,170,180,.7)";
    c.fillRect(a - 4, y - 8, 4, 20);
    c.fillRect(b, y - 8, 4, 20);
  }
  function drawTrack(c, pl) {
    if (pl.axis === "hl") return drawRail(c, pl);
    if (pl.axis === "loop") {
      if (pl.lead) drawLoop(c, pl); // drawn once per loop
      return;
    }
    if (!pl.axis) return;
    c.fillStyle = "rgba(150,210,200,.32)";
    if (pl.axis === "h") {
      const y = ev(pl.y + pl.h / 2) - 1,
        a = pl.min,
        b = pl.max + pl.w;
      for (let x = a; x < b; x += 10) c.fillRect(ev(x), y, 6, 2);
      c.fillStyle = "rgba(150,210,200,.55)";
      c.fillRect(ev(a) - 2, y - 6, 4, 14);
      c.fillRect(ev(b) - 2, y - 6, 4, 14);
    } else {
      for (const x of [pl.x + 6, pl.x + pl.w - 8]) {
        for (let y = pl.min; y < pl.max + pl.h; y += 10) c.fillRect(ev(x), ev(y), 2, 6);
      }
      c.fillStyle = "rgba(150,210,200,.55)";
      c.fillRect(ev(pl.x) + 2, ev(pl.min) - 2, pl.w - 4, 2);
      c.fillRect(ev(pl.x) + 2, ev(pl.max + pl.h), pl.w - 4, 2);
    }
  }
  // a tree branch: a bark-covered limb with leaves, thicker where it meets the trunk
  function drawBranch(c, pl, t) {
    const x = ev(pl.x),
      y = ev(pl.y),
      w = pl.w,
      seed = pl.sx * 7 + pl.sy * 13,
      root = pl.root || -1;
    // thickness along the limb: 24 px at the trunk, 12 px at the tip (the walkable top stays flat)
    for (let k = 0; k < w; k += 2) {
      const u = root < 0 ? k / w : 1 - k / w, // 0 at the trunk, 1 at the tip
        th = ev(24 - 12 * u),
        gx = x + k,
        h = hsh(seed + (k >> 1) * 977) & 15;
      c.fillStyle = "#1a0f07";
      c.fillRect(gx, y - 2, 2, th + 4); // outline
      c.fillStyle = "#7a5230";
      c.fillRect(gx, y, 2, 4); // lit top
      c.fillStyle = h < 4 ? "#4a2e16" : "#5a3a1e";
      c.fillRect(gx, y + 4, 2, th - 8); // bark
      if (h === 7) {
        c.fillStyle = "#6a4626";
        c.fillRect(gx, y + 6 + (h & 3) * 2, 2, 2); // grain
      }
      c.fillStyle = "#3a2412";
      c.fillRect(gx, y + th - 4, 2, 4); // shaded underside
    }
    c.fillStyle = "#1a0f07";
    c.fillRect(root < 0 ? x + w : x - 2, y - 2, 2, 16); // end cap of the tip
    // leaves: a big clump around the tip, swaying a little, and sprigs hanging under the limb
    const sway = (k) => Math.round(Math.sin(t * 1.6 + seed + k) * 1) * 2,
      tip = root < 0 ? x + w : x;
    for (let k = 0; k < 26; k++) {
      const h = hsh(seed + k * 131),
        lx = tip + root * -1 * ((h % 44) - 12) - 8,
        ly = y - 22 + ((h >> 5) % 40) + sway(k);
      c.fillStyle = ["#245a2a", "#2e7a34", "#3e8f3a", "#4c9e44"][(h >> 9) & 3];
      c.fillRect(ev(lx), ev(ly), 14, 10);
      c.fillStyle = "#6cc05a";
      c.fillRect(ev(lx) + 2, ev(ly), 8, 2);
    }
    for (let k = 14; k < w - 14; k += 18) {
      const hh = (seed + k * 3) % 5;
      if (hh > 2) continue;
      c.fillStyle = "#2e7a34";
      c.fillRect(x + k, y + 14, 4, 8 + hh * 4 + sway(k));
      c.fillStyle = "#4c9e44";
      c.fillRect(x + k - 2, y + 18 + hh * 4, 8, 4);
    }
  }
  // the big cargo pad: a heavy deck of dark alien alloy, ribbed underneath like a carapace, green hover jets
  function drawPad(c, pl, t) {
    const x = ev(pl.x),
      y = ev(pl.y),
      w = pl.w;
    c.fillStyle = "#020303";
    c.fillRect(x - 2, y - 2, w + 4, 30);
    c.fillStyle = "#23282c";
    c.fillRect(x, y, w, 24); // deck body
    c.fillStyle = "#6a7478";
    c.fillRect(x, y, w, 2);
    c.fillStyle = "#3e464b";
    c.fillRect(x, y + 2, w, 4); // walking surface
    for (let k = 8; k < w - 8; k += 12) {
      c.fillStyle = (k >> 2) % 5 === 0 ? "#5dff7a" : "#121517";
      c.fillRect(x + k, y + 3, 6, 2); // grip slots, a few lit from below
    }
    c.fillStyle = "#0b0d0e";
    c.fillRect(x, y + 18, w, 6);
    for (let k = 0; k < w; k += 64) {
      c.fillStyle = "#181c1f";
      c.fillRect(x + k + 4, y + 8, 56, 8); // side panels
      c.fillStyle = "#080a0a";
      for (let v = 0; v < 6; v++) c.fillRect(x + k + 10 + v * 8, y + 10, 4, 4); // vents
      c.fillStyle = `rgba(93,255,122,${0.35 + 0.25 * Math.sin(t * 3 + k)})`;
      c.fillRect(x + k + 10, y + 11, 44, 2); // green light through the vents
    }
    for (const ex of [x, x + w - 24])
      // green warning chevrons at both ends
      for (let s2 = 0; s2 < 6; s2++) {
        c.fillStyle = s2 % 2 ? "#050606" : "#2f8a40";
        c.fillRect(ex + s2 * 4, y + 6, 4, 12);
      }
    c.fillStyle = "#070909"; // carapace ribs underneath
    c.fillRect(x + 16, y + 24, w - 32, 4);
    for (let k = x + 16; k < x + w - 24; k += 20) {
      c.fillRect(k, y + 28, 6, 8);
      c.fillRect(k + 2, y + 36, 2, 4);
    }
    c.fillRect(x + 24, y + 36, w - 48, 4);
    const fl = 0.3 + 0.2 * Math.sin(t * 18 + pl.x * 0.1); // hover jets
    for (let k = 1; k <= 4; k++) {
      const jx = ev(x + (w * k) / 5) - 8;
      c.fillStyle = "#0b0d0e";
      c.fillRect(jx - 2, y + 40, 20, 6);
      c.fillStyle = `rgba(93,255,122,${fl})`;
      c.fillRect(jx, y + 46, 16, 6 + ((Math.random() * 6) | 0));
      c.fillStyle = `rgba(220,255,210,${fl + 0.25})`;
      c.fillRect(jx + 4, y + 46, 8, 4);
    }
    const on = pl.moving ? Math.sin(t * 8) > 0 : true; // beacon: red blink while moving, steady green while waiting
    c.fillStyle = on ? (pl.moving ? "#ff3b3b" : "#5dff7a") : "#2a0808";
    c.fillRect(x + 28, y + 8, 4, 4);
    c.fillRect(x + w - 32, y + 8, 4, 4);
    c.fillStyle = "#101a10"; // something organic grown over the deck edge, glowing at the tip
    c.fillRect(x + ((pl.sx >> 3) % (w - 40)) + 20, y + 24, 10, 8);
    c.fillRect(x + ((pl.sx >> 3) % (w - 40)) + 22, y + 32, 4, 6);
    c.fillStyle = "#7dff8f";
    c.fillRect(x + ((pl.sx >> 3) % (w - 40)) + 22, y + 38, 4, 2);
  }
  // alien cargo: chitin-shelled containment pods, cradles of glowing ore, and canisters holding something alive
  function drawCrate(c, pl, t) {
    const x = ev(pl.x),
      y = ev(pl.y),
      w = pl.w,
      h = pl.vh,
      kind = pl.seed % 3,
      pulse = 0.55 + 0.3 * Math.sin(t * 2.2 + pl.seed);
    const glow = (a) => `rgba(93,255,122,${a})`;
    c.fillStyle = "#020303";
    c.fillRect(x - 2, y - 2, w + 4, h + 2); // outline
    if (kind === 1) {
      // an ore cradle: a black ribbed basket of green crystal shards
      c.fillStyle = "#14181a";
      c.fillRect(x, y + 8, w, h - 8);
      for (let k = 0; k < w; k += 8) {
        c.fillStyle = "#23292c";
        c.fillRect(x + k, y + 8, 4, h - 8); // ribs
      }
      for (let k = 2; k < w - 6; k += 9) {
        const hh = 6 + ((pl.seed * 7 + k) % 4) * 2;
        c.fillStyle = "#0b2a12";
        c.fillRect(x + k, y + 10 - hh, 6, hh);
        c.fillStyle = "#3fcf5e";
        c.fillRect(x + k + 2, y + 10 - hh, 2, hh - 2); // a crystal
        c.fillStyle = "#d8ffd0";
        c.fillRect(x + k + 2, y + 10 - hh, 2, 2);
      }
      c.fillStyle = glow(0.25 * pulse);
      c.fillRect(x - 4, y - 8, w + 8, 20); // their light
    } else if (kind === 2) {
      // a containment canister: a dark frame round a green, glowing tank with something curled up inside
      c.fillStyle = "#181c1f";
      c.fillRect(x, y, w, h);
      c.fillStyle = "#0a0c0d";
      c.fillRect(x + 6, y + 6, w - 12, h - 12);
      c.fillStyle = glow(0.5 * pulse);
      c.fillRect(x + 8, y + 8, w - 16, h - 16); // the tank
      c.fillStyle = "#0e2a14";
      c.fillRect(ev(x + w / 2 - 6), ev(y + h / 2 - 8), 12, 16); // the thing inside
      c.fillRect(ev(x + w / 2 - 2), ev(y + h / 2 + 8), 4, 6);
      c.fillStyle = "#d8ffd0";
      for (let k = 0; k < 3; k++)
        c.fillRect(
          ev(x + 10 + ((t * 20 + k * 13 + pl.seed) % (w - 20))),
          ev(y + h - 12 - ((t * 30 + k * 17) % (h - 20))),
          2,
          2
        ); // bubbles
      c.fillStyle = "#2b3135";
      c.fillRect(x, y, w, 4);
      c.fillRect(x, y + h - 6, w, 4);
    } else {
      // a containment pod: segmented black chitin shell, green light leaking from its seams
      c.fillStyle = "#1a1f1d";
      c.fillRect(x, y, w, h);
      c.fillStyle = "#262d2a";
      c.fillRect(x, y, w, 4);
      for (let r2 = 10; r2 < h - 6; r2 += 12) {
        c.fillStyle = "#070909";
        c.fillRect(x + 2, y + r2, w - 4, 2); // segment seams
        c.fillStyle = glow(0.6 * pulse);
        c.fillRect(x + 8, y + r2, w - 16, 2);
      }
      c.fillStyle = "#0d1110";
      c.fillRect(x + w / 2 - 2, y + 4, 4, h - 8); // spine
      c.fillStyle = "#070909"; // little horns on the top corners
      c.fillRect(x, y - 6, 4, 6);
      c.fillRect(x + w - 4, y - 6, 4, 6);
    }
    c.fillStyle = "#3a4246"; // dark alloy corner bands with green studs
    c.fillRect(x, y, 4, h);
    c.fillRect(x + w - 4, y, 4, h);
    c.fillStyle = "#5dff7a";
    for (const yy of [y + 6, y + h - 10]) {
      c.fillRect(x + 1, yy, 2, 2);
      c.fillRect(x + w - 3, yy, 2, 2);
    }
    c.fillStyle = "#0e140c"; // tendrils holding it to the deck
    c.fillRect(x - 4, y + h - 6, 8, 6);
    c.fillRect(x + w - 4, y + h - 6, 8, 6);
  }
  // The way out of a boss arena: a heavy deck in the floor between two lamp posts. Dead: dark, with red lamps. Live: green
  // lamps, and while it waits down there a column of light with arrows climbing out of it, so nobody misses it.
  function drawExit(c, pl, t) {
    const x = ev(pl.x), y = ev(pl.y), w = pl.w, by = ev(pl.max), live = !pl.locked, down = pl.at === "max" && !pl.moving,
      b = (X, Y, W, H, col) => ((c.fillStyle = col), c.fillRect(X, Y, W, H)),
      lamp = live ? "#7dff8f" : Math.sin(t * 3) > -0.3 ? "#ff3b2e" : "#6a1a12";
    for (const m of [0, 1]) {
      const px = m ? x + w - 2 : x - 10;
      b(px - 2, by - 66, 16, 68, "#0b120d"); // the posts at the bottom station
      b(px, by - 64, 12, 64, "#383f3d");
      b(px, by - 64, 4, 64, "#6a7471");
      for (let k = 0; k < 4; k++) b(px + 2, by - 14 - k * 10, 8, 4, k % 2 ? "#171c1b" : "#f0c43a");
      b(px - 4, by - 76, 20, 12, "#0b120d");
      b(px - 2, by - 74, 16, 8, lamp);
      b(px, by - 74, 6, 2, live ? "#e0ffe4" : "#ffb0a0");
    }
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const px of [x - 4, x + w + 4]) drawGlow(c, px, by - 70, 40, live ? [90, 255, 120] : [255, 50, 30], live ? 0.6 : 0.3);
    if (live && down) {
      for (let k = 0; k < 6; k++) b(x + 8, y - 26 * (k + 1), w - 16, 26, `rgba(90,255,120,${0.13 - k * 0.02})`);
      for (let k = 0; k < 4; k++) {
        const u = (t * 0.5 + k / 4) % 1, ay = ev(y - 14 - u * 130);
        c.globalAlpha = Math.sin(u * Math.PI);
        for (let q = 0; q < 6; q++) for (const s of [-1, 1]) b(ev(x + w / 2) + s * q * 4 - 2, ay + q * 4, 4, 6, "#7dff8f");
      }
    }
    c.restore();
    b(x - 2, y - 2, w + 4, 20, "#0b120d"); // the deck
    b(x, y, w, 16, "#4a5250");
    b(x, y, w, 4, live ? "#a5afab" : "#6a7471");
    b(x + 2, y, w - 4, 2, live ? "#e2e8e4" : "#8a9490");
    b(x, y + 12, w, 4, "#262c2a");
    for (let k = 0; k < w; k += 8) b(x + k, y + 5, 4, 5, (k >> 3) % 2 ? "#171c1b" : live ? "#f0c43a" : "#7a6420");
    b(x + w / 2 - 18, y + 4, 36, 8, "#0b120d");
    for (let k = 0; k < 4; k++) b(x + w / 2 - 15 + k * 8, y + 6, 6, 4, live && pl.moving ? (Math.floor(t * 8) % 4 === k ? "#e0ffe4" : "#1f8a3e") : lamp);
    if (live && !down)
      for (const tx of [x + 14, x + w - 34]) {
        // lift jets
        b(tx, y + 18, 20, 8 + ((Math.random() * 8) | 0), "rgba(120,230,255,.4)");
        b(tx + 6, y + 18, 8, 5, "rgba(220,250,255,.7)");
      }
  }
  function drawPlat(c, pl, t) {
    if (pl.style === "branch") return drawBranch(c, pl, t);
    if (pl.style === "pad") return drawPad(c, pl, t);
    if (pl.style === "exit") return pl.locked && drawExit(c, pl, t); // (live: keys.js draws it, in front of the boss's wreck)
    if (pl.style === "crate") return drawCrate(c, pl, t);
    const x = ev(pl.x),
      y = ev(pl.y),
      w = pl.w,
      hive = pl.theme === "hive"; // in the Hive Bunker: dark alien metal with green lights
    c.fillStyle = hive ? "#030404" : "#0b120d";
    c.fillRect(x - 2, y - 2, w + 4, pl.h + 4); // outline
    c.fillStyle = hive ? "#2a2f33" : "#6a7471";
    c.fillRect(x, y, w, pl.h);
    c.fillStyle = hive ? "#454c51" : "#a5afab";
    c.fillRect(x, y, w, 4);
    c.fillStyle = hive ? "#6a7478" : "#e2e8e4";
    c.fillRect(x + 2, y, w - 4, 2); // metal deck
    c.fillStyle = hive ? "#121517" : "#383f3d";
    c.fillRect(x, y + pl.h - 4, w, 4);
    for (let k = 0; k < 2; k++) {
      const ex = k ? x + w - 12 : x;
      for (let s = 0; s < 3; s++) {
        c.fillStyle = s % 2 ? (hive ? "#050606" : "#171c1b") : hive ? "#2f8a40" : "#f0c43a";
        c.fillRect(ex + s * 4, y + 4, 4, 6);
      }
    } // hazard stripes on the ends
    const on = pl.axis === "v" ? pl.moving || pl.callT > 0 : true;
    for (let k = 1; k < (w / 32) * 2; k++) {
      c.fillStyle =
        on && Math.sin(t * 5 + k) > -0.3 ? (hive ? "#7dff8f" : "#8ffaff") : hive ? "#1f6a2c" : "#2fc4d8";
      c.fillRect(x + k * 16 - 2, y + 6, 4, 2);
    } // running lights
    const fl = 0.25 + 0.15 * Math.sin(t * 20 + pl.x),
      jet = hive ? "90,255,120" : "120,230,255",
      core = hive ? "210,255,200" : "200,250,255";
    c.fillStyle = `rgba(${jet},${fl})`; // hover thrusters underneath
    for (const tx of [x + 8, x + w - 16]) {
      c.fillRect(tx, y + pl.h, 8, 4 + ((Math.random() * 4) | 0));
      c.fillStyle = `rgba(${core},${fl + 0.2})`;
      c.fillRect(tx + 2, y + pl.h, 4, 2);
      c.fillStyle = `rgba(${jet},${fl})`;
    }
    if (pl.axis === "v") {
      c.fillStyle = pl.moving ? "#7dff8f" : "#3fcf5e";
      const ax = x + w / 2 - 3,
        ay = y + 5; // up/down arrow
      if (pl.at === "max" || (pl.target === "min" && pl.moving)) {
        c.fillRect(ax + 2, ay, 2, 2);
        c.fillRect(ax, ay + 2, 6, 2);
      } else {
        c.fillRect(ax, ay, 6, 2);
        c.fillRect(ax + 2, ay + 2, 2, 2);
      }
    }
  }
  function drawPickup(c, k, t) {
    const cx = (k.x + 0.5) * T,
      by = (k.y + 1) * T;
    if (k.kind === "P") {
      const y = ev(by - 22 + Math.sin(t * 2.4 + k.x) * 3),
        x = ev(cx) - 6,
        gl = 0.16 + 0.08 * Math.sin(t * 4 + k.y); // floating power cell
      c.fillStyle = `rgba(120,240,255,${gl})`;
      c.fillRect(x - 10, y - 8, 32, 36);
      c.fillStyle = `rgba(160,250,255,${gl})`;
      c.fillRect(x - 4, y - 2, 20, 24);
      c.fillStyle = "#0b120d";
      c.fillRect(x - 2, y - 2, 16, 24);
      c.fillStyle = "#a5afab";
      c.fillRect(x, y, 12, 4);
      c.fillRect(x, y + 16, 12, 4);
      c.fillStyle = "#e2e8e4";
      c.fillRect(x + 2, y, 4, 2);
      c.fillStyle = "#2fc4d8";
      c.fillRect(x, y + 4, 12, 12);
      c.fillStyle = Math.sin(t * 6 + k.x) > 0 ? "#8ffaff" : "#5fe0f0";
      c.fillRect(x + 2, y + 6, 8, 8);
      c.fillStyle = "#ffffff";
      c.fillRect(x + 2, y + 6, 2, 4);
    } else if (k.kind === "U") {
      const x = ev(cx),
        y = ev(by),
        gl = 0.5 + 0.5 * Math.sin(t * 3),
        my = ev(y - 46 + Math.sin(t * 2) * 3); // wall-grip module floating over a holo pedestal
      c.fillStyle = `rgba(255,170,70,${0.06 + 0.04 * gl})`;
      c.fillRect(x - 14, my - 30, 28, y - my + 16); // projector light
      c.fillStyle = `rgba(255,150,60,${0.14 + 0.08 * gl})`;
      c.fillRect(x - 26, my - 26, 52, 50);
      c.fillStyle = `rgba(255,190,90,${0.12 + 0.08 * gl})`;
      c.fillRect(x - 18, my - 18, 36, 34);
      c.fillStyle = "#0b120d";
      c.fillRect(x - 18, y - 16, 36, 16);
      c.fillStyle = "#6a7471";
      c.fillRect(x - 16, y - 14, 32, 14);
      c.fillStyle = "#a5afab";
      c.fillRect(x - 16, y - 14, 32, 2); // pedestal
      c.fillStyle = gl > 0.5 ? "#ffd08a" : "#ff9a3c";
      c.fillRect(x - 10, y - 10, 20, 2);
      c.fillStyle = "#383f3d";
      c.fillRect(x - 16, y - 4, 32, 4);
      // gauntlet: armoured green back plate, grey knuckles, three hooked grip spikes on the palm side
      c.fillStyle = "#0b120d";
      c.fillRect(x - 14, my - 14, 22, 28);
      c.fillRect(x + 6, my - 12, 12, 24);
      c.fillStyle = "#35703a";
      c.fillRect(x - 12, my - 12, 18, 24);
      c.fillStyle = "#4f9a4f";
      c.fillRect(x - 12, my - 12, 18, 4);
      c.fillStyle = "#24502a";
      c.fillRect(x - 12, my + 8, 18, 4);
      c.fillStyle = "#e8302a";
      c.fillRect(x - 10, my - 2, 8, 2); // unit stripe
      for (let i = 0; i < 3; i++) {
        const sy = my - 10 + i * 8;
        c.fillStyle = "#a5afab";
        c.fillRect(x + 6, sy, 8, 6);
        c.fillStyle = "#e2e8e4";
        c.fillRect(x + 6, sy, 8, 2);
        c.fillStyle = "#fff0c8";
        c.fillRect(x + 14, sy + 2, 2, 2);
        c.fillRect(x + 16, sy + 4, 2, 2);
      } // hooked spikes
      if (Math.sin(t * 5) > 0.6) {
        c.fillStyle = "#fff6d0";
        c.fillRect(x - 20 + (((t * 40) | 0) % 40), my - 20, 2, 2);
      }
    } else if (k.kind === "E") {
      const x = ev(cx),
        y = ev(by),
        on = !!k.on,
        ph = (t * 0.5) % 1,
        bl = on || Math.sin(t * 2.5) > 0; // checkpoint: landing pad, lattice mast, lamp. Amber and idle until stepped on, then green with a signal beam
      if (on) {
        c.fillStyle = "rgba(125,255,143,0.14)";
        c.fillRect(x - 16, y - 520, 32, 430);
        c.fillStyle = `rgba(125,255,143,${0.22 + 0.06 * Math.sin(t * 3)})`;
        c.fillRect(x - 4, y - 520, 8, 430);
      }
      for (let i = 0; on && i < 3; i++) {
        const ry = ev(y - 100 - ((ph + i / 3) % 1) * 400),
          rw = 28;
        c.fillStyle = `rgba(180,255,190,${0.35 * (1 - ((ph + i / 3) % 1))})`;
        c.fillRect(x - rw, ry, rw * 2, 2);
      } // signal rings rising
      c.fillStyle = "#0b120d";
      c.fillRect(x - 42, y - 12, 84, 12);
      c.fillStyle = "#6a7471";
      c.fillRect(x - 40, y - 10, 80, 10);
      c.fillStyle = "#a5afab";
      c.fillRect(x - 40, y - 10, 80, 2); // pad
      for (const ex of [x - 40, x + 28])
        for (let s2 = 0; s2 < 3; s2++) {
          c.fillStyle = s2 % 2 ? "#171c1b" : "#f0c43a";
          c.fillRect(ex + s2 * 4, y - 8, 4, 6);
        }
      for (let i = 0; i < 4; i++) {
        c.fillStyle = on ? (Math.sin(t * 5 - i) > 0 ? "#8ffaff" : "#2fc4d8") : "#3a4240";
        c.fillRect(x - 22 + i * 12, y - 6, 4, 2);
      }
      c.fillStyle = "#0b120d";
      c.fillRect(x - 8, y - 92, 16, 82);
      c.fillStyle = "#58606a";
      c.fillRect(x - 6, y - 90, 2, 80);
      c.fillRect(x + 4, y - 90, 2, 80); // lattice mast
      c.fillStyle = "#a5afab";
      for (let yy = y - 88; yy < y - 12; yy += 12) {
        c.fillRect(x - 4, yy, 8, 2);
        c.fillRect(x - 2, yy + 4, 2, 2);
        c.fillRect(x, yy + 6, 2, 2);
      }
      c.fillStyle = "#0b120d";
      c.fillRect(x + 6, y - 74, 16, 12);
      c.fillStyle = "#a5afab";
      c.fillRect(x + 8, y - 72, 10, 8);
      c.fillStyle = "#e2e8e4";
      c.fillRect(x + 16, y - 76, 2, 16); // little dish
      c.fillStyle = "#0b120d";
      c.fillRect(x - 10, y - 106, 20, 16);
      c.fillStyle = on ? "#7dff8f" : bl ? "#ffb347" : "#7a4a1a";
      c.fillRect(x - 8, y - 104, 16, 12);
      c.fillStyle = on ? "#e6ffe8" : bl ? "#ffe2b0" : "#5a3612";
      c.fillRect(x - 4, y - 102, 4, 4); // lamp
      if (bl) {
        c.fillStyle = on ? "rgba(125,255,143,0.35)" : "rgba(255,170,70,0.18)";
        c.fillRect(x - 22, y - 116, 44, 36);
      }
    }
  }
  return { parse, reset, update, carry, land, wallsHit, slamHits, drawTrack, drawPlat, drawExit, drawPickup, PLH };
})();
