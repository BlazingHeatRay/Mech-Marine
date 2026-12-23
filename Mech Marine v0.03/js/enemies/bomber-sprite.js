/*
 * bomber-sprite.js — draws and animates the Hive Bomber (Dec 21 2026) and its goo bombs.
 *
 * Design picked over three concept rounds (the "Hive Bomber concepts" artifact, round 3): a compact armoured beetle with
 * a rhino horn, a shoulder shield, a crown of blades and raised wing cases. Its enlarged striped abdomen hangs down
 * almost straight, glowing goo sacs in its sides, and ends in an open hole (no sting, no barrel) that drops the bombs.
 * Same rules as the other bugs: yellow shell, black armour, yellow lights, hexagon eyes, ant jaws, never a spider.
 * The jungle variant wears more camo than the others (Blaze's wish): hood, big mantle, a net over the near wing case,
 * and rags on the abdomen.
 *
 * Parts: head(), wing(), leg(), gooBelly() (the abdomen), dropHole(), body(). A pose is the handful of numbers in rest();
 * each animation in POSES changes them over time (k = 0..1). Every frame is painted once, then kept.
 * drawGoo(c, x, y, time, o): one goo bomb. o.stuck = splatted on the ground (x, y = the ground under it), o.hot = its core
 * flashing, o.swell 0-1 = swelling before it bursts, o.turn = the way it flies, in radians (then it has a tail).
 * What it does is in bomber.js.
 */

function makeHiveBomber(camo) {
  const SCALE = 0.5,
    GOO_SCALE = 0.88; // the bombs
  const YEL = ["#fff2a6", "#ffd23c", "#f0b419", "#b37810", "#6a430c"],
    FYEL = ["#c9a24a", "#b08530", "#8f6620", "#654515", "#3e2a0e"],
    BLK = ["#6c6a70", "#34333a", "#1f1e24", "#141318", "#0a0a0d"],
    FBLK = ["#3c3b42", "#232228", "#17161b", "#0f0e12", "#08080a"],
    WING = ["#fffbe0", "#fff0b0", "#f6dc8a", "#cdb060", "#8a7438"],
    FWING = ["#d9c992", "#c4b076", "#a89458", "#7c6a3a", "#4e4224"],
    EYE = ["#fffde0", "#fff27a", "#ffd23c", "#c98a12", "#7a4a0a"],
    DEADEYE = ["#5e663e", "#4a5231", "#3a4127", "#2c321e", "#1f2416"],
    HOT = "#ffd6c8", L_YEL = "255,206,40", L_RED = "255,60,40";
  let G = 1, LIGHT = "#fff27a"; // how bright its lights are in the frame being painted (0 = dead)
  const D = Math.PI / 180, sin = (k) => Math.sin(k * Math.PI * 2),
    mix = (a, b, k) => a + (b - a) * k,
    ease = (k) => k * k * (3 - 2 * k),
    ramp = (k, a, b) => ease(clamp((k - a) / (b - a), 0, 1)); // 0 before a, 1 after b
  const P = makePlatePainter(250, 230, 125, 125),
    { at, patch, line, dot } = P,
    C = makeCamo(P, camo, [BLK], [FBLK]),
    plate = C.plate,
    S = (pts, k = 1, m = 1) => pts.map(([x, y]) => [x * k, y * k * m]),
    glow = (x, y, r, c, a) => P.glow(x, y, r * 0.55, c, a * G);
  const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };
  function speckle(seed, n, x0, y0, x1, y1, cols) {
    for (let i = 0; i < n; i++) {
      const h = hash(seed * 977 + i * 131), x = x0 + ((h & 255) / 255) * (x1 - x0), y = y0 + (((h >>> 8) & 255) / 255) * (y1 - y0), c = cols[(h >>> 16) % cols.length];
      (h >>> 20) % 3 ? dot(x, y, c) : line(x, y, x + 2, y + 1, c);
    }
  }
  const rivet = (x, y, c = BLK) => { dot(x, y, c[0]); dot(x + 1.7, y + 1.7, c[4]); };

  // ===== Shared parts =====
  function spine(x, y, a, L, w = 6, c = BLK) {
    at(x, y, a * D, () => {
      plate([[0, -w], [L * 0.4, -w * 0.75], [L, 0], [L * 0.35, w * 0.8], [0, w]], c, { l: 1, d: 2, cast: 1 });
      if (c === BLK) line(L * 0.15, -w * 0.35, L * 0.6, -w * 0.15, LIGHT);
      line(L * 0.32, -w * 0.7, L * 0.3, w * 0.7, c[4]);
      line(L * 0.33, -w * 0.6, L * 0.31, w * 0.6, c[0]);
    });
  }
  function horn(x, y, a, bend, L, w, cols) {
    const top = [], bot = [], N = 8;
    let cx = x, cy = y, g = a;
    for (let i = 0; i <= N; i++) {
      const hw = w * (1 - (i / N) * 0.92), nx = -Math.sin(g), ny = Math.cos(g);
      top.push([cx + nx * hw, cy + ny * hw]);
      bot.push([cx - nx * hw, cy - ny * hw]);
      cx += Math.cos(g) * (L / N); cy += Math.sin(g) * (L / N); g += bend / N;
    }
    plate([...top, ...bot.reverse()], cols, { l: 1, d: 2, cast: 1 });
  }
  // blade-framed wasp wing, long: two panes, veins, a black leading blade
  function wing(x, y, a, L, near, w = 1) {
    const c = near ? BLK : FBLK, v = near ? "#6a5420" : "#4e3e18";
    at(x, y, a * D, () => {
      plate(S([[0, -3], [30, -11], [70, -13], [100, -3], [82, 7], [44, 12], [8, 6]], L / 100).map(([p, q]) => [p, q * w]), near ? WING : FWING, { l: 1, d: 1, alpha: near ? 0.5 : 0.55 });
      const k = L / 100;
      for (const [p, q, r, s] of [[4, 0, 92, -2], [20, 2, 76, 5], [30, -10, 34, 9], [52, -12, 54, 9], [72, -12, 70, 7]]) line(p * k, q * k * w, r * k, s * k * w, v);
      patch(S([[74, -13], [86, -9], [84, -5], [73, -7]], k).map(([p, q]) => [p, q * w]), BLK[2]);
      plate(S([[-4, -5], [26, -14], [62, -17], [86, -11], [60, -12.5], [28, -8], [0, 2]], k).map(([p, q]) => [p, q * w]), c, { l: 1, d: 1 });
      line(8 * k, -7 * k * w, 50 * k, -14 * k * w, c[0]);
    });
  }
  // helmet with a cluster of hexagon eyes and ant jaws, like the knight's
  function head(x, y, a, k, jaw, horns) {
    at(x, y, a, () => {
      const jawP = [[-3, -2.5], [10, -3], [13, -8], [17, -3], [22, -9], [26, -4], [38, -11], [35, -1], [24, 3], [-3, 2.5]];
      at(17 * k, 5 * k, 0.3 - jaw * 0.4, () => plate(S(jawP, k * 0.66, -1), FBLK, { l: 1, d: 1 }));
      at(13 * k, 8 * k, 0.5 + jaw * 0.5, () => plate(S(jawP, k * 0.7), BLK, { l: 1, d: 1 }));
      horns(0);
      plate(S([[-11, -3], [-14, -12], [-8, -19], [4, -22], [17, -19], [26, -10], [30, 1], [26, 9], [12, 12], [-2, 10], [-9, 5]], k), BLK, { l: 1, d: 2, cast: 1 });
      line(-12 * k, -12 * k, -6 * k, -18 * k, BLK[0]);
      line(-4 * k, -17 * k, 14 * k, -18 * k, BLK[0]);
      line(-2 * k, -14 * k, 2 * k, 9 * k, BLK[4]);
      patch(S([[-8, 2], [1, 2], [2, 9], [-3, 9]], k), YEL[2]); // cheek of the bug under the helmet
      for (const q of [4, 7]) line(12 * k, q * k, 23 * k, (q - 1) * k, BLK[4]);
      rivet(-5 * k, -12 * k); rivet(10 * k, -15 * k);
      [[9.5, -6], [15.2, -9.3], [15.2, -2.7], [20.9, -6], [20.9, 0.6], [26, -2.7]].forEach(([p, q], j) => {
        const h = [0, 1, 2, 3, 4, 5].map((n) => [p + Math.cos((n * Math.PI) / 3) * 3.5, q + Math.sin((n * Math.PI) / 3) * 3.5]);
        plate(S(h, k), j === 2 ? ["#c98a12", "#8a5a0e", "#5a3608", "#3a2408", "#22160a"] : G > 0.25 ? EYE : DEADEYE, { l: 1, d: 1 });
      });
      glow(17 * k, -5 * k, 17, L_YEL, 0.6);
      horns(1);
    });
  }
  // a tucked, armoured leg: thigh from (x,y) along a1, then a spike shin along a2 (degrees)
  function leg(x, y, a1, L1, a2, L2, near) {
    const c = near ? BLK : FBLK, ex = x + Math.cos(a1 * D) * L1, ey = y + Math.sin(a1 * D) * L1;
    at(x, y, a1 * D, () => {
      plate([[-4, -6], [L1 * 0.6, -7], [L1 + 3, -3], [L1 + 3, 4], [-4, 5]], near ? YEL : FYEL, { l: 1, d: 2 });
      plate([[0, -7], [L1 * 0.7, -8], [L1 * 0.8, -1], [2, 0]], c, { l: 1, d: 1 });
    });
    at(ex, ey, a2 * D, () => {
      plate([[-5, -6], [8, -6], [L2 * 0.6, -3], [L2, 0], [L2 * 0.5, 4], [6, 6], [-5, 5]], c, { l: 1, d: 2, cast: near ? 1 : 0 });
      if (near) { line(4, 0, L2 * 0.4, 0, LIGHT); line(L2 * 0.55, -3, L2 * 0.55, 3, c[0]); }
    });
  }
  // ===== The Bomber =====
  // the drop hole at the end of the abdomen, where the sting would be; +x points out of it
  function dropHole(s) {
    const open = 1 + s.arm * 0.25,
      oval = (x, rx, ry) => Array.from({ length: 14 }, (_, n) => [x + Math.cos((n * Math.PI) / 7) * rx * open, Math.sin((n * Math.PI) / 7) * ry * open]);
    plate(oval(2, 11, 19), BLK, { l: 1, d: 1 }); // the lip
    plate(oval(3, 8, 14.5), ["#5a2408", "#3a1605", "#220c03", "#160803", "#0e0502"], { l: 1, d: 2, ink: false }); // the hole
    patch(oval(1, 5, 10), GOO[3]);
    patch(oval(0, 3, 7), s.arm > 0.2 ? GOO[1] : GOO[2]); // goo waiting inside
    P.mark("muzzle", 16, 0);
    glow(4, 0, 18, L_GOO, 0.45 + s.arm * 0.9);
    if (s.arm > 0.4) { // the next bomb squeezing out
      const r = 14 * s.arm;
      plate([[2, -r], [8 + r * 0.6, -r * 0.8], [10 + r, -r * 0.3], [10 + r, r * 0.3], [8 + r * 0.6, r * 0.8], [2, r]], GOO, { l: 2, d: 2 });
    } else if (s.kick) for (const q of [-7, 1, 7]) plate([[3, q - 2.5], [14 + (q % 2) * 7, q], [3, q + 2.5]], GOO, { l: 1, d: 1 }); // strings of goo
  }
  const LIVEGOO = ["#fffbd0", "#ffd05a", "#ff9a1e", "#c05a0c", "#6a2c08"],
    DEADGOO = ["#8a6a3c", "#6e4c22", "#523414", "#38220c", "#241608"],
    L_GOO = "255,150,30";
  let GOO = LIVEGOO;
  function gooBelly(s) {
    const R = [18, 27, 31, 28, 21], Lg = [14, 19, 21, 20, 15], J = [];
    let px = -28, py = 2, a = s.curl[0] * D;
    R.forEach((r, i) => {
      J.push([px, py, a, r * (1 + 0.1 * Math.max(0, sin(s.k * 2 - i * 0.16)) + (i ? 0.1 * s.arm : 0))]);
      px += Math.cos(a) * Lg[i]; py += Math.sin(a) * Lg[i]; a -= s.curl[1] * D;
    });
    for (let i = R.length - 1; i >= 0; i--) {
      const [x, y, g, r] = J[i], l = Lg[i];
      at(x, y, g, () => {
        plate([[-4, -r * 0.9], [4, -r], [l + 2, -r * 0.94], [l + 7, r * 0.9], [l * 0.5, r + 1], [-6, r * 0.94]], YEL, { l: 2, d: 3, cast: 1 });
        patch([[l * 0.7, -r - 3], [l + 6, -r - 3], [l + 10, r + 3], [l * 0.8, r + 3]], BLK[2]);
        line(l * 0.7, -r, l * 0.8, r, BLK[0]);
        speckle(i * 7 + 3, 8, 1, -r * 0.8, l * 0.6, r * 0.8, [YEL[3], YEL[4], YEL[1]]);
        if (i > 0 && i < 4) {
          // a sac of goo glowing through the shell
          plate([[-1, -r * 0.12], [5, -r * 0.34], [l * 0.72, -r * 0.2], [l * 0.78, r * 0.24], [6, r * 0.42], [-1, r * 0.24]], GOO, { l: 1, d: 2 });
          dot(4, -r * 0.1, GOO[0]); dot(7, r * 0.1, GOO[1]);
          glow(5, 0, 16, L_GOO, 0.4 + s.arm * 0.7);
        }
        if (i < 4) { // armour along the outside of the curve
          plate([[-3, r * 0.84], [l * 0.9, r * 0.8], [l + 6, r + 1], [l * 0.5, r + 4], [-5, r + 2]], BLK, { l: 1, d: 1 });
          line(l * 0.2, r, l * 0.8, r, LIGHT);
        }
        // jungle camo: rags tied over the outside of two rings, hanging toward the tip
        if (i === 1 || i === 3) C.cloth([[-5, r * 0.02], [-6, r * 0.5], [-4, r + 5], [l * 0.5, r + 7]], { hang: [0.9, -0.42], len: 21, n: 6, folds: [[-2, r * 0.8, l * 0.6, r * 0.6], [-3, r * 0.35, l * 0.5, r * 0.25]] });
      });
    }
    at(px, py, a - 0.12, () => dropHole(s)); // painted last, so you can see into it
  }
  function body(s) {
    const lift = s.lift; // the wing cases
    at(6, -20, (-126 + lift) * D, () => plate([[0, -9], [20, -17], [46, -16], [64, -3], [50, 8], [22, 11], [0, 7]], FBLK, { l: 1, d: 2 }));
    wing(-4, -18, s.wing - 58, 92, false, 1.5);
    leg(18, 13, 40, 13, 96, 20, false);
    gooBelly(s);
    // compact hull
    plate([[-34, -4], [-24, -20], [-2, -28], [22, -25], [38, -10], [40, 6], [28, 18], [4, 23], [-22, 18]], YEL, { l: 2, d: 3, cast: 2 });
    speckle(23, 20, -28, -12, 30, 16, [YEL[3], YEL[4], YEL[1]]);
    for (const x of [-16, -2]) line(x, -4, x + 2, 20, YEL[3]);
    leg(8, 16, 60, 11, 118, 18, true);
    leg(26, 12, 38, 13, 92, 22, true);
    for (const [x, y, a, L] of [[4, -25, -112, 30], [15, -25, -88, 34], [25, -21, -64, 28]]) spine(x, y, a, L, 6);
    plate([[-4, -28], [22, -29], [42, -14], [46, 3], [34, 13], [22, 3], [10, -8], [-6, -13]], BLK, { l: 2, d: 3, cast: 2 });
    line(0, -25, 22, -25, BLK[0]); line(24, -23, 39, -11, BLK[0]);
    line(12, -28, 14, -8, BLK[4]); line(14, -28, 16, -8, BLK[0]);
    patch([[24, -7], [36, -3], [35, 0], [24, -4]], LIGHT); glow(30, -4, 10, L_YEL, 0.4);
    rivet(4, -18); rivet(22, -18);
    C.cloth([[-34, -6], [-24, -22], [-4, -31], [12, -32], [30, -29], [45, -13]], { hang: [-0.12, 1], len: 21, n: 9, folds: [[-18, -19, -20, 0], [0, -27, -3, -6], [20, -28, 20, -8], [34, -22, 34, -6]], holes: [[[4, -18], [12, -20], [11, -11], [5, -12]], [[-20, -10], [-14, -13], [-13, -6], [-19, -4]], [[25, -14], [30, -15], [30, -9], [26, -8]]], under: YEL[2] });
    head(48, 2, 0.08 + s.head, 0.98, s.jaw, (n) => {
      if (n) C.cloth([[-15, -2], [-15, -13], [-8, -21], [5, -24], [16, -21]], { hang: [-0.5, 0.75], len: 12, n: 5, folds: [[-4, -19, -10, -4]] }); // hood
      if (n) { horn(18, -17, -0.4, -1.2, 46, 8.5, YEL); horn(2, -20, -1.7, 0.9, 20, 5, BLK); }
    });
    wing(-8, -21, s.wing - 42, 102, true, 1.5);
    at(0, -22, (-144 + lift) * D, () => {
      plate([[0, -9], [20, -18], [48, -18], [70, -5], [54, 10], [24, 12], [0, 8]], BLK, { l: 1, d: 2, cast: 2 });
      plate([[13, -7], [42, -10], [56, -4], [44, 4], [17, 5]], YEL, { l: 1, d: 2 });
      for (const q of [20, 31, 42]) patch([[q, -13], [q + 5, -13], [q + 1, 8], [q - 4, 8]], BLK[2]);
      line(6, -10, 44, -15, BLK[0]); rivet(5, 0);
      C.cloth([[4, -11], [22, -19], [40, -20]], { hang: [0.12, 1], len: 22, n: 5, folds: [[14, -14, 15, 0], [28, -18, 29, -2]], holes: [[[20, -8], [26, -9], [25, -2], [21, -2]]], under: YEL[2] });
      C.cloth([[52, -18], [62, -12], [72, -4]], { hang: [-0.35, 0.9], len: 13, n: 3 });
    });
  }
  // a goo ball: st 0 = in the air, 1 = stuck to the ground; hot = the core flashing, sw = swelling before it bursts
  function gooBall(st, hot, sw, tail) {
    const k = 1 + sw * 0.3;
    if (!st) {
      if (tail) plate([[-8, -6], [-24, -3], [-32, 1], [-22, 4], [-8, 6]], GOO, { l: 1, d: 1 });
      plate(S([[-9, -5], [-4, -10], [4, -10], [10, -4], [10, 4], [4, 10], [-4, 10], [-10, 4]], k), GOO, { l: 2, d: 3 });
    } else {
      plate([[-26, 0], [-20, -4], [-10, -5], [10, -5], [19, -4], [25, 0]], GOO, { l: 1, d: 1 }); // splat
      plate(S([[-15, 0], [-13, -10], [-6, -17], [5, -17], [12, -11], [15, 0]], k), GOO, { l: 2, d: 3 });
    }
    const y = st ? -8 * k : 0;
    patch(S([[-5, -3], [-2, -5.5], [3, -5.5], [6, -2], [5, 3], [1, 5.5], [-4, 4]], k).map(([p, q]) => [p, q + y]), hot ? HOT : "#d2220f");
    dot(-5 * k, y - 6 * k, GOO[0]); dot(-3 * k, y - 7 * k, GOO[0]);
    glow(0, y, 26, hot ? L_RED : L_GOO, hot ? 1 : 0.6);
  }


  // ===== Poses =====
  const rest = () => ({
    x: 0, y: 0, // body centre, off its hovering place
    pitch: 0, // + = nose down
    head: 0,
    jaw: 0.25,
    wing: -104, // where the near wings point, degrees
    lift: 0, // the wing cases: + = lower
    curl: [146, 15], // which way the abdomen leaves the body, and how much each ring turns toward the ground
    arm: 0, // 0-1: hole open, next bomb bulging out
    kick: 0, // a bomb has just gone: strings of goo
    k: 0,
    g: 1, // its lights
    flash: 0,
  });
  const POSES = {
    fly(k) {
      const s = rest();
      s.y = sin(k) * 1.5;
      s.head = sin(k - 0.1) * 0.04;
      s.jaw = 0.25 + sin(k) * 0.08;
      s.curl = [146 + sin(k - 0.2) * 2, 15 + sin(k - 0.3)];
      return s;
    },
    // it has seen him: rears back, wing cases up, jaws wide
    alert(k) {
      const s = rest(), up = ramp(k, 0.1, 0.32) * (1 - ramp(k, 0.8, 1)), shake = up > 0.95 ? sin(k * 14) : 0;
      s.pitch = -up * 0.24;
      s.y = -up * 5;
      s.head = -up * 0.2 + shake * 0.04;
      s.jaw = 0.25 + up * 0.75;
      s.lift = up * 16;
      s.curl = [146 - up * 8, 15 + up * 4];
      s.g = 1 + up * 0.6;
      return s;
    },
    // the warning before each bomb: the abdomen fills, the hole opens and the bomb bulges out
    swell(k) {
      const s = rest(), u = ease(k);
      s.arm = u;
      s.pitch = -u * 0.05;
      s.y = u * 2;
      s.jaw = 0.25 + u * 0.4;
      s.k = k * 0.5;
      return s;
    },
    // the bomb has dropped: it bobs up, lighter
    drop(k) {
      const s = rest(), u = 1 - ramp(k, 0, 1);
      s.kick = k < 0.6 ? 1 : 0;
      s.y = -u * 5;
      s.pitch = -u * 0.08;
      s.curl = [146 + u * 5, 15 - u * 3];
      s.jaw = 0.25 + u * 0.4;
      return s;
    },
    turn(k) {
      const s = rest(), u = Math.sin(k * Math.PI);
      s.pitch = -u * 0.12;
      s.curl = [146 - u * 26, 15 - u * 6]; // the heavy abdomen swings through under it
      s.head = u * 0.15;
      return s;
    },
    hurt(k) {
      const s = rest(), u = k < 0.2 ? ease(k / 0.2) : 1 - ramp(k, 0.2, 1);
      s.x = -u * 6;
      s.pitch = -u * 0.28;
      s.head = -u * 0.3;
      s.jaw = 0.25 + u * 0.7;
      s.curl = [146 - u * 20, 15 + u * 6];
      s.flash = k < 0.12 ? 0.75 : k < 0.22 ? 0.35 : 0;
      return s;
    },
    // cut off from the hive: sags, sways, lights stuttering
    stun(k) {
      const s = rest();
      s.pitch = 0.22 + sin(k) * 0.08;
      s.head = 0.3;
      s.jaw = 0.1;
      s.lift = -8;
      s.curl = [132 + sin(k) * 5, 9];
      s.g = Math.floor(k * 12) % 4 === 0 ? 0.2 : 0.55;
      return s;
    },
    // jolts, then falls: wings fold back, the abdomen goes limp behind it, lights and goo die out
    death(k) {
      const s = rest(), hit = ramp(k, 0, 0.1) * (1 - ramp(k, 0.12, 0.3)), down = ramp(k, 0.14, 0.42);
      s.x = -hit * 6;
      s.y = down * 27; // from hovering height down to lying on its belly
      s.pitch = -hit * 0.3 + down * 0.1;
      s.head = -hit * 0.4 + down * 0.35;
      s.jaw = 0.25 + hit * 0.7 + down * 0.3;
      s.lift = -down * 20;
      s.curl = [mix(146, 184, down), mix(15, 2, down)];
      const flick = Math.floor(k * 40) % 3 === 0 ? 0.1 : 1;
      s.g = k < 0.2 ? 1 + hit : k < 0.5 ? flick : 0;
      s.flash = k < 0.04 ? 0.75 : k < 0.08 ? 0.35 : 0;
      return s;
    },
  };
  const ANIMS = {
    fly: { n: 32, fps: 30, loop: true },
    alert: { n: 32, fps: 30 },
    swell: { n: 9, fps: 27 }, // 0.33 s
    drop: { n: 6, fps: 30 },
    turn: { n: 10, fps: 30 },
    hurt: { n: 12, fps: 30 },
    stun: { n: 24, fps: 20, loop: true },
    death: { n: 36, fps: 30 },
  };
  const W = 60, H = 62, // hit box: shell and abdomen, not the wings or the horn
    MID = 41; // how high its body centre is above the bottom of the hit box
  const BEAT = [12, -14, -34, -14]; // the wings beat 4 frames a beat
  const cache = {};
  function frame(name, i) {
    const list = cache[name] || (cache[name] = []);
    if (list[i]) return list[i];
    const A = ANIMS[name], k = A.loop ? i / A.n : i / (A.n - 1), s = POSES[name](k), dead = name === "death" ? ramp(k, 0.16, 0.4) : 0;
    s.wing = mix(-104 + BEAT[i % 4], -140, dead);
    s.lift += dead ? 0 : BEAT[i % 4] * 0.12;
    G = s.g;
    LIGHT = G > 0.25 ? "#fff27a" : "#4a3f1c";
    GOO = G > 0.25 ? LIVEGOO : DEADGOO;
    C.begin(SCALE);
    at(s.x, s.y, s.pitch, () => body(s));
    return (list[i] = P.finish(s.flash));
  }
  const pick = (name, t) => {
    const A = ANIMS[name], i = Math.floor(t * A.fps);
    return A.loop ? i % A.n : Math.min(A.n - 1, i);
  };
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
  function blit(c, f, x, y, face, time, alpha, tilt = 0) {
    c.save();
    c.translate(Math.round(x), Math.round(y));
    c.scale(face, 1);
    if (tilt) c.rotate(tilt);
    c.globalAlpha = alpha;
    c.drawImage(f.canvas, -P.OX, -P.OY);
    c.globalCompositeOperation = "lighter";
    f.glows.forEach(([gx, gy, r, colour, a], n) => {
      if (a > 0.02) lamp(c, gx, gy, r, colour, a * alpha * (0.82 + 0.18 * Math.sin(time * 5 + n)));
    });
    c.restore();
  }
  const goo = {};
  return {
    // paint one frame that isn't painted yet (room-cache.js, while the screen is black)
    warm() {
      for (const n of [...WARM_FIRST.filter((n) => ANIMS[n]), ...Object.keys(ANIMS)])
        for (let k = 0; k < ANIMS[n].n; k++)
          if (!(cache[n] && cache[n][k])) {
            frame(n, k);
            return true;
          }
      return false;
    },
    name: "bomber",
    W,
    H,
    flying: true,
    ANIMS,
    // the drop hole, from the bottom middle of its hit box, facing right
    muzzle: () => {
      const m = frame("swell", ANIMS.swell.n - 1).marks.muzzle;
      return [m[0], m[1] - MID];
    },
    walkSpeed: 0,
    runSpeed: 0,
    backSpeed: 0,
    length: (name) => ANIMS[name].n / ANIMS[name].fps,
    // (x, y) = the bottom middle of its hit box. face = 1 right, -1 left; t = seconds into the animation
    draw(c, x, y, face, name, t, time, alpha = 1) {
      const i = pick(name, t);
      if (name === "turn" && i >= ANIMS[name].n / 2) face = -face;
      blit(c, frame(name, i), x, y - MID, face, time, alpha);
    },
    drawGoo(c, x, y, time, o = {}) {
      const sw = Math.round((o.swell || 0) * 3) / 3, fly = o.turn !== undefined, key = [o.stuck ? 1 : 0, o.hot ? 1 : 0, sw, fly ? 1 : 0].join();
      if (!goo[key]) {
        G = 1;
        GOO = LIVEGOO;
        C.begin(GOO_SCALE);
        gooBall(o.stuck, o.hot, sw, fly);
        goo[key] = P.finish();
      }
      blit(c, goo[key], x, y, 1, time, 1, o.turn || 0);
    },
  };
}

const HiveBomber = makeHiveBomber(false),
  HiveBomberJungle = makeHiveBomber(true);
