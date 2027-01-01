// The Security office: theft (milestone 12), and the guards' shifts.
//
// From 2★, the tower has things worth stealing, and every night between
// midnight and BREAK_IN_HOURS[1] each room with something worth taking has
// about a 1 in 20 chance of a break-in:
//   - a Craft Shop loses $1,000–3,000 of stock, straight out of your money;
//   - a Jewellery Studio's makers lose tools and stock, and gain
//     BREAK_IN_STRESS each (stress.js names it as the cause);
//   - a hotel room with guests in has them robbed, and the stay gets the
//     worst review, however calm it was otherwise (hotels.js).
// A message says what happened. So a tower with four unprotected shops
// sees a break-in or two a week.
//
// A Security office protects its own floor and the `reach` floors above
// and below it (rooms.js: 5), while its guards are on duty: in the office,
// on their night shift (8pm–6am; people.js). Protected rooms are never
// robbed. So a tall tower needs several offices, and the guards have to be
// able to get to theirs: an office nobody can reach protects nothing.
//
// Whether (and when) a room is broken into tonight is decided once a
// night, the first time the game sees it after midnight (`breakInDay`,
// `breakInAt` on the room, so it's saved with it). Whether it's protected
// is checked at the moment it happens.
//
// Guards also go to incidents, such as a kitchen fire, once those begin two
// weeks after a tower reaches 3★ (milestone 16; incidents.js sends them).
// From that morning every office has guards around the clock: two by day
// (8am–8pm) as well as two by night (8pm–8am), and costs $1,600 a day
// rather than $800. Until then an office has its two night guards at $800,
// whether it's in a smaller tower, in an older save or built during the two
// weeks, so nobody pays for day guards before there's anything for them to
// do. A guard's `slot` says which shift is theirs: 0 and 1 are on nights.
// One guard goes to an incident and the other stays, so an office goes on
// stopping break-ins.

const BREAK_IN_CHANCE = 1 / 20; // per room, per night
const BREAK_IN_HOURS = [0, 5]; // midnight to 5am
const THEFTS_FROM_STARS = 2;
const STOCK_STOLEN = [1000, 3000]; // from a shop
const BREAK_IN_STRESS = 25; // for each maker of a jewellery studio
const NIGHT_GUARDS = 2; // of an office's four; the rest work days

const Security = {
  _minutesKey: "",
  _minutes: new Map(), // room id -> minutes to it from the nearest office; see minutesTo

  // Which of an office's places are filled: the night guards', and the day
  // guards' once they work around the clock.
  guardSlots() {
    const places = [...Array(ROOM_TYPES.security.tenants).keys()];
    return Incidents.begun() ? places : places.slice(0, NIGHT_GUARDS);
  },

  // When the guard in this place arrives and leaves (rooms.js), in hours.
  shiftHours(slot) {
    const { shiftHours, roundTheClock } = ROOM_TYPES.security;
    if (!Incidents.begun()) return shiftHours;
    return slot < NIGHT_GUARDS ? roundTheClock.night : roundTheClock.day;
  },

  // Is this guard (or medic) at work at `minute` of the day? A night shift runs past
  // midnight: on from the evening, off in the morning.
  onShift(guard, minute) {
    const { arriveAt, leaveAt } = guard;
    return arriveAt < leaveAt ? minute >= arriveAt && minute < leaveAt : minute >= arriveAt || minute < leaveAt;
  },

  // An office's wages a day, for the guards it has.
  wagesPerDay() {
    return (ROOM_TYPES.security.wagesPerDay * this.guardSlots().length) / ROOM_TYPES.security.tenants;
  },

  // Called by incidents.js on the morning incidents begin: every office's
  // night guards get their longer shift, and its day guards turn up.
  // (An empty office gets all four when it's next filled.)
  workRoundTheClock() {
    const dayPlaces = this.guardSlots().slice(NIGHT_GUARDS);
    for (const office of World.rooms) {
      if (office.type !== "security" || office.status === "vacant") continue;
      for (const guard of People.list) {
        if (guard.room === office && guard.role === "guard" && !guard.movingOut) Object.assign(guard, People.dailyTimes(office, guard.slot));
      }
      People.moveIn(office, dayPlaces);
    }
  },

  // Could this guard be sent to an incident? Anyone at work and in the
  // building, whether in their office or on the way to (or from) it.
  canRespond(person) {
    return person.role === "guard" && !person.movingIn && !person.movingOut && person.state !== "offsite" &&
      this.onShift(person, Clock.minuteOfDay) && !StuckElevators.holds(person);
  },

  // About how many minutes a guard takes to get to this room from the
  // nearest office with guards, with the usual waits for elevators;
  // Infinity if they can't. Kept until the building or the offices change,
  // since a room's tooltip asks every frame. For a shaft (stuck.js) it's how
  // long they'd take to free its car, without riding it.
  minutesTo(room) {
    const offices = World.rooms.filter((r) => r.type === "security" && r.status === "occupied");
    const key = `${World.version}:${offices.map((r) => r.id)}`;
    if (key !== this._minutesKey) {
      this._minutesKey = key;
      this._minutes = new Map();
    }
    if (!this._minutes.has(room.id)) {
      const middle = (r) => ({ floor: r.floor, x: r.tileStart + roomWidth(r) / 2 });
      const minutes = (to, avoid = null) => {
        const route = Routing.plan(offices.map(middle), [to], { staff: true, pace: PACES.typical, avoid });
        return route ? Routing.costMinutes(route.cost) : Infinity;
      };
      this._minutes.set(room.id, room.kind === undefined ? minutes(middle(room)) : StuckElevators.typicalMinutes(room, (door) => minutes(door, room)));
    }
    return this._minutes.get(room.id);
  },

  update() {
    if (Ratings.stars < THEFTS_FROM_STARS || Clock.hour >= BREAK_IN_HOURS[1]) return;
    const now = Clock.totalMinutes;
    const day = Clock.day;
    for (const room of [...World.rooms]) {
      if (!this.isValuable(room)) continue;
      if (room.breakInDay !== day) {
        room.breakInDay = day;
        const lastChance = day * MINUTES_PER_DAY + BREAK_IN_HOURS[1] * 60;
        room.breakInAt = Math.random() < BREAK_IN_CHANCE ? randomBetween([now, lastChance]) : null;
      }
      if (room.breakInAt != null && now >= room.breakInAt) {
        room.breakInAt = null;
        this.breakIn(room);
      }
    }
  },

  // Shops, jewellery studios and hotel rooms: the rooms a thief is after.
  isValuable(room) {
    return room.type === "shop" || room.type === "jewellery" || isHotel(room);
  },

  // Does this office's reach take in this room's floor?
  covers(office, room) {
    return Math.abs(office.floor - room.floor) <= ROOM_TYPES.security.reach;
  },

  // Is at least one of this office's guards in, on shift?
  onDuty(office) {
    return People.list.some(
      (p) => p.room === office && p.role === "guard" && p.state === "inRoom" && !p.movingIn && !p.movingOut,
    );
  },

  isProtected(room) {
    return World.rooms.some((office) => office.type === "security" && this.covers(office, room) && this.onDuty(office));
  },

  // A thief tries this room. Returns what happened (the message), or null
  // if there was nothing to take or a guard was on duty nearby.
  breakIn(room) {
    if (this.isProtected(room)) return null;
    const where = `${ROOM_TYPES[room.type].name} on ${floorLabel(room.floor)}`;
    let message = null;
    let popup = "Break-in!";
    if (room.type === "shop") {
      if (room.status !== "occupied") return null;
      const taken = Math.round(randomBetween(STOCK_STOLEN) / 100) * 100;
      World.money -= taken;
      message = `Break-in at the ${where}: ${World.formatMoney(taken)} of stock taken`;
      popup = `Break-in -${World.formatMoney(taken)}`;
    } else if (room.type === "jewellery") {
      if (room.status !== "occupied") return null;
      const makers = People.list.filter((p) => p.room === room && !p.movingIn && !p.movingOut);
      for (const maker of makers) Stress.add(maker, BREAK_IN_STRESS, "breakIns");
      message = `Break-in at the ${where}: ${makers.length === 1 ? "its maker lost" : "the makers lost"} tools and stock`;
    } else if (isHotel(room)) {
      const guests = People.list.filter((p) => p.room === room && p.role === "guest" && p.state === "inRoom" && !p.movingOut);
      if (room.status !== "occupied" || !guests.length) return null;
      room.robbed = true;
      message = `Break-in at the ${where}: ${guests.length === 1 ? "the guest was" : "the guests were"} robbed`;
    }
    Economy.popupOverRoom(room, popup, "#ff9d9d");
    UI.announce(message);
    return message;
  },

  // For a valuable room's tooltip, from 2★: why it isn't protected, or
  // null if an office with guards covers it.
  warning(room) {
    if (Ratings.stars < THEFTS_FROM_STARS || !this.isValuable(room)) return null;
    const reach = ROOM_TYPES.security.reach;
    const offices = World.rooms.filter((office) => office.type === "security" && this.covers(office, room));
    if (!offices.length) {
      return `No security within ${reach} floors: break-ins happen at night. Build a Security office no more than ${reach} floors above or below.`;
    }
    const staffed = offices.filter((office) => office.status === "occupied");
    if (!staffed.length) {
      return "The Security office nearby has no guards yet, so nothing stops a break-in.";
    }
    if (!staffed.some((office) => Routing.isReachable(office))) {
      return "The guards can't get to the Security office nearby from a Lobby, so nothing stops a break-in. Connect it with floor, stairs or an elevator.";
    }
    return null;
  },

  // "2F–12F" for an office's tooltip: its reach, as far as the tower goes.
  // (An amenity's works the same way: amenities.js.)
  coverageLabel(office) {
    const reach = ROOM_TYPES[office.type].reach;
    const built = [...World.floors].filter(([, tiles]) => tiles.size).map(([floor]) => floor);
    const low = Math.max(office.floor - reach, Math.min(...built));
    const high = Math.min(office.floor + reach, Math.max(...built));
    return `${floorLabel(low)}–${floorLabel(high)}`;
  },

  // Shops, jewellery studios and hotel rooms in this office's reach.
  roomsCovered(office) {
    return World.rooms.filter((room) => this.isValuable(room) && this.covers(office, room)).length;
  },
};
