/*
 * settings.js — the player's options (music and sound effect volume, touch buttons, debug overlay).
 * They are saved in the browser's localStorage, so they are remembered next time the game is opened.
 * Settings.load() runs straight away; Settings.save() is called whenever an option is changed.
 */

const Settings = {
  debug: false,
  music: 0.7,
  sound: 0.7, // sound effects
  touch: typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches, // touch buttons default on for phones/tablets
  load() {
    try {
      Object.assign(this, JSON.parse(localStorage.getItem("mm-settings") || "{}"));
    } catch (e) {}
  },
  save() {
    try {
      localStorage.setItem(
        "mm-settings",
        JSON.stringify({ debug: this.debug, touch: this.touch, music: this.music, sound: this.sound })
      );
    } catch (e) {}
  },
};
Settings.load();
