/*
 * menu-warship.js — the grey battleship on the title menu, seen side-on with its bow to the left, and its weapons.
 *
 * The ship is pixel art built from plates (see pixel-art.js): buildShip() lists them, back to front. Its numbers are
 * art pixels; one art pixel is 2x2 on screen. (0,0) is the middle of the hull, -x is toward the bow, +y is down.
 *
 * Where to change things:
 *   place on screen ... SHIP
 *   cannons ........... CANNON: rounds per volley, seconds between rounds, seconds between volleys
 *   big laser ......... LANCE: seconds between shots, to charge, to fire and to fade; width in screen pixels
 */

const SHIP = { x: 820, y: 264 };
const CANNON = { rounds: 6, gap: 0.13, rest: [7, 12] };
const LANCE = { rest: [9, 15], charge: 1, fire: 1, fade: 0.4, width: 10 };

const Warship = (() => {
  const GUNS = [[-27, 13], [17, 16]], // muzzles of the belly guns
    LASER = [3, 20]; // muzzle of the big laser
  let pic = null;
  function buildShip() {
    const a = new PixelArt(150, 66, 74, 40),
      P = (...q) => a.plate(...q),
      B = (...q) => a.box(...q);
    // gun barrels running out past the bow
    B(-69, -5, 14, 1, 4, "dark");
    B(-67, -2, 12, 1, 4, "dark");
    B(-60, 4, 12, 1, 4, "dark");
    // engines
    P([[50, -10], [59, -9], [59, 9], [50, 10]], 2, "dark");
    for (const y of [-8, -2, 4]) P([[58, y], [63, y - 1], [63, y + 5], [58, y + 4]], 3, "steel");
    // under the hull: laser turret, fin
    P([[-5, 10], [12, 10], [10, 15], [6, 17], [0, 17], [-3, 15]], 2, "steel");
    B(1, 16, 4, 4, 2, "dark");
    P([[26, 10], [38, 10], [35, 20], [31, 20]], 2, "steel");
    // lower hull
    P([[-52, 3], [-8, 2], [-2, 11], [-30, 11], [-44, 8]], 1.8, "steel");
    P([[-14, 4], [54, 4], [52, 12], [-8, 12]], 1.7, "steel");
    // the long armoured bow
    P([[-63, -3], [-57, -8], [-14, -10], [-8, -6], [-10, 3], [-56, 4], [-61, 1]], 3.2, "pale", [
      [[[-62, -1], [-10, -3], [-10, 3], [-56, 4], [-61, 1]], -1],
    ]);
    B(-50, -5, 34, 1, 2, "steel");
    P([[-44, -9], [-20, -11], [-16, -8], [-42, -7]], 3, "steel");
    // middle and aft hull, stepping up toward the stern
    P([[-14, -8], [18, -10], [22, 5], [-12, 6]], 2.6, "steel");
    P([[14, -12], [50, -12], [55, -7], [55, 6], [12, 6]], 2.8, "steel");
    for (const x of [-6, 4, 24, 34, 44]) a.seam([[x, -9], [x, 5]], -0.8);
    for (const x of [-54, -46, -38, -28]) a.seam([[x, -7], [x - 1, 3]], -0.8);
    for (const x of [-38, -24, -12, 0, 12, 26, 40]) a.seam([[x, 4], [x, 10]], -0.8);
    // pipes, vents and hatches
    for (let i = 0; i < 26; i++) {
      const x = -40 + (hsh(i * 7) % 90),
        y = (x < -10 ? 5 : -6) + (hsh(i * 11 + 3) % 5);
      a.seam([[x, y], [x + 1 + (hsh(i * 5) % 4), y]], i % 2 ? -1 : 1);
    }
    // decks
    P([[-8, -9], [-4, -13], [13, -13], [16, -9]], 3, "pale");
    P([[13, -11], [17, -17], [43, -17], [49, -11]], 3, "pale");
    // bridge tower
    P([[22, -16], [25, -23], [37, -23], [41, -16]], 3.2, "steel");
    P([[21, -23], [23, -25], [39, -25], [40, -23]], 4, "pale");
    P([[26, -24], [27, -28], [35, -28], [36, -24]], 3, "steel");
    B(31, -36, 1, 8, 4, "steel");
    B(29, -33, 5, 1, 4, "steel");
    B(34, -31, 1, 3, 3, "steel");
    // long side armour over the engines, and the flank pod
    P([[16, -2], [26, -7], [60, -9], [54, 1], [24, 3]], 3.4, "pale", [[[[18, -1], [57, -4], [54, 1], [24, 3]], -1]]);
    P([[-10, 0], [-6, -3], [12, -3], [16, 0], [12, 7], [-7, 7]], 3, "steel");
    P([[28, 5], [56, 4], [50, 11], [32, 11]], 2.6, "steel");
    // deck turrets
    for (const [x, y] of [[-2, -14], [9, -14], [-30, -12]]) {
      B(x - 7, y + 1, 6, 1, 4, "dark");
      P([[x - 2, y + 2], [x - 1, y], [x + 3, y], [x + 4, y + 2]], 3.4, "steel");
    }
    // belly guns
    for (const [x, y] of GUNS) {
      B(x - 2, y - 5, 5, 3, 3, "steel");
      B(x, y - 2, 1, 2, 3, "dark");
    }
    // windows, hangar mouths, warning stripes
    const win = (x0, x1, y, skip) => {
      for (let x = x0; x < x1; x += 2) if (hsh(x * 13 + y * 7) % 10 > skip + 1) a.dot(x, y, hsh(x + y) % 4 ? "#86b4cc" : "#e0c088");
    };
    win(-54, -18, -5, 5);
    win(-6, 13, -11, 3);
    win(17, 46, -14, 3);
    win(26, 38, -20, 2);
    win(26, 36, -26, 1);
    win(-40, -10, 6, 5);
    win(16, 50, 7, 4);
    for (const x of [-5, 1, 7]) {
      a.dot(x, 0, "#12161c", 4, 5);
      a.dot(x, 3, "#b86a2c", 4, 1);
      a.dot(x, 4, "#f0b060", 4, 1);
    }
    for (let x = 0; x < 5; x++) for (let y = 0; y < 7; y++) if ((x + y) % 4 < 2) a.dot(-20 + x, -5 + y, "#a8842e");
    return a.bake();
  }
  const pos = (t) => ({ x: SHIP.x, y: SHIP.y + Math.round(Math.sin(t * 0.9)) * PX });
  // art position on the ship -> screen position
  const spot = (t, [x, y]) => {
    const p = pos(t);
    return [p.x + x * PX, p.y + y * PX];
  };
  function draw(t) {
    if (!pic) pic = buildShip();
    const p = pos(t);
    // engine flames, flickering in whole pixels
    for (const y of [-8, -2, 4]) {
      const [fx, fy] = spot(t, [63, y]),
        n = 8 + Math.floor(Math.random() * 3) * 4;
      ctx.fillStyle = "#3f8fd0";
      ctx.fillRect(fx, fy, n, 8);
      ctx.fillStyle = "#9fe3ff";
      ctx.fillRect(fx, fy + 2, n - 4, 4);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(fx, fy + 2, 4, 4);
    }
    putArt(pic, p.x, p.y);
    if (Math.sin(t * 4) > 0.4) {
      const [x, y] = spot(t, [31, -37]);
      ctx.fillStyle = "#ff4b4b";
      ctx.fillRect(x, y, PX, PX);
    }
  }
  return { draw, spot, GUNS, LASER };
})();

// ===== Weapons and explosions =====
const Space = {
  last: 0,
  dt: 0,
  booms: [],
  bullets: [],
  next: 0.5,
  volley: 2,
  left: 0,
  gap: 0,
  look: null, // where the big laser is hitting; the marine's eye follows it
  beam: { wait: 5, t: -1, x: 0 },
};
const between = ([a, b]) => a + Math.random() * (b - a);
// moves everything on by one frame. full = the ship is on screen and firing (title menu only)
function spaceStep(t, full) {
  let dt = t - Space.last;
  Space.last = t;
  if (dt < 0 || dt > 0.2) dt = 0;
  Space.dt = dt;
  const S = Space,
    B = S.beam;
  // small far-off explosions on the surface
  S.next -= dt;
  if (S.next <= 0) {
    S.next = 0.3 + Math.random() * 1.1;
    const x = PL.cx - 260 + Math.random() * 520,
      y0 = surfY(x);
    S.booms.push({
      x,
      y: y0 + 8 + Math.random() * Math.max(4, VH - y0 - 14),
      a: 0,
      life: 0.4 + Math.random() * 0.3,
      s: 0.6 + Math.random() * 0.7,
    });
  }
  for (const b of S.booms) b.a += dt;
  S.booms = S.booms.filter((b) => b.a < b.life);
  S.look = null;
  if (!full) {
    S.bullets.length = 0;
    return;
  }
  // a short volley from the belly guns now and then
  S.volley -= dt;
  if (S.volley <= 0 && !S.left) {
    S.left = CANNON.rounds;
    S.volley = between(CANNON.rest);
  }
  if (S.left > 0) {
    S.gap -= dt;
    if (S.gap <= 0) {
      S.gap = CANNON.gap;
      const [x, y] = Warship.spot(t, Warship.GUNS[S.left % 2]);
      S.bullets.push({ x, y, vx: -30 - Math.random() * 40, vy: 240 + Math.random() * 60 });
      S.left--;
    }
  }
  for (const b of S.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y >= surfY(b.x) + 4) {
      b.dead = 1;
      S.booms.push({ x: b.x, y: b.y, a: 0, life: 0.35, s: 0.6 });
    }
  }
  S.bullets = S.bullets.filter((b) => !b.dead);
  // the big laser: charge, fire, fade, then a long wait
  B.wait -= dt;
  if (B.t < 0 && B.wait <= 0) {
    B.t = 0;
    B.x = 730 + Math.random() * 70;
  }
  if (B.t >= 0) {
    B.t += dt;
    const fired = B.t - LANCE.charge;
    S.look = { x: B.x };
    if (fired > 0 && fired < LANCE.fire && Math.random() < dt * 14) {
      const x = B.x + (Math.random() - 0.5) * 30;
      S.booms.push({ x, y: surfY(x) + 6 + Math.random() * 10, a: 0, life: 0.4, s: 1 });
    }
    if (fired > LANCE.fire + LANCE.fade) {
      B.t = -1;
      B.wait = between(LANCE.rest);
    }
  }
}
function drawBooms() {
  for (const b of Space.booms) {
    const k = b.a / b.life,
      s = (3 + 9 * Math.min(1, k * 3)) * b.s;
    ctx.globalAlpha = Math.max(0, 1 - k);
    sq(b.x, b.y, s * 1.8, "rgba(255,120,40,.35)");
    sq(b.x, b.y, s, "#ffb347");
    sq(b.x, b.y, s * 0.45, "#fff6d0");
  }
  ctx.globalAlpha = 1;
}
function drawBullets() {
  for (const b of Space.bullets) {
    ctx.fillStyle = "rgba(255,207,107,.45)";
    ctx.fillRect(snap(b.x), snap(b.y - 14), 2, 12);
    ctx.fillStyle = "#ffe28a";
    ctx.fillRect(snap(b.x), snap(b.y), 2, 6);
  }
}
function drawBeam(t) {
  const B = Space.beam;
  if (B.t < 0) return;
  const [x, y] = Warship.spot(t, Warship.LASER),
    ty = surfY(B.x) + 6;
  if (B.t < LANCE.charge) {
    // charging: a growing spark and a faint aiming line
    const k = B.t / LANCE.charge;
    sq(x, y + 2, 4 + k * 14, `rgba(255,120,80,${0.2 + 0.5 * k})`);
    sq(x, y + 2, 2 + k * 4, "#ffd9c0");
    pixelRay(x, y, B.x, ty, 2, [[1, `rgba(255,90,60,${0.12 + 0.1 * Math.random()})`]]);
  } else {
    const k = clamp(1 - (B.t - LANCE.charge - LANCE.fire) / LANCE.fade, 0, 1),
      w = (LANCE.width + Math.random() * 4) * k;
    pixelRay(x, y, B.x, ty, w, [
      [1.8, "rgba(255,70,50,.25)"],
      [1, "rgba(255,150,90,.8)"],
      [0.4, "#fff1dc"],
    ]);
    sq(B.x, ty, w * 2.5, "rgba(255,200,120,.5)");
    sq(B.x, ty, w, "#fff1dc");
  }
}
