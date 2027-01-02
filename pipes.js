// Burst pipes: the second kind of incident (milestone 16; incidents.js
// decides when one happens and which guard goes).
//
// A pipe bursts in a sold condo, or in a hotel room guests can get to, at any
// time of day or night. Owners stay and mop. Hotel guests check out at once
// (hotels.js), and a hotel room can't be booked until it's clean.
//
//   - A guard who gets there within 30 minutes turns the water off:
//     REPAIRS_PIPE_IN_TIME, and the one room to clean.
//   - After 30 minutes the water comes through to the rooms below. It runs
//     until a guard gets there or, after an hour, a plumber comes from
//     outside. REPAIRS_PIPE_TOO_LATE, and the rooms below close for 2 days,
//     today and tomorrow, while their ceilings are mended. They need cleaning
//     too. The room with the pipe only needs mopping, so it stays open.
//
// "Below" is every room on the floor underneath with at least a tile under
// the burst room. Studios, storefronts, condos and hotel rooms close
// (incidents.js says what that means for each), let or not. Housekeeping,
// Security and the Clinic get wet and need cleaning, but stay open: the tower
// needs them. Everything else takes no harm: water on a lobby, a sky lobby, a
// car park, an Arcade, a Movie Theatre, a decoration, a shaft, stairs or bare
// floor just drains away. And it goes no further down than that.
//
// Housekeeping does the cleaning, or cleaners from outside after two days if
// it can't (housekeeping.js). Nobody is ever hurt.
//
// Knocking the burst room down stops the water, and the bill as it stands is
// still due, as for a fire. So is anything already closed below.

const REPAIRS_PIPE_IN_TIME = 5000;
const REPAIRS_PIPE_TOO_LATE = 30000;
const DAYS_CLOSED_BELOW = 2; // today and tomorrow
const PIPE_LASTS_MINUTES = 60;

const BurstPipes = {
  what: "condos and hotel rooms",
  called: "burst pipe",
  canHappen: "pipes can burst in condos and hotel rooms",
  newNotice: `If a guard gets to a burst pipe within ${IN_TIME_MINUTES} minutes, there's one room to clean. If not, the rooms below close for 2 days.`,
  starts: "Pipes can burst",
  lastsMinutes: PIPE_LASTS_MINUTES,

  couldBeIn(room) {
    return room.type === "condo" || isHotel(room);
  },

  rooms() {
    return World.rooms.filter((room) => this.couldBeIn(room));
  },

  // Lived in or open to guests, and not already wet or closed from the last
  // one. (An unsold condo has its water turned off.)
  places() {
    return this.rooms().filter((room) => room.cleanersAt === undefined && !Incidents.isClosed(room) &&
      (isHotel(room) ? Routing.isReachable(room) : room.status === "occupied"));
  },

  timeToday() {
    return this.places().length ? Clock.day * MINUTES_PER_DAY + randomBetween([0, MINUTES_PER_DAY]) : null;
  },

  // The rooms water from this one would come through to.
  roomsBelow(room) {
    return World.rooms.filter((r) => topFloor(r) === room.floor - 1 && ROOM_TYPES[r.type].tenants > 0 && Stress.areNeighbours(room, r));
  },

  closesWhenWet(room) {
    return !isStaffRole(ROOM_TYPES[room.type].role);
  },

  // Is water pouring into this room right now, from its own pipe or from
  // above?
  isLeaking(room) {
    const incident = Incidents.current;
    if (!incident || incident.kind !== "burstPipe") return false;
    return incident.room === room || (incident.late && this.roomsBelow(incident.room).includes(room));
  },

  involves(room) {
    return this.isLeaking(room);
  },

  start(incident) {
    const { room, guard } = incident;
    const guests = isHotel(room) && room.status === "occupied" ? " Its guests are checking out." : "";
    Housekeeping.soak(room);
    Economy.popupOverRoom(room, "Burst pipe!", "#8fd0ff");
    UI.announce(`A pipe has burst in the ${placeName(room)}!${guests} ${guard
      ? `A guard from ${floorLabel(guard.room.floor)} is on the way, ${Incidents.guardAway()}.`
      : `No guard can go: ${Incidents.whyNoGuard()}.`}`);
  },

  tooLate(incident) {
    for (const room of this.roomsBelow(incident.room)) {
      Housekeeping.soak(room);
      if (this.closesWhenWet(room)) Incidents.closeRoom(room, DAYS_CLOSED_BELOW, "leak");
      Economy.popupOverRoom(room, "Leak!", "#8fd0ff");
    }
  },

  end(incident, took) {
    const { room, late } = incident;
    const bill = this.bill(incident);
    const below = late ? this.roomsBelow(room) : [];
    Housekeeping.soak(room); // the two days to clean it run from now
    this.pay(room, bill);
    const where = `Burst pipe in the ${placeName(room)}`;
    const cost = `${World.formatMoney(bill)} of repairs`;
    if (!late) {
      UI.announce(`${where}: a guard turned the water off in ${minutesLabel(took)}. ${cost}, and one room to clean.${this.whoCleans(room)}`);
      return;
    }
    UI.announce(`${where}: ${Incidents.whoCame(incident, took)}. After ${IN_TIME_MINUTES} minutes the water came through to the floor below. ` +
      `${cost} in all. ${this.closedBelow(below)}${this.whoCleans(room)}`);
  },

  // "The Sewing Studio below is closed, and opens again on Thursday."
  closedBelow(below) {
    const closed = below.filter((room) => Incidents.isClosed(room));
    if (!closed.length) return "There was nothing below that had to close.";
    const until = dayLabel(Math.max(...closed.map((room) => Incidents.backFrom(room))));
    if (closed.length === 1) return `The ${ROOM_TYPES[closed[0].type].name} below is closed, and opens again ${until}.`;
    return `${closed.length} rooms below are closed, and open again ${until}.`;
  },

  // Who's going to clean up, if it isn't the tower's own housekeepers.
  whoCleans(room) {
    if (Housekeeping.staffed()) return " Housekeeping will clean up.";
    return ` The tower has no housekeepers, so cleaners from outside will come ${dayLabel(room.cleanersAt)}. Housekeeping would be quicker.`;
  },

  roomGone(incident) {
    const bill = this.bill(incident);
    this.pay(incident.room, bill);
    UI.announce(`The ${placeName(incident.room)} was demolished with its pipe burst, which stopped the water. ${World.formatMoney(bill)} for the damage.`);
  },

  // What the damage comes to so far.
  bill(incident) {
    return incident.late ? REPAIRS_PIPE_TOO_LATE : REPAIRS_PIPE_IN_TIME;
  },

  pay(room, bill) {
    World.money -= bill;
    Economy.popupOverRoom(room, `Repairs -${World.formatMoney(bill)}`, "#ff9d9d");
  },

  // For a leaking room's tooltip.
  describe(room) {
    const incident = Incidents.current;
    if (incident.room !== room) return `water coming through from the burst pipe above: ${Incidents.describeGuard()}`;
    return `burst pipe, for ${minutesLabel(Clock.totalMinutes - incident.startedAt)}: ${Incidents.describeGuard()}`;
  },

  describeSlow(minutes) {
    if (minutes === Infinity) return "No guard could get here if a pipe burst. Build a Security office, or connect this floor to the one there is.";
    return `Guards take about ${Math.round(minutes)} minutes to get here. If a pipe burst, the rooms below would get wet after ${IN_TIME_MINUTES}. A Security office or staff lift nearer would help.`;
  },
};

Incidents.kinds.burstPipe = BurstPipes;
