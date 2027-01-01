// The Arcade's window: what opens when you click a built Arcade with nothing
// picked (input.js). It holds one of the little games in `arcadeGames`: the quilt
// game (quiltview.js) or the dungeon adventure (dungeonview.js). It starts at a list of
// them (ArcadeList), and the Games button goes back there. Closed and opened
// again, it's at the game that was being played.
//
// The tower carries on behind it. The window has a button of its own to pause
// the tower, and shows its clock. The tower's messages (the banner, ui.js) move
// into the window while it's open, to a place where they cover no buttons.
//
// While it's open the mouse and the keys belong to it. It counts as a dialog
// (dialogOpen in camera.js), so the tower's own keys are off; it's first to hear
// every key, and passes the arrows and Space to the game; and the toolbar and
// top bar behind it can't be tabbed to. Space on a button reached with Tab
// presses that button, as on any page, and otherwise goes to the game, never
// both. Clicking a button doesn't leave it holding the keys.
//
// The game's clock is its own. The window asks for animation frames only while
// it's open, and gives the game the real time that went by, which has nothing to do with
// the tower's speed. Closed, or with the tab hidden, no time goes by.
//
// A game is an object with: `title`; `blurb`, `progress()` and `paintCard(c,
// width, height)`, for its place in the list; `element`, the id of its part of the
// window; `open()` and `close()`; `tick(ms)`; `resize()`; `letGo()`, when held keys and
// buttons should be forgotten; `keyDown(key)` and `keyUp(key)`; `wantsKeys()`, whether
// it has a use for them right now; and `attach()`, once, as the page loads.

const arcadeGames = () => [QuiltView, DungeonView];
const ARCADE_MAX_TICK_MS = 250; // after a hiccup, the game doesn't lurch to catch up
const ARCADE_GAME_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "];
const BEHIND_ARCADE_WINDOW = ["topbar", "decorbar", "toolbar", "roompanel"];

// The list of games, which goes in the window just as a game does: a button for
// each, with its picture and how the player's getting on.
const ArcadeList = {
  title: "The Arcade",
  element: "arcadelist",

  open() {
    document.getElementById("arcadewindow").classList.add("choosing");
    this._buttons().forEach((button, i) => {
      const game = arcadeGames()[i];
      button.querySelector("b").textContent = game.title;
      button.querySelector("span").textContent = game.blurb;
      button.querySelector("small").textContent = game.progress();
    });
    this.resize();
  },

  close() {
    document.getElementById("arcadewindow").classList.remove("choosing");
  },

  resize() {
    const scale = Math.min(3, window.devicePixelRatio || 1);
    this._buttons().forEach((button, i) => {
      const canvas = button.querySelector("canvas");
      const { clientWidth: width, clientHeight: height } = canvas;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const c = canvas.getContext("2d");
      c.scale(scale, scale);
      arcadeGames()[i].paintCard(c, width, height);
    });
  },

  // The arrows go from one to the other, and Space or Enter plays it.
  keyDown(key) {
    const buttons = this._buttons();
    if (key === " ") return;
    const at = buttons.indexOf(document.activeElement);
    const by = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
    buttons[at < 0 ? 0 : Math.max(0, Math.min(buttons.length - 1, at + by))].focus();
  },

  tick() {},
  letGo() {},
  keyUp() {},
  wantsKeys: () => false,

  _buttons() {
    return [...document.querySelectorAll("#arcadelist button")];
  },

  attach() {
    this._buttons().forEach((button, i) => button.addEventListener("click", () => ArcadeWindow.show(arcadeGames()[i])));
  },
};

const ArcadeWindow = {
  game: null, // the one being shown (or the list of them), or null while the window is closed
  _last: null, // the one to open at

  open() {
    if (this.game) return;
    const el = document.getElementById("arcadewindow");
    // Nothing behind it is held or focused any more. (An arcade that was tapped
    // stays hovered, so its tooltip is there to read once the window's closed.)
    heldKeys.clear();
    for (const id of BEHIND_ARCADE_WINDOW) document.getElementById(id).inert = true;
    document.getElementById("arcadewindow-news").appendChild(document.getElementById("banner"));
    el.classList.add("shown");
    this._spaceDown = false;
    this._lastFrame = null;
    this.show(this._last ?? ArcadeList);
    if (this.game) this._frameId = requestAnimationFrame((now) => this._frame(now));
  },

  // Put a game, or the list of them, in the window in place of what's there.
  show(game) {
    const before = this.game;
    this.game = this._last = game;
    if (before) document.getElementById(before.element).hidden = true;
    document.getElementById("arcadewindow-title").textContent = game.title;
    document.getElementById("arcadewindow-games").hidden = game === ArcadeList;
    document.getElementById(game.element).hidden = false;
    this.focus();
    this._safely(() => {
      if (before) before.close();
      game.open();
      this._showTower();
    });
  },

  close() {
    const { game } = this;
    if (!game) return;
    this.game = null; // first, so a problem in the game can't keep it open
    cancelAnimationFrame(this._frameId);
    document.getElementById("arcadewindow").classList.remove("shown");
    document.getElementById(game.element).hidden = true;
    for (const id of BEHIND_ARCADE_WINDOW) document.getElementById(id).inert = false;
    document.body.appendChild(document.getElementById("banner"));
    if (document.activeElement) document.activeElement.blur();
    game.close();
  },

  // The keys go to the game again, rather than to a button.
  focus() {
    document.querySelector("#arcadewindow .frame").focus({ preventScroll: true });
  },

  _frame(now) {
    if (!this.game) return;
    this._frameId = requestAnimationFrame((next) => this._frame(next));
    const ms = this._lastFrame === null || document.hidden ? 0 : Math.min(now - this._lastFrame, ARCADE_MAX_TICK_MS);
    this._lastFrame = now;
    this._safely(() => {
      this.game.tick(ms);
      this._showTower();
    });
  },

  // A problem in the game closes the window, and leaves the tower be.
  _safely(fn) {
    try {
      fn();
    } catch (e) {
      console.error("Something went wrong in the Arcade's game:", e);
      this.close();
      this._last = null; // or the other game could never be reached
      UI.announce("Something went wrong in the Arcade's game, so its window has closed. Your tower is fine.");
    }
  },

  // The tower's clock, and whether it's paused. (Only when it changes.)
  _showTower() {
    const paused = Clock.speed === 0;
    // The day and the time on lines of their own, as the row it's in is a narrow one.
    const label = `${Clock.label().replace(" ", "\n")}${paused ? "\n(paused)" : ""}`;
    if (label === this._towerLabel) return;
    this._towerLabel = label;
    document.getElementById("arcadewindow-clock").textContent = label;
    document.getElementById("arcadewindow-pause").textContent = paused ? "Play tower" : "Pause tower";
  },

  attach() {
    const el = document.getElementById("arcadewindow");
    document.getElementById("arcadewindow-close").addEventListener("click", () => this.close());
    document.getElementById("arcadewindow-games").addEventListener("click", () => this.show(ArcadeList));
    document.getElementById("arcadewindow-pause").addEventListener("click", () => {
      Clock.togglePause();
      UI.setSpeed(Clock.speed);
      this._showTower();
    });
    // So a clicked button doesn't take the keys away from the game.
    el.addEventListener("mousedown", (e) => {
      if (e.target.closest("button")) e.preventDefault();
    });
    el.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press on a button

    window.addEventListener("keydown", (e) => {
      if (!this.game || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) this.close();
        return;
      }
      const onButton = document.activeElement && document.activeElement.closest("#arcadewindow button");
      if (e.key === "Enter" && e.repeat && onButton) e.preventDefault(); // or holding it presses over and over
      if (!ARCADE_GAME_KEYS.includes(e.key)) return;
      e.stopImmediatePropagation();
      if (e.key === " ") {
        if (onButton) return; // the browser presses it
        e.preventDefault();
        if (e.repeat || this._spaceDown) return;
        this._spaceDown = true;
      } else {
        e.preventDefault(); // or the page might scroll
        if (e.repeat) return; // the game has a steadier repeat of its own
        if (onButton && this.game.wantsKeys()) this.focus();
      }
      this._safely(() => this.game.keyDown(e.key));
    }, true);
    window.addEventListener("keyup", (e) => {
      if (!this.game) return;
      if (e.key === " " && this._spaceDown) {
        e.preventDefault(); // some browsers press a button as Space comes up
        this._spaceDown = false;
      }
      this.game.keyUp(e.key);
    }, true);
    // A key or button let go elsewhere is never heard of again.
    const letGo = () => {
      this._spaceDown = false;
      if (this.game) this.game.letGo();
    };
    window.addEventListener("blur", letGo);
    document.addEventListener("visibilitychange", letGo);
    window.addEventListener("resize", () => {
      if (this.game) this._safely(() => this.game.resize());
    });
    for (const game of [ArcadeList, ...arcadeGames()]) game.attach();
  },
};
