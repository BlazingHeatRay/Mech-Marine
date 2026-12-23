/*
 * room-builder.js — turns a room's text map (from levels.js) into the data the game runs on.
 *
 * buildRoom() makes a "grid": one number per tile.
 *   0 = air   1 = solid   2 = fire   3 = cave wall (background only, you can walk through it)
 *   4 = bottomless pit (X tiles: fall in and you're defeated)
 *   5 = sky barrier (! tiles: an invisible wall. It may replace the room's edge tiles. See collision.js)
 * Door gaps get a side: 'w'/'e' (in a side wall), 'n' (a hole in the ceiling) or 's' (a hole in the floor).
 * It also cuts the door gaps out of the walls, records the vine "grip walls", places the trees,
 * and asks Mech.parse() for the platforms, breakable walls, hidden areas and pickups.
 */

function buildRoom(id, d) {
  let spawn = d.spawn,
    doors = d.doors;
  if (d.map) {
    d.h = d.map.length;
    d.w = d.map[0].length;
    d.solids = [];
    d.haz = [];
    d.cave = [];
    d.treeSpots = [];
    let di = 0;
    doors = [];
    d.grip = [];
    d.bark = [];
    d.pit = [];
    d.sky = [];
    d.map.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === "W") {
          d.solids.push([x, y, 1, 1]);
          d.grip.push([x, y]);
        } else if (ch === "#" || ch === "B" || ch === "b") d.solids.push([x, y, 1, 1]);
        else if (ch === "F") d.haz.push([x, y, 1, 1]);
        else if (ch === "c" || ch === "h" || ch === "_")
          d.cave.push([x, y, 1, 1]); // "_" = platform with the back wall behind it
        else if (ch === "K" || (ch === "~" && (d.map[y - 1]?.[x] === "K" || d.map[y + 1]?.[x] === "K"))) {
          d.cave.push([x, y, 1, 1]); // the giant tree's trunk: you pass in front of it
          d.bark.push([x, y]);
        } else if (ch === "E" && row[x - 1] === "c" && row[x + 1] === "c") d.cave.push([x, y, 1, 1]); // a checkpoint in front of a back wall
        else if (ch === "X")
          d.pit.push([x, y]); // bottomless pit (also cuts through the room's edge)
        else if (ch === "!") d.sky.push([x, y]); // invisible barrier: you see the background through it
        else if (ch === "S") spawn = [x, y + 1];
        else if (ch === "T") d.treeSpots.push([x, y]);
        else if (ch === "D") {
          // a door gap. In a side wall: D is the bottom tile of a 1-wide, 3-tall gap.
          // In the top or bottom row: D is the middle tile of a 3-wide, 1-tall hole in the ceiling or floor.
          const n = d.map.length;
          if (y === 0) doors.push({ ...d.doors[di++], x: x - 1, y: 0, w: 3, h: 1, side: "n" });
          else if (y === n - 1) doors.push({ ...d.doors[di++], x: x - 1, y, w: 3, h: 1, side: "s" });
          else doors.push({ ...d.doors[di++], x, y: y - 2, h: 3, side: x === 0 ? "w" : "e" });
        }
      })
    );
  }
  const g = new Uint8Array(d.w * d.h);
  const fill = (x, y, w, h, v = 1) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++)
        if (i >= 0 && j >= 0 && i < d.w && j < d.h && (v === 1 || !g[j * d.w + i])) g[j * d.w + i] = v;
  };
  fill(0, 0, d.w, 1);
  fill(0, d.h - 1, d.w, 1);
  fill(0, 0, 1, d.h);
  fill(d.w - 1, 0, 1, d.h);
  d.solids.forEach((s) => fill(...s));
  (d.haz || []).forEach((s) => fill(...s, 2));
  (d.cave || []).forEach((s) => fill(...s, 3));
  for (const [x, y] of d.sky || []) g[y * d.w + x] = 5; // after the edges, so a ! can replace an edge tile
  for (const o of doors)
    for (let j = o.y; j < o.y + o.h; j++)
      for (let i = o.x; i < o.x + (o.w || 1); i++)
        if (i >= 0 && j >= 0 && i < d.w && j < d.h) g[j * d.w + i] = 0; // carve the passage
  for (const [x, y] of d.pit || []) g[y * d.w + x] = 4;
  const M = d.map ? Mech.parse(d.map) : { plats: [], pickups: [], walls: [], wallAt: new Map(), secrets: [] }; // platforms, pickups, breakable walls, hidden areas
  for (const pl of M.plats) pl.theme = d.theme || "jungle"; // platforms are drawn to match the room
  // The way out of a boss arena (bossLift: its left column): an express elevator set flush into the floor under its track.
  // It waits down there, dead, until the boss is beaten (Keys.enter and Keys.bossDown switch it on).
  const exit = d.bossLift && M.plats.find((q) => q.axis === "v" && q.sx === d.bossLift * TILE);
  if (exit) Object.assign(exit, { max: exit.max + TILE, sy: exit.max + TILE, style: "exit", speed: 280, delay: 0.7, noDrop: true, locked: true });
  for (const sc of M.secrets) if (sc.cave) for (const [x, y] of sc.cells) g[y * d.w + x] = 3; // pickups inside a hidden cave get the cave backdrop too
  const bark = new Uint8Array(d.w * d.h);
  for (const [x, y] of d.bark || []) bark[y * d.w + x] = 1; // tree trunk tiles (drawn as bark instead of cave wall)
  const grip = new Uint8Array(d.w * d.h);
  for (const [x, y] of d.grip || []) grip[y * d.w + x] = 1; // vine-covered walls anyone can climb
  const room = {
    id,
    name: d.name,
    theme: d.theme || "jungle", // which look: "jungle" or "hive" (the bug bunker)
    rideCam: d.rideCam, // which rides lock the camera (see camera.js); nothing = the usual ones
    w: d.w,
    h: d.h,
    grid: g,
    grip,
    bark,
    spawn,
    doors: doors.map((o) => ({ w: 1, ...o })),
    trees: Trees.variants(d.treeSpots || []),
    enemies: Enemies.make(d), // see enemies.js; pens, specimens, screens and signs are only used in the Hive Test room
    pens: d.pens || [],
    specimens: d.specimens || [],
    screens: d.screens || [],
    signs: d.signs || [],
    exitLift: exit || null, // the boss arena's way out
    arena: d.arena, // boss arena camera zone, in tiles (game-scene.js, arenaCam)
    ...M,
  };
  room.pod = DropPod.place(room, d); // the marine's drop pod behind the start, or null (drop-pod.js)
  room.gate = BunkerGate.place(d); // the gear gate into the Hive Bunker, or null (bunker-gate.js)
  return room;
}
