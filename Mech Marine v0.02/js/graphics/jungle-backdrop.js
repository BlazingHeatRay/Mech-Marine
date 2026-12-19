/*
 * jungle-backdrop.js — the night sky and jungle drawn behind every level:
 * tracer fire across the sky, the moon, layers of hills and trees that scroll slower than the
 * level ("parallax") so they look far away, and fires burning in the trees.
 * The scenery is tied to the LOWEST part of the room: with the camera at the bottom, the jungle floor sits at the
 * bottom of the screen. Climbing lets it sink away, by at most RISE pixels however tall the room is, so it can't run
 * out or jump at any height.
 * drawJungle(t, cameraX, cameraY, roomHeight) draws it all; roomHeight is in pixels. flame() is also used for the fire pits in levels.
 */

const Sky = { next: 1, list: [], flash: 0 };
function skyStep(dt) {
  // tracer streams cross the sky now and then and light it up
  Sky.next -= dt;
  Sky.flash = Math.max(0, Sky.flash - dt * 1.6);
  if (Sky.next <= 0) {
    Sky.next = 1.5 + Math.random() * 4;
    Sky.flash = 1;
    const dir = Math.random() < 0.5 ? -1 : 1,
      n = 4 + Math.floor(Math.random() * 5),
      sp = 520 + Math.random() * 300,
      x = dir > 0 ? -20 + Math.random() * 300 : VW - 280 + Math.random() * 300,
      y = 80 + Math.random() * 150,
      ang = dir > 0 ? -Math.random() * 0.7 : Math.PI + Math.random() * 0.7,
      c = ["#ffef9a", "#ff8a3a", "#9dff7a"][Math.floor(Math.random() * 3)];
    for (let k = 0; k < n; k++)
      Sky.list.push({
        x: x + Math.random() * 12,
        y: y + Math.random() * 12,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        age: -k * 0.07,
        life: 0.8 + Math.random() * 0.3,
        c,
      });
  }
  for (const s of Sky.list) {
    s.age += dt;
    if (s.age > 0) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }
  Sky.list = Sky.list.filter((s) => s.age < s.life);
}
function drawSky() {
  if (Sky.flash > 0) {
    ctx.fillStyle = `rgba(255,200,130,${Sky.flash * 0.3})`;
    ctx.fillRect(0, 0, VW, VH * 0.6);
  }
  for (const s of Sky.list) {
    if (s.age < 0) continue;
    for (let k = 0; k < 8; k++) {
      ctx.globalAlpha = Math.max(0, (1 - k / 8) * (1 - s.age / s.life));
      sq(s.x - s.vx * 0.012 * k, s.y - s.vy * 0.012 * k, k ? 4 : 6, s.c);
    }
  }
  ctx.globalAlpha = 1;
}
function flame(x, y, w, hh, t, s) {
  // pixel flame rising from (x,y); w in multiples of 4
  for (let k = 0; k < w / 4; k++) {
    const f = 0.5 + 0.5 * Math.sin(t * 9 + s + k * 1.7),
      h = Math.round((hh * (0.45 + 0.55 * f)) / 2) * 2,
      h2 = Math.round((h * 0.55) / 2) * 2;
    ctx.fillStyle = "#ff6a1a";
    ctx.fillRect(x + k * 4, y - h, 4, h);
    ctx.fillStyle = "#ffd23a";
    ctx.fillRect(x + k * 4, y - h2, 4, h2);
  }
}
const FLOOR = 500, // how far down the screen the near jungle floor is when the camera is at the bottom of the room
  RISE = 170; // how much further down it has sunk when the camera is at the top
// How far the near scenery has sunk, 0 (bottom of the room) to RISE (top). Never scrolls faster than 55% of the camera.
function jungleSink(cy, roomH) {
  const range = roomH - VH; // how far the camera can travel
  return range <= 0 ? 0 : clamp(range - cy, 0, range) * Math.min(0.55, RISE / range);
}
const LAYERS = [
  { k: 0.1, base: 200, amp: 34, c: "#06110f", hi: "#0b1a16", fire: 0 },
  { k: 0.22, base: 250, amp: 44, c: "#081813", hi: "#10231d", fire: 1 },
  { k: 0.4, base: 310, amp: 52, c: "#0b2019", hi: "#152d25", fire: 1 },
  { k: 0.65, base: 380, amp: 60, c: "#0f2820", hi: "#1c372d", fire: 1 },
];
function drawMoon(cx, sink) {
  const mx = ev(VW - 170 - cx * 0.01),
    my = ev(70 + sink * 0.1);
  ctx.fillStyle = "rgba(190,225,255,.05)";
  ctx.beginPath();
  ctx.arc(mx, my, 70, 0, 7);
  ctx.fill();
  ctx.fillStyle = "rgba(190,225,255,.07)";
  ctx.beginPath();
  ctx.arc(mx, my, 44, 0, 7);
  ctx.fill();
  for (let y = -24; y < 24; y += 4)
    for (let x = -24; x < 24; x += 4)
      if (x * x + y * y <= 24 * 24 - 20) {
        ctx.fillStyle =
          (x + y * 3) % 40 === 0 ||
          (x > 4 && y > 4 && x < 14 && y < 12) ||
          (x < -8 && y < -6 && x > -18 && y > -14)
            ? "#b9c7b0"
            : "#e4eedb";
        ctx.fillRect(mx + x, my + y, 4, 4);
      }
}
function drawBigTrees(t, cx, sink) {
  // closer parallax layer: huge dark jungle trees, some burning at the base
  const k = 0.8,
    o = cx * k,
    base = ev(FLOOR + sink),
    S = 200;
  for (let s = Math.floor(o / S) - 1; s <= Math.floor((o + VW) / S) + 1; s++) {
    const h = hsh(s * 97 + 3);
    if (h % 5 === 0) continue;
    const w = 24 + ((h >> 3) % 3) * 8,
      th = 250 + ((h >> 5) % 170),
      x = ev(s * S + (h % 110) - o),
      top = base - th;
    if (h % 7 === 0) {
      ctx.fillStyle = "rgba(255,110,30,.16)";
      ctx.fillRect(x - 60, base - 120, w + 120, 120);
    }
    ctx.fillStyle = "#020604";
    ctx.fillRect(x, top, w, th); // trunk
    ctx.fillRect(x - 12, base - 14, 12, 14);
    ctx.fillRect(x + w, base - 10, 12, 10);
    ctx.fillRect(x - 20, base - 6, 8, 6); // roots
    ctx.fillStyle = "#1c3a2a";
    ctx.fillRect(x + w - 6, top, 4, th); // moonlit edge
    ctx.fillStyle = "#0a1610";
    for (let y = top + 20; y < base - 20; y += 26) ctx.fillRect(x + 10 + ((y >> 3) & 3) * 2, y, 6, 10);
    ctx.fillStyle = "#020604"; // branches
    ctx.fillRect(x - 40, top + 60 + ((h >> 9) % 40), 40, 8);
    ctx.fillRect(x + w, top + 90 + ((h >> 11) % 50), 46, 8);
    for (let c = 0; c < 5; c++) {
      // blocky canopy clumps
      const hc = hsh(h + c * 131),
        bw = ev(70 + (hc % 60)),
        bh = ev(28 + ((hc >> 7) % 22)),
        bx = ev(x + w / 2 - bw / 2 + ((hc >> 12) % 140) - 70),
        by = ev(top - 10 + ((hc >> 16) % 60) - 30);
      ctx.fillStyle = "#030a05";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillRect(bx + 8, by - 8, bw - 16, 8);
      ctx.fillRect(bx + 8, by + bh, bw - 16, 6);
      ctx.fillStyle = "#22432f";
      ctx.fillRect(bx + 8, by - 8, bw - 16, 2);
      ctx.fillRect(bx + bw - 8, by, 8, 2);
      ctx.fillRect(bx + bw - 2, by, 2, bh - 4);
      ctx.fillStyle = "#061409";
      for (let v = 0; v < 3; v++) {
        const vl = 20 + ((hc >> (v * 3)) & 7) * 10;
        ctx.fillRect(bx + 12 + v * (((bw - 24) / 2) | 0), by + bh, 2, vl);
      }
    }
    if (h % 7 === 0) flame(x - 4, base, (ev(w + 8) >> 2) << 2, 44, t, h);
  }
  ctx.fillStyle = "#020604";
  if (base < VH) ctx.fillRect(0, base, VW, VH - base); // near ground line
  ctx.fillStyle = "#0b2015";
  ctx.fillRect(0, base, VW, 4);
  for (let i = 0; i < VW; i += 12) {
    const hh = hsh(Math.floor((i + o) / 12));
    if (hh % 3 === 0) ctx.fillRect(i - ((o | 0) % 12), base - 6, 2, 6);
  }
}
function drawJungle(t, cx, cy, roomH) {
  const sink = jungleSink(cy, roomH);
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, "#02040a");
  g.addColorStop(0.55, "#06120f");
  g.addColorStop(1, "#0b1d17");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  for (let k = 0; k < 60; k++) {
    const hs = hsh(k * 7 + 1);
    ctx.globalAlpha = 0.3 + 0.3 * Math.sin(t * 1.5 + k);
    ctx.fillStyle = "#cfe3ff";
    ctx.fillRect(ev(hs % VW), ev((hs >> 10) % 260), 2, 2);
  }
  ctx.globalAlpha = 1;
  drawMoon(cx, sink);
  drawSky();
  for (const L of LAYERS) {
    const o = cx * L.k,
      c0 = Math.floor(o / 8),
      off = Math.round((o - c0 * 8) / 2) * 2,
      yo = ev((RISE / 2 - sink) * L.k * 0.8); // far layers move less; half way up the room they sit at their own base
    for (let i = 0; i <= 121; i++) {
      const col = c0 + i,
        sx = i * 8 - off,
        w = col * 8,
        h = hsh(col * 31 + L.base),
        m = h % 12;
      const top =
        Math.round(
          (L.base +
            L.amp *
              (Math.sin(w * 0.011) + 0.6 * Math.sin(w * 0.027 + 1.3) + 0.3 * Math.sin(w * 0.071 + 0.4))) /
            2
        ) *
          2 -
        yo;
      ctx.fillStyle = L.c;
      ctx.fillRect(sx, top, 8, VH - top);
      ctx.fillStyle = L.hi;
      ctx.fillRect(sx, top, 8, 4);
      if (m === 0) {
        ctx.fillStyle = "#120c07";
        ctx.fillRect(sx + 2, top - 40, 4, 40); // palm
        ctx.fillStyle = L.hi;
        ctx.fillRect(sx - 12, top - 44, 32, 4);
        ctx.fillRect(sx - 8, top - 48, 24, 4);
        ctx.fillRect(sx - 4, top - 40, 16, 4);
      } else if (m === 1 && L.fire) {
        // burning treetop with smoke
        ctx.fillStyle = "rgba(255,130,40,.18)";
        ctx.fillRect(sx - 16, top - 48, 48, 48);
        flame(sx, top, 16, 32, t, h);
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.25 + k / 3 + h / 97) % 1;
          ctx.globalAlpha = 0.35 * (1 - ph);
          ctx.fillStyle = "#1a1410";
          ctx.fillRect(sx + 4 + k * 4, Math.round((top - 30 - ph * 90) / 2) * 2, 8, 8);
        }
        ctx.globalAlpha = 1;
      } else if (m === 2) {
        ctx.fillStyle = "#0d2c17";
        ctx.fillRect(sx + 2, top + 4, 2, 16 + ((h >> 4) % 5) * 8);
      }
    } // hanging vine
  }
  drawBigTrees(t, cx, sink);
  ctx.fillStyle = "#ffb04a"; // drifting embers
  for (let k = 0; k < 18; k++) {
    const hx = hsh(k * 13 + 5),
      x = (hx % VW) + Math.sin(t * 0.8 + k) * 14,
      y = VH - ((t * (20 + (hx % 25)) + (hx % VH)) % VH);
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t * 5 + k);
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, 2, 2);
  }
  ctx.globalAlpha = 1;
}
