// Incidents (milestone 16): things that go wrong in a big tower, and the
// guards who go to deal with them.
//
// This file is what every kind of incident shares: when they start, how
// often they come, which guard goes, and how long there is to get there.
// What a kind does is in a file of its own, which adds itself to `kinds`.
// Kitchen fires (fires.js) are the first. Each kind gives:
//
//   what            — "kitchens", the places it happens, for messages
//   lastsMinutes    — it ends by itself this long after it started
//   rooms()         — every room it could ever happen in
//   timeToday()     — a random game minute today when it might, or null
//   places()        — the rooms it could start in this very minute
//   start(incident) — it has just started, and a guard has been sent if
//                     one could be
//   tooLate(incident) — IN_TIME_MINUTES are up and no guard is there
//   end(incident, took) — a guard got there after `took` minutes, or
//                     (null) nobody did and it ended by itself
//   roomGone(incident) — its room was demolished: it's over
//
// Incidents begin two weeks after a tower is first seen at 3★, whether it
// has just got there or was loaded from an older save, at 9 in the morning
// (`startsAt`). A notice says so at the start of the two weeks and another
// when they're up. (The first comes a few hours after the notice about
// condo owners' parking, which starts at 3★ too, so that one can be read.)
// That morning, guards start to work around the clock (security.js).
//
// Once a day the dice say whether there'll be an incident, and at what time
// (`due`): one a week, on average, for every PEOPLE_PER_WEEKLY_INCIDENT
// people in the tower, but no more than MOST_A_WEEK. So there's never more
// than one a day, or two at once. If it can't happen when its time comes (no
// kitchen is serving, say) it waits, and by midnight it's forgotten.
//
// Any guard at work in the building can go, from any office, however far:
// the one who can get there soonest, by the route planner's reckoning of
// the time each would take (routing.js: PACES.hurry). They walk, climb and
// ride like anyone else, staff lifts included, and queue like anyone else
// for a public elevator. A guard who sets off finishes the job even if
// their shift ends on the way. If their way is cut off, or they leave their
// job, whoever is next soonest goes instead, and while nobody can,
// it's asked again every few minutes. Routes are planned only then, never
// every frame.
//
// `closed` on a room is until when it's closed after an incident, and why:
// { until, why }. Its keeper or makers go home, so nothing else has to know
// that it's closed. People who are hurt are in stress.js.

const INCIDENTS_FROM_STARS = 3;
const INCIDENT_GRACE_DAYS = 14; // from the notice to the first possible incident
const INCIDENTS_BEGIN_HOUR = 9; // after the night shift's new end, so night guards aren't called in for it
const NOTICE_GAP_MINUTES = 4 * 60; // after the parking notice
const PEOPLE_PER_WEEKLY_INCIDENT = 480;
const MOST_A_WEEK = 2;
const IN_TIME_MINUTES = 30;
const LOOK_FOR_GUARD_MINUTES = 5; // nobody can go: ask again this soon
const ATTEND_MINUTES = 10; // how long a guard stays at the scene afterwards
// Why a room is closed, as its sign and its tooltip put it.
const CLOSED_FOR = {
  fire: { sign: "Closed: fire", text: "closed after a fire" },
  smoke: { sign: "Closed: smoke", text: "closed while the smoke clears" },
};

const Incidents = {
  kinds: {}, // key -> the kind (see above)
  startsAt: null, // the game minute incidents begin; null until the notice
  rolledDay: null, // the last day the dice were rolled for; null until they begin
  due: null, // today's incident, if it's still to come: { kind, at }
  // The one happening now, if any: { kind, room, startedAt, late, hurt,
  // spreadTo (another room it has reached, or null), guard (on the way, or
  // null), guardDueAt (when they're expected), lookAt (when to look for
  // one), arrivedAt }.
  current: null,

  // Have the two weeks passed?
  begun() {
    return this.rolledDay !== null;
  },

  // Called every step (main.js), after everything else has moved.
  update() {
    const now = Clock.totalMinutes;
    if (this.startsAt === null) {
      if (this.noticeDue(now)) this.giveNotice();
      return;
    }
    if (now < this.startsAt) return;
    if (!this.begun()) this.begin();
    if (this.rolledDay !== Clock.day) this.newDay();
    if (this.current) this.carryOn(now);
    else if (this.due && now >= this.due.at) this.happen();
  },

  // --- When they start, and how often ---

  noticeDue(now) {
    if (Ratings.stars < INCIDENTS_FROM_STARS || Parking.residentsFrom === null) return false;
    const parkingNotice = Parking.residentsFrom - PARKING_GRACE_DAYS * MINUTES_PER_DAY;
    return now >= parkingNotice + NOTICE_GAP_MINUTES;
  },

  giveNotice() {
    this.startsAt = (Clock.day + INCIDENT_GRACE_DAYS) * MINUTES_PER_DAY + INCIDENTS_BEGIN_HOUR * 60;
    const wages = ROOM_TYPES.security.wagesPerDay;
    UI.announce("In two weeks, fires can start in the kitchens of restaurants and cafés. " +
      `A guard who gets there within ${IN_TIME_MINUTES} minutes keeps the damage small. ` +
      `So from then, each Security office has guards by day as well as by night, and costs ${World.formatMoney(wages)} a day instead of ${World.formatMoney(Security.wagesPerDay())}.${this.clinicAdvice()}${this.layoutAdvice()}`);
  },

  // For the notices, in a tower without one.
  clinicAdvice() {
    return Clinic.anyBuilt() ? "" : " A Clinic looks after anyone who's hurt.";
  },

  // The two weeks are up.
  begin() {
    this.rolledDay = Clock.day - 1; // so today's dice are rolled next
    Security.workRoundTheClock();
    UI.announce("Security guards now work around the clock, and each office costs " +
      `${World.formatMoney(Security.wagesPerDay())} a day. From today, fires can start in the kitchens of restaurants and cafés.${this.clinicAdvice()}${this.layoutAdvice()}`);
  },

  // " Guards would take 30 minutes or more to reach the kitchens on 3F and
  // 7F: ...", for the notices; nothing if they'd be in time everywhere.
  layoutAdvice() {
    const offices = World.rooms.filter((room) => room.type === "security" && room.status === "occupied");
    if (!offices.length) return " The tower has no Security office with guards: build one, so somebody can go.";
    const far = [];
    for (const kind of Object.values(this.kinds)) {
      const floors = new Set(kind.rooms().filter((room) => !this.inReach(room)).map((room) => room.floor));
      if (floors.size) far.push(`${kind.what} on ${listOf([...floors].sort((a, b) => a - b).map(floorLabel))}`);
    }
    if (!far.length) return "";
    return ` Guards would take ${IN_TIME_MINUTES} minutes or more to reach the ${listOf(far)}: a Security office or a staff lift nearer would help.`;
  },

  // Would a guard usually get to this room in time? (Around 30 minutes away,
  // they're late as often as not.)
  inReach(room) {
    return Math.round(Security.minutesTo(room)) < IN_TIME_MINUTES;
  },

  // How many a week, on average, in a tower of this many people.
  perWeek(people = People.population()) {
    return Math.min(MOST_A_WEEK, people / PEOPLE_PER_WEEKLY_INCIDENT);
  },

  // Midnight, after the day's tally: rooms whose time closed is up lose the
  // note of it, and the dice are rolled for the new day.
  newDay() {
    this.rolledDay = Clock.day;
    for (const room of World.rooms) if (room.closed && !this.isClosed(room)) delete room.closed;
    this.due = this.roll();
  },

  // Today's incident, or null.
  roll() {
    if (Math.random() >= this.perWeek() / 7) return null;
    const possible = [];
    for (const kind of Object.keys(this.kinds)) {
      const at = this.kinds[kind].timeToday();
      if (at !== null && at >= Clock.totalMinutes) possible.push({ kind, at });
    }
    return possible.length ? pickFrom(possible) : null;
  },

  // Its time has come: it happens now, if there's anywhere it could.
  happen() {
    const places = this.kinds[this.due.kind].places();
    if (places.length) this.start(this.due.kind, pickFrom(places));
  },

  // --- One incident, from start to end ---

  start(kind, room) {
    const now = Clock.totalMinutes;
    this.due = null;
    this.current = { kind, room, startedAt: now, late: false, hurt: 0, spreadTo: null, guard: null, guardDueAt: null, lookAt: now, arrivedAt: null };
    this.sendGuard();
    this.kinds[kind].start(this.current);
  },

  carryOn(now) {
    const incident = this.current;
    const kind = this.kinds[incident.kind];
    if (incident.arrivedAt !== null) {
      this.finish(incident.arrivedAt - incident.startedAt);
      return;
    }
    if (!incident.guard && now >= incident.lookAt) this.sendGuard();
    if (!incident.late && now - incident.startedAt >= IN_TIME_MINUTES) {
      incident.late = true;
      kind.tooLate(incident);
    }
    if (now - incident.startedAt >= kind.lastsMinutes) this.finish(null);
  },

  finish(took) {
    const incident = this.current;
    this.kinds[incident.kind].end(incident, took);
    this.over();
  },

  // A guard who's still on the way turns back.
  over() {
    const { guard } = this.current;
    this.current = null;
    if (guard) this.turnBack(guard);
  },

  // Where the incident is: the middle of its room.
  scene() {
    const { room } = this.current;
    return { floor: room.floor, x: room.tileStart + roomWidth(room) / 2 };
  },

  // --- The guard who goes ---

  isResponder(person) {
    return this.current !== null && this.current.guard === person;
  },

  // Send whichever guard at work can get there soonest: one plan from all
  // of them at once finds them, and the quickest way.
  sendGuard() {
    const incident = this.current;
    const now = Clock.totalMinutes;
    incident.lookAt = now + LOOK_FOR_GUARD_MINUTES;
    const guards = People.list.filter((p) => Security.canRespond(p)).map((person) => ({ person, from: People.standingPoint(person) }));
    const route = guards.length ? Routing.plan(guards.map((g) => g.from), [this.scene()], { staff: true, pace: PACES.hurry }) : null;
    if (!route) return;
    const { person, from } = guards.find((g) => g.from.floor === route.start.floor && g.from.x === route.start.x);
    incident.guard = person;
    incident.guardDueAt = now + Routing.costMinutes(route.cost);
    Elevators.forget(person); // they might be queueing on the way to their office
    People.startTrip(person, "incident", from, true);
  },

  // Called by people.js when a guard reaches the scene. (It ends in this
  // same step, once everyone has moved; see carryOn.)
  onGuardArrived(person) {
    person.idleUntil = Clock.totalMinutes + ATTEND_MINUTES;
    if (this.isResponder(person)) this.current.arrivedAt = Clock.totalMinutes;
  },

  // Called by people.js when the guard on the way has no way left to get
  // there: someone else goes, if they can.
  onGuardCutOff(person) {
    if (!this.isResponder(person)) return;
    this.current.guard = null;
    this.current.lookAt = Clock.totalMinutes;
  },

  // Called by people.js when a room's people have been taken out of the
  // tower. If that was the guard's office, someone else goes. (At once, and
  // not at the next step: the game may be paused, and saved like that.)
  onPeopleGone() {
    if (this.current && this.current.guard && !People.list.includes(this.current.guard)) this.onGuardCutOff(this.current.guard);
  },

  // The guard on the way is leaving the job altogether.
  releaseGuard() {
    const { guard } = this.current;
    this.onGuardCutOff(guard);
    this.turnBack(guard);
  },

  turnBack(guard) {
    if (!guard.route || guard.target !== "incident") return;
    guard.target = People.desiredLocation(guard, Clock.totalMinutes);
    People.reroute(guard);
  },

  // Why there's no guard on the way, and what would help.
  whyNoGuard() {
    const offices = World.rooms.filter((room) => room.type === "security");
    if (!offices.length) return "the tower has no Security office. Build one, so somebody can go";
    if (!offices.some((office) => office.status === "occupied")) return "the Security office has no guards yet";
    if (People.list.some((p) => Security.canRespond(p))) return "the guards at work have no way to get to it. Connect it with floor, stairs or an elevator";
    return "none of them is at work";
  },

  // --- What it leaves behind ---

  // Is this room closed after an incident, now or at game minute `t`?
  isClosed(room, t = Clock.totalMinutes) {
    return !!room.closed && t < room.closed.until;
  },

  // Close a room for this many days, today included: "for the day" is 1.
  // Its keeper or makers go home of their own accord (People.desiredLocation).
  // A storefront's visitors, and anyone eating there, leave now, except
  // those in `staying`.
  closeRoom(room, days, why, staying = []) {
    const until = (Clock.day + days) * MINUTES_PER_DAY;
    if (!this.isClosed(room) || until > room.closed.until) room.closed = { until, why };
    if (!isStorefront(room)) return;
    this.clearOut(room, staying);
    Shops.refreshOpen(); // its sign changes now
  },

  // Send a storefront's visitors home, whether they're in it or on their
  // way, except any waiting for the clinic's nurse. Nobody pays, and it isn't
  // held against the place.
  clearOut(room, staying = []) {
    for (const person of People.list.filter((p) => p.role === "shopper" && p.room === room && !p.movingOut && !staying.includes(p) && !Clinic.isWaiting(p))) People.sendAway(person);
    const stay = [...staying, ...People.list.filter((p) => Clinic.isWaiting(p))];
    if (room.type === "cafe") Cafes.onClosed(room, stay);
    if (room.type === "restaurant") Restaurants.onClosed(room, stay);
    if (room.type === "snackbar") SnackBars.onClosed(room, stay);
  },

  // Everyone in a room right now who isn't just leaving it: the people
  // whose room it is, visitors, and those eating there.
  peopleIn(room) {
    return People.list.filter((p) => {
      if (p.movingOut) return false;
      if (p.state === "inRoom") return p.room === room;
      if (p.state === "atClinic") return p.clinic === room;
      if (p.state !== "eating") return false;
      return (p.role === "maker" ? p.lunchCafe : p.target === "snack" ? p.snackRoom : p.dinnerRoom) === room;
    });
  },

  // Someone's hurt. If there's a clinic that can, it looks after them
  // (clinic.js). Visitors from outside go home, at once or once a nurse has
  // been; for everyone else, see stress.js.
  hurt(person) {
    this.current.hurt++;
    if (person.role !== "shopper") {
      Stress.hurt(person);
      Clinic.lookAfter(person);
    } else if (!person.movingOut) {
      if (Clinic.lookAfter(person)) Stress.hurtVisitor(person);
      else People.sendAway(person);
    }
  },

  // "tomorrow", or "on Thursday": when a closed room opens again.
  opensWhen(room) {
    const day = room.closed.until / MINUTES_PER_DAY;
    return day - Clock.day <= 1 ? "tomorrow" : `on ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][day % 7]}`;
  },

  // The room an incident is in was demolished, or one it had spread to.
  onRoomRemoved(room) {
    if (!this.current) return;
    if (this.current.spreadTo === room) this.current.spreadTo = null;
    if (this.current.room !== room) return;
    this.kinds[this.current.kind].roomGone(this.current);
    this.over();
  },

  // --- For tooltips ---

  // "closed after a fire, opens again on Thursday"; null if it isn't.
  describeClosed(room) {
    return this.isClosed(room) ? `${CLOSED_FOR[room.closed.why].text}, opens again ${this.opensWhen(room)}` : null;
  },

  // "a guard is on the way, about 8 minutes away", or why none is.
  describeGuard() {
    if (!this.current.guard) return `no guard can get there: ${this.whyNoGuard()}`;
    return `a guard is on the way, ${this.guardAway()}`;
  },

  guardAway() {
    const left = this.current.guardDueAt - Clock.totalMinutes;
    return left >= 0.5 ? `about ${minutesLabel(left)} away` : "taking longer than expected";
  },

  // How long a guard would usually take to get to a room where something
  // could happen: "guards about 12 minutes away". Null before the notice,
  // and when it's too long (the warning says so instead).
  describeReach(room) {
    if (this.startsAt === null || !this.couldHappenIn(room) || !this.inReach(room)) return null;
    return `guards about ${minutesLabel(Security.minutesTo(room))} away`;
  },

  // ...and a warning if that's too long.
  reachWarning(room) {
    if (this.startsAt === null || !this.couldHappenIn(room) || this.inReach(room)) return null;
    const days = Math.floor(this.startsAt / MINUTES_PER_DAY) - Clock.day;
    const when = this.begun() ? "" : ` Fires can start ${days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}.`;
    const minutes = Security.minutesTo(room);
    if (minutes === Infinity) {
      return `No guard could get here if a fire broke out. Build a Security office, or connect this floor to the one there is.${when}`;
    }
    return `Guards would usually take about ${Math.round(minutes)} minutes to get here, and a fire gets out of hand after ${IN_TIME_MINUTES}. Build a Security office or a staff lift nearer.${when}`;
  },

  couldHappenIn(room) {
    return Object.values(this.kinds).some((kind) => kind.rooms().includes(room));
  },
};

World.subscribe((event, payload) => {
  if (event === "roomRemoved") Incidents.onRoomRemoved(payload);
});

function pickFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// "Restaurant on 2F".
function placeName(room) {
  return `${ROOM_TYPES[room.type].name} on ${floorLabel(room.floor)}`;
}

// "1 minute", "12 minutes".
function minutesLabel(minutes) {
  const n = Math.max(1, Math.round(minutes));
  return `${n} minute${n === 1 ? "" : "s"}`;
}

// "3F", "3F and 7F", "3F, 7F and 9F".
function listOf(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
