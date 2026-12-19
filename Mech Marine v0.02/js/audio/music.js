/*
 * music.js — background music.
 *
 * Each song is an <audio> element that loops. Music.tick(dt, name) is called once per frame by
 * main.js with the name of the song that should be playing ('menu', 'jungle' or 'hive'). Songs fade in
 * and out instead of cutting, so switching between the menu and a level sounds smooth.
 * To add a song: put the mp3 in the audio folder and add a line to TRACKS below, then give a
 * world or room "music: 'yourName'" in data/levels.js.
 */

// Browsers won't play sound until the player presses a key or taps, so the wanted track starts on the first input.
const Music = (() => {
  const TRACKS = {
    menu: "audio/sector-7-march.mp3", // title menu: Sector 7 March
    jungle: "audio/jungle-watch.mp3", // jungle areas: Jungle Watch
    hive: "audio/machine-room-march.mp3", // the Hive Bunker: Machine Room March
  };
  // In the single-file version of the game the songs are stored inside the page as text. This unpacks one
  // into something an <audio> element can play. In the normal version it just returns the mp3's path.
  const source = (path) => {
    const packed = document.getElementById("file:" + path);
    if (!packed) return path;
    const raw = atob(packed.textContent.trim()),
      bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    packed.remove(); // the text copy isn't needed any more
    return URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  };
  const els = {};
  let want = null,
    unlocked = false;
  const el = (n) => {
    if (!els[n]) {
      const a = new Audio(source(TRACKS[n]));
      a.loop = true;
      a.preload = "auto";
      a.volume = 0;
      a.fade = 0;
      els[n] = a;
    }
    return els[n];
  };
  function tick(dt, name) {
    want = TRACKS[name] ? name : null;
    const vol = Settings.music;
    if (want) el(want);
    for (const n in els) {
      const a = els[n],
        on = n === want && !document.hidden;
      a.fade = Math.max(0, Math.min(1, a.fade + ((on ? 1 : -1) * dt) / (on ? 1.2 : 0.8))); // fade in over 1.2 s, out over 0.8 s
      a.volume = Math.max(0, Math.min(1, a.fade * vol));
      if (on && unlocked && vol > 0 && a.paused) a.play().catch(() => {});
      if (a.fade <= 0 && !a.paused) {
        a.pause();
        if (n !== want) a.currentTime = 0;
      }
    }
  } // a track that faded out starts from the top next time
  const unlock = () => {
    if (unlocked) return;
    unlocked = true;
    if (want && els[want])
      els[want].play().catch(() => {
        unlocked = false;
      });
  };
  for (const ev of ["keydown", "pointerdown", "touchstart"]) addEventListener(ev, unlock, { passive: true });
  return { tick };
})();
