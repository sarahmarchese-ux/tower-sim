// Amenities: rooms that help people rest (docs/amenities-plan.md). The
// Residents' Lounge (4★) is for the residents of condos, and the Makers'
// Common Room (3★) for the makers of studios.
//
// Both follow one rule. Each reaches its own floor and the `reach` floors
// above and below (rooms.js: 3), all the way along, as a Security office
// does. People whose own room is in reach rest faster while they're in it
// and in peace: residents at home half as fast again, and makers at work
// twice as fast (`restBonus`). That's all. Nobody makes a trip to one, since
// that would be one more elevator ride, and it has no staff, only upkeep
// (economy.js). So it's a comfort, and doesn't stand in for good elevators.
//
// It changes how fast people rest and nothing else (stress.js), so the rest
// of the rules about resting still hold. Someone hearing noise isn't resting,
// so it does nothing for them. Someone hurt can't rest below HURT_STRESS until
// they've recovered. Nobody away from their room gets any more from it, and
// nor does anyone with a fire, a leak or an accident in their room right now.
//
// Two in reach count once. Planters beside a room help too, a person for each
// tile (decorations.js), and anything else that helps people rest should be
// added in restBonus() below. Bonuses add up rather than multiply, and stop at
// MAX_REST_BONUS, so no pile of them can make up for bad elevators.
//
// What's in reach only changes when the building does, so it's worked out
// then (World.version) and kept. Nothing here is saved: it all follows from
// where the rooms are.
//
// The Rooftop Garden (4★; docs/rewards-plan.md, RooftopGarden below) is a
// different thing: not faster rest, but a lift once a day. At 8pm, condo
// residents and hotel guests at home on the floors below it lose some
// stress.

const GARDEN_LIFT_HOUR = 20; // 8pm (to be tuned)
const MAX_REST_BONUS = 1; // rest is never more than twice as fast, whatever helps (to be tuned)

const Amenities = {
  _version: -1,
  _floors: new Map(), // amenity type -> the floors its rooms reach, between them

  // The kind of amenity that helps the people of this room ("lounge" for a
  // condo, "commonRoom" for a studio), or null if none does.
  kindFor(room) {
    const { role } = ROOM_TYPES[room.type];
    return role === "resident" ? "lounge" : role === "maker" ? "commonRoom" : null;
  },

  // Does this amenity's reach take in this room's floor?
  covers(amenity, room) {
    return Math.abs(amenity.floor - room.floor) <= ROOM_TYPES[amenity.type].reach;
  },

  // Is there one of the right kind in reach of this condo or studio?
  isInReach(room) {
    if (this._version !== World.version) {
      this._version = World.version;
      this._floors = new Map();
      for (const { type, floor } of World.rooms) {
        const { helps, reach } = ROOM_TYPES[type];
        if (!helps) continue;
        if (!this._floors.has(type)) this._floors.set(type, new Set());
        for (let f = floor - reach; f <= floor + reach; f++) this._floors.get(type).add(f);
      }
    }
    const floors = this._floors.get(this.kindFor(room));
    return !!floors && floors.has(room.floor);
  },

  // How much faster the people of this room rest while they're in it: 0 for
  // no faster, 0.5 for half as fast again. With a `person`, theirs, including
  // a planter's tile if they have one.
  restBonus(room, person) {
    let bonus = this.isInReach(room) ? ROOM_TYPES[this.kindFor(room)].restBonus : 0;
    if (person && Decorations.hasPlanter(person)) bonus += PLANTER_REST_BONUS;
    return Math.min(MAX_REST_BONUS, bonus);
  },

  // --- For tooltips ---

  // The condos (or studios) an amenity of this kind on this floor reaches,
  // and how many of those another one reaches already.
  roomsReached(amenity) {
    const rooms = World.rooms.filter((room) => this.kindFor(room) === amenity.type && this.covers(amenity, room));
    const others = World.rooms.filter((other) => other !== amenity && other.type === amenity.type);
    return { rooms, shared: rooms.filter((room) => others.some((other) => this.covers(other, room))).length };
  },

  // "reaches 3F–9F: 24 condos (2 empty)", for one that's built or about to
  // be ({ type, floor } is enough).
  describeReach(amenity) {
    const { helps } = ROOM_TYPES[amenity.type];
    const { rooms } = this.roomsReached(amenity);
    const what = helps === "resident" ? "condo" : "studio";
    const empty = rooms.filter((room) => room.status !== "occupied").length;
    return `reaches ${Security.coverageLabel(amenity)}: ${rooms.length} ${what}${rooms.length === 1 ? "" : "s"}${empty ? ` (${empty} empty)` : ""}`;
  },

  // What one does, and what it costs to run.
  describe(amenity) {
    const { name, restBonus, helps, upkeepPerDay } = ROOM_TYPES[amenity.type];
    const who = helps === "resident" ? "residents at home" : "makers at work";
    return `${name} · ${this.describeReach(amenity)} · ${who} there rest ${1 + restBonus}× as fast · ${World.formatMoney(upkeepPerDay)} a day to run · nobody has to visit it`;
  },

  // Why one helps nobody, or nobody new, if so; null otherwise.
  warning(amenity) {
    const { name, helps, reach } = ROOM_TYPES[amenity.type];
    const { rooms, shared } = this.roomsReached(amenity);
    const what = helps === "resident" ? "condos" : "studios";
    if (!rooms.length) return `No ${what} within ${reach} floors, so it helps nobody: it's for ${what} up to ${reach} floors above or below.`;
    if (shared === rooms.length) return `Another ${name} reaches all of these ${what} already, and two don't help twice. Put them further apart.`;
    return null;
  },

  // For a condo's or studio's tooltip, once the star that unlocks its
  // amenity is earned (or there's one in reach all the same). Null for any
  // other room.
  describeRoom(room) {
    const kind = this.kindFor(room);
    if (!kind) return null;
    const { name, restBonus, reach, unlocksAt } = ROOM_TYPES[kind];
    if (this.isInReach(room)) return `${name} in reach: rests ${1 + restBonus}× as fast ${kind === "lounge" ? "at home in peace" : "at work"}`;
    return Ratings.stars >= unlocksAt ? `no ${name} within ${reach} floors` : null;
  },
};

// The Rooftop Garden. It goes only on the top floor (World.canPlaceRoom), and
// reaches the `reachBelow` floors under it (not its own), all the way along.
// Once a day, at 8pm, each condo resident and hotel guest who's at home on
// those floors loses `eveningLift` stress. It's a one-off, apart from resting,
// so it adds to a lounge and ignores MAX_REST_BONUS, and it does so whether or
// not there's noise. Someone hurt still can't go below HURT_STRESS
// (Stress.add). Two in reach count once.
//
// It needs open sky: floor built anywhere above its floor, even bare floor,
// stops it working until that's demolished. (A shaft can't reach higher
// without floor, so shafts and stairs never count by themselves.)
//
// "Once a day" is worked out from the clock alone: `_lastEvening` counts the
// 8pms that have gone by, and a lift happens when the count goes up. It isn't
// saved, as loading a save sets it from the saved clock (reset), so a save made
// either side of 8pm gets exactly one. A garden built after 8pm waits for the
// next evening.
const RooftopGarden = {
  _lastEvening: null, // see above; null until the first look
  _covered: new Set(), // ids of gardens already known to be built over

  eveningOf(minutes) {
    return Math.floor((minutes - GARDEN_LIFT_HOUR * 60) / MINUTES_PER_DAY);
  },

  // A game has just been loaded: 8pms before its clock have been dealt with,
  // and a garden that's already built over isn't news.
  reset() {
    this._lastEvening = this.eveningOf(Clock.totalMinutes);
    this._covered = new Set(this.all().filter((g) => !this.hasOpenSky(g)).map((g) => g.id));
  },

  all() {
    return World.rooms.filter((room) => ROOM_TYPES[room.type].openSky);
  },

  hasOpenSky(garden) {
    return World.height() - 1 <= garden.floor;
  },

  // The floors a garden on this floor reaches, lowest first. Ground at least.
  floorsReached(floor) {
    const floors = [];
    for (let f = Math.max(0, floor - ROOM_TYPES.roofGarden.reachBelow); f < floor; f++) floors.push(f);
    return floors;
  },

  reaches(garden, room) {
    return this.floorsReached(garden.floor).includes(room.floor);
  },

  // Is this condo or hotel room in reach of a garden that's working?
  isInReach(room) {
    return this.all().some((g) => this.hasOpenSky(g) && this.reaches(g, room));
  },

  update() {
    const evening = this.eveningOf(Clock.totalMinutes);
    if (this._lastEvening === null) this._lastEvening = evening;
    if (evening <= this._lastEvening) return;
    this._lastEvening = evening;
    const open = this.all().filter((g) => this.hasOpenSky(g));
    if (!open.length) return;
    for (const garden of open) garden.upkeepDue = true;
    for (const person of People.list) {
      if ((person.role !== "resident" && person.role !== "guest") || person.state !== "inRoom" || person.movingIn || person.movingOut) continue;
      if (open.some((g) => this.reaches(g, person.room))) Stress.add(person, -ROOM_TYPES.roofGarden.eveningLift);
    }
  },

  // Floor has been built or demolished: a garden that has just lost its sky
  // says so, once. (One that gets it back can say so again another time.)
  onFloorsChanged() {
    for (const garden of this.all()) {
      if (this.hasOpenSky(garden)) {
        this._covered.delete(garden.id);
      } else if (!this._covered.has(garden.id)) {
        this._covered.add(garden.id);
        UI.announce(`Your Rooftop Garden on ${floorLabel(garden.floor)} has lost its open sky, so it's resting, with no upkeep for the evenings it misses. ` +
          `${this.howToOpen(garden)} Or demolish the garden to get all ${World.formatMoney(roomCost(garden))} back and build it higher up.`);
      }
    }
  },

  // --- For tooltips and hints ---

  // Any floor higher up shades it, however far off, so say how far up to look.
  howToOpen(garden) {
    return `To open it again, demolish all the floor above ${floorLabel(garden.floor)} (there's some up to ${floorLabel(World.height() - 1)}).`;
  },

  // The residents and guests living on the floors a garden here would reach.
  peopleReached(garden) {
    const people = People.list.filter((p) => (p.role === "resident" || p.role === "guest") && !p.movingIn && !p.movingOut && this.reaches(garden, p.room));
    return { residents: people.filter((p) => p.role === "resident").length, guests: people.filter((p) => p.role === "guest").length };
  },

  // "reaches 11F–15F: 12 residents and 3 guests live there", for one that's
  // built or about to be ({ floor } is enough).
  describeReach(garden) {
    const floors = this.floorsReached(garden.floor);
    const { residents, guests } = this.peopleReached(garden);
    const count = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;
    return `reaches ${floorLabel(floors[0])}–${floorLabel(floors[floors.length - 1])}: ${count(residents, "resident")} and ${count(guests, "guest")} live there`;
  },

  describe(garden) {
    const { name, eveningLift, upkeepPerDay } = ROOM_TYPES[garden.type];
    const sky = this.hasOpenSky(garden) ? `open sky · ${World.formatMoney(upkeepPerDay)} a day to run` : "no open sky, so it isn't working";
    return `${name} · ${this.describeReach(garden)} · at 8pm each day, those at home there lose ${eveningLift} stress · ${sky} · nobody has to visit it`;
  },

  warning(garden) {
    if (!this.hasOpenSky(garden)) {
      return `Floor is built above ${floorLabel(garden.floor)}, so the garden has no sky, and no upkeep for the evenings it misses. ${this.howToOpen(garden)} Or demolish the garden to get all ${World.formatMoney(roomCost(garden))} back and build it on the top floor.`;
    }
    if (this.all().some((other) => other !== garden && other.floor === garden.floor)) {
      return "Another Rooftop Garden reaches these floors already, and two don't help twice.";
    }
    const homes = World.rooms.some((room) => (room.type === "condo" || isHotel(room)) && this.reaches(garden, room));
    return homes ? null : "No condos or hotel rooms on those floors yet, so it helps nobody.";
  },

  // What demolishing one would give back.
  demolishNote(garden) {
    const { name, upkeepPerDay } = ROOM_TYPES[garden.type];
    const amount = World.formatMoney(roomRefund(garden));
    const back = this.hasOpenSky(garden) ? `${amount} back` : `all ${amount} back, as it has lost its sky`;
    const owed = garden.upkeepDue ? `, less ${World.formatMoney(upkeepPerDay)} upkeep for this evening` : "";
    return `Demolish the ${name}: ${back}${owed}`;
  },

  // For a condo's or hotel room's tooltip.
  describeRoom(room) {
    const { role } = ROOM_TYPES[room.type];
    if ((role !== "resident" && role !== "guest") || !this.isInReach(room)) return null;
    return `Rooftop Garden above: ${ROOM_TYPES.roofGarden.eveningLift} stress off at home at 8pm`;
  },
};

World.subscribe((event) => {
  if (event === "floorsChanged") RooftopGarden.onFloorsChanged();
});
