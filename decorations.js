// Decorations' small jobs (docs/decorations-plan.md). Decorations are for
// looks first: a tower with none does fine. Each also helps a few people, and
// never more at once than it has tiles.
//
//   - Bench (4 seats): near an elevator, on the same floor, the people who've
//     waited longest for it sit down, and their wait feels 10% shorter. It
//     only changes the stress the wait adds: nobody jumps the queue, and
//     routes, boarding, and what a shopper spends are as before.
//   - Planter and Planter Strip: one person for each tile, resting in peace in
//     a home, studio or hotel room touching it, rests 50% faster
//     (amenities.js adds it to the room's other bonuses, up to twice as fast).
//   - Mural: up to 6 extra visitors a day to the shops, cafés, restaurants and
//     Snack Bars on its floor.
//   - Fountain: in a lobby, up to 8 people at a time come in through it with
//     1 stress off.
//
// Decorations can also earn a floor a ribbon beside its number (render.js),
// and a notice the first time: gold if all the floor's decorations mirror each
// other left and right ("beautifully balanced"), and otherwise an ordinary one
// for a matching display anywhere on it. That's only for show, and changes
// nothing about how the tower runs.
//
// What touches what only changes when the building does, so it's worked out
// then (World.version) and kept. Who's sitting and who has a planter's tile
// are worked out from how things stand each step, so nothing of theirs is
// saved. Only a person's seated minutes on a trip are (`tripSeatedMinutes`,
// like `tripWaitMinutes`). The day's counts for the tooltips, and who has
// just passed a fountain, aren't saved, and nor is anything about balance.

const BENCH_REACH_TILES = 4; // how far from an elevator's shaft a bench still serves its line: about where a queue stands (to be tuned)
const BENCH_EASE = 0.1; // how much shorter a wait feels, sitting down
const PLANTER_REST_BONUS = 0.5;
const MURAL_VISITORS_PER_DAY = 6;
const FOUNTAIN_CALM = 1; // stress off on the way in
const FOUNTAIN_MINUTES = 3; // how long someone is passing it: 8 tiles at a walk (to be tuned)
const MURAL_REACH_CHECK_MINUTES = 30; // how often a mural's tooltip sizes up the trip again
const BALANCE_SLACK_TILES = 2; // how far a decoration may be from the mirrored spot (to be tuned)
const BALANCE_CENTRE_TILES = 2; // how near the middle line one is its own match
const BALANCE_WIDTH_SLACK_TILES = 2; // how much a pair of planter strips may differ in width
const DISPLAY_MIN_PIECES = 3; // so an even display with no centre piece has at least 4
const DISPLAY_MIN_KINDS = 2; // a row of identical planters is just a row
const DISPLAY_WIDTH_SLACK_TILES = 1; // how much a display's pair of planter strips may differ
const RIBBON_RANK = { plain: 1, gold: 2 };

const Decorations = {
  _version: -1,
  _layout: null,
  _seated: new Set(), // people on a bench this step
  _resting: new Map(), // person -> the planter whose tile they have this step
  _lastMinutes: Clock.totalMinutes, // how far the murals' visitors have been sent
  _brought: new WeakMap(), // mural -> { day, count }
  _calmed: new WeakMap(), // fountain -> { day, count, at: when each of the latest came in }
  _reach: new WeakMap(), // mural -> { key, near }; see muralReaches
  _praised: null, // floor -> rank of the best ribbon it's been told of; null until first looked

  // A save has just been swapped in (save.js).
  reset() {
    this._version = -1;
    this._seated = new Set();
    this._resting = new Map();
    this._lastMinutes = Clock.totalMinutes;
    this._brought = new WeakMap();
    this._calmed = new WeakMap();
    this._reach = new WeakMap();
    this._praised = null;
  },

  layout() {
    if (this._version !== World.version) {
      this._version = World.version;
      this._layout = {
        ...this.benchLayout(World.rooms.filter((r) => r.type === "bench")),
        ...this.planterLayout(),
        murals: this.muralLayout(),
        halls: this.hallLayout(),
        balanced: this.balancedFloors(),
        displays: this.displayFloors(),
      };
    }
    return this._layout;
  },

  isDecoration(room) {
    return !!ROOM_TYPES[room.type].decoration;
  },

  isPlanter(room) {
    return room.type === "planter" || room.type === "planterStrip";
  },

  // The empty tiles between two footprints on a floor (0 if they touch or
  // overlap).
  tilesBetween(aStart, aWidth, bStart, bWidth) {
    return Math.max(0, bStart - (aStart + aWidth), aStart - (bStart + bWidth));
  },

  // --- Benches ---

  // The elevators (not staff lifts: their riders don't need a seat) near
  // enough to this bench for their line on its floor to sit there, nearest
  // first: [{ transit, gap }]. Also asked of a bench about to be built.
  linesNear(bench) {
    const middle = bench.tileStart + roomWidth(bench) / 2;
    return World.transit
      .filter((t) => isLift(t.kind) && !TRANSIT_TYPES[t.kind].staffOnly && World.stopFloors(t).includes(bench.floor))
      .map((transit) => ({ transit, gap: this.tilesBetween(bench.tileStart, roomWidth(bench), transit.tileStart, TRANSIT_TYPES[transit.kind].width) }))
      .filter(({ transit, gap }) => gap <= BENCH_REACH_TILES && Routing.canWalk(bench.floor, middle, Routing.stopX(transit, bench.floor)))
      .sort((a, b) => a.gap - b.gap || a.transit.tileStart - b.transit.tileStart);
  },

  // Which bench seats which line. A line gets one bench however many are
  // near (two count once). As many lines as can have a bench to themselves do,
  // nearest first; a line left over shares the nearest bench's seats.
  benchLayout(benches) {
    const key = (bench, transit) => `${bench.floor}:${transit.id}`;
    const near = new Map(benches.map((bench) => [bench, this.linesNear(bench)]));
    const pairs = benches.flatMap((bench) => near.get(bench).map((n) => ({ bench, ...n })));
    pairs.sort((a, b) => a.gap - b.gap || a.bench.tileStart - b.bench.tileStart || a.transit.tileStart - b.transit.tileStart);
    const holder = new Map(); // line -> the bench that's its own
    const seated = new Set(); // benches with a line of their own
    for (const { bench, transit } of pairs) {
      if (seated.has(bench) || holder.has(key(bench, transit))) continue;
      holder.set(key(bench, transit), bench);
      seated.add(bench);
    }
    // A bench still without one takes a line from a bench that can move to
    // another, if there's such a chain.
    const claim = (bench, tried) => near.get(bench).some(({ transit }) => {
      const line = key(bench, transit);
      if (tried.has(line)) return false;
      tried.add(line);
      if (holder.has(line) && !claim(holder.get(line), tried)) return false;
      holder.set(line, bench);
      return true;
    });
    for (const bench of near.keys()) if (!seated.has(bench) && claim(bench, new Set())) seated.add(bench);
    const seatsFor = new Map(); // bench -> the transits whose lines it seats
    const done = new Set();
    const give = (bench, transit) => {
      if (!seatsFor.has(bench)) seatsFor.set(bench, []);
      seatsFor.get(bench).push(transit);
      done.add(key(bench, transit));
    };
    for (const { bench, transit } of pairs) if (holder.get(key(bench, transit)) === bench) give(bench, transit);
    // (A bench near a line that has none has one of its own, or it would
    // have claimed that line.)
    for (const { bench, transit } of pairs) if (!done.has(key(bench, transit))) give(bench, transit);
    return { benches: seatsFor };
  },

  // The seats on a bench go to those who've waited longest for the lines it
  // serves. Nobody moving in or out (they have boxes), and nobody waiting for
  // a stuck elevator: that wait counts as it always did.
  sittersOn(bench, transits) {
    const line = [];
    for (const transit of transits) {
      if (transit === Incidents.stuckShaft()) continue;
      const car = Elevators.cars.get(transit.id);
      if (!car) continue;
      for (const w of car.waiting) if (w.floor === bench.floor && !w.person.movingIn && !w.person.movingOut) line.push(w);
    }
    line.sort((a, b) => (a.since ?? 0) - (b.since ?? 0) || a.person.id - b.person.id);
    return line.slice(0, roomWidth(bench)).map((w) => w.person);
  },

  // Called each step, before people.js counts their waiting.
  seat() {
    this._seated = new Set();
    for (const [bench, transits] of this.layout().benches) {
      for (const person of this.sittersOn(bench, transits)) this._seated.add(person);
    }
  },

  isSeated(person) {
    return this._seated.has(person);
  },

  // --- Planters ---

  // Which homes, studios and hotel rooms touch a planter, side by side on its
  // floor.
  planterLayout() {
    const homes = World.rooms.filter((room) => hasRentLevel(room));
    const planters = World.rooms.filter((room) => this.isPlanter(room)).sort((a, b) => a.floor - b.floor || a.tileStart - b.tileStart);
    const roomsBeside = new Map(); // planter -> rooms
    const plantersBeside = new Map(); // room -> planters
    for (const planter of planters) {
      const beside = homes.filter((room) => room.floor === planter.floor && this.tilesBetween(planter.tileStart, roomWidth(planter), room.tileStart, roomWidth(room)) === 0);
      roomsBeside.set(planter, beside);
      for (const room of beside) {
        if (!plantersBeside.has(room)) plantersBeside.set(room, []);
        plantersBeside.get(room).push(planter);
      }
    }
    // A room with two gives up the one it doesn't share first, which leaves
    // the shared one for its neighbour.
    for (const list of plantersBeside.values()) list.sort((a, b) => roomsBeside.get(a).length - roomsBeside.get(b).length || a.tileStart - b.tileStart);
    return { roomsBeside, plantersBeside };
  },

  // Is a planter's help any use to this person right now? They're resting in
  // their own room in peace (as for a lounge), have stress left to lose, and
  // aren't at the fastest rest already.
  canUsePlanter(person) {
    if (person.state !== "inRoom" || person.movingIn || person.movingOut || person.role === "shopper") return false;
    const least = Stress.isHurt(person) ? HURT_STRESS : 0;
    if (person.stress <= least || Incidents.isHappeningIn(person.room)) return false;
    if ((person.role === "resident" || person.role === "guest") && Stress.noiseAt(person.room) > 0) return false;
    return Amenities.restBonus(person.room) < MAX_REST_BONUS;
  },

  // Today's order for the tiles: a different one each day, so that where more
  // people rest than there are tiles, everyone gets their turn. It doesn't
  // change within a day, so a tile doesn't hop about.
  turn(id, day) {
    let h = Math.imul(id, 0x9e3779b1) ^ Math.imul(day + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return (h ^ (h >>> 13)) >>> 0;
  },

  // Who has a tile, and of which planter: person -> planter. One each,
  // however many are beside them.
  planterTiles() {
    const taken = new Map();
    const { plantersBeside } = this.layout();
    if (!plantersBeside.size) return taken;
    const day = Clock.day;
    const wanting = People.list.filter((p) => plantersBeside.has(p.room) && this.canUsePlanter(p));
    wanting.sort((a, b) => this.turn(a.id, day) - this.turn(b.id, day) || a.id - b.id);
    const used = new Map(); // planter -> tiles taken
    for (const person of wanting) {
      const planter = plantersBeside.get(person.room).find((p) => (used.get(p) || 0) < roomWidth(p));
      if (!planter) continue;
      used.set(planter, (used.get(planter) || 0) + 1);
      taken.set(person, planter);
    }
    return taken;
  },

  // Called by stress.js each step, before anyone rests.
  rest() {
    this._resting = this.planterTiles();
  },

  hasPlanter(person) {
    return this._resting.has(person);
  },

  // --- Murals ---

  // floor -> its murals and its storefronts, for floors with both.
  muralLayout() {
    const floors = new Map();
    for (const mural of World.rooms.filter((r) => r.type === "mural").sort((a, b) => a.tileStart - b.tileStart)) {
      if (!floors.has(mural.floor)) floors.set(mural.floor, { murals: [], stores: World.rooms.filter((r) => r.floor === mural.floor && isStorefront(r)) });
      floors.get(mural.floor).murals.push(mural);
    }
    return floors;
  },

  // The visiting hours these storefronts cover between them, as stretches of
  // minutes after midnight.
  openingStretches(stores) {
    const stretches = stores.map((room) => ROOM_TYPES[room.type].visitors.hours.map((h) => h * 60)).sort((a, b) => a[0] - b[0]);
    const joined = [];
    for (const [from, to] of stretches) {
      const last = joined[joined.length - 1];
      if (last && from <= last[1]) last[1] = Math.max(last[1], to);
      else joined.push([from, to]);
    }
    return joined;
  },

  // The minute `share` (0–1) of the way through those stretches.
  minuteAt(stretches, share) {
    let left = share * stretches.reduce((sum, [from, to]) => sum + to - from, 0);
    for (const [from, to] of stretches) {
      if (left < to - from) return from + left;
      left -= to - from;
    }
    return stretches[stretches.length - 1][1];
  },

  // Called each step after shops.js: send any mural's visitor whose time has
  // come. Each mural's six are spread evenly through the floor's visiting
  // hours, and two murals on a floor take turns.
  update() {
    const now = Clock.totalMinutes;
    const last = this._lastMinutes;
    this._lastMinutes = now;
    if (!(now > last)) return;
    const midnight = Clock.day * MINUTES_PER_DAY;
    for (const { murals, stores } of this.layout().murals.values()) {
      const trading = stores.filter((room) => room.status === "occupied");
      if (!trading.length) continue;
      const stretches = this.openingStretches(trading);
      murals.forEach((mural, i) => {
        for (let k = 0; k < MURAL_VISITORS_PER_DAY; k++) {
          const at = midnight + this.minuteAt(stretches, (k + (i + 0.5) / murals.length) / MURAL_VISITORS_PER_DAY);
          if (at > last && at <= now) this.bringVisitor(mural, trading, k + i);
        }
      });
    }
  },

  // One visitor for the floor, by the same rules as any other: to a place
  // that's open, in its visiting hours, with room, and not too far from a
  // lobby (shops.js). The places take turns; if the one whose turn it is
  // won't do, the next. Nobody who can't go is counted as staying away.
  bringVisitor(mural, stores, turn) {
    const hour = Clock.hour;
    for (let i = 0; i < stores.length; i++) {
      const room = stores[(turn + i) % stores.length];
      const { hours, spend } = ROOM_TYPES[room.type].visitors;
      if (hour < hours[0] || hour >= hours[1] || !Shops.isOpen(room) || Shops.isFull(room, false)) continue;
      if (this.reachOf(room) !== "near") continue;
      People.addShopper(room, randomBetween(spend));
      People.list[People.list.length - 1].forMural = true; // on top of the walk-ins (shops.js: isFull)
      this._brought.set(mural, { day: Clock.day, count: this.broughtToday(mural) + 1 });
      return;
    }
  },

  // The trip from a lobby: "near", "far" by shops.js's rule, or "noWay".
  reachOf(room) {
    const route = Routing.plan(Routing.lobbyPoints(), [Shops.middle(room)]);
    if (!route) return "noWay";
    return route.cost <= MAX_VISITOR_TRIP_COST ? "near" : "far";
  },

  broughtToday(mural) {
    const brought = this._brought.get(mural);
    return brought && brought.day === Clock.day ? brought.count : 0;
  },

  // The best of these places' trips just now. Kept a while, since the tooltip
  // asks every frame.
  muralReaches(mural, stores) {
    const key = `${World.version}:${Math.floor(Clock.totalMinutes / MURAL_REACH_CHECK_MINUTES)}`;
    let reach = this._reach.get(mural);
    if (!reach || reach.key !== key) {
      const trips = stores.map((room) => this.reachOf(room));
      reach = { key, best: ["near", "far", "noWay"].find((trip) => trips.includes(trip)) };
      this._reach.set(mural, reach);
    }
    return reach.best;
  },

  // --- Fountains ---

  // fountain -> the stretch of lobby it's in: the run of lobby and fountains
  // touching each other along its floor, if there's any lobby in it. A lobby
  // split in two by a fountain is one hall again here; people still come and
  // go only by the lobby's own tiles (routing.js: lobbyPoints), which work
  // from end to end.
  hallLayout() {
    const halls = new Map();
    const pieces = World.rooms.filter((r) => r.type === "lobby" || r.type === "fountain").sort((a, b) => a.floor - b.floor || a.tileStart - b.tileStart);
    let run = [];
    const finish = () => {
      if (run.some((r) => r.type === "lobby")) {
        const end = run[run.length - 1];
        const hall = { floor: run[0].floor, from: run[0].tileStart, to: end.tileStart + roomWidth(end) };
        for (const room of run) if (room.type === "fountain") halls.set(room, hall);
      }
      run = [];
    };
    for (const room of pieces) {
      const last = run[run.length - 1];
      if (last && (last.floor !== room.floor || last.tileStart + roomWidth(last) !== room.tileStart)) finish();
      run.push(room);
    }
    finish();
    return halls;
  },

  // Called by people.js as someone comes in from outside, appearing at
  // `start` in a lobby. The first fountain of that hall with a place free
  // takes 1 stress off them.
  onComeIn(person, start) {
    if (person.movingIn || person.movingOut) return;
    const least = Stress.isHurt(person) ? HURT_STRESS : 0;
    if (person.stress <= least) return; // nothing to take off
    const now = Clock.totalMinutes;
    for (const [fountain, hall] of this.layout().halls) {
      if (hall.floor !== start.floor || start.x < hall.from || start.x >= hall.to) continue;
      const note = this._calmed.get(fountain) || { day: Clock.day, count: 0, at: [] };
      note.at = note.at.filter((t) => t > now - FOUNTAIN_MINUTES);
      if (note.at.length >= roomWidth(fountain)) continue;
      if (note.day !== Clock.day) Object.assign(note, { day: Clock.day, count: 0 });
      note.count++;
      note.at.push(now);
      this._calmed.set(fountain, note);
      Stress.add(person, -FOUNTAIN_CALM);
      return;
    }
  },

  calmedToday(fountain) {
    const note = this._calmed.get(fountain);
    return note && note.day === Clock.day ? note.count : 0;
  },

  // --- Ribbons ---

  // floor -> its decorations, left to right. Decorations don't go in
  // basements, so those can't earn a ribbon. Stairs and elevators going
  // through one are ignored.
  decoratedFloors() {
    const floors = new Map();
    for (const room of World.rooms.filter((r) => this.isDecoration(r) && r.floor >= 0).sort((a, b) => a.tileStart - b.tileStart)) {
      if (!floors.has(room.floor)) floors.set(room.floor, []);
      floors.get(room.floor).push(room);
    }
    return floors;
  },

  // The floors whose decorations all mirror each other (gold).
  balancedFloors() {
    const balanced = new Set();
    for (const [floor, rooms] of this.decoratedFloors()) {
      if (this.isBalanced(floor, this.piecesOf(rooms))) balanced.add(floor);
    }
    return balanced;
  },

  // The floors with a matching display somewhere on them.
  displayFloors() {
    const floors = new Set();
    for (const [floor, rooms] of this.decoratedFloors()) {
      if (this.groupsOf(this.piecesOf(rooms)).some((group) => this.isDisplay(group))) floors.add(floor);
    }
    return floors;
  },

  // Pieces standing together, each touching the next.
  groupsOf(pieces) {
    const groups = [];
    let end = null;
    for (const piece of pieces) {
      if (piece.tileStart !== end) groups.push([]);
      groups[groups.length - 1].push(piece);
      end = piece.tileStart + piece.width;
    }
    return groups;
  },

  // The whole group reads the same from the left and from the right.
  isDisplay(group) {
    if (group.length < DISPLAY_MIN_PIECES || new Set(group.map((p) => p.type)).size < DISPLAY_MIN_KINDS) return false;
    return group.every((piece, i) => {
      const other = group[group.length - 1 - i];
      return piece.type === other.type && Math.abs(piece.width - other.width) <= DISPLAY_WIDTH_SLACK_TILES;
    });
  },

  // What a player sees: one piece per decoration, except that planter strips
  // touching end to end look like one run, however many drags drew it.
  piecesOf(rooms) {
    const pieces = [];
    for (const room of rooms) {
      const last = pieces[pieces.length - 1];
      if (room.type === "planterStrip" && last && last.type === room.type && last.tileStart + last.width === room.tileStart) {
        last.width += roomWidth(room);
      } else {
        pieces.push({ type: room.type, tileStart: room.tileStart, width: roomWidth(room) });
      }
    }
    return pieces;
  },

  // Every piece needs a partner of its own type mirrored across the middle of
  // the floor as built, except that one near the middle may be its own. At
  // least one pair has to be a real one, left and right.
  isBalanced(floor, pieces) {
    let first = Infinity;
    let last = -Infinity;
    for (const tile of World.floors.get(floor) || []) {
      first = Math.min(first, tile);
      last = Math.max(last, tile);
    }
    const middle = (first + last + 1) / 2;
    // How far right of the middle line a piece's own middle is.
    const offset = (piece) => piece.tileStart + piece.width / 2 - middle;
    const mirrors = (a, b) =>
      a.type === b.type && offset(a) * offset(b) < 0 &&
      Math.abs(offset(a) + offset(b)) <= BALANCE_SLACK_TILES &&
      Math.abs(a.width - b.width) <= BALANCE_WIDTH_SLACK_TILES;
    const left = pieces.filter((p) => offset(p) < 0);
    const right = pieces.filter((p) => offset(p) > 0);
    if (!left.some((a) => right.some((b) => mirrors(a, b)))) return false;
    // Those away from the middle must all be paired, each partner once. It's
    // enough to check each side by itself: if the left's can all be paired,
    // and the right's can too, then both can at once.
    const far = (p) => Math.abs(offset(p)) > BALANCE_CENTRE_TILES;
    return this.canPairAll(left.filter(far), right, mirrors) && this.canPairAll(right.filter(far), left, mirrors);
  },

  // Can each of `wanting` have a different one of `others`? Where the one it
  // could have is taken, whoever has it moves to another if they can, so the
  // order they're tried in never matters (pieces crowded together would fool
  // "take the nearest").
  canPairAll(wanting, others, mirrors) {
    const holder = new Map(); // other -> who has it
    const claim = (piece, tried) => others.some((other) => {
      if (tried.has(other) || !mirrors(piece, other)) return false;
      tried.add(other);
      if (holder.has(other) && !claim(holder.get(other), tried)) return false;
      holder.set(other, piece);
      return true;
    });
    return wanting.every((piece) => claim(piece, new Set()));
  },

  // The ribbon a floor wears: "gold", "plain" or null.
  ribbonOf(floor) {
    const { balanced, displays } = this.layout();
    return balanced.has(floor) ? "gold" : displays.has(floor) ? "plain" : null;
  },

  // Floors wearing a better ribbon than they've been told of: [{ floor,
  // ribbon }]. The first look after the game opens or loads a save only takes
  // note, so ribbons a tower already has aren't announced.
  unannounced() {
    const { balanced, displays } = this.layout();
    const news = [];
    const first = !this._praised;
    if (first) this._praised = new Map();
    for (const floor of new Set([...balanced, ...displays])) {
      const ribbon = this.ribbonOf(floor);
      if (first) this._praised.set(floor, RIBBON_RANK[ribbon]);
      else if (RIBBON_RANK[ribbon] > (this._praised.get(floor) || 0)) news.push({ floor, ribbon });
    }
    return news;
  },

  // Its notice has been shown.
  announced(floor, ribbon) {
    this._praised.set(floor, RIBBON_RANK[ribbon]);
  },

  // --- Tooltips ---

  // What one does, and whether it's doing it here: { text, warning }.
  describe(room) {
    const name = ROOM_TYPES[room.type].name;
    const tiles = roomWidth(room);
    if (room.type === "bench") return this.describeBench(room, name, tiles);
    if (this.isPlanter(room)) return this.describePlanter(room, name, tiles);
    if (room.type === "mural") return this.describeMural(room, name);
    return this.describeFountain(room, name, tiles);
  },

  describeBench(room, name, tiles) {
    const what = `${name} · ${tiles} seats for an elevator line: waits feel 10% shorter sitting down`;
    const seats = this.layout().benches.get(room);
    if (seats) {
      return { text: `${what} · ${this.sittersOn(room, seats).length} of ${tiles} taken`, warning: null };
    }
    const warning = this.linesNear(room).length
      ? "Not needed: other benches already seat the lines near here, and two count once."
      : `No elevator near enough: put it on the same floor, within ${BENCH_REACH_TILES} tiles of an elevator, with floor all the way.`;
    return { text: what, warning };
  },

  // For a bench about to be built (input.js), with the bench tool in hand.
  benchNote(floor, tileStart) {
    const bench = { type: "bench", floor, tileStart };
    const near = this.linesNear(bench);
    if (!near.length) return `No elevator within ${BENCH_REACH_TILES} tiles: nobody would sit here`;
    const others = World.rooms.filter((r) => r.type === "bench");
    return this.benchLayout([...others, bench]).benches.has(bench) ? "Near enough to seat an elevator line" : "Other benches seat these lines already";
  },

  describePlanter(room, name, tiles) {
    const what = `${name} · ${tiles} ${tiles === 1 ? "person" : "people"} resting in peace next door rest${tiles === 1 ? "s" : ""} 50% faster`;
    const beside = this.layout().roomsBeside.get(room) || [];
    if (!beside.length) return { text: what, warning: "No home, studio or hotel room touches it, so it helps nobody: put it right beside one." };
    const capped = beside.filter((r) => Amenities.restBonus(r) >= MAX_REST_BONUS);
    if (capped.length === beside.length) {
      return { text: what, warning: "Does nothing here: the makers beside it have a Common Room in reach, and already rest twice as fast, the most there is." };
    }
    // Worked out afresh, so it's right while the game is paused too.
    const inUse = [...this.planterTiles().values()].filter((p) => p === room).length;
    let text = `${what} · ${inUse} of ${tiles} in use`;
    if (capped.length) text += " · nothing more for makers with a Common Room in reach: they're at the most already";
    return { text, warning: null };
  },

  describeMural(room, name) {
    const what = `${name} · up to ${MURAL_VISITORS_PER_DAY} extra visitors a day to shops and food places on this floor`;
    const { stores } = this.layout().murals.get(room.floor);
    if (!stores.length) return { text: what, warning: "No shop, café, restaurant or Snack Bar on this floor, so it brings nobody." };
    const trading = stores.filter((r) => r.status === "occupied");
    if (!trading.length) return { text: what, warning: "Brings nobody until a shop or food place on this floor has a keeper." };
    const text = `${what} · ${this.broughtToday(room)} today`;
    const reach = this.muralReaches(room, trading);
    if (reach === "noWay") return { text, warning: "No way from a lobby to the shops on this floor, so nobody comes: build stairs or an elevator to it." };
    if (reach === "far") return { text, warning: "Too far: visitors won't come this far from a lobby right now. An elevator nearby helps." };
    return { text, warning: null };
  },

  describeFountain(room, name, tiles) {
    const what = `${name} · up to ${tiles} people at a time come in past it with ${FOUNTAIN_CALM} stress off`;
    if (!this.layout().halls.has(room)) {
      return { text: what, warning: "Not in a lobby, so nobody comes in past it: put it on the ground floor, touching the Lobby (demolish 8 tiles of lobby to make room)." };
    }
    return { text: `${what} · ${this.calmedToday(room)} today`, warning: null };
  },
};
