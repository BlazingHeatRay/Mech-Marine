/*
 * list-menu.js — a simple vertical menu (used by the main menu, Settings and Controls).
 * Each item has a label() function (so the text can change, e.g. "Music: 70%") and an act(d) function.
 * act is called with d = 0 when the item is chosen, -1 / +1 when the player presses left / right.
 * It works with the keyboard, the mouse and taps.
 * look (optional) changes the size and style of the buttons: w / h = width and height, step = distance from one
 * button to the next, size = letter size, clear = how solid the button backs are (1 = solid, lower = see-through).
 */

class ListMenu {
  constructor(items, y0, look = {}) {
    this.items = items;
    this.y0 = y0;
    this.look = { w: 440, h: 48, step: 64, size: 32, clear: 1, ...look };
    this.i = 0;
  }
  rect(i) {
    const { w, h, step } = this.look;
    return { x: VW / 2 - w / 2, y: this.y0 + i * step, w, h };
  }
  inside(i) {
    const r = this.rect(i),
      near = Math.min(8, (this.look.step - r.h) / 2); // the gap between buttons counts too, so they are easy to tap
    return M.x > r.x && M.x < r.x + r.w && M.y > r.y - near && M.y < r.y + r.h + near;
  }
  update() {
    const n = this.items.length;
    if (Input.hit("up")) this.i = (this.i + n - 1) % n;
    if (Input.hit("down")) this.i = (this.i + 1) % n;
    if (M.moved) for (let i = 0; i < n; i++) if (this.inside(i)) this.i = i;
    const it = this.items[this.i];
    if (Input.hit("confirm") || (M.click && this.inside(this.i))) it.act(0);
    if (Input.hit("left")) it.act(-1);
    if (Input.hit("right")) it.act(1);
  }
  draw() {
    this.items.forEach((it, i) => {
      const r = this.rect(i),
        sel = i === this.i,
        size = this.look.size;
      ctx.globalAlpha = this.look.clear;
      ctx.fillStyle = sel ? G.deep : G.panel;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = sel ? G.bright : G.dim;
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      const s = sel ? "> " + it.label() + " <" : it.label();
      text(s, VW / 2, r.y + r.h / 2, s.length * size <= r.w - 16 ? size : 16, sel ? G.bright : G.mid, "center");
    });
  }
}
