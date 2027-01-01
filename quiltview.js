// Scrap Basket on the screen: draws the quilt, and turns keys, buttons, clicks
// and taps into moves. The rules are in quilt.js, and the window around it in
// arcadewindow.js. Also the best quilt, drawn small for the Arcade's wall
// (render.js).
//
// The board is a canvas of QUILT_SIZE squares by QUILT_SIZE and the tray's
// rows, redrawn only when something on it changes. Each fabric has a pattern as
// well as a colour, dark on light or light on dark, so they can be told apart
// without seeing colour. The dashed line down the middle is there for matching
// the left and right.
//
// A quilt waits while a card is over it (how to play, or "finish now?"). Holding an
// arrow or its button repeats it; turning and dropping happen once a press.

const QUILT_MAX_SQUARE = 38; // pixels; a bigger screen gets a bigger board, up to this
const QUILT_SIDE_WIDTH = 312; // what the buttons beside the board need, on a wide screen (see index.html)
const QUILT_HOLD_MS = 230; // holding an arrow: how long before it repeats...
const QUILT_REPEAT_MS = 75; // ...and how often it does then
const QUILT_GLIDE_MS = 160; // a patch drifting down a row glides, rather than jumps
const QUILT_TAP_SLACK = 0.45; // a tap this far outside a gap (in squares) still mends it

// What each fabric looks like: on the board, and as the 2 by 2 pixels of a square
// on the Arcade's wall.
const FABRIC_ART = {
  f: {
    wall: ["#f6b3c2", "#a3274f", "#f6b3c2", "#f6b3c2"],
    paint(c, s) {
      c.fillStyle = "#f9c3cf";
      c.fillRect(0, 0, s, s);
      c.fillStyle = "#a3274f";
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
        disc(c, s * (0.5 + 0.21 * Math.cos(angle)), s * (0.5 + 0.21 * Math.sin(angle)), s * 0.145);
      }
      c.fillStyle = "#fff2b0";
      disc(c, s * 0.5, s * 0.5, s * 0.11);
    },
  },
  d: {
    wall: ["#21446b", "#21446b", "#21446b", "#f4ecd8"],
    paint(c, s) {
      c.fillStyle = "#21446b";
      c.fillRect(0, 0, s, s);
      c.fillStyle = "#f4ecd8";
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) disc(c, s * x, s * y, s * 0.11);
    },
  },
  s: {
    wall: ["#f5d468", "#8a4a14", "#f5d468", "#8a4a14"],
    paint(c, s) {
      c.fillStyle = "#f5d468";
      c.fillRect(0, 0, s, s);
      c.fillStyle = "#8a4a14";
      for (const x of [0.1, 0.43, 0.76]) c.fillRect(s * x, 0, s * 0.14, s);
    },
  },
  c: {
    wall: ["#1f6b45", "#dcefdc", "#dcefdc", "#1f6b45"],
    paint(c, s) {
      c.fillStyle = "#e6f3e3";
      c.fillRect(0, 0, s, s);
      c.fillStyle = "#1f6b45";
      c.fillRect(0, 0, s / 2, s / 2);
      c.fillRect(s / 2, s / 2, s / 2, s / 2);
    },
  },
};
const QUILT_COLORS = { linen: "#f1e8d5", tray: "#dac6a0", line: "#cdbf9f", block: "#8d7a57", ink: "#3b2620", chalk: "#1f5fa8", binding: "#5b2441" };
const QUILT_ACTIONS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "turn", ArrowDown: "lower", " ": "drop" };

function disc(c, x, y, radius) {
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
}

// A square of each fabric at a size, painted once.
const fabricTiles = new Map();
function fabricTile(letter, size) {
  const key = `${letter}${size}`;
  if (!fabricTiles.has(key)) {
    if (fabricTiles.size > 60) fabricTiles.clear(); // a window being resized tries many sizes
    const tile = document.createElement("canvas");
    tile.width = tile.height = size;
    FABRIC_ART[letter].paint(tile.getContext("2d"), size);
    fabricTiles.set(key, tile);
  }
  return fabricTiles.get(key);
}

// A gold rosette with two tails, for a beautifully balanced quilt.
function paintRosette(c, x, y, radius) {
  c.save();
  c.translate(x, y);
  c.fillStyle = "#ffd54a";
  c.strokeStyle = "#5c4300";
  c.lineWidth = Math.max(0.75, radius / 8);
  c.lineJoin = "round";
  const shape = (points) => {
    c.beginPath();
    points.forEach(([px, py]) => c.lineTo(px * radius, py * radius));
    c.closePath();
    c.fill();
    c.stroke();
  };
  for (const side of [-1, 1]) shape([[0, 0.3], [side * 0.2, 2.1], [side * 0.55, 1.75], [side * 0.95, 1.95], [side * 0.7, 0.3]]);
  shape(Array.from({ length: 24 }, (_, i) => {
    const r = i % 2 ? 0.82 : 1.05;
    return [r * Math.sin((i * Math.PI) / 12), -r * Math.cos((i * Math.PI) / 12)];
  }));
  c.fillStyle = "#fff3b8";
  disc(c, 0, 0, radius * 0.45);
  c.restore();
}

// The best quilt for the Arcade's wall, WALL_QUILT_SIZE pixels each way with its
// binding, or null before there is one. Painted once, and again only when the
// best changes.
const WALL_QUILT_SIZE = QUILT_SIZE * 2 + 2;
let wallQuilt = null; // { cells, canvas }
function wallQuiltPicture() {
  const cells = Quilts.best;
  if (cells === null) return null;
  if (wallQuilt && wallQuilt.cells === cells) return wallQuilt.canvas;
  const picture = document.createElement("canvas");
  picture.width = picture.height = WALL_QUILT_SIZE;
  const c = picture.getContext("2d");
  c.fillStyle = QUILT_COLORS.binding;
  c.fillRect(0, 0, WALL_QUILT_SIZE, WALL_QUILT_SIZE);
  for (let i = 0; i < cells.length; i++) {
    const colors = cells[i] === QUILT_GAP ? Array(4).fill(QUILT_COLORS.linen) : FABRIC_ART[cells[i]].wall;
    colors.forEach((color, n) => {
      c.fillStyle = color;
      c.fillRect(1 + (i % QUILT_SIZE) * 2 + (n % 2), 1 + Math.floor(i / QUILT_SIZE) * 2 + (n >> 1), 1, 1);
    });
  }
  if (quiltScore(cells).balanced) paintRosette(c, WALL_QUILT_SIZE - 5, WALL_QUILT_SIZE - 11, 4.5);
  wallQuilt = { cells, canvas: picture };
  return picture;
}

const byId = (id) => document.getElementById(id);

const QuiltView = {
  title: "Scrap Basket",
  element: "quilt",
  blurb: "A quilt game. Patches drift down, and you fit them together to cover a quilt. Your best one hangs on the Arcade's wall.",
  card: null, // "how" or "finish" while that card is over the quilt
  _held: null, // { action, next }: an arrow or its button being held, and when it repeats
  _hover: null, // the square under the mouse
  _dirty: true,
  square: 24, // pixels, set by resize()...
  scale: 1, // ...with the screen's own pixels to each of those

  // In words, for the window's list of games.
  progress() {
    const going = Quilts.current && Quilts.current.phase !== "done";
    return [going ? "A quilt in progress" : "", Quilts.best === null ? "" : `best ${countOf(Quilts.bestPoints(), "point")}`].filter(Boolean).join(" · ") || "Not played yet";
  },

  // Its picture there: some patches, sewn together.
  paintCard(c, width, height) {
    const s = Math.ceil(height / 4);
    for (let i = 0; i * s < width; i++) for (let row = 0; row < 4; row++) {
      c.save();
      c.translate(i * s, row * s);
      FABRIC_ART["fdsc"[(i + row * 3 + (i >> 1)) % 4]].paint(c, s);
      c.strokeStyle = "rgba(40, 20, 20, 0.35)";
      c.strokeRect(0.5, 0.5, s - 1, s - 1);
      c.restore();
    }
  },

  // --- Opening, closing and time ---

  open() {
    this._sinceGlide = QUILT_GLIDE_MS;
    this._hover = null;
    // The first time in this tower, how to play comes before the quilt.
    if (!Quilts.current && Quilts.best === null) this._showCard("how");
    else {
      this._showCard(null);
      if (!Quilts.current) this._newQuilt();
      else this._say(Quilts.current.phase === "mending" ? this._mendingNote() : "Here's your quilt, just as you left it.");
    }
    this._showAll();
    this.resize();
  },

  close() {
    this.letGo();
    this.card = null;
  },

  tick(ms) {
    if (this.card) ms = 0;
    if (this._held && this.wantsKeys()) {
      this._held.next -= ms;
      // (At most a few, after a hiccup.)
      for (let i = 0; i < 4 && this._held && this._held.next <= 0; i++) {
        this._held.next += QUILT_REPEAT_MS;
        this._do(this._held.action);
      }
    }
    if (this._sinceGlide < QUILT_GLIDE_MS) {
      this._sinceGlide += ms;
      this._dirty = true;
    }
    if (ms) {
      const { patch } = Quilts.current;
      const row = patch && patch.row;
      if (this._change(() => Quilts.advance(ms))) {
        const now = Quilts.current.patch;
        if (now && now.row === row + 1 && !this._still()) this._sinceGlide = 0;
      }
    }
    if (this._dirty) this._draw();
  },

  // People can ask their computer for less movement.
  _still() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  },

  wantsKeys() {
    return !this.card && Quilts.isSewing();
  },

  // --- Moves ---

  keyDown(key) {
    this._press(QUILT_ACTIONS[key]);
  },

  keyUp(key) {
    if (this._held && this._held.action === QUILT_ACTIONS[key]) this._held = null;
  },

  letGo() {
    this._held = null;
  },

  _press(action) {
    if (!this.wantsKeys()) return;
    // (A patch can be turned while an arrow is held, and goes on sliding.)
    if (["left", "right", "lower"].includes(action)) this._held = { action, next: QUILT_HOLD_MS };
    this._do(action);
  },

  _do(action) {
    if (!this.wantsKeys()) return;
    if (action === "drop") {
      if (!this._change(() => Quilts.drop())) this._say("It would stick out over the top there. Try another spot.");
      return;
    }
    const moves = { left: () => Quilts.slide(-1), right: () => Quilts.slide(1), turn: () => Quilts.turn(), lower: () => Quilts.lower() };
    if (this._change(moves[action])) this._sinceGlide = QUILT_GLIDE_MS;
  },

  // Do something to the quilt, and say and show whatever came of it. Returns
  // what it returned.
  _change(move) {
    const quilt = Quilts.current;
    const before = { phase: quilt.phase, scraps: Quilts.scraps(), sewn: quilt.sewn, mended: quilt.mended };
    const result = move();
    if (result || quilt.phase !== before.phase) this._dirty = true;
    if (quilt.sewn === before.sewn && quilt.mended === before.mended && quilt.phase === before.phase) return result;
    // A held arrow starts its wait again with the next patch.
    if (this._held) this._held.next = QUILT_HOLD_MS;
    const scraps = Quilts.scraps();
    const mended = quilt.mended - before.mended;
    const stitched = scraps + mended - before.scraps;
    if (quilt.phase === "mending" && before.phase !== "mending") this._say(this._mendingNote());
    else if (stitched > 0) this._say(`${stitched === 1 ? "Block" : `${stitched} blocks`} stitched! You have ${countOf(scraps, "scrap")}: click a gap to mend it.`);
    else if (mended) this._say(scraps ? `Mended. ${countOf(scraps, "scrap")} left.` : "Mended. That was your last scrap.");
    else this._say("");
    if (quilt.phase === "done") this._showDone();
    else this._showStatus();
    return result;
  },

  _mendingNote() {
    const scraps = Quilts.scraps();
    return `No patch fits any more. Click gaps to use your last ${scraps === 1 ? "scrap" : `${scraps} scraps`}, or press Finish.`;
  },

  _newQuilt() {
    Quilts.start();
    this._say("Slide, turn and drop each patch to cover the quilt.");
  },

  // The gap a click or tap at this point would mend, or null: the square it's
  // in, or else the nearest one just beside it.
  _gapAt(clientX, clientY) {
    if (this.card || !Quilts.current || Quilts.scraps() === 0) return null;
    const rect = byId("quilt-board").getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * QUILT_SIZE;
    const y = ((clientY - rect.top) / rect.height) * (QUILT_SIZE + QUILT_TRAY) - QUILT_TRAY;
    let nearest = null;
    for (let row = Math.floor(y) - 1; row <= Math.floor(y) + 1; row++) {
      for (let col = Math.floor(x) - 1; col <= Math.floor(x) + 1; col++) {
        const away = Math.max(Math.abs(x - col - 0.5), Math.abs(y - row - 0.5)) - 0.5;
        if (away <= QUILT_TAP_SLACK && Quilts.canMend(col, row) && (!nearest || away < nearest.away)) nearest = { col, row, away };
      }
    }
    return nearest;
  },

  // --- The page around the board ---

  _say(text) {
    byId("quilt-say").textContent = text;
  },

  _showCard(card) {
    this.card = card;
    this.letGo();
    const had = byId("quilt-card").contains(document.activeElement);
    byId("quilt-card").hidden = !card;
    byId("quilt-how").hidden = card !== "how";
    byId("quilt-ask").hidden = card !== "finish";
    byId("quilt-start").textContent = Quilts.current ? "Back to the quilt" : "Start sewing";
    if (card === "finish") {
      const scraps = Quilts.scraps();
      byId("quilt-ask-note").textContent = `It's bound and scored just as it is.${scraps ? ` You still have ${countOf(scraps, "scrap")} to mend gaps with.` : ""}`;
    }
    // So Space or Enter presses its button, and then goes back to the game.
    byId("quilt-card").scrollTop = 0;
    if (card) byId(card === "how" ? "quilt-start" : "quilt-keep").focus({ preventScroll: true });
    else if (had) ArcadeWindow.focus();
    this._dirty = true;
  },

  _showAll() {
    const switched = byId("quilt-time");
    switched.setAttribute("aria-checked", String(Quilts.noHurry));
    switched.querySelector("span").textContent = Quilts.noHurry ? "on" : "off";
    if (Quilts.current && Quilts.current.phase === "done") this._showDone();
    else {
      byId("arcadewindow").classList.remove("quilt-done");
      byId("quilt-result").hidden = true;
      this._showStatus();
    }
    this._dirty = true;
  },

  _showStatus() {
    const quilt = Quilts.current;
    const score = quilt ? quiltScore(quilt.cells) : { stitched: 0, total: 0 };
    byId("quilt-scraps").textContent = Quilts.scraps();
    byId("quilt-stitched").textContent = `${score.stitched}/16`;
    byId("quilt-points").textContent = score.total;
    byId("quilt-best").textContent = Quilts.best === null ? "–" : Quilts.bestPoints();
    const sewing = Quilts.isSewing();
    for (const button of document.querySelectorAll("#quilt-controls button")) button.disabled = !!quilt && !sewing;
    byId("quilt-board").setAttribute("aria-label", `Your quilt: ${score.stitched} of 16 blocks stitched.${sewing ? ` Now: ${quilt.patch.shape} in ${quilt.patch.fabric}.` : ""}`);
    byId("quilt-next").setAttribute("aria-label", sewing ? `Next: ${quilt.next.shape} in ${quilt.next.fabric}` : "No next patch");
    this._drawNext();
  },

  _showDone() {
    const quilt = Quilts.current;
    const score = quiltScore(quilt.cells);
    const gaps = quilt.cells.filter((cell) => cell === QUILT_GAP).length;
    const names = {
      stitched: `${countOf(score.stitched, "block")} stitched`,
      oneFabric: `${countOf(score.oneFabric, "block")} all in one fabric`,
      matching: `${countOf(score.matching, "square")} matching ${score.matching === 1 ? "its" : "their"} mirror image`,
      covered: score.covered ? "The whole quilt covered" : `Not quite covered: ${countOf(gaps, "gap")} left`,
    };
    const table = byId("quilt-lines");
    table.textContent = "";
    for (const [name, points] of [...score.lines.map((line) => [names[line.what], line.points]), ["Altogether", score.total]]) {
      const row = table.insertRow();
      row.insertCell().textContent = name;
      row.insertCell().textContent = points;
    }
    const best = quilt.newBest ? "A new best! It's hanging on the Arcade's wall."
      : score.total === 0 ? "No points this time, but every quilt starts somewhere."
        : score.total === Quilts.bestPoints() ? "It matches your best." : `Your best is ${Quilts.bestPoints()}.`;
    byId("quilt-verdict").textContent = `${best}${score.balanced ? " And it's beautifully balanced: every square matches its mirror image, so it wears a gold ribbon." : ""}`;
    byId("quilt-result").hidden = false;
    byId("arcadewindow").classList.add("quilt-done");
    this.letGo();
    this.resize(); // there's different room for the quilt now
  },

  attach() {
    for (const button of document.querySelectorAll("#quilt-controls button")) {
      const { action } = button.dataset;
      // Pressed with a finger or the mouse, it acts at once and repeats while
      // held; the click that follows is ignored. A click from the keyboard counts
      // no presses (`detail`), and one from a screen reader may have none before it.
      let pressed = false;
      button.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        pressed = true;
        this._press(action);
      });
      for (const end of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(end, () => {
        if (this._held && this._held.action === action) this.letGo();
      });
      button.addEventListener("click", (e) => {
        if (!pressed || e.detail === 0) {
          this._press(action);
          this.letGo();
        }
        pressed = false;
      });
    }
    byId("quilt-time").addEventListener("click", () => {
      Quilts.noHurry = !Quilts.noHurry;
      this._say(Quilts.noHurry ? "Take your time: each patch waits until you drop it." : "Patches drift down by themselves again.");
      this._showAll();
    });
    byId("quilt-help").addEventListener("click", () => this._showCard("how"));
    byId("quilt-start").addEventListener("click", () => {
      if (!Quilts.current) this._newQuilt();
      this._showCard(null);
      this._showAll();
    });
    // Finishing early asks first, in case it's pressed by mistake.
    byId("quilt-finish").addEventListener("click", () => {
      if (!Quilts.current) return;
      if (Quilts.isSewing()) {
        this._showCard("finish");
        return;
      }
      this._showCard(null);
      this._change(() => Quilts.finish());
    });
    byId("quilt-bind").addEventListener("click", () => {
      this._showCard(null);
      this._change(() => Quilts.finish());
    });
    byId("quilt-keep").addEventListener("click", () => this._showCard(null));
    byId("quilt-new").addEventListener("click", () => {
      this._newQuilt();
      this._showCard(null);
      this._showAll();
      this.resize();
      ArcadeWindow.focus();
    });

    const board = byId("quilt-board");
    board.addEventListener("click", (e) => {
      const gap = this._gapAt(e.clientX, e.clientY);
      if (gap) this._change(() => Quilts.mend(gap.col, gap.row));
      this._hover = null;
    });
    board.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      this._hover = { x: e.clientX, y: e.clientY };
      this._dirty = true;
    });
    board.addEventListener("pointerleave", () => {
      this._hover = null;
      this._dirty = true;
    });
  },

  // --- Drawing ---

  // The biggest whole-pixel squares there's room for. On a wide screen the board
  // takes the window's height, and on a tall one what's left over between the
  // rows of text and buttons (index.html lays them out).
  resize() {
    const area = byId("quilt-board-area");
    const canvas = byId("quilt-board");
    const wide = window.matchMedia("(min-aspect-ratio: 1/1) and (min-width: 480px)").matches;
    const room = wide
      ? { width: window.innerWidth - QUILT_SIDE_WIDTH - 50, height: window.innerHeight - 40 }
      : { width: area.clientWidth, height: area.clientHeight };
    this.square = Math.max(10, Math.min(QUILT_MAX_SQUARE, Math.floor(Math.min(room.width / QUILT_SIZE, room.height / (QUILT_SIZE + QUILT_TRAY)))));
    this.scale = Math.min(3, window.devicePixelRatio || 1);
    const width = this.square * QUILT_SIZE;
    const height = this.square * (QUILT_SIZE + QUILT_TRAY);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * this.scale);
    canvas.height = Math.round(height * this.scale);
    this._dirty = true;
    this._draw();
    this._drawNext();
  },

  _fabric(c, letter, x, y, size) {
    c.drawImage(fabricTile(letter, Math.max(1, Math.round(size * this.scale))), x, y, size, size);
  },

  // The outline of some squares: only the sides with no neighbour among them.
  _outline(c, squares, s, style, width, dash = []) {
    const has = (col, row) => squares.some(([a, b]) => a === col && b === row);
    c.beginPath();
    for (const [col, row] of squares) {
      const [x, y] = [col * s, row * s];
      if (!has(col, row - 1)) c.moveTo(x, y), c.lineTo(x + s, y);
      if (!has(col, row + 1)) c.moveTo(x, y + s), c.lineTo(x + s, y + s);
      if (!has(col - 1, row)) c.moveTo(x, y), c.lineTo(x, y + s);
      if (!has(col + 1, row)) c.moveTo(x + s, y), c.lineTo(x + s, y + s);
    }
    c.strokeStyle = style;
    c.lineWidth = width;
    c.lineCap = "round";
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  },

  _draw() {
    this._dirty = false;
    const c = byId("quilt-board").getContext("2d");
    const s = this.square;
    const quilt = Quilts.current;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.clearRect(0, 0, s * QUILT_SIZE, s * (QUILT_SIZE + QUILT_TRAY));
    if (quilt && quilt.phase === "done") {
      this._drawBound(c, quilt.cells);
      return;
    }
    // The tray, a wooden shelf the patches come in along.
    c.fillStyle = QUILT_COLORS.tray;
    c.fillRect(0, 0, s * QUILT_SIZE, s * QUILT_TRAY);
    c.fillStyle = "#a8875a";
    c.fillRect(0, s * QUILT_TRAY - 3, s * QUILT_SIZE, 3);

    c.translate(0, s * QUILT_TRAY);
    this._drawQuilt(c, quilt ? quilt.cells : Array(QUILT_SIZE * QUILT_SIZE).fill(QUILT_GAP), s);
    // The middle, for matching the two sides.
    c.strokeStyle = QUILT_COLORS.binding;
    c.lineWidth = 2;
    c.setLineDash([5, 5]);
    c.beginPath();
    c.moveTo((s * QUILT_SIZE) / 2, 0);
    c.lineTo((s * QUILT_SIZE) / 2, s * QUILT_SIZE);
    c.stroke();
    c.setLineDash([]);

    const gap = this._hover && this._gapAt(this._hover.x, this._hover.y);
    byId("quilt-board").style.cursor = gap ? "pointer" : "";
    if (gap) {
      c.globalAlpha = 0.75;
      this._fabric(c, Quilts.scrapFabric(gap.col, gap.row), gap.col * s, gap.row * s, s);
      c.globalAlpha = 1;
      this._outline(c, [[gap.col, gap.row]], s, QUILT_COLORS.ink, 2.5);
    }
    if (!quilt || !quilt.patch) return;
    // A chalk line round where it would land, and the patch itself, pinned.
    const landed = Quilts.landing(quilt.patch);
    this._outline(c, Quilts.squaresOf(landed), s, Quilts.sticksOut(landed) ? "#b3261e" : QUILT_COLORS.chalk, 2.5, [s * 0.18, s * 0.2]);
    const glide = Math.max(0, 1 - this._sinceGlide / QUILT_GLIDE_MS);
    c.save();
    c.translate(0, -glide * s);
    const squares = Quilts.squaresOf(quilt.patch);
    for (const [col, row] of squares) this._fabric(c, QUILT_FABRICS[quilt.patch.fabric], col * s, row * s, s);
    this._outline(c, squares, s, "#ffffff", 5);
    this._outline(c, squares, s, QUILT_COLORS.ink, 2.5);
    c.restore();
  },

  // The squares sewn so far, `s` pixels each, on their linen, with the quilting
  // over each stitched block.
  _drawQuilt(c, cells, s) {
    const side = s * QUILT_SIZE;
    c.fillStyle = QUILT_COLORS.linen;
    c.fillRect(0, 0, side, side);
    for (let i = 1; i < QUILT_SIZE; i++) {
      c.fillStyle = i % QUILT_BLOCK ? QUILT_COLORS.line : QUILT_COLORS.block;
      const width = i % QUILT_BLOCK ? 1 : 1.5;
      c.fillRect(i * s - width / 2, 0, width, side);
      c.fillRect(0, i * s - width / 2, side, width);
    }
    cells.forEach((cell, i) => {
      if (cell === QUILT_GAP) return;
      const x = (i % QUILT_SIZE) * s;
      const y = Math.floor(i / QUILT_SIZE) * s;
      this._fabric(c, cell, x, y, s);
      c.strokeStyle = "rgba(40, 20, 20, 0.35)"; // its seams
      c.lineWidth = 1;
      c.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    });
    stitchedBlocks(cells).forEach((block, i) => {
      if (!block) return;
      const across = QUILT_SIZE / QUILT_BLOCK;
      this._drawStitching(c, (i % across) * QUILT_BLOCK * s, Math.floor(i / across) * QUILT_BLOCK * s, QUILT_BLOCK * s, block === "one");
    });
  },

  // A stitched block's quilting: four petals in running stitch, thin enough to
  // leave the fabrics plain to see, and a star as well in the middle of one that's all one fabric.
  _drawStitching(c, x, y, side, oneFabric) {
    c.save();
    c.translate(x + side / 2, y + side / 2);
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.moveTo(0, 0);
      c.quadraticCurveTo(side * 0.34, side * 0.06, side * 0.38, side * 0.38);
      c.quadraticCurveTo(side * 0.06, side * 0.34, 0, 0);
    }
    c.strokeStyle = "rgba(40, 20, 20, 0.65)"; // dark under light, to show on every fabric
    c.lineWidth = Math.max(2, side * 0.032);
    c.stroke();
    c.strokeStyle = "#ffffff";
    c.lineWidth = Math.max(1, side * 0.016);
    c.setLineDash([side * 0.045, side * 0.03]);
    c.stroke();
    c.setLineDash([]);
    if (oneFabric) {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = side * (i % 2 ? 0.08 : 0.19);
        c.lineTo(r * Math.sin((i * Math.PI) / 5), -r * Math.cos((i * Math.PI) / 5));
      }
      c.closePath();
      c.fillStyle = "#ffffff";
      c.strokeStyle = QUILT_COLORS.ink;
      c.lineWidth = Math.max(1, side * 0.02);
      c.fill();
      c.stroke();
    }
    c.restore();
  },

  // The finished quilt with its binding round it, in the middle of the board.
  _drawBound(c, cells) {
    const width = this.square * QUILT_SIZE;
    const s = Math.floor((width * 0.93) / QUILT_SIZE);
    const side = s * QUILT_SIZE;
    const edge = Math.round(s * 0.35);
    c.translate((width - side) / 2, (this.square * (QUILT_SIZE + QUILT_TRAY) - side) / 2);
    c.fillStyle = QUILT_COLORS.binding;
    c.fillRect(-edge, -edge, side + edge * 2, side + edge * 2);
    this._drawQuilt(c, [...cells], s);
    c.strokeStyle = "#f4dfe6"; // stitches along the binding
    c.lineWidth = 1;
    c.setLineDash([4, 3]);
    c.strokeRect(-edge / 2, -edge / 2, side + edge, side + edge);
    c.setLineDash([]);
    if (quiltScore(cells).balanced) paintRosette(c, side - s * 0.6, side - s * 1.4, s * 1.1);
  },

  // The next patch, in its own small picture.
  _drawNext() {
    const canvas = byId("quilt-next");
    const size = 44;
    const scale = this.scale || 1;
    canvas.width = canvas.height = Math.round(size * scale);
    const c = canvas.getContext("2d");
    c.setTransform(scale, 0, 0, scale, 0, 0);
    if (!Quilts.isSewing()) return;
    const { shape, fabric } = Quilts.current.next;
    const squares = QUILT_TURNS[shape][0];
    const s = 13;
    const middle = (axis) => (Math.min(...squares.map((q) => q[axis])) + Math.max(...squares.map((q) => q[axis])) + 1) / 2;
    c.translate(size / 2 - middle(0) * s, size / 2 - middle(1) * s);
    for (const [col, row] of squares) this._fabric(c, QUILT_FABRICS[fabric], col * s, row * s, s);
    this._outline(c, squares, s, QUILT_COLORS.ink, 2);
  },
};
