/*
 * drop-pod.js — the marine's drop pod: a big background prop standing right behind the place where a new game starts.
 *
 * It is only scenery: nothing collides with it, and its fires don't burn. A room gets one with "dropPod: { dx }" in
 * levels.js: the pod stands on the ground under the room's spawn tile, dx pixels to the right of the marine's middle,
 * so it moves along if the spawn is moved in the level editor.
 *
 * The marine is about 10 feet tall (72 px), so the pod is about 35 feet (250 px): he fits in the hatch in his armour,
 * with the hold behind it (dark and burning: the way back in is shut), the engines and heat shield around him. It came down hard: tilted, scorched, its nose shield dug into the soil.
 *
 * DropPod.place(r, d)      called by buildRoom(): works out where it stands, and burns the plants around it (flora.js)
 * DropPod.warm()           paints the picture (once), so it is ready before the fade opens
 * DropPod.drawBack(r, t)   the pod, its lights and smoke: behind the terrain and everything that moves
 * DropPod.drawFire(r, t)   the fires on the ground around it: in front of the pod, behind the marine
 */
const POD = {
  tilt: 0.05, // how far it leans, in radians
  burn: 5, // tiles to each side of its middle where the plants are burnt
  shade: 0.2, // night shade over it, so the marine stands out in front (0 = none)
  // fires on the ground: [x from the pod's middle, width (multiple of 4), height]
  // fires inside the hatch, back to front: [x, height of its foot above the ground, width, height, brightness]
  inside: [[-10, 36, 8, 14, 0.4], [6, 36, 8, 18, 0.45], [-24, 30, 12, 24, 0.65], [12, 30, 16, 30, 0.7], [-38, 24, 16, 34, 1], [-14, 24, 12, 22, 1], [6, 24, 12, 26, 1], [22, 24, 16, 38, 1]],
  fires: [[-92, 16, 26], [-72, 8, 14], [66, 12, 18], [98, 24, 36], [124, 12, 20], [168, 16, 22], [206, 8, 12]],
};

const DropPod = (() => {
  const STEEL = ["#a9b4b2", "#75817f", "#515c5b", "#374140", "#222a2a"],
    DARK = ["#5e6a69", "#414b4b", "#2e3636", "#1f2626", "#131818"],
    OLIVE = ["#93a466", "#6a7d49", "#4a5b36", "#334228", "#1f2b1b"],
    SOIL = ["#6a5644", "#4e4033", "#393027", "#28221d", "#191613"],
    BURNT = ["#4a4642", "#35322f", "#262422", "#1b1a19", "#111010"],
    COLD = "#bfeaf6";
  let art = null;

  // a shape given by its right half, top to bottom: mirrored to the left
  const sym = (R) => [...R, ...R.map(([x, y]) => [-x, y]).reverse()];

  function build() {
    const P = makePlatePainter(380, 330, 190, 285),
      { at, plate, patch, stain, line, dot, hose, glow } = P,
      box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
      rivet = (x, y, c = STEEL) => {
        dot(x, y, c[0]);
        dot(x, y + 1, c[4]);
      };
    // soot: heavier toward the bottom, ragged, in streaks that ran up the hull on the way down
    const soot = (pts, from, to) =>
      stain(pts, (x, y) => {
        const streak = (hsh(Math.floor((x + 400) / 3) * 131) % 100) / 100,
          grain = (hsh((x >> 1) * 7919 + (y >> 1) * 104729) % 100) / 100;
        return (y - from) / (to - from) + streak * 0.45 - 0.25 + grain * 0.3 > 0.75 ? BURNT : null;
      });
    P.begin();

    // soil thrown up behind it
    plate([[-150, 12], [-132, -8], [-112, -20], [-84, -26], [84, -26], [116, -22], [136, -9], [154, 12]], SOIL, { l: 2, d: 4 });

    at(0, 0, POD.tilt, () => {
      // braces to the side feet
      for (const s of [-1, 1]) {
        plate([[s * 74, -74], [s * 82, -78], [s * 118, -14], [s * 108, -10]], DARK, { l: 2, d: 3 });
        plate([[s * 78, -40], [s * 82, -46], [s * 112, -20], [s * 108, -14]], STEEL, { l: 1, d: 2 });
        plate([[s * 98, -14], [s * 126, -14], [s * 134, 8], [s * 92, 8]], STEEL, { l: 2, d: 3, cast: 2 });
        rivet(s * 112, -6);
      }
      // engine block on top, with the burnt-out braking motors
      plate(sym([[20, -252], [26, -246], [28, -222], [0, -218]]), DARK, { l: 2, d: 3 });
      for (const x of [-18, -6, 6, 18]) line(x, -248, x, -224, DARK[4]);
      plate(sym([[40, -232], [46, -226], [50, -206], [0, -204]]), STEEL, { l: 2, d: 3, cast: 2 });
      for (let x = -40; x <= 40; x += 10) rivet(x, -218);
      // the hull: a blunt capsule
      const hull = sym([[34, -214], [56, -206], [72, -186], [82, -150], [90, -90], [96, -20], [94, 6]]);
      plate(hull, STEEL, { l: 4, d: 8, cast: 2 });
      // olive armour panels, with seams between them
      const panels = [
        sym([[34, -208], [52, -200], [64, -184], [0, -180]]),
        [[-80, -174], [-52, -176], [-52, -122], [-85, -120]],
        [[80, -174], [52, -176], [52, -122], [85, -120]],
        [[-86, -112], [-54, -114], [-54, -34], [-93, -30]],
        [[86, -112], [54, -114], [54, -34], [93, -30]],
      ];
      panels.forEach((q, i) => {
        plate(q, OLIVE, { l: 2, d: 4 });
        const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
        if (i) {
          for (const x of [Math.min(...xs) + 8, Math.max(...xs) - 5]) for (const y of [Math.min(...ys) + 7, Math.max(...ys) - 7]) rivet(x, y, OLIVE);
        } else for (let x = -40; x <= 40; x += 16) rivet(x, -186, OLIVE);
        soot(q, -210, 10);
        for (let k = 0; k < 5; k++) { // scratches
          const h = hsh(i * 97 + k * 31 + 5), x = xs[0] + ((h % 100) / 100) * (xs[1] - xs[0]), y = Math.min(...ys) + 8 + ((h >> 8) % 100) / 100 * (Math.max(...ys) - Math.min(...ys) - 18);
          line(x, y, x + 3, y + 5 + (h % 5), STEEL[1]);
        }
      });
      // unit marking on the upper left panel: white 07 over a red bar
      plate(box(-76, -166, -58, -146), OLIVE, { l: 0, d: 0, ink: false });
      const W = "#c9cfc4";
      for (const [x, y, w, h] of [[-75, -165, 7, 2], [-75, -150, 7, 2], [-75, -165, 2, 17], [-70, -165, 2, 17], [-65, -165, 7, 2], [-60, -165, 2, 9], [-62, -157, 2, 9]])
        patch(box(x, y, x + w, y + h), W);
      plate(box(-76, -141, -58, -136), ["#c0463a", "#a03329", "#8a2a22", "#661d18", "#47130f"], { l: 0, d: 1, ink: false });
      // vents on the upper right panel
      for (let y = -164; y <= -136; y += 7) {
        plate(box(59, y, 77, y + 3), DARK, { l: 0, d: 1, ink: false });
        line(59, y + 4, 77, y + 4, STEEL[1]);
      }
      // braking thrusters on the shoulders, bells pointing down, still warm
      for (const s of [-1, 1]) {
        plate([[s * 84, -128], [s * 98, -128], [s * 106, -98], [s * 84, -98]], DARK, { l: 2, d: 3 });
        patch([[s * 87, -103], [s * 102, -103], [s * 103, -99], [s * 86, -99]], "#b8481c");
        plate([[s * 76, -184], [s * 92, -180], [s * 104, -168], [s * 104, -130], [s * 98, -124], [s * 80, -124]], STEEL, { l: 3, d: 4, cast: 3 });
        plate([[s * 84, -170], [s * 98, -164], [s * 98, -138], [s * 84, -138]], OLIVE, { l: 1, d: 3 });
        rivet(s * 88, -162, OLIVE);
        rivet(s * 94, -143, OLIVE);
        glow(s * 94, -100, 26, "255,96,30", 0.35);
      }

      // the hatch: a heavy frame round a dark, burning bay. Bulkhead ribs step back into the dark, so it reads as a long
      // hold with room for a squad (Blaze: marines ride in clamps, no seats; the clamps are not drawn)
      plate([[-50, -20], [-50, -124], [-38, -140], [38, -140], [50, -124], [50, -20]], STEEL, { l: 3, d: 4, cast: 3 });
      for (const y of [-120, -96, -72, -48, -28]) { rivet(-46, y); rivet(46, y); }
      for (const x of [-30, -15, 0, 15, 30]) rivet(x, -136);
      const bay = ([w, top, floor]) => [[-w, floor], [-w, top + w * 0.26], [-w * 0.76, top], [w * 0.76, top], [w, top + w * 0.26], [w, floor]];
      plate(bay([42, -131, -20]), ["#0d1213", "#0a0e0f", "#080b0c", "#060809", "#040506"], { l: 2, d: 3 });
      // each rib: its face catches a little firelight, the space behind it is darker
      for (const [w, top, floor, c] of [[35, -122, -25, "#1a1512"], [27, -111, -31, "#15110f"], [20, -102, -36, "#100d0c"]]) {
        patch(bay([w, top, floor]), c);
        patch(bay([w - 3, top + 3, floor]), "#060708");
      }
      patch([[-42, -20], [-17, -36], [17, -36], [42, -20]], "#0f0c0a"); // deck, running back
      for (const [w, y] of [[35, -25], [27, -31]]) line(-w, y, w, y, "#1d1612");

      // lamp and red-white edge marks over the hatch
      plate(box(-9, -151, 9, -143), DARK, { l: 1, d: 1, cast: 2 });
      patch(box(-6, -149, 6, -146), COLD);
      glow(0, -146, 40, "150,225,245", 0.55);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
        const x = s * (16 + k * 6);
        plate([[x, -150], [x + 4, -150], [x + 2, -144], [x - 2, -144]], k % 2 ? ["#c8ccc2", "#aeb3a9", "#8f948b", "#6c7069", "#4a4e48"] : ["#b8443a", "#9a332a", "#7f2821", "#5c1b17", "#3d110f"], { l: 0, d: 1, ink: false });
      }

      // heat shield: a thick black rim, cracked and dug into the ground
      const rim = sym([[98, -26], [112, -14], [108, 14]]);
      plate(rim, BURNT, { l: 3, d: 5, cast: 2 });
      for (let x = -96; x <= 96; x += 16) line(x, -25, x * 1.08, 10, BURNT[4]);
      for (const x of [-70, -22, 38, 82]) { line(x, -16, x + 5, -9, "#d8571c"); line(x + 5, -9, x + 3, -3, "#8a2f12"); } // cracks still glowing
      glow(-68, -10, 22, "255,90,25", 0.5);
      glow(84, -10, 22, "255,90,25", 0.5);
      // antenna, bent, with a beacon
      plate([[30, -222], [33, -222], [36, -244], [42, -254], [40, -255], [33, -245]], STEEL, { l: 0, d: 1 });
    });

    // the ramp, down to the ground in front of the hatch
    plate([[-44, -24], [42, -24], [56, 4], [-58, 4]], STEEL, { l: 2, d: 3, cast: 1 });
    for (const [y, w] of [[-18, 43], [-12, 46], [-5, 50]]) { line(-w, y, w - 2, y, STEEL[4]); line(-w, y + 1, w - 2, y + 1, STEEL[1]); }
    // soil heaped against the shield, and a few scraps of hull plate
    plate([[-138, 10], [-120, -8], [-104, -13], [-86, -8], [-66, 10]], SOIL, { l: 2, d: 3, cast: 1 });
    plate([[64, 10], [80, -7], [104, -14], [126, -8], [146, 10]], SOIL, { l: 2, d: 3, cast: 1 });
    at(152, 0, -0.5, () => plate([[-10, 4], [-8, -7], [9, -9], [13, 4]], OLIVE, { l: 1, d: 2 }));
    at(-140, 0, 0.7, () => plate([[-8, 5], [-9, -6], [7, -8], [9, 5]], STEEL, { l: 1, d: 2 }));

    art = P.finish();
    // night shade: laid only on the painted pixels
    const c = art.canvas.getContext("2d");
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = `rgba(6,16,24,${POD.shade})`;
    c.fillRect(0, 0, art.canvas.width, art.canvas.height);
    art.glows = art.glows.map(([x, y, r, rgb, a]) => [x, y, r, rgb.split(",").map(Number), a]);
    art.ox = P.OX;
    art.oy = P.OY;
  }

  function place(r, d) {
    if (!d.dropPod || !r.spawn) return null;
    const x = ev((r.spawn[0] + 0.5) * TILE + (d.dropPod.dx || 0)),
      mid = Math.floor(x / TILE);
    return { x, y: r.spawn[1] * TILE, burn: { x0: mid - POD.burn, x1: mid + POD.burn, y0: r.spawn[1] - 1, y1: r.spawn[1] + 1 } };
  }
  const onScreen = (o, cx, cy) => o.x > cx - 260 && o.x < cx + VW + 260 && o.y > cy - 20 && o.y - 420 < cy + VH;

  function drawBack(r, t, cx, cy) {
    const o = r.pod;
    if (!o || !onScreen(o, cx, cy)) return;
    if (!art) build();
    ctx.drawImage(art.canvas, o.x - art.ox, o.y - art.oy);
    const hum = 0.9 + 0.1 * Math.sin(t * 5) - (Math.sin(t * 17) > 0.96 ? 0.4 : 0); // power failing now and then
    for (const [x, y, rad, rgb, a] of art.glows) drawGlow(ctx, o.x + x, o.y + y, rad, rgb, a * hum);
    // the bay is on fire: light on the ribs (kept inside the opening), then the flames, the far ones dimmer
    const X = o.x + 4, Y = o.y, beat = 0.85 + 0.1 * Math.sin(t * 7) + 0.05 * Math.sin(t * 17);
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of [[-41, -20], [-41, -119], [-31, -130], [33, -130], [43, -119], [43, -20]]) ctx.lineTo(X + x, Y + y);
    ctx.clip();
    drawGlow(ctx, X, Y - 26, 72, [255, 96, 30], 0.75 * beat);
    for (const [x, y, w, h, a] of POD.inside) {
      ctx.globalAlpha = a;
      flame(X + x, Y - y, w, h, t * (0.8 + a * 0.2), x * 3 + y);
    }
    ctx.restore();
    drawGlow(ctx, X, Y - 20, 60, [255, 100, 34], 0.35 * beat); // spilling out over the ramp
    if (t % 1.6 < 0.14) drawGlow(ctx, o.x + 54, o.y - 252, 22, [200, 240, 255], 1); // the beacon blinks
    smoke(o.x + 6, o.y - 128, t, 7, 4); // out of the hatch
    smoke(o.x - 6, o.y - 252, t, 3, 4);
    smoke(o.x + 112, o.y - 34, t, 11, 3);
  }
  function drawFire(r, t, cx, cy) {
    const o = r.pod;
    if (!o || !onScreen(o, cx, cy)) return;
    for (const [dx, w, h] of POD.fires) {
      const x = ev(o.x + dx), i = Math.floor(x / TILE);
      if (tileAt(r, i, o.y / TILE) !== 1 || tileAt(r, i, o.y / TILE - 1) !== 0) continue; // only on open ground
      drawGlow(ctx, x + w / 2, o.y - h * 0.4, 20 + h, [255, 110, 40], 0.6 + 0.18 * Math.sin(t * 8 + dx));
      flame(x, o.y + 2, w, h, t, dx);
    }
  }
  return { place, warm: () => !art && (build(), true), drawBack, drawFire };
})();
