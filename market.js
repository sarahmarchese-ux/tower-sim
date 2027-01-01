// The Makers' Market (4★; docs/rewards-plan.md): a weekend of stalls in the
// ground-floor lobby, and a crowd who come for them.
//
// The player books one by clicking a stretch of lobby with no tool picked
// (input.js, ui.js), for one weekend or for every weekend. A stretch is a run
// of lobby pieces side by side; a shaft, stairs or decoration between two of
// them doesn't break it, since real towers' lobbies are drawn in many pieces
// around their elevators. It needs MARKET_MIN_TILES tiles of lobby in all.
// There's one market a weekend for the whole tower, so there's one booking.
//
// The money. MARKET_COST is paid as the market opens, at 10am on Saturday, so
// cancelling before then is free and nothing is ever refunded. A tower that
// can't pay then has no market that weekend; it's never put into debt by one.
// A booking made once Saturday's 10am has passed is for the next weekend. If
// the booked stretch is too narrow at 10am on Saturday the booking is dropped,
// free. Once it's open, the market makes do with whatever lobby is left along
// its stretch, and closes early only if none is.
//
// The crowd. Each morning as it opens, the day's crowd is counted: a visitor
// for each rented studio, up to MARKET_MAX_STUDIOS, and half as many again if
// all four crafts are rented. They come in a steady stream, leaving time to
// finish by 4pm. Each is a shopper (people.js) whose "room" is a piece of
// lobby (`atMarket`): they come in at the lobby a short walk from a stall, go
// to it, look round, spend MARKET_SPEND and walk out again. They only ever
// walk along the ground floor (`walk`), so they can't get into an elevator's
// queue. About 1 in MARKET_UPSTAIRS goes on to a shop or food place upstairs
// by the same rules as any visitor, and from then on is an ordinary shopper
// (`fromMarket`), on top of that shop's own crowd as a mural's visitors are.
//
// The takings go in the market's own till (`till`), banked at midnight like
// the shops' (economy.js). One label an hour over the stalls says what has
// come in, rather than one for each visitor.
//
// `booking`, `running`, `till` and `last` are saved (save.js), and left out of
// a save while there's nothing in them.

// Starting numbers, all still to be tuned in playtests.
const MARKET_UNLOCKS_AT = 4;
const MARKET_MIN_TILES = 24;
const MARKET_COST = 20000; // a weekend
const MARKET_HOURS = [10, 16]; // Saturday and Sunday
const MARKET_LAST_ARRIVAL_HOUR = 15.25; // time for the last one in to walk over and look round
const MARKET_MAX_STUDIOS = 200; // studios that bring a visitor each
const MARKET_ALL_CRAFTS = 1.5; // times the crowd, with all four crafts rented
const MARKET_SPEND = 60;
const MARKET_UPSTAIRS = 5; // about one visitor in this many goes on upstairs
const MARKET_STAY_MINUTES = [30, 60];
const MARKET_WALK_TILES = [6, 20]; // how far along the lobby from their stall they come in, and leave
const MARKET_LABEL_MINUTES = 60; // between labels over the stalls

const STALL_TILES = 3;
const STALL_GAP_TILES = 1;
const SATURDAY = 5; // of a week that starts on Monday, day 0
const MARKET_CRAFTS = ["sewing", "pottery", "woodwork", "jewellery"];

const Market = {
  // { from, to, every, day, repeat }: the stretch's tiles (`to` is one past its
  // last), whether it's every weekend, the next Saturday it opens (a game day),
  // and, once an every-weekend booking has been held, `repeat`.
  booking: null,
  // { from, to, saturday, repeat, visitors, takings, day, crowd, sent, crafts }:
  // the market under way. `day` is the last day it opened, with that day's crowd, how
  // many of them have set off, and which crafts its stalls sell.
  running: null,
  till: 0, // taken today, banked at midnight
  last: null, // { visitors, takings, middle } of the last one to finish, and the tile its stalls were around

  _version: -1,
  _tiles: null, // ground-floor tile -> "lobby", "shaft" (lobby with one through it) or "joins"
  _stretches: [],
  _stalls: null, // { key, stalls }
  _checked: -1, // the building's version when a booking's stretch was last looked at
  _warned: false, // told that the booked stretch is too narrow
  _unlabelled: 0, // taken since the last label over the stalls
  _labelAt: null,

  // A save has just been swapped in (save.js).
  reset() {
    this._version = -1;
    this._stalls = null;
    this._checked = -1;
    this._warned = false;
    this._unlabelled = 0;
    this._labelAt = null;
  },

  // --- The lobby ---

  _look() {
    if (this._version === World.version) return;
    this._version = World.version;
    const shafts = new Set();
    for (const t of World.transit) {
      const top = t.kind === "stairs" ? t.floorBottom : t.floorTop; // as World.transitsAt
      if (t.floorBottom > 0 || top < 0) continue;
      for (let tile = t.tileStart; tile < t.tileStart + TRANSIT_TYPES[t.kind].width; tile++) shafts.add(tile);
    }
    const tiles = new Map();
    for (const tile of shafts) tiles.set(tile, "joins");
    for (const room of World.rooms) {
      const lobby = room.type === "lobby";
      if (room.floor !== 0 || !(lobby || ROOM_TYPES[room.type].decoration)) continue;
      for (let tile = room.tileStart; tile < room.tileStart + roomWidth(room); tile++) {
        tiles.set(tile, !lobby ? "joins" : shafts.has(tile) ? "shaft" : "lobby");
      }
    }
    this._tiles = tiles;
    this._stretches = [];
    let run = null;
    for (const tile of [...tiles.keys()].sort((a, b) => a - b)) {
      if (run && !(tile === run.end && Routing.canWalk(0, tile - 1, tile))) run = null;
      const isLobby = tiles.get(tile) !== "joins";
      if (!run && !isLobby) continue; // a stretch starts, and ends, with lobby
      if (!run) this._stretches.push((run = { from: tile, lobbyTiles: 0 }));
      run.end = tile + 1;
      if (isLobby) {
        run.to = tile + 1;
        run.lobbyTiles++;
      }
    }
  },

  isLobby(tile) {
    this._look();
    return ["lobby", "shaft"].includes(this._tiles.get(Math.floor(tile)));
  },

  // The stretch { from, to, lobbyTiles } this tile of lobby is part of.
  stretchAt(tile) {
    this._look();
    return this._stretches.find((s) => tile >= s.from && tile < s.to) || null;
  },

  // The stretch with the most of these tiles in it, as the lobby is now.
  stretchFor({ from, to }) {
    this._look();
    const shared = (s) => Math.min(s.to, to) - Math.max(s.from, from);
    const best = this._stretches.reduce((a, b) => (a && shared(a) >= shared(b) ? a : b), null);
    return best && shared(best) > 0 ? best : null;
  },

  // Where the stalls stand along tiles `from` to `to`: [tile, ...], each its
  // left edge. They keep clear of shafts and stairs, and each bit of open
  // lobby between those has its stalls in the middle of it.
  stallsAlong({ from, to }) {
    const key = `${World.version}:${from}:${to}`;
    if (this._stalls && this._stalls.key === key) return this._stalls.stalls;
    this._look();
    const stalls = [];
    const pitch = STALL_TILES + STALL_GAP_TILES;
    let start = from;
    for (let tile = from; tile <= to; tile++) {
      if (tile < to && this._tiles.get(tile) === "lobby") continue;
      const open = tile - start;
      const count = Math.floor((open + STALL_GAP_TILES) / pitch);
      const margin = (open - (count * pitch - STALL_GAP_TILES)) / 2;
      for (let i = 0; i < count; i++) stalls.push(start + margin + i * pitch);
      start = tile + 1;
    }
    this._stalls = { key, stalls };
    return stalls;
  },

  // The widest bit of open lobby from `from` to `to`, clear of shafts and
  // stairs: { from, to }, or null. The market's banner hangs there.
  widestOpen({ from, to }) {
    this._look();
    let best = null;
    let start = from;
    for (let tile = from; tile <= to; tile++) {
      if (tile < to && this._tiles.get(tile) === "lobby") continue;
      if (tile > start && (!best || tile - start > best.to - best.from)) best = { from: start, to: tile };
      start = tile + 1;
    }
    return best;
  },

  // Somewhere at the stalls to stand: in front of one, or, in a lobby too full
  // of shafts for any, on any bit of lobby. Null if there's no lobby left.
  pickSpot() {
    const stalls = this.stallsAlong(this.running);
    if (stalls.length) return stalls[Math.floor(Math.random() * stalls.length)] + 0.4 + Math.random() * (STALL_TILES - 0.8);
    const tiles = this.lobbyTiles(this.running);
    return tiles.length ? tiles[Math.floor(Math.random() * tiles.length)] + 0.5 : null;
  },

  lobbyTiles({ from, to }) {
    const tiles = [];
    for (let tile = from; tile < to; tile++) if (this.isLobby(tile)) tiles.push(tile);
    return tiles;
  },

  // Where someone comes in or leaves: anywhere along the lobby, like everyone
  // else, but a short walk from `x` rather than at it, or they'd pop up at
  // the stall. (In a small lobby, as far as it goes.)
  pickDoor(x) {
    const near = [];
    let furthest = null;
    for (let tile = Math.floor(x) - MARKET_WALK_TILES[1]; tile <= x + MARKET_WALK_TILES[1]; tile++) {
      if (!this.isLobby(tile) || !Routing.canWalk(0, x, tile)) continue;
      const away = Math.abs(tile + 0.5 - x);
      if (away >= MARKET_WALK_TILES[0]) near.push(tile + 0.5);
      if (furthest === null || away > Math.abs(furthest - x)) furthest = tile + 0.5;
    }
    return near.length ? near[Math.floor(Math.random() * near.length)] : furthest;
  },

  // --- Booking ---

  // The Saturday of the next market that could be booked now.
  nextSaturday() {
    const saturday = Clock.day - (Clock.day % 7) + SATURDAY;
    return Clock.totalMinutes < this.opensAt(saturday) ? saturday : saturday + 7;
  },

  opensAt(day) {
    return day * MINUTES_PER_DAY + MARKET_HOURS[0] * 60;
  },

  // Why this stretch can't hold one, and how to fix it; null if it can.
  refusal(stretch) {
    if (Ratings.stars < MARKET_UNLOCKS_AT) return `Makers' Markets unlock at ${MARKET_UNLOCKS_AT}★: ${howToReach(starTarget(MARKET_UNLOCKS_AT))}.`;
    const tiles = stretch ? stretch.lobbyTiles : 0;
    if (tiles >= MARKET_MIN_TILES) return null;
    return `A Makers' Market needs ${MARKET_MIN_TILES} tiles of lobby in one stretch, and this one has ${tiles}: draw ${MARKET_MIN_TILES - tiles} more next to it. Lobby can go over elevators and stairs, and one between two pieces of lobby joins them.`;
  },

  book(stretch, every) {
    const reason = this.refusal(stretch);
    if (reason) return { ok: false, reason };
    // Changing between once and every weekend is still the same booking.
    const before = this.booking;
    this.booking = { from: stretch.from, to: stretch.to, every, day: before ? before.day : this.nextSaturday() };
    if (before && before.repeat && every) this.booking.repeat = true;
    this._warned = false;
    return { ok: true };
  },

  // Nothing has been paid for a market that hasn't opened. One under way
  // carries on.
  cancel() {
    this.booking = null;
  },

  // The crowd a market would bring with the studios rented now.
  expected() {
    const studios = World.rooms.filter((r) => MARKET_CRAFTS.includes(r.type) && r.status === "occupied");
    const crafts = MARKET_CRAFTS.filter((craft) => studios.some((r) => r.type === craft));
    const missing = MARKET_CRAFTS.filter((craft) => !crafts.includes(craft));
    const crowd = Math.round(Math.min(studios.length, MARKET_MAX_STUDIOS) * (missing.length ? 1 : MARKET_ALL_CRAFTS));
    return { studios: studios.length, crafts, missing, crowd, takings: 2 * crowd * MARKET_SPEND };
  },

  // --- The weekend ---

  // Are the stalls up right now?
  isOpen() {
    return !!this.running && this.running.day === Clock.day && Clock.hour < MARKET_HOURS[1];
  },

  // Called each step, after people.js (so whoever finishes at 4pm has paid
  // before the market is counted up).
  update() {
    const now = Clock.totalMinutes;
    if (this.running && !this.lobbyTiles(this.running).length) this.finish(true); // before checkStretch, whose notice it gives too
    if (this.booking) {
      if (now >= this.opensAt(this.booking.day)) this.open();
      else if (this._checked !== World.version) this.checkStretch();
    }
    const market = this.running;
    if (!market) return;
    if (market.day !== Clock.day && now >= this.opensAt(Clock.day)) {
      const { crowd, crafts } = this.expected();
      Object.assign(market, { day: Clock.day, crowd, sent: 0, crafts });
      this._labelAt = now + MARKET_LABEL_MINUTES;
    }
    if (market.day === Clock.day) {
      const window = (MARKET_LAST_ARRIVAL_HOUR - MARKET_HOURS[0]) * 60;
      while (market.sent < market.crowd && now >= this.opensAt(market.day) + ((market.sent + 0.5) / market.crowd) * window) {
        market.sent++;
        this.bringVisitor();
      }
      if (this._labelAt === null) this._labelAt = now + MARKET_LABEL_MINUTES; // just loaded
      if (this._unlabelled > 0 && (now >= this._labelAt || !this.isOpen())) this.label();
    }
    if (Clock.day > market.saturday && Clock.hour >= MARKET_HOURS[1]) this.finish(false);
  },

  // Tell the player as soon as the lobby they've booked gets too narrow, while
  // there's time to draw it back; once, until it's put right.
  checkStretch() {
    this._checked = World.version;
    const stretch = this.stretchFor(this.booking);
    const short = !stretch || stretch.lobbyTiles < MARKET_MIN_TILES;
    if (short && !this._warned) {
      UI.announce(`The Makers' Market booked for Saturday needs ${MARKET_MIN_TILES} tiles of lobby in one stretch, and there ${stretch && stretch.lobbyTiles === 1 ? "is" : "are"} ${stretch ? stretch.lobbyTiles : 0} now. Draw it wider by 10am on Saturday, or it's called off. You won't have paid anything.`);
    }
    this._warned = short;
  },

  // Saturday, 10am: pay and put up the stalls, or call it off.
  open() {
    const booking = this.booking;
    const stretch = this.stretchFor(booking);
    if (!stretch || stretch.lobbyTiles < MARKET_MIN_TILES) {
      this.booking = null;
      UI.announce(`The Makers' Market is called off: its lobby has ${stretch ? stretch.lobbyTiles : 0} tiles in one stretch now, and it needs ${MARKET_MIN_TILES}. You haven't paid anything. Draw the lobby wider, then click it to book another.`);
      return;
    }
    const next = booking.every ? { from: stretch.from, to: stretch.to, every: true, day: booking.day + 7 } : null;
    if (next && booking.repeat) next.repeat = true;
    if (World.money < MARKET_COST) {
      this.booking = next;
      UI.announce(`There's no Makers' Market this weekend: it costs ${World.formatMoney(MARKET_COST)} as it opens, and you have ${World.formatMoney(World.money)}. ${next ? "It's still booked for next weekend." : "Click the lobby to book another."}`);
      return;
    }
    if (next) next.repeat = true;
    this.booking = next;
    World.money -= MARKET_COST;
    this.running = { from: stretch.from, to: stretch.to, saturday: booking.day, repeat: !!booking.repeat, visitors: 0, takings: 0, day: null, crowd: 0, sent: 0, crafts: [] };
    this.popup(`Makers' Market -${World.formatMoney(MARKET_COST)}`, "#ff9d9d");
  },

  // Sunday, 4pm (or `early`, with no lobby left): count it up. A market held
  // every weekend only makes an announcement the first time, and when it
  // starts making or losing money; otherwise a label over the lobby does,
  // and its panel has the figures (`last`).
  finish(early) {
    const { visitors, takings, repeat } = this.running;
    const ahead = takings - MARKET_COST;
    const changed = !this.last || (this.last.takings >= MARKET_COST) !== (ahead >= 0);
    if (this._unlabelled > 0) this.label();
    const result = ahead === 0 ? "broke even" : ahead > 0 ? `made ${World.formatMoney(ahead)}` : `lost ${World.formatMoney(-ahead)}`;
    const people = `${visitors.toLocaleString()} visitor${visitors === 1 ? "" : "s"}`;
    if (early || !repeat || changed) {
      const why = early ? "The Makers' Market closed early: there's no lobby left where its stalls were." : "The Makers' Market is over.";
      const advice = ahead < 0 && !early ? ` ${this.advice()}` : "";
      // There's one banner, so the next booking's warning goes in this one.
      const next = early && this.booking ? ` Next Saturday's is still booked: draw ${MARKET_MIN_TILES} tiles of lobby there by 10am that day, or it's called off.` : "";
      if (next) this._warned = true;
      UI.announce(`${why} ${people} spent ${World.formatMoney(takings)} at the stalls. It cost ${World.formatMoney(MARKET_COST)}, so it ${result}.${advice}${next}`);
    } else {
      this.popup(`Market over: ${people}, ${result}`, ahead >= 0 ? "#7dffa0" : "#ff9d9d");
    }
    this.last = { visitors, takings, middle: this.middle() };
    this.running = null;
  },

  // Midnight (economy.js): the day's takings are banked.
  bank() {
    if (!this.till) return;
    World.money += this.till;
    this.popup(`Market +${World.formatMoney(this.till)}`, "#7dffa0");
    this.till = 0;
  },

  label() {
    this.popup(`+${World.formatMoney(this._unlabelled)} at the stalls`, "#c8f7d4");
    this._unlabelled = 0;
    this._labelAt = Clock.totalMinutes + MARKET_LABEL_MINUTES;
  },

  // A label over the middle of the stalls, or (Sunday's takings are banked
  // after it's over) where they were.
  popup(text, color) {
    Economy.popup(this.middle(), 0, text, color);
  },

  middle() {
    return this.running ? (this.running.from + this.running.to) / 2 : this.last.middle;
  },

  // --- Its visitors ---

  // The piece of lobby at this spot, if there's one.
  lobbyRoomAt(x) {
    const room = World.roomAt(0, Math.floor(x));
    return room && room.type === "lobby" ? room : null;
  },

  bringVisitor() {
    const x = this.pickSpot();
    People.addShopper(this.lobbyRoomAt(x), MARKET_SPEND);
    Object.assign(People.list[People.list.length - 1], { atMarket: true, browseX: x, doorX: this.pickDoor(x) });
  },

  // Where they come in or go out. If the lobby has gone from there since,
  // somewhere else near.
  doorPoints(person) {
    if (!this.isLobby(person.doorX)) person.doorX = this.pickDoor(person.x);
    return person.doorX === null ? [] : [{ floor: 0, x: person.doorX }];
  },

  // Their only way of getting about: straight along the ground floor. Null,
  // and they're gone, if the floor between has been knocked out.
  walk(start, goal) {
    if (!Routing.canWalk(0, start.x, goal.x)) return null;
    return { start, goal, legs: start.x === goal.x ? [] : [{ type: "walk", floor: 0, toX: goal.x }], cost: Math.abs(start.x - goal.x) };
  },

  // Called by shops.js as one reaches their stall. Nobody stays past closing.
  onArrived(person) {
    const closes = Clock.day * MINUTES_PER_DAY + MARKET_HOURS[1] * 60;
    person.idleUntil = Math.min(Clock.totalMinutes + randomBetween(MARKET_STAY_MINUTES), closes);
  },

  // Called by people.js when one has finished at the stalls: they pay, and
  // maybe go on upstairs. Returns true if so; otherwise they go home.
  checkout(person) {
    person.bought = this.running ? person.budget : 0;
    person.doorX = this.pickDoor(person.x) ?? person.doorX;
    if (!this.running) return false;
    person.hasBag = true;
    this.till += person.bought;
    this._unlabelled += person.bought;
    this.running.takings += person.bought;
    this.running.visitors++;
    return Math.random() * MARKET_UPSTAIRS < 1 && this.goUpstairs(person);
  },

  // On to a shop or food place above the ground floor that's open, in its
  // visiting hours, with room, and not too far from where they stand
  // (shops.js), picked at random from those.
  goUpstairs(person) {
    const here = { floor: 0, x: person.x };
    const places = World.rooms.filter((room) => {
      if (room.floor < 1 || !isStorefront(room) || !Shops.isOpen(room)) return false;
      const { hours } = ROOM_TYPES[room.type].visitors;
      return Clock.hour >= hours[0] && Clock.hour < hours[1];
    });
    while (places.length) {
      const [room] = places.splice(Math.floor(Math.random() * places.length), 1);
      if (Shops.isFull(room, false)) continue;
      const route = Routing.plan([here], [Shops.middle(room)]);
      if (!route || route.cost > MAX_VISITOR_TRIP_COST) continue;
      delete person.atMarket;
      delete person.doorX;
      Object.assign(person, {
        room, fromMarket: true, bought: null,
        budget: randomBetween(ROOM_TYPES[room.type].visitors.spend),
        browseX: room.tileStart + 0.5 + Math.random() * (roomWidth(room) - 1),
      });
      People.startTrip(person, "room", here, true);
      return true;
    }
    return false;
  },

  // Some lobby has been drawn, joined or demolished (people.js, before it
  // sorts out everyone else). Each visitor belongs to the piece of lobby at
  // their stall. One whose stall has gone heads home without buying.
  onLobbyChanged() {
    const all = World.rooms.filter((r) => r.type === "lobby");
    for (const person of People.list.filter((p) => p.atMarket)) {
      const room = this.lobbyRoomAt(person.browseX);
      if (room || all.length) person.room = room || all[0]; // (with none at all, they go with it)
      if (room || person.bought !== null) continue;
      person.bought = 0;
      if (person.route && person.target === "room") person.target = "offsite"; // people.js sends them that way
      person.idleUntil = Clock.totalMinutes;
    }
  },

  // --- What the player is told (ui.js) ---

  // How to draw a bigger crowd, from what's rented now.
  advice() {
    const { studios, missing } = this.expected();
    const parts = [];
    if (studios < MARKET_MAX_STUDIOS) parts.push(`each rented studio brings one more visitor a day, up to ${MARKET_MAX_STUDIOS} (you have ${studios})`);
    if (missing.length) parts.push(`all four crafts bring half as many again (you need ${listOf(missing)})`);
    if (!parts.length) return "This is the biggest crowd there is.";
    return `For a bigger crowd: ${parts.join(", and ")}.`;
  },

  // The lobby's panel: what a market here would bring, and what can be
  // chosen. { text, choices: [{ key, active, text, small, pick }] }
  panel(room) {
    const stretch = this.stretchAt(room.tileStart);
    const lines = [];
    const { booking, running } = this;
    if (running) {
      const today = this.isOpen() ? "on now" : Clock.day > running.saturday ? "opening soon" : "back tomorrow at 10am";
      lines.push(`This weekend's Makers' Market is ${today}: ${running.visitors} visitor${running.visitors === 1 ? "" : "s"} and ${World.formatMoney(running.takings)} so far.`);
    }
    const here = !!booking && this.stretchFor(booking) === stretch;
    const when = this.nextSaturday() > Clock.day - (Clock.day % 7) + SATURDAY ? "next" : "this";
    const refused = this.refusal(stretch);
    const choices = [];
    const cancel = { key: "cancel", active: false, text: running ? "Cancel the next market" : "Cancel the market", small: "free: nothing is paid yet", pick: () => this.cancel() };
    if (refused) {
      lines.push(refused);
      if (booking) {
        lines.push(here ? "The market booked here is called off if that isn't done by 10am on Saturday." : "A market is booked for another stretch of lobby.");
        choices.push(cancel);
      }
      return { text: lines.join("\n"), choices };
    }
    if (booking) {
      lines.push(`Booked ${here ? "here" : "for another stretch of lobby"}: ${booking.every ? `every weekend, from ${when} Saturday` : `${when} weekend`}. There's one market a weekend${here ? "." : ", so booking it here moves it."}`);
    } else if (!running) {
      lines.push("Hold a Makers' Market along this lobby: stalls of the tower's crafts on Saturday and Sunday, 10am to 4pm.");
    }
    const { crowd, takings } = this.expected();
    const ahead = takings - MARKET_COST;
    lines.push(`Expect about ${crowd} visitor${crowd === 1 ? "" : "s"} a day, spending ${World.formatMoney(takings)} over the weekend. It costs ${World.formatMoney(MARKET_COST)}, so it would ${ahead === 0 ? "break even" : ahead > 0 ? `make about ${World.formatMoney(ahead)}` : `lose about ${World.formatMoney(-ahead)}`}. ${this.advice()}`);
    lines.push(`You pay as it opens, at 10am on Saturday. Cancelling before then is free; after that there are no refunds.${World.money < MARKET_COST ? ` You have ${World.formatMoney(World.money)}: if you can't pay by then, there's no market that weekend.` : ""}`);
    if (this.last) lines.push(`Last time: ${this.last.visitors} visitors spent ${World.formatMoney(this.last.takings)}.`);
    const option = (every, text, small) => ({ key: every ? "every" : "once", active: here && booking.every === every, text, small, pick: () => this.book(this.stretchAt(room.tileStart), every) });
    choices.push(
      option(false, `Hold a market ${when} weekend`, "just the once"),
      option(true, "Hold a market every weekend", `${World.formatMoney(MARKET_COST)} each time`),
    );
    if (booking) choices.push(cancel);
    return { text: lines.join("\n"), choices };
  },

  // Hovering the lobby, once markets are unlocked.
  describeLobby(room) {
    const stretch = this.stretchAt(room.tileStart);
    if (this.isOpen() && this.stretchFor(this.running) === stretch) {
      return `Makers' Market · ${this.running.visitors} visitors and ${World.formatMoney(this.running.takings)} so far this weekend`;
    }
    const booked = this.booking && this.stretchFor(this.booking) === stretch;
    return `Lobby · ${booked ? "a Makers' Market is booked here: click to change it" : "click to hold a Makers' Market"}`;
  },
};
