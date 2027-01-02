// Everyone who lives or works in the tower.
//
// Nobody is born inside a room. When a room's new tenants arrive (see
// economy.js), they appear at a lobby as movers and walk in; once there,
// they settle into their daily rhythm. A person's `movingIn` flag is true
// until they've reached their room for the first time. Moving out is the
// reverse: `movingOut` people head for the lobby and are gone once they
// reach it.
//
// Every person carries a `stress` value (see stress.js), shown as their
// colour. Each trip's length and elevator wait feed into it.
//
// Each person belongs to one room and follows a simple daily rhythm:
//   - Makers come to their studio on weekdays and go home in the evening.
//     Around midday they take a lunch break (milestone 10): at a café in
//     the tower if one's open and close enough (cafes.js), or out of the
//     building if not, which makes for a lunchtime rush on the elevators.
//     From milestone 14, with no café, a quick bite at a Snack Bar
//     (snackbars.js) before going back to their studio.
//   - Residents leave their condo on weekday mornings and come back in the
//     evening; on weekends about half of them go out around midday. Some
//     evenings they go to a restaurant in the tower for dinner (milestone
//     11, restaurants.js); otherwise they eat at home. Some weekend
//     lunchtimes they pop down to a Snack Bar (milestone 14).
//     With an Arcade near enough (arcade.js), some of them play there of an
//     evening, and so do hotel guests. Some makers stop in on their way home.
//     A Movie Theatre (movietheatre.js) draws some of each to a showing instead.
//   - Shopkeepers open their shop every day, weekends too, from about 9:30
//     in the morning to about 8:30 at night. A café's keeper keeps café
//     hours instead, about 8am to 4pm, and a restaurant's about 5pm to
//     11pm (rooms.js: `keeperHours`).
//   - Shoppers (milestone 8) are visitors, not tenants. shops.js sends them
//     in from the lobby while a shop is open; each one walks to the shop,
//     browses, buys (or doesn't; see shops.js) and leaves for good. From
//     milestone 13 some come by car: they start and finish at their car,
//     in a car park in the basement (`parking`, `space`; parking.js).
//     From milestone 14 some stop at a Snack Bar on their way out of a
//     shop, becoming its visitor (`afterShop`; snackbars.js). Those who come
//     for a Makers' Market (market.js) are shoppers whose room is a piece of
//     lobby (`atMarket`), and a few go on to a shop upstairs (`fromMarket`).
//     Visitors to an Arcade or a Movie Theatre are shoppers too.
//   - Hotel guests (milestone 9) are visitors too. hotels.js checks a
//     party in at a lobby; they stay in their room for a night or a few,
//     apart from the odd daytime outing (and dinner at a restaurant, if
//     the tower has one, and a snack at lunchtime some days, if there's a
//     Snack Bar), then check out and leave.
//   - Housekeepers (milestone 12) work 9am to 5pm every day. Between jobs
//     they wait in their Housekeeping room; when a hotel room (or
//     one that a burst pipe has soaked) needs cleaning, one of them goes and
//     cleans it (housekeeping.js).
//   - Security guards (milestone 12) work nights, 8pm to 6am, in their
//     Security office, and commute in and out like makers (security.js).
//     Once incidents begin in a 3★ tower (milestone 16), two more work days,
//     so someone is there around the clock, and one of them goes to each
//     incident (incidents.js).
//   - The keeper of a storefront closed after an incident, and the makers of
//     a studio, stay at home until it opens again. A closed condo's owners
//     stay elsewhere, out of the building, and come home when it opens.
//     (Anyone shut in, with no way to a lobby, stays where they are.)
//   - A clinic's doctor and nurses (milestone 16) work in two shifts, like
//     guards. A nurse goes out on house calls, and makers, residents and
//     guests who are hurt or very stressed sometimes visit the clinic
//     (clinic.js).
//   - Housekeepers, guards and medics can ride staff lifts (milestone 14b), and
//     take whichever way is quickest; nobody else can (`staff` in
//     routing.js's plan).
//
// Instead of a timetable of "at 9:00 do X", each person just asks, whenever
// they're standing still: "given the time right now, where should I be — in
// my room, out of the building, (a maker at lunch) at a café or Snack
// Bar, (a resident or guest at dinner) at a restaurant, (a resident or
// guest at lunchtime) at a Snack Bar, at an Arcade, at a film, (a housekeeper) in the hotel room
// they're cleaning, (a guard) at an incident, at the clinic, or (a nurse) with
// a patient?" If the answer differs from where they are, they set off. That one question handles everything:
// a studio placed at 2pm, a maker who got stuck in a queue past quitting
// time, a weekend.
//
// While travelling, a person works through the legs of their route (see
// routing.js) one at a time. States:
//   offsite            — out of the building, not drawn
//   inRoom             — in their studio or condo
//   eating             — a maker having lunch at a café or Snack Bar
//                        (`lunchCafe`), a resident or guest at dinner
//                        (`dinnerRoom`), or at a Snack Bar (`snackRoom`)
//   playing            — at an Arcade (`arcadeRoom`)
//   watching           — at a Movie Theatre (`filmRoom`), or waiting there for the film
//   cleaning           — a housekeeper cleaning a room (`job`)
//   atIncident         — a guard at the scene of an incident
//   atClinic           — a patient at the clinic (`clinic`)
//   onCall             — a nurse with a patient (`patient`)
//   walking            — walking along a floor
//   onStairs           — climbing or descending one flight
//   waitingForElevator — queueing at a shaft (elevators.js takes over)
//   riding             — inside an elevator car
//
// Someone who has queued for an elevator for REPLAN_MINUTES (`queuedSince`)
// looks again for a quicker way, and every REPLAN_MINUTES after that. If the
// elevator gets stuck they look sooner (stuck.js), and nobody inside one that's
// stuck can get out and go another way until it's freed.
//
// `tripWaitMinutes` and `tripStairsMinutes` add up time spent queueing and
// climbing on the current trip, and `tripStartedAt` is when they set off;
// on arrival all three go to stress.js. `rodeExpress` is there (and true)
// once they've ridden an express elevator on this trip, which makes the trip
// feel shorter; it's left out otherwise, so older saves save back the same.
// So is `tripSeatedMinutes`, the part of the wait spent on a bench
// (decorations.js).

const WALK_TILES_PER_MINUTE = 3;
const STAIRS_MINUTES_PER_FLOOR = 2;
const REPLAN_MINUTES = 10; // queueing this long, people look again for a quicker way
const SWITCH_MARGIN = 30; // ...and switch only if it saves this much (in routing.js's tiles: 5 queueing minutes)
const RETRY_MINUTES = 30; // how long to wait before trying again if there's no route
const MOVER_GAP_MINUTES = [3, 8]; // movers arrive a few minutes apart
const UNPACK_MINUTES = [20, 40]; // a new arrival stays put this long
const LUNCH_START_HOURS = [10.5, 15]; // makers' lunch breaks start 10:30am–3pm (a new time each day)...
const LUNCH_MINUTES = [30, 45]; // ...and last this long
const DINNER_START_HOURS = [19, 21]; // residents and guests go for dinner 7–9pm...
const DINNER_MINUTES = [60, 90]; // ...and take this long over it

// Standing still, somewhere in the building.
const STANDING_STATES = ["inRoom", "eating", "playing", "watching", "cleaning", "atIncident", "atClinic", "onCall"];

const People = {
  list: [],
  nextId: 1,

  // A room's tenants arrive: they start out of the building and head in
  // one after another, from the lobby. `slots` is which of its places they
  // take: all of them, but for a Security office (security.js).
  moveIn(room, slots = room.type === "security" ? Security.guardSlots() : [...Array(ROOM_TYPES[room.type].tenants).keys()]) {
    const type = ROOM_TYPES[room.type];
    let showUpAt = Clock.totalMinutes;
    for (const slot of slots) {
      // Everyone gets their own times, so the morning rush is a stream of
      // people rather than a whole building teleporting at 8:00 sharp.
      const person = {
        id: this.nextId++,
        role: type.role,
        room,
        slot,
        state: "offsite",
        movingIn: true,
        movingOut: false,
        stress: 0,
        floor: room.floor,
        x: this.slotX(room, slot),
        route: null,
        legIndex: 0,
        legProgress: 0,
        target: null,
        idleUntil: showUpAt,
        tripStartedAt: 0,
        tripWaitMinutes: 0,
        tripStairsMinutes: 0,
        lastTripWaitMinutes: 0,
        ...this.dailyTimes(room, slot),
      };
      this.list.push(person);
      showUpAt += randomBetween(MOVER_GAP_MINUTES);
    }
  },

  // Each tenant's own times of day, in minutes after midnight.
  dailyTimes(room, slot) {
    const type = ROOM_TYPES[room.type];
    const between = (fromHour, toHour) => randomBetween([fromHour * 60, toHour * 60]);
    if (type.role === "maker") return { arriveAt: between(8, 9.5), leaveAt: between(16.5, 18), ...this.lunchTimes() };
    if (type.role === "shopkeeper") {
      const [arrive, leave] = type.keeperHours;
      return { arriveAt: between(...arrive), leaveAt: between(...leave) };
    }
    if (type.role === "housekeeper" || type.role === "guard" || type.role === "medic") {
      const [arrive, leave] = type.role === "guard" ? Security.shiftHours(slot) : type.role === "medic" ? Clinic.shiftHours(slot) : type.shiftHours;
      const times = { arriveAt: between(...arrive), leaveAt: between(...leave) };
      return type.role === "housekeeper" ? { ...times, job: null, cleaningAt: null, jobDoneAt: 0, workX: 0, lookAt: 0 } : times;
    }
    return {
      leaveAt: between(7.5, 9),
      returnAt: between(17.5, 19),
      weekendOuting: Math.random() < 0.5,
      outingStart: between(11, 13),
      outingEnd: between(15, 18),
      ...this.dinnerTimes(),
    };
  },

  // A maker's lunch break: when it starts and how long it lasts, in
  // minutes. Each maker picks a new one every midnight (newDay), so the
  // tower's lunches spread across the whole window rather than everyone
  // keeping the time they first had.
  lunchBreak() {
    return {
      lunchAt: randomBetween(LUNCH_START_HOURS.map((h) => h * 60)),
      lunchMinutes: randomBetween(LUNCH_MINUTES),
    };
  },

  // A new maker's lunch break, and today's plan for it. `lunchDay` /
  // `lunchCafe` are the plan, made when the break starts (cafes.js): the
  // game day it was made for, and the café (or Snack Bar), or null to go
  // out. `lunchDoneAt` is when they've finished at a Snack Bar (or given
  // up on a queue) and head back to their studio.
  lunchTimes() {
    return {
      ...this.lunchBreak(),
      lunchDay: null,
      lunchCafe: null,
      lunchDoneAt: null,
      seatX: 0,
    };
  },

  // Midnight (economy.js): every maker picks tomorrow's lunch break.
  newDay() {
    for (const person of this.list) {
      if (person.role === "maker") Object.assign(person, this.lunchBreak());
    }
  },

  // When a resident or guest has dinner, and for how long, in minutes.
  // `dinnerDay` / `dinnerRoom` are tonight's plan, made when dinner time
  // comes (restaurants.js): the game day it was made for, and the
  // restaurant, or null to eat at home.
  dinnerTimes() {
    return {
      dinnerAt: randomBetween(DINNER_START_HOURS.map((h) => h * 60)),
      dinnerMinutes: randomBetween(DINNER_MINUTES),
      dinnerDay: null,
      dinnerRoom: null,
      seatX: 0,
    };
  },

  // A shopper turns up at a lobby and heads for this shop. `browseX` is
  // where in the shop they'll stand, and `budget` what they'd spend after
  // an easy trip (shops.js). A driver (`parked`: the car park and space
  // Parking.pickFor chose) turns up at their car instead.
  addShopper(room, budget, parked = null) {
    const width = roomWidth(room);
    this.list.push({
      parking: parked ? parked.carPark : null,
      space: parked ? parked.space : null,
      id: this.nextId++,
      role: "shopper",
      room,
      slot: 0,
      state: "offsite",
      movingIn: false,
      movingOut: false,
      stress: 0,
      floor: room.floor,
      x: room.tileStart,
      browseX: room.tileStart + 0.5 + Math.random() * (width - 1),
      budget,
      bought: null, // what they spent once they've been to the till (0 = nothing)
      route: null,
      legIndex: 0,
      legProgress: 0,
      target: null,
      idleUntil: Clock.totalMinutes,
      tripStartedAt: 0,
      tripWaitMinutes: 0,
      tripStairsMinutes: 0,
      lastTripWaitMinutes: 0,
    });
    if (room.type === "movieTheatre") MovieTheatres.onVisitorSent(this.list[this.list.length - 1]);
  },

  // A hotel guest turns up at a lobby at `showUpAt` and heads for their
  // room. `outings` maps a game day to the [from, to] minutes they're out
  // that day (hotels.js). `peakStress` is the most stressed they get during
  // the stay, which is what their review hangs on.
  addGuest(room, slot, showUpAt, outings) {
    this.list.push({
      id: this.nextId++,
      role: "guest",
      room,
      slot,
      state: "offsite",
      movingIn: false,
      movingOut: false,
      stress: 0,
      peakStress: 0,
      arrived: false,
      outings,
      floor: room.floor,
      x: this.slotX(room, slot),
      route: null,
      legIndex: 0,
      legProgress: 0,
      target: null,
      idleUntil: showUpAt,
      tripStartedAt: 0,
      tripWaitMinutes: 0,
      tripStairsMinutes: 0,
      lastTripWaitMinutes: 0,
      ...this.dinnerTimes(),
    });
  },

  removeForRoom(room) {
    if (room.type === "lobby") Market.onLobbyChanged(); // its visitors move to another piece of lobby
    for (const person of this.list.filter((p) => p.room === room)) Elevators.forget(person);
    this.list = this.list.filter((p) => p.room !== room);
    Incidents.onPeopleGone();
    if (room.type === "cafe") Cafes.onClosed(room);
    if (room.type === "restaurant") Restaurants.onClosed(room);
    if (room.type === "snackbar") SnackBars.onClosed(room);
    if (room.type === "arcade") Arcades.onClosed(room);
    if (room.type === "movieTheatre") MovieTheatres.onClosed(room);
    Housekeeping.onRoomGone(room);
    if (room.type === "lobby") this.onLobbyRemoved();
    if (room.type === "clinic") Clinic.onClosed(room);
    else Clinic.onPeopleGone();
  },

  // A lobby was demolished, or grew or lost tiles. Anyone on their way out
  // of the building (not a driver, who leaves by car) may have been heading
  // for where it was, so they work out the way to a lobby as it is now.
  onLobbyRemoved() {
    Market.onLobbyChanged();
    for (const person of this.list) {
      if (person.route && person.target === "offsite" && !person.parking) this.reroute(person);
    }
  },

  // A room's tenants are leaving for good. Anyone already out of the
  // building is simply gone; everyone else heads for the lobby (after a
  // few minutes to pack) and is gone when they get there. A shop's
  // visitors on their way in turn back now (or, mid-ride or mid-climb, at
  // the next floor; see finishTrip).
  moveOut(room) {
    for (const person of this.list.filter((p) => p.room === room)) this.sendAway(person);
  },

  // A room has closed after an incident (incidents.js): any of its people on
  // their way to it turn back. (New tenants moving in carry on, and leave
  // once they've put their boxes down. Visitors and guests are seen to by
  // incidents.js and hotels.js.)
  onRoomClosed(room) {
    for (const person of this.list) {
      if (person.room !== room || isVisitor(person) || person.movingIn || person.movingOut || !person.route || person.target !== "room") continue;
      const want = this.desiredLocation(person, Clock.totalMinutes);
      if (want === "room") continue;
      person.target = want;
      this.reroute(person);
    }
  },

  // One person leaves the building for good.
  sendAway(person) {
    person.movingOut = true;
    if (person.job) Housekeeping.dropJob(person); // a housekeeper leaving doesn't go and clean first
    if (Incidents.isResponder(person)) Incidents.releaseGuard(); // nor a guard to an incident
    Clinic.onSentAway(person); // nor anyone to the clinic, or a nurse to a patient
    Arcades.onSentAway(person);
    if (person.filmRoom) MovieTheatres.onSentAway(person);
    if (person.state === "offsite") this.remove(person);
    else if (["inRoom", "playing", "watching", "cleaning", "atIncident", "atClinic", "onCall"].includes(person.state)) person.idleUntil = Clock.totalMinutes + randomBetween(MOVER_GAP_MINUTES);
    else if (person.role === "shopper" && person.target === "room" && (person.state === "walking" || person.state === "waitingForElevator")) {
      person.target = "offsite";
      this.reroute(person);
    }
  },

  remove(person) {
    Elevators.forget(person);
    this.list = this.list.filter((p) => p !== person);
    for (const nurse of this.list) if (nurse.patient === person) Clinic.dropCall(nurse);
  },

  // Where each tenant stands inside their room, spread evenly across it.
  slotX(room, slot) {
    const type = ROOM_TYPES[room.type];
    return room.tileStart + ((slot + 1) * roomWidth(room)) / (type.tenants + 1);
  },

  // Where this person stands in their room: a tenant's own slot, or the
  // spot a shopper picked to browse.
  homeX(person) {
    return person.role === "shopper" ? person.browseX : this.slotX(person.room, person.slot);
  },

  // Where someone is when standing still: "room", "cafe", "restaurant",
  // "snack", "arcade", "film", "cleaning", "incident" or "offsite". Makers eat lunch (at a café or Snack
  // Bar); everyone else who eats here, dinner, or a snack at lunchtime
  // (the trip that brought them says which). A housekeeper who has finished the room they're in
  // (`cleaningAt`) and taken another job isn't where they want to be yet,
  // nor is a guard still at the scene of an incident that's over.
  whereIs(person) {
    if (person.state === "inRoom") return "room";
    if (person.state === "eating") return person.role === "maker" ? "cafe" : person.target === "snack" ? "snack" : "restaurant";
    if (person.state === "playing") return person.arcadeRoom ? "arcade" : "played";
    if (person.state === "watching") return person.filmRoom ? "film" : "watched";
    if (person.state === "cleaning") return person.job && person.cleaningAt === person.job ? "cleaning" : "cleaned";
    if (person.state === "atIncident") return Incidents.isResponder(person) ? "incident" : "dealtWith";
    if (person.state === "atClinic" || person.state === "onCall") return "seen"; // (asked only once that's done)
    return "offsite";
  },

  // The spots that count as being at a place (any lobby, for "offsite";
  // a driver's car, for theirs).
  pointsFor(person, place) {
    if (place === "room") return [{ floor: person.room.floor, x: this.homeX(person) }];
    if (place === "cafe") return person.lunchCafe ? [{ floor: person.lunchCafe.floor, x: person.seatX }] : [];
    if (place === "restaurant") return person.dinnerRoom ? [{ floor: person.dinnerRoom.floor, x: person.seatX }] : [];
    if (place === "snack") return person.snackRoom ? [{ floor: person.snackRoom.floor, x: person.seatX }] : [];
    if (place === "arcade") return person.arcadeRoom ? [{ floor: person.arcadeRoom.floor, x: person.arcadeX }] : [];
    if (place === "film") return person.filmRoom ? [{ floor: person.filmRoom.floor, x: MovieTheatres.foyerX(person.filmRoom, person.filmSeat) }] : [];
    if (place === "cleaning") return person.job ? [{ floor: person.job.floor, x: person.workX }] : [];
    if (place === "clinic") return person.clinic ? [{ floor: person.clinic.floor, x: person.clinicX }] : [];
    if (place === "call") return person.patient ? [Clinic.bedside(person.patient)] : [];
    if (place === "incident") return Incidents.isResponder(person) ? Incidents.scenes() : [];
    if (person.parking) return [Parking.carPoint(person)]; // a driver comes and goes by car
    if (person.atMarket) return Market.doorPoints(person); // a walk along the lobby from their stall
    return Routing.lobbyPoints();
  },

  // The one question: where should this person be at game time `t`?
  desiredLocation(person, t) {
    if (person.movingOut) return "offsite";
    if (person.movingIn) return "room";
    // A shopper is in the shop until they've been to the till, then gone.
    if (person.role === "shopper") return person.bought === null ? "room" : "offsite";
    // A visit to the clinic (or, for its nurse, a house call) comes before
    // anything else they'd be doing.
    if (person.clinic) return "clinic";
    if (person.patient) return "call";
    const day = Math.floor(t / MINUTES_PER_DAY);
    const minute = t - day * MINUTES_PER_DAY;
    // Playing at an Arcade, or on the way to one. (Over as soon as
    // arcade.js says so, and never planned over a dinner.)
    if (person.arcadeRoom) return "arcade";
    // The same for a film.
    if (person.filmRoom) return "film";
    // A resident or guest at a restaurant for dinner tonight.
    if (person.dinnerRoom && person.dinnerDay === day && Restaurants.isDinnerTime(person, t)) return "restaurant";
    // A resident or guest at a Snack Bar for lunch today.
    if ((person.role === "resident" || person.role === "guest") && SnackBars.wantsSnack(person, t, day)) return "snack";
    // A guest is in their room, unless they're out for the day's outing.
    // (Checking out is hotels.js's call: it sends them off as movingOut.)
    if (person.role === "guest") {
      const outing = person.outings[day];
      return outing && t >= outing[0] && t < outing[1] ? "offsite" : "room";
    }
    const weekend = day % 7 >= 5;
    // Closed after an incident: its keeper, makers or owners keep away until
    // it opens. Anyone with no way out carries on as usual: trying and failing
    // to leave is stressful.
    if (Incidents.isClosed(person.room, t) && ["maker", "shopkeeper", "resident"].includes(person.role) &&
      (person.state === "offsite" || Routing.isReachable(person.room))) return "offsite";
    if (person.role === "maker") {
      // Done for the day, but the film they're going to hasn't opened its doors.
      if (person.filmSetOff !== undefined && person.state === "inRoom" && MovieTheatres.isWaitingForDoors(person, t)) return "room";
      if (weekend || minute < person.arriveAt || minute >= person.leaveAt) return "offsite";
      if (minute >= person.lunchAt && minute < person.lunchAt + person.lunchMinutes) {
        // After a quick bite at a Snack Bar, or giving up on a queue
        // (cafes.js), back to the studio.
        if (person.lunchDay === day && person.lunchDoneAt != null && t >= person.lunchDoneAt) return "room";
        return person.lunchDay === day && person.lunchCafe ? "cafe" : "offsite";
      }
      return "room";
    }
    if (person.role === "shopkeeper") {
      // Past closing time, they stay until the last shopper has paid.
      if (minute < person.arriveAt) return "offsite";
      return minute < person.leaveAt || Shops.hasBrowsers(person.room) ? "room" : "offsite";
    }
    if (person.role === "housekeeper") {
      // Once started, a room gets finished, even past five o'clock.
      if (person.job && person.state === "cleaning" && person.cleaningAt === person.job) return "cleaning";
      if (minute < person.arriveAt || minute >= person.leaveAt) return "offsite";
      return person.job ? "cleaning" : "room";
    }
    if (person.role === "medic") return Security.onShift(person, minute) ? "room" : "offsite";
    if (person.role === "guard") {
      // Someone sent to an incident goes, even past the end of their shift.
      if (Incidents.isResponder(person)) return "incident";
      return Security.onShift(person, minute) ? "room" : "offsite";
    }
    if (!weekend) {
      return minute >= person.leaveAt && minute < person.returnAt ? "offsite" : "room";
    }
    return person.weekendOuting && minute >= person.outingStart && minute < person.outingEnd ? "offsite" : "room";
  },

  update(minutes) {
    const now = Clock.totalMinutes;
    for (const person of this.list) {
      if (person.state === "offsite" || STANDING_STATES.includes(person.state)) {
        if (now < person.idleUntil) continue;
        // Seen at the clinic, or done with a house call.
        if (person.state === "atClinic") Clinic.finishVisit(person);
        if (person.state === "onCall") Clinic.finishCall(person);
        if (person.state === "playing") Arcades.finish(person);
        if (person.state === "watching") MovieTheatres.finish(person);
        // A maker at work whose lunch break has come round decides where
        // to eat.
        if (person.role === "maker" && (person.state === "inRoom" || person.state === "atClinic") && !person.movingIn && !person.movingOut) Cafes.planLunch(person, now);
        // ...and one whose day is over, whether to see a film or play on the way home.
        if (person.role === "maker" && person.state === "inRoom" && !person.movingIn && !person.movingOut) {
          MovieTheatres.planAfterWork(person, now);
          Arcades.planAfterWork(person, now);
        }
        // A resident or guest at home whose lunchtime or dinner time has
        // come decides whether to eat out today. (A guest still on their
        // way in to check in isn't home yet.)
        const diner = person.role === "resident" || (person.role === "guest" && person.arrived);
        if (diner && person.state === "inRoom" && !person.movingIn && !person.movingOut) {
          SnackBars.planSnack(person, now);
          Restaurants.planDinner(person, now);
          MovieTheatres.planEvening(person, now); // after dinner's been thought of
          Arcades.planEvening(person, now); // after that and a film
        }
        // Done browsing: pay (or not) on the way out, and maybe stop for a
        // snack on the way.
        if (person.role === "shopper" && person.state === "inRoom" && person.bought === null && !person.movingOut) {
          if (person.atMarket) {
            if (Market.checkout(person)) continue; // on to a shop upstairs
          } else Shops.checkout(person);
          if (SnackBars.stopAfterShop(person)) continue;
        }
        // A housekeeper at work finishes the room they're cleaning, and
        // looks for the next one that needs it.
        if (person.role === "housekeeper" && !person.movingIn && !person.movingOut) Housekeeping.planWork(person, now);
        const here = this.whereIs(person);
        const want = this.desiredLocation(person, now);
        // From an Arcade or a film, or a hotel room that's been cleaned (or an incident dealt with,
        // the clinic or a house call), the next trip starts where they're
        // standing: the job they were on is done.
        if (want !== here) {
          if (["playing", "watching", "cleaning", "atIncident", "atClinic", "onCall"].includes(person.state)) this.startTrip(person, want, { floor: person.floor, x: person.x }, true);
          else this.startTrip(person, want);
        }
      } else {
        // A shopper whose trip in has dragged on past the point of buying
        // anything turns back (but not mid-ride or mid-climb).
        const turnBack = person.role === "shopper" && !person.atMarket && person.target === "room" && !person.movingOut &&
          (person.state === "walking" || person.state === "waitingForElevator") && Shops.shouldGiveUp(person);
        if (turnBack) {
          Shops.giveUp(person);
          person.target = "offsite";
          this.reroute(person);
        } else if (Cafes.shouldGiveUp(person, now)) {
          // A maker queueing for lunch with half their break gone eats at
          // their desk instead.
          Cafes.giveUp(person);
          this.reroute(person);
        } else {
          if (person.state === "waitingForElevator") {
            if (person.queuedSince == null) person.queuedSince = now; // queueing in a save from before this
            if (now - person.queuedSince >= REPLAN_MINUTES) this.reconsiderQueue(person);
          }
          this.advanceTrip(person, minutes);
        }
      }
    }
  },

  // Plan a route and set off, from where they are (or `from`, when
  // re-routing mid-trip) to `target`: "room", "cafe", "restaurant",
  // "snack", "arcade", "film", "cleaning", "incident", "clinic", "call" or "offsite". Coming in, you appear at a lobby; going out, you head for
  // one and vanish when you reach it.
  startTrip(person, target, from, freshTrip = false) {
    const starts = from ? [from] : this.pointsFor(person, this.whereIs(person));
    const goals = this.pointsFor(person, target);
    const route = !starts.length || !goals.length ? null
      : person.atMarket ? Market.walk(starts[0], goals[0])
        : Routing.plan(starts, goals, this.planFor(person, target));

    if (!route) {
      // No way through (no lobby, a missing elevator, a gap in the floor...).
      // Anyone already inside the building gives up and leaves; everyone
      // tries again in a little while in case the player fixes it. Being
      // stuck is stressful. Someone moving out finds their own way out, and
      // a shopper who can't get there (or back) gives up and goes home.
      if (person.movingOut || person.role === "shopper") {
        this.remove(person);
        return;
      }
      // No way to the clinic, or to a nurse's patient: that's off, and they
      // go back to what they'd otherwise be doing.
      if (person.clinic || person.patient) {
        if (person.clinic) Clinic.forget(person);
        else Clinic.dropCall(person, false);
        if (from) this.startTrip(person, this.desiredLocation(person, Clock.totalMinutes), from, freshTrip);
        else person.idleUntil = Clock.totalMinutes + RETRY_MINUTES;
        return;
      }
      // The same goes for an Arcade or a film: no game tonight, and nothing to be
      // stressed about.
      if (target === "arcade") {
        Arcades.forget(person);
        if (from) this.startTrip(person, this.desiredLocation(person, Clock.totalMinutes), from, freshTrip);
        return;
      }
      if (target === "film") {
        MovieTheatres.forget(person);
        if (from) this.startTrip(person, this.desiredLocation(person, Clock.totalMinutes), from, freshTrip);
        return;
      }
      if (from) person.state = "offsite";
      // A housekeeper who can't get to a room leaves it to whoever can.
      if (target === "cleaning") Housekeeping.dropJob(person, false);
      else if (target === "incident") Incidents.onGuardCutOff(person); // so does a guard
      else if (!person.movingIn) Stress.onNoRoute(person);
      person.route = null;
      person.idleUntil = Clock.totalMinutes + RETRY_MINUTES;
      return;
    }

    // A re-route (`from`) is the same trip carrying on, so the clock keeps
    // running from when they first set off. A new trip starts from zero,
    // even if the last one was abandoned partway, and so does one from a
    // seat whose café or restaurant has just shut (`freshTrip`).
    if (!from || freshTrip) {
      delete person.rodeExpress;
      delete person.tripSeatedMinutes;
      person.tripStartedAt = Clock.totalMinutes;
      person.tripWaitMinutes = 0;
      person.tripStairsMinutes = 0;
    }
    if (!from && person.state === "offsite" && !person.parking) Decorations.onComeIn(person, route.start); // past a fountain, perhaps
    person.route = route;
    person.target = target;
    person.legIndex = 0;
    person.legProgress = 0;
    person.floor = route.start.floor;
    person.x = route.start.x;
    person.state = "walking";
  },

  // Work through the route's legs, spending up to `minutes` of game time.
  advanceTrip(person, minutes) {
    let remaining = minutes;
    while (remaining > 1e-9) {
      const leg = person.route.legs[person.legIndex];
      if (!leg) {
        this.finishTrip(person);
        return;
      }

      if (leg.type === "walk") {
        person.state = "walking";
        const distance = Math.abs(leg.toX - person.x);
        const reach = WALK_TILES_PER_MINUTE * remaining;
        if (reach >= distance) {
          person.x = leg.toX;
          remaining -= distance / WALK_TILES_PER_MINUTE;
          person.legIndex++;
        } else {
          person.x += Math.sign(leg.toX - person.x) * reach;
          remaining = 0;
        }
      } else if (leg.type === "stairs") {
        const transit = World.transit.find((t) => t.id === leg.transitId);
        person.state = "onStairs";
        const total = STAIRS_MINUTES_PER_FLOOR * Math.abs(leg.toFloor - leg.fromFloor);
        const used = Math.min(remaining, (1 - person.legProgress) * total);
        person.legProgress += used / total;
        person.tripStairsMinutes += used;
        remaining -= used;
        // Move diagonally between the stairs' two stops as you climb.
        const fromX = Routing.stopX(transit, leg.fromFloor);
        const toX = Routing.stopX(transit, leg.toFloor);
        person.floor = leg.fromFloor + (leg.toFloor - leg.fromFloor) * person.legProgress;
        person.x = fromX + (toX - fromX) * person.legProgress;
        if (person.legProgress >= 1 - 1e-9) {
          person.floor = leg.toFloor;
          person.x = toX;
          person.legProgress = 0;
          person.legIndex++;
        }
      } else {
        // Elevator: press the button once, then wait. elevators.js moves us
        // from here, and calls onBoard / onElevatorArrive at the right times.
        if (person.state === "waitingForElevator" || person.state === "riding") {
          if (person.state === "waitingForElevator") {
            person.tripWaitMinutes += remaining;
            if (Decorations.isSeated(person)) person.tripSeatedMinutes = (person.tripSeatedMinutes || 0) + remaining;
          }
          return;
        }
        person.state = "waitingForElevator";
        person.queuedSince = Clock.totalMinutes;
        StuckElevators.onQueued(person, leg.transitId);
        Elevators.call(person, leg);
      }
    }
  },

  finishTrip(person) {
    const states = { room: "inRoom", cafe: "eating", restaurant: "eating", snack: "eating", arcade: "playing", film: "watching", cleaning: "cleaning", incident: "atIncident", clinic: "atClinic", call: "onCall" };
    person.state = states[person.target] || "offsite";
    person.route = null;
    person.lastTripWaitMinutes = person.tripWaitMinutes;
    let felt = 0;
    if (!person.movingIn && !person.movingOut) {
      const tripMinutes = Clock.totalMinutes - person.tripStartedAt;
      felt = Stress.onTripFinished(person, tripMinutes, person.tripStairsMinutes, person.tripWaitMinutes, person.tripSeatedMinutes);
    }
    person.tripWaitMinutes = 0;
    person.tripStairsMinutes = 0;
    delete person.rodeExpress;
    delete person.tripSeatedMinutes;
    if ((person.movingOut || person.role === "shopper") && person.target === "offsite") {
      this.remove(person);
      return;
    }
    if (person.target === "room") {
      person.floor = person.room.floor;
      person.x = this.homeX(person);
      // A shopper whose shop closed while they were on their way finds it
      // shut, and heads straight back out.
      if (person.role === "shopper" && !person.movingOut) {
        Shops.onShopperArrived(person, felt);
        Parking.onDriverArrived(person);
        SnackBars.onVisitorArrived(person);
      }
      if (person.role === "guest") Hotels.onGuestArrived(person);
      if (person.movingIn) {
        person.movingIn = false;
        person.idleUntil = Clock.totalMinutes + randomBetween(UNPACK_MINUTES);
        Economy.onArrived(person.room);
      }
    }
    if (person.target === "cafe") {
      person.floor = person.lunchCafe.floor;
      person.x = person.seatX;
      Cafes.onMakerArrived(person);
    }
    if (person.target === "restaurant") {
      person.floor = person.dinnerRoom.floor;
      person.x = person.seatX;
      Restaurants.onDinerArrived(person);
    }
    if (person.target === "snack") {
      person.floor = person.snackRoom.floor;
      person.x = person.seatX;
      SnackBars.onSnackerArrived(person);
    }
    if (person.target === "arcade" && person.arcadeRoom) {
      person.floor = person.arcadeRoom.floor;
      person.x = person.arcadeX;
      Arcades.onArrived(person);
    }
    if (person.target === "film" && person.filmRoom) {
      person.floor = person.filmRoom.floor;
      person.x = MovieTheatres.foyerX(person.filmRoom, person.filmSeat);
      MovieTheatres.onArrived(person);
    }
    if (person.target === "cleaning") {
      person.floor = person.job.floor;
      person.x = person.workX;
      Housekeeping.onArrived(person);
    }
    if (person.target === "incident") Incidents.onGuardArrived(person);
    if (person.target === "clinic") Clinic.onPatientArrived(person);
    if (person.target === "call") Clinic.onNurseArrived(person);
  },

  onBoard(person) {
    person.state = "riding";
    const { transitId } = person.route.legs[person.legIndex];
    const transit = World.transit.find((t) => t.id === transitId);
    if (transit && transit.kind === "expressElevator") person.rodeExpress = true;
  },

  onElevatorArrive(person, floor) {
    const leg = person.route.legs[person.legIndex];
    const transit = World.transit.find((t) => t.id === leg.transitId);
    person.floor = floor;
    person.x = Routing.stopX(transit, floor);
    person.legIndex++;
    person.state = "walking";
  },

  // Stairs or an elevator were demolished. Anyone whose remaining route used
  // them steps off where they are and works out a new way.
  onTransitRemoved(transit) {
    for (const person of this.list) {
      if (!person.route) continue;
      const usesIt = person.route.legs
        .slice(person.legIndex)
        .some((leg) => leg.transitId === transit.id);
      if (usesIt) this.reroute(person, transit);
    }
  },

  // A shaft was extended. That can take a stop away from an express: its
  // lowest basement stop moves down with the shaft (World.stopsFor). Anyone
  // still counting on the old one works out a new way.
  onTransitChanged(transit) {
    const stops = World.stopFloors(transit);
    for (const person of this.list) {
      if (!person.route) continue;
      const lost = person.route.legs.some((leg, i) => {
        if (i < person.legIndex || leg.transitId !== transit.id) return false;
        const boarded = i === person.legIndex && person.state === "riding"; // where they got on no longer matters
        return !stops.includes(leg.toFloor) || (!boarded && !stops.includes(leg.fromFloor));
      });
      if (lost) this.reroute(person);
    }
  },

  // Floor was demolished. Anyone whose way ahead now crosses a gap (or
  // who's standing on one) works out a new way.
  onFloorsChanged() {
    for (const person of this.list) {
      if (person.route && !this.routeStillWalkable(person)) this.reroute(person);
    }
  },

  // Does every walk left on this person's route, from where they are now,
  // still run along built floor?
  routeStillWalkable(person) {
    let x = person.x;
    for (let i = person.legIndex; i < person.route.legs.length; i++) {
      const leg = person.route.legs[i];
      if (leg.type === "walk") {
        if (!Routing.canWalk(leg.floor, x, leg.toX)) return false;
        x = leg.toX;
      } else {
        const transit = World.transit.find((t) => t.id === leg.transitId);
        if (!transit) return false;
        x = Routing.stopX(transit, leg.toFloor);
        if (Routing.segmentOf(leg.toFloor, x) === undefined) return false;
      }
    }
    return true;
  },

  // Plan a new way to the same place from where this person is now: the
  // nearest whole floor if mid-ride or mid-climb, and the shaft's own door
  // if they were in (or queueing for) an elevator, since the queue can
  // stretch past the built floor. They leave any car or queue they were in:
  // the new route starts from scratch. `removed` is the transit just
  // demolished, if that's why, since it's no longer in World.transit.
  // Someone who has queued for REPLAN_MINUTES looks again: if, from where
  // they stand, another shaft or the stairs now looks clearly quicker
  // (by SWITCH_MARGIN) than waiting on, they go that way (the trip's clock
  // keeps running). If not, they keep their place and look again later.
  reconsiderQueue(person) {
    person.queuedSince = Clock.totalMinutes;
    const leg = person.route.legs[person.legIndex];
    const car = Elevators.cars.get(leg.transitId);
    const spot = car ? car.waiting.findIndex((w) => w.person === person) : -1;
    if (spot < 0) return;
    const goals = this.pointsFor(person, person.target);
    if (goals.length === 0) return;
    const plan = this.planFor(person);
    const here = { floor: leg.fromFloor, x: Routing.stopX(car.transit, leg.fromFloor) };
    const direction = Math.sign(leg.toFloor - leg.fromFloor);
    // Planned from their real place in the queue: they step out, and so
    // does everyone who queued here after them going their way, since
    // those people board after them and aren't in their way. (Left in,
    // staying would be costed as if they'd just joined at the back.)
    const kept = car.waiting;
    car.waiting = kept.filter((w, i) => i < spot || w.floor !== leg.fromFloor || w.direction !== direction);
    const route = Routing.plan([here], goals, plan);
    const first = route && route.legs.find((l) => l.type !== "walk");
    let switchTo = route && !(first && first.transitId === leg.transitId);
    if (switchTo) {
      // Another way looks quicker: is it quicker than waiting on by enough
      // to be worth giving up their place?
      const exit = { floor: leg.toFloor, x: Routing.stopX(car.transit, leg.toFloor) };
      const rest = Routing.plan([exit], goals, plan);
      const stay = rest ? Routing.waitCost(car.transit, leg.fromFloor, direction, plan.pace) +
        Routing.rideCost(car.transit, Math.abs(leg.toFloor - leg.fromFloor)) + rest.cost : Infinity;
      switchTo = route.cost + SWITCH_MARGIN * plan.pace.weight < stay;
    }
    car.waiting = kept;
    if (switchTo) this.reroute(person);
  },

  // How this person plans a trip to `target`: the tower's staff can ride
  // staff lifts, and a guard on the way to an incident or a nurse on a house
  // call goes by the clock, not by how the trip feels (routing.js: PACES).
  planFor(person, target = person.target) {
    return {
      staff: isStaffRole(person.role),
      pace: target === "incident" || target === "call" ? PACES.hurry : PACES.felt,
      avoid: target === "incident" ? Incidents.stuckShaft() : null,
    };
  },

  // Where someone on a trip could set off again from: the floor they're
  // nearest, and the shaft's door if they're riding or queueing for one.
  // An express rider gets off at the nearest floor it stops at: the floors
  // it passes may have no other way on. (Someone standing still is simply
  // where they are.)
  standingPoint(person, removed) {
    let floor = Math.round(person.floor);
    let x = person.x;
    if (person.state === "waitingForElevator" || person.state === "riding") {
      const leg = person.route.legs[person.legIndex];
      const transit = removed && removed.id === leg.transitId ? removed : World.transit.find((t) => t.id === leg.transitId);
      if (transit && person.state === "riding") {
        const stops = World.stopsFor(transit.kind, transit.tileStart, transit.floorBottom, transit.floorTop);
        const off = (stop) => Math.abs(stop - person.floor);
        if (stops.length && !stops.includes(floor)) floor = stops.reduce((a, b) => (off(b) < off(a) ? b : a));
      }
      if (transit) x = Routing.stopX(transit, floor);
    }
    return { floor, x };
  },

  reroute(person, removed) {
    if (StuckElevators.holds(person)) {
      this.endRouteAtCar(person);
      return;
    }
    StuckElevators.onLeftQueue(person);
    const from = this.standingPoint(person, removed);
    Elevators.forget(person);
    this.startTrip(person, person.target, from);
  },

  // Someone shut in a stuck elevator who has to go another way, or somewhere
  // else, can't yet. Their route ends where the car lets them off, so it
  // doesn't go by anything that's been demolished, and they'll work out the
  // rest when they're freed (isOnCourse).
  endRouteAtCar(person) {
    const leg = person.route.legs[person.legIndex];
    const { transit } = Elevators.cars.get(leg.transitId);
    person.route = {
      ...person.route,
      goal: { floor: leg.toFloor, x: Routing.stopX(transit, leg.toFloor) },
      legs: person.route.legs.slice(0, person.legIndex + 1),
    };
  },

  // Does the route of someone in an elevator still take them where they're
  // going, by a stop it still has and ways that are still there?
  isOnCourse(person) {
    const { goal, legs } = person.route;
    const { transit } = Elevators.cars.get(legs[person.legIndex].transitId);
    return World.stopFloors(transit).includes(legs[person.legIndex].toFloor) && this.routeStillWalkable(person) &&
      this.pointsFor(person, person.target).some((p) => p.floor === goal.floor && goal.x >= (p.xMin ?? p.x) && goal.x <= (p.xMax ?? p.x));
  },

  // Everyone who lives or works here: not movers still on their way in,
  // nor those on their way out, nor visitors (shoppers and hotel guests).
  population() {
    return this.list.filter((p) => !p.movingIn && !p.movingOut && !isVisitor(p)).length;
  },
};

World.subscribe((event, payload) => {
  if (event === "roomRemoved") People.removeForRoom(payload);
  if (event === "roomResized" && payload.type === "lobby") People.onLobbyRemoved();
  if (event === "transitRemoved") People.onTransitRemoved(payload);
  if (event === "transitChanged") People.onTransitChanged(payload);
  if (event === "floorsChanged") People.onFloorsChanged();
});

// Shoppers and hotel guests are only visiting, so they don't count
// towards the population.
function isVisitor(person) {
  return person.role === "shopper" || person.role === "guest";
}
