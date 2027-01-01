// Parking (milestone 13): a second way in, below ground, and somewhere for
// condo owners to keep a car.
//
// A car park goes in a basement (rooms.js: `basementOnly`) and has spaces
// for cars. It has no staff, charges no fee and costs nothing to run: it
// pays off only through the drivers it brings. From milestone 14b it's
// dragged along the floor in bays of 4 tiles and 5 spaces, at $25,000 a
// bay ($5,000 a space), so it can be sized to the drivers it gets; one
// from an older save stays as it was, 16 tiles and 20 spaces, and refunds
// half the $20,000 it cost (rooms.js: parkingSpaces, roomCost).
//
// Drivers are visitors like shoppers, the lunch crowd and diners (shops.js
// sends them), and come on top of them: every shop, café, restaurant,
// Snack Bar and Arcade gets DRIVER_SHARE as many again by car, with the same rushes. A driver
// comes only if a car park has a free space and a way through to where
// they're going; with several, they use the one with the easiest trip,
// and if even that's too far they don't come (MAX_VISITOR_TRIP_COST,
// shops.js).
// They park, walk (or climb, or ride) from the car park, and go back to
// their car when they're done, so `parking` on a person is their car park
// and `space` the space their car is in. The space is theirs from the
// moment they arrive until they drive off. Like other visitors they spend
// less after a long trip and give up after one that feels like an hour,
// so a basement shop by the car park is the first thing they reach, and
// one high up adds to the elevator rush.
//
// Resident parking (docs/amenities-plan.md, slice 2): from 3★ each sold
// condo wants one space, shared by its household. The player marks each car
// park for visitors (as they all start) or for residents (`forResidents`
// on the room, left out otherwise so older saves save back the same), and
// only those people use it. One switched to residents sends no new drivers;
// those already parked finish their visit and leave as usual, and a space
// is a resident's once the driver's car has gone.
//
// Which condo has which space isn't stored: residentSpaces works it out,
// longest-sold condo first. A condo sold later never takes a space from an
// earlier one, so whoever has a space keeps one until the player takes
// spaces away, and a demolished car park or a condo changing hands needs no
// tidying up.
//
// It's kept apart from elevators on purpose: nobody travels to a space, so
// there's no route check, and residents come and go by the lobby as ever.
// A space only changes stress, once a night (nightly): a household without
// one gains NO_SPACE_STRESS each, and with one loses SPACE_COMFORT. For
// scale, someone at rest all day loses 12 (stress.js: REST_PER_HOUR), so
// calm residents sleep off a missing space, and those whose trips already
// use up most of their rest are the ones it pushes up.
//
// Owners start to expect a space only PARKING_GRACE_DAYS after the tower is
// first seen at 3★, whether it has just got there or was loaded from a save
// from before this (`residentsFrom`). A notice says so then, and another
// when the week is up if any condo is still short. A space given during the
// week is a comfort from the first night.

const DRIVER_SHARE = 0.5; // drivers per walk-in visitor
const PARKING_GRACE_DAYS = 7; // between the notice and owners minding
const NO_SPACE_STRESS = 2; // a night, for each resident without a space (still to be tuned)
const SPACE_COMFORT = 1; // taken off a night, for each resident with one (still to be tuned)

const Parking = {
  residentsFrom: null, // the game minute owners start to expect a space; null before 3★
  _reachVersion: -1,
  _reaches: new Map(), // car park id -> can drivers get from it to any storefront?

  // Drivers parked in this car park, by space.
  drivers(carPark) {
    return People.list.filter((p) => p.parking === carPark);
  },

  spacesTaken(carPark) {
    return this.drivers(carPark).length;
  },

  // Where space `space` is, along the car park.
  spaceX(carPark, space) {
    return carPark.tileStart + ((space + 0.5) * roomWidth(carPark)) / parkingSpaces(carPark);
  },

  // The middle of a car park, where the trip from it is costed.
  middle(carPark) {
    return { floor: carPark.floor, x: carPark.tileStart + roomWidth(carPark) / 2 };
  },

  // A driver's car, where they start and finish their visit.
  carPoint(person) {
    return { floor: person.parking.floor, x: this.spaceX(person.parking, person.space) };
  },

  // A driver for this storefront: the car park with a free space that's
  // the easiest trip from, the space they'll take there and what the trip
  // costs (routing.js); null if none.
  // One plan from every car park with a space at once finds it: a plan
  // per car park was most of the game's time in a tower with twenty.
  pickFor(room) {
    const goal = [Shops.middle(room)];
    const free = [];
    for (const carPark of World.rooms) {
      if (carPark.type !== "parking" || carPark.forResidents) continue;
      const taken = new Set(this.drivers(carPark).map((p) => p.space));
      if (taken.size < parkingSpaces(carPark)) free.push({ carPark, taken, start: this.middle(carPark) });
    }
    if (!free.length) return null;
    const route = Routing.plan(free.map((f) => f.start), goal);
    if (!route) return null;
    const { carPark, taken } = free.find((f) => f.start.floor === route.start.floor && f.start.x === route.start.x);
    let space = 0;
    while (taken.has(space)) space++;
    return { carPark, space, cost: route.cost };
  },

  // Called by people.js when a driver arrives at their shop, café,
  // restaurant or Snack Bar: today's count, for the tooltip. (One who
  // stops at a Snack Bar after a shop was counted at the shop.)
  onDriverArrived(person) {
    const carPark = person.parking;
    if (!carPark || person.afterShop) return;
    if (carPark.driversDay !== Clock.day) {
      carPark.driversDay = Clock.day;
      carPark.driversToday = 0;
    }
    carPark.driversToday++;
  },

  driversToday(carPark) {
    return carPark.driversDay === Clock.day ? carPark.driversToday : 0;
  },

  // Can drivers get from this car park to any storefront?
  // Cached until the building changes, since the tooltip asks every frame.
  reachesAnything(carPark) {
    if (this._reachVersion !== World.version) {
      this._reaches = new Map();
      this._reachVersion = World.version;
    }
    if (!this._reaches.has(carPark.id)) {
      const goals = World.rooms
        .filter((room) => drawsVisitors(room))
        .map((room) => ({ floor: room.floor, x: room.tileStart + roomWidth(room) / 2 }));
      const start = [this.middle(carPark)];
      this._reaches.set(carPark.id, goals.length > 0 && Routing.plan(start, goals) !== null);
    }
    return this._reaches.get(carPark.id);
  },

  // Mark a car park for residents, or (not) for visitors.
  setForResidents(carPark, forResidents) {
    if (carPark.type !== "parking") return;
    if (forResidents) carPark.forResidents = true;
    else delete carPark.forResidents;
  },

  // The condos that want a space, longest-sold first. (One sold before
  // sales were dated counts as the oldest.)
  soldCondos() {
    return World.rooms
      .filter((room) => room.type === "condo" && room.status === "occupied")
      .sort((a, b) => (a.occupiedAt ?? 0) - (b.occupiedAt ?? 0) || a.id - b.id);
  },

  // Each condo that has a space, and which: condo -> { carPark, space }.
  // Spaces fill in the order the car parks were built, skipping any where a
  // driver is still parked.
  residentSpaces() {
    const condos = this.soldCondos();
    const given = new Map();
    // Looked up once: every car park on screen asks this every frame.
    const parked = People.list.filter((p) => p.parking && p.parking.forResidents);
    for (const carPark of World.rooms) {
      if (given.size === condos.length) break;
      if (carPark.type !== "parking" || !carPark.forResidents) continue;
      for (let space = 0; space < parkingSpaces(carPark) && given.size < condos.length; space++) {
        if (!parked.some((p) => p.parking === carPark && p.space === space)) given.set(condos[given.size], { carPark, space });
      }
    }
    return given;
  },

  // How many sold condos there are, and how many of them have no space.
  shortage() {
    const condos = this.soldCondos().length;
    return { condos, short: condos - this.residentSpaces().size };
  },

  // "3 of 46 sold condos are short of a space", or null if none is.
  shortageLabel() {
    const { condos, short } = this.shortage();
    if (!short) return null;
    return `${short} of ${condos} sold condo${condos === 1 ? "" : "s"} ${short === 1 ? "is" : "are"} short of a space`;
  },

  // Do condo owners mind having no space yet?
  expected() {
    return this.residentsFrom !== null && Clock.totalMinutes >= this.residentsFrom;
  },

  // "in 5 days", while they don't.
  expectedWhen() {
    const from = this.residentsFrom ?? Clock.totalMinutes + PARKING_GRACE_DAYS * MINUTES_PER_DAY;
    const days = Math.floor(from / MINUTES_PER_DAY) - Clock.day;
    return days <= 0 ? "later today" : days === 1 ? "tomorrow" : `in ${days} days`;
  },

  // The week's grace starts now. Returns the notice that says so.
  startGrace() {
    this.residentsFrom = Clock.totalMinutes + PARKING_GRACE_DAYS * MINUTES_PER_DAY;
    return "In a week, each sold condo will expect a parking space of its own. With no tool picked, click a car park to keep it for residents, or build one in a basement.";
  },

  // Called every step (main.js), after the stars are worked out. (A tower
  // that has just earned 3★ starts its week in ratings.js, so that one
  // banner says both.)
  update(minutes) {
    if (this.residentsFrom === null) {
      if (Ratings.stars >= ROOM_TYPES.parking.unlocksAt) UI.announce(this.startGrace());
      return;
    }
    // The step in which the week runs out.
    if (this.expected() && Clock.totalMinutes - minutes < this.residentsFrom) {
      const short = this.shortageLabel();
      if (short) UI.announce(`Condo owners now expect a parking space, and ${short}. With no tool picked, click a car park to keep it for residents, or build another in a basement.`);
    }
  },

  // Midnight (economy.js), after any weekly review: a space, or none, tells
  // on everyone settled in a sold condo.
  nightly() {
    const spaces = this.residentSpaces();
    const expected = this.expected();
    for (const condo of this.soldCondos()) {
      const amount = spaces.has(condo) ? -SPACE_COMFORT : expected ? NO_SPACE_STRESS : 0;
      if (amount) for (const person of Stress.roomPeople(condo)) Stress.add(person, amount, "parking");
    }
  },

  // For a sold condo's tooltip: whether it has a space, and until owners
  // mind, when they will. Null before 3★, when nobody can have one.
  describeCondo(condo) {
    if (condo.status !== "occupied" || Ratings.stars < ROOM_TYPES.parking.unlocksAt) return null;
    if (this.residentSpaces().has(condo)) return "has a parking space";
    return this.expected() ? "nowhere to park" : `no parking space (owners will expect one ${this.expectedWhen()})`;
  },

  // ...and how to fix it, once they do.
  condoWarning(condo) {
    if (condo.status !== "occupied" || !this.expected() || this.residentSpaces().has(condo)) return null;
    return `Nowhere to park, which adds a little stress every night: ${this.shortageLabel()}. With no tool picked, click a car park to keep it for residents, or build another in a basement.`;
  },

  // "Parking for visitors · 12 of 20 spaces taken · 31 drivers today", or
  // "Parking for residents · 18 of 20 spaces taken (2 by visitors still to
  // leave) · every sold condo has a space".
  describe(carPark) {
    if (carPark.forResidents) {
      const state = this.shortageLabel() || (this.shortage().condos ? "every sold condo has a space" : "no condos sold yet");
      return `Parking for residents · ${this.takenLabel(carPark)} · ${state}`;
    }
    const drivers = this.driversToday(carPark);
    return `Parking for visitors · ${this.takenLabel(carPark)} · ${drivers} driver${drivers === 1 ? "" : "s"} today`;
  },

  // "18 of 20 spaces taken", saying which of a residents' car park's are
  // still visitors' cars.
  takenLabel(carPark) {
    const drivers = this.spacesTaken(carPark);
    let residents = 0;
    if (carPark.forResidents) for (const spot of this.residentSpaces().values()) if (spot.carPark === carPark) residents++;
    const leaving = carPark.forResidents && drivers ? ` (${drivers} by visitors still to leave)` : "";
    return `${drivers + residents} of ${parkingSpaces(carPark)} spaces taken${leaving}`;
  },

  // For a visitors' car park's tooltip: condos that could do with it.
  residentsNote(carPark) {
    const short = carPark.forResidents ? null : this.shortageLabel();
    if (!short) return null;
    const when = this.expected() ? "" : ` (owners will expect one ${this.expectedWhen()})`;
    return `${short}${when}. With no tool picked, click here to keep this car park for residents.`;
  },

  // For the car park's tooltip: why no drivers come, if none can. (One for
  // residents doesn't want any, and nobody travels to it.)
  warning(carPark) {
    if (carPark.forResidents) return null;
    if (!World.rooms.some((room) => drawsVisitors(room))) {
      return "Drivers come to shops, cafés, restaurants and Snack Bars: build one for them to visit.";
    }
    if (!this.reachesAnything(carPark)) {
      return "No shop or place to eat can be reached from here: connect this floor to them with stairs or an elevator.";
    }
    return null;
  },

  // A car park was knocked down, cars and all: its drivers leave by the
  // lobby instead.
  onRoomRemoved(room) {
    if (room.type !== "parking") return;
    for (const person of People.list) {
      if (person.parking !== room) continue;
      person.parking = null;
      person.space = null;
      // On the way back to their car: head for the lobby now.
      if (person.route && person.target === "offsite") People.reroute(person);
    }
  },
};

World.subscribe((event, payload) => {
  if (event === "roomRemoved") Parking.onRoomRemoved(payload);
});
