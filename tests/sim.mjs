// Simulation tests: the game's rules, checked without a browser. Run them
// with `npm run sim` (no install needed). They're dealt out into PARTS, which
// run side by side, one for each of the computer's processors. To run some
// by yourself, `node tests/sim.mjs 1/4` runs every fourth test from the first,
// 2/4 every fourth from the second, and so on; 1/1 runs them all in turn.
//
// Each test loads the game's logic files (everything but input, ui,
// render and main) into a fresh sandbox, with a seeded Math.random so a
// run is the same every time, and small stand-ins for the page (UI,
// Camera, localStorage). It then builds a tower through the game's own
// functions (World.placeRoom and so on) and checks what happens. The
// smoke test (tests/smoke.mjs) covers the page itself.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILES = [
  "grid", "clock", "rooms", "world", "routing", "elevators", "people", "economy", "stress",
  "shops", "cafes", "restaurants", "snackbars", "arcade", "movietheatre", "quilt", "dungeon", "hotels", "housekeeping", "security", "amenities", "decorations", "market", "parking", "incidents", "fires", "pipes", "accidents", "stuck", "clinic", "ratings", "save",
];
const SOURCE = FILES.map((f) => fs.readFileSync(path.join(ROOT, `${f}.js`), "utf8")).join("\n;\n");
// The game's objects are top-level `const`s, which a sandbox doesn't expose
// as properties, so the script hands them over itself.
const EXPORTS = `
;globalThis.G = { Grid, Clock, World, Routing, Elevators, People, Economy, Stress, Shops, Cafes, Restaurants,
  SnackBars, Arcades, MovieTheatres, FILMS, Hotels, Housekeeping, Security, Amenities, RooftopGarden, Decorations, Market, Parking, Incidents, KitchenFires, BurstPipes, WorkshopAccidents, StuckElevators, Clinic, Ratings, SaveGame, ROOM_TYPES, TRANSIT_TYPES, ELEVATOR_CAPACITY,
  RESTAURANT_SEATS, CAFE_SEATS, SNACK_BAR_SEATS, SAVE_KEY, MINUTES_PER_DAY, RENT_LEVELS, STAR_TARGETS, MARKET_COST, MARKET_SPEND, MARKET_MIN_TILES, howToReach, parkingSpaces, roomWidth, roomCost,
  STRESS_CAUSES, PARKING_GRACE_DAYS, NO_SPACE_STRESS, SPACE_COMFORT, HURT_STRESS, REST_PER_HOUR, MAX_REST_BONUS, PACES, SNACK_DETOUR_COST, ARCADE_DETOUR_COST, MAX_DINNER_TRIP_COST,
  Quilts, quiltScore, stitchedBlocks, QUILT_SHAPES, QUILT_TURNS, QUILT_FABRICS, QUILT_TRAY, QUILT_REST_MS, QUILT_QUICKEST_MS,
  Dungeon, DUNGEON_MAKERS, DUNGEON_MONSTERS, DUNGEON_FLOORS, DUNGEON_REST, TANGLE_WORTH };`;

// A new game, with `seed` for its dice.
function newGame(seed = 1) {
  let s = seed;
  const random = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const storage = () => {
    const items = new Map();
    return {
      getItem: (k) => (items.has(k) ? items.get(k) : null),
      setItem: (k, v) => items.set(k, String(v)),
      removeItem: (k) => items.delete(k),
    };
  };
  const ctx = {
    console,
    performance: { now: () => 0 },
    localStorage: storage(),
    sessionStorage: storage(),
    location: { reload() {} },
    Camera: { x: 0, y: 0 },
    UI: { announce() {}, showGameOver() {} },
    floorLabel: (f) => (f >= 0 ? `${f + 1}F` : `B${-f}`),
  };
  ctx.Math = Object.create(Math);
  ctx.Math.random = random;
  vm.createContext(ctx);
  vm.runInContext(SOURCE + EXPORTS, ctx);
  const G = ctx.G;
  G.ctx = ctx;
  G.reseed = (n) => (s = n);
  G.popups = [];
  const popup = G.Economy.popupOverRoom.bind(G.Economy);
  G.Economy.popupOverRoom = (room, text, color) => {
    G.popups.push(text);
    return popup(room, text, color);
  };
  // What main.js does each frame, in steps of a quarter of a game minute.
  G.run = (minutes) => {
    for (let left = minutes; left > 1e-9; left -= 0.25) {
      const step = Math.min(left, 0.25);
      G.Clock.advance(step);
      G.Elevators.update(step);
      G.Decorations.seat();
      G.People.update(step);
      G.Shops.update();
      G.Arcades.update();
      G.MovieTheatres.update();
      G.Decorations.update();
      G.Market.update();
      G.Hotels.update();
      G.Security.update();
      G.Stress.update(step);
      G.RooftopGarden.update();
      G.Economy.update();
      G.Ratings.update();
      G.Parking.update(step);
      G.Incidents.update(step);
      G.Clinic.update(step);
    }
  };
  // Run until the clock reads this hour (0–24) on day `day` (0 = the first Monday).
  G.runTo = (day, hour) => G.run(day * G.MINUTES_PER_DAY + hour * 60 - G.Clock.totalMinutes);
  G.money = (amount) => (G.World.money = amount);
  return G;
}

// Every placement in a test is meant to work; one that doesn't is a failure.
function build(G, result, what) {
  if (!result.ok) throw new Error(`couldn't build ${what}: ${result.reason}`);
}
const room = (G, type) => G.World.rooms.find((r) => r.type === type);

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
let problems = 0;
let checks = 0;
function check(condition, message) {
  checks++;
  if (condition) return;
  problems++;
  console.error(`    FAIL: ${message}`);
}

// --- Elevators and stairs ---------------------------------------------------

// Two shafts from the lobby floor to 10F, cars up top, and one resident
// (P) queueing to go up. Dummy waiters fill out the queues.
function twoShafts() {
  const G = newGame();
  G.money(1e9);
  for (let f = 0; f <= 10; f++) G.World.buildFloorRun(f, 0, 60);
  build(G, G.World.placeRoom("lobby", 0, 20), "a lobby");
  build(G, G.World.placeTransit("elevator", 10, 0, 10), "shaft A");
  build(G, G.World.placeTransit("elevator", 34, 0, 10), "shaft B");
  build(G, G.World.placeRoom("condo", 10, 40), "a condo");
  const [A, B] = G.World.transit;
  const carA = G.Elevators.cars.get(A.id);
  const carB = G.Elevators.cars.get(B.id);
  carA.floor = carB.floor = 10;
  const condo = room(G, "condo");
  const P = {
    id: 999, role: "resident", room: condo, slot: 0, state: "waitingForElevator", movingIn: false, movingOut: false,
    stress: 0, floor: 0, x: A.tileStart + 0.5, idleUntil: 0, target: "room",
    tripWaitMinutes: 0, tripStairsMinutes: 0, tripStartedAt: 0,
  };
  P.route = G.Routing.plan([{ floor: 0, x: A.tileStart + 0.5 }], [{ floor: 10, x: G.People.homeX(P) }]);
  P.legIndex = P.route.legs.findIndex((l) => l.type === "elevator");
  G.People.list.push(P);
  const others = (car, n) => {
    for (let i = 0; i < n; i++) car.waiting.push({ person: { id: -1 }, floor: 0, dest: 10, direction: 1, since: 0 });
  };
  const mine = { person: P, floor: 0, dest: 10, direction: 1, since: 0 };
  return { G, A, B, carA, carB, P, others, mine };
}

test("someone at the front of a queue keeps their place", () => {
  const { G, carA, carB, P, others, mine } = twoShafts();
  carA.waiting.push(mine);
  others(carA, 19); // 19 joined after P...
  others(carB, 9); // ...and the other shaft has 9 waiting
  G.People.reconsiderQueue(P);
  check(carA.waiting[0] && carA.waiting[0].person === P, "P left the front of a queue for the back of another (PR #26's bug)");
  check(P.state === "waitingForElevator", `P is ${P.state}, not still waiting`);
});

test("someone at the back of a long queue switches to an empty shaft", () => {
  const { G, B, carA, P, others, mine } = twoShafts();
  others(carA, 30);
  carA.waiting.push(mine);
  G.People.reconsiderQueue(P);
  check(!carA.waiting.some((w) => w.person === P), "P stayed behind 30 people with an empty shaft nearby");
  check(P.route && P.route.legs.some((l) => l.transitId === B.id), "P's new route doesn't use the empty shaft");
});

test("each full carload ahead costs a round trip of the shaft", () => {
  const { G, A, carA, others } = twoShafts();
  const cost = (n) => {
    carA.waiting = [];
    others(carA, n);
    return G.Routing.boardCost(A, 0, 1);
  };
  const perPerson = cost(7) - cost(6);
  const fullLoad = cost(G.ELEVATOR_CAPACITY) - cost(G.ELEVATOR_CAPACITY - 1);
  check(perPerson > 0 && perPerson <= 5, `one more person within a carload added ${perPerson}, expected a little`);
  check(fullLoad > 50, `a full carload ahead added only ${fullLoad}, expected a round trip`);
});

test("a full car stops only to let people off", () => {
  const { G, carA } = twoShafts();
  carA.direction = -1;
  carA.waiting = [{ person: { id: -1 }, floor: 5, dest: 0, direction: -1, since: 0 }];
  carA.riders = Array.from({ length: G.ELEVATOR_CAPACITY }, () => ({ person: { id: -2 }, dest: 0 }));
  check(!G.Elevators.shouldStop(carA, 5), "a full car stopped for someone it couldn't take");
  carA.riders[0].dest = 5;
  check(G.Elevators.shouldStop(carA, 5), "a full car didn't stop for a rider getting off");
  carA.riders = carA.riders.slice(1);
  carA.riders.forEach((r) => (r.dest = 0));
  check(G.Elevators.shouldStop(carA, 5), "a car with room didn't stop for someone waiting");
});

test("stairs for a short hop, an elevator for a long one, stairs into a basement", () => {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 3;
  for (let f = -1; f <= 6; f++) build(G, G.World.buildFloorRun(f, 0, 40), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 20, 0, 1), "stairs up");
  build(G, G.World.placeTransit("stairs", 30, -1, 0), "stairs down");
  build(G, G.World.placeTransit("elevator", 36, 0, 6), "an elevator");
  const kinds = (route) => route.legs.filter((l) => l.type !== "walk").map((l) => l.type).join(",");
  check(kinds(G.Routing.plan([{ floor: 0, x: 22 }], [{ floor: 1, x: 22 }])) === "stairs", "one floor up didn't take the stairs");
  check(kinds(G.Routing.plan([{ floor: 0, x: 34 }], [{ floor: 6, x: 34 }])) === "elevator", "six floors up didn't take the elevator");
  check(kinds(G.Routing.plan([{ floor: -1, x: 10 }], [{ floor: 0, x: 10 }])) === "stairs", "B1 to the lobby didn't take the stairs");

  // And makers on 1F really climb them, and feel it.
  build(G, G.World.placeRoom("sewing", 1, 24), "a studio on 1F, by the stairs");
  let climbs = 0;
  const finished = G.Stress.onTripFinished.bind(G.Stress);
  G.Stress.onTripFinished = (person, trip, stairs, wait) => {
    if (stairs > 0) climbs++;
    return finished(person, trip, stairs, wait);
  };
  G.runTo(2, 19); // to Wednesday evening
  check(climbs > 0, "nobody ever climbed the stairs to the 1F studio");
});

// --- Money ------------------------------------------------------------------

test("rent, payday, upkeep and wages at midnight", () => {
  const G = newGame();
  G.money(1e6);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 2; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("elevator", 20, 0, 2), "an elevator");
  build(G, G.World.placeRoom("sewing", 1, 30), "a studio");
  build(G, G.World.placeRoom("housekeeping", 2, 30), "Housekeeping");
  build(G, G.World.placeRoom("security", 2, 40), "a Security office");
  const studio = room(G, "sewing");
  const housekeeping = room(G, "housekeeping");
  G.World.setRoomStatus(studio, "occupied");
  G.World.setRoomStatus(housekeeping, "occupied"); // Security stays unstaffed
  studio.rentOwed = 0;

  G.Economy.lastTallyDay = 1; // the tally for the night into Tuesday
  let before = G.World.money;
  G.Economy.tally();
  const day = G.World.money - before;
  check(day === -1000 - 500, `a weekday midnight moved money by ${day}: expected -$1,000 upkeep and -$500 wages (none for unstaffed Security)`);
  check(Math.abs(studio.rentOwed - 11200 / 7) < 1e-6, `a day's rent owed is ${studio.rentOwed}, expected ${11200 / 7}`);

  for (let d = 2; d <= 6; d++) {
    G.Economy.lastTallyDay = d;
    G.Economy.tally();
  }
  check(G.Economy.lastPayday === null, "rent was paid before the end of Sunday");
  before = G.World.money;
  G.Economy.lastTallyDay = 7; // the night into the second Monday: payday
  G.Economy.tally();
  check(G.Economy.lastPayday === 11200, `payday paid ${G.Economy.lastPayday}, expected a week's rent of $11,200`);
  check(G.World.money - before === 11200 - 1500, "payday's rent didn't reach the bank");
  check(studio.rentOwed === 0, "rent owed wasn't cleared at payday");
});

test("a condo sells when its residents move in, and isn't refunded once sold", () => {
  const G = newGame();
  G.money(1e6);
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs to 2F");
  build(G, G.World.placeRoom("condo", 1, 20), "a condo");
  build(G, G.World.placeRoom("condo", 1, 40), "another condo");
  const [sold, unsold] = G.World.rooms.filter((r) => r.type === "condo");
  G.World.setRoomStatus(sold, "movingIn");
  let before = G.World.money;
  G.Economy.onArrived(sold);
  check(G.World.money - before === 30000, `a condo sale paid ${G.World.money - before}, expected $30,000`);
  before = G.World.money;
  G.World.demolishAt(1, 45);
  check(G.World.money - before === 10000, `demolishing an unsold condo refunded ${G.World.money - before}, expected half its $20,000`);
  before = G.World.money;
  G.World.demolishAt(1, 25);
  check(G.World.money === before, `demolishing a sold condo refunded ${G.World.money - before}, expected nothing`);
});

test("the weekly review: red studios move out, quiet shops close", () => {
  const G = newGame();
  G.money(1e6);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs to 2F");
  build(G, G.World.placeRoom("sewing", 1, 20), "a studio");
  build(G, G.World.placeRoom("shop", 0, 30), "a shop");
  build(G, G.World.placeRoom("condo", 1, 40), "a condo");
  G.runTo(1, 12); // Tuesday noon: everyone's moved in
  const studio = room(G, "sewing");
  const shop = room(G, "shop");
  const condo = room(G, "condo");
  check([studio, shop, condo].every((r) => r.status === "occupied"), "the studio, shop and condo should be occupied by Tuesday noon");
  for (const p of G.People.list) if (p.room === studio || p.room === condo) p.stress = p.room === studio ? 90 : 10;
  shop.weekDays = 3;
  shop.weekSales = 3 * 100; // $100 a day, under the $700 line
  const money = G.World.money;
  G.Stress.weeklyReview();
  G.Shops.weeklyReview();
  check(studio.status === "vacant", "a studio whose makers are red didn't move out");
  check(condo.status === "occupied", "a calm condo moved out");
  check(shop.status === "vacant", "a shop taking $100 a day didn't close");
  check(G.popups.includes("Closed: too few shoppers"), `no "Closed: too few shoppers" message (got ${G.popups.slice(-3)})`);
  check(G.World.money === money, "moving a studio out or closing a shop shouldn't cost money");
});

test("hotel guests stay 1–3 nights, 1–2 if they arrive on a Friday or Saturday", () => {
  const G = newGame();
  G.money(1e6);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 39);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs to 2F");
  build(G, G.World.placeRoom("single", 1, 20), "a Single");
  const single = room(G, "single");
  const stays = (dayOfWeek) => {
    const nights = new Set();
    for (let i = 0; i < 60; i++) {
      G.Clock.totalMinutes = dayOfWeek * G.MINUTES_PER_DAY + 15 * 60;
      G.People.list = [];
      G.World.setRoomStatus(single, "vacant");
      G.Hotels.checkIn(single, "buyer");
      nights.add(single.nights);
    }
    return [...nights].sort().join(",");
  };
  check(stays(1) === "1,2,3", `Tuesday arrivals stayed ${stays(1)} nights`);
  check(stays(4) === "1,2", `Friday arrivals stayed ${stays(4)} nights`);
});

// --- Break-ins and Security -------------------------------------------------

test("break-ins come at night from 2★, and never under guard", () => {
  const G = newGame();
  G.money(1e6);
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 20, 0, 1), "stairs");
  build(G, G.World.placeRoom("jewellery", 1, 30), "a jewellery studio");
  const studio = room(G, "jewellery");
  let robbed = 0;
  const breakIn = G.Security.breakIn.bind(G.Security);
  G.Security.breakIn = (r) => {
    const message = breakIn(r);
    if (message) {
      robbed++;
      check(G.Clock.hour < 5, `a break-in at ${G.Clock.hour.toFixed(1)}h, outside midnight–5am`);
    }
    return message;
  };
  // Load the dice: every night is a break-in night.
  const random = G.ctx.Math.random;
  const loaded = () => (G.ctx.Math.random = () => 0);

  loaded();
  G.Security.update(); // 1★, 6am: nothing
  G.ctx.Math.random = random;
  G.runTo(1, 23);
  loaded();
  G.runTo(2, 6);
  G.ctx.Math.random = random;
  check(robbed === 0, "a break-in happened at 1★");

  G.Ratings.stars = 2;
  loaded();
  G.runTo(3, 6);
  G.ctx.Math.random = random;
  check(robbed === 1, `one loaded night at 2★ with no guards gave ${robbed} break-ins, expected 1`);

  // A Security office along from it, its guards in: loaded nights rob nothing.
  build(G, G.World.placeRoom("security", 1, 40), "a Security office");
  G.runTo(4, 23); // guards hired and on shift
  const office = room(G, "security");
  check(office.status === "occupied" && G.Security.onDuty(office), "the Security office's guards aren't on duty at 11pm");
  check(G.Security.warning(studio) === null, `a guarded studio still warns: ${G.Security.warning(studio)}`);
  loaded();
  G.runTo(7, 6);
  G.ctx.Math.random = random;
  check(robbed === 1, `under guard, ${robbed - 1} more break-ins happened`);

  // Guards who can't get to the office: the studio warns (PR #28).
  G.World.demolishAt(0, 21); // the stairs
  const warning = G.Security.warning(studio);
  check(/can't get to the Security office/.test(warning || ""), `no warning when the guards can't reach their office: ${warning}`);
});

// --- Shops, cafés and restaurants (PR #28) ----------------------------------

function shopTower() {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = -1; f <= 6; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeRoom("lobby", 0, 60), "a second lobby");
  build(G, G.World.placeTransit("elevator", 30, -1, 6), "an elevator");
  build(G, G.World.placeRoom("parking", -1, 40), "a car park");
  build(G, G.World.placeRoom("shop", 6, 40), "a shop");
  build(G, G.World.placeRoom("restaurant", 1, 40), "a restaurant");
  return G;
}

test("a keeper stays past closing until the last shopper has paid", () => {
  const G = shopTower();
  const shop = room(G, "shop");
  G.runTo(1, 18.5);
  const keeper = G.People.list.find((p) => p.role === "shopkeeper" && p.room === shop);
  check(keeper && G.Shops.isOpen(shop), "the shop isn't open at 6:30pm");
  keeper.leaveAt = 19 * 60;
  // Just the one late shopper: nobody else comes in, on foot or by car.
  G.People.list = G.People.list.filter((p) => p.role !== "shopper");
  shop.nextShopperAt = shop.nextDriverAt = Infinity;
  G.People.addShopper(shop, 100);
  const shopper = G.People.list.find((p) => p.role === "shopper");
  G.runTo(1, 18.95);
  check(shopper.state === "inRoom", `the shopper is ${shopper.state}, not browsing`);
  shopper.idleUntil = G.Clock.totalMinutes + 30; // still browsing at 7:15pm
  G.popups = [];
  G.runTo(1, 19.25);
  check(G.Shops.isOpen(shop), "the shop shut at closing time with a shopper still browsing");
  G.runTo(1, 20);
  // What they spend depends on how the trip in felt, not on the hour.
  const expected = Math.round(100 * shopper.mood);
  check(expected > 0 && shopper.bought === expected, `the late shopper spent ${shopper.bought}, expected $${expected}`);
  check(!G.popups.includes("No sale: closed"), "a shopper who came in before closing got \"No sale: closed\"");
  check(!G.Shops.isOpen(shop), "the shop stayed open after its last shopper paid");
});

test("visitors on their way hold their seats", () => {
  const G = shopTower();
  const restaurant = room(G, "restaurant");
  G.runTo(1, 18.5);
  G.People.list = G.People.list.filter((p) => p.role !== "shopper");
  for (let i = 0; i < G.RESTAURANT_SEATS; i++) G.People.addShopper(restaurant, 50);
  check(G.Shops.isFull(restaurant, false), "a restaurant with 40 diners just setting off isn't full");
  // A busy evening never seats more than 40.
  let most = 0;
  for (let t = 0; t < 4 * 60; t++) {
    G.run(1);
    const seated = G.Restaurants.seated(restaurant);
    most = Math.max(most, seated);
  }
  check(most <= G.RESTAURANT_SEATS, `the restaurant seated ${most}`);
});

test("when a shop closes, visitors on their way turn back", () => {
  const G = shopTower();
  const shop = room(G, "shop");
  G.runTo(1, 13);
  G.People.list = G.People.list.filter((p) => p.role !== "shopper");
  for (let i = 0; i < 3; i++) G.People.addShopper(shop, 100);
  G.run(2); // on their way up
  check(G.People.list.some((p) => p.role === "shopper" && p.target === "room" && p.state !== "inRoom"), "no shopper on their way");
  let browsing = 0;
  const arrived = G.Shops.onShopperArrived.bind(G.Shops);
  G.Shops.onShopperArrived = (p, felt) => {
    if (p.room === shop) browsing++;
    return arrived(p, felt);
  };
  G.Economy.moveOut(shop, "Closed");
  G.run(120);
  check(browsing === 0, `${browsing} shoppers browsed a closed shop`);
  check(!G.People.list.some((p) => p.role === "shopper" && p.room === shop), "shoppers for the closed shop are still about");
});

test("demolishing a lobby sends people out through another", () => {
  const G = newGame();
  G.money(1e8);
  for (let f = 0; f <= 4; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeRoom("lobby", 0, 70), "a lobby by the studios");
  build(G, G.World.placeTransit("elevator", 50, 0, 4), "an elevator");
  for (let f = 1; f <= 4; f++) {
    build(G, G.World.placeRoom("sewing", f, 60), "a studio");
    build(G, G.World.placeRoom("pottery", f, 80), "a studio");
  }
  const leaving = () => G.People.list.filter((p) => p.route && p.target === "offsite");
  const toSecond = (p) => p.route.goal.floor === 0 && p.route.goal.x >= 70 && p.route.goal.x < 90;
  G.runTo(2, 16.5); // Wednesday: wait for the first makers going home
  for (let t = 0; t < 3 * 60 && !leaving().some(toSecond); t++) G.run(1);
  check(leaving().some(toSecond), "nobody was heading for the second lobby");
  for (let tile = 70; tile < 90; tile++) G.World.demolishAt(0, tile); // a tile at a time
  check(G.World.rooms.filter((r) => r.type === "lobby").length === 1, "the lobby by the studios wasn't all demolished");
  const stale = leaving().filter(toSecond).length;
  check(stale === 0, `${stale} people still head for the demolished lobby`);
});

test("people enter and leave anywhere along a lobby, nearest where they're going", () => {
  const G = newGame();
  G.money(1e8);
  for (let f = 0; f <= 4; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0, 60), "a 60-tile lobby");
  build(G, G.World.placeTransit("elevator", 4, 0, 4), "an elevator at one end");
  build(G, G.World.placeTransit("elevator", 50, 0, 4), "an elevator at the other");
  const lobby = G.Routing.lobbyPoints();
  // Up to a room above the far shaft: in by that shaft, no walk first.
  const up = G.Routing.plan(lobby, [{ floor: 4, x: 52 }]);
  check(up && up.start.x === 50.5 && up.legs[0].type === "elevator" && up.legs[0].transitId === G.World.transit[1].id,
    `going up to tile 52 started at ${up && up.start.x}, not at the far shaft (50.5)`);
  const near = G.Routing.plan(lobby, [{ floor: 4, x: 6 }]);
  check(near && near.start.x === 4.5 && near.legs[0].transitId === G.World.transit[0].id,
    `going up to tile 6 started at ${near && near.start.x}, not at the near shaft (4.5)`);
  // Back out: off at the shaft, and gone from there.
  const out = G.Routing.plan([{ floor: 4, x: 52 }], lobby);
  check(out && out.goal.x === 50.5 && out.legs[out.legs.length - 1].type === "elevator",
    `leaving from tile 52 ended at ${out && out.goal.x}, not at the far shaft (50.5)`);
  // On the ground floor, past the lobby: in from its nearest end.
  const along = G.Routing.plan(lobby, [{ floor: 0, x: 80 }]);
  check(along && along.start.x === 59.5 && along.cost === 20.5, `walking to tile 80 started at ${along && along.start.x}, not the lobby's end (59.5)`);
  // A busy shaft: people in the lobby take the other one rather than queue.
  const far = G.Elevators.cars.get(G.World.transit[1].id);
  for (let i = 0; i < 30; i++) far.waiting.push({ person: { id: -1 }, floor: 0, dest: 4, direction: 1, since: 0 });
  const busy = G.Routing.plan(lobby, [{ floor: 4, x: 52 }]);
  check(busy && busy.legs.find((l) => l.type === "elevator").transitId === G.World.transit[0].id,
    "with 30 waiting at the far shaft, people still queued there");
});

// --- Building, basements and parking ----------------------------------------

test("the lobby is drawn and demolished tile by tile, and touching pieces join", () => {
  const G = newGame();
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 59);
  const money = G.World.money;
  const lobbies = () => G.World.rooms.filter((r) => r.type === "lobby");
  build(G, G.World.placeRoom("lobby", 0, 5, 1), "one tile of lobby");
  check(lobbies().length === 1 && G.roomWidth(lobbies()[0]) === 1, "a one-tile lobby wasn't built");
  build(G, G.World.placeRoom("lobby", 0, 6, 4), "more lobby to its right");
  build(G, G.World.placeRoom("lobby", 0, 2, 3), "more lobby to its left");
  check(lobbies().length === 1 && lobbies()[0].tileStart === 2 && G.roomWidth(lobbies()[0]) === 8, "the pieces didn't join into one lobby, tiles 2–9");
  build(G, G.World.placeRoom("lobby", 0, 20, 30), "a second lobby, apart");
  check(lobbies().length === 2, "a lobby with a gap between joined anyway");
  build(G, G.World.placeRoom("lobby", 0, 10, 10), "lobby filling the gap");
  check(lobbies().length === 1 && lobbies()[0].tileStart === 2 && G.roomWidth(lobbies()[0]) === 48, "filling the gap didn't make one lobby, tiles 2–49");
  check(G.World.money === money, "the lobby isn't free");
  check(!G.World.placeRoom("lobby", 1, 0, 5).ok, "a lobby was built off the ground floor");
  check(!G.World.placeRoom("lobby", 0, 55, 10).ok, "a lobby was built past the floor");
  const H = newGame();
  check(H.SaveGame.load(G.SaveGame.exportText()), "the save didn't load");
  const reloaded = H.World.rooms.filter((r) => r.type === "lobby");
  check(reloaded.length === 1 && H.roomWidth(reloaded[0]) === 48, "the lobby came back from the save a different width");
  // Demolish takes it down a tile at a time: from the middle, it splits.
  G.World.demolishAt(0, 30);
  const pieces = lobbies().map((r) => `${r.tileStart}+${G.roomWidth(r)}`).sort().join(" ");
  check(pieces === "2+28 31+19", `demolishing tile 30 left lobbies ${pieces}, not tiles 2–29 and 31–49`);
  G.World.demolishAt(0, 2);
  G.World.demolishAt(0, 49);
  const ends = lobbies().map((r) => `${r.tileStart}+${G.roomWidth(r)}`).sort().join(" ");
  check(ends === "3+27 31+18", `demolishing the end tiles left lobbies ${ends}, not tiles 3–29 and 31–48`);
  check(G.World.money === money, "demolishing lobby changed the money");
  for (let tile = 0; tile < 60; tile++) G.World.demolishAt(0, tile);
  check(lobbies().length === 0, "a lobby was left after demolishing every tile");
});

test("basements: 3★, B10 at most, the right rooms, half back", () => {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 2;
  build(G, G.World.buildFloorRun(0, 0, 19), "the ground floor");
  check(!G.World.buildFloorRun(-1, 0, 19).ok, "a basement was dug at 2★");
  G.Ratings.stars = 3;
  const money = G.World.money;
  build(G, G.World.buildFloorRun(-1, 0, 19), "B1");
  check(money - G.World.money === 20 * 400, `digging 20 tiles cost ${money - G.World.money}, expected $8,000`);
  for (let f = -2; f >= -10; f--) build(G, G.World.buildFloorRun(f, 0, 19), `B${-f}`);
  check(!G.World.buildFloorRun(-11, 0, 19).ok, "B11 was dug");
  check(G.World.placeRoom("shop", -10, 0).ok, "a shop couldn't go on B10");
  check(!G.World.placeRoom("sewing", -1, 0).ok, "a studio went underground");
  check(!G.World.placeRoom("condo", -2, 0).ok, "a condo went underground");
  check(!G.World.placeRoom("single", -3, 0).ok, "a hotel room went underground");
  check(G.World.placeRoom("parking", -4, 0).ok, "Parking couldn't go on B4");
  build(G, G.World.buildFloorRun(1, 0, 19), "1F");
  check(!G.World.placeRoom("parking", 1, 0).ok, "Parking went above ground");
  const before = G.World.money;
  G.World.demolishAt(-5, 3);
  check(G.World.money - before === 200, `demolishing a basement tile refunded ${G.World.money - before}, expected $200`);
});

test("the ground floor is for the lobby and storefronts", () => {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 4;
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 119);
  for (const type of ["sewing", "pottery", "woodwork", "jewellery", "condo", "single", "twin", "housekeeping", "security"]) {
    const refused = G.World.placeRoom(type, 0, 0);
    check(!refused.ok && /ground floor is for the lobby, shops.* on 2F or higher$/.test(refused.reason), `a ${type} on the ground floor: ${JSON.stringify(refused)}`);
    check(G.World.canPlaceRoom(type, 1, 0).ok, `a ${type} couldn't go on 2F`);
  }
  let x = 0;
  for (const type of ["lobby", "shop", "cafe", "restaurant", "snackbar", "planter", "bench", "mural", "fountain", "planterStrip"]) {
    build(G, G.World.placeRoom(type, 0, x), `a ${type} on the ground floor`);
    x += G.ROOM_TYPES[type].width;
  }

  // A tower from before the rule keeps what it has down there, and lets it.
  build(G, G.World.placeTransit("stairs", 0, 0, 1), "stairs");
  const old = { id: G.World.nextId++, type: "sewing", floor: 0, tileStart: x, status: "vacant" };
  G.World.rooms.push(old);
  G.World.emit("roomAdded", old); // so its makers are on their way
  const H = newGame();
  check(H.SaveGame.load(G.SaveGame.exportText()), "a save with a studio on the ground floor didn't load");
  const kept = H.World.rooms.find((r) => r.id === old.id);
  check(kept && kept.floor === 0, "loading a save lost its ground-floor studio");
  H.runTo(1, 12);
  check(kept && kept.status === "occupied", `an old save's ground-floor studio is ${kept && kept.status} by Tuesday noon`);
});

test("a car park nobody can get anywhere from says so", () => {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  G.World.buildFloorRun(0, 0, 59);
  G.World.buildFloorRun(-1, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeRoom("parking", -1, 20), "a car park");
  const carPark = room(G, "parking");
  check(/build one/.test(G.Parking.warning(carPark) || ""), `with no storefront, the warning reads: ${G.Parking.warning(carPark)}`);
  build(G, G.World.placeRoom("shop", 0, 40), "a shop");
  check(/can be reached from here/.test(G.Parking.warning(carPark) || ""), `cut off, the warning reads: ${G.Parking.warning(carPark)}`);
  build(G, G.World.placeTransit("stairs", 50, -1, 0), "stairs");
  check(G.Parking.warning(carPark) === null, `connected, the car park still warns: ${G.Parking.warning(carPark)}`);
});

// A wide ground floor: a lobby at the left, a car park under it, a shop a
// short walk along, and another about 180 tiles from the lobby and from
// the car park, past the limit of 100.
function wideTower() {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = -1; f <= 0; f++) G.World.buildFloorRun(f, 0, 239);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 24, -1, 0), "stairs to B1");
  build(G, G.World.placeRoom("parking", -1, 30), "a car park");
  build(G, G.World.placeRoom("shop", 0, 36), "a near shop");
  build(G, G.World.placeRoom("shop", 0, 200), "a far shop");
  const [near, far] = G.World.rooms.filter((r) => r.type === "shop");
  return { G, near, far };
}

test("visitors don't set off for a place that's too far", () => {
  const { G, near, far } = wideTower();
  const came = { near: { walkIn: 0, driver: 0 }, far: { walkIn: 0, driver: 0 } };
  let farSpaces = 0;
  const addShopper = G.People.addShopper.bind(G.People);
  G.People.addShopper = (shop, budget, parked) => {
    came[shop === far ? "far" : "near"][parked ? "driver" : "walkIn"]++;
    return addShopper(shop, budget, parked);
  };
  G.runTo(1, 0);
  for (const kind of [came.near, came.far]) kind.walkIn = kind.driver = 0;
  const carPark = room(G, "parking");
  for (let minute = 0; minute < 19 * 60; minute += 5) {
    G.run(5);
    farSpaces += G.Parking.drivers(carPark).filter((p) => p.room === far).length;
  }
  check(G.Shops.isOpen(near) && G.Shops.isOpen(far), "the shops aren't both open at 7pm on Tuesday");
  check(came.near.walkIn > 0 && came.near.driver > 0, `the near shop got ${came.near.walkIn} walk-ins and ${came.near.driver} drivers`);
  check(came.far.walkIn === 0 && came.far.driver === 0, `the far shop got ${came.far.walkIn} walk-ins and ${came.far.driver} drivers`);
  check(farSpaces === 0, "a driver for the far shop took a space");
  check(G.Shops.shoppersFor(far) === 0, "the far shop has shoppers");
  check(G.Shops.reputation(far) === 1, `staying away moved the far shop's reputation to ${G.Shops.reputation(far)}`);
  const stayed = G.Shops.stayedAwayToday(far);
  check(stayed > 0, "nobody was counted as staying away from the far shop");
  check(G.Shops.stayedAwayToday(near) === 0, `${G.Shops.stayedAwayToday(near)} stayed away from the near shop`);
  // The count is today's, and isn't saved.
  const H = newGame();
  check(H.SaveGame.load(G.SaveGame.exportText()), "the save didn't load");
  check(H.World.rooms.every((r) => H.Shops.stayedAwayToday(r) === 0), "the count of who stayed away was saved");
  G.runTo(2, 1);
  check(G.Shops.stayedAwayToday(far) === 0, "yesterday's count of who stayed away is still showing");
});

test("an elevator queue can put a place too far for the time being", () => {
  const G = shopTower();
  const shop = room(G, "shop");
  G.runTo(1, 13);
  check(G.Shops.isOpen(shop), "the shop isn't open at 1pm");
  const car = G.Elevators.cars.get(G.World.transit[0].id);
  // One walk-in is due now, with the queue as given.
  const due = (waiting) => {
    G.People.list = G.People.list.filter((p) => p.role !== "shopper");
    car.riders = [];
    car.waiting = [];
    for (let i = 0; i < waiting; i++) car.waiting.push({ person: { id: -1 }, floor: 0, dest: 6, direction: 1, since: 0 });
    shop.nextShopperAt = G.Clock.totalMinutes;
    shop.nextDriverAt = Infinity;
    G.Shops.update();
    return G.Shops.shoppersFor(shop);
  };
  const before = G.Shops.stayedAwayToday(shop);
  check(due(60) === 0 && G.Shops.stayedAwayToday(shop) === before + 1, "with 60 waiting for the elevator, a walk-in still set off");
  check(shop.nextShopperAt > G.Clock.totalMinutes, "the next walk-in isn't timed as usual");
  check(due(0) === 1, "with the queue gone, nobody set off");
});

// --- The Snack Bar (milestone 14) -------------------------------------------

// The plan's test tower: a lobby, two shops with a Snack Bar between them,
// a car park on B1, condos (one right over the Snack Bar), and hotel rooms
// with Housekeeping. (Makers and a full café have their own tower, below.)
function snackTower(seed = 1) {
  const G = newGame(seed);
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = -1; f <= 6; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("elevator", 24, -1, 6), "an elevator");
  build(G, G.World.placeTransit("stairs", 28, -1, 0), "stairs to B1");
  build(G, G.World.placeTransit("stairs", 28, 0, 1), "stairs to 1F");
  build(G, G.World.placeRoom("parking", -1, 40), "a car park");
  build(G, G.World.placeRoom("shop", 0, 32), "a shop");
  build(G, G.World.placeRoom("snackbar", 0, 42), "a Snack Bar");
  build(G, G.World.placeRoom("shop", 0, 50), "a second shop");
  build(G, G.World.placeRoom("condo", 1, 42), "a condo over the Snack Bar");
  build(G, G.World.placeRoom("condo", 5, 32), "a condo");
  build(G, G.World.placeRoom("condo", 5, 48), "a condo");
  build(G, G.World.placeRoom("condo", 5, 64), "a condo");
  for (let x = 32; x < 92; x += 6) build(G, G.World.placeRoom("single", 6, x), "a Single");
  build(G, G.World.placeRoom("housekeeping", 6, 92), "Housekeeping");
  return G;
}

test("the Snack Bar unlocks at 3★ and goes where storefronts go, basements included", () => {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 2;
  build(G, G.World.buildFloorRun(0, 0, 59), "the ground floor");
  const locked = G.World.placeRoom("snackbar", 0, 0);
  check(!locked.ok && /Snack Bars unlock at 3★/.test(locked.reason), `at 2★ a Snack Bar: ${JSON.stringify(locked)}`);
  G.Ratings.stars = 3;
  build(G, G.World.buildFloorRun(-1, 0, 59), "B1");
  const money = G.World.money;
  build(G, G.World.placeRoom("snackbar", 0, 0), "a Snack Bar");
  check(money - G.World.money === 10000, `a Snack Bar cost ${money - G.World.money}, expected $10,000`);
  build(G, G.World.placeRoom("snackbar", -1, 0), "a Snack Bar on B1");
  const before = G.World.money;
  G.World.demolishAt(-1, 3);
  check(G.World.money - before === 5000, `demolishing a Snack Bar refunded ${G.World.money - before}, expected $5,000`);
});

test("shoppers stop for a snack after a shop next door (not one far away), and drivers come too", () => {
  const G = snackTower();
  const snackBar = room(G, "snackbar");
  let shopCheckouts = 0;
  const kinds = { walkIn: 0, driver: 0, afterShop: 0 };
  let afterShopMood = 0;
  const checkout = G.Shops.checkout.bind(G.Shops);
  G.Shops.checkout = (p) => {
    if (p.room.type === "shop") shopCheckouts++;
    return checkout(p);
  };
  const arrived = G.Shops.onShopperArrived.bind(G.Shops);
  G.Shops.onShopperArrived = (p, felt) => {
    arrived(p, felt);
    if (p.room !== snackBar) return;
    if (p.afterShop) {
      kinds.afterShop++;
      afterShopMood += p.mood;
    } else kinds[p.parking ? "driver" : "walkIn"]++;
  };
  G.runTo(1, 0);
  shopCheckouts = 0;
  afterShopMood = 0;
  for (const kind in kinds) kinds[kind] = 0;
  G.runTo(2, 0); // a whole Tuesday
  const share = kinds.afterShop / shopCheckouts;
  check(share > 0.2 && share < 0.45, `${kinds.afterShop} of ${shopCheckouts} shoppers stopped for a snack, expected about 1 in 3`);
  check(afterShopMood / kinds.afterShop > 0.95, `shoppers from next door spent ${Math.round((100 * afterShopMood) / kinds.afterShop)}% of their budget, not all of it`);
  check(kinds.walkIn >= 20 && kinds.walkIn <= 45, `${kinds.walkIn} walk-ins on a weekday, expected about 30 (every 20 minutes, 10am–8:30pm)`);
  check(kinds.driver > 0, "no drivers came to the Snack Bar");
  check(snackBar.salesYesterday >= 300 && snackBar.salesYesterday <= 1200, `the Snack Bar took ${snackBar.salesYesterday} on a weekday`);

  // Three floors up from the shops, it's no short detour.
  const H = newGame();
  H.money(1e8);
  H.Ratings.stars = 3;
  for (let f = 0; f <= 3; f++) H.World.buildFloorRun(f, 0, 79);
  build(H, H.World.placeRoom("lobby", 0, 0), "a lobby");
  build(H, H.World.placeTransit("elevator", 24, 0, 3), "an elevator");
  build(H, H.World.placeRoom("shop", 0, 32), "a shop");
  build(H, H.World.placeRoom("shop", 0, 50), "a second shop");
  build(H, H.World.placeRoom("snackbar", 3, 32), "a Snack Bar up on 4F");
  const far = room(H, "snackbar");
  H.runTo(1, 20);
  check(H.Shops.isOpen(far) && H.Shops.weekAverage(far) === null, "the far Snack Bar isn't open on its first full day");
  check(H.SnackBars.afterShopToday(far) === 0, `${H.SnackBars.afterShopToday(far)} shoppers went three floors up for a snack`);
  check(H.Shops.takingsToday() > 0 && far.till > 0, "nobody bought anything in the tower with a far Snack Bar");
});

test("makers eat at a Snack Bar only when the café is full, then go back to work", () => {
  // 92 makers on 2F–7F, and a café and a Snack Bar on 2F by the elevator.
  // The café seats 24, and its lunch crowd from outside takes some of those.
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 6; f++) G.World.buildFloorRun(f, 0, 95);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("elevator", 24, 0, 6), "an elevator");
  build(G, G.World.placeRoom("cafe", 1, 28), "a café");
  build(G, G.World.placeRoom("snackbar", 1, 40), "a Snack Bar");
  for (let x = 48; x < 96; x += 8) build(G, G.World.placeRoom("sewing", 1, x), "a studio");
  for (let f = 2; f <= 6; f++) {
    for (let x = 28; x < 92; x += 8) build(G, G.World.placeRoom("sewing", f, x), "a studio");
  }
  const snackBar = room(G, "snackbar");
  const cafe = room(G, "cafe");
  const picks = [];
  const pick = G.Cafes.pick.bind(G.Cafes);
  G.Cafes.pick = (p) => {
    const full = !G.Shops.isOpen(cafe) || G.Cafes.seated(cafe) >= G.CAFE_SEATS;
    const chosen = pick(p);
    picks.push({ chosen, full });
    return chosen;
  };
  G.runTo(1, 10);
  const eating = new Map(); // maker -> minutes at the Snack Bar today
  const leftEarly = new Set(); // ...who headed back to work before their break was over
  for (let t = 0; t < 6 * 60; t++) {
    G.run(1);
    for (const p of G.People.list) {
      if (p.role !== "maker" || p.lunchCafe !== snackBar) continue;
      if (p.state === "eating") eating.set(p, (eating.get(p) || 0) + 1);
      const minute = G.Clock.totalMinutes % G.MINUTES_PER_DAY;
      if (eating.has(p) && p.route && p.target === "room" && minute < p.lunchAt + p.lunchMinutes) leftEarly.add(p);
    }
  }
  const toSnackBar = picks.filter((x) => x.chosen === snackBar);
  check(picks.some((x) => x.chosen === cafe), "no maker ate at the café");
  check(toSnackBar.length > 0, "no maker ate at the Snack Bar when the café was full");
  check(toSnackBar.every((x) => x.full), `${toSnackBar.filter((x) => !x.full).length} makers chose the Snack Bar while the café had a seat`);
  const longest = Math.max(...eating.values());
  check(longest <= 16, `a maker sat at the Snack Bar for ${longest} minutes, expected 10–15`);
  check(leftEarly.size > 0, "no maker headed back to their studio before their break was over (as they'd stay at a café)");
});

test("a maker queueing for lunch with half their break gone eats at their desk", () => {
  // Makers on 2F, with (or without) a café on 4F, and an elevator that
  // stops at 10am: their queue for lunch never moves.
  for (const withCafe of [true, false]) {
    const what = withCafe ? "for the café" : "to go out";
    const G = newGame();
    G.money(1e8);
    G.Ratings.stars = 2;
    for (let f = 0; f <= 3; f++) G.World.buildFloorRun(f, 0, 59);
    build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
    build(G, G.World.placeTransit("elevator", 24, 0, 3), "an elevator");
    if (withCafe) build(G, G.World.placeRoom("cafe", 3, 28), "a café");
    build(G, G.World.placeRoom("sewing", 1, 28), "a studio");
    build(G, G.World.placeRoom("sewing", 1, 36), "a second studio");
    G.runTo(1, 10);
    const makers = G.People.list.filter((p) => p.role === "maker");
    check(makers.length === 4 && makers.every((p) => p.state === "inRoom"), `the makers aren't all at work by 10am on Tuesday`);
    if (withCafe) check(G.Shops.isOpen(room(G, "cafe")), "the café isn't open by 10am");
    G.Elevators.update = () => {};
    const gaveUpAt = new Map();
    for (let t = 0; t < 6 * 60; t++) {
      G.run(1);
      for (const p of makers) if (p.lunchDoneAt != null && !gaveUpAt.has(p)) gaveUpAt.set(p, G.Clock.minuteOfDay);
    }
    check(gaveUpAt.size === makers.length, `${gaveUpAt.size} of ${makers.length} makers queueing ${what} gave up`);
    for (const [p, minute] of gaveUpAt) {
      const half = p.lunchAt + p.lunchMinutes / 2;
      check(minute >= half && minute <= half + 1, `a maker queueing ${what} gave up ${Math.round(minute - p.lunchAt)} minutes into a ${Math.round(p.lunchMinutes)}-minute break`);
    }
    check(makers.every((p) => p.state === "inRoom" && !p.route), `makers who gave up ${what} aren't back at work at 4pm`);
    check(G.Elevators.cars.values().next().value.waiting.length === 0, `someone's still queueing ${what} at 4pm`);
    check(G.popups.some((text) => /Lunch at the desk/.test(text)), "nothing says the makers ate at their desks");
  }
});

test("makers take lunch any time from 10:30am to 3pm, a new time each day", () => {
  // 34 makers on 2F, with a café beside them.
  const G = newGame();
  G.money(1e8);
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 179);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 24, 0, 1), "stairs");
  build(G, G.World.placeRoom("cafe", 1, 28), "a café");
  for (let x = 40; x < 176; x += 8) build(G, G.World.placeRoom("sewing", 1, x), "a studio");
  G.runTo(1, 1);
  const makers = G.People.list.filter((p) => p.role === "maker");
  const starts = (p) => p.lunchAt / 60;
  const monday = new Map(makers.map((p) => [p, p.lunchAt]));
  G.runTo(2, 1);
  const changed = makers.filter((p) => p.lunchAt !== monday.get(p)).length;
  check(changed === makers.length, `${makers.length - changed} of ${makers.length} makers kept the same lunch time from one day to the next`);
  const all = [];
  for (let day = 2; day < 7; day++) {
    G.runTo(day, 1);
    all.push(...makers.map(starts));
  }
  check(all.every((h) => h >= 10.5 && h <= 15), `a lunch break started at ${Math.min(...all).toFixed(2)}–${Math.max(...all).toFixed(2)}h, outside 10:30am–3pm`);
  check(all.filter((h) => h < 11.5).length > all.length / 6 && all.filter((h) => h > 13.5).length > all.length / 6,
    "lunch breaks don't spread across the whole window, before 11:30am and after 1:30pm included");
  // Lunch still happens: makers sit down at the café on Tuesday, early and late.
  G.runTo(8, 9);
  const ate = new Set();
  for (let t = 0; t < 7 * 60; t++) {
    G.run(1);
    for (const p of makers) if (p.state === "eating") ate.add(p);
  }
  check(ate.size >= makers.length / 2, `only ${ate.size} of ${makers.length} makers ate at the café on Tuesday`);
});

test("residents at weekends and hotel guests any day come down for lunch", () => {
  const G = snackTower();
  const snackBar = room(G, "snackbar");
  const seen = new Set();
  const byDay = { resident: [0, 0, 0, 0, 0, 0, 0], guest: [0, 0, 0, 0, 0, 0, 0] };
  const eating = new Map();
  for (let t = 0; t < 7 * G.MINUTES_PER_DAY; t++) {
    G.run(1);
    for (const p of G.People.list) {
      if (p.snackRoom !== snackBar || p.state !== "eating") continue;
      const key = `${p.id}:${G.Clock.day}`;
      eating.set(key, (eating.get(key) || 0) + 1);
      if (seen.has(key)) continue;
      seen.add(key);
      byDay[p.role][G.Clock.day % 7]++;
    }
  }
  const weekday = (counts) => counts.slice(0, 5).reduce((a, b) => a + b, 0);
  const weekend = (counts) => counts[5] + counts[6];
  check(weekday(byDay.resident) === 0, `residents came down for a snack on weekdays: ${byDay.resident}`);
  check(weekend(byDay.resident) > 0, "no resident came down for a snack at the weekend");
  check(weekday(byDay.guest) + weekend(byDay.guest) > 0, "no hotel guest came down for a snack all week");
  check(Math.max(...eating.values()) <= 16, `someone sat at the Snack Bar for ${Math.max(...eating.values())} minutes, expected 10–15`);
  check(snackBar.status === "occupied", "a busy Snack Bar closed at its first weekly review");
});

test("a Snack Bar is noisy 10am–9pm, every day, evenings included", () => {
  const G = snackTower();
  const condo = G.World.rooms.find((r) => r.type === "condo" && r.floor === 1);
  const at = (day, hour) => {
    G.runTo(day, hour);
    return G.Stress.noiseAt(condo);
  };
  check(at(5, 9.75) === 0, "the condo over the Snack Bar heard noise at 9:45am on Saturday");
  check(at(5, 10.5) === 1, "the condo over the Snack Bar heard no noise at 10:30am on Saturday");
  check(at(5, 20.75) === 1, "the condo over the Snack Bar heard no noise at 8:45pm on Saturday");
  check(at(5, 21.5) === 0, "the condo over the Snack Bar still heard noise at 9:30pm");
  check(G.Stress.noiseAt(condo, "working") === 1 && G.Stress.noiseAt(condo, "evening") === 1,
    "the condo's readout should show the Snack Bar's noise both in working hours and in the evening");
});

test("a quiet Snack Bar closes at the weekly review", () => {
  const G = snackTower();
  const snackBar = room(G, "snackbar");
  G.runTo(1, 12);
  check(snackBar.status === "occupied", "the Snack Bar isn't open by Tuesday noon");
  snackBar.weekDays = 3;
  snackBar.weekSales = 3 * 150; // $150 a day, under the $200 line
  G.Shops.weeklyReview();
  check(snackBar.status === "vacant", "a Snack Bar taking $150 a day didn't close");
  check(G.popups.includes("Closed: too few customers"), `no "Closed: too few customers" message (got ${G.popups.slice(-3)})`);
  G.run(30);
  check(!G.People.list.some((p) => p.room === snackBar), "customers or the keeper are still in a Snack Bar that closed half an hour ago");
});

test("closing a Snack Bar or restaurant moves only those eating there", () => {
  // Someone who had a snack at lunch still points at the Snack Bar at
  // dinner, and someone who dined last night still points at the
  // restaurant at lunch. Neither counts as seated there, nor is sent back
  // to their seat (to pay again) when it closes.
  const G = snackTower();
  build(G, G.World.placeRoom("restaurant", 0, 60), "a restaurant");
  const snackBar = room(G, "snackbar");
  const restaurant = room(G, "restaurant");
  G.runTo(5, 19.5); // Saturday evening
  const [A, B] = G.People.list.filter((p) => p.role === "resident" && p.state === "inRoom");
  const sitAt = (p, target, place) => {
    p.state = "eating";
    p.target = target;
    p.route = null;
    p.floor = place.floor;
    p.x = place.tileStart + 1;
    p.idleUntil = G.Clock.totalMinutes + 60;
  };
  Object.assign(A, { snackRoom: snackBar, snackDay: G.Clock.day, snackDoneAt: 0, dinnerRoom: restaurant, dinnerDay: G.Clock.day });
  sitAt(A, "restaurant", restaurant); // at dinner, after a snack at lunch
  Object.assign(B, { dinnerRoom: restaurant, dinnerDay: G.Clock.day - 1, snackRoom: snackBar, snackDay: G.Clock.day, snackDoneAt: G.Clock.totalMinutes + 60 });
  sitAt(B, "snack", snackBar); // at the Snack Bar, after dinner out last night
  check(G.SnackBars.snackersAt(snackBar) === 1, `the Snack Bar counts ${G.SnackBars.snackersAt(snackBar)} residents, expected 1 (not the one at dinner)`);
  check(G.Restaurants.dinersAt(restaurant) === 1, `the restaurant counts ${G.Restaurants.dinersAt(restaurant)} residents, expected 1 (not the one at the Snack Bar)`);
  G.World.demolishAt(0, 44);
  check(A.state === "eating" && A.target === "restaurant", `demolishing the Snack Bar moved a resident at dinner (${A.state}, ${A.target})`);
  check(B.state !== "eating", "a resident eating at the demolished Snack Bar stayed sat there");
  sitAt(B, "snack", { floor: 0, tileStart: 42 });
  G.World.demolishAt(0, 64);
  check(A.state !== "eating", "a resident at dinner in the demolished restaurant stayed sat there");
  check(B.state === "eating" && B.target === "snack", `demolishing the restaurant moved someone eating elsewhere (${B.state}, ${B.target})`);
});

test("a save reloads with someone mid-snack, and plays on the same", () => {
  const G = snackTower();
  const snackBar = room(G, "snackbar");
  G.runTo(5, 11.5); // Saturday lunchtime
  const snacking = () => G.People.list.find((p) => p.snackRoom === snackBar && p.state === "eating");
  for (let t = 0; t < 180 && !snacking(); t++) G.run(1);
  const P = snacking();
  check(P, "nobody was having a snack on Saturday lunchtime");
  if (!P) return;
  const strip = (text) => {
    const data = JSON.parse(text);
    delete data.savedAt;
    return JSON.stringify(data);
  };
  const text = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(text), "the save didn't load");
  const Q = H.People.list.find((p) => p.id === P.id);
  check(Q && Q.state === "eating" && Q.snackRoom === H.World.rooms.find((r) => r.id === snackBar.id),
    "the reloaded snacker isn't eating at the Snack Bar");
  check(strip(H.SaveGame.exportText()) === strip(text), "the reloaded game saves differently from the original");
  G.reseed(42);
  H.reseed(42);
  G.run(60);
  H.run(60);
  check(strip(H.SaveGame.exportText()) === strip(G.SaveGame.exportText()), "after an hour the reloaded game had drifted from the original");
  check(Q.state !== "eating", "the reloaded snacker was still eating an hour later");
});

// --- Decorations, staff lifts, parking and rent (milestone 14b) -------------

test("a decoration keeps noise apart on its floor, and shafts go through it", () => {
  const G = newGame();
  G.money(1e7);
  for (let f = 0; f <= 2; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeRoom("woodwork", 1, 10), "a woodwork studio, 10–21");
  build(G, G.World.placeRoom("bench", 1, 22), "a bench beside it, at 1★"); // unlocked from the start
  build(G, G.World.placeRoom("condo", 1, 26), "a condo beyond the bench");
  build(G, G.World.placeRoom("condo", 2, 6), "a condo above the studio");
  build(G, G.World.placeRoom("planterStrip", 2, 22, 4), "a planter strip beside that one");
  const studio = room(G, "woodwork");
  const [beside, above] = G.World.rooms.filter((r) => r.type === "condo");
  G.World.setRoomStatus(studio, "occupied");
  check(G.Stress.noiseAt(beside, "working") === 0, `a condo with a bench between it and a woodwork studio gets noise ${G.Stress.noiseAt(beside, "working")}`);
  check(G.Stress.noiseAt(above, "working") === 3, `the condo above the studio gets noise ${G.Stress.noiseAt(above, "working")}, expected 3`);

  // Stairs and an elevator go through decorations, as through the lobby.
  build(G, G.World.placeTransit("stairs", 22, 1, 2), "stairs through the bench");
  build(G, G.World.placeRoom("fountain", 0, 44), "a fountain");
  build(G, G.World.placeTransit("elevator", 46, 0, 2), "an elevator through the fountain");

  // Not in a basement, even at 3★.
  G.Ratings.stars = 3;
  build(G, G.World.buildFloorRun(-1, 0, 19), "B1");
  const below = G.World.placeRoom("planter", -1, 4);
  check(!below.ok && /above ground/.test(below.reason), `a planter in a basement: ${JSON.stringify(below)}`);

  // Half back: of a fountain's $40,000, and of what a planter strip cost.
  const strip = room(G, "planterStrip");
  check(G.roomWidth(strip) === 4 && G.roomCost(strip) === 20000, `a 4-tile planter strip is ${G.roomWidth(strip)} tiles for $${G.roomCost(strip)}`);
  let money = G.World.money;
  G.World.demolishAt(0, 44);
  check(G.World.money - money === 20000, `demolishing a fountain refunded ${G.World.money - money}`);
  money = G.World.money;
  G.World.demolishAt(2, 25);
  check(G.World.money - money === 10000, `demolishing a 4-tile planter strip refunded ${G.World.money - money}`);
});

// A tower with a staff lift right by the lobby, and the public elevator
// out at the far end: Housekeeping, a Security office and a studio up on
// 10F, hotel rooms on 5F.
function staffLiftTower() {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 10; f++) G.World.buildFloorRun(f, 0, 79);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("staffLift", 20, 0, 10), "a staff lift");
  build(G, G.World.placeTransit("elevator", 70, 0, 10), "an elevator");
  build(G, G.World.placeRoom("housekeeping", 10, 22), "Housekeeping");
  build(G, G.World.placeRoom("sewing", 10, 30), "a studio");
  build(G, G.World.placeRoom("security", 10, 38), "a Security office");
  for (let x = 22; x < 46; x += 6) build(G, G.World.placeRoom("single", 5, x), "a Single");
  return G;
}

test("a housekeeper leaves a room to a free colleague who's closer", () => {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 199);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 20, 0, 1), "stairs");
  build(G, G.World.placeRoom("housekeeping", 1, 30), "the near Housekeeping");
  build(G, G.World.placeRoom("housekeeping", 1, 180), "the far Housekeeping");
  build(G, G.World.placeRoom("single", 1, 40), "a Single");
  build(G, G.World.placeRoom("single", 1, 48), "another Single");
  const [near, far] = G.World.rooms.filter((r) => r.type === "housekeeping");
  const [single, second] = G.World.rooms.filter((r) => r.type === "single");
  G.runTo(2, 11);
  const staffOf = (office) => G.People.list.filter((p) => p.role === "housekeeper" && p.room === office);
  check(staffOf(near).length === 2 && staffOf(far).length === 2, "the housekeepers haven't moved in");
  for (const person of [...staffOf(near), ...staffOf(far)]) {
    person.job = null;
    person.cleaningAt = null;
    person.state = "inRoom";
    person.route = null;
    person.floor = 1;
    person.x = person.room.tileStart + 4;
  }
  single.needsCleaning = true;
  second.needsCleaning = false;
  const [farOne] = staffOf(far);
  check(G.Housekeeping.pick(farOne) === null, "someone from the far office took a room the near one is free to clean");
  check(G.Housekeeping.pick(staffOf(near)[0]) === single, "the near office left the room beside it");
  // With everyone nearer busy, or gone home, the far office still comes.
  for (const person of staffOf(near)) person.job = second;
  check(G.Housekeeping.pick(farOne) === single, "with the near office busy, nobody came from the far one");
  for (const person of staffOf(near)) Object.assign(person, { job: null, state: "offsite" });
  check(G.Housekeeping.pick(farOne) === single, "with the near office away, nobody came from the far one");
});

test("housekeepers and guards ride a staff lift, and nobody else does", () => {
  const G = staffLiftTower();
  const [lift, elevator] = G.World.transit;
  const rode = { [lift.id]: new Set(), [elevator.id]: new Set() };
  let mostAboard = 0;
  const onBoard = G.People.onBoard.bind(G.People);
  G.People.onBoard = (person) => {
    for (const car of G.Elevators.cars.values()) {
      if (car.riders.some((r) => r.person === person)) rode[car.transit.id].add(person.role);
    }
    mostAboard = Math.max(mostAboard, G.Elevators.cars.get(lift.id).riders.length);
    return onBoard(person);
  };
  // Monday to Tuesday night: movers, the commute, guests and cleaning,
  // and the guards' night shift.
  for (const single of G.World.rooms.filter((r) => r.type === "single")) single.needsCleaning = true;
  G.runTo(1, 21);
  const staff = [...rode[lift.id]].sort().join(",");
  check(staff === "guard,housekeeper", `the staff lift carried: ${staff || "nobody"}`);
  check(rode[elevator.id].has("maker") && rode[elevator.id].has("guest"), `the public elevator carried: ${[...rode[elevator.id]]}`);
  check(mostAboard <= 4, `the staff lift's car held ${mostAboard}, more than 4`);
  const used = G.Elevators.staffToday(lift);
  check(used.housekeepers === 2 && used.guards === 2, `today the staff lift says ${used.housekeepers} housekeepers and ${used.guards} guards used it`);
  check(G.World.rooms.filter((r) => r.type === "single").some((r) => !r.needsCleaning), "no hotel room was cleaned");

  // Staff take the public elevator when it's the quicker way; nobody else
  // ever plans a staff lift, even right beside them.
  const shaft = (route) => route.legs.filter((l) => l.type === "elevator").map((l) => l.transitId).join(",");
  const farEnd = G.Routing.plan([{ floor: 0, x: 72 }], [{ floor: 10, x: 74 }], { staff: true });
  check(shaft(farEnd) === String(elevator.id), "a housekeeper at the far end didn't take the public elevator beside them");
  const byLift = G.Routing.plan([{ floor: 0, x: 20.5 }], [{ floor: 10, x: 21 }]);
  check(shaft(byLift) === String(elevator.id), "someone who isn't staff planned a trip on the staff lift");
  check(G.Routing.isReachable(room(G, "housekeeping")), "Housekeeping, reached by the staff lift, counts as unreachable");

  // A staff lift no service room's staff can get to says so.
  check(G.Elevators.staffCanReach(lift), "the staff lift by Housekeeping says no staff can reach it");
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 100, 105);
  build(G, G.World.placeTransit("staffLift", 102, 0, 1), "a staff lift off on its own");
  check(!G.Elevators.staffCanReach(G.World.transit[2]), "a staff lift nobody can reach doesn't say so");
});

test("staff lifts: 2★, $10,000 + $500 a floor, $500 a day, 2 tiles", () => {
  const G = newGame();
  G.money(1e6);
  for (let f = 0; f <= 6; f++) G.World.buildFloorRun(f, 0, 39);
  const locked = G.World.placeTransit("staffLift", 10, 0, 4);
  check(!locked.ok && /unlock at 2★/.test(locked.reason), `a staff lift at 1★: ${JSON.stringify(locked)}`);
  G.Ratings.stars = 2;
  let money = G.World.money;
  build(G, G.World.placeTransit("staffLift", 10, 0, 4), "a staff lift, 1F–5F");
  check(money - G.World.money === 12500, `a 5-floor staff lift cost ${money - G.World.money}, expected $12,500`);
  build(G, G.World.placeTransit("stairs", 12, 0, 1), "stairs right beside it: it's 2 tiles wide");
  const lift = G.World.transit[0];
  money = G.World.money;
  build(G, G.World.extendElevator(lift, 0, 6), "the staff lift, extended to 7F");
  check(money - G.World.money === 1000, `extending a staff lift 2 floors cost ${money - G.World.money}`);
  check(G.World.elevatorToExtend(10, 7, 7) === undefined && G.World.elevatorToExtend(10, 7, 7, "staffLift") === lift,
    "an elevator drag would extend the staff lift, or a staff lift drag wouldn't");
  G.Economy.lastTallyDay = 1;
  money = G.World.money;
  G.Economy.tally();
  check(money - G.World.money === 500, `a staff lift's upkeep was ${money - G.World.money}, expected $500`);
});

test("car parks are priced per bay, and an old one keeps its size and price", () => {
  const G = newGame();
  G.money(1e7);
  G.Ratings.stars = 3;
  G.World.buildFloorRun(0, 0, 59);
  G.World.buildFloorRun(-1, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  check(!G.World.placeRoom("parking", -1, 0, 6).ok, "a car park of a bay and a half was built");
  let money = G.World.money;
  build(G, G.World.placeRoom("parking", -1, 0, 8), "2 bays of parking");
  const carPark = room(G, "parking");
  check(G.parkingSpaces(carPark) === 10, `2 bays have ${G.parkingSpaces(carPark)} spaces, expected 10`);
  check(money - G.World.money === 50000, `2 bays cost ${money - G.World.money}, expected $50,000`);
  money = G.World.money;
  G.World.demolishAt(-1, 3);
  check(G.World.money - money === 25000, `demolishing 2 bays refunded ${G.World.money - money}, expected $25,000`);

  // A car park from before (no width or price of its own): 16 tiles and
  // 20 spaces, and half its $20,000 back.
  const old = { id: G.World.nextId++, type: "parking", floor: -1, tileStart: 20, status: null };
  G.World.rooms.push(old);
  G.World.version++;
  check(G.roomWidth(old) === 16 && G.parkingSpaces(old) === 20, `an old car park is ${G.roomWidth(old)} tiles with ${G.parkingSpaces(old)} spaces`);
  check(G.World.roomAt(-1, 35) === old && !G.World.roomAt(-1, 36), "an old car park doesn't cover its 16 tiles");
  money = G.World.money;
  G.World.demolishAt(-1, 25);
  check(G.World.money - money === 10000, `demolishing an old car park refunded ${G.World.money - money}, expected $10,000`);
});

// A row of studios, a condo and Singles on 2F, up the stairs from the
// lobby, everyone moved in.
function rentTower() {
  const G = newGame();
  G.money(1e7);
  G.Ratings.stars = 2;
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs to 2F");
  build(G, G.World.placeRoom("sewing", 1, 20), "studio A");
  build(G, G.World.placeRoom("sewing", 1, 28), "studio B");
  build(G, G.World.placeRoom("sewing", 1, 36), "studio C");
  build(G, G.World.placeRoom("condo", 1, 44), "a condo");
  build(G, G.World.placeRoom("single", 1, 60), "a Single");
  build(G, G.World.placeRoom("single", 1, 66), "another Single");
  G.runTo(1, 12); // Tuesday noon: everyone's moved in
  const [A, B, C] = G.World.rooms.filter((r) => r.type === "sewing");
  return { G, A, B, C, condo: room(G, "condo") };
}

test("rent levels: studios pay and put up with stress by their level", () => {
  const { G, A, B, C } = rentTower();
  check([A, B, C].every((r) => r.status === "occupied"), "the studios should be occupied by Tuesday noon");
  G.Economy.setRentLevel(A, "low");
  G.Economy.setRentLevel(B, "high");
  for (const r of [A, B, C]) r.rentOwed = 0;
  G.Economy.lastTallyDay = 2;
  G.Economy.tally();
  check(Math.abs(A.rentOwed - (11200 * 0.8) / 7) < 1e-6, `a day's rent at Low is ${A.rentOwed}, expected 80%`);
  check(Math.abs(B.rentOwed - (11200 * 1.25) / 7) < 1e-6, `a day's rent at High is ${B.rentOwed}, expected 125%`);
  check(Math.abs(C.rentOwed - 11200 / 7) < 1e-6, `a day's rent at Normal is ${C.rentOwed}`);

  // At the review: stress 70 is fine at Low, not at Normal; 60 is too
  // much at High.
  for (const p of G.People.list) if (p.room === A || p.room === C) p.stress = 70;
  for (const p of G.People.list) if (p.room === B) p.stress = 60;
  G.Stress.weeklyReview();
  check(A.status === "occupied", "makers at stress 70 left a studio at Low rent (their line is 75)");
  check(B.status === "vacant", "makers at stress 60 stayed in a studio at High rent (their line is 55)");
  check(C.status === "vacant", "makers at stress 70 stayed in a studio at Normal rent");
  check(G.Stress.band(70) === "red", "stress 70 should still show red");
});

test("a condo sells and refunds at its level, and keeps its owners' line", () => {
  const G = newGame();
  G.money(1e6);
  for (let f = 0; f <= 1; f++) G.World.buildFloorRun(f, 0, 59);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs to 2F");
  build(G, G.World.placeRoom("condo", 1, 20), "a condo");
  const condo = room(G, "condo");
  G.Economy.setRentLevel(condo, "low");
  G.World.setRoomStatus(condo, "movingIn");
  let money = G.World.money;
  G.Economy.onArrived(condo);
  check(G.World.money - money === 24000, `a condo at Low sold for ${G.World.money - money}, expected $24,000`);
  G.Economy.setRentLevel(condo, "high"); // for the next sale
  G.People.moveIn(condo);
  for (const p of G.People.list) {
    p.movingIn = false;
    p.state = "inRoom";
    p.stress = 70;
  }
  G.Stress.weeklyReview();
  check(condo.status === "occupied", "owners who bought at Low (line 75) left at stress 70 after the level went up");
  for (const p of G.People.list) p.stress = 80;
  money = G.World.money;
  G.Stress.weeklyReview();
  check(condo.status === "vacant" && money - G.World.money === 24000, `the condo refunded ${money - G.World.money}, expected the $24,000 paid`);
  G.World.setRoomStatus(condo, "movingIn");
  money = G.World.money;
  G.Economy.onArrived(condo);
  check(G.World.money - money === 37500, `the next sale, at High, paid ${G.World.money - money}, expected $37,500`);

  // A condo sold before rent levels refunds its full $30,000.
  delete condo.soldFor;
  delete condo.soldAtLevel;
  money = G.World.money;
  G.Economy.moveOut(condo);
  check(money - G.World.money === 30000, `a condo sold before rent levels refunded ${money - G.World.money}, expected $30,000`);
});

test("a hotel room at Very low books more often, earns less a night and keeps its guests longer", () => {
  const { G } = rentTower();
  const [cheap, normal] = G.World.rooms.filter((r) => r.type === "single");
  G.Economy.setRentLevel(cheap, "veryLow");
  G.Clock.totalMinutes = 8 * G.MINUTES_PER_DAY + 15 * 60; // a Tuesday afternoon
  const booked = (r) => {
    let n = 0;
    for (let i = 0; i < 2000; i++) if (G.Hotels.whoBooks(r)) n++;
    return n;
  };
  const cheapBooked = booked(cheap);
  const normalBooked = booked(normal);
  check(cheapBooked > normalBooked * 1.35, `a Very low room was booked ${cheapBooked} times in 2,000, a Normal one ${normalBooked}`);

  for (const r of [cheap, normal]) {
    G.World.setRoomStatus(r, "vacant");
    G.People.list = G.People.list.filter((p) => p.room !== r);
    G.Hotels.checkIn(r, "buyer");
    for (const p of G.People.list.filter((p) => p.room === r)) {
      p.arrived = true;
      p.state = "inRoom";
      p.stress = 70;
    }
    G.World.setRoomStatus(r, "occupied");
  }
  check(G.Hotels.rateFor(cheap) === 1200 && G.Hotels.rateFor(normal) === 2000, `nightly rates ${G.Hotels.rateFor(cheap)} and ${G.Hotels.rateFor(normal)}`);
  G.Economy.setRentLevel(cheap, "high"); // only from the next booking
  check(G.Hotels.rateFor(cheap) === 1200, "a new level changed the rate of a stay already booked");
  G.Hotels.update();
  check(cheap.status === "occupied", "guests at stress 70 left a room booked at Very low (their line is 85)");
  check(normal.status === "vacant", "guests at stress 70 stayed in a Normal room");
  check(Math.abs(G.Hotels.reviewFor(70, 20) - 0.3) < 1e-9 && G.Hotels.reviewFor(70) === 0, "a cheap room's review bands didn't move 20 points");

  // A stay keeps the level it was booked at, even if it changes before the
  // guests arrive; at High, they leave early at 55.
  G.People.list = G.People.list.filter((p) => p.room !== normal);
  G.World.setRoomStatus(normal, "vacant");
  normal.needsCleaning = false;
  normal.bookingDay = null;
  G.Economy.setRentLevel(normal, "high");
  G.Clock.totalMinutes = 9 * G.MINUTES_PER_DAY + 14 * 60;
  for (let i = 0; i < 50 && normal.nextGuestsAt == null; i++) {
    normal.bookingDay = null;
    G.Hotels.updateBooking(normal, G.Clock.totalMinutes);
  }
  check(normal.nextGuestsAt != null, "the High room was never booked");
  G.Economy.setRentLevel(normal, "low");
  G.Hotels.checkIn(normal, "buyer");
  check(normal.stayLevel === "high" && G.Hotels.rateFor(normal) === 2500, `a stay booked at High checked in at ${normal.stayLevel} for ${G.Hotels.rateFor(normal)}`);
  for (const p of G.People.list.filter((p) => p.room === normal)) {
    p.arrived = true;
    p.state = "inRoom";
    p.stress = 60;
  }
  G.World.setRoomStatus(normal, "occupied");
  G.Hotels.update();
  check(normal.status === "vacant", "guests at stress 60 stayed in a room booked at High (their line is 55)");
});

test("a studio whose makers left stressed sits empty for days; a rebuilt one re-lets in hours", () => {
  const { G, A, B } = rentTower();
  for (const p of G.People.list) if (p.room === A || p.room === B) p.stress = 90;
  G.Economy.setRentLevel(B, "low");
  const now = G.Clock.totalMinutes;
  G.Stress.weeklyReview();
  const days = (r) => (r.moveInAt - now) / G.MINUTES_PER_DAY;
  check(A.hardToLet && days(A) >= 1 && days(A) <= 3, `a studio whose makers left stressed re-lets in ${days(A).toFixed(2)} days`);
  check(B.hardToLet && days(B) >= 0.5 && days(B) <= 1.5, `at Low rent it re-lets in ${days(B).toFixed(2)} days, expected half of 1–3`);
  G.Economy.setRentLevel(A, "veryLow");
  check(days(A) >= 0.25 && days(A) <= 0.75, `cutting the rent to Very low didn't bring the new tenants sooner (${days(A).toFixed(2)} days)`);
  G.run(6 * 60);
  check(A.status === "vacant", "a hard-to-let studio filled within 6 hours");

  // Once its wait is over, it's no longer hard to let, even if new makers
  // can't come until Monday; and a rent level doesn't stretch a wait for
  // business hours.
  G.Clock.totalMinutes = 12 * G.MINUTES_PER_DAY + 12 * 60; // a Saturday noon
  A.moveInAt = G.Clock.totalMinutes;
  G.Economy.update();
  check(!A.hardToLet && A.status === "vacant", "a studio was still hard to let after its wait, or let on a Saturday");
  const monday = A.moveInAt;
  check(monday >= 14 * G.MINUTES_PER_DAY + 8 * 60 && monday <= 14 * G.MINUTES_PER_DAY + 10 * 60, "a studio free on a Saturday wasn't put off to Monday morning");
  G.Economy.setRentLevel(A, "high");
  check(A.moveInAt === monday, "raising the rent put off new makers past Monday morning");

  // Knocked down and built again, it's a new room: hours, not days.
  G.World.demolishAt(1, A.tileStart);
  build(G, G.World.placeRoom("sewing", 1, 20), "the studio, rebuilt");
  const rebuilt = G.World.roomAt(1, 20);
  const hours = (rebuilt.moveInAt - G.Clock.totalMinutes) / 60;
  check(!rebuilt.hardToLet && hours >= 1 && hours <= 4, `a rebuilt studio re-lets in ${hours.toFixed(1)} hours`);
});

// --- Resident parking (docs/amenities-plan.md, slice 2) ---------------------

// A 3★ tower with two condos just sold, a shop, and two one-bay car parks
// (5 spaces each) on B1, joined by stairs and an elevator. `notices` holds
// what the game announces, other than break-ins and the notice about
// incidents (which has tests of its own).
function condoTower(stars = 3) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3; // to dig the basement
  for (let f = -1; f <= 3; f++) build(G, G.World.buildFloorRun(f, 0, 99), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("stairs", 14, -1, 0), "stairs to B1");
  build(G, G.World.placeTransit("elevator", 10, -1, 3), "an elevator");
  build(G, G.World.placeRoom("shop", 0, 24), "a shop");
  build(G, G.World.placeRoom("condo", 1, 20), "a condo");
  build(G, G.World.placeRoom("condo", 2, 20), "another condo");
  build(G, G.World.placeRoom("parking", -1, 20, 4), "a car park");
  build(G, G.World.placeRoom("parking", -1, 30, 4), "another car park");
  G.Ratings.stars = stars;
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in|^In two weeks, fires/.test(text) || notices.push(text);
  const condos = G.World.rooms.filter((r) => r.type === "condo");
  const carParks = G.World.rooms.filter((r) => r.type === "parking");
  return { G, notices, condos, carParks };
}
// A driver parked in this car park, browsing the shop.
function parkDriver(G, carPark, space) {
  const shop = room(G, "shop");
  G.People.addShopper(shop, 100, { carPark, space });
  const driver = G.People.list.at(-1);
  Object.assign(driver, { state: "inRoom", target: "room", idleUntil: G.Clock.totalMinutes + 20 });
  return driver;
}
const residentsOf = (G, condo) => G.People.list.filter((p) => p.role === "resident" && p.room === condo);
const unsaved = (text) => {
  const data = JSON.parse(text);
  delete data.savedAt;
  return JSON.stringify(data);
};
const nearly = (a, b) => Math.abs(a - b) < 1e-6;

test("condo owners expect parking from 3★, after a notice and a week", () => {
  const { G, notices, condos } = condoTower(2);
  G.runTo(2, 12);
  check(condos.every((c) => c.status === "occupied"), "the condos haven't sold by Wednesday noon");
  check(G.Parking.residentsFrom === null && !notices.length, "a 2★ tower's condo owners asked for parking");
  check(G.Parking.describeCondo(condos[0]) === null, "a 2★ condo's tooltip mentions parking");

  // 3★ comes, through the game's own rules: the one banner says both.
  G.World.placeRoom("housekeeping", 3, 40);
  G.World.placeRoom("security", 3, 50);
  for (const r of G.World.rooms) if (r.type === "housekeeping" || r.type === "security") r.status = "occupied";
  const population = G.People.population;
  G.People.population = () => 300;
  G.run(0.25);
  G.People.population = population;
  const reached = G.Clock.totalMinutes;
  check(G.Ratings.stars === 3, "the tower didn't reach 3★");
  check(notices.length === 1 && /3-star/.test(notices[0]) && /In a week, each sold condo will expect a parking space/.test(notices[0]), `reaching 3★ announced ${JSON.stringify(notices)}`);
  check(G.Parking.residentsFrom === reached + 7 * G.MINUTES_PER_DAY, "the week's grace isn't a week from 3★");
  check(/no parking space \(owners will expect one in 7 days\)/.test(G.Parking.describeCondo(condos[0])), `in the grace week, the condo says "${G.Parking.describeCondo(condos[0])}"`);
  check(G.Parking.condoWarning(condos[0]) === null, "a condo warned about parking in the grace week");

  const parkingStress = () => G.Stress.causesFor(condos.flatMap((c) => residentsOf(G, c))).find((c) => c.cause === "parking");
  G.run(7 * G.MINUTES_PER_DAY - 1);
  check(!parkingStress(), "residents minded having no space during the grace week");
  check(notices.length === 1, `the grace week had another notice: ${notices[1]}`);
  G.run(2);
  check(notices.length === 2 && /2 of 2 sold condos are short of a space/.test(notices[1]), `the end of the week announced ${JSON.stringify(notices.slice(1))}`);
  check(G.Parking.describeCondo(condos[0]) === "nowhere to park", `after the week, the condo says "${G.Parking.describeCondo(condos[0])}"`);
  check(/2 of 2 sold condos/.test(G.Parking.condoWarning(condos[0])), "the condo's warning doesn't say how many are short");
  G.run(G.MINUTES_PER_DAY);
  const felt = parkingStress();
  check(felt && nearly(felt.amount, 6 * G.NO_SPACE_STRESS), `a night after the week, six residents gained ${felt && felt.amount} from parking`);
  check(notices.length === 2, "the notices repeat");
});

test("a night without a space adds stress, a night with one takes some off, and only from sold condos", () => {
  const { G, condos, carParks } = condoTower();
  G.runTo(1, 12);
  const [first, second] = condos;
  const night = (stress) => {
    for (const p of G.People.list) p.stress = stress;
    G.Parking.nightly();
  };
  const all = (condo, stress) => residentsOf(G, condo).length === 3 && residentsOf(G, condo).every((p) => nearly(p.stress, stress));
  night(50);
  check(all(first, 50) && all(second, 50), "a night in the grace week changed residents' stress");
  G.Parking.setForResidents(carParks[0], true);
  night(50);
  check(all(first, 50 - G.SPACE_COMFORT), "a space given in the grace week is no comfort");

  G.Parking.setForResidents(carParks[0], false);
  G.Parking.residentsFrom = G.Clock.totalMinutes;
  night(50);
  check(all(first, 50 + G.NO_SPACE_STRESS) && all(second, 50 + G.NO_SPACE_STRESS), "residents with no space didn't gain NO_SPACE_STRESS");
  check(G.People.list.filter((p) => p.role !== "resident").every((p) => p.stress === 50), "a night without parking stressed someone who isn't a resident");
  check(/^stress \d+ \(pink\): mostly nowhere to park$/.test(G.Stress.roomReadout(first)), `the condo's stress reads "${G.Stress.roomReadout(first)}"`);

  // One space between two condos: it goes to the one sold first.
  G.People.list = G.People.list.filter((p) => p.role !== "shopper");
  for (let space = 1; space < 5; space++) parkDriver(G, carParks[0], space);
  G.Parking.setForResidents(carParks[0], true);
  const [older, newer] = first.occupiedAt < second.occupiedAt ? [first, second] : [second, first];
  night(50);
  check(all(older, 50 - G.SPACE_COMFORT) && all(newer, 50 + G.NO_SPACE_STRESS), "the one space didn't go to the condo sold first");
  check(G.Parking.shortageLabel() === "1 of 2 sold condos is short of a space", `the shortage reads "${G.Parking.shortageLabel()}"`);
  night(0);
  check(all(older, 0), "a space took someone's stress below 0");

  // The bonus is worth far less than a day's rest, so it can't make up for
  // bad elevators.
  check(G.SPACE_COMFORT <= 2 && G.NO_SPACE_STRESS < 12, "parking weighs as much as a day's rest");

  // The condo changes hands: nobody there wants a space until it's sold again.
  G.Economy.moveOut(older, "Moved out", { stressed: true });
  check(!G.Parking.residentSpaces().has(older) && G.Parking.residentSpaces().has(newer), "a condo that emptied kept its space");
  check(G.Parking.describeCondo(older) === null && G.Parking.shortageLabel() === null, "a vacant condo still wants a space");
});

test("a car park is for visitors or residents, never both", () => {
  const { G, condos, carParks } = condoTower();
  const [a, b] = carParks;
  const shop = room(G, "shop");
  G.runTo(1, 12);
  G.People.list = G.People.list.filter((p) => p.role !== "shopper");
  check(!a.forResidents && !b.forResidents, "a new car park isn't for visitors");
  check(G.Parking.residentSpaces().size === 0, "condos took spaces in visitors' car parks");
  check(/^Parking for visitors · 0 of 5 spaces taken · \d+ drivers? today$/.test(G.Parking.describe(a)), `a visitors' car park reads "${G.Parking.describe(a)}"`);
  check(/^2 of 2 sold condos are short of a space \(owners will expect one in \d days\)/.test(G.Parking.residentsNote(a)), `its note reads "${G.Parking.residentsNote(a)}"`);

  // Switched with two drivers parked: they stay, nobody new comes, and the
  // condos take the other spaces.
  const drivers = [parkDriver(G, a, 0), parkDriver(G, a, 2)];
  G.Parking.setForResidents(a, true);
  check(G.Parking.pickFor(shop).carPark === b, "a driver was sent to a residents' car park");
  const spaces = [...G.Parking.residentSpaces().values()];
  check(spaces.length === 2 && spaces.every((s) => s.carPark === a) && spaces.map((s) => s.space).join() === "1,3", `the condos got spaces ${JSON.stringify(spaces.map((s) => s.space))}, not 1 and 3`);
  check(G.Parking.describe(a) === "Parking for residents · 4 of 5 spaces taken (2 by visitors still to leave) · every sold condo has a space", `it reads "${G.Parking.describe(a)}"`);
  check(G.Parking.warning(a) === null && G.Parking.residentsNote(a) === null, "a residents' car park has a warning meant for visitors'");
  G.Parking.setForResidents(b, true);
  check(G.Parking.pickFor(shop) === null, "with every car park for residents, a driver still came");

  // The parked drivers finish and drive off from their own spaces.
  let walkedOut = 0;
  const startTrip = G.People.startTrip.bind(G.People);
  G.People.startTrip = (p, target, ...rest) => {
    startTrip(p, target, ...rest);
    if (drivers.includes(p) && target === "offsite" && p.route) {
      const end = p.route.legs.at(-1);
      if (p.parking !== a || (end.type === "walk" && !nearly(end.toX, G.Parking.spaceX(a, p.space)))) walkedOut++;
    }
  };
  let stay = 0;
  while (drivers.some((d) => G.People.list.includes(d)) && stay++ < 600) G.run(1);
  check(stay < 600, "drivers parked when their car park was switched never left");
  check(walkedOut === 0, "a driver didn't go back to their own car");
  check(!G.People.list.some((p) => p.parking), "a new driver parked in a residents' car park");
  check([...G.Parking.residentSpaces().values()].map((s) => s.space).join() === "0,1", "the drivers' spaces weren't freed");

  // Switching back frees the condos' spaces, and drivers come again.
  G.Parking.setForResidents(a, false);
  G.Parking.setForResidents(b, false);
  check(G.Parking.residentSpaces().size === 0 && !("forResidents" in a), "switching back didn't free the condos' spaces");
  check(G.Parking.pickFor(shop) !== null, "drivers can't use a car park switched back to visitors");

  // Demolished: its condos move to another residents' car park, or go without.
  G.Parking.setForResidents(a, true);
  G.Parking.setForResidents(b, true);
  G.World.demolishAt(-1, a.tileStart);
  check([...G.Parking.residentSpaces().values()].every((s) => s.carPark === b) && G.Parking.shortage().short === 0, "condos didn't move to the other car park");
  G.World.demolishAt(-1, b.tileStart);
  check(G.Parking.shortage().short === 2, "condos kept spaces in a demolished car park");
  check(condos.every((c) => c.status === "occupied"), "demolishing a car park moved a condo out");
});

test("a parking space changes nothing about how residents travel", () => {
  // The same tower and dice twice, with a residents' car park in one.
  const trips = (forResidents) => {
    const { G, carParks } = condoTower();
    G.World.rooms = G.World.rooms.filter((r) => r.type !== "shop"); // no drivers, whose dice would differ
    for (const c of carParks) G.Parking.setForResidents(c, forResidents);
    const log = [];
    const startTrip = G.People.startTrip.bind(G.People);
    G.People.startTrip = (p, target, ...rest) => {
      startTrip(p, target, ...rest);
      if (p.role === "resident") log.push(`${p.id} ${G.Clock.totalMinutes} ${target} ${JSON.stringify(p.route)}`);
    };
    G.runTo(10, 12); // past the week's grace
    return { log, G };
  };
  const without = trips(false);
  const withSpace = trips(true);
  check(without.log.length > 50, `only ${without.log.length} trips by residents in ten days`);
  check(without.log.join("\n") === withSpace.log.join("\n"), "residents with a space travelled differently");
  check(withSpace.log.every((line) => !/"floor":-1|"toFloor":-1/.test(line)), "a resident went to the basement");
  check(withSpace.G.People.list.every((p) => p.role !== "resident" || !p.parking), "a resident was given a car to walk to");
});

test("who a car park is for, and the week's grace, are saved", () => {
  const { G, condos, carParks } = condoTower();
  G.Parking.setForResidents(carParks[1], true);
  G.runTo(3, 10);
  const text = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(text), "the save didn't load");
  check(unsaved(H.SaveGame.exportText()) === unsaved(text), "it saves differently once loaded");
  check(H.Parking.residentsFrom === G.Parking.residentsFrom, "the week's grace started over");
  const spots = (g) => [...g.Parking.residentSpaces()].map(([c, s]) => `${c.id}:${s.carPark.id}:${s.space}`).join();
  check(spots(H) === spots(G) && H.Parking.residentSpaces().size === condos.length, "condos have different spaces once loaded");
  const heard = [];
  H.ctx.UI.announce = (t) => /^Break-in|^In two weeks, fires/.test(t) || heard.push(t);
  G.reseed(9);
  H.reseed(9);
  G.run(3 * 1440);
  H.run(3 * 1440);
  check(!heard.length, `the notice came again after loading: ${heard}`);
  check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()), "the reloaded game drifted from the original");

  const damaged = {
    "a shop for residents": (d) => (d.world.rooms.find((r) => r.type === "shop").forResidents = true),
    "a car park for a word": (d) => (d.world.rooms.find((r) => r.type === "parking").forResidents = "cats"),
    "a grace week that isn't a time": (d) => (d.parking.residentsFrom = "soon"),
    "a grace week that's missing": (d) => (d.parking = {}),
  };
  for (const [what, damage] of Object.entries(damaged)) {
    const d = JSON.parse(text);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("an older 3★ save gets the notice and the week's grace once it's played", () => {
  const text = fs.readFileSync(path.join(ROOT, "tests", "saves", "day-85.json"), "utf8");
  const G = newGame();
  const notices = [];
  G.ctx.UI.announce = (t) => notices.push(t);
  check(G.SaveGame.load(text), "the day-85 save didn't load");
  check(G.World.rooms.every((r) => !r.forResidents), "an old save's car park isn't for visitors");
  check(G.Parking.residentsFrom === null && unsaved(G.SaveGame.exportText()) === unsaved(text), "loading an old save changed it before it was played");
  const loadedAt = G.Clock.totalMinutes;
  G.run(0.25);
  check(notices.length === 1 && /^In a week, each sold condo will expect/.test(notices[0]), `playing on announced ${JSON.stringify(notices)}`);
  check(G.Parking.residentsFrom >= loadedAt + 7 * 1440 && G.Parking.residentsFrom <= loadedAt + 7 * 1440 + 1, "the old save's grace isn't a week");
  const { condos, short } = G.Parking.shortage();
  check(condos === 29 && short === 29, `${short} of ${condos} condos are short, expected 29 of 29`);
  // Two of its four car parks (20 spaces each) are enough.
  for (const r of G.World.rooms.filter((r) => r.type === "parking").slice(0, 2)) G.Parking.setForResidents(r, true);
  G.run(30); // drivers parked overnight, if any, are gone
  check(G.Parking.shortage().short === 0, "two car parks of 20 aren't enough for 29 condos");
});

// --- The Residents' Lounge and the Makers' Common Room (docs/amenities-plan.md) ---

// A 12-floor tower with a condo and a studio on each floor from 2F up, far
// enough apart that no studio can be heard from a condo. Everyone's in, with
// 50 stress, put there by hand so nothing depends on who happens to be home.
// A resident or a maker is found by their floor.
function amenityTower() {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 4;
  for (let f = 0; f <= 11; f++) G.World.buildFloorRun(f, 0, 99);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("elevator", 4, 0, 11), "an elevator");
  const people = { condo: new Map(), pottery: new Map() };
  for (let f = 1; f <= 11; f++) {
    for (const [type, role, tile] of [["condo", "resident", 10], ["pottery", "maker", 80]]) {
      build(G, G.World.placeRoom(type, f, tile), `a ${type} on ${f + 1}F`);
      const home = G.World.roomAt(f, tile);
      G.World.setRoomStatus(home, "occupied");
      const person = { id: G.People.nextId++, role, room: home, slot: 0, state: "inRoom", stress: 50, floor: f, x: tile + 2, movingIn: false, movingOut: false };
      G.People.list.push(person);
      people[type].set(f, person);
    }
  }
  // How much an hour where they are takes off this person's stress.
  const hour = (person, change = {}) => {
    Object.assign(person, { stress: 50, state: "inRoom", ...change });
    const before = person.stress;
    G.Stress.update(60);
    return before - person.stress;
  };
  const resident = (f) => people.condo.get(f);
  const maker = (f) => people.pottery.get(f);
  // The floors whose people rest at this speed (1 is the usual).
  const floorsAt = (who, speed) => [...who.entries()].filter(([, p]) => Math.abs(hour(p) - G.REST_PER_HOUR * speed) < 1e-9).map(([f]) => f).join();
  return { G, hour, resident, maker, condosAt: (speed) => floorsAt(people.condo, speed), studiosAt: (speed) => floorsAt(people.pottery, speed) };
}

test("the Lounge and the Common Room: their stars, price, size, floors and upkeep", () => {
  const { G } = amenityTower();
  const reason = (type, floor, tile = 30) => G.World.canPlaceRoom(type, floor, tile).reason;
  G.Ratings.stars = 2;
  check(reason("commonRoom", 1) === "Makers' Common Rooms unlock at 3★: grow the tower to 300 people, with Housekeeping and a Security office", `at 2★ a common room says "${reason("commonRoom", 1)}"`);
  G.Ratings.stars = 3;
  check(G.World.canPlaceRoom("commonRoom", 1, 30).ok, "a common room can't be built at 3★");
  check(reason("lounge", 1) === "Residents' Lounges unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★ a lounge says "${reason("lounge", 1)}"`);
  G.Ratings.stars = 4;
  build(G, G.World.buildFloorRun(-1, 0, 99), "a basement");
  for (const [type, name, cost, upkeep] of [["lounge", "Residents' Lounges", 250000, 5000], ["commonRoom", "Makers' Common Rooms", 40000, 500]]) {
    check(reason(type, 0) === `The ground floor is for the lobby, shops, cafés, restaurants and Snack Bars: build ${name} on 2F or higher`, `on the ground floor: "${reason(type, 0)}"`);
    check(reason(type, -1) === `${name} go above ground: build one on 2F or higher`, `in a basement: "${reason(type, -1)}"`);
    let before = G.World.money;
    build(G, G.World.placeRoom(type, 1, 30), name);
    check(before - G.World.money === cost, `${name} cost ${before - G.World.money}`);
    check(G.World.roomAt(1, 41)?.type === type && !G.World.roomAt(1, 42), `${name} aren't 12 tiles wide`);
    check(!G.World.canPlaceTransit("elevator", 35, 0, 3).ok, `an elevator can go through ${name}`);

    // Run from the first midnight, with nobody to hire.
    const midnight = () => {
      const money = G.World.money;
      G.Economy.lastTallyDay = 1;
      G.Economy.tally();
      return money - G.World.money;
    };
    const withIt = midnight();
    before = G.World.money;
    build(G, G.World.demolishAt(1, 30), `demolishing ${name}`);
    check(G.World.money - before === cost / 2, `demolishing ${name} refunded ${G.World.money - before}`);
    const without = midnight();
    check(withIt - without === upkeep, `${name} cost ${withIt - without} a day to run`);
  }
});

test("residents rest 1.5x as fast with a Lounge in reach and makers 2x with a Common Room, 3 floors either way", () => {
  const { G, condosAt, studiosAt } = amenityTower();
  const all = "1,2,3,4,5,6,7,8,9,10,11";
  check(condosAt(1) === all && studiosAt(1) === all, "someone rests faster with nothing built");

  build(G, G.World.placeRoom("lounge", 5, 50), "a lounge on 6F");
  check(condosAt(1.5) === "2,3,4,5,6,7,8" && condosAt(1) === "1,9,10,11", `a lounge on 6F helps condos on floors ${condosAt(1.5)}`);
  check(studiosAt(1) === all, "a lounge helps makers");
  build(G, G.World.placeRoom("commonRoom", 6, 50), "a common room on 7F");
  check(studiosAt(2) === "3,4,5,6,7,8,9" && studiosAt(1) === "1,2,10,11", `a common room on 7F helps studios on floors ${studiosAt(2)}`);
  check(condosAt(1.5) === "2,3,4,5,6,7,8", "a common room changed what the lounge does");

  // Two that overlap count once; each still does its own floors.
  build(G, G.World.placeRoom("lounge", 7, 50), "a second lounge, on 8F");
  check(condosAt(1.5) === "2,3,4,5,6,7,8,9,10" && condosAt(1) === "1,11", `lounges on 6F and 8F help ${condosAt(1.5)}`);
  build(G, G.World.placeRoom("commonRoom", 6, 64), "a second common room on 7F");
  check(studiosAt(2) === "3,4,5,6,7,8,9", "two common rooms on a floor don't count once");

  // Demolishing one leaves the other's.
  build(G, G.World.demolishAt(5, 50), "demolishing the 6F lounge");
  check(condosAt(1.5) === "4,5,6,7,8,9,10", `with the 6F one gone, the 8F lounge helps ${condosAt(1.5)}`);
  build(G, G.World.demolishAt(7, 50), "demolishing the 8F lounge");
  check(condosAt(1) === all, "a demolished lounge still helps");

  // Whatever's in reach, rest is never more than twice as fast.
  G.ROOM_TYPES.commonRoom.restBonus = 5;
  check(studiosAt(1 + G.MAX_REST_BONUS) === "3,4,5,6,7,8,9" && G.MAX_REST_BONUS === 1, "a bigger bonus isn't held to the most there can be");
});

test("a Lounge does nothing for people who aren't resting in peace at home", () => {
  const { G, hour, resident, maker } = amenityTower();
  build(G, G.World.placeRoom("lounge", 5, 50), "a lounge on 6F");
  build(G, G.World.placeRoom("commonRoom", 5, 64), "a common room on 6F");
  const rest = G.REST_PER_HOUR;
  const is = (amount, expected, what) => check(Math.abs(amount - expected) < 1e-9, `${what}: ${amount} stress off in an hour, expected ${expected}`);
  const someone = resident(5);

  // Out of the building, or at a restaurant: the usual rest. On the move: none.
  is(hour(someone, { state: "offsite" }), rest, "a resident who's out");
  is(hour(someone, { state: "eating" }), rest, "a resident at dinner");
  is(hour(someone, { state: "walking" }), 0, "a resident on their way home");
  is(hour(maker(5), { state: "offsite" }), rest, "a maker who's gone home");

  // Noise next door: no rest at all, just the same as without a lounge.
  build(G, G.World.placeRoom("woodwork", 5, 26), "a woodwork studio next door");
  const woodworker = { id: 9999, role: "maker", room: G.World.roomAt(5, 26), slot: 0, state: "inRoom", stress: 0, floor: 5, x: 30, movingIn: false, movingOut: false };
  G.World.setRoomStatus(woodworker.room, "occupied");
  G.People.list.push(woodworker);
  const noisy = hour(someone);
  check(noisy < 0, `a resident beside a woodwork studio lost ${noisy} stress`);
  build(G, G.World.demolishAt(5, 50), "demolishing the lounge");
  is(hour(someone), noisy, "the same noise without a lounge");
  build(G, G.World.placeRoom("lounge", 5, 50), "the lounge again");
  woodworker.state = "offsite";
  is(hour(someone), rest * 1.5, "once the noise stops");

  // Hurt: down to 25 faster, but no lower until they're better.
  someone.hurtUntil = G.Clock.totalMinutes + 3 * G.MINUTES_PER_DAY;
  is(hour(someone), rest * 1.5, "someone hurt");
  is(hour(someone, { stress: G.HURT_STRESS + 0.1 }), 0.1, "someone hurt, nearly down to 25");
  is(hour(someone, { stress: 10 }), 0, "someone hurt and calm");
  delete someone.hurtUntil;

  // A burst pipe or an accident in their own room is no rest cure; one in
  // another room is no matter, nor is one right above or beside the lounge.
  G.Incidents.current = { kind: "burstPipe", room: someone.room, late: false, guard: null };
  is(hour(someone), rest, "a resident with a burst pipe");
  is(hour(resident(7)), rest * 1.5, "a resident two floors up from it");
  G.Incidents.current = { kind: "workshopAccident", room: maker(5).room, late: false, guard: null, story: 0 };
  is(hour(maker(5)), rest, "a maker with an accident in the studio");
  is(hour(maker(6)), rest * 2, "a maker a floor up from it");
  G.Incidents.current = null;

  // A room closed after an incident, or one that's stood empty, is helped
  // again as soon as there's someone in it.
  someone.room.closed = { until: G.Clock.totalMinutes + 60, why: "burstPipe" };
  is(hour(someone, { state: "offsite" }), rest, "a resident staying elsewhere");
  delete someone.room.closed;
  is(hour(someone), rest * 1.5, "the same resident back at home");
});

test("water, smoke and guards pass a Lounge by", () => {
  const { G, condosAt } = amenityTower();
  build(G, G.World.placeRoom("lounge", 5, 26), "a lounge beside a condo on 6F");
  const lounge = room(G, "lounge");
  build(G, G.World.placeRoom("condo", 6, 26), "a condo above it");
  build(G, G.World.placeRoom("restaurant", 5, 38), "a restaurant beside it");
  check(!G.BurstPipes.roomsBelow(G.World.roomAt(6, 26)).includes(lounge), "a burst pipe above closes the lounge");
  check(!G.KitchenFires.roomsNextDoor(G.World.roomAt(5, 38)).includes(lounge), "smoke spreads to the lounge");
  // Walking past it, like any room: from the elevator to the far side.
  const route = G.Routing.plan([{ floor: 5, x: 6 }], [{ floor: 5, x: 60 }], { staff: true });
  check(route && route.legs.length === 1 && route.legs[0].type === "walk", "a guard can't walk past the lounge");
  check(condosAt(1.5) === "2,3,4,5,6,7,8", "the lounge isn't helping");
});

test("nobody makes a trip to a Lounge or a Common Room, and every other trip is the same", () => {
  const trips = (amenities) => {
    const G = newGame(5);
    G.money(1e9);
    G.Ratings.stars = 4;
    for (let f = 0; f <= 5; f++) G.World.buildFloorRun(f, 0, 99);
    build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
    build(G, G.World.placeTransit("elevator", 4, 0, 5), "an elevator");
    for (let f = 1; f <= 5; f++) {
      build(G, G.World.placeRoom("condo", f, 10), "a condo");
      build(G, G.World.placeRoom("sewing", f, 60), "a studio");
    }
    build(G, G.World.placeRoom("cafe", 1, 30), "a café");
    if (amenities) for (const type of ["lounge", "commonRoom"]) build(G, G.World.placeRoom(type, 3, type === "lounge" ? 28 : 42), type);
    const log = [];
    const finished = G.Stress.onTripFinished.bind(G.Stress);
    G.Stress.onTripFinished = (p, ...times) => {
      log.push(`${p.role} ${p.target} ${times.join(" ")}`);
      return finished(p, ...times);
    };
    G.run(3 * G.MINUTES_PER_DAY);
    return { log, strays: G.People.list.filter((p) => ["lounge", "commonRoom"].includes(p.room.type)).length };
  };
  const without = trips(false);
  const withThem = trips(true);
  check(without.log.length > 50, `only ${without.log.length} trips were made`);
  check(withThem.strays === 0, "someone belongs to a lounge or a common room");
  check(withThem.log.join("\n") === without.log.join("\n"), "the trips people make changed");
});

test("what a Lounge, a Common Room, a condo and a studio say about it, and a save", () => {
  const { G, condosAt } = amenityTower();
  const condo = G.World.roomAt(1, 10);
  const studio = G.World.roomAt(1, 80);
  check(G.Amenities.describeRoom(condo) === "no Residents' Lounge within 3 floors", `a condo without one says "${G.Amenities.describeRoom(condo)}"`);
  check(G.Amenities.describeRoom(studio) === "no Makers' Common Room within 3 floors", `a studio without one says "${G.Amenities.describeRoom(studio)}"`);
  G.Ratings.stars = 3;
  check(G.Amenities.describeRoom(condo) === null, "a condo asks for a lounge before they unlock");
  G.Ratings.stars = 4;

  build(G, G.World.placeRoom("lounge", 4, 50), "a lounge on 5F");
  build(G, G.World.placeRoom("commonRoom", 10, 50), "a common room on 11F");
  const lounge = room(G, "lounge");
  check(G.Amenities.describeRoom(condo) === "Residents' Lounge in reach: rests 1.5× as fast at home in peace", `a condo with one says "${G.Amenities.describeRoom(condo)}"`);
  check(G.Amenities.describeRoom(G.World.roomAt(9, 80)) === "Makers' Common Room in reach: rests 2× as fast at work", "a studio doesn't say it has one");
  check(G.Amenities.describeRoom(lounge) === null && G.Amenities.describeRoom(room(G, "lobby")) === null, "a lobby or a lounge says whether it has one");
  check(G.Amenities.describe(lounge) === "Residents' Lounge · reaches 2F–8F: 7 condos · residents at home there rest 1.5× as fast · $5,000 a day to run · nobody has to visit it", `the lounge says "${G.Amenities.describe(lounge)}"`);
  check(/reaches 8F–12F: 5 studios · makers at work there rest 2×.*\$500 a day/.test(G.Amenities.describe(room(G, "commonRoom"))), `the common room says "${G.Amenities.describe(room(G, "commonRoom"))}"`);
  check(G.Amenities.warning(lounge) === null, `the lounge warns "${G.Amenities.warning(lounge)}"`);

  // An empty condo still counts, and says so. A second that reaches nobody
  // new says that too.
  G.World.setRoomStatus(condo, "vacant");
  check(/: 7 condos \(1 empty\) /.test(G.Amenities.describe(lounge)), `with an empty condo it says "${G.Amenities.describe(lounge)}"`);
  build(G, G.World.placeRoom("lounge", 4, 64), "a second lounge on 5F");
  check(/^Another Residents' Lounge reaches all of these condos already/.test(G.Amenities.warning(lounge)), `two side by side warn "${G.Amenities.warning(lounge)}"`);
  const planned = G.Amenities.roomsReached({ type: "lounge", floor: 7 });
  check(planned.rooms.length === 7 && planned.shared === 4, `one planned on 8F would reach ${planned.rooms.length} condos, ${planned.shared} of them already reached`);

  const strip = (text) => JSON.stringify({ ...JSON.parse(text), savedAt: 0 });
  const before = condosAt(1.5);
  for (const home of G.World.rooms.filter((r) => r.type === "condo")) G.World.demolishAt(home.floor, home.tileStart);
  check(/^No condos within 3 floors, so it helps nobody/.test(G.Amenities.warning(lounge)), `with no condos it warns "${G.Amenities.warning(lounge)}"`);
  check(before === "1,2,3,4,5,6,7", `the lounges on 5F help ${before}`);
  G.People.list = []; // (they were put there by hand; the day-85 tower below saves with real ones)
  const saved = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(saved), "a save with a lounge and a common room didn't load");
  check(strip(H.SaveGame.exportText()) === strip(saved), "a save with a lounge and a common room saves differently once loaded");
  const studios = H.World.rooms.filter((r) => r.type === "pottery" && H.Amenities.isInReach(r)).map((r) => r.floor).join();
  check(studios === "7,8,9,10,11", `once loaded, the common room reaches studios on ${studios}`);
});

// --- The Rooftop Garden (docs/rewards-plan.md) ------------------------------

// The amenity tower (12 floors, a condo and a studio on each from 2F up),
// with a garden on the top floor, 12F, reaching 7F–11F. It's 7pm unless
// `hour` says otherwise, and the notices go to `notices`.
function gardenTower({ garden = true, hour = 19 } = {}) {
  const tower = amenityTower();
  const { G } = tower;
  const notices = [];
  G.ctx.UI.announce = (text) => notices.push(text);
  G.Clock.totalMinutes = hour * 60;
  G.RooftopGarden.reset();
  if (garden) build(G, G.World.placeRoom("roofGarden", 11, 30), "a garden on 12F");
  // Sets everyone's stress, then moves the clock to `to` (an hour of day 0)
  // and lets the garden look; returns the floors whose people lost something.
  const liftedAt = (to, who = tower.resident) => {
    const floors = [...Array(11).keys()].map((i) => i + 1);
    for (const f of floors) who(f).stress = 50;
    G.Clock.totalMinutes = to * 60;
    G.RooftopGarden.update();
    return floors.filter((f) => who(f).stress < 50).join();
  };
  return { ...tower, notices, liftedAt, garden: () => room(G, "roofGarden") };
}

test("the Rooftop Garden: 4★, $300,000, 16 tiles, and only on the top floor", () => {
  const { G } = gardenTower({ garden: false });
  const reason = (floor, tile = 30) => G.World.canPlaceRoom("roofGarden", floor, tile).reason;
  G.Ratings.stars = 3;
  check(reason(11) === "Rooftop Gardens unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★ a garden says "${reason(11)}"`);
  G.Ratings.stars = 4;
  const roof = "The Rooftop Garden needs open sky: build it on the top floor, 12F";
  G.World.buildFloorRun(-1, 0, 99);
  for (const floor of [10, 5, 0, -1, 12]) check(reason(floor) === roof, `on floor ${floor}: "${reason(floor)}"`);

  // Bare floor counts as built: one tile higher up makes that the top floor.
  G.World.buildFloorRun(12, 99, 99);
  check(reason(11) === "The Rooftop Garden needs open sky: build it on the top floor, 13F", `under one tile of floor: "${reason(11)}"`);
  check(reason(12) === "Build the floor here first", `on a scrap of roof: "${reason(12)}"`);
  build(G, G.World.demolishAt(12, 99), "demolishing the tile");

  // A sky lobby can share the floor.
  G.ROOM_TYPES.skyLobby.everyFloors = 12;
  build(G, G.World.placeRoom("skyLobby", 11, 50, 20), "a sky lobby on 12F");
  const money = G.World.money;
  build(G, G.World.placeRoom("roofGarden", 11, 30), "a garden on 12F");
  check(money - G.World.money === 300000, `a garden cost ${money - G.World.money}`);
  check(G.World.roomAt(11, 45)?.type === "roofGarden" && G.World.roomAt(11, 46)?.type !== "roofGarden", "a garden isn't 16 tiles wide");

  // A tower that's only a ground floor has no roof for it.
  const H = newGame();
  H.money(1e9);
  H.Ratings.stars = 4;
  H.World.buildFloorRun(0, 0, 40);
  const ground = H.World.canPlaceRoom("roofGarden", 0, 0).reason;
  check(ground === "The Rooftop Garden needs open sky: build it on 2F or higher: build a floor above the ground floor first", `in a one-floor tower: "${ground}"`);
});

test("at 8pm, residents and guests at home on the 5 floors below a garden lose 4 stress", () => {
  const { G, resident, maker, liftedAt, garden } = gardenTower();
  check(liftedAt(19.99) === "", "the lift came before 8pm");
  const atEight = liftedAt(20);
  check(atEight === "6,7,8,9,10", `at 8pm, condos on floors ${atEight} were lifted`);
  check(resident(6).stress === 46, `the lift took ${50 - resident(6).stress}`);
  check(liftedAt(21) === "" && liftedAt(23.9) === "", "a second lift the same evening");
  // Next evening, once more, all the way along the floor (the condos are at
  // one end, the garden 30 tiles along). Makers don't get it.
  check(liftedAt(24 + 20, maker) === "", "makers got the lift");

  // Not at home: out, at dinner, on the way, or moving in or out.
  let day = 2;
  const next = () => 24 * day++ + 20;
  for (const change of [{ state: "offsite" }, { state: "eating" }, { state: "walking" }, { movingIn: true }, { movingOut: true }]) {
    Object.assign(resident(8), { state: "inRoom", movingIn: false, movingOut: false }, change);
    check(liftedAt(next()) === "6,7,9,10", `a resident with ${JSON.stringify(change)} was lifted`);
  }
  Object.assign(resident(8), { state: "inRoom", movingIn: false, movingOut: false });

  // A hotel guest in their room gets it too.
  build(G, G.World.placeRoom("single", 9, 55), "a single room on 10F");
  const guest = { id: 5000, role: "guest", room: G.World.roomAt(9, 55), slot: 0, state: "inRoom", stress: 30, floor: 9, x: 56, movingIn: false, movingOut: false };
  G.World.setRoomStatus(guest.room, "occupied");
  G.People.list.push(guest);
  liftedAt(next());
  check(guest.stress === 26, `a guest went from 30 to ${guest.stress}`);

  // Never below 0, and someone hurt no lower than 25, as ever.
  G.Clock.totalMinutes = next() * 60 - 60;
  G.RooftopGarden.update();
  resident(6).stress = 1.5;
  resident(7).stress = 27;
  resident(7).hurtUntil = G.Clock.totalMinutes + 3 * G.MINUTES_PER_DAY;
  G.Clock.totalMinutes += 60;
  G.RooftopGarden.update();
  check(resident(6).stress === 0 && resident(7).stress === G.HURT_STRESS, `1.5 went to ${resident(6).stress}, and someone hurt at 27 to ${resident(7).stress}`);
  delete resident(7).hurtUntil;

  // Noise is no matter, and it adds to a lounge: a one-off, apart from rest.
  build(G, G.World.placeRoom("lounge", 9, 62), "a lounge on 10F");
  build(G, G.World.placeRoom("woodwork", 9, 26), "a woodwork studio next door to the condo");
  // Two gardens count once.
  build(G, G.World.placeRoom("roofGarden", 11, 60), "a second garden");
  G.Clock.totalMinutes = next() * 60;
  for (const f of [8, 9]) resident(f).stress = 50;
  G.RooftopGarden.update();
  check(resident(8).stress === 46 && resident(9).stress === 46, `with a lounge, noise and two gardens: ${resident(8).stress} and ${resident(9).stress}`);
  check(/^Another Rooftop Garden/.test(G.RooftopGarden.warning(garden())), "a second garden doesn't warn");
});

test("the 8pm lift happens once: across saving and reloading, at any pace, and from the next evening if built late", () => {
  // Saved either side of 8pm, and run on: one lift each, the same as unsaved.
  for (const hour of [19.5, 20 - 1 / 240, 20, 20.5]) {
    const { G, resident } = gardenTower();
    G.People.update = () => {}; // everyone stays put, with nothing to add to their stress
    G.Economy.update = () => {};
    const stress = (H) => H.People.list.filter((p) => p.role === "resident").map((p) => p.stress);
    G.run(hour * 60 - G.Clock.totalMinutes);
    const H = newGame();
    H.People.update = () => {};
    H.Economy.update = () => {};
    check(H.SaveGame.load(G.SaveGame.exportText()), `a save at ${hour} didn't load`);
    for (const game of [G, H]) game.run(22 * 60 - game.Clock.totalMinutes);
    // Two hours of rest (1 stress off) and one lift of 4, above 7F.
    const lost = 50 - H.World.rooms.filter((r) => r.type === "condo" && r.floor === 8).map((r) => H.People.list.find((p) => p.room === r).stress)[0];
    const expected = 4 + G.REST_PER_HOUR * (22 - 19);
    check(Math.abs(lost - expected) < 0.01 && stress(H).join() === stress(G).join(), `saved at ${hour}, reloaded lost ${lost} (expected ${expected}); unsaved ${50 - resident(8).stress}`);
  }

  // However big the step that passes 8pm, it's one lift, and it isn't missed.
  const { liftedAt, resident } = gardenTower({ hour: 7 });
  check(liftedAt(23) === "6,7,8,9,10" && resident(6).stress === 46, "a long step past 8pm didn't give one lift");

  // Built just after 8pm, it waits for tomorrow.
  const late = gardenTower({ garden: false });
  check(late.liftedAt(20) === "", "lifted with no garden");
  late.G.Clock.totalMinutes = 20 * 60 + 1;
  build(late.G, late.G.World.placeRoom("roofGarden", 11, 30), "a garden at 8:01pm");
  check(late.liftedAt(22) === "", "a garden built after 8pm lifted that night");
  check(late.liftedAt(44) === "6,7,8,9,10", "and it didn't lift the next evening");
});

test("floor above a garden stops it: no lift, no upkeep, one notice, all its money back", () => {
  const { G, notices, liftedAt, garden } = gardenTower();
  const midnight = (day) => {
    const money = G.World.money;
    G.Economy.lastTallyDay = day;
    G.Economy.tally();
    return money - G.World.money;
  };
  // Upkeep for an evening open to the sky, and only then.
  build(G, G.World.demolishAt(0, 4), "demolishing the elevator"); // so the garden's upkeep is all there is to pay
  liftedAt(20);
  check(midnight(1) === 4000, "an open garden didn't cost $4,000 a day");
  check(G.RooftopGarden.demolishNote(garden()) === "Demolish the Rooftop Garden: $150,000 back", `open: "${G.RooftopGarden.demolishNote(garden())}"`);
  check(/reaches 7F–11F: 5 residents and 0 guests live there · at 8pm each day, those at home there lose 4 stress · open sky · \$4,000 a day to run · nobody has to visit it$/.test(G.RooftopGarden.describe(garden())), `open it says "${G.RooftopGarden.describe(garden())}"`);
  check(G.RooftopGarden.describeRoom(G.World.roomAt(6, 10)) === "Rooftop Garden above: 4 stress off at home at 8pm", "a condo in reach doesn't say so");
  check(G.RooftopGarden.describeRoom(G.World.roomAt(5, 10)) === null, "a condo out of reach says it's in reach");

  // One tile of bare floor above, anywhere.
  G.World.buildFloorRun(12, 99, 99);
  check(!G.RooftopGarden.hasOpenSky(garden()), "floor above didn't cover it");
  G.World.buildFloorRun(12, 98, 98);
  G.World.buildFloorRun(13, 98, 98);
  check(notices.length === 1 && /^Your Rooftop Garden on 12F has lost its open sky.*\$300,000/.test(notices[0]), `notices: ${JSON.stringify(notices)}`);
  check(liftedAt(44) === "", "a covered garden lifted");
  check(midnight(2) === 0, "a covered garden charged upkeep");
  check(/no open sky, so it isn't working/.test(G.RooftopGarden.describe(garden())) && /\$300,000 back/.test(G.RooftopGarden.warning(garden())), "its tooltip doesn't say it's covered");
  check(G.RooftopGarden.describeRoom(G.World.roomAt(6, 10)) === null, "a condo still counts on a covered garden");
  check(G.RooftopGarden.demolishNote(garden()) === "Demolish the Rooftop Garden: all $300,000 back, as it has lost its sky", `covered: "${G.RooftopGarden.demolishNote(garden())}"`);

  // A save made while it's covered says nothing new when it's loaded.
  G.Economy.lastTallyDay = G.Clock.day; // (put back after the tallies by hand)
  const everyone = G.People.list;
  G.People.list = []; // (they were put there by hand, without all a save needs)
  const H = newGame();
  const told = [];
  H.ctx.UI.announce = (text) => told.push(text);
  check(H.SaveGame.load(G.SaveGame.exportText()), "a save with a covered garden didn't load");
  H.World.buildFloorRun(12, 97, 97);
  check(!told.length && !H.RooftopGarden.hasOpenSky(room(H, "roofGarden")), `loading it announced ${JSON.stringify(told)}`);

  // Take the floor away and it works again; cover it again and it says so again.
  for (const [floor, tile] of [[13, 98], [12, 98], [12, 99]]) build(G, G.World.demolishAt(floor, tile), "demolishing the floor above");
  G.People.list = everyone;
  check(liftedAt(68) === "6,7,8,9,10", "uncovered, it didn't work again");
  G.World.buildFloorRun(12, 99, 99);
  check(notices.length === 2, `covered twice, ${notices.length} notices`);

  // Demolished after its lift, it pays for the evening there and then.
  build(G, G.World.demolishAt(12, 99), "the floor above");
  liftedAt(92);
  G.World.buildFloorRun(12, 99, 99);
  check(/all \$300,000 back, as it has lost its sky, less \$4,000 upkeep for this evening$/.test(G.RooftopGarden.demolishNote(garden())), `after 8pm: "${G.RooftopGarden.demolishNote(garden())}"`);
  const evening = G.World.money;
  build(G, G.World.demolishAt(11, 30), "a garden after its lift");
  check(G.World.money - evening === 296000, `demolishing it after its lift gave ${G.World.money - evening}`);
  build(G, G.World.demolishAt(12, 99), "the floor above");
  build(G, G.World.placeRoom("roofGarden", 11, 30), "the garden back");
  G.World.buildFloorRun(12, 99, 99);

  // Building, covering and demolishing never makes money.
  build(G, G.World.demolishAt(12, 99), "the floor above");
  build(G, G.World.demolishAt(11, 30), "the garden");
  const before = G.World.money;
  build(G, G.World.placeRoom("roofGarden", 11, 30), "a garden again");
  G.World.buildFloorRun(12, 99, 99);
  build(G, G.World.demolishAt(11, 30), "a covered garden");
  build(G, G.World.demolishAt(12, 99), "the floor above");
  check(G.World.money === before - 100, `build, cover, demolish changed money by ${G.World.money - before}`);
});

test("a garden's upkeep note is saved between 8pm and midnight, and the day-61 and day-85 towers can have one", () => {
  const strip = (text) => JSON.stringify({ ...JSON.parse(text), savedAt: 0 });
  for (const name of ["day-61", "day-85"]) {
    const text = fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8");
    const G = newGame();
    check(G.SaveGame.load(text), `the ${name} save didn't load`);
    check(!G.SaveGame.exportText().includes("upkeepDue"), `${name} gained a garden's note`);
    G.Ratings.stars = 4;
    G.money(1e9);
    const top = G.World.height() - 1;
    const roof = top + 1;
    G.World.buildFloorRun(roof, 60, 90);
    build(G, G.World.placeRoom("roofGarden", roof, 60), `a garden on ${name}`);
    const day = G.Clock.day;
    G.runTo(day, 21);
    const saved = G.SaveGame.exportText();
    check(JSON.parse(saved).world.rooms.find((r) => r.type === "roofGarden").upkeepDue === true, `${name}: no upkeep note at 9pm`);
    const H = newGame();
    check(H.SaveGame.load(saved), `${name} with a garden didn't load`);
    check(strip(H.SaveGame.exportText()) === strip(saved), `${name} with a garden saves differently once loaded`);
    H.runTo(day + 1, 1);
    check(!H.SaveGame.exportText().includes("upkeepDue"), `${name}: the note is still there after midnight`);

    const damaged = JSON.parse(saved);
    damaged.world.rooms.find((r) => r.type === "lobby").upkeepDue = true;
    check(!newGame().SaveGame.parse(JSON.stringify(damaged), true), "a save with upkeep due on a lobby loaded");
  }
});

// --- Incidents: kitchen fires, and guards who respond (milestone 16) --------

// A 3★ tower of five floors with a public elevator in the middle and
// another at the right: two restaurants on 2F (the first touching a sewing studio,
// the second with a planter on each side), a café on 3F, condos on 4F and,
// unless `offices` is 0, a Security office on 5F. Everyone's moved in, and
// incidents have begun, but none comes unless a test starts it. `notices`
// holds what the game announces, break-ins aside.
function fireTower({ offices = 1, begun = true, dice = false } = {}) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 4; f++) build(G, G.World.buildFloorRun(f, 0, 99), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 99), "a lobby");
  build(G, G.World.placeTransit("elevator", 36, 0, 4), "an elevator");
  build(G, G.World.placeTransit("elevator", 90, 0, 4), "another elevator");
  build(G, G.World.placeRoom("restaurant", 1, 10), "a restaurant");
  build(G, G.World.placeRoom("sewing", 1, 26), "a studio touching it");
  build(G, G.World.placeRoom("planter", 1, 40), "a planter");
  build(G, G.World.placeRoom("restaurant", 1, 42), "another restaurant");
  build(G, G.World.placeRoom("planter", 1, 58), "a planter");
  build(G, G.World.placeRoom("sewing", 1, 60), "a studio past the planter");
  build(G, G.World.placeRoom("cafe", 2, 20), "a café");
  build(G, G.World.placeRoom("condo", 3, 20), "a condo");
  build(G, G.World.placeRoom("condo", 3, 40), "another condo");
  if (offices) build(G, G.World.placeRoom("security", 4, 10), "a Security office");
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in/.test(text) || notices.push(text);
  G.Security.isValuable = () => false; // no break-ins
  G.Parking.residentsFrom = 1e8; // parking has its own tests
  if (begun) G.Incidents.startsAt = TUESDAY * 1440 + 9 * 60;
  if (!dice) G.Incidents.roll = () => null;
  const [kitchen, apart] = G.World.rooms.filter((r) => r.type === "restaurant");
  const [touching, beyond] = G.World.rooms.filter((r) => r.type === "sewing");
  return { G, notices, kitchen, apart, touching, beyond, cafe: room(G, "cafe"), office: room(G, "security") };
}
const guardsOf = (G, office) => G.People.list.filter((p) => p.role === "guard" && p.room === office);
const TUESDAY = 1; // the day incidents have begun by, and most fires here start

test("incidents begin two weeks after 3★, at 9am, after a notice that says what changes", () => {
  const { G, notices, office } = fireTower({ begun: false });
  G.Ratings.stars = 2;
  G.Parking.residentsFrom = null;
  G.runTo(2, 12);
  check(G.Incidents.startsAt === null && !notices.length, "a 2★ tower heard about incidents");
  check(guardsOf(G, office).length === 2 && G.Security.wagesPerDay() === 800, `a 2★ office has ${guardsOf(G, office).length} guards at ${G.Security.wagesPerDay()} a day`);
  check(!("incidents" in JSON.parse(G.SaveGame.exportText())), "a 2★ save mentions incidents");
  G.Ratings.stars = 3;
  G.run(3 * 60);
  check(notices.length === 1 && /parking space/.test(notices[0]), `just after 3★, it announced ${JSON.stringify(notices)}`);
  G.run(2 * 60);
  check(notices.length === 2 && /^In two weeks, fires can start.*within 30 minutes.*by day as well as by night, and costs \$1,600 a day instead of \$800/.test(notices[1]), `the notice reads "${notices[1]}"`);
  check(!/30 minutes or more/.test(notices[1]), "the notice names floors in a tower guards can cross in minutes");
  check(G.Incidents.startsAt === 16 * 1440 + 9 * 60, `incidents begin at ${G.Incidents.startsAt / 1440}, not 9am two weeks on`);

  // An office built during the two weeks starts like the rest: two night
  // guards, at $800.
  build(G, G.World.placeRoom("security", 4, 20), "a second office");
  G.runTo(16, 8.9);
  const both = G.World.rooms.filter((r) => r.type === "security");
  check(both.every((o) => o.status === "occupied" && guardsOf(G, o).length === 2 && guardsOf(G, o).every((g) => g.arriveAt > g.leaveAt)), "an office had more than its two night guards during the two weeks");
  check(!G.Incidents.begun() && !notices.slice(2).some((n) => /fire/i.test(n)), "incidents began, or were announced, early");
  G.runTo(16, 10);
  check(G.Incidents.begun() && /^Security guards now work around the clock.*\$1,600 a day/.test(notices.at(-1)), `when they began, it announced "${notices.at(-1)}"`);
  check(both.every((o) => guardsOf(G, o).length === 4 && G.Security.onDuty(o)), "an office isn't staffed by day an hour after incidents begin");
  check(both.every((o) => guardsOf(G, o).every((g) => (g.slot < 2) === (g.state === "offsite"))), "the night guards were called in on the morning incidents began");
  // One built afterwards has all four from the start.
  build(G, G.World.placeRoom("security", 4, 50), "a third office");
  G.runTo(17, 12);
  const third = G.World.rooms.filter((r) => r.type === "security")[2];
  check(guardsOf(G, third).length === 4 && G.Security.onDuty(third), `a new office has ${guardsOf(G, third).length} guards`);
});

test("guards work around the clock, two by day and two by night, for $1,600 a day", () => {
  const { G, office } = fireTower();
  const wages = [];
  const popup = G.Economy.popupOverRoom;
  G.Economy.popupOverRoom = (r, text, color) => {
    if (r === office && /^Wages/.test(text)) wages.push(text);
    return popup(r, text, color);
  };
  G.runTo(TUESDAY + 1, 1);
  check(wages.join() === "Wages -$800,Wages -$1,600", `the office's wages were ${wages}: expected $800 on Monday, before incidents began, and $1,600 on Tuesday`);
  let gaps = 0;
  for (let quarter = 0; quarter < 3 * 96; quarter++) {
    G.run(15);
    if (!G.Security.onDuty(office)) gaps++;
  }
  check(gaps === 0, `nobody was in the office at ${gaps} of 288 looks over three days`);
  G.runTo(5, 12);
  const inside = () => guardsOf(G, office).filter((g) => g.state === "inRoom").map((g) => g.slot).sort().join();
  check(inside() === "2,3", `at noon the guards in are ${inside()}, expected the two day guards`);
  G.runTo(6, 2);
  check(inside() === "0,1", `at 2am the guards in are ${inside()}, expected the two night guards`);
});

test("about one incident a week for 480 people, two at most, one a day at most", () => {
  const { G } = fireTower({ dice: true });
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  const { perWeek } = G.Incidents;
  check(near(perWeek(480), 1) && near(perWeek(240), 0.5) && near(perWeek(960), 2) && near(perWeek(1000), 2) && near(perWeek(5000), 2), "the rate isn't 1 a week at 480 people, less below, and 2 at 1,000 or more");

  // 400 weeks of dice at 480 people. A day has one incident or none.
  G.runTo(1, 0.1);
  G.People.population = () => 480;
  let rolled = 0;
  for (let day = 0; day < 2800; day++) {
    G.Clock.totalMinutes += 1440;
    G.Incidents.newDay();
    if (G.Incidents.due) rolled++;
  }
  check(rolled > 340 && rolled < 460, `400 weeks at 480 people had ${rolled} incidents, expected about 400`);
  // One due while another's happening waits for it to end.
  const F = fireTower();
  F.G.runTo(TUESDAY, 19);
  F.G.Incidents.start("kitchenFire", F.kitchen);
  F.G.Incidents.due = { kind: "kitchenFire", at: F.G.Clock.totalMinutes };
  F.G.run(2);
  check(F.G.Incidents.current.room === F.kitchen && F.G.Incidents.due, "a second fire started during the first");
});

test("a guard in time: $10,000, closed for the day, and the message says so", () => {
  const { G, notices, kitchen, touching, office } = fireTower();
  G.runTo(TUESDAY, 19.5); // 7:30pm: dinner
  check(G.Restaurants.isServingDinner(kitchen), "the restaurant isn't serving on Tuesday evening");
  const diners = () => G.People.list.filter((p) => p.role === "shopper" && p.room === kitchen);
  check(diners().length > 0, "nobody's dining, so there's nobody to send home");
  const before = notices.length;
  const till = kitchen.till;
  const reputation = G.Shops.reputation(kitchen);
  G.Incidents.start("kitchenFire", kitchen);
  const started = G.Clock.totalMinutes;
  check(/^Fire in the kitchen of the Restaurant on 2F! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(notices[before]), `the fire was announced as "${notices[before]}"`);
  check(!G.Shops.isOpen(kitchen) && G.KitchenFires.isBurning(kitchen), "a burning kitchen is still open");
  const guard = G.Incidents.current.guard;
  check(guard && guard.room === office && guard.target === "incident", "no guard set off");
  check(guardsOf(G, office).filter((g) => g !== guard && g.state === "inRoom").length > 0 && G.Security.onDuty(office), "nobody stayed in the office");
  const helping = G.Incidents.peopleIn(kitchen);
  check(helping.filter((p) => p.role === "shopkeeper").length === 1 && helping.length <= 3, `${helping.length} people stayed to fight the fire: expected the keeper and up to two more`);

  let steps = 0;
  const money = G.World.money;
  while (G.Incidents.current && steps++ < 400) G.run(0.25);
  const took = Math.round(G.Clock.totalMinutes - started);
  check(took < 30 && guard.state === "atIncident" && guard.floor === kitchen.floor, `the guard took ${took} minutes and is ${guard.state} on floor ${guard.floor}`);
  check(G.World.money === money - 10000, `the fire cost ${money - G.World.money}`);
  check(notices.at(-1) === `Kitchen fire at the Restaurant on 2F: a guard put it out in ${took} minutes. $10,000 of repairs, open again tomorrow.`, `it ended with "${notices.at(-1)}"`);
  check(!G.People.list.some((p) => G.Stress.isHurt(p)) && !touching.closed, "someone was hurt, or it spread, with a guard in time");
  check(kitchen.till === till && G.Shops.reputation(kitchen) === reputation, "diners sent home paid, or blamed the restaurant");
  check(G.Incidents.describeClosed(kitchen) === "closed after a fire, opens again tomorrow", `the kitchen says "${G.Incidents.describeClosed(kitchen)}"`);

  // The guard goes back to work, everyone's gone, and it stays shut.
  G.run(60);
  check(guard.state === "inRoom", `an hour on, the guard is ${guard.state}`);
  check(G.Incidents.peopleIn(kitchen).length === 0 && !diners().length, "people are still in a closed restaurant");
  G.runTo(TUESDAY + 1, 19);
  check(G.Shops.isOpen(kitchen) && !kitchen.closed, "the restaurant isn't open again the next evening");
});

test("too slow: $50,000 in all, closed 3 days, smoke next door, and people hurt", () => {
  const { G, notices, kitchen, touching, beyond, office } = fireTower({ offices: 0 });
  check(office === undefined, "there's an office");
  // The makers next door are working late.
  G.runTo(TUESDAY, 19.5);
  const maker = G.People.list.find((p) => p.room === touching);
  for (const p of G.People.list.filter((p) => p.room === touching)) Object.assign(p, { state: "inRoom", route: null, idleUntil: 1e9, floor: 1 });
  G.Incidents.start("kitchenFire", kitchen);
  check(/^Fire in the kitchen of the Restaurant on 2F! No guard can go: the tower has no Security office\. Build one/.test(notices.at(-1)), `with no office it said "${notices.at(-1)}"`);
  const inKitchen = G.Incidents.peopleIn(kitchen);
  const keeper = inKitchen.find((p) => p.role === "shopkeeper");
  const visitors = inKitchen.filter((p) => p.role === "shopper");
  const money = G.World.money;
  const stress = maker.stress;
  G.run(29);
  check(!G.People.list.some((p) => G.Stress.isHurt(p)) && G.World.money === money, "it got out of hand before 30 minutes were up");
  G.run(2);
  check(G.Incidents.current.spreadTo === touching && G.KitchenFires.isBurning(touching), "the fire didn't spread to the studio touching the kitchen");
  check(G.Stress.isHurt(keeper) && G.Stress.isHurt(maker) && Math.abs(maker.stress - stress - 25) < 0.5, "the keeper and the maker next door weren't hurt, at 25 stress");
  check(visitors.every((v) => !G.Stress.isHurt(v) && v.movingOut), "hurt visitors didn't just go home");
  check(G.Incidents.isClosed(touching) && touching.closed.until === (TUESDAY + 1) * 1440, "the studio next door isn't closed for the day");
  check(!beyond.closed, "a room that isn't touching was affected");
  const hurt = inKitchen.length + 2;
  check(G.Incidents.current.hurt === hurt, `${G.Incidents.current.hurt} hurt, expected ${hurt}`);
  G.run(30);
  check(!G.Incidents.current, "a fire nobody came to is still burning after an hour");
  check(G.World.money === money - 50000, `the whole bill was ${money - G.World.money}, expected $50,000`);
  check(new RegExp(`no guard could get there: the tower has no Security office.*After 30 minutes it spread to the Sewing Studio next door and ${hurt} people were hurt\\. \\$50,000 of repairs in all, open again on Friday\\. They'll be better in 3 days\\. With a Clinic, it's a day once they've been seen\\.$`).test(notices.at(-1)), `it ended with "${notices.at(-1)}"`);
  check(maker.stressCauses.at(-1).injuries === 25 && /injuries/.test(G.Stress.causeSummary(touching)), "injuries aren't named as a cause of stress");
  for (const p of G.People.list.filter((p) => p.room === touching)) p.idleUntil = 0;

  // Tuesday, Wednesday and Thursday shut; open on Friday. Next door was only
  // shut on Tuesday.
  G.runTo(TUESDAY + 1, 11);
  check(!G.Incidents.isClosed(touching) && G.People.list.some((p) => p.room === touching && p.state === "inRoom"), "the studio's makers aren't back at work on Wednesday");
  for (const day of [2, 3]) {
    G.runTo(day, 20);
    check(!G.Shops.isOpen(kitchen) && G.Shops.shoppersFor(kitchen) === 0, `the restaurant was open on day ${day}`);
  }
  G.runTo(4, 20);
  check(G.Shops.isOpen(kitchen) && G.Shops.shoppersFor(kitchen) > 0, "the restaurant didn't open again on Friday");
});

test("hurt people can't rest off being hurt for 3 days, but do rest off the rest", () => {
  const { G } = fireTower();
  G.runTo(5, 20);
  const [resident, other] = G.People.list.filter((p) => p.role === "resident");
  for (const p of [resident, other]) Object.assign(p, { stress: 4, weekendOuting: false, dinnerDay: 5, dinnerRoom: null, snackDay: 5 });
  G.Incidents.current = { hurt: 0 };
  G.Incidents.hurt(resident);
  G.Incidents.current = null;
  check(resident.stress === 29, `being hurt took stress from 4 to ${resident.stress}`);
  G.run(24 * 60);
  check(resident.stress >= G.HURT_STRESS && resident.stress < 29 && other.stress === 0, `after a day at home, stress is ${resident.stress} for the one hurt and ${other.stress} for the other`);
  G.run(47 * 60);
  check(resident.stress >= G.HURT_STRESS && resident.hurtUntil !== undefined, "they recovered before 3 days were up");
  G.run(12 * 60);
  check(resident.hurtUntil === undefined && resident.stress < G.HURT_STRESS, `after 3 days, stress is still ${resident.stress}`);
});

test("fire spreads only to a room touching the kitchen, and closes only workplaces", () => {
  const { G, kitchen, apart, touching, cafe } = fireTower();
  const next = (r) => G.KitchenFires.roomsNextDoor(r).map((n) => n.id).join();
  check(next(kitchen) === String(touching.id), "the first restaurant's fire doesn't reach just the studio touching it");
  check(next(apart) === "", "a planter on each side didn't stop a fire spreading");
  check(next(cafe) === "", "a fire spread to the rooms above or below");
  build(G, G.World.placeRoom("condo", 2, 4), "a condo touching the café");
  const condo = G.World.rooms.at(-1);
  G.runTo(TUESDAY + 1, 12);
  G.Security.canRespond = () => false;
  G.Incidents.start("kitchenFire", cafe);
  G.run(61);
  check(condo.type === "condo" && condo.status === "occupied" && !condo.closed, "smoke closed a condo");
  check(!G.Incidents.current && cafe.closed.until === (TUESDAY + 4) * 1440, "the café isn't closed for 3 days");
  check(G.People.list.filter((p) => G.Stress.isHurt(p) && p.room === condo).length <= 2, "more than two people next door were hurt");
});

test("fires start only in a kitchen that's serving", () => {
  const { G, kitchen, apart, cafe } = fireTower();
  G.runTo(TUESDAY, 9);
  G.Incidents.due = { kind: "kitchenFire", at: G.Clock.totalMinutes };
  G.runTo(TUESDAY, 11.4);
  check(!G.Incidents.current && G.Incidents.due, "a fire started before anyone was serving");
  G.runTo(TUESDAY, 11.6);
  check(G.Incidents.current && G.Incidents.current.room === cafe, "a fire that was due didn't start at the café once lunch began");
  G.runTo(TUESDAY, 16);

  // Not at a café at the weekend, nor in a closed or empty kitchen; and one
  // that couldn't happen is forgotten by midnight.
  G.runTo(5, 12.5);
  check(G.Shops.isOpen(cafe) && !G.KitchenFires.places().length, "a café could catch fire at the weekend");
  G.Incidents.closeRoom(kitchen, 3, "fire");
  G.runTo(5, 19);
  check(G.KitchenFires.places().join() === [apart].join() && G.KitchenFires.places().length === 1, "a closed restaurant could catch fire");
  G.Economy.moveOut(apart);
  G.Incidents.due = { kind: "kitchenFire", at: G.Clock.totalMinutes };
  G.run(60);
  check(!G.Incidents.current, "a fire started with no kitchen serving");
  G.runTo(6, 1);
  check(!G.Incidents.due, "yesterday's fire is still waiting to happen");
  // The time picked is always while something's serving.
  for (let i = 0; i < 200; i++) {
    const hour = (G.KitchenFires.timeToday() - 6 * 1440) / 60;
    check(hour === -144 || (hour >= 11.5 && hour < 23), `a fire was timed for ${hour}h`);
  }
});

test("a guard whose way is cut off, or whose shift ends, or who leaves", () => {
  // The elevator the guard is riding is demolished: they take the other.
  const A = fireTower();
  A.G.runTo(TUESDAY, 19);
  A.G.Incidents.start("kitchenFire", A.kitchen);
  const first = A.G.Incidents.current.guard;
  const lift = A.G.World.transit.find((t) => t.id === first.route.legs.find((l) => l.type === "elevator").transitId);
  const other = A.G.World.transit.find((t) => t !== lift);
  let steps = 0;
  while (first.state !== "riding" && steps++ < 200) A.G.run(0.25);
  A.G.World.demolishAt(lift.floorBottom, lift.tileStart);
  check(A.G.Incidents.current.guard === first && first.route.legs.some((l) => l.transitId === other.id), "a guard whose elevator was demolished didn't take the other one");
  A.G.run(62);
  check(/a guard took \d+ minutes to get there/.test(A.notices.at(-1)), `sent the long way round, it ended with "${A.notices.at(-1)}"`);

  // Both go: nobody can get there, and the message says why.
  const B = fireTower();
  B.G.runTo(TUESDAY, 19);
  B.G.Incidents.start("kitchenFire", B.kitchen);
  B.G.run(1);
  for (const t of [...B.G.World.transit]) B.G.World.demolishAt(t.floorBottom, t.tileStart);
  check(B.G.Incidents.current.guard === null, "a guard with no way there is still on the way");
  B.G.run(62);
  check(/no guard could get there: the guards at work have no way to get to it\. Connect it/.test(B.notices.at(-1)), `cut off, it ended with "${B.notices.at(-1)}"`);
  check(B.G.People.list.every((p) => p.target !== "incident" || !p.route), "someone is still on their way to a fire that's over");

  // Their shift ends on the way: they finish the job, then go home.
  const C = fireTower();
  C.G.runTo(TUESDAY, 19);
  const day = guardsOf(C.G, C.office).filter((g) => g.slot >= 2);
  const night = guardsOf(C.G, C.office).filter((g) => g.slot < 2);
  for (const g of night) g.arriveAt = 23 * 60;
  C.G.Incidents.start("kitchenFire", C.kitchen);
  const going = C.G.Incidents.current.guard;
  check(day.includes(going), "a day guard didn't go");
  for (const g of day) g.leaveAt = 19 * 60 + 1;
  C.G.run(40);
  check(/a guard put it out/.test(C.notices.at(-1)), `a guard whose shift ended on the way: "${C.notices.at(-1)}"`);
  C.G.run(60);
  check(going.state === "offsite", `an hour after their shift, the guard is ${going.state}`);

  // Their office is demolished, or empties, on the way: another office's
  // guard goes instead.
  for (const how of ["demolished", "emptied"]) {
    const D = fireTower();
    build(D.G, D.G.World.placeRoom("security", 4, 70), "a second office");
    D.G.runTo(TUESDAY, 18.5);
    D.G.Incidents.start("kitchenFire", D.kitchen);
    const gone = D.G.Incidents.current.guard;
    D.G.run(1);
    if (how === "demolished") D.G.World.demolishAt(gone.room.floor, gone.room.tileStart);
    else D.G.Economy.moveOut(gone.room);
    D.G.run(0.5);
    const now = D.G.Incidents.current.guard;
    check(now && now !== gone && now.room !== gone.room, `with the first guard's office ${how}, nobody else was sent`);
    D.G.run(45);
    check(/a guard put it out/.test(D.notices.at(-1)), `with an office ${how}: "${D.notices.at(-1)}"`);
  }
});

test("the kitchen demolished, or its keeper gone, while it's burning", () => {
  const A = fireTower();
  A.G.runTo(TUESDAY, 19.5);
  A.G.Incidents.start("kitchenFire", A.kitchen);
  const guard = A.G.Incidents.current.guard;
  A.G.run(2);
  let money = A.G.World.money;
  A.G.World.demolishAt(A.kitchen.floor, A.kitchen.tileStart);
  check(!A.G.Incidents.current && A.G.World.money === money + 15000 - 10000, `demolishing a burning restaurant moved money by ${A.G.World.money - money}: expected half its $30,000 back, less $10,000`);
  check(/^The Restaurant on 2F was demolished while it was on fire/.test(A.notices.at(-1)), `it said "${A.notices.at(-1)}"`);
  check(guard.target !== "incident", "the guard is still going to a restaurant that isn't there");
  A.G.run(40);
  check(guard.state === "inRoom", `the guard is ${guard.state}, not back in the office`);
  check(A.G.People.list.every((p) => A.G.World.rooms.includes(p.room)), "someone from the demolished restaurant is still about");

  // Once it's out of hand, the whole bill is due; and the room next door
  // can go too.
  const B = fireTower({ offices: 0 });
  B.G.runTo(TUESDAY, 19.5);
  B.G.Incidents.start("kitchenFire", B.kitchen);
  B.G.run(31);
  B.G.World.demolishAt(B.touching.floor, B.touching.tileStart);
  check(B.G.Incidents.current && B.G.Incidents.current.spreadTo === null, "a demolished room is still full of smoke");
  money = B.G.World.money;
  B.G.World.demolishAt(B.kitchen.floor, B.kitchen.tileStart);
  check(B.G.World.money === money + 15000 - 50000, "demolishing a kitchen after its fire got out of hand dodged the bill");

  // The keeper leaves: the guard still comes, and the next keeper waits
  // until it opens again.
  const C = fireTower();
  C.G.runTo(TUESDAY, 19.5);
  C.G.Incidents.start("kitchenFire", C.kitchen);
  C.G.run(1);
  C.G.Economy.moveOut(C.kitchen);
  C.G.run(40);
  check(/a guard put it out/.test(C.notices.at(-1)) && C.kitchen.status === "vacant", `with the keeper gone: "${C.notices.at(-1)}", ${C.kitchen.status}`);
  C.G.runTo(TUESDAY, 23.9);
  check(C.kitchen.status === "vacant", "a new keeper moved into a closed kitchen");
  C.G.runTo(TUESDAY + 1, 20);
  check(C.kitchen.status === "occupied", "no new keeper came once it could open");
});

test("closed days don't count towards the quiet-shop review, and debt has its usual grace", () => {
  const { G, kitchen, apart } = fireTower();
  G.runTo(7, 1); // a new week
  G.runTo(8, 19);
  G.World.money = 5000;
  G.Security.canRespond = () => false;
  G.Incidents.start("kitchenFire", kitchen);
  G.run(62);
  check(G.World.money < 0 && G.Economy.debtSince !== null && !G.Economy.bankrupt, `a $50,000 fire with $5,000 in the bank left ${G.World.money}`);
  check(G.Economy.minutesUntilBankrupt() > 6.9 * 1440, "a fire that puts the tower in debt doesn't leave a week");
  G.World.money = 1e8;
  G.runTo(12, 1); // closed Tuesday to Thursday; Friday's a full day
  check(apart.weekDays === 5 && kitchen.weekDays === 2, `by Friday night the open restaurant has ${apart.weekDays} full days and the closed one ${kitchen.weekDays}: expected 5, and Monday and Friday`);
  // Judged on the days it was open only: busy ones keep it.
  G.runTo(13, 23.9);
  check(kitchen.weekDays === 3, `${kitchen.weekDays} days count, not 3`);
  G.runTo(14, 1);
  check(kitchen.status === "occupied", "a restaurant closed for repairs was closed as too quiet");
});

test("people on their way when a kitchen closes turn back, and lose nothing", () => {
  const { G, cafe, kitchen } = fireTower();
  G.runTo(TUESDAY, 12.5);
  // Everyone in the tower who makes or lives in it, on the way or sat down.
  const [eating, coming] = G.People.list.filter((p) => p.role === "maker").slice(0, 2);
  for (const p of [eating, coming]) {
    Object.assign(p, { lunchAt: 12 * 60, lunchMinutes: 45, lunchDay: TUESDAY, lunchCafe: cafe, lunchDoneAt: null, seatX: 24, route: null, idleUntil: 0 });
  }
  Object.assign(eating, { state: "eating", floor: 2, x: 24 });
  Object.assign(coming, { state: "inRoom", floor: 1 });
  G.run(1);
  check(coming.route && coming.target === "cafe", "the second maker isn't on the way to lunch");
  const walkIns = G.People.list.filter((p) => p.role === "shopper" && p.room === cafe && p.route && p.target === "room");
  G.Incidents.start("kitchenFire", cafe);
  check(coming.target === "offsite" && coming.lunchCafe === null, "a maker on the way to a burning café kept going");
  const stayed = G.Incidents.peopleIn(cafe);
  check(stayed.length <= 3 && (stayed.includes(eating) || eating.target === "offsite"), "a maker eating there neither helped nor left");
  check(walkIns.every((p) => p.movingOut), "visitors on their way in didn't turn back");
  G.run(45);
  check(!G.Incidents.current && G.Incidents.peopleIn(cafe).length === 0, "someone's still in the café");
  G.run(60);
  check(eating.state !== "eating" && coming.state !== "eating", "a maker is still at lunch");
  check(!G.People.list.some((p) => p.role === "shopper" && p.room === cafe), "a visitor never got out");
  check(G.Incidents.current === null && !kitchen.closed, "another kitchen was closed");
});

test("the guard who can get there soonest goes, queueing like anyone else", () => {
  const { G, apart } = fireTower();
  build(G, G.World.placeRoom("security", 1, 74), "an office on the same floor");
  G.runTo(TUESDAY, 18.5);
  const near = G.World.rooms.find((r) => r.type === "security" && r.floor === 1);
  G.Incidents.start("kitchenFire", apart);
  const guard = G.Incidents.current.guard;
  check(guard.room === near, "a guard from three floors up was sent, not the one along the floor");
  check(guard.route.legs.every((l) => l.type === "walk"), "they didn't simply walk");
  G.run(60);

  // By the clock, not by how it feels: four flights (8 minutes) beat a car
  // with a queue; and a guard in a queue gets no place ahead of others.
  const H = fireTower();
  H.G.runTo(TUESDAY, 18.5);
  for (const car of H.G.Elevators.cars.values()) {
    for (let i = 0; i < 12; i++) car.waiting.push({ person: { id: -1, role: "nobody" }, floor: 4, dest: 0, direction: -1, since: 0 });
  }
  const guardsAhead = [];
  const call = H.G.Elevators.call.bind(H.G.Elevators);
  H.G.Elevators.call = (person, leg) => {
    const ahead = H.G.Elevators.cars.get(leg.transitId).waiting.length;
    call(person, leg);
    if (person.target === "incident") guardsAhead.push([ahead, H.G.Elevators.cars.get(leg.transitId).waiting.findIndex((w) => w.person === person)]);
  };
  H.G.Incidents.start("kitchenFire", H.kitchen);
  const queued = H.G.Incidents.current.guard;
  for (let i = 0; i < 40 && queued.state === "walking"; i++) H.G.People.update(0.25);
  check(guardsAhead.length === 1 && guardsAhead[0][0] >= 12 && guardsAhead[0][1] === guardsAhead[0][0], `the guard joined a queue of ${guardsAhead[0]?.[0]} at place ${guardsAhead[0]?.[1]}, not at the back`);
  for (const car of H.G.Elevators.cars.values()) car.waiting = [];
});

// Ten floors up to a Security office, with a public elevator at the left,
// a staff lift by the office unless `staffLift` is false, stairs from 9F to
// 10F, and a restaurant on 1F near the elevator, with another out at tile
// `farAt` if it's given.
function tallTower({ staffLift = true, farAt = null } = {}) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 10; f++) G.World.buildFloorRun(f, 0, f <= 1 ? 179 : 79);
  build(G, G.World.placeRoom("lobby", 0, 0), "a lobby");
  build(G, G.World.placeTransit("elevator", 10, 0, 10), "an elevator");
  if (staffLift) build(G, G.World.placeTransit("staffLift", 32, 0, 10), "a staff lift");
  build(G, G.World.placeTransit("stairs", 60, 8, 9), "stairs");
  build(G, G.World.placeRoom("security", 10, 14), "a Security office");
  build(G, G.World.placeRoom("restaurant", 0, 34), "a restaurant");
  if (farAt !== null) build(G, G.World.placeRoom("restaurant", 0, farAt), "a restaurant a long way off");
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in/.test(text) || notices.push(text);
  G.Incidents.roll = () => null;
  G.Parking.residentsFrom = 1e8;
  return { G, notices };
}

test("guards take a staff lift or the stairs when that's quicker", () => {
  const { G } = tallTower();
  G.Incidents.startsAt = TUESDAY * 1440 + 9 * 60;
  G.runTo(TUESDAY, 19);
  const kitchen = room(G, "restaurant");
  G.Incidents.start("kitchenFire", kitchen);
  const legs = G.Incidents.current.guard.route.legs;
  const lift = G.World.transit.find((t) => t.kind === "staffLift");
  check(legs.some((l) => l.transitId === lift.id), "the guard didn't take the staff lift beside the office");
  // One flight down: the stairs, at 2 minutes.
  const hurried = G.Routing.plan([{ floor: 9, x: 63.5 }], [{ floor: 8, x: 60.5 }], { staff: true, pace: G.PACES.hurry });
  check(hurried.legs.length === 1 && hurried.legs[0].type === "stairs" && nearly(G.Routing.costMinutes(hurried.cost), 2), `a flight down takes ${G.Routing.costMinutes(hurried.cost)} minutes, expected 2`);
});

test("a save made mid-fire, or during the two weeks, carries on the same", () => {
  const same = (G, minutes, what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save made ${what} didn't load`);
    check(unsaved(H.SaveGame.exportText()) === unsaved(text), `a save made ${what} saves differently once loaded`);
    G.reseed(9);
    H.reseed(9);
    H.Security.isValuable = G.Security.isValuable;
    H.Incidents.roll = G.Incidents.roll;
    G.run(minutes);
    H.run(minutes);
    check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()), `a game reloaded from a save made ${what} drifted from the original`);
    return { text, H };
  };
  const { G, kitchen } = fireTower();
  G.runTo(TUESDAY, 19.5);
  G.Incidents.start("kitchenFire", kitchen);
  G.run(3);
  check(G.Incidents.current && G.Incidents.current.guard.route, "the guard isn't on the way");
  const { text } = same(G, 26 * 60, "with a guard on the way to a fire");
  // Saved while paused, just after the guard's office was demolished.
  const P = fireTower();
  P.G.runTo(TUESDAY, 19.5);
  P.G.Incidents.start("kitchenFire", P.kitchen);
  P.G.run(3);
  P.G.World.demolishAt(P.office.floor, P.office.tileStart);
  same(P.G, 120, "just after the office of the guard on the way was demolished");
  const { G: B, kitchen: burnt } = fireTower({ offices: 0 });
  B.runTo(TUESDAY, 19.5);
  B.Incidents.start("kitchenFire", burnt);
  B.run(35);
  same(B, 4 * 1440, "with a fire out of hand");
  const { G: C } = fireTower({ begun: false });
  C.Parking.residentsFrom = null;
  C.runTo(1, 12);
  check(C.Incidents.startsAt !== null && !C.Incidents.begun(), "the two weeks haven't started");
  const { H } = same(C, 15 * 1440, "during the two weeks");
  check(H.Incidents.begun(), "the two weeks started over");

  const damaged = {
    "a fire in a room that isn't there": (d) => (d.incidents.current.roomId = 9999),
    "a fire of an unknown kind": (d) => (d.incidents.current.kind = "toString"),
    "a maker sent to a fire": (d) => (d.incidents.current.guardId = d.people.list.find((p) => p.role === "maker").id),
    "incidents beginning at a word": (d) => (d.incidents.startsAt = "soon"),
    "a roll for a day to come": (d) => (d.incidents.rolledDay = 99),
    "a room closed for no reason": (d) => (d.world.rooms.find((r) => r.closed).closed.why = "cats"),
    "a room closed until a word": (d) => (d.world.rooms.find((r) => r.closed).closed.until = "Friday"),
    "someone hurt until a word": (d) => (d.people.list[0].hurtUntil = "better"),
    "a resident at the scene": (d) => (d.people.list.find((p) => p.role === "resident" && p.state === "inRoom").state = "atIncident"),
    "nothing where incidents should be": (d) => (d.incidents = null),
  };
  for (const [what, damage] of Object.entries(damaged)) {
    const d = JSON.parse(text);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("the notices and a kitchen's tooltip name floors guards can't reach in 30 minutes", () => {
  // A restaurant 140 tiles from the only elevator, 10 floors down from the
  // office: with a usual wait of 9 minutes and 5 of riding, the walk is too long.
  const { G, notices } = tallTower({ staffLift: false, farAt: 150 });
  G.runTo(2, 12);
  G.Incidents.giveNotice();
  check(/Guards would take 30 minutes or more to reach the kitchens on 1F: a Security office or a staff lift nearer would help\.$/.test(notices.at(-1)), `the notice reads "${notices.at(-1)}"`);
  const [near, far] = G.World.rooms.filter((r) => r.type === "restaurant").sort((a, b) => a.tileStart - b.tileStart);
  check(G.Incidents.reachWarning(near) === null && /^guards about \d+ minutes away$/.test(G.Incidents.describeReach(near)), `the near one says "${G.Incidents.describeReach(near)}", "${G.Incidents.reachWarning(near)}"`);
  check(/^Guards would usually take about \d\d minutes to get here.*Fires can start in 14 days\./.test(G.Incidents.reachWarning(far)), `the far one warns "${G.Incidents.reachWarning(far)}"`);
  // It's worked out once, not every frame, and again when the building changes.
  let plans = 0;
  const plan = G.Routing.plan.bind(G.Routing);
  G.Routing.plan = (...args) => (plans++, plan(...args));
  for (let i = 0; i < 50; i++) G.Incidents.reachWarning(far);
  check(plans === 0, `50 looks at a tooltip planned ${plans} routes`);
  build(G, G.World.placeRoom("security", 1, 150), "an office by the far restaurant");
  G.World.rooms.at(-1).status = "occupied";
  build(G, G.World.placeTransit("stairs", 170, 0, 1), "stairs down from it");
  check(G.Incidents.reachWarning(far) === null && plans >= 1, "an office nearer didn't clear the warning");
  for (const r of G.World.rooms.filter((r) => r.type === "security")) G.World.demolishAt(r.floor, r.tileStart);
  check(/^No guard could get here/.test(G.Incidents.reachWarning(near)), "with no office, a kitchen doesn't warn");
});

// The day-85 and day-61 towers, from before incidents: loading changes
// nothing, and once played they get the notice, then day guards at the
// higher cost two weeks later, and their fires.
// --- The Clinic (milestone 16) ------------------------------------------------

// The fire tower with a clinic on 5F, at tiles 30–39, its staff moved in,
// and everyone calm. `lift` is a staff lift beside it, down to 2F.
function clinicTower({ lift = false, clinic = true } = {}) {
  const F = fireTower({ offices: 0 });
  const { G } = F;
  if (clinic) build(G, G.World.placeRoom("clinic", 4, 40), "a clinic");
  if (lift) build(G, G.World.placeTransit("staffLift", 68, 1, 4), "a staff lift");
  return { ...F, clinic: room(G, "clinic") };
}
const medicsOf = (G, clinic) => G.People.list.filter((p) => p.role === "medic" && p.room === clinic).sort((a, b) => a.slot - b.slot);
// Put someone in their room with nowhere to go.
function stayIn(G, person, more = {}) {
  G.Elevators.forget(person);
  Object.assign(person, {
    state: "inRoom", movingIn: false, route: null, target: null, floor: person.room.floor, x: G.People.homeX(person), idleUntil: 0,
    weekendOuting: false, dinnerAt: 0, dinnerMinutes: 0, ...(person.role === "resident" ? { leaveAt: 1440, returnAt: 0 } : {}), ...more,
  });
  return person;
}
const hurtOne = (G, person) => {
  G.Incidents.current = { hurt: 0 };
  G.Incidents.hurt(person);
  G.Incidents.current = null;
};
const daysHurt = (G, person) => (person.hurtUntil === undefined ? 0 : (person.hurtUntil - G.Clock.totalMinutes) / 1440);
function until(G, minutes, done) {
  for (let i = 0; i < minutes; i++) {
    if (done()) return i;
    G.run(1);
  }
  return done() ? minutes : Infinity;
}

test("the Clinic: 3★, 2F or higher, $60,000, $2,000 a day, a doctor and a nurse by day and a nurse by night", () => {
  const G = newGame();
  G.money(1e6);
  for (const f of [-1, 0, 1]) G.World.floors.set(f, new Set(Array.from({ length: 60 }, (_, i) => i)));
  G.Ratings.stars = 2;
  check(/^Clinics unlock at 3★: grow the tower to 300 people/.test(G.World.canPlaceRoom("clinic", 1, 0).reason), `at 2★ it says "${G.World.canPlaceRoom("clinic", 1, 0).reason}"`);
  G.Ratings.stars = 3;
  check(/build Clinics on 2F or higher$/.test(G.World.canPlaceRoom("clinic", 0, 0).reason), `on 1F it says "${G.World.canPlaceRoom("clinic", 0, 0).reason}"`);
  check(G.World.canPlaceRoom("clinic", -1, 0).reason === "Clinics go above ground: build one on 2F or higher", `on B1 it says "${G.World.canPlaceRoom("clinic", -1, 0).reason}"`);
  build(G, G.World.placeRoom("clinic", 1, 0), "a clinic");
  check(G.World.money === 940000 && G.roomWidth(room(G, "clinic")) === 10, "a clinic isn't 10 tiles for $60,000");

  const { G: H, clinic } = clinicTower();
  H.runTo(2, 12);
  const [doctor, day, night] = medicsOf(H, clinic);
  check(clinic.status === "occupied" && medicsOf(H, clinic).length === 3, "a clinic doesn't have a staff of three");
  check(H.Clinic.isOpen(clinic) && doctor.state === "inRoom" && day.state === "inRoom" && night.state === "offsite", "at noon it isn't the doctor and a nurse who are in");
  check(H.Clinic.onDuty(clinic) === "the doctor and a nurse" && H.Clinic.sign(clinic) === "Open", `at noon, on duty: ${H.Clinic.onDuty(clinic)}`);
  H.runTo(2, 22);
  check(!H.Clinic.isOpen(clinic) && doctor.state === "offsite" && day.state === "offsite" && night.state === "inRoom", "at 10pm it isn't just the night nurse who's in");
  check(H.Clinic.onDuty(clinic) === "a nurse" && H.Clinic.sign(clinic) === "Nurse on call", `at night the sign says "${H.Clinic.sign(clinic)}"`);
  let wages = 0;
  const popup = H.Economy.popupOverRoom;
  H.Economy.popupOverRoom = (r, text, color) => {
    if (r === clinic && text === "Wages -$2,000") wages++;
    return popup(r, text, color);
  };
  H.runTo(3, 1);
  check(wages === 1, `the clinic's staff were paid $2,000 ${wages} times at midnight`);
});

test("someone hurt goes to the clinic if it's a short trip, and recovers a day after", () => {
  const { G, clinic } = clinicTower();
  G.runTo(2, 11);
  const residents = G.People.list.filter((p) => p.role === "resident");
  const hurt = stayIn(G, residents[0]);
  hurtOne(G, hurt);
  check(hurt.clinic === clinic && daysHurt(G, hurt) === 3, "a hurt resident a floor away isn't off to the clinic");
  check(until(G, 90, () => hurt.state === "atClinic") < 60, "they never got to the clinic");
  check(G.Clinic.describe(clinic).includes("saw 0 people today"), "they were counted before they'd been seen");
  until(G, 40, () => !hurt.clinic);
  check(daysHurt(G, hurt) > 0.99 && daysHurt(G, hurt) <= 1, `once seen, they're hurt for ${daysHurt(G, hurt)} more days`);
  check(G.Clinic.describe(clinic).includes("saw 1 person today"), `the clinic says "${G.Clinic.describe(clinic)}"`);
  check(hurt.stress >= 25, "being seen took away the stress of being hurt");
  until(G, 60, () => hurt.state === "inRoom");
  check(hurt.state === "inRoom", "they didn't go back home");
  G.run(25 * 60);
  check(hurt.hurtUntil === undefined, "they hadn't recovered a day later");
  check(hurt.clinicAt === undefined, "being seen for an injury used up their week's visit for stress");

  // A long queue makes the same trip too long, and the nurse comes instead.
  const other = stayIn(G, residents[1]);
  G.Clinic.longestTrip = () => 5;
  hurtOne(G, other);
  check(!other.clinic && G.Clinic.isWaiting(other), "someone with a long trip isn't waiting for the nurse");
  until(G, 90, () => daysHurt(G, other) <= 1);
  check(daysHurt(G, other) <= 1 && clinic.today.calls === 1, "the nurse didn't come to someone with a long trip");
});

test("house calls: 5 floors and 60 tiles, to hurt people day and night, by a nurse and never the doctor", () => {
  const { G, clinic, touching } = clinicTower();
  const at = (floor, x) => G.Clinic.covers(clinic, { floor, x });
  check(at(9, 45) && !at(10, 45) && at(-1, 45) && !at(-2, 45), "the reach isn't 5 floors up and down");
  check(at(4, -20) && !at(4, -21) && at(4, 110) && !at(4, 111), "the reach isn't 60 tiles either side");
  check(G.Clinic.reachLabel(clinic) === "1F–5F, 60 tiles either side (all of those floors)", `its reach reads "${G.Clinic.reachLabel(clinic)}"`);

  G.runTo(2, 23);
  const [doctor, , nurse] = medicsOf(G, clinic);
  const resident = stayIn(G, G.People.list.find((p) => p.role === "resident"));
  hurtOne(G, resident);
  check(!resident.clinic && G.Clinic.isWaiting(resident), "at 11pm a hurt resident isn't waiting in for the nurse");
  check(until(G, 90, () => nurse.state === "onCall") < 90 && nurse.patient === resident, "the night nurse didn't come");
  check(Math.abs(nurse.x - resident.x) < 1 && nurse.floor === resident.floor, "the nurse isn't with the patient");
  check(/a nurse is with someone at the Condo on 4F/.test(G.Clinic.describe(clinic).join(" · ")), `the clinic says "${G.Clinic.describe(clinic).join(" · ")}"`);
  until(G, 40, () => !nurse.patient);
  check(daysHurt(G, resident) <= 1 && clinic.today.calls === 1, "the nurse's visit didn't help");
  until(G, 60, () => nurse.state === "inRoom");
  check(nurse.state === "inRoom" && doctor.state === "offsite", "the nurse didn't go back to the clinic");

  // By day, two hurt at once: one nurse sees to both, and the doctor stays.
  G.runTo(3, 10);
  const makers = G.People.list.filter((p) => p.room === touching);
  const walk = G.Clinic.withinTrip;
  G.Clinic.withinTrip = () => null;
  for (const p of makers) {
    stayIn(G, p);
    hurtOne(G, p);
  }
  let out = 0;
  until(G, 180, () => {
    out = Math.max(out, medicsOf(G, clinic).filter((p) => p.patient).length);
    check(!doctor.patient && doctor.state === "inRoom", "the doctor left the clinic by day");
    return makers.every((p) => daysHurt(G, p) <= 1);
  });
  G.Clinic.withinTrip = walk;
  check(makers.every((p) => daysHurt(G, p) <= 1) && out === 1, `${out} went out to two hurt makers`);
});

test("a nurse uses a staff lift, or queues for an elevator like anyone else; patients never get the staff lift", () => {
  const call = (lift) => {
    const { G, clinic, beyond } = clinicTower({ lift });
    G.runTo(2, 23);
    const nurse = medicsOf(G, clinic)[2];
    const maker = stayIn(G, G.People.list.find((p) => p.room === beyond), { idleUntil: 1e9 });
    hurtOne(G, maker);
    until(G, 30, () => nurse.route);
    return { G, nurse, legs: nurse.route.legs.filter((l) => l.type === "elevator").map((l) => G.World.transit.find((t) => t.id === l.transitId).kind), maker, clinic };
  };
  const A = call(true);
  check(A.legs.join() === "staffLift", `with a staff lift the nurse went by ${A.legs}`);
  until(A.G, 60, () => A.nurse.state === "onCall");
  check(A.G.Elevators.staffToday(A.G.World.transit.find((t) => t.kind === "staffLift")).medics === 1, "the staff lift didn't count the nurse");
  const text = A.G.SaveGame.exportText();
  check(newGame().SaveGame.load(text), "a save with a nurse noted on a staff lift didn't load");
  const B = call(false);
  check(B.legs.join() === "elevator", `without one the nurse went by ${B.legs}`);
  const car = B.G.Elevators.cars.get(B.nurse.route.legs.find((l) => l.type === "elevator").transitId);
  Object.assign(car, { floor: 0, state: "doors", doorTimer: 60 }); // held at the lobby for an hour
  // Two more people press the button first.
  const leg = B.nurse.route.legs.find((l) => l.type === "elevator");
  for (const id of [801, 802]) car.waiting.push({ person: { id, state: "waitingForElevator", route: { legs: [leg] }, legIndex: 0 }, floor: leg.fromFloor, dest: leg.toFloor, direction: Math.sign(leg.toFloor - leg.fromFloor), since: null });
  until(B.G, 30, () => B.nurse.state === "waitingForElevator");
  check(car.waiting.findIndex((w) => w.person === B.nurse) === 2, "the nurse jumped the queue");

  // Only a staff lift reaches this one, so nobody can walk in.
  const { G, clinic, kitchen } = clinicTower({ lift: true });
  for (const t of G.World.transit.filter((t) => t.kind === "elevator")) G.World.demolishAt(4, t.tileStart);
  G.runTo(1, 0);
  check(G.World.transit.length === 1 && kitchen, "the elevators are still there");
  check(G.Clinic.withinTrip({ role: "resident", floor: 3, x: 30 }, [clinic]) === null, "a resident could ride the staff lift to the clinic");
});

test("who can come: makers, residents and guests. Visitors are seen to where they are, then go home", () => {
  const { G, clinic, kitchen } = clinicTower();
  G.runTo(2, 12);
  const here = { floor: 4, x: 30 };
  for (const role of ["maker", "resident", "guest"]) check(G.Clinic.withinTrip({ role, ...here }) === clinic, `a ${role} can't go to the clinic`);
  for (const role of ["shopper", "shopkeeper", "housekeeper", "guard"]) check(G.Clinic.withinTrip({ role, ...here }) === null, `a ${role} went to the clinic`);

  // A real fire gets out of hand, with visitors and a keeper in the kitchen.
  G.runTo(2, 19.5);
  G.Incidents.start("kitchenFire", kitchen);
  G.run(29);
  const inside = G.Incidents.peopleIn(kitchen);
  const visitors = inside.filter((p) => p.role === "shopper");
  const keeper = inside.find((p) => p.role === "shopkeeper");
  check(visitors.length > 0 && keeper, "nobody from outside stayed to help");
  G.run(2);
  check([...visitors, keeper].every((p) => p.state === "inRoom" && !p.movingOut && G.Clinic.isWaiting(p) && G.Stress.isHurt(p)), "hurt visitors and the keeper aren't waiting where they are for the nurse");
  const seen = until(G, 240, () => !G.People.list.some((p) => visitors.includes(p)));
  check(seen < 240, "a hurt visitor never went home");
  check(visitors.every((p) => p.bought === 0), "a hurt visitor paid");
  check(clinic.today.calls >= 1, "the nurse never came to the kitchen");
  G.run(60);
  check(keeper.state === "offsite", "the keeper of a closed kitchen didn't go home");

  // A resident hurt at the restaurant after the clinic has shut waits
  // there for the nurse, even one who's only on the way back from another
  // call, and then goes home. Their dinner's over.
  const R = clinicTower();
  R.G.runTo(2, 20.75);
  const nurse = medicsOf(R.G, R.clinic)[2];
  const diner = stayIn(R.G, R.G.People.list.find((p) => p.role === "resident"));
  Object.assign(diner, {
    state: "eating", target: "restaurant", floor: 1, x: 20, seatX: 20, dinnerRoom: R.kitchen, dinnerDay: 2, dinnerAt: 20 * 60, dinnerMinutes: 90,
  });
  Object.assign(nurse, { state: "walking", x: 60, target: "room", route: { legs: [{ type: "walk", floor: 4, toX: R.G.People.homeX(nurse) }] }, legIndex: 0 });
  hurtOne(R.G, diner);
  R.G.Incidents.closeRoom(R.kitchen, 3, "fire");
  check(diner.state === "eating" && R.G.Clinic.isWaiting(diner), "a resident hurt at dinner didn't wait for the nurse");
  check(until(R.G, 120, () => daysHurt(R.G, diner) <= 1) < 120 && diner.floor === 1, "the nurse didn't come to them at the restaurant");
  until(R.G, 60, () => diner.state === "inRoom");
  check(diner.state === "inRoom" && !diner.dinnerRoom, "they didn't go home once they'd been seen");

  // With no clinic, or none that reaches, they just go home.
  const N = clinicTower({ clinic: false });
  N.G.runTo(2, 19.5);
  const visitor = N.G.People.list.find((p) => p.role === "shopper" && p.state === "inRoom");
  hurtOne(N.G, visitor);
  check(visitor.movingOut && visitor.hurtUntil === undefined, "with no clinic, a hurt visitor didn't just go home");
});

test("people in the red: 15 off, once a week, ten visits a day at most, and one house call", () => {
  const { G, clinic } = clinicTower();
  G.runTo(2, 11);
  const residents = G.People.list.filter((p) => p.role === "resident").map((p) => stayIn(G, p, { stress: 90 }));
  const calls = [];
  const goTo = G.Clinic.goTo.bind(G.Clinic);
  G.Clinic.goTo = (nurse, p) => {
    calls.push({ p, stress: p.stress, top: Math.max(...G.People.list.filter((q) => G.Clinic.isStressedOut(q)).map((q) => q.stress)) });
    return goTo(nurse, p);
  };
  const eased = [];
  const see = G.Clinic.see.bind(G.Clinic);
  G.Clinic.see = (p, c) => {
    const before = p.stress;
    see(p, c);
    eased.push({ p, by: before - p.stress });
  };
  // Three days with nobody ever resting.
  G.Stress.update = () => G.Stress.refreshWorking();
  for (let day = 2; day < 5; day++) {
    const before = calls.length;
    G.runTo(day, 23);
    check(calls.length - before <= 1, `${calls.length - before} house calls to stressed people on day ${day}`);
    check(clinic.today.visits <= 10, `${clinic.today.visits} visits on day ${day}`);
  }
  check(calls.length > 0 && calls.every((c) => c.stress === c.top), "the house call didn't go to the most stressed person in reach");
  check(eased.length > 0 && eased.every((e) => e.by === 15), `a visit took off ${eased.map((e) => e.by)}`);
  check(new Set(eased.map((e) => e.p)).size === eased.length, "someone was seen twice in a week");
  check(residents.filter((p) => p.clinicAt !== undefined).length === residents.length, "some residents were never seen in three days");
  residents[0].stress = 80;
  stayIn(G, residents[0]);
  check(!G.Clinic.isStressedOut(residents[0]), "someone could be seen again within the week");
  residents[0].clinicAt -= 7 * 1440;
  check(G.Clinic.isStressedOut(residents[0]), "someone couldn't be seen again after a week");

  // No house call to anyone stressed while somebody's hurt.
  const H = clinicTower();
  H.G.runTo(2, 9);
  H.G.Clinic.todayFor(H.clinic).callAt = 0;
  H.G.Clinic.withinTrip = () => null;
  const [hurt, , stressed] = H.G.People.list.filter((p) => p.role === "resident").map((p) => stayIn(H.G, p));
  stressed.stress = 95;
  hurtOne(H.G, hurt);
  H.G.run(6);
  check(medicsOf(H.G, H.clinic).some((p) => p.patient === hurt), "the nurse went to someone stressed before someone hurt");
  until(H.G, 200, () => H.clinic.today.callAt === null);
  check(H.clinic.today.callAt === null && daysHurt(H.G, hurt) <= 1, "the day's house call was lost");

  // A call that comes to nothing isn't the day's call: someone else gets it.
  const K = clinicTower();
  K.G.runTo(2, 9);
  K.G.Clinic.todayFor(K.clinic).callAt = 0;
  K.G.Clinic.withinTrip = () => null;
  const [first, second] = K.G.People.list.filter((p) => p.role === "resident").map((p) => stayIn(K.G, p, { stress: 80 }));
  first.stress = 95;
  K.G.run(6);
  check(medicsOf(K.G, K.clinic).some((p) => p.patient === first), "the nurse isn't off to the most stressed");
  K.G.People.remove(first);
  until(K.G, 200, () => K.clinic.today.callAt === null);
  check(K.clinic.today.calls === 1 && second.room, "the day's house call was used up by someone who'd gone");

  // A guest minds a trip that a resident wouldn't.
  check(K.G.Clinic.longestTrip({ role: "resident" }) === 90 && K.G.Clinic.longestTrip({ role: "guest" }) === 45, "the longest trips aren't 30 and 15 minutes");

  // With two clinics, each person goes to the nearer.
  const T = clinicTower();
  build(T.G, T.G.World.placeRoom("clinic", 4, 78), "a second clinic");
  T.G.runTo(2, 12);
  const [, far] = T.G.World.rooms.filter((r) => r.type === "clinic");
  check(T.G.Clinic.withinTrip({ role: "resident", floor: 4, x: 72 }) === far && T.G.Clinic.withinTrip({ role: "resident", floor: 4, x: 52 }) === T.clinic, "people don't go to the nearer of two clinics");
});

test("the clinic demolished, or its staff gone, with people inside, on the way and out on a call", () => {
  for (const how of ["demolished", "emptied"]) {
    const { G, clinic, touching } = clinicTower();
    G.runTo(2, 10);
    const [inside, going] = G.People.list.filter((p) => p.role === "resident").map((p) => stayIn(G, p));
    hurtOne(G, inside);
    until(G, 60, () => inside.state === "atClinic");
    hurtOne(G, going);
    G.run(2);
    const maker = stayIn(G, G.People.list.find((p) => p.room === touching));
    const walk = G.Clinic.withinTrip;
    G.Clinic.withinTrip = () => null;
    hurtOne(G, maker);
    G.run(6);
    G.Clinic.withinTrip = walk;
    const nurse = medicsOf(G, clinic).find((p) => p.patient);
    check(inside.state === "atClinic" && going.route && going.target === "clinic" && nurse && nurse.patient === maker, "the clinic isn't busy");
    if (how === "demolished") G.World.demolishAt(4, 40);
    else {
      G.Economy.moveOut(clinic);
      clinic.moveInAt = 1e9; // nobody new yet
    }
    check(!G.People.list.some((p) => p.clinic || p.patient), `someone's still on their way after it was ${how}`);
    check(!G.Clinic.isWaiting(maker), `someone's still waiting for a nurse after it was ${how}`);
    check(newGame().SaveGame.load(G.SaveGame.exportText()), `a save made just after it was ${how} didn't load`);
    G.run(120);
    check([inside, going].every((p) => p.state === "inRoom" && daysHurt(G, p) > 2), `its patients aren't back home, unseen, after it was ${how}`);
    check(!G.People.list.some((p) => p.role === "medic" && !p.movingIn && p.state !== "offsite"), `its staff are still about after it was ${how}`);
  }
});

test("a patient who leaves, whose room goes, or whose way is cut off", () => {
  // The nurse's patient: their condo is demolished, or sold up.
  for (const how of ["demolished", "moved out"]) {
    const { G, clinic } = clinicTower();
    G.runTo(2, 23);
    const nurse = medicsOf(G, clinic)[2];
    const patient = stayIn(G, G.People.list.find((p) => p.role === "resident"));
    hurtOne(G, patient);
    until(G, 30, () => nurse.route);
    if (how === "demolished") G.World.demolishAt(patient.room.floor, patient.room.tileStart);
    else G.Economy.moveOut(patient.room);
    check(how !== "demolished" || !nurse.patient, "a nurse is still going to someone whose home is gone");
    check(newGame().SaveGame.load(G.SaveGame.exportText()), `a save made just after a patient ${how} didn't load`);
    G.run(60);
    check(!nurse.patient && nurse.state === "inRoom", `the nurse isn't back after their patient's condo was ${how}`);
  }
  // A visitor to the clinic: on the way, and there.
  for (const when of ["on the way", "there"]) {
    const { G } = clinicTower();
    G.runTo(2, 10);
    const patient = stayIn(G, G.People.list.find((p) => p.role === "resident"));
    hurtOne(G, patient);
    until(G, 60, () => (when === "there" ? patient.state === "atClinic" : patient.route));
    G.Economy.moveOut(patient.room);
    check(!patient.clinic, `someone moving out is still a patient, ${when}`);
    G.run(120);
    check(!G.People.list.includes(patient), `someone who moved out ${when} never left`);
  }
  // No way there any more: the patient's elevators, then the nurse's.
  const A = clinicTower();
  A.G.runTo(2, 10);
  const patient = stayIn(A.G, A.G.People.list.find((p) => p.role === "resident"));
  const before = patient.stress;
  hurtOne(A.G, patient);
  until(A.G, 30, () => patient.route);
  for (const t of [...A.G.World.transit]) A.G.World.demolishAt(4, t.tileStart);
  check(!patient.clinic, "someone with no way there is still going to the clinic");
  A.G.run(20);
  check(patient.state === "inRoom" && patient.stress <= before + 25, `with no way there they're ${patient.state}, at stress ${patient.stress}`);
  const B = clinicTower();
  B.G.runTo(2, 23);
  const nurse = medicsOf(B.G, B.clinic)[2];
  const waiting = stayIn(B.G, B.G.People.list.find((p) => p.role === "resident"));
  hurtOne(B.G, waiting);
  until(B.G, 30, () => nurse.route);
  for (const t of [...B.G.World.transit]) B.G.World.demolishAt(4, t.tileStart);
  check(!nurse.patient, "a nurse with no way there is still on the call");
  B.G.run(120);
  check(nurse.state === "inRoom" && !B.G.Clinic.isWaiting(waiting), `the nurse is ${nurse.state}, and their patient's still waiting`);
});

test("a hotel guest checks out while the clinic has them, and a smoky clinic looks after its own", () => {
  const { G } = clinicTower();
  build(G, G.World.placeRoom("single", 4, 52), "a Single");
  const single = room(G, "single");
  G.runTo(2, 10);
  G.Hotels.checkIn(single, "buyer");
  const guest = G.People.list.find((p) => p.role === "guest" && !p.movingOut);
  until(G, 120, () => guest.arrived);
  hurtOne(G, guest);
  until(G, 60, () => guest.state === "atClinic");
  check(guest.state === "atClinic", `a hurt guest is ${guest.state}, and didn't get to the clinic`);
  single.checkoutAt = 0;
  G.run(1);
  check(guest.movingOut && !guest.clinic, "a guest who's checked out is still a patient");
  G.run(90);
  check(!G.People.list.includes(guest), "a guest who checked out at the clinic never left");

  const { G: H, clinic } = clinicTower();
  H.runTo(2, 12);
  const nurse = medicsOf(H, clinic)[1];
  hurtOne(H, nurse);
  check(daysHurt(H, nurse) === 1, "a hurt nurse wasn't seen to by the clinic");
});

test("a save made mid-visit or mid-house call carries on the same", () => {
  const same = (G, minutes, what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save made ${what} didn't load`);
    check(unsaved(H.SaveGame.exportText()) === unsaved(text), `a save made ${what} saves differently once loaded`);
    G.reseed(9);
    H.reseed(9);
    H.Security.isValuable = G.Security.isValuable;
    H.Incidents.roll = G.Incidents.roll;
    G.run(minutes);
    H.run(minutes);
    check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()), `a game reloaded from a save made ${what} drifted from the original`);
    return text;
  };
  const visiting = (stop) => {
    const { G } = clinicTower();
    G.runTo(2, 10);
    const person = stayIn(G, G.People.list.find((p) => p.role === "resident"));
    hurtOne(G, person);
    until(G, 60, () => stop(person));
    return G;
  };
  same(visiting((p) => p.route), 600, "with someone on the way to the clinic");
  const atClinic = same(visiting((p) => p.state === "atClinic"), 600, "with someone at the clinic");
  const calling = (stop) => {
    const { G, clinic } = clinicTower();
    G.runTo(2, 23);
    const nurse = medicsOf(G, clinic)[2];
    hurtOne(G, stayIn(G, G.People.list.find((p) => p.role === "resident")));
    until(G, 60, () => stop(nurse));
    return G;
  };
  same(calling((p) => p.patient && !p.route), 600, "as a nurse sets off");
  same(calling((p) => p.route), 600, "with a nurse on the way");
  const onCall = same(calling((p) => p.state === "onCall"), 2 * 1440, "with a nurse at a patient's side");

  const damaged = [
    [atClinic, "a visit to a clinic that isn't there", (d) => (d.people.list.find((p) => p.clinicId).clinicId = 9999)],
    [atClinic, "a visit to a condo", (d) => (d.people.list.find((p) => p.clinicId).clinicId = d.world.rooms.find((r) => r.type === "condo").id)],
    [atClinic, "a clinic's day damaged", (d) => (d.world.rooms.find((r) => r.type === "clinic").today = { day: "Friday" })],
    [onCall, "a nurse's patient missing", (d) => (d.people.list.find((p) => p.patientId).patientId = 9999)],
    [onCall, "a resident on a house call", (d) => (d.people.list.find((p) => p.role === "resident").state = "onCall")],
    [onCall, "someone waiting until a word", (d) => (d.people.list[0].waitsUntil = "later")],
  ];
  for (const [text, what, damage] of damaged) {
    const d = JSON.parse(text);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("an older 3★ save gets the notice, two weeks, then day guards", () => {
  const G = newGame(3);
  const notices = [];
  G.ctx.UI.announce = (t) => notices.push(t);
  const text = fs.readFileSync(path.join(ROOT, "tests", "saves", "day-85.json"), "utf8");
  check(G.SaveGame.load(text), "the day-85 save didn't load");
  check(unsaved(G.SaveGame.exportText()) === unsaved(text), "loading an old save changed it");
  const guards = () => G.People.list.filter((p) => p.role === "guard").length;
  check(guards() === 4 && G.Security.wagesPerDay() === 800, "loading an old save hired day guards");
  G.run(5 * 60);
  check(notices.filter((n) => /^In two weeks, fires/.test(n)).length === 1, `playing on announced ${JSON.stringify(notices)}`);
  check(guards() === 4 && G.Security.wagesPerDay() === 800, "an old save paid for day guards during the two weeks");
  // Skip to the last hours of the two weeks.
  const wait = G.Incidents.startsAt - G.Clock.totalMinutes;
  check(wait > 13 * 1440 && wait < 14.5 * 1440, `incidents begin in ${wait / 1440} days`);
  G.Incidents.startsAt = G.Clock.day * 1440 + 11 * 60;
  G.runTo(G.Clock.day, 12.5);
  const offices = G.World.rooms.filter((r) => r.type === "security");
  check(guards() === 8 && G.Security.wagesPerDay() === 1600, `after the two weeks there are ${guards()} guards at ${G.Security.wagesPerDay()} an office`);
  check(offices.every((o) => G.Security.onDuty(o)), "the day guards aren't in");
  // A fire at lunch.
  const cafe = G.KitchenFires.places()[0];
  const money = G.World.money;
  G.Incidents.start("kitchenFire", cafe);
  G.run(61);
  check(!G.Incidents.current && [10000, 50000].includes(money - G.World.money), `the fire cost ${money - G.World.money}`);
});

// --- Burst pipes (milestone 16) -----------------------------------------------

// A 3★ tower of five floors with a lobby along all of 1F and two public
// elevators. From the top: 5F has a Security office and Housekeeping (unless
// they're 0); 4F a condo over a studio and a shop, a Twin over a Single and a
// condo, and a condo over nothing but a planter; and 2F a condo over the
// lobby. Everyone has moved in and incidents have begun, but none comes
// unless a test starts it. Nobody books a hotel room by chance.
function pipeTower({ offices = 1, housekeeping = 1, begun = true, dice = false } = {}) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 4; f++) build(G, G.World.buildFloorRun(f, 0, 119), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 120), "a lobby");
  build(G, G.World.placeTransit("elevator", 30, 0, 4), "an elevator");
  build(G, G.World.placeTransit("elevator", 110, 0, 4), "another elevator");
  const place = (type, floor, tile) => {
    build(G, G.World.placeRoom(type, floor, tile), `a ${type}`);
    return G.World.rooms.at(-1);
  };
  const rooms = {
    condo: place("condo", 3, 40), studio: place("sewing", 2, 40), shop: place("shop", 2, 48),
    twin: place("twin", 3, 60), single: place("single", 2, 58), lower: place("condo", 2, 64),
    lone: place("condo", 3, 84), planter: place("planter", 2, 86), low: place("condo", 1, 84),
    office: offices ? place("security", 4, 10) : null, housekeeping: housekeeping ? place("housekeeping", 4, 20) : null,
  };
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in/.test(text) || notices.push(text);
  G.Security.isValuable = () => false;
  G.Parking.residentsFrom = 1e8;
  G.Hotels.whoBooks = () => null;
  if (begun) {
    G.Incidents.startsAt = TUESDAY * 1440 + 9 * 60;
    G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
  }
  if (!dice) G.Incidents.roll = () => null;
  const burst = (r) => G.Incidents.start("burstPipe", r);
  // Guests who checked in just now, for three nights, and are in their room.
  const checkIn = (r, party) => {
    G.Hotels.checkIn(r, party);
    r.nights = 3;
    r.checkoutAt = (G.Clock.day + 3) * 1440 + 600;
    G.World.setRoomStatus(r, "occupied");
    const guests = G.People.list.filter((p) => p.role === "guest" && p.room === r && !p.movingOut);
    for (const g of guests) stayIn(G, g, { arrived: true, outings: {}, dinnerDay: 99, snackDay: 99, snackAt: 0 });
    return guests;
  };
  const living = (r) => G.People.list.filter((p) => p.room === r && !p.movingOut && p.role !== "shopper");
  return { G, notices, burst, checkIn, living, ...rooms };
}
const noneCanGo = (G) => (G.Security.canRespond = () => false);

test("a burst pipe with a guard in time: $5,000, and one room to clean", () => {
  const { G, notices, burst, living, condo, studio, shop } = pipeTower();
  G.runTo(TUESDAY, 20);
  const money = G.World.money;
  const before = G.World.rooms.filter((r) => r.closed || r.needsCleaning).length;
  burst(condo);
  const started = G.Clock.totalMinutes;
  check(/^A pipe has burst in the Condo on 4F! A guard from 5F is on the way, about \d+ minutes? away\.$/.test(notices.at(-1)), `it was announced as "${notices.at(-1)}"`);
  check(before === 0 && G.BurstPipes.isLeaking(condo) && !G.BurstPipes.isLeaking(studio), "the water is in the wrong room");
  check(G.Housekeeping.waitingRooms().length === 0, "Housekeeping would clean a room with the water still running");
  check(/^burst pipe, for \d+ minutes?: a guard is on the way, about/.test(G.Incidents.describeHere(condo)), `the tooltip says "${G.Incidents.describeHere(condo)}"`);
  check(G.Incidents.describeScene() === "burst pipe at the Condo on 4F", `the guard's says "${G.Incidents.describeScene()}"`);
  let plans = 0;
  const plan = G.Routing.plan.bind(G.Routing);
  G.Routing.plan = (...args) => {
    if (args[2] && args[2].pace !== G.PACES.felt) plans++;
    return plan(...args);
  };
  while (G.Incidents.current && G.Clock.totalMinutes < started + 70) G.run(0.25);
  G.Routing.plan = plan;
  const took = Math.round(G.Clock.totalMinutes - started);
  check(plans <= 2, `the guard's way was planned ${plans} times on one trip`); // (looking again while queueing)
  check(took < 30 && G.World.money === money - 5000, `after ${took} minutes it cost ${money - G.World.money}`);
  check(notices.at(-1) === `Burst pipe in the Condo on 4F: a guard turned the water off in ${took} minutes. $5,000 of repairs, and one room to clean. Housekeeping will clean up.`, `it ended with "${notices.at(-1)}"`);
  const wet = G.World.rooms.filter((r) => r.needsCleaning);
  check(wet.length === 1 && wet[0] === condo && !G.World.rooms.some((r) => r.closed), "more than the one room was affected");
  check(!shop.needsCleaning && !G.People.list.some((p) => G.Stress.isHurt(p)), "the shop got wet, or someone was hurt");
  // Its owners live there as usual, and Housekeeping comes in the morning.
  G.runTo(TUESDAY + 1, 3);
  check(condo.status === "occupied" && living(condo).every((p) => p.state === "inRoom"), "the owners didn't sleep at home");
  check(G.Housekeeping.describeRoom(condo) === "needs cleaning after a burst pipe", `it says "${G.Housekeeping.describeRoom(condo)}"`);
  G.runTo(TUESDAY + 1, 12);
  check(!("needsCleaning" in condo) && !("cleanersAt" in condo), "the condo wasn't cleaned by noon");
});

test("a burst pipe with nobody in time: $30,000, and the rooms below close for 2 days", () => {
  const { G, notices, burst, living, condo, studio, shop, single, lower } = pipeTower();
  G.runTo(TUESDAY, 15); // makers at work, shop open
  noneCanGo(G);
  const money = G.World.money;
  const owed = studio.rentOwed;
  const makers = living(studio);
  check(makers.some((p) => p.state === "inRoom") && G.Shops.isOpen(shop), "nobody's at work below, so there's nobody to send home");
  burst(condo);
  G.run(29);
  check(!G.World.rooms.some((r) => r.closed) && !G.BurstPipes.isLeaking(studio), "it came through before 30 minutes were up");
  G.run(2);
  check(G.Incidents.isClosed(studio) && G.Incidents.isClosed(shop) && !G.Incidents.isClosed(condo), "the rooms below didn't close");
  check(!single.closed && !lower.closed && !single.needsCleaning, "a room that isn't under it was affected");
  check(/^water coming through from the burst pipe above: no guard can get there/.test(G.Incidents.describeHere(studio)), `below it says "${G.Incidents.describeHere(studio)}"`);
  check(!G.Shops.isOpen(shop), "a shop with the ceiling coming in is open");
  check(G.World.money === money, "the bill came early");
  G.run(30);
  check(!G.Incidents.current && G.World.money === money - 30000, `after an hour it had cost ${money - G.World.money}`);
  check(/^Burst pipe in the Condo on 4F: no guard could get there: none of them is at work\. After 30 minutes the water came through to the floor below\. \$30,000 of repairs in all\. 2 rooms below are closed, and open again on Thursday\. Housekeeping will clean up\.$/.test(notices.at(-1)), `it ended with "${notices.at(-1)}"`);
  check(G.Incidents.describeClosed(studio) === "closed after a leak from above, opens again on Thursday", `the studio says "${G.Incidents.describeClosed(studio)}"`);
  G.run(60);
  check(makers.every((p) => p.state === "offsite") && !G.People.list.some((p) => p.role === "shopper" && p.room === shop), "people are still in a closed studio or shop");
  // Shut all Wednesday; open on Thursday, with the same people.
  const days = shop.weekDays;
  for (let hour = 8; hour <= 20; hour += 2) {
    G.runTo(2, hour);
    check(makers.every((p) => p.state === "offsite") && !G.Shops.isOpen(shop), `someone was at work in a closed room at ${hour} on Wednesday`);
  }
  check(![condo, studio, shop].some((r) => r.needsCleaning), "Housekeeping didn't clean the three rooms on Wednesday");
  G.runTo(3, 11);
  check(!studio.closed && !shop.closed && shop.weekDays === days, "they aren't open again, or closed days count towards the shop's review");
  check(makers.some((p) => p.state === "inRoom") && G.Shops.isOpen(shop), "nobody's back at work on Thursday");
  check(G.World.rooms.filter((r) => r.status === "vacant").every((r) => G.ROOM_TYPES[r.type].role === "guest"), "somebody moved out over it");
  check(studio.rentOwed > owed + 2 * 1500, "a closed studio stopped owing rent");
});

test("closed below: a condo's owners stay elsewhere, and a hotel room's guests check out", () => {
  const { G, burst, checkIn, living, twin, single, lower } = pipeTower();
  G.runTo(TUESDAY, 21);
  noneCanGo(G);
  const inTwin = checkIn(twin, "tourists");
  const inSingle = checkIn(single, "buyer");
  twin.reputation = single.reputation = 0.8;
  const owners = living(lower);
  // One owner is on the way home when it closes, and turns back.
  const [late] = owners;
  for (const p of owners) stayIn(G, p, { stress: 30 });
  G.Elevators.forget(late);
  late.state = "offsite";
  const evening = G.World.money;
  burst(twin);
  G.run(0.5);
  check(inTwin.length === 2 && twin.status === "vacant" && inTwin.every((g) => g.movingOut), "guests in a room with a burst pipe are still there");
  check(single.status === "occupied", "the guests below left before the water came through");
  G.run(28);
  G.People.startTrip(late, "room");
  check(late.route && late.target === "room", "the last owner isn't on the way home");
  G.run(2);
  check(G.Incidents.isClosed(lower) && late.target === "offsite", "an owner on the way home didn't turn back");
  check(single.status === "vacant" && inSingle[0].movingOut && G.Incidents.isClosed(single), "a guest is staying in a closed room");
  check(twin.reputation === 0.8 && single.reputation === 0.8, "a burst pipe spoiled a hotel room's reviews");
  check(lower.status === "occupied" && owners.length === 3, "the condo's owners moved out");
  G.run(75);
  check(owners.every((p) => p.state === "offsite") && !G.People.list.includes(inSingle[0]), "someone is still in, over an hour later");
  G.runTo(TUESDAY + 1, 0.2);
  check(G.Economy.lastHotel === 0 && G.World.money < evening, "a night nobody slept there was paid for");
  // No bookings while it's closed, however many want one. The twin upstairs
  // isn't closed, so it can be booked as soon as it's clean.
  G.Hotels.whoBooks = (r) => (r.type === "twin" ? "tourists" : "buyer");
  const stress = owners.map((p) => p.stress);
  for (let hour = 2; hour <= 22; hour += 4) {
    G.runTo(2, hour);
    check(owners.every((p) => p.state === "offsite") && single.status === "vacant" && single.nextGuestsAt == null, `at ${hour} on Wednesday somebody was staying in a closed room`);
  }
  check(twin.status !== "vacant" || twin.nextGuestsAt != null, "the twin wasn't booked again once it was clean");
  check(owners.every((p, i) => p.stress < stress[i]), "the owners got no rest while they were away");
  G.runTo(3, 5);
  check(owners.every((p) => p.state === "inRoom") && lower.status === "occupied" && !lower.closed, "the owners didn't come home on Thursday");
  G.runTo(3, 22);
  check(single.status !== "vacant" || single.nextGuestsAt != null, "the Single wasn't booked once it opened");
});

test("a booking, a party on its way and a hurt guest when a hotel room's pipe bursts", () => {
  const A = pipeTower();
  A.G.runTo(TUESDAY, 15);
  Object.assign(A.single, { nextGuestsAt: A.G.Clock.totalMinutes + 20, nextParty: "buyer", nextLevel: "normal" });
  A.burst(A.single);
  A.G.run(30);
  check(A.single.status === "vacant" && A.single.nextGuestsAt === null && !("nextLevel" in A.single), "a party turned up to a flooded room");
  const B = pipeTower();
  B.G.runTo(TUESDAY, 15);
  B.G.Hotels.checkIn(B.twin, "tourists");
  B.G.run(1);
  check(B.twin.status === "checkingIn", "the party isn't on its way up");
  B.burst(B.twin);
  B.G.run(90);
  check(B.twin.status === "vacant" && !B.G.People.list.some((p) => p.role === "guest"), "a party on its way to a flooded room is still about");
  // Hurt the day before, and waiting for the nurse: they're seen to first.
  const C = pipeTower();
  C.G.runTo(TUESDAY, 15);
  const [guest] = C.checkIn(C.single, "buyer");
  C.G.Clinic.waitForNurse(guest);
  guest.waitsUntil = guest.idleUntil = C.G.Clock.totalMinutes + 80;
  C.burst(C.single);
  C.G.run(75);
  check(C.single.status === "occupied" && guest.state === "inRoom" && !C.G.Incidents.current, "a guest waiting for the nurse was turned out");
  C.G.run(10);
  check(C.single.status === "vacant" && guest.movingOut, "they stayed on in a wet room");
});

test("what water does below: nothing to a lobby, a decoration or bare floor, and service rooms stay open", () => {
  for (const which of ["lone", "low"]) {
    const T = pipeTower();
    T.G.runTo(TUESDAY, 20);
    noneCanGo(T.G);
    T.burst(T[which]);
    T.G.run(61);
    check(!T.G.World.rooms.some((r) => r.closed), `with its pipe burst, the ${which} condo closed something`);
    check(T.G.World.rooms.filter((r) => r.needsCleaning).length === 1, "a lobby or a planter needs cleaning");
    check(/There was nothing below that had to close\./.test(T.notices.at(-1)), `it ended with "${T.notices.at(-1)}"`);
  }
  // A Security office and Housekeeping underneath: wet, but open.
  const { G, burst, office, housekeeping } = pipeTower();
  build(G, G.World.buildFloorRun(5, 0, 119), "6F");
  build(G, G.World.placeTransit("stairs", 60, 4, 5), "stairs");
  build(G, G.World.placeRoom("condo", 5, 12), "a condo");
  const top = G.World.rooms.at(-1);
  G.runTo(TUESDAY + 1, 10);
  check(top.status === "occupied", "the new condo isn't sold");
  noneCanGo(G);
  burst(top);
  G.run(61);
  check(office.needsCleaning && housekeeping.needsCleaning && !office.closed && !housekeeping.closed, "service rooms under it aren't wet and open");
  check(G.Security.onDuty(office), "the guards left");
  G.runTo(TUESDAY + 1, 17);
  check(!G.World.rooms.some((r) => r.needsCleaning), "Housekeeping didn't clean up after it");
});

test("with no housekeepers, or none who can come, cleaners arrive from outside", () => {
  const A = pipeTower({ housekeeping: 0 });
  A.G.Hotels.whoBooks = (r) => (r.type === "twin" ? "tourists" : "buyer");
  A.G.runTo(TUESDAY, 10);
  noneCanGo(A.G);
  A.burst(A.twin);
  A.G.run(61);
  check(/The tower has no housekeepers, so cleaners from outside will come on Thursday\. Housekeeping would be quicker\.$/.test(A.notices.at(-1)), `it ended with "${A.notices.at(-1)}"`);
  check(A.G.Housekeeping.describeRoom(A.lower) === "needs cleaning after a burst pipe: cleaners from outside come on Thursday", `it says "${A.G.Housekeeping.describeRoom(A.lower)}"`);
  A.G.runTo(TUESDAY + 1, 23.9);
  check(A.twin.needsCleaning && A.single.needsCleaning && A.twin.nextGuestsAt == null && A.twin.status === "vacant", "a wet hotel room was booked, or cleaned itself early");
  const money = A.G.World.money;
  A.G.run(7);
  check(!A.G.World.rooms.some((r) => r.needsCleaning || r.cleanersAt !== undefined || r.closed), "two days on, a room is still wet or closed");
  check(A.G.World.money - money > -10000, "the cleaners sent a bill");
  A.G.runTo(TUESDAY + 2, 22);
  check([A.twin, A.single].every((r) => r.status !== "vacant" || r.nextGuestsAt != null), "the hotel rooms weren't booked again");
  // Housekeepers who never get round to it.
  const B = pipeTower();
  B.G.runTo(TUESDAY, 20);
  B.burst(B.condo);
  B.G.Housekeeping.pick = () => null;
  B.G.runTo(TUESDAY + 2, 0.5);
  check(!B.condo.needsCleaning && B.condo.cleanersAt === undefined, "a room its housekeepers can't get to is wet for good");
});

test("the burst room, or one below, demolished or emptied, and a guard cut off", () => {
  // Demolished in time, and too late: the bill so far is due, as for a fire.
  for (const [minutes, bill] of [[2, 5000], [31, 30000]]) {
    const A = pipeTower();
    A.G.runTo(TUESDAY, 21); // the night guards have taken over
    if (bill > 5000) noneCanGo(A.G);
    A.burst(A.condo);
    const guard = A.G.Incidents.current.guard;
    A.G.run(minutes);
    const money = A.G.World.money;
    A.G.World.demolishAt(A.condo.floor, A.condo.tileStart);
    check(!A.G.Incidents.current && A.G.World.money === money - bill, `demolished after ${minutes} minutes it cost ${money - A.G.World.money}`);
    check(/^The Condo on 4F was demolished with its pipe burst, which stopped the water\./.test(A.notices.at(-1)), `it said "${A.notices.at(-1)}"`);
    check(A.G.Incidents.isClosed(A.studio) === (bill > 5000), "the rooms below are in the wrong state");
    A.G.run(60);
    if (guard) check(guard.state === "inRoom", `the guard is ${guard.state}, not back in the office`);
    A.G.runTo(TUESDAY + 2, 12);
    check(!A.G.World.rooms.some((r) => r.closed || r.needsCleaning), "rooms below a demolished condo stayed closed or wet");
  }
  // A room below goes while it's leaking; another empties, and re-lets only
  // once it's open.
  const B = pipeTower();
  B.G.runTo(TUESDAY, 12);
  noneCanGo(B.G);
  B.burst(B.condo);
  B.G.run(31);
  B.G.World.demolishAt(B.shop.floor, B.shop.tileStart);
  B.G.Economy.moveOut(B.studio);
  B.G.run(31);
  check(/The Sewing Studio below is closed, and opens again on Thursday\./.test(B.notices.at(-1)), `it ended with "${B.notices.at(-1)}"`);
  B.G.runTo(TUESDAY + 1, 20);
  check(B.studio.status === "vacant", "new makers moved into a closed studio");
  B.G.runTo(TUESDAY + 2, 17);
  check(B.studio.status === "occupied", "nobody took the studio once it opened");
  // Its owners leave, mid-burst: the guard still comes.
  const C = pipeTower();
  C.G.runTo(TUESDAY, 20);
  C.burst(C.condo);
  C.G.run(1);
  C.G.Economy.moveOut(C.condo);
  C.G.run(40);
  check(/a guard turned the water off/.test(C.notices.at(-1)) && C.condo.needsCleaning, `with its owners gone: "${C.notices.at(-1)}"`);
  // Cut off: both elevators go. The owners above and below are shut in, and
  // stay at home rather than fret about it.
  const D = pipeTower();
  D.G.runTo(5, 1);
  for (const p of [...D.living(D.lower), ...D.living(D.twin)]) stayIn(D.G, p, { stress: 0 });
  D.burst(D.twin);
  D.G.run(1);
  for (const t of [...D.G.World.transit]) D.G.World.demolishAt(t.floorBottom, t.tileStart);
  check(D.G.Incidents.current.guard === null, "a guard with no way there is still on the way");
  D.G.run(120);
  check(/no guard could get there: the guards at work have no way to get to it/.test(D.notices.at(-1)), `cut off, it ended with "${D.notices.at(-1)}"`);
  check(D.G.Incidents.isClosed(D.lower) && D.living(D.lower).every((p) => p.state === "inRoom" && p.stress < 1), "owners with no way out are stressed by a closed door");
  build(D.G, D.G.World.placeTransit("elevator", 30, 0, 4), "a new elevator");
  D.G.run(90);
  check(D.living(D.lower).every((p) => p.state === "offsite"), "the owners didn't leave once they could");
});

test("owners whose home is closed aren't judged at the weekly review", () => {
  // On Sunday it's closed over the review; on Saturday it opens that midnight.
  for (const [day, name] of [[6, "Sunday"], [5, "Saturday"]]) {
    const { G, burst, living, condo, twin, lower } = pipeTower();
    G.runTo(day, 20);
    noneCanGo(G);
    burst(twin);
    G.run(65);
    G.runTo(6, 23.5);
    for (const r of [condo, lower]) for (const p of living(r)) p.stress = 90;
    G.runTo(7, 0.2);
    check(condo.status === "vacant" && lower.status === "occupied", `closed on ${name}: after the review the open condo is ${condo.status} and the closed one ${lower.status}`);
  }
});

test("makers sent home from a closed studio in the afternoon don't turn back at the elevator", () => {
  const { G, burst, living, condo, studio } = pipeTower();
  G.runTo(TUESDAY, 15);
  noneCanGo(G);
  const makers = living(studio);
  for (const p of makers) stayIn(G, p, { lunchAt: 12 * 60, lunchMinutes: 40, lunchDay: TUESDAY, lunchCafe: null, lunchDoneAt: null, leaveAt: 18 * 60 });
  burst(condo);
  G.run(31);
  G.popups.length = 0;
  let queued = false;
  let back = false;
  for (let i = 0; i < 240; i++) {
    G.run(0.25);
    if (makers.some((p) => p.state === "waitingForElevator")) queued = true;
    if (makers.some((p) => p.route && p.target === "room")) back = true;
  }
  check(queued && !back && !G.popups.some((t) => /^Lunch at the desk/.test(t)), `makers leaving a closed studio: queued ${queued}, turned back ${back}`);
  check(makers.every((p) => p.state === "offsite"), "the makers are still in an hour later");
});

test("every kind shares the dice: no more incidents, and burst pipes at any hour, in rooms that are lived in", () => {
  const { G, condo, single, lower } = pipeTower({ dice: true });
  build(G, G.World.placeRoom("restaurant", 1, 40), "a restaurant");
  G.runTo(TUESDAY + 1, 0.1);
  const population = G.People.population;
  G.People.population = () => 480;
  G.World.rooms.at(-1).status = "occupied";
  const kinds = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
  const hours = new Set();
  for (let day = 0; day < 2800; day++) {
    G.Clock.totalMinutes += 1440;
    G.Incidents.newDay();
    const { due } = G.Incidents;
    if (!due) continue;
    kinds[due.kind]++;
    if (due.kind === "burstPipe") hours.add(Math.floor((due.at % 1440) / 60));
    check(Math.floor(due.at / 1440) === G.Clock.day, "an incident was timed for another day");
  }
  const total = Object.values(kinds).reduce((a, b) => a + b, 0);
  check(total > 340 && total < 460, `400 weeks at 480 people had ${total} incidents, expected about 400`);
  // A quarter each on weekdays. At weekends nobody's in the studios, so a third
  // each of the other three: 23 in 84 of theirs over the week, and 15 in 84.
  const share = (kind) => kinds[kind] / total;
  check(["kitchenFire", "burstPipe", "stuckElevator"].every((kind) => Math.abs(share(kind) - 0.27) < 0.07) && Math.abs(share("workshopAccident") - 0.18) < 0.07, `the incidents were shared out as ${JSON.stringify(kinds)}`);
  check(hours.size === 24, `burst pipes came in ${hours.size} of the day's hours`);
  G.People.population = population;
  // Not in an unsold condo, or one that's closed or still wet.
  check(G.BurstPipes.places().includes(condo) && G.BurstPipes.places().includes(single), "nowhere for a pipe to burst");
  condo.status = "vacant";
  single.cleanersAt = 1e9;
  lower.closed = { until: 1e9, why: "leak" };
  check(![condo, single, lower].some((r) => G.BurstPipes.places().includes(r)), "a pipe could burst in an unsold, wet or closed room");
  // One that's due goes off by itself.
  const T = pipeTower();
  T.G.runTo(TUESDAY, 11);
  T.G.Incidents.due = { kind: "burstPipe", at: T.G.Clock.totalMinutes + 5 };
  T.G.run(6);
  check(T.G.Incidents.current && T.G.Incidents.current.kind === "burstPipe" && T.G.Incidents.due === null, "a pipe that was due didn't burst");
});

test("the notices name burst pipes, and a tower already past its notice gets a short one and 3 days", () => {
  const A = pipeTower({ begun: false });
  A.G.Parking.residentsFrom = null;
  A.G.runTo(0, 12);
  const [notice] = A.notices.slice(-1);
  check(/^In two weeks, fires can start in the kitchens of restaurants and cafés, pipes can burst in condos and hotel rooms, accidents can happen in studios, and elevators can get stuck\. A guard who gets there/.test(notice), `the notice reads "${notice}"`);
  A.G.runTo(14, 9.1);
  check(/From today, fires can start in the kitchens of restaurants and cafés, pipes can burst in condos and hotel rooms, accidents can happen in studios, and elevators can get stuck\./.test(A.notices.at(-1)), `when they began: "${A.notices.at(-1)}"`);
  check(!A.notices.some((n) => / too\. /.test(n)), "a tower that had both in its notice was told again");

  // Incidents begun before there were burst pipes: as its save would be.
  const B = pipeTower({ dice: true });
  B.G.runTo(TUESDAY + 1, 12);
  B.G.Incidents.due = null;
  const old = JSON.parse(B.G.SaveGame.exportText());
  delete old.incidents.kindsFrom;
  const text = JSON.stringify(old);
  const H = newGame();
  const notices = [];
  H.ctx.UI.announce = (t) => notices.push(t);
  check(H.SaveGame.load(text) && unsaved(H.SaveGame.exportText()) === unsaved(text), "a save from before burst pipes changed when loaded");
  H.Security.isValuable = () => false;
  H.People.population = () => 1e9; // as many as the dice allow
  H.run(1);
  check(notices.length === 1 && notices[0].startsWith("In 3 days, pipes can burst in condos and hotel rooms, accidents can happen in studios, and elevators can get stuck too. If a guard gets to a burst pipe within 30 minutes, there's one room to clean. If not, the rooms below close for 2 days. If a guard gets to an accident within 30 minutes, "), `it was told ${JSON.stringify(notices)}`);
  const from = H.Incidents.kindStartsAt("burstPipe");
  check(from === (TUESDAY + 4) * 1440 + 9 * 60, `pipes can burst from ${from / 1440}`);
  const timed = (day) => {
    let n = 0;
    for (let i = 0; i < 400; i++) {
      H.Clock.totalMinutes = day * 1440 + 1;
      const due = H.Incidents.roll();
      if (due) n++;
      if (due) check(due.at >= from, `a pipe was due at ${due.at / 1440}, before ${from / 1440}`);
    }
    return n;
  };
  const now = H.Clock.totalMinutes;
  check(timed(TUESDAY + 3) === 0 && timed(TUESDAY + 4) > 0 && timed(TUESDAY + 5) > 0, "the three days' grace wasn't kept");
  H.Clock.totalMinutes = now;
  H.Incidents.roll = () => null;
  H.run(1440);
  check(notices.length === 1, "it was told twice");
  check(JSON.parse(H.SaveGame.exportText()).incidents.kindsFrom.burstPipe === from, "the grace isn't saved");

  // Partway through the two weeks: no sooner than the rest.
  const C = pipeTower({ begun: false });
  C.G.Incidents.startsAt = 10 * 1440 + 540;
  C.G.runTo(0, 8);
  check(C.G.Incidents.kindStartsAt("burstPipe") === C.G.Incidents.startsAt && /^In 10 days, pipes can burst/.test(C.notices.at(-1)), `partway through, it was told "${C.notices.at(-1)}"`);
});

test("condos and hotel rooms say when guards are too far away, without a long list", () => {
  const { G, notices, condo, single, shop, lone } = pipeTower();
  G.runTo(TUESDAY, 10);
  check(/^guards about \d+ minutes away$/.test(G.Incidents.describeReach(condo)) && G.Incidents.reachWarning(single) === null, `a condo near the guards says "${G.Incidents.describeReach(condo)}"`);
  check(G.Incidents.describeReach(shop) === null, "a shop, where nothing can happen, says how far guards are");
  G.Security.minutesTo = (r) => (r === lone ? 41 : 10);
  check(/^Guards take about 41 minutes to get here\. If a pipe burst, the rooms below would get wet after 30\./.test(G.Incidents.reachWarning(lone)), `a far one warns "${G.Incidents.reachWarning(lone)}"`);
  check(/reach the condos and hotel rooms on 4F: a Security office/.test(G.Incidents.layoutAdvice()), `the notice would say "${G.Incidents.layoutAdvice()}"`);
  // Out of reach on many floors: how many rooms, not which floors.
  const rooms = G.BurstPipes.rooms;
  G.Security.minutesTo = () => 50;
  G.BurstPipes.rooms = () => Array.from({ length: 9 }, (_, floor) => ({ floor }));
  check(/to reach 9 of the 9 condos and hotel rooms, the studios on 3F, and 2 of the 2 elevators: a Security/.test(G.Incidents.layoutAdvice()), `with nine floors it says "${G.Incidents.layoutAdvice()}"`);
  G.BurstPipes.rooms = rooms;
  check(notices.every((n) => !/undefined|NaN/.test(n)), "a notice has a gap in it");
});

test("a save made mid-burst, while rooms are closed, or just after demolishing something carries on the same", () => {
  const same = (G, minutes, what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save made ${what} didn't load`);
    check(unsaved(H.SaveGame.exportText()) === unsaved(text), `a save made ${what} saves differently once loaded`);
    G.reseed(9);
    H.reseed(9);
    H.Security.isValuable = G.Security.isValuable;
    H.Security.canRespond = G.Security.canRespond;
    H.Incidents.roll = G.Incidents.roll;
    H.Hotels.whoBooks = G.Hotels.whoBooks;
    G.run(minutes);
    H.run(minutes);
    check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()), `a game reloaded from a save made ${what} drifted from the original`);
    check(!H.World.rooms.some((r) => r.closed || r.cleanersAt !== undefined), `after a save made ${what}, a room is still closed or wet`);
    return text;
  };
  const A = pipeTower();
  A.G.runTo(TUESDAY, 20);
  A.burst(A.condo);
  A.G.run(3);
  check(A.G.Incidents.current && A.G.Incidents.current.guard.route, "the guard isn't on the way");
  same(A.G, 2 * 1440, "with a guard on the way to a burst pipe");

  const B = pipeTower();
  B.G.runTo(TUESDAY, 20);
  B.checkIn(B.single, "buyer");
  noneCanGo(B.G);
  B.burst(B.twin);
  B.G.run(40);
  const text = same(B.G, 3 * 1440, "with water coming through");

  // Paused, and something's demolished: each of these, mid-burst, and with a
  // housekeeper in a wet studio.
  for (const which of ["twin", "single", "lower", "housekeeping", "office", "elevators"]) {
    const C = pipeTower();
    C.G.runTo(TUESDAY, 20);
    C.checkIn(C.single, "buyer");
    C.burst(C.twin);
    C.G.run(3);
    const gone = which === "elevators" ? [...C.G.World.transit].map((t) => [t.floorBottom, t.tileStart]) : [[C[which].floor, C[which].tileStart]];
    for (const [floor, tile] of gone) C.G.World.demolishAt(floor, tile);
    same(C.G, 3 * 1440, `just after demolishing (${which}) mid-burst`);
  }
  const D = pipeTower();
  D.G.runTo(TUESDAY, 20);
  noneCanGo(D.G);
  D.burst(D.condo);
  D.G.runTo(TUESDAY + 1, 8.5);
  const cleaning = () => D.G.People.list.find((p) => p.job === D.studio && p.cleaningAt === D.studio);
  while (!cleaning() && D.G.Clock.hour < 17) D.G.run(1);
  const cleaner = cleaning();
  check(cleaner, "nobody came to clean the studio below");
  D.G.World.demolishAt(D.studio.floor, D.studio.tileStart);
  check(cleaner && cleaner.job === null, "a housekeeper is still cleaning a studio that's gone");
  same(D.G, 2 * 1440, "just after demolishing a studio being cleaned");

  const damaged = {
    "a pipe burst in a room that isn't there": (d) => (d.incidents.current.roomId = 9999),
    "cleaners coming at a word": (d) => (d.world.rooms.find((r) => r.cleanersAt).cleanersAt = "soon"),
    "cleaners coming to a clean room": (d) => (d.world.rooms.find((r) => r.cleanersAt).needsCleaning = false),
    "cleaners coming to a planter": (d) => Object.assign(d.world.rooms.find((r) => r.type === "planter"), { cleanersAt: 9000, needsCleaning: true }),
    "an unknown kind of incident to come": (d) => (d.incidents.kindsFrom = { toString: 0 }),
    "burst pipes from a word": (d) => (d.incidents.kindsFrom.burstPipe = "Friday"),
    "nothing where the kinds should be": (d) => (d.incidents.kindsFrom = null),
  };
  for (const [what, damage] of Object.entries(damaged)) {
    const d = JSON.parse(text);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("pipes burst in the day-61 and day-85 towers, and nobody is left stuck", () => {
  for (const name of ["day-61", "day-85"]) {
    const G = newGame(5);
    check(G.SaveGame.load(fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8")), `${name} didn't load`);
    G.Incidents.startsAt = G.Clock.totalMinutes;
    G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
    G.Incidents.roll = () => null;
    G.run(60);
    const condos = () => G.World.rooms.filter((r) => r.type === "condo" && r.status === "occupied").length;
    const before = condos();
    // The one with the most to drip on, and nobody to go.
    const { canRespond } = G.Security;
    noneCanGo(G);
    const count = (r) => G.BurstPipes.roomsBelow(r).filter((b) => G.BurstPipes.closesWhenWet(b)).length;
    const worst = G.BurstPipes.places().sort((a, b) => count(b) - count(a))[0];
    const money = G.World.money;
    G.Incidents.start("burstPipe", worst);
    while (G.Incidents.current) G.run(1);
    G.Security.canRespond = canRespond;
    const closed = G.World.rooms.filter((r) => r.closed);
    check(closed.length === count(worst) && closed.length > 0, `${name}: ${closed.length} rooms closed under it, expected ${count(worst)}`);
    check(Math.abs(money - G.World.money) >= 29000 && money - G.World.money <= 31000, `${name}: it cost ${money - G.World.money}`);
    G.runTo(G.Clock.day + 2, 3);
    check(!G.World.rooms.some((r) => r.closed || r.cleanersAt !== undefined), `${name}: a room is still closed or wet after two days`);
    const owners = G.People.list.filter((p) => p.role === "resident" && closed.includes(p.room) && !p.movingIn && !p.movingOut);
    check(owners.every((p) => p.state === "inRoom" || p.route), `${name}: owners didn't come home`);
    check(condos() >= before - 1, `${name}: ${before - condos()} condos emptied in two days`);
    check(G.People.list.every((p) => G.World.rooms.includes(p.room)), `${name}: someone belongs to a room that's gone`);
  }
});

// --- Workshop accidents (milestone 16) ------------------------------------------

// A 3★ tower of five floors with a lobby along all of 1F and two public
// elevators: a studio of each craft on 3F (the woodwork one touching a sewing
// studio and a condo), and a Security office on 5F, unless it's 0, with a
// Clinic beside it if `clinic` is set. Everyone has moved in and incidents
// have begun, but none comes unless a test starts it. Makers keep the same
// hours, so nothing hangs on when theirs happen to be: 9 to 5, lunch at noon.
function workshopTower({ offices = 1, clinic = 0, begun = true } = {}) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 4; f++) build(G, G.World.buildFloorRun(f, 0, 119), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 120), "a lobby");
  build(G, G.World.placeTransit("elevator", 30, 0, 4), "an elevator");
  build(G, G.World.placeTransit("elevator", 110, 0, 4), "another elevator");
  const place = (type, floor, tile) => {
    build(G, G.World.placeRoom(type, floor, tile), `a ${type}`);
    return G.World.rooms.at(-1);
  };
  const studios = { pottery: place("pottery", 2, 40), sewing: place("sewing", 2, 54), woodwork: place("woodwork", 2, 62), jewellery: place("jewellery", 2, 20) };
  const condo = place("condo", 2, 74);
  const office = offices ? place("security", 4, 10) : null;
  if (clinic) place("clinic", 4, 40);
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in/.test(text) || notices.push(text);
  G.Security.isValuable = () => false;
  G.Parking.residentsFrom = 1e8;
  G.People.lunchBreak = () => ({ lunchAt: 12 * 60, lunchMinutes: 40 });
  const hours = G.People.dailyTimes.bind(G.People);
  G.People.dailyTimes = (r, slot) => (r.type in studios ? { ...hours(r, slot), arriveAt: 540, leaveAt: 1020 } : hours(r, slot));
  if (begun) {
    G.Incidents.startsAt = TUESDAY * 1440 + 9 * 60;
    G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
  }
  G.Incidents.roll = () => null;
  const makers = (r) => G.People.list.filter((p) => p.role === "maker" && p.room === r && !p.movingOut);
  const accident = (r) => G.Incidents.start("workshopAccident", r);
  const untilOver = () => {
    const from = G.Incidents.current.startedAt;
    while (G.Incidents.current && G.Clock.totalMinutes < from + 70) G.run(0.25);
    return Math.round(G.Clock.totalMinutes - from);
  };
  return { G, notices, studios, condo, office, makers, accident, untilOver, ...studios };
}

test("a workshop accident with a guard in time: $5,000, and back at work tomorrow, in any craft", () => {
  const { G, notices, studios, makers, accident, untilOver, office } = workshopTower();
  const called = { pottery: "kiln mishap", sewing: "jammed machine", woodwork: "sawdust fire", jewellery: "torch flare-up" };
  for (const [craft, name] of Object.entries(called)) {
    const studio = studios[craft];
    G.runTo(Math.max(TUESDAY, G.Clock.day + 1) % 7, 11.9); // lunch comes round while they're at it
    check(!studio.closed && makers(studio).every((p) => p.state === "inRoom"), `the ${craft} studio isn't at work`);
    const money = G.World.money;
    accident(studio);
    check(notices.at(-1).endsWith(` in the ${G.ROOM_TYPES[craft].name} on 3F! A guard from 5F is on the way, ${G.Incidents.guardAway()}.`), `it was announced as "${notices.at(-1)}"`);
    check(G.Incidents.describeScene() === `${name} at the ${G.ROOM_TYPES[craft].name} on 3F`, `the guard's tooltip says "${G.Incidents.describeScene()}"`);
    check(new RegExp(`^${name}, for 1 minute: a guard is on the way, about \\d+ minutes? away$`).test(G.Incidents.describeHere(studio)), `the studio's says "${G.Incidents.describeHere(studio)}"`);
    check(G.Incidents.current.guard.room === office && G.Incidents.isHappeningIn(studio) && !G.Incidents.isHappeningIn(studios.sewing === studio ? studios.pottery : studios.sewing), "the accident is in the wrong place, or no guard went");
    const took = untilOver();
    const title = name[0].toUpperCase() + name.slice(1);
    const back = craft === "jewellery" ? "its maker is" : "its makers are";
    const when = G.Clock.day === 4 ? "on Monday" : "tomorrow";
    check(took < 30 && notices.at(-1) === `${title} in the ${G.ROOM_TYPES[craft].name} on 3F: a guard made it safe in ${took} minutes. $5,000 of damage, and ${back} back at work ${when}.`, `it ended with "${notices.at(-1)}"`);
    check(G.World.money === money - 5000, `it cost ${money - G.World.money}`);
    check(!G.People.list.some((p) => G.Stress.isHurt(p)), "someone was hurt with a guard in time");
    check(G.World.rooms.filter((r) => r.closed).map((r) => r.id).join() === String(studio.id) && studio.closed.until === (G.Clock.day + 1) * 1440, "the wrong rooms closed, or for the wrong time");
    G.run(60);
    check(makers(studio).every((p) => p.state === "offsite"), "the makers didn't go home");
  }
  G.runTo(7, 11); // Monday
  check(Object.values(studios).every((r) => r.status === "occupied" && !r.closed && makers(r).every((p) => p.state === "inRoom")), "the makers aren't all back at work");
});

test("a workshop accident with nobody in time: $25,000, closed 3 days, one maker hurt, and no spreading", () => {
  const { G, notices, woodwork, sewing, condo, makers, accident } = workshopTower({ offices: 0 });
  G.runTo(TUESDAY, 15);
  const money = G.World.money;
  const owed = woodwork.rentOwed;
  let plans = 0;
  const plan = G.Routing.plan.bind(G.Routing);
  accident(woodwork);
  check(/! No guard can go: the tower has no Security office\. Build one, so somebody can go\.$/.test(notices.at(-1)), `it was announced as "${notices.at(-1)}"`);
  G.Routing.plan = (...args) => (plans++, plan(...args));
  G.run(29);
  G.Routing.plan = plan;
  check(plans <= 10, `29 minutes of an accident planned ${plans} routes`);
  check(G.World.money === money && !G.People.list.some((p) => G.Stress.isHurt(p)) && makers(woodwork).every((p) => p.state === "inRoom"), "it went wrong before 30 minutes were up, or the makers left it");
  G.run(2);
  const hurt = G.People.list.filter((p) => G.Stress.isHurt(p));
  check(hurt.length === 1 && hurt[0].room === woodwork && hurt[0].stress >= G.HURT_STRESS, `${hurt.length} people were hurt, expected one of its makers`);
  G.run(30);
  check(!G.Incidents.current && G.World.money === money - 25000, `it cost ${money - G.World.money}`);
  check(/^Sawdust fire in the Woodwork Studio on 3F: no guard could get there: the tower has no Security office\. Build one, so somebody can go\. After 30 minutes .+ and a maker was hurt\. \$25,000 of lost stock, and its makers are back at work on Friday\. They'll be better in 3 days\. With a Clinic, it's a day once they've been seen\.$/.test(notices.at(-1)), `it ended with "${notices.at(-1)}"`);
  check(!sewing.closed && !condo.closed && woodwork.closed.until === (TUESDAY + 3) * 1440, "a sawdust fire spread, or the studio isn't closed for 3 days");
  check(G.Incidents.describeClosed(woodwork) === "closed after an accident, opens again on Friday", `it says "${G.Incidents.describeClosed(woodwork)}"`);
  G.runTo(TUESDAY + 2, 11);
  check(makers(woodwork).every((p) => p.state === "offsite") && makers(sewing).some((p) => p.state === "inRoom"), "the wrong makers are at work on Thursday");
  G.runTo(TUESDAY + 3, 11);
  check(makers(woodwork).length === 3 && makers(woodwork).every((p) => p.state === "inRoom") && !woodwork.closed, "the makers aren't back on Friday");
  check(woodwork.rentOwed > owed, "a closed studio owed no rent");
});

test("the Clinic looks after a maker hurt in an accident", () => {
  const { G, notices, pottery, accident, untilOver } = workshopTower({ clinic: 1 });
  G.runTo(TUESDAY, 13);
  noneCanGo(G);
  accident(pottery);
  untilOver();
  check(/ and a maker was hurt\. .* The Clinic will see them if it can reach them, to get them better in a day\.$/.test(notices.at(-1)), `it ended with "${notices.at(-1)}"`);
  G.run(120);
  const hurt = G.People.list.find((p) => G.Stress.isHurt(p));
  check(hurt && hurt.room === pottery && hurt.hurtUntil - G.Clock.totalMinutes < 1440 && hurt.state === "offsite", "the clinic didn't see them, or they didn't go home after it");
});

test("each studio is as likely as the next, and the accident waits until a maker is in", () => {
  const { G, studios, jewellery, makers } = workshopTower();
  G.runTo(TUESDAY, 12.4); // everyone's out at lunch
  const { places, drawnFrom } = G.WorkshopAccidents;
  check(places.call(G.WorkshopAccidents).length === 0 && drawnFrom.call(G.WorkshopAccidents).length === 4, "a studio counts as at work while its makers are out at lunch");
  const drawn = {};
  for (let i = 0; i < 2000; i++) {
    G.Incidents.due = { kind: "workshopAccident", at: 0 };
    G.Incidents.happen();
    drawn[G.Incidents.due.roomId] = (drawn[G.Incidents.due.roomId] || 0) + 1;
  }
  check(!G.Incidents.current && Object.values(studios).every((r) => drawn[r.id] > 400 && drawn[r.id] < 600), `2,000 accidents in four studios were drawn ${JSON.stringify(drawn)}`);
  // Jewellery's only maker is still out when the rest are back: it waits.
  G.Incidents.due = { kind: "workshopAccident", at: 0, roomId: jewellery.id };
  const [jeweller] = makers(jewellery);
  jeweller.idleUntil = TUESDAY * 1440 + 14 * 60;
  G.runTo(TUESDAY, 13.9);
  check(!G.Incidents.current && G.Incidents.due.roomId === jewellery.id && makers(studios.sewing).some((p) => p.state === "inRoom"), "it didn't wait for the studio that was drawn");
  G.runTo(TUESDAY, 14.9);
  check(jewellery.closed && jewellery.closed.why === "accident", "it didn't happen once the maker was back");
  // The studio that's drawn goes, or closes: another is drawn.
  G.runTo(TUESDAY + 1, 11);
  for (const gone of [() => G.World.demolishAt(studios.sewing.floor, studios.sewing.tileStart), () => (studios.pottery.closed = { until: 1e9, why: "smoke" })]) {
    G.Incidents.due = { kind: "workshopAccident", at: 1e9, roomId: G.World.rooms.includes(studios.sewing) ? studios.sewing.id : studios.pottery.id };
    gone();
    G.Incidents.happen();
    check(G.Incidents.current && ["woodwork", "jewellery"].concat(studios.pottery.closed ? [] : "pottery").includes(G.Incidents.current.room.type), "another studio wasn't drawn");
    G.Incidents.finish(5);
    for (const r of G.World.rooms) if (r !== studios.pottery) delete r.closed;
  }
  // Working hours on weekdays, and never at a weekend.
  for (let day = 7; day < 14; day++) {
    G.Clock.totalMinutes = day * 1440;
    const times = Array.from({ length: 200 }, () => G.WorkshopAccidents.timeToday());
    const ok = day < 12 ? (at) => at >= day * 1440 + 9.5 * 60 && at <= day * 1440 + 16.5 * 60 : (at) => at === null;
    check(times.every(ok), `on day ${day} an accident was timed at ${times.find((at) => !ok(at))}`);
  }
});

test("a studio demolished or emptied, makers out at lunch, and a guard cut off, mid-accident", () => {
  for (const [minutes, bill] of [[1, 5000], [31, 25000]]) {
    const A = workshopTower();
    A.G.runTo(TUESDAY, 11);
    if (bill > 5000) noneCanGo(A.G);
    A.accident(A.sewing);
    const { guard } = A.G.Incidents.current;
    A.G.run(minutes);
    const money = A.G.World.money;
    A.G.World.demolishAt(A.sewing.floor, A.sewing.tileStart);
    check(!A.G.Incidents.current && A.G.World.money === money + 4500 - bill, `demolished after ${minutes} minutes, money moved by ${A.G.World.money - money}`);
    check(/^The Sewing Studio on 3F was demolished in the middle of a jammed machine, which put an end to it\. \$\d+,000 for the damage\.$/.test(A.notices.at(-1)), `it said "${A.notices.at(-1)}"`);
    A.G.run(40);
    if (guard) check(guard.state === "inRoom", `the guard is ${guard.state}, not back in the office`);
    check(A.G.People.list.every((p) => A.G.World.rooms.includes(p.room)), "someone from the demolished studio is still about");
  }
  // Its makers leave for good: the guard still comes, or it goes badly with
  // nobody there to hurt, and new ones come once it's open.
  for (const late of [false, true]) {
    const B = workshopTower();
    B.G.runTo(TUESDAY, 11);
    if (late) noneCanGo(B.G);
    B.accident(B.sewing);
    B.G.Economy.moveOut(B.sewing);
    B.untilOver();
    check(late ? /minutes [^.]+\. \$25,000 of lost stock, and new makers can move in on Friday\.$/.test(B.notices.at(-1)) && !/hurt/.test(B.notices.at(-1))
      : /a guard made it safe in \d+ minutes\. \$5,000 of damage, and new makers can move in tomorrow\.$/.test(B.notices.at(-1)), `with its makers gone: "${B.notices.at(-1)}"`);
    B.G.runTo(TUESDAY, 23);
    check(B.sewing.status === "vacant", "new makers moved into a closed studio");
    B.G.runTo(TUESDAY + (late ? 3 : 1), 17);
    check(B.sewing.status === "occupied", "nobody took the studio once it opened");
  }
  // One maker is out at lunch: they stay away, and the one who's in is hurt.
  const C = workshopTower();
  C.G.runTo(TUESDAY, 11);
  const [out, inside] = C.makers(C.sewing);
  inside.lunchAt = 14 * 60;
  C.G.runTo(TUESDAY, 12.5);
  check(out.state !== "inRoom" && inside.state === "inRoom", `at lunch the makers are ${out.state} and ${inside.state}`);
  noneCanGo(C.G);
  C.accident(C.sewing);
  let cameBack = false;
  for (let i = 0; i < 65; i++) {
    C.G.run(1);
    if (out.state === "inRoom") cameBack = true;
  }
  check(!cameBack && out.state === "offsite" && C.G.Stress.isHurt(inside) && !C.G.Stress.isHurt(out), "a maker came back from lunch into an accident, or the wrong one was hurt");
  // Both elevators go while the guard's on the way.
  const D = workshopTower();
  D.G.runTo(TUESDAY, 11);
  D.accident(D.pottery);
  D.G.run(1);
  for (const t of [...D.G.World.transit]) D.G.World.demolishAt(t.floorBottom, t.tileStart);
  check(D.G.Incidents.current.guard === null, "a guard with no way there is still on the way");
  D.untilOver();
  check(/no guard could get there: the guards at work have no way to get to it/.test(D.notices.at(-1)), `cut off, it ended with "${D.notices.at(-1)}"`);
  // Shut in, the makers stay at work until home time rather than fret at a door.
  D.G.runTo(TUESDAY, 16.9);
  check(D.makers(D.pottery).every((p) => p.state === "inRoom" && p.stress <= (D.G.Stress.isHurt(p) ? 45 : 20)), `shut in by an accident, the makers are at stress ${D.makers(D.pottery).map((p) => Math.round(p.stress))}`);
});

test("a maker the nurse is seeing stays with the accident once they're done", () => {
  const { G, jewellery, makers, accident } = workshopTower({ clinic: 1 });
  G.runTo(TUESDAY, 13);
  noneCanGo(G);
  const [jeweller] = makers(jewellery);
  const clinic = room(G, "clinic");
  const nurse = G.Clinic.nurseFor(clinic);
  nurse.patient = jeweller;
  nurse.idleUntil = 0;
  for (let i = 0; i < 400 && nurse.state !== "onCall"; i++) G.run(0.25);
  check(nurse.state === "onCall" && jeweller.state === "inRoom", "the nurse didn't get to the jeweller");
  accident(jewellery);
  G.run(29);
  check(!nurse.patient && jeweller.state === "inRoom", "the nurse is still there, or the jeweller left in the middle of it");
  G.run(2);
  check(G.Stress.isHurt(jeweller), "nobody was hurt");
});

test("an accident late on a Friday: the makers stay to deal with it, and are back on Monday", () => {
  for (const [day, late, back] of [[4, false, "on Monday"], [4, true, "on Monday"], [3, true, "on Monday"], [3, false, "tomorrow"]]) {
    const { G, notices, pottery, makers, accident, untilOver } = workshopTower();
    G.runTo(day, 16.9); // they go home at 5
    if (late) noneCanGo(G);
    accident(pottery);
    G.run(8);
    check(makers(pottery).every((p) => p.state === "inRoom"), "the makers went home in the middle of it");
    untilOver();
    check(notices.at(-1).includes(`and its makers are back at work ${back}.`), `on day ${day} it ended with "${notices.at(-1)}"`);
    check(G.Incidents.opensWhen(pottery) === back && pottery.closed.until === (day + (late ? 3 : 1)) * 1440, `on day ${day} it's closed until ${pottery.closed.until / 1440}, "${G.Incidents.opensWhen(pottery)}"`);
    G.run(60);
    check(makers(pottery).every((p) => p.state === "offsite"), "the makers are still in an hour later");
    G.runTo(7, 11);
    check(pottery.status === "occupied" && makers(pottery).every((p) => p.state === "inRoom"), "they aren't back on Monday");
  }
});

test("a tower told about fires and pipes gets a short notice about accidents, and studios say when guards are far", () => {
  const { G, notices, sewing, pottery } = workshopTower();
  G.runTo(TUESDAY + 1, 12);
  const old = JSON.parse(G.SaveGame.exportText());
  delete old.incidents.kindsFrom.workshopAccident; // as a save from before them is
  const text = JSON.stringify(old);
  const H = newGame();
  const told = [];
  H.ctx.UI.announce = (t) => told.push(t);
  check(H.SaveGame.load(text) && unsaved(H.SaveGame.exportText()) === unsaved(text), "a save from before workshop accidents changed when loaded");
  H.Security.isValuable = () => false;
  H.Incidents.roll = () => null;
  H.run(1);
  check(told.length === 1 && told[0] === "In 3 days, accidents can happen in studios too. If a guard gets to an accident within 30 minutes, the makers are back at work the next day. If not, the studio closes for 3 days and a maker is hurt.", `it was told ${JSON.stringify(told)}`);
  check(H.Incidents.kindStartsAt("workshopAccident") === (TUESDAY + 4) * 1440 + 9 * 60 && H.Incidents.kindStartsAt("burstPipe") < H.Clock.totalMinutes, "accidents don't have 3 days' grace, or pipes lost theirs");
  // Tooltips: only a studio that's too far warns, and the notice keeps to a
  // count when that's on many floors.
  check(/^guards about \d+ minutes away$/.test(G.Incidents.describeReach(sewing)) && G.Incidents.reachWarning(sewing) === null, `a studio near the guards says "${G.Incidents.describeReach(sewing)}"`);
  G.Security.minutesTo = (r) => (r === pottery ? 41 : 10);
  check(G.Incidents.reachWarning(sewing) === null && G.Incidents.reachWarning(pottery) === "Guards take about 41 minutes to get here. After 30, an accident closes the studio for 3 days and hurts a maker. A Security office or staff lift nearer would help.", `a far one warns "${G.Incidents.reachWarning(pottery)}"`);
  check(/reach the studios on 3F: a Security office/.test(G.Incidents.layoutAdvice()), `the notice would say "${G.Incidents.layoutAdvice()}"`);
  // The longest a notice can get: every kind out of reach on many floors.
  G.Security.minutesTo = () => 50;
  for (const kind of Object.values(G.Incidents.kinds)) kind.rooms = () => Array.from({ length: 140 }, (_, i) => ({ floor: i % 14 }));
  G.Incidents.giveNotice();
  check(/140 of the 140 kitchens, 140 of the 140 condos and hotel rooms, 140 of the 140 studios, and 140 of the 140 elevators/.test(notices.at(-1)) && notices.at(-1).length < 620, `the notice is ${notices.at(-1).length} letters: "${notices.at(-1)}"`);
});

test("a save made mid-accident, while a studio is closed, or just after a demolition carries on the same", () => {
  const same = (T, minutes, what) => {
    const { G } = T;
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save made ${what} didn't load`);
    check(unsaved(H.SaveGame.exportText()) === unsaved(text), `a save made ${what} saves differently once loaded`);
    G.reseed(9);
    H.reseed(9);
    for (const [on, key] of [["Security", "isValuable"], ["Security", "canRespond"], ["Incidents", "roll"], ["People", "lunchBreak"]]) H[on][key] = G[on][key];
    const ends = [];
    H.ctx.UI.announce = (t) => ends.push(t);
    const before = T.notices.length;
    G.run(minutes);
    H.run(minutes);
    check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()) && ends.join() === T.notices.slice(before).join(), `a game reloaded from a save made ${what} drifted from the original`);
    return text;
  };
  const A = workshopTower();
  A.G.runTo(TUESDAY, 11);
  A.accident(A.woodwork);
  A.G.run(2);
  check(A.G.Incidents.current.guard.route, "the guard isn't on the way");
  const text = same(A, 1440, "with a guard on the way to an accident");
  const B = workshopTower({ clinic: 1 });
  B.G.runTo(TUESDAY, 11);
  noneCanGo(B.G);
  B.accident(B.pottery);
  B.G.run(35);
  same(B, 90, "with a maker hurt");
  same(B, 3 * 1440, "while the studio is closed");
  const C = workshopTower();
  C.G.runTo(TUESDAY, 12.4);
  C.G.Incidents.due = { kind: "workshopAccident", at: C.G.Clock.totalMinutes };
  C.G.run(0.5);
  check(C.G.Incidents.due && C.G.Incidents.due.roomId, "no studio was drawn at lunchtime");
  const waiting = same(C, 180, "with an accident waiting for a maker to come back");
  // Paused, and something's demolished.
  for (const which of ["sewing", "office", "elevators"]) {
    const D = workshopTower();
    D.G.runTo(TUESDAY, 11);
    D.accident(D.sewing);
    D.G.run(2);
    const gone = which === "elevators" ? D.G.World.transit.map((t) => [t.floorBottom, t.tileStart]) : [[D[which].floor, D[which].tileStart]];
    for (const [floor, tile] of gone) D.G.World.demolishAt(floor, tile);
    same(D, 1440, `just after demolishing (${which}) mid-accident`);
  }
  for (const [from, what, damage] of [
    [text, "an accident in a condo", (d) => (d.incidents.current.roomId = d.world.rooms.find((r) => r.type === "condo").id)],
    [text, "an accident with no story", (d) => delete d.incidents.current.story],
    [text, "an accident with a story too many", (d) => (d.incidents.current.story = 3)],
    [waiting, "an accident due in a word", (d) => (d.incidents.due.roomId = "sewing")],
  ]) {
    const d = JSON.parse(from);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

// Each tower's furthest studio, with its guards on their own, and another with
// nobody to go. Day 61 is a Friday, so this covers the weekend too.
test("workshop accidents in the day-61 and day-85 towers, and nobody is left stuck", () => {
  for (const name of ["day-61", "day-85"]) {
    const G = newGame(5);
    const ends = [];
    G.ctx.UI.announce = (t) => ends.push(t);
    check(G.SaveGame.load(fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8")), `${name} didn't load`);
    G.Incidents.startsAt = G.Clock.totalMinutes;
    G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
    G.Incidents.roll = () => null;
    while (G.Clock.isWeekend || G.Clock.hour < 10 || G.Clock.hour > 14) G.run(30);
    const { canRespond } = G.Security;
    const studios = [...G.WorkshopAccidents.places()].sort((a, b) => G.Security.minutesTo(b) - G.Security.minutesTo(a));
    const day = G.Clock.day;
    for (const [studio, guards] of [[studios[0], true], [studios.at(-1), false]]) {
      if (!guards) noneCanGo(G);
      const money = G.World.money;
      G.Incidents.start("workshopAccident", studio);
      while (G.Incidents.current) G.run(1);
      G.Security.canRespond = canRespond;
      const cost = money - G.World.money;
      const late = / a maker was hurt\./.test(ends.at(-1));
      check((late ? cost === 25000 : cost === 5000) && (guards || late), `${name}: it cost ${cost} and ended with "${ends.at(-1)}"`);
      check(studio.closed.until === (day + (late ? 3 : 1)) * 1440, `${name}: the studio is closed until ${studio.closed.until / 1440}`);
    }
    G.runTo(day, 20);
    const makers = G.People.list.filter((p) => p.role === "maker" && [studios[0], studios.at(-1)].includes(p.room));
    check(makers.length > 1 && makers.every((p) => p.state === "offsite"), `${name}: makers of a closed studio are still in at 8pm`);
    check(G.People.list.every((p) => G.World.rooms.includes(p.room)), `${name}: someone belongs to a room that's gone`);
  }
});

// --- Stuck elevators (milestone 16) ---------------------------------------------

// A 3★ tower of ten floors with a lobby along all of 1F: an elevator at tile 30
// and, unless `two` is false, another at 90, up to 10F. There are condos on 4F
// and 10F, a sewing studio on 7F and, unless `offices` is 0, a Security office
// on 5F. Everyone has moved in and incidents have begun, but none comes unless
// a test starts it. `board` puts someone in a car, on a trip to `target` by that
// shaft, and `queue` has them waiting for one. Everybody else stays put, so the
// only people about are the ones a test sends.
function liftTower({ two = true, offices = 1, extra = () => {} } = {}) {
  const G = newGame();
  G.money(1e8);
  G.Ratings.stars = 4;
  for (let f = 0; f <= 9; f++) build(G, G.World.buildFloorRun(f, 0, 119), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 120), "a lobby");
  build(G, G.World.placeTransit("elevator", 30, 0, 9), "an elevator");
  if (two) build(G, G.World.placeTransit("elevator", 90, 0, 9), "another elevator");
  const place = (type, floor, tile) => {
    build(G, G.World.placeRoom(type, floor, tile), `a ${type}`);
    return G.World.rooms.at(-1);
  };
  const [A, B] = G.World.transit;
  const rooms = { condo: place("condo", 3, 40), high: place("condo", 9, 40), studio: place("sewing", 6, 40), office: offices ? place("security", 4, 14) : null };
  Object.assign(rooms, extra(G, place));
  const notices = [];
  G.ctx.UI.announce = (text) => /^Break-in/.test(text) || notices.push(text);
  const arrived = new Map(); // person -> where their last trip got them to
  const finishTrip = G.People.finishTrip.bind(G.People);
  G.People.finishTrip = (p) => (arrived.set(p, p.target), finishTrip(p));
  G.Security.isValuable = () => false;
  G.Parking.residentsFrom = 1e8;
  G.Hotels.whoBooks = () => null;
  G.Incidents.startsAt = TUESDAY * 1440 + 9 * 60;
  G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
  G.Incidents.roll = () => null;
  const living = (r) => G.People.list.filter((p) => p.room === r);
  const settle = (day = TUESDAY, hour = 11) => {
    G.runTo(day, hour);
    for (const p of G.People.list.filter((p) => p.role === "maker" || p.role === "resident")) {
      G.Elevators.forget(p);
      stayIn(G, p, { outings: {}, dinnerDay: 1e6, snackDay: 1e6, snackAt: 0, lunchDay: 1e6, idleUntil: 1e9 });
      p.stress = 0;
    }
  };
  // A trip for them by this shaft, whatever the planner would rather.
  const send = (p, shaft, from, to, target) => {
    G.Elevators.forget(p);
    const x = G.Routing.stopX(shaft, from);
    const [goal] = G.People.pointsFor(p, target);
    const spot = { floor: goal.floor, x: goal.xMin === undefined ? goal.x : G.Routing.stopX(shaft, to) };
    Object.assign(p, {
      target, floor: from, x, legIndex: 0, legProgress: 0, tripStartedAt: G.Clock.totalMinutes, tripWaitMinutes: 0, tripStairsMinutes: 0, idleUntil: 0,
      route: { start: { floor: from, x }, goal: spot, legs: [{ type: "elevator", transitId: shaft.id, fromFloor: from, toFloor: to }, { type: "walk", floor: to, toX: spot.x }] },
    });
  };
  const carOf = (shaft) => G.Elevators.cars.get(shaft.id);
  const board = (p, shaft, at, to, target = "room") => {
    send(p, shaft, Math.floor(at), to, target);
    Object.assign(p, { state: "riding", floor: at });
    const car = carOf(shaft);
    Object.assign(car, { floor: at, direction: Math.sign(to - at), state: "moving", doorTimer: 0 });
    car.riders.push({ person: p, dest: to });
  };
  const queue = (p, shaft, from, to, target = "room") => {
    send(p, shaft, from, to, target);
    p.state = "walking";
    G.People.advanceTrip(p, 0.01); // presses the button
  };
  const stick = (shaft) => G.Incidents.start("stuckElevator", shaft);
  const untilOver = () => {
    const from = G.Incidents.current.startedAt;
    while (G.Incidents.current && G.Clock.totalMinutes < from + 130) G.run(0.25);
    return G.Clock.totalMinutes - from;
  };
  return { G, A, B, notices, arrived, living, settle, board, queue, stick, untilOver, carOf, ...rooms };
}

test("a stuck elevator with a guard in time: wound to them by hand, and a little stress", () => {
  const T = liftTower();
  const { G, A, notices, condo, high, office } = T;
  T.settle();
  const [one, two, three] = T.living(condo);
  const waiting = T.living(high)[0];
  T.board(one, A, 7.5, 3);
  T.board(two, A, 7.5, 3);
  T.board(three, A, 7.5, 3);
  three.movingIn = true; // not settled in yet, so not counted, as with a long trip
  T.queue(waiting, A, 9, 0, "offsite");
  const money = G.World.money;
  T.stick(A);
  check(notices.at(-1) === "An elevator (1F–10F) is stuck between 8F and 9F with 3 people inside! A guard from 5F is on the way, about 7 minutes away.", `it was announced as "${notices.at(-1)}"`);
  check([one, two, three].map((p) => p.stress).join() === "5,5,0", `as it stopped they gained ${[one, two, three].map((p) => p.stress)}`);
  const { guard } = G.Incidents.current;
  check(guard.room === office && guard.route.legs.every((l) => l.type === "walk"), "the guard didn't walk along to the door on their own floor");
  check(G.Incidents.describeHere(A) === "stuck between 8F and 9F for 1 minute" && G.StuckElevators.describeInside() === "Inside: 3 residents", `its tooltip says "${G.Incidents.describeHere(A)}", "${G.StuckElevators.describeInside()}"`);
  const boarded = G.Elevators.report(T.carOf(A)).boarded;
  let last = null;
  while (guard.state !== "atIncident") {
    last = T.carOf(A).floor;
    G.run(0.25);
  }
  check(last === 7.5 && one.state === "riding" && nearly(one.floor, T.carOf(A).floor), "the car moved before the guard got there");
  check(/^a guard is winding it to 5F by hand, about 3 minutes to go$/.test(G.Incidents.describeGuard()), `while winding it says "${G.Incidents.describeGuard()}"`);
  G.run(1);
  check(G.Incidents.current && nearly(T.carOf(A).floor, 6.25) && nearly(one.floor, 6.25), `a minute of winding took it from 7.25 to ${T.carOf(A).floor}`);
  const took = T.untilOver();
  check(T.carOf(A).floor === 4 && T.carOf(A).state === "doors", "its doors didn't open on the guard's floor");
  check(new RegExp(`^Stuck elevator \\(1F–10F\\): a guard wound it to 5F and had the doors open in \\d+ minutes\\. The 3 people inside are free, and a little stressed\\.$`).test(notices.at(-1)) && took < 30, `after ${took} minutes it ended with "${notices.at(-1)}"`);
  check(G.World.money === money, "it cost money");
  check(one.stress > 4.9 && one.stress <= 5 && one.tripWaitMinutes === 0 && nearly(one.tripStartedAt, G.Clock.totalMinutes), "the time in there counted towards their trip");
  check(G.Elevators.report(T.carOf(A)).boarded <= boarded, "someone boarded while it was stuck");

  // Everyone gets where they were going, including whoever waited for it.
  G.run(12);
  check([one, two, three].every((p) => p.state === "inRoom" && p.floor === 3), `12 minutes on, they're ${[one, two, three].map((p) => p.state)}`);
  check(one.stress <= 5, `getting home added to it: ${one.stress}`);
  check(guard.state !== "atIncident", "the guard is still at the door");
  check(G.Elevators.report(T.carOf(A)).boarded > 0 && G.Elevators.report(T.carOf(A)).longestWait < 10, "its tooltip blames the hold-up on a busy shaft");
  check(G.Stress.causeSummary(condo) === "mostly a stuck elevator", `the condo says "${G.Stress.causeSummary(condo)}"`);
});

test("a stuck elevator with nobody to come: 2 hours, a lot more stress, and never more than that", () => {
  const T = liftTower({ extra: (G, place) => ({ housekeeping: place("housekeeping", 4, 50), clinic: place("clinic", 4, 60), twin: place("twin", 5, 60) }) });
  const { G, A, notices, condo, high, housekeeping, clinic, twin } = T;
  T.settle();
  const [one, two] = T.living(condo);
  const patient = T.living(high)[0];
  const [cleaner, other] = T.living(housekeeping);
  const nurse = G.People.list.find((p) => p.room === clinic && p.slot === 1);
  twin.needsCleaning = true;
  Object.assign(cleaner, { job: twin, workX: twin.tileStart + 2 });
  nurse.patient = patient;
  one.stress = 30;
  T.board(one, A, 5, 3);
  T.board(two, A, 5, 3);
  T.board(cleaner, A, 5, 6, "cleaning");
  T.board(nurse, A, 5, 9, "call");
  noneCanGo(G);
  T.stick(A);
  check(/is stuck at 6F with 4 people inside! No guard can go: none of them is at work\.$/.test(notices.at(-1)), `it was announced as "${notices.at(-1)}"`);
  const before = G.People.list.length;
  G.run(29);
  check(two.stress === 5 && cleaner.job === twin && nurse.patient === patient, "being late counted before 30 minutes");
  G.run(2);
  check(two.stress === 20 && one.stress === 50, `after 30 minutes they've gained ${two.stress} and ${one.stress - 30}, expected 20 each`);
  // The room and the patient are left to whoever else can go.
  check(cleaner.job === null && !nurse.patient && [cleaner, nurse, one, two].every((p) => p.state === "riding"), "the cleaner or nurse inside kept their job, or got out");
  G.run(40);
  check(other.job === twin || twin.needsCleaning === false, "nobody else took the room to clean");
  const text = G.SaveGame.exportText();
  check(newGame().SaveGame.load(text), "a save with them in there wouldn't load");
  const took = T.untilOver();
  check(took === 120, `it took ${took} minutes to free itself`);
  check(notices.at(-1) === "Stuck elevator (1F–10F): no guard could get there: none of them is at work. It got going by itself. The 4 people inside are free, and a lot more stressed.", `it ended with "${notices.at(-1)}"`);
  check(two.stress === 20 && one.stress === 50, "two hours cost them more than that");
  G.run(20);
  check(one.state === "inRoom" && two.state === "inRoom" && two.stress <= 20, `afterwards they're ${one.state} and ${two.state}`);
  check(cleaner.state !== "riding" && nurse.state !== "riding" && G.People.list.length >= before, "someone's still in the car, or lost");
});

test("people queueing for a stuck elevator go another way, one after another, if there is one", () => {
  const T = liftTower({ extra: (G, place) => ({ rest: [0, 1, 2, 3].map((i) => place("condo", 7, 40 + 17 * (i > 2 ? -2 : i))) }) });
  const { G, A, B, rest, high } = T;
  T.settle();
  noneCanGo(G); // two hours of it
  const line = rest.flatMap((r) => T.living(r)).slice(0, 8);
  for (const p of line) T.queue(p, A, 0, 7);
  const rider = T.living(high)[0];
  T.board(rider, A, 2.5, 9);
  const order = [...T.carOf(A).waiting].map((w) => w.person);
  T.stick(A);
  const leftAt = new Map();
  for (let i = 0; i < 10 * 4; i++) {
    G.run(0.25);
    for (const p of line) if (!leftAt.has(p) && !T.carOf(A).waiting.some((w) => w.person === p)) leftAt.set(p, i);
  }
  check(leftAt.size === 8 && line.every((p) => p.state === "inRoom" || p.route.legs.some((l) => l.transitId === B.id)), `${leftAt.size} of 8 went another way`);
  const times = order.map((p) => leftAt.get(p));
  check(times.every((t, i) => i === 0 || t > times[i - 1]), `they left at ${times}, not one after another from the front`);
  // A trip planned now keeps clear of it, and one that's only possible by it is
  // still a trip.
  const up = (x) => G.Routing.plan([{ floor: 0, x }], [{ floor: 7, x }]).legs.find((l) => l.type === "elevator").transitId;
  check(up(30) === B.id, "someone right beside the stuck shaft still plans to ride it");
  G.World.demolishAt(0, B.tileStart);
  check(up(30) === A.id, "with no other way, there's no route at all");
});

test("with no other way, people wait, and only 5 minutes of it count; visitors go home", () => {
  const T = liftTower({ two: false });
  const { G, A, condo, high } = T;
  T.settle();
  noneCanGo(G);
  const [waiting, late] = T.living(condo);
  const reds = () => G.People.list.filter((p) => p.stress > 40).length;
  T.board(T.living(high)[0], A, 6.5, 9);
  T.queue(waiting, A, 0, 3);
  T.stick(A);
  G.run(60);
  T.queue(late, A, 0, 3); // turns up halfway through
  let plans = 0;
  const plan = G.Routing.plan.bind(G.Routing);
  G.Routing.plan = (...args) => (plans++, plan(...args));
  G.run(30);
  G.Routing.plan = plan;
  // Each looks for another way every ten minutes, and the tower looks for a
  // guard every five: nothing is planned every frame.
  check(plans <= 25, `half an hour of a stuck elevator planned ${plans} routes`);
  T.untilOver();
  check(nearly(waiting.tripWaitMinutes, 5) || (waiting.tripWaitMinutes > 4.5 && waiting.tripWaitMinutes < 5.5), `two hours' wait counted as ${waiting.tripWaitMinutes} minutes`);
  check(late.tripWaitMinutes > 4.5 && late.tripWaitMinutes < 5.5, `an hour's wait counted as ${late.tripWaitMinutes} minutes`);
  G.run(25);
  check(waiting.state === "inRoom" && late.state === "inRoom" && waiting.stress < 10 && reds() === 0, `they're ${waiting.state} and ${late.state}, with stress ${waiting.stress.toFixed(1)}`);

  // A visitor waiting for it turns round and leaves, as from any long queue.
  const V = liftTower({ two: false, extra: (G, place) => ({ shop: place("shop", 5, 50) }) });
  V.settle();
  noneCanGo(V.G);
  V.G.People.addShopper(V.shop, 100);
  const visitor = V.G.People.list.at(-1);
  V.board(V.living(V.condo)[0], V.A, 6.5, 3);
  V.queue(visitor, V.A, 0, 5);
  V.stick(V.A);
  V.G.run(45);
  check(!V.G.People.list.includes(visitor), `a visitor is still ${visitor.state} for a stuck elevator after 45 minutes`);
});

test("the guard's own way there, a guard shut inside, the only elevator, and no office", () => {
  // The guard was queueing for it, to go home: they turn back and wind it from
  // the door they're at.
  const Q = liftTower({ two: false });
  Q.settle();
  const guards = Q.living(Q.office).filter((p) => p.state === "inRoom");
  check(guards.length === 2, `${guards.length} guards are in at 11am, expected the 2 day guards`);
  Q.board(Q.living(Q.condo)[0], Q.A, 8, 3);
  for (const g of guards) Q.queue(g, Q.A, 4, 0, "offsite");
  Q.stick(Q.A);
  const going = Q.G.Incidents.current.guard;
  check(guards.includes(going) && !Q.carOf(Q.A).waiting.some((w) => w.person === going), "a guard queueing for it didn't go, or is still queueing");
  check(Q.untilOver() < 10 && /wound it to 5F/.test(Q.notices.at(-1)), `in a tower with one elevator it ended with "${Q.notices.at(-1)}"`);

  // No guard plans to ride it, even when it would be quickest.
  const R = liftTower({ extra: (G, place) => ({ far: place("security", 9, 60) }) });
  R.G.World.demolishAt(4, 14); // leaves the office on 10F
  for (let f = 1; f <= 8; f++) R.G.World.demolishAt(f, 20); // the middle floors don't reach the far left...
  R.settle();
  R.board(R.living(R.condo)[0], R.A, 1, 0, "offsite");
  R.stick(R.A);
  check(R.G.Incidents.current.guard.route.legs.every((l) => l.transitId !== R.A.id), "the guard means to ride the elevator that's stuck");
  check(R.untilOver() < 30, "a guard upstairs took too long");
  // (Winding is quicker than riding but for a very tall shaft, so this asks the
  // route planner itself.)
  const door = (floor) => ({ floor, x: R.G.Routing.stopX(R.A, floor) });
  const by = (avoid) => R.G.Routing.plan([door(0)], [door(9)], { staff: true, pace: R.G.PACES.typical, avoid }).legs.find((l) => l.type === "elevator").transitId;
  check(by(null) === R.A.id && by(R.A) === R.B.id, "a route that should avoid a shaft rides it");

  // One guard inside it: the other goes. Both inside: nobody can, and it says so.
  const I = liftTower();
  I.settle();
  const inside = I.living(I.office).filter((p) => p.state === "inRoom");
  I.board(inside[0], I.A, 6.5, 4);
  I.stick(I.A);
  check(I.G.Incidents.current.guard === inside[1] && inside[0].stress === 5, "the guard who wasn't inside didn't go");
  I.untilOver();
  I.G.run(30);
  check(inside.every((g) => g.state === "inRoom"), `afterwards the guards are ${inside.map((g) => g.state)}`);
  for (const g of inside) I.board(g, I.A, 6.5, 4);
  I.stick(I.A);
  check(/No guard can go: the only guards at work are stuck inside it\.$/.test(I.notices.at(-1)), `with both inside it says "${I.notices.at(-1)}"`);
  check(I.untilOver() === 120 && inside.every((g) => g.state === "riding" || g.state === "walking"), "they got themselves out");

  const N = liftTower({ offices: 0 });
  N.settle();
  N.board(N.living(N.condo)[0], N.A, 6.5, 3);
  N.stick(N.A);
  check(/No guard can go: the tower has no Security office\. Build one/.test(N.notices.at(-1)), `with no office it says "${N.notices.at(-1)}"`);
  // An office whose guards leave while one is winding: someone else takes over.
  const W = liftTower({ extra: (G, place) => ({ second: place("security", 2, 14) }) });
  W.settle();
  W.board(W.living(W.condo)[0], W.A, 9, 3);
  W.stick(W.A);
  const first = W.G.Incidents.current.guard;
  while (first.state !== "atIncident") W.G.run(0.25);
  W.G.run(1);
  const at = W.carOf(W.A).floor;
  W.G.Economy.moveOut(first.room);
  check(W.G.Incidents.current.guard === null && at < 9, "the guard is still at it after leaving their job");
  W.G.run(0.5);
  check(W.G.Incidents.current.guard && W.G.Incidents.current.guard !== first && W.carOf(W.A).floor === at, "nobody took over, or the car went on by itself");
  W.untilOver();
  W.G.run(30);
  check(/^Stuck elevator .*guard wound it to/.test(W.notices.findLast((n) => /tuck/.test(n))) && !W.G.People.list.includes(first), "it ended badly, or the guard who left is still here");
});

test("a shaft demolished or extended with its car stuck, and an empty car", () => {
  const D = liftTower();
  D.settle();
  const [inside, going] = D.living(D.condo);
  const waiting = D.living(D.high)[0];
  D.board(inside, D.A, 5.5, 3);
  D.board(going, D.A, 5.5, 0, "offsite");
  D.queue(waiting, D.A, 9, 0, "offsite");
  D.stick(D.A);
  D.G.run(3);
  const { guard } = D.G.Incidents.current;
  D.G.World.demolishAt(2, D.A.tileStart);
  check(!D.G.Incidents.current && D.notices.at(-1) === "The stuck elevator was demolished, and the 2 people inside climbed out.", `demolished, it says "${D.notices.at(-1)}"`);
  check([inside, going, waiting].every((p) => p.state === "walking" && p.route.legs.every((l) => l.transitId !== D.A.id)) && inside.floor === 6, `the people in and waiting for it are ${[inside, going, waiting].map((p) => p.state)}`);
  check(guard.target !== "incident" && inside.tripStartedAt > D.G.Clock.totalMinutes - 0.5, "the guard is still going, or the time in there counted");
  D.G.run(60);
  check(inside.state === "inRoom" && inside.stress < 30 && D.arrived.has(going) && guard.state === "inRoom", `an hour on they're ${inside.state} (stress ${inside.stress.toFixed(1)}), ${going.state} and ${guard.state}; arrived: ${D.arrived.get(going)}`);

  // ...and while a guard is winding it: they don't stand there for the two hours.
  const K = liftTower();
  K.settle();
  K.board(K.living(K.condo)[0], K.A, 9, 3);
  K.stick(K.A);
  const winder = K.G.Incidents.current.guard;
  while (winder.state !== "atIncident") K.G.run(0.25);
  K.G.World.demolishAt(2, K.A.tileStart);
  K.G.run(25);
  check(winder.state === "inRoom", `25 minutes after the shaft they were at went, the guard is ${winder.state}`);

  const E = liftTower();
  E.settle();
  for (let f = 10; f <= 11; f++) build(E.G, E.G.World.buildFloorRun(f, 0, 119), "another floor");
  const rider = E.living(E.condo)[0];
  E.board(rider, E.A, 8.5, 3);
  E.stick(E.A);
  E.G.run(2);
  build(E.G, E.G.World.extendElevator(E.A, 0, 11), "two more floors of shaft");
  check(E.G.Incidents.current && E.carOf(E.A).floor === 8.5 && E.carOf(E.A).riders.length === 1 && rider.state === "riding", "making the shaft taller let them out");
  E.untilOver();
  check(/\(1F–12F\): a guard wound it to/.test(E.notices.at(-1)), `it ended with "${E.notices.at(-1)}"`);
  E.G.run(15);
  check(rider.state === "inRoom", `afterwards the rider is ${rider.state}`);

  // Empty: nobody's stressed, and a guard still frees it.
  const N = liftTower();
  N.settle();
  Object.assign(N.carOf(N.A), { floor: 6.5, state: "moving", direction: -1 });
  N.stick(N.A);
  check(/with nobody inside!/.test(N.notices.at(-1)), `an empty one says "${N.notices.at(-1)}"`);
  N.untilOver();
  check(/There was nobody inside\.$/.test(N.notices.at(-1)), `an empty one ended with "${N.notices.at(-1)}"`);
  N.G.run(5);
  check(N.carOf(N.A).state === "idle", `the empty car is ${N.carOf(N.A).state}, not waiting to be called`);
});

test("when what someone inside was going to changes, they stay put and work it out once they're free", () => {
  // Their home's knocked down; the other elevator they'd have changed to goes;
  // tenants moving out; a cleaner whose job is gone; and part of the lobby.
  const T = liftTower({ extra: (G, place) => ({ doomed: place("condo", 7, 60), twin: place("twin", 5, 60), housekeeping: place("housekeeping", 4, 50) }) });
  T.settle();
  noneCanGo(T.G);
  const mover = T.living(T.high)[0];
  const [swapper, out] = T.living(T.condo);
  const mop = T.living(T.housekeeping)[0];
  T.twin.needsCleaning = true;
  Object.assign(mop, { job: T.twin, workX: T.twin.tileStart + 2 });
  const gone = T.living(T.doomed)[0];
  T.board(gone, T.A, 6.5, 7);
  T.board(mover, T.A, 6.5, 9);
  T.board(mop, T.A, 6.5, 5, "cleaning");
  T.board(out, T.A, 6.5, 0, "offsite");
  T.board(swapper, T.A, 6.5, 5);
  swapper.route.legs = [swapper.route.legs[0], { type: "walk", floor: 5, toX: 90.5 }, { type: "elevator", transitId: T.B.id, fromFloor: 5, toFloor: 3 }, { type: "walk", floor: 3, toX: swapper.route.goal.x }];
  T.stick(T.A);
  T.G.run(2);
  T.G.World.demolishAt(7, 60);
  check(!T.carOf(T.A).riders.some((r) => r.person === gone) && !T.G.People.list.includes(gone), "someone whose home was knocked down is still in there");
  T.G.World.demolishAt(3, T.B.tileStart);
  T.G.World.demolishAt(5, 60);
  T.G.Economy.moveOut(T.high);
  for (let tile = 0; tile < 25; tile++) T.G.World.demolishAt(0, tile);
  check([mover, mop, out, swapper].every((p) => p.state === "riding" && p.floor === 6.5) && T.carOf(T.A).riders.length === 4, `they're ${[mover, mop, out, swapper].map((p) => p.state)}: somebody got out`);
  const text = T.G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(text) && unsaved(H.SaveGame.exportText()) === unsaved(text), "a save made with them in there, paused just after all that, won't load");
  T.untilOver();
  T.arrived.clear();
  T.G.run(60);
  check(swapper.state === "inRoom" && T.arrived.has(out) && !T.G.People.list.includes(mover) && mop.state === "inRoom", `once free they're ${swapper.state}, ${out.state}, ${T.G.People.list.includes(mover) ? mover.state : "gone"} and ${mop.state}`);
});

test("staff lifts and express elevators get stuck too", () => {
  const T = liftTower({ extra: (G, place) => {
    for (let f = 10; f <= 14; f++) build(G, G.World.buildFloorRun(f, 0, 119), `floor ${f}`);
    build(G, G.World.placeRoom("skyLobby", 14, 40, 60), "a sky lobby");
    build(G, G.World.placeTransit("staffLift", 24, 0, 9), "a staff lift");
    build(G, G.World.placeTransit("expressElevator", 100, 0, 14), "an express with one stop");
    build(G, G.World.placeTransit("expressElevator", 60, 0, 14).ok ? { ok: true } : { ok: false, reason: "no express" }, "an express");
    return { housekeeping: place("housekeeping", 9, 60 + 10) };
  } });
  const { G, notices } = T;
  const [lift, useless, express] = G.World.transit.slice(2);
  T.settle();
  check(G.StuckElevators.drawnFrom().length === 4 && !G.StuckElevators.drawnFrom().includes(useless), "an express that goes nowhere can get stuck, or one of the others can't");
  const cleaner = T.living(T.housekeeping)[0];
  T.board(cleaner, lift, 3.5, 9);
  T.stick(lift);
  check(/^A staff lift \(1F–10F\) is stuck between 4F and 5F with 1 person inside!/.test(notices.at(-1)), `a staff lift says "${notices.at(-1)}"`);
  T.untilOver();
  check(/^Stuck staff lift \(1F–10F\): a guard wound it to 5F .* The person inside is free, and a little stressed\.$/.test(notices.at(-1)), `a staff lift ended with "${notices.at(-1)}"`);
  // An express between its stops: a guard can get at it from a floor it passes.
  const rider = T.living(T.condo)[0];
  T.board(rider, express, 7, 0, "offsite");
  T.stick(express);
  check(/^An express elevator \(1F–15F\) is stuck at 8F with 1 person inside! A guard from 5F is on the way/.test(notices.at(-1)), `an express says "${notices.at(-1)}"`);
  T.untilOver();
  check(T.carOf(express).floor === 4 && /wound it to 5F/.test(notices.at(-1)), `an express ended with "${notices.at(-1)}"`);
  T.arrived.clear();
  G.run(10);
  check(T.arrived.get(rider) === "offsite", `the rider got off where it doesn't stop: they're ${rider.state}`);
});

test("each shaft is as likely as the next, and it waits until someone's on the move in it", () => {
  const T = liftTower();
  const { G, A, B } = T;
  T.settle();
  const drawn = new Map([[A.id, 0], [B.id, 0]]);
  for (let i = 0; i < 400; i++) {
    G.Incidents.due = { kind: "stuckElevator", at: G.Clock.totalMinutes };
    G.Incidents.happen();
    drawn.set(G.Incidents.due.roomId, drawn.get(G.Incidents.due.roomId) + 1);
  }
  check([...drawn.values()].every((n) => n > 150), `400 draws picked ${[...drawn.values()]}`);
  check(!G.Incidents.current, "an elevator with nobody in it got stuck");
  G.Incidents.due = { kind: "stuckElevator", at: G.Clock.totalMinutes, roomId: A.id };
  T.board(T.living(T.condo)[0], B, 7, 3);
  G.run(0.25);
  check(!G.Incidents.current, "the other shaft got stuck instead");
  T.board(T.living(T.condo)[1], A, 7, 3);
  G.run(0.5);
  check(G.Incidents.stuckShaft() === A && G.Incidents.due === null, "it didn't stop once somebody was in it");
  T.untilOver();
  // One that's gone is drawn again.
  G.Incidents.due = { kind: "stuckElevator", at: G.Clock.totalMinutes, roomId: A.id };
  G.World.demolishAt(0, A.tileStart);
  G.run(0.25);
  check(G.Incidents.due.roomId === B.id, "it's still waiting for a shaft that's gone");
});

test("midnight and the weekly review with people stuck inside", () => {
  const T = liftTower();
  const { G, A, condo, high, studio } = T;
  T.settle(6, 23.6); // Sunday night
  noneCanGo(G);
  const [home] = T.living(condo);
  const [leaver, ...rest] = T.living(high);
  for (const p of T.living(studio)) p.stress = 5;
  for (const p of [leaver, ...rest]) p.stress = 90; // the condo on 10F empties at the review
  T.board(home, A, 6.5, 3);
  T.board(leaver, A, 6.5, 9);
  T.stick(A);
  G.runTo(7, 0.5);
  check(high.status === "vacant" && condo.status === "occupied", `at the review, the condos are ${high.status} and ${condo.status}`);
  check(leaver.movingOut && leaver.state === "riding" && home.state === "riding" && G.Incidents.current, "midnight let them out");
  const text = G.SaveGame.exportText();
  check(newGame().SaveGame.load(text), "a save made then wouldn't load");
  T.untilOver();
  G.run(30);
  check(home.state === "inRoom" && !G.People.list.includes(leaver), `afterwards they're ${home.state} and ${leaver.state}`);
  G.Stress.weeklyReview();
  check(condo.status === "occupied", "being stuck once emptied a home");
});

test("a tower told about the rest gets a short notice about elevators, and a shaft says when guards are far", () => {
  const { G, A, B, settle, notices } = liftTower();
  settle();
  const old = JSON.parse(G.SaveGame.exportText());
  delete old.incidents.kindsFrom.stuckElevator; // as a save from before them is
  const text = JSON.stringify(old);
  const H = newGame();
  const told = [];
  H.ctx.UI.announce = (t) => told.push(t);
  check(H.SaveGame.load(text) && unsaved(H.SaveGame.exportText()) === unsaved(text), "a save from before stuck elevators changed when loaded");
  H.Security.isValuable = () => false;
  H.Incidents.roll = () => null;
  H.run(1);
  // The office is 76 tiles, 25 minutes' walk, from the far one, and its floors are
  // up to 5 from the office's.
  check(told.length === 1 && told[0] === "In 3 days, elevators can get stuck too. If a guard frees one within 30 minutes, the people inside are only a little stressed. If not, they can be in there for 2 hours.", `it was told ${JSON.stringify(told)}`);
  check(H.Incidents.kindStartsAt("stuckElevator") === (TUESDAY + 3) * 1440 + 9 * 60, "it doesn't have 3 days' grace");
  check(/^guards about \d+ minutes away$/.test(G.Incidents.describeReach(A)) && G.Incidents.reachWarning(A) === null, `a shaft near the guards says "${G.Incidents.describeReach(A)}"`);
  const typical = G.Security.minutesTo(B);
  check(typical > 26 && typical < 29, `the far shaft would take ${typical}`);
  G.Security.minutesTo = (t) => (t === B ? 41 : 10);
  check(G.Incidents.reachWarning(B) === "If it got stuck, guards would usually take about 41 minutes to free it. After 30, the people inside get a lot more stressed. A Security office or staff lift nearer would help.", `a far one warns "${G.Incidents.reachWarning(B)}"`);
  check(/to reach 1 of the 2 elevators: a Security office/.test(G.Incidents.layoutAdvice()), `the notice would say "${G.Incidents.layoutAdvice()}"`);
  G.Security.minutesTo = () => Infinity;
  check(/^No guard could get to it if it got stuck\./.test(G.Incidents.reachWarning(A)), `with no way it warns "${G.Incidents.reachWarning(A)}"`);
  check(notices.every((n) => !/undefined|NaN/.test(n)), "a notice has a gap in it");
});

test("a save made with people stuck inside, or just after a demolition, carries on the same", () => {
  const same = (T, minutes, what) => {
    const { G } = T;
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save made ${what} didn't load`);
    check(unsaved(H.SaveGame.exportText()) === unsaved(text), `a save made ${what} saves differently once loaded`);
    G.reseed(9);
    H.reseed(9);
    for (const [on, key] of [["Security", "isValuable"], ["Security", "canRespond"], ["Incidents", "roll"], ["Hotels", "whoBooks"]]) H[on][key] = G[on][key];
    const ends = [];
    H.ctx.UI.announce = (t) => ends.push(t);
    const before = T.notices.length;
    G.run(minutes);
    H.run(minutes);
    check(unsaved(H.SaveGame.exportText()) === unsaved(G.SaveGame.exportText()) && ends.join() === T.notices.slice(before).join(), `a game reloaded from a save made ${what} drifted from the original`);
    return text;
  };
  const ready = (more) => {
    const T = liftTower(more);
    T.settle();
    const [one, two, three] = T.living(T.condo);
    T.board(one, T.A, 8.5, 3);
    T.board(two, T.A, 8.5, 0, "offsite");
    T.queue(three, T.A, 0, 3);
    T.stick(T.A);
    return T;
  };
  const A = ready();
  A.G.run(2);
  const text = same(A, 180, "with a guard on the way to a stuck elevator");
  const W = ready();
  while (!W.G.StuckElevators.isWinding()) W.G.run(0.25);
  W.G.run(1);
  same(W, 120, "with a guard winding it");
  const L = ready();
  noneCanGo(L.G);
  L.G.run(40);
  same(L, 180, "with them in there for the long haul");
  // Paused, and something's demolished.
  for (const which of ["condo", "high", "office", "A", "B"]) {
    const D = ready();
    D.G.run(3);
    const it = D[which];
    D.G.World.demolishAt(it.floor ?? it.floorBottom, it.tileStart);
    same(D, 180, `just after demolishing (${which}) with an elevator stuck`);
  }
  for (const [what, damage] of [
    ["a stuck elevator that isn't there", (d) => (d.incidents.current.shaftId = 9999)],
    ["stuck stairs", (d) => d.world.transit.push({ id: 9000, kind: "stairs", tileStart: 60, floorBottom: 0, floorTop: 1 }) && (d.incidents.current.shaftId = 9000)],
    ["a stuck room", (d) => (d.incidents.current.roomId = d.world.rooms.find((r) => r.type === "condo").id)],
    ["a stuck elevator with no shaft", (d) => delete d.incidents.current.shaftId],
    ["a fire in a shaft", (d) => (d.incidents.current.kind = "kitchenFire")],
  ]) {
    const d = JSON.parse(text);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

// The furthest elevator from the guards in each tower, and its busiest with
// nobody to come, in the evening rush.
test("elevators get stuck in the day-61 and day-85 towers, and nobody is left behind", () => {
  for (const name of ["day-61", "day-85"]) {
    const G = newGame(5);
    const ends = [];
    G.ctx.UI.announce = (t) => ends.push(t);
    check(G.SaveGame.load(fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8")), `${name} didn't load`);
    G.Incidents.startsAt = G.Clock.totalMinutes;
    G.Incidents.kindsFrom = { kitchenFire: 0, burstPipe: 0, workshopAccident: 0, stuckElevator: 0 };
    G.Incidents.roll = () => null;
    G.runTo(G.Clock.day, 16.5);
    const { canRespond } = G.Security;
    for (const guards of [true, false]) {
      while (!G.StuckElevators.places().length) G.run(0.25);
      const places = G.StuckElevators.places();
      const shaft = places.sort((a, b) => (guards ? G.Security.minutesTo(b) - G.Security.minutesTo(a) : G.Elevators.cars.get(b.id).waiting.length - G.Elevators.cars.get(a.id).waiting.length))[0];
      if (!guards) noneCanGo(G);
      const car = G.Elevators.cars.get(shaft.id);
      const inside = car.riders.map((r) => r.person);
      const money = G.World.money;
      const stress = new Map(inside.map((p) => [p, p.stress]));
      const floor = car.floor;
      G.Incidents.start("stuckElevator", shaft);
      let worst = 0;
      while (G.Incidents.current) {
        G.run(0.5);
        for (const other of G.Elevators.cars.values()) if (other !== car) worst = Math.max(worst, other.waiting.length);
      }
      G.Security.canRespond = canRespond;
      const took = G.Clock.totalMinutes;
      check(G.World.money >= money && inside.length > 0 && inside.every((p) => p.stress - stress.get(p) <= 20.1), `${name}: it cost money, or too much stress`);
      check(guards ? /guard/.test(ends.at(-1)) : car.floor === floor && /no guard could get there/.test(ends.at(-1)), `${name}: it ended with "${ends.at(-1)}"`);
      check(worst < 30, `${name}: ${worst} people queued at one of the others`);
      G.run(30);
      check(inside.every((p) => !G.People.list.includes(p) || p.state !== "riding" || !car.riders.some((r) => r.person === p)), `${name}: someone's still in the car half an hour after it was freed (${took})`);
      check(car.waiting.every((w) => G.Clock.totalMinutes - w.since < 60), `${name}: someone's been forgotten in its queue`);
    }
    check(G.People.list.every((p) => G.World.rooms.includes(p.room)), `${name}: someone belongs to a room that's gone`);
  }
});

// --- Saving -----------------------------------------------------------------

test("a save reloads to exactly the same game, which plays on the same", () => {
  const G = shopTower();
  for (let f = 2; f <= 5; f++) {
    build(G, G.World.placeRoom("condo", f, 0), "a condo");
    build(G, G.World.placeRoom("sewing", f, 70), "a studio");
  }
  build(G, G.World.placeTransit("stairs", 34, 0, 1), "stairs");
  G.runTo(2, 17.5); // Wednesday rush hour: queues, rides, climbs, tills, rent owed
  const strip = (text) => {
    const data = JSON.parse(text);
    delete data.savedAt;
    return JSON.stringify(data);
  };
  const text = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(text), "the save didn't load");
  check(strip(H.SaveGame.exportText()) === strip(text), "the reloaded game saves differently from the original");
  G.reseed(42);
  H.reseed(42);
  G.run(90);
  H.run(90);
  check(strip(H.SaveGame.exportText()) === strip(G.SaveGame.exportText()), "after 90 more minutes the reloaded game had drifted from the original");
});

test("a save with damaged rent, size or staff-lift notes won't load", () => {
  const { G, A, condo } = rentTower();
  G.Ratings.stars = 3;
  G.World.buildFloorRun(-1, 0, 99);
  build(G, G.World.placeTransit("stairs", 30, -1, 0), "stairs");
  build(G, G.World.placeRoom("parking", -1, 0, 8), "2 bays of parking");
  build(G, G.World.placeTransit("staffLift", 96, -1, 0), "a staff lift");
  G.World.transit.at(-1).usedToday = { day: G.Clock.day, housekeeper: [], guard: [] };
  G.Economy.setRentLevel(A, "low");
  const good = JSON.parse(G.SaveGame.exportText());
  check(newGame().SaveGame.load(JSON.stringify(good)), "a good save with 14b's additions didn't load");
  const damaged = {
    "a condo sold for a word": (d) => (d.world.rooms.find((r) => r.id === condo.id).soldFor = "lots"),
    "an unknown stay level": (d) => (d.world.rooms.find((r) => r.type === "single").stayLevel = "toString"),
    "an unknown rent level": (d) => (d.world.rooms.find((r) => r.id === A.id).rentLevel = "free"),
    "a car park a bay and a quarter wide": (d) => (d.world.rooms.find((r) => r.type === "parking").width = 5),
    "a negative price": (d) => (d.world.rooms.find((r) => r.type === "parking").paid = -5000),
    "a width on a studio": (d) => (d.world.rooms.find((r) => r.id === A.id).width = 1000),
    "a staff lift's note without its lists": (d) => (d.world.transit.at(-1).usedToday = { day: 3 }),
  };
  for (const [what, damage] of Object.entries(damaged)) {
    const d = structuredClone(good);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("a save loads after a shaft someone has already ridden is demolished", () => {
  const { G, kitchen } = fireTower();
  G.runTo(TUESDAY, 19);
  G.Incidents.start("kitchenFire", kitchen);
  const { guard } = G.Incidents.current;
  let steps = 0;
  while (guard.floor !== kitchen.floor && steps++ < 200) G.run(0.25);
  const ridden = guard.route.legs.find((l) => l.type === "elevator");
  const lift = G.World.transit.find((t) => t.id === ridden.transitId);
  G.World.demolishAt(lift.floorBottom, lift.tileStart);
  check(G.Incidents.current.guard === guard && guard.route.legs.includes(ridden), "the guard, off the elevator already, didn't carry on");
  const text = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(text), "the save didn't load");
  H.Incidents.roll = G.Incidents.roll;
  H.run(30);
  check(!H.Incidents.current && kitchen.floor === 1, "the guard never put the fire out once it was loaded");
});

test("a save that won't load is kept, and tabs can tell their saves apart", () => {
  const G = newGame();
  const future = JSON.stringify({ version: 99, from: "a newer game" });
  G.ctx.localStorage.setItem(G.SAVE_KEY, future);
  check(!G.SaveGame.load(), "a save from a newer version loaded");
  check(G.SaveGame.keepUnloadable(), "the unloadable save wasn't kept");
  check(G.SaveGame.unloadableText() === future, "the kept save isn't the one that wouldn't load");

  check(G.SaveGame.save(), "saving failed");
  check(!G.SaveGame.changedElsewhere(), "this tab's own save counts as another tab's");
  G.ctx.localStorage.setItem("tower-sim-saved-by", "another-tab");
  check(G.SaveGame.changedElsewhere(), "another tab's save counts as this tab's");
  G.SaveGame.otherTab = true;
  check(!G.SaveGame.save(), "a tab whose save another tab replaced saved over it");
});

// --- Stars ------------------------------------------------------------------

test("4★ needs both 600 people and 15 floors, and is never lost", () => {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 3;
  const banners = [];
  G.ctx.UI.announce = (message) => banners.push(message);
  // Growing a tower to 600 people would take too long here, so the head
  // count is faked.
  let people = 600;
  G.People.population = () => people;
  const target = G.STAR_TARGETS.find((t) => t.stars === 4);
  const heightText = () => G.Ratings.checklist(target).map((item) => item.text).join(",");
  check(G.World.height() === 0, `an empty plot is ${G.World.height()} floors high`);

  // Basements don't count, and 14 floors (up to 14F) isn't enough.
  for (let f = -5; f <= 13; f++) build(G, G.World.buildFloorRun(f, 0, 9), `floor ${f}`);
  G.Ratings.update();
  check(heightText() === "Height: 14 / 15 floors", `a tower up to 14F reads "${heightText()}"`);
  check(G.Ratings.stars === 3, "600 people in 14 floors made 4★");

  // 15 floors with 599 people isn't either; a 15F demolished again doesn't count.
  people = 599;
  build(G, G.World.buildFloorRun(14, 0, 0), "a tile of 15F");
  G.Ratings.update();
  check(G.Ratings.stars === 3, "599 people in 15 floors made 4★");
  G.World.demolishAt(14, 0);
  check(!G.World.isFloorBuilt(14, 0) && G.World.height() === 14, `with 15F demolished the tower is ${G.World.height()} floors high`);
  people = 600;
  G.Ratings.update();
  check(G.Ratings.stars === 3, "a demolished 15F still counted towards 4★");

  build(G, G.World.buildFloorRun(14, 0, 9), "15F");
  G.Ratings.update();
  check(G.Ratings.stars === 4, `600 people in 15 floors made ${G.Ratings.stars}★, not 4★`);
  check(banners.length === 1 && /4-star! 600 people live and work here, 15 floors high\. Express elevators, sky lobbies, the Arcade, the Movie Theatre, the Residents' Lounge and the Rooftop Garden unlock\. Click the Lobby with nothing picked to hold a Makers' Market\./.test(banners[0]),
    `the 4★ banner: ${JSON.stringify(banners)}`);
  check(G.Ratings.nextTarget() === null, "there's a target after 4★");

  // The star outlasts the people, and a save.
  people = 10;
  G.Ratings.update();
  check(G.Ratings.stars === 4, "a tower that shrank lost its fourth star");
  const H = newGame();
  check(H.SaveGame.load(G.SaveGame.exportText()) && H.Ratings.stars === 4, `a 4★ save reloaded at ${H.Ratings.stars}★`);
});

test("sky lobbies: 4★, every 15th floor, tile by tile, and saved", () => {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 3;
  for (let f = -1; f <= 45; f++) build(G, G.World.buildFloorRun(f, 0, 39), `floor ${f}`);
  const locked = G.World.placeRoom("skyLobby", 14, 0, 10);
  check(locked.reason === "Sky lobbies unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★: ${JSON.stringify(locked)}`);
  G.Ratings.stars = 4;

  // 15F, 30F and 45F as labelled are floors 14, 29 and 44; not B1, 1F or 16F.
  const allowed = [];
  for (let f = -1; f <= 45; f++) if (G.World.canPlaceRoom("skyLobby", f, 0, 10).ok) allowed.push(f);
  check(allowed.join() === "14,29,44", `sky lobbies can go on floors ${allowed}`);
  const refused = G.World.placeRoom("skyLobby", 15, 0, 10);
  check(refused.reason === "Sky lobbies go on every 15th floor (15F, 30F, 45F…)", `on 16F: ${JSON.stringify(refused)}`);
  check(!G.World.placeRoom("lobby", 14, 0, 10).ok, "an ordinary lobby was built on 15F");
  check(!G.World.placeRoom("skyLobby", 14, 35, 10).ok, "a sky lobby was built past the floor");

  // Pieces join, and it's demolished a tile at a time, all for free.
  const money = G.World.money;
  const pieces = () => G.World.rooms.filter((r) => r.type === "skyLobby").map((r) => `${r.floor}:${r.tileStart}+${G.roomWidth(r)}`).sort().join(" ");
  build(G, G.World.placeRoom("skyLobby", 14, 0, 10), "a sky lobby");
  build(G, G.World.placeRoom("skyLobby", 14, 20, 10), "another, apart");
  check(pieces() === "14:0+10 14:20+10", `two sky lobbies apart are ${pieces()}`);
  build(G, G.World.placeRoom("skyLobby", 14, 10, 10), "the gap between");
  check(pieces() === "14:0+30", `filling the gap made ${pieces()}`);
  G.World.demolishAt(14, 12);
  check(pieces() === "14:0+12 14:13+17", `demolishing a middle tile left ${pieces()}`);
  check(G.World.money === money, "the sky lobby isn't free");

  // Anything else can share its floor; shafts and stairs go through it.
  build(G, G.World.placeRoom("sewing", 14, 31), "a studio beside it");
  build(G, G.World.placeTransit("elevator", 2, 0, 20), "an elevator through it");
  build(G, G.World.placeTransit("stairs", 20, 14, 15), "stairs from it");

  const H = newGame();
  check(H.SaveGame.load(G.SaveGame.exportText()), "a save with sky lobbies didn't load");
  const reloaded = H.World.rooms.filter((r) => r.type === "skyLobby").map((r) => `${r.floor}:${r.tileStart}+${H.roomWidth(r)}`).sort().join(" ");
  check(reloaded === pieces(), `sky lobbies reloaded as ${reloaded}, not ${pieces()}`);
});

test("a sky lobby is no way in or out, but people change elevators there", () => {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 4;
  for (let f = 0; f <= 20; f++) build(G, G.World.buildFloorRun(f, 0, 39), `floor ${f}`);
  build(G, G.World.placeRoom("skyLobby", 14, 0, 30), "a sky lobby");
  build(G, G.World.placeRoom("sewing", 20, 24), "a studio on 21F");
  build(G, G.World.placeTransit("elevator", 20, 14, 20), "an elevator from 15F up");
  const studio = room(G, "sewing");
  check(!G.Routing.isReachable(studio), "with only a sky lobby, people could get into the tower");
  build(G, G.World.placeRoom("lobby", 0, 0, 20), "a lobby");
  check(!G.Routing.isReachable(studio), "with no way up from the lobby, people came in by the sky lobby");
  build(G, G.World.placeTransit("elevator", 0, 0, 14), "an elevator from 1F to 15F");
  check(G.Routing.isReachable(studio), "the studio can't be reached by changing at the sky lobby");
  const out = G.Routing.plan([{ floor: 20, x: 28 }], G.Routing.lobbyPoints());
  check(out && out.goal.floor === 0 && out.legs.filter((l) => l.type === "elevator").length === 2, `the way out is ${JSON.stringify(out && out.legs)}`);

  // The makers really come in that way, and go home at the ground floor.
  const ends = new Set();
  const finishTrip = G.People.finishTrip.bind(G.People);
  G.People.finishTrip = (person) => {
    if (person.target === "offsite") ends.add(person.floor);
    return finishTrip(person);
  };
  let atWork = 0;
  for (let hour = 0; hour < 24 * 4; hour++) {
    G.run(60);
    if (G.People.list.some((p) => p.room === studio && p.state === "inRoom")) atWork++;
  }
  check(atWork > 0, "no maker ever got to the studio on 21F");
  check(ends.size === 1 && ends.has(0), `makers left the tower from floors ${[...ends]}, not just the ground`);

  // Demolishing the sky lobby under them leaves the floor, so nobody is cut off.
  for (let tile = 0; tile < 40; tile++) if (G.World.roomAt(14, tile) && !G.World.transitAt(14, tile)) G.World.demolishAt(14, tile);
  check(G.Routing.isReachable(studio), "demolishing the sky lobby cut the studio off");
  G.run(24 * 60);
});

// A 45-floor tower at 4★, with a basement, a lobby and sky lobbies on 15F
// and 30F, all under tiles 0–19.
function expressTower() {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 4;
  for (let f = -3; f <= 44; f++) build(G, G.World.buildFloorRun(f, 0, 59), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 20), "a lobby");
  build(G, G.World.placeRoom("skyLobby", 14, 0, 20), "a sky lobby on 15F");
  build(G, G.World.placeRoom("skyLobby", 29, 0, 20), "a sky lobby on 30F");
  return G;
}

test("express elevators: 4★, $40,000 + $2,000 a floor, $2,500 a day, 6 tiles, any height", () => {
  const G = expressTower();
  G.Ratings.stars = 3;
  const locked = G.World.placeTransit("expressElevator", 0, 0, 29);
  check(locked.reason === "Express elevators unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★: ${JSON.stringify(locked)}`);
  G.Ratings.stars = 4;
  let money = G.World.money;
  build(G, G.World.placeTransit("expressElevator", 0, 0, 29), "an express elevator, 1F–30F");
  check(money - G.World.money === 100000, `30 floors of express elevator cost ${money - G.World.money}, expected $100,000`);
  check(!G.World.placeTransit("elevator", 5, 0, 4).ok, "an elevator was built over the express's sixth tile");
  build(G, G.World.placeTransit("elevator", 6, 0, 4), "an elevator right beside it");
  const express = G.World.transit[0];
  money = G.World.money;
  build(G, G.World.extendElevator(express, 0, 44), "the express, extended to 45 floors");
  check(money - G.World.money === 30000, `extending it 15 floors cost ${money - G.World.money}, expected $30,000`);
  check(!G.World.placeTransit("elevator", 20, 0, 44).ok, "an ordinary elevator spanned 45 floors");
  G.World.demolishAt(3, 6);
  G.Economy.lastTallyDay = 1;
  money = G.World.money;
  G.Economy.tally();
  check(money - G.World.money === 2500, `an express's upkeep was ${money - G.World.money}, expected $2,500`);
  money = G.World.money;
  G.World.demolishAt(20, 3);
  check(G.World.money - money === 65000, `demolishing it refunded ${G.World.money - money}, expected $65,000`);
});

test("an express elevator's stops follow the lobbies, and its lowest basement", () => {
  const G = expressTower();
  build(G, G.World.placeTransit("expressElevator", 10, 0, 44), "an express elevator");
  const express = G.World.transit[0];
  const stops = () => G.World.stopFloors(express).join();
  check(stops() === "0,14,29", `it stops at floors ${stops()}`);
  build(G, G.World.extendElevator(express, -1, 44), "it, down to B1");
  check(stops() === "-1,0,14,29", `down to B1 it stops at floors ${stops()}`);
  build(G, G.World.extendElevator(express, -3, 44), "it, down to B3");
  check(stops() === "-3,0,14,29", `down to B3 it stops at floors ${stops()}`);
  // A lobby under only part of the shaft isn't a stop until it's under it all.
  build(G, G.World.placeRoom("skyLobby", 44, 10, 5), "a sky lobby under 5 of its 6 tiles");
  check(stops() === "-3,0,14,29", `with 5 tiles of sky lobby on 45F it stops at floors ${stops()}`);
  build(G, G.World.placeRoom("skyLobby", 44, 15, 1), "the sixth");
  check(stops() === "-3,0,14,29,44", `with 6 tiles it stops at floors ${stops()}`);
  // Two lobbies side by side, as a save from before they joined up can
  // have, count as well as one.
  const halves = expressTower();
  halves.World.rooms = halves.World.rooms.filter((r) => r.type !== "lobby");
  for (const tileStart of [0, 20]) halves.World.rooms.push({ id: halves.World.nextId++, type: "lobby", floor: 0, tileStart, status: null });
  halves.World.version++;
  build(halves, halves.World.placeTransit("expressElevator", 17, 0, 14), "an express where two old lobbies meet");
  check(halves.World.stopFloors(halves.World.transit[0]).join() === "0", "an express where two old lobbies meet doesn't stop at 1F");
  // One off to the side of every lobby stops nowhere.
  build(G, G.World.placeTransit("expressElevator", 40, 0, 44), "an express with no lobby");
  check(G.World.stopFloors(G.World.transit[1]).length === 0, "an express with no lobby under it has stops");
  check(G.Routing.plan([{ floor: 0, x: 50 }], [{ floor: 14, x: 50 }]) !== null, "the first express can't be walked to");
  // Between stops, it's no way up.
  check(G.Routing.plan([{ floor: 0, x: 50 }], [{ floor: 7, x: 50 }]) === null, "someone got off the express at 8F, where it doesn't stop");

  const strip = (text) => JSON.stringify({ ...JSON.parse(text), savedAt: 0 });
  const saved = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(saved), "a save with express elevators didn't load");
  check(strip(H.SaveGame.exportText()) === strip(saved), "a save with express elevators saves differently once loaded");
  check(H.World.stopFloors(H.World.transit[0]).join() === stops(), "the express's stops changed over a save");
});

test("an express car goes a floor in 0.125 minutes, a quarter of an elevator's time, and holds 16", () => {
  const minutesTo30F = (kind) => {
    const G = expressTower();
    build(G, G.World.placeTransit(kind, 0, 0, 29), `an ${kind}`);
    const car = G.Elevators.cars.get(G.World.transit[0].id);
    let minutes = 0;
    let arrived = null;
    let aboard = 0;
    G.People.onBoard = () => aboard++;
    G.People.onElevatorArrive = () => (arrived = arrived ?? minutes);
    for (let i = 0; i < 20; i++) car.waiting.push({ person: { id: -1 }, floor: 0, dest: 29, direction: 1, since: 0 });
    while (arrived === null && minutes < 60) {
      minutes += 0.25;
      G.Elevators.update(0.25);
      if (minutes === 2) check(aboard === (kind === "elevator" ? 8 : 16), `${aboard} got into the ${kind}'s first car`);
    }
    return arrived;
  };
  // A minute with the doors open, then 29 floors.
  const express = minutesTo30F("expressElevator");
  const local = minutesTo30F("elevator");
  check(Math.abs(express - 4.625) <= 0.25, `1F to 30F by express took ${express} minutes, expected about 4.6`);
  check(Math.abs(local - 15.5) <= 0.25, `1F to 30F by elevator took ${local} minutes, expected about 15.5`);
});

test("makers ride an express and change to an elevator, and it opens only at its stops", () => {
  const G = expressTower();
  build(G, G.World.placeTransit("expressElevator", 0, 0, 44), "an express elevator");
  build(G, G.World.placeTransit("elevator", 12, 29, 40), "an elevator from 30F up");
  for (const floor of [33, 36, 39]) build(G, G.World.placeRoom("sewing", floor, 20), `a studio on ${floor + 1}F`);
  const express = G.World.transit[0];
  const opened = new Set();
  const openDoors = G.Elevators.openDoors.bind(G.Elevators);
  G.Elevators.openDoors = (car) => {
    if (car.transit === express) opened.add(car.floor);
    return openDoors(car);
  };
  const working = new Set();
  for (let hour = 0; hour < 24 * 4; hour++) {
    G.run(60);
    for (const p of G.People.list) if (p.state === "inRoom" && !p.movingIn) working.add(p.room.floor);
  }
  check(working.size === 3, `makers got to work on ${working.size} of 3 floors above 30F`);
  check([...opened].sort((a, b) => a - b).join() === "0,29", `the express opened its doors on floors ${[...opened]}, expected 1F and 30F`);
});

test("a trip with an express ride in it feels 20 minutes shorter", () => {
  const G = expressTower();
  // An hour's trip, 10 minutes of it queueing, so it feels like 70.
  const trip = (role, rodeExpress, minutes = 60) => {
    const person = { role, stress: 0, ...(rodeExpress ? { rodeExpress } : {}) };
    const felt = G.Stress.onTripFinished(person, minutes, 0, 10);
    return `${felt} ${person.stress}`;
  };
  check(trip("resident", false) === "70 40", `an ordinary trip came to ${trip("resident", false)}, expected 70 felt, 40 stress`);
  check(trip("resident", true) === "50 20", `one with an express came to ${trip("resident", true)}, expected 50 felt, 20 stress`);
  check(trip("resident", true, 5) === "0 0", "a short trip by express felt less than nothing");
  const guest = trip("guest", false).split(" ")[1] - trip("guest", true).split(" ")[1];
  check(guest === 30, `an express took ${guest} stress off a guest's trip, expected 30`);

  // In play: makers above 30F ride it and get the benefit, the one on 6F
  // who takes the ordinary elevator doesn't, and nobody carries it over to
  // the next trip.
  build(G, G.World.placeTransit("expressElevator", 0, 0, 29), "an express elevator");
  build(G, G.World.placeTransit("elevator", 8, 0, 9), "an elevator to 10F");
  build(G, G.World.placeTransit("elevator", 12, 29, 40), "an elevator from 30F up");
  build(G, G.World.placeRoom("sewing", 35, 20), "a studio on 36F");
  build(G, G.World.placeRoom("sewing", 5, 20), "a studio on 6F");
  const eased = new Map([[35, new Set()], [5, new Set()]]);
  const finished = G.Stress.onTripFinished.bind(G.Stress);
  G.Stress.onTripFinished = (person, ...rest) => {
    eased.get(person.room.floor).add(!!person.rodeExpress);
    return finished(person, ...rest);
  };
  let carried = 0;
  let saved = null;
  for (let i = 0; i < 24 * 60 * 4; i++) {
    G.run(1);
    for (const p of G.People.list) {
      if (p.state === "inRoom" && "rodeExpress" in p) carried++;
      if (!saved && p.state === "riding" && p.rodeExpress) saved = { id: p.id, text: G.SaveGame.exportText() };
    }
  }
  check([...eased.get(35)].join() === "true", `trips to and from 36F had an express ride: ${[...eased.get(35)]}`);
  check([...eased.get(5)].join() === "false", `trips to and from 6F had an express ride: ${[...eased.get(5)]}`);
  check(carried === 0, "someone in their studio still has an express ride to their name");
  const H = newGame();
  check(saved && H.SaveGame.load(saved.text) && H.People.list.find((p) => p.id === saved.id).rodeExpress === true, "a save partway up forgot the express ride");
});

test("route planning: an express for long trips, changing at a sky lobby", () => {
  const G = expressTower();
  build(G, G.World.placeTransit("expressElevator", 0, 0, 29), "an express elevator");
  build(G, G.World.placeTransit("elevator", 6, 0, 29), "an elevator beside it, just as tall");
  build(G, G.World.placeTransit("elevator", 12, 29, 44), "an elevator from 30F up");
  const [express, beside, above] = G.World.transit;
  const rides = (from, to) => G.Routing.plan([{ floor: from, x: 10 }], [{ floor: to, x: 30 }]).legs
    .filter((leg) => leg.type !== "walk").map((leg) => `${leg.transitId}:${leg.fromFloor}-${leg.toFloor}`).join(" ");
  check(rides(0, 39) === `${express.id}:0-29 ${above.id}:29-39`, `1F to 40F goes by ${rides(0, 39)}`);
  check(rides(39, 0) === `${above.id}:39-29 ${express.id}:29-0`, `40F to 1F goes by ${rides(39, 0)}`);
  check(rides(0, 6) === `${beside.id}:0-6`, `1F to 7F goes by ${rides(0, 6)}`);

  // A ride costs a quarter as much a floor, and a full car ahead costs one
  // express round trip: 29 floors each way at 0.125 minutes, and 4 door stops.
  check(G.Routing.rideCost(express, 10) === 3.75 && G.Routing.rideCost(beside, 10) === 15, "an express ride isn't a quarter of an elevator's cost");
  check(G.Routing.roundTripMinutes(express) === 11.25, `an express round trip is judged ${G.Routing.roundTripMinutes(express)} minutes, expected 11.25`);
  check(G.Routing.roundTripMinutes(beside) === 58, `an elevator's is judged ${G.Routing.roundTripMinutes(beside)} minutes, expected 58`);
  const queue = (transit, n) => {
    const car = G.Elevators.cars.get(transit.id);
    car.waiting = Array.from({ length: n }, () => ({ person: { id: -1 }, floor: 0, dest: 29, direction: 1, since: 0 }));
    const cost = G.Routing.boardCost(transit, 0, 1);
    car.waiting = [];
    return cost - G.Routing.boardCost(transit, 0, 1);
  };
  check(queue(express, 15) === 30, `15 people ahead at an express cost ${queue(express, 15)}, expected 30: they all fit`);
  check(queue(express, 16) === 67.5, `16 people ahead cost ${queue(express, 16)}, expected 67.5`);
});

test("the route planner's map keeps up with the building", () => {
  const G = expressTower();
  const legs = (staff) => {
    const route = G.Routing.plan([{ floor: 0, x: 10 }], [{ floor: 5, x: 30 }], { staff });
    return route && route.legs.filter((leg) => leg.type !== "walk").map((leg) => leg.transitId).join();
  };
  check(legs(false) === null && legs(true) === null, "there's a way up before anything's built");
  build(G, G.World.placeTransit("staffLift", 24, 0, 9), "a staff lift");
  const staffLift = G.World.transit[0].id;
  check(legs(true) === `${staffLift}` && legs(false) === null, "a new staff lift isn't for staff alone");
  build(G, G.World.placeTransit("elevator", 6, 0, 9), "an elevator");
  check(legs(false) === `${G.World.transit[1].id}`, "a new elevator isn't used");
  G.World.demolishAt(5, 7);
  check(legs(false) === null && legs(true) === `${staffLift}`, "a demolished elevator is still used");
});

test("an express's old basement stop moving down sends people another way", () => {
  const G = expressTower();
  build(G, G.World.placeTransit("expressElevator", 0, -1, 14), "an express elevator, B1–15F");
  build(G, G.World.placeTransit("stairs", 30, -1, 0), "stairs from B1");
  build(G, G.World.placeRoom("sewing", 14, 24), "a studio on 15F");
  build(G, G.World.placeRoom("sewing", 14, 34), "another");
  G.run(24 * 60 * 3 + 9 * 60);
  const express = G.World.transit[0];
  const car = G.Elevators.cars.get(express.id);
  const [waiter, rider] = G.People.list;
  check(waiter && rider, "nobody moved in");
  // One waits on B1 to go up to 15F; the other rides from 15F to B1.
  for (const [person, floor, dest] of [[waiter, -1, 14], [rider, 14, -1]]) {
    G.Elevators.forget(person);
    Object.assign(person, { floor, x: 0.5, target: "room", legIndex: 0, legProgress: 0, state: "waitingForElevator",
      route: { legs: [{ type: "elevator", transitId: express.id, fromFloor: floor, toFloor: dest }] } });
  }
  G.Elevators.call(waiter, waiter.route.legs[0]);
  Object.assign(rider, { state: "riding", floor: 9 });
  Object.assign(car, { floor: 9, direction: -1, state: "moving", riders: [{ person: rider, dest: -1 }] });
  build(G, G.World.extendElevator(express, -1, 20), "it, up to 21F");
  check(waiter.state === "waitingForElevator" && rider.state === "riding", "extending it upwards, with every stop kept, re-routed people");
  build(G, G.World.extendElevator(express, -3, 20), "it, down to B3");
  const uses = (person) => person.route.legs.some((leg) => leg.transitId === express.id && (leg.fromFloor === -1 || leg.toFloor === -1));
  check(waiter.route && !uses(waiter) && waiter.route.legs.some((leg) => leg.type === "stairs"), `the one waiting on B1 goes by ${JSON.stringify(waiter.route && waiter.route.legs)}`);
  check(rider.route && !uses(rider) && rider.floor === 14, `the rider got off on floor ${rider.floor}`);
  check(car.riders.length === 0 && car.waiting.length === 0, "they're still in the car or its queue");
  G.run(60);
});

test("someone re-routed while riding an express gets off where it stops", () => {
  // Heading home from above 30F when the lobby changes, or the express goes.
  const midRide = (change) => {
    const G = expressTower();
    build(G, G.World.placeTransit("expressElevator", 0, 0, 29), "an express elevator");
    build(G, G.World.placeTransit("elevator", 54, 0, 29), "an elevator, too far off to be anyone's first choice");
    build(G, G.World.placeTransit("elevator", 12, 30, 40), "another, above");
    build(G, G.World.placeTransit("stairs", 16, 29, 30), "stairs between them");
    build(G, G.World.placeRoom("sewing", 33, 20), "a studio on 34F");
    const express = G.World.transit[0];
    const rider = () => G.People.list.find((p) => p.state === "riding" && p.target === "offsite" &&
      p.route.legs[p.legIndex].transitId === express.id && p.floor > 16 && p.floor < 21);
    for (let i = 0; i < 24 * 60 * 4 && !rider(); i++) G.run(0.25);
    const person = rider();
    check(person, "nobody rode the express home");
    if (!person) return;
    change(G);
    check(person.floor === 14 && person.state === "walking", `they're ${person.state} on floor ${person.floor}, expected walking on 15F`);
  };
  midRide((G) => build(G, G.World.placeRoom("lobby", 0, 20, 1), "a wider lobby"));
  midRide((G) => G.World.demolishAt(5, 2));
});

test("a locked button's reason says how to reach each star", () => {
  const G = newGame();
  const reasons = G.STAR_TARGETS.map(G.howToReach);
  const expected = [
    "grow the tower to 100 people first",
    "grow the tower to 300 people, with Housekeeping and a Security office",
    "grow the tower to 600 people, 15 floors high",
  ];
  expected.forEach((text, i) => check(reasons[i] === text, `the reason for ${i + 2}★ reads "${reasons[i]}"`));
});

// A real tower: Sarah's own 3★ game from day 85 (14 floors, about 300
// people, nine elevators, four car parks). Any change that stops a player's
// save from loading, or breaks a big tower once it's running, shows up here.
test("a real 3★ tower (the day-85 save) loads and plays a day", () => {
  const text = fs.readFileSync(path.join(ROOT, "tests", "saves", "day-85.json"), "utf8");
  const G = newGame();
  check(G.SaveGame.load(text), "the day-85 save didn't load");
  const strip = (saved) => {
    const data = JSON.parse(saved);
    delete data.savedAt;
    return JSON.stringify(data);
  };
  check(strip(G.SaveGame.exportText()) === strip(text), "the day-85 save saves differently once loaded");
  check(G.Ratings.stars === 3, `the day-85 tower is ${G.Ratings.stars}★, not 3★`);
  const money = G.World.money;
  const day = G.Clock.day;
  G.runTo(day, 22); // Monday: the morning rush, lunch, the evening rush and dinner
  const carParks = G.World.rooms.filter((r) => r.type === "parking");
  const drivers = carParks.reduce((sum, r) => sum + G.Parking.driversToday(r), 0);
  check(drivers > 0, "no drivers came to the day-85 tower's car parks");
  G.runTo(day + 1, 1); // past the midnight tally
  check(G.Economy.lastSales > 0, "the day-85 tower's shops sold nothing");
  check(G.World.money > money, `the day-85 tower lost money in a day (${money} -> ${G.World.money})`);
  check(G.People.population() > 250, `the day-85 tower dropped to ${G.People.population()} people in a day`);
  check(G.Ratings.stars === 3, "the day-85 tower lost its third star");
});

// The same tower, with milestone 14b's additions: its four car parks keep
// their size and price, and with a staff lift, decorations, a new car park
// and rent levels added it saves and reloads the same, and plays on.
test("the day-85 tower with a staff lift, decorations and rent levels plays on", () => {
  const text = fs.readFileSync(path.join(ROOT, "tests", "saves", "day-85.json"), "utf8");
  const G = newGame();
  check(G.SaveGame.load(text), "the day-85 save didn't load");
  const carParks = G.World.rooms.filter((r) => r.type === "parking");
  check(carParks.length === 4 && carParks.every((r) => G.parkingSpaces(r) === 20 && G.roomCost(r) === 20000),
    "the day-85 car parks aren't 20 spaces at $20,000 each");
  // A staff lift up a new column at the right-hand end, beside the hotel
  // rooms; a planter strip; a 2-bay car park; studios at Low on 10F and
  // hotel rooms at High on 7F.
  for (let f = -1; f <= 8; f++) build(G, G.World.buildFloorRun(f, 72, 75), `floor at the end of ${f}`);
  build(G, G.World.placeTransit("staffLift", 72, 0, 8), "a staff lift");
  build(G, G.World.placeRoom("planterStrip", 8, 74, 2), "a planter strip beside the staff lift");
  build(G, G.World.placeRoom("parking", -1, -68, 8), "2 bays of parking");
  // A common room, and (with a star lent for it) a lounge, on a floor of their own at the end of 10F.
  build(G, G.World.buildFloorRun(9, 80, 103), "floor for the amenities");
  build(G, G.World.placeRoom("commonRoom", 9, 80), "a common room");
  G.Ratings.stars = 4;
  build(G, G.World.placeRoom("lounge", 9, 92), "a lounge");
  G.Ratings.stars = 3;
  for (const r of G.World.rooms.filter((r) => r.floor === 9 && G.ROOM_TYPES[r.type].role === "maker")) G.Economy.setRentLevel(r, "low");
  for (const r of G.World.rooms.filter((r) => r.floor === 6 && (r.type === "single" || r.type === "twin"))) G.Economy.setRentLevel(r, "high");
  const day = G.Clock.day;
  const money = G.World.money;
  G.runTo(day, 22);
  const strip = (saved) => {
    const data = JSON.parse(saved);
    delete data.savedAt;
    return JSON.stringify(data);
  };
  const saved = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(saved), "the day-85 tower with 14b's additions didn't load");
  check(strip(H.SaveGame.exportText()) === strip(saved), "the day-85 tower with 14b's additions saves differently once loaded");
  G.runTo(day + 1, 1);
  check(G.World.money > money - 150000, `the day-85 tower lost ${money - G.World.money} in a day`);

  // Through a weekly review: its stressed studios move out and are hard to
  // let for 1–3 days (half that at Low), and the tower plays on.
  const now = G.Clock.totalMinutes;
  G.Stress.weeklyReview();
  const left = G.World.rooms.filter((r) => r.hardToLet);
  const days = left.map((r) => (r.moveInAt - now) / G.MINUTES_PER_DAY);
  check(left.length > 0 && days.every((d) => d >= 0.5 && d <= 3), `after a review, ${left.length} rooms are hard to let, for ${Math.min(...days).toFixed(1)}–${Math.max(...days).toFixed(1)} days`);
  G.run(12 * 60);
  check(G.People.population() > 200, `the day-85 tower dropped to ${G.People.population()} people after a review`);
  check(G.People.population() > 250, `the day-85 tower dropped to ${G.People.population()} people in a day`);
  check(G.Ratings.stars === 3, "the day-85 tower lost its third star");
});

// Another real tower, Sarah's day-61 save (3★ on a Friday morning: 14
// floors and 4 basements, 212 tiles wide, about 340 people, 13 elevators
// and a staff lift, 22 car parks, 13 cafés). It loads and saves back the
// same, and plays to Saturday: its drivers come, its staff ride their lift,
// it makes money, and no maker who sits down to lunch queued for more
// than half their break (some once queued an hour and a half).
test("a wide 3★ tower (the day-61 save) loads and plays a day", () => {
  const text = fs.readFileSync(path.join(ROOT, "tests", "saves", "day-61.json"), "utf8");
  const G = newGame();
  check(G.SaveGame.load(text), "the day-61 save didn't load");
  const strip = (saved) => {
    const data = JSON.parse(saved);
    delete data.savedAt;
    return JSON.stringify(data);
  };
  check(strip(G.SaveGame.exportText()) === strip(text), "the day-61 save saves differently once loaded");
  check(G.Ratings.stars === 3, `the day-61 tower is ${G.Ratings.stars}★, not 3★`);
  const carParks = G.World.rooms.filter((r) => r.type === "parking");
  check(carParks.length === 22, `the day-61 tower has ${carParks.length} car parks, not 22`);
  const staffLift = G.World.transit.find((t) => t.kind === "staffLift");
  check(staffLift, "the day-61 tower has no staff lift");
  let lunches = 0;
  const queuedTooLong = [];
  const finished = G.Stress.onTripFinished.bind(G.Stress);
  G.Stress.onTripFinished = (p, tripMinutes, stairs, wait) => {
    if (p.role === "maker" && p.target === "cafe") {
      lunches++;
      if (wait > p.lunchMinutes / 2 + 0.5) queuedTooLong.push(`${Math.round(wait)} of ${Math.round(p.lunchMinutes)}`);
    }
    return finished(p, tripMinutes, stairs, wait);
  };
  const money = G.World.money;
  const day = G.Clock.day;
  G.runTo(day, 22); // Friday: lunch, the evening rush and dinner
  const drivers = carParks.reduce((sum, r) => sum + G.Parking.driversToday(r), 0);
  check(drivers > 0, "no drivers came to the day-61 tower's car parks");
  const staff = G.Elevators.staffToday(staffLift);
  check(staff.housekeepers + staff.guards > 0, "no housekeeper or guard rode the day-61 tower's staff lift");
  check(lunches > 100, `only ${lunches} makers sat down to lunch in the day-61 tower`);
  check(queuedTooLong.length === 0, `makers in the day-61 tower queued for lunch for more than half their break (minutes of their break): ${queuedTooLong.join(", ")}`);
  G.runTo(day + 1, 1); // past the midnight tally
  check(G.Economy.lastSales > 0, "the day-61 tower's shops sold nothing");
  check(G.World.money > money, `the day-61 tower lost money in a day (${money} -> ${G.World.money})`);
  check(G.People.population() > 300, `the day-61 tower dropped to ${G.People.population()} people in a day`);
  check(G.Ratings.stars === 3, "the day-61 tower lost its third star");
});

// --- Decorations' small jobs (docs/decorations-plan.md) ---------------------

// Floors 1F–5F with a lobby, an elevator at tiles 20–23 and another at 70–73.
function decorTower() {
  const G = newGame();
  G.money(1e9);
  G.Ratings.stars = 3;
  for (let f = 0; f <= 4; f++) build(G, G.World.buildFloorRun(f, 0, 99), `floor ${f}`);
  build(G, G.World.placeRoom("lobby", 0, 0, 100), "a lobby");
  build(G, G.World.placeTransit("elevator", 20, 0, 4), "an elevator");
  build(G, G.World.placeTransit("elevator", 70, 0, 4), "another elevator");
  const place = (type, floor, tile, width) => {
    build(G, G.World.placeRoom(type, floor, tile, width), type);
    return G.World.rooms[G.World.rooms.length - 1];
  };
  return { G, place };
}
// Someone for a test, standing still unless `more` says otherwise.
function someone(G, id, room, more = {}) {
  const person = {
    id, role: G.ROOM_TYPES[room.type].role || "resident", room, slot: 0, state: "inRoom", movingIn: false, movingOut: false,
    stress: 40, floor: room.floor, x: room.tileStart + 1, route: null, idleUntil: 1e9, target: "room",
    ...G.People.dailyTimes(room, 0), ...more,
  };
  G.People.list.push(person);
  return person;
}

test("a bench seats the four who've waited longest, once for each elevator, and nobody jumps the queue", () => {
  const { G, place } = decorTower();
  const condo = place("condo", 4, 30);
  place("bench", 1, 24); // touching the first elevator
  const [first] = G.World.transit;
  const car = G.Elevators.cars.get(first.id);
  car.floor = 4;
  const queue = [7, 2, 5, 1, 9, 3].map((since, i) => {
    const person = someone(G, i + 1, condo, { state: "waitingForElevator" });
    car.waiting.push({ person, floor: 1, dest: 3, direction: 1, since });
    return person;
  });
  const sitting = () => {
    G.Decorations.seat();
    return queue.filter((p) => G.Decorations.isSeated(p)).map((p) => p.id).join();
  };
  const order = car.waiting.map((w) => w.person.id).join();
  check(sitting() === "2,3,4,6", `the four who've waited longest are 2, 3, 4 and 6, but ${sitting()} sat`);
  check(car.waiting.map((w) => w.person.id).join() === order, "sitting down changed the queue's order");
  place("bench", 1, 16); // the other side of the same elevator
  check(sitting() === "2,3,4,6", `with two benches at one elevator ${sitting()} sat`);
  const tips = G.World.rooms.filter((r) => r.type === "bench").map((r) => G.Decorations.describe(r));
  check(tips.filter((t) => /two count once/.test(t.warning || "")).length === 1, "one of the two benches should say it isn't needed");
  check(tips.filter((t) => /4 of 4 taken/.test(t.text)).length === 1, `the benches' tooltips read ${JSON.stringify(tips)}`);

  // The second elevator (tiles 70–73) gets its own: 4 tiles off is near
  // enough, 5 isn't, and a staff lift's queue isn't served.
  const far = place("bench", 2, 79);
  check(/No elevator near enough/.test(G.Decorations.describe(far).warning || ""), "a bench 5 tiles off thinks it's near");
  check(G.Decorations.benchNote(2, 78) === "Near enough to seat an elevator line", `4 tiles off reads "${G.Decorations.benchNote(2, 78)}"`);
  build(G, G.World.placeTransit("staffLift", 90, 0, 4), "a staff lift");
  check(/^No elevator/.test(G.Decorations.benchNote(2, 92)), "a bench serves a staff lift's queue");

  // Two benches, two elevators side by side: each gets one, though the
  // nearer elevator is the same for both.
  const T = decorTower();
  build(T.G, T.G.World.placeTransit("elevator", 30, 0, 4), "an elevator 6 tiles along");
  T.place("bench", 1, 24); // touches the first, 2 from the new one
  T.place("bench", 1, 13); // 3 from the first, out of reach of the new one
  const lines = [...T.G.Decorations.layout().benches.values()].map((list) => list.map((t) => t.tileStart).join());
  check(lines.sort().join(" ") === "20 30", `two benches seat lines at ${lines}`);

  // Movers have their hands full, and a stuck elevator's queue gets nothing.
  car.waiting[1].person.movingIn = true;
  check(sitting() === "1,3,4,6", `with a mover waiting, ${sitting()} sat`);
  G.Incidents.stuckShaft = () => first;
  check(sitting() === "", `${sitting()} sat waiting for a stuck elevator`);
});

test("a seated wait adds a tenth less stress for the waiting, and nothing else changes", () => {
  const { G, place } = decorTower();
  const condo = place("condo", 4, 30);
  const stressOf = (seated) => {
    const person = someone(G, 1, condo, { stress: 0 });
    const felt = G.Stress.onTripFinished(person, 40, 0, 20, seated);
    return { felt, stress: person.stress };
  };
  const standing = stressOf(0);
  const sitting = stressOf(20);
  check(standing.felt === 60 && sitting.felt === 60, `the trip felt ${standing.felt} and ${sitting.felt} minutes`);
  check(standing.stress === 30 && sitting.stress === 26, `20 minutes' wait added ${standing.stress} standing and ${sitting.stress} sitting, expected 30 and 26`);

  // In play: the resident who queues on 2F sits, and that's saved mid-wait.
  place("bench", 1, 24);
  const car = G.Elevators.cars.get(G.World.transit[0].id);
  car.floor = 4;
  car.state = "doors";
  car.doorTimer = 100;
  const person = someone(G, 2, condo, { floor: 1, x: 22, state: "walking", legIndex: 0, legProgress: 0, tripStartedAt: G.Clock.totalMinutes, tripWaitMinutes: 0, tripStairsMinutes: 0 });
  person.route = G.Routing.plan([{ floor: 1, x: 20.5 }], [{ floor: 4, x: 31 }]);
  person.x = 20.5;
  G.People.list = [person];
  G.People.nextId = 3;
  G.run(5);
  check(person.tripSeatedMinutes > 4 && person.tripSeatedMinutes <= person.tripWaitMinutes, `sat ${person.tripSeatedMinutes} of ${person.tripWaitMinutes} minutes' wait`);
  const saved = G.SaveGame.exportText();
  const H = newGame();
  check(H.SaveGame.load(saved), "a save with someone on a bench didn't load");
  check(H.People.list[0].tripSeatedMinutes === person.tripSeatedMinutes, "the time sat wasn't kept");
  check(JSON.stringify({ ...JSON.parse(H.SaveGame.exportText()), savedAt: 0 }) === JSON.stringify({ ...JSON.parse(saved), savedAt: 0 }), "it saves differently once loaded");
});

test("a planter rests one person for each tile, adding to a lounge up to twice as fast", () => {
  const { G, place } = decorTower();
  const planter = place("planter", 1, 46); // 2 tiles, between two condos
  const left = place("condo", 1, 30);
  const right = place("condo", 1, 48);
  const apart = place("condo", 2, 30);
  const people = [left, left, left, right, apart].map((room, i) => someone(G, i + 1, room));
  const speeds = () => {
    G.Decorations.rest();
    return people.map((p) => G.Stress.restSpeed(p));
  };
  const first = speeds();
  check(first.filter((s) => s === 1.5).length === 2 && first.filter((s) => s === 1).length === 3, `rest speeds beside a 2-tile planter: ${first}`);
  check(first[4] === 1, "a condo that doesn't touch the planter got its help");
  check(speeds().join() === first.join(), "the tiles hopped about within a day");
  // Over a fortnight everyone beside it gets a turn.
  const had = new Set();
  for (let day = 0; day < 14; day++) {
    G.Clock.totalMinutes = day * 1440 + 360;
    speeds().forEach((s, i) => s > 1 && had.add(i));
  }
  check(had.size === 4, `only ${had.size} of the 4 beside it ever had a tile`);

  // Two planters beside one room: still one tile each, and no more than 1.5.
  place("planterStrip", 1, 28, 2);
  check(speeds().every((s) => s <= 1.5), "someone took two tiles");
  check(speeds().filter((s) => s === 1.5).length === 4, `two planters helped ${speeds().filter((s) => s === 1.5).length}`);

  // Each planter counts only its own tiles' people, paused or not.
  const inUse = G.World.rooms.filter((r) => G.Decorations.isPlanter(r)).map((r) => Number(/(\d) of/.exec(G.Decorations.describe(r).text)[1]));
  check(inUse.reduce((a, b) => a + b, 0) === 4, `the two planters say ${inUse} in use for 4 people`);

  // Nobody out, calm already, or hearing noise takes a tile.
  people[0].state = "offsite";
  people[1].stress = 0;
  check(!G.Decorations.canUsePlanter(people[0]) && !G.Decorations.canUsePlanter(people[1]), "someone out, or with no stress, takes a tile");
  G.Stress.noiseAt = () => 1;
  check(!G.Decorations.canUsePlanter(people[2]), "someone hearing noise takes a tile");
  delete G.Stress.noiseAt;

  // With a lounge in reach a resident rests twice as fast, and no faster.
  const T = decorTower();
  T.place("planter", 1, 46);
  const home = T.place("condo", 1, 30);
  const studio = T.place("sewing", 1, 48);
  T.G.Ratings.stars = 4;
  T.place("lounge", 2, 30);
  const resident = someone(T.G, 1, home);
  const maker = someone(T.G, 2, studio);
  T.G.Decorations.rest();
  check(T.G.Stress.restSpeed(resident) === 2, `with a lounge and a planter a resident rests ${T.G.Stress.restSpeed(resident)}x`);
  check(T.G.Stress.restSpeed(maker) === 1.5, `beside a planter a maker rests ${T.G.Stress.restSpeed(maker)}x`);
  T.place("commonRoom", 2, 44);
  T.G.Decorations.rest();
  check(T.G.Stress.restSpeed(maker) === 2 && !T.G.Decorations.hasPlanter(maker), `with a common room a maker rests ${T.G.Stress.restSpeed(maker)}x`);
  const tip = T.G.Decorations.describe(T.G.World.rooms.find((r) => r.type === "planter"));
  check(/nothing more for makers with a Common Room/.test(tip.text), `the planter's tooltip reads "${tip.text}"`);
});

// Two shops on 2F whose own visitors never come, so that whoever arrives came
// for a mural. Opens both, and counts visitors and when they set off.
function muralTower(murals) {
  const { G, place } = decorTower();
  G.ROOM_TYPES.shop.visitors.gapMinutes = 1e12;
  const shops = [place("shop", 1, 26), place("shop", 1, 40)];
  for (let i = 0; i < murals; i++) place("mural", 1, 66 + 6 * i);
  const came = [];
  const add = G.People.addShopper.bind(G.People);
  G.People.addShopper = (room, budget, parked) => {
    came.push({ day: G.Clock.day, hour: G.Clock.hour, room });
    add(room, budget, parked);
  };
  G.runTo(1, 0); // the keepers move in
  check(shops.every((s) => s.status === "occupied"), "the shops didn't open");
  came.length = 0;
  return { G, shops, came, place };
}

test("each mural brings up to 6 more visitors a day, through opening hours, if it isn't too far", () => {
  const one = muralTower(1);
  one.G.runTo(2, 0);
  check(one.came.length === 6, `one mural brought ${one.came.length} visitors in a day`);
  check(one.came.every((v) => v.hour >= 10 && v.hour < 19.5), "a visitor came out of hours");
  check(one.came[0].hour < 11.5 && one.came[5].hour > 17.5, `they came between ${one.came[0].hour.toFixed(1)} and ${one.came[5].hour.toFixed(1)}h`);
  check(new Set(one.came.map((v) => v.room)).size === 2, "they all went to one shop");
  const mural = one.G.World.rooms.find((r) => r.type === "mural");
  one.G.runTo(2, 23);
  check(/ · 6 today$/.test(one.G.Decorations.describe(mural).text), `the mural's tooltip reads "${one.G.Decorations.describe(mural).text}"`);

  const two = muralTower(2);
  two.G.runTo(2, 0);
  check(two.came.length === 12, `two murals brought ${two.came.length}, expected 12`);

  // Too far from a lobby, by the same rule as anyone's.
  const far = muralTower(1);
  far.G.Routing.plan = ((plan) => (starts, goals, more) => {
    const route = plan.call(far.G.Routing, starts, goals, more);
    return route && { ...route, cost: 1000 };
  })(far.G.Routing.plan);
  far.G.runTo(2, 0);
  check(far.came.length === 0, `${far.came.length} visitors came too far`);
  // Extra means extra: they don't take a walk-in's place.
  one.G.People.list.push(...Array.from({ length: one.G.ROOM_TYPES.shop.visitors.max }, (_, i) => ({ id: 9000 + i, role: "shopper", room: one.shops[0], forMural: true })));
  check(!one.G.Shops.isFull(one.shops[0], false), "visitors a mural brought take walk-ins' places");
  const tooltip = far.G.Decorations.describe(far.G.World.rooms.find((r) => r.type === "mural"));
  check(/^Too far/.test(tooltip.warning || ""), `a mural too far warns "${tooltip.warning}"`);

  const none = decorTower();
  const lone = none.place("mural", 2, 30);
  check(/brings nobody/.test(none.G.Decorations.describe(lone).warning || ""), "a mural with no shop doesn't say so");
});

test("a fountain calms up to 8 at a time coming into its lobby, which still works from end to end", () => {
  const { G, place } = decorTower();
  for (let tile = 40; tile < 48; tile++) G.World.demolishAt(0, tile);
  const fountain = place("fountain", 0, 40);
  const condo = place("condo", 2, 80);
  check(G.Routing.lobbyPoints().length === 2, "the lobby isn't in two pieces");
  check(G.Routing.canWalk(0, 2, 98), "the lobby can't be walked from end to end");
  // People head for the end of the tower they're nearest, through either piece.
  const right = G.Routing.plan(G.Routing.lobbyPoints(), [{ floor: 2, x: 82 }]);
  const leftSide = G.Routing.plan(G.Routing.lobbyPoints(), [{ floor: 2, x: 5 }]);
  check(right.start.x > 48 && leftSide.start.x < 40, `they came in at ${right.start.x} and ${leftSide.start.x}`);

  const arrive = (id, stress) => {
    const person = someone(G, id, condo, { state: "offsite", stress, idleUntil: 0, floor: 0 });
    G.People.startTrip(person, "room");
    return person.stress;
  };
  const after = Array.from({ length: 10 }, (_, i) => arrive(i + 1, 10));
  check(after.filter((s) => s === 9).length === 8 && after.filter((s) => s === 10).length === 2, `ten coming in at once: ${after}`);
  G.Clock.advance(5);
  check(arrive(11, 10) === 9, "a few minutes later there was no room");
  check(arrive(12, 0) === 0, "someone calm went below 0");
  check(/ · 9 today$/.test(G.Decorations.describe(fountain).text), `the fountain's tooltip reads "${G.Decorations.describe(fountain).text}"`);
  // A re-route isn't coming in again.
  const person = G.People.list[0];
  G.Clock.advance(5);
  G.People.reroute(person);
  check(person.stress === 9, `a re-route calmed them again (${person.stress})`);

  const upstairs = place("fountain", 3, 10);
  check(/Not in a lobby/.test(G.Decorations.describe(upstairs).warning || ""), "a fountain upstairs doesn't say it's idle");
});

// --- Beautifully balanced ---------------------------------------------------

// A floor from tile 0 to 99 (so its middle is 50) with these decorations on
// it: [type, tileStart, width of a strip].
function balanceTower(pieces, floor = 1) {
  const G = newGame();
  G.money(1e8);
  G.World.buildFloorRun(floor, 0, 99);
  for (const [type, tileStart, width] of pieces) build(G, G.World.placeRoom(type, floor, tileStart, width), `a ${type} at ${tileStart}`);
  return G;
}
const balanced = (pieces, floor = 1) => balanceTower(pieces, floor).Decorations.ribbonOf(floor) === "gold";
const ribbon = (pieces) => balanceTower(pieces).Decorations.ribbonOf(1);

test("a floor is balanced when its decorations mirror, give or take 2 tiles", () => {
  // A bench's middle is 2 on from its start: 20 mirrors 76.
  check(balanced([["bench", 20], ["bench", 76]]), "a mirrored pair didn't count");
  check(balanced([["bench", 20], ["bench", 78]]) && balanced([["bench", 20], ["bench", 74]]), "2 tiles off didn't count");
  check(!balanced([["bench", 20], ["bench", 79]]) && !balanced([["bench", 20], ["bench", 73]]), "3 tiles off counted");
  check(balanced([["bench", 20], ["bench", 76]], 0), "the ground floor couldn't earn it");
  check(!balanced([["bench", 20], ["bench", 76], ["mural", 60]]), "a leftover on the right was ignored");
  check(!balanced([["bench", 20], ["bench", 76], ["mural", 30]]), "a leftover on the left was ignored");
  check(!balanced([["bench", 20], ["bench", 76], ["bench", 70]]), "one partner served two");
  check(!balanced([]), "an empty floor counted");
  check(!balanced([["bench", 20]]), "one bench alone counted");
  check(!balanced([["bench", 10], ["bench", 30]]), "two on one side counted");
  check(!balanced([["planter", 20], ["planterStrip", 78, 2]]), "a Planter paired with a Planter Strip");
});

test("one near the middle is its own match, but doesn't count for a side", () => {
  const pair = [["bench", 20], ["bench", 76]];
  check(balanced([...pair, ["mural", 47]]), "a mural on the middle line spoilt it");
  check(balanced([...pair, ["bench", 50]]), "a bench 2 right of the middle wasn't its own match");
  check(!balanced([...pair, ["bench", 51]]), "a bench 3 right of the middle was its own match");
  check(!balanced([["mural", 47]]), "a centre piece alone counted");
  check(!balanced([["bench", 46], ["planter", 50]]), "two centre pieces of different kinds counted as the two sides");
  check(balanced([["planter", 48], ["planter", 50]]), "a pair close to the middle didn't count");
});

test("planter strips pair by width within 2, and touching strips are one run", () => {
  check(balanced([["planterStrip", 10, 6], ["planterStrip", 85, 4]]), "widths 2 apart didn't count");
  check(!balanced([["planterStrip", 10, 6], ["planterStrip", 86, 3]]), "widths 3 apart counted");
  check(balanced([["planterStrip", 10, 3], ["planterStrip", 13, 3], ["planterStrip", 84, 6]]), "two strips side by side weren't one run");
  check(!balanced([["planterStrip", 10, 3], ["planterStrip", 14, 3], ["planterStrip", 84, 6]]), "strips with a gap between were one run");
});

test("crowded decorations are still paired up, whatever the order", () => {
  // Middles 40 and 42 mirror to 60 and 58. The one at 40 could take either of
  // those at 60 and 62, but the one at 42 only the one at 60.
  check(balanced([["planter", 39], ["planter", 41], ["planter", 59], ["planter", 61]]), "a greedy choice failed a floor that matches");
  check(balanced([["planter", 37], ["planter", 39], ["planter", 57], ["planter", 59]]), "nor the other way round");
  check(!balanced([["planter", 39], ["planter", 41], ["planter", 61], ["planter", 63]]), "a floor that doesn't match counted");
});

test("a matching display anywhere on a floor earns an ordinary ribbon", () => {
  // A 4-tile strip, a fountain, a 4-tile strip, well left of the middle.
  const display = [["planterStrip", 5, 4], ["fountain", 9], ["planterStrip", 17, 4]];
  check(ribbon(display) === "plain", `strip, fountain, strip earned ${ribbon(display)}`);
  check(ribbon([...display, ["mural", 70]]) === "plain", "something elsewhere on the floor spoilt it");
  check(ribbon([["planterStrip", 5, 4], ["fountain", 9], ["planterStrip", 17, 5]]) === "plain", "strips 1 apart didn't count");
  check(ribbon([["planterStrip", 5, 4], ["fountain", 9], ["planterStrip", 17, 6]]) === null, "strips 2 apart counted");
  check(ribbon([["planterStrip", 5, 2], ["planterStrip", 7, 2], ["fountain", 9], ["planterStrip", 17, 4]]) === "plain", "two strips side by side weren't one run");
  check(ribbon([["planter", 5], ["bench", 7], ["mural", 11]]) === null, "a lopsided group counted");
  check(ribbon([...display, ["planter", 21]]) === null && ribbon([...display, ["planter", 3]]) === null, "an extra piece on one end didn't spoil it");
  check(ribbon([["planter", 5], ["planter", 7], ["planter", 9], ["planter", 11]]) === null, "identical planters counted");
  check(ribbon([["planter", 5], ["bench", 7], ["bench", 11], ["planter", 15]]) === "plain", "an even group didn't count");
  check(ribbon([["bench", 5], ["bench", 9]]) === null && ribbon([["planter", 5], ["bench", 7]]) === null, "two pieces counted");
  check(ribbon([["planter", 5], ["bench", 8], ["planter", 12]]) === null, "a group with gaps counted");
  // The same in the middle of the floor is both, and shows gold.
  const both = balanceTower([["planterStrip", 42, 4], ["fountain", 46], ["planterStrip", 54, 4]]);
  check(both.Decorations.layout().displays.has(1) && both.Decorations.ribbonOf(1) === "gold", "both at once didn't show gold");
});

test("the middle is the floor's as it's built now, and each ribbon is told once", () => {
  const G = balanceTower([["planter", 5], ["bench", 7]]);
  const news = () => G.Decorations.unannounced().map((n) => `${n.floor}:${n.ribbon}`).join();
  const tell = () => {
    for (const n of G.Decorations.unannounced()) G.Decorations.announced(n.floor, n.ribbon);
  };
  check(news() === "", "noticed before it earned anything");
  build(G, G.World.placeRoom("planter", 1, 11), "the display's other end");
  check(news() === "1:plain" && news() === "1:plain", "a display wasn't news until told");
  tell();
  check(news() === "", "told twice");
  for (const [type, tile] of [["planter", 87], ["bench", 89], ["planter", 93]]) build(G, G.World.placeRoom(type, 1, tile), type);
  check(news() === "1:gold", "going up to gold wasn't news");
  tell();
  G.World.buildFloorRun(1, 100, 119); // the middle moves to 60
  check(G.Decorations.ribbonOf(1) === "plain", "still gold after the floor grew to one side");
  G.World.buildFloorRun(1, -20, -1);
  check(G.Decorations.ribbonOf(1) === "gold" && news() === "", "gold again was news again");

  // Ribbons a save loads with are never noticed.
  const H = newGame();
  check(H.SaveGame.load(JSON.stringify(G.SaveGame.snapshot())), "the ribboned tower didn't load");
  check(H.Decorations.ribbonOf(1) === "gold" && H.Decorations.unannounced().length === 0, "a ribbon on load was noticed");
});

test("being balanced changes nothing about how the tower runs", () => {
  const play = (ignore) => {
    const G = balanceTower([["bench", 20], ["bench", 76], ["planter", 30], ["planter", 68]], 1);
    G.World.buildFloorRun(0, 0, 99);
    build(G, G.World.placeRoom("lobby", 0, 0, 100), "a lobby");
    build(G, G.World.placeTransit("elevator", 2, 0, 1), "an elevator");
    build(G, G.World.placeRoom("sewing", 1, 8), "a studio");
    build(G, G.World.placeRoom("condo", 1, 32), "a condo");
    if (ignore) G.Decorations.balancedFloors = G.Decorations.displayFloors = () => new Set();
    G.World.version++;
    check((G.Decorations.ribbonOf(1) === "gold") === !ignore, "the floor isn't as the test wants it");
    G.run(G.MINUTES_PER_DAY);
    return JSON.stringify({ ...G.SaveGame.snapshot(), savedAt: 0 });
  };
  check(play(false) === play(true), "a balanced floor played differently");
});

// --- The Makers' Market -----------------------------------------------------

// A 4★ tower with a lobby on tiles 0–39, an elevator through it at 20–23 and
// `studios` let studios upstairs (nobody in them, which keeps it quick), all
// jewellery but, unless `crafts` is 1, one of each other craft. `shops` go on
// 2F by the elevator, with a real keeper each.
function marketTower({ studios = 40, crafts = 4, shops = 0, seed = 1 } = {}) {
  const G = newGame(seed);
  G.money(1e7);
  G.Ratings.stars = 4;
  for (let f = 0; f <= 12; f++) G.World.buildFloorRun(f, 0, 119);
  build(G, G.World.placeRoom("lobby", 0, 0, 40), "a lobby");
  build(G, G.World.placeTransit("elevator", 20, 0, 12), "an elevator");
  for (let i = 0; i < shops; i++) build(G, G.World.placeRoom("shop", 1, 24 + i * 10), "a shop");
  const kinds = ["sewing", "pottery", "woodwork"].slice(0, crafts - 1);
  let floor = 2;
  let tile = 24;
  for (let i = 0; i < studios; i++) {
    const type = kinds[i] || "jewellery";
    if (tile + G.ROOM_TYPES[type].width > 120) {
      floor++;
      tile = 24;
    }
    build(G, G.World.placeRoom(type, floor, tile), type);
    tile += G.ROOM_TYPES[type].width;
    G.World.setRoomStatus(G.World.rooms.at(-1), "occupied");
  }
  G.notices = [];
  G.ctx.UI.announce = (text) => /Makers' Market/.test(text) && G.notices.push(text); // only the market's news
  // Hold one in the stretch this tile is in.
  G.book = (at = 5, every = false) => G.Market.book(G.Market.stretchAt(at), every);
  G.visitors = () => G.People.list.filter((p) => p.atMarket);
  return G;
}
const sameSave = (text) => JSON.stringify({ ...JSON.parse(text), savedAt: 0 });

test("a Makers' Market needs 4★ and 24 tiles of lobby, counted across pieces that adjoin", () => {
  const G = marketTower();
  const panel = (at) => G.Market.panel(G.World.roomAt(0, at));
  G.Ratings.stars = 3;
  const locked = G.book();
  check(!locked.ok && locked.reason === "Makers' Markets unlock at 4★: grow the tower to 600 people, 15 floors high.", `at 3★ it says "${locked.reason}"`);
  check(panel(5).choices.length === 0 && panel(5).text === locked.reason, "the panel at 3★ offers a market");
  G.Ratings.stars = 4;
  check(panel(5).choices.length === 2 && G.book().ok, "a 40-tile lobby can't hold one");
  G.Market.cancel();

  // Pieces of 10, 10 and 4, with the elevator's bare shaft and then a planter
  // between them, and a 24-tile one beyond a gap.
  for (let tile = 0; tile < 40; tile++) while (G.World.roomAt(0, tile)) G.World.demolishAt(0, tile);
  build(G, G.World.placeTransit("elevator", 20, 0, 12), "the elevator again");
  build(G, G.World.placeRoom("lobby", 0, 10, 10), "a piece");
  build(G, G.World.placeRoom("lobby", 0, 24, 9), "a piece past the elevator");
  build(G, G.World.placeRoom("planter", 0, 33), "a planter");
  build(G, G.World.placeRoom("lobby", 0, 35, 4), "a piece past the planter");
  build(G, G.World.placeRoom("lobby", 0, 50, 24), "another lobby");
  const stretch = G.Market.stretchAt(36);
  check(stretch.from === 10 && stretch.to === 39 && stretch.lobbyTiles === 23, `the stretch is ${JSON.stringify(stretch)}`);
  const narrow = G.book(12);
  check(!narrow.ok && /needs 24 tiles of lobby in one stretch, and this one has 23: draw 1 more next to it/.test(narrow.reason), `a narrow one says "${narrow.reason}"`);
  check(panel(12).choices.length === 0 && /this one has 23/.test(panel(12).text), "the panel offers a market in a narrow lobby");
  build(G, G.World.placeRoom("lobby", 0, 39, 1), "one more tile");
  check(G.book(12).ok, "24 tiles in three pieces can't hold one");
  // One booking for the tower: booking elsewhere moves it.
  const other = panel(55);
  check(/Booked for another stretch/.test(other.text) && !other.choices.some((c) => c.active), `the other lobby says "${other.text}"`);
  other.choices.find((c) => c.key === "every").pick();
  check(G.Market.booking.from === 50 && G.Market.booking.every, "booking the other lobby didn't move it");
  panel(55).choices.find((c) => c.key === "cancel").pick();
  check(G.Market.booking === null, "it couldn't be cancelled");
  // Stalls keep off the shafts and planters, whatever the width.
  for (let tile = 50; tile < 74; tile++) {
    const [from, to] = [tile, 74];
    const stalls = G.Market.stallsAlong({ from, to });
    check(stalls.every((s, i) => s >= from && s + 3 <= to && (!i || s >= stalls[i - 1] + 4)) && stalls.length === Math.floor((to - from + 1) / 4), `${to - from} tiles of lobby have stalls at ${stalls.join()}`);
  }
  const clear = G.Market.stallsAlong({ from: 10, to: 40 });
  check(clear.length === 2 + 2 + 1 && clear.every((s) => s + 3 <= 20 || (s >= 24 && s + 3 <= 33) || s >= 35), `stalls at ${clear.join()} are in the way`);
  // The banner hangs in the widest gap between them, where nothing hides it.
  const banner = G.Market.widestOpen({ from: 10, to: 40 });
  check(banner.from === 10 && banner.to === 20, `the banner's gap is ${JSON.stringify(banner)}`);
});

test("the crowd is one for each rented studio, up to 200, and half as many again with all four crafts", () => {
  const crowd = (options) => marketTower(options).Market.expected();
  check(crowd({ studios: 40 }).crowd === 60, "40 studios of all four crafts don't bring 60");
  check(crowd({ studios: 40, crafts: 3 }).crowd === 40, "three crafts bring more than one each");
  const G = marketTower({ studios: 10 });
  check(/brings one more visitor a day, up to 200 \(you have 10\)\.$/.test(G.Market.advice()), `its advice is "${G.Market.advice()}"`);
  G.World.setRoomStatus(room(G, "pottery"), "vacant");
  check(G.Market.expected().crowd === 9, "a studio that isn't rented counted");
  check(/all four crafts bring half as many again \(you need pottery\)/.test(G.Market.advice()), `with no pottery its advice is "${G.Market.advice()}"`);
  const text = G.Market.panel(room(G, "lobby")).text;
  check(/about 9 visitors a day, spending \$1,080 over the weekend\. It costs \$20,000, so it would lose about \$18,920\./.test(text), `the panel says "${text}"`);
  // 200 and 205 studios, as the count sees them.
  for (const n of [200, 205]) {
    while (G.World.rooms.filter((r) => r.type !== "lobby").length < n) G.World.rooms.push({ ...room(G, "jewellery"), id: G.World.nextId++, floor: 11 });
    G.World.setRoomStatus(room(G, "pottery"), "occupied");
    check(G.Market.expected().crowd === 300, `${n} studios bring ${G.Market.expected().crowd}, not 300`);
  }
  check(/would make about \$16,000/.test(G.Market.panel(room(G, "lobby")).text) && G.Market.advice() === "This is the biggest crowd there is.", "the biggest market isn't described right");
});

test("a market runs Saturday and Sunday, 10am–4pm: paid as it opens, everyone spends $60 and goes, by the lobby", () => {
  const G = marketTower({ studios: 40 }); // no shops, so everyone goes home
  G.runTo(2, 12);
  check(G.book().ok && G.Market.booking.day === 5, "a market booked on Wednesday isn't for this Saturday");
  G.runTo(5, 9.9);
  check(G.Market.running === null && !G.Market.isOpen() && G.visitors().length === 0, "the market opened early");
  const before = G.World.money;
  G.runTo(5, 10.1);
  check(before - G.World.money === 20000 && G.Market.isOpen(), `it cost ${before - G.World.money} as it opened`);
  check(G.Market.booking === null, "a market for one weekend is still booked after it opens");
  let most = 0;
  let strays = 0;
  for (let i = 0; i < 6 * 12; i++) {
    G.run(5);
    const here = G.visitors();
    most = Math.max(most, here.length);
    strays += here.filter((p) => p.floor !== 0 || p.stress > 0 || !["offsite", "walking", "inRoom"].includes(p.state) || p.x < 0 || p.x > 40).length;
    strays += [...G.Elevators.cars.values()].reduce((n, car) => n + car.waiting.length + car.riders.length, 0);
  }
  check(strays === 0, "someone at the market left the lobby or used the elevator");
  check(most > 5, `there were never more than ${most} at the stalls`);
  check(G.Clock.hour > 16 && !G.Market.isOpen() && G.Market.running.visitors === 60, `${G.Market.running.visitors} came on Saturday, not 60`);
  check(G.Market.till === 3600, `Saturday's till holds ${G.Market.till}`);
  const held = G.World.money;
  G.runTo(6, 0.1);
  check(G.Market.till === 0 && G.World.money === held + 3600 - 1000, "Saturday's takings weren't banked at midnight"); // less the elevator's upkeep
  check(G.visitors().length === 0, "someone stayed the night");
  G.runTo(6, 9.9);
  check(!G.Market.isOpen(), "it opened early on Sunday");
  G.runTo(6, 16.1);
  check(G.Market.running === null && G.Market.last.visitors === 120 && G.Market.last.takings === 7200, `the weekend came to ${JSON.stringify(G.Market.last)}`);
  const news = G.notices;
  check(news.length === 1 && /^The Makers' Market is over\. 120 visitors spent \$7,200 at the stalls\. It cost \$20,000, so it lost \$12,800\. For a bigger crowd/.test(news[0]), `the notices were ${JSON.stringify(news)}`);
  G.runTo(7, 1);
  check(G.Market.till === 0 && G.visitors().length === 0, "something was left over after the weekend");
  const labels = G.Economy.popups.filter((p) => /at the stalls/.test(p.text));
  check(labels.length >= 10 && labels.length <= 14, `there were ${labels.length} labels over the stalls for 120 visitors`);
  check(labels.reduce((sum, p) => sum + Number(p.text.match(/\$([\d,]+)/)[1].replace(",", "")), 0) === 7200, "the labels don't add up to the takings");
  G.runTo(12, 12);
  check(G.Market.running === null && G.notices.length === 1, "it was held again the next weekend");
});

test("about 1 in 5 of a market's visitors go on to a shop upstairs, by the same rules as any visitor", () => {
  let went = 0;
  let crowd = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const G = marketTower({ studios: 80, shops: 6, seed });
    const up = new Set();
    G.runTo(4, 12);
    check(G.World.rooms.filter((r) => r.type === "shop" && r.status === "occupied").length === 6, "the shops have no keepers");
    G.book();
    G.runTo(5, 10);
    while (G.Clock.day < 7) {
      G.run(5);
      for (const p of G.People.list.filter((q) => q.fromMarket)) {
        up.add(p.id);
        if (p.atMarket || p.room.type !== "shop" || p.room.floor < 1) check(false, "someone went on to something that isn't a shop upstairs");
      }
    }
    went += up.size;
    crowd += G.Market.last.visitors;
    check(G.Market.last.takings === G.Market.last.visitors * 60, "going upstairs changed what they spent at the stalls");
    check(G.People.list.every((p) => p.role !== "shopper"), "someone never went home");
  }
  check(went / crowd > 0.15 && went / crowd < 0.25, `${went} of ${crowd} went upstairs`);

  // With nowhere that will do, nobody goes up.
  const none = (change, what) => {
    const G = marketTower({ studios: 80, shops: 2 });
    G.runTo(4, 12);
    G.book();
    change(G);
    let up = 0;
    G.runTo(5, 10);
    while (G.Clock.day < 6) {
      G.run(5);
      up += G.People.list.filter((p) => p.fromMarket).length;
    }
    check(up === 0 && G.Market.running.visitors === 120, `${what}: ${up} sightings upstairs, ${G.Market.running.visitors} at the stalls`);
  };
  none((G) => (G.Shops.isOpen = () => false), "with the shops shut");
  none((G) => (G.Shops.isFull = () => true), "with the shops full");
  none((G) => G.World.demolishAt(0, 20), "with no elevator");
  none((G) => {
    const plan = G.Routing.plan.bind(G.Routing);
    G.Routing.plan = (...args) => {
      const route = plan(...args);
      return route && { ...route, cost: route.cost + 100 };
    };
  }, "with everywhere too far");
});

test("a market that can't be paid for is called off, without going into debt", () => {
  const G = marketTower();
  G.runTo(4, 12);
  G.book(5, true);
  G.money(15000);
  check(/You have \$15,000: if you can't pay by then, there's no market/.test(G.Market.panel(room(G, "lobby")).text), "the panel doesn't warn that there isn't enough money");
  G.runTo(5, 12);
  check(G.World.money === 14000 && G.Market.running === null && G.visitors().length === 0, "it was held, or charged for, without the money");
  check(G.notices.length === 1 && /^There's no Makers' Market this weekend: it costs \$20,000 as it opens, and you have \$14,000\. It's still booked for next weekend\.$/.test(G.notices[0]), `the notice was "${G.notices[0]}"`);
  G.money(1e6);
  G.runTo(12, 12);
  check(G.Market.isOpen() && G.Market.running.saturday === 12, "the next weekend's wasn't held once there was money");
  // Booked for one weekend only, it isn't put off to another.
  const H = marketTower();
  H.book();
  H.money(1000);
  H.runTo(5, 12);
  check(H.Market.booking === null && /Click the lobby to book another/.test(H.notices.at(-1)), "a market for one weekend was put off");
});

test("a market booked once the weekend is under way is for the next one, and cancelling is free until it opens", () => {
  const G = marketTower();
  G.runTo(5, 9.5);
  check(/Hold a market this weekend/.test(G.Market.panel(room(G, "lobby")).choices[0].text), "at 9:30 on Saturday it isn't for this weekend");
  G.book();
  const before = G.World.money;
  G.Market.cancel();
  G.runTo(5, 11);
  check(G.World.money === before && !G.Market.running, "a cancelled market was held or charged for");
  check(/Hold a market next weekend/.test(G.Market.panel(room(G, "lobby")).choices[0].text), "at 11 on Saturday it isn't for next weekend");
  G.book();
  check(G.Market.booking.day === 12, `it was booked for day ${G.Market.booking.day}`);
  G.runTo(6, 12);
  check(!G.Market.running, "it opened on the Sunday");
  // While one is on, cancelling only stops the ones after it.
  G.book(5, true);
  G.runTo(12, 12);
  check(G.Market.isOpen() && G.Market.booking.day === 19, "every weekend isn't booked for the next");
  check(/is on now/.test(G.Market.panel(room(G, "lobby")).text), "the panel doesn't say it's on");
  G.Market.cancel();
  G.runTo(13, 17);
  check(G.Market.last.visitors === 120 && !G.Market.running, "cancelling the next one spoilt this one");
  G.runTo(19, 12);
  check(!G.Market.running, "it was held after being cancelled");
});

test("a lobby made too narrow before the market calls it off for free, with a warning while there's time", () => {
  const G = marketTower();
  G.runTo(3, 12);
  G.book(5, true);
  for (let tile = 23; tile < 40; tile++) G.World.demolishAt(0, tile); // the elevator, at 23, goes first
  check(G.Market.stretchFor(G.Market.booking).lobbyTiles === 24, "the lobby isn't 24 tiles now");
  G.run(1);
  check(G.notices.length === 0, "24 tiles is enough, but it warned");
  G.World.demolishAt(0, 23);
  G.run(1);
  G.World.demolishAt(0, 22);
  G.run(1);
  check(G.notices.length === 1 && /booked for Saturday needs 24 tiles of lobby in one stretch, and there are 23 now\. Draw it wider by 10am/.test(G.notices[0]), `it warned ${JSON.stringify(G.notices)}`);
  // Put right in time, it's held, along the lobby as it is now.
  build(G, G.World.placeRoom("lobby", 0, 22, 30), "more lobby");
  G.runTo(5, 11);
  check(G.Market.isOpen() && G.Market.running.to === 52, "it wasn't held once the lobby was wide enough again");
  // Too narrow at 10am on Saturday, the booking goes, and costs nothing.
  const H = marketTower();
  H.book(5, true);
  for (let tile = 10; tile < 40; tile++) while (H.World.roomAt(0, tile)) H.World.demolishAt(0, tile);
  H.runTo(5, 9.9);
  const before = H.World.money;
  H.runTo(5, 11);
  check(H.World.money === before && !H.Market.running && !H.Market.booking, "it was held, charged for or kept in 10 tiles of lobby");
  check(H.notices.length === 2 && /is called off: its lobby has 10 tiles in one stretch now, and it needs 24\. You haven't paid anything\./.test(H.notices[1]), `the notices were ${JSON.stringify(H.notices)}`);
});

test("a lobby cut, joined or demolished during a market keeps it going on what's left, and nobody is left behind", () => {
  const G = marketTower({ studios: 80 });
  G.book();
  G.runTo(5, 12);
  check(G.visitors().length > 5, "nobody's at the stalls to test with");
  G.World.demolishAt(0, 20); // the elevator
  G.World.demolishAt(0, 30); // cuts the lobby in two...
  G.run(1);
  check(G.visitors().every((p) => G.World.rooms.includes(p.room)), "someone belongs to lobby that's gone");
  build(G, G.World.placeRoom("lobby", 0, 30, 1), "the tile back"); // ...and joins it up, which folds a piece in
  const there = G.visitors().length;
  G.run(1);
  check(G.visitors().length >= there - 2 && G.visitors().every((p) => G.World.rooms.includes(p.room)), `joining the lobby lost ${there - G.visitors().length} people`);
  for (let tile = 12; tile < 40; tile++) G.World.demolishAt(0, tile);
  G.run(45);
  check(G.Market.isOpen() && G.visitors().length > 0 && G.visitors().every((p) => p.x < 12), "the market didn't carry on along 12 tiles");
  G.World.demolishAt(0, 5);
  for (let i = 0; i < 2; i++) G.World.demolishAt(0, 5); // and the floor under it, between two bits of lobby
  G.run(45);
  check(G.visitors().length > 0, "a gap in the floor emptied the market");
  const money = G.World.money;
  for (let tile = 0; tile < 12; tile++) while (G.World.roomAt(0, tile)) G.World.demolishAt(0, tile);
  G.run(1);
  check(!G.Market.running && G.World.money === money, "with no lobby at all it carried on, or was refunded");
  check(/^The Makers' Market closed early: there's no lobby left where its stalls were\./.test(G.notices.at(-1)), `it ended with "${G.notices.at(-1)}"`);
  check(G.visitors().length === 0, "people were left in a lobby that's gone");
  const till = G.Market.till;
  G.runTo(6, 1);
  check(till > 0 && G.Market.till === 0 && G.World.money === money + till, "what it had taken wasn't banked");
  // With the next one booked, the one notice says that too.
  const H = marketTower();
  H.book(5, true);
  H.runTo(5, 12);
  for (let tile = 0; tile < 40; tile++) while (H.World.roomAt(0, tile)) H.World.demolishAt(0, tile);
  H.run(1);
  check(H.notices.length === 1 && /closed early.* Next Saturday's is still booked: draw 24 tiles of lobby there/.test(H.notices[0]), `with the next one booked it said ${JSON.stringify(H.notices)}`);
});

test("a market every weekend makes one announcement, not one a week", () => {
  const G = marketTower({ studios: 40 });
  G.book(5, true);
  G.runTo(21, 1);
  check(G.notices.length === 1 && G.Market.last.visitors === 120, `three weekends made ${G.notices.length} announcements`);
  check(G.Economy.popups.filter((p) => p.text === "Market over: 120 visitors, lost $12,800").length === 2, "the other two had no label");
  check(G.Market.booking.day === 26, "it isn't booked for the fourth");
  // It says so when it starts to pay.
  G.Market.last.takings = 30000;
  G.runTo(28, 1);
  check(G.notices.length === 2, "going from a profit to a loss wasn't announced");
});

test("people still come and go through the lobby, past the stalls", () => {
  const trips = (market) => {
    const G = marketTower({ studios: 40, shops: 3 });
    build(G, G.World.placeRoom("condo", 1, 90), "a condo");
    G.runTo(4, 12);
    if (market) G.book();
    const doors = JSON.stringify(G.Routing.lobbyPoints());
    let seen = 0;
    G.runTo(5, 10);
    while (G.Clock.hour < 16) {
      G.run(5);
      seen += G.People.list.filter((p) => p.role === "shopper" && !p.atMarket && !p.fromMarket).length;
      check(JSON.stringify(G.Routing.lobbyPoints()) === doors, "the market changed the ways in");
    }
    return seen;
  };
  const [without, during] = [trips(false), trips(true)];
  check(without > 0 && during > without * 0.6, `${during} sightings of other visitors with a market, ${without} without`);
});

test("a booking, and a market under way with its crowd, save and reload to play on the same", () => {
  const G = marketTower({ studios: 80, shops: 3 });
  const plain = JSON.parse(G.SaveGame.exportText());
  check(!("market" in plain), "a tower with no market saves one");
  const reload = (what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    check(H.SaveGame.load(text), `a save ${what} didn't load`);
    check(sameSave(H.SaveGame.exportText()) === sameSave(text), `a save ${what} saves differently once loaded`);
    G.reseed(42);
    H.reseed(42);
    G.run(150);
    H.run(150);
    check(sameSave(H.SaveGame.exportText()) === sameSave(G.SaveGame.exportText()), `a game saved ${what} drifted`);
    return text;
  };
  G.runTo(4, 12);
  G.book(5, true);
  reload("with a market booked");
  G.runTo(5, 9);
  reload("an hour before it opens");
  G.runTo(5, 12.5);
  check(G.visitors().length > 5, "nobody's at the stalls to save");
  const good = JSON.parse(reload("in the middle of a market"));
  check(good.version === plain.version, "the save's version changed");
  G.runTo(5, 20);
  reload("on the Saturday night");
  G.runTo(6, 18);
  reload("with Sunday's takings still to bank");
  const damaged = {
    "a market in no stretch": (d) => (d.market.running.to = d.market.running.from),
    "a market on a Tuesday": (d) => (d.market.running.saturday = 1),
    "a crowd of a word": (d) => (d.market.running.crowd = "lots"),
    "an unknown craft": (d) => (d.market.running.crafts = ["toString"]),
    "a booking in the past": (d) => (d.market.booking.day = 5 - 7),
    "takings that aren't a number": (d) => (d.market.till = null),
    "a market visitor with no way out": (d) => delete d.people.list.find((p) => p.atMarket).doorX,
    "a shopper in a lobby for no reason": (d) => delete d.people.list.find((p) => p.atMarket).atMarket,
  };
  for (const [what, damage] of Object.entries(damaged)) {
    const d = structuredClone(good);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("the day-61 and day-85 towers, given 4★, hold a market and play on", () => {
  for (const name of ["day-61", "day-85"]) {
    const text = fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8");
    const G = newGame();
    check(G.SaveGame.load(text) && sameSave(G.SaveGame.exportText()) === sameSave(text), `the ${name} save doesn't save back the same`);
    check(!G.Market.booking && !G.Market.running, `the ${name} tower starts with a market`);
    G.Ratings.stars = 4;
    G.money(1e7);
    if (name === "day-85") {
      // Its lobbies are 20 tiles each, so one is drawn out over the stairs beside it.
      check(G.Market.stretchAt(-90).lobbyTiles === 20 && !G.Market.book(G.Market.stretchAt(-90), false).ok, "a 20-tile lobby can hold one");
      build(G, G.World.placeRoom("lobby", 0, -100, 4), "4 more tiles of lobby");
    }
    const at = name === "day-61" ? 0 : -90;
    check(G.Market.book(G.Market.stretchAt(at), false).ok, `the ${name} tower can't hold a market`);
    const saturday = G.Market.booking.day;
    G.runTo(saturday, 10.5);
    const { crowd } = G.Market.running;
    check(crowd > 100 && crowd <= 300, `the ${name} tower's crowd is ${crowd}`);
    G.runTo(saturday, 16.25);
    check(G.Market.running.visitors === crowd, `${G.Market.running.visitors} of ${crowd} came in the ${name} tower`);
    G.runTo(saturday + 1, 0.5);
    check(!G.People.list.some((p) => p.atMarket), `someone spent the night in the ${name} tower's lobby`);
    check(G.People.population() > 250, `the ${name} tower dropped to ${G.People.population()} people`);
  }
});

// --- The Arcade (docs/arcade-plan.md) ------------------------------------------

// Thirteen floors, 120 tiles wide, at 4★: a lobby at the left, one elevator and
// stairs up to 2F. Each test puts its own people in. The arcade (`at`, or none)
// is on 2F, right beside the elevator, and the stairs come up inside it. `hour` is on a Tuesday unless `day` says otherwise.
function arcadeTower({ seed = 1, arcade = true, at = [1, 4], day = 1, hour = 12 } = {}) {
  const G = newGame(seed);
  G.money(1e7);
  G.Ratings.stars = 4;
  for (let f = -1; f <= 12; f++) G.World.buildFloorRun(f, 0, 119);
  build(G, G.World.placeRoom("lobby", 0, 0, 50), "a lobby");
  build(G, G.World.placeTransit("elevator", 20, -1, 12), "an elevator");
  build(G, G.World.placeTransit("stairs", 10, 0, 1), "stairs");
  G.Clock.totalMinutes = (day * 24 + hour) * 60;
  G.Economy.lastTallyDay = day;
  // A room with its people at home (or at work), settled, and as stressed as `stress`.
  G.settle = (type, floor, tile, stress = 50) => {
    build(G, G.World.placeRoom(type, floor, tile), `a ${type} on ${floor + 1}F`);
    const home = G.World.roomAt(floor, tile);
    G.World.setRoomStatus(home, "occupied");
    home.rentOwed = 0;
    home.occupiedAt = 0;
    const before = G.People.list.length;
    if (G.ROOM_TYPES[type].role === "guest") {
      Object.assign(home, { party: "buyer", nights: 3, checkInDay: day, checkoutAt: (day + 3) * 1440 + 600 });
      G.People.addGuest(home, 0, G.Clock.totalMinutes, {});
    } else G.People.moveIn(home);
    const people = G.People.list.slice(before);
    for (const p of people) Object.assign(p, { state: "inRoom", movingIn: false, arrived: true, stress, idleUntil: 0, floor, x: G.People.homeX(p) });
    return people;
  };
  // Everybody who can decides to go: some time in the evening, or (`atOnce`) as
  // soon as they can.
  G.keen = (atOnce = false) => {
    const random = G.ctx.Math.random;
    for (const plan of ["planAfterWork", "planEvening"]) {
      const original = G.Arcades[plan].bind(G.Arcades);
      G.Arcades[plan] = (...args) => {
        let asked = 0;
        G.ctx.Math.random = () => (asked++ === 0 || (asked === 2 && atOnce) ? 0 : random());
        original(...args);
        G.ctx.Math.random = random;
      };
    }
  };
  // Nobody from outside comes.
  G.noVisitors = () => (G.Arcades.isFullForVisitors = () => true);
  if (arcade) {
    build(G, G.World.placeRoom("arcade", ...at), "an arcade");
    G.arcade = room(G, "arcade");
  }
  G.played = () => G.Arcades.playedToday(G.arcade);
  return G;
}
const arcadeFields = (p) => ["arcadeRoom", "arcadeX", "arcadeDoneAt"].filter((key) => key in p);

test("the Arcade: 4★, $400,000, 16 tiles, and only in a basement or on the two floors above a lobby", () => {
  const G = arcadeTower({ arcade: false });
  const reason = (floor, tile = 52) => G.World.canPlaceRoom("arcade", floor, tile).reason;
  G.Ratings.stars = 3;
  check(reason(1) === "Arcades unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★: "${reason(1)}"`);
  G.Ratings.stars = 4;
  const where = "Arcades go in a basement or on the first 2 floors above a lobby: here, that's 2F and 3F";
  for (const floor of [0, 3, 12]) check(reason(floor) === where, `on ${floor + 1}F: "${reason(floor)}"`);
  for (const floor of [-1, 1, 2]) check(G.World.canPlaceRoom("arcade", floor, 100).ok, `refused on floor ${floor}, away from the lobby: "${reason(floor, 100)}"`);

  // A sky lobby opens up the two floors above it, and only those.
  G.ROOM_TYPES.skyLobby.everyFloors = 8;
  build(G, G.World.placeRoom("skyLobby", 7, 60, 20), "a sky lobby on 8F");
  check(reason(7).endsWith("that's 2F, 3F, 9F and 10F"), `on the sky lobby's own floor: "${reason(7)}"`);
  check(G.World.canPlaceRoom("arcade", 8, 100).ok && G.World.canPlaceRoom("arcade", 9, 0).ok, "refused above a sky lobby");
  check(!G.World.canPlaceRoom("arcade", 10, 100).ok && !G.World.canPlaceRoom("arcade", 6, 100).ok, "allowed 3 floors above a sky lobby, or below it");

  const money = G.World.money;
  build(G, G.World.placeRoom("arcade", 8, 100), "an arcade on 9F");
  check(money - G.World.money === 400000, `it cost ${money - G.World.money}`);
  check(G.World.roomAt(8, 115)?.type === "arcade" && !G.World.roomAt(8, 116), "it isn't 16 tiles wide");
  check(!G.World.canPlaceTransit("elevator", 104, 7, 10).ok, "an elevator can go through it");

  // The lobby that allowed it goes: it stays, and only building is refused.
  for (let tile = 60; tile < 80; tile++) G.World.demolishAt(7, tile);
  check(room(G, "arcade") && G.Arcades.isOpen() && !G.World.canPlaceRoom("arcade", 8, 60).ok, "an arcade went, or shut, with its sky lobby");

  const H = newGame();
  H.money(1e9);
  H.Ratings.stars = 4;
  for (let f = -1; f <= 2; f++) H.World.buildFloorRun(f, 0, 40);
  const none = H.World.canPlaceRoom("arcade", 1, 0).reason;
  check(none === "Arcades go in a basement or on the first 2 floors above a lobby: build a Lobby first", `with no lobby: "${none}"`);
  check(H.World.canPlaceRoom("arcade", -1, 0).ok, "refused in a basement with no lobby");
});

test("an arcade costs $8,000 at midnight, less what its visitors paid, and isn't a shop", () => {
  const G = arcadeTower();
  const midnight = () => {
    const money = G.World.money;
    G.Economy.tally();
    return G.World.money - money;
  };
  const lifts = -1000;
  check(midnight() === lifts - 8000, `an empty arcade's midnight came to ${midnight()}`);
  G.arcade.till = 1234;
  check(G.Arcades.takingsToday() === 1234 && G.Shops.takingsToday() === 0, "its takings aren't kept apart from the shops'");
  check(midnight() === lifts - 8000 + 1234 && G.arcade.till === 0 && G.arcade.takenYesterday === 1234, "its takings weren't banked");
  check(G.Economy.lastSales === 0, "its takings were counted as the shops'");
  check(midnight() === lifts - 8000, "its takings were banked twice");
  // The weekly review, the market, murals and break-ins leave it alone.
  G.Economy.lastTallyDay = 7;
  G.Economy.tally();
  check(room(G, "arcade") === G.arcade && G.arcade.status === null && G.arcade.weekDays === undefined, "it was reviewed like a shop");
  build(G, G.World.placeRoom("mural", 1, 50), "a mural beside it");
  G.runTo(8, 20);
  check(!G.People.list.some((p) => p.forMural || p.fromMarket), "a mural sent someone to an arcade");
  check(!G.Security.isValuable(G.arcade) && !G.Incidents.kindFor(G.arcade), "break-ins or incidents can happen in it");
});

test("about 1 maker in 3 stops in at an arcade on a weekday evening, then goes home 20 less stressed", () => {
  const G = arcadeTower({ hour: 16 });
  G.noVisitors();
  const makers = [];
  for (let f = 3; f <= 12; f++) for (const tile of [24, 32, 40, 48]) makers.push(...G.settle("sewing", f, tile));
  const went = new Set();
  const stress = new Map();
  let elsewhere = 0;
  for (let i = 0; i < 7.9 * 60; i++) {
    G.run(1);
    for (const p of makers) {
      if (p.state === "playing" && !went.has(p)) {
        went.add(p);
        stress.set(p, p.stress);
        const minutes = p.arcadeDoneAt - G.Clock.totalMinutes;
        if (!(minutes > 28 && minutes <= 60)) elsewhere++;
      }
    }
  }
  check(went.size >= 15 && went.size <= 38, `${went.size} of 80 makers stopped in, expected about 27`);
  check(elsewhere === 0, `${elsewhere} didn't play for 30–60 minutes`);
  check(G.played().maker === went.size, `it counted ${G.played().maker} makers, not ${went.size}`);
  check(makers.every((p) => p.state === "offsite" && !arcadeFields(p).length), "a maker didn't get home");

  // To the number: one maker, seen from just before they finish to just after.
  const H = arcadeTower({ hour: 16 });
  H.noVisitors();
  H.keen();
  const [one, two] = H.settle("sewing", 5, 24);
  two.stress = 5;
  until(H, 300, () => one.state === "playing");
  let before = one.stress;
  while (one.state === "playing") {
    before = one.stress;
    H.run(0.25);
  }
  check(Math.abs(before - one.stress - 20) < 0.1, `a visit took ${before - one.stress} off`);
  until(H, 300, () => one.state === "offsite" && two.state === "offsite");
  check(two.stress === 0, `someone at 5 went to ${two.stress}`);

  // Nobody at a weekend, nor with their day not over.
  const W = arcadeTower({ day: 5, hour: 15 });
  W.keen();
  const weekend = W.settle("sewing", 5, 24);
  W.run(8 * 60);
  check(!weekend.some((p) => p.arcadeDay !== undefined) && W.played().maker === 0, "a maker went on a Saturday");
});

test("a maker only stops in if it's a short detour on the way out, counted from the trip they'd make anyway", () => {
  for (const [at, yes, what] of [[[1, 4], true, "beside the elevator and the stairs"], [[1, 60], false, "40 tiles along"], [[-1, 4], true, "in the basement beside the elevator, a floor past the lobby"]]) {
    const G = arcadeTower({ at, hour: 16 });
    G.noVisitors();
    G.keen();
    const makers = G.settle("sewing", 9, 24);
    check((G.Arcades.whoCould(G.arcade).maker === 2) === yes, `the tooltip says ${G.Arcades.whoCould(G.arcade).maker} of 2 makers pass one ${what}`);
    const from = { floor: 9, x: G.People.homeX(makers[0]) };
    const lobbies = G.Routing.lobbyPoints();
    const usual = G.Routing.plan([from], lobbies).cost;
    const there = G.Routing.plan([from], [G.Shops.middle(G.arcade)]).cost + G.Routing.plan([G.Shops.middle(G.arcade)], lobbies).cost;
    check((there - usual <= G.ARCADE_DETOUR_COST) === yes, `the detour to one ${what} is ${there - usual}`);
    G.run(6 * 60);
    check((G.played().maker === 2) === yes, `${G.played().maker} of 2 makers stopped at one ${what}`);
  }
});

test("about 1 resident or guest in 3 goes to an arcade of an evening, if it's near enough, and goes home again", () => {
  const G = arcadeTower({ hour: 17 });
  G.noVisitors();
  const people = [];
  for (let f = 3; f <= 9; f++) for (const tile of [24, 40, 56]) people.push(...G.settle("condo", f, tile));
  for (let f = 3; f <= 9; f++) for (const tile of [72, 78, 84]) people.push(...G.settle("single", f, tile, 0)); // (calm, or the trip would send them home early)
  for (const p of people) if (p.role === "resident") p.returnAt = 17 * 60; // all home
  const went = new Map();
  let wrong = 0;
  for (let i = 0; i < 6 * 60; i++) {
    const at = people.map((p) => p.state);
    G.run(1);
    people.forEach((p, j) => {
      if (at[j] !== "inRoom" || p.target !== "arcade" || !p.route || went.has(p)) return;
      went.set(p, G.Clock.hour);
      if (G.Clock.hour < 18.5 || G.Clock.hour > 20.55) wrong++;
    });
  }
  const residents = [...went.keys()].filter((p) => p.role === "resident").length;
  const guests = went.size - residents;
  check(residents >= 12 && residents <= 30, `${residents} of 63 residents went, expected about 21`);
  check(guests >= 2 && guests <= 13, `${guests} of 21 guests went, expected about 7`);
  check(wrong === 0, `${wrong} set off outside 6:30–8:30pm`);
  check(G.played().resident === residents && G.played().guest === guests, `it counted ${JSON.stringify(G.played())}`);
  const out = people.filter((p) => G.People.list.includes(p) && (p.state !== "inRoom" || arcadeFields(p).length));
  check(!out.length, `${out.length} didn't go home: ${out.map((p) => `${p.role} ${p.state} ${p.target} ${Math.round(p.stress)}`)}`);

  // Too far: the far end of 3F, past the limit for dinner.
  const F = arcadeTower({ at: [2, 104], hour: 18 });
  F.noVisitors();
  F.keen();
  const far = F.settle("condo", 9, 0);
  far.forEach((p) => (p.returnAt = 17 * 60));
  const cost = F.Routing.plan([{ floor: 9, x: 8 }], [F.Shops.middle(F.arcade)]).cost;
  check(cost > F.MAX_DINNER_TRIP_COST && F.Arcades.whoCould(F.arcade).resident === 0, `the far arcade costs ${cost}, and ${F.Arcades.whoCould(F.arcade).resident} could come`);
  F.run(5 * 60);
  check(F.played().resident === 0 && far.every((p) => p.state === "inRoom"), "residents went to an arcade too far away");
});

test("an evening at the arcade sits beside dinner: never both at once, and nobody loses a dinner", () => {
  for (const dinnerAt of [19 * 60, 19.5 * 60, 20 * 60, 21 * 60]) {
    const G = arcadeTower({ hour: 18 });
    G.noVisitors();
    G.keen(true);
    build(G, G.World.placeRoom("restaurant", 1, 60), "a restaurant");
    const place = room(G, "restaurant");
    G.Shops.isOpen = (r) => r === place || r.type === "arcade";
    G.Shops.refreshOpen = () => {};
    const condo = G.settle("condo", 5, 24);
    condo.forEach((p, i) => Object.assign(p, { returnAt: 17 * 60, dinnerAt: dinnerAt + i * 5, dinnerMinutes: 70 }));
    const pick = G.Restaurants.planDinner.bind(G.Restaurants);
    G.Restaurants.planDinner = (...args) => {
      const random = G.ctx.Math.random;
      G.ctx.Math.random = () => 0; // they all fancy a meal out
      pick(...args);
      G.ctx.Math.random = random;
    };
    const ate = new Map();
    const played = new Map();
    for (let i = 0; i < 6 * 240; i++) {
      G.run(0.25);
      for (const p of condo) {
        if (p.state === "eating") ate.set(p, (ate.get(p) || 0) + 0.25);
        if (p.state === "playing") played.set(p, (played.get(p) || 0) + 0.25);
        if (p.arcadeRoom && p.dinnerRoom && p.dinnerDay === G.Clock.day && G.Restaurants.isDinnerTime(p, G.Clock.totalMinutes)) check(false, "someone is down for both at once");
      }
    }
    check(played.size === 3, `${played.size} of 3 played with dinner at ${dinnerAt / 60}`);
    check(ate.size === 3 && [...ate.values()].every((m) => m >= 30), `dinner at ${dinnerAt / 60} lasted ${[...ate.values()]} minutes`);
    check(condo.every((p) => p.state === "inRoom" && p.dinnerAt < 21.5 * 60), "someone isn't home by midnight, or their usual dinner time has moved");
  }
  // Someone with a table booked for right now goes to dinner first.
  const G = arcadeTower({ hour: 19.1 });
  G.keen();
  build(G, G.World.placeRoom("restaurant", 1, 60), "a restaurant");
  const [p] = G.settle("condo", 5, 24);
  Object.assign(p, { dinnerAt: 19 * 60, dinnerMinutes: 70, dinnerDay: 1, dinnerRoom: room(G, "restaurant"), seatX: 66 });
  G.Arcades.planEvening(p, G.Clock.totalMinutes);
  check(!p.arcadeRoom && p.arcadeAt !== undefined, "someone off to dinner went to play instead");
});

test("an arcade holds 30, counting those on their way, 12 of them at most from outside", () => {
  const G = arcadeTower({ hour: 18 });
  G.keen();
  const people = [];
  for (let f = 3; f <= 12; f++) for (const tile of [24, 40]) people.push(...G.settle("condo", f, tile));
  for (const p of people) p.returnAt = 17 * 60;
  let most = 0;
  let mostVisitors = 0;
  for (let i = 0; i < 4 * 60; i++) {
    G.run(1);
    const own = people.filter((p) => p.arcadeRoom === G.arcade).length;
    const visitors = G.People.list.filter((p) => p.role === "shopper" && p.room === G.arcade && p.bought === null).length;
    most = Math.max(most, own + visitors);
    mostVisitors = Math.max(mostVisitors, visitors);
    check(own + visitors === G.Arcades.taken(G.arcade), "a machine is miscounted");
  }
  check(most === 30, `${most} at once, with 60 residents all keen to play`);
  check(mostVisitors <= 12, `${mostVisitors} visitors at once`);
  check(G.played().resident < 60, "everyone got a machine");

  // Drivers count towards the same 12.
  const D = arcadeTower({ hour: 11, day: 5 });
  build(D, D.World.placeRoom("parking", -1, 24, 32), "a car park");
  D.ROOM_TYPES.arcade.visitors.gapMinutes = 2;
  let both = 0;
  let drivers = 0;
  for (let i = 0; i < 180; i++) {
    D.run(1);
    both = Math.max(both, D.Arcades.visitorsAt(D.arcade).length);
    drivers = Math.max(drivers, D.Arcades.visitorsAt(D.arcade).filter((p) => p.parking).length);
  }
  check(both === 12 && drivers > 0 && drivers < 12, `${both} visitors at once, ${drivers} of them drivers`);

  // With several, the nearest with a machine free.
  build(G, G.World.placeRoom("arcade", 2, 60), "a second arcade");
  const second = G.World.rooms.at(-1);
  G.Clock.totalMinutes = (2 * 24 + 19) * 60;
  const home = { floor: 5, x: 32 };
  const [{ room: studio }] = G.settle("sewing", 8, 80);
  G.People.list = [];
  check(G.Arcades.nearest(home) === G.arcade, "the nearer arcade wasn't picked");
  const full = G.Arcades.taken.bind(G.Arcades);
  G.Arcades.taken = (a) => (a === G.arcade ? 30 : full(a));
  check(G.Arcades.nearest(home) === second, "a full arcade was picked over one with room");
  G.Arcades.taken = () => 30;
  check(G.Arcades.nearest(home) === null && G.Arcades.onTheWayOut(studio, home) === null, "someone would set off with no machine free anywhere");
});

test("visitors from outside come 11am to 11pm, more in the evenings and at weekends, and pay $20–40", () => {
  const day = (weekday) => {
    const G = arcadeTower({ day: weekday, hour: 9 });
    const spent = [];
    const checkout = G.Shops.checkout.bind(G.Shops);
    G.Shops.checkout = (p) => {
      checkout(p);
      spent.push(p.bought);
    };
    G.runTo(weekday, 11);
    check(!G.People.list.length, "someone came before it opened");
    G.runTo(weekday, 17);
    const daytime = spent.length;
    G.runTo(weekday, 23.25);
    check(spent.every((s) => s >= 20 && s <= 40), `visitors paid ${Math.min(...spent)}–${Math.max(...spent)}`);
    const sum = spent.reduce((a, b) => a + b, 0);
    check(G.arcade.till === sum && G.played().visitor === spent.length, `it took ${G.arcade.till} from ${G.played().visitor}, not ${sum} from ${spent.length}`);
    G.runTo(weekday, 23.9);
    check(!G.People.list.length, "a visitor was left in the tower after closing");
    return { daytime, evening: spent.length - daytime, all: spent.length };
  };
  const tuesday = day(1);
  const saturday = day(5);
  check(tuesday.daytime > 15 && tuesday.evening > tuesday.daytime * 0.9, `on a Tuesday ${tuesday.daytime} came by 5pm and ${tuesday.evening} after`);
  check(saturday.daytime > tuesday.daytime * 1.15, `${saturday.daytime} came by 5pm on a Saturday and ${tuesday.daytime} on a Tuesday`);

  // Too far from a lobby, they stay away, as from a shop.
  const G = arcadeTower({ at: [1, 104], hour: 11 });
  for (let tile = 32; tile < 50; tile++) while (G.World.roomAt(0, tile) && G.World.demolishAt(0, tile).ok);
  G.runTo(1, 15);
  check(G.Shops.stayedAwayToday(G.arcade) + G.played().visitor + G.Arcades.visitorsAt(G.arcade).length > 5, "nobody thought of coming to the far arcade");
  check((G.Routing.plan(G.Routing.lobbyPoints(), [G.Shops.middle(G.arcade)]).cost > 100) === (G.Shops.stayedAwayToday(G.arcade) > 0), "the far arcade isn't judged as a shop is");
});

test("an arcade is as noisy as a woodwork studio while it's open, and quiet when it's shut", () => {
  const G = arcadeTower({ day: 5, hour: 10 });
  const [resident] = G.settle("condo", 2, 4);
  const noise = () => {
    G.Stress.refreshWorking();
    return G.Stress.noiseAt(resident.room);
  };
  check(noise() === 0, `noise ${noise()} before it opens`);
  for (const hour of [11.1, 15, 20, 22.9]) {
    G.Clock.totalMinutes = (5 * 24 + hour) * 60;
    check(noise() === G.ROOM_TYPES.woodwork.noise, `noise ${noise()} at ${hour}`);
  }
  G.Clock.totalMinutes = (5 * 24 + 23.1) * 60;
  check(noise() === 0, `noise ${noise()} after closing`);
  check(G.Stress.noiseAt(resident.room, "working") === 3 && G.Stress.noiseAt(resident.room, "evening") === 3, "the condo's tooltip doesn't count it");
  check(G.Arcades.noiseBeside(resident.room) === 3 && G.Arcades.homesBeside(G.arcade).length === 1, "the condo it bothers isn't noticed");
});

test("closing time, a demolished arcade and a cut-off way send people home, and nobody is left behind", () => {
  // Six people of the tower and some visitors, playing and on their way.
  const busy = (at = [1, 4]) => {
    const G = arcadeTower({ hour: 18, at });
    G.keen();
    const people = [...G.settle("condo", 5, 24), ...G.settle("condo", 6, 24), ...G.settle("single", 7, 24)];
    for (const p of people) if (p.role === "resident") p.returnAt = 17 * 60;
    until(G, 200, () => people.some((p) => p.state === "playing") && people.some((p) => p.route && p.target === "arcade"));
    check(people.some((p) => p.state === "playing") && people.some((p) => p.route && p.target === "arcade"), "the test needs people both there and on the way");
    return { G, people };
  };
  const allHome = (G, people, what) => {
    until(G, 300, () => G.Clock.hour > 20.5 && people.every((p) => p.state === "inRoom")); // (no more will set off)
    check(people.every((p) => p.state === "inRoom" && !arcadeFields(p).length), `${what}: ${people.filter((p) => p.state !== "inRoom").length} didn't get home`);
  };
  {
    const { G, people } = busy();
    const before = people.map((p) => p.stress);
    build(G, G.World.demolishAt(1, 4), "demolishing the arcade");
    check(!people.some((p) => p.arcadeRoom || p.state === "playing"), "someone is still at an arcade that's gone");
    check(!G.People.list.some((p) => p.role === "shopper"), "a demolished arcade left its visitors");
    allHome(G, people, "demolished");
    check(people.every((p, i) => p.stress > before[i] - 2), "a game cut short still took 20 stress off");
  }
  {
    // 11pm comes early: those playing are done, and those on their way turn back.
    const { G, people } = busy();
    G.Arcades.isOpen = () => false;
    G.run(0.5);
    check(!people.some((p) => p.route && p.target === "arcade"), "someone carried on to an arcade that's shut");
    G.run(60);
    allHome(G, people, "closed");
    check(!G.People.list.some((p) => p.role === "shopper"), "a visitor stayed after closing");
  }
  {
    // No elevator: those on their way, and those who've finished, have no way
    // home. They leave, as anyone with no way does, and come back once there is one.
    const { G, people } = busy();
    build(G, G.World.demolishAt(3, 20), "demolishing the elevator");
    G.run(90);
    check(!people.some((p) => p.state === "playing" || p.arcadeRoom), "someone is stuck at the arcade");
    build(G, G.World.placeTransit("elevator", 20, -1, 12), "the elevator again");
    allHome(G, people, "cut off and joined up again");
  }
  {
    // A gap in the floor cuts the arcade off while they're on their way: they turn
    // back, with no stress for that alone.
    const { G, people } = busy([1, 40]);
    const late = people.filter((p) => p.route && p.target === "arcade");
    const causes = (p) => (p.stressCauses || []).reduce((sum, day) => sum + (day.noRoute || 0), 0);
    build(G, G.World.demolishAt(1, 30), "a gap in the floor");
    check(!late.some((p) => p.arcadeRoom) && !late.some(causes), "someone cut off from a game didn't just turn back");
    build(G, G.World.buildFloorRun(1, 30, 30), "the gap");
    allHome(G, people, "cut off on the way");
  }
  {
    // A stuck elevator, with someone in it on their way to play.
    const { G, people } = busy();
    const p = people[0];
    const at = G.Arcades.onSentAway.length; // (the function exists)
    check(at === 1, "arcade.js lost onSentAway");
    until(G, 200, () => people.some((q) => q.state === "riding"));
    G.Incidents.startsAt = 0;
    G.Incidents.rolledDay = 1;
    G.Incidents.kindsFrom = Object.fromEntries(Object.keys(G.Incidents.kinds).map((k) => [k, 0]));
    G.Incidents.start("stuckElevator", G.World.transit.find((t) => t.kind === "elevator"));
    G.Clock.totalMinutes = Math.max(G.Clock.totalMinutes, (1 * 24 + 21) * 60);
    G.Incidents.current.startedAt = G.Clock.totalMinutes;
    G.runTo(2, 1);
    check(people.every((q) => q.state === "inRoom" && !arcadeFields(q).length), "a stuck elevator left someone stranded");
    check(p.arcadeRoom === undefined, "an evening out went on past midnight");
  }
});

test("a guest checking out, and makers or owners leaving, don't get stuck at an arcade", () => {
  for (const when of ["playing", "on the way"]) {
    for (const [type, floor] of [["single", 7], ["condo", 5], ["sewing", 6]]) {
      const G = arcadeTower({ hour: type === "sewing" ? 16 : 18 });
      G.noVisitors();
      G.keen();
      const people = G.settle(type, floor, 24, 30);
      for (const p of people) if (p.role === "resident") p.returnAt = 17 * 60;
      until(G, 300, () => people.some((p) => (when === "playing" ? p.state === "playing" : p.route && p.target === "arcade" && p.state !== "riding")));
      const home = people[0].room;
      if (type === "single") G.Hotels.endStay(home, people, "Checked out early");
      else G.Economy.moveOut(home);
      check(!G.People.list.some((p) => p.arcadeRoom), `a machine is kept for someone moving out of a ${type}`);
      G.run(90);
      check(!G.People.list.some((p) => people.includes(p)), `someone who left a ${type} while ${when} is still in the tower`);
      check(G.played().maker + G.played().resident + G.played().guest === 0, "someone moving out was counted as having played");
    }
  }
  // Someone hurt doesn't go out to play.
  const G = arcadeTower({ hour: 18 });
  G.keen();
  const condo = G.settle("condo", 5, 24);
  for (const p of condo) Object.assign(p, { returnAt: 17 * 60, hurtUntil: 3 * 1440 });
  G.run(4 * 60);
  check(G.played().resident === 0 && condo.every((p) => p.state === "inRoom"), "someone hurt went out to play");
});

test("everyone at or on the way to an arcade, and its takings, save and reload to play on the same", () => {
  const plain = arcadeTower({ arcade: false, hour: 18 });
  plain.settle("condo", 5, 24);
  plain.run(4 * 60);
  check(!/arcade|lateDinner|played/.test(plain.SaveGame.exportText()), "a tower with no arcade saves something about one");

  const G = arcadeTower({ hour: 16 });
  G.keen();
  const people = [...G.settle("sewing", 4, 24), ...G.settle("condo", 5, 24), ...G.settle("condo", 6, 24), ...G.settle("single", 7, 24)];
  for (const p of people) if (p.role === "resident") Object.assign(p, { returnAt: 17 * 60, dinnerAt: 19 * 60 });
  build(G, G.World.placeRoom("parking", -1, 24, 8), "a car park");
  const version = JSON.parse(plain.SaveGame.exportText()).version;
  const reload = (what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    H.keen = G.keen;
    check(H.SaveGame.load(text), `a save ${what} didn't load`);
    check(sameSave(H.SaveGame.exportText()) === sameSave(text), `a save ${what} saves differently once loaded`);
    // The two play on with the same dice, and nobody made keener than usual.
    const A = newGame();
    A.SaveGame.load(text);
    A.reseed(42);
    H.reseed(42);
    A.run(40);
    const again = newGame();
    again.SaveGame.load(A.SaveGame.exportText());
    again.reseed(7);
    A.reseed(7);
    again.run(60);
    A.run(60);
    check(sameSave(again.SaveGame.exportText()) === sameSave(A.SaveGame.exportText()), `a game saved ${what} drifted`);
    return text;
  };
  const has = (fn, what) => {
    until(G, 400, () => G.People.list.some(fn));
    check(G.People.list.some(fn), `nobody is ${what} to save`);
    return reload(`with someone ${what}`);
  };
  has((p) => p.role === "maker" && p.route && p.target === "arcade", "on the way from work");
  has((p) => p.role === "maker" && p.state === "playing", "playing after work");
  has((p) => p.arcadeAt !== undefined, "planning an evening out");
  has((p) => p.role === "resident" && p.route && p.target === "arcade", "on the way from home");
  const good = JSON.parse(has((p) => p.role === "resident" && p.state === "playing", "playing of an evening"));
  has((p) => p.lateDinner, "having a late dinner");
  check(good.version === version, "the save's version changed");
  const arcade = (d) => d.world.rooms.find((r) => r.type === "arcade");
  check(arcade(good).till > 0 && arcade(good).played.visitor > 0, "the day's takings and players aren't in the save");
  const player = (d) => d.people.list.find((p) => p.arcadeRoomId !== undefined);
  for (const [what, damage] of Object.entries({
    "a player at a condo": (d) => (player(d).arcadeRoomId = d.world.rooms.find((r) => r.type === "condo").id),
    "a player at no arcade at all": (d) => (player(d).arcadeRoomId = 99999),
    "a player nowhere in it": (d) => delete player(d).arcadeX,
    "a finishing time that's a word": (d) => (player(d).arcadeDoneAt = "soon"),
    "takings that aren't a number": (d) => (arcade(d).till = "lots"),
    "a damaged count": (d) => (arcade(d).played.maker = -1),
  })) {
    const d = structuredClone(good);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("the day-61 and day-85 towers save back the same, and with an arcade play on with nobody stuck", () => {
  for (const [name, spot, stairs] of [["day-61", [1, -7], -3], ["day-85", [1, -36], -32]]) {
    const text = fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8");
    const G = newGame();
    check(G.SaveGame.load(text) && sameSave(G.SaveGame.exportText()) === sameSave(text), `the ${name} save doesn't save back the same`);
    check(!G.World.canPlaceRoom("arcade", ...spot).ok, `the ${name} tower can have an arcade at 3★`);
    G.Ratings.stars = 4;
    G.money(1e7);
    for (let tile = spot[1]; tile < spot[1] + 16; tile++) if (G.World.roomAt(1, tile)) G.World.demolishAt(1, tile);
    build(G, G.World.placeRoom("arcade", ...spot), `an arcade in ${name}`);
    build(G, G.World.placeTransit("stairs", stairs, 0, 1), "stairs up to it");
    const arcade = room(G, "arcade");
    let day = G.Clock.day + 1;
    while (day % 7 >= 5) day++; // a weekday, for the makers
    G.runTo(day, 23.75);
    const played = G.Arcades.playedToday(arcade);
    check(played.maker >= 8 && played.resident >= 8 && played.visitor >= 40, `in ${name}, ${JSON.stringify(played)} played`);
    check(!G.People.list.some((p) => p.arcadeRoom || p.state === "playing" || (p.role === "shopper" && p.room === arcade)), `someone is still at the ${name} tower's arcade at 11:45pm`);
    check(G.Arcades.takingsToday() > 1000 && G.Arcades.takingsToday() < 8000, `the ${name} tower's arcade took ${G.Arcades.takingsToday()}`);
  }
});

test("an arcade's tooltip: who's playing, who came, what it took, who passes, and what's wrong", () => {
  const G = arcadeTower({ hour: 10 });
  check(/^Arcade · closed \(open 11am–11pm\) · played today: 0 makers, 0 residents, 0 guests and 0 visitors · visitors paid \$0 today, towards \$8,000 a day to run · no makers pass it on their way out/.test(G.Arcades.describe(G.arcade)), `closed: "${G.Arcades.describe(G.arcade)}"`);
  check(G.Arcades.warnings(G.arcade).length === 1 && /near enough to play/.test(G.Arcades.warnings(G.arcade)[0]), `with nobody about: ${G.Arcades.warnings(G.arcade)}`);
  G.settle("sewing", 5, 24);
  G.settle("condo", 2, 4);
  Object.assign(G.arcade, { till: 300, takenYesterday: 2500, played: { day: 1, maker: 1, resident: 2, guest: 0, visitor: 10 } });
  G.runTo(1, 12);
  const text = G.Arcades.describe(G.arcade);
  check(/open until 11pm · \d+ of 30 machines in use/.test(text) && /1 maker, 2 residents, 0 guests and \d+ visitors/.test(text) && /\(yesterday \$2,500\)/.test(text), `open: "${text}"`);
  check(/2 makers pass it on the way out · 3 residents and 0 guests near enough to come · noise 3 while it's open/.test(text), `who could come: "${text}"`);
  const warnings = G.Arcades.warnings(G.arcade);
  check(warnings.length === 1 && /^Noisy 11am–11pm, every day, for a home next door/.test(warnings[0]), `with a condo above: ${warnings}`);
  const plan = G.Arcades.describePlan({ floor: 2, tileStart: 50 });
  check(/^Arcade: \$400,000 · \d+ makers would pass it on their way out · 3 residents and 0 guests could come$/.test(plan), `aiming one: "${plan}"`);
  // Makers with no way out of the building don't pass anything.
  build(G, G.World.demolishAt(5, 20), "demolishing the elevator");
  check(G.Arcades.whoCould(G.arcade).maker === 0, "makers who can't get out are said to pass it");
});

// --- The Movie Theatre, a room two floors tall (docs/cinema-plan.md) -----------

// The arcade's tower, with money for a theatre, basements down to B10 and no arcade.
function theatreTower({ at = null, ...options } = {}) {
  const G = arcadeTower({ arcade: false, ...options });
  G.money(1e8);
  for (let f = -10; f <= -2; f++) G.World.buildFloorRun(f, 0, 119);
  if (at) {
    build(G, G.World.placeRoom("movieTheatre", ...at), "a movie theatre");
    G.theatre = room(G, "movieTheatre");
  }
  return G;
}

test("the Movie Theatre: 4★, $1,500,000, 24 tiles on two floors, in a basement or from the two floors above a lobby", () => {
  const G = theatreTower();
  const check1 = (floor, tile = 60) => G.World.canPlaceRoom("movieTheatre", floor, tile);
  G.Ratings.stars = 3;
  check(check1(2).reason === "Movie Theatres unlock at 4★: grow the tower to 600 people, 15 floors high", `at 3★: "${check1(2).reason}"`);
  G.Ratings.stars = 4;
  const where = "Movie Theatres go in a basement or with their lower floor on the first 2 floors above a lobby: here, that's 2F and 3F";
  for (const floor of [0, 3, 11]) check(check1(floor).reason === where, `with its lower floor on ${floor + 1}F: "${check1(floor).reason}"`);
  for (const floor of [1, 2, -2, -9, -10]) check(check1(floor).ok, `refused with its lower floor on floor ${floor}: "${check1(floor).reason}"`);
  check(check1(2, 96).ok && check1(2, 30).ok && !check1(2, 97).ok, "it can't go anywhere along the floor it fits");

  // All of it below ground, or none of it, and no deeper than B10.
  check(check1(-1).reason === "The Movie Theatre is 2 floors tall, so with its lower floor on B1 its upper floor would be on the ground floor, which is kept for the lobby and shops: put its lower floor on B2 to B10, digging there first if you need to",
    `on B1: "${check1(-1).reason}"`);
  check(check1(-11).reason === "Its lower floor would be on B11, and basements go down to B10: put its lower floor on B2 to B10", `on B11: "${check1(-11).reason}"`);

  // A sky lobby opens up the two floors above it too.
  G.ROOM_TYPES.skyLobby.everyFloors = 8;
  build(G, G.World.placeRoom("skyLobby", 7, 60, 20), "a sky lobby on 8F");
  check(check1(8).ok && check1(9).ok && !check1(10).ok && !check1(6).ok, "a sky lobby doesn't open up the two floors above it");

  const money = G.World.money;
  build(G, G.World.placeRoom("movieTheatre", 2, 60), "a movie theatre on 3F");
  const theatre = room(G, "movieTheatre");
  check(money - G.World.money === 1500000, `it cost ${money - G.World.money}`);
  check(theatre.floor === 2 && theatre.status === null && G.World.rooms.filter((r) => r.type === "movieTheatre").length === 1, "it isn't one room, on its lower floor");
  for (const floor of [2, 3]) {
    check(G.World.roomAt(floor, 60) === theatre && G.World.roomAt(floor, 83) === theatre, `it isn't all there on ${floor + 1}F`);
    check(!G.World.roomAt(floor, 59) && !G.World.roomAt(floor, 84), `it isn't 24 tiles wide on ${floor + 1}F`);
  }
  check(!G.World.roomAt(1, 60) && !G.World.roomAt(4, 60), "it's taller than two floors");

  // Too little money says how much more.
  G.money(900000);
  check(check1(-5).reason === "Not enough money: the Movie Theatre costs $1,500,000, so you need $600,000 more", `with $900,000: "${check1(-5).reason}"`);

  const H = newGame();
  H.money(1e9);
  H.Ratings.stars = 4;
  for (let f = -3; f <= 2; f++) H.World.buildFloorRun(f, 0, 40);
  check(H.World.canPlaceRoom("movieTheatre", 1, 0).reason.endsWith("above a lobby: build a Lobby first"), "with no lobby, it doesn't say to build one");
  check(H.World.canPlaceRoom("movieTheatre", -3, 0).ok, "refused in a basement with no lobby");
});

test("a Movie Theatre needs both its floors built and clear, and says which one isn't", () => {
  const G = theatreTower();
  const reason = () => G.World.canPlaceRoom("movieTheatre", 2, 60).reason;
  const clear = "it needs 24 clear tiles on 3F and 4F, so aim to one side, or demolish what's in the way";
  const expect = (what, wanted) => check(reason() === wanted, `${what}: "${reason()}"`);
  const takeDown = (floor, tile) => check(G.World.demolishAt(floor, tile).ok, "couldn't clear up");

  takeDown(3, 83);
  expect("a tile of 4F missing", "Its upper floor, 4F, needs floor built under all 24 tiles: drag Floor along 4F first");
  takeDown(2, 70);
  expect("tiles of both missing", "Both its floors, 3F and 4F, need floor built under all 24 tiles: drag Floor along 3F and 4F first");
  G.World.buildFloorRun(3, 60, 83);
  expect("a tile of 3F missing", "Its lower floor, 3F, needs floor built under all 24 tiles: drag Floor along 3F first");
  G.World.buildFloorRun(2, 60, 83);

  build(G, G.World.placeRoom("sewing", 3, 80), "a studio on 4F");
  expect("a studio on 4F", `Its upper floor, 4F, overlaps a Sewing Studio: ${clear}`);
  takeDown(3, 80);
  build(G, G.World.placeRoom("arcade", 2, 50), "an arcade on 3F");
  expect("an arcade on 3F", `Its lower floor, 3F, overlaps an Arcade: ${clear}`);
  takeDown(2, 50);
  build(G, G.World.placeRoom("planter", 3, 65), "a planter on 4F");
  expect("a planter on 4F", `Its upper floor, 4F, overlaps a Planter: ${clear}`);
  takeDown(3, 65);
  build(G, G.World.placeTransit("stairs", 70, 3, 4), "stairs up from 4F");
  expect("stairs up from 4F", `Its upper floor, 4F, overlaps stairs: ${clear}`);
  takeDown(3, 70);
  build(G, G.World.placeTransit("elevator", 70, 3, 8), "an elevator from 4F");
  expect("an elevator from 4F", `Its upper floor, 4F, overlaps an Elevator: ${clear}`);
  takeDown(3, 70);
  // Stairs that come up into its lower floor take up none of it, as for any room.
  build(G, G.World.placeTransit("stairs", 70, 1, 2), "stairs up to 3F");
  check(G.World.canPlaceRoom("movieTheatre", 2, 60).ok, `stairs landing on 3F: "${reason()}"`);

  // Once it's there, nothing else goes through either floor of it.
  build(G, G.World.placeRoom("movieTheatre", 2, 60), "a movie theatre");
  const takesUp = "The Movie Theatre takes up 3F and 4F here, and nothing can go through it: build to one side of it";
  for (const floor of [2, 3]) {
    for (const type of ["sewing", "planter", "bench", "arcade"]) {
      if (type === "arcade" && floor === 3) continue; // never on 4F
      check(G.World.canPlaceRoom(type, floor, 62).reason === takesUp, `a ${type} on ${floor + 1}F: "${G.World.canPlaceRoom(type, floor, 62).reason}"`);
    }
    check(G.World.canPlaceTransit("stairs", 72, floor, floor + 1).reason === takesUp, `stairs up from ${floor + 1}F were allowed`);
  }
  check(G.World.canPlaceTransit("elevator", 72, 3, 9).reason === takesUp && G.World.canPlaceTransit("staffLift", 82, 0, 2).reason === takesUp, "a lift can go through it");
  build(G, G.World.placeTransit("elevator", 74, 4, 9), "an elevator above it");
  check(G.World.canExtendElevator(G.World.transitAt(5, 74), 3, 9).reason === takesUp, "an elevator can be extended down into it");
  check(G.World.canPlaceRoom("movieTheatre", 1, 40).reason.startsWith("Its upper floor, 3F, overlaps a Movie Theatre"), "one can overlap another's floor");
  check(G.World.canPlaceRoom("movieTheatre", 2, 84).ok, "two can't stand side by side");

  // Rooms one floor tall say what they always did.
  build(G, G.World.placeRoom("sewing", 8, 0), "a studio");
  check(G.World.canPlaceRoom("pottery", 8, 4).reason === "Overlaps another room" && G.World.canPlaceRoom("pottery", 8, 18).reason === "Overlaps stairs or an elevator" && G.World.canPlaceRoom("pottery", 8, 115).reason === "Build the floor here first",
    "an ordinary room's refusals have changed");
  check(G.World.canPlaceTransit("stairs", 0, 8, 9).reason === "Overlaps a room (only lobbies and decorations can share space)", "stairs' refusal has changed");
});

test("demolishing either floor of a Movie Theatre takes all of it, for half its price, and the floor under it stays till then", () => {
  for (const floor of [2, 3]) {
    const G = theatreTower({ at: [2, 60] });
    const money = G.World.money;
    const removed = [];
    G.World.subscribe((event, payload) => event === "roomRemoved" && removed.push(payload));
    check(G.World.demolishAt(floor, 83).ok && !room(G, "movieTheatre"), `demolishing it from ${floor + 1}F didn't take it down`);
    check(G.World.money - money === 750000, `it gave back ${G.World.money - money}`);
    check(removed.length === 1 && removed[0] === G.theatre, "it was taken down more than once");
    for (const f of [2, 3]) {
      check(!G.World.roomAt(f, 60) && G.World.isFloorBuilt(f, 83), `it left something on ${f + 1}F, or took its floor too`);
      check(G.World.demolishAt(f, 83).ok && !G.World.isFloorBuilt(f, 83), `the floor of ${f + 1}F can't be demolished after it`);
    }
    check(!G.World.canPlaceRoom("movieTheatre", 2, 60).ok, "it can go back without its floors");
  }
});

test("a Movie Theatre costs $25,000 at midnight, in a basement or out of reach too, and nothing goes wrong in it", () => {
  for (const at of [[2, 60], [-10, 60]]) {
    const G = theatreTower({ at });
    G.popups.length = 0;
    const money = G.World.money;
    G.Economy.tally();
    check(G.World.money - money === -1000 - 25000, `its midnight came to ${G.World.money - money}`);
    check(G.popups.includes("Upkeep -$25,000"), `it floated up ${JSON.stringify(G.popups)}`);
    check(G.Economy.popups.at(-1).floor === G.theatre.floor + 1, "its upkeep doesn't float up from its top");
  }
  // A week of it: nobody moves in, and the reviews and break-ins leave it alone.
  const G = theatreTower({ at: [2, 60] });
  G.runTo(9, 12);
  check(G.World.rooms.includes(G.theatre) && G.theatre.status === null && G.theatre.weekDays === undefined, `it was reviewed like a shop: ${JSON.stringify(G.theatre)}`);
  check(!G.People.list.some((p) => p.room === G.theatre), "somebody lives in it, or is there at noon");
  check(!G.Security.isValuable(G.theatre) && G.Security.breakIn(G.theatre) === null && !G.Incidents.kindFor(G.theatre), "break-ins or incidents can happen in it");
  check(G.Shops.takingsToday() === 0 && G.Arcades.takingsToday() === 0 && !G.Arcades.all().length, "it's counted as a shop or an arcade");
});

test("noise, smoke and leaks treat a Movie Theatre as one quiet room on both its floors", () => {
  const G = theatreTower({ at: [2, 60] });
  const put = (type, floor, tile) => {
    build(G, G.World.placeRoom(type, floor, tile), `a ${type} on ${floor + 1}F`);
    return G.World.roomAt(floor, tile);
  };
  const below = put("woodwork", 1, 60);
  const above = put("condo", 4, 60);
  const besideLower = put("restaurant", 2, 84);
  const besideUpper = put("condo", 3, 44);
  const far = put("condo", 5, 84);
  for (const [other, what] of [[below, "right below"], [above, "right above"], [besideLower, "beside its lower floor"], [besideUpper, "beside its upper floor"]]) {
    check(G.Stress.areNeighbours(G.theatre, other) && G.Stress.areNeighbours(other, G.theatre), `the room ${what} isn't next to it`);
  }
  check(!G.Stress.areNeighbours(G.theatre, far) && !G.Stress.areNeighbours(below, above), "a room that doesn't touch it is next to it, or noise can cross it");
  for (const r of [below, above, besideLower, besideUpper]) {
    G.World.setRoomStatus(r, "occupied");
    check(!G.Stress.noisyNeighbours(r).includes(G.theatre), "it makes a noise");
  }
  for (const when of ["working", "evening"]) for (const r of [above, besideUpper]) check(G.Stress.noiseAt(r, when) === 0, `noise gets past it (${when})`);

  // A kitchen fire's smoke stops at it, and so does water from a burst pipe.
  check(G.KitchenFires.roomsNextDoor(besideLower).length === 0, "smoke gets into it");
  check(G.BurstPipes.roomsBelow(above).length === 0 && G.BurstPipes.roomsBelow(besideUpper).length === 0, "a leak gets into it, or through it");
  // ...but both would know to look on either floor of a room people lived in.
  G.ROOM_TYPES.movieTheatre.tenants = 1;
  check(G.BurstPipes.roomsBelow(above).includes(G.theatre), "its upper floor isn't what's below the room above it");
  const cafe = put("cafe", 3, 84);
  check(G.KitchenFires.roomsNextDoor(cafe).includes(G.theatre) && G.KitchenFires.roomsNextDoor(besideLower).includes(G.theatre), "its floors aren't both next door to a kitchen");
  check(!G.BurstPipes.roomsBelow(far).includes(G.theatre), "water falls two floors");
});

test("height, walking past, the Rooftop Garden and ribbons with a Movie Theatre in the tower", () => {
  const G = theatreTower({ at: [2, 60] });
  check(G.World.height() === 13, `the tower is ${G.World.height()} floors high`);
  // People walk past it on both its floors, and its way in is on the lower one.
  check(G.Routing.canWalk(2, 55, 90) && G.Routing.canWalk(3, 55, 90), "it blocks the way past");
  check(G.Routing.isReachable(G.theatre), "nobody can get to it");
  const goal = G.Routing.plan(G.Routing.lobbyPoints(), [G.Shops.middle(G.theatre)]).goal;
  check(goal.floor === 2, `its way in is on floor ${goal.floor}`);

  // The garden goes beside one on the top floors, never on it, and it works.
  const H = newGame();
  H.money(1e9);
  H.Ratings.stars = 4;
  for (let f = 0; f <= 2; f++) H.World.buildFloorRun(f, 0, 59);
  build(H, H.World.placeRoom("lobby", 0, 0, 40), "a lobby");
  build(H, H.World.placeRoom("movieTheatre", 1, 0), "a movie theatre");
  check(H.World.height() === 3, "its upper floor isn't the top one");
  check(H.World.canPlaceRoom("roofGarden", 2, 10).reason.startsWith("The Movie Theatre takes up 2F and 3F here"), `a garden on it: "${H.World.canPlaceRoom("roofGarden", 2, 10).reason}"`);
  check(H.World.canPlaceRoom("roofGarden", 1, 30).reason === "The Rooftop Garden needs open sky: build it on the top floor, 3F", "a garden can go beside its lower floor");
  build(H, H.World.placeRoom("roofGarden", 2, 24), "a garden beside its upper floor");
  check(H.RooftopGarden.hasOpenSky(room(H, "roofGarden")), "it shades a garden beside it");

  // Ribbons look only at decorations, and where a floor's own walls are.
  for (const floor of [2, 3]) {
    build(G, G.World.placeRoom("bench", floor, 30), "a bench");
    build(G, G.World.placeRoom("bench", floor, 86), "its mirror image");
    check(G.Decorations.ribbonOf(floor) === "gold", `${floor + 1}F, mirrored either side of it, wears ${G.Decorations.ribbonOf(floor)}`);
  }
});

test("a Movie Theatre is saved and loaded, and so are two rooms overlapping on its upper floor", () => {
  const G = theatreTower({ at: [-6, 60] });
  const text = G.SaveGame.exportText();
  const H = newGame(2);
  check(H.SaveGame.load(text), "a tower with one didn't load");
  const strip = (save) => save.replace(/"savedAt":[^,}]*/, "");
  check(strip(H.SaveGame.exportText()) === strip(text), "it saves differently once loaded");
  const saved = room(H, "movieTheatre");
  check(saved && H.World.roomAt(-5, 70) === saved && H.World.roomAt(-6, 70) === saved, "it lost a floor");
  check(Object.keys(saved).sort().join() === "floor,id,status,tileStart,type", `it saves ${Object.keys(saved)}`);
  H.run(60);

  // The game loads overlapping rooms as they are, and demolishes them one at a time.
  const parsed = JSON.parse(text);
  const world = parsed.world;
  world.rooms.push({ id: world.nextId++, type: "arcade", floor: -5, tileStart: 70, status: null });
  const J = newGame(3);
  check(J.SaveGame.load(JSON.stringify(parsed)), "a save with an overlap on its upper floor didn't load");
  check(J.World.rooms.filter((r) => ["movieTheatre", "arcade"].includes(r.type)).length === 2, "an overlapping room went missing");
  J.runTo(3, 2);
  check(J.World.demolishAt(-5, 72).ok && !room(J, "movieTheatre") && room(J, "arcade"), "the first of them isn't the one that goes");
  check(J.World.demolishAt(-5, 72).ok && !room(J, "arcade") && J.World.isFloorBuilt(-5, 72), "the other can't be demolished after it");
});

test("the day-61 and day-85 towers can have a Movie Theatre, and it's the only thing that changes in their saves", () => {
  for (const name of ["day-61", "day-85"]) {
    const G = newGame();
    check(G.SaveGame.load(fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8")), `${name} didn't load`);
    const before = JSON.parse(G.SaveGame.exportText());
    G.Ratings.stars = 4;
    G.money(1e8);
    // Beside the tower, on two new stretches of 2F and 3F.
    const right = Math.max(...[1, 2].map((f) => Math.max(...G.World.floors.get(f)))) + 1;
    for (const f of [1, 2]) build(G, G.World.buildFloorRun(f, Math.max(...G.World.floors.get(f)) + 1, right + 23), "more floor");
    build(G, G.World.placeRoom("movieTheatre", 1, right), `a movie theatre in ${name}`);
    const after = JSON.parse(G.SaveGame.exportText());
    check(after.world.rooms.length === before.world.rooms.length + 1 && JSON.stringify(after.world.rooms.slice(0, -1)) === JSON.stringify(before.world.rooms), `other rooms in ${name} changed`);
    G.run(24 * 60);
    check(G.SaveGame.load(G.SaveGame.exportText()) && G.World.roomAt(2, right + 5)?.type === "movieTheatre", `${name} didn't play on with one`);
  }
});

// --- The Movie Theatre's showings ------------------------------------------------

const filmFields = (p) => ["filmRoom", "filmStart", "filmSeat", "filmSetOff"].filter((key) => key in p);
const EARLY = 18.25 * 60; // when the showings start, in minutes after midnight
const LATE = 20.75 * 60;

// A theatre on 2F and 3F beside the elevator. Nobody from outside comes unless
// `visitors`. With `lifts` there are three more elevators, for a crowd (with one, most of
// it would be too late). `goToFilms` has everybody decide to go: to the late showing if `late`.
function showingTower({ visitors = false, lifts = false, at = [1, 24], ...options } = {}) {
  const G = theatreTower({ at, ...options });
  if (lifts) for (const tile of [0, 4, 14]) build(G, G.World.placeTransit("elevator", tile, -1, 12), "another elevator");
  if (!visitors) G.MovieTheatres.isFullForVisitors = () => true;
  G.goToFilms = ({ late = false } = {}) => {
    const random = G.ctx.Math.random;
    for (const plan of ["planAfterWork", "planEvening"]) {
      const original = G.MovieTheatres[plan].bind(G.MovieTheatres);
      G.MovieTheatres[plan] = (person, now) => {
        const deciding = person.filmDay !== G.Clock.day;
        let asked = 0;
        // The first roll is whether to go, and the second which showing.
        G.ctx.Math.random = () => (!deciding || asked > 1 ? random() : asked++ === 0 ? 0 : late ? 0.99 : 0);
        original(person, now);
        G.ctx.Math.random = random;
      };
    }
  };
  G.homeAll = (people) => people.forEach((p) => p.role === "resident" && (p.returnAt = 16.5 * 60));
  G.inFilm = () => G.People.list.filter((p) => G.MovieTheatres.isInside(p));
  G.came = () => G.MovieTheatres.cameToday(G.theatre);
  return G;
}

test("the Movie Theatre's programme: two showings a day, doors, lights, and a new film of our own every Monday", () => {
  const G = theatreTower({ at: [1, 24], hour: 12 });
  const M = G.MovieTheatres;
  const at = (hour, day = 1) => (G.Clock.totalMinutes = (day * 24 + hour) * 60);
  const states = [[12, false, null, null], [16.99, false, null, null], [17, true, EARLY, null], [18.24, true, EARLY, null], [18.25, true, null, EARLY], [18.8, false, null, EARLY],
    [19.5, true, LATE, EARLY], [19.99, true, LATE, EARLY], [20, true, LATE, null], [20.75, true, null, LATE], [21.5, false, null, LATE], [22.5, true, null, null], [22.8, false, null, null], [2, false, null, null]];
  for (const day of [1, 5]) {
    for (const [hour, lit, gathering, on] of states) {
      at(hour, day);
      const want = (start) => (start === null ? null : day * 1440 + start);
      check(M.isFoyerLit() === lit && M.gathering() === want(gathering) && M.onNow() === want(on), `day ${day} at ${hour}: lit ${M.isFoyerLit()}, gathering ${M.gathering()}, on ${M.onNow()}`);
    }
  }
  const titles = G.FILMS.map((f) => f.title);
  check(titles.length >= 12 && new Set(titles).size === titles.length && new Set(G.FILMS.map((f) => f.key)).size === titles.length, `${titles.length} films, or two the same`);
  const shown = [];
  for (let day = 0; day < titles.length * 7; day++) {
    at(12, day);
    shown.push(M.film().title);
    check(day % 7 === 0 || shown.at(-2) === shown.at(-1), `the film changed on day ${day}, not a Monday`);
  }
  check(new Set(shown).size === titles.length, "some films are never shown");
});

test("about 1 maker in 3 sees the early film on a weekday, leaves with everyone else at the end, and is 40 less stressed, once", () => {
  const G = showingTower({ hour: 16, lifts: true });
  const makers = [];
  for (let f = 3; f <= 12; f++) for (const tile of [24, 32, 40, 48]) makers.push(...G.settle("sewing", f, tile));
  const arrived = new Map();
  let early = 0;
  let wandered = 0;
  while (G.Clock.hour < 20) {
    G.run(0.25);
    for (const p of makers) {
      if (p.state === "watching" && !arrived.has(p)) arrived.set(p, G.Clock.hour);
      if (p.filmRoom && G.Clock.hour < 17) early++;
      if (arrived.has(p) && G.Clock.hour < 20 && p.state !== "watching") wandered++;
    }
  }
  check(arrived.size >= 15 && arrived.size <= 38, `${arrived.size} of 80 makers went, expected about 27`);
  check(early === 0 && [...arrived.values()].every((h) => h > 17 && h <= 18.75), "someone set off before the doors opened, or got in late");
  check(wandered === 0, "someone left before the end");
  check(G.came().maker === arrived.size, `it counted ${G.came().maker} makers, not ${arrived.size}`);
  G.run(0.5);
  check(!G.inFilm().length && [...arrived.keys()].every((p) => p.state !== "watching"), "they didn't all leave together");
  G.runTo(1, 23);
  check(makers.every((p) => p.state === "offsite" && !filmFields(p).length), "a maker didn't get home");

  // To the number, and only once.
  const H = showingTower({ hour: 16 });
  H.goToFilms();
  const [one, two] = H.settle("sewing", 5, 24);
  two.stress = 5;
  until(H, 300, () => one.state === "watching");
  let before = one.stress;
  while (one.state === "watching") {
    before = one.stress;
    H.run(0.25);
  }
  check(Math.abs(before - one.stress - 40) < 0.1, `a film took ${before - one.stress} off`);
  const after = one.stress;
  H.runTo(1, 23.9);
  check(after - one.stress < 5 && two.stress === 0, `it went on taking stress off: ${after} to ${one.stress}, and ${two.stress}`);

  const W = showingTower({ day: 5, hour: 15 });
  W.goToFilms();
  const weekend = W.settle("sewing", 5, 24);
  W.runTo(5, 23);
  check(!weekend.some((p) => p.filmDay !== undefined) && W.came().maker === 0, "a maker went on a Saturday");
});

test("a maker done before the doors open stays at work till they do, and one only goes if it's a detour of 100 or less", () => {
  const G = showingTower({ hour: 16 });
  G.goToFilms();
  const makers = G.settle("sewing", 5, 24);
  makers[0].leaveAt = 16.5 * 60;
  makers[1].leaveAt = 17.75 * 60;
  G.runTo(1, 16.9);
  check(makers.every((p) => p.state === "inRoom"), "someone left for a film whose doors weren't open");
  const left = new Map();
  while (G.Clock.hour < 18.2) {
    G.run(0.25);
    for (const p of makers) if (p.target === "film" && !left.has(p)) left.set(p, G.Clock.hour);
  }
  check(left.get(makers[0]) >= 17 && left.get(makers[0]) <= 17.51 && left.get(makers[1]) >= 17.75 && left.get(makers[1]) < 17.8, `they left at ${[...left.values()]}`);

  for (const [at, what] of [[[1, 24], "beside the elevator"], [[1, 56], "further along"], [[1, 96], "at the far end"]]) {
    const H = showingTower({ at, hour: 16 });
    H.goToFilms();
    const [p] = H.settle("sewing", 9, 24);
    const from = { floor: 9, x: H.People.homeX(p) };
    const lobbies = H.Routing.lobbyPoints();
    const there = H.Routing.plan([from], [H.Shops.middle(H.theatre)]);
    const extra = there ? there.cost + H.Routing.plan([H.Shops.middle(H.theatre)], lobbies).cost - H.Routing.plan([from], lobbies).cost : Infinity;
    check((H.MovieTheatres.whoCould(H.theatre).maker === 2) === extra <= 100, `a detour of ${extra} to one ${what}, and ${H.MovieTheatres.whoCould(H.theatre).maker} of 2 makers could come`);
    H.runTo(1, 19);
    check((H.came().maker === 2) === extra <= 100, `${H.came().maker} of 2 makers made a detour of ${extra} to one ${what}`);
  }
});

test("about 1 resident or guest in 4 goes of an evening, 40 to 65 minutes ahead, if it's no further than dinner", () => {
  const G = showingTower({ hour: 17 });
  const people = [];
  for (let f = 3; f <= 9; f++) for (const tile of [24, 40, 56]) people.push(...G.settle("condo", f, tile));
  for (let f = 3; f <= 9; f++) for (const tile of [72, 78, 84]) people.push(...G.settle("single", f, tile, 0));
  G.homeAll(people);
  const went = new Map();
  let inTime = 0;
  while (G.Clock.hour < 21.5) {
    G.run(0.25);
    for (const p of people) {
      if (p.target === "film" && p.route && !went.has(p)) went.set(p, [p.filmStart - 1440, p.filmStart - G.Clock.totalMinutes]);
      if (p.state === "watching" && G.Clock.totalMinutes === p.filmStart) inTime++;
    }
  }
  check(went.size >= 11 && went.size <= 33, `${went.size} of 84 went, expected about 21`);
  check([...went.values()].every(([, ahead]) => ahead >= 38.9 && ahead <= 65), `they set off ${[...went.values()].map(([, ahead]) => ahead)} minutes ahead`);
  for (const start of [EARLY, LATE]) check([...went.values()].filter(([s]) => s === start).length >= 3, `hardly any went to the showing at ${start / 60}`);
  check(inTime === went.size, `${went.size - inTime} missed the start`);
  G.runTo(1, 23.9);
  const out = people.filter((p) => G.People.list.includes(p) && (p.state !== "inRoom" || filmFields(p).length));
  check(!out.length, `${out.length} didn't go home`);
  check(G.came().resident + G.came().guest === went.size && G.came().maker === 0, `it counted ${JSON.stringify(G.came())}`);

  // Too far to go for dinner is too far for a film.
  const F = showingTower({ at: [1, 96], hour: 17 });
  F.goToFilms();
  const far = F.settle("condo", 9, 0);
  F.homeAll(far);
  const cost = F.Routing.plan([{ floor: 9, x: 8 }], [F.Shops.middle(F.theatre)]).cost;
  check(cost > F.MAX_DINNER_TRIP_COST && F.MovieTheatres.whoCould(F.theatre).resident === 0, `the far theatre costs ${cost}`);
  F.runTo(1, 21);
  check(F.came().resident === 0 && far.every((p) => p.state === "inRoom" && p.arcadeDay === undefined), "residents went to a film too far away, or gave up their evening for it");

  // Home too late for the early one, it's the late one; too late for both, neither.
  for (const [home, showing] of [[18, LATE], [20.2, null]]) {
    const L = showingTower({ hour: 17 });
    L.goToFilms();
    const condo = L.settle("condo", 5, 24);
    for (const p of condo) Object.assign(p, { state: "offsite", returnAt: home * 60, leaveAt: 8 * 60, dinnerDay: 1 });
    L.runTo(1, 21);
    check(condo.every((p) => (p.filmStart ?? null) === (showing && 1440 + showing)), `home about ${home}: ${condo.map((p) => p.filmStart)}`);
  }
});

test("a showing has 100 seats, 50 at most for visitors, each kept for somebody, and the next crowd gathers during the film", () => {
  const G = showingTower({ hour: 16, visitors: true, lifts: true });
  G.goToFilms();
  build(G, G.World.placeRoom("parking", -1, 24, 32), "a car park");
  const own = [];
  for (let f = 3; f <= 12; f++) for (const tile of [24, 32, 40, 48, 56]) own.push(...G.settle("sewing", f, tile));
  let most = 0;
  let mostVisitors = 0;
  let drivers = 0;
  let both = 0;
  while (G.Clock.hour < 22.4) {
    G.run(0.5);
    for (const start of G.MovieTheatres.showings()) {
      const booked = G.MovieTheatres.bookedBy(G.theatre, start);
      const visitors = G.MovieTheatres.visitorsAt(G.theatre, start);
      most = Math.max(most, booked.length);
      mostVisitors = Math.max(mostVisitors, visitors.length);
      drivers = Math.max(drivers, visitors.filter((p) => p.parking).length);
      if (new Set(booked.map((p) => p.filmSeat)).size !== booked.length || booked.some((p) => !(p.filmSeat >= 0 && p.filmSeat < 100))) check(false, "two people have one seat, or one isn't there");
    }
    if (G.People.list.some((p) => p.target === "film" && p.route && !p.filmRoom)) check(false, "someone set off without a seat");
    const starts = new Set(G.inFilm().map((p) => p.filmStart));
    if (starts.size === 2) both++;
  }
  check(most === 100, `${most} had seats, with 100 makers keen and visitors too`);
  check(mostVisitors === 50 && drivers > 0 && drivers < 50, `${mostVisitors} visitors at a showing, ${drivers} of them drivers`);
  check(own.filter((p) => p.filmDay === 1).length === 100 && G.came().maker >= 50 && G.came().maker < 100, `${G.came().maker} of 100 makers got in`);
  check(G.came().visitor > 80 && G.came().visitor <= 100, `${G.came().visitor} visitors came to the two showings`);
  check(both > 10, "nobody gathered for the late showing while the early one was on");
  G.runTo(1, 23.9);
  check(!G.People.list.some((p) => p.role === "shopper") && !own.some((p) => filmFields(p).length), "someone was left behind");
});

test("film tickets: $40–60, less after a long trip, towards the day's $25,000, and visitors stay away if it's too far", () => {
  const G = showingTower({ hour: 16, visitors: true });
  const paid = new Map();
  while (G.Clock.hour < 23.5) {
    G.run(0.5);
    for (const p of G.People.list) if (p.ticket !== undefined) paid.set(p, p.ticket);
  }
  const sum = [...paid.values()].reduce((a, b) => a + b, 0);
  check(paid.size > 80 && [...paid.values()].every((n) => n >= 40 && n <= 60), `${paid.size} paid ${Math.min(...paid.values())} to ${Math.max(...paid.values())}`);
  check(G.theatre.till === sum && G.MovieTheatres.takingsToday() === sum && G.Shops.takingsToday() === 0 && G.Arcades.takingsToday() === 0, `it took ${G.theatre.till}, not ${sum}`);
  const money = G.World.money;
  G.Economy.tally();
  check(G.World.money - money === -1000 - 25000 + sum && G.theatre.till === 0 && G.theatre.takenYesterday === sum, "its takings weren't banked against its upkeep");
  check(G.popups.includes(`Upkeep -$25,000, visitors +$${sum.toLocaleString("en-US")}`), "midnight doesn't say what visitors paid");

  // By a shop's rules: less after a long trip, nothing after a very long one, and none at all if they're late.
  const V = showingTower({ hour: 18, visitors: true });
  const arrive = (felt) => {
    V.People.addShopper(V.theatre, 50);
    const p = V.People.list.at(-1);
    Object.assign(p, { state: "inRoom", floor: 1 });
    V.Shops.onShopperArrived(p, felt);
    return p;
  };
  check(arrive(10).ticket === 50 && arrive(45).ticket === 25, "a long trip doesn't pay less");
  const sour = arrive(60);
  check(sour.ticket === 0 && sour.bought === 0 && !V.inFilm().includes(sour) && V.theatre.reputation < 1, "someone who paid nothing saw the film");
  const late = V.People.list.at(-1);
  Object.assign(late, { bought: null, filmStart: V.Clock.totalMinutes - 31 });
  const name = V.theatre.reputation;
  V.Shops.onShopperArrived(late, 10);
  check(late.ticket === 0 && late.bought === 0 && V.theatre.reputation === name, "someone half an hour late was sold a ticket, or blames the theatre");

  const F = showingTower({ at: [1, 96], hour: 17, visitors: true });
  for (let tile = 32; tile < 50; tile++) while (F.World.roomAt(0, tile) && F.World.demolishAt(0, tile).ok);
  build(F, F.World.demolishAt(0, 10), "demolishing the stairs");
  F.runTo(1, 22);
  const cost = F.Routing.plan(F.Routing.lobbyPoints(), [F.Shops.middle(F.theatre)]).cost;
  check(cost > 100 && F.came().visitor === 0 && F.Shops.stayedAwayToday(F.theatre) > 20, `${F.came().visitor} came a trip of ${cost}, and ${F.Shops.stayedAwayToday(F.theatre)} stayed away`);
});

test("latecomers get in for the first half hour, and after that turn back with nothing held against anyone", () => {
  for (const [minutes, getsIn] of [[29, true], [31, false]]) {
    const G = showingTower({ hour: 17 });
    G.goToFilms();
    const condo = G.settle("condo", 5, 24);
    G.homeAll(condo);
    until(G, 100, () => condo.some((p) => p.route && p.target === "film"));
    const p = condo.find((q) => q.route && q.target === "film");
    // Held up on the way, until just before or after the doors shut.
    G.Clock.totalMinutes = p.filmStart + minutes - 0.25;
    Object.assign(p, { state: "walking", floor: 1, x: 24, route: { ...p.route, legs: [{ type: "walk", floor: 1, toX: 24.5 }] }, legIndex: 0, tripStartedAt: G.Clock.totalMinutes - 5, tripWaitMinutes: 0 });
    G.Elevators.forget(p);
    const { stress } = p;
    G.run(1);
    check((p.state === "watching") === getsIn, `${minutes} minutes late, they were ${p.state}`);
    check(getsIn || (!filmFields(p).length && p.stress <= stress), "turning back left something behind");
    G.runTo(1, 23.9);
    check(p.state === "inRoom" && (getsIn ? stress - p.stress > 38 : stress - p.stress < 5), `${minutes} minutes late, a film took ${stress - p.stress} off`);
  }
});

test("a film never costs anybody their dinner, and nobody is down for both at once", () => {
  for (const late of [false, true]) {
    for (const eatsOut of [true, false]) {
      const G = showingTower({ hour: 17 });
      G.goToFilms({ late });
      build(G, G.World.placeRoom("restaurant", 1, 60), "a restaurant");
      const place = room(G, "restaurant");
      G.Shops.isOpen = (r) => r === place && G.Clock.hour >= 17 && G.Clock.hour < 23;
      G.Shops.refreshOpen = () => {};
      const condo = G.settle("condo", 5, 24);
      condo.forEach((p, i) => Object.assign(p, { returnAt: 16.5 * 60, dinnerAt: [19, 20.25, 20.9][i] * 60, dinnerMinutes: 70 }));
      const decide = G.Restaurants.decideTonight.bind(G.Restaurants);
      let decided = 0;
      G.Restaurants.decideTonight = (...args) => {
        const random = G.ctx.Math.random;
        G.ctx.Math.random = () => (eatsOut ? 0 : 0.99);
        decide(...args);
        G.ctx.Math.random = random;
        decided++;
      };
      const ate = new Map();
      const saw = new Set();
      while (G.Clock.hour < 23.8) {
        G.run(0.25);
        for (const p of condo) {
          if (p.state === "eating") ate.set(p, (ate.get(p) || 0) + 0.25);
          if (p.state === "watching") saw.add(p);
          if (p.filmRoom && p.dinnerRoom && p.dinnerDay === 1 && G.Restaurants.isDinnerTime(p, G.Clock.totalMinutes)) check(false, "someone is down for both at once");
        }
      }
      const what = `the ${late ? "late" : "early"} showing${eatsOut ? ", all eating out" : ""}`;
      check(decided === 3, `${what}: dinner was decided ${decided} times for 3 people`);
      check(ate.size === (eatsOut ? 3 : 0) && [...ate.values()].every((m) => m >= 30), `${what}: ${ate.size} ate, for ${[...ate.values()]} minutes`);
      check(saw.size === (late && eatsOut ? 0 : 3), `${what}: ${saw.size} of 3 saw it`);
      check(condo.every((p) => p.state === "inRoom" && p.dinnerAt < 21 * 60), `${what}: someone isn't home, or their usual dinner time has moved`);
    }
  }
});

test("dinner around a film: a place kept for those who'd rather eat, one after a film cut short, and none conjured up after the late one", () => {
  const evening = (options) => {
    const G = showingTower(options);
    G.goToFilms({ late: true });
    build(G, G.World.placeRoom("restaurant", 1, 48), "a restaurant");
    G.Shops.isOpen = (r) => r.type === "restaurant" && G.Clock.hour >= 17 && G.Clock.hour < 23;
    G.Shops.refreshOpen = () => {};
    return G;
  };
  // 48 residents who'd all rather eat out, settling it ahead of their dinner time: only 40 have a place.
  const G = evening({ hour: 19.75, lifts: true });
  const people = [];
  for (let f = 3; f <= 10; f++) for (const tile of [24, 40]) people.push(...G.settle("condo", f, tile, 10));
  people.forEach((p) => Object.assign(p, { returnAt: 16.5 * 60, dinnerAt: 20.5 * 60, dinnerMinutes: 70 }));
  const { random } = G.ctx.Math;
  G.ctx.Math.random = () => 0;
  const settled = people.filter((p) => G.MovieTheatres.eatsOutInstead(p, 1440 + LATE, G.Clock.totalMinutes));
  G.ctx.Math.random = random;
  check(settled.length === 40 && G.Restaurants.seated(room(G, "restaurant")) === 40, `${settled.length} of 48 have a place for dinner, and ${G.Restaurants.seated(room(G, "restaurant"))} are counted`);
  let most = 0;
  while (G.Clock.hour < 22.5) {
    G.run(1);
    most = Math.max(most, people.filter((p) => p.state === "eating").length);
  }
  check(most > 20 && most <= 40, `${most} at dinner at once`);

  // Home after their dinner time: the film doesn't send them out to eat at 10:30pm.
  const H = evening({ hour: 20 });
  const condo = H.settle("condo", 5, 24);
  for (const p of condo) Object.assign(p, { returnAt: 16.5 * 60, dinnerAt: 18.5 * 60, dinnerMinutes: 60 });
  H.runTo(1, 23.5);
  check(H.came().resident === 3 && !condo.some((p) => p.lateDinner || p.dinnerDay === 1), "the late film gave somebody a dinner they'd missed");

  // The theatre is knocked down at 7:55pm, with a film on and their dinner time going by.
  const D = showingTower({ hour: 17 });
  D.goToFilms();
  const home = D.settle("condo", 5, 24);
  for (const p of home) Object.assign(p, { returnAt: 16.5 * 60, dinnerAt: 19 * 60, dinnerMinutes: 60 });
  D.runTo(1, 19.92);
  check(home.every((p) => p.state === "watching"), "the test needs them all at the film");
  build(D, D.World.demolishAt(1, 30), "demolishing the theatre");
  D.runTo(1, 21);
  check(home.every((p) => p.dinnerDay === 1), "a film cut short cost somebody their dinner");
});

test("one evening out each: a film or the arcade, never both", () => {
  const G = showingTower({ hour: 16 });
  build(G, G.World.placeRoom("arcade", 1, 4), "an arcade");
  const arcade = room(G, "arcade");
  G.Arcades.isFullForVisitors = () => true;
  const people = [];
  for (let f = 3; f <= 12; f++) people.push(...G.settle("sewing", f, 24), ...G.settle("sewing", f, 32), ...G.settle("condo", f, 40), ...G.settle("single", f, 56, 0));
  G.homeAll(people);
  const films = new Set();
  const games = new Set();
  for (let day = 1; day < 4; day++) {
    films.clear();
    games.clear();
    while (G.Clock.totalMinutes < day * 1440 + 23.9 * 60) {
      G.run(0.5);
      for (const p of people) {
        if (p.filmRoom) films.add(p);
        if (p.arcadeRoom) games.add(p);
      }
    }
    check(films.size > 8 && games.size > 8, `on day ${day} ${films.size} saw a film and ${games.size} played`);
    check(![...films].some((p) => games.has(p)), `on day ${day} someone did both`);
  }
  check(G.Arcades.playedToday(arcade).maker > 0, "no makers played");
  // A theatre that opens on an evening already planned waits until tomorrow.
  const H = showingTower({ hour: 19 });
  H.goToFilms({ late: true });
  const [p] = H.settle("condo", 5, 24);
  p.arcadeDay = 1;
  H.runTo(1, 20.6);
  check(p.filmDay === 1 && !filmFields(p).length, "someone who'd thought about the arcade went to a film as well");
});

test("demolition, a cut-off way, a stuck elevator, moving out and being hurt: the film's off, and nobody is stranded", () => {
  const busy = (at) => {
    const G = showingTower({ hour: 17, visitors: true, at });
    G.goToFilms();
    const people = [...G.settle("condo", 5, 24), ...G.settle("condo", 6, 24), ...G.settle("single", 7, 24, 20), ...G.settle("sewing", 8, 24)];
    G.homeAll(people);
    for (const p of people) if (p.role === "maker") p.leaveAt = 17.4 * 60;
    until(G, 200, () => people.some((p) => p.state === "watching") && people.some((p) => p.route && p.target === "film") && G.inFilm().some((p) => p.role === "shopper"));
    check(people.some((p) => p.state === "watching") && people.some((p) => p.route && p.target === "film"), "the test needs people both there and on the way");
    return { G, people };
  };
  const allHome = (G, people, what) => {
    G.runTo(1, 23.9);
    // (A guest the trip wore out may have checked out.)
    const lost = people.filter((p) => (p.role !== "guest" || G.People.list.includes(p)) && p.state !== (p.role === "maker" ? "offsite" : "inRoom") || filmFields(p).length);
    check(!lost.length, `${what}: ${lost.map((p) => `${p.role} ${p.state} ${filmFields(p)}`)}`);
    check(!G.People.list.some((p) => p.role === "shopper" || p.state === "watching"), `${what}: someone is still in the tower`);
  };
  {
    const { G, people } = busy();
    const before = people.map((p) => p.stress);
    build(G, G.World.demolishAt(2, 30), "demolishing the theatre");
    check(!people.some((p) => p.filmRoom || p.state === "watching"), "someone is still at a theatre that's gone");
    check(!G.People.list.some((p) => p.role === "shopper"), "a demolished theatre left its visitors");
    allHome(G, people, "demolished");
    check(people.every((p, i) => p.stress > before[i] - 8), "a film cut short still took 40 stress off");
    G.runTo(2, 23.9);
    check(!people.some((p) => filmFields(p).length), "a demolished theatre is still on someone's mind a day later");
  }
  {
    // Halfway through the film.
    const { G, people } = busy();
    G.runTo(1, 19);
    const watching = people.filter((p) => p.state === "watching");
    const before = watching.map((p) => p.stress);
    build(G, G.World.demolishAt(1, 30), "demolishing the theatre");
    check(watching.length > 3 && watching.every((p, i) => p.stress === before[i]), "half a film took stress off");
    allHome(G, people, "demolished during the film");
  }
  {
    // No elevator or stairs: those inside see the film, and find a way home once there is one.
    const { G, people } = busy();
    build(G, G.World.demolishAt(3, 20), "demolishing the elevator");
    G.runTo(1, 20.25);
    check(!people.some((p) => p.state === "watching" || p.filmRoom), "someone is stuck at the film");
    build(G, G.World.placeTransit("elevator", 20, -1, 12), "the elevator again");
    allHome(G, people, "cut off and joined up again");
  }
  {
    // A gap in the floor beside it, with people on the way.
    const { G, people } = busy([1, 44]);
    const late = people.filter((p) => p.route && p.target === "film" && p.x < 33); // not across it yet
    const causes = (p) => (p.stressCauses || []).reduce((sum, day) => sum + (day.noRoute || 0), 0);
    build(G, G.World.demolishAt(1, 34), "a gap in the floor");
    check(late.length > 0 && !late.some((p) => p.filmRoom) && !late.some(causes), "someone cut off from a film didn't just turn back");
    build(G, G.World.buildFloorRun(1, 34, 34), "the gap");
    allHome(G, people, "cut off on the way");
  }
  {
    // A stuck elevator, until past midnight.
    const { G, people } = busy();
    until(G, 200, () => people.some((q) => q.state === "riding" && q.target === "film"));
    G.Incidents.startsAt = 0;
    G.Incidents.rolledDay = 1;
    G.Incidents.kindsFrom = Object.fromEntries(Object.keys(G.Incidents.kinds).map((k) => [k, 0]));
    G.Incidents.start("stuckElevator", G.World.transit.find((t) => t.kind === "elevator"));
    const held = people.filter((p) => p.state === "riding" && p.target === "film");
    check(held.length > 0, "the test needs someone stuck on the way to a film");
    G.runTo(1, 18.8);
    check(!held.some((p) => p.filmRoom && p.state !== "watching"), "someone still has a seat for a film they missed");
    G.runTo(2, 1);
    check(people.every((p) => (p.state === "inRoom" || p.state === "offsite") && !filmFields(p).length), "a stuck elevator left someone stranded");
  }
  for (const when of ["watching", "on the way"]) {
    for (const [type, floor] of [["single", 7], ["condo", 5], ["sewing", 6]]) {
      const G = showingTower({ hour: 17 });
      G.goToFilms();
      const people = G.settle(type, floor, 24, 30);
      G.homeAll(people);
      until(G, 300, () => people.some((p) => (when === "watching" ? p.state === "watching" : p.route && p.target === "film" && p.state !== "riding")));
      const home = people[0].room;
      if (type === "single") G.Hotels.endStay(home, people, "Checked out early");
      else G.Economy.moveOut(home);
      check(!G.People.list.some((p) => p.filmRoom), `a seat is kept for someone moving out of a ${type}`);
      G.run(90);
      check(!G.People.list.some((p) => people.includes(p)), `someone who left a ${type} while ${when} is still in the tower`);
    }
  }
  const G = showingTower({ hour: 16 });
  G.goToFilms();
  const people = [...G.settle("condo", 5, 24), ...G.settle("sewing", 6, 24)];
  G.homeAll(people);
  for (const p of people) p.hurtUntil = 3 * 1440;
  G.runTo(1, 21);
  check(G.came().resident + G.came().maker === 0 && !G.inFilm().length, "someone hurt went to a film");
});

test("everyone at, on the way to or planning a film saves and reloads to play on the same, and damaged ones don't load", () => {
  const plain = theatreTower({ hour: 16 });
  plain.settle("condo", 5, 24);
  plain.settle("sewing", 6, 24);
  // With no theatre, no film is thought of and no dice are rolled for one.
  let rolls = 0;
  const { random } = plain.ctx.Math;
  for (const plan of ["planAfterWork", "planEvening"]) {
    const original = plain.MovieTheatres[plan].bind(plain.MovieTheatres);
    plain.MovieTheatres[plan] = (...args) => {
      plain.ctx.Math.random = () => rolls++ && random();
      original(...args);
      plain.ctx.Math.random = random;
    };
  }
  plain.runTo(1, 23);
  check(rolls === 0 && !/film|"came"|ticket/.test(plain.SaveGame.exportText()), `a tower with no theatre rolled ${rolls} dice for one, or saves something about it`);

  const G = showingTower({ hour: 16, visitors: true });
  G.goToFilms();
  const people = [...G.settle("sewing", 4, 24), ...G.settle("condo", 5, 24), ...G.settle("condo", 6, 24), ...G.settle("single", 7, 24, 0)];
  for (const p of people) if (p.role === "resident") Object.assign(p, { returnAt: 16.5 * 60, dinnerAt: 19 * 60 });
  people[0].leaveAt = 16.6 * 60;
  const reload = (what) => {
    const text = G.SaveGame.exportText();
    const A = newGame();
    check(A.SaveGame.load(text), `a save ${what} didn't load`);
    check(sameSave(A.SaveGame.exportText()) === sameSave(text), `a save ${what} saves differently once loaded`);
    A.reseed(42);
    A.run(40);
    const again = newGame();
    again.SaveGame.load(A.SaveGame.exportText());
    again.reseed(7);
    A.reseed(7);
    again.run(150);
    A.run(150);
    check(sameSave(again.SaveGame.exportText()) === sameSave(A.SaveGame.exportText()), `a game saved ${what} drifted`);
    return text;
  };
  const has = (fn, what) => {
    until(G, 400, () => G.People.list.some(fn));
    check(G.People.list.some(fn), `nobody is ${what} to save`);
    return reload(`with someone ${what}`);
  };
  has((p) => p.role === "maker" && p.filmSetOff !== undefined && G.Clock.minuteOfDay > p.leaveAt, "waiting at work for the doors");
  has((p) => p.role === "maker" && p.route && p.target === "film", "on the way from work");
  has((p) => p.role === "resident" && p.filmSetOff !== undefined, "planning a film");
  has((p) => p.role === "resident" && p.route && p.target === "film", "on the way from home");
  has((p) => p.role === "resident" && p.state === "watching" && G.Clock.hour < 18, "waiting in the foyer");
  const good = JSON.parse(has((p) => p.state === "watching" && G.Clock.hour > 19.6, "watching, with the next crowd gathering"));
  has((p) => p.lateDinner, "having a late dinner");
  check(good.version === JSON.parse(plain.SaveGame.exportText()).version, "the save's version changed");
  const theatre = (d) => d.world.rooms.find((r) => r.type === "movieTheatre");
  check(theatre(good).till > 0 && theatre(good).came.visitor > 0, "the day's takings and audience aren't in the save");
  const viewer = (d) => d.people.list.find((p) => p.filmRoomId !== undefined);
  const visitor = (d) => d.people.list.find((p) => p.role === "shopper" && p.filmStart !== undefined);
  for (const [what, damage] of Object.entries({
    "someone at a film in a condo": (d) => (viewer(d).filmRoomId = d.world.rooms.find((r) => r.type === "condo").id),
    "someone at no theatre at all": (d) => (viewer(d).filmRoomId = 99999),
    "someone with no seat": (d) => delete viewer(d).filmSeat,
    "someone in seat 100 of 0 to 99": (d) => (viewer(d).filmSeat = 100),
    "a showing at no time": (d) => (viewer(d).filmStart = 1440 + 1000),
    "a showing next week": (d) => (viewer(d).filmStart += 7 * 1440),
    "a visitor to no showing": (d) => delete visitor(d).filmStart,
    "a ticket that's a word": (d) => (visitor(d).ticket = "free"),
    "takings that aren't a number": (d) => (theatre(d).till = "lots"),
    "a damaged count": (d) => (theatre(d).came.maker = -1),
  })) {
    const d = structuredClone(good);
    damage(d);
    check(!newGame().SaveGame.parse(JSON.stringify(d), true), `a save with ${what} loaded`);
  }
});

test("a day at the pictures in the day-61 and day-85 towers: people come, and nobody is left in the theatre", () => {
  for (const [name, tile, stairs] of [["day-61", -24, []], ["day-85", 44, [64]]]) {
    const G = newGame();
    check(G.SaveGame.load(fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8")), `${name} didn't load`);
    G.Ratings.stars = 4;
    G.money(1e8);
    for (const floor of [1, 2]) {
      for (const at of stairs) build(G, G.World.demolishAt(floor, at), "demolishing stairs");
      for (let t = tile; t < tile + 24; t++) while (G.World.roomAt(floor, t) || G.World.transitAt(floor, t)) build(G, G.World.demolishAt(floor, t), "clearing the way");
    }
    build(G, G.World.placeRoom("movieTheatre", 1, tile), `a movie theatre in ${name}`);
    let day = G.Clock.day + 1;
    while (day % 7 >= 5) day++; // a weekday, for the makers
    G.runTo(day, 23.75);
    const theatre = room(G, "movieTheatre");
    const came = G.MovieTheatres.cameToday(theatre);
    check(came.maker >= 10 && came.visitor >= 60, `in ${name}, ${JSON.stringify(came)} came`);
    check(!G.People.list.some((p) => p.filmRoom || p.state === "watching" || (p.role === "shopper" && p.room === theatre)), `someone is still at ${name}'s theatre at 11:45pm`);
    check(theatre.till > 2000 && theatre.till < 6000, `${name}'s theatre took ${theatre.till}`);
  }
});

test("a Movie Theatre's tooltip: what's on, seats, who came, the money, who could come, and a warning if hardly anybody can", () => {
  const G = showingTower({ hour: 12 });
  const M = G.MovieTheatres;
  const title = M.film().title;
  let text = M.describe(G.theatre);
  check(text === `Movie Theatre on 2F and 3F · this week's film: “${title}” · next showing at 6:15pm, doors open at 5pm · came today: 0 makers, 0 residents, 0 guests and 0 visitors · visitors paid $0 today, towards $25,000 a day to run · ` +
    "near enough to come: 0 makers on the way home, 0 residents and 0 guests · the way in is on 2F · soundproofed, so no noise", `at noon: "${text}"`);
  check(M.warnings(G.theatre).length === 1 && /^Nobody who lives, works or stays here is near enough/.test(M.warnings(G.theatre)[0]), `with nobody about: ${M.warnings(G.theatre)}`);
  G.goToFilms();
  const makers = [...G.settle("sewing", 5, 24), ...G.settle("sewing", 6, 24)];
  for (const p of makers) p.leaveAt = 17 * 60;
  check(/^Hardly anybody \(4 people\)/.test(M.warnings(G.theatre)[0]), `with 4: ${M.warnings(G.theatre)}`);
  const plan = M.describePlan({ floor: 1, tileStart: 24 });
  check(/^Movie Theatre: \$1,500,000 · 2F and 3F, with the way in on 2F · \$25,000 a day to run, less ticket sales · near enough to come: 4 makers on the way home, 0 residents and 0 guests\. Hardly anybody \(4 people\)/.test(plan), `aiming one: "${plan}"`);
  until(G, 400, () => makers.some((p) => p.state === "watching") && makers.some((p) => p.route && p.target === "film"));
  check(/doors open for the 6:15pm showing: \d of 100 seats taken, \d kept for people on their way · next showing at 8:45pm, doors open at 7:30pm/.test(M.describe(G.theatre)), `gathering: "${M.describe(G.theatre)}"`);
  G.runTo(1, 19);
  check(/showing now, until 8pm: 4 of 100 seats taken · next showing at 8:45pm/.test(M.describe(G.theatre)) && /came today: 4 makers,/.test(M.describe(G.theatre)), `showing: "${M.describe(G.theatre)}"`);
  G.runTo(1, 19.75);
  check(/showing now, until 8pm: 4 of 100 seats taken · doors open for the 8:45pm showing: 0 of 100 seats taken/.test(M.describe(G.theatre)), `both: "${M.describe(G.theatre)}"`);
  G.runTo(1, 22.6);
  check(/no more showings today: tomorrow at 6:15pm and 8:45pm/.test(M.describe(G.theatre)), `after: "${M.describe(G.theatre)}"`);
  Object.assign(G.theatre, { till: 300, takenYesterday: 4900 });
  check(/visitors paid \$300 today \(yesterday \$4,900\), towards \$25,000/.test(M.describe(G.theatre)), "the money is wrong");
  for (let f = 7; f <= 12; f++) G.settle("condo", f, 24);
  check(!M.warnings(G.theatre).length, `with plenty about: ${M.warnings(G.theatre)}`);
  check(!/closed|undefined|NaN/.test(M.describe(G.theatre)), "it says it's closed");
});

// --- Scrap Basket, the quilt game (quilt.js) -----------------------------------

// A quilt with these squares already sewn: the bottom rows, as many as are
// given, a letter a square ("f", "d", "s", "c", or "." for a gap).
function quiltWith(rows, patch = {}) {
  const G = newGame();
  const quilt = G.Quilts.start(1);
  quilt.cells = [...rows.join("").padStart(144, ".")];
  quilt.patch = { ...G.Quilts.inTray({ shape: "hem", fabric: "flowers", ...patch }), ...patch };
  return { G, Q: G.Quilts, quilt, rows: () => quilt.cells.join("").match(/.{12}/g) };
}
const ROW = { f: "f".repeat(12), gap: ".".repeat(12) };

test("Scrap Basket: eight shapes of 2 to 5 squares, each its own mirror image, in four fabrics", () => {
  const G = newGame();
  const shapes = Object.keys(G.QUILT_SHAPES);
  check(shapes.length === 8 && Object.keys(G.QUILT_FABRICS).length === 4, `${shapes.length} shapes in ${Object.keys(G.QUILT_FABRICS).length} fabrics`);
  const look = (squares) => {
    const left = Math.min(...squares.map(([c]) => c));
    const top = Math.min(...squares.map(([, r]) => r));
    return squares.map(([c, r]) => `${c - left},${r - top}`).sort().join(" ");
  };
  for (const shape of shapes) {
    const turns = G.QUILT_TURNS[shape];
    check(turns.every((t) => t.length >= 2 && t.length <= 5 && t.length === turns[0].length), `a ${shape} has ${turns.map((t) => t.length)} squares`);
    check(turns.some((t) => look(t) === look(turns[0].map(([c, r]) => [-c, r]))), `a ${shape} can't be matched by its mirror image`);
  }
  // All of them turn up, in every fabric.
  const seen = new Set();
  G.Quilts.start(3);
  for (let i = 0; i < 500; i++) {
    const { shape, fabric } = G.Quilts._pick();
    seen.add(shape).add(fabric);
  }
  check(seen.size === 12, `only ${[...seen]} turned up in 500 patches`);
});

test("Scrap Basket: patches slide, turn, lower and drop, and stay inside the quilt", () => {
  const { Q, quilt, rows } = quiltWith([], { shape: "elbow", fabric: "dots" });
  const next = { ...quilt.next };
  while (Q.slide(-1));
  check(Math.min(...Q.squaresOf(quilt.patch).map(([c]) => c)) === 0, "a patch doesn't slide to the left edge and stop");
  while (Q.slide(1));
  check(Math.max(...Q.squaresOf(quilt.patch).map(([c]) => c)) === 11, "a patch doesn't slide to the right edge and stop");
  const start = JSON.stringify(quilt.patch);
  for (let i = 0; i < 4; i++) check(Q.turn(), "a patch won't turn in the tray");
  check(JSON.stringify(quilt.patch) === start, "four turns don't bring a patch back to where it was");
  check(Q.lower() && quilt.patch.row === -2, "a patch doesn't lower a row");
  check(Q.drop(), "a patch won't drop");
  check(rows()[10].endsWith("d.") && rows()[11].endsWith("dd"), `an elbow dropped at the right left ${rows().slice(10)}`);
  check(quilt.sewn === 1 && quilt.patch.shape === next.shape && quilt.patch.fabric === next.fabric && quilt.patch.row === -3, "the next patch isn't the one that was shown, in the tray");

  // Upright against the wall, a band budges over to turn.
  const wall = quiltWith([], { shape: "band" });
  wall.Q.turn();
  while (wall.Q.slide(-1));
  check(wall.Q.turn() && Math.min(...wall.Q.squaresOf(wall.quilt.patch).map(([c]) => c)) === 0, "a band won't turn beside the edge");
});

test("Scrap Basket: a patch can slide under an overhang, and one that would stick out goes back to the tray", () => {
  // The bottom row is open under two squares on the left.
  const { Q, quilt, rows } = quiltWith(["fff.........", "............"], { shape: "hem", fabric: "checks" });
  for (let i = 0; i < 14; i++) Q.lower();
  check(!Q.lower(), "a patch lowers through the bottom");
  while (Q.slide(-1));
  check(Q.drop() && rows()[11] === "cc..........", `under the overhang: ${rows()[11]}`);

  // All but full: an upright band would stick out in the middle, but not at the right.
  const full = quiltWith([".........fff", ...Array(11).fill("fffffffff...")].map((row, i) => (i ? row : "ffffffff....")), { shape: "band", turn: 1 });
  const before = full.quilt.cells.join("");
  check(!full.Q.drop() && full.quilt.cells.join("") === before && full.quilt.patch.row === -3 && full.quilt.phase === "sewing", "a patch that sticks out was sewn, or lost");
  // Left to drift, it does the same, however long it's left.
  full.Q.advance(60000);
  check(full.quilt.cells.join("") === before && full.quilt.phase === "sewing", "left alone, a patch that sticks out was sewn");
  while (full.Q.slide(1));
  check(full.Q.drop() && full.quilt.cells.join("") !== before, "it couldn't be sewn where there is room");
});

test("Scrap Basket: patches drift a little quicker as you go, and wait if you take your time", () => {
  const { Q, quilt } = quiltWith([], { shape: "elbow" });
  const first = Q.driftMs();
  check(!Q.advance(first - 1) && quilt.patch.row === -3 && Q.advance(1) && quilt.patch.row === -2, "a patch doesn't drift down a row on time");
  quilt.sewn = 10;
  const later = Q.driftMs();
  quilt.sewn = 500;
  check(later < first && Q.driftMs() === newGame().QUILT_QUICKEST_MS && first / Q.driftMs() < 2, `it drifts a row in ${first}ms, then ${later}, then ${Q.driftMs()}`);
  quilt.sewn = 0;
  Q.advance(first * 12);
  check(quilt.patch.row === 10 && quilt.sewn === 0, "a patch is sewn before it has rested");
  Q.advance(800);
  Q.slide(1); // still being placed, so it rests afresh
  Q.advance(800);
  check(quilt.sewn === 0, "a patch still being moved was sewn");
  Q.advance(100);
  check(quilt.sewn === 1 && quilt.patch.row === -3, "a patch that has rested isn't sewn");

  Q.noHurry = true;
  const still = JSON.stringify(quilt);
  check(!Q.advance(1e7) && JSON.stringify(quilt) === still, "a patch didn't wait for someone taking their time");
  check(Q.drop() && quilt.sewn === 2, "it won't drop when they're ready");
});

test("Scrap Basket: the score, line by line", () => {
  const G = newGame();
  const score = (rows) => G.quiltScore(rows.join("").padStart(144, "."));
  const points = (s) => s.lines.map((l) => `${l.what} ${l.count}=${l.points}`).join(", ");
  const empty = score([]);
  check(empty.total === 0 && empty.matching === 0 && !empty.balanced, `an empty quilt scores ${points(empty)}: gaps mustn't match`);
  // Two blocks on the left: one all flowers, one mixed. Nothing opposite.
  let s = score(["fffffd......", "ffffff......", "ffffff......"]);
  check(points(s) === "stitched 2=40, oneFabric 1=20, matching 0=0, covered 0=0" && s.total === 60, `two blocks: ${points(s)}`);
  // One pair matches, one pair doesn't, and one square faces a gap.
  s = score(["fds.......cf"]);
  check(points(s) === "stitched 0=0, oneFabric 0=0, matching 2=2, covered 0=0", `a pair matching: ${points(s)}`);
  // Covered, every row the same from both ends, in blocks of one fabric.
  s = score(Array(12).fill("fffdddddd" + "fff"));
  check(points(s) === "stitched 16=320, oneFabric 16=320, matching 144=144, covered 1=100" && s.total === 884 && s.balanced && s.covered, `a perfect quilt: ${points(s)}`);
  // One square out of place spoils the pair, its block, and the balance.
  s = score(["dffdddddd" + "fff", ...Array(11).fill("fffdddddd" + "fff")]);
  check(points(s) === "stitched 16=320, oneFabric 15=300, matching 142=142, covered 1=100" && !s.balanced, `one square out: ${points(s)}`);
  // Matching everywhere but for one pair of gaps isn't balanced.
  s = score([".ffdddddd" + "ff.", ...Array(11).fill("fffdddddd" + "fff")]);
  check(s.matching === 142 && !s.balanced && !s.covered, "a quilt with a pair of gaps is balanced");
});

test("Scrap Basket: a stitched block earns a scrap, which mends any gap with its mirror image's fabric", () => {
  // A hem short of a block, bottom left; the other corner is stripes, with a gap.
  const { Q, quilt, rows } = quiltWith(["..f.........", "fff......ss.", "fff......sss"], { shape: "hem", fabric: "flowers" });
  check(Q.scraps() === 0 && !Q.mend(11, 10), "there's a scrap before a block is stitched");
  while (Q.slide(-1));
  Q.drop();
  check(Q.scraps() === 1 && quilt.mended === 0, `stitching a block gave ${Q.scraps()} scraps`);
  quilt.patch = { ...Q.inTray({ shape: "elbow", fabric: "dots" }), row: 3 };
  const [[col, row]] = Q.squaresOf(quilt.patch);
  check(!Q.mend(0, 11) && !Q.mend(col, row) && !Q.mend(-1, 5) && !Q.mend(5, 12) && Q.scraps() === 1, "a scrap was sewn over a square, under the patch, or off the quilt");
  check(Q.mend(11, 10) && rows()[10] === "fff......ssf", `a scrap opposite flowers made ${rows()[10]}`);
  check(Q.scraps() === 0 && !Q.mend(5, 5), "a scrap was used twice");

  // Opposite a gap it takes the fabric its block has most of, and finishing a
  // block with a scrap earns another.
  const two = quiltWith(["ccc...dd....", "ccc...dds...", "ccc...d.s..."]);
  check(two.Q.scraps() === 1 && two.Q.mend(8, 9) && two.rows()[9] === "ccc...ddd...", `a scrap facing a gap made ${two.rows()[9]}`);
  const chain = quiltWith(["ccc...ddd...", "ccc...ddd...", "ccc...d.d..."]);
  check(chain.Q.mend(7, 11) && chain.Q.scraps() === 1, "stitching a block with a scrap didn't earn another");
});

test("Scrap Basket: a quilt ends when it's covered, out of room or finished, and is always scored", () => {
  // Covered by its last patch.
  const last = quiltWith(["ffffffffff..", ...Array(11).fill(ROW.f)], { shape: "hem", fabric: "flowers" });
  while (last.Q.slide(1));
  last.Q.drop();
  check(last.quilt.phase === "done" && last.quilt.newBest && last.Q.bestPoints() === 884, `covered, it's ${last.quilt.phase} with ${last.Q.bestPoints()} points`);
  check(!last.Q.drop() && !last.Q.slide(1) && !last.Q.advance(1e6) && !last.Q.mend(0, 0), "a finished quilt can still be changed");

  // No room for what comes next, with scraps to use up: mending, until they're gone.
  const row = "fff.fff.fff.";
  const tight = quiltWith(["...........f", ...Array(11).fill(row)], { shape: "hem", fabric: "dots" });
  tight.quilt.next = { shape: "pleat", fabric: "dots" };
  for (let r = 1; r < 4; r++) for (let c = 3; c < 9; c++) tight.quilt.cells[r * 12 + c] = "f"; // stitches one block
  for (let c = 2; c < 12; c++) tight.quilt.cells[c] = "f";
  tight.quilt.cells[5 * 12 + 7] = "f";
  const scraps = tight.Q.scraps();
  while (tight.Q.slide(-1));
  check(scraps > 0 && tight.Q.drop(), `there are ${scraps} scraps to mend with`);
  check(tight.quilt.phase === "mending" && !tight.quilt.patch && !tight.Q.drop() && !tight.Q.advance(1e6), `with no room left it's ${tight.quilt.phase}`);
  for (let i = 0; i < 200 && tight.quilt.phase === "mending"; i++) {
    const at = tight.quilt.cells.indexOf(".");
    check(tight.Q.mend(at % 12, Math.floor(at / 12)), "a gap couldn't be mended at the end");
  }
  check(tight.quilt.phase === "done" && tight.Q.best !== null, "using the last scrap didn't finish the quilt");

  // Room only under an overhang is room all the same.
  const under = quiltWith(["fffffffffff.", "fffffffff...", "ffffffffffff"].concat(Array(9).fill(ROW.f)), { shape: "band" });
  check(under.Q.hasRoomFor(under.quilt.patch) === false, "a band was said to fit through a hole one square wide");
  const wide = quiltWith(["ffffffffff..", "ffffffff....", "ffffffffffff"].concat(Array(9).fill(ROW.f)), { shape: "hem" });
  check(wide.Q.hasRoomFor(wide.quilt.patch), "a hem was said not to fit where it does");

  // Finish, any time. Only a better one is the new best, and nothing is no best.
  const { Q } = quiltWith([]);
  Q.finish();
  check(Q.current.phase === "done" && Q.best === null, "an empty quilt is hung on the wall");
  const sew = (rows) => {
    Q.start(5).cells = [...rows.join("").padStart(144, ".")];
    Q.finish();
    return Q.current.newBest;
  };
  check(sew(["fff", "fff", "fff"].map((r) => r.padEnd(12, "."))) && Q.bestPoints() === 40, "the first quilt isn't the best");
  check(!sew(["f..........f"]) && Q.bestPoints() === 40, "a worse quilt took the best one's place");
  check(!sew(["ddd", "ddd", "ddd"].map((r) => r.padEnd(12, "."))) && Q.best.includes("f"), "a quilt that only equals the best took its place");
});

// Scrap Basket as a simple quilter plays it: each patch goes where it buries the
// fewest gaps, as low as it can, beside its own fabric; scraps mend buried gaps, in
// the block nearest done. It moves as a player does.
function sewQuilt(G, { balance = false } = {}) {
  const Q = G.Quilts;
  const quilt = Q.current;
  const at = (col, row) => quilt.cells[row * 12 + col];
  const left = (col, row) => {
    let gaps = 0;
    for (let r = row - (row % 3), i = 0; i < 9; i++) if (at(col - (col % 3) + (i % 3), r + Math.floor(i / 3)) === ".") gaps++;
    return gaps;
  };
  // For one that tries for balance: where the second of a pair would match the first.
  const key = (squares) => squares.map(String).sort().join(" ");
  let twin = null;
  for (let goes = 0; quilt.phase !== "done"; goes++) {
    if (goes > 400) throw new Error("a quilt never finished");
    let gap = null;
    if (Q.scraps() > 0) {
      for (let row = 0; row < 12; row++) for (let col = 0; col < 12; col++) {
        const buried = quilt.phase === "mending" || (row > 0 && at(col, row - 1) !== ".");
        if (buried && Q.canMend(col, row) && (!gap || left(col, row) < left(...gap))) gap = [col, row];
      }
    }
    if (gap) {
      Q.mend(...gap);
      continue;
    }
    let best = null;
    for (let turn = 0; turn < 4; turn++) for (let col = -1; col < 12; col++) {
      const from = { ...Q.inTray(quilt.patch), turn, col };
      if (!Q.fits(from)) continue;
      const landed = Q.landing(from);
      if (Q.sticksOut(landed)) continue;
      const squares = Q.squaresOf(landed);
      let cost = 0;
      if (balance && twin) cost -= key(squares) === twin ? 1000 : 0;
      else if (balance && squares.some(([c]) => c > 5)) cost += 500;
      for (const [c, r] of squares) {
        cost += (12 - r) * 0.5;
        for (let under = r + 1; under < 12 && at(c, under) === "." && !squares.some(([a, b]) => a === c && b === under); under++) cost += 12;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1]]) if (r + dr < 12 && at(c + dc, r + dr) === G.QUILT_FABRICS[landed.fabric]) cost -= 0.4;
      }
      if (!best || cost < best.cost) best = { cost, turn, col };
    }
    if (!best) { // only room under an overhang
      Q.finish();
      break;
    }
    while (quilt.patch.turn !== best.turn) Q.turn();
    while (quilt.patch.col !== best.col) if (!Q.slide(Math.sign(best.col - quilt.patch.col))) throw new Error("a patch got stuck in the tray");
    twin = quilt.sewn % 2 ? null : key(Q.squaresOf(Q.landing(quilt.patch)).map(([c, r]) => [11 - c, r]));
    if (!Q.drop()) throw new Error("a patch wouldn't drop where it should");
  }
  return { ...G.quiltScore(quilt.cells), sewn: quilt.sewn, mended: quilt.mended, gaps: quilt.cells.filter((c) => c === ".").length };
}

test("Scrap Basket: a simple quilter finishes 300 quilts, some of them covered", () => {
  const G = newGame();
  const quilts = [];
  let best = 0;
  for (let seed = 1; seed <= 300; seed++) {
    G.Quilts.start(seed);
    const quilt = sewQuilt(G);
    best = Math.max(best, quilt.total);
    check(quilt.mended <= quilt.stitched, `quilt ${seed} used ${quilt.mended} scraps from ${quilt.stitched} blocks`);
    quilts.push(quilt);
  }
  check(G.Quilts.bestPoints() === best, `the best is ${G.Quilts.bestPoints()}, not ${best}`);
  const middle = (what) => [30, 150, 269].map((i) => quilts.map((q) => q[what]).sort((a, b) => a - b)[i]).join("/");
  const covered = quilts.filter((q) => q.covered).length / 3;
  console.log(`    covered ${covered.toFixed(0)}%; lowest/typical/highest of the middle 8 in 10: ${["total", "sewn", "stitched", "mended", "gaps"].map((w) => `${w} ${middle(w)}`).join(", ")}`);
  check(covered > 10 && covered < 70, `it covered ${covered.toFixed(0)}% of them: a whole quilt should be a treat, but not a fluke`);
});

test("Scrap Basket: patches come in pairs, so a balanced quilt can be made", () => {
  const G = newGame();
  const Q = G.Quilts;
  const quilt = Q.start(5);
  const firsts = new Set();
  for (let pair = 0; pair < 4; pair++) {
    const first = `${quilt.patch.shape} ${quilt.patch.fabric}`;
    firsts.add(first);
    check(`${quilt.next.shape} ${quilt.next.fabric}` === first, `after the first of a pair (${first}) comes ${quilt.next.shape} ${quilt.next.fabric}`);
    while (Q.slide(pair % 2 ? 1 : -1)); // so there's room for them all
    check(Q.drop(), "the first of a pair wouldn't drop");
    Q.restore(Q.parse(JSON.parse(JSON.stringify(Q.snapshot())))); // halfway through a pair
    Object.assign(quilt, Q.current);
    Q.current = quilt;
    check(`${quilt.patch.shape} ${quilt.patch.fabric}` === first, "the second of a pair isn't the same as the first");
    check(Q.drop(), "the second of a pair wouldn't drop");
  }
  check(firsts.size > 1, "every pair is the same");

  const quilts = [];
  for (let seed = 1; seed <= 300; seed++) {
    Q.start(seed);
    quilts.push(sewQuilt(G, { balance: true }));
  }
  const ribbons = quilts.filter((q) => q.balanced).length / 3;
  const matching = quilts.map((q) => q.matching).sort((a, b) => a - b);
  console.log(`    trying for balance: gold ribbon ${ribbons.toFixed(0)}%, ${matching[150]} squares typically match`);
  check(ribbons > 3 && ribbons < 40, `it was balanced ${ribbons.toFixed(0)}% of the time: a ribbon should be hard to get, but not out of reach`);
});

test("Scrap Basket: playing it changes nothing in the tower", () => {
  const play = (quilts) => {
    const G = shopTower();
    build(G, G.World.placeRoom("condo", 2, 0), "a condo");
    G.run(60);
    for (let i = 0; i < 6; i++) {
      if (quilts) {
        G.Quilts.start();
        G.Quilts.advance(5000);
        sewQuilt(G);
      }
      G.run(120);
    }
    return JSON.parse(sameSave(G.SaveGame.exportText()));
  };
  const [without, withQuilts] = [play(false), play(true)];
  check(!("quilts" in without) && withQuilts.quilts.best, "the save with quilts has none, or the one without has some");
  delete withQuilts.quilts;
  check(JSON.stringify(withQuilts) === JSON.stringify(without), "the tower went differently with quilts being made");
});

test("Scrap Basket: the best quilt, the one in progress and taking your time are saved", () => {
  const G = newGame();
  check(!/quilt/.test(G.SaveGame.exportText()), "a tower where nobody has played saves something about quilts");
  const reload = (what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    H.Quilts.start(99); // another tower's, to be replaced
    H.Quilts.best = "f".repeat(144);
    H.Quilts.noHurry = true;
    check(H.SaveGame.load(text) && sameSave(H.SaveGame.exportText()) === sameSave(text), `${what}, it doesn't save back the same`);
    return H;
  };
  let H = reload("with no quilts");
  check(H.Quilts.best === null && H.Quilts.current === null && !H.Quilts.noHurry, "the last tower's quilts came along to the next");
  G.Quilts.noHurry = true;
  check(reload("taking your time").Quilts.noHurry, "taking your time isn't saved");
  G.Quilts.noHurry = false;

  // Left halfway down, it comes back exactly as it was, and plays on the same.
  G.Quilts.start(11);
  sewQuilt(G);
  const best = G.Quilts.best;
  check(reload("with a finished quilt").Quilts.best === best, "the best quilt isn't saved");
  G.Quilts.start(12);
  for (let i = 0; i < 9; i++) {
    G.Quilts.slide(i % 2 ? 2 : -2);
    for (let n = 0; n < i - 4; n++) G.Quilts.slide(-1);
    G.Quilts.drop();
  }
  G.Quilts.turn();
  G.Quilts.advance(3000);
  H = reload("with a quilt in progress");
  check(JSON.stringify(H.Quilts.current) === JSON.stringify(G.Quilts.current), "the quilt in progress came back different");
  sewQuilt(G);
  sewQuilt(H);
  check(JSON.stringify(H.Quilts.current.cells) === JSON.stringify(G.Quilts.current.cells), "the reloaded quilt got different patches");
  check(JSON.parse(G.SaveGame.exportText()).version === 1, "the save's version changed");
  check(JSON.parse(G.SaveGame.exportText()).quilts.current === undefined, "a finished quilt is saved as in progress");

  // With only mending left to do.
  const mending = quiltWith(["fff.........", "fff.........", "fff........."]).quilt;
  mending.sewn = 3;
  Object.assign(mending, { phase: "mending", patch: null, next: null });
  G.Quilts.current = mending;
  H = reload("while mending");
  check(H.Quilts.current.phase === "mending" && H.Quilts.scraps() === 1, "a quilt being mended came back different");

  // Demolishing the arcade keeps them, and the real towers can have some.
  for (const name of ["day-61", "day-85"]) {
    const text = fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8");
    const T = newGame();
    check(T.SaveGame.load(text) && sameSave(T.SaveGame.exportText()) === sameSave(text), `the ${name} save doesn't save back the same`);
  }
  const A = arcadeTower({ hour: 10 });
  A.Quilts.start(4);
  sewQuilt(A);
  A.Quilts.start(5);
  const kept = JSON.stringify(A.Quilts.snapshot());
  const arcade = room(A, "arcade");
  check(A.World.demolishAt(arcade.floor, arcade.tileStart).ok && JSON.stringify(A.Quilts.snapshot()) === kept, "demolishing the arcade lost its quilts");
});

test("Scrap Basket: a damaged quilt is dropped, and the tower and the other quilts still load", () => {
  const G = newGame();
  G.Quilts.start(11);
  sewQuilt(G);
  G.Quilts.start(12);
  for (let i = 0; i < 4; i++) {
    for (let n = 0; n < 6; n++) G.Quilts.slide(i % 2 ? 1 : -1);
    G.Quilts.drop();
  }
  const good = JSON.parse(G.SaveGame.exportText());
  const load = (damage) => {
    const d = structuredClone(good);
    damage(d.quilts, d);
    const H = newGame();
    check(H.SaveGame.load(JSON.stringify(d)), "a save with a damaged quilt didn't load");
    H.SaveGame.exportText();
    return H.Quilts;
  };
  check(load(() => {}).current !== null, "a good quilt was dropped");
  for (const [what, damage] of Object.entries({
    "too few squares": (q) => (q.cells = q.cells.slice(1)),
    "an unknown fabric": (q) => (q.cells = q.cells.replace(/[fdsc]/, "x")),
    "squares in a list": (q) => (q.cells = [...q.cells]),
    "squares from nowhere": (q) => (q.cells = "f".repeat(100) + q.cells.slice(100)),
    "no squares left": (q) => (q.cells = "f".repeat(144)),
    "more scraps used than earned": (q) => (q.mended = 20),
    "a count that isn't one": (q) => (q.sewn = -1),
    "a word for its dice": (q) => (q.dice = "six"),
    "no time": (q) => (q.waited = null),
    "a year of waiting": (q) => (q.waited = 3e10),
    "an unknown shape": (q) => (q.patch.shape = "toString"),
    "an unknown next fabric": (q) => (q.next.fabric = "constructor"),
    "no next patch": (q) => delete q.next,
    "a patch off the side": (q) => (q.patch.col = 40),
    "half a turn": (q) => (q.patch.turn = 0.5),
    "a patch on top of another": (q) => Object.assign(q.patch, { col: 0, row: 10 }),
    "nothing to sew or mend": (q) => { delete q.patch; delete q.next; },
  })) {
    const Q = load((q) => damage(q.current));
    check(Q.current === null, `a quilt with ${what} loaded`);
    check(Q.best === good.quilts.best, `a quilt with ${what} took the best one with it`);
  }
  for (const best of ["f", 12, null, ".".repeat(144), "z".repeat(144)]) {
    const Q = load((q) => (q.best = best));
    check(Q.best === null && Q.current !== null, `a best quilt of ${JSON.stringify(best)} loaded, or took the one in progress with it`);
  }
  for (const quilts of [null, 7, "quilts", []]) {
    const Q = load((q, d) => (d.quilts = quilts));
    check(Q.best === null && Q.current === null && !Q.noHurry, `quilts saved as ${JSON.stringify(quilts)} loaded as something`);
  }
  check(load((q) => (q.noHurry = "yes")).noHurry === false, "taking your time loaded from a word");
});

// --- Below B10, the dungeon adventure (dungeon.js) ------------------------------

// A maker partway down, set up however the test needs it. `put` goes on top of the go.
function dungeonWith(put = {}, { maker = "sewing", G = newGame() } = {}) {
  const go = Object.assign(G.Dungeon.start(maker, 1), { phase: "stairs", doors: null, fight: null, chest: null }, put);
  return { G, D: G.Dungeon, go };
}
const fightWith = (fight) => ({ phase: "fight", fight: { kind: "moth", health: 20, blow: 6, rolled: [4, 3, 2], hits: [true, true, true], again: true, ...fight } });

test("Below B10: a floor's two doors are always different, and its monsters live there", () => {
  const { G, D } = dungeonWith();
  const pairs = {};
  const met = {};
  for (let seed = 1; seed <= 400; seed++) {
    const go = D.start("pottery", seed * 7919);
    check(go.floor === 1 && D.label(1) === "B11" && go.hearts === D.heartsOf("pottery") && go.treasure === 0, "a go doesn't start on B11 with full hearts and no treasure");
    for (let floor = 1; floor < G.DUNGEON_FLOORS; floor++) {
      check(go.phase === "doors" && go.floor === floor && go.doors.length === 2 && go.doors[0].room !== go.doors[1].room, `floor ${floor} has doors ${JSON.stringify(go.doors)}`);
      const rooms = go.doors.map((d) => d.room).sort().join("+");
      pairs[rooms] = (pairs[rooms] ?? 0) + 1;
      for (const { room, kind } of go.doors) if (room === "monster") (met[kind] ??= new Set()).add(floor);
      Object.assign(go, { phase: "stairs", doors: null });
      D.deeper();
    }
    check(go.floor === 10 && D.label(10) === "B20" && go.phase === "fight" && go.fight.kind === "tangle" && go.doors === null, "the Great Tangle isn't waiting on B20");
  }
  check(Object.keys(pairs).length === 3, `the doors were only ever ${JSON.stringify(pairs)}`);
  const kinds = Object.entries(G.DUNGEON_MONSTERS).filter(([kind]) => kind !== "tangle");
  check(kinds.every(([kind, { from, to }]) => met[kind] && Math.min(...met[kind]) === from && Math.max(...met[kind]) === to), "a monster was met on a floor it doesn't live on, or never at all");
  for (let floor = 2; floor < 10; floor++) {
    const [above, here] = [floor - 1, floor].map((f) => D.monster("moth", f));
    check(here.health > above.health && here.blow[0] >= above.blow[0] && here.blow[1] >= above.blow[1] && here.worth > above.worth && D.drawer(floor, 0).worth > D.drawer(floor - 1, 0).worth, `floor ${floor} isn't fiercer and richer than the one above`);
  }
});

test("Below B10: the dice do just what the preview says", () => {
  const { D, go } = dungeonWith(fightWith({}), { maker: "pottery" });
  go.hearts = 10;
  D.setDie(1, false);
  let p = D.preview();
  check(p.hit === 6 && p.block === 3 && p.health === 14 && p.hurt === 3 && p.hearts === 7 && !p.beaten, `4 and 2 hitting, 3 blocking a 6: ${JSON.stringify(p)}`);
  check(go.hearts === 10 && go.fight.health === 20, "looking at the preview changed something");
  D.strike();
  check(go.hearts === 7 && go.fight.health === 14 && go.phase === "fight" && go.fight.hits.every(Boolean), "a round didn't do what the preview said");
  // Blocking more than the blow doesn't help, and blocking with all of them doesn't hit.
  Object.assign(go.fight, { blow: 5, rolled: [6, 6, 6], hits: [false, false, false] });
  p = D.preview();
  check(p.hit === 0 && p.blocked === 5 && p.hurt === 0 && p.hearts === 7 && p.health === 14, `three sixes blocking a 5: ${JSON.stringify(p)}`);
  // A monster that's beaten never lands its blow.
  Object.assign(go, { hearts: 1, treasure: 10 });
  Object.assign(go.fight, { blow: 9, health: 9, rolled: [4, 3, 2], hits: [true, true, true] });
  p = D.preview();
  check(p.beaten && p.hurt === 0 && p.worth === D.monster("moth", 1).worth, `9 to hit with and 9 health left: ${JSON.stringify(p)}`);
  D.strike();
  check(go.phase === "stairs" && go.hearts === 1 && go.treasure === 10 + p.worth && go.fight === null, "beating a monster didn't give its treasure, or it still hurt");
  check(!D.strike() && !D.setDie(0, false) && !D.rollAgain() && !D.openDrawer() && !D.openDoor(0), "there's still something to fight or open on the stairs");

  // Rolling again: once, all three, and the blow stays.
  const again = dungeonWith(fightWith({ hits: [true, false, true] }));
  const dice = again.D.dice;
  check(again.D.rollAgain() && again.D.dice !== dice && again.go.fight.blow === 6 && again.go.fight.hits.every(Boolean), "the dice weren't rolled again");
  const rolled = JSON.stringify(again.go.fight);
  check(!again.D.rollAgain() && JSON.stringify(again.go.fight) === rolled, "the dice can be rolled again twice in a fight");
  again.go.fight.health = 99;
  again.go.hearts = 12;
  again.D.strike();
  check(!again.D.rollAgain(), "a new round lets the dice be rolled again once more");
  check(!again.D.setDie(3, true) && !again.D.setDie(-1, true) && again.go.fight.hits.length === 3, "a fourth die can be set");
});

test("Below B10: what each maker is good at", () => {
  const G = newGame();
  const M = G.DUNGEON_MAKERS;
  check(Object.keys(M).join() === "sewing,pottery,woodwork,jewellery", "the makers aren't the tower's four crafts");
  const beat = (maker, hearts) => {
    const { D, go } = dungeonWith({ ...fightWith({ health: 5 }), hearts }, { maker, G });
    D.strike();
    return go;
  };
  check(beat("sewing", 5).hearts === 5 + M.sewing.patch && beat("sewing", 12).hearts === 12 && beat("pottery", 5).hearts === 5, "only sewing patches up after a fight, and never past full");
  check(G.Dungeon.heartsOf("pottery") === 12 + M.pottery.hearts && G.Dungeon.heartsOf("woodwork") === 12, "only pottery has more hearts");
  // Woodwork's first hit of a fight is harder, whichever round it comes in.
  const { D, go } = dungeonWith(fightWith({ kind: "tangle", health: 36, hits: [false, false, false] }), { maker: "woodwork", G });
  go.floor = 10;
  check(D.preview().hit === 0, "woodwork hits without a die");
  D.strike();
  Object.assign(go.fight, { rolled: [1, 1, 1], hits: [true, false, false] });
  go.hearts = 12;
  check(D.preview().hit === 1 + M.woodwork.harder, `woodwork's first hit, with a 1, is ${D.preview().hit}`);
  D.strike();
  Object.assign(go.fight, { rolled: [1, 1, 1], hits: [true, false, false] });
  check(D.preview().hit === 1, "woodwork's second hit is harder too");
  const worths = (maker) => {
    D.start(maker, 1);
    return [D.monster("moth", 1).worth, D.drawer(6, 1).worth, D.monster("tangle", 10).worth];
  };
  const more = 1 + M.jewellery.richer;
  check(worths("jewellery").join() === worths("sewing").map((n) => Math.round(n * more)).join(), `jewellery finds ${worths("jewellery")} where sewing finds ${worths("sewing")}`);
});

test("Below B10: chests, rests, and the ways a go ends", () => {
  // Every roll of the die, from each drawer.
  const seen = { first: new Set(), later: new Set() };
  for (let seed = 1; seed < 200; seed++) {
    const { D, go } = dungeonWith({ phase: "chest", chest: { opened: seed % 3 }, floor: 5, treasure: 7 });
    D.dice = seed * 7919;
    const { worth, trapOn, hurt } = D.drawer(5, seed % 3);
    const came = D.openDrawer();
    check(came.trap === came.rolled <= trapOn && trapOn === (seed % 3 ? 2 : 1), `a ${came.rolled} on drawer ${(seed % 3) + 1}: ${JSON.stringify(came)}`);
    check(go.treasure === 7 + (came.trap ? 0 : worth) && go.hearts === 12 - (came.trap ? hurt : 0), "a drawer didn't give its treasure, or a trap took some");
    check(go.phase === (came.trap || seed % 3 === 2 ? "stairs" : "chest"), `after ${JSON.stringify(came)} it's ${go.phase}`);
    (seed % 3 ? seen.later : seen.first).add(came.rolled);
  }
  check(seen.first.size === 6 && seen.later.size === 6, "a chest's die doesn't roll every number");
  const left = dungeonWith({ phase: "chest", chest: { opened: 1 }, treasure: 7 });
  check(left.D.leaveChest() && left.go.phase === "stairs" && left.go.treasure === 7, "a chest can't be left alone");

  const rest = dungeonWith({ phase: "doors", doors: [{ room: "rest" }, { room: "chest" }], hearts: 3 });
  check(!rest.D.openDoor(2) && !rest.D.deeper() && !rest.D.goHome(), "there's a third door, or a way past the doors");
  check(rest.D.openDoor(0).healed === rest.G.DUNGEON_REST && rest.go.hearts === 8 && rest.go.phase === "stairs", "a rest doesn't give 5 hearts back");
  Object.assign(rest.go, { phase: "doors", doors: [{ room: "chest" }, { room: "rest" }], hearts: 10 });
  check(rest.D.openDoor(1).healed === 2 && rest.go.hearts === 12, "a rest gives more hearts than there's room for");

  const home = dungeonWith({ floor: 4, treasure: 81 });
  home.D.goHome();
  check(home.go.phase === "over" && home.go.end === "home" && home.go.brought === 81 && home.D.best === 81 && home.go.newBest, "going home doesn't keep all the treasure");
  check(!home.D.deeper() && !home.D.goHome() && !home.D.isGoing(), "a go that's over can go on");
  const again = dungeonWith({ treasure: 81 }, { G: home.G });
  again.D.goHome();
  check(!again.go.newBest, "the same treasure again is a new best");

  const out = dungeonWith({ ...fightWith({ blow: 9 }), hearts: 3, treasure: 81 });
  check(out.D.preview().hearts === 0 && out.D.strike() && out.go.end === "carried" && out.go.brought === 41 && out.D.best === 41, `carried out with ${out.go.brought} of 81`);
  const trap = dungeonWith({ phase: "chest", chest: { opened: 2 }, floor: 9, hearts: 1, treasure: 50 });
  for (trap.D.dice = 1; trap.go.phase !== "over"; ) {
    Object.assign(trap.go, { phase: "chest", chest: { opened: 2 }, treasure: 50 });
    trap.D.openDrawer();
  }
  check(trap.go.end === "carried" && trap.go.brought === 25 && trap.go.hearts === 0, "a trap can't finish anyone off");

  const won = dungeonWith({ ...fightWith({ kind: "tangle", health: 4, blow: 12 }), floor: 10, hearts: 1, treasure: 150 });
  won.D.strike();
  check(won.go.end === "won" && won.go.brought === 150 + won.G.TANGLE_WORTH && won.D.tangles === 1 && won.D.best === 250, "beating the Great Tangle isn't worth 100, or isn't counted");
});

// Below B10 as a sensible robot plays it, by what's on the screen. It rests when it's 4
// hearts down, takes a chest over a monster, and in a fight sets the dice to lose few
// hearts for the harm they do. `home` is the share of its hearts it goes home at.
// With `random`, a roll of somebody else's dice, it does anything at all.
const DICE_WAYS = Array.from({ length: 8 }, (_, n) => [0, 1, 2].map((i) => !!(n & (1 << i))));
function goDown(G, maker, seed, { home = 1 / 3, random = null } = {}) {
  const D = G.Dungeon;
  const go = D.start(maker, seed);
  const full = go.hearts;
  let choices = 1;
  for (; go.phase !== "over"; choices++) {
    if (choices > 500) throw new Error("a go down the dungeon never ended");
    if (go.phase === "doors") {
      const at = (room) => go.doors.findIndex((door) => door.room === room);
      D.openDoor(random ? random(2) : at("rest") >= 0 && go.hearts <= full - 4 ? at("rest") : at("chest") >= 0 ? at("chest") : at("monster"));
    } else if (go.phase === "fight") {
      let best;
      for (;;) {
        best = null;
        for (const hits of random ? [DICE_WAYS[random(8)]] : DICE_WAYS) {
          hits.forEach((hit, i) => D.setDie(i, hit));
          const p = D.preview();
          const cost = p.beaten ? -10 : p.hurt + 0.55 * p.health + (p.hearts === 0 ? 1000 : p.hearts <= 2 ? 3 : 0);
          if (!best || cost < best.cost) best = { cost, hits };
        }
        const usual = Math.max(0, go.fight.blow - 4) + 0.55 * Math.max(0, go.fight.health - 6.5);
        if (!go.fight.again || (random ? random(2) : best.cost <= usual + 1)) break;
        D.rollAgain();
        choices++;
      }
      best.hits.forEach((hit, i) => D.setDie(i, hit));
      D.strike();
    } else if (go.phase === "chest") {
      const { hurt } = D.drawer(go.floor, go.chest.opened);
      if (go.chest.opened && (random ? random(2) : go.hearts <= Math.max(hurt + 1, full * 0.34))) D.leaveChest();
      else D.openDrawer();
    } else if (random ? random(10) === 0 : go.hearts <= full * home) D.goHome();
    else D.deeper();
  }
  return { end: go.end, brought: go.brought, choices };
}

test("Below B10: a sensible robot wins about 1 go in 4, whoever it sends", () => {
  const G = newGame();
  const GOES = 1000;
  const play = (maker, how) => {
    const goes = Array.from({ length: GOES }, (_, i) => goDown(G, maker, i * 7919 + 1, how));
    const share = (end) => (100 * goes.filter((go) => go.end === end).length) / GOES;
    const middle = (what) => goes.reduce((sum, go) => sum + go[what], 0) / GOES;
    return { won: share("won"), home: share("home"), carried: share("carried"), brought: middle("brought"), choices: middle("choices") };
  };
  const line = (name, r) => console.log(`    (${name}: beats the Great Tangle ${r.won.toFixed(0)}%, goes home ${r.home.toFixed(0)}%, carried out ${r.carried.toFixed(0)}%, brings back ${r.brought.toFixed(0)}, ${r.choices.toFixed(0)} choices)`);
  const makers = Object.keys(G.DUNGEON_MAKERS);
  const mean = (rows, what) => rows.reduce((sum, r) => sum + r[what], 0) / rows.length;
  const styles = {};
  for (const [name, home] of [["home at half", 1 / 2], ["home at a third", 1 / 3], ["never home", 0]]) {
    styles[name] = makers.map((maker) => play(maker, { home }));
    styles[name].forEach((r, i) => line(`${makers[i]}, ${name}`, r));
  }
  const sensible = styles["home at a third"];
  const spread = (what) => Math.max(...sensible.map((r) => r[what])) - Math.min(...sensible.map((r) => r[what]));
  check(mean(sensible, "won") > 19 && mean(sensible, "won") < 31, `it wins ${mean(sensible, "won").toFixed(0)}%, not about 1 in 4`);
  check(spread("won") <= 12, `the makers' wins are ${spread("won").toFixed(0)} points apart`); // (10, and a little for luck)
  check(spread("brought") < 0.15 * mean(sensible, "brought"), `the makers' treasure is ${spread("brought").toFixed(0)} apart`);
  const brought = Object.values(styles).map((rows) => mean(rows, "brought"));
  check(Math.max(...brought) < 1.15 * Math.min(...brought), `going home early or pushing on brings back ${brought.map(Math.round)}`);
  let n = 1;
  const random = (sides) => ((n = (n * 1103515245 + 12345) % 2147483648) >> 8) % sides;
  const wild = play("sewing", { random });
  line("anything at all", wild);
  check(wild.won < 3 && wild.brought < 0.6 * mean(sensible, "brought"), "playing at random does nearly as well as choosing");
});

test("Below B10: playing it changes nothing in the tower", () => {
  const play = (goes) => {
    const G = shopTower();
    build(G, G.World.placeRoom("condo", 2, 0), "a condo");
    G.run(60);
    for (let i = 0; i < 6; i++) {
      if (goes) {
        goDown(G, "woodwork", undefined, { home: 0 });
        G.Dungeon.start("pottery");
      }
      G.run(120);
    }
    return JSON.parse(sameSave(G.SaveGame.exportText()));
  };
  const [without, withGoes] = [play(false), play(true)];
  check(!("dungeon" in without) && withGoes.dungeon.go, "the save with a dungeon has none, or the one without has one");
  delete withGoes.dungeon;
  check(JSON.stringify(withGoes) === JSON.stringify(without), "the tower went differently with the dungeon being played");
});

test("Below B10: a go is saved just as it is, dice and all, in every phase", () => {
  const G = newGame();
  const reload = (what) => {
    const text = G.SaveGame.exportText();
    const H = newGame();
    H.Dungeon.start("pottery", 99); // another tower's, to be replaced
    Object.assign(H.Dungeon, { best: 999, tangles: 9 });
    check(H.SaveGame.load(text) && sameSave(H.SaveGame.exportText()) === sameSave(text), `${what}, it doesn't save back the same`);
    return H;
  };
  check(!/dungeon/.test(G.SaveGame.exportText()), "a tower where nobody has played saves something about the dungeon");
  const none = reload("never played").Dungeon;
  check(none.go === null && none.best === 0 && none.tangles === 0 && none.dice === null, "the last tower's dungeon came along to the next");

  const D = G.Dungeon;
  const phases = new Set();
  // From every step of a go the reloaded one meets just the same, to the end.
  const act = (X, step) => {
    const { go } = X.Dungeon;
    if (go.phase === "doors") X.Dungeon.openDoor(step % 2);
    else if (go.phase === "stairs") X.Dungeon.deeper();
    else if (go.phase === "chest") X.Dungeon.openDrawer();
    else if (go.fight.again && step % 3 === 0) X.Dungeon.rollAgain();
    else {
      X.Dungeon.setDie(step % 3, false);
      X.Dungeon.strike();
    }
  };
  for (const seed of [3, 8, 21]) {
    D.start("pottery", seed);
    for (let step = 0; D.isGoing(); step++) {
      D.go.hearts = Math.max(D.go.hearts, step < 40 ? 9 : 1); // to see plenty of it
      if (D.is("fight") && step % 4 === 1) D.setDie(1, false);
      phases.add(D.go.phase);
      const H = reload(`in the ${D.go.phase} phase`);
      check(JSON.stringify(H.Dungeon.go) === JSON.stringify(D.go) && H.Dungeon.dice === D.dice, `a go in the ${D.go.phase} phase came back different`);
      act(G, step);
      act(H, step);
      check(JSON.stringify(H.Dungeon.go) === JSON.stringify(D.go) && H.Dungeon.dice === D.dice, "after a reload the dice rolled differently");
    }
  }
  check(phases.size === 4, `only ${[...phases]} were saved`);
  // Over, it's only the best, the count and the dice; and the next go is the same too.
  Object.assign(D, { best: 123, tangles: 2 });
  const H = reload("with a go over");
  check(H.Dungeon.go === null && H.Dungeon.best === 123 && H.Dungeon.tangles === 2, "the best treasure or the Great Tangles beaten aren't saved");
  check(JSON.stringify(H.Dungeon.start("sewing")) === JSON.stringify(D.start("sewing")), "reloading between goes gives a different dungeon");
  check(JSON.parse(G.SaveGame.exportText()).version === 1, "the save's version changed");

  for (const name of ["day-61", "day-85"]) {
    const text = fs.readFileSync(path.join(ROOT, "tests", "saves", `${name}.json`), "utf8");
    const T = newGame();
    check(T.SaveGame.load(text) && sameSave(T.SaveGame.exportText()) === sameSave(text) && T.Dungeon.dice === null, `the ${name} save doesn't save back the same`);
  }
});

test("Below B10: a damaged go is dropped, and the tower, the best and the count still load", () => {
  const load = (G, damage) => {
    Object.assign(G.Dungeon, { best: 123, tangles: 2 });
    const d = JSON.parse(G.SaveGame.exportText());
    damage(d.dungeon, d);
    const H = newGame();
    check(H.SaveGame.load(JSON.stringify(d)), "a save with a damaged dungeon didn't load");
    H.SaveGame.exportText();
    return H.Dungeon;
  };
  const from = {
    fight: () => dungeonWith({ ...fightWith({ health: 5 }), floor: 2 }).G,
    doors: () => dungeonWith({ phase: "doors", floor: 2, doors: [{ room: "monster", kind: "moth" }, { room: "rest" }] }).G,
    chest: () => dungeonWith({ phase: "chest", chest: { opened: 1 } }).G,
  };
  for (const [phase, make] of Object.entries(from)) check(load(make(), () => {}).go !== null, `a good go in the ${phase} phase was dropped`);
  const damaged = {
    fight: {
      "an unknown maker": (go) => (go.maker = "toString"),
      "no hearts": (go) => (go.hearts = 0),
      "half a heart": (go) => (go.hearts = 2.5),
      "treasure in words": (go) => (go.treasure = "lots"),
      "a floor below the last": (go) => (go.floor = 11),
      "no floor": (go) => delete go.floor,
      "an unknown phase": (go) => (go.phase = "asleep"),
      "a phase that's over": (go) => (go.phase = "over"),
      "no fight": (go) => delete go.fight,
      "an unknown monster": (go) => (go.fight.kind = "constructor"),
      "a monster from another floor": (go) => (go.fight.kind = "knot"),
      "a beaten monster": (go) => (go.fight.health = 0),
      "a blow that isn't one": (go) => (go.fight.blow = -3),
      "a seven": (go) => (go.fight.rolled[0] = 7),
      "two dice": (go) => go.fight.rolled.pop(),
      "a die that's neither": (go) => (go.fight.hits[2] = "hit"),
      "no word on rolling again": (go) => delete go.fight.again,
    },
    doors: {
      "one door": (go) => go.doors.pop(),
      "a strange door": (go) => (go.doors[1].room = "lift"),
      "nobody behind a door": (go) => delete go.doors[0].kind,
      "doors on the last floor": (go) => (go.floor = 10),
    },
    chest: {
      "every drawer open": (go) => (go.chest.opened = 3),
      "no chest": (go) => (go.chest = null),
    },
  };
  for (const [phase, ways] of Object.entries(damaged)) for (const [what, damage] of Object.entries(ways)) {
    const D = load(from[phase](), (d) => damage(d.go));
    check(D.go === null, `a go with ${what} loaded`);
    check(D.best === 123 && D.tangles === 2, `a go with ${what} took the best with it`);
  }
  const lost = load(from.fight(), (d) => (d.dice = "six"));
  check(lost.go === null && lost.best === 123 && lost.dice === 0, "lost dice took the best with them, or left a go without any");
  const odd = load(from.fight(), (d) => Object.assign(d, { best: -4, tangles: "two" }));
  check(odd.best === 0 && odd.tangles === 0 && odd.go !== null, "a damaged best loaded, or took the go with it");
  const many = load(from.fight(), (d) => Object.assign(d.go, { hearts: 999, fight: { ...d.go.fight, health: 999 } }));
  check(many.go.hearts === 12 && many.go.fight.health === many.monster("moth", 2).health, "more hearts or health than there can be were kept");
  for (const dungeon of [null, 7, "dungeon", []]) {
    const D = load(from.fight(), (_, d) => (d.dungeon = dungeon));
    check(D.go === null && D.best === 0 && D.dice === null, `a dungeon saved as ${JSON.stringify(dungeon)} loaded as something`);
  }
});

// --- Run --------------------------------------------------------------------

const PARTS = 24; // enough that the slow tests don't all land on one processor
const started = Date.now();
const seconds = () => ((Date.now() - started) / 1000).toFixed(1);

// How it went, and the exit code that goes with it.
function report(testCount) {
  if (problems) {
    console.error(`\nSimulation tests FAILED (${problems} problem${problems === 1 ? "" : "s"}, ${testCount} tests, ${seconds()}s)`);
    process.exit(1);
  }
  console.log(`\nSimulation tests passed (${testCount} tests, ${checks} checks, ${seconds()}s)`);
}

// Every part in a process of its own, as many at once as there are processors.
// What each says is shown when it's done. Its last line is its count (`TALLY`);
// one that stops before then is a failure too.
const TALLY = "tally:";

async function runAll() {
  const parts = Array.from({ length: PARTS }, (_, i) => `${i + 1}/${PARTS}`);
  let testCount = 0;
  const runPart = (part) => new Promise((resolve) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), part, TALLY]);
    let said = "";
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding("utf8").on("data", (text) => (said += text));
    child.on("close", (code) => {
      const [text, tally] = said.split(TALLY);
      process.stdout.write(text);
      try {
        const counts = JSON.parse(tally);
        testCount += counts.tests;
        checks += counts.checks;
        problems += counts.problems;
      } catch (e) {
        problems++;
        console.error(`    FAIL: part ${part} of the tests stopped early (exit code ${code})`);
      }
      resolve();
    });
  });
  const worker = async () => {
    while (parts.length) await runPart(parts.shift());
  };
  await Promise.all(Array.from({ length: os.availableParallelism() }, worker));
  if (testCount !== tests.length) {
    problems++;
    console.error(`    FAIL: ${testCount} of the ${tests.length} tests ran`);
  }
  report(testCount);
}

function runPart(part, parts) {
  if (!(part >= 1 && part <= parts)) throw new Error(`no such part of the tests: ${process.argv[2]}`);
  const chosen = tests.filter((_, i) => i % parts === part - 1);
  for (const { name, fn } of chosen) {
    console.log(`- ${name}`);
    try {
      fn();
    } catch (e) {
      problems++;
      console.error(`    FAIL: ${e.stack}`);
    }
  }
  if (process.argv[3] === TALLY) console.log(TALLY + JSON.stringify({ tests: chosen.length, checks, problems }));
  else report(chosen.length);
}

if (process.argv[2]) runPart(...process.argv[2].split("/").map(Number));
else await runAll();
