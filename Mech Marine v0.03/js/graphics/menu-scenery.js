/*
 * menu-scenery.js — the space scene behind the menus. drawBackdrop(t) draws all of it, back to front:
 * stars, the ghostly marine (menu-marine.js), the planet (menu-planet.js), the wrecked colony (menu-colony.js),
 * and the warship with its weapons (menu-warship.js). t is the time in seconds.
 * Everything here is pixel art on the 2x2 grid described in pixel-art.js: no smooth lines, circles or blurs.
 */

const stars = Array.from({ length: 90 }, () => ({
  x: Math.random() * VW,
  y: Math.random() * VH,
  s: Math.random() * 1.6 + 0.4,
}));
function drawBackdrop(t, planet) {
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, "#010203");
  g.addColorStop(1, "#070a10");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VW, VH);
  ctx.fillStyle = "#8fa7cc";
  for (const s of stars) {
    ctx.globalAlpha = 0.2 + 0.18 * s.s;
    ctx.fillRect(Math.floor(((((s.x - t * 6 * s.s) % VW) + VW) % VW) / 2) * 2, Math.floor(s.y / 2) * 2, 2, 2);
  }
  ctx.globalAlpha = 1;
  if (!planet) return;
  const full = planet === "full"; // the title menu gets everything; Settings and Controls just the planet
  spaceStep(t, full);
  if (full) {
    MenuMarine.draw(t);
    Colony.draw(t);
  }
  Planet.draw(t);
  drawBooms();
  if (full) {
    drawBeam(t);
    Warship.draw(t);
    drawBullets();
  }
}
