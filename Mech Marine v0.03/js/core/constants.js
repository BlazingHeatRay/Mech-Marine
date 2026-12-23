/*
 * constants.js — numbers and tiny helper functions that the whole game uses.
 *
 * GAME_VERSION: the build number shown at the bottom right of the title menu. Change it for each new version.
 * TILE  : the size of one block of the level, in pixels (32 x 32).
 * VW, VH: the size of the game screen in pixels (960 x 540). Everything is drawn at this size
 *         and then stretched to fit the browser window.
 * DT    : how long one game "step" lasts, in seconds (1/60 = sixty steps per second).
 *
 * FrameClock: n = how many pictures have been shown, ms = the time between the last two, work = how much of it the game
 *         itself used, in milliseconds (set by main.js; used by room-cache.js, so background painting runs once per
 *         picture, rests after a slow one, and only does extra work when there is time to spare).
 *
 * The helpers below are small maths shortcuts used everywhere:
 *   clamp(v, a, b)     keep v between a and b
 *   approach(v, t, a)  move v toward t by at most a (used for speeding up / slowing down)
 *   ev(v)              round to an even number, so things line up with the 2-pixel art grid
 *   hsh(n)             turn any number into a "random-looking" but repeatable number. We use it
 *                      instead of Math.random() when something must look the same every time
 *                      (for example where the rocks and grass tufts go).
 */

const GAME_VERSION = "0.03";
const TILE = 32,
  VW = 960,
  VH = 540,
  DT = 1 / 60;
const FrameClock = { n: 0, ms: 0, work: 0 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const approach = (v, t, a) => (v < t ? Math.min(v + a, t) : Math.max(v - a, t));
const ev = (v) => Math.round(v / 2) * 2; // snap to the 2px art grid
const hsh = (n) => {
  n = Math.imul(n ^ (n >>> 15), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return (n ^ (n >>> 16)) >>> 0;
};
