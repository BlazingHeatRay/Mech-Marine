/*
 * crt.js — the retro green monitor look.
 * present() copies the hidden drawing canvas onto the visible one, adding scanlines, a dark
 * edge (vignette), a green tint, the occasional picture glitch and a rolling bright bar.
 */

const CRT = { next: 2, burst: 0, kind: 0, bar: -1, band: 0 };
const scanTile = document.createElement("canvas");
scanTile.width = 4;
scanTile.height = 4;
{
  const s = scanTile.getContext("2d");
  s.fillStyle = "rgba(0,0,0,.3)";
  s.fillRect(0, 0, 4, 2);
}
const scanPat = out.createPattern(scanTile, "repeat");
const vig = out.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VH * 0.95);
vig.addColorStop(0, "rgba(0,0,0,0)");
vig.addColorStop(1, "rgba(0,0,0,.6)");
function present(dt, crt, scan = 1) {
  out.imageSmoothingEnabled = false;
  out.fillStyle = "#000";
  out.fillRect(0, 0, VW, VH);
  if (!crt) {
    out.drawImage(buf, 0, 0, VW, VH);
    return;
  }
  CRT.next -= dt;
  if (CRT.next <= 0) {
    CRT.burst = 0.08 + Math.random() * 0.3;
    CRT.kind = Math.random() < 0.5 ? 0 : 1;
    CRT.band = Math.random() * VH;
    CRT.next = 1.5 + Math.random() * 5;
    if (Math.random() < 0.35) CRT.bar = 0;
  }
  if (CRT.bar >= 0) {
    CRT.bar += dt * 0.45;
    if (CRT.bar > 1.2) CRT.bar = -1;
  }
  if (CRT.burst > 0) {
    CRT.burst -= dt;
    if (CRT.kind === 0)
      out.drawImage(buf, (Math.random() - 0.5) * 18, 0, VW, VH); // whole-screen jitter
    else
      for (let y = 0; y < VH; y += 16) {
        const dx = Math.abs(y - CRT.band) < 120 ? (Math.random() - 0.5) * 60 : 0;
        out.drawImage(buf, 0, y, VW, 16, dx, y, VW, 16);
      } // tearing band
    out.fillStyle = "rgba(150,255,170,.14)";
    for (let i = 0; i < 3; i++) out.fillRect(0, Math.random() * VH, VW, 1 + Math.random() * 3);
  } else out.drawImage(buf, 0, 0, VW, VH);
  out.globalAlpha = scan;
  out.fillStyle = scanPat;
  out.fillRect(0, 0, VW, VH);
  out.globalAlpha = 1;
  out.fillStyle = "rgba(40,255,90,.05)";
  out.fillRect(0, 0, VW, VH);
  out.fillStyle = vig;
  out.fillRect(0, 0, VW, VH);
  if (CRT.bar >= 0) {
    const y = CRT.bar * VH - 60,
      g = out.createLinearGradient(0, y, 0, y + 120);
    g.addColorStop(0, "rgba(120,255,150,0)");
    g.addColorStop(0.5, "rgba(120,255,150,.09)");
    g.addColorStop(1, "rgba(120,255,150,0)");
    out.fillStyle = g;
    out.fillRect(0, y, VW, 120);
  }
}
