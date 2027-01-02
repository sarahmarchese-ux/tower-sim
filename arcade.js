// The Arcade (4★; docs/arcade-plan.md): somewhere to have fun after work, in
// the evening, or on a day out.
//
// It goes in a basement, or on the first floors above a lobby or sky lobby
// (rooms.js: `aboveLobby`), so its crowd stays close to where people come in.
// The floors are worked out from where the lobbies are. An arcade whose lobby
// is demolished later stays, and works as ever: only building is refused.
//
// It has no tenant and no staff. It's open 11am to 11pm every day, and costs
// its upkeep at midnight, less what visitors from outside have paid. Everyone
// who lives, works or stays in the tower plays free. Who comes:
//
//   - Makers, on a weekday evening. About 1 in ARCADE_MAKER_ODDS stops in on
//     the way out, if it's a short detour: no more than ARCADE_DETOUR_COST on
//     top of the trip out they'd make anyway. They play, then go home by the nearest way out.
//   - Residents and hotel guests, at home in the evening. About 1 in
//     ARCADE_EVENING_ODDS goes to the nearest arcade at some moment in
//     ARCADE_EVENING_HOURS, if it's no further than they'd go for dinner
//     (MAX_DINNER_TRIP_COST), and then home again. Each decides once a day,
//     the first time they're at home in those hours.
//   - Visitors from outside, all day, on foot or by car, by exactly the rules
//     for a shop's (shops.js sends them: the arcade's `visitors` are in
//     rooms.js). So they stay away if it's too far, and pay less after a long
//     trip. They're shoppers whose room is the arcade (people.js).
//
// One evening out a night: anyone going to a film (movietheatre.js) doesn't play
// too. They've made up their mind about that first, and count as having decided
// about the arcade for the day.
//
// Dinner. Nobody can be in two places: an evening out is only planned at home
// (people.js), and someone with a dinner to go to goes to that first, and may
// play afterwards if they're back in time. Someone who plays while their dinner time
// goes by has dinner when they're back, later than usual (`lateDinner`, used by
// restaurants.js), so playing never costs anybody their dinner.
//
// Machines. An arcade has ARCADE_MACHINES, one for each person playing or on
// their way, so nobody sets off without one and it's kept for them. At most
// ARCADE_VISITORS of them are for people from outside. With several arcades,
// people go to the nearest with a machine free (for a maker, the one least
// out of their way).
//
// A visit takes ARCADE_RELIEF off, once, when they've finished playing, as
// well as the usual rest for someone sitting down. Visitors from outside
// have no stress to keep. Anyone hurt stays at home until they've recovered.
//
// When it closes, everyone playing has just finished, and anyone still on
// their way turns back (so they do if it's demolished). Anyone who can't get
// there after all goes back to what they'd otherwise be doing.
//
// While it's open it's as noisy as a woodwork studio (stress.js). No incident
// of its own happens here, and with nobody living or working in it, smoke
// and leaks pass it by.
//
// On a person, only once they've something to do with an arcade, so an older
// save saves back the same: `arcadeDay` (the game day their plan is for),
// `arcadeAt` (when they mean to set off, in minutes after midnight),
// `arcadeRoom` (the arcade they're playing at or on their way to),
// `arcadeX` (where in it), `arcadeDoneAt` (when they'll have finished) and
// `lateDinner` ({ day, at }). On an arcade: its `till`, `takenYesterday`, and
// `played` ({ day, maker, resident, guest, visitor }, how many of each have
// played today).

// Starting numbers, all still to be tuned in playtests. (Its size, price,
// upkeep, noise and visitors are in rooms.js.)
const ARCADE_HOURS = [11, 23]; // every day
const ARCADE_MACHINES = 30; // everyone playing or on their way, at once
const ARCADE_VISITORS = 12; // ...and no more of them than this from outside
const ARCADE_MAKER_ODDS = 3; // about one maker in this many stops in on the way out
// What a maker will add to their trip out: twice what a shopper will for a snack.
// At a snack's 24 hardly anyone passed even a good spot in a wide real tower.
const ARCADE_DETOUR_COST = 48;
const ARCADE_EVENING_ODDS = 3; // about one resident or guest in this many goes, each evening
const ARCADE_EVENING_HOURS = [18.5, 20.5]; // when residents and guests set off
const ARCADE_PLAY_MINUTES = [30, 60];
const ARCADE_RELIEF = 20; // stress off for a visit

const Arcades = {
  _version: -1,
  _all: [],
  _reaches: new Map(), // where an arcade is (or might go) -> whose rooms are near enough; see reachOf

  // The tower's arcades. Kept until the building changes, since everyone at
  // home asks in the evening.
  all() {
    if (this._version !== World.version) {
      this._version = World.version;
      this._all = World.rooms.filter((room) => room.type === "arcade");
      this._reaches = new Map();
    }
    return this._all;
  },

  isOpen() {
    return Clock.hour >= ARCADE_HOURS[0] && Clock.hour < ARCADE_HOURS[1];
  },

  closesAt() {
    return Clock.day * MINUTES_PER_DAY + ARCADE_HOURS[1] * 60;
  },

  // --- Machines ---

  // People of the tower playing here or on their way.
  ownPlayers(arcade) {
    return People.list.filter((p) => p.arcadeRoom === arcade);
  },

  // Visitors from outside, the same. One who has finished leaves their
  // machine to the next.
  visitorsAt(arcade) {
    return People.list.filter((p) => p.role === "shopper" && p.room === arcade && p.bought === null && !p.movingOut);
  },

  taken(arcade) {
    return this.ownPlayers(arcade).length + this.visitorsAt(arcade).length;
  },

  hasMachine(arcade) {
    return this.isOpen() && this.taken(arcade) < ARCADE_MACHINES;
  },

  // For shops.js: no room for another visitor, on foot or by car.
  isFullForVisitors(arcade) {
    return !this.hasMachine(arcade) || this.visitorsAt(arcade).length >= ARCADE_VISITORS;
  },

  // --- Who goes ---

  // The nearest arcade with a machine free, no more than MAX_DINNER_TRIP_COST
  // away; null if none.
  nearest(from) {
    const free = this.all().filter((arcade) => this.hasMachine(arcade));
    return free[Routing.cheapestOf(from, free.map((arcade) => Shops.middle(arcade)), MAX_DINNER_TRIP_COST)] || null;
  },

  // The arcade with a machine free that's least out of a maker's way home
  // studio, if it's a short enough detour: by the layout, which is quick to
  // tell and rules most of a big tower out, and then with the queues as they
  // are. Each one's way out counts as part of the trip to it, so one plan
  // finds the best.
  onTheWayOut(studio, from) {
    return this.leastDetour(from, this.all().filter((arcade) => this.hasMachine(arcade) && this.reachOf(arcade)(studio)), ARCADE_DETOUR_COST);
  },

  // The same, among any `places`, for a detour of no more than `detour`: a Movie Theatre
  // is on somebody's way home by the same sum (movietheatre.js).
  leastDetour(from, places, detour) {
    const lobbies = Routing.lobbyPoints();
    const open = [];
    for (const place of places) {
      const out = Routing.plan([Shops.middle(place)], lobbies);
      if (out) open.push({ place, ...Shops.middle(place), extra: out.cost });
    }
    if (!open.length) return null;
    const usual = Routing.plan([from], lobbies);
    if (!usual) return null;
    const best = Routing.cheapestOf(from, open, usual.cost + detour);
    return best < 0 ? null : open[best].place;
  },

  // Off they go, at their next question of where to be (people.js).
  sendTo(person, arcade) {
    person.arcadeRoom = arcade;
    person.arcadeX = arcade.tileStart + 0.5 + Math.random() * (roomWidth(arcade) - 1);
  },

  homeSpot(person) {
    return { floor: person.room.floor, x: People.homeX(person) };
  },

  // Called by people.js for a maker in their studio: once their weekday is
  // over, do they stop in on the way out?
  planAfterWork(person, now) {
    if (Clock.isWeekend || person.arcadeDay === Clock.day || !this.all().length) return;
    if (now - Clock.day * MINUTES_PER_DAY < person.leaveAt) return;
    person.arcadeDay = Clock.day;
    if (!this.isOpen() || Stress.isHurt(person) || Math.random() * ARCADE_MAKER_ODDS >= 1) return;
    const arcade = this.onTheWayOut(person.room, this.homeSpot(person));
    if (arcade) this.sendTo(person, arcade);
  },

  // Called by people.js for a resident or guest at home, after any dinner
  // has been planned. The first time they're in of an evening they decide
  // whether to go, and when.
  planEvening(person, now) {
    const minute = now - Clock.day * MINUTES_PER_DAY;
    const [from, to] = ARCADE_EVENING_HOURS.map((h) => h * 60);
    if (minute < from || minute >= to || !this.all().length) return;
    if (person.arcadeDay !== Clock.day) {
      person.arcadeDay = Clock.day;
      delete person.arcadeAt;
      if (Math.random() * ARCADE_EVENING_ODDS < 1) person.arcadeAt = randomBetween([minute, to]);
    }
    if (person.arcadeAt === undefined || minute < person.arcadeAt) return;
    if (person.dinnerRoom && person.dinnerDay === Clock.day && Restaurants.isDinnerTime(person, now)) return; // dinner first, and perhaps a game after
    delete person.arcadeAt;
    if (Stress.isHurt(person)) return;
    const arcade = this.nearest(this.homeSpot(person));
    if (arcade) this.sendTo(person, arcade);
  },

  // --- Playing ---

  // Called by people.js when one of the tower's people gets there.
  onArrived(person) {
    if (person.movingOut || !person.arcadeRoom) return;
    if (!this.isOpen()) {
      this.goHome(person);
      return;
    }
    person.arcadeDoneAt = Math.min(Clock.totalMinutes + randomBetween(ARCADE_PLAY_MINUTES), this.closesAt());
    person.idleUntil = person.arcadeDoneAt;
  },

  // ...and by shops.js for a visitor from outside. Nobody stays past closing.
  onVisitorArrived(person) {
    person.idleUntil = Math.min(Clock.totalMinutes + randomBetween(ROOM_TYPES.arcade.visitors.stayMinutes), this.closesAt());
  },

  // Called by people.js when someone who was playing is ready to go.
  finish(person) {
    const arcade = person.arcadeRoom;
    if (!arcade) return; // sent away: they were leaving anyway
    const played = person.arcadeDoneAt !== undefined && Clock.totalMinutes >= person.arcadeDoneAt;
    this.forget(person);
    if (!played) return;
    Stress.add(person, -ARCADE_RELIEF);
    this.count(arcade, person.role);
    // Dinner time may have gone by while they played, or may on the way home:
    // tonight's is whenever they're back (restaurants.js), if that's later.
    if (person.dinnerAt !== undefined && person.dinnerDay !== Clock.day) {
      person.lateDinner = { day: Clock.day, at: Math.max(Clock.minuteOfDay, person.dinnerAt) };
    }
  },

  count(arcade, who) {
    if (!arcade.played || arcade.played.day !== Clock.day) arcade.played = { day: Clock.day, maker: 0, resident: 0, guest: 0, visitor: 0 };
    arcade.played[who]++;
  },

  playedToday(arcade) {
    return arcade.played && arcade.played.day === Clock.day ? arcade.played : { maker: 0, resident: 0, guest: 0, visitor: 0 };
  },

  // --- When it's off ---

  forget(person) {
    delete person.arcadeRoom;
    delete person.arcadeX;
    delete person.arcadeDoneAt;
  },

  // Someone playing or on their way goes back to whatever they'd be doing
  // otherwise: home, for most.
  goHome(person) {
    this.forget(person);
    const want = People.desiredLocation(person, Clock.totalMinutes);
    if (person.state === "playing") People.startTrip(person, want, { floor: person.floor, x: person.x }, true);
    else if (person.route && person.target === "arcade") {
      person.target = want;
      People.reroute(person);
    }
  },

  // Someone's leaving the tower for good (people.js), so they won't be
  // playing. Anyone already there goes in a few minutes.
  onSentAway(person) {
    if (!person.arcadeRoom) return;
    if (person.state === "playing") this.forget(person);
    else this.goHome(person);
  },

  // Called by people.js when one is demolished. Its visitors from outside go
  // with it, as a shop's do.
  onClosed(arcade) {
    for (const person of this.ownPlayers(arcade)) this.goHome(person);
  },

  // Called every step (main.js): once it's shut for the night, anyone who
  // hasn't got there yet turns back. Nobody holds that against the place.
  update() {
    if (this.isOpen() || !this.all().length) return;
    for (const person of [...People.list]) {
      if (!person.route) continue;
      if (person.arcadeRoom) this.goHome(person);
      else if (person.role === "shopper" && person.room.type === "arcade" && person.target === "room") {
        person.bought = 0;
        person.target = "offsite";
        People.reroute(person);
      }
    }
  },

  // --- Money ---

  // For the top bar: what visitors have paid today, in all of them.
  takingsToday() {
    return this.all().reduce((sum, arcade) => sum + (arcade.till || 0), 0);
  },

  // Midnight (economy.js): the day's takings are banked, beside its upkeep. (A
  // Movie Theatre's are, too.)
  bank(arcade) {
    const takings = arcade.till || 0;
    World.money += takings;
    arcade.till = 0;
    arcade.takenYesterday = takings;
    return takings;
  },

  // --- For tooltips ---

  // Is a room near enough to an arcade here ({ floor, tileStart }) for its
  // people to come? For a studio, hardly out of their way to a lobby; for
  // anyone else, a short trip. Returns a function of the room. Judged with nobody
  // queueing for an elevator, so it says what the layout allows, and each answer
  // is kept until the building changes. Two maps of the whole tower, from here and
  // from the lobbies, do for every room. Somewhere of another `width`, or worth another
  // `detour`, is judged in the same way: a Movie Theatre (movietheatre.js).
  reachOf({ floor, tileStart }, { width = ROOM_TYPES.arcade.width, detour = ARCADE_DETOUR_COST } = {}) {
    this.all(); // forgets them if the building has changed
    const key = `${floor}:${tileStart}:${width}:${detour}`;
    let near = this._reaches.get(key);
    if (near) return near;
    const here = { floor, x: tileStart + width / 2 };
    const fromHere = Routing.costsFrom([here]);
    const fromLobby = Routing.costsFrom(Routing.lobbyPoints());
    const out = fromLobby(here);
    const answers = new Map();
    near = (room) => {
      if (!answers.has(room)) {
        const spot = Shops.middle(room);
        const usual = fromLobby(spot); // Infinity, if they've no way out at all
        answers.set(room, ROOM_TYPES[room.type].role === "maker"
          ? usual < Infinity && fromHere(spot) + out <= usual + detour
          : fromHere(spot) <= MAX_DINNER_TRIP_COST);
      }
      return answers.get(room);
    };
    this._reaches.set(key, near);
    return near;
  },

  // Who could come, for tooltips: how many makers would pass it on their way
  // out, and how many residents and guests live or stay near enough.
  whoCould(spot, reach) {
    const near = this.reachOf(spot, reach);
    const counts = { maker: 0, resident: 0, guest: 0 };
    for (const person of People.list) {
      if (person.role in counts && !person.movingIn && !person.movingOut && near(person.room)) counts[person.role]++;
    }
    return counts;
  },

  // The condos and hotel rooms that would hear it: touching it, or right
  // above or below.
  homesBeside(arcade) {
    return World.rooms.filter((room) => (room.type === "condo" || isHotel(room)) && Stress.areNeighbours({ width: ROOM_TYPES.arcade.width, ...arcade }, room));
  },

  // While aiming one.
  describePlan(spot) {
    const { maker, resident, guest } = this.whoCould(spot);
    const { name, cost } = ROOM_TYPES.arcade;
    const homes = this.homesBeside(spot).length;
    return `${name}: ${World.formatMoney(cost)} · ${countOf(maker, "maker")} would pass it on their way out · ${countOf(resident, "resident")} and ${countOf(guest, "guest")} could come` +
      (homes ? ` · ${countOf(homes, "home")} would hear it` : "");
  },

  describe(arcade) {
    const { name, upkeepPerDay, noise } = ROOM_TYPES.arcade;
    const parts = [name];
    if (this.isOpen()) {
      parts.push("open until 11pm");
      const own = this.ownPlayers(arcade);
      const visitors = this.visitorsAt(arcade);
      const playing = own.filter((p) => p.state === "playing").length + visitors.filter((p) => p.state === "inRoom").length;
      const coming = own.length + visitors.length - playing;
      parts.push(`${playing} of ${ARCADE_MACHINES} machines in use${coming ? `, ${coming} kept for people on their way` : ""}`);
    } else parts.push("closed (open 11am–11pm)");
    const today = this.playedToday(arcade);
    parts.push(`played today: ${countOf(today.maker, "maker")}, ${countOf(today.resident, "resident")}, ${countOf(today.guest, "guest")} and ${countOf(today.visitor, "visitor")}`);
    const yesterday = arcade.takenYesterday === undefined ? "" : ` (yesterday ${World.formatMoney(arcade.takenYesterday)})`;
    parts.push(`visitors paid ${World.formatMoney(arcade.till || 0)} today${yesterday}, towards ${World.formatMoney(upkeepPerDay)} a day to run`);
    const { maker, resident, guest } = this.whoCould(arcade);
    parts.push(maker ? `${countOf(maker, "maker")} pass${maker === 1 ? "es" : ""} it on the way out` : "no makers pass it on their way out (it's best beside an elevator, with stairs from there down to the lobby)");
    parts.push(`${countOf(resident, "resident")} and ${countOf(guest, "guest")} near enough to come`);
    parts.push(`noise ${noise} while it's open`);
    return parts.join(" · ");
  },

  // What's wrong with where it is, if anything: [line, ...].
  warnings(arcade) {
    const lines = [];
    if (!Routing.isReachable(arcade)) return [`! ${UI.unreachableAdvice(arcade)}`];
    const { maker, resident, guest } = this.whoCould(arcade);
    if (!maker && !resident && !guest) lines.push("Nobody who lives, works or stays here is near enough to play. Makers stop in if it's a short detour on their way out, and residents and guests if it's a short trip.");
    const away = Shops.stayedAwayToday(arcade);
    if (away) lines.push(`${countOf(away, "visitor")} stayed away today: it's too far from the lobby or car park they'd have come by.`);
    const homes = this.homesBeside(arcade).length;
    if (homes) lines.push(`Noisy 11am–11pm, every day, for ${homes === 1 ? "a home" : `${homes} homes`} next door, above or below. Leave a gap or a floor between it and condos or hotel rooms.`);
    return lines;
  },

  // For a condo's or hotel room's tooltip: how much of the noise it hears is an
  // arcade's.
  noiseBeside(room) {
    return Stress.noisyNeighbours(room).filter((r) => r.type === "arcade").length * ROOM_TYPES.arcade.noise;
  },

  // The floors one can go on above ground, lowest first: the `aboveLobby`
  // floors over each lobby and sky lobby. A Movie Theatre's lower floor goes by
  // the same rule (`typeKey`), so it asks here too.
  floorsAllowed(typeKey = "arcade") {
    const floors = new Set();
    for (const room of World.rooms) {
      if (room.type !== "lobby" && room.type !== "skyLobby") continue;
      for (let up = 1; up <= ROOM_TYPES[typeKey].aboveLobby; up++) floors.add(room.floor + up);
    }
    return [...floors].sort((a, b) => a - b);
  },

  // Why one can't go on this floor, and where it can; null if it can.
  refusal(floor, typeKey = "arcade") {
    if (floor < 0) return null;
    const floors = this.floorsAllowed(typeKey);
    if (floors.includes(floor)) return null;
    const { plural, aboveLobby, floors: tall } = ROOM_TYPES[typeKey];
    const where = `${plural} go in a basement or ${tall > 1 ? "with their lower floor " : ""}on the first ${aboveLobby} floors above a lobby`;
    if (!floors.length) return `${where}: build a Lobby first`;
    return `${where}: here, that's ${listOf(floors.map(floorLabel))}`;
  },
};

// "1 maker", "12 makers".
function countOf(n, what) {
  return `${n.toLocaleString()} ${what}${n === 1 ? "" : "s"}`;
}
