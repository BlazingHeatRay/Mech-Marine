/*
 * marine-sprite.js — draws and animates the player character, the Mech Marine.
 *
 * Nothing here is a picture file. The marine is built from about 40 armour plates. Each plate is a
 * small outline shape (see SHAPES) that gets moved and rotated into place, then painted by plate():
 *   1. a dark ink line around it, like a comic or anime drawing
 *   2. flat bands of light and shadow, worked out from which edges face the light
 *   3. panel lines, stripes and lamps on top (line(), dot(), patch())
 * Because the shading is worked out fresh each frame, arms and legs can bend to any angle and still look right.
 *
 * Units: 1 unit = 1 game pixel. (0,0) is the ground between the feet, +x is forward, -y is up.
 * The marine is drawn facing right and mirrored when he faces left.
 *
 * Where to change things:
 *   colours ................ INK, GREEN, BACK, GREY, DARK, RED lists just below
 *   armour shapes .......... SHAPES
 *   arm and leg lengths .... ARM1, ARM2, LEG1, LEG2
 *   how heavy he walks ..... STRIDE, and the run part of pose()
 *   jet power .............. thrust(): how hard the jets flare, the shockwaves, smoke, dust and camera kick
 *   claw attack ............ ATKS (angles) and AT (timing); the dash attack is ATKS.x and ATX
 *   where the rifle points . aim() picks the direction, RIFLE_POSES says where the arm goes for each one
 */

const Marine = (() => {
  // ===== Colours. Each armour list runs: bright edge, light, base, shadow, deep shadow =====
  const INK = "#070b08";
  const GREEN = ["#cfe08e", "#8fae55", "#5c7f3c", "#3a5a2e", "#213a20"];
  const BACK = ["#86a054", "#5f8040", "#42622f", "#2b4625", "#182b19"]; // same armour on the far side, in shade
  const BODY = ["#a9bf70", "#73934a", "#4b6c36", "#304d2a", "#1b311c"]; // torso and thighs: a step darker so the arms stand out
  const SHELL = ["#c4d2d4", "#86979c", "#596970", "#3a474e", "#20292f"]; // blue-grey jetpack skin
  const GREY = ["#f0f4ee", "#b4beb8", "#828e8a", "#56605e", "#343c3b"];
  const DARK = ["#8d9a98", "#56615f", "#39423f", "#252c2b", "#151a1a"]; // joints and machinery
  const STEEL = ["#ffffff", "#dfe8ea", "#aab8bd", "#6f7d84", "#465157"]; // claws
  const GLASS = ["#ff7a58", "#e0281c", "#a8140f", "#6c0b0a", "#3c0606"]; // visor
  const RED = "#ff2d1f",
    HOT = "#ffe2cc",
    CYAN = "#8ffaff",
    TEAL = "#2fc4d8",
    DTEAL = "#14505c";

  const D2R = Math.PI / 180;
  const ARM1 = 17, // shoulder to elbow
    ARM2 = 18, // elbow to wrist
    LEG1 = 12, // hip to knee
    LEG2 = 13, // knee to ankle
    STRIDE = 27; // bigger = longer, slower steps
  // Rifle arm: where the elbow sits for each direction he can aim (degrees: -90 = up, 0 = forward, 90 = down).
  // In between, the arm swings smoothly from one to the next.
  const RIFLE_POSES = [
    { a: -90, x: 0, y: -53 }, // up: arm raised beside his head
    { a: -45, x: 14, y: -28 },
    { a: 0, x: 4, y: -32 }, // forward: forearm level in front of his chest
    { a: 45, x: 2, y: -36 },
    { a: 90, x: 3, y: -38 }, // down: arm straight down in front of him
  ];
  const AIM_SPEED = 900; // how fast the arm swings to a new direction, degrees per second
  // The end of each gun's barrel, and where the shotgun and machine gun throw out their empties, measured along the
  // forearm (the weapon files fire from and eject at these points)
  const MUZZLES = { rifle: [51, -11.5], shotgun: [53, -16], shotgun2: [53, -13], mg: [64, -13.5] };
  const PORTS = { rifle: [30, -15], shotgun: [27, -15], mg: [27, -17] }; // shotgun: its breech, at the hinge
  const SHRED = ["#ff9a86", "#d23a2b", "#9a2016", "#63120c", "#3a0806"]; // the shotgun's red fore-end and trim
  const OLIVE = ["#b5b97a", "#7f8a4c", "#565f33", "#3a4123", "#232816"]; // the machine gun's ammo box
  let gunKind = "rifle", // which weapon is on the arm (rifle, shotgun, mg)
    breakK = 0, // the shotgun's barrels, 0 = shut, 1 = broken open for reloading
    shellsK = 0, // shells sitting in the open breech (0, 1 or 2)
    heatK = 0, // the machine gun barrel's heat, 0..1
    rheatK = 0, // the plasma rifle's barrel heat, 0..1
    gunX = 0,
    gunY = 0, // where the body sat when the rifle arm was last drawn (bob, landing squash)
    chargeK = 0, // how charged the rifle is, 0..1 (lights the coil rings)
    recoilK = 0; // the arm's jolt after a shot, 0..1
  const FSH = { x: 7, y: -46 }, // far shoulder (claw arm)
    NSH = { x: -6, y: -46 }; // near shoulder (rifle arm)

  // ===== The drawing surface and the plate painter =====
  const CW = 232,
    CH = 190,
    OX = 82,
    OY = 142;
  const fin = document.createElement("canvas");
  fin.width = CW;
  fin.height = CH;
  const fc = fin.getContext("2d");
  const img = fc.createImageData(CW, CH),
    px = new Uint32Array(img.data.buffer); // one number per pixel: 0 = empty
  const rgb = {};
  const col = (h) =>
    rgb[h] ||
    (rgb[h] =
      (0xff000000 |
        (parseInt(h.slice(5, 7), 16) << 16) |
        (parseInt(h.slice(3, 5), 16) << 8) |
        parseInt(h.slice(1, 3), 16)) >>>
      0);
  const mask = new Int32Array(CW * CH); // which plate owns each pixel (so details stay inside their plate)
  let id = 0;
  let M = [1, 0, 0, 1, 0, 0]; // current position + rotation
  const tx = (x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
  // run fn with everything moved to (x,y) and rotated by r radians
  function at(x, y, r, fn) {
    const o = M,
      c = Math.cos(r),
      s = Math.sin(r),
      [e, f] = tx(x, y);
    M = [o[0] * c + o[2] * s, o[1] * c + o[3] * s, o[2] * c - o[0] * s, o[3] * c - o[1] * s, e, f];
    fn();
    M = o;
  }
  const glows = []; // [x, y, radius, "r,g,b", strength] soft light drawn after the body
  const glow = (x, y, r, c, a) => {
    const [gx, gy] = tx(x, y);
    glows.push([gx, gy, r, c, a]);
  };
  // fill a shape into the mask; returns its pixel box
  function raster(pts) {
    id++;
    const P = [];
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const [x, y] of pts) {
      const q = tx(x, y);
      q[0] += OX;
      q[1] += OY;
      P.push(q);
      x0 = Math.min(x0, q[0]);
      x1 = Math.max(x1, q[0]);
      y0 = Math.min(y0, q[1]);
      y1 = Math.max(y1, q[1]);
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
        for (let x = Math.max(x0, Math.ceil(xs[k] - 0.5)); x <= x1 && x + 0.5 < xs[k + 1]; x++)
          mask[y * CW + x] = id;
    }
    return [x0, y0, x1, y1];
  }
  // paint one armour plate. s = colour list; o.l / o.d = width of the light / shadow bands;
  // o.ink = false: no outline; o.cast = n: drop a shadow n pixels down onto whatever is behind it
  function plate(pts, s, o = {}) {
    const [x0, y0, x1, y1] = raster(pts),
      me = id,
      S = s.map(col),
      k = col(INK),
      lw = o.l === undefined ? 3 : o.l,
      dw = o.d === undefined ? 3 : o.d;
    if (o.cast)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if (mask[y * CW + x] === me)
            for (let n = 1; n <= o.cast + 1; n++) {
              const i = (y + n) * CW + x - (n >> 1);
              if (y + n < CH && mask[i] !== me && px[i] && shaded[i] !== me) {
                const c = px[i];
                shaded[i] = me;
                px[i] =
                  (0xff000000 |
                    ((((c >> 16) & 255) * 0.5) << 16) |
                    ((((c >> 8) & 255) * 0.5) << 8) |
                    ((c & 255) * 0.45)) >>>
                  0;
              }
            }
    const on = (x, y) => mask[y * CW + x] === me;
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
        px[i] = c;
      }
    last = me;
  }
  const shaded = new Int32Array(CW * CH);
  let last = 0;
  // details, clipped to the plate that was painted last
  const put = (x, y, c) => {
    x = Math.floor(x + OX);
    y = Math.floor(y + OY);
    const i = y * CW + x;
    if (x >= 0 && y >= 0 && x < CW && y < CH && mask[i] === last) px[i] = c;
  };
  function line(x0, y0, x1, y1, c) {
    const [ax, ay] = tx(x0, y0),
      [bx, by] = tx(x1, y1),
      n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))) || 1,
      k = col(c);
    for (let i = 0; i <= n; i++) put(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, k);
  }
  const dot = (x, y, c) => line(x, y, x, y, c);
  // a flat-coloured shape painted on the last plate (stripes, badges)
  function patch(pts, c) {
    const own = last,
      P = pts.map(([x, y]) => tx(x, y));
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
    const k = col(c);
    for (let y = Math.floor(y0); y <= y1; y++)
      for (let x = Math.floor(x0); x <= x1; x++) {
        let inn = false;
        for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
          const [ax, ay] = P[i],
            [bx, by] = P[j];
          if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax))
            inn = !inn;
        }
        if (inn) put(x, y, k);
      }
    last = own;
  }
  // ===== Armour shapes =====
  // Limb shapes run along +x from the upper joint to the lower one. On legs -y is the front; on arms +y is the underside.
  // Everything is cut from straight edges: no curves, so the suit stays sharp.
  const SHAPES = {
    thigh: [
      [-4, -6],
      [10, -7],
      [14, -2],
      [11, 5],
      [-2, 6],
    ],
    shin: [
      [-2, -3],
      [3, -7.5],
      [13, -6],
      [15.5, -3],
      [15.5, 6],
      [12, 7],
      [2, 12],
      [5, 5],
      [-1, 4],
    ], // with a blade up the back of the calf
    knee: [
      [-8, -7],
      [-1, -9.5],
      [6, -4],
      [3, 0],
      [-2, 1],
    ], // pointed knee plate
    boot: [
      [-8, -3],
      [-4, -5],
      [3, -5],
      [9, -1],
      [14, 5],
      [-9, 5],
      [-11, 0],
    ],
    sole: [
      [-9, 3],
      [13, 3],
      [14, 5],
      [-9, 5],
    ],
    pelvis: [
      [-9, -5],
      [9, -5],
      [11, -1],
      [4, 6.5],
      [1, 2],
      [-4, 5],
      [-11, 0],
    ],
    belly: [
      [-6, -10],
      [7, -10],
      [8, -4],
      [5, 2],
      [-5, 2],
      [-7, -4],
    ],
    chest: [
      [-11, -13],
      [-6, -19],
      [5, -19],
      [13, -14],
      [15, -8],
      [8, 0],
      [1, 3],
      [-8, 1],
      [-12, -6],
    ],
    plastron: [
      [2, -16],
      [10, -15],
      [18, -8.5],
      [11, -3],
      [3, -1],
      [0, -8],
    ], // breast plate, coming to a point
    collar: [
      [-9, -3],
      [-2, -6],
      [8, -5],
      [13, 0],
      [8, 3],
      [-6, 3],
    ],
    dome: [
      [-11, -1],
      [-8, -6.5],
      [-2, -9.5],
      [4, -9],
      [10, -4.5],
      [10, 2],
      [6, 7],
      [-3, 7],
      [-8, 4],
    ],
    crest: [
      [9, -7],
      [1, -10.8],
      [-7, -10.5],
      [-18, -12],
      [-10, -5.5],
      [-1, -7.2],
    ], // blade swept back off the helmet
    brow: [
      [-3, -5],
      [4, -8],
      [11, -5.6],
      [13.5, -2.4],
      [6, -3.8],
      [-2, -2.6],
    ],
    visor: [
      [-2, -3.8],
      [6, -4.4],
      [12.6, -2.6],
      [11.5, 1],
      [6, 2],
      [2, 0],
    ], // narrow and angled down: a glare
    jaw: [
      [0, 0.4],
      [6, 2.6],
      [11.5, 1.4],
      [11, 6.5],
      [7, 9.5],
      [3, 7.5],
      [-1, 5.5],
    ],
    ear: [
      [-4, -1],
      [-1, -4],
      [3.5, -2.5],
      [3.5, 2],
      [0, 4],
      [-4, 2],
    ],
    upper: [
      [-3, -4],
      [3, -6.5],
      [12, -5],
      [16, -2],
      [14, 4],
      [4, 5.5],
      [-3, 4],
    ],
    gauntlet: [
      [-17, 5],
      [-8, -5],
      [1, -5.5],
      [4, -8.5],
      [18, -8.5],
      [22, -6.5],
      [20, -2.5],
      [12, -2],
      [10, 6],
      [1, 6],
      [-5, 5],
    ], // armoured box that runs back past the elbow to a blade; cut away at the front to make room for the hand
    fist: [
      [-5, -4],
      [5, -4.5],
      [8, -2.5],
      [7.5, 3],
      [3, 4.5],
      [-5, 4],
    ], // back of the hand
    pauldron: [
      [-13.5, 10],
      [-13, 3],
      [-11.5, -4],
      [-8, -10],
      [-3, -13],
      [3, -13],
      [8, -10],
      [11.5, -4],
      [13, 3],
      [13.5, 10],
    ], // tall smooth pad with a straight bottom edge
    farPauldron: [
      [-8, 9],
      [-7.5, 2],
      [-5, -5],
      [-1, -9],
      [5, -9],
      [9, -5],
      [11.5, 2],
      [12, 9],
    ],
    pack: [
      [4, -15],
      [-3, -19],
      [-9, -16],
      [-15, -9],
      [-11, -1],
      [-14, 6],
      [-9, 13],
      [-2, 15],
      [4, 11],
      [5, 0],
    ],
    packCap: [
      [0, -17],
      [-5, -20],
      [-15, -27],
      [-11, -17],
      [-17, -9],
      [-11, -8],
      [-7, -13],
      [0, -14],
    ], // green cowl with a horn
    finUp: [
      [-8, -14],
      [-19, -18],
      [-31, -18.5],
      [-20, -12],
      [-11, -7],
    ],
    finDown: [
      [-8, 7],
      [-18, 13],
      [-26, 22],
      [-14, 18],
      [-6, 14],
    ],
    ring: [
      [-4, -2],
      [4, -2],
      [4, 2],
      [-4, 2],
    ], // collar where a jet nozzle meets the pack
    nozzle: [
      [-3, 0],
      [3, 0],
      [3.5, 5],
      [6, 13],
      [-6, 13],
      [-3.5, 5],
    ],
    stock: [
      [-12, -8],
      [-3, -8.5],
      [9, -8.5],
      [11, -1],
      [-2, 0.5],
      [-5, -2],
      [-12, -0.5],
    ],
    guard: [
      [7, -9.5],
      [21, -8.5],
      [26, -5.5],
      [23, -1.5],
      [10, -0.5],
    ],
    barrel: [
      [22, -6.5],
      [32, -6.5],
      [32, -2.5],
      [22, -2.5],
    ],
    prong: [
      [23, -9.5],
      [32, -8.5],
      [37, -6.2],
      [24, -6.2],
    ],
    finger: [
      [0, -1.7],
      [4.5, -1.6],
      [7, 0.4],
      [6, 2],
      [3.5, 1.5],
      [0, 1.5],
    ], // one finger, bent at the tip
    housing: [
      [-1, -6],
      [4, -13.5],
      [17, -13],
      [21, -6],
    ], // the claws slide out of this, on top of the gauntlet
    claw: [
      [0, -1.7],
      [20, -2.1],
      [29, 2],
      [19, 1.5],
      [0, 1.5],
    ],
  };

  // Bend a two-part limb so it reaches from a to b. bend = +1 or -1 picks which way the joint points.
  function reach(ax, ay, bx, by, l1, l2, bend) {
    let dx = bx - ax,
      dy = by - ay,
      d = Math.hypot(dx, dy) || 0.01;
    const D = Math.min(l1 + l2 - 0.3, Math.max(Math.abs(l1 - l2) + 2, d));
    dx *= D / d;
    dy *= D / d;
    d = D;
    const a = Math.atan2(dy, dx),
      k = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))),
      a1 = a + bend * k,
      jx = ax + Math.cos(a1) * l1,
      jy = ay + Math.sin(a1) * l1;
    return { jx, jy, ex: ax + dx, ey: ay + dy, a1, a2: Math.atan2(ay + dy - jy, ax + dx - jx) };
  }
  // ---- melee: wind-up, strike, follow-through, recovery. Angles in degrees, 0 = forward, +90 = down ----
  const AT = [0.07, 0.08, 0.07, 0.11],
    ATX = [0.05, 0.09, 0.13, 0.15]; // the dash attack: faster to strike, longer to follow through
  const times = (p) => (p.atk.dir === "x" ? ATX : AT),
    atkLen = (p) => times(p).reduce((a, b) => a + b);
  const ATKS = {
    f: { wind: -112, to: 26, end: 33, tr: -80, gun: -18, L: [-1, 2, 2, 1], b: [0, 0, 0, 0] }, // forward: over the shoulder, sweep down through the front
    u: { wind: 58, to: -150, end: -158, tr: 18, gun: 30, L: [0, 0, 0, 0], b: [1, -1, -1, 0] }, // up: from low in front, over the head and behind
    d: { wind: -62, to: 138, end: 144, tr: -12, gun: -18, L: [0, 1, 1, 0], b: [-1, 1, 1, 0] },
    // down (air only): from high in front, under the feet and behind
    x: { wind: -128, to: 25, end: 32, tr: -112, gun: -8, L: [0, 0, 0, 0], b: [0, 0, 0, 0], big: 1 },
  }; // dash attack: a huge overhead rip down through everything in front, with the claws at full stretch
  const eo = (k) => 1 - (1 - k) * (1 - k),
    eio = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  function atkState(p, base) {
    const A = ATKS[p.atk.dir],
      AT = times(p);
    let t = p.atk.t;
    if (t < AT[0]) {
      const k = eo(t / AT[0]);
      return { ph: 0, ang: base + (A.wind - base) * k, gw: k, A };
    }
    t -= AT[0];
    if (t < AT[1]) {
      const ang = A.wind + (A.to - A.wind) * eio(t / AT[1]);
      return { ph: 1, ang, gw: 1, A, tr: [A.tr, ang], fade: 1 };
    }
    t -= AT[1];
    if (t < AT[2]) {
      const k = t / AT[2];
      return { ph: 2, ang: A.to + (A.end - A.to) * k, gw: 1, A, tr: [A.tr, A.to], fade: 1 - k * 0.5 };
    }
    t -= AT[2];
    const k = eio(Math.min(1, t / AT[3]));
    return {
      ph: 3,
      ang: A.end + (base - A.end) * k,
      gw: 1 - k,
      A,
      tr: [A.tr, A.to],
      fade: Math.max(0, 0.5 - k),
    };
  }

  // ===== Body parts =====
  function leg(hx, hy, f, near) {
    const G = near ? GREEN : BACK,
      g = near ? GREY : DARK;
    const L = reach(hx, hy, f.x, -5 - f.y - Math.abs(f.r || 0) * 7, LEG1, LEG2, -1);
    at(hx, hy, L.a1, () => {
      plate(SHAPES.thigh, near ? BODY : G);
      patch(
        [
          [3, 0],
          [12, -1],
          [10, 3],
          [3, 5],
        ],
        (near ? BODY : G)[3]
      ); // shaded lower facet
      line(3, 0, 12, -1, G[4]);
    });
    at(L.ex, L.ey, f.r || 0, () => {
      plate(SHAPES.boot, g, { l: 2 });
      line(5, -4, 4, 3, g[4]);
      plate(SHAPES.sole, DARK, { ink: false, l: 1, d: 1 });
      for (const x of [-5, -1, 3, 7]) dot(x, 4, INK); // tread
    });
    at(L.jx, L.jy, L.a2, () => {
      plate(SHAPES.shin, G, { l: 3, cast: 1 });
      patch(
        [
          [2, 1],
          [15, 1],
          [14, 6],
          [4, 10],
        ],
        G[3]
      ); // shaded rear facet
      line(1, 1, 15, 1, G[4]);
      patch(
        [
          [11.5, -8],
          [13.3, -8],
          [13.3, 1],
          [11.5, 1],
        ],
        near ? GREY[1] : GREY[3]
      ); // pale ankle band
      if (near) {
        line(5, 5, 8, 6, DTEAL);
        dot(7, 5, TEAL);
      }
    });
    at(L.jx, L.jy, (L.a1 + L.a2) / 2, () => {
      plate(SHAPES.knee, G, { l: 2, d: 2 });
      line(-6, -6, 4, -3, G[4]);
    });
  }

  // The hand carries straight on from the forearm, under the weapon and set back from the gauntlet's front edge.
  // curl: 0 = fingers loose, 1 = clenched
  function hand(curl) {
    at(11, 2, 0.06, () => {
      at(1, 4, 0.35, () => plate(SHAPES.finger, DARK, { l: 1, d: 1 })); // thumb
      for (const y of [3, 0, -3])
        at(6, y, 0.1 + curl * 0.25, () =>
          plate(
            SHAPES.finger.map(([x, v]) => [x * (1 - curl * 0.45), v]),
            GREY,
            { l: 1, d: 1 }
          )
        );
      plate(SHAPES.fist, GREY, { l: 2, d: 2 });
      line(5, -2, 7, -2, INK); // knuckles
      line(5, 1, 7, 1, INK);
    });
  }
  // Far arm: three blades slide out of a housing on top of the gauntlet. ext: 0 = claws in, 1 = fully out
  // big = the dash attack: the blades shoot out further and grow
  function clawArm(sx, sy, hx, hy, ext, big) {
    const L = reach(sx, sy, hx, hy, ARM1, ARM2, 1);
    at(sx, sy, L.a1, () => plate(SHAPES.upper, BACK));
    at(L.jx, L.jy, L.a2, () => {
      hand(0.25 + ext * 0.75);
      const out = -7 + (big ? 25 : 22) * ext,
        size = big ? 1 + 0.45 * ext : 1;
      if (ext > 0.02)
        [-4.6, -8, -11.4].forEach((y, i) =>
          at(out, y, (1 - i) * (big ? 0.13 : 0.06) * ext, () =>
            plate(
              SHAPES.claw.map(([u, v]) => [u * size, v * (big ? 1.25 : 1)]),
              STEEL,
              { l: 1, d: 1 }
            )
          )
        );
      plate(SHAPES.housing, GREY, { l: 1, d: 2 });
      for (const y of [-11, -8.5]) line(6, y, 18, y, INK); // claw channels
      if (ext < 0.5) for (const y of [-10, -7.5]) line(16, y, 20, y, "#ffffff"); // blade tips just showing
      gauntlet(BODY, "#c4241a");
    });
  }
  // shared by both arms: the armour runs back past the elbow joint and ends in a point
  function gauntlet(G, band) {
    plate(SHAPES.gauntlet, G, { cast: 2 });
    patch(
      [
        [-15, 6],
        [1, 0],
        [12, 0],
        [12, 8],
        [-5, 8],
      ],
      G[3]
    ); // shaded lower facet
    line(-4, 1.5, 1, 0, G[4]);
    line(1, 0, 11, 0, G[4]);
    line(1, 0, 3.5, -7, G[4]);
    patch(
      [
        [14.5, -10],
        [17, -10],
        [17, 8],
        [14.5, 8],
      ],
      band
    );
    patch(
      [
        [-18, 6],
        [-8, -6],
        [-4, -6],
        [-8, 6],
      ],
      GREY[1]
    ); // bare metal elbow blade
    patch(
      [
        [-18, 6],
        [-6, 1],
        [-8, 6],
      ],
      GREY[3]
    );
    line(-4, -5, -8, 5, INK);
  }

  // Near arm and the energy rifle. ang = aiming angle, kick = shoulder position
  // Shotgun: a double barrel. Two barrels side by side (seen from the side: one over the other) with a red fore-end,
  // hinged at the front of the receiver. To reload, the barrels swing down on the hinge (breakK 0 = shut, 1 = broken
  // open), the spent shells flip out of the breech, fresh ones go in, and it snaps shut.
  function shotgun(t) {
    plate(SHAPES.stock, DARK, { l: 2, d: 2 });
    line(-9, -4, -3, -4.5, SHRED[1]);
    // the barrels and fore-end, drawn turned about the hinge
    at(14, -4, breakK * 0.5, () => {
      plate(
        [
          [0, -6.5],
          [26, -6.5],
          [26, -3.5],
          [0, -3.5],
        ],
        GREY,
        { l: 1, d: 1 }
      ); // top barrel
      plate(
        [
          [0, -3.5],
          [26, -3.5],
          [26, -0.5],
          [0, -0.5],
        ],
        GREY,
        { l: 1, d: 1 }
      ); // bottom barrel
      line(1, -3.5, 25, -3.5, DARK[3]); // the seam between them
      line(1, -6.5, 25, -6.5, GREY[0]); // rib along the top
      line(25, -6, 25, -1, INK); // the two bores at the muzzle
      plate(
        [
          [2, -0.5],
          [14, -0.5],
          [13, 2.5],
          [2, 2.5],
        ],
        SHRED,
        { l: 1, d: 1 }
      ); // red fore-end
      for (const x of [5, 8, 11]) line(x, 0, x, 2, SHRED[4]); // grip ridges
      // broken open: the brass ends of the shells show in the breech
      if (breakK > 0.6 && shellsK > 0) {
        dot(-0.5, -5, "#e9c25a");
        if (shellsK > 1) dot(-0.5, -2, "#e9c25a");
      }
    });
    plate(
      [
        [4, -10.5],
        [14, -10],
        [15, -2],
        [10, -0.5],
        [4, -2],
      ],
      GREY,
      { l: 2, d: 2 }
    ); // receiver
    line(6, -6, 13, -6, SHRED[1]); // red trim
    line(6, -10, 9, -12, DARK[2]); // the hammers
    line(9, -10, 12, -12, DARK[2]);
  }
  // Barrel heat colour, 0 (cold) to 1 (red hot): dark steel, a dull red, red, then orange-red. cap = how far up the
  // scale it may go (the plasma rifle stops at a dull red so it stays toned down).
  function heatCol(k, cap = 1) {
    k = Math.min(k, cap);
    return k < 0.3 ? null : k < 0.45 ? "#4a1208" : k < 0.6 ? "#7e160b" : k < 0.75 ? "#b8200e" : k < 0.9 ? "#e8341a" : "#ff6a2a";
  }
  // Machine gun: a long belt-fed gun. Boxy receiver, a barrel inside a ventilated shroud (two rows of cooling holes),
  // an olive ammo box with a belt of brass hanging from the feed. After long bursts the barrel heats up: it glows
  // through the cooling holes and at the exposed muzzle end, from dull red to red hot.
  function mg(t) {
    plate(
      [
        [-14, -8.5],
        [4, -9.5],
        [6, -2],
        [-3, -1],
        [-14, -1.5],
      ],
      DARK,
      { l: 2, d: 2 }
    ); // stock
    line(-12, -5, 0, -5.5, GREY[3]);
    const hc = heatCol(heatK);
    plate(
      [
        [38, -8],
        [47, -8],
        [47, -5],
        [38, -5],
      ],
      GREY,
      { l: 1, d: 1 }
    ); // the barrel's exposed end, past the shroud
    if (hc) line(39, -6.5, 46, -6.5, hc);
    if (heatK > 0.75) line(39, -7.5, 46, -7.5, heatCol(heatK - 0.2));
    plate(
      [
        [47, -9],
        [51, -9],
        [51, -4],
        [47, -4],
      ],
      DARK,
      { l: 1, d: 1 }
    ); // flash hider
    line(48.5, -8.5, 48.5, -4.5, INK); // its slots
    plate(
      [
        [20, -10.5],
        [39, -10],
        [39, -3],
        [20, -2.5],
      ],
      DARK,
      { l: 1, d: 1 }
    ); // the shroud
    // cooling holes, two staggered rows: dark when cold, the hot barrel glowing through them when hot
    for (let x = 22; x < 38; x += 3) {
      dot(x, -8.5, hc || INK);
      dot(x + 1, -8.5, hc || INK);
      dot(x + 1.5, -5.5, hc || INK);
      dot(x + 2.5, -5.5, hc || INK);
    }
    line(20.5, -10, 38.5, -9.5, GREY[2]); // lit top edge of the shroud
    plate(
      [
        [3, -11],
        [21, -11],
        [21, -3],
        [16, -1.5],
        [3, -2],
      ],
      GREY,
      { l: 2, d: 2 }
    ); // receiver
    line(5, -10.5, 19, -10.5, GREY[0]); // top cover
    line(8, -12.5, 17, -12.5, DARK[2]); // carry handle
    line(8, -12.5, 8, -11, DARK[2]);
    line(17, -12.5, 17, -11, DARK[2]);
    plate(
      [
        [6, -2.5],
        [17, -2.5],
        [17, 6],
        [6, 6],
      ],
      OLIVE,
      { l: 1, d: 1 }
    ); // ammo box
    line(8, 1, 15, 1, "#e2c548"); // stencil stripe
    // the belt, swaying under the gun as he moves and fires
    const sway = Math.sin(t * 9) * 1.2;
    for (let k = 0; k < 6; k++) {
      const bx = 18 + k * 1.6 + sway * (k / 6),
        by = -2 + k * 1.4;
      dot(bx, by, k % 2 ? "#e9c25a" : "#8a6a24");
      dot(bx + 0.8, by, "#3a3f3c");
    }
    // the heat glow around the shroud and muzzle, and a flicker of heat haze when red hot
    if (heatK > 0.3) {
      const flick = heatK > 0.85 ? 0.85 + 0.15 * Math.sin(t * 31) : 1;
      glow(36, -7, 8 + 12 * heatK, "255,70,30", 0.5 * (heatK - 0.3) * flick);
    }
  }
  function rifle(t) {
    if (gunKind === "shotgun") return shotgun(t);
    if (gunKind === "mg") return mg(t);
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    plate(SHAPES.barrel, [CYAN, CYAN, pulse > 0.5 || chargeK > 0 ? CYAN : TEAL, TEAL, DTEAL], { l: 1, d: 1 });
    // coil rings: they light up one by one as the rifle charges, and all flash white at full charge
    [25, 28, 31].forEach((x, i) =>
      line(x, -7, x, -2, chargeK >= 1 ? (pulse > 0.5 ? "#ffffff" : CYAN) : chargeK > (i + 0.5) / 3.2 ? CYAN : GREY[3])
    );
    plate(SHAPES.prong, GREY, { l: 1, d: 1 });
    at(0, -9, 0, () =>
      at(0, 0, 0, () =>
        plate(
          SHAPES.prong.map(([x, y]) => [x, -y]).map(([x, y]) => [x, y - 0.4]),
          GREY,
          { l: 1, d: 1 }
        )
      )
    );
    plate(SHAPES.stock, DARK, { l: 2, d: 2 });
    line(-9, -4, -3, -4.5, GREY[2]);
    plate(SHAPES.guard, GREY, { l: 2, d: 2 });
    line(11, -5.2, 22, -5.2, DTEAL);
    const n = (t * 14) % 16;
    line(11, -5.2, 22, -5.2, TEAL);
    line(11 + Math.max(0, n - 3), -5.2, 11 + Math.min(11, n), -5.2, "#e8ffff"); // charge running up the housing
    line(13, -2.8, 21, -2.8, GREY[4]);
    // barrel heat, toned down: the prongs' inner edges go a dull red after heavy use, never brighter, and a faint
    // red glow (the machine gun runs much hotter)
    const rh = heatCol(rheatK, 0.6);
    if (rh) {
      line(25, -6.5, 35, -6.5, rh);
      line(25, -9, 33, -8.7, rh);
      glow(30, -6, 4 + 5 * rheatK, "255,80,40", 0.12 * (rheatK - 0.3));
    }
    glow(33, -4.5, 9 + 10 * chargeK, "120,240,255", 0.35 + 0.2 * pulse + 0.4 * chargeK);
  }
  // The rifle is bolted along the top of the near gauntlet, so the whole forearm swings to aim.
  // where the wrist sits for an aim angle (deg), with the body at gunX, gunY and the recoil pulling it back
  function wrist(deg) {
    let i = 0;
    while (i < RIFLE_POSES.length - 2 && deg > RIFLE_POSES[i + 1].a) i++;
    const A = RIFLE_POSES[i],
      B = RIFLE_POSES[i + 1],
      k = clamp((deg - A.a) / (B.a - A.a), 0, 1),
      back = recoilK * 5;
    return [
      A.x + (B.x - A.x) * k + gunX - Math.cos(deg * D2R) * back,
      A.y + (B.y - A.y) * k + gunY - Math.sin(deg * D2R) * back,
    ];
  }
  function gunArm(sx, sy, deg, s, t) {
    gunX = X + (s.pump || 0);
    gunY = Y;
    const [ex, ey] = wrist(deg),
      far = clamp(Math.hypot(ex - sx, ey - sy) / ARM1, 0.55, 1.3); // the upper arm looks shorter when it points at us
    at(sx, sy, Math.atan2(ey - sy, ex - sx), () => {
      plate(
        SHAPES.upper.map(([x, y]) => [x * far, y]),
        GREEN,
        { cast: 1 }
      );
      patch(
        [
          [0, 1],
          [16 * far, 0],
          [14 * far, 6],
          [0, 6],
        ],
        GREEN[3]
      );
    });
    at(ex, ey, deg * D2R, () => {
      hand(0.35);
      at(13, -7, 0, () => rifle(t));
      gauntlet(GREEN, GREY[0]);
      line(4, 3, 8, 3, CYAN);
      for (const x of [3, 10]) {
        plate(
          [
            [x - 1.6, -10],
            [x + 1.6, -10],
            [x + 1.6, -4],
            [x - 1.6, -4],
          ],
          DARK,
          { l: 1, d: 1 }
        ); // mounting clamps
        line(x - 1, -6, x, -6, GREY[1]);
      }
    });
  }

  const flames = []; // [x, y, dirX, dirY, power]: where jets are firing this frame
  function jetpack(s, t) {
    const beat = 0.5 + 0.5 * Math.sin(t * 2.4);
    at(-11, -42, 0, () => {
      for (const f of [SHAPES.finUp, SHAPES.finDown]) plate(f, DARK, { l: 1, d: 2 });
      line(-27, -17.5, -14, -13, RED);
      line(-22, 18, -13, 13, RED);
      // one jet nozzle: a collar and a long flared bell. dir = which way it points (0 = down)
      const nozzle = (x, y, dir, lit) =>
        at(x, y, dir, () => {
          plate(SHAPES.nozzle, GREY, { l: 2, d: 2 });
          line(-3.5, 4, 3.5, 4, GREY[4]);
          line(-4.5, 8, 4.5, 8, GREY[4]);
          line(-6, 11, 6, 11, INK);
          line(-6, 12, 6, 12, lit > 0.05 ? "#ffffff" : "#b3261c"); // hot rim
          plate(SHAPES.ring, DARK, { l: 1, d: 1 });
          if (lit > 0.05) {
            const [a, b] = tx(0, 14),
              [c, d] = tx(0, 15),
              side = dir > 1 && !s.dive; // the dash plume runs dead level; every other plume follows its nozzle
            flames.push([a, b, side ? -1 : c - a, side ? 0 : d - b, lit]);
            glow(0, 14, 12 + 12 * lit, "90,220,255", Math.min(0.9, 0.55 * lit));
          }
        });
      nozzle(-10, 12, 0.3, s.jp); // jump jets
      nozzle(0, 13, 0.1, s.jp);
      nozzle(-13, -7, s.dive ? 2.75 : Math.PI / 2 + 0.12, s.dp); // dash jets
      nozzle(-12, 6, s.dive ? 2.45 : Math.PI / 2 - 0.12, s.dp);
      plate(SHAPES.pack, SHELL, { l: 2, d: 3 });
      patch(
        [
          [-8, -12],
          [4, -10],
          [4, 10],
          [-2, 15],
          [-5, 2],
        ],
        SHELL[3]
      );
      line(-13, 6, -4, 9, SHELL[4]);
      line(-3, -12, -2, 12, SHELL[4]);
      plate(SHAPES.packCap, GREEN, { l: 2, d: 2 });
      last = mask[Math.floor(OY + tx(-9, 1)[1]) * CW + Math.floor(OX + tx(-9, 1)[0])] || last;
      // one jagged light seam down the shell, with a pulse running down it
      const seam = [
        [-5, -11],
        [-10, -8],
        [-8, -1],
        [-10, 5],
        [-6, 11],
      ];
      const own = last;
      for (let i = 0; i < 4; i++) {
        last = own;
        const k = (((t * 1.6 - i * 0.25) % 1.6) + 1.6) % 1.6;
        line(...seam[i], ...seam[i + 1], s.jp > 0.3 || s.dp > 0.3 ? "#e8ffff" : k < 0.35 ? CYAN : TEAL);
      }
      glow(-10, -1, 9, "60,200,230", 0.16 + 0.1 * beat);
    });
  }

  function torso(s, t) {
    plate(
      SHAPES.belly.map(([x, y]) => [x, y - 28]),
      DARK,
      { l: 1 }
    );
    for (const y of [-36, -33, -30]) line(-8, y, 9, y, INK); // ribbed waist
    plate(
      SHAPES.pelvis.map(([x, y]) => [x, y - 27]),
      GREY,
      { l: 2, d: 2 }
    );
    line(3, -32, 2, -22, GREY[4]);
    plate(
      SHAPES.chest.map(([x, y]) => [x, y - 35]),
      BODY,
      { l: 4, d: 4, cast: 2 }
    );
    patch(
      [
        [-12, -42],
        [0, -40],
        [2, -32],
        [-8, -33],
      ],
      BODY[3]
    );
    line(-11, -42, 0, -40, GREEN[4]);
    plate(
      SHAPES.plastron.map(([x, y]) => [x, y - 35]),
      GREEN,
      { l: 2, d: 2 }
    );
    patch(
      [
        [1, -43],
        [18, -43.5],
        [11, -37],
        [3, -35],
      ],
      GREEN[3]
    );
    line(1, -43, 17, -43.5, GREEN[4]);
    const p = 0.5 + 0.5 * Math.sin(t * 3);
    for (const x of [7, 9, 11]) line(x, -39, x, -37, x === 7 + 2 * (Math.floor(t * 3) % 3) ? CYAN : DTEAL); // chest vents
    glow(9, -38, 5, "60,200,230", 0.15 + 0.1 * p);
  }

  // Helmet: dark red glass behind a heavy brow, a lamp strip along the crest and a round lamp on the side
  let eye = [0, 0];
  function helmet(s, t, tilt) {
    at(8, -56, tilt, () => {
      plate(
        SHAPES.collar.map(([x, y]) => [x - 3, y + 6]),
        DARK,
        { l: 1, d: 2 }
      );
      plate(SHAPES.dome, GREEN, { l: 3, d: 3, cast: 2 });
      patch(
        [
          [-11, 0],
          [0, -1],
          [2, 7],
          [-3, 7],
          [-8, 4],
        ],
        GREEN[3]
      );
      line(-10, 0, 0, -1, GREEN[4]);
      plate(SHAPES.crest, BODY, { l: 1, d: 1 });
      // crest lamps: a red light runs forward along the strip
      const run = (t * 7) % 9;
      for (let i = 0; i < 4; i++) {
        const x = -11 + i * 4,
          on = Math.abs(run - i) < 0.9;
        line(x, -9, x + 2, -9, on ? HOT : RED);
      }
      glow(-3, -9, 10, "255,50,30", 0.22);
      plate(SHAPES.jaw, DARK, { l: 2, d: 2 });
      line(5, 4.6, 12, 4, INK);
      line(6, 6.4, 10, 6, GREY[2]); // breather slots
      plate(SHAPES.visor, GLASS, { l: 1, d: 1 });
      const blink = s.idle && t % 4.6 > 4.5;
      if (!blink) {
        line(1, -1.4, 12, -0.8, RED);
        // bright sensor sweeping behind the glass; it locks forward when running or fighting
        const k = s.idle ? 6.5 + Math.sin(t * 1.9) * 4 : 9.5;
        line(k - 2, -0.8, k + 2, -0.8, "#ff9a78");
        line(k - 1, -0.8, k + 1, -0.8, "#fff6ea");
        line(k - 1, -1.8, k + 1, -1.8, "#ff8a66");
        glow(k, -0.8, 7, "255,120,70", 0.35);
      }
      const beat = 0.85 + 0.15 * Math.sin(t * 5);
      glow(9, -0.5, 14, "255,40,24", blink ? 0.06 : 0.2 * beat);
      eye = tx(10, -0.5);
      plate(SHAPES.brow, GREEN, { l: 1, d: 1 });
      at(-5, 0.5, 0, () => {
        plate(SHAPES.ear, GREY, { l: 1, d: 2 });
        const lit = t % 1.4 < 0.7;
        for (const [a, b] of [
          [0, 0],
          [-1, 0],
          [0, -1],
          [-1, -1],
        ])
          dot(a + 0.5, b + 0.5, lit ? RED : "#7c1410");
        if (lit) {
          dot(0.5, -0.5, HOT);
          glow(0, 0, 7, "255,50,30", 0.3);
        }
      });
    });
  }

  function pauldron(x, y, r) {
    at(x, y, r, () => {
      plate(SHAPES.pauldron, GREEN, { l: 4, d: 3, cast: 3 });
      line(-13, 6, 13, 6, GREEN[4]); // rim along the bottom edge
      line(-13, 7, 13, 7, GREEN[1]);
      patch(
        [
          [2, 5],
          [10, 5],
          [10, 11],
          [2, 11],
        ],
        INK
      ); // one raised lug on the rim
      patch(
        [
          [3, 6],
          [9, 6],
          [9, 10],
          [3, 10],
        ],
        GREEN[1]
      );
      line(-9, 8, -5, 8, INK); // and a slot
      patch(
        [
          [-4, -6],
          [5, -6],
          [5, 2],
          [-4, 2],
        ],
        "#b3261c"
      ); // small red unit patch with a white chevron
      line(-4, -6, 4, -6, "#e0523f");
      line(-2, 0, 0.5, -3, "#ffe9dc");
      line(0.5, -3, 3, 0, "#ffe9dc");
    });
  }

  // ===== Poses =====
  let X = 0,
    Y = 0; // upper-body shift this frame
  const mix = (a, b, k) => a + (b - a) * k;
  function pose(p, t) {
    // standing: wide, heavy stance with slow breathing
    const br = Math.sin(t * 1.7);
    let s = {
      N: { x: -7, y: 0, r: 0 }, // near foot, far foot: x, height, tilt
      F: { x: 8, y: 0, r: 0 },
      x: 0,
      y: br > 0.2 ? 1 : 0, // body shift
      lean: 0.03,
      roll: 0, // shoulders: + = near shoulder forward
      heave: br * 0.8, // shoulders rising and falling
      arm: 50 + br * 2, // claw arm angle (degrees, 0 = forward, 90 = down)
      len: 31, // how far the claw hand is from the shoulder
      idle: 1,
    };
    const k = p.runK || 0;
    if (p.slam)
      // ground slam: jets overhead, knees up, claw arm thrown high, dropping like an anvil
      s = { N: { x: -9, y: 4, r: 0.15 }, F: { x: 9, y: 10, r: 0 }, x: 1, y: 1, lean: 0.1, roll: 1, heave: -3, arm: -78, len: 33, dive: 1 };
    else if (p.recT > 0) {
      // down on one fist where he hit, then heaving himself back up
      const left = p.recT / p.recMax,
        k = left > 0.5 ? 1 : 0.5 - 0.5 * Math.cos((left / 0.5) * Math.PI),
        m = (a, b) => a + (b - a) * k;
      s = {
        N: { x: m(-7, -15), y: 0, r: 0 },
        F: { x: m(8, 11), y: 0, r: 0 },
        x: m(0, 4),
        y: m(0, 11),
        lean: m(0.03, 0.34),
        roll: m(0, -1),
        heave: m(0, 2),
        arm: m(50, 70),
        len: m(31, 34),
      };
    } else if (p.dashT > 0)
      // boost: thrown forward by the pack, legs dragging behind, hardest in the first instant
      s = {
        N: { x: -20, y: 9, r: 0.9 },
        F: { x: -13, y: 6, r: 0.7 },
        x: 3 + 4 * (p.dp > 1 ? p.dp - 1 : 0),
        y: 4,
        lean: 0.4 + 0.16 * Math.max(0, p.dp - 0.85),
        roll: 1,
        heave: 0,
        arm: 32,
        len: 33,
      };
    else if (!p.grounded)
      s =
        p.vy < 0
          ? p.jp > 0.8
            ? // lift-off: the pack yanks him up by the shoulders, legs hanging straight
              {
                N: { x: -9, y: -1, r: 0.9 },
                F: { x: 1, y: 3, r: 0.75 },
                x: 2,
                y: -4,
                lean: 0.2,
                roll: -0.5,
                heave: -4,
                arm: 96,
                len: 33,
              }
            : {
                N: { x: -9, y: 2, r: 0.5 },
                F: { x: 9, y: 11, r: 0.15 },
                x: 1,
                y: -1,
                lean: 0.12,
                roll: -1,
                heave: 2,
                arm: 74,
                len: 32,
              }
          : {
              N: { x: -8, y: 5, r: 0.25 },
              F: { x: 9, y: 4, r: -0.1 },
              x: 0,
              y: 0,
              lean: -0.02,
              roll: 0.5,
              heave: -3,
              arm: 24,
              len: 31,
            };
    else if (k > 0.02) {
      // Lumbering run. Each step: the foot slams down, the whole suit sinks onto it and pitches forward,
      // then heaves itself back up. The shoulders roll side to side against the legs.
      const ph = p.ph || 0,
        sn = Math.sin(ph),
        cs = Math.cos(ph),
        u = ((((ph - Math.PI / 2) / Math.PI) % 1) + 1) % 1, // 0 = a foot has just landed
        sink =
          u < 0.28
            ? Math.sin((u / 0.28) * Math.PI * 0.5)
            : 0.5 + 0.5 * Math.cos(((u - 0.28) / 0.72) * Math.PI),
        foot = (a, c) => ({
          x: a * 14 - 1,
          y: Math.pow(Math.max(0, c), 0.7) * 8,
          r: c > 0 ? 0.75 * c * (a < 0.2 ? 1 : 0.2) - Math.max(0, a) * 0.25 : a < -0.5 ? 0.25 : 0,
        });
      const N = foot(sn, cs),
        F = foot(-sn, -cs),
        b = s,
        m = (q, w) => mix(q, w, k),
        mf = (q, w) => ({ x: m(q.x, w.x), y: m(q.y, w.y), r: m(q.r, w.r) });
      s = {
        N: mf(b.N, N),
        F: mf(b.F, F),
        x: m(0, 2),
        y: m(b.y, sink * 6 - 2.5),
        lean: m(b.lean, 0.13 + sink * 0.13),
        roll: m(0, -sn),
        heave: m(b.heave, sink * 2.4 - 1.2),
        arm: m(b.arm, 58 - 38 * Math.sin(ph - 0.35)), // the free arm pumps against the legs
        len: m(b.len, 29 + 2 * Math.sin(ph - 0.35)),
        pump: m(0, -2 * Math.sin(ph - 0.35)), // the rifle arm only rides the stride a little, so the aim stays steady
        run: 1,
      };
    }
    s.y += p.sq || 0; // landing squash (a damped spring, see tick)
    if (p.atk) {
      const st = atkState(p, s.arm),
        d = p.atk.dir;
      s.atk = st;
      s.idle = 0;
      s.arm = st.ang;
      s.len = [mix(s.len, 31, 0.8), 34, 34, 31][st.ph];
      if (d === "x") {
        // dash attack: reared back for an instant, then his whole weight goes into it
        const w = [0.6, 1, 1, st.gw][st.ph];
        s.len = [32, 35, 35, 32][st.ph];
        s.lean = mix(s.lean, [0.12, 0.46, 0.5, 0.4][st.ph], w);
        s.x += [-2, 6, 6, 3][st.ph] * w;
        s.y += [0, 3, 4, 2][st.ph] * w;
        s.roll = [1, -2, -2, -0.6][st.ph];
        if (p.grounded) {
          s.N = { x: mix(s.N.x, -19, w), y: 0, r: 0.3 * w }; // sliding to a stop in a long lunge
          s.F = { x: mix(s.F.x, 17, w), y: 0, r: 0 };
        }
        return s;
      }
      s.lean += { f: [-0.14, 0.2, 0.24, 0.08], u: [0.12, -0.12, -0.16, -0.04], d: [-0.1, 0.22, 0.24, 0.06] }[
        d
      ][st.ph];
      s.x += { f: [-2, 4, 4, 1], u: [0, 1, 0, 0], d: [0, 1, 1, 0] }[d][st.ph];
      s.roll = [1, -1.6, -1.6, -0.4][st.ph];
      if (d === "d" && !p.grounded) {
        s.N = { x: -9, y: 12, r: 0.4 }; // knees tucked so the claws sweep under the feet
        s.F = { x: 8, y: 14, r: 0.1 };
      } else if (p.grounded && k < 0.3 && d === "f")
        ((s.N = { x: st.ph ? -14 : -8, y: 0, r: st.ph && st.ph < 3 ? 0.2 : 0 }),
          (s.F = { x: st.ph ? 14 : 6, y: 0, r: 0 })); // lunge
    }
    return s;
  }
  // put the whole marine together, back to front
  function build(s, t, deg) {
    px.fill(0);
    mask.fill(0);
    shaded.fill(0);
    id = last = 0;
    glows.length = flames.length = 0;
    M = [1, 0, 0, 1, 0, 0];
    X = Math.round(s.x);
    Y = Math.round(s.y);
    // the upper body pivots on the hips
    const hip = -27,
      c = Math.cos(s.lean),
      n = Math.sin(s.lean),
      up = (x, y) => [X + x * c - (y - hip) * n, Y + hip + x * n + (y - hip) * c];
    const [fx, fy] = up(FSH.x - s.roll * 2.5, FSH.y + s.heave * 0.6),
      [nx, ny] = up(NSH.x + s.roll * 2.5, NSH.y + s.heave);
    far = [fx, fy];
    const ca = s.arm * D2R,
      ext = s.atk ? s.atk.gw : 0;
    // The claw arm is on his far side, so it goes first: his head, body and pack always cover it.
    clawArm(fx, fy, fx + Math.cos(ca) * s.len, fy + Math.sin(ca) * s.len, ext, s.atk && s.atk.A.big);
    const upper = (fn) => at(X, Y + hip, s.lean, () => at(0, -hip, 0, fn));
    at(fx + 1, fy - 1, s.lean + 0.1, () => {
      plate(SHAPES.farPauldron, BACK, { cast: 1 });
      line(-7, 5, 11, 5, BACK[4]);
      line(-7, 6, 11, 6, BACK[1]);
    });
    leg(5, Y + hip + 1, s.F, false);
    upper(() => at(0, s.heave * 0.5, 0, () => jetpack(s, t)));
    upper(() => torso(s, t));
    leg(-3, Y + hip + 1, s.N, true);
    upper(() => helmet(s, t, -s.lean * 0.7 + clamp(deg, -60, 45) * 0.0055));
    gunArm(nx, ny, deg, s, t);
    pauldron(nx - 1, ny - 2, s.lean + s.roll * 0.07);
    // heavier ink on the underside and back of the outline, like a brushed line
    const k = col(INK),
      add = [];
    for (let y = 2; y < CH - 2; y++)
      for (let x = 2; x < CW - 2; x++) {
        const i = y * CW + x;
        if (!px[i] && (px[i - CW] || px[i + 1])) add.push(i);
      }
    for (const i of add) px[i] = k;
    fc.putImageData(img, 0, 0);
  }
  let far = [0, 0]; // far shoulder this frame (the claw trails curve around it)

  // The dash attack's slash: a wide glowing crescent with a white-hot edge and three heavy claw lines torn through it.
  // a1 = angle of the newest end, span = how much of the arc has been swept so far
  function drawBigTrail(c, a1, span, fade) {
    const n = Math.ceil(Math.abs(span) * 64),
      arc = (from, to, r0, r1, colour, alpha, thin) => {
        // a crescent: fat near the claws, tapering to a point at the old end
        c.fillStyle = colour;
        c.globalAlpha = alpha * fade;
        c.beginPath();
        for (let i = 0; i <= 28; i++) {
          const f = from + ((to - from) * i) / 28,
            an = a1 - span * f;
          c.lineTo(Math.round(far[0] + Math.cos(an) * r1), Math.round(far[1] + Math.sin(an) * r1));
        }
        for (let i = 28; i >= 0; i--) {
          const f = from + ((to - from) * i) / 28,
            an = a1 - span * f,
            r = r1 - (r1 - r0) * Math.pow(1 - f, thin);
          c.lineTo(Math.round(far[0] + Math.cos(an) * r), Math.round(far[1] + Math.sin(an) * r));
        }
        c.fill();
      };
    arc(0, 1, 30, 98, "#1d6fd0", 0.3, 0.8);
    arc(0, 0.85, 48, 94, "#37b8f5", 0.42, 0.9);
    arc(0, 0.6, 66, 92, "#bdf4ff", 0.6, 1.1);
    arc(0, 0.95, 86, 93, "#ffffff", 0.95, 0.6); // the cutting edge
    for (const [r, w] of [
      [56, 4],
      [68, 5],
      [80, 6],
    ])
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          an = a1 - span * f,
          z = Math.max(1, Math.round(w * (1 - f))),
          x = Math.round(far[0] + Math.cos(an) * r),
          y = Math.round(far[1] + Math.sin(an) * r);
        c.globalAlpha = fade * Math.pow(1 - f, 0.8);
        c.fillStyle = f < 0.45 ? "#ffffff" : f < 0.75 ? "#c8f4ff" : "#62c8f0";
        c.fillRect(x - (z >> 1), y - (z >> 1), z, z);
      }
    c.globalAlpha = 1;
  }
  // three curved claw trails along the part of the swing already travelled; newest end brightest
  function drawTrail(c, st) {
    if (!st.tr || st.fade <= 0) return;
    const [a0, a1] = st.tr,
      sg = Math.sign(st.A.to - st.A.wind);
    if ((a1 - a0) * sg <= 0) return;
    const span = (a1 - a0) * D2R;
    if (st.A.big) {
      drawBigTrail(c, a1 * D2R, span, st.fade);
      return;
    }
    for (const [r, w] of [
      [46, 2],
      [52, 2],
      [58, 3],
    ]) {
      const n = Math.ceil(Math.abs(span) * r);
      for (let i = 0; i <= n; i++) {
        const f = i / n,
          an = a1 * D2R - span * f,
          z = f < 0.3 ? w + 1 : f < 0.7 ? w : 1,
          x = Math.round(far[0] + Math.cos(an) * r),
          y = Math.round(far[1] + Math.sin(an) * r);
        c.globalAlpha = st.fade * 0.1 * (1 - f);
        c.fillStyle = "#9fe8ff";
        c.fillRect(x - 4, y - 4, 8, 8);
        c.globalAlpha = st.fade * Math.pow(1 - f, 1.3);
        c.fillStyle = f < 0.25 ? "#ffffff" : f < 0.6 ? "#c8f4ff" : "#62c8f0";
        c.fillRect(x - (z >> 1), y - (z >> 1), z, z);
      }
    }
    c.globalAlpha = 1;
  }
  // soft round lights, one small picture per colour
  const lamps = {};
  function lamp(c, x, y, r, rgbText, a) {
    let L = lamps[rgbText];
    if (!L) {
      L = lamps[rgbText] = document.createElement("canvas");
      L.width = L.height = 64;
      const g = L.getContext("2d"),
        gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${rgbText},1)`);
      gr.addColorStop(0.35, `rgba(${rgbText},.4)`);
      gr.addColorStop(1, `rgba(${rgbText},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    }
    c.globalAlpha = a;
    c.drawImage(L, x - r, y - r, r * 2, r * 2);
  }
  // Jet flames: a wide blue sheath, a cyan body and a white core with bright shock diamonds down the middle.
  function drawFlames(c) {
    for (const [x, y, dx, dy, pow] of flames) {
      const n = (dx < -0.5 ? 46 : 44) * pow * (0.85 + Math.random() * 0.3),
        base = 7 + 5 * pow,
        wob = Math.random() * 6.28;
      for (const [len, wide, cc, al] of [
        [1, 1.25, "#1c62c8", 0.55],
        [0.82, 0.9, "#35c8f2", 0.9],
        [0.6, 0.55, "#b8fbff", 1],
        [0.42, 0.34, "#ffffff", 1],
      ]) {
        c.fillStyle = cc;
        c.globalAlpha = al;
        for (let k = 0; k < n * len; k++) {
          const f = k / (n * len),
            pinch = 1 + 0.22 * Math.sin(k * 0.55 + wob), // the plume bulges and pinches
            w = Math.max(
              1,
              Math.round(base * wide * (f < 0.15 ? 0.75 + f * 1.7 : 1.05 * Math.pow(1 - f, 0.5)) * pinch)
            ),
            a = Math.round(x + dx * k),
            b = Math.round(y + dy * k);
          if (dy) c.fillRect(a - (w >> 1), b, w, 1);
          else c.fillRect(a, b - (w >> 1), 1, w);
        }
      }
      c.globalAlpha = 1;
      c.fillStyle = "#ffffff";
      for (let d = 8; d < n * 0.75; d += 9) {
        const a = Math.round(x + dx * d),
          b = Math.round(y + dy * d),
          z = d < n * 0.4 ? 2 : 1; // shock diamonds
        c.fillRect(a - z, b, z * 2 + 1, 1);
        c.fillRect(a, b - z, 1, z * 2 + 1);
      }
    }
    c.globalAlpha = 1;
  }
  // Shockwave rings thrown off when the jets light: ovals that race outward and thin away.
  function drawRings(c, p) {
    for (const r of p.rings || []) {
      const k = r.a / r.life;
      if (k < 0) continue;
      const size = r.r * (1 - Math.pow(1 - k, 3)),
        rx = r.side ? size * 0.32 : size,
        ry = r.side ? size : size * (r.flat || 0.26),
        n = Math.ceil(size * 5),
        z = k < 0.3 ? 3 : k < 0.5 ? 2 : 1;
      c.globalAlpha = (1 - k) * 0.9;
      c.fillStyle = k < 0.15 ? "#ffffff" : k < 0.5 ? "#a6f4ff" : "#3fa9e0";
      for (let i = 0; i < n; i++) {
        const an = (i / n) * 6.283;
        c.fillRect(
          Math.round(r.x + Math.cos(an) * rx - z / 2),
          Math.round(r.y + Math.sin(an) * ry - z / 2),
          z,
          z
        );
      }
    }
    c.globalAlpha = 1;
  }
  // Boost ghosts: fading blue copies of him along the path of the dash.
  const ghost = document.createElement("canvas");
  ghost.width = CW;
  ghost.height = CH;
  const gc = ghost.getContext("2d");
  function drawGhosts(c, p) {
    if (!p.ghosts || !p.ghosts.length) return;
    if (p.dashT > 0 || p.slam) {
      // keep the last flying pose, so the ghosts don't change shape when he lands
      gc.globalCompositeOperation = "source-over";
      gc.clearRect(0, 0, CW, CH);
      gc.drawImage(fin, 0, 0);
      gc.globalCompositeOperation = "source-in";
      gc.fillStyle = "#39c2ff";
      gc.fillRect(0, 0, CW, CH);
    }
    for (const g of p.ghosts) {
      c.save();
      c.globalAlpha = 0.5 * (1 - g.a / 0.22);
      c.translate(Math.round(g.x), Math.round(g.y));
      c.scale(g.f, 1);
      c.drawImage(ghost, -OX, -OY);
      c.restore();
    }
  }

  return {
    W: 28,
    H: 52,
    // Pick the rifle's direction from the keys held, like Super Metroid: forward by default, up or down when those are
    // held, diagonal when running at the same time. Straight down only works in the air. dir = -1, 0 or 1 (left / right held)
    aim(p, up, down, dir) {
      const v = (down ? 1 : 0) - (up ? 1 : 0);
      p.aimT = p.slam ? 45 : p.recT > 0 || p.dashT > 0 || !v ? 0 : dir || (v > 0 && p.grounded) ? v * 45 : v * 90;
    },
    // The end of the barrel in the level, for aim angle deg (default: where the arm points now), and the
    // direction it points: { x, y, dx, dy }. Uses the body's position from the last drawn frame.
    muzzle(p, deg = p.aimA || 0, pt) {
      const [ex, ey] = wrist(deg),
        a = deg * D2R,
        c = Math.cos(a),
        n = Math.sin(a),
        [mx, my] = pt || MUZZLES[p.weapon === "shotgun" && p.sg && p.sg.barrel ? "shotgun2" : p.weapon] || MUZZLES.rifle;
      return {
        x: p.x + p.w / 2 + p.face * (ex + c * mx - n * my),
        y: p.y + p.h + ey + n * mx + c * my,
        dx: p.face * c,
        dy: n,
      };
    },
    // where the current gun throws out its spent shells: { x, y, dx, dy } (dx, dy = the barrel's direction)
    port(p, deg = p.aimA || 0) {
      return this.muzzle(p, deg, PORTS[p.weapon] || PORTS.rifle);
    },
    // start a melee attack: dir 'f' (forward), 'u' (up) or 'd' (down); face = side it's aimed at
    attack(p, dir, face) {
      p.atk = { dir, t: 0, face, hit: false };
    },
    phase(p) {
      if (!p.atk) return -1;
      const AT = times(p);
      let t = p.atk.t;
      for (let i = 0; i < 4; i++) {
        if (t < AT[i]) return i;
        t -= AT[i];
      }
      return 3;
    },
    // world-space hit area while the claws are moving fast (strike + follow-through), else null
    hitbox(p) {
      const ph = this.phase(p);
      if (ph !== 1 && ph !== 2) return null;
      const cx = p.x + p.w / 2,
        f = p.atk.face,
        d = p.atk.dir;
      if (d === "x") return { x: f > 0 ? cx - 4 : cx - 98, y: p.y - 34, w: 102, h: p.h + 40 }; // dash attack: much wider and taller
      if (d === "f") return { x: f > 0 ? cx + 2 : cx - 62, y: p.y - 10, w: 60, h: p.h + 4 };
      if (d === "u") return { x: cx - 30, y: p.y - 56, w: 60, h: 64 };
      return { x: cx - 30, y: p.y + p.h - 14, w: 60, h: 72 };
    },
    // claws striking terrain: a white flash and a shower of sparks thrown off the surface. (nx, ny) = the way the
    // struck surface faces, big = the dash attack (about twice as many, faster and longer lived)
    sparks(p, x, y, nx = 0, ny = 0, big = false) {
      const P2 = p.parts || (p.parts = []);
      P2.push({ x, y, vx: 0, vy: 0, a: 0, life: 0.06, s: big ? 14 : 10, c: ["#ffffff", "#fff6d0", "#ffb347"] });
      const n = big ? 64 : 34;
      for (let k = 0; k < n; k++) {
        // mostly out of the surface, fanning wide; a few skitter along it
        let an = Math.random() * 6.283;
        if (nx || ny) an = Math.atan2(ny, nx) + (Math.random() - 0.5) * (Math.random() < 0.8 ? 2.4 : 3.4);
        const sp = (big ? 200 : 150) + Math.random() * (big ? 520 : 380),
          streak = Math.random() < 0.3; // some fly as short bright streaks
        P2.push({
          x: x + nx * 2,
          y: y + ny * 2,
          vx: Math.cos(an) * sp,
          vy: Math.sin(an) * sp - 60,
          a: 0,
          life: 0.18 + Math.random() * (big ? 0.45 : 0.32),
          s: 2 + (Math.random() < 0.3 ? 2 : 0),
          long: streak && Math.abs(Math.cos(an)) > 0.5 ? 6 : 0,
          tall: streak && Math.abs(Math.cos(an)) <= 0.5 ? 6 : 0,
          g: 1,
          c: ["#fff6d0", "#ffb347", "#ff6a2a"],
        });
      }
    },
    // dust kicked up by a heavy footstep or landing
    dust(p, x, n, push) {
      for (let k = 0; k < n; k++)
        p.parts.push({
          x: x + (Math.random() - 0.5) * 14,
          y: p.y + p.h - 2,
          vx: (Math.random() - 0.5) * push,
          vy: -10 - Math.random() * 45,
          a: 0,
          life: 0.25 + Math.random() * 0.25,
          s: 2 + ((Math.random() * 3) | 0),
          dim: 0.45,
          c: ["#a9b0a4", "#7d857c", "#565d58"],
        });
    },
    // The jets. p.jp / p.dp = power of the jump / dash jets: they flare far past full when they light, then settle,
    // then sputter out. Each ignition also throws a shockwave, a burst of exhaust, smoke and a camera kick (p.kick).
    thrust(p, dt) {
      const P2 = p.parts,
        cx = p.x + p.w / 2,
        fy = p.y + p.h,
        f = p.face,
        rnd = (a, b) => a + Math.random() * (b - a),
        wx = (x) => cx + f * x,
        jump = p.jetT > (p.jetWas || 0) + 0.05, // just lit this step?
        dash = p.dashT > 0 && !(p.dashWas > 0),
        dive = p.slam > 0 && !p.slamWas;
      p.jetWas = p.jetT;
      p.dashWas = p.dashT;
      if (jump) Sfx.play("jump");
      if (dash) Sfx.play("dash");
      if (dive) Sfx.play("dive");
      else if (p.slamWas && !p.slam) Sfx.stopDive();
      p.slamWas = p.slam > 0;
      p.rings = (p.rings || []).filter((r) => (r.a += dt) < r.life);
      p.ghosts = (p.ghosts || []).filter((g) => (g.a += dt) < 0.22);
      const firing = p.jetT > 0 && p.vy < 0 && p.dashT <= 0;
      p.jAge = jump ? 0 : (p.jAge || 0) + dt;
      p.dAge = dash || dive ? 0 : (p.dAge || 0) + dt;
      p.jp = firing ? 0.7 + 1.1 * Math.exp(-p.jAge * 9) : Math.max(0, (p.jp || 0) - dt * 6);
      p.dp = p.dashT > 0 || p.slam ? 0.85 + 1 * Math.exp(-p.dAge * 14) : Math.max(0, (p.dp || 0) - dt * 6);
      p.stretch = jump || dive ? 1 : dash ? -1 : (p.stretch || 0) * Math.pow(0.0005, dt * 4);
      const hot = (x, y, vx, vy, s, life, floor) => P2.push({ x, y, vx, vy, a: 0, life, s, floor });
      const smoke = (x, y, vx, vy, s, life, floor) =>
        P2.push({
          x,
          y,
          vx,
          vy,
          a: 0,
          life,
          s,
          floor,
          grow: 1.6,
          dim: 0.32,
          c: ["#c9dbe2", "#8d9ca4", "#565f68"],
        });
      if (jump) {
        const floor = p.padY !== undefined && Math.abs(p.padY - fy) < 26 ? p.padY : undefined; // lifting off the ground?
        p.kick = { x: 0, y: 11 };
        p.rings.push({
          x: wx(-16),
          y: floor === undefined ? fy - 4 : floor - 2,
          r: floor === undefined ? 40 : 84,
          a: 0,
          life: 0.36,
        });
        p.rings.push({
          x: wx(-16),
          y: floor === undefined ? fy + 10 : floor - 3,
          r: floor === undefined ? 26 : 52,
          a: -0.05,
          life: 0.32,
        });
        for (let k = 0; k < 26; k++)
          hot(
            wx(rnd(-28, -8)),
            fy - 10,
            rnd(-150, 150),
            rnd(260, 620),
            rnd(3, 8) | 0,
            rnd(0.14, 0.34),
            floor
          );
        for (let k = 0; k < 14; k++)
          smoke(wx(rnd(-28, -4)), fy - 4, rnd(-260, 260), rnd(40, 240), rnd(4, 8) | 0, rnd(0.35, 0.7), floor);
        if (floor !== undefined)
          for (let k = 0; k < 18; k++) {
            const d = k % 2 ? 1 : -1; // dirt blasted out sideways along the ground
            P2.push({
              x: wx(-12) + d * rnd(4, 14),
              y: floor - 2,
              vx: d * rnd(180, 620),
              vy: -rnd(5, 110),
              a: 0,
              life: rnd(0.25, 0.6),
              s: rnd(3, 7) | 0,
              grow: 0.8,
              dim: 0.5,
              c: ["#b9bfb2", "#858d84", "#565d58"],
            });
          }
      }
      if (dash) {
        p.kick = { x: -p.dashDir * 20, y: 0 };
        for (const [a, r] of [
          [0, 44],
          [-0.05, 28],
        ])
          p.rings.push({ x: wx(-40), y: fy - 42, r, a, life: 0.28, side: true });
        for (let k = 0; k < 34; k++)
          hot(wx(-38), fy - rnd(32, 52), -f * rnd(300, 900), rnd(-150, 150), rnd(3, 8) | 0, rnd(0.12, 0.32));
        for (let k = 0; k < 14; k++)
          smoke(wx(-36), fy - rnd(30, 54), -f * rnd(60, 380), rnd(-110, 110), rnd(4, 9) | 0, rnd(0.35, 0.7));
        if (p.wasG) this.dust(p, wx(-14), 14, 420);
      }
      if (p.slam) {
        // jets pointing up: exhaust, speed lines and blue ghosts stream away above him
        if (dive) {
          p.kick = { x: 0, y: -12 };
          p.rings.push({ x: wx(-20), y: fy - 62, r: 46, a: 0, life: 0.3 });
          p.rings.push({ x: wx(-20), y: fy - 70, r: 28, a: -0.05, life: 0.28 });
          for (let k = 0; k < 24; k++)
            hot(wx(rnd(-36, -14)), fy - 58, rnd(-140, 140), -rnd(200, 640), rnd(3, 8) | 0, rnd(0.14, 0.34));
          for (let k = 0; k < 10; k++)
            smoke(wx(rnd(-34, -10)), fy - 56, rnd(-160, 160), -rnd(30, 200), rnd(4, 8) | 0, rnd(0.35, 0.7));
        }
        if (Math.round(p.dAge * 60) % 2 === 0) p.ghosts.push({ x: cx, y: fy, f, a: 0 });
        for (let k = 0; k < 4; k++)
          hot(wx(rnd(-34, -20)), fy - 62, rnd(-40, 40), -rnd(60, 260), rnd(3, 7) | 0, rnd(0.14, 0.3));
        for (let k = 0; k < 2; k++)
          P2.push({ x: wx(rnd(-30, 30)), y: fy - rnd(0, 70), vx: 0, vy: -rnd(60, 160), a: 0, life: rnd(0.1, 0.2), s: 1, tall: rnd(26, 70), dim: 0.7, c: ["#e8ffff", "#8fe6ff", "#3fa9e0"] }); // speed lines
      }
      if (p.slamHit) {
        // impact: shockwaves racing out along the floor, a wall of dust each way, and broken ground thrown up
        p.slamHit = false;
        p.recMax = p.recT;
        p.dp = 0; // jets cut dead
        p.kick = { x: 0, y: 20, shake: 0.3 };
        p.stretch = 0;
        Sfx.play("slam");
        for (const [a, r, life] of [
          [0, 190, 0.5],
          [-0.06, 130, 0.45],
          [-0.12, 80, 0.4],
        ])
          p.rings.push({ x: cx, y: fy - 3, r, a, life, flat: 0.13 });
        for (const d of [-1, 1]) {
          for (let k = 0; k < 34; k++)
            P2.push({ x: cx + d * rnd(6, 26), y: fy - rnd(1, 10), vx: d * rnd(260, 1250), vy: -rnd(0, 150), a: 0, life: rnd(0.3, 0.75), s: rnd(5, 11) | 0, grow: 1.2, dim: 0.75, floor: fy - 2, c: ["#d5dad0", "#939b90", "#565d58"] });
          for (let k = 0; k < 14; k++)
            hot(cx + d * rnd(4, 20), fy - rnd(2, 8), d * rnd(400, 1300), -rnd(0, 60), rnd(3, 7) | 0, rnd(0.12, 0.3), fy - 2);
        }
        for (let k = 0; k < 40; k++)
          P2.push({ x: cx + rnd(-40, 40), y: fy - 6, vx: rnd(-380, 380), vy: -rnd(160, 600), a: 0, life: rnd(0.6, 1.1), s: rnd(3, 9) | 0, g: 1, dim: 1.6, c: ["#b4bdc4", "#8d979f", "#6a747c"] }); // chunks of ground
      }
      if (firing)
        for (const nx of [-25, -12]) {
          for (let k = 0; k < 3; k++)
            hot(wx(nx) + rnd(-3, 3), fy - 8, rnd(-50, 50), rnd(240, 480), rnd(3, 7) | 0, rnd(0.14, 0.3));
          if (Math.random() < 0.6)
            smoke(wx(nx), fy + 4, rnd(-40, 40), rnd(40, 140), rnd(3, 6) | 0, rnd(0.3, 0.6));
        }
      if (p.dashT > 0) {
        if (Math.round(p.dAge * 60) % 3 === 0) p.ghosts.push({ x: cx, y: fy, f, a: 0 });
        for (const ny of [48, 37]) {
          for (let k = 0; k < 3; k++)
            hot(
              wx(-42),
              fy - ny + rnd(-3, 3),
              -f * rnd(280, 620),
              rnd(-40, 40),
              rnd(3, 7) | 0,
              rnd(0.12, 0.28)
            );
          smoke(wx(-44), fy - ny, -f * rnd(20, 120), rnd(-30, 30), rnd(3, 6) | 0, rnd(0.3, 0.55));
        }
        for (let k = 0; k < 2; k++)
          P2.push({
            x: wx(rnd(-30, 30)),
            y: fy - rnd(4, 62),
            vx: -f * rnd(60, 160),
            vy: 0,
            a: 0,
            life: rnd(0.1, 0.2),
            s: 1,
            long: rnd(22, 60),
            dim: 0.7,
            c: ["#e8ffff", "#8fe6ff", "#3fa9e0"],
          }); // speed lines
      }
      if (p.grounded) p.padY = fy; // where he last stood, so a lift-off can blast the ground
    },
    // one game step: run cycle, landing squash, attack timer, jet exhaust, dust and sparks
    tick(p, dt) {
      p.parts = p.parts || [];
      p.aimA = approach(p.aimA || 0, p.aimT || 0, AIM_SPEED * dt); // swing the rifle to its new direction
      const cx = p.x + p.w / 2,
        fy = p.y + p.h,
        wx = (x) => cx + p.face * x;
      // run cycle: the phase follows the distance walked, backwards when backpedalling
      const running = p.grounded && Math.abs(p.vx) > 20;
      p.runK = p.grounded ? approach(p.runK || 0, running ? 1 : 0, dt * (running ? 9 : 6)) : 0;
      if (running) {
        const old = p.ph || 0,
          dir = Math.sign(p.vx) === p.face ? 1 : -1;
        p.ph = old + ((Math.abs(p.vx) * dt) / STRIDE) * dir;
        const beat = (v) => Math.floor((v - Math.PI / 2) / Math.PI);
        if (beat(old) !== beat(p.ph)) this.dust(p, cx + Math.sign(p.vx) * 12, 5, 70); // a foot came down
      } else if (p.runK === 0) p.ph = 0.4; // next run starts mid-step
      if (p.atk) {
        p.atk.t += dt;
        if (p.atk.t >= atkLen(p)) p.atk = null;
      }
      const P2 = p.parts;
      if (p.atk && p.atk.dir === "x" && !p.atk.burst && p.atk.t >= ATX[0] + 0.04) {
        // dash attack strike: camera punch, a shower of sparks thrown forward along the slash, and the rip
        p.atk.burst = true;
        p.kick = { x: p.atk.face * 14, y: 5, shake: 0.14 };
        Sfx.play("rip");
        for (let k = 0; k < 34; k++) {
          const an = -1.5 + Math.random() * 2.2,
            r = 55 + Math.random() * 40,
            sp = 140 + Math.random() * 420;
          P2.push({
            x: wx(8 + Math.cos(an) * r),
            y: fy - 44 + Math.sin(an) * r,
            vx: p.atk.face * (Math.cos(an + 0.9) * 0.4 + 0.8) * sp,
            vy: Math.sin(an + 0.9) * sp * 0.8,
            a: 0,
            life: 0.16 + Math.random() * 0.26,
            s: 2 + ((Math.random() * 4) | 0),
          });
        }
      }
      this.thrust(p, dt);
      for (const q of P2) {
        q.a += dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        if (q.floor !== undefined && q.y > q.floor) {
          q.y = q.floor; // exhaust that hits the ground spreads out along it
          q.vx += (q.vx < 0 ? -1 : 1) * Math.abs(q.vy) * 0.5;
          q.vy = 0;
        }
        if (q.g) {
          q.vy += 900 * dt;
          q.vx *= 0.97;
        } else {
          q.vx *= 0.92;
          q.vy *= 0.92;
        }
      }
      // landing: the suit sinks on its knees and springs back, harder after a longer fall
      p.sqV = p.sqV || 0;
      p.sq = p.sq || 0;
      if (p.grounded && !p.wasG && !(p.recT > 0) && (p.fallV || 0) > 200) {
        Sfx.play("land", Math.pow(p.fallV / 800, 1.8)); // the harder he falls, the heavier it sounds
        p.sqV = Math.min(1, p.fallV / 700) * 190;
        this.dust(p, cx, 10, 190);
      }
      p.sqV += (-520 * p.sq - 30 * p.sqV) * dt;
      p.sq = clamp(p.sq + p.sqV * dt, -2, 8);
      if (!p.grounded) {
        p.fallV = p.vy;
        p.sq = p.sqV = 0;
      }
      p.wasG = p.grounded;
      p.parts = P2.filter((q) => q.a < q.life);
      // remember where the visor has been, for its red light streak
      p.eyes = p.eyes || [];
      p.eyes.unshift([wx(eye[0]), fy + eye[1]]);
      p.eyes.length = Math.min(p.eyes.length, 7);
      if (p.eyes[1] && Math.hypot(p.eyes[0][0] - p.eyes[1][0], p.eyes[0][1] - p.eyes[1][1]) > 30)
        p.eyes.length = 1; // turned round or changed room
    },
    draw(c, p, t) {
      for (const q of p.parts || []) {
        const k = q.a / q.life,
          z = Math.round(q.s * (q.grow ? 1 + q.grow * k : 1 - k * 0.5)) || 1,
          w = q.long || z,
          h = q.tall || z;
        c.globalAlpha = Math.min(1, (1 - k) * (q.dim || 0.85));
        c.fillStyle = q.c
          ? q.c[k < 0.3 ? 0 : k < 0.6 ? 1 : 2]
          : k < 0.25
            ? "#eaffff"
            : k < 0.55
              ? "#7ff4ff"
              : "#2a8fd0";
        c.fillRect(Math.round(q.x - w / 2), Math.round(q.y - h / 2), Math.round(w), Math.round(h));
      }
      c.globalAlpha = 1;
      const s = pose(p, t);
      s.jp = p.jp || 0;
      s.dp = p.dp || 0;
      chargeK = p.gun ? p.gun.charge : 0;
      gunKind = p.weapon || "rifle";
      breakK = p.breakK || 0;
      shellsK = p.sg ? p.sg.show : 0;
      heatK = p.heat || 0;
      rheatK = p.rheat || 0;
      recoilK = p.gunKick || 0;
      let deg = p.aimA || 0;
      if (s.atk) deg += (s.atk.A.gun - deg) * s.atk.gw; // rifle swings clear of the slash
      build(s, t, deg);
      drawGhosts(c, p);
      drawRings(c, p);
      // red streak left by the visor when he moves fast
      const E = p.eyes || [];
      if (E.length > 1) {
        c.save();
        c.globalCompositeOperation = "lighter";
        for (let i = 1; i < E.length; i++) {
          c.globalAlpha = 0.4 * (1 - i / E.length);
          c.strokeStyle = "#ff2a18";
          c.lineWidth = i < 3 ? 2 : 1;
          c.beginPath();
          c.moveTo(Math.round(E[i - 1][0]), Math.round(E[i - 1][1]) + 0.5);
          c.lineTo(Math.round(E[i][0]), Math.round(E[i][1]) + 0.5);
          c.stroke();
        }
        c.restore();
      }
      c.save();
      c.imageSmoothingEnabled = c.getTransform().a < 1; // only smooth when shrunk (the level editor)
      c.translate(Math.round(p.x + p.w / 2), Math.round(p.y + p.h));
      const st = p.stretch || 0; // a quick stretch along the direction of thrust as the jets light
      c.scale(p.face * (1 + Math.max(0, -st) * 0.14), 1 + Math.max(0, st) * 0.12);
      drawFlames(c);
      // red light: a wide halo behind him and only a faint spill on the armour, so the green stays green
      c.globalCompositeOperation = "lighter";
      for (const [x, y, r, rgbText, a] of glows)
        if (rgbText[0] === "2") lamp(c, x, y, r * 1.5, rgbText, a * 1.6);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      if (s.atk) drawTrail(c, s.atk); // behind him, like the arm
      c.drawImage(fin, -OX, -OY);
      c.globalCompositeOperation = "lighter";
      for (const [x, y, r, rgbText, a] of glows)
        lamp(c, x, y, rgbText[0] === "2" ? r * 0.8 : r, rgbText, rgbText[0] === "2" ? a * 0.45 : a);
      c.restore();
    },
  };
})();
