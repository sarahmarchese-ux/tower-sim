// Housekeeping (milestone 12): someone has to clean the hotel rooms.
//
// When guests check out (or leave early), their room needs cleaning
// (`room.needsCleaning`), and it can't be booked again until it's been
// done, as in SimTower (hotels.js). A Housekeeping room's two housekeepers
// work 9am to 5pm every day (rooms.js: `shiftHours`). Between jobs they
// wait in their Housekeeping room. When a room needs cleaning, the nearest
// free housekeeper (by the route planner's cost from where they are) walks
// or rides over, cleans it for CLEANING_MINUTES, and moves straight on to
// the next one; when there's none left, they go back to their room. A room
// that a free housekeeper is closer to is left to them (`closerOne`), so each
// Housekeeping keeps to the rooms around it while it can, and its staff only
// cross the tower when those nearer are all busy. So
// travel time counts: Housekeeping a few floors from the hotel rooms gets
// through more rooms a day than Housekeeping twenty floors away, and a
// hotel with no Housekeeping at all stops taking bookings once each room's
// guests have checked out.
//
// They also clean up after a burst pipe (milestone 16; pipes.js): the room it
// was in, and those it dripped on, whatever they are (`soak`). A condo, studio
// or storefront can be used while it waits; only a hotel room can't. A tower
// may have no housekeepers, or none who can get there or find the time, and
// mustn't be stuck with a wet room, so cleaners come from outside at midnight
// OUTSIDE_CLEANERS_DAYS later (`cleanersAt` on the room). That's when the rooms
// below open again, so those lose nothing by it, but a hotel room can't be
// booked in the meantime.
//
// A housekeeper's current job is `person.job` (the room to clean). Once
// they're there, `cleaningAt` is that room and `jobDoneAt` is when they'll
// have finished it. A room a housekeeper is already on is left to them,
// and one they can't get to (or are leaving before they've cleaned) is
// given up for someone else. Each Housekeeping room
// counts the rooms its staff cleaned today (`cleanedToday` on `cleanedDay`)
// for its tooltip.

const CLEANING_MINUTES = 45;
const OUTSIDE_CLEANERS_DAYS = 2; // counting the day of the burst, as rooms closed for 2 days are
const LOOK_AGAIN_MINUTES = 5; // nothing to clean (or nothing reachable): look again this soon

const Housekeeping = {
  // Called by people.js for a housekeeper standing still (in their
  // Housekeeping room, or in a hotel room they're cleaning): finish the
  // job if it's done, and pick the next one if they're on shift.
  planWork(person, now) {
    if (person.state === "cleaning" && person.job && person.cleaningAt === person.job && now >= person.jobDoneAt) this.finish(person);
    const minute = now % MINUTES_PER_DAY;
    const onShift = minute >= person.arriveAt && minute < person.leaveAt;
    // A job they never got to (no way there, say) is left for tomorrow's shift.
    if (!onShift && person.job && person.state !== "cleaning") person.job = null;
    if (!onShift || person.job || person.state === "offsite" || now < (person.lookAt || 0)) return;
    const job = this.pick(person);
    if (!job) {
      person.lookAt = now + LOOK_AGAIN_MINUTES;
      return;
    }
    person.job = job;
    // Somewhere in the room, so a pair cleaning neighbours don't overlap.
    const width = roomWidth(job);
    person.workX = job.tileStart + 0.5 + Math.random() * (width - 1);
  },

  // The room needing cleaning that's cheapest to get to from where
  // this housekeeper stands, that nobody else is already on, and that no
  // free colleague is closer to; null if there isn't one.
  pick(person) {
    const waiting = this.waitingRooms().filter((room) => !this.cleanerFor(room));
    if (!waiting.length) return null;
    const here = { floor: person.floor, x: person.x };
    let best = null;
    let bestCost = Infinity;
    for (const room of waiting) {
      const cost = this.costTo(room, person, here);
      if (cost < bestCost && !this.closerOne(room, person, cost)) {
        best = room;
        bestCost = cost;
      }
    }
    return best;
  },

  // What it costs the route planner for a housekeeper to get to a room from
  // where they stand (Infinity: there's no way).
  costTo(room, person, from = { floor: person.floor, x: person.x }) {
    const route = Routing.plan([from], [{ floor: room.floor, x: room.tileStart + roomWidth(room) / 2 }], People.planFor(person));
    return route ? route.cost : Infinity;
  },

  // Is a housekeeper with nothing to do closer to this room than that? They'll
  // look for work within LOOK_AGAIN_MINUTES, and if they take another room,
  // this one is anybody's again, so it can't be left for good.
  closerOne(room, person, cost) {
    return People.list.some((p) => p !== person && this.isFree(p) && this.costTo(room, p) < cost);
  },

  // On shift, in the building, standing still and without a job?
  isFree(person) {
    if (person.role !== "housekeeper" || person.job || person.movingIn || person.movingOut || person.state !== "inRoom") return false;
    const minute = Clock.totalMinutes % MINUTES_PER_DAY;
    return minute >= person.arriveAt && minute < person.leaveAt;
  },

  // Called by people.js when a housekeeper reaches the room to clean.
  onArrived(person) {
    person.cleaningAt = person.job;
    person.jobDoneAt = Clock.totalMinutes + CLEANING_MINUTES;
    person.idleUntil = person.jobDoneAt;
  },

  // The room's done: it can be booked again.
  finish(person) {
    const room = person.job;
    person.job = null;
    person.cleaningAt = null;
    this.markClean(room);
    const office = person.room;
    if (office.cleanedDay !== Clock.day) {
      office.cleanedDay = Clock.day;
      office.cleanedToday = 0;
    }
    office.cleanedToday++;
    Economy.popupOverRoom(room, "Cleaned", "#d6f5ef");
  },

  markClean(room) {
    if (isHotel(room)) room.needsCleaning = false;
    else delete room.needsCleaning; // other rooms only have it after a burst pipe
    delete room.cleanersAt;
  },

  // Water everywhere. Nobody cleans until it has stopped (waitingRooms), so
  // whoever is there now, or on their way, leaves it for later.
  soak(room) {
    room.needsCleaning = true;
    room.cleanersAt = (Clock.day + OUTSIDE_CLEANERS_DAYS) * MINUTES_PER_DAY;
    this.onRoomGone(room);
  },

  // Midnight (incidents.js): cleaners from outside see to any room still wet
  // when its time is up.
  outsideCleaners() {
    for (const room of World.rooms) {
      if (room.cleanersAt === undefined || Clock.totalMinutes < room.cleanersAt) continue;
      this.onRoomGone(room);
      this.markClean(room);
      Economy.popupOverRoom(room, "Cleaned from outside", "#d6f5ef");
    }
  },

  // A room was knocked down (or can't be cleaned now): whoever was cleaning
  // it, or on their way, drops the job.
  onRoomGone(room) {
    for (const person of People.list) {
      if (person.role === "housekeeper" && person.job === room) this.dropJob(person);
    }
  },

  // A housekeeper gives up their job, unfinished: the room's knocked down,
  // they're leaving, or (`redirect` false: people.js has it in hand) they
  // can't get there. Someone else can take it; this one looks again in a
  // little while, from wherever they end up.
  dropJob(person, redirect = true) {
    person.job = null;
    person.cleaningAt = null;
    person.lookAt = Clock.totalMinutes + LOOK_AGAIN_MINUTES;
    if (!redirect) return;
    const want = People.desiredLocation(person, Clock.totalMinutes);
    if (person.state === "cleaning") {
      People.startTrip(person, want, { floor: person.floor, x: person.x }, true);
    } else if (person.route && person.target === "cleaning") {
      person.target = want;
      People.reroute(person);
    }
  },

  // The housekeeper (still working here) on this room, if any.
  cleanerFor(room) {
    return People.list.find((p) => p.role === "housekeeper" && p.job === room && !p.movingOut) || null;
  },

  // Every room waiting to be cleaned, once any water has stopped.
  waitingRooms() {
    return World.rooms.filter((room) => room.needsCleaning && !BurstPipes.isLeaking(room));
  },

  // Is there a Housekeeping room with staff hired?
  staffed() {
    return World.rooms.some((room) => room.type === "housekeeping" && room.status === "occupied");
  },

  // For a room's tooltip: "needs cleaning", and who's on it.
  describeRoom(room) {
    const cleaner = this.cleanerFor(room);
    if (!cleaner && room.cleanersAt !== undefined) {
      return `needs cleaning after a burst pipe${this.staffed() ? "" : `: cleaners from outside come ${dayLabel(room.cleanersAt)}`}`;
    }
    if (!cleaner) return "needs cleaning";
    return cleaner.cleaningAt === room ? "being cleaned" : "needs cleaning: housekeeper on the way";
  },

  // Rooms this Housekeeping room's staff have cleaned today.
  cleanedToday(office) {
    return office.cleanedDay === Clock.day ? office.cleanedToday : 0;
  },
};
