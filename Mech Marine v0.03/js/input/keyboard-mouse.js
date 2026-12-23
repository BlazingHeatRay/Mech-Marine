/*
 * keyboard-mouse.js — reads the keyboard and mouse.
 *
 * The game never asks "is the Space key down?" directly. It asks about ACTIONS instead:
 *   Input.held('jump')  true while any jump key is held
 *   Input.hit('jump')   true only on the step the key was first pressed
 * The "map" below says which keys belong to which action, so changing the controls only means
 * editing that list. Touch buttons (touch.js) pretend to be keys called 'TouchJump' and so on.
 * M holds the mouse: its position on the game screen, and whether it moved or clicked.
 */

const Input = (() => {
  const down = {},
    pressed = {};
  const map = {
    left: ["ArrowLeft", "KeyA"],
    right: ["ArrowRight", "KeyD"],
    up: ["ArrowUp", "KeyW"],
    down: ["ArrowDown", "KeyS"],
    jump: ["Space", "KeyZ", "KeyK", "TouchJump"],
    dash: ["KeyR", "TouchDash"],
    confirm: ["Enter", "Space", "KeyZ"],
    back: ["Escape", "Backspace", "TouchBack"],
  };
  map.left.push("TouchLeft");
  map.right.push("TouchRight");
  map.up.push("TouchUp");
  map.down.push("TouchDown");
  map.pause = [...map.back, "KeyP"]; // open / close the pause menu in a level (P also works in fullscreen, where the browser keeps Esc)
  map.melee = ["KeyF", "KeyX", "MouseMelee", "TouchMelee"]; // claw attack (hold up / down to aim it)
  map.fire = ["KeyC", "KeyJ", "MouseFire", "TouchFire"]; // fire the current weapon (rifle: hold to charge)
  map.swap = ["KeyQ", "WheelDown", "TouchSwap"]; // next weapon
  map.swapBack = ["WheelUp"]; // previous weapon
  map.weapon1 = ["Digit1"]; // energy rifle
  map.weapon2 = ["Digit2"]; // shotgun
  map.weapon3 = ["Digit3"]; // machine gun
  // the mouse wheel: each notch is a quick press of WheelUp / WheelDown
  addEventListener(
    "wheel",
    (e) => {
      const code = e.deltaY > 0 ? "WheelDown" : "WheelUp";
      Input.setVirtual(code, true);
      setTimeout(() => Input.setVirtual(code, false), 40);
    },
    { passive: true }
  );
  addEventListener("keydown", (e) => {
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (!down[e.code]) pressed[e.code] = true;
    down[e.code] = true;
  });
  addEventListener("keyup", (e) => {
    down[e.code] = false;
  });
  addEventListener("blur", () => {
    for (const k in down) down[k] = false;
  });
  const any = (a, t) => map[a].some((c) => t[c]);
  return {
    held: (a) => any(a, down),
    hit: (a) => any(a, pressed),
    hitCode: (c) => !!pressed[c],
    endStep() {
      for (const k in pressed) delete pressed[k];
    },
    setVirtual(c, on) {
      if (on && !down[c]) pressed[c] = true;
      down[c] = on;
    },
  }; // on-screen touch buttons press these codes
})();
const M = { x: 0, y: 0, moved: false, click: false, over: false };
(() => {
  const cv = document.getElementById("c");
  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    M.x = ((e.clientX - r.left) * VW) / r.width;
    M.y = ((e.clientY - r.top) * VH) / r.height;
  };
  cv.addEventListener("mousemove", (e) => {
    pos(e);
    M.moved = true;
    M.over = true;
  });
  cv.addEventListener("mouseleave", () => {
    M.over = false;
  });
  cv.addEventListener("click", (e) => {
    pos(e);
    M.moved = true;
    M.click = true;
  });
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  cv.addEventListener("mousedown", (e) => {
    if (e.button === 2) Input.setVirtual("MouseMelee", true);
    if (e.button === 0) Input.setVirtual("MouseFire", true);
  }); // right click = claw attack, left click = fire (hold to charge)
  addEventListener("mouseup", (e) => {
    if (e.button === 2) Input.setVirtual("MouseMelee", false);
    if (e.button === 0) Input.setVirtual("MouseFire", false);
  });
})();
