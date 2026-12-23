/*
 * menu-scenes.js — the title menu, the Settings screen, the Controls screen and the pause menu.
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
    text("v" + GAME_VERSION, VW - 16, VH - 18, 16, G.mid, "right"); // the build number (GAME_VERSION in constants.js)
  }
}

// The Settings list, used by the Settings screen and by the pause menu. back() is what its Back button does.
function settingsMenu(back) {
  return new ListMenu(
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
          if (!d) back();
        },
      },
    ],
    138
  );
}

class SettingsScene {
  constructor() {
    this.t = 0;
    this.menu = settingsMenu(() => setScene(new MenuScene()));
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

// The list of controls, used by the Controls screen and by the pause menu.
function drawControlsList() {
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
    ["Pause menu", "Esc or P"],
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
    drawControlsList();
    this.menu.draw();
  }
}

// The pause menu, shown over a frozen level (game-scene.js opens it with pause() and closes it with resume()).
// page = "main", "settings" or "controls". While it is open the level's update() doesn't run, so nothing moves;
// "shot" is a picture of the level at the moment of the pause, drawn dimmed behind the menu.
class PauseMenu {
  constructor(game) {
    this.game = game;
    this.shot = null;
    const go = (page) => (d) => {
      if (!d) this.page = page;
    };
    const main = () => (this.page = "main");
    this.page = "main";
    this.menus = {
      main: new ListMenu(
        [
          {
            label: () => "Resume",
            act: (d) => {
              if (!d) game.resume();
            },
          },
          { label: () => "Settings", act: go("settings") },
          { label: () => "Controls", act: go("controls") },
          {
            label: () => "Quit to title",
            act: (d) => {
              if (!d) game.quit();
            },
          },
        ],
        190,
        { w: 400, h: 44, step: 56, size: 24 }
      ),
      settings: settingsMenu(main),
      controls: new ListMenu([{ label: () => "Back", act: go("main") }], 436),
    };
  }
  update() {
    // Esc or P steps back: from Settings or Controls to the pause menu, from there into the game
    if (Input.hit("pause")) {
      if (this.page === "main") this.game.resume();
      else this.page = "main";
      return;
    }
    this.menus[this.page].update();
  }
  draw() {
    if (!this.shot) {
      this.shot = document.createElement("canvas");
      this.shot.width = VW;
      this.shot.height = VH;
      const c = this.shot.getContext("2d");
      this.game.drawLevel();
      c.drawImage(buf, 0, 0);
      c.fillStyle = "rgba(3,9,6,.78)";
      c.fillRect(0, 0, VW, VH);
    }
    ctx.drawImage(this.shot, 0, 0);
    const menu = this.menus[this.page];
    if (this.page === "controls") drawControlsList();
    else if (this.page === "settings") text("SETTINGS", VW / 2, 80, 48, G.bright, "center");
    else {
      text("PAUSED", VW / 2, 124, 48, G.bright, "center");
      if (menu.i === menu.items.length - 1 && this.game.key === "campaign")
        text("Progress since the last save is lost.", VW / 2, 432, 16, G.mid, "center");
    }
    menu.draw();
  }
}
