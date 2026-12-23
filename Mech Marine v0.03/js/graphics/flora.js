/*
 * flora.js — the plants that grow on a jungle room's own ground (Dec 20 2026). Decoration only: no collisions.
 *
 * Nothing is placed by hand. When a room is first baked, Flora reads its tile grid and grows plants by what is
 * around each tile, seeded by the tile's position, so the same plants are in the same places on every visit:
 *   ground with open air above   tall grass, large swaying ferns, bushes, ferns, large shrubs; short tufts in front of him
 *   ground near fire (F tiles)   burnt stalks, ash and charred stumps instead
 *   cave floors                  glowing blue and pink mushrooms instead of grass
 *   undersides of ledges         hanging vines (open air) or roots and drips (caves)
 *   grassy cliff edges           vines trailing a few tiles down the face (they stir in the wind and part as you pass)
 *   grassy ground                vines hanging down over the ground blocks below the grass, fading into the dark rock,
 *                                and vines that loop down and curve back up into the grass a few tiles further on
 *   cave back walls              vines snaking across the wall, baked into the terrain image
 *   cliff faces under grass      creepers trailing down
 * Hive rooms (theme "hive") get none of it. No plants grow beside breakable walls or secrets (r.near) or in door gaps.
 *
 * Layers and where they are drawn (game-scene.js):
 *   Flora.bake()        bushes, ferns, roots, creepers, mushrooms: painted into the room's terrain image (terrain.js)
 *   Flora.drawBack()    swaying grass, ferns and thorny vines, behind the bugs and the marine
 *   Flora.drawFront()   short dark grass tufts, in front of the marine's feet (kept low so his feet still read)
 *   Flora.drawAir()     fireflies and falling leaves
 *   Flora.drawFore()    falling leaves (screen space). The big foreground trees, shrubs and grass are in foreground.js
 * Flora.update() moves the grass and vines: wind, plus bending away from the marine and the bugs walking through,
 * springing back with a little overshoot. A dash pushes a wider path; a ground slam blasts the grass flat around him.
 *
 * Bioluminescence (alien night): grass and fern tips, vine pods and specks in bushes and shrubs glow blue and green;
 * pink is only for the cave mushrooms (blue and pink), which light the rock around them.
 * Colours: every plant is darker and more blue-green than the marine's olive armour, there is no yellow (hive lights)
 * and no red (gunners, health). All vines are thick and thorny (vineDot). Numbers to change are in FLORA.
 */
const FLORA = {
  backPerTile: 4, // grass tufts behind the marine per ground tile
  frontChance: 0.6, // chance of a short tuft in front of him, per ground tile
  fernTuftChance: 0.12, // chance a tuft is a large fern instead of grass
  shroomChance: 0.8, // chance per cave floor tile of a cluster of glowing mushrooms (a second one at half that)
  glowPulse: 1.6, // how fast the plants' glow breathes
  thornGap: 10, // pixels between thorns along a vine (they alternate sides)
  vineLeafGap: 22, // pixels between leaves along a vine
  bushChance: 0.12,
  bigShrubChance: 0.07, // chance of a large shrub (2 to 4 tiles wide) on a long stretch of ground
  fernChance: 0.14,
  vineChance: 0.32, // chance a vine hangs from a ledge underside tile
  cliffVineChance: 0.7, // chance of vines trailing down a cliff face from a grassy edge (per edge tile)
  cliffVine: [1.5, 4.5], // how long they are, in tiles (never longer than the face, plus a little tail into the air)
  drapeChance: 0.35, // chance per grassy ground tile of vines hanging down over the ground blocks below it
  drape: [1.5, 4],
  loopChance: 0.16, // chance per grassy ground tile that a vine loops down from it and back up into the grass further on
  loop: [0.6, 1.6], // how far a loop sags, in tiles (more for wider loops; never deeper than the rock) // how far they reach down, in tiles (they fade into the dark rock and stop at caves or air)
  caveVineGap: 5, // at least this many tiles between the starts of snaking cave vines
  caveVineLen: [180, 520], // how long a cave vine snakes along the back wall (pixels)
  burnRange: 3, // tiles from a fire where plants are burnt
  spring: 160, // how hard bent grass springs back
  damp: 9, // how fast the springing dies out (lower = wobblier)
  push: 9, // how far (pixels at the tip) the marine bends grass he walks through
  fireflies: 0.2, // share of 128-pixel squares of open air that have a firefly
};
const FL_COL = {
  grass: [[24, 48, 40], [34, 64, 52], [46, 84, 66], [66, 108, 86]], // base, middle, tip, moonlit tip
  front: [[11, 24, 20], [17, 36, 29], [26, 52, 41]],
  burnt: [[26, 21, 17], [42, 31, 22], [62, 42, 26], [170, 80, 32]], // last one: a glowing ember tip
  fern: [[18, 40, 31], [28, 58, 44], [42, 82, 60], [62, 108, 80]], // large swaying ferns: base, frond, leaflet, lit leaflet
  bush: [[9, 22, 18], [16, 34, 28], [26, 50, 40], [44, 76, 60]],
  shrub: [[8, 19, 16], [13, 29, 24], [21, 42, 34], [36, 64, 51]], // large shrubs: a step darker than bushes
  vine: [[12, 28, 22], [22, 46, 36], [36, 68, 52]],
  // thorny vines (all vines on the level): dark stem 4 px thick with a lit edge, hooked thorns with pale tips
  thorn: { shade: [9, 18, 13], stem: [22, 40, 29], lit: [38, 64, 45], leaf: [28, 52, 37], leafLit: [46, 80, 55], thorn: [12, 16, 12], tip: [150, 154, 144] },
  root: [[34, 25, 18], [50, 36, 24], [22, 16, 12]],
  moss: [[30, 56, 46], [44, 76, 60]],
  fore: [[4, 10, 8], [8, 18, 14], [16, 34, 27]],
  firefly: [200, 255, 210],
  // bioluminescence (alien night): plants glow blue and green; pink is ONLY for the cave mushrooms (Blaze's rule).
  // No yellow (hive lights) and no red (gunners, health).
  bio: { green: [70, 240, 150], blue: [70, 150, 255], pink: [255, 100, 200] },
  shroom: {
    blue: [[24, 50, 120], [60, 130, 240], [130, 200, 255], [220, 245, 255]], // rim, cap, lit cap, spots
    pink: [[110, 26, 84], [225, 80, 180], [255, 160, 225], [255, 235, 250]],
    stem: [[70, 86, 110], [140, 160, 186]],
  },
  leaf: [[12, 26, 20], [26, 50, 40]],
};

const Flora = (() => {
  const LEANS = [-8, -6, -4, -2, 0, 2, 4, 6, 8]; // tip offsets (px) a tuft can be drawn at
  const SW = 36,
    SH = 34; // tuft sprite size; its root is at (SW/2, SH-2)
  let sprites = null;

  // ---------- grass tuft sprites, one per design and lean ----------
  function tuft(kind, v, lean) {
    if (kind === "fern") return bigFern(v, lean);
    if (kind === "shroom") return shrooms(v, lean);
    const B = PixBuf(SW, SH),
      R = seeded(kind.length * 997 + v * 131 + 7),
      bx = SW / 2,
      by = SH - 2;
    const C = kind === "front" ? FL_COL.front : kind === "burnt" ? FL_COL.burnt : FL_COL.grass;
    const n = kind === "front" ? 5 + Math.floor(R() * 3) : kind === "burnt" ? 5 : kind === "tall" ? 11 + Math.floor(R() * 5) : 10 + Math.floor(R() * 5),
      tall = kind === "front" ? [6, 12] : kind === "burnt" ? [6, 16] : kind === "tall" ? [16, 30] : [10, 22],
      spread = kind === "front" ? 18 : 24,
      tips = [];
    // a dense mound of short blades at the root, so the tuft has body
    if (kind !== "burnt")
      for (let x = -spread / 2; x <= spread / 2; x += 2) {
        const hb = Math.round((1 - (x / (spread / 2 + 2)) ** 2) * (kind === "front" ? 3 : 4)) * 2;
        for (let y = 0; y <= hb; y += 2) B.blk(bx + x, by - y, y > hb - 2 ? C[1] : C[0]);
      }
    // half the grass designs glow: two of their tallest blades end in green or blue light
    const bioCol = kind === "front" ? (v % 3 === 0 ? FL_COL.bio.green : null) : kind === "burnt" ? null : v % 2 === 0 ? (v % 4 === 0 ? FL_COL.bio.green : FL_COL.bio.blue) : null;
    for (let b = 0; b < n; b++) {
      const x0 = bx + (R() - 0.5) * spread,
        wide = R() < 0.5,
        h = tall[0] + R() * (tall[1] - tall[0]),
        curve = (R() - 0.5) * 8,
        broken = kind === "burnt" && R() < 0.35,
        lit = R() < 0.4;
      for (let s = 0; s <= h; s += 2) {
        const k = s / h;
        let x = x0 + (curve + lean) * k * k,
          y = by - s;
        if (broken && k > 0.6) {
          x += (k - 0.6) * 20 * (curve > 0 ? 1 : -1);
          y += (k - 0.6) * 14;
        }
        let c = k < 0.35 ? C[0] : k < 0.75 ? C[1] : C[2];
        if (kind !== "front" && kind !== "burnt" && lit && k > 0.8) c = C[3];
        if (kind === "burnt" && k > 0.9 && R() < 0.15) c = C[3];
        B.blk(x, y, c);
        if (wide && k < 0.6) B.blk(x + 2, y, k < 0.3 ? C[0] : C[1]); // a broad blade
      }
      if (bioCol && b < (kind === "front" ? 1 : 2)) {
        const tx = x0 + curve + lean,
          ty = by - h;
        B.blk(tx, ty, bioCol);
        B.blk(tx, ty + 2, [bioCol[0] * 0.55, bioCol[1] * 0.55, bioCol[2] * 0.55]);
        tips.push([Math.round(tx - bx) + 1, Math.round(ty - by) + 1, bioCol, kind === "front" ? 0.35 : 0.6]);
      }
    }
    const cv = B.canvas();
    cv.tips = tips;
    return cv;
  }
  // a cluster of glowing mushrooms (cave floors): blue or pink caps with bright spots on pale stems
  function shrooms(v, lean) {
    const W = 44,
      H = 40,
      B = PixBuf(W, H),
      R = seeded(1700 + v * 113),
      M = FL_COL.shroom,
      tips = [],
      n = 2 + Math.floor(R() * 4),
      main = v % 2 ? "pink" : "blue";
    const caps = [];
    for (let m = 0; m < n; m++)
      caps.push({ x: W / 2 + (R() - 0.5) * 26, h: 4 + R() * (m === 0 ? 20 : 12), w: 6 + R() * (m === 0 ? 10 : 6), c: R() < 0.75 ? main : main === "blue" ? "pink" : "blue" });
    caps.sort((a, b) => b.h - a.h); // tallest first, so the small ones sit in front
    for (const c of caps) {
      const C = M[c.c],
        top = H - 2 - c.h,
        tx = c.x + lean * 0.5 * (c.h / 24);
      for (let y = 0; y <= c.h; y += 2) {
        const k = y / Math.max(1, c.h),
          x = c.x + (tx - c.x) * k;
        B.blk(x, H - 2 - y, M.stem[y % 4 ? 1 : 0]);
        if (c.w > 10) B.blk(x + 2, H - 2 - y, M.stem[0]);
      }
      // the cap: a dome, dark rim underneath, lit on top, with bright spots
      const hw = Math.round(c.w / 2 / 2) * 2,
        ch = Math.max(4, Math.round(c.w / 3 / 2) * 2);
      for (let x = -hw; x <= hw; x += 2)
        for (let y = 0; y < ch; y += 2) {
          const edge = (x / (hw + 1)) ** 2 + (y / ch) ** 2;
          if (edge > 1) continue;
          const col = y === 0 ? C[0] : y >= ch - 2 && x > -hw / 2 ? C[2] : C[1];
          B.blk(tx + x, top - y, col);
        }
      B.blk(tx + (R() < 0.5 ? -2 : 2), top - ch + 2, C[3]);
      if (c.w > 9) B.blk(tx - hw + 2, top - 2, C[3]);
      tips.push([Math.round(tx - W / 2) + 1, Math.round(top - ch / 2 - (H - 2)), FL_COL.bio[c.c], c.h > 12 ? 1 : 0.7]);
    }
    const cv = B.canvas();
    cv.tips = tips;
    cv.shroom = true;
    return cv;
  }
  // a large fern: fronds arching out and drooping, with leaflets along each one; the tips follow the wind
  function bigFern(v, lean) {
    const W = 64,
      H = 54,
      B = PixBuf(W, H),
      R = seeded(1300 + v * 97),
      C = FL_COL.fern,
      n = 6 + Math.floor(R() * 3),
      tipsF = [];
    for (let f = 0; f < n; f++) {
      const dir = f % 2 ? 1 : -1,
        a0 = -Math.PI / 2 + dir * (0.15 + (f / n) * 1.1 + R() * 0.2),
        len = 24 + R() * 18,
        droop = 0.9 + R() * 0.6;
      let x = W / 2 + (R() - 0.5) * 4,
        y = H - 2;
      for (let s2 = 0; s2 < len; s2 += 2) {
        const k = s2 / len,
          a = a0 + dir * k * droop;
        x += Math.cos(a) * 2;
        y += Math.sin(a) * 2;
        const px = x + lean * k * k,
          nx = -Math.sin(a),
          ny = Math.cos(a);
        B.blk(px, y, k < 0.25 ? C[0] : C[1]);
        if (s2 >= len - 2 && f % 2 === 0) {
          // every other frond ends in a glowing spore pod
          B.blk(px, y, FL_COL.bio.green);
          tipsF.push([Math.round(px - W / 2) + 1, Math.round(y - (H - 2)) + 1, FL_COL.bio.green, 0.55]);
        }
        if (s2 % 4 === 2 && k > 0.12) {
          // leaflets on both sides, shorter toward the tip, the upper ones lit
          const ll = 2 + Math.round((1 - k) * 3);
          for (let q = 1; q <= ll; q++)
            for (const sd of [-1, 1]) B.blk(px + nx * q * 2 * sd + Math.cos(a) * q, y + ny * q * 2 * sd + Math.sin(a) * q, q === ll && sd * ny < 0 ? C[3] : C[2]);
        }
      }
    }
    const cv = B.canvas();
    cv.tips = tipsF;
    return cv;
  }
  const KINDS = { grass: 8, tall: 6, fern: 6, burnt: 6, shroom: 8, front: 6 };
  function getSprites() {
    if (sprites) return sprites;
    sprites = {};
    for (const k in KINDS) {
      sprites[k] = [];
      for (let v = 0; v < KINDS[k]; v++) sprites[k].push(LEANS.map((l) => tuft(k, v, l)));
    }
    return sprites;
  }
  // ---------- reading the room ----------
  function scan(r) {
    const W = r.w,
      H = r.h,
      sg = shownGrid(r),
      v = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1 : sg[j * W + i]);
    const bark = (i, j) => r.bark && i >= 0 && j >= 0 && i < W && j < H && r.bark[j * W + i];
    const inDoor = (i, j) => r.doors.some((d) => i >= d.x - 1 && i < d.x + d.w + 1 && j >= d.y - 1 && j < d.y + d.h + 1);
    const near = (i, j) => (r.near && r.near.has(i + "," + j)) || (r.gate && r.gate.bare(i, j)); // (nothing grows on the bunker gate either)
    const fire = new Uint8Array(W * H);
    const B = FLORA.burnRange;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++)
        if (sg[j * W + i] === 2)
          for (let b = -1; b <= 2; b++) for (let a = -B; a <= B; a++) if (i + a >= 0 && i + a < W && j + b >= 0 && j + b < H) fire[(j + b) * W + i + a] = 1;
    if (r.pod) {
      const q = r.pod.burn; // the drop pod's landing burnt everything around it
      for (let j = Math.max(0, q.y0); j <= Math.min(H - 1, q.y1); j++) for (let i = Math.max(0, q.x0); i <= Math.min(W - 1, q.x1); i++) fire[j * W + i] = 1;
    }
    return { W, H, v, bark, inDoor, near, burnt: (i, j) => fire[j * W + i] === 1 };
  }
  // what grows on top of tile (i,j): "air", "cave", or null
  function surface(S, r, i, j) {
    if (S.v(i, j) !== 1 || j < 1) return null;
    if (S.near(i, j) || S.near(i, j - 1) || S.inDoor(i, j - 1)) return null;
    if (r.grip && r.grip[j * r.w + i]) return null;
    const up = S.v(i, j - 1);
    if (up === 0) return "air";
    if (up === 3 && !S.bark(i, j - 1)) return "cave";
    return null;
  }

  // ---------- build the room's moving plants (once per room) ----------
  function build(r) {
    if (r.theme === "hive") return null;
    getSprites();
    const S = scan(r),
      back = [],
      front = [],
      vines = [];
    for (let i = 0; i < S.W; i++)
      for (let j = 1; j < S.H; j++) {
        const kind = surface(S, r, i, j);
        const h = hsh(i * 7919 + j * 104729 + 17),
          R = seeded(h);
        if (kind === "air") {
          const burnt = S.burnt(i, j);
          for (let k = 0; k < FLORA.backPerTile; k++) {
            const x = i * TILE + 2 + k * 8 + Math.floor(R() * 6),
              pick = R();
            const kk = burnt ? "burnt" : pick < FLORA.fernTuftChance ? "fern" : pick < 0.42 ? "tall" : "grass";
            back.push({ x, y: j * TILE + 3, s: kk, v: Math.floor(R() * KINDS[kk]), L: 0, V: 0 });
          }
          if (!burnt && R() < FLORA.frontChance)
            front.push({ x: i * TILE + 6 + Math.floor(R() * 20), y: j * TILE + 4, s: "front", v: Math.floor(R() * KINDS.front), L: 0, V: 0 });
          // vines trailing down the cliff face below a grassy edge, a few tiles long
          if (!burnt)
            for (const sd of [-1, 1]) {
              if (S.v(i + sd, j) !== 0 || S.inDoor(i + sd, j) || R() >= FLORA.cliffVineChance) continue;
              let k = 0; // how many tiles the face runs down
              while (k < 6 && S.v(i, j + k) === 1 && S.v(i + sd, j + k) === 0 && !(r.grip && r.grip[(j + k) * r.w + i])) k++;
              const want = (FLORA.cliffVine[0] + R() * (FLORA.cliffVine[1] - FLORA.cliffVine[0])) * TILE,
                len = ev(Math.min(want, k * TILE + (S.v(i, j + k) === 1 ? 0 : 20)));
              if (len < 40) continue;
              const n = R() < 0.45 ? 2 : 1;
              for (let q = 0; q < n; q++)
                vines.push({ x: ev(sd > 0 ? (i + 1) * TILE - 4 - q * 6 : i * TILE + 2 + q * 6), y: j * TILE + 4, len: ev(len * (q ? 0.6 : 1)), ph: R() * 6.28, L: 0, V: 0, wall: sd });
            }
        } else if (kind === "cave") {
          // glowing mushrooms grow on cave floors in place of grass
          for (let m = 0; m < 2; m++)
            if (R() < FLORA.shroomChance * (m ? 0.5 : 1))
              back.push({ x: i * TILE + 6 + m * 14 + Math.floor(R() * 10), y: j * TILE + 3, s: "shroom", v: Math.floor(R() * KINDS.shroom), L: 0, V: 0 });
        }
        // vines hanging from the underside of a ledge over open air
        if (S.v(i, j - 1) === 1 && S.v(i, j) === 0 && !S.near(i, j - 1) && !S.inDoor(i, j) && !(r.grip && r.grip[(j - 1) * r.w + i])) {
          let room = 0;
          while (room < 5 && S.v(i, j + room) === 0) room++;
          if (room >= 3 && R() < FLORA.vineChance) {
            const n = 1 + (R() < 0.4 ? 1 : 0);
            for (let k = 0; k < n; k++)
              vines.push({
                x: ev(i * TILE + 4 + R() * 24),
                y: j * TILE,
                len: ev(Math.min((room - 2) * TILE, 24 + R() * 76)),
                ph: R() * 6.28,
                L: 0,
                V: 0,
              });
          }
        }
      }
    const byX = (a, b) => a.x - b.x;
    back.sort(byX);
    front.sort(byX);
    vines.sort(byX);
    return { back, front, vines, prevRec: 0 };
  }

  // ---------- snaking vines on cave back walls ----------
  // Worked out once per room: each vine starts under a cave ceiling and snakes across the back wall (cave tiles only),
  // turning away when it meets rock, open air or a door. Kept as a list of points so any part can be repainted.
  function caveVines(r, S) {
    if (r.caveVines) return r.caveVines;
    const list = [],
      isCave = (x, y) => {
        const i = Math.floor(x / TILE),
          j = Math.floor(y / TILE);
        return S.v(i, j) === 3 && !S.bark(i, j) && !S.inDoor(i, j) && !S.near(i, j);
      };
    let last = -99;
    for (let i = 0; i < S.W; i++)
      for (let j = 1; j < S.H; j++) {
        if (S.v(i, j) !== 3 || S.v(i, j - 1) !== 1 || S.bark(i, j) || S.near(i, j) || S.near(i, j - 1)) continue;
        const h = hsh(i * 7919 + j * 104729 + 401);
        if (h % 4 || Math.abs(i - last) < FLORA.caveVineGap) continue;
        last = i;
        const R = seeded(h),
          pts = [];
        let x = i * TILE + 8 + R() * 16,
          y = j * TILE + 2,
          base = Math.PI / 2 + (R() - 0.5) * 1.6, // mostly downward at first
          len = FLORA.caveVineLen[0] + R() * (FLORA.caveVineLen[1] - FLORA.caveVineLen[0]),
          ph = R() * 6.28,
          x0 = x,
          x1 = x,
          y0 = y,
          y1 = y;
        for (let s2 = 0; s2 < len; s2 += 2) {
          base += (R() - 0.5) * 0.12 + (base > Math.PI * 0.9 ? -0.03 : base < 0.1 ? 0.03 : 0); // drift, mostly sideways or down
          let a = base + Math.sin(s2 * 0.045 + ph) * 0.9; // the snaking
          let nx = x + Math.cos(a) * 2,
            ny = y + Math.sin(a) * 2,
            tries = 0;
          while (!isCave(nx, ny) && tries < 6) {
            base += R() < 0.5 ? 0.6 : -0.6;
            a = base;
            nx = x + Math.cos(a) * 2;
            ny = y + Math.sin(a) * 2;
            tries++;
          }
          if (tries >= 6) break;
          x = nx;
          y = ny;
          pts.push([ev(x), ev(y)]);
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
        if (pts.length > 20) list.push({ pts, box: [x0 - 8, y0 - 8, x1 + 8, y1 + 8], seed: h });
      }
    return (r.caveVines = list);
  }
  function drawCaveVines(g, r, S, X0, Y0, X1, Y1) {
    for (const v of caveVines(r, S)) {
      const [a, b, c, d] = v.box;
      if (c < X0 || a > X1 || d < Y0 || b > Y1) continue;
      v.pts.forEach(([x, y], k) => vineDot(g, x, y, k * 2, 0.85, true));
    }
  }

  // ---------- vines hanging from the grass down over the ground blocks below it ----------
  // They lie on the rock, so they are painted into the terrain image. Each vine takes the light of the rock it lies on
  // (the ground fades into darkness deeper down), so it sinks into the dark with the rock instead of glowing.
  // the light of the bare terrain at (x, y), from the terrain pixels just painted (no canvas read-back):
  // 0..1.1, or -1 where there is nothing (air)
  function texLight(tex, x, y) {
    const lx = x - tex.ox,
      ly = y - tex.oy;
    if (lx < 0 || ly < 0 || lx >= tex.w || ly >= tex.h) return 1; // outside the repainted part: clipped anyway
    const o = (ly * tex.w + lx) * 4,
      D = tex.data,
      base = (GC.ground[0][0] + GC.ground[0][1] + GC.ground[0][2]) / 3;
    return D[o + 3] ? Math.min(1.1, (D[o] + D[o + 1] + D[o + 2]) / 3 / base) : -1;
  }
  // Loops: a vine that leaves the grass, sags down over the ground blocks and curves back up into the grass 1 to 4
  // tiles further along, like a festoon. Only along a stretch of grassy ground, and never deeper than the rock goes.
  function loopVines(g, S, r, i, j, tex) {
    const R = seeded(hsh(i * 982451653 + j * 15485863 + 11));
    if (R() >= FLORA.loopChance) return;
    const span = 1 + Math.floor(R() * 4); // tiles between the two ends
    for (let a = 1; a <= span; a++) if (surface(S, r, i + a, j) !== "air" || S.burnt(i + a, j)) return;
    // how deep the rock goes under the whole span (in pixels below the grass)
    let depth = 99;
    for (let a = 0; a <= span; a++) {
      let d = 0;
      while (d < 6 && S.v(i + a, j + d) === 1) d++;
      depth = Math.min(depth, d);
    }
    const xa = i * TILE + 6 + R() * 16,
      xb = (i + span) * TILE + 6 + R() * 16,
      y0 = j * TILE + 8,
      sag = Math.min((FLORA.loop[0] + R() * (FLORA.loop[1] - FLORA.loop[0])) * TILE * (0.6 + span * 0.25), depth * TILE - 18),
      ph = R() * 6.28;
    if (sag < 16) return;
    let px = -1,
      py = -1,
      dist = 0;
    for (let q = 0; q <= 400; q++) {
      const u = q / 400,
        x = ev(xa + (xb - xa) * u),
        y = ev(y0 + sag * 4 * u * (1 - u) + Math.sin(u * Math.PI * 3 + ph) * 3 * Math.sin(u * Math.PI));
      if (x === px && y === py) continue;
      const flat = Math.abs(sag * 4 * (1 - 2 * u)) < (xb - xa) * 0.9; // gentle slope: the stretch runs sideways
      if (px >= 0) dist += 2;
      px = x;
      py = y;
      const k = texLight(tex, x, y);
      if (k < 0.12) continue; // in the dark (or over air): unseen
      vineDot(g, x, y, dist, Math.min(1, k * 1.15), true, flat);
    }
  }
  function drapeVines(g, S, i, j, tex) {
    const R = seeded(hsh(i * 15485863 + j * 2038074743 + 7));
    if (R() >= FLORA.drapeChance) return;
    const n = R() < 0.35 ? 2 : 1;
    for (let q = 0; q < n; q++) {
      const x0 = ev(i * TILE + 4 + R() * 22),
        y0 = j * TILE + 10, // under the grass strip
        len = ev((FLORA.drape[0] + R() * (FLORA.drape[1] - FLORA.drape[0])) * TILE),
        ph = R() * 6.28;
      const light = (x, y) => texLight(tex, x, y);
      let tail = -1;
      for (let y = y0; y < y0 + len; y += 2) {
        const x = ev(x0 + Math.sin((y - y0) * 0.07 + ph) * 3 + Math.sin((y - y0) * 0.023 + ph * 2) * 3);
        let k = light(x, y);
        if (k < 0 || S.v(Math.floor(x / TILE), Math.floor(y / TILE)) !== 1) {
          // ran out of rock (a cave or open air below): a short tail hangs free, then it ends
          if (tail < 0) tail = 8 + Math.floor(R() * 6) * 2;
          if ((tail -= 2) <= 0) break;
          k = 0.9;
        }
        if (k < 0.12) break; // lost in the dark
        vineDot(g, x, y, y - y0, Math.min(1, k * 1.15), true);
      }
    }
  }

  // ---------- static plants baked into the terrain image ----------
  function bush(g, x, y, w, R) {
    // a round leafy clump, lit on its upper right, sitting on the ground at (x..x+w, y)
    const C = FL_COL.bush,
      hgt = w * (0.45 + R() * 0.2);
    for (let c = 0; c < 6; c++) {
      const cx = x + w * (0.15 + R() * 0.7),
        r0 = w * (0.18 + R() * 0.16),
        cy = y - Math.min(hgt - r0, r0 + R() * (hgt - r0));
      for (let yy = -r0; yy <= r0; yy += 2)
        for (let xx = -r0; xx <= r0; xx += 2) {
          const e = Math.hypot(xx, yy) + (hsh((cx + xx) * 31 + (cy + yy) * 977) % 4);
          if (e > r0 || cy + yy > y) continue;
          const lit = (xx - yy) / r0;
          pdot(g, ev(cx + xx), ev(cy + yy), e > r0 - 3 && lit > 0.6 ? C[3] : lit > 0.2 ? C[2] : lit < -0.5 ? C[0] : C[1]);
        }
    }
    bioSpecks(g, x + w / 2, y, w, hgt, 2 + Math.floor(R() * 3), R);
  }
  // a glowing speck painted into the terrain (bushes, shrubs, ferns): a bright dot with a soft halo
  function bioDot(g, x, y, col, a = 0.6) {
    if (scar(x, y)) return;
    g.fillStyle = rgb(col);
    g.fillRect(ev(x), ev(y), 2, 2);
    drawGlow(g, ev(x) + 1, ev(y) + 1, 8, col, a);
  }
  function bioSpecks(g, cx, y, w, h, n, R) {
    const B = FL_COL.bio;
    for (let k = 0; k < n; k++) bioDot(g, cx + (R() - 0.5) * w * 0.6, y - h * (0.25 + R() * 0.5), R() < 0.5 ? B.blue : B.green, 0.5);
  }
  function fern(g, x, y, R, C) {
    // a large fern painted into the terrain: arching fronds with leaflets
    for (let f = 0; f < 8; f++) {
      const dir = f % 2 ? 1 : -1,
        len = 20 + R() * 18,
        up = 16 + R() * 16;
      for (let s2 = 0; s2 < len; s2 += 2) {
        const k = s2 / len,
          px = x + dir * s2 * (0.45 + f * 0.07),
          py = y - up * Math.sin(k * Math.PI * 0.75) - k * 4;
        pdot(g, ev(px), ev(py), k < 0.3 ? C[0] : C[1]);
        if (s2 % 4 === 2 && k > 0.15) {
          pdot(g, ev(px + dir * 2), ev(py + 2), C[2]);
          pdot(g, ev(px - dir * 2), ev(py - 2), C[2]);
          if (k < 0.7) pdot(g, ev(px + dir * 4), ev(py + 4), C[2]);
        }
        if (s2 >= len - 2 && f % 3 === 0) bioDot(g, px, py, FL_COL.bio.green, 0.5); // a glowing spore pod
      }
    }
  }
  const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
  // ---------- damage: plasma burns, claw cuts ----------
  // r.floraScars lists the damage done in a room: { kind: "burn", x, y, rad } or { kind: "cut", x, y, w, h }.
  // While a room is being (re)painted, SC holds its list, and the painters ask scar(x, y): 0 untouched,
  // 1 charred (burn edge: painted dark), 2 gone (burnt away or cut off: not painted).
  let SC = null;
  function scar(x, y) {
    if (!SC || !SC.length) return 0;
    let st = 0;
    for (const d of SC) {
      if (d.kind === "cut") {
        if (x >= d.x && x < d.x + d.w && y >= d.y && y < d.y + d.h) return 2;
      } else {
        const q = Math.hypot(x - d.x, y - d.y) / d.rad;
        if (q < 0.5) return 2;
        if (q < 1) st = 1;
      }
    }
    return st;
  }
  const charCol = (c) => [c[0] * 0.28 + 16, c[1] * 0.22 + 12, c[2] * 0.2 + 10];
  // paint one 2x2 block of a plant, respecting the damage
  function pdot(g, x, y, c) {
    const st = scar(x, y);
    if (st === 2) return;
    g.fillStyle = rgb(st ? charCol(c) : c);
    g.fillRect(x, y, 2, 2);
  }
  // One point of a thorny vine: a 4 px stem (lit edge + shade), with a hooked thorn every FLORA.thornGap pixels on
  // alternating sides and a leaf now and then. s = distance along the vine (even), k = light of what it lies on,
  // shadow = cast a faint shadow on the wall behind (for vines painted onto rock).
  const VC = {};
  function vcol(name, k) {
    if (k === 1) return VC[name] || (VC[name] = rgb(FL_COL.thorn[name]));
    const c = FL_COL.thorn[name];
    return rgb([c[0] * k, c[1] * k, c[2] * k]);
  }
  // a glowing seed pod on a vine, every 46 px along it: blue, or green on every other one
  function vinePod(g, x, y, k) {
    const P = (x + y) % 4 ? FL_COL.bio.blue : FL_COL.bio.green;
    g.fillStyle = rgb([P[0] * 0.55 * k, P[1] * 0.55 * k, P[2] * 0.55 * k]);
    g.fillRect(x, y, 4, 4);
    g.fillStyle = rgb([200 * k, 240 * k, 255 * k]);
    g.fillRect(x, y, 2, 2);
    drawGlow(g, x + 2, y + 2, 12, P, 0.75 * k);
  }
  // plain = only the vine itself: no damage check and no glowing pods (for vineStrip)
  function vineDot(g, x, y, s, k = 1, shadow = false, flat = false, plain = false) {
    const st = plain ? 0 : scar(x, y);
    if (st === 2) return;
    if (st === 1) k *= 0.3; // charred
    if (s % 46 === 26 && st === 0 && !plain) vinePod(g, flat ? x - 2 : x + (Math.floor(s / 46) % 2 ? 4 : -4), flat ? y + (Math.floor(s / 46) % 2 ? 4 : -4) : y, k);
    if (flat) return vineDotFlat(g, x, y, s, k, shadow);
    if (shadow) {
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(x + 4, y + 2, 2, 2);
    }
    g.fillStyle = vcol("lit", k);
    g.fillRect(x, y, 2, 2);
    g.fillStyle = vcol("shade", k);
    g.fillRect(x + 2, y, 2, 2);
    const G = FLORA.thornGap,
      n = Math.floor(s / G);
    if (s % G === 4) {
      const dir = n % 2 ? 1 : -1,
        x0 = dir < 0 ? x - 2 : x + 4;
      // a hooked thorn: broad at the stem, curving up to a pale point
      g.fillStyle = vcol("thorn", k);
      g.fillRect(x0, y - 2, 2, 6);
      g.fillRect(x0 + dir * 2, y - 2, 2, 4);
      g.fillRect(x0 + dir * 4, y - 4, 2, 2);
      g.fillStyle = vcol("tip", Math.max(0.35, k));
      g.fillRect(x0 + dir * 6, y - 6, 2, 2);
    } else if (s % FLORA.vineLeafGap === 12) {
      const dir = n % 2 ? -1 : 1,
        x0 = dir < 0 ? x - 2 : x + 4;
      g.fillStyle = vcol("leaf", k);
      g.fillRect(x0, y + 2, 2, 2);
      g.fillRect(x0 + dir * 2, y + 2, 2, 2);
      g.fillStyle = vcol("leafLit", k);
      g.fillRect(x0 + dir * 2, y, 2, 2);
    } else if (s % 4 === 0) {
      g.fillStyle = vcol("stem", k); // knots along the stem
      g.fillRect(x + 2, y, 2, 2);
    }
  }
  // the same, for a stretch of vine that runs sideways: the stem is stacked (4 px tall) and thorns point up or down
  function vineDotFlat(g, x, y, s, k, shadow) {
    if (shadow) {
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(x + 2, y + 4, 2, 2);
    }
    g.fillStyle = vcol("lit", k);
    g.fillRect(x, y, 2, 2);
    g.fillStyle = vcol("shade", k);
    g.fillRect(x, y + 2, 2, 2);
    const G = FLORA.thornGap,
      n = Math.floor(s / G);
    if (s % G === 4) {
      const dir = n % 2 ? 1 : -1,
        y0 = dir < 0 ? y - 2 : y + 4;
      g.fillStyle = vcol("thorn", k);
      g.fillRect(x - 2, y0, 6, 2);
      g.fillRect(x - 2, y0 + dir * 2, 4, 2);
      g.fillRect(x - 4, y0 + dir * 4, 2, 2);
      g.fillStyle = vcol("tip", Math.max(0.35, k));
      g.fillRect(x - 6, y0 + dir * 6, 2, 2);
    } else if (s % FLORA.vineLeafGap === 12) {
      const dir = n % 2 ? -1 : 1,
        y0 = dir < 0 ? y - 2 : y + 4;
      g.fillStyle = vcol("leaf", k);
      g.fillRect(x + 2, y0, 2, 2);
      g.fillRect(x + 2, y0 + dir * 2, 2, 2);
      g.fillStyle = vcol("leafLit", k);
      g.fillRect(x, y0 + dir * 2, 2, 2);
    } else if (s % 4 === 0) {
      g.fillStyle = vcol("stem", k);
      g.fillRect(x, y + 2, 2, 2);
    }
  }
  // lets the PixBuf-style painters (shrubMass) paint into a canvas in 2×2 blocks
  const painter = (g) => ({
    blk(x, y, c) {
      pdot(g, x, y, c);
    },
  });
  function bake(g, r, x0 = 0, y0 = 0, x1 = r.w, y1 = r.h, tex = null) {
    // tex: the terrain pixels just painted for this part ({ data, w, h, ox, oy }), so draping vines can take their light
    if (r.theme === "hive") return;
    const S = scan(r);
    SC = r.floraScars || null;
    g.save();
    g.beginPath();
    g.rect(x0 * TILE, y0 * TILE, (x1 - x0) * TILE, (y1 - y0) * TILE);
    g.clip();
    // also redo neighbours whose plants reach into the region: plants reach up to 5 tiles right (shrubs, loops) and
    // down (vines), up to 2 tiles up, and some (wide shrubs) up to 5 tiles left. (Widened Dec 22 2026: with 1 tile to
    // the left, a region repaint, or a room painted in pieces, could cut a wide shrub off at the region's edge.)
    for (let j = Math.max(1, y0 - 6); j < Math.min(S.H, y1 + 3); j++)
      for (let i = Math.max(0, x0 - 5); i < Math.min(S.W, x1 + 5); i++) {
        const R = seeded(hsh(i * 104729 + j * 7919 + 99)),
          kind = surface(S, r, i, j),
          X = i * TILE,
          Y = j * TILE;
        if (kind === "air") {
          if (S.burnt(i, j)) {
            // ash and the odd charred stump
            g.fillStyle = rgb([44, 40, 38]);
            for (let k = 0; k < 6; k++) g.fillRect(ev(X + R() * 30), Y + (R() < 0.5 ? 0 : 2), 2, 2);
            if (R() < 0.18) {
              const sx = ev(X + 8 + R() * 14),
                sh = ev(8 + R() * 12);
              g.fillStyle = rgb([20, 16, 13]);
              g.fillRect(sx, Y - sh, 6, sh + 2);
              g.fillStyle = rgb([46, 34, 24]);
              g.fillRect(sx, Y - sh, 2, sh);
              g.fillStyle = rgb([150, 64, 26]);
              g.fillRect(sx + 2, Y - sh, 2, 2);
            }
          } else {
            // a dense fringe of short blades along the whole surface, so the grass never looks thin
            const G = FL_COL.grass;
            for (let x = X; x < X + TILE; x += 2) {
              const hb = 4 + (hsh(x * 7 + j * 131) % 4) * 2;
              for (let y = 0; y < hb; y += 2) pdot(g, x, Y + 2 - y, y >= hb - 2 ? (hsh(x * 3 + j) % 5 ? G[2] : G[3]) : y >= hb - 4 ? G[1] : G[0]);
            }
            const open2 = surface(S, r, i + 1, j) === "air",
              wide = [1, 2, 3].every((a) => surface(S, r, i + a, j) === "air" && !S.burnt(i + a, j));
            if (R() < FLORA.bigShrubChance && wide) {
              // a large shrub, 2 to 4 tiles wide, behind the marine
              const w = 64 + R() * 60;
              const hh = w * (0.5 + R() * 0.2);
              shrubMass(painter(g), X + 8 + w / 2, Y + 6, w, hh, FL_COL.shrub, R);
              bioSpecks(g, X + 8 + w / 2, Y + 6, w, hh, 4 + Math.floor(R() * 5), R);
            } else if (R() < FLORA.bushChance && open2) bush(g, X + R() * 10, Y + 4, 30 + R() * 26, R);
            else if (R() < FLORA.fernChance) fern(g, X + 16, Y + 4, R, FL_COL.bush.slice(1));
          }
          // creepers trailing down a cliff face just below the grass
          for (const sd of [-1, 1])
            if (S.v(i + sd, j) !== 1 && S.v(i + sd, j) !== 2 && R() < 0.55) {
              const fx = sd > 0 ? X + TILE - 2 : X,
                len = 10 + R() * 44;
              for (let y = 8; y < len; y += 2) {
                if (S.v(i, Math.floor((Y + y) / TILE)) !== 1) break;
                const wob = Math.round(Math.sin(y * 0.2 + i) * 1.2) * 2;
                vineDot(g, fx + wob + (sd > 0 ? -2 : 0), Y + y, y, 1, true);
              }
            }
          if (!S.burnt(i, j) && tex) {
            drapeVines(g, S, i, j, tex);
            loopVines(g, S, r, i, j, tex);
          }
        } else if (kind === "cave") {
          // a carpet of tiny glowing mushrooms along the cave floor (the bigger clusters sway: build())
          for (let x = X; x < X + TILE; x += 6) {
            const h = hsh(x * 31 + j * 977);
            if (h % 3) continue;
            const col = h % 2 ? FL_COL.shroom.blue : FL_COL.shroom.pink,
              mh = 2 + (h >> 4) % 3 * 2;
            g.fillStyle = rgb(FL_COL.shroom.stem[0]);
            g.fillRect(x, Y - mh, 2, mh + 2);
            g.fillStyle = rgb(col[1]);
            g.fillRect(x - 2, Y - mh - 2, 6, 2);
            g.fillStyle = rgb(col[3]);
            g.fillRect(x, Y - mh - 2, 2, 2);
            drawGlow(g, x + 1, Y - mh - 1, 8, h % 2 ? FL_COL.bio.blue : FL_COL.bio.pink, 0.45);
          }
        }
        // undersides: roots and drips into caves, a fringe of moss and leaves over open air
        if (S.v(i, j - 1) === 1 && (S.v(i, j) === 3 || S.v(i, j) === 0) && !S.near(i, j - 1) && !S.inDoor(i, j) && !S.bark(i, j)) {
          const cave = S.v(i, j) === 3;
          for (let x = X; x < X + TILE; x += 2) {
            const hh = hsh(x * 13 + j * 71);
            if (hh % 3) continue;
            const len = 2 + (hh >> 4) % 4 * 2;
            g.fillStyle = rgb(cave ? FL_COL.root[2] : FL_COL.moss[(hh >> 8) & 1]);
            g.fillRect(x, Y, 2, len);
          }
          if (cave && R() < 0.3) {
            // a root hanging down
            let x = X + 6 + R() * 20;
            const len = 12 + R() * 40;
            for (let y = 0; y < len; y += 2) {
              if (y % 6 === 4) x += R() < 0.5 ? 2 : -2;
              g.fillStyle = rgb(y > len - 6 ? FL_COL.root[2] : FL_COL.root[y % 8 < 2 ? 1 : 0]);
              g.fillRect(ev(x), Y + y, 2, 2);
            }
          }
        }
      }
    drawCaveVines(g, r, S, x0 * TILE, y0 * TILE, x1 * TILE, y1 * TILE);
    g.restore();
    SC = null;
  }

  // a plasma shot hits at (x, y): plants near it char, plants right under it burn away; embers glow for a while
  function burn(game, x, y, big) {
    const r = game.room,
      F = r.flora;
    if (!F) return;
    const rad = big ? 58 : 24;
    (r.floraScars || (r.floraScars = [])).push({ kind: "burn", x, y, rad });
    for (const list of [F.back, F.front]) {
      const [a] = visible(list, x - rad, 0);
      for (let k = a; k < list.length && list[k].x < x + rad; k++) {
        const o = list[k];
        if (o.gone) continue;
        const d = Math.hypot(o.x - x, o.y - 10 - y) / rad;
        if (d >= 1) continue;
        if (d < 0.5) {
          o.gone = true;
          ash(game, o.x, o.y - 6, 5);
        } else if (o.s !== "burnt") {
          o.s = "burnt";
          o.v %= KINDS.burnt;
          o.cut = 0;
          o.ember = 2 + Math.random() * 2;
        }
      }
    }
    for (const o of F.vines) {
      if (Math.abs(o.x - x) > rad || y < o.y - 8 || y > o.y + o.len + rad) continue;
      const cutAt = Math.max(0, y - o.y - rad * 0.4);
      if (cutAt < o.len) {
        o.len = ev(cutAt); // burnt away below the hit
        ash(game, o.x, o.y + o.len, 4);
      }
      o.char = true;
    }
    redraw(r, x - rad, y - rad, x + rad, y + rad);
  }
  // claws slash through a box: grass and ferns are cut down to stubs, vines are severed, painted plants are cut away
  function cut(game, hb, atk) {
    const r = game.room,
      F = r.flora;
    if (!F || !hb) return;
    const id = atk.floraId || (atk.floraId = Math.random());
    let any = false;
    for (const list of [F.back, F.front]) {
      const [a] = visible(list, hb.x - 24, 0);
      for (let k = a; k < list.length && list[k].x < hb.x + hb.w + 12; k++) {
        const o = list[k];
        if (o.gone || o.cutBy === id || o.x < hb.x - 12) continue;
        if (o.y < hb.y || o.y - 34 > hb.y + hb.h) continue;
        o.cutBy = id;
        o.cut = Math.max(o.cut || 0, 0.4 + Math.random() * 0.25); // share of the height sliced off
        any = true;
        clippings(game, o.x, o.y - 14, o.s, atk.face || 1);
      }
    }
    for (const o of F.vines) {
      if (o.cutBy === id || o.x < hb.x - 4 || o.x > hb.x + hb.w + 4) continue;
      const at = Math.max(hb.y, o.y) - o.y;
      if (at < 0 || at >= o.len || o.y + at > hb.y + hb.h) continue;
      o.cutBy = id;
      for (let k = 0; k < 4; k++) fall(game, o.x, o.y + at + k * 8);
      o.len = ev(Math.max(4, at)); // severed
      any = true;
    }
    if (!atk.floraScar) {
      atk.floraScar = true;
      (r.floraScars || (r.floraScars = [])).push({ kind: "cut", x: hb.x, y: hb.y, w: hb.w, h: hb.h });
      redraw(r, hb.x, hb.y, hb.x + hb.w, hb.y + hb.h);
    }
    return any;
  }
  // repaint the terrain image around a damaged spot (rocks, painted plants and their scars)
  // (queued: flush() repaints the merged area once, at most every few frames, so rapid fire doesn't stutter)
  function redraw(r, x0, y0, x1, y1) {
    if (!r.art) return;
    const q = r.floraDirty;
    if (q) {
      q[0] = Math.min(q[0], x0);
      q[1] = Math.min(q[1], y0);
      q[2] = Math.max(q[2], x1);
      q[3] = Math.max(q[3], y1);
    } else r.floraDirty = [x0, y0, x1, y1, 0];
  }
  function flush(r, dt) {
    const q = r.floraDirty;
    if (!q || (q[4] += dt) < 0.08) return;
    r.floraDirty = null;
    rebakeRegion(r, Math.floor(q[0] / TILE), Math.floor(q[1] / TILE), Math.ceil(q[2] / TILE), Math.ceil(q[3] / TILE));
  }
  function ash(game, x, y, n) {
    for (let k = 0; k < n; k++)
      game.fx.push({ x: x + (Math.random() - 0.5) * 10, y, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 80, a: 0, life: 0.5 + Math.random() * 0.6, s: 2, c: Math.random() < 0.4 ? "#ff9a3a" : "#3a3330" });
  }
  function clippings(game, x, y, kind, face) {
    const C = kind === "burnt" ? FL_COL.burnt : kind === "fern" ? FL_COL.fern : kind === "shroom" ? [[60, 130, 240], [225, 80, 180]] : FL_COL.grass;
    for (let k = 0; k < 4; k++)
      game.fx.push({ x: x + (Math.random() - 0.5) * 12, y: y + (Math.random() - 0.5) * 8, vx: face * (60 + Math.random() * 140), vy: -80 - Math.random() * 120, a: 0, life: 0.5 + Math.random() * 0.4, s: 2, g: 1, c: rgb(C[1 + Math.floor(Math.random() * (C.length - 1))]) });
  }
  function fall(game, x, y) {
    game.fx.push({ x, y, vx: (Math.random() - 0.5) * 40, vy: 20, a: 0, life: 0.8, s: 2, g: 1, c: rgb(FL_COL.thorn.stem) });
  }

  // ---------- moving the grass ----------
  const wind = (x, t) => 2.2 * Math.sin(t * 1.1 + x * 0.012) + 1.1 * Math.sin(t * 2.3 + x * 0.041) + 3 * Math.max(0, Math.sin(t * 0.37 - x * 0.004)) ** 6;
  function visible(list, cx, pad) {
    // index range of items (sorted by x) inside the view
    let lo = 0,
      hi = list.length;
    const a = cx - pad;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (list[m].x < a) lo = m + 1;
      else hi = m;
    }
    let e = lo;
    const b = cx + VW + pad;
    while (e < list.length && list[e].x <= b) e++;
    return [lo, e];
  }
  function update(r, game, dt) {
    const F = r.flora;
    if (!F) return;
    flush(r, dt);
    const p = game.p,
      t = game.t,
      cx = game.cam.x,
      cy = game.cam.y;
    // bodies that bend the grass: the marine (wider while dashing) and the bugs
    const bodies = [];
    if (p.downT <= 0) bodies.push({ x: p.x + p.w / 2, y: p.y + p.h, R: p.dashT > 0 ? 40 : 22, vx: p.vx, k: p.dashT > 0 ? 1.6 : 1 });
    for (const e of r.enemies || []) if (e.hp > 0 && e.x !== undefined) bodies.push({ x: e.x + e.w / 2, y: e.y + e.h, R: e.w * 0.6 + 6, vx: 0, k: 0.8 });
    const slam = p.recT > 0 && F.prevRec <= 0;
    F.prevRec = p.recT;
    const step = (o, yTop) => {
      let target = wind(o.x, t);
      for (const b of bodies) {
        const dx = o.x - b.x;
        if (Math.abs(dx) < b.R && b.y > yTop - 6 && b.y < o.y + 20) {
          target += Math.sign(dx || 1) * (1 - Math.abs(dx) / b.R) * FLORA.push * b.k + b.vx * 0.006;
          o.V += Math.sign(b.vx) * Math.min(Math.abs(b.vx), 500) * 0.05; // brushed aside the way he moves
        }
      }
      if (slam) {
        const d = Math.hypot(o.x - (p.x + p.w / 2), o.y - (p.y + p.h));
        if (d < 170) o.V += Math.sign(o.x - (p.x + p.w / 2) || 1) * (1 - d / 170) * 220;
      }
      o.V += (FLORA.spring * (target - o.L) - FLORA.damp * o.V) * dt;
      o.L += o.V * dt;
    };
    for (const list of [F.back, F.front]) {
      const [a, b] = visible(list, cx, 64);
      for (let k = a; k < b; k++) {
        const o = list[k];
        if (o.ember > 0) o.ember -= dt;
        if (o.y > cy - 40 && o.y < cy + VH + 40) step(o, o.y - 30);
      }
    }
    const [a, b] = visible(F.vines, cx, 64);
    for (let k = a; k < b; k++) {
      const o = F.vines[k];
      if (o.y + o.len < cy || o.y > cy + VH) continue;
      // vines: wind, and swept aside when something passes through them
      let target = wind(o.x, t) * 0.8;
      for (const bd of bodies) {
        const dx = o.x - bd.x;
        if (Math.abs(dx) < 18 && bd.y > o.y && bd.y - 70 < o.y + o.len) target += Math.sign(dx || 1) * (1 - Math.abs(dx) / 18) * 10 * bd.k;
      }
      o.V += (60 * (target - o.L) - 4 * o.V) * dt;
      o.L += o.V * dt;
    }
  }

  // ---------- drawing ----------
  function drawTufts(g, list, cx, cy, t = 0) {
    const [a, b] = visible(list, cx, 32);
    for (let k = a; k < b; k++) {
      const o = list[k];
      if (o.y < cy - 10 || o.y - 60 > cy + VH) continue;
      if (o.gone) continue;
      const img = sprites[o.s][o.v][clamp(Math.round(o.L / 2) + 4, 0, 8)];
      if (o.cut) {
        // cut down to stubs: only the lower part of the tuft is drawn
        const keep = Math.max(4, Math.round(((img.height - 2) * (1 - o.cut)) / 2) * 2),
          sy0 = img.height - 2 - keep;
        g.drawImage(img, 0, sy0, img.width, keep + 2, o.x - img.width / 2, o.y - keep, img.width, keep + 2);
        continue;
      }
      if (o.ember > 0) {
        // glowing embers on freshly burnt stalks, fading out
        const e = Math.min(1, o.ember / 2);
        drawGlow(g, o.x, o.y - 8, 10, [255, 120, 40], 0.6 * e);
        g.fillStyle = "#ff8a2a";
        g.globalAlpha = e * (0.6 + 0.4 * Math.sin(t * 9 + o.x));
        g.fillRect(ev(o.x - 4), ev(o.y - 10), 2, 2);
        g.fillRect(ev(o.x + 2), ev(o.y - 14), 2, 2);
        g.globalAlpha = 1;
      }
      if (img.shroom) drawGlow(g, o.x, o.y - 12, 40, img.tips[0][2], 0.28 + 0.1 * Math.sin(t * FLORA.glowPulse + o.x * 0.07)); // light pool on the cave
      g.drawImage(img, o.x - img.width / 2, o.y - img.height + 2);
      if (img.tips && img.tips.length) {
        // bioluminescent tips, breathing slowly
        const pulse = 0.7 + 0.3 * Math.sin(t * FLORA.glowPulse + o.x * 0.05);
        for (const [dx, dy, col, a2] of img.tips) drawGlow(g, o.x + dx, o.y + 2 + dy, img.shroom ? 16 : 10, col, a2 * pulse);
      }
    }
  }
  // One long straight vine, painted once (and once more charred). drawBack() copies it in stretches that lean the same way,
  // instead of drawing every vine block by block each frame. The glowing pods are added on top.
  const strips = [];
  function vineStrip(char) {
    const n = char ? 1 : 0;
    if (strips[n]) return strips[n];
    const c = document.createElement("canvas");
    c.width = 24; // the stem is at x = 10
    c.height = 1024; // vines are at most about 160 px long
    const q = c.getContext("2d");
    for (let y = 0; y < 1000; y += 2) vineDot(q, 10, y + 8, y, char ? 0.3 : 1, false, false, true);
    return (strips[n] = c);
  }
  function drawBack(g, r, t, cx, cy) {
    const F = r.flora;
    if (!F) return;
    const [a, b] = visible(F.vines, cx, 32);
    for (let k = a; k < b; k++) {
      const o = F.vines[k];
      if (o.y + o.len < cy || o.y > cy + VH) continue;
      // thick thorny vines: a cliff vine lies against the rock and only stirs a little; a hanging vine swings freely
      const amp = o.wall ? 0.6 : 1;
      const strip = vineStrip(o.char),
        pods = [];
      let sx = 0,
        runX = 0, // the stretch being gathered: its lean and its top
        runY = 0;
      const copy = (y1) => y1 > runY && g.drawImage(strip, 0, runY + 8, 24, y1 - runY, o.x + runX - 10, o.y + runY, 24, y1 - runY);
      for (let y = 0; y < o.len; y += 2) {
        const q = y / o.len;
        sx = o.wall
          ? ev((o.L * q * q + Math.sin(t * 1.3 + o.ph + y * 0.04) * q * 1.5) * amp + Math.sin(y * 0.09 + o.ph) * 2)
          : ev(o.L * q * q + Math.sin(t * 1.7 + o.ph + y * 0.05) * q);
        if (sx !== runX) {
          copy(y);
          runX = sx;
          runY = y;
        }
        if (y % 46 === 26) pods.push(o.x + sx + (Math.floor(y / 46) % 2 ? 4 : -4), o.y + y);
      }
      copy(o.len);
      for (let i = 0; i < pods.length; i += 2) vinePod(g, pods[i], pods[i + 1], o.char ? 0.3 : 1);
      // a hooked thorn cluster at the tip
      g.fillStyle = vcol("thorn", 1);
      g.fillRect(o.x + sx, o.y + o.len, 4, 2);
      g.fillRect(o.x + sx - 2, o.y + o.len + 2, 2, 2);
      g.fillRect(o.x + sx + 4, o.y + o.len + 2, 2, 2);
      g.fillStyle = vcol("tip", 1);
      g.fillRect(o.x + sx - 2, o.y + o.len + 4, 2, 2);
      g.fillRect(o.x + sx + 4, o.y + o.len + 4, 2, 2);
    }
    drawTufts(g, F.back, cx, cy, t);
  }
  function drawFront(g, r, t, cx, cy) {
    if (r.flora) drawTufts(g, r.flora.front, cx, cy, t);
  }
  function drawAir(g, r, t, cx, cy) {
    if (!r.flora) return;
    // fireflies: a few blinking lights drifting in open air
    const N = 128;
    for (let b = Math.floor(cy / N); b <= Math.floor((cy + VH) / N); b++)
      for (let a = Math.floor(cx / N); a <= Math.floor((cx + VW) / N); a++) {
        const h = hsh(a * 7919 + b * 104729 + 5);
        if ((h % 1000) / 1000 > FLORA.fireflies) continue;
        const x = a * N + ((h >> 4) % N) + Math.sin(t * 0.6 + h) * 22,
          y = b * N + ((h >> 12) % N) + Math.sin(t * 0.8 + h * 1.3) * 14;
        if (tileAt(r, Math.floor(x / TILE), Math.floor(y / TILE)) !== 0) continue;
        const on = Math.max(0, Math.sin(t * 1.2 + (h % 97))) ** 3;
        if (on < 0.05) continue;
        drawGlow(g, x, y, 16, FL_COL.firefly, on * 0.9);
        g.globalAlpha = on;
        g.fillStyle = rgb(FL_COL.firefly);
        g.fillRect(ev(x), ev(y), 2, 2);
        g.globalAlpha = 1;
      }
  }
  function drawFore(g, r, t, cx, cy) {
    const F = r.flora;
    if (!F) return;
    // falling leaves (scroll a little faster than the level), only where there is open air behind them
    for (let k = 0; k < 12; k++) {
      const h = hsh(k * 131 + 9),
        sp = 18 + (h % 20),
        sx = ((((h % 1200) - cx * 1.15 + Math.sin(t * 0.9 + k) * 30) % 1000) + 1000) % 1000 - 20,
        sy = ((((h >> 11) % 700) + t * sp - cy * 1.15) % 620 + 620) % 620 - 40;
      if (tileAt(r, Math.floor((sx + cx) / TILE), Math.floor((sy + cy) / TILE)) !== 0) continue;
      const flip = Math.sin(t * 3 + k) > 0;
      g.fillStyle = rgb(FL_COL.leaf[0]);
      g.fillRect(ev(sx), ev(sy), flip ? 4 : 2, flip ? 2 : 4);
      g.fillStyle = rgb(FL_COL.leaf[1]);
      g.fillRect(ev(sx), ev(sy), 2, 2);
    }
  }
  return { build, bake, update, drawBack, drawFront, drawAir, drawFore, burn, cut, FL_COL };
})();
