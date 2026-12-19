/*
 * menu-scenes.js — the title menu, the Settings screen and the Controls screen.
 * Each one is a class with update(dt) (react to input) and draw() (paint the screen).
 */

class MenuScene {
  constructor() {
    this.t = 0;
    // "Continue" only shows when there is a saved game (made by stepping on a checkpoint).
    const save = GameScene.loadSave("campaign");
    this.menu = new ListMenu(
      [
        ...(save
          ? [
              {
                label: () => "Continue",
                act: (d) => {
                  if (!d) setScene(new GameScene("campaign", save));
                },
              },
            ]
          : []),
        {
          label: () => (save ? "New campaign" : "Campaign"),
          act: (d) => {
            if (!d) setScene(new GameScene("campaign"));
          },
        },
        {
          label: () => "Dev test",
          act: (d) => {
            if (!d) setScene(new GameScene("dev"));
          },
        },
        {
          label: () => "Controls",
          act: (d) => {
            if (!d) setScene(new ControlsScene());
          },
        },
        {
          label: () => "Settings",
          act: (d) => {
            if (!d) setScene(new SettingsScene());
          },
        },
      ],
      302,
      { w: 400, h: 38, step: 46, size: 24, clear: 0.72 } // low and see-through, so the marine's visor stays in view
    );
  }
  update(dt) {
    this.t += dt;
    this.menu.update();
  }
  draw() {
    drawBackdrop(this.t, "full");
    ctx.shadowColor = G.mid;
    ctx.shadowBlur = 24;
    text("MECH MARINE", VW / 2, 54, 64, G.bright, "center");
    ctx.shadowBlur = 0;
    this.menu.draw();
  }
}

class SettingsScene {
  constructor() {
    this.t = 0;
    this.menu = new ListMenu(
      [
        {
          label: () => "Touch controls: " + (Settings.touch ? "on" : "off"),
          act: () => {
            Settings.touch = !Settings.touch;
            Settings.save();
          },
        },
        {
          label: () => "Music: " + (Settings.music > 0 ? Math.round(Settings.music * 100) + "%" : "off"),
          act: (d) => {
            const L = [1, 0.7, 0.4, 0.2, 0],
              i = L.findIndex((v) => Math.abs(v - Settings.music) < 0.01);
            Settings.music = L[((i < 0 ? 1 : i) + (d < 0 ? L.length - 1 : 1)) % L.length];
            Settings.save();
          },
        },
        {
          label: () => "Sound effects: " + (Settings.sound > 0 ? Math.round(Settings.sound * 100) + "%" : "off"),
          act: (d) => {
            const L = [1, 0.7, 0.4, 0.2, 0],
              i = L.findIndex((v) => Math.abs(v - Settings.sound) < 0.01);
            Settings.sound = L[((i < 0 ? 1 : i) + (d < 0 ? L.length - 1 : 1)) % L.length];
            Settings.save();
            Sfx.play("land"); // let the player hear the new volume
          },
        },
        {
          label: () => "Debug overlay: " + (Settings.debug ? "on" : "off"),
          act: () => {
            Settings.debug = !Settings.debug;
            Settings.save();
          },
        },
        {
          label: () => "Toggle fullscreen",
          act: (d) => {
            if (!d) toggleFullscreen();
          },
        },
        {
          label: () => "Back",
          act: (d) => {
            if (!d) setScene(new MenuScene());
          },
        },
      ],
      138
    );
  }
  update(dt) {
    this.t += dt;
    this.menu.update();
    if (Input.hit("back")) setScene(new MenuScene());
  }
  draw() {
    drawBackdrop(this.t, true);
    text("SETTINGS", VW / 2, 80, 48, G.bright, "center");
    this.menu.draw();
  }
}

class ControlsScene {
  constructor() {
    this.t = 0;
    this.menu = new ListMenu(
      [
        {
          label: () => "Back",
          act: (d) => {
            if (!d) setScene(new MenuScene());
          },
        },
      ],
      436
    );
  }
  update(dt) {
    this.t += dt;
    this.menu.update();
    if (Input.hit("back")) setScene(new MenuScene());
  }
  draw() {
    drawBackdrop(this.t, true);
    text("CONTROLS", VW / 2, 72, 48, G.bright, "center");
    const rows = [
      ["Move", "Arrow keys or A / D"],
      ["Aim", "Hold up / down (+ move: diagonal)"],
      ["Jump", "Space, Z or K (hold for higher)"],
      ["Jet dash", "R (once per jump in the air)"],
      ["Ground slam", "Hold down + R in the air"],
      ["Fire", "C, J or left click"],
      ["Charged blast", "Rifle: hold fire 2 s, let go"],
      ["Switch weapon", "Q, 1 / 2 / 3 or mouse wheel"],
      ["Claw attack", "F, X or right click"],
      ["Dash attack", "Claw attack during a dash"],
      ["Aim the claws", "Hold up / down (down: in the air)"],
      ["Next area", "Walk through gaps in the walls"],
      ["Wall jump", "Jump while sliding down a wall"],
      ["Double jump", "Jump again in mid-air"],
      ["Back to menu", "Esc"],
    ];
    rows.forEach((r, i) => {
      text(r[0], 90, 108 + i * 19, 16, G.mid, "left");
      text(r[1], 340, 108 + i * 19, 16, G.bright, "left");
    });
    text("Find the wall grip in the campaign. Dev test has every ability.", VW / 2, 396, 8, G.dim, "center");
    text(
      "On a phone: turn on Touch controls in Settings. Slide your thumb on the pad to aim.",
      VW / 2,
      414,
      8,
      G.dim,
      "center"
    );
    this.menu.draw();
  }
}
