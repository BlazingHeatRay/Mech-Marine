/*
 * scene-manager.js — the game is always showing one "scene": the main menu, Settings,
 * Controls, or a level (GameScene). Every scene has an update(dt) and a draw() function.
 * setScene() swaps to a new one; main.js calls the current scene's update and draw.
 */

let scene;
const setScene = (s) => {
  scene = s;
};
const toggleFullscreen = () => {
  try {
    document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen().catch(() => {});
  } catch (e) {}
};
