/*
 * energy-rifle.js — the marine's energy rifle: blue plasma shots and the charged blast.
 *
 *   Tap fire      one bolt of blue plasma, straight out of the barrel, wherever the rifle points.
 *   Hold fire     the rifle charges (a blue glow gathers at the muzzle and the coil rings on the rifle light up
 *                 one by one). Fully charged, the glow turns white and pulses.
 *   Let go        when fully charged: a big plasma ball that does much more damage, bursts on the first bug
 *                 it hits and kicks the camera. Let go any earlier: a normal plasma shot (as in Mega Man and
 *                 Metroid, a release always fires something).
 *
 * Why shots leave on RELEASE (Dec 19): a hold must not fire a small shot first, and the game can't know at the
 * press whether you will tap or hold. So the only delay left is how long your finger is on the button (a tap is
 * roughly 0.1-0.15 s). Tricks from INVERSUS (Ryan Juckett, "Reducing perceived attack delay in INVERSUS") and
 * Mega Man make it feel as close to instant as possible:
 *   1. Every release fires at once, at any charge level below full: no dead zone, no fizzle.
 *   2. Press point correction: on a quick tap the shot leaves from where the muzzle was when you PRESSED, across
 *      the line of fire (so jumping or falling during the tap doesn't shift your aim). Full correction for taps up
 *      to RIFLE.snap[0] s, fading out by RIFLE.snap[1] s.
 *   3. Buffered shots: a tap let go during the fire-rate cooldown or mid-slash isn't lost; it fires the moment the
 *      rifle is free (within RIFLE.buffer s).
 *   4. The charge glow and whine only start after RIFLE.chargeDelay, so ordinary taps don't flash or whine.
 *
 * Fire keys: C, J or left click (phone: the FIRE button). The rifle can't fire during a claw attack or a
 * ground slam, but the charge keeps building while you hold the button.
 *
 * Where to change things:
 *   RIFLE below ............. speeds, damage, fire rate and charge time
 *   drawBolt() / drawBall() . how the shots look (the charged ball is blue with hints of purple: PURPLE)
 *   SCORCH .................. the burn marks shots leave on walls and floors, and the dirt they kick up
 *   SOUNDS.zap / blast / charge / charged / fizz in js/audio/sfx.js ... how they sound
 * The muzzle's position comes from the marine's own arm (Marine.muzzle() in marine-sprite.js), so shots
 * always leave the end of the barrel, whichever way he aims.
 */

const RIFLE = {
  speed: 900, // basic shot speed (pixels per second)
  life: 0.75, // seconds a basic shot flies before it fades (about 21 tiles)
  cooldown: 0.16, // seconds between basic shots (about 6 a second if you tap fast)
  damage: 1, // basic shot damage (a hive warrior takes 2, the knight 6)
  chargeDelay: 0.15, // the charge glow and whine start after this long held (so taps stay clean)
  chargeTime: 1.85, // then this long to fill up (full charge 2 seconds after pressing)
  snap: [0.11, 0.19], // press point correction: full for taps up to 0.11 s, gone by 0.19 s (INVERSUS's numbers)
  buffer: 0.25, // a shot that can't leave yet (cooldown, mid-slash) waits this long for the rifle to be free
  bigSpeed: 640, // charged blast speed
  bigLife: 1.3,
  bigDamage: 4, // kills a warrior, gunner or wasp outright; the knight survives one
  bigSize: 15, // radius of the charged ball, pixels
  heat: 0.045, // barrel heat per shot (a charged blast adds heat * 6); its prongs glow dull red when hot,
  cool: 0.08, //  much more faintly than the machine gun. Heat lost per second.
  reach: 10, // shots also count this many pixels above a bug's body box (over its spikes), so a level shot
  //            from the marine's chest still hits the small bugs standing on the same floor
};

// Scorch marks: how big (pixels along the surface, and how deep into it), how long they stay, and how many at once.
const SCORCH = { small: [12, 8], big: [26, 16], stay: 10, fade: 2, max: 40, glow: 1.2 };

const Rifle = (() => {
  const BLUE = ["#ffffff", "#bff0ff", "#5fc8ff", "#2a7dff", "#1a3fb8"]; // white core out to deep blue
  const PURPLE = ["#f6e6ff", "#d9a6ff", "#b06cff", "#7f3cf0", "#4a1aa8"]; // the charged blast's purple edge
  const pick = (a) => a[(Math.random() * a.length) | 0];
  let shots = [],
    flashes = [], // muzzle flashes and impact bursts: { x, y, r, a, life, big }
    scorches = []; // burn marks: { x, y, img, ox, oy, a, embers }

  // ===== Firing =====
  // fire one shot. off = [x, y] nudge to the start point (the press point correction)
  function spawn(game, big, off = [0, 0]) {
    const p = game.p;
    p.aimA = p.aimT || 0; // the arm snaps to the shot's direction, like Super Metroid
    const m = Marine.muzzle(p, p.aimA),
      sp = big ? RIFLE.bigSpeed : RIFLE.speed;
    m.x += off[0];
    m.y += off[1];
    shots.push({
      x: m.x,
      y: m.y,
      vx: m.dx * sp,
      vy: m.dy * sp,
      a: 0,
      life: big ? RIFLE.bigLife : RIFLE.life,
      big,
      dmg: big ? RIFLE.bigDamage : RIFLE.damage,
      hit: new Set(), // bugs this shot already struck
    });
    flashes.push({ x: m.x, y: m.y, r: big ? 26 : 11, a: 0, life: big ? 0.16 : 0.07, big, purple: big });
    p.gunKick = big ? 1 : 0.45; // the rifle arm jolts back
    p.rheat = Math.min(1, (p.rheat || 0) + RIFLE.heat * (big ? 6 : 1));
    if (big) {
      p.kick = { x: -m.dx * 16, y: -m.dy * 16, shake: 0.18 };
      for (let k = 0; k < 26; k++) {
        const an = Math.atan2(m.dy, m.dx) + (Math.random() - 0.5) * 1.6,
          v = 80 + Math.random() * 340;
        game.fx.push({
          x: m.x,
          y: m.y,
          vx: Math.cos(an) * v,
          vy: Math.sin(an) * v,
          a: 0,
          life: 0.2 + Math.random() * 0.25,
          s: Math.random() < 0.3 ? 4 : 2,
          c: Math.random() < 0.35 ? PURPLE[1 + ((Math.random() * 3) | 0)] : BLUE[(Math.random() * 4) | 0],
        });
      }
      Sfx.play("blast");
    } else Sfx.play("zap");
    // fired with the barrel already inside a wall: burst on the spot
    const r = game.room;
    if (rockAt(r, Math.floor(m.x / TILE), Math.floor(m.y / TILE))) {
      const s = shots[shots.length - 1];
      burst(game, s, ...facing(s)); // the barrel was already inside a wall: burst on the spot
    }
  }
  // the surface a shot is facing when it has no better clue: the side it is travelling toward, flipped
  const facing = (s) => (Math.abs(s.vx) > Math.abs(s.vy) ? [-Math.sign(s.vx), 0] : [0, -Math.sign(s.vy)]);
  // a shot ends: a puff of sparks where it struck. (nx, ny) = the way the struck surface faces, when it hit terrain:
  // then it also leaves a scorch mark and kicks up bits of the ground.
  function burst(game, s, nx, ny) {
    s.life = 0;
    flashes.push({ x: s.x, y: s.y, r: s.big ? 30 : 12, a: 0, life: s.big ? 0.2 : 0.09, big: s.big, purple: s.big });
    const n = s.big ? 22 : 8;
    for (let k = 0; k < n; k++) {
      const an = Math.random() * 6.283,
        v = (s.big ? 120 : 60) + Math.random() * (s.big ? 300 : 160);
      game.fx.push({
        x: s.x,
        y: s.y,
        vx: Math.cos(an) * v - s.vx * 0.15,
        vy: Math.sin(an) * v - s.vy * 0.15,
        a: 0,
        life: 0.15 + Math.random() * (s.big ? 0.35 : 0.2),
        s: Math.random() < 0.3 ? 4 : 2,
        g: 0.2,
        c: s.big && Math.random() < 0.35 ? pick(PURPLE.slice(1, 4)) : BLUE[1 + ((Math.random() * 3) | 0)],
      });
    }
    if (nx !== undefined) {
      scorch(game.room, s.x, s.y, nx, ny, s.big);
      kick(game, s.x, s.y, nx, ny, s.big);
      Flora.burn(game, s.x, s.y, s.big); // chars and burns away grass, ferns and vines near the hit (flora.js)
    }
    if (s.big) game.shake = Math.max(game.shake, 0.14);
    Sfx.play("fizz");
  }

  // ===== Scorch marks and kicked-up ground =====
  // A burn mark is painted once into a small image: a blackened oval spread along the surface, only on solid ground
  // (so it never hangs in the air past a corner), ragged at the edge. Hot embers glow on it and cool down.
  // size = [along, deep] for something that isn't the rifle (the bomber's goo): its embers start out amber.
  function scorch(r, x, y, nx, ny, big, size0) {
    const [along, deep] = size0 || (big ? SCORCH.big : SCORCH.small),
      R = along + 4,
      size = R * 2,
      c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d"),
      x0 = Math.round((x - R) / 2) * 2,
      y0 = Math.round((y - R) / 2) * 2,
      embers = [];
    for (let py = 0; py < size; py += 2)
      for (let px = 0; px < size; px += 2) {
        const wx = x0 + px + 1,
          wy = y0 + py + 1;
        if (!rockAt(r, Math.floor(wx / TILE), Math.floor(wy / TILE))) continue;
        const dx = wx - x,
          dy = wy - y,
          inward = -(dx * nx + dy * ny), // how far into the surface
          side = dx * ny - dy * nx, // how far along it
          d = Math.hypot(side / along, Math.max(0, inward) / deep) + (Math.random() - 0.5) * 0.3;
        if (d > 1) continue;
        g.fillStyle = d < 0.45 ? "rgba(6,4,4,.9)" : d < 0.75 ? "rgba(14,10,8,.65)" : "rgba(24,18,12,.35)";
        g.fillRect(px, py, 2, 2);
        if (d < 0.7 && Math.random() < (big ? 0.22 : 0.3)) embers.push([px, py]);
      }
    scorches.push({ img: c, x: x0, y: y0, a: 0, embers, big, amber: !!size0 });
    if (scorches.length > SCORCH.max) scorches.shift();
  }
  // the colour of the ground just inside the surface, read from the room's painted terrain
  function groundColours(r, x, y, nx, ny) {
    const out = [];
    try {
      const g = r.art.canvas.getContext("2d");
      for (let k = 0; k < 4; k++) {
        const d = g.getImageData(
          Math.round(x - nx * (3 + k * 3) + (Math.random() - 0.5) * 10),
          Math.round(y - ny * (3 + k * 3) + (Math.random() - 0.5) * 10),
          1,
          1
        ).data;
        if (d[3] > 0) out.push(`rgb(${d[0]},${d[1]},${d[2]})`);
      }
    } catch (e) {}
    return out.length ? out : r.theme === "hive" ? ["#58606a", "#7c858b", "#3e464c"] : ["#4a3a26", "#6b5434", "#3b5a2a"];
  }
  // clods and grit thrown out of the surface, and a puff of dust drifting off it
  // scale: fewer and smaller bits (the machine gun and shotgun use this for their bullets, scale below 1)
  function kick(game, x, y, nx, ny, big, scale = 1) {
    const cols = groundColours(game.room, x, y, nx, ny),
      n = Math.max(1, Math.round((big ? 26 : 9) * scale)),
      tx = -ny,
      ty = nx; // along the surface
    for (let k = 0; k < n; k++) {
      const out = (big ? 180 : 110) + Math.random() * (big ? 320 : 180),
        spread = (Math.random() - 0.5) * (big ? 360 : 220);
      game.fx.push({
        x: x + nx * 3,
        y: y + ny * 3,
        vx: nx * out + tx * spread,
        vy: ny * out + ty * spread - (ny === 0 ? 120 : 0), // off a wall, bits still arc upward a little
        a: 0,
        life: 0.4 + Math.random() * 0.5,
        s: Math.random() < (big ? 0.5 : 0.25) ? 4 : 2,
        g: 1,
        c: pick(cols),
      });
    }
    for (let k = 0; k < Math.round((big ? 8 : 3) * scale); k++)
      game.fx.push({
        x: x + nx * 6 + tx * (Math.random() - 0.5) * 16,
        y: y + ny * 6 + ty * (Math.random() - 0.5) * 16,
        vx: nx * 40 + tx * (Math.random() - 0.5) * 60,
        vy: ny * 40 + ty * (Math.random() - 0.5) * 60 - 20,
        a: 0,
        life: 0.6 + Math.random() * 0.5,
        s: big ? 8 : 6,
        c: "rgba(120,110,95,.35)",
      });
  }
  // under the bugs and the marine: the burn marks, and their embers cooling from white-blue to orange to nothing
  function drawScorches(c) {
    for (const k of scorches) {
      c.globalAlpha = clamp((SCORCH.stay + SCORCH.fade - k.a) / SCORCH.fade, 0, 1);
      c.drawImage(k.img, k.x, k.y);
      const heat = 1 - k.a / SCORCH.glow;
      if (heat <= 0) continue;
      c.fillStyle = heat > 0.75 ? (k.amber ? "#ffe08a" : k.big ? PURPLE[1] : BLUE[1]) : heat > 0.4 ? "#ffb35c" : "#c2421c";
      for (const [px, py] of k.embers) {
        c.globalAlpha = heat * (0.6 + 0.4 * Math.random());
        c.fillRect(k.x + px, k.y + py, 2, 2);
      }
    }
    c.globalAlpha = 1;
  }

  // ===== One game step =====
  // switching to another weapon: drop any charge and any waiting tap
  function cancel(game) {
    const g = game.p.gun;
    if (g) {
      g.hold = g.charge = 0;
      g.full = false;
      g.queued = null;
    }
    Sfx.stopCharge();
  }
  // armed = false: the rifle is put away, so only its shots in flight move (no firing or charging)
  function update(game, dt, armed = true) {
    const p = game.p,
      r = game.room,
      g = p.gun || (p.gun = { cool: 0, hold: 0, charge: 0, full: false });
    g.cool -= dt;
    p.rheat = Math.max(0, (p.rheat || 0) - dt * RIFLE.cool);
    p.gunKick = Math.max(0, (p.gunKick || 0) - dt * 7);
    const free = !p.atk && !p.slam && !(p.recT > 0), // no shooting mid-slash or mid-slam
      held = armed && Input.held("fire");
    // Pressing fire starts a hold; nothing fires yet, so holding goes straight into the charge. Remember where
    // the muzzle was at the press, for the press point correction.
    if (armed && Input.hit("fire")) {
      g.hold = 0.0001;
      g.press = Marine.muzzle(p, p.aimT || 0);
    } else if (held && g.hold > 0) g.hold += dt;
    const was = g.charge;
    g.charge = g.hold > 0 ? clamp((g.hold - RIFLE.chargeDelay) / RIFLE.chargeTime, 0, 1) : 0;
    if (g.charge > 0 && was === 0) Sfx.startCharge();
    if (g.charge >= 1 && !g.full) {
      g.full = true;
      Sfx.play("charged");
      const m = Marine.muzzle(p);
      flashes.push({ x: m.x, y: m.y, r: 22, a: 0, life: 0.18, big: true, ring: true });
    }
    // charging: sparks drawn in toward the muzzle
    if (g.charge > 0 && Math.random() < 0.35 + g.charge * 0.6) {
      const m = Marine.muzzle(p),
        an = Math.random() * 6.283,
        d = 18 + Math.random() * 22;
      game.fx.push({
        x: m.x + Math.cos(an) * d,
        y: m.y + Math.sin(an) * d,
        vx: -Math.cos(an) * d * 5,
        vy: -Math.sin(an) * d * 5,
        a: 0,
        life: 0.18,
        s: 2,
        c: g.full ? "#ffffff" : BLUE[2],
      });
    }
    if (!held && g.hold > 0) {
      // let go: a full charge fires the big blast; anything less fires a plasma shot, right now if the rifle is
      // free, otherwise as soon as it is (the buffer)
      if (g.full && free) spawn(game, true);
      else if (!g.full) {
        let off = [0, 0];
        const k = clamp((RIFLE.snap[1] - g.hold) / (RIFLE.snap[1] - RIFLE.snap[0]), 0, 1);
        if (k > 0 && g.press) {
          // move the start point back to where the muzzle was at the press, but only across the line of fire
          const m = Marine.muzzle(p, p.aimT || 0),
            ex = g.press.x - m.x,
            ey = g.press.y - m.y,
            along = ex * m.dx + ey * m.dy;
          off = [(ex - along * m.dx) * k, (ey - along * m.dy) * k];
        }
        g.queued = { t: RIFLE.buffer, off };
      }
      g.hold = g.charge = 0;
      g.full = false;
      Sfx.stopCharge();
    }

    // a tap waiting for the rifle (cooldown or mid-slash) fires the moment it can
    if (g.queued) {
      if (free && g.cool <= 0) {
        spawn(game, false, g.queued.off);
        g.cool = RIFLE.cooldown;
        g.queued = null;
      } else if ((g.queued.t -= dt) <= 0) g.queued = null;
    }

    // move the shots in small steps, so fast ones can't skip over a thin bug or a wall corner
    for (const s of shots) {
      s.a += dt;
      if (s.a >= s.life) continue;
      const steps = Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 10);
      for (let i = 0; i < steps && s.a < s.life; i++) {
        const ox = s.x,
          oy = s.y;
        s.x += (s.vx * dt) / steps;
        s.y += (s.vy * dt) / steps;
        const tx = Math.floor(s.x / TILE),
          ty = Math.floor(s.y / TILE);
        if (!inRoom(r, tx, ty)) {
          s.life = 0; // flew out through the open sky: it is gone, with no burst nobody can see
          break;
        }
        if (rockAt(r, tx, ty)) {
          // which face of the block did it cross? Move the hit point back onto that face.
          const px = Math.floor(ox / TILE),
            py = Math.floor(oy / TILE);
          let nx = 0,
            ny = 0;
          if (px !== tx && (py === ty || !rockAt(r, px, ty))) nx = px < tx ? -1 : 1;
          else if (py !== ty) ny = py < ty ? -1 : 1;
          else [nx, ny] = facing(s);
          if (nx) s.x = nx < 0 ? tx * TILE : (tx + 1) * TILE;
          if (ny) s.y = ny < 0 ? ty * TILE : (ty + 1) * TILE;
          burst(game, s, nx, ny);
          break;
        }
        const rad = s.big ? RIFLE.bigSize * 0.8 : 4;
        for (const e of r.enemies) {
          if (e.gone || e.anim === "death" || s.hit.has(e)) continue;
          if (s.x + rad > e.x && s.x - rad < e.x + e.w && s.y + rad > e.y - RIFLE.reach && s.y - rad < e.y + e.h) {
            s.hit.add(e);
            e.hit(s.dmg, Math.sign(s.vx) || p.face, game, { shot: true, vx: s.vx, vy: s.vy });
            burst(game, s); // every shot bursts on the first bug it hits (sparks only, no scorch)
            break;
          }
        }
        if (s.life === 0) break;
      }
      // a trail of plasma behind it
      if (s.a < s.life && Math.random() < (s.big ? 1 : 0.6))
        game.fx.push({
          x: s.x - s.vx * 0.012 + (Math.random() - 0.5) * (s.big ? 16 : 3),
          y: s.y - s.vy * 0.012 + (Math.random() - 0.5) * (s.big ? 16 : 3),
          vx: s.vx * 0.05 + (Math.random() - 0.5) * 30,
          vy: s.vy * 0.05 + (Math.random() - 0.5) * 30,
          a: 0,
          life: s.big ? 0.3 : 0.14,
          s: s.big ? 4 : 2,
          c: s.big ? pick([BLUE[1], BLUE[3], BLUE[3], PURPLE[2], PURPLE[3]]) : BLUE[3],
        });
    }
    shots = shots.filter((s) => s.a < s.life);
    for (const k of scorches) k.a += dt;
    scorches = scorches.filter((k) => k.a < SCORCH.stay + SCORCH.fade);
    for (const f of flashes) f.a += dt;
    flashes = flashes.filter((f) => f.a < f.life);
  }

  // ===== Drawing (pixel style: everything snaps to 2-pixel blocks) =====
  const ev = (v) => Math.round(v / 2) * 2;
  // a filled circle made of 2-pixel rows
  function disc(c, x, y, r, colour) {
    if (r < 1) return;
    c.fillStyle = colour;
    x = ev(x);
    y = ev(y);
    for (let dy = -r; dy < r; dy += 2) {
      const w = ev(Math.sqrt(Math.max(0, r * r - (dy + 1) * (dy + 1))));
      if (w > 0) c.fillRect(x - w, y + dy, w * 2, 2);
    }
  }
  // basic shot: a stretched bolt of plasma along its flight, white-hot at the front
  function drawBolt(c, s) {
    const fade = clamp((s.life - s.a) / 0.12, 0, 1),
      dx = s.vx / RIFLE.speed,
      dy = s.vy / RIFLE.speed;
    c.globalAlpha = fade;
    const seg = (back, r, colour) => {
      for (let k = back; k >= 0; k -= 2) disc(c, s.x - dx * k, s.y - dy * k, r * (1 - (k / (back + 2)) * 0.6), colour);
    };
    c.globalAlpha = 0.25 * fade;
    disc(c, s.x, s.y, 12, BLUE[3]); // soft glow
    c.globalAlpha = fade;
    seg(18, 6, BLUE[3]);
    seg(12, 4, BLUE[2]);
    seg(6, 3, BLUE[1]);
    disc(c, s.x, s.y, 2, BLUE[0]);
  }
  // charged blast: a big pulsing ball with a white core and crackling arcs
  function drawBall(c, s, t) {
    const fade = clamp((s.life - s.a) / 0.15, 0, 1),
      R = RIFLE.bigSize * (1 + 0.12 * Math.sin(t * 40)),
      dx = s.vx / RIFLE.bigSpeed,
      dy = s.vy / RIFLE.bigSpeed;
    c.globalAlpha = 0.18 * fade;
    disc(c, s.x, s.y, R * 2.2, PURPLE[3]); // a purple haze around it
    c.globalAlpha = 0.5 * fade;
    for (let k = 1; k <= 3; k++)
      disc(c, s.x - dx * k * 9, s.y - dy * k * 9, R * (1 - k * 0.22), k === 3 ? PURPLE[3] : BLUE[3]); // tail
    c.globalAlpha = fade;
    disc(c, s.x, s.y, R, PURPLE[4]); // purple rim
    disc(c, s.x, s.y, R - 3, BLUE[3]);
    disc(c, s.x + dx * 2, s.y + dy * 2, R * 0.66, BLUE[2]);
    disc(c, s.x + dx * 3, s.y + dy * 3, R * 0.4, BLUE[1]);
    disc(c, s.x + dx * 3, s.y + dy * 3, R * 0.2, BLUE[0]);
    arcs(c, s.x, s.y, R, 3, t, true);
  }
  // little lightning arcs crackling off a ball of plasma
  function arcs(c, x, y, R, n, t, purple) {
    for (let i = 0; i < n; i++) {
      c.fillStyle = purple && i % 2 ? PURPLE[1] : BLUE[1];
      let an = Math.random() * 6.283,
        px = x + Math.cos(an) * R * 0.6,
        py = y + Math.sin(an) * R * 0.6;
      for (let k = 0; k < 4; k++) {
        an += (Math.random() - 0.5) * 1.4;
        px += Math.cos(an) * 5;
        py += Math.sin(an) * 5;
        c.fillRect(ev(px), ev(py), 2, 2);
      }
    }
  }
  // the charge gathering at the muzzle: grows while charging, then pulses white when full
  function drawCharge(c, p, t) {
    const g = p.gun;
    if (!g || g.charge <= 0) return;
    const m = Marine.muzzle(p),
      k = g.charge,
      flick = 0.75 + 0.25 * Math.sin(t * 50);
    if (g.full) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 14),
        R = 9 + 3 * pulse;
      c.globalAlpha = 0.22;
      disc(c, m.x, m.y, R * 2.4, BLUE[3]);
      c.globalAlpha = 1;
      disc(c, m.x, m.y, R, pulse > 0.5 ? PURPLE[3] : BLUE[3]);
      disc(c, m.x, m.y, R - 3, BLUE[2]);
      disc(c, m.x, m.y, R * 0.55, BLUE[1]);
      disc(c, m.x, m.y, R * 0.3, BLUE[0]);
      arcs(c, m.x, m.y, R, 2, t, true);
    } else {
      const R = 2 + 7 * k;
      c.globalAlpha = 0.2 * flick;
      disc(c, m.x, m.y, R * 2, BLUE[3]);
      c.globalAlpha = flick;
      disc(c, m.x, m.y, R, BLUE[3]);
      disc(c, m.x, m.y, R * 0.6, BLUE[2]);
      disc(c, m.x, m.y, Math.max(2, R * 0.3), BLUE[1]);
    }
    c.globalAlpha = 1;
  }
  function draw(c, game, t) {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const s of shots) (s.big ? drawBall : drawBolt)(c, s, t);
    for (const f of flashes) {
      const k = f.a / f.life;
      if (f.ring) {
        // full charge: a ring flashes out from the muzzle
        c.globalAlpha = 1 - k;
        c.fillStyle = PURPLE[1];
        const R = f.r * (0.4 + k);
        for (let i = 0; i < 16; i++) {
          const an = (i / 16) * 6.283;
          c.fillRect(ev(f.x + Math.cos(an) * R), ev(f.y + Math.sin(an) * R), 2, 2);
        }
        continue;
      }
      c.globalAlpha = 1 - k;
      disc(c, f.x, f.y, f.r * (1 - k * 0.4), f.purple ? PURPLE[3] : BLUE[3]);
      disc(c, f.x, f.y, f.r * 0.6 * (1 - k * 0.5), BLUE[1]);
      disc(c, f.x, f.y, f.r * 0.3, BLUE[0]);
    }
    c.globalAlpha = 1;
    drawCharge(c, game.p, t);
    c.restore();
  }
  // entering a room: no shots left flying (a charge you are holding carries over)
  function reset() {
    shots = [];
    flashes = [];
    scorches = [];
  }
  return { update, draw, drawScorches, reset, kick, scorch, cancel, get shots() { return shots; } };
})();
