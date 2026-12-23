/*
 * weapons.js — the marine's arsenal: which gun is out, switching between them, and calling each weapon file.
 *
 *   1 / 2 / 3       energy rifle / shotgun / machine gun
 *   Q or mouse wheel   next weapon (phone: the SWAP button)
 *
 * Switching takes WEAPON_SWAP seconds (a mechanical clack; no firing until it's done) and drops any rifle charge.
 * Shots already in the air keep flying after a switch.
 *
 * Called from game-scene.js: Weapons.update(game, dt), Weapons.draw(ctx, game, t) (shots and flashes, in front of
 * the marine), Weapons.drawGround(ctx) (casings lying on the ground, under the bugs), Weapons.reset() on a new room.
 */

const WEAPONS = ["rifle", "shotgun", "mg"];
const WEAPON_NAMES = { rifle: "ENERGY RIFLE", shotgun: "SHOTGUN", mg: "MACHINE GUN" };
const WEAPON_SWAP = 0.2;

const Weapons = {
  update(game, dt) {
    const p = game.p;
    if (!WEAPONS.includes(p.weapon)) p.weapon = "rifle";
    let want = null;
    const i = WEAPONS.indexOf(p.weapon);
    if (Input.hit("swap")) want = WEAPONS[(i + 1) % WEAPONS.length];
    if (Input.hit("swapBack")) want = WEAPONS[(i + WEAPONS.length - 1) % WEAPONS.length];
    WEAPONS.forEach((w, k) => {
      if (Input.hit("weapon" + (k + 1))) want = w;
    });
    if (want && want !== p.weapon) {
      if (p.weapon === "rifle") Rifle.cancel(game);
      p.weapon = want;
      p.swapT = WEAPON_SWAP;
      p.gunKick = 0.8; // the arm jolts as the new gun locks in
      p.weaponShow = 1.6; // the HUD flashes the name
      Sfx.play("swap");
    }
    p.swapT = Math.max(0, (p.swapT || 0) - dt);
    p.weaponShow = Math.max(0, (p.weaponShow || 0) - dt);
    const ready = p.swapT === 0;
    Rifle.update(game, dt, p.weapon === "rifle" && ready);
    Guns.update(game, dt, p.weapon, ready);
    Casings.update(dt, game.room);
  },
  draw(c, game, t) {
    Rifle.draw(c, game, t);
    Guns.draw(c);
  },
  drawGround(c) {
    Casings.draw(c);
  },
  reset() {
    Rifle.reset();
    Guns.reset();
    Casings.reset();
  },
};

// The HUD panel, top left under the health and shield bars (Dec 19 2026; it used to sit in the corner): the weapon's
// name and three slots, the current one lit. The name brightens for a moment after a switch. x, y = top left corner.
function drawWeaponPanel(p, x = 16, y = 0) {
  const w = 214,
    h = 36,
    flash = p.weaponShow > 0 ? Math.min(1, p.weaponShow / 0.4) : 0;
  ctx.fillStyle = G.dim;
  ctx.fillRect(x - 2, y > 0 ? y - 2 : 0, w + 4, h + (y > 0 ? 4 : 2));
  ctx.fillStyle = "rgba(7,16,12,.92)";
  ctx.fillRect(x, y, w, h);
  WEAPONS.forEach((wp, k) => {
    ctx.fillStyle = wp === p.weapon ? (wp === "rifle" ? "#8ffaff" : wp === "shotgun" ? "#ff6a4a" : "#e9c25a") : G.deep;
    ctx.fillRect(x + 10 + k * 12, y + 12, 8, 12);
  });
  text(WEAPON_NAMES[p.weapon] || "", x + 52, y + h / 2, 12, flash > 0.5 ? "#ffffff" : G.bright, "left");
  // the shotgun's two barrels: a red shell for each loaded one, an empty outline for each fired one
  if (p.weapon === "shotgun") {
    const loaded = p.sg ? p.sg.loaded : 2;
    for (let k = 0; k < 2; k++) {
      const sx = x + w - 34 + k * 14;
      ctx.fillStyle = k < loaded ? "#d8352a" : G.deep;
      ctx.fillRect(sx, y + 10, 8, 12);
      ctx.fillStyle = k < loaded ? "#e9c25a" : G.deep;
      ctx.fillRect(sx, y + 22, 8, 4);
    }
  }
}
