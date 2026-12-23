/*
 * health.js — the marine's health and shield, getting hurt, dying, and the health pickups bugs drop (Dec 19 2026).
 *
 * Two layers protect him:
 *   shield   blue, on top. It soaks up hits first but only lasts a couple of them (each point of damage eats half
 *            of it). It needs no pickup: SHIELD.wait seconds after the last hit it starts to recharge on its own
 *            and is full again in under 2 seconds. A hit that breaks it spills the rest of the damage onto health.
 *   health   under the shield. Only comes back from pickups (and when he is sent back to a checkpoint).
 *            The bar is green, turns yellow at half and red at a quarter (VITALS.mid / VITALS.low).
 *
 * Damage comes in the "points" the bugs already use: a warrior chop or a hive bolt is 1, the knight's blade or
 * cannon bolt is 3. VITALS.hpPerDmg turns points into health, SHIELD.perDmg into shield.
 * After a hit he can't be hurt for a moment (VITALS.guard; shorter if the shield took it). At 0 health he goes
 * down: a burst of sparks and armour bits, a short pause, then "MARINE DOWN" and back to the last checkpoint with
 * full health and shield.
 *
 * Health pickups: a bug that dies sometimes drops one (DROPS.chance per kind; twice as likely while his health is
 * red). It pops out of the body, falls, lands and bobs on the ground for DROPS.life seconds (blinking at the end),
 * and heals DROPS.heal. He only picks it up if he is hurt, so a spare one waits for him.
 *
 * Called from game-scene.js: Health.refill(p), Health.update(game, dt), Health.drawDrops(c, r, t),
 * Health.drawShieldFx(c, p, t), Health.drawHurtFlash(p). From enemies.js: Health.hurt(game, dmg, dir) when a claw,
 * blade or bolt connects, Health.drop(game, bug) when a bug dies, Health.resetRoom(r) on entering a room.
 * The bars themselves are drawVitals() in hud.js.
 */

const VITALS = {
  hp: 100, // full health
  hpPerDmg: 10, // health lost per damage point: 10 warrior chops or bolts with no shield, a knight hit is 30
  mid: 0.5, // the bar turns yellow at half...
  low: 0.25, // ...and red at a quarter
  guard: 0.45, // seconds he can't be hurt after a hit to his health (he flickers)
  shieldGuard: 0.15, // the same after a hit the shield stopped: short, so the shield goes fast
  trail: 0.45, // the white "just lost" part of the health bar waits this long, then drains away
  downTime: 1.3, // seconds between going down and coming back at the checkpoint
};
const SHIELD = {
  max: 100,
  perDmg: 50, // shield lost per damage point: a full shield stops 2 ordinary hits, and one knight hit breaks it
  wait: 2.4, // seconds after the last hit before it starts to recharge
  rate: 60, // shield per second while recharging (empty to full in about 1.7 s)
};
const DROPS = {
  chance: { warrior: 0.3, gunner: 0.35, wasp: 0.35, knight: 0.8, bomber: 0.7 }, // odds a dead bug drops one
  lowBonus: 2, // odds are multiplied by this while his health bar is red
  heal: 25, // health it gives back
  life: 14, // seconds it lies there before it vanishes (blinking for the last 3)
  max: 8, // at most this many in a room at once
};

const Health = (() => {
  // full health and shield (new game, and back at a checkpoint after going down)
  function refill(p) {
    p.hp = p.hpTrail = VITALS.hp;
    p.shield = SHIELD.max;
    p.shieldWait = 0;
    p.shieldUp = false; // recharging right now? (for the sound and the bar's shimmer)
    p.trailWait = 0;
    p.guard = 0; // seconds he can't be hurt
    p.flicker = 0; // seconds he flickers (only after health damage)
    p.shieldHitT = 0; // the blue ripple round him after the shield takes a hit
    p.shieldBreakT = 0;
    p.hurtT = 0; // red flash at the screen edges
    p.healT = 0; // bright flash on the bar after a pickup
    p.barHitT = 0; // health bar shakes after a hit
    p.shieldBarHitT = 0;
    p.downT = 0;
  }
  const frac = (p) => p.hp / VITALS.hp;

  // A claw, blade or bolt connects. Returns true if it did damage (false while he is guarded or already down).
  function hurt(game, dmg, dir) {
    const p = game.p;
    if (p.downT > 0 || p.guard > 0 || p.hp <= 0) return false;
    let left = dmg;
    const cx = p.x + p.w / 2,
      cy = p.y + p.h * 0.45;
    if (p.shield > 0) {
      const used = Math.min(p.shield, left * SHIELD.perDmg);
      p.shield -= used;
      left -= used / SHIELD.perDmg;
      if (left < 0.001) left = 0;
      p.shieldHitT = 0.3;
      p.shieldBarHitT = 0.25;
      const broke = p.shield <= 0;
      if (broke) {
        p.shield = 0;
        p.shieldBreakT = 0.45;
        Sfx.play("shieldBreak");
        game.shake = Math.max(game.shake, 0.12);
      } else Sfx.play("shieldHit", Math.min(1, dmg / 2));
      // blue sparks off the shield, more when it shatters
      for (let k = 0; k < (broke ? 30 : 12); k++) {
        const a = Math.random() * 6.283,
          sp = (broke ? 140 : 80) + Math.random() * (broke ? 260 : 160);
        game.fx.push({
          x: cx + Math.cos(a) * 26,
          y: cy + Math.sin(a) * 34,
          vx: Math.cos(a) * sp - dir * 40,
          vy: Math.sin(a) * sp - 40,
          a: 0,
          life: 0.25 + Math.random() * (broke ? 0.35 : 0.2),
          s: broke && k % 3 === 0 ? 4 : 2,
          g: broke ? 0.6 : 0.2,
          c: k % 3 ? "#5fb4ff" : "#e0f4ff",
        });
      }
    }
    p.shieldWait = SHIELD.wait; // any hit restarts the recharge countdown
    p.shieldUp = false;
    if (left > 0) {
      p.hp = Math.max(0, p.hp - left * VITALS.hpPerDmg);
      p.trailWait = VITALS.trail;
      p.guard = VITALS.guard;
      p.flicker = VITALS.guard;
      p.hurtT = 0.35;
      p.barHitT = 0.3;
      Sfx.play("hurt", Math.min(1, left / 2));
      if (p.hp <= 0) down(game);
    } else p.guard = VITALS.shieldGuard;
    return true;
  }

  // health gone: he blows apart in sparks and armour bits; update() sends him to the checkpoint afterwards
  function down(game) {
    const p = game.p;
    p.downT = VITALS.downTime;
    p.dashT = p.slam = 0;
    if (typeof Rifle !== "undefined" && Rifle.cancel) Rifle.cancel(game);
    game.shake = Math.max(game.shake, 0.4);
    Sfx.play("marineDown");
    const cx = p.x + p.w / 2,
      cy = p.y + p.h / 2;
    for (let k = 0; k < 60; k++) {
      const a = Math.random() * 6.283,
        sp = 80 + Math.random() * 380,
        bit = k % 4 === 0;
      game.fx.push({
        x: cx + (Math.random() - 0.5) * 20,
        y: cy + (Math.random() - 0.5) * 36,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 160,
        a: 0,
        life: 0.5 + Math.random() * 0.9,
        s: bit ? 6 : k % 3 ? 2 : 4,
        g: 1,
        c: bit ? ["#3e7a3a", "#5d9a4e", "#7d8784"][k % 3] : k % 2 ? "#ffb347" : "#ff5c3c",
      });
    }
  }

  // one step: shield recharge, the health bar's white trail, timers, and pickups
  function update(game, dt) {
    const p = game.p;
    p.guard = Math.max(0, p.guard - dt);
    p.flicker = Math.max(0, p.flicker - dt);
    for (const k of ["shieldHitT", "shieldBreakT", "hurtT", "healT", "barHitT", "shieldBarHitT"])
      p[k] = Math.max(0, p[k] - dt);
    // shield: wait, then recharge on its own
    if (p.shieldWait > 0) p.shieldWait = Math.max(0, p.shieldWait - dt);
    else if (p.shield < SHIELD.max && p.hp > 0) {
      if (!p.shieldUp) {
        p.shieldUp = true;
        Sfx.play("shieldUp");
      }
      p.shield = Math.min(SHIELD.max, p.shield + SHIELD.rate * dt);
      if (p.shield >= SHIELD.max) {
        p.shieldUp = false;
        Sfx.play("shieldFull");
      }
    }
    // the white part of the health bar (what the last hit took) waits, then drains down to the real value
    if (p.hpTrail < p.hp) p.hpTrail = p.hp;
    else if (p.trailWait > 0) p.trailWait -= dt;
    else p.hpTrail = Math.max(p.hp, p.hpTrail - 80 * dt);
    updateDrops(game, dt);
  }

  // ===== Health pickups =====
  // vx = which way it pops out (nothing = at random)
  function drop(game, bug, vx) {
    const r = game.room,
      p = game.p,
      kind = bug.home.kind;
    let odds = DROPS.chance[kind] ?? 0.3;
    if (frac(p) <= VITALS.low) odds *= DROPS.lowBonus;
    if (Math.random() >= odds) return;
    const list = r.drops || (r.drops = []);
    if (list.length >= DROPS.max) list.shift();
    list.push({
      x: bug.x + bug.w / 2 - 10,
      y: bug.y + bug.h / 2 - 10,
      w: 20,
      h: 20,
      vx: vx ?? (Math.random() - 0.5) * 120,
      vy: vx ? -430 : -320,
      grounded: false,
      t: 0,
      seed: Math.random() * 10,
    });
  }
  function updateDrops(game, dt) {
    const r = game.room,
      p = game.p;
    if (!r.drops || !r.drops.length) return;
    for (const d of r.drops) {
      d.t += dt;
      if (!d.grounded || !rectSolid(r, d.x, d.y + d.h, d.w, 2)) {
        d.grounded = false;
        d.vy = Math.min(d.vy + 1400 * dt, 700);
        moveBody(d, r, d.vx * dt, d.vy * dt);
        if (d.grounded) d.vx = 0;
      }
      if (d.grounded) d.vx *= Math.pow(0.001, dt);
      // picked up only when he is hurt, so a spare one waits for him
      if (
        p.hp < VITALS.hp &&
        p.downT <= 0 &&
        d.t > 0.25 &&
        p.x < d.x + d.w + 6 &&
        p.x + p.w > d.x - 6 &&
        p.y < d.y + d.h + 6 &&
        p.y + p.h > d.y - 6
      ) {
        d.taken = true;
        p.hp = Math.min(VITALS.hp, p.hp + DROPS.heal);
        p.healT = 0.5;
        Sfx.play("heal");
        for (let k = 0; k < 16; k++) {
          const a = Math.random() * 6.283,
            sp = 40 + Math.random() * 140;
          game.fx.push({
            x: d.x + 10,
            y: d.y + 10,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 60,
            a: 0,
            life: 0.4 + Math.random() * 0.3,
            s: k % 3 ? 2 : 4,
            c: k % 2 ? "#7dff8f" : "#e0ffe4",
          });
        }
      }
    }
    r.drops = r.drops.filter((d) => !d.taken && d.t < DROPS.life);
  }
  function resetRoom(r) {
    r.drops = [];
  }

  // A health pickup: a small dark canister with a green plus on it, glowing and bobbing.
  function drawDrops(c, r, t) {
    for (const d of r.drops || []) {
      const left = DROPS.life - d.t;
      if (left < 3 && Math.floor(d.t * 10) % 2) continue; // blinks before it vanishes
      const bob = d.grounded ? Math.round(Math.sin(t * 3 + d.seed) * 2) * 2 - 4 : 0,
        x = ev(d.x),
        y = ev(d.y + bob),
        gl = 0.14 + 0.08 * Math.sin(t * 5 + d.seed);
      c.fillStyle = `rgba(90,255,120,${gl})`; // stepped glow
      c.fillRect(x - 10, y - 10, 40, 40);
      c.fillStyle = `rgba(120,255,140,${gl * 1.4})`;
      c.fillRect(x - 4, y - 4, 28, 28);
      c.fillStyle = "#0b120d"; // canister
      c.fillRect(x, y, 20, 20);
      c.fillStyle = "#3a4440";
      c.fillRect(x + 2, y + 2, 16, 16);
      c.fillStyle = "#5c6864";
      c.fillRect(x + 2, y + 2, 16, 2);
      c.fillStyle = "#0b120d"; // the plus: dark outline, green, a light top edge
      c.fillRect(x + 7, y + 3, 6, 14);
      c.fillRect(x + 3, y + 7, 14, 6);
      c.fillStyle = Math.sin(t * 6 + d.seed) > 0 ? "#7dff8f" : "#55e070";
      c.fillRect(x + 8, y + 4, 4, 12);
      c.fillRect(x + 4, y + 8, 12, 4);
      c.fillStyle = "#e0ffe4";
      c.fillRect(x + 8, y + 4, 2, 2);
      c.fillRect(x + 4, y + 8, 2, 2);
      if (d.grounded) {
        c.fillStyle = "rgba(0,0,0,.35)"; // shadow on the ground
        c.fillRect(ev(d.x) + 2, ev(d.y) + 20, 16, 2);
      }
    }
  }

  // The shield's ripple: a ring of blue blocks round him after a hit, a bigger burst when it breaks,
  // and a faint shimmer climbing over him while it recharges.
  function drawShieldFx(c, p, t) {
    const cx = p.x + p.w / 2,
      cy = p.y + p.h / 2 - 4;
    c.save();
    c.globalCompositeOperation = "lighter";
    const ring = (rx, ry, a, col, step) => {
      c.fillStyle = col;
      c.globalAlpha = a;
      for (let k = 0; k < 40; k++) {
        const ang = (k / 40) * 6.283 + t * 1.5;
        c.fillRect(ev(cx + Math.cos(ang) * rx) - step / 2, ev(cy + Math.sin(ang) * ry) - step / 2, step, step);
      }
    };
    if (p.shieldHitT > 0) {
      const k = p.shieldHitT / 0.3;
      ring(30 + (1 - k) * 6, 40 + (1 - k) * 6, 0.8 * k, "#5fb4ff", 4);
      ring(26, 36, 0.35 * k, "#e0f4ff", 2);
      c.globalAlpha = 0.12 * k;
      c.fillStyle = "#4aa0ff";
      c.fillRect(ev(cx - 26), ev(cy - 36), 52, 72);
    }
    if (p.shieldBreakT > 0) {
      const k = p.shieldBreakT / 0.45;
      ring(30 + (1 - k) * 40, 40 + (1 - k) * 40, k, "#9fd6ff", 4);
    }
    if (p.shieldUp) {
      // a band of light sweeping up over him
      const band = (t * 2.2) % 1,
        y = ev(p.y + p.h - band * (p.h + 8));
      c.globalAlpha = 0.35;
      c.fillStyle = "#5fb4ff";
      c.fillRect(ev(p.x - 6), y, p.w + 12, 2);
      c.globalAlpha = 0.15;
      c.fillRect(ev(p.x - 6), y + 2, p.w + 12, 4);
    }
    c.restore();
  }

  // Red at the screen edges after a hit to his health; a slow red pulse while his health is red.
  function drawHurtFlash(p, t) {
    let a = p.hurtT > 0 ? (p.hurtT / 0.35) * 0.5 : 0;
    if (p.hp > 0 && frac(p) <= VITALS.low) a = Math.max(a, 0.12 + 0.1 * Math.sin(t * 5));
    if (a <= 0.01) return;
    ctx.save();
    for (let k = 0; k < 4; k++) {
      const w = 8 + k * 8;
      ctx.fillStyle = `rgba(200,20,20,${a * (1 - k * 0.22) * 0.5})`;
      ctx.fillRect(0, 0, VW, w);
      ctx.fillRect(0, VH - w, VW, w);
      ctx.fillRect(0, 0, w, VH);
      ctx.fillRect(VW - w, 0, w, VH);
    }
    ctx.restore();
  }

  return { refill, hurt, update, drop, resetRoom, drawDrops, drawShieldFx, drawHurtFlash, frac };
})();
