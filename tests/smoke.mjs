// Smoke test: opens the game in a headless browser, plays a short scripted
// session, and fails if anything breaks. Run it with `npm run smoke`
// (after `npm install` and, the first time, `npx playwright install chromium`).
//
// The game has no test hooks. Its scripts declare top-level `const`s (World,
// Clock, ...), which page.evaluate can read by name, so the script reads game
// state directly and clicks the real toolbar and canvas to build.
//
// Set CHROMIUM_PATH to use an already-installed Chromium.

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STEP_TIMEOUT_MS = 30_000;
const SIM_DAYS = 8; // enough to cross a Sunday-night payday and weekly review

const MIME = { ".html": "text/html", ".js": "text/javascript" };

function serve() {
  const server = http.createServer((req, res) => {
    const name = req.url.split("?")[0] === "/" ? "/index.html" : req.url.split("?")[0];
    const file = path.join(ROOT, path.normalize(name));
    if (name === "/favicon.ico") {
      res.writeHead(204).end(); // the game has no icon; don't count the browser asking for one as an error
      return;
    }
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const problems = [];
function fail(message) {
  problems.push(message);
  console.error(`  FAIL: ${message}`);
}
function check(condition, message) {
  if (!condition) fail(message);
}

// A step that times out may still be running in the page (page.evaluate
// can't be cancelled), so the steps after it are skipped rather than run
// beside it and fail for its reasons.
let timedOut = false;
async function step(name, fn) {
  console.log(`- ${name}`);
  if (timedOut) {
    fail(`${name}: skipped, after a step timed out`);
    return;
  }
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${STEP_TIMEOUT_MS / 1000}s`)), STEP_TIMEOUT_MS);
  });
  try {
    await Promise.race([fn(), timeout]);
  } catch (e) {
    if (/^timed out/.test(e.message)) timedOut = true;
    fail(`${name}: ${e.message}`);
  } finally {
    clearTimeout(timer);
  }
}

const server = await serve();
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
// A context of its own, so a second tab can share the page's storage.
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();

page.on("pageerror", (e) => fail(`page error: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") fail(`console.error: ${m.text()}`);
});
// Counts animation frames, so we can tell a frozen game loop from a running one.
await page.addInitScript(() => {
  window.__frames = 0;
  const tick = () => {
    window.__frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

const frames = () => page.evaluate(() => window.__frames);
// Let the frames already in flight finish (rather than sleeping for a
// fixed time and hoping).
async function settle(count = 3) {
  const now = await frames();
  await page.waitForFunction((n) => window.__frames >= n, now + count, { timeout: 5000 });
}
const state = () =>
  page.evaluate(() => ({
    money: World.money,
    minutes: Clock.totalMinutes,
    people: People.population(),
    shoppers: People.list.filter((p) => p.role === "shopper").length,
    guests: People.list.filter((p) => p.role === "guest").length,
    stars: Ratings.stars,
    floors: [...World.floors].map(([f, t]) => [f, [...t].sort((a, b) => a - b)]).sort((a, b) => a[0] - b[0]),
    rooms: World.rooms.map((r) => `${r.type}@${r.floor}:${r.tileStart}:${r.status}`).sort(),
    transit: World.transit.map((t) => `${t.kind}@${t.tileStart}:${t.floorBottom}-${t.floorTop}`).sort(),
    drivers: People.list.filter((p) => p.parking).map((p) => `${p.parking.id}:${p.space}`).sort(),
  }));

// Screen position of the middle of a tile on a floor, for real mouse input.
async function spot(tile, floor) {
  return page.evaluate(
    ([tile, floor]) => {
      const rect = document.getElementById("game").getBoundingClientRect();
      return {
        x: rect.left + Camera.worldToScreenX(Grid.tileToX(tile) + Grid.TILE_SIZE / 2),
        y: rect.top + Camera.worldToScreenY(Grid.floorToY(floor) - Grid.FLOOR_HEIGHT / 2),
      };
    },
    [tile, floor],
  );
}
async function pickTool(tool) {
  // Decorations are behind the toolbar's Decor button.
  const selector = `button[data-tool="${tool}"]`;
  if (!(await page.isVisible(selector))) await page.click("#decor-btn");
  await page.click(selector);
}
async function clickAt(tile, floor) {
  const p = await spot(tile, floor);
  await page.mouse.click(p.x, p.y);
}
async function dragAcross(from, to) {
  const a = await spot(...from);
  const b = await spot(...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await page.mouse.up();
}
const simulate = (minutes) =>
  page.evaluate(async (minutes) => {
    for (let left = minutes; left > 0; left -= 60) advanceSimulation(Math.min(left, 60));
  }, minutes);

// Scrap Basket, in the Arcade at this tile and floor: opened with a click while
// it's shut for the night, picked from the list of games, played with keys and buttons, closed and opened
// again, finished, and seen on the wall.
async function playQuilt(tile, floor) {
  const open = () => page.evaluate(() => ArcadeWindow.game !== null);
  const patch = () => page.evaluate(() => ({ ...Quilts.current.patch, sewn: Quilts.current.sewn }));
  const camera = () => page.evaluate(() => `${Camera.x},${Camera.y}`);
  const speed = () => page.evaluate(() => Clock.speed);

  // With a tool in hand, or on another room, a click doesn't open it.
  await pickTool("sewing");
  await clickAt(tile, floor);
  check(!(await open()), "clicking an arcade with a tool in hand opened its window");
  await page.keyboard.press("Escape");
  await dragAcross([tile, floor], [tile + 3, floor + 1]);
  check(!(await page.evaluate(() => Quilts.current)), "dragging across an arcade began a quilt");
  await settle();
  const p = await spot(tile, floor);
  await page.mouse.move(p.x, p.y);
  await settle();
  check(/Click it to play Scrap Basket, the quilt game, or Below B10, the dungeon adventure/.test(await page.textContent("#tooltip")), `the arcade's tooltip doesn't say it can be played: "${await page.textContent("#tooltip")}"`);

  await clickAt(tile, floor);
  check(await open() && (await page.isVisible("#arcadelist")) && (await page.textContent("#arcadewindow-title")) === "The Arcade", "clicking the arcade didn't open it at the list of games");
  check((await page.locator("#arcadelist button").allTextContents()).every((text, i) => text.startsWith(["Scrap Basket", "Below B10"][i]) && text.endsWith("Not played yet")), `the list of games reads ${await page.locator("#arcadelist button").allTextContents()}`);
  await page.click("#arcadelist button >> nth=0");
  check(await page.isVisible("#quilt-how") && !(await page.isVisible("#arcadelist")), "Scrap Basket doesn't start at how to play");
  check((await page.textContent("#arcadewindow-title")) === "Scrap Basket", "the window has the wrong title");
  await page.keyboard.press("Space"); // presses Start sewing, and nothing else
  await settle();
  check(!(await page.isVisible("#quilt-how")) && (await patch()).sewn === 0, "Space on Start sewing didn't start, or dropped a patch too");

  // Taking our time, so nothing moves but by these keys.
  await page.click("#quilt-time");
  check(await page.evaluate(() => Quilts.noHurry && document.getElementById("quilt-time").getAttribute("aria-checked") === "true"), "Take your time didn't switch on");
  const [was, view] = [await patch(), await camera()];
  await page.evaluate(() => UI.setSpeed(0));
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  let now = await patch();
  check(now.col === was.col - 1 && now.turn === 1 && now.row === was.row + 1, `Left, Up and Down took a patch from ${JSON.stringify(was)} to ${JSON.stringify(now)}`);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(() => !Quilts._moved(Quilts.current.patch, 1, 0), null, { timeout: 5000 });
  await page.keyboard.up("ArrowRight");
  check((await camera()) === view, "the arrows scrolled the tower behind the window");
  // Held down, Space drops one patch. The last button clicked isn't pressed.
  for (let i = 0; i < 4; i++) await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  now = await patch();
  check(now.sewn === 1, `holding Space dropped ${now.sewn} patches`);
  check((await page.evaluate(() => Quilts.noHurry)) && (await speed()) === 0, "Space pressed the last button clicked too, or paused the tower");
  // A button reached with Tab is pressed, and nothing's dropped.
  await page.focus("#arcadewindow-pause");
  await page.keyboard.press("Space");
  check((await speed()) === 1 && (await patch()).sewn === 1, "Space on the Pause tower button didn't just press it");
  await page.click("#arcadewindow-pause");
  await settle();
  check((await speed()) === 0 && /paused/.test(await page.textContent("#arcadewindow-clock")) && (await page.textContent("#arcadewindow-pause")) === "Play tower", "the window doesn't show the tower is paused");

  // The row along the top has room for the widest time there is.
  const wide = await page.evaluate(async () => {
    const { label } = Clock;
    const frame = document.querySelector("#arcadewindow .frame");
    const over = [];
    for (const day of ["Mon", "Wed"]) {
      Clock.label = () => `${day} 12:50 PM`;
      ArcadeWindow._showTower();
      over.push(frame.scrollWidth - frame.clientWidth);
    }
    Clock.label = label;
    return Math.max(...over);
  });
  check(wide === 0, `the window's contents are ${wide} pixels too wide`);

  // Turning while an arrow is held doesn't stop the slide, and nothing's drawn
  // while nothing moves.
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await page.waitForFunction(() => !Quilts._moved(Quilts.current.patch, -1, 0), null, { timeout: 5000 }).catch(() => fail("turning a patch stopped it sliding"));
  await page.keyboard.up("ArrowLeft");
  await settle(15); // past any glide
  const drawn = await page.evaluate(() => new Promise((done) => {
    let times = 0;
    const draw = QuiltView._draw;
    QuiltView._draw = function () { times++; draw.call(this); };
    setTimeout(() => { QuiltView._draw = draw; done(times); }, 300);
  }));
  check(drawn === 0, `the quilt was drawn ${drawn} times with nothing moving`);
  // Enter held on a button presses it once, even after a press that slid off it.
  const drop = await page.locator('[data-action="drop"]').boundingBox();
  await page.evaluate(() => (Quilts.current.patch = Quilts.inTray(Quilts.current.patch)));
  const turn = await page.locator('[data-action="turn"]').boundingBox();
  await page.mouse.move(turn.x + 9, turn.y + 9);
  await page.mouse.down();
  await page.mouse.move(drop.x, drop.y - 60);
  await page.mouse.up();
  await page.focus('[data-action="turn"]');
  for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  check((await patch()).turn === 2, `a press and then Enter on Turn left it at turn ${(await patch()).turn}, not 2`);
  await page.evaluate(() => (Quilts.current.patch = Quilts.inTray(Quilts.current.patch)));

  // The buttons.
  const from = await patch();
  await page.click('[data-action="left"]');
  await page.click('[data-action="turn"]');
  await page.click('[data-action="right"]');
  await page.click('[data-action="lower"]');
  now = await patch();
  check(now.turn === 1 && now.row === from.row + 1 && now.sewn === 1, `the buttons took a patch from ${JSON.stringify(from)} to ${JSON.stringify(now)}`);
  await page.click('[data-action="drop"]');
  check((await patch()).sewn === 2, "the Drop button didn't drop one patch");

  // The tower's messages show in the window, and a click dismisses one.
  await page.evaluate(() => UI.announce("A message from the tower"));
  check(await page.isVisible("#arcadewindow #banner"), "a message from the tower can't be seen");
  await page.click("#banner");
  check(!(await page.isVisible("#banner")), "a message can't be dismissed in the window");

  // Drifting again; then closed it waits, and comes back exactly as it was.
  await page.click("#quilt-time");
  await page.waitForFunction((row) => Quilts.current.patch.row > row, (await patch()).row, { timeout: 5000 });
  await page.keyboard.press("Escape");
  check(!(await open()) && !(await page.isVisible("#arcadewindow")), "Escape didn't close the window");
  const left = await page.evaluate(() => JSON.stringify(Quilts.current));
  await page.waitForTimeout(1200);
  check((await page.evaluate(() => JSON.stringify(Quilts.current))) === left, "the quilt went on with the window closed");
  // The keys are the tower's again.
  await page.keyboard.press("Space");
  check((await speed()) === 1, "Space doesn't run the tower once the window is closed");
  await page.keyboard.press("Space");
  const before = await camera();
  await page.keyboard.down("ArrowRight");
  await settle(3);
  await page.keyboard.up("ArrowRight");
  check((await camera()) !== before, "the arrows don't scroll the tower once the window is closed");
  await page.evaluate((was) => ([Camera.x, Camera.y] = was.split(",").map(Number)), before);

  await clickAt(tile, floor);
  check((await open()) && !(await page.isVisible("#quilt-card")) && (await patch()).sewn === 2, "opened again, the quilt isn't where it was left");
  await page.click("#quilt-help");
  const held = await page.evaluate(() => JSON.stringify(Quilts.current));
  await page.waitForTimeout(1200);
  check((await page.evaluate(() => JSON.stringify(Quilts.current))) === held, "the quilt went on behind How to play");
  await page.click("#quilt-start");

  // A block short of one square, and a scrap to mend with: a click mends the gap.
  await page.evaluate(() => {
    const quilt = Quilts.current;
    quilt.cells = [...(".".repeat(108) + "fff.........".repeat(2) + "fff......f.f")];
    quilt.mended = 0;
    quilt.patch = Quilts.inTray(quilt.patch);
    QuiltView._showAll();
  });
  const board = await page.locator("#quilt-board").boundingBox();
  await page.mouse.click(board.x + (10.5 / 12) * board.width, board.y + (14.5 / 15) * board.height);
  check(await page.evaluate(() => Quilts.current.cells[142] === "f" && Quilts.scraps() === 0), "clicking a gap didn't mend it");

  // Finish asks first.
  await page.click("#quilt-finish");
  check(await page.isVisible("#quilt-ask"), "Finish doesn't ask first");
  await page.click("#quilt-keep");
  check(await page.evaluate(() => Quilts.isSewing()), "Keep sewing finished the quilt");
  await page.click("#quilt-finish");
  await page.click("#quilt-bind");
  check(await page.isVisible("#quilt-result") && /A new best/.test(await page.textContent("#quilt-verdict")), `a finished quilt says "${await page.textContent("#quilt-verdict")}"`);
  const lines = await page.evaluate(() => [...document.querySelectorAll("#quilt-lines tr")].map((row) => Number(row.cells[1].textContent)));
  check(lines.length === 5 && lines[4] === lines.slice(0, 4).reduce((a, b) => a + b) && lines[4] === (await page.evaluate(() => Quilts.bestPoints())), `the score's lines are ${lines}`);

  // On the wall: painted once, and the same after saving and loading.
  const onWall = () => page.evaluate(() => {
    const arcade = World.rooms.find((r) => r.type === "arcade");
    const box = roomScreenBox(arcade);
    const x = Math.round(box.left + box.width * (ARCADE_QUILT_PATCH.from + ARCADE_QUILT_PATCH.to) / 2);
    const data = ctx.getImageData(x - 12, box.top, 24, box.height).data;
    // (Darker than it was painted, with the lights out.)
    const dim = (hex) => hexToRgb(hex).map((v, i) => Math.round(v * 0.55 + [15, 10, 30][i] * 0.45));
    const shows = (hex) => {
      const want = dim(hex);
      for (let i = 0; i < data.length; i += 4) if (want.every((v, n) => Math.abs(v - data[i + n]) <= 2)) return true;
      return false;
    };
    return { linen: shows(QUILT_COLORS.linen), pink: shows(FABRIC_ART.f.wall[0]), picture: wallQuiltPicture() === wallQuiltPicture(), cells: Quilts.best };
  });
  await page.evaluate(() => QuiltView._showCard("how")); // left up, it mustn't cover the next one
  await page.click("#quilt-new");
  check((await patch()).sewn === 0 && (await page.isVisible("#quilt-controls")) && !(await page.isVisible("#quilt-card")), "New quilt didn't begin one");
  await page.click("#arcadewindow-close");
  await settle();
  const wall = await onWall();
  check(wall.picture && wall.cells !== null, "there's no picture of the best quilt, or it's painted afresh each time");
  check(wall.linen && wall.pink, `the quilt's linen and flowers aren't on the wall: ${JSON.stringify(wall)}`);
  check(await page.evaluate(() => {
    const before = JSON.stringify(Quilts.snapshot());
    return SaveGame.load(SaveGame.exportText()) && JSON.stringify(Quilts.snapshot()) === before;
  }), "the quilts didn't survive a save and a reload");

}

// Once the games have been played: a tower that stops after a problem, or goes
// bankrupt, doesn't shut anyone in. Leaves them as if nobody had.
async function goBankruptPlaying(tile, floor) {
  const open = () => page.evaluate(() => ArcadeWindow.game !== null);
  await clickAt(tile, floor);
  await page.evaluate(() => { const { clear } = SaveGame; SaveGame.clear = () => {}; UI.showGameOver(); SaveGame.clear = clear; });
  check(!(await open()) && (await page.isVisible("#gameover")), "going bankrupt left the arcade's window open");
  await page.evaluate(() => {
    document.getElementById("gameover").classList.remove("shown");
    Quilts.restore({ best: null, noHurry: false, current: null });
    Dungeon.restore({ go: null, best: 0, tangles: 0, dice: null });
  });
}

// Below B10, in the same Arcade, which opens at the quilt game as that was played last:
// a go with the keys, and another with the mouse, closed and opened in between.
async function playDungeon(tile, floor) {
  const go = () => page.evaluate(() => Dungeon.go && structuredClone(Dungeon.go));
  const speed = () => page.evaluate(() => Clock.speed);
  const camera = () => page.evaluate(() => `${Camera.x},${Camera.y}`);
  const ready = () => page.waitForFunction(() => DungeonView._wait === 0, null, { timeout: 5000 });
  const press = async (...keys) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  // Put the go somewhere, as if it had been played to there.
  const set = async (put) => {
    await page.evaluate((put) => {
      Object.assign(Dungeon.go, { doors: null, fight: null, chest: null }, put);
      DungeonView._show();
    }, put);
  };
  const text = (id) => page.textContent(`#dungeon-${id}`);

  await page.evaluate(() => UI.setSpeed(0));
  await clickAt(tile, floor);
  check(await page.isVisible("#quilt"), "the arcade doesn't open again at the game last played");
  await page.click("#arcadewindow-games");
  check(/A quilt in progress · best \d+ points/.test(await page.textContent("#arcadelist button >> nth=0")), "the list doesn't say how the quilt is going");
  await press("ArrowRight", "ArrowRight", "Space");
  check((await page.textContent("#arcadewindow-title")) === "Below B10" && (await page.isVisible("#dungeon-card")) && !(await page.isVisible("#quilt")), "the arrows and Space don't pick Below B10, starting with how to play");
  const view = await camera();
  await press("Space"); // presses Pick a maker, and nothing else
  check(!(await page.isVisible("#dungeon-card")) && (await page.isVisible("#dungeon-makers")) && (await go()) === null, "how to play doesn't lead to picking a maker");
  check(/15% more/.test(await page.textContent('[data-maker="jewellery"]')), "the makers don't say what they're good at");

  // With the keys: pottery, down to two doors.
  await press("ArrowRight", "Space");
  let now = await go();
  check(now.maker === "pottery" && now.floor === 1 && now.phase === "doors" && now.hearts === 14, `picking the second maker began ${JSON.stringify(now)}`);
  check((await text("hearts")) === "♥ 14/14" && (await text("floor")) === "B11", "the hearts or the floor aren't shown");
  await ready();
  await set({ floor: 3, hearts: 6, treasure: 30, doors: [{ room: "monster", kind: "pincushion" }, { room: "rest" }] });
  check(/Walking Pincushion8 health\nHits for 3 to 6\n◆ 16 if you beat it/.test(await text("door-0")) && /A rest5 hearts back\n♥ 6 → 11/.test(await text("door-1")), `the doors read "${await text("door-0")}" and "${await text("door-1")}"`);
  await press("ArrowRight", "ArrowLeft", "Space");
  check((await go()).phase === "fight", "Space didn't open the door picked");
  await ready();
  // The dice as they're set say what's coming, and then it comes.
  await set({ phase: "fight", fight: { kind: "pincushion", health: 8, blow: 5, rolled: [3, 4, 2], hits: [true, true, true], again: true } });
  check(/hit you for 5/.test(await text("blow")) && /that beats it! ◆ 16/.test(await text("will-hit")) && /never lands/.test(await text("will-hurt")), "the fight doesn't say that all three dice would beat it");
  await press("ArrowRight", "ArrowDown");
  check(JSON.stringify((await go()).fight.hits) === "[true,false,true]" && /Block/.test(await page.textContent('[data-die="1"]')) && /Hit/.test(await page.textContent('[data-die="0"]')), "Down didn't set the second die to block");
  check(/You hit for 5: its health 8 → 3/.test(await text("will-hit")) && /You block 4 of 5: ♥ 6 → 5/.test(await text("will-hurt")), `the fight says "${await text("will-hit")}" and "${await text("will-hurt")}"`);
  for (let i = 0; i < 4; i++) await page.keyboard.down("Space"); // held, it's one round
  await page.keyboard.up("Space");
  now = await go();
  check(now.hearts === 5 && now.fight.health === 3 && /You hit the Walking Pincushion for 5. It gets you for 1 heart/.test(await text("say")), `the round left ${JSON.stringify(now)} and said "${await text("say")}"`);
  // A choice made in the same breath as the last isn't taken.
  await press("Space");
  check(JSON.stringify(await go()) === JSON.stringify(now), "a second press straight after the first fought another round unseen");
  await ready();
  await press("ArrowRight", "ArrowRight", "ArrowRight", "Space");
  check((await go()).fight.again === false && (await page.isDisabled("#dungeon-again")), "Roll again can't be picked and pressed with the keys");
  check((await speed()) === 0 && (await camera()) === view, "the keys reached the tower behind the dungeon");

  // A die can be turned over at once, though, and it's the one picked.
  await page.evaluate(() => Object.assign(DungeonView, { _wait: 400, _picked: 0 }));
  await page.click('[data-die="2"]');
  check((await go()).fight.hits[2] === false && /picked/.test(await page.getAttribute('[data-die="2"]', "class")), "a die can't be turned over just after a round");

  // The tower's messages go over the picture, and nothing else.
  await page.evaluate(() => UI.announce("A long message from the tower. ".repeat(9)));
  for (const size of [{ width: 1280, height: 800 }, { width: 740, height: 360 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(size);
    await settle();
    const wrong = await page.evaluate(dungeonAstray);
    check(wrong.length === 0, `at ${size.width}x${size.height}, in a fight with a message showing: ${wrong}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.click("#banner");
  check(!(await page.isVisible("#banner")), "a message over the picture can't be dismissed");
  await ready();

  // Nothing moves by itself, and closed and opened again it's the same.
  const left = await page.evaluate(() => JSON.stringify(Dungeon.snapshot()));
  await page.keyboard.press("Escape");
  check(!(await page.isVisible("#arcadewindow")), "Escape didn't close the dungeon");
  await page.waitForTimeout(600);
  check(await page.evaluate((left) => SaveGame.load(SaveGame.exportText()) && JSON.stringify(Dungeon.snapshot()) === left, left), "the go didn't survive closing, a save and a reload");
  await clickAt(tile, floor);
  check((await page.isVisible("#dungeon-fight")) && !(await page.isVisible("#dungeon-card")), "opened again, the fight isn't where it was left");
  await page.waitForTimeout(600);
  check((await page.evaluate(() => JSON.stringify(Dungeon.snapshot()))) === left, "the fight went on by itself");

  // With the mouse: the dice, the last blow, and up to the stairs.
  await set({ phase: "fight", fight: { kind: "pincushion", health: 4, blow: 5, rolled: [3, 1, 4], hits: [true, true, true], again: false } });
  await page.click('[data-die="2"]');
  await page.click('[data-die="0"]');
  await page.click('[data-die="0"]');
  check(JSON.stringify((await go()).fight.hits) === "[true,true,false]", "clicking a die doesn't turn it over, and back");
  await page.click("#dungeon-fight");
  now = await go();
  check(now.phase === "stairs" && now.treasure === 46 && /You beat the Walking Pincushion, and find ◆ 16/.test(await text("say")), `beating it left ${JSON.stringify(now)}`);
  await ready();
  await page.click("#dungeon-deeper");
  check((await go()).floor === 4 && (await text("floor")) === "B14", "Deeper didn't go down a floor");
  await ready();
  // A door in the picture opens too; then a chest.
  await set({ phase: "doors", doors: [{ room: "rest" }, { room: "chest" }] });
  const scene = await page.locator("#dungeon-scene").boundingBox();
  const at = await page.evaluate(({ width, height }) => {
    const { size, left, top } = DungeonView._stage(width, height);
    return { x: left + 225 * size, y: top + 120 * size };
  }, scene);
  await page.mouse.click(scene.x + at.x, scene.y + at.y);
  check((await go()).phase === "chest" && /Drawer 1 of 3. Roll 2 or more to find ◆ 13. A 1 is the trap: ♥ 5 → 4/.test(await text("odds")), `a click on the door in the picture left "${await text("odds")}"`);
  await ready();
  await page.evaluate(() => (Dungeon.dice = 5));
  await page.click("#dungeon-drawer");
  check(/You roll a \d/.test(await text("say")), `opening a drawer said "${await text("say")}"`);
  await ready();
  await set({ phase: "chest", chest: { opened: 1 } });
  await page.click("#dungeon-leave");
  await ready();
  const { treasure } = await go();
  await page.click("#dungeon-home");
  check((await page.isVisible("#dungeon-new")) && new RegExp(`Home from B14, with all ◆ ${treasure} of your treasure. That's your best yet!`).test(await text("verdict")), `going home said "${await text("verdict")}"`);
  check((await text("best")) === String(treasure), "the best treasure isn't shown");
  await ready();

  // Another go, to the Great Tangle; and one that ends in the laundry basket.
  for (const [health, hearts, says] of [[3, 9, /You've beaten the Great Tangle!/], [36, 1, /carried back up in a laundry basket, with ◆ 20 of your ◆ 40/]]) {
    await page.click("#dungeon-new");
    await ready();
    await page.click('[data-maker="woodwork"]');
    await ready();
    await set({ phase: "stairs", floor: 9, treasure: 40, hearts });
    check(/Deeper, to B20The Great Tangle: 36 health/.test(await text("deeper")), "the stairs to B20 don't say what's there");
    await page.click("#dungeon-deeper");
    await page.evaluate((health) => {
      Object.assign(Dungeon.go.fight, { health, blow: 12 });
      DungeonView._show();
    }, health);
    await ready();
    check(health < 9 || /You'd be carried out!/.test(await text("will-hurt")), "the fight doesn't warn that it would be the end");
    await page.click("#dungeon-fight");
    check(says.test(await text("verdict")), `that go ended with "${await text("verdict")}"`);
    await ready();
  }
  check((await text("tangles")) === "1" && (await text("best")) === "140", "the Great Tangle, or its 100 treasure, wasn't counted");
  // Every picture there is can be drawn.
  await page.evaluate(() => {
    for (const kind of Object.keys(DUNGEON_MONSTERS)) for (const t of [0, 1.5, 4.2]) paintMonster(byId("dungeon-scene").getContext("2d"), kind, 100, 100, 1, t);
  });
  await page.click("#arcadewindow-games");
  check(/best treasure 140 · 1 Great Tangle beaten/.test(await page.textContent("#arcadelist button >> nth=1")), "the list doesn't say how the dungeon is going");
  await page.keyboard.press("Escape");
}

// What's wrong with the dungeon's layout, run in the page: buttons off the screen
// or too small for a finger, and anything needed that's under a message.
function dungeonAstray() {
  const boxOf = (el) => el.getBoundingClientRect();
  const shown = (selector) => [...document.querySelectorAll(selector)].filter((el) => el.offsetParent);
  const name = (el) => el.id || el.dataset.die || el.className || el.textContent;
  const astray = shown("#arcadewindow button, #dungeon-say, #dungeon-blow, #dungeon-will, #dungeon-status").filter((el) => {
    const box = boxOf(el);
    return box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight || (el.tagName === "BUTTON" && (box.height < 38 || box.width < 38));
  });
  const frame = document.querySelector("#arcadewindow .frame");
  if (frame.scrollWidth > frame.clientWidth) astray.push(frame);
  const news = boxOf(document.getElementById("banner"));
  const hidden = !document.getElementById("banner").classList.contains("shown") ? [] : shown("#arcadewindow .head, #dungeon-status, #dungeon-say, #dungeon-panel, #dungeon-card, #arcadelist .games").filter((el) => {
    const box = boxOf(el);
    return box.left < news.right - 1 && box.right > news.left + 1 && box.top < news.bottom - 1 && box.bottom > news.top + 1;
  });
  return [...astray.map((el) => `${name(el)} is off the screen or too small`), ...hidden.map((el) => `${name(el) || el.className} is under the message`)];
}

try {
  await step("start a new game", async () => {
    await page.goto(url);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector("#toolbar");
    check((await page.evaluate(() => World.rooms.length)) === 0, "a new game should start with no rooms");
    check((await frames()) > 0, "the game loop never started");
  });

  await step("build floors, rooms, stairs and an elevator", async () => {
    // Scroll so the whole 40-tile-wide layout fits inside the window.
    await page.evaluate(() => {
      Camera.x = 0;
    });
    await pickTool("floor");
    for (const floor of [0, 1, 2, 3, 4]) await dragAcross([0, floor], [39, floor]);

    // The lobby is dragged out, in two pieces that join into one.
    await pickTool("lobby");
    await dragAcross([0, 0], [9, 0]);
    await dragAcross([19, 0], [10, 0]);
    check(await page.evaluate(() => {
      const lobbies = World.rooms.filter((r) => r.type === "lobby");
      return lobbies.length === 1 && lobbies[0].tileStart === 0 && roomWidth(lobbies[0]) === 20;
    }), "the two pieces of lobby didn't join into one 20 tiles wide");
    await pickTool("elevator");
    await dragAcross([0, 0], [0, 4]);
    await pickTool("stairs");
    await clickAt(34, 0);

    for (const [tool, tile, floor] of [
      ["sewing", 4, 1],
      ["pottery", 12, 1],
      ["woodwork", 22, 1],
      ["jewellery", 4, 2],
      ["condo", 10, 2],
      ["cafe", 4, 3], // by the elevator, so the makers below come up for lunch
    ]) {
      await pickTool(tool);
      await clickAt(tile, floor);
    }

    // The ground floor is for the lobby and storefronts: a condo there is
    // refused, and says where it goes.
    await pickTool("condo");
    await clickAt(22, 0);
    check(!(await page.evaluate(() => World.rooms.some((r) => r.type === "condo" && r.floor === 0))), "a condo was built on the ground floor");
    const refusal = await page.textContent("#hint");
    check(/build Condos on 2F or higher/.test(refusal), `a condo on the ground floor says "${refusal}"`);

    // Shops, hotel rooms, restaurants and service rooms unlock at 2★.
    // Reaching 100 people would take too long here, so check the lock,
    // then hand the tower its second star directly, and the money for the
    // lot (it costs more than a new game's $200,000). (The Single sits
    // over the woodwork studio, so its weekday guests get noise too; the
    // Twin is up on the 3rd floor, clear of the café and the restaurant,
    // which is on the 4th by the elevator. Housekeeping is beside the
    // Single. The Security office comes later, once a break-in has been
    // tried without it.)
    await pickTool("shop");
    await clickAt(22, 0);
    await pickTool("single");
    await clickAt(26, 2);
    await pickTool("restaurant");
    await clickAt(4, 4);
    await pickTool("twin");
    await clickAt(28, 3);
    await pickTool("housekeeping");
    await clickAt(32, 2);
    await pickTool("security");
    await clickAt(20, 4);
    const early = await page.evaluate(() =>
      World.rooms.filter((r) => ["shop", "restaurant", "housekeeping", "security"].includes(r.type) || isHotel(r)).length,
    );
    check(early === 0, "a shop, hotel room, restaurant or service room was built before 2★");
    check(await page.evaluate(() => document.querySelector('#toolbar button[data-tool="staffLift"]').classList.contains("locked")), "the Staff Lift isn't locked before 2★");
    await page.evaluate(() => {
      Ratings.stars = 2;
      World.money += 50000;
    });
    await pickTool("twin");
    await clickAt(28, 3);
    await pickTool("restaurant");
    await clickAt(4, 4);
    await pickTool("single");
    await clickAt(26, 2);
    await pickTool("shop");
    await clickAt(22, 0);
    await pickTool("housekeeping");
    await clickAt(32, 2);
    await page.keyboard.press("Escape");

    const s = await state();
    check(s.rooms.length === 12, `expected 12 rooms, got ${s.rooms.length}: ${s.rooms}`);
    for (const type of ["lobby", "sewing", "pottery", "woodwork", "jewellery", "condo", "cafe", "shop", "single", "twin", "restaurant", "housekeeping"]) {
      check(s.rooms.some((r) => r.startsWith(`${type}@`)), `no ${type} was built: ${s.rooms}`);
    }
    check(s.transit.length === 2, `expected stairs and an elevator, got ${s.transit}`);
    // $200,000 to start and $50,000 handed over at 2★, less 5 floors of 40
    // tiles at $200, every room, the stairs and the elevator.
    const spent = await page.evaluate(() =>
      5 * 40 * FLOOR_COST_PER_TILE +
      World.rooms.reduce((sum, r) => sum + ROOM_TYPES[r.type].cost, 0) +
      World.transit.reduce((sum, t) => sum + transitCost(t.kind, t.floorBottom, t.floorTop), 0),
    );
    check(s.money === 250000 - spent, `money is ${s.money} after building, expected ${250000 - spent}`);
  });

  await step(`run ${SIM_DAYS} game days`, async () => {
    const before = await state();
    // A day at a time, so each step crosses one midnight and banks one
    // day's shop takings and hotel nights.
    let sales = 0;
    let nights = 0;
    let lunches = 0;
    let dinners = 0;
    // Count residents and guests sitting down to dinner at an open
    // restaurant, and hotel rooms cleaned after their guests checked out.
    await page.evaluate(() => {
      window.__makersAte = 0;
      const sat = Cafes.onMakerArrived.bind(Cafes);
      Cafes.onMakerArrived = (person) => {
        if (Shops.isOpen(person.lunchCafe)) window.__makersAte++;
        return sat(person);
      };
      window.__dinedIn = 0;
      const arrived = Restaurants.onDinerArrived.bind(Restaurants);
      Restaurants.onDinerArrived = (person) => {
        if (Shops.isOpen(person.dinnerRoom) && !person.movingOut) window.__dinedIn++;
        return arrived(person);
      };
      // A clean counts only if its housekeeper got to the room and spent
      // the full 45 minutes there.
      window.__cleaned = 0;
      window.__badCleans = [];
      const arrivals = new Map();
      const onArrived = Housekeeping.onArrived.bind(Housekeeping);
      Housekeeping.onArrived = (person) => {
        arrivals.set(person, { room: person.job, at: Clock.totalMinutes });
        return onArrived(person);
      };
      const finish = Housekeeping.finish.bind(Housekeeping);
      Housekeeping.finish = (person) => {
        const arrival = arrivals.get(person);
        const there = arrival && arrival.room === person.job && person.floor === person.job.floor;
        if (!there || Clock.totalMinutes - arrival.at < CLEANING_MINUTES - 0.5) {
          window.__badCleans.push(`${person.job.type} on ${floorLabel(person.job.floor)} at ${Clock.label()}`);
        } else if (person.job.needsCleaning && person.job.status === "vacant") {
          window.__cleaned++;
        }
        return finish(person);
      };
    });
    for (let day = 0; day < SIM_DAYS; day++) {
      await simulate(24 * 60);
      sales += await page.evaluate(() => World.rooms.find((r) => r.type === "shop").salesYesterday || 0);
      nights += await page.evaluate(() => Economy.lastHotel || 0);
      lunches += await page.evaluate(() => World.rooms.find((r) => r.type === "cafe").salesYesterday || 0);
      dinners += await page.evaluate(() => World.rooms.find((r) => r.type === "restaurant").salesYesterday || 0);
    }
    check(dinners > 0, "the restaurant never sold a dinner");
    check((await page.evaluate(() => window.__cleaned)) > 0, "no housekeeper ever cleaned a hotel room after a checkout");
    const badCleans = await page.evaluate(() => window.__badCleans);
    check(badCleans.length === 0, `rooms marked clean without a housekeeper there for 45 minutes: ${badCleans.join("; ")}`);
    check((await page.evaluate(() => window.__dinedIn)) > 0, "no resident or hotel guest ever had dinner at the restaurant");
    check(lunches > 0, "the café never sold a lunch");
    check((await page.evaluate(() => window.__makersAte)) > 0, "no maker ever sat down to lunch at the café");
    const after = await state();
    check(sales > 0, "the shop never sold anything");
    check(nights > 0, "the hotel rooms never earned a night");
    check(after.people > 0, "nobody moved in");
    check(after.rooms.some((r) => r.endsWith(":occupied")), "no room became occupied");
    check(Number.isFinite(after.money), `money is ${after.money}`);
    check(!(await page.evaluate(() => Economy.bankrupt)), "the tower went bankrupt");
  });

  await step("break-ins, and a Security office that stops them", async () => {
    // An unprotected shop loses stock, and a message says so.
    const theft = await page.evaluate(() => {
      const shop = World.rooms.find((r) => r.type === "shop");
      const before = World.money;
      const message = Security.breakIn(shop);
      return { status: shop.status, message, taken: before - World.money, banner: document.getElementById("banner").textContent };
    });
    check(theft.status === "occupied", `the shop should have a shopkeeper by now, but it's ${theft.status}`);
    check(theft.taken >= 1000 && theft.taken <= 3000, `a break-in at the shop should take $1,000–3,000, took ${theft.taken}`);
    check(/^Break-in at the Craft Shop on 1F: \$[\d,]+ of stock taken$/.test(theft.banner), `no break-in message: "${theft.banner}"`);

    // Two break-ins at the jewellery studio stress its maker, and hovering
    // it names the cause.
    const jewellery = await page.evaluate(() => {
      const room = World.rooms.find((r) => r.type === "jewellery");
      Security.breakIn(room);
      Security.breakIn(room);
      return { floor: room.floor, tile: room.tileStart, status: room.status };
    });
    check(jewellery.status === "occupied", `the jewellery studio should have its maker, but it's ${jewellery.status}`);
    const p = await spot(jewellery.tile + 1, jewellery.floor);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const tip = await page.textContent("#tooltip");
    check(/stress \d+ \((pink|red)\): mostly break-ins/.test(tip), `a stressed room's tooltip doesn't name the cause: "${tip}"`);
    check(/No security within 5 floors/.test(tip), `an unprotected studio's tooltip doesn't warn: "${tip}"`);
    await page.mouse.move(5, 5);

    // A Security office on the top floor covers the whole tower. Run to
    // 2am, when its guards are on duty: then nothing is ever taken.
    await pickTool("security");
    await clickAt(20, 4);
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      while (Clock.hour < 2 || Clock.hour >= 3) advanceSimulation(15);
    });
    const guarded = await page.evaluate(() => {
      const office = World.rooms.find((r) => r.type === "security");
      const shop = World.rooms.find((r) => r.type === "shop");
      const before = World.money;
      let robbed = 0;
      for (let i = 0; i < 50; i++) if (Security.breakIn(shop)) robbed++;
      return { status: office.status, onDuty: Security.onDuty(office), robbed, lost: before - World.money };
    });
    check(guarded.status === "occupied" && guarded.onDuty, `the Security office's guards aren't on duty at 2am (${guarded.status})`);
    check(guarded.robbed === 0 && guarded.lost === 0, `a protected shop was robbed ${guarded.robbed} times`);
    // And over three more nights, with the dice loaded so that every
    // valuable room is tried every night, nothing is taken.
    await page.evaluate(() => {
      window.__tried = 0;
      window.__robbed = 0;
      const breakIn = Security.breakIn.bind(Security);
      Security.breakIn = (room) => {
        window.__tried++;
        const message = breakIn(room);
        if (message) window.__robbed++;
        return message;
      };
      const update = Security.update.bind(Security);
      Security.update = () => {
        const random = Math.random;
        Math.random = () => 0;
        try {
          update();
        } finally {
          Math.random = random;
        }
      };
      window.__unloadDice = () => (Security.update = update);
    });
    await simulate(3 * 24 * 60);
    const nights = await page.evaluate(() => {
      window.__unloadDice();
      return { tried: window.__tried, robbed: window.__robbed };
    });
    check(nights.tried >= 3, `only ${nights.tried} break-ins were tried over three loaded nights`);
    check(nights.robbed === 0, `a room under guard was broken into (${nights.robbed} of ${nights.tried} tries)`);
  });

  await step("3★, basements and parking", async () => {
    // The top bar lists what the next star needs; both service rooms are
    // staffed by now.
    const bar = await page.textContent("#population");
    check(/^3★: \d+ \/ 300 people · Housekeeping ✓ · Security office ✓$/.test(bar), `the star checklist reads "${bar}"`);

    // Before 3★: no digging, no car park.
    await page.evaluate(() => (World.money += 250000));
    const before = await page.evaluate(() => World.money);
    await pickTool("floor");
    await dragAcross([0, -1], [39, -1]);
    check(!(await page.evaluate(() => World.floors.has(-1) && World.floors.get(-1).size > 0)), "a basement was dug before 3★");
    check((await page.evaluate(() => World.money)) === before, "a refused basement cost money");
    for (const tool of ["parking", "snackbar", "clinic", "commonRoom"]) {
      check(await page.evaluate((t) => document.querySelector(`#toolbar button[data-tool="${t}"]`).classList.contains("locked"), tool), `${tool} isn't locked before 3★`);
    }

    // 300 people isn't enough without both service rooms staffed. (Reaching
    // 300 would take too long here, so the head count is faked.)
    const stars = await page.evaluate(() => {
      const population = People.population;
      People.population = () => 300;
      const office = World.rooms.find((r) => r.type === "security");
      office.status = "vacant";
      Ratings.update();
      const without = Ratings.stars;
      office.status = "occupied";
      Ratings.update();
      People.population = population;
      return { without, with: Ratings.stars, banner: document.getElementById("banner").textContent };
    });
    check(stars.without === 2, `3★ was given without a staffed Security office (${stars.without}★)`);
    check(stars.with === 3, `300 people with both service rooms staffed didn't make 3★ (${stars.with}★)`);
    check(/3-star!.*Basements, Parking, the Snack Bar, the Clinic and the Makers' Common Room unlock/.test(stars.banner), `no 3★ banner: "${stars.banner}"`);
    check(/In a week, each sold condo will expect a parking space/.test(stars.banner), "the 3★ banner didn't give notice of resident parking");

    // The checklist moves on to 4★: people, and how high the tower stands.
    await page.waitForFunction(() => document.getElementById("population").textContent.startsWith("4★"), null, { timeout: 2000 }).catch(() => {});
    const bar4 = await page.textContent("#population");
    const height = await page.evaluate(() => Math.max(...[...World.floors].filter(([, tiles]) => tiles.size).map(([floor]) => floor)) + 1);
    check(new RegExp(`^4★: \\d+ / 600 people · Height: ${height} / 15 floors$`).test(bar4), `the 4★ checklist reads "${bar4}"`);

    // Dig B1 at $400 a tile, and run the elevator down to it.
    const dug = await page.evaluate(() => World.money);
    await dragAcross([0, -1], [39, -1]);
    const cost = dug - (await page.evaluate(() => World.money));
    check(cost === 40 * 400, `digging 40 tiles of basement cost ${cost}, expected $16,000`);
    await pickTool("elevator");
    await dragAcross([0, 0], [0, -1]);
    const shaft = await page.evaluate(() => World.transit.find((t) => t.kind === "elevator").floorBottom);
    check(shaft === -1, `the elevator wasn't extended down to B1 (bottom ${shaft})`);

    // Studios, condos and hotel rooms stay above ground; Parking goes below.
    for (const [tool, tile, floor] of [["sewing", 6, -1], ["single", 6, -1], ["parking", 20, 1]]) {
      await pickTool(tool);
      await clickAt(tile, floor);
    }
    check(!(await page.evaluate(() => World.rooms.some((r) => r.floor < 0 || r.type === "parking"))), "a studio or hotel room went underground, or Parking above ground");
    // Still holding Parking: drag out 4 bays (16 tiles, 20 spaces) at
    // $25,000 a bay. A drag that ends mid-bay rounds up to the whole bay.
    const beforeParking = await page.evaluate(() => World.money);
    await dragAcross([20, -1], [34, -1]);
    await page.keyboard.press("Escape");
    const carPark = await page.evaluate(() => {
      const r = World.rooms.find((r) => r.type === "parking");
      return r && { floor: r.floor, tileStart: r.tileStart, width: r.width, spaces: parkingSpaces(r) };
    });
    check(carPark && carPark.floor === -1 && carPark.tileStart === 20 && carPark.width === 16 && carPark.spaces === 20,
      `the car park dragged on B1 is ${JSON.stringify(carPark)}, expected 16 tiles and 20 spaces at tile 20`);
    check(beforeParking - (await page.evaluate(() => World.money)) === 100000, "4 bays of parking didn't cost $100,000");
    // A Snack Bar by the elevator on B1, for the drivers.
    const unlocked = await page.evaluate(() => !document.querySelector('#toolbar button[data-tool="snackbar"]').classList.contains("locked"));
    check(unlocked, "the Snack Bar is still locked at 3★");
    const beforeSnack = await page.evaluate(() => World.money);
    await pickTool("snackbar");
    await clickAt(4, -1);
    await page.keyboard.press("Escape");
    check(await page.evaluate(() => World.rooms.some((r) => r.type === "snackbar" && r.floor === -1 && r.tileStart === 4)), "no Snack Bar was built on B1");
    check(beforeSnack - (await page.evaluate(() => World.money)) === 10000, "the Snack Bar didn't cost $10,000");

    // Drivers park, visit the shop, café, restaurant and Snack Bar, and
    // drive off.
    await page.evaluate(() => {
      window.__snackSales = 0;
      window.__drivers = 0;
      window.__driverSales = 0;
      window.__mostParked = 0;
      const arrived = Parking.onDriverArrived.bind(Parking);
      Parking.onDriverArrived = (person) => {
        if (person.parking) window.__drivers++;
        return arrived(person);
      };
      const checkout = Shops.checkout.bind(Shops);
      Shops.checkout = (person) => {
        checkout(person);
        if (person.parking) window.__driverSales += person.bought;
      };
    });
    for (let hour = 0; hour < 48; hour++) {
      await simulate(60);
      await page.evaluate(() => {
        const carPark = World.rooms.find((r) => r.type === "parking");
        const spaces = Parking.drivers(carPark).map((p) => p.space);
        window.__mostParked = Math.max(window.__mostParked, spaces.length);
        if (new Set(spaces).size !== spaces.length) window.__mostParked = 999; // two cars in one space
        const snackBar = World.rooms.find((r) => r.type === "snackbar");
        window.__snackSales = Math.max(window.__snackSales, snackBar.till || 0, snackBar.salesYesterday || 0);
      });
    }
    const parked = await page.evaluate(() => ({ drivers: window.__drivers, sales: window.__driverSales, most: window.__mostParked }));
    check(parked.drivers > 0, "no driver ever came");
    check(parked.sales > 0, "drivers never bought anything");
    check(parked.most <= 20, `the car park held ${parked.most} cars (20 spaces), or two in one space`);
    check((await page.evaluate(() => window.__snackSales)) > 0, "the Snack Bar never sold anything");

    // Hovering the car park says how full it is.
    const p = await spot(22, -1);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const tip = await page.textContent("#tooltip");
    check(/^Parking for visitors · \d+ of 20 spaces taken · \d+ drivers? today/.test(tip), `the car park's tooltip reads "${tip}"`);
    await page.mouse.move(5, 5);
  });

  await step("a car park for residents", async () => {
    // 3★ gave condo owners a week's notice, and a condo is sold by now.
    const condo = await page.evaluate(() => {
      const r = World.rooms.find((r) => r.type === "condo" && r.status === "occupied");
      return r && { floor: r.floor, tile: r.tileStart };
    });
    if (!condo) return fail("no sold condo to give a space to");
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    let tip = await tipAt(condo.tile + 1, condo.floor);
    check(/no parking space \(owners will expect one in \d days\)/.test(tip), `the condo's tooltip reads "${tip}"`);
    tip = await tipAt(22, -1);
    check(/\d of \d sold condos? (is|are) short of a space/.test(tip), `the visitors' car park's tooltip reads "${tip}"`);

    // With nothing in hand, clicking the car park says who it's for.
    await clickAt(22, -1);
    check(await page.isVisible("#roompanel"), "clicking a car park with no tool didn't open its panel");
    check((await page.textContent("#roompanel-title")) === "Parking on B1", "the panel isn't the car park's");
    check((await page.textContent("#roompanel button.active")).startsWith("Visitors"), "a new car park isn't set to Visitors");
    await page.click('#roompanel button[data-level="residents"]');
    check((await page.textContent("#roompanel button.active")).startsWith("Residents"), "picking Residents didn't light it up");
    await page.click("#roompanel-floor");
    check(/^1 car park on B1 set to Residents$/.test(await page.textContent("#hint")), "setting the floor didn't say so");
    tip = await tipAt(22, -1);
    check(/^Parking for residents · \d+ of 20 spaces taken.* · every sold condo has a space$/.test(tip), `the residents' car park's tooltip reads "${tip}"`);
    tip = await tipAt(condo.tile + 1, condo.floor);
    check(/has a parking space/.test(tip), `with a space, the condo's tooltip reads "${tip}"`);

    // Back to visitors, for the drivers later on; a rent panel still opens after it.
    await page.click('#roompanel button[data-level="visitors"]');
    check(await page.evaluate(() => World.rooms.every((r) => !r.forResidents)), "picking Visitors didn't switch the car park back");
    await clickAt(condo.tile + 1, condo.floor);
    check((await page.locator("#roompanel .levels button").count()) === 4, "the condo's panel doesn't show the four rent levels");
    await page.keyboard.press("Escape");
    await page.mouse.move(5, 5);
  });

  await step("a kitchen fire, and the guard who goes", async () => {
    // The two days since 3★ brought the notice, a few hours after the one
    // about parking. The game's paused for this, and moved on by hand.
    const speed = await page.evaluate(() => {
      const kept = Clock.speed;
      UI.setSpeed(0);
      World.money += 200000;
      Incidents.roll = () => null; // no fires but the ones here
      return kept;
    });
    check(/^In two weeks, fires can start in the kitchens of restaurants and cafés/.test(await page.textContent("#banner")), `the notice reads "${await page.textContent("#banner")}"`);
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      const text = await page.textContent("#tooltip");
      check(!/NaN|undefined|Infinity/.test(text), `bad tooltip: "${text}"`);
      return text;
    };
    // The restaurant is on 5F at tiles 4–19, with the Security office
    // touching it, at 20–27.
    let tip = await tipAt(6, 4);
    check(/guards about \d+ minutes? away/.test(tip), `before incidents begin, the restaurant's tooltip reads "${tip}"`);
    tip = await tipAt(22, 4);
    check(/\$800 a day for 2 guards/.test(tip), `before incidents begin, the office's tooltip reads "${tip}"`);

    // The two weeks are up, and it's dinner time the next day.
    await page.evaluate(() => {
      Incidents.startsAt = Clock.totalMinutes;
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.hour < 19) advanceSimulation(15);
    });
    tip = await tipAt(22, 4);
    check(/on duty · \$1,600 a day for 4 guards/.test(tip), `once they've begun, the office's tooltip reads "${tip}"`);
    const pixels = () => page.evaluate(() => {
      // How much of the restaurant is drawn in the colours of a fire.
      const box = roomScreenBox(World.rooms.find((r) => r.type === "restaurant"));
      const { data } = ctx.getImageData(box.left, box.top, box.width, box.height);
      let hot = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 200 && data[i + 1] < 215 && data[i + 2] < 90) hot++;
      return hot / (data.length / 4);
    });
    const cold = await pixels();
    const fire = await page.evaluate(() => {
      const restaurant = World.rooms.find((r) => r.type === "restaurant");
      const serving = Restaurants.isServingDinner(restaurant);
      const money = World.money;
      Incidents.start("kitchenFire", restaurant);
      advanceSimulation(1);
      const { guard } = Incidents.current;
      return { serving, money, banner: document.getElementById("banner").textContent, guard: guard && { tile: Math.floor(guard.x), floor: Math.round(guard.floor) } };
    });
    check(fire.serving, "the restaurant isn't serving at 7pm");
    check(/^Fire in the kitchen of the Restaurant on 5F! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(fire.banner), `the fire was announced as "${fire.banner}"`);
    tip = await tipAt(6, 4);
    check(/^Restaurant · on fire for \d+ minutes?: a guard is on the way, /.test(tip), `a burning restaurant's tooltip reads "${tip}"`);
    const hot = await pixels();
    check(hot > cold + 0.1, `a burning restaurant looks no different (${cold.toFixed(2)} -> ${hot.toFixed(2)})`);
    if (fire.guard) {
      tip = await tipAt(fire.guard.tile, fire.guard.floor);
      check(/^Security guard · on the way to the fire at the Restaurant on 5F/.test(tip), `the guard's tooltip reads "${tip}"`);
    } else fail("no guard was sent");
    tip = await tipAt(27, 4);
    check(/a guard is on the way to the fire at the Restaurant on 5F/.test(tip), `the guard's office says "${tip}"`);
    const out = await page.evaluate(() => {
      const before = World.money;
      while (Incidents.current) advanceSimulation(1);
      return { cost: before - World.money, banner: document.getElementById("banner").textContent };
    });
    check(out.cost === 10000 && /^Kitchen fire at the Restaurant on 5F: a guard put it out in \d+ minutes?\. \$10,000 of repairs, open again tomorrow\.$/.test(out.banner), `it cost $${out.cost}, and ended with "${out.banner}"`);
    tip = await tipAt(6, 4);
    check(/^Restaurant · closed after a fire, opens again tomorrow/.test(tip) && !/· open/.test(tip), `the closed restaurant's tooltip reads "${tip}"`);

    // The next evening nobody can go: it gets out of hand, the smoke spreads
    // to the office next door, and people are hurt.
    await page.evaluate(() => {
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.hour < 19) advanceSimulation(15);
      window.__canRespond = Security.canRespond;
      Security.canRespond = () => false;
      Incidents.start("kitchenFire", World.rooms.find((r) => r.type === "restaurant"));
      advanceSimulation(32);
    });
    tip = await tipAt(22, 4);
    check(/smoke from the fire next door/.test(tip) && /\d (person|people) hurt, better in 3 days/.test(tip), `the office next door's tooltip reads "${tip}"`);
    const lost = await page.evaluate(() => {
      const before = World.money;
      advanceSimulation(30);
      Security.canRespond = window.__canRespond;
      return { cost: before - World.money, over: !Incidents.current, banner: document.getElementById("banner").textContent };
    });
    check(lost.over && lost.cost === 50000 && /it spread to the Security Office next door and \d people were hurt\. \$50,000 of repairs in all, open again on \w+day\. They'll be better in 3 days\. With a Clinic, it's a day once they've been seen\.$/.test(lost.banner), `it cost $${lost.cost}, and ended with "${lost.banner}"`);
    await page.mouse.move(5, 5);
    await page.evaluate((s) => UI.setSpeed(s), speed);
  });

  await step("the Clinic, a visit and a house call", async () => {
    const speed = await page.evaluate(() => {
      const kept = Clock.speed;
      UI.setSpeed(0);
      World.money += 100000;
      return kept;
    });
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      const text = await page.textContent("#tooltip");
      check(!/NaN|undefined|Infinity/.test(text), `bad tooltip: "${text}"`);
      return text;
    };
    // On 1F it says where it goes; on 5F it fits beside the office.
    const money = await page.evaluate(() => World.money);
    await pickTool("clinic");
    check(/build Clinics on 2F or higher$/.test(await tipAt(10, 0)), "aiming a Clinic at 1F doesn't say where it goes");
    await clickAt(28, 4);
    await page.keyboard.press("Escape");
    check(money - (await page.evaluate(() => World.money)) === 60000, "a Clinic didn't cost $60,000");
    await page.evaluate(() => {
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.hour < 12) advanceSimulation(15);
    });
    let tip = await tipAt(33, 4);
    check(/^Clinic · open until 8pm · on duty: the doctor and a nurse · saw \d+ (person|people) today.* · house calls reach B1–5F, 60 tiles either side \(all of those floors\) · \$2,000 a day/.test(tip), `the clinic's tooltip reads "${tip}"`);

    // Someone's hurt at noon, and goes to the clinic; someone else at night,
    // and the nurse goes to them.
    const patient = await page.evaluate(() => {
      const resident = People.list.filter((p) => p.role === "resident" && !p.movingIn && !p.movingOut)[0];
      const home = (p) => {
        Elevators.forget(p);
        Object.assign(p, { state: "inRoom", route: null, floor: p.room.floor, x: People.homeX(p), idleUntil: 0, stress: 0 });
      };
      const hurt = (p) => {
        home(p);
        Incidents.current = { hurt: 0 };
        Incidents.hurt(p);
        Incidents.current = null;
      };
      window.__hurt = hurt;
      const before = World.rooms.find((r) => r.type === "clinic").today?.seen || 0;
      hurt(resident);
      let there = false;
      for (let i = 0; i < 240 && resident.hurtUntil - Clock.totalMinutes > MINUTES_PER_DAY; i++) {
        advanceSimulation(1);
        if (resident.state === "atClinic") there = true;
      }
      const clinic = World.rooms.find((r) => r.type === "clinic");
      return { there, days: (resident.hurtUntil - Clock.totalMinutes) / MINUTES_PER_DAY, seen: clinic.today.seen - before };
    });
    check(patient.there && patient.days <= 1 && patient.seen >= 1, `a hurt resident: ${JSON.stringify(patient)}`);
    const call = await page.evaluate(() => {
      while (Clock.hour < 23) advanceSimulation(15);
      __hurt(People.list.filter((p) => p.role === "resident" && !p.movingIn && !p.movingOut)[1]);
      for (let i = 0; i < 60; i++) {
        advanceSimulation(1);
        const nurse = People.list.find((p) => p.patient && p.route);
        if (nurse) return { tile: Math.floor(nurse.x), floor: Math.round(nurse.floor) };
      }
      return null;
    });
    if (call) {
      tip = await tipAt(call.tile, call.floor);
      check(/^Nurse · on a house call to someone at the Condo on 3F/.test(tip), `the nurse's tooltip reads "${tip}"`);
    } else fail("no nurse set off on a house call");
    // Hover over the end of the clinic the nurse isn't at, or the tooltip is theirs.
    tip = await tipAt(call && call.tile >= 35 ? 33 : 36, 4);
    check(/^Clinic · closed until 8am · on duty: a nurse · .* · a nurse is on the way to someone at the Condo on 3F/.test(tip), `at night the clinic's tooltip reads "${tip}"`);
    if (process.env.CLINIC_SHOT) await page.screenshot({ path: process.env.CLINIC_SHOT });
    await page.mouse.move(5, 5);
    await page.evaluate((s) => UI.setSpeed(s), speed);
  });

  await step("a burst pipe in time, and one that comes through to the floor below", async () => {
    const speed = await page.evaluate(() => {
      const kept = Clock.speed;
      UI.setSpeed(0);
      World.money += 200000;
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.hour < 11) advanceSimulation(15);
      return kept;
    });
    // The tooltip of the room covering a tile on a floor, aimed at a tile of it
    // that no guard, nurse or shaft is near, or the tooltip would be theirs.
    const tipOf = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const clear = await page.evaluate(([tile, floor]) => {
        const room = World.roomAt(floor, tile);
        const near = (t) => World.transitAt(floor, t) || People.list.some((p) => (p.role === "guard" || p.role === "medic") && Math.round(p.floor) === floor && Math.abs(p.x - t - 0.5) <= 2);
        for (let t = room.tileStart; t < room.tileStart + roomWidth(room); t++) if (!near(t)) return t;
        return null;
      }, [tile, floor]);
      const p = await spot(clear, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      const text = await page.textContent("#tooltip");
      check(!/NaN|undefined|Infinity/.test(text), `bad tooltip: "${text}"`);
      return text;
    };
    // How much of the room covering a tile is drawn in the blue of water.
    const blue = (tile, floor) => page.evaluate(([tile, floor]) => {
      draw();
      const box = roomScreenBox(World.roomAt(floor, tile));
      const { data } = ctx.getImageData(box.left, box.top, box.width, box.height);
      let wet = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 120 && data[i + 2] > 180) wet++;
      return wet / (data.length / 4);
    }, [tile, floor]);
    // The condo is on 3F at tiles 10–25, over the sewing, pottery and woodwork
    // studios on 2F.
    const dry = await blue(12, 2);
    const start = await page.evaluate(() => {
      const money = World.money;
      Incidents.start("burstPipe", World.roomAt(2, 12));
      advanceSimulation(1);
      const { guard } = Incidents.current;
      return { money, banner: document.getElementById("banner").textContent, guard: guard && { tile: Math.floor(guard.x), floor: Math.round(guard.floor) } };
    });
    check(/^A pipe has burst in the Condo on 3F! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(start.banner), `the burst was announced as "${start.banner}"`);
    let tip = await tipOf(12, 2);
    check(/^Condo · burst pipe, for \d+ minutes?: a guard is on the way, /.test(tip), `the burst condo's tooltip reads "${tip}"`);
    const wet = await blue(12, 2);
    check(wet > dry + 0.1, `a condo with a burst pipe looks no different (${dry.toFixed(2)} -> ${wet.toFixed(2)})`);
    if (start.guard) {
      const p = await spot(start.guard.tile, start.guard.floor);
      await page.mouse.move(p.x, p.y);
      await settle();
      tip = await page.textContent("#tooltip");
      check(/^Security guard · on the way to the burst pipe at the Condo on 3F/.test(tip), `the guard's tooltip reads "${tip}"`);
    } else fail("no guard was sent");
    const out = await page.evaluate(() => {
      while (Incidents.current) advanceSimulation(1);
      return { money: World.money, banner: document.getElementById("banner").textContent };
    });
    check(start.money - out.money === 5000 && /^Burst pipe in the Condo on 3F: a guard turned the water off in \d+ minutes?\. \$5,000 of repairs, and one room to clean\. Housekeeping will clean up\.$/.test(out.banner), `it cost $${start.money - out.money}, and ended with "${out.banner}"`);
    tip = await tipOf(12, 2);
    check(/^Condo · (needs cleaning|being cleaned)/.test(tip) && !/closed/.test(tip), `the condo's tooltip afterwards reads "${tip}"`);

    // Again, and this time nobody can go: it comes through to the studios.
    const late = await page.evaluate(() => {
      window.__canRespond = Security.canRespond;
      Security.canRespond = () => false;
      const money = World.money;
      Incidents.start("burstPipe", World.roomAt(2, 12));
      advanceSimulation(32);
      return { money };
    });
    tip = await tipOf(14, 1);
    check(/^Pottery Studio · water coming through from the burst pipe above: no guard can get there/.test(tip), `the studio below's tooltip reads "${tip}"`);
    if (process.env.PIPE_SHOT) await page.screenshot({ path: process.env.PIPE_SHOT });
    const lost = await page.evaluate(() => {
      advanceSimulation(30);
      Security.canRespond = window.__canRespond;
      return { money: World.money, over: !Incidents.current, closed: World.rooms.filter((r) => r.closed && r.closed.why === "leak").length, banner: document.getElementById("banner").textContent };
    });
    check(lost.over && lost.closed === 3 && late.money - lost.money === 30000 && /After 30 minutes the water came through to the floor below\. \$30,000 of repairs in all\. 3 rooms below are closed, and open again on \w+day\. Housekeeping will clean up\.$/.test(lost.banner), `it cost $${late.money - lost.money}, closed ${lost.closed} rooms and ended with "${lost.banner}"`);
    tip = await tipOf(14, 1);
    check(/^Pottery Studio · closed after a leak from above, opens again on \w+day · (needs cleaning|being cleaned)/.test(tip), `the closed studio's tooltip reads "${tip}"`);
    if (process.env.PIPE_SHOT) await page.screenshot({ path: process.env.PIPE_SHOT.replace(".png", "-after.png") });
    await page.mouse.move(5, 5);
    await page.evaluate((s) => UI.setSpeed(s), speed);
  });

  await step("a workshop accident in each craft, in time and too late", async () => {
    const speed = await page.evaluate(() => {
      const kept = Clock.speed;
      UI.setSpeed(0);
      World.money += 200000;
      // The studios on 2F were closed by the leak: on to a weekday they're open.
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.isWeekend || Clock.hour < 11 || Clock.hour > 12 || World.rooms.some((r) => r.closed && WorkshopAccidents.couldBeIn(r))) advanceSimulation(15);
      return kept;
    });
    // The tooltip of a studio, aimed clear of any guard, nurse or shaft.
    const tipOf = async (type) => {
      await page.mouse.move(5, 5);
      await settle();
      const at = await page.evaluate((type) => {
        const room = World.rooms.find((r) => r.type === type);
        const near = (t) => World.transitAt(room.floor, t) || People.list.some((p) => (p.role === "guard" || p.role === "medic") && Math.round(p.floor) === room.floor && Math.abs(p.x - t - 0.5) <= 2);
        for (let t = room.tileStart; t < room.tileStart + roomWidth(room); t++) if (!near(t)) return [t, room.floor];
        return null;
      }, type);
      const p = await spot(...at);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      const text = await page.textContent("#tooltip");
      check(!/NaN|undefined|Infinity/.test(text), `bad tooltip: "${text}"`);
      return text;
    };
    // How much of a studio is drawn in the yellow of its hazard stripes and sign.
    const yellow = (type) => page.evaluate((type) => {
      draw();
      const box = roomScreenBox(World.rooms.find((r) => r.type === type));
      const { data } = ctx.getImageData(box.left, box.top, box.width, box.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 235 && data[i + 1] > 170 && data[i + 1] < 215 && data[i + 2] < 60) n++;
      return n / (data.length / 4);
    }, type);

    // In time, in the pottery studio.
    const plain = await yellow("pottery");
    const start = await page.evaluate(() => {
      const money = World.money;
      Incidents.start("workshopAccident", World.rooms.find((r) => r.type === "pottery"));
      advanceSimulation(1);
      const { guard } = Incidents.current;
      return { money, banner: document.getElementById("banner").textContent, guard: guard && { tile: Math.floor(guard.x), floor: Math.round(guard.floor) } };
    });
    check(/ in the Pottery Studio on 2F! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(start.banner), `the accident was announced as "${start.banner}"`);
    let tip = await tipOf("pottery");
    check(/^Pottery Studio · kiln mishap, for \d+ minutes?: a guard is on the way, /.test(tip), `the studio's tooltip reads "${tip}"`);
    const marked = await yellow("pottery");
    check(marked > plain + 0.1, `a studio with an accident looks no different (${plain.toFixed(2)} -> ${marked.toFixed(2)})`);
    if (start.guard) {
      const p = await spot(start.guard.tile, start.guard.floor);
      await page.mouse.move(p.x, p.y);
      await settle();
      tip = await page.textContent("#tooltip");
      check(/^Security guard · on the way to the kiln mishap at the Pottery Studio on 2F/.test(tip), `the guard's tooltip reads "${tip}"`);
    } else fail("no guard was sent");
    if (process.env.ACCIDENT_SHOT) await page.screenshot({ path: process.env.ACCIDENT_SHOT });
    const out = await page.evaluate(() => {
      while (Incidents.current) advanceSimulation(1);
      return { money: World.money, banner: document.getElementById("banner").textContent };
    });
    check(start.money - out.money === 5000 && /^Kiln mishap in the Pottery Studio on 2F: a guard made it safe in \d+ minutes?\. \$5,000 of damage, and its makers are back at work (tomorrow|on Monday)\.$/.test(out.banner), `it cost $${start.money - out.money}, and ended with "${out.banner}"`);
    tip = await tipOf("pottery");
    check(/^Pottery Studio · closed after an accident, opens again (tomorrow|on Monday)/.test(tip), `the closed studio's tooltip reads "${tip}"`);

    // Nobody can go to the woodwork studio's, and a maker is hurt.
    const money = await page.evaluate(() => {
      window.__canRespond = Security.canRespond;
      Security.canRespond = () => false;
      const studio = World.rooms.find((r) => r.type === "woodwork");
      // They may all be out at lunch: wait until somebody's in.
      for (let i = 0; i < 3 * 24 * 60 && !WorkshopAccidents.places().includes(studio); i++) advanceSimulation(1);
      if (!WorkshopAccidents.places().includes(studio)) return null;
      const before = World.money;
      Incidents.start("workshopAccident", studio);
      advanceSimulation(32);
      return before;
    });
    check(money !== null, "nobody was at work in the woodwork studio");
    tip = await tipOf("woodwork");
    check(/^Woodwork Studio · sawdust fire, for 32 minutes: no guard can get there: .* · 1 person hurt, better in \d days?/.test(tip), `too late, the studio's tooltip reads "${tip}"`);
    const lost = await page.evaluate(() => {
      advanceSimulation(30);
      Security.canRespond = window.__canRespond;
      return { money: World.money, over: !Incidents.current, banner: document.getElementById("banner").textContent };
    });
    check(lost.over && money - lost.money === 25000 && /^Sawdust fire in the Woodwork Studio on 2F: no guard could get there: .* and a maker was hurt\. \$25,000 of lost stock, and its makers are back at work on \w+day\. The Clinic will see them if it can reach them, to get them better in a day\.$/.test(lost.banner), `it cost $${money - lost.money}, and ended with "${lost.banner}"`);

    // Every craft can be drawn.
    const drawn = await page.evaluate(() => {
      const names = [];
      for (const room of World.rooms.filter((r) => WorkshopAccidents.couldBeIn(r))) {
        Incidents.current = { kind: "workshopAccident", room, startedAt: Clock.totalMinutes, late: false, hurt: 0, spreadTo: null, guard: null, guardDueAt: null, lookAt: Infinity, arrivedAt: null, story: 0 };
        draw();
        names.push(room.type);
      }
      Incidents.current = null;
      return [...new Set(names)].sort().join();
    });
    check(drawn === "jewellery,pottery,sewing,woodwork", `the accidents drawn were in ${drawn}`);
    await page.mouse.move(5, 5);
    await page.evaluate((s) => UI.setSpeed(s), speed);
  });

  await step("an elevator gets stuck with people in it, in time and for 2 hours", async () => {
    const speed = await page.evaluate(() => {
      const kept = Clock.speed;
      UI.setSpeed(0);
      // A weekday morning, when people are on the move.
      const day = Clock.day + 1;
      while (Clock.day < day || Clock.isWeekend || Clock.hour < 8.5) advanceSimulation(15);
      return kept;
    });
    // The tooltip of the shaft on a floor, or of a person.
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      const text = await page.textContent("#tooltip");
      check(!/NaN|undefined|Infinity/.test(text), `bad tooltip: "${text}"`);
      return text;
    };
    // How much of the shaft is drawn in the violet of a stuck one.
    const violet = () => page.evaluate(() => {
      draw();
      const t = World.transit.find((t) => t.kind === "elevator");
      const box = areaScreenBox(t.floorBottom, t.floorTop, t.tileStart, t.tileStart + 3);
      // (Stuck at the top floor, the car's sign is just above the shaft.)
      const { data } = ctx.getImageData(box.left, box.top - 20, box.width, box.height + 20);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 2] > data[i + 1] + 40 && data[i] > data[i + 1] + 15) n++;
      return n / (data.length / 4);
    });
    // Due now, it waits until someone's riding, then stops with them inside.
    const plain = await violet();
    const stick = (canGo) => page.evaluate((canGo) => {
      window.__canRespond ||= Security.canRespond;
      Security.canRespond = canGo ? window.__canRespond : () => false;
      const money = World.money;
      Incidents.due = { kind: "stuckElevator", at: Clock.totalMinutes };
      for (let i = 0; i < 4000 && !Incidents.current; i++) advanceSimulation(0.25);
      const { shaft, guard } = Incidents.current;
      const car = Elevators.cars.get(shaft.id);
      return {
        money, banner: document.getElementById("banner").textContent, tile: shaft.tileStart + 2, carFloor: Math.round(car.floor),
        otherFloor: car.floor > 2 ? 0 : 4, inside: car.riders.length, guard: guard && { tile: Math.floor(guard.x), floor: Math.round(guard.floor) },
      };
    }, canGo);
    const start = await stick(true);
    check(/^An elevator \(B1–5F\) is stuck (at|between) .* with \d+ (person|people) inside! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(start.banner), `it was announced as "${start.banner}"`);
    check(start.inside > 0, "it got stuck with nobody inside");
    let tip = await tipAt(start.tile, start.carFloor);
    check(/^Elevator B1–5F · stuck (at|between) .* for \d+ minutes?, \d of 8 aboard/.test(tip) && /A guard is (on the way, |winding it to )/.test(tip) && /Inside: /.test(tip), `the stuck car's tooltip reads "${tip}"`);
    tip = await tipAt(start.tile, start.otherFloor);
    check(/^Elevator B1–5F · stuck /.test(tip) && !/Inside: /.test(tip), `elsewhere on the shaft the tooltip reads "${tip}"`);
    const marked = await violet();
    check(marked > plain + 0.1, `a stuck elevator looks no different (${plain.toFixed(2)} -> ${marked.toFixed(2)})`);
    if (start.guard) {
      tip = await tipAt(start.guard.tile, start.guard.floor);
      check(/^Security guard · on the way to the elevator stuck (at|between) /.test(tip), `the guard's tooltip reads "${tip}"`);
    } else fail("no guard was sent");
    if (process.env.STUCK_SHOT) await page.screenshot({ path: process.env.STUCK_SHOT });
    const out = await page.evaluate(() => {
      while (Incidents.current) advanceSimulation(0.25);
      return { money: World.money, banner: document.getElementById("banner").textContent };
    });
    check(/^Stuck elevator \(B1–5F\): a guard wound it to 5F and had the doors open in \d+ minutes?\. The .* inside (is|are) free, and a little stressed\.$/.test(out.banner) && out.money >= start.money, `it cost $${start.money - out.money}, and ended with "${out.banner}"`);
    tip = await tipAt(start.tile, 4);
    check(/^Elevator B1–5F · car at/.test(tip) && /If it got stuck: guards about \d+ minutes? away/.test(tip), `afterwards the shaft's tooltip reads "${tip}"`);

    // Nobody can go: it's over by itself after 2 hours.
    const late = await stick(false);
    check(/No guard can go: /.test(late.banner), `with nobody to go, it was announced as "${late.banner}"`);
    await page.evaluate(() => advanceSimulation(35));
    tip = await tipAt(late.tile, late.carFloor);
    check(/stuck .* for 3\d minutes, .*No guard can get there: /.test(tip), `after 35 minutes its tooltip reads "${tip}"`);
    if (process.env.STUCK_SHOT) await page.screenshot({ path: process.env.STUCK_SHOT.replace(".png", "-late.png") });
    const lost = await page.evaluate(() => {
      const { startedAt } = Incidents.current;
      while (Incidents.current) advanceSimulation(0.25);
      const took = Clock.totalMinutes - startedAt;
      Security.canRespond = window.__canRespond;
      return { took, banner: document.getElementById("banner").textContent };
    });
    check(Math.abs(lost.took - 120) < 1 && /no guard could get there: .*\. It got going by itself\. .* free, and a lot more stressed\.$/.test(lost.banner), `it took ${lost.took} minutes, and ended with "${lost.banner}"`);
    await page.mouse.move(5, 5);
    await page.evaluate((s) => UI.setSpeed(s), speed);
  });

  await step("decorations, a staff lift and rent levels", async () => {
    await page.evaluate(() => (World.money += 200000));
    // A bench in the gap beside the café on 4F, and a planter strip dragged
    // after it; a fountain won't go in a basement.
    let before = await page.evaluate(() => World.money);
    await pickTool("bench");
    await clickAt(16, 3);
    await pickTool("planterStrip");
    await dragAcross([20, 3], [25, 3]);
    await pickTool("fountain");
    await clickAt(12, -1);
    await page.keyboard.press("Escape");
    const decor = await page.evaluate(() => World.rooms.filter((r) => ROOM_TYPES[r.type].decoration).map((r) => `${r.type}@${r.floor}:${r.tileStart}:${roomWidth(r)}`).sort());
    check(JSON.stringify(decor) === JSON.stringify(["bench@3:16:4", "planterStrip@3:20:6"]), `decorations built: ${decor}`);
    check(before - (await page.evaluate(() => World.money)) === 20000 + 6 * 5000, "a bench and 6 tiles of planter strip didn't cost $50,000");

    // Each says what it does, and whether it's doing it there.
    const hover = async (tile, floor) => {
      await page.mouse.move(5, 5);
      const at = await spot(tile, floor);
      await page.mouse.move(at.x, at.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    const farBench = await hover(17, 3);
    check(/^Bench · 4 seats.*No elevator near enough/.test(farBench), `the far bench's tooltip reads "${farBench}"`);
    const strip = await hover(22, 3);
    check(/^Planter Strip · 6 people resting in peace next door rest 50% faster/.test(strip), `the planter strip's tooltip reads "${strip}"`);

    // Aiming a bench beside the elevator (on a bit of floor built for it,
    // left of the shaft) says it's near enough; built, it says what it does.
    const cameraX = await page.evaluate(() => {
      const x = Camera.x;
      World.buildFloorRun(3, -4, -1);
      Camera.x -= 8 * Grid.TILE_SIZE;
      return x;
    });
    await settle();
    await pickTool("bench");
    const aim = await hover(-4, 3);
    check(/Near enough to seat an elevator line/.test(aim), `aiming a bench beside the elevator reads "${aim}"`);
    await clickAt(-4, 3);
    await page.keyboard.press("Escape");
    const seated = await hover(-3, 3);
    check(/^Bench · 4 seats for an elevator line: waits feel 10% shorter sitting down · \d of 4 taken$/.test(seated), `the bench's tooltip reads "${seated}"`);
    await pickTool("demolish");
    await clickAt(-3, 3);
    await page.keyboard.press("Escape");
    await page.evaluate((x) => (Camera.x = x), cameraX);
    await settle();
    await page.mouse.move(5, 5);

    // A staff lift beside the Twin, 4F–5F, through to the Security office's
    // floor: $10,000 + $500 a floor. Hovering it says it's staff only.
    before = await page.evaluate(() => World.money);
    await pickTool("staffLift");
    await dragAcross([38, 3], [38, 4]);
    await page.keyboard.press("Escape");
    check(await page.evaluate(() => World.transit.some((t) => t.kind === "staffLift" && t.tileStart === 38 && t.floorBottom === 3 && t.floorTop === 4)), "no staff lift was built");
    check(before - (await page.evaluate(() => World.money)) === 11000, "a 2-floor staff lift didn't cost $11,000");
    let p = await spot(38, 4);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const lift = await page.textContent("#tooltip");
    check(/^Staff Lift 4F–5F · car at (4F|5F)( going (up|down))?, \d of 4 aboard/.test(lift) && /Staff only: /.test(lift), `the staff lift's tooltip reads "${lift}"`);
    check(!/NaN|undefined|No staff use this lift/.test(lift), `bad staff lift tooltip: "${lift}"`);

    // With nothing in hand, clicking the sewing studio opens its rent
    // panel. Low rent for it, then for its whole floor; it says so on hover.
    await page.mouse.move(5, 5);
    await clickAt(6, 1);
    check(await page.isVisible("#roompanel"), "clicking a studio with no tool didn't open its rent panel");
    check(/^Sewing Studio on 2F$/.test(await page.textContent("#roompanel-title")), "the rent panel isn't the sewing studio's");
    await page.click('#roompanel button[data-level="low"]');
    await page.click("#roompanel-floor");
    const levels = await page.evaluate(() => World.rooms.filter((r) => r.floor === 1).map((r) => `${r.type}:${rentLevel(r)}`).sort());
    check(JSON.stringify(levels) === JSON.stringify(["pottery:low", "sewing:low", "woodwork:low"]), `2F's rent levels: ${levels}`);
    await page.keyboard.press("Escape");
    check(!(await page.isVisible("#roompanel")), "Esc didn't close the rent panel");
    p = await spot(6, 1);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const tip = await page.textContent("#tooltip");
    check(/Low rent \(80%\): moves out at stress 75/.test(tip), `the sewing studio's tooltip reads "${tip}"`);
    await page.mouse.move(5, 5);

    // Knocking the bench and the staff lift down refunds half of each.
    before = await page.evaluate(() => World.money);
    await pickTool("demolish");
    await clickAt(17, 3);
    await clickAt(38, 4);
    await page.keyboard.press("Escape");
    check((await page.evaluate(() => World.money)) - before === 10000 + 5500, "demolishing the bench and staff lift didn't refund half");
    check(!(await page.evaluate(() => World.transit.some((t) => t.kind === "staffLift"))), "the staff lift wasn't demolished");
  });

  await step("ribbons for a matching display and a balanced floor", async () => {
    const tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    tab.on("pageerror", (e) => fail(`page error on the ribbon tab: ${e.message}`));
    tab.on("console", (m) => { if (m.type() === "error") fail(`console.error on the ribbon tab: ${m.text()}`); });
    await tab.goto(url);
    await tab.waitForSelector("#toolbar");
    const at = (tile, floor) =>
      tab.evaluate(([t, f]) => ({ x: Camera.worldToScreenX(Grid.tileToX(t) + 12), y: Camera.worldToScreenY(Grid.floorToY(f) - 16) }), [tile, floor]);
    const click = async (tile, floor) => {
      const p = await at(tile, floor);
      await tab.mouse.click(p.x, p.y);
    };
    // 20 tiles of 2F, -10 to 9, so its middle is between -1 and 0.
    await tab.click('button[data-tool="floor"]');
    const drag = async (a, b, floor) => {
      const from = await at(a, floor);
      const to = await at(b, floor);
      await tab.mouse.move(from.x, from.y);
      await tab.mouse.down();
      await tab.mouse.move(to.x, to.y, { steps: 5 });
      await tab.mouse.up();
    };
    await drag(-10, 9, 1);
    await drag(-10, 9, 2);
    await tab.click("#decor-btn");
    check(/For a ribbon,.*For gold, mirror the whole floor/.test(await tab.textContent("#decorbar")), "the Decor row doesn't say how to earn a ribbon");
    await tab.click('button[data-tool="planter"]');
    await click(-8, 1);
    // Where the number's ribbon goes: is there any of its pink there?
    const colour = (floor, rgb) =>
      tab.evaluate(([floor, rgb]) => {
        const y = Camera.worldToScreenY(Grid.floorToY(floor) - Grid.FLOOR_HEIGHT / 2);
        const data = canvas.getContext("2d").getImageData(20, y - 8, 30, 16).data;
        for (let i = 0; i < data.length; i += 4) if (data[i] === rgb[0] && data[i + 1] === rgb[1] && data[i + 2] === rgb[2]) return true;
        return false;
      }, [floor, rgb]);
    const pink = () => colour(1, [232, 97, 140]);
    const gold = (floor) => colour(floor, [255, 213, 74]);
    await tab.waitForFunction(() => World.rooms.length === 1);
    check(!(await pink()) && !(await tab.isVisible("#banner")), "one planter earned a ribbon");
    await click(6, 1); // its mirror image: tiles 6-7 against -8 and -7
    await tab.waitForSelector("#banner.shown", { timeout: 2000 });
    const banner = await tab.textContent("#banner");
    check(/^2F is beautifully balanced!.*gold ribbon/.test(banner), `the banner reads "${banner}"`);
    check((await gold(1)) && !(await pink()), "no gold ribbon beside 2F");
    await tab.keyboard.press("Escape");
    const label = await tab.evaluate(() => ({ x: 28, y: Camera.worldToScreenY(Grid.floorToY(1) - 16) }));
    await tab.mouse.move(label.x, label.y);
    await tab.waitForSelector("#tooltip.shown", { timeout: 2000 });
    const tip = await tab.textContent("#tooltip");
    check(/^Gold ribbon: 2F is beautifully balanced/.test(tip), `the gold ribbon's tooltip reads "${tip}"`);

    // On 3F, off to one side: a strip, a fountain and a strip.
    await tab.click("#banner");
    const pick = async (tool) => {
      await tab.click("#decor-btn");
      await tab.click(`button[data-tool="${tool}"]`);
    };
    await pick("planterStrip");
    await drag(-10, -7, 2);
    await pick("fountain");
    await click(-6, 2);
    await pick("planterStrip");
    await drag(2, 5, 2);
    await tab.waitForSelector("#banner.shown", { timeout: 2000 });
    const second = await tab.textContent("#banner");
    check(/^3F has a matching display/.test(second), `the banner reads "${second}"`);
    check((await colour(2, [232, 97, 140])) && !(await gold(2)), "no ordinary ribbon beside 3F");
    await tab.keyboard.press("Escape");
    const third = await tab.evaluate(() => ({ x: 28, y: Camera.worldToScreenY(Grid.floorToY(2) - 16) }));
    await tab.mouse.move(third.x, third.y);
    await tab.waitForFunction(() => /^Ribbon: 3F has a matching display.*For gold/.test(document.getElementById("tooltip").textContent), null, { timeout: 2000 });
    // Building under the label still works.
    await tab.click('button[data-tool="floor"]');
    await tab.evaluate(() => (Camera.x = 12 * Grid.TILE_SIZE - 28)); // tile 12, unbuilt, under the label
    check(!(await tab.evaluate(() => World.isFloorBuilt(1, 12))), "tile 12 was built already");
    await tab.mouse.click(label.x, label.y);
    check(await tab.evaluate(() => World.isFloorBuilt(1, 12)), "a click on the ribbon didn't build");
    await tab.close();
  });

  await step("a sky lobby on 15F and an express elevator, from 4★", async () => {
    const button = '#toolbar button[data-tool="skyLobby"]';
    const locked = () => page.evaluate((b) => document.querySelector(b).classList.contains("locked"), button);
    check(await locked(), "the Sky Lobby isn't locked before 4★");
    check(await page.evaluate(() => document.querySelector('#toolbar button[data-tool="expressElevator"]').classList.contains("locked")), "the Express Elevator isn't locked before 4★");
    // Reaching 4★ would take too long here, so the star is handed over, with
    // 15F and 16F to build on.
    const before = await page.evaluate(() => {
      const kept = { stars: Ratings.stars, money: World.money, y: Camera.y };
      Ratings.stars = 4;
      World.money += 100000;
      for (const floor of [14, 15]) World.buildFloorRun(floor, 0, 39);
      Camera.y -= 12 * Grid.FLOOR_HEIGHT;
      return kept;
    });
    await settle();
    check(!(await locked()), "the Sky Lobby is still locked at 4★");
    await pickTool("skyLobby");
    // Aiming at 16F says where it goes.
    const p = await spot(5, 15);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const tip = await page.textContent("#tooltip");
    check(tip === "Sky lobbies go on every 15th floor (15F, 30F, 45F…)", `aiming a Sky Lobby at 16F says "${tip}"`);
    await dragAcross([5, 15], [9, 15]);
    await dragAcross([0, 14], [9, 14]);
    await dragAcross([19, 14], [10, 14]);
    const built = () => page.evaluate(() => World.rooms.filter((r) => r.type === "skyLobby").map((r) => `${r.floor}:${r.tileStart}+${roomWidth(r)}`).sort().join(" "));
    check((await built()) === "14:0+20", `the sky lobby dragged out on 15F is ${await built()}`);
    await pickTool("demolish");
    await clickAt(10, 14);
    check((await built()) === "14:0+10 14:11+9", `demolishing a tile left sky lobbies ${await built()}`);
    await page.keyboard.press("Escape");

    // With nothing in hand, a sky lobby says no express stops there yet.
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const at = await spot(tile, floor);
      await page.mouse.move(at.x, at.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    let hall = await tipAt(5, 14);
    check(/^Sky Lobby on 15F · a place to change elevators.*No express elevator stops here/.test(hall), `a sky lobby with no express says "${hall}"`);

    // An express dragged up from 15F: it says where it would stop, costs
    // $40,000 + $2,000 a floor, and warns that one stop isn't enough.
    await pickTool("expressElevator");
    const money = await page.evaluate(() => World.money);
    const aim = await tipAt(1, 14);
    check(aim === "Express Elevator 15F–16F: $44,000 · Stops only at 15F", `aiming an express says "${aim}"`);
    await dragAcross([1, 14], [1, 15]);
    await page.keyboard.press("Escape");
    check(money - (await page.evaluate(() => World.money)) === 44000, "a 2-floor express elevator didn't cost $44,000");
    const express = await tipAt(1, 15);
    check(/^Express Elevator 15F–16F · car at 15F, 0 of 16 aboardStops only at 15F.*Nobody can use it with fewer than two stops/.test(express), `the express's tooltip reads "${express}"`);
    hall = await tipAt(8, 14);
    check(hall === "Sky Lobby on 15F · 1 express elevator stops here", `a sky lobby with an express says "${hall}"`);

    // Put the tower back as it was for the steps after.
    await page.evaluate((kept) => {
      for (const floor of [14, 15]) {
        for (let tile = 0; tile < 40; tile++) while (World.demolishAt(floor, tile).ok);
      }
      Object.assign(Ratings, { stars: kept.stars });
      World.money = kept.money;
      Camera.y = kept.y;
    }, before);
    await page.mouse.move(5, 5);
    await settle();
  });

  await step("a Makers' Common Room at 3★ and a Residents' Lounge at 4★", async () => {
    // They go on a 6F of their own, built for this step and taken down after
    // it. That's in reach of the studios and the condo on 3F, but not 2F's.
    const before = await page.evaluate(() => {
      const kept = { stars: Ratings.stars, money: World.money, y: Camera.y, speed: Clock.speed };
      World.money += 400000;
      World.buildFloorRun(5, 0, 39);
      Camera.y -= 3 * Grid.FLOOR_HEIGHT;
      return kept;
    });
    const expected = await page.evaluate(() => {
      const near = World.rooms.filter((r) => r.floor >= 2 && r.floor <= 8);
      return { condos: near.filter((r) => r.type === "condo").length, studios: near.filter((r) => ROOM_TYPES[r.type].role === "maker").length };
    });
    check(expected.condos === 1 && expected.studios === 1, `6F has ${expected.condos} condos and ${expected.studios} studios in reach, not one of each`);
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const at = await spot(tile, floor);
      await page.mouse.move(at.x, at.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    // The colour of a spot on the canvas that has nothing but sky behind it.
    const sky = (floor) => page.evaluate((floor) => {
      draw();
      const y = Camera.worldToScreenY(Grid.floorToY(floor)) - Grid.FLOOR_HEIGHT / 2;
      return [...ctx.getImageData(canvas.width - 30, y, 1, 1).data].join();
    }, floor);
    const builtOn6F = () => page.evaluate(() => World.rooms.filter((r) => r.floor === 5).map((r) => `${r.type}:${r.tileStart}`).sort().join(" "));
    const locked = (tool) => page.evaluate((t) => document.querySelector(`#toolbar button[data-tool="${t}"]`).classList.contains("locked"), tool);

    // The common room is open at 3★. Aiming it says who it would reach, and
    // shades those floors; on the ground floor it's refused.
    await page.evaluate(() => UI.setSpeed(0)); // so the sky doesn't change colour
    check(!(await locked("commonRoom")) && (await locked("lounge")), "at 3★ the Common Room should be open and the Lounge locked");
    await page.mouse.move(5, 5);
    await settle();
    const plain = await sky(5);
    await pickTool("commonRoom");
    let tip = await tipAt(12, 0); // over the lobby, which has no tooltip of its own
    check(/^The ground floor is for the lobby.*build Makers' Common Rooms on 2F or higher$/.test(tip), `aiming a common room at 1F says "${tip}"`);
    tip = await tipAt(2, 5);
    check(/^Makers' Common Room: \$40,000 · reaches 3F–6F: 1 studio/.test(tip), `aiming a common room at 6F says "${tip}"`);
    check((await sky(5)) !== plain, "aiming a common room doesn't shade the floors it would reach");
    let money = await page.evaluate(() => World.money);
    await clickAt(2, 5);
    check(money - (await page.evaluate(() => World.money)) === 40000, "a common room didn't cost $40,000");

    // The lounge says how to unlock it, and then goes up beside it.
    await pickTool("lounge");
    tip = await tipAt(18, 5);
    check(tip === "Residents' Lounges unlock at 4★: grow the tower to 600 people, 15 floors high", `aiming a lounge at 3★ says "${tip}"`);
    await clickAt(18, 5);
    check((await builtOn6F()) === "commonRoom:2", `6F has ${await builtOn6F()} after a locked lounge was clicked`);
    await page.evaluate(() => (Ratings.stars = 4));
    await settle();
    check(!(await locked("lounge")), "the Lounge is still locked at 4★");
    money = await page.evaluate(() => World.money);
    await clickAt(18, 5);
    await page.keyboard.press("Escape");
    check(money - (await page.evaluate(() => World.money)) === 250000, "a lounge didn't cost $250,000");
    check((await builtOn6F()) === "commonRoom:2 lounge:18", `6F has ${await builtOn6F()}`);

    // What each says, and what the rooms they reach (and don't) say.
    tip = await tipAt(20, 5);
    check(/^Residents' Lounge · reaches 3F–6F: 1 condo.* rest 1\.5× as fast · \$5,000 a day to run/.test(tip), `the lounge's tooltip reads "${tip}"`);
    check((await sky(5)) !== plain, "hovering a lounge doesn't shade the floors it reaches");
    tip = await tipAt(4, 5);
    check(/^Makers' Common Room · reaches 3F–6F: 1 studio.* rest 2× as fast · \$500 a day to run/.test(tip), `the common room's tooltip reads "${tip}"`);
    tip = await tipAt(12, 2);
    check(/Residents' Lounge in reach: rests 1\.5× as fast/.test(tip), `the condo's tooltip reads "${tip}"`);
    tip = await tipAt(5, 2);
    check(/Makers' Common Room in reach: rests 2× as fast/.test(tip), `the jewellery studio's tooltip reads "${tip}"`);
    tip = await tipAt(6, 1);
    check(/no Makers' Common Room within 3 floors/.test(tip), `the sewing studio on 2F says "${tip}"`);

    // Put the tower back as it was for the steps after.
    await page.evaluate((kept) => {
      for (let tile = 0; tile < 40; tile++) while (World.demolishAt(5, tile).ok);
      Ratings.stars = kept.stars;
      World.money = kept.money;
      Camera.y = kept.y;
      UI.setSpeed(kept.speed);
    }, before);
    await page.mouse.move(5, 5);
    await settle();
  });

  await step("a Rooftop Garden on the top floor at 4★", async () => {
    // On a 6F of its own again, which is the top floor, with the condo on 3F
    // in reach. Taken down after.
    const before = await page.evaluate(() => {
      const kept = { stars: Ratings.stars, money: World.money, y: Camera.y, speed: Clock.speed };
      UI.setSpeed(0);
      Ratings.stars = 4;
      World.money += 500000;
      World.buildFloorRun(5, 0, 39);
      Camera.y -= 3 * Grid.FLOOR_HEIGHT;
      return kept;
    });
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const at = await spot(tile, floor);
      await page.mouse.move(at.x, at.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    await settle();
    await pickTool("roofGarden");
    let tip = await tipAt(2, 2);
    check(tip === "The Rooftop Garden needs open sky: build it on the top floor, 6F", `aiming a garden at 3F says "${tip}"`);
    tip = await tipAt(2, 5);
    check(/^Rooftop Garden: \$300,000 · reaches 1F–5F: \d+ residents? and \d+ guests? live there$/.test(tip), `aiming a garden at 6F says "${tip}"`);
    const money = await page.evaluate(() => World.money);
    await clickAt(2, 5);
    await page.keyboard.press("Escape");
    check(money - (await page.evaluate(() => World.money)) === 300000, "a garden didn't cost $300,000");
    tip = await tipAt(6, 5);
    check(/^Rooftop Garden · reaches 1F–5F: .* at 8pm each day.* lose 4 stress · open sky · \$4,000 a day/.test(tip), `the garden's tooltip reads "${tip}"`);
    // Floor above covers it; Demolish says it gives everything back.
    await page.evaluate(() => World.buildFloorRun(6, 0, 3));
    tip = await tipAt(6, 5);
    check(/no open sky, so it isn't working/.test(tip), `a covered garden's tooltip reads "${tip}"`);
    check(/lost its open sky/.test(await page.textContent("#banner")), "no notice that the garden was covered");
    await pickTool("demolish");
    tip = await tipAt(6, 5);
    check(/^Demolish the Rooftop Garden: all \$300,000 back/.test(tip), `demolishing a covered garden says "${tip}"`);
    const held = await page.evaluate(() => World.money);
    await clickAt(6, 5);
    await page.keyboard.press("Escape");
    check((await page.evaluate(() => World.money)) - held === 300000, "a covered garden didn't give $300,000 back");

    await page.evaluate((kept) => {
      for (const floor of [6, 5]) for (let tile = 0; tile < 40; tile++) while (World.demolishAt(floor, tile).ok);
      Ratings.stars = kept.stars;
      World.money = kept.money;
      Camera.y = kept.y;
      UI.setSpeed(kept.speed);
    }, before);
    await page.mouse.move(5, 5);
    await settle();
  });

  // Three steps with the same arcade, on a stretch of 3F and 6F of its own, past the
  // rest of the tower. It's taken down after the last.
  let arcadeBefore = null;
  await step("an Arcade on 2F or 3F at 4★, refused higher up", async () => {
    const before = await page.evaluate(() => {
      const kept = { stars: Ratings.stars, money: World.money, y: Camera.y, speed: Clock.speed, right: Math.max(...World.floors.get(2)) + 1 };
      UI.setSpeed(0);
      Ratings.stars = 3;
      World.money += 1000000;
      World.buildFloorRun(2, kept.right, kept.right + 17);
      World.buildFloorRun(5, kept.right, kept.right + 17);
      Camera.y -= 3 * Grid.FLOOR_HEIGHT;
      return kept;
    });
    arcadeBefore = before;
    const at = before.right + 1;
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    await settle();
    check(await page.evaluate(() => document.querySelector('[data-tool="arcade"]').classList.contains("locked")), "the Arcade isn't locked at 3★");
    await page.evaluate(() => (Ratings.stars = 4));
    await settle();
    check(!(await page.evaluate(() => document.querySelector('[data-tool="arcade"]').classList.contains("locked"))), "the Arcade is still locked at 4★");
    await pickTool("arcade");
    const arcades = () => page.evaluate(() => World.rooms.filter((r) => r.type === "arcade").length);
    let tip = await tipAt(at, 5);
    check(tip === "Arcades go in a basement or on the first 2 floors above a lobby: here, that's 2F and 3F", `aiming an arcade at 6F says "${tip}"`);
    await clickAt(at, 5);
    check((await arcades()) === 0, "an arcade was built on 6F");
    check(/2F and 3F/.test(await page.textContent("#hint")), "clicking on 6F didn't say where an arcade goes");
    tip = await tipAt(at, 2);
    check(/^Arcade: \$400,000 · \d+ makers? would pass it on their way out · \d+ residents? and \d+ guests? could come/.test(tip), `aiming an arcade at 3F says "${tip}"`);
    const money = await page.evaluate(() => World.money);
    await clickAt(at, 2);
    await page.keyboard.press("Escape");
    check((await arcades()) === 1 && money - (await page.evaluate(() => World.money)) === 400000, "an arcade wasn't built on 3F for $400,000");
    // Open, with visitors in it and their money in the top bar; then shut.
    await page.evaluate(() => {
      const arcade = World.rooms.find((r) => r.type === "arcade");
      while (Clock.hour < 11 || Clock.hour >= 22) advanceSimulation(1);
      for (let i = 0; i < 600 && !(arcade.till > 0 && Arcades.isOpen()); i++) advanceSimulation(1);
    });
    tip = await tipAt(at + 4, 2);
    check(/^Arcade · open until 11pm · \d+ of 30 machines in use.* · played today: .* and \d+ visitors? · visitors paid \$\d+ today.*, towards \$8,000 a day to run · .*noise 3 while it's open/.test(tip) && !/NaN|undefined/.test(tip), `the arcade's tooltip reads "${tip}"`);
    check(/arcade today \+\$\d/.test(await page.textContent("#ledger")), `the top bar reads "${await page.textContent("#ledger")}"`);
    await page.evaluate(() => {
      while (Clock.hour < 23.2) advanceSimulation(1);
    });
    tip = await tipAt(at + 4, 2);
    check(/^Arcade · closed \(open 11am–11pm\)/.test(tip), `the shut arcade's tooltip reads "${tip}"`);
  });

  await step("Scrap Basket, in the Arcade", () => playQuilt(arcadeBefore.right + 5, 2));

  await step("Below B10, in the Arcade", async () => {
    await playDungeon(arcadeBefore.right + 5, 2);
    await goBankruptPlaying(arcadeBefore.right + 5, 2);
    await page.evaluate((kept) => {
      for (const floor of [5, 2]) for (let tile = kept.right; tile <= kept.right + 17; tile++) while (World.demolishAt(floor, tile).ok);
      Ratings.stars = kept.stars;
      World.money = kept.money;
      Camera.y = kept.y;
      UI.setSpeed(kept.speed);
    }, arcadeBefore);
    await page.mouse.move(5, 5);
    await settle();
  });

  // On a stretch of 3F and 4F of its own, past the rest of the tower, and taken
  // down again after.
  await step("a Movie Theatre across 3F and 4F at 4★: one room from either floor, and an evening of two showings", async () => {
    const before = await page.evaluate(() => {
      const kept = { stars: Ratings.stars, money: World.money, x: Camera.x, y: Camera.y, speed: Clock.speed, right: Math.max(...World.floors.get(2), ...(World.floors.get(3) || [0])) + 1 };
      UI.setSpeed(0);
      Ratings.stars = 3;
      World.money = 3000000;
      World.buildFloorRun(2, kept.right, kept.right + 25);
      World.buildFloorRun(3, kept.right, kept.right + 20); // not quite all of it
      World.buildFloorRun(5, kept.right, kept.right + 25);
      Camera.x = Grid.tileToX(kept.right) - 200;
      Camera.y -= 3 * Grid.FLOOR_HEIGHT;
      return kept;
    });
    const at = before.right + 1;
    const tipAt = async (tile, floor) => {
      await page.mouse.move(5, 5);
      await settle();
      const p = await spot(tile, floor);
      await page.mouse.move(p.x, p.y);
      await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      return page.textContent("#tooltip");
    };
    const theatres = () => page.evaluate(() => World.rooms.filter((r) => r.type === "movieTheatre").map((r) => [r.floor, r.tileStart]));
    // A point on screen, in the canvas's own colours. (The preview is drawn over
    // everything, so its tint shows on both floors or not at all.)
    const colorAt = async (tile, floor) => {
      const p = await spot(tile, floor);
      return page.evaluate(({ x, y }) => [...ctx.getImageData(Math.round(x), Math.round(y) + 10, 1, 1).data].slice(0, 3), p);
    };
    const locked = () => page.evaluate(() => document.querySelector('[data-tool="movieTheatre"]').classList.contains("locked"));
    await settle();
    check(await locked(), "the Movie Theatre isn't locked at 3★");
    await page.evaluate(() => (Ratings.stars = 4));
    await settle();
    check(!(await locked()), "the Movie Theatre is still locked at 4★");
    const plain = [await colorAt(at + 2, 2), await colorAt(at + 2, 3), await colorAt(at + 2, 5)];

    await pickTool("movieTheatre");
    let tip = await tipAt(at, 5);
    check(tip === "Movie Theatres go in a basement or with their lower floor on the first 2 floors above a lobby: here, that's 2F and 3F", `aiming one at 6F says "${tip}"`);
    tip = await tipAt(at, 2);
    check(tip === "Its upper floor, 4F, needs floor built under all 24 tiles: drag Floor along 4F first", `aiming one with 4F unfinished says "${tip}"`);
    for (const [i, floor] of [2, 3].entries()) {
      const [r, g] = await colorAt(at + 2, floor);
      check(r - plain[i][0] > g - plain[i][1], `a refused one isn't shown in red on ${floor + 1}F`);
    }
    await clickAt(at, 2);
    check((await theatres()).length === 0 && /Its upper floor, 4F/.test(await page.textContent("#hint")), "clicking there built one, or didn't say why not");

    await page.evaluate((right) => World.buildFloorRun(3, right, right + 25), before.right);
    tip = await tipAt(at, 2);
    check(/^Movie Theatre: \$1,500,000 · 3F and 4F, with the way in on 3F · \$25,000 a day to run, less ticket sales · near enough to come: \d+ makers? on the way home, \d+ residents? and \d+ guests?/.test(tip) && !/closed|NaN|undefined/.test(tip), `aiming one says "${tip}"`);
    for (const [i, floor] of [2, 3].entries()) {
      const [r, g] = await colorAt(at + 2, floor);
      check(g - plain[i][1] > r - plain[i][0], `one that can go there isn't shown in green on ${floor + 1}F`);
    }
    const money = await page.evaluate(() => World.money);
    await clickAt(at, 2);
    await page.keyboard.press("Escape");
    check(JSON.stringify(await theatres()) === JSON.stringify([[2, at]]), `built: ${JSON.stringify(await theatres())}`);
    check(money - (await page.evaluate(() => World.money)) === 1500000, "it didn't cost $1,500,000");

    // The same room, hovered from either floor, at either end.
    for (const [tile, floor] of [[at, 2], [at + 23, 2], [at, 3], [at + 23, 3]]) {
      tip = await tipAt(tile, floor);
      check(/^Movie Theatre on 3F and 4F · this week's film: “.+” · .*(showing|showings) .* · came today: .* · the way in is on 3F · soundproofed, so no noise/.test(tip) && !/closed|NaN|undefined/.test(tip), `hovering it on ${floor + 1}F says "${tip}"`);
    }
    await clickAt(at + 12, 3); // nothing opens
    check(!(await page.evaluate(() => ArcadeWindow.game)) && (await theatres()).length === 1, "clicking it did something");
    // Drawn on both floors, in place of what was there.
    for (const [i, floor] of [2, 3].entries()) {
      check(String(await colorAt(at + 2, floor)) !== String(plain[i]), `nothing is drawn on ${floor + 1}F`);
    }

    // An evening in it. Dark in the afternoon; the foyer lights up as the doors
    // open; people gather, sit down and watch; and they all leave at the end.
    const until = (hour) => page.evaluate((h) => {
      while (Math.abs(Clock.hour - h) > 0.01) advanceSimulation(0.25);
    }, hour);
    const look = async () => {
      await settle();
      return page.evaluate((tile) => {
        const theatre = World.rooms.find((r) => r.type === "movieTheatre");
        const box = roomScreenBox(theatre);
        const inside = MovieTheatres.inside(theatre);
        // How bright a patch of the picture is: a wall of the foyer, and the screen.
        const bright = (left, top, width, height) => {
          const { data } = ctx.getImageData(Math.round(left), Math.round(top), width, height);
          return data.reduce((sum, v, i) => sum + (i % 4 === 3 ? 0 : v), 0) / (width * height * 3);
        };
        const middle = box.left + box.width / 2;
        return {
          foyer: bright(box.left + 88, box.top + 3, 12, 12), screen: [...ctx.getImageData(Math.round(middle) - 60, Math.round(box.top) + 24, 120, 12).data].join(),
          inside: inside.length, seated: inside.filter((p) => MovieTheatres.isSeated(p)).length, late: MovieTheatres.showings()[1],
          inFoyer: inside.every((p) => p.floor === theatre.floor), loose: People.list.filter((p) => p.state === "watching" || (p.role === "shopper" && p.room === theatre)).length,
        };
      }, at);
    };
    await until(15);
    const dark = await look();
    check(dark.inside === 0 && dark.foyer < 90, `at 3pm there are ${dark.inside} people in it, and the foyer's brightness is ${dark.foyer}`);
    await until(17.9);
    const gathering = await look();
    check(gathering.foyer > dark.foyer * 1.3, `the foyer didn't light up as the doors opened: ${dark.foyer} to ${gathering.foyer}`);
    check(gathering.inside >= 10 && gathering.seated === 0 && gathering.inFoyer, `at 5:54pm, ${gathering.inside} waiting and ${gathering.seated} seated`);
    check(gathering.screen !== dark.screen, "the film's name isn't up on the screen");
    tip = await tipAt(at + 4, 2);
    check(/doors open for the 6:15pm showing: \d+ of 100 seats taken/.test(tip), `gathering, it says "${tip}"`);
    check(/films today \+\$\d/.test(await page.textContent("#ledger")), `the top bar reads "${await page.textContent("#ledger")}"`);
    await until(18.08);
    const sitting = await look();
    check(sitting.seated > 0 && sitting.seated < sitting.inside, `at 6:05pm, ${sitting.seated} of ${sitting.inside} are seated`);
    await until(19);
    const film = await look();
    check(film.seated === film.inside && film.inside >= 10 && film.foyer < gathering.foyer, `during the film, ${film.seated} of ${film.inside} are seated, and the foyer's brightness is ${film.foyer}`);
    await page.waitForTimeout(250);
    check((await look()).screen !== film.screen, "the film isn't moving");
    tip = await tipAt(at + 20, 3);
    check(/showing now, until 8pm: \d+ of 100 seats taken · next showing at 8:45pm/.test(tip), `during the film it says "${tip}"`);
    await until(19.9);
    const both = await look();
    check(both.seated > 0 && both.inside > both.seated, "nobody is gathering for the late showing during the early one");
    await until(20.02);
    check((await look()).seated === 0, "someone stayed in their seat after the film");
    await until(22.85);
    const after = await look();
    check(after.inside === 0 && after.foyer < 90, "it isn't dark and empty after the last showing");
    await until(23.5);
    check((await look()).loose === 0, "someone is left at the theatre at 11:30pm");

    // Every film has a poster and something on the screen, and the title fits.
    const films = await page.evaluate(() => {
      const { film } = MovieTheatres;
      const seen = new Set();
      const wrong = FILMS.filter((f) => {
        MovieTheatres.film = () => f;
        ctx.fillStyle = "#123456";
        ctx.fillRect(0, 0, 300, 120);
        const keep = ctx.globalAlpha;
        drawPoster(f.key, 20, 5, 17, 20);
        drawFilm(f.key, 60, 5, 1);
        const one = [...ctx.getImageData(60, 5, 168, 25).data].join();
        drawFilm(f.key, 60, 5, 2.5);
        const two = [...ctx.getImageData(60, 5, 168, 25).data].join();
        drawTitleCard(f, 60, 5);
        seen.add([...ctx.getImageData(12, 6, 16, 18).data].join());
        return one === two || ctx.globalAlpha !== keep || ctx.measureText(f.title).width > 168;
      });
      MovieTheatres.film = film;
      return { wrong: wrong.map((f) => f.title), posters: seen.size, films: FILMS.length, art: Object.keys(FILM_ART).length };
    });
    check(!films.wrong.length && films.posters === films.films && films.art === films.films, `the films' pictures are wrong: ${JSON.stringify(films)}`);

    await pickTool("sewing");
    await clickAt(at + 8, 3);
    check((await page.textContent("#hint")) === "The Movie Theatre takes up 3F and 4F here, and nothing can go through it: build to one side of it", `building on its upper floor says "${await page.textContent("#hint")}"`);

    await pickTool("demolish");
    tip = await tipAt(at + 20, 3);
    check(/^Demolish the whole Movie Theatre, both floors: \$750,000 back/.test(tip), `aiming to demolish it says "${tip}"`);
    const rich = await page.evaluate(() => World.money);
    await clickAt(at + 20, 3);
    check((await theatres()).length === 0 && (await page.evaluate(() => World.money)) - rich === 750000, "demolishing its upper floor didn't take it all down for $750,000");
    check(await page.evaluate((tile) => World.isFloorBuilt(2, tile) && World.isFloorBuilt(3, tile), at + 20), "its floors went with it");
    await page.keyboard.press("Escape");
    await page.evaluate((kept) => {
      for (const floor of [5, 3, 2]) for (let tile = kept.right; tile <= kept.right + 25; tile++) while (World.demolishAt(floor, tile).ok);
      Ratings.stars = kept.stars;
      World.money = kept.money;
      Camera.x = kept.x;
      Camera.y = kept.y;
      UI.setSpeed(kept.speed);
    }, before);
    await page.mouse.move(5, 5);
    await settle();
  });

  await step("hover every room with people in it, and the elevator shaft", async () => {
    const rooms = await page.evaluate(() =>
      World.rooms.filter((r) => ROOM_TYPES[r.type].tenants > 0).map((r) => ({ type: r.type, floor: r.floor, tile: r.tileStart })),
    );
    for (const room of rooms) {
      const p = await spot(room.tile + 1, room.floor);
      await page.mouse.move(p.x, p.y);
      try {
        await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
      } catch {
        fail(`no tooltip when hovering the ${room.type} room`);
        continue;
      }
      const text = await page.textContent("#tooltip");
      check(text.trim().length > 0 && !/NaN|undefined/.test(text), `bad tooltip for ${room.type}: "${text}"`);
    }
    // The shaft runs B1–5F at tile 0, drawn over the lobby.
    const p = await spot(1, 2);
    await page.mouse.move(p.x, p.y);
    await page.waitForFunction(() => document.getElementById("tooltip").classList.contains("shown"), null, { timeout: 2000 });
    const shaft = await page.textContent("#tooltip");
    check(/^Elevator B1–5F · car at (B1|\dF)( going (up|down))?, \d of 8 aboard/.test(shaft), `the shaft's tooltip reads "${shaft}"`);
    check(/(Waiting now: \d+|Nobody waiting now)/.test(shaft) && /Last hour: /.test(shaft), `the shaft's tooltip has no queue or last hour: "${shaft}"`);
    check(!/NaN|undefined/.test(shaft), `bad shaft tooltip: "${shaft}"`);
    await page.mouse.move(5, 5);

    // A shop that visitors have stayed away from says so.
    const shop = await page.evaluate(() => {
      const room = World.rooms.find((r) => r.type === "shop" && r.status === "occupied");
      if (!room) return null;
      Shops.recordStayedAway(room);
      return { floor: room.floor, tile: room.tileStart };
    });
    if (!shop) return fail("no occupied shop to hover");
    const s = await spot(shop.tile + 1, shop.floor);
    await page.mouse.move(s.x, s.y);
    await page.waitForFunction(() => /stayed away today: too far/.test(document.getElementById("tooltip").textContent), null, { timeout: 2000 });
    await page.mouse.move(5, 5);
  });

  await step("keys, mouse and dialogs", async () => {
    // Space pauses and resumes; 1 and 3 set the speed.
    await page.mouse.click(640, 300); // focus the page, not a button
    await page.keyboard.press("Escape");
    await page.click('.speed-btn[data-speed="1"]');
    await page.mouse.click(640, 300);
    const speeds = [];
    for (const key of ["Space", "Space", "3", "1"]) {
      await page.keyboard.press(key);
      speeds.push(await page.evaluate(() => Clock.speed));
    }
    check(speeds.join(",") === "0,1,3,1", `Space, Space, 3, 1 set the speed to ${speeds}`);

    // WASD and the arrows scroll; so do a right-drag and the wheel.
    const camera = () => page.evaluate(() => ({ x: Camera.x, y: Camera.y }));
    const home = await camera(); // put back at the end, for the steps after
    let c = home;
    await page.keyboard.down("d");
    await page.waitForFunction((x) => Camera.x > x + 20, c.x, { timeout: 2000 }).catch(() => fail("holding D didn't scroll right"));
    await page.keyboard.up("d");
    c = await camera();
    await page.keyboard.down("ArrowUp");
    await page.waitForFunction((y) => Camera.y < y - 20, c.y, { timeout: 2000 }).catch(() => fail("holding the up arrow didn't scroll up"));
    await page.keyboard.up("ArrowUp");
    c = await camera();
    await page.mouse.move(640, 300);
    await page.mouse.down({ button: "right" });
    await page.mouse.move(540, 350, { steps: 4 });
    await page.mouse.up({ button: "right" });
    let after = await camera();
    check(after.x === c.x + 100 && after.y === c.y - 50, `a right-drag of (-100, +50) moved the camera by (${after.x - c.x}, ${after.y - c.y})`);
    c = after;
    await page.mouse.wheel(0, 120);
    await page.waitForFunction((y) => Camera.y > y, c.y, { timeout: 2000 }).catch(() => fail("the mouse wheel didn't scroll"));

    // Esc, or a right-click, puts the tool down; losing focus drops a drag.
    await pickTool("floor");
    await page.mouse.click(640, 300, { button: "right" });
    check((await page.evaluate(() => Tool.current)) === null, "a right-click didn't put the tool down");
    await pickTool("floor");
    await page.mouse.move(640, 300);
    await page.mouse.down();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    check(!(await page.evaluate(() => Pointer.dragging)), "losing focus mid-drag left the drag stuck");
    await page.mouse.up();
    await page.keyboard.press("Escape");
    check((await page.evaluate(() => Tool.current)) === null, "Esc didn't put the tool down");

    // Behind the Save file panel the game's keys do nothing. Space presses
    // the panel's own focused button (Close), and so does Esc; either way
    // the game goes back to the speed it had.
    c = await camera();
    await page.click("#savefile-btn");
    await page.keyboard.press("3");
    await page.keyboard.down("a");
    await settle(5);
    await page.keyboard.up("a");
    check((await page.evaluate(() => Clock.speed)) === 0, "a key behind the Save file panel changed the speed");
    check((await camera()).x === c.x, "A behind the Save file panel scrolled the tower");
    await page.keyboard.press("Space");
    check(!(await page.isVisible("#savefile")), "Space didn't press the panel's Close button");
    check((await page.evaluate(() => Clock.speed)) === 1, "closing the panel didn't go back to the speed before");
    await page.click("#savefile-btn");
    await page.keyboard.press("Escape");
    check(!(await page.isVisible("#savefile")), "Esc didn't close the Save file panel");
    check((await page.evaluate(() => Clock.speed)) === 1, "closing the panel with Esc didn't go back to the speed before");

    // New game asks first; Esc means "Keep playing".
    await page.click("#new-btn");
    check(await page.isVisible("#newgame"), "New game didn't ask first");
    await page.keyboard.press("Escape");
    check(!(await page.isVisible("#newgame")), "Esc didn't close New game's question");
    check((await page.evaluate(() => World.rooms.length)) > 0, "Esc on New game's question started over");
    await page.evaluate((home) => Object.assign(Camera, home), home);
  });

  await step("save and reload", async () => {
    // Reloading saves and restores the game paused, so it may already be.
    if ((await page.evaluate(() => Clock.speed)) !== 0) await page.click("#pause-btn");
    check((await page.evaluate(() => Clock.speed)) === 0, "Pause did not pause the game");
    await settle();
    const before = await state();
    const wholeSave = () => page.evaluate(() => {
      const data = SaveGame.snapshot();
      delete data.savedAt;
      return JSON.stringify(data);
    });
    const saved = await wholeSave();
    await page.click("#save-btn");
    check(await page.evaluate(() => SaveGame.hasSave()), "pressing Save stored nothing");
    await page.reload();
    await page.waitForSelector("#toolbar");
    const after = await state();
    for (const key of Object.keys(before)) {
      check(JSON.stringify(after[key]) === JSON.stringify(before[key]), `after reloading, ${key} is ${JSON.stringify(after[key])}, saved ${JSON.stringify(before[key])}`);
    }
    check((await page.evaluate(() => Clock.speed)) === 0, "a restored game should start paused");
    // Everything else too: stress, rent owed, tills, cars, queues, where
    // everyone stands.
    check((await wholeSave()) === saved, "the reloaded game doesn't save the same as the one saved");
  });

  await step("Save file: export, then load it back in", async () => {
    const before = await state();
    await page.click("#savefile-btn");
    check(await page.isVisible("#savefile-text"), "the Save file panel didn't open");
    check((await page.evaluate(() => Clock.speed)) === 0, "the game should pause while the Save file panel is open");
    const exported = await page.inputValue("#savefile-text");
    let parsed = null;
    try {
      parsed = JSON.parse(exported);
    } catch (e) {
      fail("the exported save isn't JSON");
    }
    check(parsed && parsed.version === (await page.evaluate(() => SAVE_VERSION)), "the exported save has the wrong version");

    // Typing in the box isn't playing: no scrolling, no speed change.
    const cameraX = await page.evaluate(() => Camera.x);
    await page.focus("#savefile-text");
    await page.keyboard.press("End");
    await page.keyboard.down("d");
    await page.waitForTimeout(200);
    await page.keyboard.up("d");
    await page.keyboard.press("3");
    check((await page.evaluate(() => Camera.x)) === cameraX, "typing D in the Save file box scrolled the tower");
    check((await page.evaluate(() => Clock.speed)) === 0, "typing 3 in the Save file box changed the speed");

    // An ordinary browser download, outside the claude.ai artifact.
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#savefile-download")]);
    check(download.suggestedFilename().endsWith(".json"), `the download is named ${download.suggestedFilename()}`);
    const downloaded = fs.readFileSync(await download.path(), "utf8");
    check(downloaded === exported + "d3", "the download doesn't hold the text in the box");

    // Something that isn't a save is turned away, and nothing changes.
    await page.evaluate(() => (window.__notReloaded = true));
    await page.fill("#savefile-text", "not a save");
    await page.click("#savefile-load");
    await settle();
    check(await page.evaluate(() => window.__notReloaded === true), "loading a bad save reloaded the page");
    check(await page.evaluate(() => document.getElementById("savefile-note").classList.contains("error")), "a bad save gave no error");
    check((await state()).money === before.money, "loading a bad save changed the game");

    // So is a save from a newer version of the game.
    const newer = JSON.parse(exported);
    newer.version = 99;
    await page.fill("#savefile-text", JSON.stringify(newer));
    await page.click("#savefile-load");
    await settle();
    check(await page.evaluate(() => window.__notReloaded === true), "loading a save from a newer version reloaded the page");
    check(/isn't a save this version/.test(await page.textContent("#savefile-note")), "a newer version's save gave no error");

    // A good one (marked by a different bank balance) replaces the tower.
    const marked = JSON.parse(exported);
    marked.world.money += 12345;
    await page.fill("#savefile-text", JSON.stringify(marked));
    await Promise.all([page.waitForEvent("load"), page.click("#savefile-load")]);
    await page.waitForSelector("#toolbar");
    const after = await state();
    check(after.money === before.money + 12345, `after loading a save file, money is ${after.money}, expected ${before.money + 12345}`);
    for (const key of Object.keys(before)) {
      if (key === "money") continue;
      check(JSON.stringify(after[key]) === JSON.stringify(before[key]), `after loading a save file, ${key} is ${JSON.stringify(after[key])}, saved ${JSON.stringify(before[key])}`);
    }
  });

  await step("a Makers' Market in the lobby, booked with real clicks", async () => {
    // Put back just as it was after, from a save.
    const kept = await page.evaluate(() => {
      const text = SaveGame.exportText();
      UI.setSpeed(0);
      Ratings.stars = 3;
      World.money = 500000;
      return text;
    });
    const closePanel = () => page.click("#roompanel-close");
    const terms = () => page.textContent("#roompanel-terms");
    await page.keyboard.press("Escape");
    await clickAt(10, 0);
    check(/Makers' Markets unlock at 4★: grow the tower to 600 people/.test(await terms()), `the lobby's panel at 3★ says "${await terms()}"`);
    check(!(await page.isVisible("#roompanel-floor")), "the lobby's panel offers to set the floor");
    await closePanel();
    await page.evaluate(() => (Ratings.stars = 4));
    await clickAt(10, 0);
    const tiles = await page.evaluate(() => Market.stretchAt(10).lobbyTiles);
    check(tiles < 24 && (await terms()).includes(`this one has ${tiles}: draw ${24 - tiles} more`), `a ${tiles}-tile lobby says "${await terms()}"`);
    await closePanel();
    // Draw it wider, over whatever's beside it on the ground floor.
    await page.evaluate(() => {
      for (let tile = 20; tile < 28; tile++) if (World.roomAt(0, tile)) World.demolishAt(0, tile);
    });
    await pickTool("lobby");
    await dragAcross([20, 0], [27, 0]);
    await page.keyboard.press("Escape");
    await clickAt(10, 0);
    check(/You pay as it opens, at 10am on Saturday\. Cancelling before then is free/.test(await terms()) && /Expect about \d+ visitors? a day, .* It costs \$20,000/.test(await terms()), `the panel says "${await terms()}"`);
    await page.click('#roompanel button[data-level="every"]');
    check(await page.evaluate(() => !!Market.booking && Market.booking.every), "clicking every weekend didn't book one");
    await page.click('#roompanel button[data-level="cancel"]');
    check(await page.evaluate(() => Market.booking === null), "clicking Cancel didn't cancel it");
    const money = await page.evaluate(() => World.money);
    await page.click('#roompanel button[data-level="once"]');
    check(await page.evaluate((m) => World.money === m && !!Market.booking && !Market.booking.every, money), "booking one weekend didn't work, or cost something already");
    check(await page.evaluate(() => document.querySelector('#roompanel button[data-level="once"]').classList.contains("active")), "the choice made isn't lit");
    // On to Saturday at noon, with enough studios for a crowd whatever the tower has.
    const open = await page.evaluate(() => {
      const expected = Market.expected.bind(Market);
      Market.expected = () => ({ ...expected(), crowd: 90, crafts: MARKET_CRAFTS });
      const noon = Market.booking.day * MINUTES_PER_DAY + 12 * 60;
      while (Clock.totalMinutes < noon) advanceSimulation(Math.min(15, noon - Clock.totalMinutes));
      Market.expected = expected;
      return { open: Market.isOpen(), people: People.list.filter((p) => p.atMarket).length, stalls: Market.stallsAlong(Market.running).length };
    });
    check(open.open && open.people > 3 && open.stalls >= 4, `on Saturday at noon: ${JSON.stringify(open)}`);
    await settle(); // drawn with its stalls and crowd
    check(/^This weekend's Makers' Market is on now: \d+ visitors and \$[\d,]+ so far\./.test(await terms()), `while it's on the panel says "${await terms()}"`);
    check(/market today \+\$/.test(await page.textContent("#ledger")), "the top bar doesn't show the market's takings");
    await closePanel();
    // It reloads in the middle, and then runs to its end.
    await page.evaluate(() => {
      const before = { ...Market.running };
      if (!SaveGame.load(SaveGame.exportText()) || JSON.stringify(before) !== JSON.stringify(Market.running)) console.error("the market didn't survive a reload");
      while (Market.running) advanceSimulation(15);
    });
    check(/^The Makers' Market is over\. \d+ visitors spent \$[\d,]+ at the stalls\. It cost \$20,000/.test(await page.textContent("#banner")), `it ended with "${await page.textContent("#banner")}"`);
    await page.evaluate((text) => {
      SaveGame.load(text);
      document.getElementById("banner").classList.remove("shown");
    }, kept);
    await settle();
  });

  await step("demolish, then keep running", async () => {
    // Knock the car park down at a busy hour, with drivers about: they
    // leave by the lobby instead, and nobody is left stranded.
    await page.evaluate(() => {
      while (Clock.hour < 19 || Clock.hour >= 20) advanceSimulation(15);
    });
    const drivers = await page.evaluate(() => People.list.filter((p) => p.parking).length);
    check(drivers > 0, "no drivers were about at 7pm to test knocking the car park down");
    await pickTool("demolish");
    await clickAt(22, -1);
    check(!(await page.evaluate(() => World.rooms.some((r) => r.type === "parking"))), "the car park wasn't demolished");
    await simulate(4 * 60);
    const stranded = await page.evaluate(() =>
      People.list
        .filter((p) => p.role === "shopper" && (p.parking || (!p.route && !["inRoom", "offsite"].includes(p.state))))
        .map((p) => `${p.state} at ${floorLabel(Math.round(p.floor))}`),
    );
    check(stranded.length === 0, `shoppers left stranded after the car park went: ${stranded.join(", ")}`);

    await clickAt(0, 0); // the elevator, drawn over the lobby
    await clickAt(34, 0); // the stairs
    await clickAt(14, 1); // the pottery studio
    await clickAt(10, 0); // a tile from the middle of the lobby, which splits it
    await page.keyboard.press("Escape");
    const lobbies = await page.evaluate(() =>
      World.rooms.filter((r) => r.type === "lobby").map((r) => `${r.tileStart}+${roomWidth(r)}`).sort().join(" "));
    check(lobbies === "0+10 11+9", `demolishing a lobby tile left lobbies ${lobbies}, not tiles 0–9 and 11–19`);
    const s = await state();
    check(s.transit.length === 0, `transit should be gone, got ${s.transit}`);
    check(!s.rooms.some((r) => r.startsWith("pottery")), "the pottery studio should be gone");

    await simulate(2 * 24 * 60);
    await page.click('.speed-btn[data-speed="3"]'); // also resumes a paused game
    const f0 = await frames();
    const t0 = (await state()).minutes;
    await settle(10).catch(() => fail("the game loop stopped"));
    await page.waitForFunction((t) => Clock.totalMinutes > t, t0, { timeout: 5000 }).catch(() => fail("the clock stopped at 3x speed"));
    check((await frames()) > f0, "the game loop stopped");
  });

  await step("an old save's one-size hotel rooms are refunded on load", async () => {
    // Saves from before Singles and Twins have 8-tile "hotel" rooms. Fake
    // one by relabelling the Twin, guests and all, then reload.
    const before = await page.evaluate(() => {
      // A copy: the snapshot shares the live rooms, and relabelling the
      // live Twin would trip up the game before the reload.
      const data = JSON.parse(JSON.stringify(SaveGame.snapshot()));
      const twin = data.world.rooms.find((r) => r.type === "twin");
      twin.type = "hotel";
      SaveGame.discarded = true; // so reloading doesn't save over it
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      return { money: data.world.money, rooms: data.world.rooms.length };
    });
    await page.reload();
    await page.waitForSelector("#toolbar");
    const after = await page.evaluate(() => ({
      money: World.money,
      rooms: World.rooms.length,
      oldRooms: World.rooms.filter((r) => r.type === "hotel").length,
      strays: People.list.filter((p) => !World.rooms.includes(p.room)).length,
      banner: document.getElementById("banner").textContent,
    }));
    check(after.oldRooms === 0, "an old hotel room survived loading");
    check(after.rooms === before.rooms - 1, `expected ${before.rooms - 1} rooms after loading, got ${after.rooms}`);
    check(after.money === before.money + 14000, `expected a $14,000 refund, money went ${before.money} -> ${after.money}`);
    check(after.strays === 0, "someone was left behind in a removed hotel room");
    check(/refunded/.test(after.banner), `the welcome-back note doesn't mention the refund: "${after.banner}"`);
    await simulate(24 * 60);
  });

  await step("two tabs: the one whose save is replaced stops saving", async () => {
    const other = await context.newPage();
    other.on("pageerror", (e) => fail(`page error in the second tab: ${e.message}`));
    await other.goto(url);
    await other.waitForSelector("#toolbar");
    await other.evaluate(() => (World.money = 424242));
    await other.click("#save-btn");
    await page.waitForFunction(() => SaveGame.otherTab, null, { timeout: 5000 }).catch(() => {});
    check(await page.evaluate(() => SaveGame.otherTab), "the first tab didn't notice the second tab's save");
    check(/saved from another tab/.test(await page.textContent("#banner")), "the first tab didn't say its save was replaced");
    await page.click("#save-btn");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem(SAVE_KEY)).world.money);
    check(stored === 424242, `the first tab saved over the second tab's save (money ${stored})`);
    await other.close();
    await page.reload(); // carries on from the second tab's save
    await page.waitForSelector("#toolbar");
    check(!(await page.evaluate(() => SaveGame.otherTab)) && (await page.evaluate(() => World.money)) === 424242, "reloading didn't pick up the second tab's save");
  });

  await step("a save that won't load is kept, and Save file shows it", async () => {
    await page.evaluate(() => {
      SaveGame.discarded = true; // so reloading doesn't save over it
      localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 99, from: "a newer game" }));
    });
    await page.reload();
    await page.waitForSelector("#toolbar");
    check((await page.evaluate(() => World.rooms.length)) === 0, "a save from a newer version loaded");
    check(/couldn't be loaded/.test(await page.textContent("#banner")), "no word that the save couldn't be loaded");
    await page.click("#savefile-btn");
    check(await page.isVisible("#savefile-old"), "no Old save button");
    await page.click("#savefile-old");
    check(JSON.parse(await page.inputValue("#savefile-text")).from === "a newer game", "Old save doesn't show the save that wouldn't load");
    await page.keyboard.press("Escape");
  });

  await step("New game starts over", async () => {
    await page.evaluate(() => {
      World.money = 1;
      SaveGame.save();
    });
    await page.click("#new-btn");
    await Promise.all([page.waitForEvent("load"), page.click("#newgame-yes")]);
    await page.waitForSelector("#toolbar");
    const fresh = await page.evaluate(() => ({ rooms: World.rooms.length, money: World.money }));
    check(fresh.rooms === 0 && fresh.money === 200000, `New game left ${fresh.rooms} rooms and $${fresh.money}`);
  });

  await step("on a phone: the lobby in view, tap to build, drag to scroll", async () => {
    const phone = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const tab = await phone.newPage();
    tab.on("pageerror", (e) => fail(`page error on the phone: ${e.message}`));
    await tab.goto(url);
    await tab.waitForSelector("#toolbar");
    const at = (tile, floor) =>
      tab.evaluate(([t, f]) => ({ x: Camera.worldToScreenX(Grid.tileToX(t) + 12), y: Camera.worldToScreenY(Grid.floorToY(f) - 16) }), [tile, floor]);
    const ground = await at(0, 0);
    const under = await tab.evaluate(({ x, y }) => document.elementFromPoint(x, y).tagName, ground);
    check(under === "CANVAS", `on a phone the ground floor starts under the ${under}, not on the canvas`);
    // On a shorter phone the toolbar scrolls, rather than covering the tower.
    for (const size of [{ width: 390, height: 664 }, { width: 360, height: 640 }]) {
      await tab.setViewportSize(size);
      const gap = await tab.evaluate(() => document.getElementById("toolbar").getBoundingClientRect().top - document.getElementById("topbar").getBoundingClientRect().bottom);
      check(gap >= 64, `at ${size.width}×${size.height} only ${Math.round(gap)} pixels of tower show`);
      await tab.tap('#toolbar button[data-tool="demolish"]');
      check(await tab.evaluate(() => Tool.current === "demolish"), `at ${size.width}×${size.height} the last button can't be reached`);
      await tab.tap('#toolbar button[data-tool="demolish"]');
    }
    await tab.setViewportSize({ width: 390, height: 800 });
    await tab.evaluate(() => document.getElementById("toolbar").scrollTo(0, 0));
    const cdp = await phone.newCDPSession(tab);
    const touch = (type, points) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, id) => ({ x: p.x, y: p.y, id })) });
    // A finger drag with Floor picked builds along it...
    await tab.tap('#toolbar button[data-tool="floor"]');
    const a = await at(-5, 0);
    const b = await at(20, 0);
    await touch("touchStart", [a]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [{ x: a.x + ((b.x - a.x) * i) / 5, y: a.y }]);
    await touch("touchEnd", []);
    check((await tab.evaluate(() => World.floors.get(0)?.size || 0)) === 26, "a finger drag with Floor didn't build 26 tiles");
    // ...a tap places a room...
    await tab.tap('#toolbar button[data-tool="lobby"]');
    const l = await at(-5, 0);
    await tab.touchscreen.tap(l.x, l.y);
    check(await tab.evaluate(() => World.rooms.some((r) => r.type === "lobby")), "a tap didn't place the lobby");
    // ...and with nothing picked, a drag scrolls and builds nothing.
    await tab.tap('#toolbar button[data-tool="lobby"]');
    const before = await tab.evaluate(() => ({ x: Camera.x, rooms: World.rooms.length }));
    await touch("touchStart", [{ x: 200, y: 300 }]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [{ x: 200 + 20 * i, y: 300 }]);
    await touch("touchEnd", []);
    const after = await tab.evaluate(() => ({ x: Camera.x, rooms: World.rooms.length }));
    check(after.x === before.x - 100 && after.rooms === before.rooms, `a finger drag moved the camera by ${after.x - before.x} and built ${after.rooms - before.rooms}`);

    // Scrap Basket by touch, upright and on its side: everything fits, and a
    // finger held on a button repeats it.
    await tab.evaluate(() => ArcadeWindow.open());
    await tab.tap("#arcadelist button >> nth=0");
    await tab.tap("#quilt-start");
    await tab.tap("#quilt-time");
    for (const size of [{ width: 375, height: 620 }, { width: 667, height: 340 }, { width: 375, height: 420 }]) {
      await tab.setViewportSize(size);
      await tab.waitForTimeout(100);
      const astray = await tab.evaluate(() => [...document.querySelectorAll("#arcadewindow button, #quilt-board")].filter((el) => el.offsetParent).map((el) => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ el, box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight || box.height < 38 || box.width < 38).map(({ el }) => el.id || el.dataset.action));
      check(astray.length === 0, `on a phone ${size.width} wide, these are off the screen or too small: ${astray}`);
      const button = await tab.locator('[data-action="left"]').boundingBox();
      await tab.evaluate(() => (Quilts.current.patch = Quilts.inTray(Quilts.current.patch)));
      await touch("touchStart", [{ x: button.x + 20, y: button.y + 20 }]);
      await tab.waitForFunction(() => !Quilts._moved(Quilts.current.patch, -1, 0), null, { timeout: 5000 });
      await touch("touchEnd", []);
      const sewn = await tab.evaluate(() => Quilts.current.sewn);
      await tab.tap('[data-action="drop"]');
      check((await tab.evaluate(() => Quilts.current.sewn)) === sewn + 1, "a tap on Drop didn't drop one patch");
    }

    // Below B10 by touch: each screen of it fits, a message showing or not, and taps play it.
    await tab.tap("#arcadewindow-games");
    await tab.tap("#arcadelist button >> nth=1");
    const ready = () => tab.waitForFunction(() => DungeonView._wait === 0, null, { timeout: 5000 });
    for (const size of [{ width: 375, height: 667 }, { width: 740, height: 360 }]) {
      await tab.setViewportSize(size);
      const fits = async (what) => {
        for (const message of ["", "A long message from the tower. ".repeat(6)]) {
          await tab.evaluate((message) => (message ? UI.announce(message) : document.getElementById("banner").classList.remove("shown")), message);
          await tab.waitForTimeout(50);
          const wrong = await tab.evaluate(dungeonAstray);
          check(wrong.length === 0, `on a phone ${size.width} wide, ${what}${message && " with a message showing"}: ${wrong}`);
        }
      };
      if (await tab.isVisible("#dungeon-start")) {
        await fits("how to play");
        await tab.tap("#dungeon-start");
      } else {
        await tab.tap("#dungeon-new");
        await ready();
      }
      await fits("picking a maker");
      await tab.tap('[data-maker="sewing"]');
      await fits("the doors");
      await tab.evaluate(() => {
        Object.assign(Dungeon.go, { floor: 9, doors: [{ room: "monster", kind: "crackedJug" }, { room: "chest" }] });
        DungeonView._show();
      });
      await ready();
      await tab.tap("#dungeon-door-0");
      await ready();
      await tab.tap('[data-die="0"]');
      check(await tab.evaluate(() => Dungeon.is("fight") && !Dungeon.go.fight.hits[0]), "taps don't open a door and turn a die over");
      await fits("a fight");
      await tab.evaluate(() => (Dungeon.go.fight.health = 1));
      await tab.tap("#dungeon-fight");
      await ready();
      await fits("the stairs");
      await tab.evaluate(() => {
        Object.assign(Dungeon.go, { phase: "chest", chest: { opened: 2 }, hearts: 1 });
        DungeonView._show();
      });
      await fits("a chest");
      await tab.tap("#dungeon-leave");
      await ready();
      await tab.tap("#dungeon-home");
      await ready();
      check(await tab.evaluate(() => Dungeon.go.end === "home"), "a tap on Go home didn't");
      await fits("home again");
    }
    await phone.close();
  });

  // If the tower can't be moved on, it stays paused however often Play is
  // pressed: a clock that ran on would leave people stuck mid-trip for hours.
  await step("An error pauses the game, and pressing Play doesn't let the clock run on", async () => {
    const tab = await browser.newPage();
    let errors = 0;
    tab.on("console", (m) => { if (m.type() === "error") errors++; }); // expected here
    await tab.goto(url);
    await tab.evaluate(() => { Shops.update = () => { throw new Error("a made-up bug"); }; UI.setSpeed(1); });
    for (let i = 0; i < 3; i++) {
      await tab.waitForFunction(() => Clock.speed === 0);
      await tab.click("#pause-btn");
    }
    await tab.waitForFunction(() => Clock.speed === 0);
    const before = await tab.evaluate(() => Clock.totalMinutes);
    await tab.waitForTimeout(300);
    check((await tab.evaluate(() => Clock.totalMinutes)) === before, "the clock ran on after an error");
    check(errors >= 4, `the error was reported ${errors} times for 4 tries`);
    await tab.close();
  });
} finally {
  await browser.close();
  server.close();
}

if (problems.length) {
  console.error(`\nSmoke test FAILED (${problems.length} problem${problems.length === 1 ? "" : "s"})`);
  process.exit(1);
}
console.log("\nSmoke test passed");
