/*
 * tuning.js — ALL the numbers that control how the marine moves. Change these to change the "feel".
 * Speeds are in pixels per second; times are in seconds. One tile is 32 pixels.
 *
 *   RUN      top running speed
 *   JUMP     upward speed at the start of a jump (a full jump rises about 5.5 tiles)
 *   GRAV     gravity: how fast falling speed builds up
 *   MAXFALL  the fastest you can fall
 *   SLIDE    the fastest you slide down a wall while holding toward it
 *   WALLKICK how hard a wall jump pushes you away from the wall
 *   WALLSTICK after you let go of the wall's direction (or press away), how long he still holds on before he drops off
 *   WALLGRACE after he has left a wall, how long a jump press still counts as a wall jump
 *   COYOTE   grace time after running off a ledge when you can still jump
 *   BUFFER   if you press jump slightly before landing, the jump still happens within this time
 *   DASH / DASHT / DASHCD   jet dash speed, how long it lasts, and the wait before the next one
 *
 *   SLAM / SLAMWAIT / RECOVER   ground slam: falling speed (keep under 1900 so he can't pass through a floor), the short
 *                             hang before he drops, and how long he takes to get back up after hitting the ground
 *
 * Tip: JUMP and GRAV are linked. Jump height = JUMP*JUMP / (2*GRAV). Time to the top = JUMP / GRAV.
 * If you change one, check the gaps in the levels still work (see claude/room-file-format.md).
 */

const RUN = 265,
  JUMP = 1040,
  GRAV = 2930,
  MAXFALL = 800,
  SLIDE = 90,
  WALLKICK = 250,
  WALLSTICK = 0.18,
  WALLGRACE = 0.1,
  COYOTE = 0.1,
  BUFFER = 0.12;
const DASH = 720,
  DASHT = 0.17,
  DASHCD = 0.4; // jet dash: speed, duration, cooldown (one dash per jump in the air)
// Ceilings: SKYSOFT = how close (pixels) to the invisible sky barrier his rise starts to ease off, SKYEASE = how hard it
// eases (pixels/s/s; keep it above GRAV, so the ease takes over smoothly from gravity). He glides to a stop under it instead of bonking. CORNER = how many pixels a jump that clips the
// corner of a ceiling is nudged sideways around it instead of being stopped (as in Celeste).
const SKYSOFT = 160,
  SKYEASE = 4000,
  CORNER = 8;
const SLAM = 1500,
  SLAMWAIT = 0.06,
  RECOVER = 0.42; // ground slam (Down + dash in the air; uses up the air dash)
