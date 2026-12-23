/*
 * camera.js — the game camera. It is always in one of two states:
 *
 *   FOLLOW  (normal) it eases after the marine and never shows past the room's edges.
 *   LOCKED  it is fixed to something else, such as a moving elevator. The marine moves around freely inside the
 *           picture, and the edges of the screen act as walls, so he can't leave the view.
 *
 * Riding an elevator locks the camera BY ITSELF. Which kinds do that is the room's "rideCam" list in
 * js/data/levels.js (leave it out for the usual list, RIDE_CAM_KINDS below; use [] for none):
 *   "loop"  loop elevators (o)      "hl"  cargo lifts and pads (+)
 *   "v"     step-on elevators (|)   "h"   ferries (-)
 * The lock ends when the ride stops, or when the marine leaves it: he stands on something else, grabs a wall, or
 * drops below the deck. Then the camera glides back to following him.
 *
 * You can also lock it BY HAND, for a boss arena or a set piece. It then stays locked until you release it:
 *   this.cam.lock({ x: 640, y: 320, w: 960, h: 540 });          hold still on one part of the room (pixels)
 *   this.cam.lock(somethingThatMoves, { at: 400, edges: "lr" }); follow anything that has x, y, w and h
 *   this.cam.release();
 *   this.cam.lock(this.cam.zone(this.p), { zone: { x: 64, y: 1824, w: 3360, h: 768 } });
 *                                                              hold the view inside one part of the room (pixels):
 *                                                              it eases after the marine but never leaves the zone.
 *                                                              Used for boss arenas (game-scene.js, room "arena").
 * Options: at    = how far down the screen the target's top edge sits, in pixels (leave it out to centre the target)
 *          edges = which screen edges stop the marine: l, r, t, b (left, right, top, bottom). Normally "lrt".
 *
 * The level editor holds its own copy of this file, so its play test shows the same view.
 */

const RIDE_CAM_KINDS = ["loop", "hl"];
const RIDE_CAM_AT = { hl: 400 }; // a cargo pad rides low in the picture, to leave room for its crates and the air above
const RIDE_CAM_STAND = 296; // anything else: the marine standing on it is mid-screen, the same as when following him
const CAM_EASE = 0.14, // FOLLOW: how much of the way to the marine it moves each step
  CAM_BLEND = 0.5, // seconds to glide into or out of a lock
  CAM_EDGE = 16, // how close (pixels) his hitbox may get to a screen edge while locked
  CAM_FELL = 48; // this far (pixels) below the deck counts as having fallen off

const camGlide = (w) => w * w * (3 - 2 * w); // turns a steady 0-to-1 count into a glide that is slow at both ends

class GameCamera {
  constructor() {
    this.x = this.y = 0; // top-left corner of the view, in room pixels
    this.f = { x: 0, y: 0 }; // where FOLLOW would put it (kept up to date during a lock, ready to glide back to)
    this.l = { x: 0, y: 0 }; // where the lock puts it
    this.target = null; // what it is (or was last) locked to
    this.locked = false;
    this.w = 0; // 0 = fully following, 1 = fully locked, in between = gliding
  }
  lock(target, opts = {}) {
    if (this.locked && this.target === target) return;
    if (this.target && this.target !== target) {
      // swapping straight from one target to another: start a fresh glide from exactly where the view is now
      this.f = { x: this.x, y: this.y };
      this.w = 0;
    }
    this.target = target;
    this.opts = { edges: "lrt", ...opts };
    this.locked = true;
    this.still = 0;
  }
  release() {
    this.locked = false;
  }
  // A target for a zone lock: a screen-sized box that starts where the view is now and is steered in step().
  zone() {
    return { x: this.x, y: this.y, w: VW, h: VH };
  }
  // Keep the view inside the room (a room smaller than the screen is centred).
  fit(room, x, y) {
    const cw = room.w * TILE,
      ch = room.h * TILE;
    return {
      x: cw <= VW ? (cw - VW) / 2 : clamp(x, 0, cw - VW),
      y: ch <= VH ? (ch - VH) / 2 : clamp(y, 0, ch - VH),
    };
  }
  followPos(p, room) {
    return this.fit(room, p.x + p.w / 2 - VW / 2, p.y + p.h / 2 - VH / 2);
  }
  // The offsets are whole even numbers, so the target and the view always round the same way: no jitter.
  lockPos(room) {
    const t = this.target,
      at = this.opts.at;
    return this.fit(
      room,
      t.x + ev(t.w / 2 - VW / 2),
      t.y + ev(at === undefined ? t.h / 2 - VH / 2 : -at)
    );
  }
  // Jump straight to the marine and forget any lock (entering a room, coming back after a fall).
  snap(p, room) {
    this.locked = false;
    this.target = null;
    this.w = 0;
    this.f = this.followPos(p, room);
    this.x = this.f.x;
    this.y = this.f.y;
  }
  // One game step, after everything has moved. push(dx, dy) moves the marine but lets walls stop him.
  step(p, room, dt, push) {
    const on = p.plat && (p.plat.parent || p.plat), // what he rides (standing on a crate = riding its pad)
      kinds = room.rideCam || RIDE_CAM_KINDS;
    // --- lock onto a moving ride by itself ---
    if (on && (on.dx || on.dy) && kinds.includes(on.axis) && (!this.locked || this.opts.auto))
      this.lock(on, { auto: true, at: RIDE_CAM_AT[on.axis] || RIDE_CAM_STAND });
    // --- and let go when the ride is over ---
    if (this.locked && this.opts.auto) {
      const t = this.target;
      this.still = t.dx || t.dy ? 0 : this.still + dt;
      if (this.still > 0.25 || (p.grounded && on !== t) || p.cling || p.y + p.h > t.y + CAM_FELL) this.release();
    }
    // --- where each state wants to be, and the glide between them ---
    const c = this.followPos(p, room),
      ey = p.slam ? 0.24 : CAM_EASE; // keep up with a ground slam
    this.f.x += (c.x - this.f.x) * CAM_EASE;
    this.f.y += (c.y - this.f.y) * ey;
    // --- a zone lock: ease after the marine, but keep the view inside the zone (a boss arena) ---
    if (this.locked && this.opts.zone) {
      const z = this.opts.zone,
        t = this.target;
      t.x += (clamp(c.x, z.x, Math.max(z.x, z.x + z.w - VW)) - t.x) * CAM_EASE;
      t.y += (clamp(c.y, z.y, Math.max(z.y, z.y + z.h - VH)) - t.y) * ey;
    }
    this.w = approach(this.w, this.locked ? 1 : 0, dt / CAM_BLEND);
    this.x = this.f.x;
    this.y = this.f.y;
    if (this.w > 0) {
      this.l = this.lockPos(room);
      const k = camGlide(this.w);
      this.x = k === 1 ? this.l.x : this.f.x + (this.l.x - this.f.x) * k;
      this.y = k === 1 ? this.l.y : this.f.y + (this.l.y - this.f.y) * k;
    } else if (!this.locked) this.target = null;
    if (this.locked) this.keepInside(p, push);
  }
  // LOCKED: the edges of the screen are walls for the marine.
  // A zone lock holds him by the zone's edges instead, so a view still easing after him never shoves him.
  keepInside(p, push) {
    const e = this.opts.edges,
      z = this.opts.zone || { x: this.x, y: this.y, w: VW, h: VH },
      l = z.x + CAM_EDGE - p.x,
      r = p.x + p.w - (z.x + z.w - CAM_EDGE),
      t = z.y + CAM_EDGE + 16 - p.y, // (his helmet and pack stick out above the hitbox)
      b = p.y + p.h - (z.y + z.h - CAM_EDGE);
    if (l > 0 && e.includes("l")) {
      p.vx = Math.max(p.vx, 0);
      push(l, 0);
    } else if (r > 0 && e.includes("r")) {
      p.vx = Math.min(p.vx, 0);
      push(-r, 0);
    }
    if (t > 0 && e.includes("t")) {
      p.vy = Math.max(p.vy, 0);
      push(0, t);
    } else if (b > 0 && e.includes("b")) {
      p.vy = Math.min(p.vy, 0);
      push(0, -b);
      p.grounded = true;
    }
    // A moving view is pushing him into solid rock: let go rather than leave him stuck outside the picture.
    if (this.opts.auto && (p.x < this.x - p.w || p.x > this.x + VW)) this.release();
  }
}
