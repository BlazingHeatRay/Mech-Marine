/*
 * player-movement.js — moves the marine every game step: running, jumping, wall sliding,
 * wall jumping, the jet dash, the dash attack, the ground slam, the claw lunge and riding platforms.
 *
 * newPlayer()     makes a fresh player (position, speed, abilities)
 * updatePlayer()  reads the controls and moves the player one step (1/60 of a second)
 *
 * Press Down (or Down + Jump) on a platform to drop through it (not on cargo pads: falling off those can be deadly).
 *
 * The rough order each step:
 *   1. ride a moving platform if standing on one
 *   2. start a dash or a claw attack if pressed
 *   3. speed up / slow down toward the direction held
 *   4. jump (from the ground, from a wall, or a double jump)
 *   5. apply gravity, then move and collide with the level (collision.js)
 * All the numbers come from tuning.js.
 */

// Makes a new player. "abil" lists the abilities they have, e.g. { wallJump: false, doubleJump: false, dash: true }.
function newPlayer(abil) {
  return {
    x: 0, // left edge, in pixels
    y: 0, // top edge, in pixels
    w: Marine.W, // hitbox width (28 px)
    h: Marine.H, // hitbox height (52 px)
    vx: 0, // speed left/right (pixels per second; negative = left)
    vy: 0, // speed up/down (negative = up)
    face: 1, // which way the marine faces: 1 = right, -1 = left
    grounded: false, // standing on something?
    coyote: 0, // time left to still jump after running off a ledge
    buffer: 0, // time left on a jump press that hasn't happened yet
    lock: 0, // time left where the controls can't steer (right after a wall jump)
    wall: 0, // touching a wall in the air: -1 = wall on the left, 1 = on the right, 0 = none
    cling: false, // holding on to a wall he can grip (sliding slowly)
    stick: 0, // time left holding on after the controls let go of the wall
    wallSide: 0, // the last wall he could jump from: -1 left, 1 right
    wallT: 0, // time left to still wall jump after leaving that wall
    jumps: 0, // extra mid-air jumps left (double jump)
    abil,
    dashT: 0, // time left in the current dash
    dashCd: 0, // time until another dash is allowed
    airDash: 1, // dashes left before touching the ground (or gripping a wall) again
    slam: 0, // ground slam: 0 = no, otherwise how long he has been diving
    recT: 0, // time left getting back up after a ground slam (the controls wait)
    jetT: 0, // how long the jump-jet flames still show (drawing only)
    stepUp: true, // may lift over tiny lips (see moveBody in collision.js)
  };
}

// Moves the player one game step. p = the player, room = the current room, dt = step length in seconds.
function updatePlayer(p, room, dt) {
  // dir is -1 when holding left, 1 when holding right, 0 for neither (or both)
  const dir = (Input.held("right") ? 1 : 0) - (Input.held("left") ? 1 : 0),
    held = Input.held("jump");
  Marine.aim(p, Input.held("up"), Input.held("down"), dir); // the rifle points where the arrow keys say

  // --- 1. Moving platforms ---
  Mech.carry(p, room.plats, (dx, dy) => moveBody(p, room, dx, dy)); // ride a moving platform
  p.carryVx = p.plat ? p.plat.dx / dt : p.grounded || p.wall ? 0 : p.carryVx || 0; // jump off a ferry and you keep drifting with it

  // --- count down the timers ---
  p.lock = Math.max(0, p.lock - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.jetT = Math.max(0, p.jetT - dt);
  if (p.grounded) p.airDash = 1;
  p.dropT = Math.max(0, (p.dropT || 0) - dt);
  p.cling = false; // worked out again below
  if (p.grounded || p.dashT > 0 || p.slam || p.recT > 0) p.stick = p.wallT = 0;

  // --- Getting back up after a ground slam: he stays put and only a jump press near the end is remembered ---
  if (p.recT > 0) {
    p.recT -= dt;
    p.vx = 0;
    p.wall = 0;
    p.grip = false;
    p.buffer = Input.hit("jump") ? BUFFER : p.buffer - dt;
    p.vy = Math.min(p.vy + GRAV * dt, MAXFALL);
    p.grounded = false;
    const pb = p.y + p.h;
    moveBody(p, room, 0, p.vy * dt);
    Mech.land(p, room.plats, pb);
    return;
  }

  // --- Drop down through a platform: press Down (or Down + Jump) while standing on one ---
  let dropped = false;
  if (
    p.plat &&
    !p.plat.noDrop &&
    p.dashT <= 0 &&
    (Input.hit("down") || (Input.held("down") && Input.hit("jump")))
  ) {
    p.dropPl = p.plat; // this platform lets you fall through it for a moment
    p.dropT = 0.3;
    p.plat = null;
    p.grounded = false;
    p.coyote = 0;
    p.y += 2;
    p.vy = Math.max(p.vy, 80);
    dropped = true;
  }

  // --- 2. Start a jet dash or a claw attack ---
  if (p.abil.dash && Input.hit("dash") && p.dashT <= 0 && p.dashCd <= 0 && (p.grounded || p.airDash > 0)) {
    if (Input.held("down") && !p.grounded) {
      // Down + dash in the air: ground slam instead of a sideways dash
      p.slam = dt;
      p.airDash--;
      p.dashCd = DASHCD;
      p.atk = null;
      p.vx = p.carryVx = p.lock = p.jetT = 0;
    } else {
      // jet dash: the way you're moving, else the way you face
      p.dashDir = dir || p.face;
      p.face = p.dashDir;
      p.dashT = DASHT;
      p.carryVx = 0;
      p.dashCd = DASHCD;
      if (!p.grounded) p.airDash--;
      const early = p.atk && p.atk.t < 0.1; // claws pressed a moment before the dash: that counts as "together"
      p.atk = null;
      if (early) Marine.attack(p, "x", p.dashDir);
    }
  }
  // Dash attack: claws during a dash (or just as it ends) become one much bigger slash straight ahead
  if (Input.hit("melee") && !p.atk && !p.slam && (p.dashT > 0 || p.dashCd > DASHCD - DASHT - 0.07)) {
    Marine.attack(p, "x", p.dashDir);
  } else if (Input.hit("melee") && !p.atk && p.dashT <= 0 && !p.slam) {
    // claw attack: up, down (in the air only) or forward (the way you press, else the way you face)
    const d = Input.held("up") ? "u" : Input.held("down") && !p.grounded ? "d" : "f";
    Marine.attack(p, d, d === "f" && dir ? dir : p.face);
    if (d === "d") p.vy = Math.min(p.vy, -60);
  }
  if (p.atk && p.atk.dir === "f" && !p.atk.lunge && Marine.phase(p) >= 1) {
    p.atk.lunge = 1;
    p.vx += p.atk.face * (p.grounded ? 200 : 90);
  } // step into the forward slash

  // While dashing: fly in a straight line at DASH speed and skip everything below (no gravity, no steering)
  if (p.dashT > 0) {
    p.dashT -= dt;
    p.vx = p.dashDir * DASH * (0.623 + 0.9 * Math.max(0, p.dashT / DASHT)); // hits hardest at the start, eases off; covers the same distance as a steady DASH speed
    p.vy = 0;
    p.grounded = false; // straight line, no gravity
    moveBody(p, room, p.vx * dt, 0);
    const pb = p.y + p.h;
    if (rectSolid(room, p.x, p.y + p.h, p.w, 1)) moveBody(p, room, 0, 0.5);
    Mech.land(p, room.plats, pb); // hug the ground, but don't sink over gaps
    if (p.dashT <= 0) p.vx = p.dashDir * RUN;
    return;
  }

  // Ground slam: hang for an instant, then straight down at SLAM speed until something solid stops him
  if (p.slam) {
    p.slam += dt;
    p.vx = 0;
    p.wall = 0;
    p.grip = false;
    p.vy = p.slam < SLAMWAIT ? 0 : SLAM;
    const pb = p.y + p.h;
    moveBody(p, room, 0, p.vy * dt);
    Mech.land(p, room.plats, pb);
    if (p.grounded) {
      p.slam = 0;
      p.slamHit = true; // marine-sprite.js answers with the shockwave and the sound
      p.recT = RECOVER;
      p.buffer = 0;
    }
    return;
  }

  // --- 3. Running: speed up toward the held direction (quicker on the ground than in the air) ---
  if (dir && !p.lock) p.face = dir;
  if (p.atk) p.face = p.atk.face; // locked to the slash until it ends
  if (!p.lock) p.vx = approach(p.vx, dir * RUN, (p.grounded ? 3000 : 1800) * dt);
  p.coyote = p.grounded ? COYOTE : p.coyote - dt;
  if (p.grounded) p.jumps = p.abil.doubleJump ? 1 : 0;
  p.buffer = Input.hit("jump") && !dropped ? BUFFER : p.buffer - dt; // (down + jump drops instead of jumping)

  // Is the marine in the air and pressed against a wall? Is that wall a vine grip wall?
  p.wall = 0;
  p.grip = false;
  if (!p.grounded) {
    if (rectRock(room, p.x - 1, p.y, 1, p.h)) p.wall = -1; // (no clinging to the invisible sky barrier)
    else if (rectRock(room, p.x + p.w, p.y, 1, p.h)) p.wall = 1;
    if (p.wall) p.grip = gripAt(room, p.wall < 0 ? p.x - 1 : p.x + p.w, p.y, p.h);
  }
  const canWall = p.abil.wallJump || p.grip; // the upgrade works on every wall; vine walls work for anyone
  if (p.wall && canWall) {
    p.wallSide = p.wall;
    p.wallT = WALLGRACE;
    if (dir === p.wall) {
      // Holding on to a wall you can grip recharges the air dash, just like landing does.
      // (Vine walls always count; every other wall only counts once you have the wall-grip upgrade.)
      p.airDash = 1;
      p.cling = true;
      p.stick = p.vy > 0 ? WALLSTICK : 0; // sliding: from here he holds on for a moment after you let go
    } else if (p.stick > 0) {
      // Let go, or already pressing toward the other wall: he stays put for WALLSTICK seconds, so there is time to
      // press jump and hop across. Without this he peeled off the wall before the jump came.
      p.stick -= dt;
      p.cling = true;
      p.vx = 0;
    }
  } else {
    p.stick = 0;
    p.wallT = Math.max(0, p.wallT - dt);
  }

  // --- 4. Jumping. Order matters: a ground jump (incl. coyote time) first, then a wall jump
  // (incl. just after leaving the wall), then a double jump ---
  if (p.buffer > 0) {
    if (p.coyote > 0) {
      p.vy = -JUMP;
      p.coyote = 0;
      p.buffer = 0;
      p.jetT = 0.32;
    } // jetT: how long the jump jets fire
    else if (p.wallT > 0) {
      p.vy = -JUMP;
      p.vx = -p.wallSide * WALLKICK;
      p.face = -p.wallSide;
      p.wallT = p.stick = 0;
      p.cling = false;
      p.airDash = 1; // kicking off a wall recharges the air dash too
      p.lock = 0.16;
      p.buffer = 0;
      p.jetT = 0.32;
    } else if (p.jumps > 0) {
      p.vy = -JUMP;
      p.jumps--;
      p.buffer = 0;
      p.jetT = 0.32;
    }
  }

  // --- 5. Gravity. Letting go of jump while rising pulls you down 2.2x harder, so a tap gives a small hop ---
  p.vy += GRAV * dt * (p.vy < 0 && !held ? 2.2 : 1); // release jump early = shorter hop
  if (p.cling && p.vy > 0) p.vy = Math.min(p.vy, SLIDE); // sliding down a wall: fall slowly
  p.vy = Math.min(p.vy, MAXFALL);
  if (p.atk && p.atk.dir === "d" && Marine.phase(p) < 2) p.vy = Math.min(p.vy, 120); // brief hang while the down-slash winds up and strikes

  // Soft sky ceiling: rising toward the invisible barrier, he eases to a stop just under it (no bonk, no thud).
  if (p.vy < 0) {
    const d = skyAbove(room, p.x, p.w, p.y, SKYSOFT);
    if (d < SKYSOFT) p.vy = Math.max(p.vy, -Math.sqrt(2 * SKYEASE * d));
  }

  // Move: sideways first, then up/down. moveBody sets grounded again if we land on the floor.
  p.grounded = false;
  moveBody(p, room, (p.vx + (p.plat ? 0 : p.carryVx)) * dt, 0);
  const pb = p.y + p.h;
  // Corner correction: a jump that only clips the corner of a ceiling slides around it instead of stopping dead.
  if (p.vy < 0 && rectSolid(room, p.x, p.y + p.vy * dt, p.w, p.h))
    for (let k = 1; k <= CORNER; k++) {
      const s = [-1, 1].find((s) => !rectSolid(room, p.x + s * k, p.y + p.vy * dt, p.w, p.h) && !rectSolid(room, p.x + s * k, p.y, p.w, p.h));
      if (s) {
        p.x += s * k;
        break;
      }
    }
  moveBody(p, room, 0, p.vy * dt);
  Mech.land(p, room.plats, pb); // one-way landing on platforms
}
