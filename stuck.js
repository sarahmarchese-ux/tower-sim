// Stuck elevators: the fourth kind of incident (milestone 16; incidents.js
// decides when one happens and which guard goes).
//
// An elevator, express or staff lift stops where it is with somebody inside.
// It happens in a shaft rather than a room, so the incident has a `shaft`
// (from World.transit) where the others have a `room`. The shaft is drawn
// first, each as likely as the next, and then it waits until that one is on
// the move with someone aboard.
//
// The car stays put until a guard frees it or, after STUCK_LASTS_MINUTES, it
// frees itself. Then it carries on with the same people to the same floors.
// Nobody is ever hurt, and it costs nothing but nerves:
//
//   - Everyone inside gains STUCK_STRESS as it stops, and STUCK_LATE_STRESS
//     more once 30 minutes are up. That's all it costs them: the time in there
//     doesn't count as part of their trip, or two hours would send anybody red.
//   - A guard can free it from any floor the shaft goes through: they wind the
//     car to them by hand, at WIND_MINUTES_PER_FLOOR, and open the doors. They
//     go to whichever floor has everyone out soonest, winding included, by any
//     way but the stuck shaft itself. So an office near an elevator is near all
//     of it, even if that's the only elevator there is.
//
// Everyone else can still plan a trip with the stuck shaft in it, since it may
// be the only way, but the route planner adds how long it's likely to be stuck
// to its queue (`minutesLeft`, in routing.js's boardCost). So most people take
// another shaft or the stairs if there's one about as good, and queue for this
// one if there isn't. Those already queueing look for another way a little
// after each other, not all at once (LOOK_GAP_MINUTES), so each sees the queue
// the last one joined and they don't all pile onto one shaft. People who turn
// up for it later look again as they arrive. Whoever does wait for it counts
// no more than MOST_WAIT_COUNTED of the hold-up as waiting. Visitors from
// outside count it all: they turn round and go home after a while, as they do
// from any long queue.
//
// Nobody gets out of a stuck car, whatever happens to the rest of their trip.
// If the place they were going has gone, or the way on from there, they work
// out a new one once they're free (People.reroute).
//
// Knocking the shaft down lets them out where they are.

const STUCK_STRESS = 5;
const STUCK_LATE_STRESS = 15; // on top of that, after 30 minutes
const STUCK_LASTS_MINUTES = 120;
const WIND_MINUTES_PER_FLOOR = 1; // to be tuned
const STUCK_HOURS = [7, 22]; // when elevators are in use; it may then wait for someone to get in
const LEAST_MINUTES_LEFT = 5; // what people allow for a stuck car, however near the guard is (or overdue)
const FIRST_LOOK_MINUTES = 1; // until the first person in a queue looks for another way...
const LOOK_GAP_MINUTES = 0.5; // ...and between each and the next
const MOST_WAIT_COUNTED = 5; // minutes

const StuckElevators = {
  inShaft: true,
  what: "elevators",
  called: "stuck elevator",
  canHappen: "elevators can get stuck",
  newNotice: `If a guard frees one within ${IN_TIME_MINUTES} minutes, the people inside are only a little stressed. If not, they can be in there for 2 hours.`,
  starts: "Elevators can get stuck",
  lastsMinutes: STUCK_LASTS_MINUTES,

  couldBeIn(shaft) {
    return isLift(shaft.kind);
  },

  rooms() {
    return World.transit.filter((t) => this.couldBeIn(t));
  },

  // The shafts one is drawn from: any that can take someone somewhere.
  drawnFrom() {
    return this.rooms().filter((t) => World.stopFloors(t).length > 1);
  },

  // Those on the move with someone aboard, right now.
  places() {
    return this.drawnFrom().filter((t) => {
      const car = Elevators.cars.get(t.id);
      return car.state === "moving" && car.riders.length > 0;
    });
  },

  timeToday() {
    return this.drawnFrom().length ? Clock.day * MINUTES_PER_DAY + randomBetween(STUCK_HOURS.map((h) => h * 60)) : null;
  },

  involves(place) {
    return Incidents.current.shaft === place;
  },

  // --- What it does to people ---

  car() {
    return Elevators.cars.get(Incidents.current.shaft.id);
  },

  // Is this person shut in the stuck car?
  holds(person) {
    return Incidents.stuckShaft() !== null && person.state === "riding" && this.car().riders.some((r) => r.person === person);
  },

  // How much longer this shaft is likely to be out of use: until the guard's
  // expected, or until it frees itself if none is coming. 0 if it isn't stuck.
  minutesLeft(shaft) {
    if (Incidents.stuckShaft() !== shaft) return 0;
    const { guard, guardDueAt, startedAt } = Incidents.current;
    const freeAt = guard ? guardDueAt : startedAt + STUCK_LASTS_MINUTES;
    return Math.max(LEAST_MINUTES_LEFT, freeAt - Clock.totalMinutes);
  },

  // Where a guard could free it from: the door on each of its floors, with
  // what winding the car there costs on top of the trip (Routing.plan).
  scenes({ shaft }) {
    const at = Elevators.cars.get(shaft.id).floor;
    return this.doors(shaft).map((door) => ({ ...door, extra: this.windMinutes(door.floor, at) * TILES_PER_MINUTE }));
  },

  doors(shaft) {
    const doors = [];
    for (let floor = shaft.floorBottom; floor <= shaft.floorTop; floor++) doors.push({ floor, x: Routing.stopX(shaft, floor) });
    return doors;
  },

  windMinutes(from, to) {
    return Math.abs(from - to) * WIND_MINUTES_PER_FLOOR;
  },

  // How long it would usually take to free this shaft's car, if `minutes(door)`
  // is how long guards take to get to one of its doors: an average over where
  // it could stop. Used by security.js.
  typicalMinutes(shaft, minutes) {
    const doors = this.doors(shaft);
    const each = doors.map(minutes);
    const from = (at) => Math.min(...doors.map((door, i) => each[i] + this.windMinutes(door.floor, at)));
    return doors.reduce((sum, { floor }) => sum + from(floor), 0) / doors.length;
  },

  // Called every step while it's stuck: a guard who's there winds it to them.
  // True once it's reached them.
  carryOn({ guard }, minutes) {
    if (!this.isWinding()) return false;
    const car = this.car();
    const left = guard.floor - car.floor;
    const by = minutes / WIND_MINUTES_PER_FLOOR;
    car.floor = Math.abs(left) <= by ? guard.floor : car.floor + Math.sign(left) * by;
    for (const { person } of car.riders) person.floor = car.floor;
    return car.floor === guard.floor;
  },

  isWinding() {
    const { guard } = Incidents.current;
    return !!guard && guard.state === "atIncident";
  },

  start(incident) {
    const { guard } = incident;
    const car = this.car();
    const turn = new Map(); // floor -> when the next person in its queue looks for another way
    for (const w of car.waiting) {
      const at = turn.get(w.floor) ?? FIRST_LOOK_MINUTES;
      turn.set(w.floor, at + LOOK_GAP_MINUTES);
      w.person.queuedSince = Clock.totalMinutes - REPLAN_MINUTES + at;
    }
    this.stress(STUCK_STRESS);
    this.popup("Stuck!", "#d9b8ff");
    const inside = car.riders.length;
    UI.announce(`${this.a()} (${this.span()}) is stuck ${this.where()} with ${inside ? peopleLabel(inside) : "nobody"} inside! ${guard
      ? `A guard from ${floorLabel(guard.room.floor)} is on the way, ${Incidents.guardAway()}.`
      : `No guard can go: ${Incidents.whyNoGuard()}.`}`);
  },

  // Everyone inside. (As with a long trip, anyone moving in or out isn't
  // counted.)
  stress(amount) {
    for (const { person } of this.car().riders) if (!person.movingIn && !person.movingOut) Stress.add(person, amount, "stuck");
  },

  // Someone who joins the queue for a stuck shaft looks for another way
  // straight away, as they'd have planned this trip before it stopped.
  // Called by people.js.
  onQueued(person, transitId) {
    if (Incidents.stuckShaft() && Incidents.current.shaft.id === transitId) person.queuedSince = Clock.totalMinutes - REPLAN_MINUTES + FIRST_LOOK_MINUTES;
  },

  tooLate() {
    this.stress(STUCK_LATE_STRESS);
    if (this.car().riders.length) this.popup("Still stuck!", "#ff9d9d");
    // Whoever a nurse or housekeeper in there was on their way to is left to
    // someone else.
    for (const { person } of [...this.car().riders]) {
      if (person.job) Housekeeping.dropJob(person);
      if (person.patient) Clinic.dropCall(person);
    }
  },

  // Someone is leaving the queue, or the car's about to come: whatever they
  // waited for it beyond MOST_WAIT_COUNTED comes off their trip.
  settleWait(w, startedAt) {
    if (w.person.role === "shopper") return;
    const over = Clock.totalMinutes - Math.max(startedAt, w.since ?? startedAt) - MOST_WAIT_COUNTED;
    if (over <= 0) return;
    w.person.tripStartedAt += over;
    w.person.tripWaitMinutes = Math.max(0, w.person.tripWaitMinutes - over);
  },

  onLeftQueue(person) {
    if (!Incidents.stuckShaft() || person.state !== "waitingForElevator") return;
    const w = this.car().waiting.find((w) => w.person === person);
    if (w) this.settleWait(w, Incidents.current.startedAt);
  },

  // Called by incidents.js once it's over: everyone gets on with their trip.
  // The shaft's record of waits leaves the hold-up out, or its tooltip would
  // say it's busy for the next hour.
  // `freed`: by a guard, who's wound it to a floor.
  letGo({ shaft, startedAt, arrivedAt }) {
    const freed = arrivedAt !== null;
    const car = Elevators.cars.get(shaft.id);
    const now = Clock.totalMinutes;
    for (const { person } of car.riders) person.tripStartedAt += now - startedAt;
    for (const w of car.waiting) {
      this.settleWait(w, startedAt);
      w.since = Math.min(now, (w.since ?? startedAt) + now - Math.max(startedAt, w.since ?? startedAt));
    }
    if (!World.transit.includes(shaft)) return; // knocked down: people.js sees to everyone in it
    for (const { person } of [...car.riders]) if (!People.isOnCourse(person)) People.reroute(person);
    if (freed) Elevators.openDoors(car);
  },

  end(incident, took) {
    const where = `Stuck ${this.name()} (${this.span()})`;
    if (took === null) UI.announce(`${where}: ${Incidents.whoCame(incident, took)}. It got going by itself.${this.afterwards(incident.late)}`);
    else if (incident.late) UI.announce(`${where}: ${Incidents.whoCame(incident, took)} and wind it to ${floorLabel(Math.round(this.car().floor))}.${this.afterwards(true)}`);
    else UI.announce(`${where}: a guard wound it to ${floorLabel(Math.round(this.car().floor))} and had the doors open in ${minutesLabel(took)}.${this.afterwards(false)}`);
    this.popup("Moving again", "#c8f7d4");
  },

  // " The 4 people inside are free, and a little stressed."
  afterwards(late) {
    const inside = this.car().riders.length;
    if (!inside) return " There was nobody inside.";
    return ` The ${inside === 1 ? "person inside is" : `${inside} people inside are`} free, and ${late ? "a lot more" : "a little"} stressed.`;
  },

  // The shaft was knocked down.
  shaftGone() {
    const inside = this.car().riders.length;
    UI.announce(`The stuck ${this.name()} was demolished${inside ? `, and the ${inside === 1 ? "person" : `${inside} people`} inside climbed out` : ""}.`);
  },

  popup(text, color) {
    const { shaft } = Incidents.current;
    Economy.popup(shaft.tileStart + TRANSIT_TYPES[shaft.kind].width / 2, Math.round(this.car().floor), text, color);
  },

  // --- For tooltips and messages ---

  // "express elevator", "An express elevator".
  name() {
    return TRANSIT_TYPES[Incidents.current.shaft.kind].name.toLowerCase();
  },

  a() {
    return `${/^[aeiou]/.test(this.name()) ? "An" : "A"} ${this.name()}`;
  },

  // "1F–14F", to tell it from the tower's others.
  span() {
    const { shaft } = Incidents.current;
    return `${floorLabel(shaft.floorBottom)}–${floorLabel(shaft.floorTop)}`;
  },

  // "at 5F", or "between 5F and 6F".
  where() {
    const { floor } = this.car();
    const below = Math.floor(floor + 1e-6);
    return Math.abs(floor - below) < 1e-6 ? `at ${floorLabel(below)}` : `between ${floorLabel(below)} and ${floorLabel(below + 1)}`;
  },

  // Where the guard is going: "elevator stuck at 5F".
  sceneName() {
    return `${this.name()} stuck ${this.where()}`;
  },

  // For the shaft's tooltip.
  describe() {
    return `stuck ${this.where()} for ${minutesLabel(Clock.totalMinutes - Incidents.current.startedAt)}`;
  },

  // "a guard is winding it to 5F by hand, about 3 minutes to go", once one's
  // there.
  describeWinding() {
    const { guard } = Incidents.current;
    return `a guard is winding it to ${floorLabel(guard.floor)} by hand, about ${minutesLabel(this.windMinutes(guard.floor, this.car().floor))} to go`;
  },

  // "Inside: 2 makers, a resident and a guard", for the car's.
  describeInside() {
    const counts = new Map();
    for (const { person } of this.car().riders) {
      const who = WHO_IS_INSIDE[person.role];
      counts.set(who, (counts.get(who) || 0) + 1);
    }
    if (!counts.size) return "Nobody is inside";
    return `Inside: ${listOf([...counts].map(([who, n]) => (n === 1 ? `a ${who}` : `${n} ${who}s`)))}`;
  },

  noWay: "the guards at work have no way to any of its floors. Stairs or another elevator would give them one",

  // A shaft's minutes are an average over its floors: the car could stop at
  // any of them.
  describeSlow(minutes) {
    if (minutes === Infinity) return "No guard could get to it if it got stuck. Build a Security office, or stairs or another elevator that reaches its floors.";
    return `If it got stuck, guards would usually take about ${Math.round(minutes)} minutes to free it. After ${IN_TIME_MINUTES}, the people inside get a lot more stressed. A Security office or staff lift nearer would help.`;
  },
};

// Everyone who could be inside, for the tooltip.
const WHO_IS_INSIDE = {
  maker: "maker", resident: "resident", shopkeeper: "shopkeeper", shopper: "visitor", guest: "hotel guest",
  housekeeper: "housekeeper", guard: "guard", medic: "medic",
};

function peopleLabel(n) {
  return n === 1 ? "1 person" : `${n} people`;
}

Incidents.kinds.stuckElevator = StuckElevators;
