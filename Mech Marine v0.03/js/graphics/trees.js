/*
 * trees.js — the big jungle trees you can place in a level (the "T" tile). Decoration only. Remade Dec 20 2026.
 *
 * Five designs, modelled on real Amazon rainforest trees and pushed toward an alien night:
 *   0 Kapok (Ceiba)        huge plank buttress roots, a straight trunk, a wide flat umbrella crown on spreading limbs
 *   1 Brazil nut           a tall bare columnar trunk, no buttresses, a small rounded crown at the very top
 *   2 Strangler fig        a lattice of roots twisted round a hollow core, a broad dense crown, hanging aerial roots
 *   3 Walking palm         a cone of stilt roots, a slim ringed trunk, a crown of feather fronds
 *   4 Cecropia             a slim pale trunk with ring scars, candelabra branches ending in big umbrella-shaped leaves
 * Trees.variants() hands the designs out in turn so neighbouring trees differ.
 *
 * Bioluminescence (Blaze's rule: plants glow blue and green, pink is only for cave mushrooms): the light comes from
 * the wood itself. Glowing veins run up the bark, out along the branches and over the buttresses and roots, and a soft
 * light spreads from them over the bark around them. Each tree is painted once into two images: the tree, and its
 * light (added on top with a slow breathing pulse).
 *
 * The art is 1 art pixel = 2 world pixels (the marine's pixel size). A tree is about 3.5 to 4.5 times his height.
 */
const Trees = (() => {
  const AW = 150,
    AH = 160,
    AX = 75,
    AY = 158; // art canvas; the point where the trunk meets the ground
  const C = {
    k: [8, 12, 11], // outline
    bark: [
      [28, 24, 26],
      [46, 40, 40],
      [66, 58, 54],
      [90, 80, 72],
    ], // shadow .. moonlit
    pale: [
      [44, 46, 48],
      [70, 74, 74],
      [100, 104, 100],
      [132, 136, 128],
    ], // cecropia's pale bark
    leaf: [
      [10, 28, 26],
      [16, 44, 38],
      [26, 64, 52],
      [42, 92, 70],
      [70, 128, 98],
    ],
    glow: {
      blue: { core: [190, 235, 255], light: [70, 150, 255] },
      green: { core: [200, 255, 220], light: [70, 240, 150] },
    },
  };
  const LIGHT = { blue: "blue", green: "green" };
  const DESIGNS = [
    { name: "kapok", glow: "blue" },
    { name: "brazilnut", glow: "green" },
    { name: "fig", glow: "green" },
    { name: "palm", glow: "blue" },
    { name: "cecropia", glow: "green" },
  ];

  function build(v) {
    const D = DESIGNS[v],
      B = PixBuf(AW, AH),
      R = seeded(v * 7919 + 13),
      veins = []; // points the light comes from: [x, y, strength]
    const G = C.glow[D.glow];
    const px = (x, y, c) => B.blk(Math.round(x), Math.round(y), c, 1);
    const rect = (x, y, w, h, c) => B.rect(Math.round(x), Math.round(y), w, h, c);
    const disc = (cx, cy, r, c) => {
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, c);
    };
    // a point of a glowing vein: bright now and then, mostly the light colour, with short dark gaps along it
    const vein = (x, y, s = 1) => {
      const h = hsh(Math.round(x) * 7919 + Math.round(y) * 104729 + v);
      if (Math.sin(y * 0.11 + x * 0.07 + v) < -0.7) return; // a gap: the vein dives under the bark
      px(x, y, h % 5 === 0 ? G.core : G.light);
      veins.push([x, y, s]);
    };
    // a tapered limb from (x0,y0) to (x1,y1), lit on the right (the moon), with bark furrows; P = palette.
    // glowLine: 0 = none, otherwise how many glowing veins run along it
    const limb = (x0, y0, x1, y1, w0, w1, bend = 0, P = C.bark, glowLine = 1) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      const ph = R() * 6;
      for (let i = 0; i <= n; i++) {
        const k = i / n,
          x = x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * bend,
          y = y0 + (y1 - y0) * k,
          w = Math.max(1, w0 + (w1 - w0) * k);
        const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
        if (steep) {
          const l = Math.round(x - w / 2),
            ww = Math.round(w);
          rect(l, y, ww, 1, P[1]);
          px(l, y, P[0]);
          if (ww > 2) px(l + ww - 1, y, P[3]);
          if (ww > 4) px(l + ww - 2, y, P[2]);
          if (ww > 5 && hsh(Math.round(y) * 31 + v) % 4 === 0) px(l + 1 + (hsh(Math.round(y)) % (ww - 2)), y, P[0]); // furrows
          for (let g = 0; g < glowLine && ww > 1; g++) {
            const gx = l + ww * (0.3 + 0.4 * (g / Math.max(1, glowLine - 1 || 1))) + Math.sin(y * 0.18 + ph + g * 2) * Math.max(1, ww * 0.18);
            vein(gx, y, 1);
          }
        } else {
          const t = Math.round(y - w / 2),
            hh = Math.round(w);
          rect(x, t, 1, hh, P[1]);
          px(x, t, P[3]);
          if (hh > 2) px(x, t + hh - 1, P[0]);
          if (glowLine && hh > 2) vein(x, t + hh * 0.5 + Math.sin(x * 0.3 + ph) * 0.8, 1);
        }
      }
    };
    // a leaf clump: dark base, lit toward the top right, ragged rim
    const clump = (cx, cy, r) => {
      for (let i = 0; i < 12; i++) {
        const an = R() * 6.283;
        disc(cx + Math.cos(an) * r * 0.95, cy + Math.sin(an) * r * 0.75, 2 + ((R() * 2) | 0), C.leaf[0]);
      }
      disc(cx, cy, r, C.leaf[0]);
      disc(cx + 1, cy - 1, r - 2, C.leaf[1]);
      for (let i = 0; i < 5; i++) {
        const an = -0.5 - i * 0.55,
          sx = cx + Math.cos(an) * r * 0.65,
          sy = cy + Math.sin(an) * r * 0.55,
          sr = Math.max(2, (r * 0.4) | 0);
        disc(sx, sy, sr, C.leaf[1]);
        disc(sx + 1, sy - 1, sr - 1, C.leaf[2]);
        px(sx + sr * 0.4, sy - sr * 0.5, C.leaf[3]);
      }
      disc(cx + r * 0.25, cy - r * 0.3, Math.max(2, (r * 0.55) | 0), C.leaf[2]);
      for (let i = 0; i < r * 1.5; i++) {
        const an = R() * 6.283,
          d = R() * r * 0.7;
        px(cx + r * 0.25 + Math.cos(an) * d, cy - r * 0.35 + Math.sin(an) * d * 0.7, R() < 0.35 ? C.leaf[4] : C.leaf[3]);
      }
    };
    const hangRoot = (x, y, len, P = C.bark) => {
      for (let i = 0; i < len; i++) {
        px(x + Math.round(Math.sin(i * 0.15 + x) * 1.2), y + i, i % 7 === 3 ? P[2] : P[0]);
        if (i % 9 === 4) veins.push([x, y + i, 0.4]);
      }
    };

    if (D.name === "kapok") {
      // plank buttresses: thin blades of wood flaring out from the trunk, each with a glowing top edge
      for (const [s, len, hgt] of [
        [-1, 34, 30],
        [1, 30, 26],
        [-1, 18, 18],
        [1, 16, 20],
      ])
        for (let i = 0; i <= len; i++) {
          const k = i / len,
            h = Math.round(hgt * (1 - k) ** 1.6),
            x = AX + s * (5 + i);
          rect(x, AY - h, 1, h + 1, h > 3 ? C.bark[1] : C.bark[0]);
          px(x, AY - h, s > 0 ? C.bark[3] : C.bark[2]);
          if (h > 2) vein(x, AY - h + 1, 0.8);
        }
      limb(AX, AY, AX + 2, 46, 14, 10, 2, C.bark, 2); // the trunk
      for (let y = 60; y < AY - 20; y += 9) for (const dx of [-3, 2]) px(AX + dx + (hsh(y) % 3), y, C.bark[0]); // thorny bumps
      // spreading horizontal limbs under an umbrella crown
      limb(AX + 1, 52, AX - 40, 38, 6, 2, -4);
      limb(AX + 2, 50, AX + 42, 36, 6, 2, 4);
      limb(AX, 48, AX - 16, 30, 4, 2, -2);
      limb(AX + 2, 47, AX + 18, 28, 4, 2, 2);
      for (const [x, y, r] of [
        [-44, 34, 9],
        [-30, 28, 11],
        [-14, 24, 12],
        [2, 22, 12],
        [18, 24, 12],
        [32, 28, 11],
        [46, 33, 9],
        [-22, 34, 8],
        [24, 34, 8],
      ])
        clump(AX + x, y, r);
      hangRoot(AX - 36, 40, 26);
      hangRoot(AX + 30, 38, 34);
    } else if (D.name === "brazilnut") {
      limb(AX, AY, AX - 1, 36, 11, 8, -1, C.bark, 2); // tall bare column
      rect(AX - 8, AY - 2, 16, 3, C.bark[1]);
      rect(AX - 9, AY, 18, 1, C.bark[0]); // shallow surface roots, no buttresses
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) px(AX + s * (8 + i), AY - (i < 6 ? 1 : 0), C.bark[i % 3 ? 1 : 0]);
      limb(AX - 1, 40, AX - 22, 22, 5, 2, -3);
      limb(AX, 38, AX + 24, 20, 5, 2, 3);
      limb(AX, 36, AX + 2, 14, 4, 2, 0);
      for (const [x, y, r] of [
        [-24, 20, 10],
        [-10, 14, 12],
        [6, 12, 12],
        [22, 18, 10],
        [-2, 24, 9],
      ])
        clump(AX + x, y, r);
      // round nut pods hanging under the crown
      for (const [x, y] of [
        [-14, 28],
        [10, 26],
        [18, 30],
      ]) {
        disc(AX + x, y, 2, C.bark[1]);
        px(AX + x + 1, y - 1, C.bark[3]);
      }
    } else if (D.name === "fig") {
      // a lattice of roots twisting round a hollow core: dark gaps between them
      rect(AX - 9, 60, 18, AY - 60, C.k);
      for (let r = 0; r < 7; r++) {
        const sx = AX - 12 + r * 4,
          ph = r * 1.7;
        let px0 = sx;
        for (let y = AY; y > 56; y--) {
          const k = (AY - y) / (AY - 56),
            x = sx + Math.sin(y * 0.09 + ph) * (6 - k * 3) + (r - 3) * k * -1.2,
            w = 2 + (y > AY - 14 ? Math.round((AY - y < 14 ? (14 - (AY - y)) / 4 : 0)) : 0);
          rect(x, y, w + 1, 1, C.bark[1]);
          px(x + w, y, C.bark[3]);
          if (r % 2 === 0) vein(x + 1, y, 0.7);
          px0 = x;
        }
      }
      // root flare
      for (const s of [-1, 1]) for (let i = 0; i < 16; i++) rect(AX + s * (10 + i) - (s < 0 ? 1 : 0), AY - Math.round((16 - i) / 3), 1, Math.round((16 - i) / 3) + 1, C.bark[1]);
      limb(AX - 2, 62, AX - 34, 40, 6, 3, -4);
      limb(AX + 2, 60, AX + 34, 38, 6, 3, 4);
      limb(AX, 58, AX + 4, 34, 5, 3, 1);
      for (const [x, y, r] of [
        [-40, 38, 11],
        [-26, 30, 13],
        [-10, 26, 14],
        [8, 24, 14],
        [24, 28, 13],
        [40, 36, 11],
        [-30, 44, 9],
        [30, 44, 9],
        [0, 36, 12],
      ])
        clump(AX + x, y, r);
      for (const [x, y, l] of [
        [-36, 46, 44],
        [-22, 44, 60],
        [-8, 46, 30],
        [16, 44, 52],
        [34, 44, 40],
      ])
        hangRoot(AX + x, y, l); // aerial roots
    } else if (D.name === "palm") {
      // walking palm: a cone of stilt roots, the trunk starting well above the ground
      const base = AY - 26;
      for (const dx of [-16, -10, -4, 3, 9, 15]) {
        limb(AX + dx, AY, AX + Math.sign(dx) * 2, base, 2.5, 3, dx * 0.1, C.bark, 1);
        for (let y = AY - 4; y > base; y -= 7) px(AX + dx * ((y - base) / (AY - base)) + Math.sign(dx) * 2 * (1 - (y - base) / (AY - base)), y, C.bark[0]); // spiky bumps
      }
      const top = 22;
      for (let y = base; y >= top; y--) {
        const k = (base - y) / (base - top),
          x = AX + 6 * k * k,
          w = Math.round(7 - 2 * k),
          l = Math.round(x - w / 2);
        rect(l, y, w, 1, C.pale[1]);
        px(l, y, C.pale[0]);
        px(l + w - 1, y, C.pale[3]);
        if (y % 6 && y % 2) vein(l + w / 2 + Math.sin(y * 0.2) * 1.2, y, 0.6);
        if (y % 6 === 0) {
          rect(l, y, w, 1, C.pale[0]); // ring scars glow faintly
          veins.push([l + w / 2, y, 0.5]);
          px(l + w / 2, y, G.core);
        }
      }
      const cx = AX + 6,
        cy = top;
      // feather fronds: a curved spine with leaflets drooping from both sides
      for (const [an, L, dr] of [
        [2.9, 36, 0.55],
        [2.35, 34, 0.7],
        [1.85, 26, 0.45],
        [1.3, 28, 0.5],
        [0.75, 34, 0.7],
        [0.2, 38, 0.6],
        [3.5, 24, 0.95],
        [-0.35, 26, 0.95],
      ])
        for (let s = 0; s <= L; s++) {
          const k = s / L,
            x = cx + Math.cos(an) * s,
            y = cy - Math.sin(an) * s + dr * k * k * L;
          rect(x, y, 2, 2, k < 0.5 ? C.leaf[3] : C.leaf[2]);
          if (s % 2 === 0 && s > 2) {
            const ll = Math.round((1 - Math.abs(k - 0.45)) * 7);
            for (let j = 1; j <= ll; j++) {
              px(x + j * 0.4, y + j + 1, j < 3 ? C.leaf[2] : C.leaf[1]);
              px(x - j * 0.4, y + j + 1, C.leaf[0]);
            }
          }
        }
      disc(cx, cy + 2, 4, C.leaf[0]);
      for (const [x, y] of [
        [-3, 6],
        [1, 7],
        [4, 5],
      ]) {
        disc(cx + x, cy + y, 1, G.light); // glowing fruit
        veins.push([cx + x, cy + y, 0.8]);
      }
    } else {
      // cecropia: slim pale trunk with ring scars, candelabra branches, umbrella leaves
      limb(AX, AY, AX + 3, 64, 7, 5, 1, C.pale, 1);
      for (let y = 66; y < AY; y += 8) rect(AX - 3 + Math.round((y - 64) / 40), y, 7, 1, C.pale[0]); // ring scars
      rect(AX - 5, AY - 1, 11, 2, C.pale[1]);
      const tips = [];
      for (const [dx, top] of [
        [-26, 30],
        [-9, 22],
        [10, 18],
        [28, 28],
      ]) {
        // each branch leaves the trunk, swings out, then turns straight up (candelabra)
        limb(AX + 2, 70, AX + dx, 56, 4, 3, 0, C.pale, 1);
        limb(AX + dx, 56, AX + dx, top + 6, 3, 2, 0, C.pale, 1);
        tips.push([AX + dx, top]);
      }
      // big palmate leaves: lobes radiating and drooping like an umbrella
      for (const [tx, ty] of tips) {
        for (let lobe = 0; lobe < 9; lobe++) {
          const a = Math.PI * (0.02 + (lobe / 8) * 0.96),
            len = 18 + R() * 7;
          for (let s = 0; s < len; s++) {
            const k = s / len,
              x = tx + Math.cos(a) * s * (lobe % 2 ? 1 : 0.9),
              y = ty - Math.sin(a) * s * 0.45 + k * k * 12,
              w = Math.max(2, Math.round(Math.sin(k * Math.PI) * 4)); // each lobe widens then narrows
            rect(x - w / 2, y, w, 2, k > 0.8 ? C.leaf[1] : a > 1.1 && a < 2.1 ? C.leaf[3] : C.leaf[2]);
            if (k < 0.7 && s % 3 === 0) px(x, y, C.leaf[4]); // the lobe's midrib
          }
        }
        disc(tx, ty, 2, C.leaf[0]);
        // the long fruiting spikes hanging below
        for (const d of [-3, 0, 3]) for (let i = 0; i < 7; i++) px(tx + d, ty + 3 + i, C.leaf[1]);
      }
    }

    // a 1-pixel dark outline round the whole tree
    const src = B.canvas(),
      s = document.createElement("canvas");
    s.width = AW;
    s.height = AH;
    const sc = s.getContext("2d");
    sc.drawImage(src, 0, 0);
    sc.globalCompositeOperation = "source-in";
    sc.fillStyle = `rgb(${C.k.join(",")})`;
    sc.fillRect(0, 0, AW, AH);
    const o = document.createElement("canvas");
    o.width = AW;
    o.height = AH;
    const oc = o.getContext("2d");
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      oc.drawImage(s, dx, dy);
    oc.drawImage(src, 0, 0);

    // the light: every vein point spreads a soft glow; summed, then cut into 4 stepped levels (pixel style)
    const acc = new Float32Array(AW * AH),
      RAD = 7;
    for (const [vx, vy, st] of veins) {
      const cx = Math.round(vx),
        cy = Math.round(vy);
      for (let y = -RAD; y <= RAD; y++)
        for (let x = -RAD; x <= RAD; x++) {
          const d = Math.hypot(x, y) / RAD;
          if (d >= 1) continue;
          const i = (cy + y) * AW + cx + x;
          if (cx + x < 0 || cx + x >= AW || cy + y < 0 || cy + y >= AH) continue;
          acc[i] += (1 - d) ** 2 * 0.09 * st;
        }
    }
    const L = PixBuf(AW, AH),
      lc = G.light;
    for (let i = 0; i < AW * AH; i++) {
      const a = Math.min(1, acc[i]);
      if (a < 0.08) continue;
      const step = a > 0.7 ? 0.55 : a > 0.4 ? 0.38 : a > 0.2 ? 0.22 : 0.1;
      L.px(i % AW, (i / AW) | 0, [lc[0], lc[1], lc[2], Math.round(step * 255)]);
    }
    return { tree: o, light: L.canvas() };
  }
  const cache = [];
  return {
    N: DESIGNS.length,
    // (wx,wy) = world point where the trunk meets the ground; 1 art pixel = 2 world units. t = time (for the glow).
    // paint design v now if it isn't yet (room-cache.js, while the screen is black). False if it was ready.
    warm(v) {
      if (cache[v]) return false;
      cache[v] = build(v);
      return true;
    },
    draw(c, wx, wy, v, t = 0) {
      const art = cache[v] || (cache[v] = build(v)),
        x = Math.round((wx - AX * 2) / 2) * 2,
        y = Math.round((wy - AY * 2) / 2) * 2;
      c.save();
      c.imageSmoothingEnabled = false;
      c.drawImage(art.tree, x, y, AW * 2, AH * 2);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = 0.75 + 0.25 * Math.sin(t * 1.3 + wx * 0.01); // the light breathes slowly
      c.drawImage(art.light, x, y, AW * 2, AH * 2);
      c.restore();
    },
    // how far a tree reaches from its root, for culling (world pixels)
    reach: { up: AY * 2, side: AX * 2 },
    // variant for each tree: the designs take turns in reading order (top-to-bottom, left-to-right)
    variants(list) {
      return list
        .slice()
        .sort((p, q) => p[1] - q[1] || p[0] - q[0])
        .map((p, i) => ({ x: p[0], y: p[1], v: i % DESIGNS.length }));
    },
  };
})();
