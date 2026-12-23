/*
 * sfx.js — the marine's sound effects: jets, landings, the ground slam and the dash attack.
 *
 * There are no sound files. Each sound is built on the spot from simple parts:
 *   tone()    a note that slides from one pitch to another (low ones are the "thump")
 *   hiss()    noise pushed through a moving filter (jet roar, rushing air, crunching ground)
 *   clang()   a few clashing metal notes (the armour ringing)
 *   rattle()  a scatter of tiny clicks (grit and loose stones)
 * SOUNDS below is the recipe list: change the numbers there to change a sound.
 * Times are in seconds, pitches in Hz (40 = a rumble you feel, 4000 = a sharp hiss), volumes 0 to 1.
 *
 * Sfx.play('jump' | 'dash' | 'land' | 'dive' | 'slam' | 'rip', power)   power 0..1 is only used by 'land'
 * Sfx.play('zap' | 'blast' | 'charged' | 'fizz')   the energy rifle: shot, charged blast, fully charged, shot hitting
 * Sfx.play('shotgun' | 'breakOpen' | 'shellIn' | 'breakShut' | 'mg' | 'bulletHit' | 'swap')   the other guns and weapon switching
 * Sfx.play('tink' | 'linkTink' | 'shellDrop')   brass, belt links and shotgun shells landing
 * Sfx.play('shieldHit' | 'shieldBreak' | 'shieldUp' | 'shieldFull' | 'hurt' | 'heal' | 'marineDown')   health and shield
 * Sfx.stopDive()   cuts the falling roar when he hits the ground
 * Sfx.startCharge() / Sfx.stopCharge()   the rifle's rising charge whine, held until the fire button is let go
 * Sfx.hold(true / false)   the pause menu: freezes every level sound mid-note, and lets them carry on afterwards
 * The volume is "Sound effects" in the Settings menu (Settings.sound).
 */

const Sfx = (() => {
  // ===== The parts =====
  // Everything takes a "rig": the audio context plus the shared noise, echo and output.
  function makeRig(ac, dest) {
    const r = { ac, t: 0 };
    r.out = ac.createGain(); // master volume
    const squash = ac.createDynamicsCompressor(); // keeps big hits loud without crackling
    squash.threshold.value = -12;
    squash.ratio.value = 6;
    squash.attack.value = 0.01; // slow enough to let each shot's first hit through before it clamps (punch)
    squash.release.value = 0.12;
    const trim = ac.createGain();
    trim.gain.value = 0.6;
    // last: a soft limiter, so stacked shots and the big blast round off instead of clipping
    const pre = ac.createGain(),
      soft = ac.createWaveShaper(),
      knee = new Float32Array(2049);
    pre.gain.value = 0.5; // the curve covers -2..2
    for (let i = 0; i < 2049; i++) {
      const x = (i / 1024 - 1) * 2,
        m = Math.abs(x);
      knee[i] = Math.sign(x) * (m < 0.7 ? m : 0.7 + 0.29 * Math.tanh((m - 0.7) / 0.29));
    }
    soft.curve = knee;
    r.out.connect(squash).connect(trim).connect(pre).connect(soft).connect(dest);
    const rate = ac.sampleRate,
      nb = ac.createBuffer(1, rate * 2, rate),
      nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    r.noise = nb;
    // echo: the boom rolling away into the distance
    const eb = ac.createBuffer(2, rate * 1.5, rate);
    for (let c = 0; c < 2; c++) {
      const d = eb.getChannelData(c);
      let low = 0;
      for (let i = 0; i < d.length; i++) {
        const k = i / d.length;
        low += (Math.random() * 2 - 1 - low) * (0.35 - 0.27 * k); // gets duller as it fades
        d[i] = low * Math.pow(1 - k, 3);
      }
    }
    r.echo = ac.createConvolver();
    r.echo.buffer = eb;
    r.echo.connect(r.out);
    // slap: a short, tight room around the shot: three close reflections that die away fast (Dec 18: scaled down)
    const sb = ac.createBuffer(2, rate * 0.35, rate);
    for (let c = 0; c < 2; c++) {
      const d = sb.getChannelData(c);
      [0.035, 0.07, 0.11].forEach((t, i) => {
        const start = Math.floor((t + c * 0.006 * (i + 1)) * rate),
          len = Math.floor(rate * (0.01 + i * 0.01)),
          smooth = 0.55 - i * 0.12;
        let low = 0;
        for (let k = 0; k < len && start + k < d.length; k++) {
          low += (Math.random() * 2 - 1 - low) * smooth;
          d[start + k] += low * Math.pow(1 - k / len, 2) * (0.3 / (1 + i * 1.2));
        }
      });
    }
    r.slap = ac.createConvolver();
    r.slap.buffer = sb;
    r.slap.connect(r.out);
    // the N-wave for crack(): 2 ms, with a touch of fizz so it reads on small speakers
    const nw = ac.createBuffer(1, Math.floor(rate * 0.004), rate),
      nd2 = nw.getChannelData(0),
      L = Math.floor(rate * 0.0018);
    for (let i = 0; i < nd2.length; i++)
      nd2[i] = i < L ? 1 - (2 * i) / L : -Math.exp(-(i - L) / (rate * 0.0004));
    for (let i = 0; i < nd2.length; i++) nd2[i] += (Math.random() * 2 - 1) * 0.25 * Math.exp(-i / (rate * 0.001));
    r.nwave = nw;
    const curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 3.2);
    r.grit = curve; // gentle distortion: adds the growl, and lets small speakers hint at the low notes
    return r;
  }
  // volume shape: quick rise, then a fade to nothing. fade = 1 fades evenly; higher drops away sooner, leaving a tail
  function shape(r, at, dur, vol, rise, fade) {
    const g = r.ac.createGain(),
      n = 48,
      c = new Float32Array(n);
    for (let i = 0; i < n; i++) c[i] = vol * Math.pow(1 - i / (n - 1), fade);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + rise);
    g.gain.setValueCurveAtTime(c, at + rise + 0.0005, dur - rise - 0.001);
    return g;
  }
  // o.grit = growl, o.echo = how much goes to the long echo, o.slap = how much to the hard outdoor echoes,
  // o.to = somewhere other than the main output
  function route(r, node, o) {
    if (o.grit) {
      const w = r.ac.createWaveShaper();
      w.curve = r.grit;
      node = node.connect(w);
    }
    node.connect(o.to || r.out);
    if (o.echo) {
      const e = r.ac.createGain();
      e.gain.value = o.echo;
      node.connect(e).connect(r.echo);
    }
    if (o.slap) {
      const e = r.ac.createGain();
      e.gain.value = o.slap;
      node.connect(e).connect(r.slap);
    }
  }
  function tone(r, wait, type, from, to, dur, vol, o = {}) {
    const at = r.t + wait,
      n = r.ac.createOscillator();
    n.type = type;
    n.frequency.setValueAtTime(from, at);
    n.frequency.exponentialRampToValueAtTime(to, at + (o.slide || dur));
    route(r, n.connect(shape(r, at, dur, vol, o.rise || 0.004, o.fade || 2)), o);
    n.start(at);
    n.stop(at + dur + 0.02);
  }
  // freqs = the filter's pitch at even steps through the sound, e.g. [400, 2000, 300] opens up then closes
  function hiss(r, wait, filter, freqs, width, dur, vol, o = {}) {
    const at = r.t + wait,
      n = r.ac.createBufferSource(),
      f = r.ac.createBiquadFilter();
    n.buffer = r.noise;
    n.loop = true;
    f.type = filter;
    f.Q.value = width;
    f.frequency.setValueAtTime(freqs[0], at);
    for (let i = 1; i < freqs.length; i++)
      f.frequency.exponentialRampToValueAtTime(freqs[i], at + (dur * i) / (freqs.length - 1));
    route(r, n.connect(f).connect(shape(r, at, dur, vol, o.rise || 0.004, o.fade || 1.7)), o);
    n.start(at, Math.random() * 1.5);
    n.stop(at + dur + 0.02);
  }
  function clang(r, wait, notes, dur, vol, o = {}) {
    notes.forEach((f, i) =>
      tone(r, wait, i % 2 ? "triangle" : "square", f * 1.02, f, dur * (1 - i * 0.13), vol / (1 + i * 0.7), o)
    );
  }
  function rattle(r, wait, count, span, vol, o = {}) {
    for (let i = 0; i < count; i++) {
      const k = Math.random(),
        pitch = 700 + Math.random() * 2600;
      hiss(r, wait + k * k * span, "bandpass", [pitch, 500], 5, 0.03 + Math.random() * 0.04, vol * (1 - k * 0.7), o);
    }
  }

  // The supersonic crack: an N-wave (a jump up, a straight fall below zero, a snap back) a millisecond or two long.
  function crack(r, wait, vol, o = {}) {
    const at = r.t + wait,
      n = r.ac.createBufferSource(),
      g = r.ac.createGain();
    n.buffer = r.nwave;
    g.gain.value = vol;
    route(r, n.connect(g), o);
    n.start(at);
  }
  // The kick (Dec 19), the layer that gives a gunshot its punch. Arma 3's audio team layered "bass sine-wave kicks"
  // under their recordings for more punch; sound designers build it like a kick drum: a sine that starts as a low-mid
  // thump (about 160 Hz, the punch band) and drops in a few hundredths of a second to a sub (45 Hz, the weight),
  // with an instant attack, kept SHORT so rapid fire doesn't smear into a rumble, and saturated (grit) so its
  // harmonics come through small speakers. A noise thump and a short low-mid tone sit on top of it.
  //   len = how long the sub rings, low = where it ends up (lower = heavier)
  function punch(r, wait, vol, len = 0.12, low = 45) {
    tone(r, wait, "sine", 170, low, len, vol, { slide: 0.045, rise: 0.0015, fade: 2.4, grit: true });
    tone(r, wait, "sine", 180, 120, Math.min(0.06, len * 0.5), vol * 0.55, { rise: 0.0015, fade: 3 });
    hiss(r, wait, "lowpass", [700, 180], 0.9, Math.min(0.08, len * 0.6), vol * 0.55, { rise: 0.001, grit: true });
  }
  // A fan of tones falling together (the Gundam beam signature): each starts at its own pitch and drops by "drop".
  function fan(r, wait, starts, drop, dur, vol, type = "sawtooth", o = {}) {
    for (const f of starts) tone(r, wait, type, f, f * drop, dur, vol, { fade: 1.6, ...o });
  }
  // Electric arc: a buzzy square wave jumping to a new random pitch every few milliseconds, like a spark gap.
  function arc(r, wait, dur, vol, lo = 900, hi = 6000, o = {}) {
    const at = r.t + wait,
      n = r.ac.createOscillator(),
      f = r.ac.createBiquadFilter();
    n.type = "square";
    for (let t = 0; t < dur; t += 0.003 + Math.random() * 0.005)
      n.frequency.setValueAtTime(lo * Math.pow(hi / lo, Math.random()), at + t);
    f.type = "highpass";
    f.frequency.value = 700;
    route(r, n.connect(f).connect(shape(r, at, dur, vol, 0.002, o.fade || 1.5)), o);
    n.start(at);
    n.stop(at + dur + 0.02);
  }
  // Electric snap: frequency modulation (one tone wobbling another very fast) gives a harsh, metallic, zappy edge.
  // The carrier falls from "from" to "to"; ratio sets the modulator's pitch, index how hard it bends the carrier.
  function fm(r, wait, from, to, ratio, index, dur, vol, o = {}) {
    const at = r.t + wait,
      c = r.ac.createOscillator(),
      m = r.ac.createOscillator(),
      g = r.ac.createGain();
    c.type = o.type || "square";
    c.frequency.setValueAtTime(from, at);
    c.frequency.exponentialRampToValueAtTime(to, at + dur);
    m.frequency.setValueAtTime(from * ratio, at);
    m.frequency.exponentialRampToValueAtTime(to * ratio, at + dur);
    g.gain.setValueAtTime(from * index, at);
    g.gain.exponentialRampToValueAtTime(Math.max(1, to * index * 0.3), at + dur);
    m.connect(g).connect(c.frequency);
    route(r, c.connect(shape(r, at, dur, vol, 0.002, o.fade || 1.8)), o);
    for (const x of [c, m]) {
      x.start(at);
      x.stop(at + dur + 0.02);
    }
  }
  // One sharp metallic click: a short ringing burst (a bolt, a latch, a coil snapping shut).
  function clack(r, wait, pitch, vol) {
    hiss(r, wait, "bandpass", [pitch, pitch * 0.9], 9, 0.03, vol * 3);
    tone(r, wait, "square", pitch * 0.8, pitch * 0.75, 0.02, vol * 0.12);
  }
  // A rolling sub rumble: low noise that swells and churns, like the ground answering a huge blast.
  function rumble(r, wait, dur, vol) {
    hiss(r, wait, "lowpass", [180, 90, 60], 1.5, dur, vol, { rise: 0.03, fade: 1.3, grit: true, echo: 0.2 });
    tone(r, wait, "sine", 55, 36, dur * 0.8, vol * 0.4, { fade: 1.5 });
  }

  // ===== The sounds =====
  const SOUNDS = {
    // Lift-off: a deep ignition thump, then a throaty roar that climbs as he rises.
    jump(r) {
      tone(r, 0, "sine", 120, 42, 0.26, 0.95, { grit: true });
      hiss(r, 0, "highpass", [1800, 900], 0.5, 0.05, 0.4); // the spark
      hiss(r, 0.01, "lowpass", [400, 1700, 1200, 300], 1.2, 0.62, 0.95, { rise: 0.05, grit: true, echo: 0.12 });
      hiss(r, 0.02, "bandpass", [500, 1400, 900], 1, 0.5, 0.7, { rise: 0.05 });
      tone(r, 0, "sawtooth", 52, 118, 0.45, 0.22, { rise: 0.05, grit: true });
    },
    // Boost: sharper and faster. A crack, a tearing rush of air and a turbine scream that whips past.
    dash(r) {
      tone(r, 0, "sine", 190, 60, 0.12, 0.5, { grit: true });
      hiss(r, 0, "highpass", [3200, 1600], 0.6, 0.07, 0.7); // the crack
      hiss(r, 0, "bandpass", [900, 4200, 2200, 700], 0.9, 0.42, 2.6, { rise: 0.02, echo: 0.2 });
      hiss(r, 0, "lowpass", [1400, 600, 200], 0.8, 0.28, 0.4, { rise: 0.01, grit: true });
      tone(r, 0, "sawtooth", 520, 1500, 0.12, 0.1, { rise: 0.02 });
      tone(r, 0.1, "sawtooth", 1500, 330, 0.28, 0.1, { rise: 0.02 });
    },
    // Landing: several tons of armour hitting the floor. Harder falls are louder, deeper and shake loose more grit.
    land(r, k) {
      tone(r, 0, "sine", 120 - 15 * k, 38, 0.22 + 0.2 * k, 0.35 + 0.4 * k, { grit: true, echo: 0.1 * k });
      tone(r, 0, "triangle", 300, 85, 0.1 + 0.06 * k, 0.8 * k + 0.2, { grit: true }); // the knock small speakers can play
      hiss(r, 0, "lowpass", [2000, 600, 200], 0.8, 0.16 + 0.16 * k, 0.4 + 0.7 * k, { grit: true });
      clang(r, 0.008, [163, 247, 391, 618], 0.18 + 0.12 * k, 0.12 * k + 0.03); // armour plates knocking
      rattle(r, 0.05, Math.round(2 + 6 * k), 0.26, 0.4 * k);
    },
    // Dash attack: three blades tearing through the air, one after another, over a hard shove of bass.
    rip(r) {
      tone(r, 0, "sine", 150, 48, 0.22, 0.6, { grit: true });
      [0, 0.028, 0.056].forEach((w, i) => {
        hiss(r, w, "bandpass", [1300 + i * 500, 5600 + i * 700, 1500], 1.6, 0.24, 1.7, { rise: 0.02, echo: 0.15 });
        tone(r, w, "sawtooth", 1900 + i * 620, 2700 + i * 800, 0.2, 0.05, { rise: 0.01, fade: 1.4 }); // steel singing
      });
      hiss(r, 0.01, "lowpass", [1800, 700, 250], 1, 0.28, 0.7, { rise: 0.02, grit: true });
    },
    // Ground slam, going down: the jets flip over and scream, dropping in pitch with him. Cut short by stopDive().
    dive(r) {
      const to = (r.dive = r.ac.createGain());
      to.connect(r.out);
      hiss(r, 0, "highpass", [3000, 1500], 0.6, 0.06, 0.6, { to });
      tone(r, 0, "sine", 170, 60, 0.16, 0.7, { to, grit: true });
      hiss(r, 0.02, "bandpass", [3600, 1500, 700, 500], 1, 1.3, 0.95, { to, rise: 0.05 });
      hiss(r, 0.02, "lowpass", [900, 500, 400], 1, 1.3, 0.6, { to, rise: 0.06, grit: true });
      tone(r, 0.02, "sawtooth", 1250, 210, 1.1, 0.075, { to, rise: 0.04, slide: 0.6 });
    },
    // Ground slam, impact: the biggest sound in the game. A long sub boom, breaking ground, ringing armour and
    // stones raining down, then a hiss and servo whirr as he pulls himself back up.
    slam(r) {
      tone(r, 0, "sine", 98, 30, 1.0, 0.5, { slide: 0.5, grit: true, echo: 0.2 });
      tone(r, 0, "triangle", 320, 60, 0.3, 1.2, { grit: true });
      hiss(r, 0, "highpass", [2400, 900], 0.5, 0.06, 0.8, { echo: 0.2 });
      hiss(r, 0, "lowpass", [3000, 900, 320, 120], 0.9, 0.85, 1.3, { grit: true, echo: 0.3 });
      clang(r, 0.01, [98, 147, 233, 367, 554], 0.6, 0.22, { echo: 0.2 });
      hiss(r, 0.06, "bandpass", [500, 900, 350], 0.7, 0.7, 0.7, { rise: 0.12 }); // the shockwave rolling outward
      rattle(r, 0.12, 24, 0.75, 0.6, { echo: 0.1 });
      hiss(r, 0.3, "highpass", [5200, 3600], 0.7, 0.22, 0.16, { rise: 0.03 }); // hydraulics venting
      tone(r, 0.3, "sawtooth", 95, 190, 0.2, 0.06, { rise: 0.05 }); // servos lifting him
    },
  };

  // ===== The energy rifle =====
  // Built from the same layers film and game gunshots use: a crack (the transient), the muzzle blast (the body), a short
  // sub thump, the mechanism cycling, and the tail echoing off the surroundings. Three references set the character:
  //   1. Gundam Unicorn beam weapons (measured from the "Full Armor Unicorn vs. Sleeves" clip): an instant full-range
  //      impulse, then a FAN of descending tones (about 6 kHz falling to 1.5-2 kHz over 0.4 s), a thin high whine,
  //      and a 40-60 Hz rumble under it. The beam gatlings put a deep thump under every shot, about 60 ms apart.
  //   2. Classic Gundam beam rifles: a heavy "BA-SHU": a bang, then a hiss.
  //   3. Medium machine guns like the M240B: a supersonic crack (an "N-wave", a click a fraction of a millisecond long),
  //      a muzzle blast under 3 ms long, the bolt slamming, and an outdoor echo (kept short: the long tail sounded wrong).

  // Plasma shot: crack, "BA" blast with a thump, an electric snap and spark crackle, the beam's falling tones, the
  // "SHU" hiss, and the coil cycling, in a short tight space (the long echo was scaled down on Dec 18).
  SOUNDS.zap = (r) => {
    crack(r, 0, 0.9, { slap: 0.08 });
    hiss(r, 0, "highpass", [9000, 5000], 0.6, 0.025, 0.4); // the air splitting
    hiss(r, 0, "lowpass", [3200, 700], 0.7, 0.07, 1.0, { grit: true, slap: 0.12 }); // muzzle blast: "BA"
    punch(r, 0, 1.1, 0.13, 44); // the kick: punch and weight
    tone(r, 0, "triangle", 260, 70, 0.05, 0.45, { slide: 0.03, grit: true }); // the knock small speakers can play
    fm(r, 0, 3400, 700, 1.41, 2.2, 0.09, 0.16); // electric snap: a harsh metallic zap over the blast
    arc(r, 0, 0.05, 0.13, 1200, 7000); // the spark crackling off the barrel
    fan(r, 0.004, [5200, 3900, 2700], 0.27, 0.18, 0.15, "sawtooth"); // the beam's falling tones
    tone(r, 0.005, "sine", 10500, 8800, 0.12, 0.025); // thin high whine
    hiss(r, 0.01, "bandpass", [5200, 2600], 0.8, 0.14, 0.24, { rise: 0.01 }); // plasma hiss: "SHU"
    clack(r, 0.03, 2500, 0.2); // the coil actuator cycling, like a bolt slamming home
    clack(r, 0.06, 3700, 0.12);
  };
  // Charged blast (after the Unicorn's beam magnum): a huge crack and blast, a heavy electric snap with a crackling
  // discharge, a wide fan of falling tones, a hot sizzle, a rolling sub rumble and ringing armour.
  // ===== Hive blasters (Dec 19) =====
  // Alien, not the marine's: a buzzy falling "PYEW" (FM warble) over a punch, with a crackle. k = how close (0-1).
  SOUNDS.hiveBolt = (r, k) => {
    const v = 0.3 + 0.7 * k;
    punch(r, 0, 0.75 * v, 0.1, 50);
    fm(r, 0, 2400, 420, 1.5, 3, 0.13, 0.15 * v);
    tone(r, 0, "square", 1400, 240, 0.13, 0.06 * v, { grit: true });
    hiss(r, 0, "bandpass", [4200, 1300], 1, 0.08, 0.45 * v);
    arc(r, 0, 0.04, 0.06 * v, 1500, 6000);
  };
  // Hive melee (Dec 19): a claw swish, a bug pouncing, and a claw or blade clanging off the marine's armour
  SOUNDS.bugSwipe = (r, k) => {
    const v = 0.3 + 0.7 * k;
    hiss(r, 0, "bandpass", [1200, 4800, 1600], 1.4, 0.16, 1.1 * v, { rise: 0.02 });
    tone(r, 0, "sawtooth", 1800, 2600, 0.1, 0.03 * v, { rise: 0.01, fade: 1.4 });
  };
  SOUNDS.bugLeap = (r, k) => {
    const v = 0.3 + 0.7 * k;
    hiss(r, 0, "lowpass", [900, 300], 0.9, 0.1, 0.6 * v, { grit: true });
    hiss(r, 0.02, "bandpass", [2600, 5200], 1.2, 0.18, 0.5 * v, { rise: 0.03 });
    tone(r, 0.02, "square", 600, 1400, 0.12, 0.03 * v, { rise: 0.02 });
  };
  // Hive warnings and signals (Dec 21). k = how close (0-1).
  // winding up a shot: a tone climbing for 0.33 s (small bugs) or a deeper one for 0.5 s (the knight's burst)
  SOUNDS.hiveCharge = (r, k) => {
    const v = 0.3 + 0.7 * k;
    tone(r, 0, "square", 320, 1900, 0.33, 0.05 * v, { rise: 0.2, fade: 1.2 });
    tone(r, 0, "sawtooth", 160, 950, 0.33, 0.05 * v, { rise: 0.22, fade: 1.2, grit: true });
    hiss(r, 0, "bandpass", [900, 5200], 2, 0.33, 0.25 * v, { rise: 0.25 });
  };
  SOUNDS.hiveCannonCharge = (r, k) => {
    const v = 0.3 + 0.7 * k;
    tone(r, 0, "sawtooth", 70, 520, 0.5, 0.13 * v, { rise: 0.32, fade: 1.2, grit: true });
    tone(r, 0, "square", 140, 1300, 0.5, 0.05 * v, { rise: 0.38, fade: 1.2 });
    hiss(r, 0, "bandpass", [400, 3600], 2, 0.5, 0.35 * v, { rise: 0.4 });
  };
  // the wasp rearing up for its sting dive: a shrill warbling whine
  SOUNDS.stingRear = (r, k) => {
    const v = 0.3 + 0.7 * k;
    fm(r, 0, 900, 2600, 0.5, 2, 0.5, 0.07 * v);
    tone(r, 0, "sawtooth", 500, 2100, 0.5, 0.04 * v, { rise: 0.3, fade: 1.2 });
  };
  SOUNDS.stingStuck = (r, k) => {
    punch(r, 0, 0.9 * k, 0.12, 45);
    hiss(r, 0, "lowpass", [1800, 400], 0.8, 0.12, 0.8 * k, { grit: true });
  };
  // the hive's signal: two quick chittering chirps
  SOUNDS.hivePulse = (r, k) => {
    const v = 0.3 + 0.7 * k;
    for (const t of [0, 0.09]) tone(r, t, "square", 1500, 700, 0.07, 0.05 * v, { rise: 0.01 });
    arc(r, 0.02, 0.12, 0.03 * v, 700, 2600);
  };
  // the knight ordering a pursuit: a harsh rising bark
  SOUNDS.hiveHunt = (r, k) => {
    const v = 0.3 + 0.7 * k;
    for (const t of [0, 0.14]) tone(r, t, "sawtooth", 130, 420, 0.13, 0.13 * v, { rise: 0.02, grit: true });
    fm(r, 0.14, 700, 1500, 1.4, 2.5, 0.16, 0.06 * v);
  };
  // the command link breaking when a knight dies: a falling, stuttering groan
  SOUNDS.hiveCut = (r, k) => {
    const v = 0.3 + 0.7 * k;
    tone(r, 0, "sawtooth", 700, 60, 0.6, 0.1 * v, { grit: true });
    for (let i = 0; i < 5; i++) tone(r, i * 0.09, "square", 1300 - i * 220, 500 - i * 80, 0.05, 0.04 * v);
  };
  // a shot stopped by the knight's scythe
  SOUNDS.guardClang = (r, k) => {
    clang(r, 0, [620, 940, 1480, 2210], 0.16, 0.09 * k);
    hiss(r, 0, "highpass", [6000, 3000], 0.7, 0.04, 0.4 * k);
  };
  // ===== The Hive Bomber's goo (Dec 21): wet and heavy. k = how close (0-1) =====
  // the abdomen swelling up with the next bomb: a rising wet gurgle
  SOUNDS.gooSwell = (r, k) => {
    const v = 0.3 + 0.7 * k;
    tone(r, 0, "sawtooth", 70, 210, 0.32, 0.12 * v, { rise: 0.2, fade: 1.2, grit: true });
    for (let i = 0; i < 4; i++) tone(r, 0.04 + i * 0.07, "sine", 260 + i * 60, 520 + i * 90, 0.06, 0.1 * v, { rise: 0.02 });
  };
  // it lets go: a hollow pop
  SOUNDS.gooDrop = (r, k) => {
    const v = 0.3 + 0.7 * k;
    tone(r, 0, "sine", 620, 150, 0.12, 0.4 * v, { slide: 0.07 });
    hiss(r, 0, "bandpass", [900, 2600], 1.5, 0.09, 0.4 * v);
  };
  // it splats and sticks
  SOUNDS.gooStick = (r, k) => {
    const v = 0.3 + 0.7 * k;
    punch(r, 0, 0.7 * v, 0.1, 55);
    hiss(r, 0, "lowpass", [2600, 300], 1.2, 0.16, 0.9 * v, { grit: true });
    tone(r, 0.03, "sine", 420, 130, 0.12, 0.16 * v);
  };
  // the last 0.9 s before it bursts: ticks that speed up and climb
  SOUNDS.gooFuse = (r, k) => {
    const v = 0.3 + 0.7 * k;
    for (let i = 0, t = 0; t < 0.86; i++, t += 0.15 - i * 0.009) tone(r, t, "square", 700 + i * 130, 660 + i * 130, 0.035, 0.07 * v);
  };
  // the burst: a deep blast with a wet tail
  SOUNDS.gooBurst = (r, k) => {
    const v = 0.25 + 0.75 * k;
    crack(r, 0, 0.6 * v);
    punch(r, 0, 1.4 * v, 0.3, 32);
    hiss(r, 0, "lowpass", [3800, 900, 220], 0.8, 0.38, 1.15 * v, { grit: true });
    hiss(r, 0.03, "bandpass", [500, 2400, 700], 2.2, 0.3, 0.6 * v, { rise: 0.02 }); // flung goo
    rumble(r, 0.02, 0.6, 0.5 * v);
  };
  // ===== The Hive Tyrant (Dec 21) and its key. k = how close (0-1) =====
  // a roar: a deep growl that climbs and tears, with a shriek of jaws on top
  SOUNDS.tyrantRoar = (r, k) => {
    const v = 0.4 + 0.6 * k;
    tone(r, 0, "sawtooth", 62, 118, 1.1, 0.34 * v, { rise: 0.2, fade: 1.1, grit: true });
    tone(r, 0.05, "square", 93, 54, 1.1, 0.12 * v, { rise: 0.25, grit: true });
    fm(r, 0.08, 340, 170, 0.51, 5, 0.95, 0.17 * v);
    hiss(r, 0, "bandpass", [300, 1500, 500], 1.4, 1.15, 0.9 * v, { rise: 0.18, grit: true, echo: 0.2 });
    rumble(r, 0.05, 1.1, 0.6 * v);
  };
  SOUNDS.tyrantStep = (r, k) => {
    punch(r, 0, 0.9 * k, 0.16, 36);
    hiss(r, 0, "lowpass", [900, 200], 0.8, 0.14, 0.5 * k, { grit: true });
  };
  SOUNDS.tyrantCannon = (r, k) => {
    const v = 0.35 + 0.65 * k;
    crack(r, 0, 0.9 * v);
    punch(r, 0, 1.5 * v, 0.28, 30);
    hiss(r, 0, "lowpass", [3000, 800, 220], 0.8, 0.34, 1.15 * v, { grit: true });
    fm(r, 0, 1200, 120, 1.41, 3.5, 0.26, 0.16 * v);
    rumble(r, 0.02, 0.5, 0.45 * v);
  };
  SOUNDS.tyrantHatch = (r, k) => {
    const v = 0.35 + 0.65 * k;
    for (let i = 0; i < 4; i++) clang(r, 0.06 + i * 0.12, [310, 470, 720], 0.12, 0.09 * v);
    tone(r, 0, "sawtooth", 90, 240, 0.5, 0.06 * v, { rise: 0.1 });
  };
  SOUNDS.tyrantLaunch = (r, k) => {
    const v = 0.3 + 0.7 * k;
    punch(r, 0, 0.6 * v, 0.1, 60);
    hiss(r, 0, "bandpass", [700, 3600, 1400], 0.9, 0.42, 1.0 * v, { rise: 0.02 });
  };
  SOUNDS.tyrantBlast = (r, k) => {
    const v = 0.25 + 0.75 * k;
    crack(r, 0, 0.5 * v);
    punch(r, 0, 1.2 * v, 0.24, 34);
    hiss(r, 0, "lowpass", [3200, 700, 200], 0.8, 0.32, 1.0 * v, { grit: true });
  };
  // the tail drawing back: a rising scrape of blades
  SOUNDS.tyrantTail = (r, k) => {
    const v = 0.4 + 0.6 * k;
    hiss(r, 0, "bandpass", [900, 5200], 3, 0.5, 0.7 * v, { rise: 0.3 });
    tone(r, 0, "sawtooth", 150, 620, 0.5, 0.07 * v, { rise: 0.3, fade: 1.2 });
  };
  SOUNDS.tyrantSmash = (r, k) => {
    const v = 0.35 + 0.65 * k;
    punch(r, 0, 1.5 * v, 0.34, 30);
    clang(r, 0, [420, 660, 990, 1480], 0.4, 0.17 * v);
    hiss(r, 0, "lowpass", [2600, 600, 160], 0.9, 0.45, 1.1 * v, { grit: true });
    rattle(r, 0.08, 14, 0.5, 0.4 * v);
  };
  SOUNDS.tyrantDeath = (r) => {
    crack(r, 0, 1);
    punch(r, 0, 1.6, 0.6, 26);
    hiss(r, 0, "lowpass", [4000, 900, 260, 90], 0.8, 1.5, 1.3, { grit: true, echo: 0.3 });
    rumble(r, 0.02, 1.8, 1);
    clang(r, 0.05, [98, 147, 233, 367], 0.9, 0.18);
    rattle(r, 0.3, 26, 1.2, 0.45);
  };
  // the arena's lift: waking up, setting off, arriving
  SOUNDS.liftOn = (r) => {
    clang(r, 0.9, [262, 392, 523], 0.4, 0.12);
    tone(r, 0.9, "sawtooth", 50, 130, 0.9, 0.12, { rise: 0.5, grit: true });
    [660, 880].forEach((f, i) => tone(r, 1.5 + i * 0.12, "triangle", f, f, 0.25, 0.15, { rise: 0.01 }));
  };
  SOUNDS.liftGo = (r) => {
    punch(r, 0, 1, 0.2, 40);
    hiss(r, 0, "lowpass", [500, 1500, 700], 1, 1.1, 0.7, { rise: 0.2, grit: true });
    tone(r, 0, "sawtooth", 55, 150, 1, 0.1, { rise: 0.3, grit: true });
  };
  SOUNDS.liftStop = (r) => {
    punch(r, 0, 0.8, 0.15, 50);
    clang(r, 0, [196, 294, 440], 0.25, 0.1);
  };
  SOUNDS.keyLand = (r) => clang(r, 0, [880, 1320, 2100], 0.3, 0.1);
  SOUNDS.keyTaken = (r) => [523, 784, 1047, 1568].forEach((f, i) => tone(r, i * 0.09, "triangle", f, f, 0.4, 0.2, { rise: 0.01 }));
  SOUNDS.doorShut = (r) => {
    punch(r, 0, 0.7, 0.12, 60);
    tone(r, 0.02, "square", 160, 120, 0.22, 0.1, { grit: true });
  };
  SOUNDS.doorOpen = (r) => {
    clang(r, 0, [196, 294, 440], 0.4, 0.16);
    punch(r, 0, 1, 0.2, 45);
    hiss(r, 0.1, "bandpass", [500, 900, 400], 1, 1.0, 0.7, { rise: 0.1, grit: true });
    tone(r, 0.1, "sawtooth", 60, 95, 1.0, 0.14, { rise: 0.1, grit: true });
    punch(r, 1.1, 1, 0.2, 40);
  };
  // the gear gate into the Hive Bunker: the lock lets go, the big gear grinds round, the door slams home at the top
  SOUNDS.gateOpen = (r) => {
    clang(r, 0, [147, 220, 330], 0.5, 0.18);
    punch(r, 0, 1, 0.24, 40);
    for (let k = 0; k < 8; k++) clang(r, 0.25 + k * 0.23, [110 + (k % 2) * 14, 233], 0.12, 0.07); // teeth
    hiss(r, 0.15, "bandpass", [350, 700, 300], 1, 1.9, 0.6, { rise: 0.2, grit: true });
    tone(r, 0.15, "sawtooth", 42, 66, 1.9, 0.16, { rise: 0.2, grit: true });
    punch(r, 2.15, 1, 0.26, 36);
  };
  // the claws ripping one loose
  SOUNDS.gooHit = (r) => {
    punch(r, 0, 0.9, 0.12, 50);
    hiss(r, 0, "bandpass", [700, 3200], 1.3, 0.14, 1);
    tone(r, 0, "sine", 260, 700, 0.12, 0.3, { rise: 0.01 });
  };
  // a bug falling into fire or acid
  SOUNDS.bugBurn = (r, k) => {
    hiss(r, 0, "bandpass", [5200, 1400], 0.9, 0.5, 0.9 * k, { grit: true });
    tone(r, 0, "sawtooth", 1900, 300, 0.35, 0.05 * k);
  };
  SOUNDS.bugHit = (r, k) => {
    punch(r, 0, 1.1 * k, 0.14, 40);
    clang(r, 0, [180, 271, 430, 682], 0.3, 0.16 * k);
    hiss(r, 0, "highpass", [4200, 2000], 0.7, 0.06, 0.7 * k);
  };
  // The knight's cannon: the same voice, deeper and much heavier, with a crack and a sub kick.
  SOUNDS.hiveCannon = (r, k) => {
    const v = 0.3 + 0.7 * k;
    crack(r, 0, 0.6 * v);
    punch(r, 0, 1.25 * v, 0.2, 34);
    fm(r, 0, 1700, 230, 1.41, 3.5, 0.2, 0.2 * v);
    tone(r, 0, "sawtooth", 850, 110, 0.2, 0.09 * v, { grit: true });
    hiss(r, 0, "lowpass", [3200, 600], 0.8, 0.14, 0.9 * v, { grit: true });
    arc(r, 0, 0.07, 0.09 * v, 900, 7000);
  };
  SOUNDS.blast = (r) => {
    crack(r, 0, 1, { slap: 0.15 });
    hiss(r, 0, "highpass", [12000, 6000], 0.6, 0.05, 0.6);
    hiss(r, 0, "lowpass", [4200, 1300, 320], 0.8, 0.32, 1.25, { grit: true, slap: 0.2, echo: 0.06 });
    punch(r, 0, 1.5, 0.35, 32); // a heavy kick
    tone(r, 0, "sine", 85, 30, 0.6, 0.6, { slide: 0.45, grit: true });
    tone(r, 0, "triangle", 320, 55, 0.2, 0.9, { slide: 0.08, grit: true });
    rumble(r, 0.02, 0.7, 0.8);
    fm(r, 0, 4200, 380, 1.41, 3, 0.26, 0.2); // electric snap, heavier and longer
    fm(r, 0.004, 2600, 240, 2.73, 2, 0.3, 0.12, { type: "sawtooth" });
    arc(r, 0, 0.22, 0.16, 900, 8000); // crackling discharge
    arc(r, 0.05, 0.18, 0.1, 2000, 9000);
    fan(r, 0.006, [7000, 5600, 4300, 3100, 2200], 0.26, 0.5, 0.2, "sawtooth");
    fan(r, 0.006, [6200, 3600], 0.3, 0.4, 0.05, "square");
    tone(r, 0.01, "sine", 12000, 10400, 0.35, 0.03, { fade: 1.2 }); // high whine, beating against its twin
    tone(r, 0.01, "sine", 11850, 10300, 0.35, 0.025, { fade: 1.2 });
    hiss(r, 0.02, "bandpass", [6500, 3200, 1500], 0.6, 0.45, 0.35, { rise: 0.02 }); // the sizzle
    clang(r, 0.02, [110, 165, 262, 415], 0.45, 0.1); // the armour ringing from the recoil
    clack(r, 0.12, 1800, 0.3);
    clack(r, 0.17, 2900, 0.2);
  };
  // Full charge: a bright ringing chime with a shimmer, and the capacitor locking with a click.
  SOUNDS.charged = (r) => {
    clack(r, 0, 3200, 0.25);
    tone(r, 0.01, "triangle", 1760, 1760, 0.35, 0.36, { slap: 0.3 });
    tone(r, 0.05, "triangle", 2637, 2637, 0.45, 0.32, { echo: 0.25, slap: 0.3 });
    tone(r, 0.05, "sine", 5274, 5300, 0.3, 0.1);
    hiss(r, 0, "highpass", [7000, 5000], 1, 0.12, 0.12);
  };
  // A shot bursting on a wall or a bug: a small crack, a sizzle and a dull thud.
  SOUNDS.fizz = (r) => {
    crack(r, 0, 0.35);
    hiss(r, 0, "bandpass", [3600, 900], 1.2, 0.1, 0.35);
    arc(r, 0, 0.05, 0.08, 1500, 7000); // the plasma shorting out on the surface
    tone(r, 0, "sine", 150, 60, 0.08, 0.35, { grit: true });
  };
  // Charging: a whine and a growl climbing together, throbbing faster and faster, with sparks crackling more and more
  // often; once full, a steady throbbing hum until the button is let go (stopCharge() fades it out).
  SOUNDS.charge = (r) => {
    const ac = r.ac,
      to = (r.charge = ac.createGain()),
      T = typeof RIFLE !== "undefined" ? RIFLE.chargeTime : 1.7,
      at = r.t;
    // the throb: everything passes through a gain that an LFO wobbles, speeding up from 4 to 18 beats a second
    const throb = ac.createGain(),
      lfo = ac.createOscillator(),
      depth = ac.createGain();
    throb.gain.value = 0.65;
    depth.gain.value = 0.35;
    lfo.frequency.setValueAtTime(4, at);
    lfo.frequency.exponentialRampToValueAtTime(18, at + T);
    lfo.connect(depth).connect(throb.gain);
    lfo.start(at);
    lfo.stop(at + T + 30);
    throb.connect(to);
    to.connect(r.out);
    const o = { to: throb, rise: T * 0.8, fade: 0.2, slide: T };
    tone(r, 0, "sawtooth", 65, 230, T, 0.08, { ...o, grit: true }); // the growl
    tone(r, 0, "sine", 180, 1100, T, 0.1, o);
    tone(r, 0, "triangle", 2400, 7200, T, 0.035, o); // the whine
    hiss(r, 0, "bandpass", [500, 3500], 3, T, 0.16, { to: throb, rise: T * 0.7, fade: 0.2 });
    // sparks: sparse at first, packed together near the end
    for (let i = 0; i < 26; i++) {
      const k = Math.sqrt(i / 26) * T;
      hiss(r, k, "bandpass", [2500 + Math.random() * 4500, 1200], 6, 0.02, 0.06 + (0.18 * k) / T, { to });
    }
    // the held hum
    const h = { to: throb, rise: 0.05, fade: 0.05 };
    tone(r, T, "sawtooth", 230, 230, 30, 0.045, { ...h, grit: true });
    tone(r, T, "sine", 1100, 1100, 30, 0.05, h);
    tone(r, T, "triangle", 7200, 7200, 30, 0.012, h);
  };

  // ===== The shotgun and the machine gun =====
  // Same layers as the rifle (crack, blast, thump, mechanism, short room), with no electric edge: these are powder guns.
  // Shotgun: a deep, wide BOOM: a big lowpassed blast, a heavy sub, and a fat midrange body.
  SOUNDS.shotgun = (r) => {
    crack(r, 0, 1, { slap: 0.12 });
    hiss(r, 0, "highpass", [9000, 4000], 0.5, 0.05, 0.55);
    hiss(r, 0, "lowpass", [5200, 900, 220], 0.75, 0.24, 1.3, { grit: true, slap: 0.2 });
    hiss(r, 0, "bandpass", [1800, 500], 1, 0.22, 0.35);
    punch(r, 0, 1.5, 0.24, 36); // the big kick
    tone(r, 0, "sine", 78, 32, 0.3, 0.55, { slide: 0.12, grit: true });
    tone(r, 0, "triangle", 210, 60, 0.1, 0.7, { slide: 0.05, grit: true });
  };
  // The double barrel's reload: the action breaks open ("clunk"), each fresh shell slides in ("thup"), and the
  // barrels snap shut (a hard double clack with a thump).
  SOUNDS.breakOpen = (r) => {
    clack(r, 0, 1100, 0.4);
    hiss(r, 0, "bandpass", [2000, 900], 2.5, 0.08, 0.25);
    tone(r, 0, "triangle", 300, 160, 0.06, 0.25, { slide: 0.04 });
  };
  SOUNDS.shellIn = (r) => {
    hiss(r, 0, "bandpass", [1400, 2600], 2, 0.05, 0.2, { rise: 0.02 });
    tone(r, 0.04, "triangle", 650, 480, 0.04, 0.18);
    clack(r, 0.045, 1900, 0.12);
  };
  SOUNDS.breakShut = (r) => {
    clack(r, 0, 2300, 0.45);
    clack(r, 0.018, 3400, 0.25);
    tone(r, 0, "sine", 160, 70, 0.07, 0.5, { slide: 0.03, grit: true });
  };
  // Machine gun round: short and punchy so 13 a second stay distinct: crack, a tight blast, a thump, the bolt.
  SOUNDS.mg = (r) => {
    crack(r, 0, 0.7, { slap: 0.08 });
    hiss(r, 0, "highpass", [9000, 5000], 0.6, 0.02, 0.35);
    hiss(r, 0, "lowpass", [2800, 700], 0.7, 0.05, 0.85, { grit: true, slap: 0.1 });
    punch(r, 0, 1.1, 0.075, 50); // a short, tight kick so 13 rounds a second stay separate thumps
    tone(r, 0, "triangle", 240, 90, 0.035, 0.35, { slide: 0.02, grit: true });
    clack(r, 0.025, 2800 + Math.random() * 400, 0.1);
  };
  // A bullet or pellet hitting terrain: a small snap and a puff.
  SOUNDS.bulletHit = (r) => {
    crack(r, 0, 0.15);
    hiss(r, 0, "bandpass", [2600 + Math.random() * 1200, 1000], 1.5, 0.05, 0.18);
  };
  // Casings landing: brass rings high, links clink dull, a shotgun shell goes "tok" (plastic hull, brass base).
  SOUNDS.tink = (r) => {
    const f = 4200 + Math.random() * 2200;
    tone(r, 0, "sine", f, f, 0.05, 0.05);
    tone(r, 0, "sine", f * 1.47, f * 1.47, 0.03, 0.025);
  };
  SOUNDS.linkTink = (r) => {
    tone(r, 0, "square", 2500 + Math.random() * 600, 2400, 0.02, 0.025);
    hiss(r, 0, "bandpass", [3200, 3000], 4, 0.025, 0.05);
  };
  SOUNDS.shellDrop = (r) => {
    tone(r, 0, "triangle", 900 + Math.random() * 200, 700, 0.04, 0.1);
    hiss(r, 0, "bandpass", [1600, 1200], 3, 0.03, 0.1);
    tone(r, 0, "sine", 3300, 3300, 0.03, 0.03);
  };
  // Switching weapons: two heavy mechanical clacks as one gun stows and the other locks on.
  SOUNDS.swap = (r) => {
    clack(r, 0, 1500, 0.3);
    clack(r, 0.08, 2400, 0.3);
    tone(r, 0.08, "sine", 140, 70, 0.06, 0.3, { grit: true });
  };

  // Health and shield (Dec 19 2026)
  // Shield takes a hit: a bright electric ping with a shimmer, like a hit sliding off a force field.
  SOUNDS.shieldHit = (r, k) => {
    const v = 0.6 + 0.4 * k;
    fm(r, 0, 3200, 1800, 2.01, 1.5, 0.12, 0.12 * v, { type: "sine" });
    tone(r, 0, "sine", 1500, 2300, 0.14, 0.14 * v, { fade: 1.6 });
    tone(r, 0, "triangle", 760, 520, 0.1, 0.1 * v);
    hiss(r, 0, "bandpass", [5200, 2600], 2, 0.1, 0.35 * v);
    arc(r, 0, 0.05, 0.05 * v, 2000, 8000);
  };
  // Shield breaks: a glassy shatter falling apart, an electric crackle and a dull drop.
  SOUNDS.shieldBreak = (r) => {
    fm(r, 0, 4200, 300, 1.41, 3, 0.35, 0.16, { type: "sine" });
    fan(r, 0, [5200, 3900, 2700], 0.3, 0.3, 0.06, "triangle");
    rattle(r, 0.01, 14, 0.3, 0.35);
    arc(r, 0, 0.18, 0.1, 1200, 7000);
    punch(r, 0, 0.6, 0.12, 50);
    tone(r, 0.04, "sine", 420, 90, 0.35, 0.12, { fade: 1.4 });
  };
  // Shield starts recharging: a soft electric hum rising in pitch.
  SOUNDS.shieldUp = (r) => {
    tone(r, 0, "sine", 260, 1040, 0.7, 0.09, { slide: 0.7, rise: 0.08, fade: 1.2 });
    tone(r, 0, "triangle", 130, 520, 0.7, 0.04, { slide: 0.7, rise: 0.08, fade: 1.2 });
    hiss(r, 0, "bandpass", [600, 3200], 3, 0.7, 0.08, { rise: 0.1 });
  };
  // Shield full again: two short bright notes.
  SOUNDS.shieldFull = (r) => {
    tone(r, 0, "sine", 1320, 1320, 0.09, 0.1);
    tone(r, 0.07, "sine", 1980, 1980, 0.16, 0.1);
    tone(r, 0.07, "triangle", 990, 990, 0.12, 0.04);
  };
  // Health hit (the shield didn't stop it): a heavy dull thump into the armour and a warning buzz.
  SOUNDS.hurt = (r, k) => {
    const v = 0.6 + 0.4 * k;
    punch(r, 0, 1.0 * v, 0.16, 38);
    clang(r, 0, [140, 211, 333], 0.22, 0.1 * v);
    hiss(r, 0, "lowpass", [1800, 400], 0.8, 0.1, 0.6 * v, { grit: true });
    tone(r, 0.05, "square", 220, 200, 0.12, 0.035 * v, { fade: 1 });
  };
  // Health pickup: a quick rising three-note chime.
  SOUNDS.heal = (r) => {
    [660, 880, 1320].forEach((f, i) => {
      tone(r, i * 0.06, "sine", f, f, 0.14, 0.12);
      tone(r, i * 0.06, "triangle", f * 2, f * 2, 0.08, 0.03);
    });
    hiss(r, 0, "highpass", [5000, 8000], 0.7, 0.22, 0.12, { rise: 0.05 });
  };
  // The marine goes down: a big armour crunch, a blast and a falling electric whine.
  SOUNDS.marineDown = (r) => {
    crack(r, 0, 0.7);
    punch(r, 0, 1.5, 0.4, 30);
    rumble(r, 0.02, 0.9, 0.8);
    clang(r, 0, [110, 165, 262, 415], 0.6, 0.16);
    fm(r, 0.03, 2400, 120, 1.5, 3, 0.8, 0.12);
    rattle(r, 0.05, 20, 0.5, 0.3);
  };

  // ===== Playing them =====
  let rig = null,
    menuRig = null, // a second output for sounds played while the level's own are frozen (the volume test in Settings)
    held = false; // is the game paused?
  // Browsers only allow sound after a key press or tap, so the rig is made on the first one.
  function wake() {
    if (!rig) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ac = new AC();
        rig = makeRig(ac, ac.destination);
      } catch (e) {
        return; // no sound available: the game plays on silently
      }
    }
    if (!held && rig.ac.state !== "running") rig.ac.resume().catch(() => {});
  }
  for (const ev of ["keydown", "pointerdown", "touchstart", "touchend"])
    addEventListener(ev, wake, { passive: true, capture: true });
  const volume = () => (typeof Settings === "undefined" ? 0.7 : Settings.sound);
  function play(name, power = 1) {
    const vol = volume();
    if (!rig || vol <= 0 || document.hidden) return;
    if (held && !menuRig) {
      const ac = new rig.ac.constructor();
      menuRig = makeRig(ac, ac.destination);
    }
    const r = held ? menuRig : rig;
    if (!held && r.ac.state !== "running") return;
    if (held) r.ac.resume().catch(() => {});
    const now = r.ac.currentTime,
      last = (r.last = r.last || {}); // when each sound last played, so one can't stack on itself
    if (now - (last[name] ?? -1) < 0.05) return;
    last[name] = now;
    r.out.gain.value = vol;
    r.t = now + 0.002;
    SOUNDS[name](r, Math.max(0, Math.min(1, power)));
  }
  function hold(on) {
    held = on;
    if (!rig) return;
    rig.out.gain.value = volume(); // a volume changed in the pause menu also counts for sounds still ringing
    (on ? rig.ac.suspend() : rig.ac.resume()).catch(() => {});
  }
  function stopDive() {
    if (!rig || !rig.dive) return;
    rig.dive.gain.setTargetAtTime(0, rig.ac.currentTime, 0.015);
    rig.dive = null;
  }
  function startCharge() {
    stopCharge();
    play("charge");
  }
  function stopCharge() {
    if (!rig || !rig.charge) return;
    rig.charge.gain.setTargetAtTime(0, rig.ac.currentTime, 0.02);
    const g = rig.charge;
    setTimeout(() => g.disconnect(), 300);
    rig.charge = null;
  }
  return { play, hold, stopDive, startCharge, stopCharge, SOUNDS, makeRig };
})();
