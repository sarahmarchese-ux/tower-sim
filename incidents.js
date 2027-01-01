// Incidents (milestone 16): things that go wrong in a big tower, and the
// guards who go to deal with them.
//
// This file is what every kind of incident shares: when they start, how
// often they come, which guard goes, and how long there is to get there.
// What a kind does is in a file of its own, which adds itself to `kinds`.
// They are kitchen fires (fires.js), burst pipes (pipes.js), workshop
// accidents (accidents.js) and stuck elevators (stuck.js). Each kind gives:
//
//   what            — "kitchens", the places it happens, for messages
//   called          — "fire", what it is, for tooltips
//   canHappen       — "fires can start in ...", for the notices
//   newNotice       — what a tower that never had it in a notice is told
//   starts          — "Fires can start", for a tooltip before they can
//   describeSlow(minutes) — a tooltip's warning for a room guards take
//                     `minutes` to reach (Infinity: they can't)
//   lastsMinutes    — it ends by itself this long after it started
//   couldBeIn(room) — could it ever happen in this room?
//   rooms()         — every room it could ever happen in
//   timeToday()     — a random game minute today when it might, or null
//   places()        — the rooms it could start in this very minute
//   drawnFrom()     — (if its people come and go) the rooms one is drawn
//                     from first, to wait until it's among its places()
//   start(incident) — it has just started, and a guard has been sent if
//                     one could be
//   tooLate(incident) — IN_TIME_MINUTES are up and no guard is there
//   end(incident, took) — a guard got there after `took` minutes, or
//                     (null) nobody did and it ended by itself
//   roomGone(incident) — its room was demolished: it's over
//   involves(room)  — is this room part of the one happening now?
//   describe(room)  — what's going on in such a room, for its tooltip
//
// A stuck elevator happens in a shaft, so for a kind with `inShaft` every
// "room" above is a shaft from World.transit instead. The one happening has
// a `shaft` and no `room`, and the kind also gives:
//
//   scenes(incident) — where a guard could deal with it, as places for
//                     Routing.plan
//   carryOn(incident, minutes) — a step of it. The guard has work to do once
//                     they get there, and it ends when this says it's done
//   letGo(incident) — it's over, for the people in it and waiting for it
//   shaftGone(incident) — its shaft was demolished (in place of roomGone)
//   sceneName()     — "elevator stuck at 5F", where the guard is going
//   noWay           — why no guard can get there, if they've no way to it
//
// Incidents begin two weeks after a tower is first seen at 3★, whether it
// has just got there or was loaded from an older save, at 9 in the morning
// (`startsAt`). A notice says so at the start of the two weeks and another
// when they're up. (The first comes a few hours after the notice about
// condo owners' parking, which starts at 3★ too, so that one can be read.)
// That morning, guards start to work around the clock (security.js).
//
// A kind that's new to the game since a tower had its notice gets a short
// one of its own, and can't happen for NEW_KIND_GRACE_DAYS. `kindsFrom` is
// which kinds the tower has been told about, and the earliest each can
// happen (0: as soon as incidents begin). A save from before there was more
// than one kind doesn't have it, and has been told about fires.
//
// Once a day the dice say whether there'll be an incident, and at what time
// (`due`): one a week, on average, for every PEOPLE_PER_WEEKLY_INCIDENT
// people in the tower, but no more than MOST_A_WEEK. So there's never more
// than one a day, or two at once. If several kinds could happen that day,
// one is picked, each as likely as the next, so a new kind doesn't mean more
// incidents. If it can't happen when its time comes (no kitchen is serving,
// say) it waits, and by midnight it's forgotten. A kind with `drawnFrom`
// draws its room as soon as the time comes, each as likely as the next, and
// waits for that one (`roomId` in `due`), or draws again if it's gone.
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
// { until, why }. It opens again at midnight, when that time is up.
//   - Its keeper or makers go home, or stay there. A studio still owes rent.
//   - A condo's owners stay elsewhere (out of the building) and come back
//     when it opens. They rest there, as they would at work.
//   - A hotel room's guests check out early, and it takes no bookings
//     (hotels.js).
// Nobody new moves in until it opens, and nobody is judged at the weekly
// review while it's closed. People who are hurt are in stress.js.

const INCIDENTS_FROM_STARS = 3;
const FIRST_KIND = "kitchenFire"; // the only one a save without `kindsFrom` was told about
const INCIDENT_GRACE_DAYS = 14; // from the notice to the first possible incident
const INCIDENTS_BEGIN_HOUR = 9; // after the night shift's new end, so night guards aren't called in for it
const NOTICE_GAP_MINUTES = 4 * 60; // after the parking notice
const PEOPLE_PER_WEEKLY_INCIDENT = 480;
const MOST_A_WEEK = 2;
const IN_TIME_MINUTES = 30;
const NEW_KIND_GRACE_DAYS = 3; // from a new kind's own notice to the first it could happen
const MOST_FLOORS_NAMED = 6; // in a notice: more than this and it says how many rooms
const LOOK_FOR_GUARD_MINUTES = 5; // nobody can go: ask again this soon
const ATTEND_MINUTES = 10; // how long a guard stays at the scene afterwards
// Why a room is closed, as its sign and its tooltip put it.
const CLOSED_FOR = {
  fire: { sign: "Closed: fire", text: "closed after a fire" },
  smoke: { sign: "Closed: smoke", text: "closed while the smoke clears" },
  leak: { sign: "Closed: leak", text: "closed after a leak from above" },
  accident: { sign: "Closed: accident", text: "closed after an accident" },
};

const Incidents = {
  kinds: {}, // key -> the kind (see above)
  startsAt: null, // the game minute incidents begin; null until the notice
  rolledDay: null, // the last day the dice were rolled for; null until they begin
  kindsFrom: null, // kind -> the earliest game minute it can happen; null until the notice (see above)
  due: null, // today's incident, if it's still to come: { kind, at }, and roomId once one's drawn
  // The one happening now, if any: { kind, room, startedAt, late, hurt,
  // spreadTo (another room it has reached, or null), guard (on the way, or
  // null), guardDueAt (when they're expected), lookAt (when to look for
  // one), arrivedAt }, and a workshop accident's `story` (accidents.js). A
  // stuck elevator's `room` is null, and it has its `shaft` (stuck.js).
  current: null,

  // Have the two weeks passed?
  begun() {
    return this.rolledDay !== null;
  },

  // Called every step (main.js), after everything else has moved.
  update(minutes) {
    const now = Clock.totalMinutes;
    if (this.startsAt === null) {
      if (this.noticeDue(now)) this.giveNotice();
      return;
    }
    if (!this.current && this.newKinds().length) this.introduce(this.newKinds());
    if (now < this.startsAt) return;
    if (!this.begun()) this.begin();
    if (this.rolledDay !== Clock.day) this.newDay();
    if (this.current) this.carryOn(now, minutes);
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
    this.kindsFrom = Object.fromEntries(Object.keys(this.kinds).map((kind) => [kind, 0]));
    const wages = ROOM_TYPES.security.wagesPerDay;
    UI.announce(`In two weeks, ${clausesOf(Object.values(this.kinds).map((kind) => kind.canHappen))}. ` +
      `A guard who gets there within ${IN_TIME_MINUTES} minutes keeps the damage small. ` +
      `So from then, each Security office has guards by day as well as by night, and costs ${World.formatMoney(wages)} a day instead of ${World.formatMoney(Security.wagesPerDay())}.${this.clinicAdvice()}${this.layoutAdvice()}`);
  },

  // The kinds this tower hasn't been told about yet.
  newKinds() {
    const told = this.kindsFrom || { [FIRST_KIND]: 0 };
    return Object.keys(this.kinds).filter((kind) => !Object.hasOwn(told, kind));
  },

  // A short notice for kinds added since the tower had its own, and a few
  // days' grace (or the rest of the two weeks, if that's longer).
  introduce(kinds) {
    const from = Math.max(this.startsAt, (Clock.day + NEW_KIND_GRACE_DAYS) * MINUTES_PER_DAY + INCIDENTS_BEGIN_HOUR * 60);
    this.kindsFrom = { ...(this.kindsFrom || { [FIRST_KIND]: 0 }), ...Object.fromEntries(kinds.map((kind) => [kind, from])) };
    const news = kinds.map((kind) => this.kinds[kind]);
    UI.announce(`In ${Math.floor(from / MINUTES_PER_DAY) - Clock.day} days, ${clausesOf(news.map((kind) => kind.canHappen))} too. ` +
      `${news.map((kind) => kind.newNotice).join(" ")}${this.layoutAdvice(news)}`);
  },

  // The earliest game minute this kind can happen.
  kindStartsAt(kind) {
    const told = this.kindsFrom || { [FIRST_KIND]: 0 };
    return Math.max(this.startsAt, told[kind] ?? Infinity);
  },

  // For the notices, in a tower without one.
  clinicAdvice() {
    return Clinic.anyBuilt() ? "" : " A Clinic looks after anyone who's hurt.";
  },

  // The two weeks are up.
  begin() {
    this.rolledDay = Clock.day - 1; // so today's dice are rolled next
    const today = Object.keys(this.kinds).filter((kind) => this.kindStartsAt(kind) <= Clock.totalMinutes).map((kind) => this.kinds[kind]);
    Security.workRoundTheClock();
    UI.announce("Security guards now work around the clock, and each office costs " +
      `${World.formatMoney(Security.wagesPerDay())} a day. From today, ${clausesOf(today.map((kind) => kind.canHappen))}.${this.clinicAdvice()}${this.layoutAdvice(today)}`);
  },

  // " Guards would take 30 minutes or more to reach the kitchens on 3F and
  // 7F: ...", for the notices; nothing if they'd be in time everywhere.
  layoutAdvice(kinds = Object.values(this.kinds)) {
    const offices = World.rooms.filter((room) => room.type === "security" && room.status === "occupied");
    if (!offices.length) return " The tower has no Security office with guards: build one, so somebody can go.";
    const far = [];
    for (const kind of kinds) {
      const rooms = kind.rooms();
      const slow = rooms.filter((room) => !this.inReach(room));
      if (kind.inShaft) {
        if (slow.length) far.push(rooms.length === 1 ? "the elevator" : `${slow.length} of the ${rooms.length} ${kind.what}`);
        continue;
      }
      const floors = [...new Set(slow.map((room) => room.floor))].sort((a, b) => a - b);
      if (floors.length > MOST_FLOORS_NAMED) far.push(`${slow.length} of the ${rooms.length} ${kind.what}`);
      else if (floors.length) far.push(`the ${kind.what} on ${listOf(floors.map(floorLabel))}`);
    }
    if (!far.length) return "";
    return ` Guards would take ${IN_TIME_MINUTES} minutes or more to reach ${clausesOf(far)}: a Security office or a staff lift nearer would help.`;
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
  // note of it, cleaners come from outside to any left wet too long
  // (housekeeping.js), and the dice are rolled for the new day.
  newDay() {
    this.rolledDay = Clock.day;
    for (const room of World.rooms) if (room.closed && !this.isClosed(room)) delete room.closed;
    Housekeeping.outsideCleaners();
    this.due = this.roll();
  },

  // Today's incident, or null.
  roll() {
    if (Math.random() >= this.perWeek() / 7) return null;
    const possible = [];
    for (const kind of Object.keys(this.kinds)) {
      const at = this.kinds[kind].timeToday();
      if (at !== null && at >= Math.max(Clock.totalMinutes, this.kindStartsAt(kind))) possible.push({ kind, at });
    }
    return possible.length ? pickFrom(possible) : null;
  },

  // Its time has come: it happens now, if there's anywhere it could.
  happen() {
    const kind = this.kinds[this.due.kind];
    const places = kind.drawnFrom ? this.drawn(kind) : kind.places();
    if (places.length) this.start(this.due.kind, pickFrom(places));
  },

  // The one room today's incident is waiting for, if it can happen there now.
  drawn(kind) {
    const rooms = kind.drawnFrom();
    let room = rooms.find((r) => r.id === this.due.roomId);
    if (!room && rooms.length) {
      room = pickFrom(rooms);
      this.due.roomId = room.id;
    }
    return kind.places().filter((r) => r === room);
  },

  // --- One incident, from start to end ---

  // `place` is a room, or a shaft for a kind that happens in one.
  start(kind, place) {
    const now = Clock.totalMinutes;
    const { inShaft } = this.kinds[kind];
    this.due = null;
    this.current = { kind, room: inShaft ? null : place, startedAt: now, late: false, hurt: 0, spreadTo: null, guard: null, guardDueAt: null, lookAt: now, arrivedAt: null };
    if (inShaft) this.current.shaft = place;
    this.sendGuard();
    this.kinds[kind].start(this.current);
  },

  carryOn(now, minutes) {
    const incident = this.current;
    const kind = this.kinds[incident.kind];
    if (incident.shaft && kind.carryOn(incident, minutes)) incident.arrivedAt = now;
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

  // A guard who's still on the way turns back, and one at the scene is soon
  // off, however it ended.
  over() {
    const incident = this.current;
    const { guard } = incident;
    this.current = null;
    if (incident.shaft) this.kinds[incident.kind].letGo(incident);
    if (!guard) return;
    if (guard.state === "atIncident") guard.idleUntil = Math.min(guard.idleUntil, Clock.totalMinutes + ATTEND_MINUTES);
    else this.turnBack(guard);
  },

  // The shaft whose car is stuck right now, or null.
  stuckShaft() {
    return (this.current && this.current.shaft) || null;
  },

  // Where a guard would deal with it: the middle of its room or, in a shaft,
  // any of its doors.
  scenes() {
    const { kind, room, shaft } = this.current;
    if (shaft) return this.kinds[kind].scenes(this.current);
    return [{ floor: room.floor, x: room.tileStart + roomWidth(room) / 2 }];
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
    const plan = { staff: true, pace: PACES.hurry, avoid: this.stuckShaft() };
    const route = guards.length ? Routing.plan(guards.map((g) => g.from), this.scenes(), plan) : null;
    if (!route) return;
    const { person, from } = guards.find((g) => g.from.floor === route.start.floor && g.from.x === route.start.x);
    incident.guard = person;
    incident.guardDueAt = now + Routing.costMinutes(route.cost);
    Elevators.forget(person); // they might be queueing on the way to their office
    People.startTrip(person, "incident", from, true);
  },

  // Called by people.js when a guard reaches the scene. (It ends in this
  // same step, once everyone has moved; see carryOn.)
  // With a stuck elevator they've work to do first, and stay until it's over.
  onGuardArrived(person) {
    person.idleUntil = Clock.totalMinutes + ATTEND_MINUTES;
    if (!this.isResponder(person)) return;
    if (this.stuckShaft()) person.idleUntil = this.current.startedAt + this.kinds[this.current.kind].lastsMinutes + 1;
    else this.current.arrivedAt = Clock.totalMinutes;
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
    if (People.list.some((p) => Security.canRespond(p))) return this.kinds[this.current.kind].noWay || "the guards at work have no way to get to it. Connect it with floor, stairs or an elevator";
    const inside = People.list.filter((p) => p.role === "guard" && StuckElevators.holds(p)).length;
    if (inside) return inside === 1 ? "the only guard at work is stuck inside it" : "the only guards at work are stuck inside it";
    return "none of them is at work";
  },

  // How the guards did, for the message about one that ended late: how long
  // a guard took and how much of it went on queueing, or why nobody came.
  whoCame({ guard, kind }, took) {
    const { lastsMinutes } = this.kinds[kind];
    const lasted = lastsMinutes === 60 ? "an hour" : `${lastsMinutes / 60} hours`;
    const queued = took !== null ? guard.lastTripWaitMinutes : guard ? guard.tripWaitMinutes : 0;
    const queueing = queued >= 5 ? ` (${minutesLabel(queued)} of it queueing for an elevator)` : "";
    if (took !== null) return `a guard took ${minutesLabel(took)} to get there${queueing}`;
    return guard ? `the guard was still on the way after ${lasted}${queueing}` : `no guard could get there: ${this.whyNoGuard()}`;
  },

  // --- What it leaves behind ---

  // Is this room closed after an incident, now or at game minute `t`?
  isClosed(room, t = Clock.totalMinutes) {
    return !!room.closed && t < room.closed.until;
  },

  // Close a room for this many days, today included: "for the day" is 1.
  // Its keeper, makers or owners leave of their own accord
  // (People.desiredLocation), and any on their way there turn back. A hotel
  // room's guests check out at the next step (hotels.js).
  // A storefront's visitors, and anyone eating there, leave now, except
  // those in `staying`.
  closeRoom(room, days, why, staying = []) {
    const until = (Clock.day + days) * MINUTES_PER_DAY;
    if (!this.isClosed(room) || until > room.closed.until) room.closed = { until, why };
    People.onRoomClosed(room);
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
      if (p.state === "playing") return p.arcadeRoom === room;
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

  // The midnight a closed room is next in use from. Makers don't work at
  // weekends, so a studio's is a weekday's.
  backFrom(room) {
    let day = Math.floor(room.closed.until / MINUTES_PER_DAY);
    if (ROOM_TYPES[room.type].role === "maker") while (day % 7 >= 5) day++;
    return day * MINUTES_PER_DAY;
  },

  // "tomorrow", or "on Thursday": when a closed room opens again.
  opensWhen(room) {
    return dayLabel(this.backFrom(room));
  },

  // The room an incident is in was demolished, or one it had spread to.
  onRoomRemoved(room) {
    if (!this.current) return;
    if (this.current.spreadTo === room) this.current.spreadTo = null;
    if (this.current.room !== room) return;
    this.kinds[this.current.kind].roomGone(this.current);
    this.over();
  },

  // The same for a shaft. Called by elevators.js while its car and everyone
  // in it are still there.
  onShaftRemoved(shaft) {
    if (this.stuckShaft() !== shaft) return;
    this.kinds[this.current.kind].shaftGone(this.current);
    this.over();
  },

  // --- For tooltips ---

  // Is the incident happening now in this room (or shaft), or has it reached it?
  isHappeningIn(room) {
    return this.current !== null && this.kinds[this.current.kind].involves(room);
  },

  describeHere(room) {
    return this.kinds[this.current.kind].describe(room);
  },

  // "fire at the Restaurant on 2F", for the guard on the way to it.
  describeScene() {
    const kind = this.kinds[this.current.kind];
    if (kind.inShaft) return kind.sceneName();
    return `${kind.called} at the ${placeName(this.current.room)}`;
  },

  // "closed after a fire, opens again on Thursday"; null if it isn't.
  describeClosed(room) {
    return this.isClosed(room) ? `${CLOSED_FOR[room.closed.why].text}, opens again ${this.opensWhen(room)}` : null;
  },

  // "a guard is on the way, about 8 minutes away", or why none is.
  describeGuard() {
    if (!this.current.guard) return `no guard can get there: ${this.whyNoGuard()}`;
    if (this.stuckShaft() && StuckElevators.isWinding()) return StuckElevators.describeWinding();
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
    if (this.startsAt === null || !this.kindFor(room) || !this.inReach(room)) return null;
    return `guards about ${minutesLabel(Security.minutesTo(room))} away`;
  },

  // ...and a warning if that's too long.
  reachWarning(room) {
    const key = this.startsAt === null ? null : this.kindFor(room);
    if (!key || this.inReach(room)) return null;
    const from = this.kindStartsAt(key);
    const days = Math.floor(from / MINUTES_PER_DAY) - Clock.day;
    const { starts } = this.kinds[key];
    const when = Clock.totalMinutes >= from || from === Infinity ? "" : ` ${starts} ${days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}.`;
    return `${this.kinds[key].describeSlow(Security.minutesTo(room))}${when}`;
  },

  // The kind of incident that could ever happen in this room or shaft, if any.
  // (A shaft has a `kind`, where a room has a `type`.)
  kindFor(room) {
    const inShaft = room.kind !== undefined;
    return Object.keys(this.kinds).find((kind) => !!this.kinds[kind].inShaft === inShaft && this.kinds[kind].couldBeIn(room)) || null;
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

// "tomorrow", or "on Thursday": the day that starts at this game minute.
function dayLabel(midnight) {
  const day = Math.floor(midnight / MINUTES_PER_DAY);
  return day - Clock.day <= 1 ? "tomorrow" : `on ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][day % 7]}`;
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

// The same for longer phrases, which may have an "and" of their own: "fires
// can start in ..., and pipes can burst in ...".
function clausesOf(clauses) {
  return clauses.length < 2 ? clauses.join("") : `${clauses.slice(0, -1).join(", ")}, and ${clauses[clauses.length - 1]}`;
}
