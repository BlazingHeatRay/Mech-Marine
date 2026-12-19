/*
 * hud.js — the bits drawn on top of a level: the room name at the top, the power-cell counter
 * in the corner, and the big centre messages (banners) such as "WALL GRIP ONLINE".
 */

function drawRoomBar(name) {
  // top-centre panel in the terminal style, showing the current area
  const w = Math.max(280, name.length * 16 + 96),
    h = 36,
    x = (VW - w) / 2,
    cut = 12;
  const shape = (o, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x - o, 0);
    ctx.lineTo(x + w + o, 0);
    ctx.lineTo(x + w + o - cut, h + o);
    ctx.lineTo(x - o + cut, h + o);
    ctx.closePath();
    ctx.fill();
  };
  shape(2, G.dim);
  shape(0, "rgba(7,16,12,.92)");
  ctx.fillStyle = G.deep;
  ctx.fillRect(x + cut + 4, h - 6, w - 2 * cut - 8, 2);
  text("> " + name.toUpperCase(), VW / 2, h / 2 - 1, 16, G.bright, "center");
}

function drawCellCount(n, total) {
  // top-right: power cells found in this sector
  const w = 150,
    h = 36,
    x = VW - w - 16;
  ctx.fillStyle = G.dim;
  ctx.fillRect(x - 2, 0, w + 4, h + 2);
  ctx.fillStyle = "rgba(7,16,12,.92)";
  ctx.fillRect(x, 0, w, h);
  ctx.fillStyle = "#0b120d";
  ctx.fillRect(x + 14, 7, 14, 22);
  ctx.fillStyle = "#a5afab";
  ctx.fillRect(x + 16, 9, 10, 3);
  ctx.fillRect(x + 16, 24, 10, 3);
  ctx.fillStyle = "#2fc4d8";
  ctx.fillRect(x + 16, 12, 10, 12);
  ctx.fillStyle = "#8ffaff";
  ctx.fillRect(x + 18, 14, 6, 8);
  text(n + " / " + total, x + 44, h / 2, 16, n === total ? "#8ffaff" : G.bright, "left");
}
function drawBanner(b) {
  // centre message: ability found, sector clear, small pickup notes
  const k = b.t < 0.25 ? b.t / 0.25 : b.t > b.dur - 0.4 ? Math.max(0, (b.dur - b.t) / 0.4) : 1;
  if (k <= 0) return;
  ctx.globalAlpha = k;
  const big = !!b.sub,
    mw = (s, z) => {
      ctx.font = `${z}px ${FONT}`;
      return ctx.measureText(s || "").width;
    },
    w = Math.ceil(Math.max(mw(b.title, big ? 32 : 16), mw(b.sub, 12), mw(b.sub2, 10))) + 80,
    h = big ? 100 : 44,
    x = (VW - w) / 2,
    y = big ? 120 : 64;
  ctx.fillStyle = G.dim;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = "rgba(7,16,12,.94)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = G.bright;
  for (const [cx, cy] of [
    [x, y],
    [x + w - 8, y],
    [x, y + h - 8],
    [x + w - 8, y + h - 8],
  ])
    ctx.fillRect(cx, cy, 8, 8);
  ctx.shadowColor = b.col || G.mid;
  ctx.shadowBlur = big ? 16 : 0;
  text(b.title, VW / 2, y + (big ? 36 : h / 2), big ? 32 : 16, b.col || G.bright, "center");
  ctx.shadowBlur = 0;
  if (b.sub) {
    text(b.sub, VW / 2, y + 66, 12, G.mid, "center");
    if (b.sub2) text(b.sub2, VW / 2, y + 84, 10, G.dim, "center");
  }
  ctx.globalAlpha = 1;
}

// ===== Health and shield (Dec 19 2026), top left =====
// A green plus badge and the health bar (green, yellow at half, red at a quarter), and right under it a blue shield
// badge and the shield bar. x = the panel's left edge. Returns the
// panel's height, so the weapon panel can sit under it.
const VITAL_ICONS = {
  // o = outline, # = colour, L = light, D = dark; drawn 2 px per letter
  plus: [
    "...oooo...",
    "...oLLo...",
    "...oL#o...",
    "ooooL#oooo",
    "oLLL####Lo",
    "oL######Do",
    "ooooD#oooo",
    "...o#Do...",
    "...oDDo...",
    "...oooo...",
  ],
  shield: [
    "oooooooooo",
    "oLLL####Do",
    "oLL#####Do",
    "oLL#####Do",
    "oL######Do",
    "oL#####DDo",
    ".oL####Do.",
    ".oL###DDo.",
    "..oL#DDo..",
    "...oDDo...",
    "....oo....",
  ],
};
const VITAL_COLS = {
  green: { "#": "#3fd46a", L: "#a6ffb0", D: "#1f8a3e" },
  yellow: { "#": "#e8c62e", L: "#fff2a0", D: "#9a7612" },
  red: { "#": "#e8402e", L: "#ffa492", D: "#8e1c12" },
  blue: { "#": "#2f8fff", L: "#a8dcff", D: "#1a4fa8" },
  grey: { "#": "#3a4a58", L: "#5a6c7c", D: "#24303a" },
};
function drawIcon(map, x, y, cols) {
  map.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === ".") continue;
      ctx.fillStyle = ch === "o" ? "#04100a" : cols[ch];
      ctx.fillRect(x + i * 2, y + j * 2, 2, 2);
    }
  });
}
// one bar: dark frame, slanted right end, the fill in segments with a light top edge and a dark bottom edge.
// v = 0..1 filled, trail = 0..1 shown white behind it (what was just lost), seg = segment count
function drawVitalBar(x, y, w, h, v, trail, cols, seg, o = {}) {
  const cut = h; // the slanted right end
  ctx.fillStyle = "#04100a";
  for (let j = 0; j < h + 4; j += 2) ctx.fillRect(x - 2, y - 2 + j, w + 4 - Math.max(0, j - 2), 2); // frame
  ctx.fillStyle = "#0e1a14";
  for (let j = 0; j < h; j += 2) ctx.fillRect(x, y + j, w - j, 2); // empty trough
  const fillTo = (f, col, light, dark) => {
    const fw = Math.round((w * clamp(f, 0, 1)) / 2) * 2;
    for (let j = 0; j < h; j += 2) {
      const rw = Math.min(fw, w - j);
      if (rw <= 0) continue;
      ctx.fillStyle = j === 0 ? light : j >= h - 2 ? dark : col;
      ctx.fillRect(x, y + j, rw, 2);
    }
  };
  if (trail > v) fillTo(trail, "#e8f0ec", "#ffffff", "#b0bab4");
  fillTo(v, o.flash ? "#ffffff" : cols["#"], o.flash ? "#ffffff" : cols.L, o.flash ? "#d0d0d0" : cols.D);
  if (o.edge && v > 0 && v < 1) {
    // the leading edge glows while it recharges
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + Math.round((w * v) / 2) * 2 - 2, y, 2, h);
  }
  ctx.fillStyle = "#04100a"; // gaps between segments
  for (let k = 1; k < seg; k++) ctx.fillRect(x + Math.round((k * w) / seg / 2) * 2, y, 2, h);
}
// a round-cornered badge (an octagon on the 2 px grid) with a coloured rim, behind each icon
function drawBadge(x, y, rim) {
  const S = 28,
    c = 6;
  for (let j = 0; j < S; j += 2) {
    const inset = Math.max(0, c - j, j - (S - 2 - c));
    ctx.fillStyle = rim;
    ctx.fillRect(x + inset, y + j, S - 2 * inset, 2);
    if (j >= 2 && j < S - 2) {
      ctx.fillStyle = "#06120c";
      ctx.fillRect(x + 2 + Math.max(0, inset), y + j, S - 4 - 2 * Math.max(0, inset), 2);
    }
  }
}
function drawVitals(p, x, t) {
  const W = 268,
    H = 64,
    f = clamp(p.hp / VITALS.hp, 0, 1),
    s = clamp(p.shield / SHIELD.max, 0, 1),
    low = f <= VITALS.low,
    hcol = low ? VITAL_COLS.red : f <= VITALS.mid ? VITAL_COLS.yellow : VITAL_COLS.green,
    pulse = low && p.hp > 0 && Math.sin(t * 8) > 0;
  // panel, in the terminal style of the other HUD boxes
  ctx.fillStyle = low && pulse ? "#8e1c12" : G.dim;
  ctx.fillRect(x - 2, 0, W + 4, H + 2);
  ctx.fillStyle = "rgba(7,16,12,.92)";
  ctx.fillRect(x, 0, W, H);
  // shake a bar for a moment after it is hit
  const jig = (k) => (k > 0 ? Math.round((Math.random() - 0.5) * 4 * k) * 2 : 0);
  // health: green plus, bar
  const hx = jig(p.barHitT / 0.3),
    hy = jig(p.barHitT / 0.3);
  drawBadge(x + 6, 3, pulse ? "#8e1c12" : "#1f8a3e");
  drawIcon(VITAL_ICONS.plus, x + 10 + hx, 7 + hy, pulse ? VITAL_COLS.red : VITAL_COLS.green);
  drawVitalBar(x + 42 + hx, 10 + hy, 216, 14, f, clamp(p.hpTrail / VITALS.hp, 0, 1), hcol, 20, {
    flash: p.healT > 0 && Math.floor(p.healT * 16) % 2 === 0,
  });
  // shield: blue badge, thinner bar right under it
  const sx = jig(p.shieldBarHitT / 0.25),
    broken = s <= 0;
  drawBadge(x + 6, 33, broken ? "#3a4a58" : "#1a4fa8");
  drawIcon(VITAL_ICONS.shield, x + 10 + sx, 36, broken && Math.sin(t * 10) > 0 ? VITAL_COLS.grey : VITAL_COLS.blue);
  drawVitalBar(x + 42 + sx, 42, 180, 10, s, 0, VITAL_COLS.blue, 4, {
    flash: p.shieldBarHitT > 0.15,
    edge: p.shieldUp,
  });
  return H + 2;
}
