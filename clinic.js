// The Clinic (milestone 16): a small urgent care clinic, for people hurt in
// an incident and, a few a day, for people at the end of their tether.
//
// It unlocks at 3★ and has a staff of three (rooms.js). The doctor and one
// nurse work 8am–8pm, when it's open. The other nurse is on call in the
// clinic from 8pm to 8am, when nobody can walk in. A medic's `slot` says who
// they are: 0 is the doctor, 1 the day nurse and 2 the night nurse.
//
//   - Visits. Makers, condo residents and hotel guests can come in while
//     it's open, if it's a short trip, elevator queues and all: one that adds
//     no stress (stress.js), so feels like 30 minutes at most, or 15 for a
//     guest. Anyone hurt comes as soon as they can. People in the red
//     come now and then, VISITS_PER_DAY at most and each of them once a week
//     at most, and it isn't always the most stressed who do.
//   - House calls. The nurse on duty goes to people up to `reach` floors
//     above or below the clinic and `reachTiles` tiles either side of it
//     (rooms.js). Hurt people who can't make the trip come first, day or
//     night. On a day with nobody hurt, one call goes to the most stressed
//     person in reach who's in the red. The doctor always stays, so the
//     clinic stays open. The nurse takes whichever way is quickest: stairs,
//     a staff lift or, at the back of its queue, a public elevator.
//   - What it does. Someone hurt recovers RECOVER_DAYS after they're seen
//     (without a clinic it's stress.js's HURT_DAYS). Someone in the red
//     feels RELIEF_STRESS better. That's a day or so of rest, not a cure: the
//     elevators that stressed them are still there tomorrow.
//
// Someone hurt who can't make the trip stays where they are for up to
// WAIT_MINUTES if the nurse can come. That goes for visitors from outside
// too, who never go to the clinic: they're seen to on the spot and then go
// home, or just go home if no nurse can come. So do a kitchen's keeper and
// the tower's own staff, except that they don't leave the building for it.
//
// On a person: `clinic` is the one they're visiting (going there, or there),
// `patient` who a nurse is out to see, `waitsUntil` how long someone is
// staying put for the nurse, `clinicAt` when they were last seen for stress
// and `clinicAsked` the last day it was too far for them. They're only there
// when there's something to say, so a save from before loads and saves back
// as it was. The clinic's own notes for the day are in `today` on the room.
//
// Routes are only planned every LOOK_MINUTES, and then only a few: for the
// people who are hurt, and for a handful of those in the red.

const CLINIC_HOURS = [8, 20];
const LAST_VISIT_HOUR = 19; // nobody in the red sets off after this, so they're seen before it shuts
const DOCTOR = 0; // the doctor's slot; the others are nurses
const LOOK_MINUTES = 5; // how often the clinic looks for who needs it
const VISITS_PER_DAY = 10; // by people in the red; nobody hurt is turned away
const VISIT_GAP_MINUTES = [45, 85]; // between them, so they don't all come at 8am
const VISIT_TRIES = 3; // how many people's routes to plan, at most, in one look
const DAYS_BETWEEN_VISITS = 7; // for the same person in the red
const SEEN_MINUTES = [15, 30]; // a visit or a house call, waiting included
const RECOVER_DAYS = 1;
const RELIEF_STRESS = 15;
const CALL_HOURS = [9, 18]; // when the day's house call to someone stressed is made
const WAIT_MINUTES = 90; // how long someone stays put for the nurse
const CAN_VISIT = ["maker", "resident", "guest"];

const Clinic = {
  _anyVersion: -1,
  _any: false,
  _walkInVersion: -1,
  _walkIn: new Map(), // clinic id -> can people walk in from a lobby?
  _share: new Map(), // clinic id -> how much of the floors in reach it covers

  // Does the tower have a clinic at all? Kept until the building changes.
  anyBuilt() {
    if (this._anyVersion !== World.version) {
      this._any = World.rooms.some((room) => room.type === "clinic");
      this._anyVersion = World.version;
    }
    return this._any;
  },

  clinics() {
    return World.rooms.filter((room) => room.type === "clinic" && room.status === "occupied");
  },

  // --- Who's on duty ---

  staffOf(clinic) {
    return People.list.filter((p) => p.room === clinic && p.role === "medic" && !p.movingIn && !p.movingOut);
  },

  shiftHours(slot) {
    const { shifts } = ROOM_TYPES.clinic;
    return slot <= 1 ? shifts.day : shifts.night;
  },

  // Open to anyone who can walk in: in its hours, with the doctor or the
  // day nurse there.
  isOpen(clinic) {
    return clinic.status === "occupied" && Clock.hour >= CLINIC_HOURS[0] && Clock.hour < CLINIC_HOURS[1] &&
      this.staffOf(clinic).some((p) => p.state === "inRoom");
  },

  // The nurse at work in this clinic who could be sent out, if there is one.
  // One at a time: nobody else goes while a nurse is on a call.
  nurseFor(clinic) {
    const staff = this.staffOf(clinic);
    if (staff.some((p) => p.patient)) return null;
    return staff.find((p) => p.slot !== DOCTOR && p.state === "inRoom" && Security.onShift(p, Clock.minuteOfDay)) || null;
  },

  // Could this clinic's nurse get round to someone here in a while, even if
  // they're out on a call now, or on their way back from one?
  hasNurseAtWork(clinic) {
    return this.staffOf(clinic).some((p) => p.slot !== DOCTOR && p.state !== "offsite" && Security.onShift(p, Clock.minuteOfDay));
  },

  // --- Who needs it ---

  // Hurt, and a visit would have them better sooner. (Once they've been
  // seen they have RECOVER_DAYS to go, or less.)
  needsSeeing(person) {
    return Stress.isHurt(person) && person.hurtUntil - Clock.totalMinutes > RECOVER_DAYS * MINUTES_PER_DAY;
  },

  // Is this spot ({ floor, x }) in reach of the clinic's house calls?
  covers(clinic, { floor, x }) {
    const { reach, reachTiles } = ROOM_TYPES.clinic;
    return Math.abs(clinic.floor - floor) <= reach &&
      x >= clinic.tileStart - reachTiles && x <= clinic.tileStart + roomWidth(clinic) + reachTiles;
  },

  // In their room (or wherever they were hurt) with nowhere to be.
  isStill(person) {
    return !person.movingIn && !person.movingOut && (person.state === "inRoom" || person.state === "eating");
  },

  // Hurt, and where the clinic could send for them or a nurse find them: in
  // their room, or waiting where they were hurt. (Not out at a meal days
  // later: that can wait until they're home.)
  isReady(person) {
    return this.needsSeeing(person) && this.isStill(person) && (person.state === "inRoom" || this.isWaiting(person)) &&
      !person.clinic && !this.nurseOn(person);
  },

  // In the red, at home or at work, and not seen for it this week.
  isStressedOut(person) {
    return person.role !== "shopper" && person.role !== "medic" && person.state === "inRoom" && !person.movingIn && !person.movingOut &&
      !person.clinic && person.stress >= STRESS_RED && !Stress.isHurt(person) && Clock.totalMinutes >= person.idleUntil &&
      (person.clinicAt === undefined || Clock.totalMinutes - person.clinicAt >= DAYS_BETWEEN_VISITS * MINUTES_PER_DAY);
  },

  isWaiting(person) {
    return person.waitsUntil !== undefined && Clock.totalMinutes < person.waitsUntil;
  },

  waitForNurse(person) {
    person.waitsUntil = Clock.totalMinutes + WAIT_MINUTES;
    person.idleUntil = Math.max(person.idleUntil, person.waitsUntil);
  },

  // They've been seen, or nobody's coming after all: they get on with their
  // day. Someone hurt over a meal has no more to eat there: the place shut.
  stopWaiting(person) {
    if (person.waitsUntil === undefined) return;
    delete person.waitsUntil;
    person.idleUntil = WorkshopAccidents.busyUntil(person);
    if (person.state !== "eating" || person.movingOut) return;
    if (person.role === "maker") Cafes.eatOut(person);
    else if (person.target === "snack") SnackBars.goHome(person);
    else Restaurants.goHome(person);
  },

  // --- Looking for patients ---

  // Called every step (main.js); it only looks when the clock passes a
  // multiple of LOOK_MINUTES, so a reloaded game looks at the same moments.
  update(minutes) {
    if (!this.anyBuilt()) return;
    const now = Clock.totalMinutes;
    for (const person of People.list) {
      if (person.patient && !this.isStillThere(person.patient)) this.dropCall(person);
    }
    if (Math.floor(now / LOOK_MINUTES) === Math.floor((now - minutes) / LOOK_MINUTES)) return;
    for (const person of People.list) {
      if (person.waitsUntil !== undefined && !this.isWaiting(person)) this.stopWaiting(person);
    }
    for (const person of People.list.filter((p) => this.isReady(p))) {
      const clinic = this.withinTrip(person);
      if (clinic) this.sendTo(person, clinic);
    }
    for (const clinic of this.clinics()) {
      this.welcome(clinic, now);
      const nurse = this.nurseFor(clinic);
      if (nurse && !this.callOnHurt(nurse)) this.callOnStressed(nurse, now);
    }
  },

  // The open clinic that's the shortest trip for someone who can travel to
  // one, if any is short enough.
  withinTrip(person, clinics = this.clinics().filter((clinic) => this.isOpen(clinic))) {
    if (!CAN_VISIT.includes(person.role)) return null;
    const longest = this.longestTrip(person);
    const near = clinics.filter((clinic) => Math.abs(this.middle(clinic).x - person.x) <= longest); // the rest are too far to be worth planning
    return near[Routing.cheapestOf({ floor: person.floor, x: person.x }, near.map((clinic) => this.middle(clinic)), longest)] || null;
  },

  // What the longest trip that won't stress them costs the route planner.
  longestTrip(person) {
    return (person.role === "guest" ? GUEST_COMFORTABLE_TRIP_MINUTES : COMFORTABLE_TRIP_MINUTES) * TILES_PER_MINUTE;
  },

  middle(clinic) {
    return { floor: clinic.floor, x: clinic.tileStart + roomWidth(clinic) / 2 };
  },

  // They set off at their next step (People.desiredLocation).
  sendTo(person, clinic) {
    delete person.waitsUntil;
    person.clinic = clinic;
    person.clinicX = clinic.tileStart + 0.5 + Math.random() * (roomWidth(clinic) - 1);
    person.idleUntil = Clock.totalMinutes;
  },

  // Today's notes: how many it has seen, when the next visit by someone
  // in the red is due, and when the house call to one is (null once it's
  // been made).
  todayFor(clinic) {
    if (!clinic.today || clinic.today.day !== Clock.day) {
      clinic.today = {
        day: Clock.day, seen: 0, calls: 0, visits: 0,
        nextVisitAt: Clock.totalMinutes + randomBetween([0, VISIT_GAP_MINUTES[1]]),
        callAt: Clock.day * MINUTES_PER_DAY + randomBetween(CALL_HOURS.map((h) => h * 60)),
      };
    }
    return clinic.today;
  },

  // Someone in the red comes in, if one's due and it's a short trip for
  // one of them: anyone as likely as the next.
  welcome(clinic, now) {
    if (!this.isOpen(clinic) || Clock.hour >= LAST_VISIT_HOUR) return;
    const today = this.todayFor(clinic);
    if (today.visits >= VISITS_PER_DAY || now < today.nextVisitAt) return;
    const could = People.list.filter((p) => CAN_VISIT.includes(p.role) && p.clinicAsked !== Clock.day && this.isStressedOut(p) && !this.nurseOn(p));
    for (let tries = 0; tries < VISIT_TRIES && could.length; tries++) {
      const [person] = could.splice(Math.floor(Math.random() * could.length), 1);
      const nearest = this.withinTrip(person);
      if (nearest === clinic) {
        this.sendTo(person, clinic);
        today.visits++;
        today.nextVisitAt = now + randomBetween(VISIT_GAP_MINUTES);
        return;
      }
      if (!nearest) person.clinicAsked = Clock.day; // too far for them today
    }
  },

  // --- House calls ---

  // The nurse out to see this person, if any.
  nurseOn(person) {
    return People.list.find((p) => p.patient === person) || null;
  },

  // Where a nurse would set off from, and to, and the quickest way.
  routeToOne(nurse, people) {
    return Routing.plan([{ floor: nurse.floor, x: nurse.x }], people.map((p) => ({ floor: p.floor, x: p.x })), People.planFor(nurse, "call"));
  },

  // The hurt person in reach this nurse can get to soonest. True if there's
  // one to go to.
  callOnHurt(nurse) {
    const hurt = People.list.filter((p) => this.isReady(p) && this.covers(nurse.room, p));
    const route = hurt.length ? this.routeToOne(nurse, hurt) : null;
    if (!route) return false;
    this.goTo(nurse, hurt.find((p) => p.floor === route.goal.floor && p.x === route.goal.x));
    return true;
  },

  // The day's one call to someone who isn't hurt: the most stressed person
  // in reach, or the next if there's no way to them.
  callOnStressed(nurse, now) {
    const clinic = nurse.room;
    if (Clock.hour < CLINIC_HOURS[0] || Clock.hour >= CLINIC_HOURS[1]) return;
    const today = this.todayFor(clinic);
    if (today.callAt === null || now < today.callAt) return;
    const reds = People.list.filter((p) => this.isStressedOut(p) && this.covers(clinic, p) && !this.nurseOn(p)).sort((a, b) => b.stress - a.stress);
    const person = reds.slice(0, VISIT_TRIES).find((p) => this.routeToOne(nurse, [p]));
    if (person) this.goTo(nurse, person);
  },

  // The nurse sets off at their next step, and the patient waits in.
  goTo(nurse, person) {
    nurse.patient = person;
    nurse.idleUntil = Clock.totalMinutes;
    this.waitForNurse(person);
  },

  // Is a nurse's patient still where they were?
  isStillThere(person) {
    return this.isStill(person) && !person.clinic && People.list.includes(person);
  },

  // Beside the patient, on whichever side has more of the room.
  bedside(person) {
    const room = World.roomAt(person.floor, Math.floor(person.x));
    const right = !room || person.x < room.tileStart + roomWidth(room) / 2;
    return { floor: person.floor, x: person.x + (right ? 0.8 : -0.8) };
  },

  // Called by people.js when a nurse gets there. (Update has already called
  // off any whose patient has gone.)
  onNurseArrived(nurse) {
    if (!nurse.patient) return;
    nurse.idleUntil = Clock.totalMinutes + randomBetween(SEEN_MINUTES);
    nurse.patient.waitsUntil = nurse.idleUntil;
    nurse.patient.idleUntil = Math.max(nurse.idleUntil, WorkshopAccidents.busyUntil(nurse.patient));
  },

  // Called by people.js for a nurse who's done with a patient: on to the
  // next person who's hurt, straight from there, if there is one.
  finishCall(nurse) {
    const person = nurse.patient;
    if (!person) return;
    const today = this.todayFor(nurse.room);
    delete nurse.patient;
    this.stopWaiting(person);
    today.calls++;
    if (!Stress.isHurt(person)) today.callAt = null; // that was today's
    this.see(person, nurse.room);
    if (person.role === "shopper") People.sendAway(person); // seen to, and off home
    this.callOnHurt(nurse);
  },

  // A call is off: the patient has gone, or the nurse can't get there or is
  // leaving. `redirect` false: people.js has the nurse in hand.
  dropCall(nurse, redirect = true) {
    const person = nurse.patient;
    delete nurse.patient;
    // Someone hurt waits on, in case another nurse can come.
    if (!this.needsSeeing(person)) this.stopWaiting(person);
    if (!redirect) return;
    if (nurse.state === "onCall") nurse.idleUntil = Clock.totalMinutes;
    else if (nurse.route && nurse.target === "call") this.turnBack(nurse);
  },

  turnBack(person) {
    person.target = People.desiredLocation(person, Clock.totalMinutes);
    People.reroute(person);
  },

  // --- Visits ---

  onPatientArrived(person) {
    if (person.movingOut || !person.clinic) return;
    if (!this.isOpen(person.clinic)) {
      Economy.popupOverRoom(person.clinic, "Clinic closed", "#d0d0d0");
      this.forget(person);
      return;
    }
    person.idleUntil = Clock.totalMinutes + randomBetween(SEEN_MINUTES);
  },

  // Called by people.js when a visit's over.
  finishVisit(person) {
    const clinic = person.clinic;
    if (!clinic) return;
    this.forget(person);
    this.see(person, clinic);
  },

  // What being seen does, at the clinic or on a house call.
  see(person, clinic) {
    this.todayFor(clinic).seen++;
    if (Stress.isHurt(person)) {
      person.hurtUntil = Math.min(person.hurtUntil, Clock.totalMinutes + RECOVER_DAYS * MINUTES_PER_DAY);
      Economy.popupOverRoom(person.room, "Seen by the clinic", "#bff3e6");
      return;
    }
    person.clinicAt = Clock.totalMinutes;
    Stress.add(person, -RELIEF_STRESS);
    Economy.popupOverRoom(person.room, "Feeling better", "#bff3e6");
  },

  // This person's visit is over, or off.
  forget(person) {
    delete person.clinic;
    delete person.clinicX;
  },

  // --- When someone's hurt ---

  // Called by incidents.js for anyone who has just been hurt. Is the clinic
  // looking after them? Off they go if it's a short trip; or else they stay
  // put for the nurse, if one is at work and has a way there. Medics see to
  // each other.
  lookAfter(person) {
    if (!this.anyBuilt() || person.movingOut) return false;
    if (person.role === "medic") {
      this.see(person, person.room);
      return true;
    }
    const clinic = this.isStill(person) && this.withinTrip(person);
    if (clinic) {
      this.sendTo(person, clinic);
      return true;
    }
    if (!this.isStill(person) || !this.nurseCouldCome(person)) return false;
    this.waitForNurse(person);
    return true;
  },

  nurseCouldCome(person) {
    return this.clinics().some((clinic) => this.covers(clinic, person) && this.hasNurseAtWork(clinic) &&
      Routing.plan([this.middle(clinic)], [{ floor: person.floor, x: person.x }], { staff: true }) !== null);
  },

  // --- Things that go away ---

  // Someone's leaving for good (People.sendAway), so their visit, or their
  // call, is off.
  onSentAway(person) {
    delete person.waitsUntil;
    if (person.patient) this.dropCall(person);
    if (!person.clinic) return;
    this.forget(person);
    if (person.route && person.target === "clinic") this.turnBack(person);
  },

  // A clinic has been demolished, or its staff have left: its patients, and
  // anyone on the way, go back to what they were doing without being seen.
  onClosed(clinic) {
    for (const person of People.list) {
      if (person.clinic !== clinic) continue;
      this.forget(person);
      if (person.state === "atClinic") person.idleUntil = Clock.totalMinutes;
      else if (person.route && person.target === "clinic") this.turnBack(person);
    }
    this.onPeopleGone();
  },

  // People have been taken out of the tower (their room was demolished,
  // say): no nurse goes on looking for them, and nobody waits for a nurse
  // who won't come.
  onPeopleGone() {
    if (!this.anyBuilt() && !People.list.some((p) => p.waitsUntil !== undefined)) return;
    for (const person of People.list) if (person.patient && !People.list.includes(person.patient)) this.dropCall(person);
    for (const person of People.list) if (this.isWaiting(person) && !this.nurseOn(person) && !this.nurseCouldCome(person)) this.stopWaiting(person);
  },

  // --- For tooltips and messages ---

  // For the message after an incident that hurt someone.
  afterwards(hurt) {
    const them = hurt === 1 ? "them if it can reach them" : "everyone it can reach";
    if (this.clinics().length) return ` The Clinic will see ${them}, to get them better in a day.`;
    return this.anyBuilt() ? " The Clinic has no staff yet to look after them." : " They'll be better in 3 days. With a Clinic, it's a day once they've been seen.";
  },

  // "the doctor and a nurse", "a nurse, on call", or null if nobody's in.
  onDuty(clinic) {
    const here = this.staffOf(clinic).filter((p) => p.patient || ((p.state === "inRoom" || p.state === "onCall") && Security.onShift(p, Clock.minuteOfDay)));
    const nurses = here.filter((p) => p.slot !== DOCTOR).length;
    const who = [];
    if (here.length > nurses) who.push("the doctor");
    if (nurses) who.push(nurses === 1 ? "a nurse" : `${nurses} nurses`);
    return who.length ? who.join(" and ") : null;
  },

  // What the sign on its wall says.
  sign(clinic) {
    return this.isOpen(clinic) ? "Open" : this.onDuty(clinic) ? "Nurse on call" : "Closed";
  },

  describe(clinic) {
    const duty = this.onDuty(clinic);
    const seen = clinic.today && clinic.today.day === Clock.day ? clinic.today : { seen: 0, calls: 0 };
    const nurse = this.staffOf(clinic).find((p) => p.patient);
    const calls = seen.calls ? `, ${seen.calls} on ${seen.calls === 1 ? "a house call" : "house calls"}` : "";
    const parts = [
      this.isOpen(clinic) ? "open until 8pm" : "closed until 8am",
      duty ? `on duty: ${duty}` : "nobody on duty",
      `saw ${seen.seen} ${seen.seen === 1 ? "person" : "people"} today${calls}`,
    ];
    if (nurse) parts.push(`a nurse is ${nurse.state === "onCall" ? "with" : "on the way to"} someone at the ${this.whereabouts(nurse.patient)}`);
    parts.push(`house calls reach ${this.reachLabel(clinic)}`);
    parts.push(`${World.formatMoney(ROOM_TYPES.clinic.wagesPerDay)} a day`);
    return parts;
  },

  // "Condo on 5F": the room someone is in, or their own if they're between
  // rooms.
  whereabouts(person) {
    const room = World.roomAt(Math.round(person.floor), Math.floor(person.x)) || person.room;
    return placeName(room);
  },

  // "2F–12F, 60 tiles either side (about 45% of those floors)".
  reachLabel(clinic) {
    const { reach, reachTiles } = ROOM_TYPES.clinic;
    const built = [...World.floors].filter(([floor, tiles]) => tiles.size && Math.abs(floor - clinic.floor) <= reach);
    const floors = built.map(([floor]) => floor);
    const range = `${floorLabel(Math.min(...floors))}–${floorLabel(Math.max(...floors))}`;
    const share = this.shareReached(clinic, built);
    return `${range}, ${reachTiles} tiles either side (${share === 100 ? "all" : `about ${share}%`} of those floors)`;
  },

  // Counted once for each change to the building: a tooltip asks every frame.
  shareReached(clinic, built) {
    this.refreshNotes();
    if (!this._share.has(clinic.id)) {
      let all = 0;
      let reached = 0;
      for (const [floor, tiles] of built) {
        all += tiles.size;
        for (const tile of tiles) if (this.covers(clinic, { floor, x: tile + 0.5 })) reached++;
      }
      this._share.set(clinic.id, Math.round((100 * reached) / all));
    }
    return this._share.get(clinic.id);
  },

  // Nobody can walk in if the only way there is a staff lift.
  warning(clinic) {
    this.refreshNotes();
    if (!this._walkIn.has(clinic.id)) this._walkIn.set(clinic.id, Routing.plan(Routing.lobbyPoints(), [this.middle(clinic)]) !== null);
    if (this._walkIn.get(clinic.id) || !Routing.isReachable(clinic)) return null; // (with no way at all, the red "!" says so)
    return "Only its staff can get here, by staff lift, so nobody can come in to be seen. Connect it with floor, stairs or an elevator.";
  },

  refreshNotes() {
    if (this._walkInVersion === World.version) return;
    this._walkInVersion = World.version;
    this._walkIn = new Map();
    this._share = new Map();
  },
};
