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
  const dt = Math.min(0.1, (now - last) / 1000); // seconds since the last frame (capped so a pause can't cause a huge jump)
  last = now;
  acc += dt;
  if (scene.fps !== undefined) scene.fps += (1 / Math.max(dt, 0.0001) - scene.fps) * 0.05; // smoothed frames-per-second for the debug overlay

  // 1. Update the game in fixed steps
  while (acc >= DT) {
    scene.update(DT);
    Input.endStep(); // forget "just pressed" keys once a step has seen them
    M.click = false;
    M.moved = false;
    acc -= DT;
  }

  // 2. Things that happen once per frame
  TouchUI.active = Settings.touch && scene instanceof GameScene; // touch buttons only show in levels
  Music.tick(dt, scene instanceof GameScene ? scene.music() : "menu"); // menus: Sector 7 March; levels: the room's song

  // 3. Draw, then copy to the screen with the CRT effect (lighter scanlines in levels)
  scene.draw();
  cv.style.cursor = scene instanceof GameScene ? "none" : "default"; // no pointer needed while playing
  present(dt, true, scene instanceof GameScene ? 0.35 : 1);

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.gameStarted = true; // index.html shows a "can't find its other files" message if this line is never reached
