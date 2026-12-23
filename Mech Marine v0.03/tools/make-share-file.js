/*
 * make-share-file.js — packs the whole game into ONE html file that can be sent to friends.
 *
 * The normal index.html needs the css, js, fonts and audio folders next to it. If it is opened on its own
 * (sent by itself, or opened from inside a zip) nothing loads. The packed file has everything inside it.
 *
 * Run it from the game's folder with Node.js:
 *   node tools/make-share-file.js "Mech Marine.html"
 * An optional second name is a folder to take the mp3s from instead of audio/ (for example smaller copies).
 */
const fs = require("fs"),
  path = require("path");
const root = path.join(__dirname, ".."),
  outFile = process.argv[2] || "Mech Marine.html",
  audioDir = process.argv[3] || path.join(root, "audio");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const b64 = (p) => fs.readFileSync(p).toString("base64");

let html = read("index.html");
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error("not found in index.html: " + from);
  html = html.replace(from, () => to);
};

// 1. the stylesheet, with the font inside it
const css = read("css/style.css").replace(
  /url\("\.\.\/(fonts\/[^"]+)"\)/g,
  (m, p) => `url("data:font/woff2;base64,${b64(path.join(root, p))}")`
);
swap('<link rel="stylesheet" href="css/style.css">', `<style>\n${css}\n</style>`);

// 2. every song, stored as text that music.js unpacks
const songs = [...read("js/audio/music.js").matchAll(/"(audio\/[^"]+\.mp3)"/g)].map((m) => m[1]);
const packed = songs.map(
  (p) => `<script type="text/plain" id="file:${p}">${b64(path.join(audioDir, path.basename(p)))}</script>`
);
swap("<!-- Core: numbers, helpers, saved settings -->", packed.join("\n") + "\n\n<!-- Core: numbers, helpers, saved settings -->");

// 3. every script, in the same order
html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, p) => {
  const js = read(p);
  if (/<\/script/i.test(js)) throw new Error(p + " contains a closing script tag");
  return `<script>\n${js}\n</script>`;
});

const left = html.match(/<(script|link|img)[^>]+(src|href)="[^"]+"/g);
if (left) throw new Error("still points at other files: " + left.join(", "));
fs.writeFileSync(outFile, html);
console.log(`${outFile}: ${(fs.statSync(outFile).size / 1e6).toFixed(1)} MB, ${songs.length} songs`);
