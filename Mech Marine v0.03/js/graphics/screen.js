/*
 * screen.js — the drawing surfaces and the text helper.
 *
 *   cv / out  the canvas you actually see on the web page
 *   buf / ctx a hidden 960x540 canvas that everything is drawn into first. Each frame,
 *             crt.js copies it onto the visible canvas with the retro monitor effect.
 *   text()    draws a line of text in the blocky pixel font
 * Nearly every drawing function uses "ctx", so this file must load before them.
 */

const cv = document.getElementById("c"),
  out = cv.getContext("2d");
const buf = document.createElement("canvas");
buf.width = VW;
buf.height = VH;
const ctx = buf.getContext("2d"); // everything draws into this buffer at 960x540, then the CRT pass copies it to the screen canvas
const FONT = '"Press Start 2P","Courier New",monospace'; // blocky pixel font; sizes in multiples of 8 stay crisp
if (document.fonts) document.fonts.load('16px "Press Start 2P"');
function text(s, x, y, size, color, align = "left") {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
}
