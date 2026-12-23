/*
 * room-cache.js — keeps the painted pictures of rooms ready, without running out of memory.
 *
 * The first time a room is shown, terrain.js paints the whole room once into one big picture (bakeRoom). That is
 * slow (up to half a second for the biggest rooms) and the pictures are large (4 bytes a pixel: Burning Canopy is
 * 34 MB, Bunker Entrance 66 MB). Phones limit how much picture memory a page may use (iOS Safari: 224 to 384 MB),
 * so the game can't keep every room it has shown. This file:
 *
 *   1. paints the rooms next door EARLY, a few milliseconds per frame while you play (ROOMCACHE.slice), the door
 *      nearest the marine first. So most doors open with no freeze. Walking into a door that is not ready yet
 *      paints faster while the screen fades out (ROOMCACHE.fadeSlice), and finishes the rest when the room opens.
 *   2. warms up while the screen is black: the room's trees, its canopy and the bugs' animation frames are painted
 *      during the fade, not on the first frames you see.
 *   3. frees the pictures of rooms you left when the total would pass ROOMCACHE.budget. The rooms beside the
 *      current one are kept as long as possible; the one you were in longest ago goes first. A freed room is
 *      painted again when you come back. Plant damage, smashed walls and open secrets are kept in the room's
 *      data, so it looks the same.
 *
 * Two rules keep this from causing stutter (Dec 22 2026):
 *   - A room next door may only push out another room next door if its door is much nearer (ROOMCACHE.nearer). Without
 *     this, a room whose neighbours don't all fit in the budget paints and frees them in turns, for ever.
 *   - Early painting runs once per picture shown, not once per game step, and rests after a slow picture.
 * When every room that fits is painted, the same time goes to the current room's bug animations that are still missing.
 *
 * game-scene.js calls RoomCache.enter() in loadRoom() and RoomCache.step() every game step.
 */
const ROOMCACHE = {
  budget: 36e6, // most room picture pixels kept at once (36 million pixels = about 144 MB)
  nearer: 25, // tiles: how much nearer a door must be before its room may push out another room next door
  slow: 20, // milliseconds: after a frame longer than this, early painting rests (at most 3 frames in a row)
  spare: 7, // milliseconds: the bugs' missing animation frames are painted only after frames whose work took less than this
  slice: 4, // milliseconds per frame for painting the next rooms early, during play
  fadeSlice: 14, // milliseconds per frame while the screen fades out to a door, for the room behind it
};

const RoomCache = (() => {
  let job = null, // { r, it }: the room being painted in pieces (it = bakeJob(r) from terrain.js)
    shown = -1, // the last picture (FrameClock.n) that early painting ran in
    rested = 0, // frames it has skipped in a row
    tick = 0; // counts room entries, to know which room was left longest ago
  const size = (r) => r.w * r.h * TILE * TILE;
  const used = (game) => Object.values(game.rooms).reduce((n, r) => n + (r.art ? size(r) : 0), 0);
  const nextTo = (r) => new Set(r.doors.map((d) => d.to));

  function release(r) {
    if (!r.art) return;
    r.art.canvas.width = r.art.canvas.height = 0; // Safari frees a canvas's memory only when its size goes to 0
    r.art = null;
    r.canopy = undefined; // canopy.js builds it again when it is needed
  }
  // Free room pictures until there is room for "need" more pixels. Never the current room; next-door rooms last.
  function trim(game, need = 0) {
    const cur = game.room,
      near = cur ? nextTo(cur) : new Set();
    let total = used(game) + need;
    const list = Object.values(game.rooms)
      .filter((r) => r.art && r !== cur)
      .sort((a, b) => near.has(a.id) - near.has(b.id) || (a.seen || 0) - (b.seen || 0));
    for (const r of list) {
      if (total <= ROOMCACHE.budget) break;
      total -= size(r);
      release(r);
    }
    return total <= ROOMCACHE.budget;
  }
  function done(r, art) {
    r.art = art;
    job = null;
  }
  function finish() {
    let s;
    while (!(s = job.it.next()).done);
    done(job.r, s.value);
  }
  function drop() {
    job = null; // a half-painted room is thrown away (painted again later)
  }

  // Entering a room: make sure its picture is ready (finish it if it was half painted), then keep memory in budget.
  function enter(game, r) {
    if (job && job.r === r) finish();
    else if (!r.art) {
      drop();
      r.art = bakeRoom(r);
    }
    r.seen = ++tick;
    trim(game);
  }

  // The next room to paint early: the unpainted room behind the door nearest the marine.
  function pick(game) {
    const r0 = game.room,
      p = game.p;
    if (!r0) return null;
    const doors = r0.doors
      .filter((d) => game.rooms[d.to] && !game.rooms[d.to].art)
      .map((d) => ({ d, far: Math.hypot((d.x + d.w / 2) * TILE - p.x, (d.y + d.h / 2) * TILE - p.y) }))
      .sort((a, b) => a.far - b.far);
    for (const { d, far } of doors) {
      const r = game.rooms[d.to];
      if (Keys.shut(d) && !game.got.has("key:" + d.lock)) continue; // he can't go in there yet
      if (makeRoom(game, size(r), far)) return r;
    }
    return null;
  }
  // Free room pictures for a room next door whose door is "far" pixels away: first rooms that are not next door, then
  // next-door rooms at least ROOMCACHE.nearer tiles farther away. Frees nothing and returns false if that isn't enough.
  function makeRoom(game, need, far) {
    const r0 = game.room,
      p = game.p,
      near = nextTo(r0),
      dist = (q) => Math.min(...r0.doors.filter((d) => d.to === q.id).map((d) => Math.hypot((d.x + d.w / 2) * TILE - p.x, (d.y + d.h / 2) * TILE - p.y))),
      list = Object.values(game.rooms)
        .filter((q) => q.art && q !== r0)
        .map((q) => ({ q, next: near.has(q.id), dist: near.has(q.id) ? dist(q) : 0 }))
        .filter((o) => !o.next || o.dist > far + ROOMCACHE.nearer * TILE)
        .sort((a, b) => a.next - b.next || (a.next ? b.dist - a.dist : (a.q.seen || 0) - (b.q.seen || 0)));
    let total = used(game) + need;
    if (total - list.reduce((n, o) => n + size(o.q), 0) > ROOMCACHE.budget) return false;
    for (const { q } of list) {
      if (total <= ROOMCACHE.budget) break;
      total -= size(q);
      release(q);
    }
    return true;
  }

  // Work for up to "ms" milliseconds. toward = the room behind the door being walked into, if any.
  function step(game, ms, toward = null) {
    const t0 = performance.now();
    if (!toward) {
      if (shown === FrameClock.n) return; // a late frame runs several game steps: paint in the first one only
      shown = FrameClock.n;
      if (FrameClock.ms > ROOMCACHE.slow && rested < 3) {
        rested++;
        return;
      }
      rested = 0;
    }
    if (toward && job && job.r !== toward) drop(); // that door comes first
    while (performance.now() - t0 < ms) {
      if (!job) {
        const r = toward ? (toward.art ? null : toward) : pick(game);
        if (!r) {
          // nothing left to paint: the bugs' missing animation frames, one at a time, if the last frame left time for it
          if (!toward && FrameClock.work < ROOMCACHE.spare) warm(game.room, 0.1);
          break;
        }
        if (toward) trim(game, size(r));
        job = { r, it: bakeJob(r) };
      }
      const s = job.it.next();
      if (s.done) done(job.r, s.value);
    }
    // the room behind the door is painted: use the rest of the time to warm it up
    if (toward && toward.art) warm(toward, ms - (performance.now() - t0));
  }

  // Paint, ahead of time, what a room shows on its first frames: its trees, its canopy and the bugs' animation frames
  // (each sprite file paints one missing frame per warm() call). Stops when the time is used up.
  function warm(r, ms) {
    const t0 = performance.now(),
      looks = new Set();
    for (const e of r.enemies || []) {
      if (e.S && !e.kind.boss) looks.add(e.S); // (a boss paints its own while it sleeps)
    }
    const jobs = [
      () => r.pod && DropPod.warm(),
      () => r.canopy === undefined && ((r.canopy = Canopy.build(r)), true),
      ...[...new Set((r.trees || []).map((t) => t.v))].map((v) => () => Trees.warm(v)),
      ...[...looks].filter((S) => S && S.warm).map((S) => () => S.warm()),
    ];
    for (const j of jobs) while (performance.now() - t0 < ms && j());
  }

  return { enter, step, warm, release, used: (game) => used(game), busy: () => (job ? job.r.id : null) };
})();
