// Below B10, the dungeon adventure in the Arcade (docs/dungeon-game-plan.md): its
// rules. It knows nothing of the screen, the mouse or the keys: dungeonview.js
// draws it and passes on what the player does.
//
// A maker goes down DUNGEON_FLOORS floors, from B11, and comes back with what
// treasure they can. Each floor has two doors, and you can see what's behind
// both: a monster, a chest or a rest, never the same twice. Once the room's
// done you go deeper or go home. On the last floor there are no doors, only the Great Tangle.
//
// A fight goes in rounds. The monster shows how hard it's about to hit, and three
// dice are rolled. Each die either hits for its number or blocks that much of the
// blow. The player hits first, so a monster that's beaten never lands the blow it
// was showing. Once a fight, all three dice can be rolled again. preview()
// says exactly what the dice as they're set would do, and strike() does just that.
//
// A go is always in one of these phases, and waits in it until the player acts:
//   "doors"  — choosing a door;
//   "fight"  — setting the dice of this round;
//   "chest"  — opening another drawer, or leaving it;
//   "stairs" — the room's done: deeper, or home;
//   "over"   — home, carried out, or the Great Tangle is beaten.
//
// It's just for fun. Nothing here touches the tower, and its dice are its own
// (`dice`, a number that's saved), never Math.random, so playing doesn't change
// what happens in the tower. They carry on from one go to the next, so
// reloading never gives different rolls.
//
// The tower's save keeps (see snapshot) the most treasure brought back, how many
// Great Tangles have been beaten, the dice, and the go in progress. What a floor's
// monsters and drawers are worth isn't saved, as it goes by the floor.

// All of these are starting numbers, still to be tuned in playtests.
const DUNGEON_FLOORS = 10; // B11 to B20
const DUNGEON_TOP = 11; // the basement the first of them is
const DUNGEON_HEARTS = 12;
const DUNGEON_REST = 5; // hearts a rest gives back
const DUNGEON_DICE = 3;
const DUNGEON_DRAWERS = 3; // in a chest
const TANGLE_HEALTH = 36;
const TANGLE_BLOW = [8, 12]; // the least and the most it hits for
const TANGLE_WORTH = 100;
const CARRIED_OUT_KEEPS = 0.5; // the share of the treasure left to someone who ran out of hearts

// What gets harder and richer on the way down. `down` is 0 on B11, 1 on B12...
const DUNGEON_LEVEL = {
  health: (down) => Math.round(5 + 1.6 * down),
  blow: (down) => [Math.round(2 + 0.65 * down), Math.round(4 + 0.8 * down)],
  worth: (down) => 8 + 4 * down,
  drawer: (down) => Math.round(5 + 2.5 * down),
  trap: (down) => 1 + Math.floor(down / 4),
};

// How often the two doors are each pair.
const DUNGEON_DOORS = [
  { pair: ["monster", "chest"], share: 2 },
  { pair: ["monster", "rest"], share: 2 },
  { pair: ["chest", "rest"], share: 1 },
];

// The makers, and what each is good at.
const DUNGEON_MAKERS = {
  sewing: { name: "Sewing", patch: 2 }, // hearts back after every fight won
  pottery: { name: "Pottery", hearts: 2 }, // more to start with, and at most
  woodwork: { name: "Woodwork", harder: 3 }, // added to the first hit of every fight
  jewellery: { name: "Jewellery", richer: 0.15 }, // more from every treasure
};

// The monsters, and the floors each lives on. Any on the same floor are as strong as
// each other: it's depth that makes them fiercer.
const DUNGEON_MONSTERS = {
  dustBunny: { name: "Dust Bunny", from: 1, to: 3 },
  moth: { name: "Hungry Moth", from: 1, to: 4 },
  buttonBeetle: { name: "Button Beetle", from: 2, to: 5 },
  pincushion: { name: "Walking Pincushion", from: 3, to: 6 },
  glueBlob: { name: "Glue Blob", from: 5, to: 7 },
  snipper: { name: "Snipper", from: 6, to: 9 },
  knot: { name: "Toothy Knot", from: 7, to: 9 },
  crackedJug: { name: "Cracked Jug", from: 8, to: 9 },
  tangle: { name: "Great Tangle", from: DUNGEON_FLOORS, to: DUNGEON_FLOORS },
};

const Dungeon = {
  go: null, // the one being played, or just finished
  best: 0, // the most treasure brought back
  tangles: 0, // how many times the Great Tangle has been beaten
  dice: null, // where its dice have got to, or null if nobody has played in this tower

  // Send a maker down. `seed` is for the tests; otherwise the dice carry on from
  // the last go, or start from the time of day.
  start(maker, seed = this.dice ?? Date.now()) {
    this.dice = seed >>> 0;
    this.go = { maker, floor: 0, hearts: this.heartsOf(maker), treasure: 0, phase: "stairs", doors: null, fight: null, chest: null, end: null, brought: 0, newBest: false };
    this._arrive();
    return this.go;
  },

  // --- Its own dice (a small generator, "mulberry32") ---

  _roll(sides) {
    this.dice = (this.dice + 0x6d2b79f5) >>> 0;
    let t = this.dice;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  },

  // --- What things are, by the floor (1 to DUNGEON_FLOORS) ---

  label(floor) {
    return `B${DUNGEON_TOP - 1 + floor}`;
  },

  heartsOf(maker) {
    return DUNGEON_HEARTS + (DUNGEON_MAKERS[maker].hearts ?? 0);
  },

  // Treasure as this go's maker would get it.
  _worth(treasure) {
    return Math.round(treasure * (1 + (DUNGEON_MAKERS[this.go.maker].richer ?? 0)));
  },

  monster(kind, floor) {
    const down = floor - 1;
    const tangle = kind === "tangle";
    return {
      name: DUNGEON_MONSTERS[kind].name,
      health: fullHealth(kind, floor),
      blow: tangle ? TANGLE_BLOW : DUNGEON_LEVEL.blow(down),
      worth: this._worth(tangle ? TANGLE_WORTH : DUNGEON_LEVEL.worth(down)),
    };
  },

  // The next drawer of a chest on this floor, with `opened` of them open: what's
  // in it, which rolls set off the trap (this or lower), and the hearts that costs.
  drawer(floor, opened) {
    const down = floor - 1;
    return { worth: this._worth(DUNGEON_LEVEL.drawer(down)), trapOn: opened ? 2 : 1, hurt: DUNGEON_LEVEL.trap(down) };
  },

  // --- Going down ---

  _arrive() {
    const { go } = this;
    go.floor++;
    go.doors = null;
    if (go.floor === DUNGEON_FLOORS) {
      this._meet("tangle");
      return;
    }
    let pick = this._roll(DUNGEON_DOORS.reduce((sum, { share }) => sum + share, 0));
    const { pair } = DUNGEON_DOORS.find(({ share }) => (pick -= share) < 0);
    const doors = this._roll(2) ? [...pair] : [pair[1], pair[0]];
    const kinds = Object.keys(DUNGEON_MONSTERS).filter((kind) => livesOn(kind, go.floor));
    go.doors = doors.map((room) => (room === "monster" ? { room, kind: kinds[this._roll(kinds.length)] } : { room }));
    go.phase = "doors";
  },

  _meet(kind) {
    const { go } = this;
    go.phase = "fight";
    go.fight = { kind, health: this.monster(kind, go.floor).health, blow: 0, rolled: [], hits: [], again: true };
    this._nextRound();
  },

  _nextRound() {
    const { go } = this;
    const [least, most] = this.monster(go.fight.kind, go.floor).blow;
    go.fight.blow = least + this._roll(most - least + 1);
    this._rollDice();
  },

  // Every die starts off hitting, until the player sets it to block.
  _rollDice() {
    const { fight } = this.go;
    fight.rolled = Array.from({ length: DUNGEON_DICE }, () => 1 + this._roll(6));
    fight.hits = fight.rolled.map(() => true);
  },

  _gain(worth) {
    this.go.treasure += worth;
    return worth;
  },

  _heal(hearts) {
    const { go } = this;
    const healed = Math.min(hearts, this.heartsOf(go.maker) - go.hearts);
    go.hearts += healed;
    return healed;
  },

  _leaveRoom() {
    Object.assign(this.go, { phase: "stairs", doors: null, fight: null, chest: null });
  },

  // --- What the player does. Each returns what came of it, or null if it can't
  // be done now. ---

  is(phase) {
    return !!this.go && this.go.phase === phase;
  },

  openDoor(which) {
    const { go } = this;
    if (!this.is("doors") || !go.doors[which]) return null;
    const { room, kind } = go.doors[which];
    if (room === "monster") this._meet(kind);
    else if (room === "chest") Object.assign(go, { phase: "chest", chest: { opened: 0 } });
    else {
      const healed = this._heal(DUNGEON_REST);
      this._leaveRoom();
      return { room, healed };
    }
    go.doors = null;
    return { room };
  },

  // Set a die to hit, or to block.
  setDie(which, hit) {
    if (!this.is("fight") || typeof this.go.fight.hits[which] !== "boolean") return null;
    this.go.fight.hits[which] = hit;
    return { hit };
  },

  // What the dice would do as they're set now.
  preview() {
    const { go } = this;
    const { kind, health, blow, rolled, hits } = go.fight;
    const add = (hit) => rolled.reduce((sum, n, i) => (hits[i] === hit ? sum + n : sum), 0);
    // (A monster that's still at full health hasn't been hit yet.)
    const first = hits.includes(true) && health === fullHealth(kind, go.floor);
    const harder = first ? DUNGEON_MAKERS[go.maker].harder ?? 0 : 0;
    const hit = add(true) + harder;
    const beaten = hit >= health;
    const blocked = Math.min(blow, add(false));
    const hurt = beaten ? 0 : Math.min(go.hearts, blow - blocked);
    return {
      hit, harder, block: add(false), beaten, blocked, hurt,
      health: Math.max(0, health - hit), hearts: go.hearts - hurt,
      worth: beaten ? this.monster(kind, go.floor).worth : 0,
    };
  },

  strike() {
    if (!this.is("fight")) return null;
    const { go } = this;
    const { kind } = go.fight;
    const came = { ...this.preview(), kind, patched: 0 };
    go.fight.health = came.health;
    go.hearts = came.hearts;
    if (came.beaten) {
      this._gain(came.worth);
      if (kind === "tangle") {
        this.tangles++;
        this._end("won");
      } else {
        came.patched = this._heal(DUNGEON_MAKERS[go.maker].patch ?? 0);
        this._leaveRoom();
      }
    } else if (go.hearts === 0) this._end("carried");
    else this._nextRound();
    return came;
  },

  rollAgain() {
    if (!this.is("fight") || !this.go.fight.again) return null;
    this.go.fight.again = false;
    this._rollDice();
    return {};
  },

  // Roll for the chest's next drawer. A trap shuts the chest, but what's been
  // found is kept.
  openDrawer() {
    if (!this.is("chest")) return null;
    const { go } = this;
    const { worth, trapOn, hurt } = this.drawer(go.floor, go.chest.opened);
    const rolled = 1 + this._roll(6);
    if (rolled <= trapOn) {
      const lost = Math.min(hurt, go.hearts);
      go.hearts -= lost;
      if (go.hearts === 0) this._end("carried");
      else this._leaveRoom();
      return { rolled, trap: true, hurt: lost, worth: 0 };
    }
    this._gain(worth);
    go.chest.opened++;
    const last = go.chest.opened === DUNGEON_DRAWERS;
    if (last) this._leaveRoom();
    return { rolled, trap: false, hurt: 0, worth, last };
  },

  leaveChest() {
    if (!this.is("chest")) return null;
    this._leaveRoom();
    return {};
  },

  deeper() {
    if (!this.is("stairs")) return null;
    this._arrive();
    return {};
  },

  goHome() {
    if (!this.is("stairs")) return null;
    this._end("home");
    return {};
  },

  _end(end) {
    const { go } = this;
    go.phase = "over";
    go.end = end;
    go.brought = end === "carried" ? Math.round(go.treasure * CARRIED_OUT_KEEPS) : go.treasure;
    go.doors = go.chest = go.fight = null;
    if (go.brought > this.best) {
      this.best = go.brought;
      go.newBest = true;
    }
  },

  // --- Saving (save.js) ---

  isGoing() {
    return !!this.go && this.go.phase !== "over";
  },

  // What the tower's save keeps, or undefined until somebody has played, so an
  // older save saves back exactly as it was. A finished go isn't in progress.
  snapshot() {
    const { go, best, tangles, dice } = this;
    if (dice === null) return undefined;
    const { maker, floor, hearts, treasure, phase, doors, fight, chest } = go ?? {};
    return {
      dice,
      best: best || undefined,
      tangles: tangles || undefined,
      go: !this.isGoing() ? undefined : {
        maker, floor, hearts, treasure, phase,
        doors: doors ? doors.map((door) => ({ ...door })) : undefined,
        fight: fight ? { ...fight, rolled: [...fight.rolled], hits: [...fight.hits] } : undefined,
        chest: chest ? { ...chest } : undefined,
      },
    };
  },

  // Read a save's dungeon back, without touching the one being played. Anything
  // damaged is left out, rather than refusing a whole tower over a game in it.
  parse(saved) {
    const { dice, best, tangles, go } = saved && typeof saved === "object" ? saved : {};
    const number = (n) => (isDungeonCount(n) ? n : 0);
    const good = isDungeonCount(dice) && dice <= 0xffffffff;
    const kept = { best: number(best), tangles: number(tangles), go: good ? this._parseGo(go) : null };
    // With its dice lost, somebody has still played: any number will do.
    return { ...kept, dice: good ? dice : kept.best || kept.tangles ? 0 : null };
  },

  _parseGo(saved) {
    if (!saved || typeof saved !== "object") return null;
    const { maker, floor, hearts, treasure, phase, doors, fight, chest } = saved;
    if (!Object.hasOwn(DUNGEON_MAKERS, maker) || !isDungeonCount(treasure)) return null;
    if (!isDungeonCount(floor) || floor < 1 || floor > DUNGEON_FLOORS || !isDungeonCount(hearts) || hearts < 1) return null;
    const last = floor === DUNGEON_FLOORS;
    const go = {
      maker, floor,
      hearts: Math.min(hearts, this.heartsOf(maker)), // in case a maker has been given fewer since
      treasure, phase, doors: null, fight: null, chest: null, end: null, brought: 0, newBest: false,
    };
    const isMonster = (kind) => Object.hasOwn(DUNGEON_MONSTERS, kind) && livesOn(kind, floor);
    if (phase === "stairs") return last ? null : go;
    if (phase === "doors") {
      const isDoor = (door) => !!door && (door.room === "monster" ? isMonster(door.kind) : door.room === "chest" || door.room === "rest");
      if (last || !Array.isArray(doors) || doors.length !== 2 || !doors.every(isDoor)) return null;
      go.doors = doors.map(({ room, kind }) => (room === "monster" ? { room, kind } : { room }));
      return go;
    }
    if (phase === "chest") {
      if (last || !chest || !isDungeonCount(chest.opened) || chest.opened >= DUNGEON_DRAWERS) return null;
      go.chest = { opened: chest.opened };
      return go;
    }
    if (phase !== "fight" || !fight || !isMonster(fight.kind)) return null;
    const { kind, health, blow, rolled, hits, again } = fight;
    const isThree = (list, good) => Array.isArray(list) && list.length === DUNGEON_DICE && list.every(good);
    if (!isDungeonCount(health) || health < 1 || !isDungeonCount(blow) || blow > 99 || typeof again !== "boolean") return null;
    if (!isThree(rolled, (n) => Number.isInteger(n) && n >= 1 && n <= 6) || !isThree(hits, (hit) => typeof hit === "boolean")) return null;
    const full = fullHealth(kind, floor);
    go.fight = { kind, health: Math.min(health, full), blow, rolled: [...rolled], hits: [...hits], again };
    return go;
  },

  // Swap in what parse read: a tower being loaded brings its own dungeon.
  restore({ go, best, tangles, dice }) {
    Object.assign(this, { go, best, tangles, dice });
  },
};

function isDungeonCount(n) {
  return Number.isSafeInteger(n) && n >= 0;
}

function livesOn(kind, floor) {
  const { from, to } = DUNGEON_MONSTERS[kind];
  return floor >= from && floor <= to;
}

// A monster's full health.
function fullHealth(kind, floor) {
  return kind === "tangle" ? TANGLE_HEALTH : DUNGEON_LEVEL.health(floor - 1);
}
