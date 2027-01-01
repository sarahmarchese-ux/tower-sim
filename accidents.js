// Workshop accidents: the third kind of incident (milestone 16; incidents.js
// decides when one happens and which guard goes).
//
// One rule for every studio, told in the studio's own craft: a kiln mishap in
// pottery, a jammed machine in sewing, a sawdust fire in woodwork, a torch
// flare-up in jewellery. No craft is picked on. The studio is drawn first,
// each as likely as the next, and then the accident waits until one of its
// makers is in. (Picking from the studios with somebody in would spare
// Jewellery, whose one maker is out at lunch more often than all three of
// Woodwork's.)
//
// The studio closes at once. The makers who are in stay to deal with it, and
// the rest stay away.
//
//   - A guard who gets there within 30 minutes makes it safe:
//     ACCIDENT_IN_TIME, and the makers are back at work tomorrow.
//   - After 30 minutes one of the makers who stayed is hurt, and the rest go
//     home. ACCIDENT_TOO_LATE, for the stock that's lost, and the studio is
//     closed for 3 days, today included. If nobody has come after an hour,
//     help comes from outside.
//
// "Tomorrow" is the next working day: makers don't work at weekends, so after
// an accident on a Friday they're back on Monday, in time or not.
//
// A sawdust fire follows the same rule, and doesn't spread as a kitchen fire
// does. If the makers have left for good meanwhile, there's nobody to hurt.
// Nobody ever dies, and the clinic looks after whoever's hurt (clinic.js).
//
// Knocking the studio down ends the accident, and the bill as it stands is
// still due, as for a fire.

const ACCIDENT_IN_TIME = 5000;
const ACCIDENT_TOO_LATE = 25000;
const DAYS_CLOSED_ACCIDENT = 1; // today
const DAYS_CLOSED_BAD_ACCIDENT = 3; // today and the next two
const ACCIDENT_LASTS_MINUTES = 60;
// Everyone's at work by the start of this, lunch aside, and nobody has left
// by the end of it (people.js: makers' hours).
const ACCIDENT_HOURS = [9.5, 16.5];

// Each craft's accident: what it's `called`, and a few ways to tell it. Each
// is how it starts ("... in the Pottery Studio on 3F!") and what had happened
// once 30 minutes were up ("After 30 minutes ..."). Which one is being told is
// the incident's `story`, a place in this list.
const ACCIDENTS = {
  pottery: {
    called: "kiln mishap",
    stories: [
      { starts: "The kiln has overheated", late: "the whole firing had cracked" },
      { starts: "A pot has burst in the kiln", late: "every pot in the kiln was in pieces" },
      { starts: "The kiln door has jammed, mid-firing,", late: "the shelves in the kiln had come down" },
    ],
  },
  sewing: {
    called: "jammed machine",
    stories: [
      { starts: "A sewing machine has jammed and is starting to smoke", late: "the machine had chewed through the week's orders" },
      { starts: "A sewing machine has swallowed a quilt and won't stop", late: "the quilt had taken the next three with it" },
      { starts: "A sewing machine has jammed and is throwing needles", late: "the finished orders were full of holes" },
    ],
  },
  woodwork: {
    called: "sawdust fire",
    stories: [
      { starts: "Sawdust has caught fire under the saw", late: "the timber rack had caught too" },
      { starts: "A spark has set the sawdust smouldering", late: "the finished chairs were charcoal" },
      { starts: "The dust collector has caught fire", late: "it had reached the varnish shelf" },
    ],
  },
  jewellery: {
    called: "torch flare-up",
    stories: [
      { starts: "A soldering torch has flared up", late: "a tray of rings had melted into one" },
      { starts: "A torch has set the polishing cloths alight", late: "the display cases had cracked in the heat" },
      { starts: "A torch's gas hose has come loose and caught", late: "the week's silver was a puddle" },
    ],
  },
};

const WorkshopAccidents = {
  what: "studios",
  canHappen: "accidents can happen in studios",
  newNotice: `If a guard gets to an accident within ${IN_TIME_MINUTES} minutes, the makers are back at work the next day. If not, the studio closes for ${DAYS_CLOSED_BAD_ACCIDENT} days and a maker is hurt.`,
  starts: "Accidents can happen",
  lastsMinutes: ACCIDENT_LASTS_MINUTES,

  // "kiln mishap", for the one happening now.
  get called() {
    return ACCIDENTS[Incidents.current.room.type].called;
  },

  couldBeIn(room) {
    return ROOM_TYPES[room.type].role === "maker";
  },

  rooms() {
    return World.rooms.filter((room) => this.couldBeIn(room));
  },

  // The studios one is drawn from.
  drawnFrom() {
    return this.rooms().filter((room) => room.status === "occupied" && !Incidents.isClosed(room) && Routing.isReachable(room));
  },

  // Those with a maker at work in them right now.
  places() {
    const atWork = new Set(People.list.filter((p) => p.role === "maker" && p.state === "inRoom" && !p.movingIn && !p.movingOut).map((p) => p.room));
    return this.drawnFrom().filter((room) => atWork.has(room));
  },

  timeToday() {
    if (Clock.isWeekend || !this.drawnFrom().length) return null;
    return Clock.day * MINUTES_PER_DAY + randomBetween(ACCIDENT_HOURS.map((h) => h * 60));
  },

  // Is it happening in this studio right now?
  involves(room) {
    const incident = Incidents.current;
    return !!incident && incident.kind === "workshopAccident" && incident.room === room;
  },

  // For save.js: is this a story the room's craft can tell?
  hasStory(room, story) {
    return Object.hasOwn(ACCIDENTS, room.type) && Number.isInteger(story) && story >= 0 && story < ACCIDENTS[room.type].stories.length;
  },

  storyOf({ room, story }) {
    return ACCIDENTS[room.type].stories[story];
  },

  start(incident) {
    const { room, guard } = incident;
    incident.story = Math.floor(Math.random() * ACCIDENTS[room.type].stories.length);
    // They're busy until it's over, lunch and home time included; release()
    // lets them go.
    for (const person of Incidents.peopleIn(room)) person.idleUntil = this.busyUntil(person);
    Incidents.closeRoom(room, DAYS_CLOSED_ACCIDENT, "accident");
    Economy.popupOverRoom(room, `${this.title(room)}!`, "#ffd447");
    UI.announce(`${this.storyOf(incident).starts} in the ${placeName(room)}! ${guard
      ? `A guard from ${floorLabel(guard.room.floor)} is on the way, ${Incidents.guardAway()}.`
      : `No guard can go: ${Incidents.whyNoGuard()}.`}`);
  },

  // How long someone has their hands full with an accident in their studio, or
  // now if they don't. The clinic's nurse may have been seeing them when it
  // started, and being done with that doesn't let them go (clinic.js).
  busyUntil(person) {
    const incident = Incidents.current;
    const busy = this.involves(person.room) && !incident.late && person.state === "inRoom" && !person.movingOut;
    return busy ? incident.startedAt + ACCIDENT_LASTS_MINUTES + 1 : Clock.totalMinutes;
  },

  tooLate(incident) {
    const { room } = incident;
    const makers = Incidents.peopleIn(room);
    Incidents.closeRoom(room, DAYS_CLOSED_BAD_ACCIDENT, "accident");
    if (makers.length) Incidents.hurt(pickFrom(makers));
    this.release(room);
    Economy.popupOverRoom(room, makers.length ? "A maker's hurt!" : "Stock lost!", "#ff9d9d");
  },

  // The makers can go, unless they're hurt and waiting for the clinic's nurse.
  release(room) {
    for (const person of Incidents.peopleIn(room)) if (!Clinic.isWaiting(person)) person.idleUntil = Clock.totalMinutes;
  },

  end(incident, took) {
    const { room, late, hurt } = incident;
    const bill = this.bill(incident);
    if (!late) this.release(room);
    this.pay(incident, bill);
    const where = `${this.title(room)} in the ${placeName(room)}`;
    if (!late) {
      UI.announce(`${where}: a guard made it safe in ${minutesLabel(took)}. ${World.formatMoney(bill)} of damage, and ${this.backWhen(room)}.`);
      return;
    }
    UI.announce(`${where}: ${Incidents.whoCame(incident, took)}. After ${IN_TIME_MINUTES} minutes ${this.storyOf(incident).late}${hurt ? " and a maker was hurt" : ""}. ` +
      `${World.formatMoney(bill)} of lost stock, and ${this.backWhen(room)}.${hurt ? Clinic.afterwards(hurt) : ""}`);
  },

  // "its makers are back at work on Friday". (Or they may have left for good
  // in the meantime.)
  backWhen(room) {
    const when = Incidents.opensWhen(room);
    if (room.status !== "occupied") return `new makers can move in ${when}`;
    return `${ROOM_TYPES[room.type].tenants === 1 ? "its maker is" : "its makers are"} back at work ${when}`;
  },

  roomGone(incident) {
    const bill = this.bill(incident);
    this.pay(incident, bill);
    UI.announce(`The ${placeName(incident.room)} was demolished in the middle of a ${this.called}, which put an end to it. ${World.formatMoney(bill)} for the damage.`);
  },

  // What it comes to so far.
  bill(incident) {
    return incident.late ? ACCIDENT_TOO_LATE : ACCIDENT_IN_TIME;
  },

  pay(incident, bill) {
    World.money -= bill;
    Economy.popupOverRoom(incident.room, `${incident.late ? "Lost stock" : "Damage"} -${World.formatMoney(bill)}`, "#ff9d9d");
  },

  // "Kiln mishap", to start a message.
  title(room) {
    const { called } = ACCIDENTS[room.type];
    return called[0].toUpperCase() + called.slice(1);
  },

  // For the studio's tooltip.
  describe() {
    const incident = Incidents.current;
    return `${this.called}, for ${minutesLabel(Clock.totalMinutes - incident.startedAt)}: ${Incidents.describeGuard()}`;
  },

  // Studios are a tower's most common room, so this is kept short.
  describeSlow(minutes) {
    if (minutes === Infinity) return "No guard could get here after an accident. Build a Security office, or connect this floor to the one there is.";
    return `Guards take about ${Math.round(minutes)} minutes to get here. After ${IN_TIME_MINUTES}, an accident closes the studio for ${DAYS_CLOSED_BAD_ACCIDENT} days and hurts a maker. A Security office or staff lift nearer would help.`;
  },
};

Incidents.kinds.workshopAccident = WorkshopAccidents;
