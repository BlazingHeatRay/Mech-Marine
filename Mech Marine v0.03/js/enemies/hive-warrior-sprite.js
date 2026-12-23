/*
 * hive-warrior-sprite.js — draws and animates the hive's bugs (design picked from concept rounds, Dec 18):
 *   HiveWarrior  ground bug "H4": a yellow diamond body crowned with black blades, a striped abdomen hooked
 *                down and forward under the body, ant jaws, one big eye, two scythe claws
 *   HiveGunner   the same body with an energy blaster on each arm, glowing red: a ranged enemy
 *   HiveWasp     flyer "V1": head and big blaster on top, black back blades, blade-framed wasp wings swept back,
 *                the striped abdomen hanging and curled forward under it
 *   HiveKnight   (bottom of the file) the earlier upright warrior design, scaled up to the marine's size and
 *                standing more upright, with a red blaster on one arm and a scythe blade on the other
 * Colours: yellow (living bug), black (bolted-on armour), yellow lights; red only on blasters.
 * Jungle variants (camo: true) add ragged green camo cloth and grey/green daubs on the black armour (jungle-camo.js).
 * It must never look like a spider: ant jaws, bent antennae, abdomen with a sting, few legs.
 *
 * Aimed fire (Dec 21): "aim" (the wind-up) and "shoot" take one more number, the aim step: how far up (+) or down (-) the
 * barrel points, in steps of AIM_STEP degrees. Each step is its own painted picture.
 *
 * Every frame is painted once from plates (plate-painter.js) the first time it is shown, then kept.
 * Poses are a small set of numbers (see rest()); each animation in POSES changes them over time (k = 0..1).
 */
// The animations a bug shows first: warm() paints these before the rest (used by room-cache.js and bomber-sprite.js).
const WARM_FIRST = ["idle", "walk", "fly", "hover", "alert", "scream", "run", "aim", "shoot"];

const AIM_STEP = 22.5; // degrees between two barrel pictures
// The aim steps warm() paints ahead of time, likeliest first. They cover each kind's "tilt" in enemies.js.
const AIM_WARM = { gunner: [1, -1, 2, -2], wasp: [-1, -2, 1, -3, 2, -4], knight: [1, -1, 2, -2, 3, 4, -3] };
const AIMED = { aim: 1, shoot: 1 }; // the animations where the barrel follows the aim

function makeHiveBug(V) {
  const SCALE = 0.5;
  // ===== Colours. Each list runs: bright edge, light, base, shadow, deep shadow =====
  const YEL = ["#fff2a6", "#ffd23c", "#f0b419", "#b37810", "#6a430c"],
    FYEL = ["#c9a24a", "#b08530", "#8f6620", "#654515", "#3e2a0e"],
    BLK = ["#6c6a70", "#34333a", "#1f1e24", "#141318", "#0a0a0d"],
    FBLK = ["#3c3b42", "#232228", "#17161b", "#0f0e12", "#08080a"],
    EYE = ["#fffde0", "#fff27a", "#ffd23c", "#c98a12", "#7a4a0a"],
    DEADEYE = ["#5e663e", "#4a5231", "#3a4127", "#2c321e", "#1f2416"],
    FLASH = ["#ffffff", "#ffe2d8", "#ff7a5c", "#ff3b2e", "#b3160e"],
    WING = ["#fffbe0", "#fff0b0", "#f6dc8a", "#cdb060", "#8a7438"],
    FWING = ["#d9c992", "#c4b076", "#a89458", "#7c6a3a", "#4e4224"];
  const LIGHT = "#fff27a", OFF = "#4a3f1c", RED = "#ff3b2e", HOTRED = "#ffd6c8", OFFRED = "#3e1a14",
    L_YEL = "255,206,40", L_RED = "255,60,40";
  const D = Math.PI / 180, TAU = Math.PI * 2,
    mix = (a, b, k) => a + (b - a) * k,
    ease = (k) => k * k * (3 - 2 * k),
    ramp = (k, a, b) => ease(clamp((k - a) / (b - a), 0, 1)),
    sin = (k) => Math.sin(k * TAU);

  const P = makePlatePainter(220, 170, 110, 125);
  const { at, patch, line, dot, mark, texture } = P,
    C = makeCamo(P, V.camo, [BLK], [FBLK]), // jungle variant: cloth and armour daubs (jungle-camo.js)
    plate = C.plate;
  // ---- surface detail (always in the plate's own colour range, so it stays two-colour) ----
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };
  // pits and flecks scattered over the last plate; the same every frame
  function speckle(seed, n, x0, y0, x1, y1, cols) {
    for (let i = 0; i < n; i++) {
      const h = hash(seed * 977 + i * 131), x = x0 + ((h & 255) / 255) * (x1 - x0), y = y0 + (((h >>> 8) & 255) / 255) * (y1 - y0), c = cols[(h >>> 16) % cols.length];
      (h >>> 20) % 3 ? dot(x, y, c) : line(x, y, x + 2, y + 1, c);
    }
  }
  const rivet = (x, y, c = BLK) => { dot(x, y, c[0]); dot(x + 1, y + 1, c[4]); };
  let G = 1, E = 1; // how bright the bug's own lights / the machine lights are in the frame being painted
  const lit = () => (G > 0.25 ? LIGHT : OFF),
    redLit = () => (E > 0.3 ? RED : OFFRED),
    glow = (x, y, r, c, a) => P.glow(x, y, r * SCALE, c, a * (c === L_RED ? E : G));
  const S = (pts, k = 1) => pts.map(([x, y]) => [x * k, y * k]);

  // ===== Parts (all coordinates in "units": 1 unit = half a game pixel) =====
  // a long angular blade: wide root, sharp tip, one lit edge
  function shard(x, y, a, L, w, c = BLK, glint = true) {
    at(x, y, a * D, () => {
      plate([[0, -w], [L * 0.4, -w * 0.75], [L, 0], [L * 0.35, w * 0.8], [0, w]], c, { l: 1, d: 2 });
      if (glint) line(L * 0.15, -w * 0.35, L * 0.6, -w * 0.15, lit());
      if (L > 20) {
        line(L * 0.32, -w * 0.7, L * 0.3, w * 0.7, c[4]); // plate seam
        line(L * 0.33, -w * 0.6, L * 0.31, w * 0.6, c[0]);
        rivet(L * 0.12, w * 0.3, c);
        line(L * 0.45, w * 0.35, L * 0.7, w * 0.15, c[3]); // scratch
      }
    });
  }
  // a spike leg from the hip to the foot (it stretches a little rather than bending: stylized)
  function leg(hx, hy, fx, fy, near) {
    const a = Math.atan2(fy - hy, fx - hx), L = Math.hypot(fx - hx, fy - hy);
    shard(hx, hy, a / D, L, near ? 4 : 5, near ? BLK : FBLK, false);
    at(hx, hy, a, () => {
      const c = near ? BLK : FBLK;
      for (const q of [0.3, 0.55]) line(L * q, -3, L * q, 3, c[0]); // joint rings
    });
  }
  function scythe(x, y, a, k, near) {
    at(x, y, a * D, () => {
      plate(S([[-4, -5], [12, -8], [26, -4], [34, 8], [36, 22], [26, 10], [14, 5], [-4, 5]], k), near ? BLK : FBLK, { l: 1, d: 1 });
      line(4 * k, 4 * k, 18 * k, 4 * k, lit());
      line(18 * k, 4 * k, 30 * k, 12 * k, lit());
      const c = near ? BLK : FBLK;
      for (const q of [8, 14, 20]) dot(q * k, 5 * k, c[4]); // notches along the edge
      line(4 * k, -3 * k, 20 * k, -4 * k, c[0]); // bright spine
      line(10 * k, 0, 22 * k, 1 * k, c[3]);
      rivet(1 * k, 0, c);
    });
  }
  function gun(x, y, a, k, near, fire) {
    at(x, y, a * D, () => {
      const c = near ? BLK : FBLK;
      plate(S([[-4, -6], [10, -8], [24, -6], [26, -3], [26, 4], [10, 6], [-4, 5]], k), c, { l: 1, d: 1 });
      line(0, -4 * k, 9 * k, -5 * k, c[0]);
      for (const q of [2, 5]) line(q * k, 1 * k, q * k, 4 * k, c[4]); // vents
      rivet(8 * k, 3 * k, c);
      plate(S([[24, -3], [36, -3], [36, 3], [24, 3]], k), c, { l: 1, d: 1 });
      line(26 * k, -2 * k, 33 * k, -2 * k, c[0]);
      for (const q of [11, 16, 21]) patch(S([[q, -5], [q + 2, -5], [q + 2, 4], [q, 4]], k), redLit());
      patch(S([[33, -2.5], [37, -2.5], [37, 2.5], [33, 2.5]], k), fire > 0 ? HOTRED : redLit());
      glow(18 * k, 0, 14, L_RED, near ? 0.45 : 0.25);
      glow(36 * k, 0, 12, L_RED, near ? 0.6 : 0.3);
      if (near) mark("muzzle", 38 * k, 0);
      if (fire > 0) {
        const f = 0.5 + fire;
        plate(S([[36, -4], [41 + 6 * f, -11 * f], [44 + 5 * f, -4], [53 + 13 * f, -3 * f], [58 + 15 * f, 0], [53 + 13 * f, 3 * f],
          [44 + 5 * f, 4], [41 + 6 * f, 11 * f], [36, 4]], k), FLASH, { l: 2, d: 1, ink: false });
        glow(46 * k, 0, 36, L_RED, fire * 1.3);
      }
    });
  }
  // an arm: short yellow upper arm, then the weapon. arm = { a1, wa } in degrees (0 = forward, 90 = down)
  function arm(x, y, A, L1, near, k, fire) {
    const ex = x + Math.cos(A.a1 * D) * L1, ey = y + Math.sin(A.a1 * D) * L1;
    at(x, y, A.a1 * D, () => plate([[-4, -4], [L1, -3], [L1 + 3, 3], [-4, 4]], near ? YEL : FYEL, { l: 1, d: 1 }));
    if ((near ? V.near : V.far) === "claw") scythe(ex, ey, A.wa, k, near);
    else gun(ex, ey, A.wa, k, near, fire);
  }
  // head: ant jaws that open sideways, yellow skull, black helmet, one bent antenna, a cluster of hexagon eyes
  function head(s, k) {
    for (const [m, c, j] of [[-1, FBLK, -s.jaw], [1, BLK, s.jaw]])
      at(12 * k, 3 * k, j, () =>
        plate(S([[-2, -2], [8, -2], [10, -6], [13, -2], [16, -7], [24, -9], [20, 0], [-2, 3]].map(([a, b]) => [a, b * m]), k), c, { l: 1, d: 1 }));
    if (s.jaw > 0.3) {
      patch(S([[12, -3], [22, -3], [22, 6], [12, 6]], k), lit());
      glow(17 * k, 1, 10, L_YEL, 0.5 * s.jaw);
    }
    plate(S([[-10, -8], [4, -12], [16, -8], [20, 0], [14, 7], [-6, 7], [-12, 0]], k), YEL, { l: 2, d: 2 });
    speckle(61, 6, -8 * k, 0, 12 * k, 6 * k, [YEL[3], YEL[1]]);
    line(-8 * k, 4 * k, 10 * k, 5 * k, YEL[3]); // jaw ridge
    plate(S([[-14, -4], [-24, -18], [-4, -14], [8, -15], [18, -10], [6, -8], [-4, -4]], k), BLK, { l: 1, d: 2, cast: 1 });
    line(-12 * k, -8 * k, 8 * k, -12 * k, BLK[0]); // helmet edge
    line(-4 * k, -14 * k, -2 * k, -5 * k, BLK[4]); // seam
    for (const [a, b] of [[-10, -6], [2, -12], [12, -10]]) rivet(a * k, b * k);
    at(2 * k, -12 * k, -1.2 - s.ant, () => {
      plate([[0, -1.5], [12 * k, -1.2], [12 * k, 1.2], [0, 1.5]], BLK, { l: 1, d: 1 });
      at(12 * k, 0, 1.3 + s.ant * 1.5, () => {
        plate([[0, -1.3], [14 * k, -0.5], [14 * k, 1.3], [0, 1.3]], BLK, { l: 1, d: 1 });
        patch([[12 * k, -2], [16 * k, -2], [16 * k, 2], [12 * k, 2]], E > 0.3 ? LIGHT : OFF);
        glow(14 * k, 0, 8, L_YEL, 0.4);
      });
    });
    // eyes: a cluster of glowing hexagons (same as the knight's); the dark facet slides as it looks around
    const ex = 6 * k, ey = -3 * k,
      hex = (x, y, r) => [0, 1, 2, 3, 4, 5].map((j) => [x + Math.cos(j * Math.PI / 3) * r, y + Math.sin(j * Math.PI / 3) * r]),
      HEX = [[-3.4, -0.6], [3.6, -4.6], [3.6, 3.4]], // three big facets: smaller ones blur together at this size
      dark = clamp(Math.round(1 + s.look), 0, 2);
    at(ex, ey, 0, () => HEX.forEach(([x, y], j) => {
      plate(hex(x * k, y * k, 4.4 * k), G > 0.25 ? EYE : DEADEYE, { l: 1, d: 1 });
      if (G > 0.25) {
        dot((x - 1.4) * k, (y - 1.4) * k, "#fffde0"); // glint
        if (j === dark) patch(S([[x - 0.5, y - 0.5], [x + 2, y - 0.5], [x + 2, y + 2], [x - 0.5, y + 2]], k), "#3a2408"); // pseudopupil
      }
    }));
    glow(ex, ey, 14, L_YEL, 0.6);
  }
  // striped abdomen: rings curling by `turn` degrees each, black sting at the tip
  function curl(x, y, a0, turn, R, Lg) {
    const J = [];
    let px = x, py = y, a = a0 * D;
    for (let i = 0; i < R.length; i++) {
      J.push([px, py, a]);
      px += Math.cos(a) * Lg[i];
      py += Math.sin(a) * Lg[i];
      a += turn * D;
    }
    at(px, py, a, () => plate([[-2, -3], [10, 0], [-2, 3]], BLK, { l: 1, d: 1 }));
    for (let i = R.length - 1; i >= 0; i--) {
      const [jx, jy, ja] = J[i], r = R[i], l = Lg[i];
      at(jx, jy, ja, () => {
        plate([[-3, -r], [l + 2, -r * 0.85], [l + 3, r * 0.85], [-3, r]], YEL, { l: 1, d: 2, cast: 1 });
        patch([[l * 0.65, -r - 2], [l + 4, -r - 2], [l + 4, r + 2], [l * 0.65, r + 2]], BLK[2]);
        line(l * 0.65, -r, l * 0.65, r, BLK[0]); // edge of the band
        line(1, -r * 0.7, l * 0.5, -r * 0.6, YEL[0]); // shine along the ring
        speckle(i * 7 + 3, 3, 1, -r * 0.4, l * 0.55, r * 0.7, [YEL[3], YEL[4]]);
        if (i === 0) {
          patch([[0, -r * 0.4], [l * 0.35, -r * 0.4], [l * 0.35, r * 0.4], [0, r * 0.4]], lit());
          glow(l * 0.2, 0, 9, L_YEL, 0.35);
        }
      });
    }
  }
  // a blade-framed wasp wing: see-through pane edged with black, plus a black blade along the front
  function wing(x, y, a, L, near) {
    at(x, y, a * D, () => {
      plate([[0, -4], [L * 0.5, -9], [L, -2], [L * 0.6, 6], [0, 4]], near ? WING : FWING, { l: 1, d: 1, alpha: near ? 0.5 : 0.6 });
      line(0, -4, L * 0.5, -9, BLK[2]);
      line(L * 0.5, -9, L, -2, BLK[2]);
      const v = near ? "#6a5420" : "#4e3e18";
      line(4, 0, L * 0.8, -1, v); // veins
      line(L * 0.25, -6, L * 0.3, 4, v);
      line(L * 0.5, -8, L * 0.55, 4, v);
      line(L * 0.2, 2, L * 0.6, 3, v);
      patch([[L * 0.62, -7], [L * 0.74, -6], [L * 0.72, -3], [L * 0.62, -4]], BLK[2]); // dark spot near the tip
    });
    shard(x, y, a - 12, L * 0.75, 3, near ? BLK : FBLK, false);
  }

  // ===== Putting it together =====
  // Ground bug: the body (diamond, blades, abdomen, head, arms) hangs off its centre at (s.x, -s.y), tipped by
  // s.pitch; legs run from hips on the body to feet on the ground.
  const BLADES = [[-20, -3, -150, 38], [-12, -11, -130, 48], [-4, -19, -108, 54], [6, -17, -80, 44], [14, -9, -60, 32]];
  function ground(s) {
    const c = Math.cos(s.pitch), n = Math.sin(s.pitch),
      on = (x, y) => [s.x + x * c - y * n, -s.y + x * n + y * c],
      body = (fn) => at(s.x, -s.y, s.pitch, fn),
      legTo = (hx, hy, i, near) => leg(...on(hx, hy), s.feet[i].x, -s.feet[i].y, near);
    legTo(2, 9, 0, false);
    legTo(2, 9, 1, false);
    body(() => arm(18, 3, s.far, 6, false, 0.75, s.fire));
    body(() => {
      plate([[-26, 1], [0, -23], [26, 1], [0, 23]], YEL, { l: 2, d: 2 });
      line(-24, 1, 24, 1, YEL[3]);
      line(0, -20, 0, 20, YEL[3]); // facet ridges
      line(1, -18, 1, -2, YEL[1]);
      line(-12, 12, 12, 12, YEL[3]);
      speckle(11, 14, -16, -12, 16, 16, [YEL[3], YEL[4], YEL[1]]);
      // jungle camo: a ragged cloth mantle over the top of the body; the blades poke through it
      C.cloth([[-22, -2], [-12, -13], [0, -25], [12, -13], [20, -3]], { hang: [0, 1], len: 9, n: 6, folds: [[-9, -9, -11, 3], [5, -13, 7, 1]],
        holes: [[[-4, -10], [0, -12], [1, -7], [-3, -6]], [[8, -5], [12, -6], [11, -2]]], under: YEL[2] });
      for (const [x, y, a, L] of BLADES) shard(x, y, a + (a + 105) * s.bristle, L * (1 + s.bristle * 0.15), 6);
      curl(-20, 5, s.curl[0], s.curl[1], [10, 9, 7.5, 6], [10, 10, 9, 8]);
    });
    legTo(-8, 15, 3, true);
    legTo(8, 15, 2, true);
    body(() => {
      at(24, -5, s.head, () => head(s, 0.85));
      arm(18, 7, s.near, 8, true, 0.85, s.fire);
    });
  }
  // Wasp: body centre at (s.x, -s.y), tipped by s.pitch; wings beat at s.wing
  function wasp(s) {
    at(s.x, -s.y, s.pitch, () => {
      wing(-8, -10, s.wing - 30, 64, false);
      for (const [a, L] of [[-170, 30], [-150, 36], [160, 24]]) shard(-8, -2, a, L, 5);
      plate([[-12, -12], [12, -14], [16, 4], [6, 16], [-10, 14], [-16, 0]], YEL, { l: 2, d: 2 });
      speckle(21, 10, -10, -8, 12, 12, [YEL[3], YEL[4], YEL[1]]);
      line(-12, 2, 14, 2, YEL[3]);
      C.cloth([[-16, 0], [-13, -13], [2, -16], [13, -15], [17, 1]], { hang: [0, 1], len: 8, n: 5, folds: [[-6, -12, -8, 4], [6, -13, 7, 3]],
        holes: [[[0, -9], [5, -10], [4, -5], [0, -5]]], under: YEL[2] }); // jungle camo
      leg(6, 16, 6 + s.feet[0].x, 16 + 18 + s.feet[0].y, true);
      curl(-4, 12, s.curl[0], s.curl[1], [11, 10, 8.5, 6.5], [11, 11, 10, 9]);
      wing(-2, -14, s.wing, 68, true);
      at(18, -18, s.head, () => head(s, 0.8));
      gun(12, -4, s.near.wa, 1.15, true, s.fire);
    });
  }
  function build(s) {
    C.begin(SCALE);
    G = s.g;
    E = s.e;
    (V.wings ? wasp : ground)(s);
    return P.finish(s.flash || 0);
  }

  // ===== Poses =====
  // Feet (ground bugs), in order: far front, far back, near front, near back; x from the centre, y = lift
  const STAND = [14, -10, 18, -20];
  const NEAR = V.near === "claw" ? { a1: 50, wa: 30 } : { a1: 50, wa: -4 },
    FAR = V.far === "claw" ? { a1: 70, wa: 16 } : { a1: 70, wa: -20 };
  const rest = () => ({
    x: 0,
    y: V.wings ? 46 : 43, // body centre height
    pitch: 0,
    head: 0,
    look: 0.3,
    jaw: 0.2,
    ant: 0,
    bristle: 0, // blades flaring out (alert)
    curl: V.wings ? [95, -42] : [110, -40], // where the abdomen points and how hard it curls
    near: { ...NEAR },
    far: { ...FAR },
    feet: STAND.map((x) => ({ x, y: 0 })),
    wing: -100,
    fire: 0,
    g: 1,
    e: 1,
  });
  // legs step in diagonal pairs. reach = half a stride, lift = how high feet come up, down = share on the ground
  function gait(s, k, reach, lift, down) {
    [0, 0.5, 0.5, 0].forEach((o, i) => {
      const u = (k + o + 1) % 1, f = s.feet[i];
      if (u < down) f.x += reach - (2 * reach * u) / down;
      else {
        const v = (u - down) / (1 - down);
        f.x += -reach + 2 * reach * ease(v);
        f.y = Math.sin(v * Math.PI) * lift;
      }
    });
  }
  const WALK = { reach: 7, down: 0.6 }, RUN = { reach: 16, down: 0.4 }, // (Dec 21: a longer, bounding stride: 180 px/s without sliding feet)
    BACK = { reach: 12, down: 0.55 };
  const swingArms = (s, k, amt) => {
    s.near.a1 += sin(k) * amt;
    s.near.wa += sin(k - 0.1) * amt;
    s.far.a1 -= sin(k) * amt;
    s.far.wa -= sin(k - 0.1) * amt;
  };
  const POSES = {
    idle(k) {
      const s = rest(), b = sin(k * 2);
      s.y += b * 1.2;
      s.look = 0.3 + sin(k) * 0.6;
      s.head = sin(k - 0.05) * 0.05;
      s.ant = sin(k * 3) * 0.06;
      s.jaw = 0.2 + 0.25 * ramp(k, 0.3, 0.36) * (1 - ramp(k, 0.42, 0.5));
      s.curl[0] += sin(k * 2 - 0.15) * 4;
      s.curl[1] += sin(k - 0.2) * 3;
      s.near.wa += sin(k * 2 - 0.1) * 6 - 20 * ramp(k, 0.62, 0.68) * (1 - ramp(k, 0.72, 0.8));
      s.far.wa += sin(k * 2 - 0.3) * 6;
      s.bristle = 0.04 * b;
      s.g = 0.85 + 0.15 * b;
      return s;
    },
    walk(k) {
      const s = rest();
      gait(s, k, WALK.reach, 6, WALK.down);
      s.y += sin(k * 2) * 1.3;
      s.pitch = sin(k * 2 + 0.2) * 0.03;
      s.head = sin(k * 2 - 0.15) * 0.05;
      swingArms(s, k, 7);
      s.curl[0] += sin(k * 2 - 0.2) * 5;
      return s;
    },
    // low and fast, leaning in, weapons pulled back
    run(k) {
      const s = rest();
      gait(s, k, RUN.reach, 12, RUN.down);
      s.y = 40 + sin(k * 2) * 3.5;
      s.pitch = 0.14 + sin(k * 2 + 0.2) * 0.04;
      s.head = -0.12;
      s.jaw = 0.45;
      s.near.a1 = 30; s.near.wa = (V.near === "claw" ? -10 : -10) + sin(k) * 8;
      s.far.a1 = 50; s.far.wa = -20 - sin(k) * 8;
      s.bristle = -0.1;
      s.curl = [120, -48 + sin(k * 2) * 4];
      return s;
    },
    // backing away with its weapons still on you (gunner, Dec 21)
    back(k) {
      const s = rest();
      gait(s, 1 - k, BACK.reach, 8, BACK.down);
      s.y += sin(k * 2) * 1.6 - 2;
      s.pitch = -0.06;
      s.bristle = 0.15;
      s.jaw = 0.35;
      s.curl[0] += sin(k * 2) * 5;
      return s;
    },
    // winding up a shot (Dec 21): braces low, blades up, coils brightening; the growing glow is drawn by enemies.js
    aim(k) {
      const s = rest(), u = ease(k);
      s.y -= u * 4;
      s.x = -u * 2;
      s.near.a1 -= u * 6; s.far.a1 -= u * 6;
      s.bristle = u * 0.22 + (k > 0.6 ? sin(k * 14) * 0.03 : 0);
      s.jaw = 0.2 + u * 0.3;
      s.e = 1 + u * 1.4;
      return s;
    },
    // cut off from the hive (its knight has just died): sags, sways, lights stuttering
    stun(k) {
      const s = rest();
      s.y -= 9;
      s.x = sin(k) * 1.5;
      s.pitch = 0.1 + sin(k) * 0.05;
      s.head = 0.3 + sin(k - 0.1) * 0.12;
      s.jaw = 0.1;
      s.ant = -0.7 + sin(k * 2) * 0.1;
      s.bristle = -0.18;
      s.near.a1 = 80; s.near.wa = 62 + sin(k) * 6;
      s.far.a1 = 88; s.far.wa = 58;
      s.g = Math.floor(k * 12) % 4 === 0 ? 0.2 : 0.55;
      s.e = Math.floor(k * 12) % 3 === 0 ? 0.1 : 0.5;
      return s;
    },
    // it has seen you: crouch, rear up with blades flared and weapons high, scream, settle
    alert(k) {
      const s = rest(),
        dip = ramp(k, 0, 0.14) * (1 - ramp(k, 0.16, 0.3)),
        up = ramp(k, 0.16, 0.32) * (1 - ramp(k, 0.8, 0.98)),
        shake = up > 0.95 ? sin(k * 18) : 0;
      s.y += up * 8 - dip * 6;
      s.x = -up * 4;
      s.pitch = -up * 0.35 + dip * 0.12;
      s.head = -up * 0.2 + shake * 0.04;
      s.jaw = 0.2 + up * 0.8;
      s.bristle = up * 0.35 + shake * 0.03;
      s.ant = -up * 0.25;
      s.near.a1 -= up * 25; s.near.wa -= up * 30 + shake * 6;
      s.far.a1 -= up * 35; s.far.wa -= up * 35;
      s.feet[0].x += up * 6; s.feet[0].y = up * 10;
      s.feet[2].x += up * 4; s.feet[2].y = up * 8;
      s.curl[1] -= up * 10;
      s.g = 1 + up * 0.6;
      s.e = 1 + up * 0.4;
      return s;
    },
    // claw attack (Dec 19): rears back with both scythes raised, then lunges and chops down, near claw first
    slash(k) {
      const s = rest(),
        wind = ramp(k, 0, 0.3) * (1 - ramp(k, 0.32, 0.42)),
        hit = ramp(k, 0.32, 0.44) * (1 - ramp(k, 0.62, 1)),
        hit2 = ramp(k, 0.38, 0.5) * (1 - ramp(k, 0.68, 1));
      s.x = -wind * 4 + hit * 9;
      s.y += wind * 4 - hit * 3;
      s.pitch = -wind * 0.3 + hit * 0.22;
      s.head = -wind * 0.15 + hit * 0.1;
      s.jaw = 0.2 + wind * 0.5 + hit * 0.6;
      s.bristle = wind * 0.35 - hit * 0.05;
      s.near.a1 = NEAR.a1 - wind * 90 + hit * 20; s.near.wa = NEAR.wa - wind * 120 + hit * 60;
      s.far.a1 = FAR.a1 - wind * 95 + hit2 * 15; s.far.wa = FAR.wa - wind * 110 + hit2 * 70;
      s.feet[2].x += hit * 6; s.feet[0].x += hit * 5;
      s.curl[1] -= wind * 8;
      s.g = 1 + hit * 0.5;
      return s;
    },
    // crouches low with its claws cocked back, then springs (the enemy code launches it when this ends)
    pounce(k) {
      const s = rest(), crouch = ramp(k, 0, 0.6), spring = ramp(k, 0.6, 1);
      s.y += -crouch * 10 + spring * 12;
      s.pitch = crouch * 0.15 - spring * 0.3;
      s.jaw = 0.2 + spring * 0.6;
      s.bristle = crouch * 0.4;
      s.near.a1 -= crouch * 40; s.near.wa -= crouch * 70;
      s.far.a1 -= crouch * 40; s.far.wa -= crouch * 60;
      s.feet.forEach((f, i) => { f.x *= 1 - crouch * 0.25; });
      return s;
    },
    // flying through the air at him: claws spread forward, jaws wide, legs trailing, blades flared
    leap(k) {
      const s = rest();
      s.y += 4;
      s.pitch = -0.25 + sin(k) * 0.04;
      s.jaw = 0.85 + sin(k) * 0.1;
      s.bristle = 0.45;
      s.near = { a1: -5 + sin(k) * 6, wa: -40 + sin(k) * 8 };
      s.far = { a1: 10 + sin(k) * 6, wa: -20 + sin(k) * 8 };
      s.feet = [[-6, 14], [-22, 10], [-2, 16], [-26, 12]].map(([x, y]) => ({ x, y }));
      s.curl[0] += 10;
      s.g = 1.4;
      return s;
    },
    // fires: recoil kick, flash, settle
    shoot(k) {
      const s = rest(), kick = k < 0.12 ? ease(k / 0.12) : 1 - ramp(k, 0.12, 1);
      s.fire = k < 0.25 ? 1 - k / 0.25 : 0;
      s.near.a1 -= kick * 10; s.near.wa -= kick * 14;
      s.far.a1 -= kick * 10; s.far.wa -= kick * 14;
      s.x = -kick * 3;
      s.pitch = -kick * 0.08;
      s.jaw = 0.2 + kick * 0.4;
      return s;
    },
    // squashes, tucks its weapons, and comes up facing the other way (the picture flips halfway: see draw())
    turn(k) {
      const s = rest(), u = Math.sin(k * Math.PI);
      s.y -= u * 4;
      s.x = -u * 3;
      s.near.a1 += u * 20; s.near.wa += u * 40;
      s.far.a1 += u * 10; s.far.wa += u * 40;
      s.bristle = -u * 0.12;
      s.feet.forEach((f, i) => { f.x *= 1 - u * 0.3; f.y = u * (i % 3 ? 2 : 6); });
      return s;
    },
    fall(k) {
      const s = rest();
      s.pitch = -0.15;
      s.feet.forEach((f, i) => { f.x *= 1.25; f.y = 8 + sin(k + i * 0.25) * 3; });
      s.near.a1 = 20; s.near.wa = -30 + sin(k) * 8;
      s.far.a1 = 30; s.far.wa = -40;
      s.bristle = 0.2;
      s.ant = 0.3;
      return s;
    },
    // struck: snaps back, flashes white, its sensors cut out for a moment
    hurt(k) {
      const s = rest(), u = k < 0.2 ? ease(k / 0.2) : 1 - ramp(k, 0.2, 1);
      s.x = -u * 6;
      s.y -= u * 3;
      s.pitch = -u * 0.25;
      s.head = -u * 0.35;
      s.jaw = 0.2 + u * 0.7;
      s.ant = -u * 0.5;
      s.bristle = u * 0.25;
      s.near.a1 += u * 20; s.near.wa -= u * 40;
      s.far.a1 -= u * 20; s.far.wa -= u * 30;
      s.curl[1] -= u * 12;
      s.e = k < 0.45 && Math.floor(k * 22) % 2 ? 0.1 : 1;
      s.flash = k < 0.12 ? 0.75 : k < 0.22 ? 0.35 : 0;
      return s;
    },
    // jolts, legs splay out flat, it crashes onto its belly, lights fail
    death(k) {
      const s = rest(),
        hit = ramp(k, 0, 0.1) * (1 - ramp(k, 0.12, 0.32)),
        down = ramp(k, 0.16, 0.42),
        bounce = Math.sin(clamp((k - 0.42) / 0.14, 0, 1) * Math.PI);
      s.x = -hit * 6 - down * 3;
      s.y = 43 + hit * 5 - down * 18 + bounce * 2;
      s.pitch = -hit * 0.3 + down * 0.12;
      s.head = -hit * 0.4 + down * 0.25;
      s.jaw = 0.2 + hit * 0.8 + down * 0.3;
      s.ant = -hit * 0.4 - down * 0.4;
      s.bristle = hit * 0.3 - down * 0.08;
      s.near.a1 = mix(NEAR.a1, 10, down) - hit * 40; s.near.wa = mix(NEAR.wa, 0, down) - hit * 30;
      s.far.a1 = mix(FAR.a1, 0, down) - hit * 40; s.far.wa = mix(FAR.wa, -10, down);
      s.curl = [mix(110, 150, down), mix(-40, -25, down)];
      const slide = [16, -16, 18, -18];
      s.feet.forEach((f, i) => { f.x += slide[i] * down; f.y = hit * (i % 2 ? 0 : 6); });
      const flick = Math.floor(k * 40) % 3 === 0 ? 0.1 : 1;
      s.e = k < 0.25 ? 1 : k < 0.6 ? flick : 0;
      s.g = (1 + hit) * (1 - ramp(k, 0.5, 1));
      s.flash = k < 0.04 ? 0.75 : k < 0.08 ? 0.35 : 0;
      return s;
    },
  };
  // the wasp's own poses; wings beat 4 frames a beat (see pose())
  const WASP = {
    fly(k) {
      const s = rest();
      s.y += sin(k * 2) * 2.5;
      s.pitch = sin(k * 2 + 0.1) * 0.04;
      s.look = 0.3 + sin(k) * 0.5;
      s.curl[0] += sin(k * 2 - 0.2) * 5;
      s.feet[0].x = sin(k * 2 + 0.3) * 3;
      s.near.wa = sin(k * 2 - 0.1) * 3;
      return s;
    },
    alert(k) {
      const s = POSES.alert(k), up = ramp(k, 0.16, 0.32) * (1 - ramp(k, 0.8, 0.98));
      s.feet[0] = { x: up * 4, y: -up * 4 };
      s.near.wa = -up * 30;
      s.curl = [95 - up * 15, -42 - up * 14];
      s.pitch = -up * 0.2;
      return s;
    },
    shoot(k) { const s = POSES.shoot(k); s.near.wa += 4; return s; },
    turn(k) { const s = POSES.turn(k); s.near.wa = Math.sin(k * Math.PI) * 30; s.feet[0] = { x: 0, y: 0 }; return s; },
    hurt(k) { const s = POSES.hurt(k); s.near.wa = -s.near.wa * 0.2; s.feet[0] = { x: -4, y: 0 }; return s; },
    aim(k) { const s = POSES.aim(k); s.y = 46 + ease(k) * 2; s.pitch = -ease(k) * 0.08; s.near.wa = -4; s.feet[0] = { x: 0, y: 0 }; return s; },
    // sting dive (Dec 21): rears up in the air with the sting swinging forward...
    rear(k) {
      const s = rest(), u = ramp(k, 0, 0.45), sh = k > 0.45 ? sin(k * 12) : 0;
      s.y += u * 6;
      s.pitch = -u * 0.45 + sh * 0.03;
      s.curl = [mix(95, 72, u), mix(-42, -8, u) + sh * 2];
      s.near.wa = -u * 35;
      s.feet[0] = { x: u * 8, y: -u * 8 };
      s.jaw = 0.2 + u * 0.7;
      s.g = 1 + u * 0.8;
      return s;
    },
    // ...comes down sting first...
    dive(k) {
      const s = rest();
      s.pitch = -0.42;
      s.curl = [76, -5];
      s.near.wa = -40 + sin(k * 2) * 3;
      s.feet[0] = { x: -8, y: -6 };
      s.jaw = 0.9;
      s.g = 1.8;
      return s;
    },
    // ...and gets stuck in the ground if it misses, tugging to pull free
    stuck(k) {
      const s = rest(), tug = Math.abs(sin(k * 2));
      s.y = 44 + tug * 3;
      s.x = sin(k) * 2;
      s.pitch = sin(k) * 0.16;
      s.curl = [90 - sin(k) * 9, 0];
      s.near.wa = 20 + sin(k * 2) * 16;
      s.feet[0] = { x: sin(k * 3) * 5, y: 0 };
      s.jaw = 0.3 + tug * 0.4;
      return s;
    },
    stun(k) { const s = POSES.stun(k); s.y = 42 + sin(k) * 3; s.pitch = 0.3 + sin(k) * 0.1; s.near.wa = 55; s.curl = [105, -20]; s.feet[0] = { x: -3, y: 0 }; return s; },
    // wings fold back, legs and abdomen go limp, it ends lying on its side on the ground
    death(k) {
      const s = POSES.death(k), down = ramp(k, 0.16, 0.42);
      s.y = mix(46, 34, down);
      s.pitch = mix(0, 1.25, down);
      s.near.wa = mix(0, 60, down);
      s.feet[0] = { x: 6 * down, y: -6 * down };
      s.curl = [mix(95, 150, down), mix(-42, -20, down)];
      return s;
    },
  };
  const BEAT = [10, -25, -60, -25]; // wing angle offsets through one beat
  function pose(name, k, i, tilt = 0) { // tilt = degrees the barrel points up
    if (!V.wings) {
      const s = POSES[name](k);
      if (tilt) {
        // the barrels follow the aim, and the body tips a little with them
        s.near.wa -= tilt; s.far.wa -= tilt;
        s.near.a1 -= tilt * 0.35; s.far.a1 -= tilt * 0.35;
        s.pitch -= tilt * 0.004;
      }
      return s;
    }
    const s = WASP[name](k), dead = name === "death" ? ramp(k, 0.2, 0.45) : 0;
    s.wing = mix(-100 + BEAT[i % 4], -168, dead);
    s.near.wa -= tilt;
    return s;
  }

  const BASE = {
    idle: { n: 48, fps: 16, loop: true },
    walk: { n: 24, fps: 40, loop: true },
    run: { n: 16, fps: 72, loop: true },
    back: { n: 16, fps: 66, loop: true },
    aim: { n: 10, fps: 10 / (V.aimTime || 0.35) }, // the wind-up before a shot
    stun: { n: 24, fps: 20, loop: true },
    rear: { n: 18, fps: 32 },
    dive: { n: 4, fps: 30, loop: true },
    stuck: { n: 24, fps: 30, loop: true },
    alert: { n: 48, fps: 30 },
    shoot: { n: 16, fps: 30 },
    slash: { n: 16, fps: 36 }, // the chop lands about 0.16-0.25 s in
    pounce: { n: 8, fps: 30 },
    leap: { n: 6, fps: 18, loop: true },
    turn: { n: 10, fps: 30 },
    fall: { n: 8, fps: 16, loop: true },
    hurt: { n: 12, fps: 30 },
    death: { n: 40, fps: 30 },
    fly: { n: 16, fps: 30, loop: true },
  };
  const ANIMS = {};
  for (const n of V.anims) ANIMS[n] = BASE[n];

  // Every frame is painted once, the first time it is shown.
  const cache = {};
  function frame(name, i, aim = 0) {
    if (!AIMED[name]) aim = 0;
    const key = aim ? name + aim : name, list = cache[key] || (cache[key] = []);
    return list[i] || (list[i] = build(pose(name, ANIMS[name].loop ? i / ANIMS[name].n : i / (ANIMS[name].n - 1), i, aim * AIM_STEP)));
  }
  // soft round lights, one small picture per colour
  const lamps = {};
  function lamp(c, x, y, r, colour, a) {
    let L = lamps[colour];
    if (!L) {
      L = lamps[colour] = document.createElement("canvas");
      L.width = L.height = 64;
      const q = L.getContext("2d"), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${colour},1)`);
      gr.addColorStop(0.4, `rgba(${colour},.35)`);
      gr.addColorStop(1, `rgba(${colour},0)`);
      q.fillStyle = gr;
      q.fillRect(0, 0, 64, 64);
    }
    c.globalAlpha = clamp(a, 0, 1);
    c.drawImage(L, x - r, y - r, r * 2, r * 2);
  }
  const pick = (name, t) => {
    const A = ANIMS[name], i = Math.floor(t * A.fps);
    return A.loop ? i % A.n : Math.min(A.n - 1, i);
  };
  const speed = (g, name) => (ANIMS[name] ? ((2 * g.reach * SCALE) / g.down) * (ANIMS[name].fps / ANIMS[name].n) : 0);
  return {
    name: V.name,
    W: V.W, // hit box
    H: V.H,
    flying: !!V.wings,
    ANIMS,
    // where its blaster's muzzle is, from the point it stands on, facing right (null if it has no blaster)
    muzzle: (name, t, aim = 0) => frame(name, pick(name, t), aim).marks.muzzle || null,
    // paint one frame that isn't painted yet, the ones shown first first (room-cache.js, while the screen is black)
    warm() {
      for (const n of [...WARM_FIRST.filter((n) => ANIMS[n]), ...Object.keys(ANIMS)])
        for (let i = 0; i < ANIMS[n].n; i++)
          if (!(cache[n] && cache[n][i])) {
            frame(n, i);
            return true;
          }
      for (const n of Object.keys(AIMED).filter((n) => ANIMS[n])) // then the same with the barrel tipped
        for (const step of AIM_WARM[V.name] || [])
          for (let i = 0; i < ANIMS[n].n; i++)
            if (!(cache[n + step] && cache[n + step][i])) {
              frame(n, i, step);
              return true;
            }
      return false;
    },
    // ground covered per second when the feet grip without sliding: the enemy code moves at exactly this speed
    walkSpeed: speed(WALK, "walk"),
    runSpeed: speed(RUN, "run"),
    backSpeed: speed(BACK, "back"),
    length: (name) => ANIMS[name].n / ANIMS[name].fps,
    // Draw it standing on (x, y). face = 1 right, -1 left; t = seconds into the animation; time = the game clock
    draw(c, x, y, face, name, t, time, alpha = 1, aim = 0) {
      const A = ANIMS[name], i = pick(name, t), f = frame(name, i, aim);
      if (name === "turn" && i >= A.n / 2) face = -face;
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(face, 1);
      c.globalAlpha = alpha;
      c.drawImage(f.canvas, -P.OX, -P.OY);
      c.globalCompositeOperation = "lighter";
      f.glows.forEach(([gx, gy, r, colour, a], n) => {
        if (a > 0.02) lamp(c, gx, gy, r, colour, a * alpha * (0.82 + 0.18 * Math.sin(time * 3 + n)));
      });
      c.restore();
    },
  };
}

// The three bugs. near / far = what is on each arm: "claw" or "gun".
// Each also has a jungle variant (…Jungle) wearing camo cloth, used in jungle rooms (see jungle-camo.js).
const WARRIOR_SPEC = { name: "warrior", W: 36, H: 34, near: "claw", far: "claw",
    anims: ["idle", "walk", "run", "alert", "slash", "pounce", "leap", "turn", "fall", "hurt", "stun", "death"] },
  GUNNER_SPEC = { name: "gunner", W: 36, H: 34, near: "gun", far: "gun", aimTime: 0.35,
    anims: ["idle", "walk", "run", "back", "alert", "aim", "shoot", "turn", "fall", "hurt", "stun", "death"] },
  WASP_SPEC = { name: "wasp", W: 26, H: 34, near: "gun", far: "none", wings: true, aimTime: 0.3,
    anims: ["fly", "alert", "aim", "shoot", "rear", "dive", "stuck", "turn", "hurt", "stun", "death"] };
const HiveWarrior = makeHiveBug(WARRIOR_SPEC),
  HiveGunner = makeHiveBug(GUNNER_SPEC),
  HiveWasp = makeHiveBug(WASP_SPEC),
  HiveWarriorJungle = makeHiveBug({ ...WARRIOR_SPEC, camo: true }),
  HiveGunnerJungle = makeHiveBug({ ...GUNNER_SPEC, camo: true }),
  HiveWaspJungle = makeHiveBug({ ...WASP_SPEC, camo: true });


// ===== The Hive Knight =====
// A bigger, tougher bug built on the earlier upright warrior design (Dec 18): it balances on four kneed back legs with
// the chest standing straight up, striped abdomen behind. Heavily armoured: a fan of black spines down its back like
// the other bugs, black breast and back plates, thigh guards, shoulder guards, and a closed helmet over the whole head
// with curved Viking horns and a cluster of glowing hexagon eyes; only the ant jaws show under its chin. One arm is a red blaster, the other a scythe
// blade. About the marine's size. V.h0 / V.p0 = hip height and how upright the chest stands.
function makeUprightBug(V) {
  const SCALE = V.scale;
  // ===== Colours. Each list runs: bright edge, light, base, shadow, deep shadow =====
  const YEL = ["#fff2a6", "#ffd23c", "#f0b419", "#b37810", "#6a430c"]; // the living bug
  const FYEL = ["#c9a24a", "#b08530", "#8f6620", "#654515", "#3e2a0e"]; // the same on the far side, in shade
  const BLK = ["#6c6a70", "#34333a", "#1f1e24", "#141318", "#0a0a0d"]; // bolted-on black armour
  const FBLK = ["#3c3b42", "#232228", "#17161b", "#0f0e12", "#08080a"];
  const LIGHT = "#fff27a", // its yellow lights
    HOT = "#fffde0",
    OFF = "#4a3f1c";
  const L_YEL = "255,206,40";
  // the blasters glow red, so the ranged bugs stand out
  const RED = "#ff3b2e",
    HOTRED = "#ffd6c8",
    OFFRED = "#3e1a14",
    FLASH = ["#ffffff", "#ffe2d8", "#ff7a5c", "#ff3b2e", "#b3160e"],
    L_RED = "255,60,40";
  // wing membrane: smoky amber, see-through
  const WING = ["#fffbe0", "#fff0b0", "#f6dc8a", "#cdb060", "#8a7438"],
    FWING = ["#d9c992", "#c4b076", "#a89458", "#7c6a3a", "#4e4224"];

  const D2R = Math.PI / 180,
    TAU = Math.PI * 2,
    mix = (a, b, k) => a + (b - a) * k,
    ease = (k) => k * k * (3 - 2 * k),
    // 0 before a, 1 after b, smooth in between
    ramp = (k, a, b) => ease(clamp((k - a) / (b - a), 0, 1)),
    sin = (k) => Math.sin(k * TAU);

  const P = makePlatePainter(300, 170, 110, 140); // wide: room for the cannon's muzzle flash
  const { at, patch, line, dot, mark } = P,
    C = makeCamo(P, V.camo, [BLK], [FBLK]), // jungle variant: cloth and armour daubs (jungle-camo.js)
    plate = C.plate,
    glow = (x, y, rad, c, a) => P.glow(x, y, rad * 0.5, c, a * 0.8);
  const lit = (on) => (on ? LIGHT : OFF);
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };
  // pits and flecks over the last plate; the same every frame
  function speckle(seed, n, x0, y0, x1, y1, cols) {
    for (let i = 0; i < n; i++) {
      const h = hash(seed * 977 + i * 131), x = x0 + ((h & 255) / 255) * (x1 - x0), y = y0 + (((h >>> 8) & 255) / 255) * (y1 - y0), c = cols[(h >>> 16) % cols.length];
      (h >>> 20) % 3 ? dot(x, y, c) : line(x, y, x + 2, y + 1, c);
    }
  }
  const rivet = (x, y, c = BLK) => { dot(x, y, c[0]); dot(x + 1, y + 1, c[4]); };
  // a back spine: wide root, sharp tip, a lit slit, a seam and a rivet (a in degrees)
  function spine(x, y, a, L, w, g) {
    at(x, y, a * D2R, () => {
      plate([[0, -w], [L * 0.4, -w * 0.75], [L, 0], [L * 0.35, w * 0.8], [0, w]], BLK, { l: 1, d: 2, cast: 1 });
      line(L * 0.15, -w * 0.35, L * 0.6, -w * 0.15, lit(g > 0.25));
      line(L * 0.32, -w * 0.7, L * 0.3, w * 0.7, BLK[4]);
      line(L * 0.33, -w * 0.6, L * 0.31, w * 0.6, BLK[0]);
      rivet(L * 0.12, w * 0.3);
      line(L * 0.45, w * 0.35, L * 0.7, w * 0.15, BLK[3]); // scratch
    });
  }

  // ===== Shapes =====
  const LEG1 = 23, // hip to knee
    LEG2 = 40, // knee to foot
    ARM1 = 19, // shoulder to elbow
    ARM2 = 17; // elbow to the claw's hinge
  const SH = {
    // limbs run along +x from the upper joint to the lower one; -y is the outer side
    femur: [[-7, -7], [10, -10], [15, -16], [19, -9], [28, -7], [28, 6], [-6, 8]],
    tibia: [[-6, -7], [10, -8], [40, -2], [40, 2], [8, 8], [-6, 7]],
    upper: [[-5, -5], [14, -6], [20, -2], [20, 4], [-5, 5]],
    thorax: [[-22, -6], [-10, -14], [12, -15], [25, -7], [25, 4], [12, 11], [-8, 11], [-20, 4]],
    // two big black shards bolted to its back, swept back like blades
    shard1: [[24, -12], [12, -18], [2, -44], [-6, -16], [-2, -8], [16, -6]],
    shard2: [[-2, -14], [-12, -18], [-30, -40], [-26, -14], [-20, -4], [-6, -6]],
    // the head: yellow skull, black helmet with a point that sweeps back
    // the closed helmet: a dome with a crest swept back, a faceplate down over the jaw, one visor slit
    helmet: [[-11, -3], [-14, -12], [-8, -19], [4, -22], [17, -19], [26, -10], [30, 1], [26, 9], [12, 12], [-2, 10], [-9, 5]],
    // black armour bolted over the yellow body
    breast: [[2, 2], [12, 1], [24, 1], [24, 7], [14, 12], [3, 11]],
    back: [[-21, -5], [-9, -15], [11, -16], [23, -8], [12, -10], [-6, -9]],
    thigh: [[-5, -8], [7, -12], [13, -17], [16, -8], [13, 0], [-4, 1]],
    pauldron: [[-9, -7], [4, -11], [14, -6], [12, 6], [-6, 8], [-11, 2]],
    skull: [[-10, -6], [-2, -14], [12, -15], [22, -9], [26, 0], [20, 8], [4, 9], [-8, 5]],
    helm: [[-12, -5], [-28, -21], [-6, -16], [6, -20], [19, -15], [24, -9], [14, -11], [6, -12], [0, -8], [-6, -4]],
    eye: [[3, -9], [12, -14], [21, -10], [24, -3], [18, 3], [9, 4], [3, 0]],
    // ant jaw, seen flat: three big teeth along the inner edge (-y), hooked tip
    mandible: [[-3, -2.5], [10, -3], [13, -8], [17, -3], [22, -9], [26, -4], [40, -12], [36, -1], [24, 3], [-3, 2.5]],
    // the claw: black housing and a single curved scythe
    housing: [[0, -6], [18, -7], [23, -1], [18, 6], [0, 5]],
    gun: [[-4, -6], [10, -8], [26, -6], [28, -3], [28, 4], [10, 6], [-4, 5]],
    barrel: [[26, -3.5], [40, -3], [40, 3], [26, 3.5]],
    fore: [[0, -2], [8, -5], [24, -7], [40, -6], [50, -2], [48, 2], [34, 5], [16, 5], [4, 3]],
    hind: [[0, -1], [10, -3], [24, -3], [32, 0], [28, 4], [12, 5], [2, 2]],
    blade: [[-4, -4], [12, -7], [30, -4], [41, 7], [45, 23], [34, 9], [20, 4], [-4, 4]],
  };

  // ===== Body parts. g = how brightly its lights shine (0 = dead) =====
  function leg(hx, hy, f, bend, near, g) {
    const L = reachLimb(hx, hy, f.x, -f.y, LEG1, LEG2, bend),
      m = bend, // keeps the outer side outside on front and back legs
      flip = (pts) => pts.map(([x, y]) => [x, -y * m]);
    at(hx, hy, L.a1, () => {
      plate(flip(SH.femur), near ? YEL : FYEL, { l: 1, d: 2 });
      plate(flip(SH.thigh), near ? BLK : FBLK, { l: 1, d: 1, cast: near ? 1 : 0 }); // thigh guard
      if (near) { rivet(4, -m * 1); line(8, -m * 4, 14, -m * 4, BLK[0]); }
    });
    at(L.jx, L.jy, L.a2, () => {
      plate(flip(SH.tibia), near ? BLK : FBLK, { l: 1, d: 1 }); // armoured shin
      plate(flip([[-7, -6], [3, -8], [8, -3], [6, 5], [-5, 6]]), near ? BLK : FBLK, { l: 1, d: 2, cast: near ? 1 : 0 }); // knee pad
      if (near) { line(10, 0, 18, 0, lit(g > 0.25)); for (const q of [24, 31]) line(q, -4, q, 4, BLK[0]); rivet(0, 0); }
    });
  }

  function tail(s, g) {
    // pinched waist, then three hornet-striped rings and a black sting, painted from the tip forward
    const R = [5, 13, 11.5, 8, 4],
      LEN = [8, 12, 11, 10, 15],
      J = [];
    let x = -19,
      y = -2,
      a = Math.PI + s.tail[0];
    for (let i = 0; i < R.length; i++) {
      J.push([x, y, a]);
      x += Math.cos(a) * LEN[i];
      y += Math.sin(a) * LEN[i];
      a -= s.tail[1] * (0.4 + i * 0.22);
    }
    for (let i = R.length - 1; i >= 0; i--) {
      const r = R[i],
        l = LEN[i],
        [jx, jy, ja] = J[i];
      at(jx, jy, ja, () => {
        // (+x runs toward the tip here, and +y is up, because the tail points backwards)
        if (i === R.length - 1) return plate([[-2, -r], [l + 8, 0], [-2, r]], BLK, { l: 1, d: 1 });
        if (i === 0) return plate([[-3, -r], [l + 2, -r], [l + 2, r], [-3, r]], BLK, { l: 1, d: 1 });
        plate([[-3, -r * 0.9], [3, -r], [l + 2, -r * 0.9], [l + 3, r], [2, r + 1], [-3, r * 0.8]], YEL, { l: 1, d: 2, cast: 1 });
        patch([[l * 0.62, -r - 2], [l + 4, -r - 2], [l + 4, r + 2], [l * 0.62, r + 2]], BLK[2]); // the black stripe
        speckle(i * 7 + 3, 3, 1, -r * 0.2, l * 0.55, r * 0.7, [YEL[3], YEL[4]]);
        line(l * 0.62, r - 1, l + 2, r - 1, BLK[1]);
        patch([[1, -r * 0.7], [l * 0.3, -r * 0.66], [l * 0.3, -r * 0.4], [1, -r * 0.42]], lit(g > 0.25)); // glowing belly
        glow(l * 0.15, -r * 0.55, r, L_YEL, 0.18 * g);
      });
    }
  }

  // the back spines, root x, y on the chest, angle (degrees; -90 = straight back), length. bristle fans them out
  const SPINES = [[-13, -10, -118, 24], [-4, -13, -98, 32], [6, -15, -76, 40], [15, -13, -56, 36], [22, -9, -36, 26]];
  function body(g, bristle) {
    for (const [x, y, a, L] of SPINES) spine(x, y, a + (a + 76) * bristle * 0.3, L * (1 + bristle * 0.12), 6, g);
    glow(4, -24, 10, L_YEL, 0.3 * g);
    plate(SH.thorax, YEL, { l: 2, d: 2 });
    patch([[-20, 3], [24, 2], [24, 12], [-20, 12]], YEL[3]); // shaded belly
    speckle(31, 8, -16, -8, 20, 2, [YEL[3], YEL[4], YEL[1]]);
    plate(SH.back, BLK, { l: 1, d: 1, cast: 1 }); // back plate
    line(-6, -11, 10, -12, BLK[0]);
    plate(SH.breast, BLK, { l: 1, d: 2, cast: 1 }); // segmented breastplate
    for (const x of [10, 17]) { line(x, 1, x - 1, 11, BLK[4]); line(x + 1, 1, x, 10, BLK[0]); }
    patch([[5, 4], [8, 4], [8, 6], [5, 6]], lit(g > 0.25)); // a light in the plate
    glow(6, 5, 7, L_YEL, 0.35 * g);
    for (const x of [-14, -7]) line(x, 2, x + 1, 10, YEL[3]); // belly segments
    for (const [x, y] of [[-13, -8], [9, -9], [19, 4]]) rivet(x, y);
    // jungle camo: a ragged cloak over the shoulders and back, hanging down (toward -x on the chest)
    C.cloth([[6, 11], [19, 10], [27, 1], [27, -9], [19, -19], [5, -22], [-8, -20]], { hang: [-0.96, 0.27], len: 15, n: 7,
      folds: [[22, -14, 6, -12], [24, -4, 8, -1], [20, 6, 6, 6], [10, -19, -4, -15]],
      holes: [[[14, -10], [19, -12], [18, -6], [14, -6]], [[4, 2], [8, 1], [7, 5]]], under: YEL[3] });
  }

  function head(s, g, e) {
    // e = power in the helmet's lights
    const open = 0.12 + s.jaw * 0.62;
    const antenna = (x, y, c) =>
      at(x, y, -1.15 - s.ant, () => {
        plate([[0, -1.8], [18, -1.5], [18, 1.5], [0, 1.8]], c, { l: 1, d: 1 });
        at(18, 0, 1.25 + s.ant * 1.6, () => {
          plate([[-1, -1.6], [22, -0.6], [22, 1.6], [-1, 1.6]], c, { l: 1, d: 1 });
          patch([[18, -3], [24, -3], [24, 3], [18, 3]], lit(e > 0.3)); // lit tip
        });
        at(18, 0, 1.25 + s.ant * 1.6, () => glow(22, 0, 7, L_YEL, 0.45 * e));
      });
    const mandible = (x, y, a, m, c) =>
      at(x, y, a, () => plate(SH.mandible.map(([u, v]) => [u, v * m]), c, { l: 1, d: 1 })); // m = -1: teeth face the other jaw
    mandible(18, 4, 0.06 - open * 0.7, -1, FBLK); // the far jaw, under the chin
    if (s.jaw > 0.25) {
      patch([[16, 4], [30, 4], [30, 12], [16, 12]], lit(g > 0.25)); // the mouth glows between the jaws
      glow(24, 8, 10, L_YEL, 0.5 * g * s.jaw);
    }
    mandible(16, 8, 0.12 + open * 0.7, 1, BLK);
    // a curved horn, root (x, y), first heading a (radians), curling by bend, painted as a tapered band
    const horn = (x, y, a, bend, L, w, cols) => {
      const top = [], bot = [], N = 7;
      let cx = x, cy = y, ang = a;
      for (let i = 0; i <= N; i++) {
        const t = i / N, hw = w * (1 - t * 0.92), nx = -Math.sin(ang), ny = Math.cos(ang);
        top.push([cx + nx * hw, cy + ny * hw]);
        bot.push([cx - nx * hw, cy - ny * hw]);
        cx += Math.cos(ang) * (L / N);
        cy += Math.sin(ang) * (L / N);
        ang += bend / N;
      }
      plate([...top, ...bot.reverse()], cols, { l: 1, d: 2, cast: 1 });
      return [top, cols];
    };
    // Viking horns: out from the sides of the helmet, sweeping back and curling up and forward
    horn(-3, -18, 3.55, 1.15, 34, 6, FYEL); // the far horn, behind the helmet: out the back, curling up
    // the helmet covers the whole head and face
    plate(SH.helmet, BLK, { l: 1, d: 2, cast: 1 });
    line(-12, -12, -6, -18, BLK[0]); // bright edge along the dome
    line(-4, -17, 14, -18, BLK[0]);
    line(-2, -14, 2, 9, BLK[4]); // seam between dome and faceplate
    line(-1, -13, 3, 8, BLK[1]);
    for (const y of [4, 7]) line(14, y, 24, y - 1, BLK[4]); // breathing grille on the faceplate
    for (const [x, y] of [[-5, -12], [-4, 4], [10, -15], [20, -13]]) rivet(x, y);
    speckle(41, 6, -6, -16, 24, 8, [BLK[0], BLK[4]]);
    // the eyes: a cluster of glowing hexagons set into the faceplate
    const on = g > 0.25,
      hex = (x, y, r) => [0, 1, 2, 3, 4, 5].map((j) => [x + Math.cos(j * Math.PI / 3) * r, y + Math.sin(j * Math.PI / 3) * r]),
      HEX = [[10.5, -6], [15.5, -8.9], [15.5, -3.1], [20.5, -6], [20.5, -0.2], [25.2, -3.1]],
      dark = Math.round(2 + s.look * 1.5); // the facet that looks dark (pseudopupil) slides as it looks around
    HEX.forEach(([x, y], j) => {
      plate(hex(x, y, 3.1), on ? (j === dark ? ["#c98a12", "#8a5a0e", "#5a3608", "#3a2408", "#22160a"] : [HOT, LIGHT, "#ffd23c", "#c98a12", "#7a4a0a"]) : [OFF, OFF, "#2e2a1c", "#1f1c13", "#14120c"], { l: 1, d: 1 });
      if (on && j !== dark) dot(x - 0.8, y - 0.8, HOT);
    });
    glow(18, -6, 15, L_YEL, 0.6 * g);
    patch([[-8, -9], [-3, -10], [-3, -6], [-8, -5]], s.dim ? OFF : lit(e > 0.3)); // side sensor
    glow(-5, -8, 7, L_YEL, (s.dim ? 0.12 : 0.45) * e);
    horn(9, -21, -0.55, -1.1, 34, 6.5, YEL); // the near horn: out the front, curling up (a U across the head)
  }

  // An energy blaster bolted onto the arm, pointing along +x. fire 0-1 = muzzle flash.
  // The knight's is a heavy cannon (V.gunScale times the size): four coils, a capacitor pack on top, a muzzle brake.
  function gun(near, fire, e) {
    const K = V.gunScale || 1,
      Z = (pts) => pts.map(([x, y]) => [x * K, y * K]),
      black = near ? BLK : FBLK,
      on = e > 0.3,
      red = (k) => (on ? k : OFFRED);
    plate(Z(SH.gun), black, { l: 1, d: 1 });
    for (const x of [6, 11, 16, 21]) patch(Z([[x, -5], [x + 2.5, -5], [x + 2.5, 4], [x, 4]]), red(RED)); // glowing coils
    line(0, -3 * K, 8 * K, -4 * K, black[0]);
    rivet(3 * K, 2 * K);
    plate(Z([[2, -6], [22, -7], [25, -12], [5, -12]]), black, { l: 1, d: 1, cast: 1 }); // capacitor pack
    patch(Z([[7, -11], [20, -11], [20, -9], [7, -9]]), red(RED));
    plate(Z([[26, -4], [40, -3.5], [40, 3.5], [26, 4]]), black, { l: 1, d: 1 }); // barrel
    line(28 * K, -2.5 * K, 38 * K, -2.5 * K, black[0]);
    plate(Z([[39, -6], [46, -6], [46, 6], [39, 6]]), black, { l: 1, d: 1 }); // muzzle brake
    patch(Z([[41, -5], [42, -5], [42, 5], [41, 5]]), black[4]);
    patch(Z([[43, -3.5], [47, -3.5], [47, 3.5], [43, 3.5]]), red(fire > 0 ? HOTRED : RED));
    glow(16 * K, 0, 14 * K, L_RED, (near ? 0.55 : 0.28) * e);
    glow(45 * K, 0, 10 * K, L_RED, (near ? 0.75 : 0.3) * e);
    mark(near ? "muzzle" : "muzzle2", 48 * K, 0);
    if (fire > 0) {
      const f = 0.6 + fire * 1.2;
      // a jagged three-pronged flash: two short side prongs and a long one along the shot
      plate(Z([[46, -5], [50, -6], [62 + 10 * f, -11 * f], [56 + 3 * f, -3], [68 + 15 * f, -3.5 * f], [76 + 18 * f, 0],
        [68 + 15 * f, 3.5 * f], [56 + 3 * f, 3], [62 + 10 * f, 11 * f], [50, 6], [46, 5]]), FLASH, { l: 2, d: 1, ink: false });
      glow(56 * K, 0, 36 * K, L_RED, fire * 1.4);
    }
  }

  // Wasp wings: hindwing under, forewing over; a = the angle they point (they beat together, hooked)
  function wings(x, y, a, near) {
    const k = 1.75, // wing size
      S = (pts) => pts.map(([u, v]) => [u * k, v * k]),
      L = (x0, y0, x1, y1, c) => line(x0 * k, y0 * k, x1 * k, y1 * k, c),
      tint = near ? WING : FWING,
      vein = near ? "#3a2c10" : "#2e2410";
    at(x, y, a + 0.3, () => {
      plate(S(SH.hind), tint, { l: 1, d: 1, alpha: near ? 0.5 : 0.6 });
      L(3, 0, 26, 1, vein);
      L(12, -2, 14, 3, vein);
    });
    at(x, y, a, () => {
      plate(S(SH.fore), tint, { l: 1, d: 1, alpha: near ? 0.55 : 0.65 });
      L(2, -3, 40, -5, BLK[2]); // dark leading edge
      patch(S([[28, -6], [35, -6], [34, -3], [28, -3]]), BLK[2]); // the dark spot near the tip
      L(6, 0, 34, 1, vein);
      L(10, 2, 26, 4, vein);
      L(18, -4, 20, 4, vein);
      L(27, -3, 29, 4, vein);
    });
  }

  // s = { a1, a2, a3 } in degrees: upper arm, housing, blade (0 = forward, 90 = down)
  function claw(x, y, s, near, e) {
    const a1 = s.a1 * D2R,
      a2 = s.a2 * D2R,
      a3 = s.a3 * D2R,
      ex = x + Math.cos(a1) * ARM1,
      ey = y + Math.sin(a1) * ARM1,
      wx = ex + Math.cos(a2) * ARM2,
      wy = ey + Math.sin(a2) * ARM2,
      black = near ? BLK : FBLK;
    at(x, y, a1, () => plate(SH.upper, near ? YEL : FYEL, { l: 1, d: 2 }));
    at(x, y, a1 * 0.4 - 0.5, () => {
      plate(SH.pauldron, black, { l: 1, d: 2, cast: near ? 1 : 0 }); // shoulder guard
      line(-6, -6, 8, -8, black[0]);
      if (near) rivet(1, 0);
    });
    const weapon = near ? V.near : V.far;
    if (weapon === "none") return; // no far arm at all (the wasp)
    if (weapon === "gun") at(wx, wy, a3, () => gun(near, s.fire || 0, e));
    if (weapon === "claw") at(wx, wy, a3, () => {
      plate(SH.blade, black, { l: 1, d: 1 });
      line(4, 4, 20, 4, lit(e > 0.3)); // a lit edge along the inside of the curve
      line(20, 4, 34, 9, lit(e > 0.3));
      line(34, 9, 44, 21, near ? black[0] : black[1]);
      glow(22, 5, 12, L_YEL, (near ? 0.4 : 0.2) * e);
    });
    at(ex, ey, a2, () => {
      plate(SH.housing, black, { l: 1, d: 1, cast: near ? 1 : 0 });
      patch([[6, -2], [12, -2], [12, 2], [6, 2]], lit(e > 0.3));
    });
  }

  // ===== Putting it together =====
  // It stands like a centaur: the hips sit at (s.x, -s.h) on the four back legs, with the striped abdomen
  // behind them. The chest rises from the front of the hips, tipped up by s.pitch, and carries the head and claws.
  function build(s) {
    C.begin(SCALE);
    s.near.fire = s.far.fire = s.fire; // the arms carry the muzzle flash to their guns
    const g = s.g,
      e = s.e,
      hx = s.x,
      hy = -s.h,
      hip = (x, y) => [hx + x, hy + y],
      [px, py] = hip(8, -4), // where the chest joins the hips
      c = Math.cos(s.pitch),
      n = Math.sin(s.pitch),
      // a point on the chest (the thorax shape runs from x = -22 at its base to 25 at the neck)
      chest = (x, y) => [px + (x + 20) * c - y * n, py + (x + 20) * n + y * c];
    const legAt = (x, y, i, bend, near) => leg(...hip(x, y), s.feet[i], bend, near, g);
    if (V.wings) wings(...chest(2, -15), s.wing - 0.18, false);
    claw(...chest(21, -2), s.far, false, e);
    legAt(8, 2, 0, -1, false);
    legAt(-12, 2, 1, 1, false);
    at(hx + 6, hy, 0, () => tail(s, g));
    // the hips: a yellow block with a black plate bolted over it
    at(hx, hy, 0, () => {
      plate([[-15, -7], [12, -9], [17, 0], [12, 8], [-14, 7]], YEL, { l: 2, d: 2 });
      plate([[-13, -9], [-9, -12], [10, -13], [15, -6], [6, -4], [-10, -4]], BLK, { l: 1, d: 1, cast: 1 }); // hip armour
      line(-8, -10, 4, -11, lit(g > 0.25));
      line(2, -12, 3, -5, BLK[4]);
      rivet(-6, -7); rivet(9, -8);
      C.cloth([[-17, -5], [-6, -10], [6, -11], [17, -3]], { hang: [0, 1], len: 17, n: 6, folds: [[-6, -8, -7, 2], [5, -9, 6, 1]] }); // jungle camo: a rag skirt
    });
    at(px, py, s.pitch, () => at(20, 0, 0, () => body(g, s.bristle || 0)));
    if (V.wings) wings(...chest(6, -15), s.wing, true);
    const [nx, ny] = chest(25, -12);
    at(nx, ny, s.head, () => {
      plate([[-8, -8], [7, -9], [9, 6], [-7, 9]], BLK, { l: 1, d: 1 }); // armoured neck
      for (const y of [-3, 2]) line(-6, y, 7, y, BLK[0]);
      at(8, 0, 0, () => head(s, g, e));
    });
    legAt(-14, 6, 3, 1, true);
    legAt(6, 6, 2, -1, true);
    claw(...chest(17, 4), s.near, true, e);
    return P.finish(s.flash || 0);
  }

  // ===== Poses =====
  // Feet, in order: far front, far back, near front, near back
  const STAND = [20, -18, 12, -24];
  // how it holds its claws at rest (degrees)
  // (blasters are held level, aimed forward)
  const NEAR = V.near === "claw" ? { a1: 48, a2: -14, a3: 34 } : { a1: 52, a2: -20, a3: -2 },
    FAR = V.far === "claw" ? { a1: -18, a2: -62, a3: 8 } : V.far === "gun" ? { a1: 18, a2: -30, a3: -6 } : { a1: 40, a2: 60, a3: 0 };
  const GUARD = { a1: 20, a2: -10, a3: -78 }; // the scythe arm, blade raised in front of it
  const H0 = V.h0 || 25, // (the knight stands tall on its back legs)
    P0 = V.p0 || -1.0; // how upright it stands
  const rest = () => ({
    x: 0,
    h: H0, // how high the hips are carried
    pitch: P0, // how far the chest is tipped up (minus = up)
    head: 0.2,
    look: 0, // where the eyes look, -1 to 1 (slides the pseudopupil)
    dim: false, // sensor light flickering low
    jaw: 0.16,
    ant: 0,
    tail: [0.38, 0.3], // how high the tail is lifted, how tightly it curls
    near: { ...NEAR },
    far: { ...FAR },
    feet: STAND.map((x) => ({ x, y: 0 })),
    g: 1,
    e: 1,
    fire: 0, // muzzle flash
    wing: -2.35, // wing angle
  });
  // legs step in diagonal pairs. reach = half a stride, lift = how high feet come up, down = share of time on the ground
  function gait(s, k, reach, lift, down) {
    [0, 0.5, 0.52, 0.02].forEach((o, i) => {
      const u = (k + o + 1) % 1,
        f = s.feet[i];
      if (u < down) f.x += reach - (2 * reach * u) / down;
      else {
        const v = (u - down) / (1 - down);
        f.x += -reach + 2 * reach * ease(v);
        f.y = Math.sin(v * Math.PI) * lift;
      }
    });
  }
  const WALK = { reach: 11, down: 0.62 },
    RUN = { reach: 19, down: 0.5 };

  const POSES = {
    // blade attack (Dec 19): lifts the scythe arm high over its head, then lunges and chops down in front of it
    slash(k) {
      const s = rest(),
        wind = ramp(k, 0, 0.32) * (1 - ramp(k, 0.34, 0.44)),
        hit = ramp(k, 0.34, 0.46) * (1 - ramp(k, 0.66, 1));
      s.x = -wind * 5 + hit * 12;
      s.h += wind * 3 - hit * 4;
      s.pitch += -wind * 0.15 + hit * 0.22;
      s.head += -wind * 0.2 + hit * 0.25;
      s.jaw = 0.16 + wind * 0.4 + hit * 0.6;
      s.bristle = wind * 0.6;
      // the blade: from rest up over its head (UP), then a forward sweep at chest height (CUT), out past the cannon
      const UP = { a1: -75, a2: -130, a3: -90 }, CUT = { a1: 15, a2: 5, a3: 45 },
        to = (A, B, u) => ({ a1: mix(A.a1, B.a1, u), a2: mix(A.a2, B.a2, u), a3: mix(A.a3, B.a3, u) });
      s.far = to(to(FAR, UP, wind), CUT, hit);
      s.near = { a1: NEAR.a1 - hit * 28, a2: NEAR.a2 - hit * 10, a3: NEAR.a3 - hit * 22 }; // the cannon lifts out of the way
      s.feet[2].x += hit * 8;
      s.feet[2].y = hit * (1 - hit) * 12;
      s.tail = [0.38 + wind * 0.2, 0.3 - hit * 0.1];
      s.g = 1 + hit * 0.5;
      return s;
    },
    // winding up a burst (Dec 21): plants its feet, leans into the cannon, coils brightening
    aim(k) {
      const s = rest(), u = ease(k);
      s.h -= u * 4;
      s.x = -u * 3;
      s.pitch += u * 0.08;
      s.head = 0.2 + u * 0.1;
      s.bristle = u * 0.8;
      s.jaw = 0.16 + u * 0.3;
      s.feet[0].x += u * 5; s.feet[3].x -= u * 5;
      s.e = 1 + u * 1.5 + (k > 0.6 ? sin(k * 12) * 0.3 : 0);
      return s;
    },
    // the scythe held upright in front as a shield, cannon tucked under it (Dec 21)
    guard(k) {
      const s = rest(), b = sin(k * 2);
      s.h += b * 1.2 - 3;
      s.pitch += 0.05;
      s.head = 0.3;
      s.far = { ...GUARD, a3: GUARD.a3 + b * 2 };
      s.near = { a1: 72, a2: 8, a3: 4 };
      s.bristle = 0.25;
      s.look = 0.5;
      return s;
    },
    guardwalk(k) {
      const s = POSES.walk(k), b = sin(k * 2);
      s.h -= 3;
      s.head = 0.3;
      s.far = { ...GUARD, a3: GUARD.a3 + b * 3 };
      s.near = { a1: 72 + sin(k) * 3, a2: 8, a3: 4 };
      s.bristle = 0.25;
      return s;
    },
    // gathers itself for a leap onto a ledge, and the leap (Dec 21)
    pounce(k) {
      const s = rest(), u = ramp(k, 0, 0.7), up = ramp(k, 0.8, 1);
      s.h += -u * 17 + up * 14;
      s.pitch += u * 0.3 - up * 0.3;
      s.bristle = u;
      s.far = { a1: -30, a2: -74 - u * 30, a3: -20 - u * 30 };
      s.near = { a1: 72, a2: 0, a3: -6 };
      s.g = 1 + u * 0.6;
      return s;
    },
    leap(k) {
      const s = rest();
      s.pitch = P0 + 0.12;
      s.h = H0 + 5;
      s.bristle = 0.9;
      s.far = { a1: -70, a2: -115 + sin(k) * 4, a3: -70 + sin(k) * 5 };
      s.near = { a1: 66, a2: -4, a3: -14 };
      s.feet = [[6, 16], [-26, 12], [0, 19], [-30, 14]].map(([x, y]) => ({ x, y }));
      s.g = 1.3;
      return s;
    },
    stun(k) {
      const s = POSES.idle(k);
      s.h = H0 - 10; s.pitch = P0 + 0.4; s.head = 0.6;
      s.near = { a1: 88, a2: 60, a3: 50 }; s.far = { a1: 80, a2: 60, a3: 50 };
      s.g = 0.4; s.e = 0.4;
      return s;
    },
    // fires: a kick back from the recoil, the flash, then it settles
    shoot(k) {
      const s = rest(),
        kick = k < 0.12 ? ease(k / 0.12) : 1 - ramp(k, 0.12, 1);
      s.fire = k < 0.25 ? 1 - k / 0.25 : 0;
      for (const arm of [s.near, s.far]) {
        arm.a1 -= kick * 8 * (V.kickTurn ?? 1); // the barrel tips up a little...
        arm.a2 -= kick * 16 * (V.kickTurn ?? 1);
        arm.a3 -= kick * 12 * (V.kickTurn ?? 1);
      }
      s.x = -kick * 3 * (V.kick || 1); // ...and the whole bug is shoved back
      s.pitch -= kick * 0.1;
      s.jaw = 0.16 + kick * 0.4;
      s.head -= kick * 0.15;
      return s;
    },
    // breathing, looking around, flexing its claws, antennae twitching
    idle(k) {
      const s = rest(),
        b = sin(k * 2);
      s.h += b * 1.2;
      s.look = clamp(sin(k) * 1.8, -1, 1);
      s.head += sin(k - 0.05) * 0.09;
      s.ant = sin(k * 3) * 0.05 + (k > 0.55 && k < 0.62 ? 0.22 : 0);
      s.dim = k > 0.86 && k < 0.9;
      s.jaw = 0.16 + 0.14 * ramp(k, 0.3, 0.36) * (1 - ramp(k, 0.42, 0.5));
      s.near.a2 += b * 3;
      s.near.a3 += sin(k * 2 - 0.1) * 5 - 16 * ramp(k, 0.62, 0.68) * (1 - ramp(k, 0.72, 0.8));
      s.far.a2 += sin(k * 2 - 0.2) * 3;
      s.far.a3 += sin(k * 2 - 0.3) * 5;
      s.tail = [0.38 + sin(k * 2 - 0.15) * 0.04, 0.3 + sin(k - 0.2) * 0.04];
      s.g = 0.8 + 0.2 * b;
      return s;
    },
    walk(k) {
      const s = rest(),
        b = sin(k * 2);
      gait(s, k, WALK.reach, 9, WALK.down);
      s.h += b * 1.3;
      s.pitch += sin(k * 2 + 0.2) * 0.02;
      s.head += sin(k * 2 - 0.15) * 0.05;
      s.near.a1 += sin(k) * 7;
      s.near.a2 += sin(k - 0.1) * 6;
      s.near.a3 += sin(k - 0.2) * 5;
      s.far.a1 -= sin(k) * 7;
      s.far.a2 -= sin(k - 0.1) * 6;
      s.far.a3 -= sin(k - 0.2) * 5;
      s.ant = sin(k * 2) * 0.06;
      s.tail = [0.36 + sin(k * 2 - 0.2) * 0.05, 0.3 + sin(k) * 0.05];
      return s;
    },
    // low and fast, claws cocked back beside its head
    run(k) {
      const s = rest(),
        b = sin(k * 2);
      gait(s, k, RUN.reach, 14, RUN.down);
      s.h = H0 - 3 + b * 2.4;
      s.pitch = P0 + 0.45 + sin(k * 2 + 0.2) * 0.04;
      s.head = 0.06 + sin(k * 2 - 0.15) * 0.06;
      s.jaw = 0.4;
      s.near = { a1: 104 + sin(k) * 9, a2: 2 + sin(k - 0.1) * 8, a3: -20 + sin(k - 0.2) * 7 };
      s.far = { a1: -22 - sin(k) * 8, a2: -74 - sin(k - 0.1) * 8, a3: -34 - sin(k - 0.2) * 7 };
      s.ant = -0.22 + sin(k * 2) * 0.06;
      s.tail = [0.22 + sin(k * 2 - 0.2) * 0.07, 0.16 + sin(k) * 0.05];
      return s;
    },
    // it has seen you: crouch, rear up with both claws spread, scream, settle
    alert(k) {
      const s = rest(),
        dip = ramp(k, 0, 0.14) * (1 - ramp(k, 0.16, 0.3)),
        up = ramp(k, 0.16, 0.32) * (1 - ramp(k, 0.8, 0.98)),
        shake = up > 0.95 ? sin(k * 18) : 0;
      s.h += up * 9 - dip * 8;
      s.x = -up * 7 - dip * 3;
      s.pitch += -up * 0.42 + dip * 0.12;
      s.head += -up * 0.5 + dip * 0.15 + shake * 0.035;
      s.jaw = 0.16 + up * 0.8;
      s.bristle = up; // spines fan out
      s.look = 0.6;
      s.ant = -up * 0.2 + shake * 0.07;
      s.near = { a1: mix(NEAR.a1, 92, up) + dip * 10, a2: mix(NEAR.a2, 4, up), a3: mix(NEAR.a3, -34, up) + shake * 4 - dip * 10 };
      s.far = { a1: mix(FAR.a1, -30, up), a2: mix(FAR.a2, -82, up), a3: mix(FAR.a3, -64, up) + shake * 4 };
      s.tail = [0.38 + up * 0.75 - dip * 0.2, 0.3 - up * 0.02 + shake * 0.02];
      s.feet[0].x += up * 8;
      s.feet[0].y = up * 13;
      s.feet[2].x -= up * 2;
      s.g = 1 + up * 0.7;
      s.e = 1 + up * 0.5;
      return s;
    },
    // rears, swings its head round, and comes down facing the other way (the picture flips halfway: see draw())
    turn(k) {
      const s = rest(),
        u = Math.sin(k * Math.PI);
      s.h += u * 4;
      s.pitch -= u * 0.16;
      s.head += u * 0.35;
      s.x = -u * 6;
      s.near = { a1: NEAR.a1 - u * 10, a2: NEAR.a2 - u * 10, a3: NEAR.a3 + u * 12 };
      s.far = { a1: FAR.a1 + u * 6, a2: FAR.a2 + u * 6, a3: FAR.a3 + u * 44 };
      s.tail = [0.38 + u * 0.1, 0.3 + u * 0.22];
      s.feet.forEach((f, i) => {
        f.x *= 1 - u * 0.45;
        f.y = u * (i % 3 ? 3 : 9);
      });
      return s;
    },
    fall(k) {
      const s = rest();
      s.pitch = P0 - 0.05;
      s.h = H0 + 6;
      s.near = { a1: 98 + sin(k) * 6, a2: 10, a3: -26 + sin(k) * 8 };
      s.far = { a1: -34 - sin(k) * 6, a2: -78, a3: -30 };
      s.feet.forEach((f, i) => {
        f.x *= 1.12;
        f.y = 5 + sin(k + i * 0.25) * 4;
      });
      s.ant = 0.3;
      s.tail = [0.55, 0.2 + sin(k) * 0.06];
      return s;
    },
    // struck: snaps back, its sensors cut out for a moment
    hurt(k) {
      const s = rest(),
        u = k < 0.2 ? ease(k / 0.2) : 1 - ramp(k, 0.2, 1);
      s.x = -u * 9;
      s.h -= u * 4;
      s.pitch -= u * 0.2;
      s.head -= u * 0.55;
      s.jaw = 0.16 + u * 0.7;
      s.ant = -u * 0.5;
      s.near = { a1: NEAR.a1 + u * 20, a2: NEAR.a2 - u * 20, a3: NEAR.a3 - u * 40 };
      s.far = { a1: FAR.a1 - u * 20, a2: FAR.a2 - u * 30, a3: FAR.a3 - u * 30 };
      s.tail = [0.38 + u * 0.15, 0.3 - u * 0.12];
      s.feet[2].x -= u * 5;
      s.feet[2].y = u * 6;
      s.e = k < 0.45 && Math.floor(k * 22) % 2 ? 0.1 : 1;
      s.flash = k < 0.12 ? 0.75 : k < 0.22 ? 0.35 : 0;
      return s;
    },
    // legs give out, it crashes down, the legs curl in, the lights fail one kind at a time
    death(k) {
      const s = rest(),
        hit = ramp(k, 0, 0.1) * (1 - ramp(k, 0.12, 0.32)),
        down = ramp(k, 0.16, 0.42),
        curl = ramp(k, 0.4, 0.78),
        bounce = Math.sin(clamp((k - 0.42) / 0.14, 0, 1) * Math.PI);
      s.x = -hit * 8 - down * 4;
      // it collapses all the way: hips down to the ground, the chest topples forward and lies flat
      s.h = H0 + hit * 6 - down * (H0 - 13) + bounce * 2.5;
      s.pitch = P0 - hit * 0.25 + down * (0.2 - P0);
      s.head = 0.2 - hit * 0.5 + down * 0.25;
      s.jaw = 0.16 + hit * 0.8 + down * 0.5;
      s.ant = -hit * 0.4 - down * 0.28;
      s.near = { a1: mix(NEAR.a1, 6, down) - hit * 40, a2: mix(NEAR.a2, -4, down) - hit * 30, a3: mix(NEAR.a3, -30, down) - hit * 20 };
      s.far = { a1: mix(FAR.a1, -10, down) - hit * 40, a2: mix(FAR.a2, -14, down) - hit * 30, a3: mix(FAR.a3, -26, down) };
      s.tail = [0.38 - down * 0.5 + hit * 0.2, 0.3 - down * 0.36];
      // feet slide outward as it drops, then stay splayed flat (curled-up legs would look like a spider)
      const slide = [30, -26, 26, -22],
        tuck = [-6, 4, -5, 5],
        lift = [5, 4, 2, 1];
      s.feet.forEach((f, i) => {
        f.x += slide[i] * down + tuck[i] * curl;
        f.y = lift[i] * curl + hit * (i % 2 ? 0 : 8);
      });
      const flick = Math.floor(k * 40) % 3 === 0 ? 0.1 : 1;
      s.e = k < 0.25 ? 1 : k < 0.6 ? flick : 0;
      s.g = (1 + hit) * (1 - ramp(k, 0.5, 1));
      s.dim = k > 0.3;
      s.flash = k < 0.04 ? 0.75 : k < 0.08 ? 0.35 : 0;
      return s;
    },
  };
  const BASE = {
    idle: { n: 48, fps: 16, loop: true },
    walk: { n: 24, fps: 45, loop: true },
    run: { n: 16, fps: 97, loop: true }, // (Dec 21: 285 px/s, a little faster than the marine runs (265); he has to dash or jump away)
    alert: { n: 48, fps: 30 },
    shoot: { n: 16, fps: 30 },
    slash: { n: 20, fps: 36 }, // the chop lands about 0.2-0.3 s in
    aim: { n: 14, fps: 14 / (V.aimTime || 0.5) }, // the wind-up before a burst
    guard: { n: 32, fps: 16, loop: true },
    guardwalk: { n: 24, fps: 45, loop: true },
    pounce: { n: 12, fps: 30 },
    leap: { n: 6, fps: 18, loop: true },
    stun: { n: 24, fps: 20, loop: true },
    turn: { n: 10, fps: 30 },
    fall: { n: 8, fps: 16, loop: true },
    hurt: { n: 12, fps: 30 },
    death: { n: 40, fps: 30 },
  };
  const ANIMS = {};
  for (const n of V.anims) ANIMS[n] = n === "fly" ? { n: 16, fps: 30, loop: true } : (n === "shoot" && V.shootAnim) || BASE[n];
  POSES.fly = POSES.idle;
  // A flyer: legs tucked and dangling, chest leaned forward, abdomen hanging, wings beating (4 frames a beat).
  const BEAT = [-1.85, -2.35, -2.95, -2.35];
  function pose(name, k, i, tilt = 0) { // tilt = degrees the barrel points up
    const s = POSES[name](k);
    if (tilt) {
      s.near.a3 -= tilt; // the cannon follows the aim, the arm lifts with it, the chest leans back
      s.near.a2 -= tilt * 0.6;
      s.near.a1 -= tilt * 0.25;
      s.pitch -= tilt * 0.0025;
      s.head -= tilt * 0.005;
    }
    if (!V.wings) return s;
    const dead = name === "death" ? ramp(k, 0.2, 0.45) : 0;
    s.wing = mix(BEAT[i % 4], Math.PI - 0.1, dead); // a dead wasp's wings fold back along its body
    if (name !== "death" || k < 0.3) {
      s.feet = [18, -8, 12, -14].map((x, j) => ({ x, y: 9 + (name === "fly" ? sin(k * 2 + j * 0.2) * 2 : 0) }));
      s.pitch += 0.45;
      s.tail[0] -= 0.55;
      if (name === "fly") s.h += sin(k * 2) * 2;
    }
    return s;
  }

  // Every frame is painted once, the first time it is shown.
  const cache = {};
  function frame(name, i, aim = 0) {
    if (!AIMED[name]) aim = 0;
    const key = aim ? name + aim : name, list = cache[key] || (cache[key] = []);
    return list[i] || (list[i] = build(pose(name, ANIMS[name].loop ? i / ANIMS[name].n : i / (ANIMS[name].n - 1), i, aim * AIM_STEP)));
  }
  // soft round lights, one small picture per colour
  const lamps = {};
  function lamp(c, x, y, r, colour, a) {
    let L = lamps[colour];
    if (!L) {
      L = lamps[colour] = document.createElement("canvas");
      L.width = L.height = 64;
      const q = L.getContext("2d"),
        gr = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${colour},1)`);
      gr.addColorStop(0.4, `rgba(${colour},.35)`);
      gr.addColorStop(1, `rgba(${colour},0)`);
      q.fillStyle = gr;
      q.fillRect(0, 0, 64, 64);
    }
    c.globalAlpha = clamp(a, 0, 1);
    c.drawImage(L, x - r, y - r, r * 2, r * 2);
  }

  const pick = (name, t) => {
    const A = ANIMS[name];
    const i = Math.floor(t * A.fps);
    return A.loop ? i % A.n : Math.min(A.n - 1, i);
  };
  return {
    name: V.name,
    W: V.W, // hit box
    H: V.H,
    flying: !!V.wings,
    ANIMS,
    // where its blaster's muzzle is, from the point it stands on, facing right (null if it has no blaster)
    muzzle: (name, t, aim = 0) => frame(name, pick(name, t), aim).marks.muzzle || null,
    // paint one frame that isn't painted yet, the ones shown first first (room-cache.js, while the screen is black)
    warm() {
      for (const n of [...WARM_FIRST.filter((n) => ANIMS[n]), ...Object.keys(ANIMS)])
        for (let i = 0; i < ANIMS[n].n; i++)
          if (!(cache[n] && cache[n][i])) {
            frame(n, i);
            return true;
          }
      for (const n of Object.keys(AIMED).filter((n) => ANIMS[n])) // then the same with the barrel tipped
        for (const step of AIM_WARM[V.name] || [])
          for (let i = 0; i < ANIMS[n].n; i++)
            if (!(cache[n + step] && cache[n + step][i])) {
              frame(n, i, step);
              return true;
            }
      return false;
    },
    // ground covered per second when the feet grip without sliding: the enemy code moves at exactly this speed
    walkSpeed: ANIMS.walk ? ((2 * WALK.reach * SCALE) / WALK.down) * (ANIMS.walk.fps / ANIMS.walk.n) : 0,
    runSpeed: ANIMS.run ? ((2 * RUN.reach * SCALE) / RUN.down) * (ANIMS.run.fps / ANIMS.run.n) : 0,
    length: (name) => ANIMS[name].n / ANIMS[name].fps,
    // Draw it standing on (x, y). face = 1 right, -1 left; t = seconds into the animation; time = the game clock
    draw(c, x, y, face, name, t, time, alpha = 1, aim = 0) {
      const A = ANIMS[name],
        i = pick(name, t),
        f = frame(name, i, aim);
      if (name === "turn" && i >= A.n / 2) face = -face;
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(face, 1);
      c.globalAlpha = alpha;
      c.drawImage(f.canvas, -P.OX, -P.OY);
      c.globalCompositeOperation = "lighter";
      f.glows.forEach(([gx, gy, r, colour, a], n) => {
        if (a > 0.02) lamp(c, gx, gy, r, colour, a * alpha * (0.82 + 0.18 * Math.sin(time * 3 + n)));
      });
      c.restore();
    },
  };
}

// gunScale = its cannon's size, kick = how far a shot shoves it back, kickTurn = how much the barrel tips up, shootAnim = a short shot so it can fire in quick bursts
const KNIGHT_SPEC = { name: "knight", scale: 0.62, W: 34, H: 66, h0: 50, p0: -1.3, near: "gun", far: "claw",
  gunScale: 1.55, kick: 2.2, kickTurn: 0.25, shootAnim: { n: 8, fps: 36 }, aimTime: 0.5,
  anims: ["idle", "walk", "run", "alert", "aim", "shoot", "slash", "guard", "guardwalk", "pounce", "leap", "turn", "fall", "hurt", "stun", "death"] };
const HiveKnight = makeUprightBug(KNIGHT_SPEC),
  HiveKnightJungle = makeUprightBug({ ...KNIGHT_SPEC, camo: true });
