// Scrap Basket, the quilt game in the Arcade (docs/quilt-game-plan.md): its
// rules. It knows nothing of the screen, the mouse or the keys: quiltview.js
// draws it and passes on what the player does.
//
// The quilt is QUILT_SIZE squares each way, in blocks of QUILT_BLOCK by
// QUILT_BLOCK. Squares are (col, row), with row 0 along the top. Above it is a
// tray, rows -QUILT_TRAY to -1, where each patch comes in and can be slid and
// turned freely before it drifts down. Every shape is the same as its own mirror
// image, so whatever is sewn on the left can be matched on the right. And patches
// come in pairs, each followed by another the same, so there's always one to match
// it with: with every patch at random, hardly any quilt could be balanced.
//
// Nothing that's sewn ever disappears. A patch is sewn on when it's dropped, or
// has rested on something for a moment. One that would stick out over the top of
// the quilt isn't sewn: it goes back up to the tray, to try somewhere else. It
// can be slid sideways under an overhang on the way down.
//
// Filling a block stitches it, and earns a scrap: one square, to mend any gap.
// A scrap takes the fabric of the square's mirror image; if that's a gap as
// well, the fabric its block has most of.
//
// A quilt goes through three phases:
//   "sewing"  — patches are coming;
//   "mending" — no patch fits any more, but there are scraps left to use up;
//   "done"    — covered, out of scraps, or finished by the player.
// Nobody can lose: a finished quilt is always scored.
//
// It's just for fun. Nothing here touches the tower, and its dice are its own
// (`dice`, kept with the quilt), never Math.random, so playing doesn't change
// what happens in the tower. Its time is the player's own real time, handed in
// by advance(), whatever speed the tower runs at.
//
// The tower's save keeps (see snapshot) the best quilt, the one in progress and
// whether the player takes their time. A quilt's score is always worked out from
// its squares, so the best is saved as just those, and tuning the scoring never
// leaves an old score behind.

// All of these are starting numbers, still to be tuned in playtests.
const QUILT_SIZE = 12; // squares wide and tall
const QUILT_BLOCK = 3; // ...in blocks of this many squares each way
const QUILT_TRAY = 3; // rows above the quilt, where a patch comes in
const QUILT_DRIFT_MS = 850; // how long a patch takes to drift down a row, at the start
const QUILT_QUICKER_MS = 10; // ...less this for each patch sewn
const QUILT_QUICKEST_MS = 500; // ...but never quicker than this
const QUILT_REST_MS = 900; // how long a patch rests on something before it's sewn there
const QUILT_POINTS = { stitched: 20, oneFabric: 20, matching: 1, covered: 100 };

// The fabrics, and the letter each is saved as.
const QUILT_FABRICS = { flowers: "f", dots: "d", stripes: "s", checks: "c" };
const QUILT_GAP = ".";

// The shapes, each drawn in a box that turns about its middle.
const QUILT_SHAPES = {
  hem: ["##", ".."],
  band: ["...", "###", "..."],
  elbow: ["#.", "##"],
  posy: [".#.", "###", ".#."],
  bow: [".#.", "###", "..."],
  collar: ["#.#", "###", "..."],
  lapel: ["#..", "#..", "###"],
  pleat: ["#..", "##.", ".##"],
};

// Each shape's squares in its box, for each of its four turns (clockwise).
const QUILT_TURNS = {};
for (const [shape, rows] of Object.entries(QUILT_SHAPES)) {
  let squares = rows.flatMap((line, row) => [...line].flatMap((mark, col) => (mark === "#" ? [[col, row]] : [])));
  QUILT_TURNS[shape] = [0, 1, 2, 3].map(() => {
    const now = squares;
    squares = squares.map(([col, row]) => [rows.length - 1 - row, col]);
    return now;
  });
}

const Quilts = {
  current: null, // the quilt being made, or just finished
  best: null, // the best one's squares, as quiltText writes them
  noHurry: false, // "Take your time": a patch waits until it's dropped

  // A new quilt. `seed` is for the tests; otherwise it's the time of day.
  start(seed = Date.now()) {
    const quilt = { cells: Array(QUILT_SIZE * QUILT_SIZE).fill(QUILT_GAP), sewn: 0, mended: 0, phase: "sewing", patch: null, next: null, dice: seed >>> 0, waited: 0, newBest: false };
    this.current = quilt;
    quilt.next = this._pick();
    this._bringNext();
    return quilt;
  },

  // --- The quilt's own dice (a small generator, "mulberry32") ---

  _roll(sides) {
    const quilt = this.current;
    quilt.dice = (quilt.dice + 0x6d2b79f5) >>> 0;
    let t = quilt.dice;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  },

  _pick() {
    const shapes = Object.keys(QUILT_SHAPES);
    const fabrics = Object.keys(QUILT_FABRICS);
    return { shape: shapes[this._roll(shapes.length)], fabric: fabrics[this._roll(fabrics.length)] };
  },

  // A patch where it comes in: in the tray, in the middle.
  inTray({ shape, fabric }) {
    return { shape, fabric, col: Math.floor((QUILT_SIZE - QUILT_SHAPES[shape].length) / 2), row: -QUILT_TRAY, turn: 0 };
  },

  _bringNext() {
    const quilt = this.current;
    quilt.patch = this.inTray(quilt.next);
    // Two by two, so how many are sewn says whether this is the first of a pair.
    const { shape, fabric } = quilt.next;
    quilt.next = quilt.sewn % 2 === 0 ? { shape, fabric } : this._pick();
    quilt.waited = 0;
  },

  // --- Where a patch is and can go ---

  squaresOf(patch) {
    return QUILT_TURNS[patch.shape][patch.turn].map(([col, row]) => [patch.col + col, patch.row + row]);
  },

  isGap(col, row) {
    return this.current.cells[row * QUILT_SIZE + col] === QUILT_GAP;
  },

  fits(patch) {
    return this.squaresOf(patch).every(([col, row]) => col >= 0 && col < QUILT_SIZE && row >= -QUILT_TRAY && row < QUILT_SIZE && (row < 0 || this.isGap(col, row)));
  },

  // Would it stick out over the top, sewn where it is?
  sticksOut(patch) {
    return this.squaresOf(patch).some(([, row]) => row < 0);
  },

  _moved(patch, cols, rows) {
    const moved = { ...patch, col: patch.col + cols, row: patch.row + rows };
    return this.fits(moved) ? moved : null;
  },

  // Turned clockwise, budging a square sideways or up if something's in the way.
  _turned(patch) {
    const turned = { ...patch, turn: (patch.turn + 1) % 4 };
    for (const [cols, rows] of [[0, 0], [-1, 0], [1, 0], [0, -1]]) {
      const budged = this._moved(turned, cols, rows);
      if (budged) return budged;
    }
    return null;
  },

  // Where a patch would come to rest, straight down from where it is.
  landing(patch) {
    for (;;) {
      const lower = this._moved(patch, 0, 1);
      if (!lower) return patch;
      patch = lower;
    }
  },

  // Is there anywhere at all this patch could be sewn? Tries every place the
  // player could slide, turn or lower it to, under overhangs included.
  hasRoomFor(patch) {
    const queue = [this.inTray(patch), patch].filter((p) => this.fits(p));
    const seen = new Set();
    while (queue.length) {
      const at = queue.pop();
      const key = `${at.col},${at.row},${at.turn}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const lower = this._moved(at, 0, 1);
      if (!lower && !this.sticksOut(at)) return true;
      for (const to of [this._moved(at, -1, 0), this._moved(at, 1, 0), this._turned(at), lower]) if (to) queue.push(to);
    }
    return false;
  },

  // --- What the player does. Each says whether it did anything. ---

  isSewing() {
    return !!this.current && this.current.phase === "sewing";
  },

  _put(patch) {
    if (!patch) return false;
    const quilt = this.current;
    quilt.patch = patch;
    // Still being placed, so it rests afresh.
    if (!this._moved(patch, 0, 1)) quilt.waited = 0;
    return true;
  },

  slide(cols) {
    return this.isSewing() && this._put(this._moved(this.current.patch, cols, 0));
  },

  turn() {
    return this.isSewing() && this._put(this._turned(this.current.patch));
  },

  // Down a row, without sewing it.
  lower() {
    if (!this.isSewing() || !this._put(this._moved(this.current.patch, 0, 1))) return false;
    this.current.waited = 0;
    return true;
  },

  // Straight down, and sewn there. False if it would stick out over the top.
  drop() {
    if (!this.isSewing()) return false;
    const landed = this.landing(this.current.patch);
    if (this.sticksOut(landed)) {
      this._backToTray();
      return false;
    }
    this._sew(landed);
    return true;
  },

  _backToTray() {
    const quilt = this.current;
    quilt.patch.row = -QUILT_TRAY;
    quilt.waited = 0;
  },

  _sew(patch) {
    const quilt = this.current;
    for (const [col, row] of this.squaresOf(patch)) quilt.cells[row * QUILT_SIZE + col] = QUILT_FABRICS[patch.fabric];
    quilt.sewn++;
    this._bringNext();
    this._afterChange();
  },

  scraps() {
    return this.current ? stitchedBlocks(this.current.cells).filter(Boolean).length - this.current.mended : 0;
  },

  canMend(col, row) {
    const quilt = this.current;
    return !!quilt && quilt.phase !== "done" && this.scraps() > 0 && col >= 0 && col < QUILT_SIZE && row >= 0 && row < QUILT_SIZE && this.isGap(col, row) &&
      !(quilt.patch && this.squaresOf(quilt.patch).some(([c, r]) => c === col && r === row));
  },

  // The letter of the fabric a scrap sewn here would be (see the top).
  scrapFabric(col, row) {
    const { cells } = this.current;
    const mirror = cells[row * QUILT_SIZE + QUILT_SIZE - 1 - col];
    if (mirror !== QUILT_GAP) return mirror;
    const block = blockCells(cells, Math.floor(col / QUILT_BLOCK), Math.floor(row / QUILT_BLOCK));
    const count = (letter) => block.filter((cell) => cell === letter).length;
    return Object.values(QUILT_FABRICS).reduce((most, letter) => (count(letter) > count(most) ? letter : most));
  },

  mend(col, row) {
    if (!this.canMend(col, row)) return false;
    const quilt = this.current;
    quilt.cells[row * QUILT_SIZE + col] = this.scrapFabric(col, row);
    quilt.mended++;
    this._afterChange();
    return true;
  },

  // After anything is sewn: is it covered, or out of room?
  _afterChange() {
    const quilt = this.current;
    if (!quilt.cells.includes(QUILT_GAP)) {
      this.finish();
      return;
    }
    if (quilt.phase === "sewing" && !this.hasRoomFor(quilt.patch)) {
      quilt.phase = "mending";
      quilt.patch = quilt.next = null;
    }
    if (quilt.phase === "mending" && this.scraps() === 0) this.finish();
  },

  // Bind it as it is. It's the best if it beats the last best's points.
  finish() {
    const quilt = this.current;
    if (!quilt || quilt.phase === "done") return;
    quilt.phase = "done";
    quilt.patch = quilt.next = null;
    if (quiltScore(quilt.cells).total > this.bestPoints()) {
      this.best = quilt.cells.join("");
      quilt.newBest = true;
    }
  },

  bestPoints() {
    return this.best === null ? 0 : quiltScore(this.best).total;
  },

  // `ms` of the player's time go by. True if the patch moved or was sewn.
  advance(ms) {
    if (!this.isSewing() || this.noHurry) return false;
    const quilt = this.current;
    quilt.waited += ms;
    let changed = false;
    while (this.isSewing()) {
      const lower = this._moved(quilt.patch, 0, 1);
      const wait = lower ? this.driftMs() : QUILT_REST_MS;
      if (quilt.waited < wait) break;
      changed = true;
      if (lower) {
        quilt.patch = lower;
        quilt.waited -= wait;
      } else if (this.sticksOut(quilt.patch)) this._backToTray();
      else this._sew(quilt.patch); // and the next patch's wait starts afresh
    }
    return changed;
  },

  driftMs() {
    return Math.max(QUILT_QUICKEST_MS, QUILT_DRIFT_MS - QUILT_QUICKER_MS * this.current.sewn);
  },

  // --- Saving (save.js) ---

  // What the tower's save keeps, or undefined while there's nothing to, so an
  // older save saves back exactly as it was. A finished quilt isn't in progress:
  // if it was the best, it's kept as that.
  snapshot() {
    const quilt = this.current;
    const { best, noHurry } = this;
    const going = quilt && quilt.phase !== "done";
    if (!going && best === null && !noHurry) return undefined;
    return {
      best: best ?? undefined,
      noHurry: noHurry || undefined,
      current: !going ? undefined : {
        cells: quilt.cells.join(""), sewn: quilt.sewn, mended: quilt.mended, dice: quilt.dice, waited: quilt.waited,
        patch: quilt.patch ? { ...quilt.patch } : undefined, next: quilt.next ? { ...quilt.next } : undefined,
      },
    };
  },

  // Read a save's quilts back, without touching the ones being played. Anything
  // damaged is left out, rather than refusing a whole tower over a game in it.
  parse(saved) {
    const { best, noHurry, current } = saved && typeof saved === "object" ? saved : {};
    return {
      best: isQuiltText(best) && quiltScore(best).total > 0 ? best : null,
      noHurry: noHurry === true,
      current: this._parseCurrent(current),
    };
  },

  _parseCurrent(saved) {
    if (!saved || typeof saved !== "object" || !isQuiltText(saved.cells)) return null;
    const { sewn, mended, dice, waited, patch, next } = saved;
    const cells = [...saved.cells];
    const isCount = (n) => Number.isInteger(n) && n >= 0;
    if (![sewn, mended, dice].every(isCount) || dice > 0xffffffff || !Number.isFinite(waited) || waited < 0 || waited > QUILT_REST_MS * 10) return null;
    // Every square came from a patch or a scrap, and every scrap from a block.
    const scraps = stitchedBlocks(cells).filter(Boolean).length - mended;
    const fromPatches = cells.filter((cell) => cell !== QUILT_GAP).length - mended;
    const sizes = Object.values(QUILT_TURNS).map(([squares]) => squares.length);
    if (scraps < 0 || fromPatches < sewn * Math.min(...sizes) || fromPatches > sewn * Math.max(...sizes) || !cells.includes(QUILT_GAP)) return null;
    const isPatch = (p) => !!p && typeof p === "object" && Object.hasOwn(QUILT_SHAPES, p.shape) && Object.hasOwn(QUILT_FABRICS, p.fabric);
    const quilt = { cells, sewn, mended, phase: "mending", patch: null, next: null, dice, waited, newBest: false };
    if (patch === undefined && next === undefined) return scraps > 0 ? quilt : null;
    if (!isPatch(patch) || !isPatch(next) || ![patch.col, patch.row].every(Number.isInteger) || ![0, 1, 2, 3].includes(patch.turn)) return null;
    quilt.phase = "sewing";
    quilt.patch = { shape: patch.shape, fabric: patch.fabric, col: patch.col, row: patch.row, turn: patch.turn };
    quilt.next = { shape: next.shape, fabric: next.fabric };
    const inPlace = this.squaresOf(quilt.patch).every(([col, row]) => col >= 0 && col < QUILT_SIZE && row >= -QUILT_TRAY && row < QUILT_SIZE && (row < 0 || cells[row * QUILT_SIZE + col] === QUILT_GAP));
    return inPlace ? quilt : null;
  },

  // Swap in what parse read: a tower being loaded brings its own quilts.
  restore({ best, noHurry, current }) {
    Object.assign(this, { best, noHurry, current });
  },
};

function isQuiltText(text) {
  return typeof text === "string" && text.length === QUILT_SIZE * QUILT_SIZE && [...text].every((cell) => cell === QUILT_GAP || Object.values(QUILT_FABRICS).includes(cell));
}

// The squares of one block, counting blocks from the top left.
function blockCells(cells, blockCol, blockRow) {
  const block = [];
  for (let row = blockRow * QUILT_BLOCK; row < (blockRow + 1) * QUILT_BLOCK; row++) {
    for (let col = blockCol * QUILT_BLOCK; col < (blockCol + 1) * QUILT_BLOCK; col++) block.push(cells[row * QUILT_SIZE + col]);
  }
  return block;
}

// For each block, along the rows from the top left: "one" if it's stitched all
// in one fabric, "mixed" if it's stitched, or null.
function stitchedBlocks(cells) {
  const across = QUILT_SIZE / QUILT_BLOCK;
  return Array.from({ length: across * across }, (_, i) => {
    const block = blockCells(cells, i % across, Math.floor(i / across));
    if (block.includes(QUILT_GAP)) return null;
    return block.every((cell) => cell === block[0]) ? "one" : "mixed";
  });
}

// A quilt's points, a line for each thing that earns them. `cells` is a list of
// letters, or the text they're saved as. A gap never matches anything, so only
// a quilt that's covered can be beautifully balanced.
function quiltScore(cells) {
  const blocks = stitchedBlocks(cells);
  const stitched = blocks.filter(Boolean).length;
  const oneFabric = blocks.filter((block) => block === "one").length;
  let matching = 0;
  for (let i = 0; i < cells.length; i++) {
    const col = i % QUILT_SIZE;
    if (cells[i] !== QUILT_GAP && cells[i] === cells[i - col + QUILT_SIZE - 1 - col]) matching++;
  }
  const covered = cells.includes(QUILT_GAP) ? 0 : 1;
  const lines = Object.entries({ stitched, oneFabric, matching, covered }).map(([what, count]) => ({ what, count, points: count * QUILT_POINTS[what] }));
  return { stitched, oneFabric, matching, covered: covered === 1, balanced: matching === cells.length, lines, total: lines.reduce((sum, line) => sum + line.points, 0) };
}
