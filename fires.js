// Kitchen fires: the first kind of incident (milestone 16; incidents.js
// decides when one happens and which guard goes).
//
// A fire starts in a restaurant or café while it's serving: dinner every
// day, or lunch on weekdays. The kitchen closes at once. Its visitors, and
// anyone eating there or on their way, leave without paying. Its keeper
// stays to fight the fire, with up to HELPERS of the people who were there.
//
//   - A guard who gets there within 30 minutes puts it out: REPAIRS_IN_TIME,
//     and the kitchen opens again tomorrow.
//   - After 30 minutes it gets out of hand. Whoever is still in the kitchen
//     is hurt, and so are up to HURT_NEXT_DOOR of the people in a room next
//     door, if it spreads. It burns until a guard gets there or, after an
//     hour, a fire crew comes from outside. REPAIRS_TOO_LATE, and the
//     kitchen is closed for 3 days.
//
// It spreads to one room at most, touching the kitchen on the same floor:
// a gap, a decoration, a shaft or stairs between them stops it, and so do
// lobbies, car parks, and Arcades and Movie Theatres, with nobody living or
// working in them. That room gets the smoke rather than the flames.
// A studio or storefront closes for the rest of the day, and a condo, hotel
// room or service room stays open. It costs nothing more: the bill is for
// everything.
//
// Nobody ever dies. Hurt people recover (stress.js), sooner with a clinic
// to look after them (clinic.js).
//
// Knocking a burning kitchen down puts the fire out, and the bill as it
// stands is still due, or demolishing and rebuilding would be cheaper than
// a fire.

const REPAIRS_IN_TIME = 10000;
const REPAIRS_TOO_LATE = 50000;
const DAYS_CLOSED_IN_TIME = 1; // today
const DAYS_CLOSED_TOO_LATE = 3; // today and the next two
const DAYS_OF_SMOKE = 1; // next door
const FIRE_LASTS_MINUTES = 60;
const HELPERS = 2;
const HURT_NEXT_DOOR = 2;

const KitchenFires = {
  what: "kitchens",
  called: "fire",
  canHappen: "fires can start in the kitchens of restaurants and cafés",
  newNotice: "A guard who gets there within 30 minutes keeps the damage small.",
  starts: "Fires can start",
  lastsMinutes: FIRE_LASTS_MINUTES,

  // A kitchen.
  couldBeIn(room) {
    return room.type === "cafe" || room.type === "restaurant";
  },

  rooms() {
    return World.rooms.filter((room) => this.couldBeIn(room));
  },

  places() {
    return this.rooms().filter((room) => (room.type === "cafe" ? Cafes.isServingLunch(room) : Restaurants.isServingDinner(room)));
  },

  // Some time while one of the kitchens open today is serving. Each is as
  // likely as the next, so a tower's fires are at lunch or dinner as often
  // as it has cafés or restaurants.
  timeToday() {
    const open = this.rooms().filter((room) => room.status === "occupied" && !Incidents.isClosed(room) && !(room.type === "cafe" && Clock.isWeekend));
    if (!open.length) return null;
    const type = ROOM_TYPES[pickFrom(open).type];
    return Clock.day * MINUTES_PER_DAY + randomBetween((type.lunchHours || type.dinnerHours).map((h) => h * 60));
  },

  // Is this room on fire (or full of smoke from next door)?
  isBurning(room) {
    const incident = Incidents.current;
    return !!incident && incident.kind === "kitchenFire" && (incident.room === room || incident.spreadTo === room);
  },

  involves(room) {
    return this.isBurning(room);
  },

  start(incident) {
    const { room, guard } = incident;
    const inside = Incidents.peopleIn(room);
    const keepers = inside.filter((p) => p.role === "shopkeeper");
    const others = inside.filter((p) => p.role !== "shopkeeper");
    const helpers = [];
    while (helpers.length < HELPERS && others.length) helpers.push(...others.splice(Math.floor(Math.random() * others.length), 1));
    // They're busy until the fire's out; release() lets them go.
    for (const person of [...keepers, ...helpers]) person.idleUntil = incident.startedAt + FIRE_LASTS_MINUTES + 1;
    Incidents.closeRoom(room, DAYS_CLOSED_IN_TIME, "fire", helpers);
    Economy.popupOverRoom(room, "Fire!", "#ffb347");
    UI.announce(`Fire in the kitchen of the ${placeName(room)}! ${guard
      ? `A guard from ${floorLabel(guard.room.floor)} is on the way, ${Incidents.guardAway()}.`
      : `No guard can go: ${Incidents.whyNoGuard()}.`}`);
  },

  tooLate(incident) {
    const { room } = incident;
    const nextDoor = this.roomsNextDoor(room);
    for (const person of Incidents.peopleIn(room)) Incidents.hurt(person);
    this.release(room);
    Incidents.closeRoom(room, DAYS_CLOSED_TOO_LATE, "fire");
    Economy.popupOverRoom(room, "Out of hand!", "#ff9d9d");
    if (!nextDoor.length) return;
    const next = pickFrom(nextDoor);
    incident.spreadTo = next;
    for (const person of Incidents.peopleIn(next).slice(0, HURT_NEXT_DOOR)) Incidents.hurt(person);
    const { role } = ROOM_TYPES[next.type];
    if (role === "maker" || role === "shopkeeper") Incidents.closeRoom(next, DAYS_OF_SMOKE, "smoke");
    Economy.popupOverRoom(next, "Smoke!", "#ffb347");
  },

  // Rooms people live, stay or work in that touch this one on its floor.
  roomsNextDoor(room) {
    return World.rooms.filter((r) => r !== room && isOnFloor(r, room.floor) && ROOM_TYPES[r.type].tenants > 0 && Stress.areNeighbours(room, r));
  },

  // Whoever was fighting the fire can go, unless they're hurt and waiting
  // for the clinic's nurse.
  release(room) {
    for (const person of Incidents.peopleIn(room)) if (!Clinic.isWaiting(person)) person.idleUntil = Clock.totalMinutes;
    Incidents.clearOut(room);
  },

  end(incident, took) {
    const { room, late, spreadTo, hurt } = incident;
    const bill = this.bill(incident);
    if (!late) this.release(room);
    this.pay(room, bill);
    const where = `Kitchen fire at the ${placeName(room)}`;
    const reopens = `open again ${Incidents.opensWhen(room)}`;
    if (!late) {
      UI.announce(`${where}: a guard put it out in ${minutesLabel(took)}. ${World.formatMoney(bill)} of repairs, ${reopens}.`);
      return;
    }
    const spread = spreadTo ? `it spread to the ${ROOM_TYPES[spreadTo.type].name} next door` : "it got out of hand";
    const people = hurt ? ` and ${hurt} ${hurt === 1 ? "person was" : "people were"} hurt` : "";
    UI.announce(`${where}: ${Incidents.whoCame(incident, took)}. After ${IN_TIME_MINUTES} minutes ${spread}${people}. ${World.formatMoney(bill)} of repairs in all, ${reopens}.${hurt ? Clinic.afterwards(hurt) : ""}`);
  },

  roomGone(incident) {
    const bill = this.bill(incident);
    this.pay(incident.room, bill);
    UI.announce(`The ${placeName(incident.room)} was demolished while it was on fire, which put the fire out. ${World.formatMoney(bill)} for the damage.`);
  },

  // What the damage comes to so far.
  bill(incident) {
    return incident.late ? REPAIRS_TOO_LATE : REPAIRS_IN_TIME;
  },

  pay(room, bill) {
    World.money -= bill;
    Economy.popupOverRoom(room, `Repairs -${World.formatMoney(bill)}`, "#ff9d9d");
  },

  // For a burning room's tooltip.
  describe(room) {
    const incident = Incidents.current;
    if (incident.spreadTo === room) return "smoke from the fire next door";
    return `on fire for ${minutesLabel(Clock.totalMinutes - incident.startedAt)}: ${Incidents.describeGuard()}`;
  },

  describeSlow(minutes) {
    if (minutes === Infinity) return "No guard could get here if a fire broke out. Build a Security office, or connect this floor to the one there is.";
    return `Guards would usually take about ${Math.round(minutes)} minutes to get here, and a fire gets out of hand after ${IN_TIME_MINUTES}. Build a Security office or a staff lift nearer.`;
  },
};

Incidents.kinds.kitchenFire = KitchenFires;
