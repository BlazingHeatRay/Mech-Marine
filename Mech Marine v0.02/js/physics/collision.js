/*
 * collision.js — how things bump into the level.
 *
 * The marine is treated as a rectangle (an "AABB": axis-aligned bounding box).
 *   tileAt / solidAt  what is at a tile position (solidAt: anything that stops a body, sky barrier included)
 *   rockAt / rectRock the same, but only things you can SEE. Shots, claws, scorch and claw marks, and wall grip use
 *                     these, so the invisible sky barrier never sparks, scorches or lets him cling to thin air.
 *   skyAbove          how far above his head the sky barrier is, for the soft ceiling in player-movement.js
 *   rectSolid         does a rectangle overlap any solid tile?
 *   gripAt            is there a vine grip wall beside the marine?
 *   moveBody          moves a rectangle by (dx, dy) and stops it at walls, floors and ceilings.
 *                     It moves sideways first, then up/down ("axis-separated"), which keeps
 *                     corners from snagging.
 */

// What kind of tile is at column tx, row ty? (0 air, 1 solid, 2 fire, 3 cave wall, 4 bottomless pit, 5 sky barrier).
// Outside the room = solid.
const SKY = 5; // the "!" tile: an invisible wall. It stops the marine and the bugs, but you see straight through it.
const tileAt = (room, tx, ty) =>
  tx < 0 || ty < 0 || tx >= room.w || ty >= room.h ? 1 : room.grid[ty * room.w + tx];
// Is the tile at column tx, row ty solid? Anything outside the room counts as solid.
function solidAt(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return true;
  const v = room.grid[ty * room.w + tx];
  return v === 1 || v === SKY;
}
// Is there solid rock you can SEE at this tile? (Not the invisible sky barrier.) Outside the room counts as rock.
function rockAt(room, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) return true;
  return room.grid[ty * room.w + tx] === 1;
}
const inRoom = (room, tx, ty) => tx >= 0 && ty >= 0 && tx < room.w && ty < room.h;
// How many pixels above "top" (his head) the sky barrier starts, over the columns from x to x + w.
// Infinity when there is none within "range" pixels, or when real rock comes first.
function skyAbove(room, x, w, top, range) {
  const x0 = Math.floor(x / TILE),
    x1 = Math.floor((x + w - 0.001) / TILE);
  for (let j = Math.floor((top - 0.001) / TILE); (j + 1) * TILE > top - range; j--) {
    let sky = false;
    for (let i = x0; i <= x1; i++) {
      if (!inRoom(room, i, j)) return Infinity;
      const v = room.grid[j * room.w + i];
      if (v === 1) return Infinity; // rock: the normal ceiling rules apply
      if (v === SKY) sky = true;
    }
    if (sky) return Math.max(0, top - (j + 1) * TILE);
  }
  return Infinity;
}
function gripAt(room, x, y, h) {
  // any grip-wall tile in the column at x, between y and y+h?
  if (!room.grip) return false;
  const i = Math.floor(x / TILE);
  if (i < 0 || i >= room.w) return false;
  for (
    let j = Math.max(0, Math.floor(y / TILE));
    j <= Math.min(room.h - 1, Math.floor((y + h - 0.001) / TILE));
    j++
  )
    if (room.grip[j * room.w + i]) return true;
  return false;
}
// Does the rectangle (x, y, w, h), in pixels, overlap any solid tile? It checks every tile the rectangle touches.
function rectSolid(room, x, y, w, h) {
  const x0 = Math.floor(x / TILE),
    x1 = Math.floor((x + w - 0.001) / TILE),
    y0 = Math.floor(y / TILE),
    y1 = Math.floor((y + h - 0.001) / TILE);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (solidAt(room, i, j)) return true;
  return false;
}
// The same, for rock you can see only (wall grip uses it: no clinging to the invisible barrier).
function rectRock(room, x, y, w, h) {
  const x0 = Math.floor(x / TILE),
    x1 = Math.floor((x + w - 0.001) / TILE),
    y0 = Math.floor(y / TILE),
    y1 = Math.floor((y + h - 0.001) / TILE);
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (rockAt(room, i, j)) return true;
  return false;
}
// Moves a body {x, y, w, h, vx, vy} by dx, dy pixels. If that puts it inside a wall, it is pushed back
// to touch the wall's edge exactly and its speed in that direction becomes 0.
// Keep dx and dy smaller than one tile per step, or a fast body could pass through a thin wall.
function moveBody(b, room, dx, dy) {
  // sideways
  b.x += dx;
  if (dx && rectSolid(room, b.x, b.y, b.w, b.h)) {
    // Walking across a 1-tile gap the marine can sink a pixel or two and catch the far edge.
    // Bodies with stepUp lift over a lip that small instead of stopping dead.
    if (b.stepUp && b.vy >= 0)
      for (let k = 1; k <= 6; k++)
        if (!rectSolid(room, b.x, b.y - k, b.w, b.h)) {
          b.y -= k;
          return moveBody(b, room, 0, dy);
        }
    b.x = dx > 0 ? Math.floor((b.x + b.w - 0.001) / TILE) * TILE - b.w : (Math.floor(b.x / TILE) + 1) * TILE;
    b.vx = 0;
  }
  // up / down
  b.y += dy;
  if (dy && rectSolid(room, b.x, b.y, b.w, b.h)) {
    if (dy > 0) {
      b.y = Math.floor((b.y + b.h - 0.001) / TILE) * TILE - b.h;
      b.grounded = true; // hit a floor
    } else b.y = (Math.floor(b.y / TILE) + 1) * TILE; // hit a ceiling
    b.vy = 0;
  }
}
