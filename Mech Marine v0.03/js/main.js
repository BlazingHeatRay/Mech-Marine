/*
 * main.js — starts the game and runs the main loop.
 *
 * The browser calls frame() about 60 times a second (requestAnimationFrame). The real time between
 * frames varies a little, so we use a "fixed timestep": the time is saved up in acc, and the game
 * is updated in exact 1/60-second steps (DT) for as many steps as fit. This keeps jumps and
 * physics identical on fast and slow computers. Drawing happens once per frame, after the steps.
 */

setScene(new MenuScene());

let last = performance.now(); // time of the previous frame (milliseconds)
let acc = 0; // time saved up that hasn't been simulated yet (seconds)

function frame(now) {
  const began = performance.now();
  let dt = Math.min(0.1, (now - last) / 1000); // seconds since the last frame (capped so a pause can't cause a huge jump)
  // Browsers report a 60 Hz frame as 16.6 or 16.7 ms, never exactly one step. Left alone, the rounding makes some frames
  // run no step and the next one two, which shows as a small hitch. So a time that is nearly 1, 2 or 3 steps counts as exactly that.
  for (const k of [1, 2, 3]) if (Math.abs(dt - k * DT) < 0.0012) dt = k * DT;
  FrameClock.n++;
  FrameClock.ms = dt * 1000;
  last = now;
  acc += dt;
  if (scene.fps !== undefined) scene.fps += (1 / Math.max(dt, 0.0001) - scene.fps) * 0.05; // smoothed frames-per-second for the debug overlay

  // 1. Update the game in fixed steps
  while (acc >= DT - 1e-6) {
    scene.update(DT);
    Input.endStep(); // forget "just pressed" keys once a step has seen them
    M.click = false;
    M.moved = false;
    acc -= DT;
  }

  // 2. Things that happen once per frame
  const playing = scene instanceof GameScene && !scene.paused; // in a level, with the pause menu closed
  TouchUI.active = Settings.touch && playing; // touch buttons only show while playing (in menus a tap is a click)
  Music.tick(dt, scene instanceof GameScene ? scene.music() : "menu"); // menus: Sector 7 March; levels: the room's song

  // 3. Draw, then copy to the screen with the CRT effect (lighter scanlines in levels)
  scene.draw();
  cv.style.cursor = playing ? "none" : "default"; // no pointer needed while playing
  present(dt, true, scene instanceof GameScene ? 0.35 : 1);

  FrameClock.work = performance.now() - began;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// The player clicked another window or switched tabs: open the pause menu, so nothing attacks him meanwhile.
function pauseAway() {
  if (scene instanceof GameScene && !scene.paused) scene.pause();
}
addEventListener("blur", pauseAway);
document.addEventListener("visibilitychange", () => document.hidden && pauseAway());

window.gameStarted = true; // index.html shows a "can't find its other files" message if this line is never reached
