/*
 * touch.js — on-screen buttons for phones and tablets (turned on in Settings).
 *
 * TB lists every button: where it sits on the screen, how big it is, and which "virtual key"
 * it presses. When a finger touches near a button, that key is held down through
 * Input.setVirtual(). The four arrows work as one pad: slide a thumb between two of them for a diagonal.
 * drawTouchUI() draws the buttons on top of the game.
 */

const TB = [
  { code: "TouchLeft", x: 70, y: 440, r: 44, icon: "left" },
  { code: "TouchRight", x: 230, y: 440, r: 44, icon: "right" }, // arrow pad: up / down aim the rifle and the claws
  { code: "TouchUp", x: 150, y: 368, r: 40, icon: "up" },
  { code: "TouchDown", x: 150, y: 508, r: 40, icon: "down" },
  { code: "TouchJump", x: 860, y: 432, r: 64, icon: "jump" },
  { code: "TouchDash", x: 726, y: 476, r: 46, icon: "dash" },
  { code: "TouchMelee", x: 752, y: 360, r: 46, icon: "claw" },
  { code: "TouchFire", x: 876, y: 292, r: 48, icon: "fire" }, // hold to charge
  { code: "TouchSwap", x: 772, y: 246, r: 34, icon: "swap" }, // next weapon
  { code: "TouchBack", x: 916, y: 86, r: 30, icon: "menu" }, // top right, under the power cells (the health bars have the top left)
];
const PAD = { x: 150, y: 438, r: 150 }; // the whole arrow pad, for diagonals
const TouchUI = { active: false, held: {}, starts: {} };
(() => {
  const cv = document.getElementById("c");
  const toCanvas = (t) => {
    const r = cv.getBoundingClientRect();
    return { x: ((t.clientX - r.left) * VW) / r.width, y: ((t.clientY - r.top) * VH) / r.height };
  };
  const btnAt = (p) => {
    if (!TouchUI.active) return null;
    let best = null,
      bd = 1e9;
    for (const b of TB) {
      const d = Math.hypot(p.x - b.x, p.y - b.y) / b.r;
      if (d < 1.3 && d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }; // generous hit area, nearest button wins
  // which arrows a thumb on the pad is pressing (one, or two for a diagonal); null if it isn't on the pad
  const padAt = (p) => {
    const dx = p.x - PAD.x,
      dy = p.y - PAD.y,
      ax = Math.abs(dx),
      ay = Math.abs(dy);
    if (!TouchUI.active || Math.hypot(dx, dy) > PAD.r) return null;
    const on = [];
    if (Math.max(ax, ay) < 14) return on; // resting in the middle
    if (ax > ay * 0.5) on.push(dx < 0 ? "TouchLeft" : "TouchRight");
    if (ay > ax * 0.5) on.push(dy < 0 ? "TouchUp" : "TouchDown");
    return on;
  };
  const h = (e) => {
    e.preventDefault();
    const now = performance.now(),
      held = {};
    for (const t of e.changedTouches)
      if (e.type === "touchstart") {
        const p = toCanvas(t);
        TouchUI.starts[t.identifier] = { t: now, p, btn: !!(btnAt(p) || padAt(p)) };
      }
    for (const t of e.touches) {
      const p = toCanvas(t),
        pad = padAt(p),
        b = btnAt(p);
      if (pad) for (const c of pad) held[c] = true;
      else if (b) held[b.code] = true;
    }
    for (const b of TB) Input.setVirtual(b.code, !!held[b.code]);
    TouchUI.held = held;
    if (e.type === "touchend" || e.type === "touchcancel")
      for (const t of e.changedTouches) {
        const s = TouchUI.starts[t.identifier];
        delete TouchUI.starts[t.identifier];
        if (e.type === "touchend" && s && !s.btn && now - s.t < 400) {
          const p = toCanvas(t);
          M.x = p.x;
          M.y = p.y;
          M.moved = true;
          M.click = true;
        }
      } // tap = click (menus)
    if (!e.touches.length) M.over = false;
  };
  for (const ty of ["touchstart", "touchmove", "touchend", "touchcancel"])
    cv.addEventListener(ty, h, { passive: false });
})();
function drawTouchUI() {
  // translucent terminal-style buttons
  for (const b of TB) {
    const on = TouchUI.held[b.code],
      c = on ? G.bright : G.mid;
    ctx.fillStyle = on ? "rgba(20,70,35,.55)" : "rgba(7,16,12,.38)";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, 7);
    ctx.fill();
    ctx.strokeStyle = on ? G.bright : "rgba(63,207,94,.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r - 2, 0, 7);
    ctx.stroke();
    ctx.fillStyle = c;
    ctx.globalAlpha = on ? 1 : 0.75;
    const x = b.x,
      y = b.y;
    if (b.icon === "left" || b.icon === "right") {
      const d = b.icon === "left" ? -1 : 1;
      for (let k = 0; k < 11; k++) {
        const hh = 22 - k * 2;
        ctx.fillRect(x + d * (k * 2 - 10) - 1, y - hh, 2, hh * 2);
      }
    } // pixel triangle
    else if (b.icon === "up" || b.icon === "down") {
      const d = b.icon === "up" ? -1 : 1;
      for (let k = 0; k < 9; k++) {
        const ww = 18 - k * 2;
        ctx.fillRect(x - ww, y - d * (8 - k * 2) - 1, ww * 2, 2);
      }
    } // pixel triangle
    else if (b.icon === "claw") {
      for (let n = 0; n < 3; n++)
        for (let k = 0; k < 9; k++) {
          const t = k / 8;
          ctx.fillRect(Math.round(x - 14 + n * 9 + t * 10 - t * t * 6), Math.round(y - 14 + k * 3.4), 3, 3);
        }
      text("CLAW", x, y + 28, 8, c, "center");
    } // three slash marks
    else if (b.icon === "swap") {
      // two arrows chasing each other round
      ctx.fillRect(x - 10, y - 6, 16, 2);
      ctx.fillRect(x + 4, y - 10, 2, 10);
      ctx.fillRect(x - 6, y + 4, 16, 2);
      ctx.fillRect(x - 6, y, 2, 10);
      text("SWAP", x, y + 22, 8, c, "center");
    } else if (b.icon === "fire") {
      // a plasma bolt: a round head with a tapering tail
      for (let k = 0; k < 6; k++) ctx.fillRect(x - 16 + k * 3, y - 1 - (k >> 1), 4, 2 + (k >> 1) * 2);
      for (let dy = -6; dy < 6; dy += 2) {
        const w = Math.round(Math.sqrt(36 - (dy + 1) * (dy + 1)));
        ctx.fillRect(x + 6 - w, y + dy, w * 2, 2);
      }
      text("FIRE", x, y + 28, 8, c, "center");
    } else if (b.icon === "dash") {
      for (const ox of [-10, 4])
        for (let k = 0; k < 8; k++) {
          const d = k < 4 ? k : 7 - k;
          ctx.fillRect(x + ox + d * 2, y - 8 + k * 2, 4, 2);
        }
      text("DASH", x, y + 26, 8, c, "center");
    } // double chevron
    else if (b.icon === "jump") {
      for (let k = 0; k < 10; k++) {
        const ww = 20 - k * 2;
        ctx.fillRect(x - ww, y - 8 - k * 2, ww * 2, 2);
      }
      ctx.fillRect(x - 6, y - 8, 12, 16);
      text("JUMP", x, y + 30, 8, c, "center");
    } else {
      ctx.fillRect(x - 12, y - 9, 24, 4);
      ctx.fillRect(x - 12, y - 2, 24, 4);
      ctx.fillRect(x - 12, y + 5, 24, 4);
    } // menu (back to title)
    ctx.globalAlpha = 1;
  }
}
