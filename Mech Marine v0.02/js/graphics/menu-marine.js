/*
 * menu-marine.js — the ghost of the Mech Marine on the title menu, facing us and watching over the planet.
 *
 * He wears the same suit as the one you play (marine-sprite.js), seen from the front. The shoulder pads are big
 * shells that cover the OUTSIDE of his arms, so from here we see them edge-on: a thick front rim, then the plate
 * curving away from us. The red patches are on the outer faces, so only a narrow slice of each one shows.
 *
 * build() lists the plates, back to front. Only the half on the right of the screen is written down; it is mirrored.
 * The numbers are screen pixels with (0,0) between his eyes, but it is all painted in chunky 2x2 art pixels
 * (see pixel-art.js). He is painted once; each frame copies the picture and draws the moving eye and lamps.
 *
 * Where to change things:
 *   how see-through he is .. GHOST        place ............ MARINE_AT
 *   where he melts away .... fade()       armour shapes .... build()        the eye ... drawEye()
 */

const MenuMarine = (() => {
  const GHOST = 0.25, // 0 = invisible, 1 = solid
    MARINE_AT = { x: VW / 2, y: 198 };
  const small = (pts, s = 1) => pts.map(([x, y]) => [(x * s) / PX, y / PX]); // screen pixels -> art pixels, s = -1 mirrors
  const VISOR = [[0, 13], [16, 8], [64, -13], [84, -15], [82, 8], [66, 22], [26, 33], [0, 38]];

  function build() {
    const a = new PixelArt(280, 210, 140, 70);
    // a plate on each side
    const pair = (pts, tone, paint, facets = []) => {
      for (const s of [1, -1]) a.plate(small(pts, s), tone, paint, facets.map(([f, d]) => [small(f, s), d]));
    };
    // one plate across the middle; pts is its right-hand half, top to bottom
    const whole = (pts, tone, paint, facets = []) =>
      a.plate(
        [...small(pts), ...small(pts, -1).reverse()],
        tone,
        paint,
        facets.flatMap(([f, d]) => [1, -1].map((s) => [small(f, s), d]))
      );
    const seam = (pts, d, paint) => {
      for (const s of [1, -1]) a.seam(small(pts, s), d, paint);
    };

    pair([[70, 20], [116, 20], [120, 110], [70, 110]], 1, "black"); // darkness behind his neck
    // jetpack horns behind his shoulders
    pair([[90, 96], [98, 20], [112, -14], [140, -56], [134, -6], [146, 34], [150, 100]], 2, "green", [
      [[[112, -14], [140, -56], [134, -6], [126, 40], [108, 60]], 1],
    ]);
    pair([[88, 110], [100, 44], [124, 34], [140, 60], [138, 120]], 1.5, "black");
    // arms hanging inside the shoulder pads
    pair([[158, 180], [226, 180], [232, 300], [170, 300]], 1.6, "black");
    pair([[164, 214], [224, 214], [234, 262], [226, 320], [172, 320]], 2.4, "green", [[[[202, 214], [224, 214], [234, 262], [226, 320], [206, 320]], -1]]);
    // chest
    whole([[0, 118], [70, 112], [132, 106], [152, 140], [148, 220], [116, 280], [0, 310]], 2.4, "green", [
      [[[96, 110], [132, 106], [152, 140], [148, 220], [116, 280], [104, 200]], -1],
    ]);
    whole([[0, 130], [40, 128], [92, 140], [102, 168], [72, 214], [0, 246]], 3, "green", [
      [[[0, 190], [102, 168], [72, 214], [0, 246]], -1],
    ]); // breastplate coming to a point
    whole([[0, 158], [18, 154], [24, 180], [14, 214], [0, 222]], 2.4, "grey");
    // neck and raised collar guards
    whole([[0, 70], [60, 50], [92, 64], [104, 100], [70, 122], [0, 126]], 1.5, "black");
    pair([[60, 124], [74, 98], [104, 62], [126, 66], [134, 112], [108, 132]], 2.8, "green", [[[[104, 62], [126, 66], [134, 112], [114, 108]], 1]]);

    // shoulder pads, edge-on. Inner edge by the neck, dome on top, bulging outward, flat along the bottom.
    pair([[144, 196], [140, 124], [148, 80], [164, 54], [188, 44], [212, 52], [230, 78], [240, 118], [242, 196]], 2.8, "green", [
      [[[176, 46], [188, 44], [212, 52], [222, 66], [190, 64], [170, 74]], 1], // crown of the dome
      [[[212, 52], [230, 78], [240, 118], [242, 196], [222, 196], [220, 122], [210, 84], [200, 62]], -1.2], // curving away from us
    ]);
    pair([[138, 196], [134, 122], [143, 76], [160, 48], [184, 38], [186, 48], [170, 58], [156, 84], [150, 124], [154, 196]], 3.6, "green"); // thick front rim
    pair([[134, 188], [248, 188], [250, 206], [136, 206]], 3.4, "green", [[[[222, 188], [248, 188], [250, 206], [224, 206]], -1.2]]); // rim along the bottom
    pair([[180, 186], [198, 186], [198, 204], [180, 204]], 3.6, "grey"); // raised lug
    // the unit patch on the outer face: a narrow slice wrapping round the side, chevron squeezed with it
    pair([[232, 102], [242, 100], [250, 108], [252, 150], [244, 160], [234, 152]], 3.2, "red", [[[[244, 100], [250, 108], [252, 150], [246, 160]], -1]]);
    for (const d of [0, 2, 4]) seam([[236, 136 + d], [242, 120 + d], [248, 136 + d]], 6, "grey");

    // helmet: lamp housings, shell, breather jaw, cheeks
    pair([[76, -26], [98, -34], [112, -14], [112, 22], [98, 42], [74, 40]], 2.6, "grey", [[[[98, -34], [112, -14], [112, 22], [98, 42]], -1]]);
    whole([[0, -92], [28, -90], [56, -76], [78, -50], [88, -16], [88, 12], [74, 36], [0, 40]], 2.8, "green", [
      [[[0, -92], [28, -90], [56, -76], [44, -46], [0, -38]], 1],
      [[[56, -76], [78, -50], [88, -16], [88, 12], [62, -20], [44, -46]], -0.9],
    ]);
    whole([[0, 34], [30, 30], [60, 22], [58, 62], [38, 88], [0, 96]], 1.6, "black");
    pair([[86, 0], [90, 26], [78, 58], [52, 84], [38, 88], [34, 58], [58, 34], [72, 18]], 2.8, "green", [
      [[[86, 0], [90, 26], [78, 58], [52, 84], [56, 52]], -1],
      [[[58, 34], [72, 18], [62, 44], [40, 72], [34, 58]], 1],
    ]);
    whole([[0, 42], [15, 40], [24, 58], [18, 88], [0, 93]], 2.6, "grey", [[[[0, 42], [15, 40], [24, 58], [0, 62]], 1]]);
    for (const y of [68, 76, 84]) seam([[0, y], [17, y]], 0, "black");
    // visor, brow and crest
    whole(VISOR, 2, "glass");
    whole([[0, -20], [18, -28], [60, -44], [92, -44], [102, -22], [84, -10], [62, -9], [18, 12], [0, 18]], 3.6, "green", [
      [[[0, 0], [18, -8], [62, -27], [102, -22], [84, -10], [62, -9], [18, 12], [0, 18]], -1.4],
    ]);
    whole([[0, -116], [8, -108], [12, -60], [13, -24], [6, -2], [0, 4]], 3.4, "green", [[[[6, -112], [8, -108], [12, -60], [13, -24], [6, -2], [5, -60]], -1]]);
    const disc = (r) => Array.from({ length: 12 }, (_, i) => [99 + Math.cos(i / 1.91) * r, 4 + Math.sin(i / 1.91) * r]);
    pair(disc(10), 1.4, "black");
    pair(disc(6), 3, "red");

    // he breaks up into dots toward the planet
    const fade = (x, y) => clamp((296 - y * PX) / 130, 0, 1);
    return a.bake({
      lines: true,
      ink: [8, 22, 20, 120], // thin lines: let the stars through
      rim: [130, 220, 190, 200], // pale outline, like light caught in mist
      bounce: [110, 200, 230],
      mist: [120, 205, 180, 0.2],
      fade,
    });
  }
  let body = null;

  // ===== The eye =====
  let eyeX = 0;
  const inside = []; // the visor, row by row in art pixels: [y, half its width, where the brow notch ends]
  for (let y = -8; y < 20; y++) {
    let from = 1e9,
      to = -1;
    for (let x = 0; x < 44; x++) {
      let hit = false;
      for (let i = 0, j = VISOR.length - 1; i < VISOR.length; j = i++) {
        const [ax, ay] = VISOR[i],
          [bx, by] = VISOR[j],
          Y = (y + 0.5) * PX,
          XX = (x + 0.5) * PX;
        if (ay > Y !== by > Y && XX < ax + ((Y - ay) / (by - ay)) * (bx - ax)) hit = !hit;
      }
      if (hit) {
        from = Math.min(from, x);
        to = Math.max(to, x);
      }
    }
    if (to >= 0) inside.push([y, from, to]);
  }
  function drawEye(t, X, Y) {
    const want = Space.look ? clamp((Space.look.x - X) / 6, -52, 52) : Math.sin(t * 0.45) * 44;
    eyeX += (want - eyeX) * Math.min(1, Space.dt * 2.2);
    const ex = Math.round(eyeX / PX),
      ey = Math.round((27 - Math.abs(eyeX) * 0.34) / PX),
      beat = 0.88 + 0.12 * Math.sin(t * 2);
    // the slit smoulders in steps, brightest around the eye
    for (const [y, from, to] of inside)
      for (let x = -to - 1; x <= to; x++) {
        const ax = x < 0 ? -x - 1 : x;
        if (ax < from || (y + 0.5) * PX < 18 - ax * PX * 0.46) continue; // hidden by the brow
        const d = Math.hypot(x - ex, (y - ey) * 1.5),
          k = Math.floor(clamp(1 - d / 34, 0, 1) ** 1.4 * 4 + dither(x & 63, y & 63)) / 4;
        ctx.fillStyle = `rgba(${150 + 90 * k},${14 + 34 * k},${10 + 16 * k},${(0.22 + 0.5 * k) * beat})`;
        ctx.fillRect(X + x * PX, Y + y * PX, PX, PX);
      }
    // ring, iris, white core
    for (let y = -7; y <= 7; y++)
      for (let x = -7; x <= 7; x++) {
        const r = Math.hypot(x, y),
          c = r < 2.3 ? "#ffffff" : r < 3.5 ? "#ffd9b0" : r < 4.6 ? "#ff7a48" : r < 5.8 ? "#5c0c08" : r < 7 ? "#e8402a" : null,
          row = inside.find((q) => q[0] === ey + y);
        if (!c || !row || Math.abs(ex + x + 0.5) > row[2] + 1) continue;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = c;
        ctx.fillRect(X + (ex + x) * PX, Y + (ey + y) * PX, PX, PX);
      }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighter";
    pixelGlow(X + ex * PX, Y + ey * PX, 78, "255,46,26", 0.34 * beat, 0.7);
    ctx.globalCompositeOperation = "source-over";
  }

  function draw(t) {
    if (!body) body = build();
    const X = MARINE_AT.x,
      Y = MARINE_AT.y + snap(Math.sin(t * 0.6) * 2.4); // slow, heavy breathing
    ctx.globalAlpha = GHOST + 0.035 * Math.sin(t * 0.8); // he comes and goes a little, like mist
    // his head is steady, but below the chin he wavers like smoke: thin slices slide a pixel or two sideways
    ctx.imageSmoothingEnabled = false;
    const top = -body.oy,
      neck = 52;
    const slice = (from, rows, dx) =>
      ctx.drawImage(body, 0, from - top, body.width, rows, X - body.ox * PX + dx, Y + from * PX, body.width * PX, rows * PX);
    slice(top, neck - top, 0);
    for (let y = neck; y < body.height + top; y += 4)
      slice(y, Math.min(4, body.height + top - y), snap(Math.sin(y * 0.09 - t * 0.9) * Math.min(3, (y - neck) / 22)));
    ctx.imageSmoothingEnabled = true;
    // lamps: a light running down the crest, and a slow blink on each side of the helmet
    const run = Math.floor((t * 5) % 16);
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = i === run ? 0.8 : 0.3;
      ctx.fillStyle = i === run ? "#ffb59c" : "#ff2d1f";
      ctx.fillRect(X - 2, Y - 92 + i * 10, 4, 4);
    }
    const on = t % 2.4 < 1.2;
    for (const s of [-100, 98]) {
      ctx.globalAlpha = on ? 0.75 : 0.25;
      ctx.fillStyle = "#ff5a44";
      ctx.fillRect(X + s, Y + 2, 4, 4);
    }
    ctx.globalAlpha = 1;
    drawEye(t, X, Y);
  }
  return { draw };
})();
