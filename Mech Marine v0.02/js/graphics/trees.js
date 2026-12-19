/*
 * trees.js — the big jungle trees you can place in a level (the "T" tile). Decoration only.
 * There are three designs; Trees.variants() hands them out in turn so neighbouring trees differ.
 * Each design is drawn once into a small image and then reused.
 */

const Trees = (() => {
  const C = {
    k: "#0b120d",
    t0: "#26180d",
    t1: "#3e2915",
    t2: "#5e4024",
    t3: "#82603a",
    L0: "#14361c",
    L1: "#21572a",
    L2: "#35803a",
    L3: "#56ad48",
    L4: "#8fd863",
    v: "#1f5a26",
    f: "#ffb04a",
    g: "#7cf0b0",
  };
  const AW = 104,
    AH = 104,
    AX = 52,
    AY = 102; // art canvas; trunk base point
  function build(v) {
    const cv = document.createElement("canvas");
    cv.width = AW;
    cv.height = AH;
    const a = cv.getContext("2d");
    let seed = v * 7919 + 13;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const px = (x, y, c) => {
      a.fillStyle = C[c];
      a.fillRect(Math.round(x), Math.round(y), 1, 1);
    };
    const rect = (x, y, w, h, c) => {
      a.fillStyle = C[c];
      a.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const disc = (cx, cy, r, c) => {
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, c);
    };
    // trunk segment from (x0,y0) to (x1,y1), width tapering w0 -> w1, lit on the left
    const trunk = (x0, y0, x1, y1, w0, w1, bend = 0) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= n; i++) {
        const k = i / n,
          x = x0 + (x1 - x0) * k + Math.sin(k * Math.PI) * bend,
          y = y0 + (y1 - y0) * k,
          w = Math.max(1, Math.round(w0 + (w1 - w0) * k)),
          l = Math.round(x - w / 2);
        rect(l, y, w, 1, "t1");
        px(l, y, "t3");
        if (w > 2) px(l + 1, y, "t2");
        px(l + w - 1, y, "t0");
        if (w > 3 && Math.round(y) % 7 === 0) rect(l + 1, y, w - 2, 1, "t0");
      }
    }; // bark rings
    // leafy clump: dark base, lit layers toward the top-left, ragged edge, highlight specks
    const clump = (cx, cy, r) => {
      for (let i = 0; i < 10; i++) {
        const an = rnd() * 6.283;
        disc(cx + Math.cos(an) * r * 0.95, cy + Math.sin(an) * r * 0.8, 2 + ((rnd() * 2) | 0), "L0");
      }
      disc(cx, cy, r, "L0");
      disc(cx - 1, cy - 1, r - 2, "L1");
      for (let i = 0; i < 5; i++) {
        const an = -2.6 + i * 0.55,
          sx = cx + Math.cos(an) * r * 0.7,
          sy = cy + Math.sin(an) * r * 0.6,
          sr = Math.max(2, (r * 0.4) | 0); // leafy lumps on the rim
        disc(sx, sy, sr, "L1");
        disc(sx - 1, sy - 1, sr - 1, "L2");
        px(sx - sr * 0.4, sy - sr * 0.5, "L3");
      }
      disc(cx - r * 0.25, cy - r * 0.3, Math.max(2, (r * 0.6) | 0), "L2");
      disc(cx - r * 0.35, cy - r * 0.45, Math.max(1, (r * 0.3) | 0), "L3");
      for (let i = 0; i < r; i++) {
        const an = rnd() * 6.283,
          d = rnd() * r * 0.7;
        px(cx - r * 0.3 + Math.cos(an) * d, cy - r * 0.4 + Math.sin(an) * d * 0.7, rnd() < 0.4 ? "L4" : "L3");
      }
    };
    const vine = (x, y, len) => {
      for (let i = 0; i < len; i++) {
        px(x + Math.round(Math.sin(i * 0.4) * 0.6), y + i, "v");
        if (i % 4 === 2) px(x + 1, y + i, "L2");
      }
    };
    // palm frond: curved spine with leaflets on both sides
    const frond = (cx, cy, an, L, droop) => {
      let px0 = cx,
        py0 = cy;
      for (let s = 0; s <= L; s++) {
        const k = s / L,
          x = cx + Math.cos(an) * s,
          y = cy - Math.sin(an) * s + droop * k * k * L;
        rect(x, y, 3, 2, k < 0.5 ? "L3" : "L2");
        if (s % 2 === 0 && s > 2) {
          const ll = Math.round((1 - Math.abs(k - 0.45)) * 8);
          for (let j = 1; j <= ll; j++) {
            rect(x + j * 0.5, y + j, 2, 1, j < 3 ? "L2" : "L1");
            rect(x - j * 0.5 - 1, y + j, 2, 1, "L0");
          }
        }
        px0 = x;
        py0 = y;
      }
    };

    if (v === 0) {
      // tall leaning palm with a fan of fronds
      const tx = AX - 4,
        top = 20;
      for (let y = AY - 1; y >= top; y--) {
        const k = (AY - y) / (AY - top),
          x = tx + 10 * k * k,
          w = Math.round(7 - 3 * k),
          l = Math.round(x - w / 2);
        rect(l, y, w, 1, "t1");
        px(l, y, "t3");
        px(l + 1, y, "t2");
        px(l + w - 1, y, "t0");
        if (y % 5 === 0) rect(l, y, w, 1, "t0");
        if (y % 5 === 1) px(l + 1, y, "t3");
      }
      rect(tx - 6, AY - 3, 13, 3, "t1");
      rect(tx - 7, AY - 1, 15, 1, "t0"); // root flare
      const cx = tx + 10,
        cy = top;
      for (const [an, L, dr] of [
        [2.9, 32, 0.5],
        [2.4, 30, 0.65],
        [1.9, 22, 0.4],
        [1.3, 24, 0.45],
        [0.7, 30, 0.65],
        [0.2, 34, 0.55],
        [3.5, 22, 0.9],
        [-0.3, 22, 0.9],
      ])
        frond(cx, cy, an, L, dr);
      disc(cx, cy + 2, 4, "L0");
      disc(cx - 1, cy + 1, 2, "L2");
      for (const [x, y] of [
        [-3, 5],
        [1, 6],
        [4, 4],
      ]) {
        disc(cx + x, cy + y, 2, "t0");
        px(cx + x - 1, cy + y - 1, "t3");
      } // coconuts
    } else if (v === 1) {
      // broad rainforest giant: buttress roots, layered canopy, vines
      trunk(AX, AY, AX, 40, 12, 8);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 14; i++) {
          const w = Math.round((14 - i) * 0.9);
          rect(s < 0 ? AX - 6 - w : AX + 5, AY - i, w, 1, i % 3 ? "t1" : "t2");
        }
      } // buttresses
      rect(AX - 3, AY - 30, 2, 10, "t0");
      rect(AX + 2, AY - 22, 1, 8, "t0"); // bark cracks
      trunk(AX - 2, 52, AX - 20, 36, 6, 3, -2);
      trunk(AX + 2, 48, AX + 20, 34, 6, 3, 2); // branches
      for (const [x, y, r] of [
        [-24, 34, 11],
        [22, 32, 12],
        [-10, 22, 13],
        [12, 18, 12],
        [0, 30, 13],
        [-30, 40, 7],
        [30, 40, 7],
      ])
        clump(AX + x, y, r);
      for (const [x, y, l] of [
        [-26, 44, 20],
        [-14, 42, 14],
        [8, 42, 26],
        [24, 42, 16],
        [30, 46, 10],
      ])
        vine(AX + x, y, l);
      px(AX - 4, AY - 40, "g");
      px(AX - 5, AY - 39, "g");
      px(AX + 3, AY - 48, "g"); // glowing moss
    } else {
      // twisted split trunk with two crowns and a burning-orange fungus shelf
      trunk(AX + 2, AY, AX, 60, 10, 7, 3);
      rect(AX - 8, AY - 3, 18, 3, "t1");
      rect(AX - 10, AY - 1, 22, 1, "t0");
      trunk(AX - 1, 62, AX - 22, 26, 7, 4, -4);
      trunk(AX + 2, 62, AX + 18, 16, 7, 4, 4);
      for (const [x, y, r] of [
        [-26, 24, 10],
        [-16, 18, 9],
        [-30, 32, 7],
        [-18, 30, 8],
      ])
        clump(AX + x, y, r);
      for (const [x, y, r] of [
        [18, 12, 11],
        [28, 18, 8],
        [10, 20, 8],
        [22, 24, 8],
      ])
        clump(AX + x, y, r);
      for (const [x, y, l] of [
        [-28, 34, 18],
        [-14, 34, 10],
        [16, 28, 22],
        [28, 26, 12],
      ])
        vine(AX + x, y, l);
      rect(AX - 7, AY - 28, 6, 2, "f");
      rect(AX - 6, AY - 26, 4, 1, "t2");
      rect(AX + 4, AY - 40, 5, 2, "f");
      rect(AX + 5, AY - 38, 3, 1, "t2"); // shelf fungus
    }
    // 1px dark outline around the whole tree
    const s = document.createElement("canvas");
    s.width = AW;
    s.height = AH;
    const sc = s.getContext("2d");
    sc.drawImage(cv, 0, 0);
    sc.globalCompositeOperation = "source-in";
    sc.fillStyle = C.k;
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
    oc.drawImage(cv, 0, 0);
    return o;
  }
  const cache = [];
  return {
    N: 3,
    // (wx,wy) = world point where the trunk meets the ground; 1 art pixel = 2 world units
    draw(c, wx, wy, v) {
      const img = cache[v] || (cache[v] = build(v));
      c.save();
      c.imageSmoothingEnabled = false;
      c.drawImage(img, Math.round((wx - AX * 2) / 2) * 2, Math.round((wy - AY * 2) / 2) * 2, AW * 2, AH * 2);
      c.restore();
    },
    // variant for each tree: the designs take turns in reading order (top-to-bottom, left-to-right)
    variants(list) {
      return list
        .slice()
        .sort((p, q) => p[1] - q[1] || p[0] - q[0])
        .map((p, i) => ({ x: p[0], y: p[1], v: i % 3 }));
    },
  };
})();
