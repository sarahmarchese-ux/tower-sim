// Elevators that run themselves. Each shaft has one car, and the car follows
// the same simple rule most real elevators use ("collective control"):
//
//   1. Keep going in your current direction while anyone needs you further
//      that way — a rider who wants to get off, or someone waiting.
//   2. On the way, stop at a floor if a rider wants off there, or if someone
//      there is waiting to go the same way you're going.
//   3. When nobody needs you further ahead, turn around if someone needs you
//      behind. Otherwise, sit still with the doors shut until called.
//
// That's it — no scheduling tables, no player input. It isn't perfect (a
// single car gets swamped at rush hour, which is exactly the pressure the
// player should feel), but it never forgets anyone.
//
// Times are in game minutes. `floor` is fractional while moving: 3.4 means
// 40% of the way from floor 3 to floor 4.
//
// Staff lifts (milestone 14b) run by exactly the same rules, with a
// smaller car (rooms.js: `capacity`). Only housekeepers, guards and the
// clinic's staff plan trips on them (routing.js). Each one keeps a note of which of them rode
// it today (`usedToday` on the shaft, so it's saved with it), for its
// tooltip.
//
// Express elevators (milestone 15) run by the same rules too, only faster
// (rooms.js: `minutesPerFloor`). The car needs no list of its stops: it
// stops only where someone asks to, and routing.js only plans rides between
// the floors it serves (World.stopFloors).
//
// A car can get stuck (milestone 16; stuck.js). It stays exactly as it is,
// with its riders and its queues, until it's freed, and then carries on.

const ELEVATOR_CAPACITY = TRANSIT_TYPES.elevator.capacity;
const ELEVATOR_MINUTES_PER_FLOOR = TRANSIT_TYPES.elevator.minutesPerFloor;
const ELEVATOR_DOOR_MINUTES = 1;
const WAIT_HISTORY_MINUTES = 60; // how far back a shaft's tooltip looks at waits
const BUSY_WAIT_MINUTES = 10; // an average wait this long gets a warning

const Elevators = {
  cars: new Map(), // transit id -> car
  _staffReachVersion: -1,
  _staffReach: new Map(), // staff lift id -> can any service room's staff get to it?

  // A person at `leg.fromFloor` presses the call button. They stand in a
  // little queue next to the shaft until a car going their way opens up.
  call(person, leg) {
    const car = this.cars.get(leg.transitId);
    const direction = Math.sign(leg.toFloor - leg.fromFloor);
    const queueSpot = car.waiting.filter((w) => w.floor === leg.fromFloor).length;
    car.waiting.push({ person, floor: leg.fromFloor, dest: leg.toFloor, direction, since: Clock.totalMinutes });
    person.x = Routing.stopX(car.transit, leg.fromFloor) - 0.4 * queueSpot;
  },

  // Take someone out of every queue and car (their room was demolished).
  forget(person) {
    for (const car of this.cars.values()) {
      car.waiting = car.waiting.filter((w) => w.person !== person);
      car.riders = car.riders.filter((r) => r.person !== person);
    }
  },

  update(minutes) {
    for (const car of this.cars.values()) {
      if (car.transit === Incidents.stuckShaft()) continue;
      this.step(car, minutes);
      for (const rider of car.riders) rider.person.floor = car.floor;
    }
  },

  // Is there any reason to keep travelling in `direction` from here?
  hasRequestsBeyond(car, direction) {
    if (direction === 0) return false;
    const beyond = (floor) => (floor - car.floor) * direction > 0.001;
    return car.riders.some((r) => beyond(r.dest)) || car.waiting.some((w) => beyond(w.floor));
  },

  // Rule 1 and rule 3 above: which way should the car go next?
  chooseDirection(car) {
    const up = this.hasRequestsBeyond(car, 1);
    const down = this.hasRequestsBeyond(car, -1);
    if (car.direction > 0 && up) return 1;
    if (car.direction < 0 && down) return -1;
    if (up && down) {
      // Idle with calls both ways: go toward the nearest one.
      const floors = [...car.riders.map((r) => r.dest), ...car.waiting.map((w) => w.floor)];
      const nearest = floors.reduce((a, b) => (Math.abs(b - car.floor) < Math.abs(a - car.floor) ? b : a));
      return Math.sign(nearest - car.floor);
    }
    if (up) return 1;
    if (down) return -1;
    return 0;
  },

  // How many this car holds.
  capacity(car) {
    return TRANSIT_TYPES[car.transit.kind].capacity;
  },

  // How long this car takes to pass a floor.
  minutesPerFloor(car) {
    return TRANSIT_TYPES[car.transit.kind].minutesPerFloor;
  },

  // Rule 2: should the car stop at `floor`, which it has just reached? A
  // full car only stops to let people off: opening for people it can't
  // take would just cost everyone aboard a minute.
  shouldStop(car, floor) {
    if (car.riders.some((r) => r.dest === floor)) return true;
    if (car.riders.length >= this.capacity(car)) return false;
    const turningAround = !this.hasRequestsBeyond(car, car.direction);
    return car.waiting.some((w) => w.floor === floor && (w.direction === car.direction || turningAround));
  },

  openDoors(car) {
    car.state = "doors";
    car.doorTimer = ELEVATOR_DOOR_MINUTES;
    this.exchange(car);
  },

  // Doors are open: riders for this floor get off, then people waiting here
  // who are going the car's way get on, as long as there's room.
  exchange(car) {
    const floor = Math.round(car.floor);

    const staying = [];
    for (const rider of car.riders) {
      if (rider.dest === floor) People.onElevatorArrive(rider.person, floor);
      else staying.push(rider);
    }
    car.riders = staying;

    const here = car.waiting.filter((w) => w.floor === floor);
    if (here.length === 0) return;
    // If riders or calls further on need the car to keep going its way,
    // only people going that way get on. Otherwise the car is free, and the
    // people here decide: anyone going its way first, else whoever was
    // first in the queue. (Asking chooseDirection here would look only at
    // calls on *other* floors: with someone here going up and someone
    // below going down, the car would turn down, pass them over, then at
    // the floor below turn up and pass that one over, and bounce between
    // the two forever.)
    let direction = car.direction !== 0 && this.hasRequestsBeyond(car, car.direction) ? car.direction : 0;
    if (direction === 0 && car.riders.length > 0) direction = this.chooseDirection(car);
    if (direction === 0) {
      direction = here.some((w) => w.direction === car.direction) ? car.direction : here[0].direction;
    }

    const room = this.capacity(car) - car.riders.length;
    const boarding = here.filter((w) => w.direction === direction).slice(0, room);
    for (const w of boarding) {
      car.waiting.splice(car.waiting.indexOf(w), 1);
      if (w.since != null) this.noteWait(car, Clock.totalMinutes - w.since);
      car.riders.push({ person: w.person, dest: w.dest });
      if (TRANSIT_TYPES[car.transit.kind].staffOnly) this.noteStaff(car.transit, w.person);
      People.onBoard(w.person);
    }
    if (boarding.length > 0) car.direction = direction;
  },

  // Each boarding's wait, kept for the last WAIT_HISTORY_MINUTES so a
  // shaft's tooltip can say how it's coping. Not saved: a loaded game
  // starts the hour afresh.
  noteWait(car, minutes) {
    const now = Clock.totalMinutes;
    car.recentWaits = (car.recentWaits || []).filter((w) => w.at > now - WAIT_HISTORY_MINUTES);
    car.recentWaits.push({ at: now, minutes });
  },

  // A housekeeper, guard or medic got on this staff lift: count them (once) for
  // today.
  noteStaff(transit, person) {
    if (!transit.usedToday || transit.usedToday.day !== Clock.day) transit.usedToday = { day: Clock.day, housekeeper: [], guard: [] };
    if (person.role === "medic") transit.usedToday.medic ||= []; // (a day noted in a save from before the Clinic has none)
    const seen = transit.usedToday[person.role];
    if (seen && !seen.includes(person.id)) seen.push(person.id);
  },

  // How many housekeepers, guards and medics have ridden this staff lift today.
  staffToday(transit) {
    const used = transit.usedToday && transit.usedToday.day === Clock.day ? transit.usedToday : null;
    return { housekeepers: used ? used.housekeeper.length : 0, guards: used ? used.guard.length : 0, medics: used && used.medic ? used.medic.length : 0 };
  },

  // Can the staff of any Housekeeping room, Security office or Clinic get to this
  // staff lift? Cached until the building changes, since its tooltip asks
  // every frame.
  staffCanReach(transit) {
    if (this._staffReachVersion !== World.version) {
      this._staffReach = new Map();
      this._staffReachVersion = World.version;
    }
    if (!this._staffReach.has(transit.id)) {
      const doors = [];
      for (let floor = transit.floorBottom; floor <= transit.floorTop; floor++) doors.push({ floor, x: Routing.stopX(transit, floor) });
      const reached = World.rooms.some((room) => isStaffRole(ROOM_TYPES[room.type].role) &&
        Routing.plan([{ floor: room.floor, x: room.tileStart + roomWidth(room) / 2 }], doors, { staff: true }) !== null);
      this._staffReach.set(transit.id, reached);
    }
    return this._staffReach.get(transit.id);
  },

  // How a shaft is coping: who's waiting now, and the waits of everyone
  // who got on in the last hour.
  report(car) {
    const now = Clock.totalMinutes;
    const waits = (car.recentWaits || []).filter((w) => w.at > now - WAIT_HISTORY_MINUTES).map((w) => w.minutes);
    const byFloor = new Map();
    for (const w of car.waiting) byFloor.set(w.floor, (byFloor.get(w.floor) || 0) + 1);
    return {
      waitingNow: car.waiting.length,
      busiestFloors: [...byFloor.entries()].sort((a, b) => b[1] - a[1]),
      boarded: waits.length,
      averageWait: waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null,
      longestWait: waits.length ? Math.max(...waits) : null,
    };
  },

  // Move the car forward by `minutes` of game time. The loop lets one call
  // cover several things (finish closing the doors, then start moving, then
  // reach the next floor) without losing any time in between.
  step(car, minutes) {
    let remaining = minutes;
    for (let guard = 0; remaining > 1e-9 && guard < 50; guard++) {
      if (car.state === "doors") {
        const used = Math.min(remaining, car.doorTimer);
        car.doorTimer -= used;
        remaining -= used;
        if (car.doorTimer > 1e-9) continue;
        this.exchange(car); // let anyone who arrived while the doors were open on
        car.direction = this.chooseDirection(car);
        car.state = car.direction === 0 ? "idle" : "moving";
      } else if (car.state === "idle") {
        // Someone waiting right here gets the doors before the car heads
        // off to anyone else.
        if (car.waiting.some((w) => w.floor === Math.round(car.floor))) {
          car.direction = 0;
          this.openDoors(car);
          continue;
        }
        car.direction = this.chooseDirection(car);
        if (car.direction !== 0) {
          car.state = "moving";
        } else {
          return; // nothing to do
        }
      } else {
        // Moving: head for the next whole floor in our direction.
        //
        // Adding up small fractions of a floor leaves tiny rounding errors —
        // the car can end up at 1.9999999998 rather than exactly 2. So
        // "within a hair of a whole floor" counts as *on* that floor;
        // otherwise the car would think it had already passed floor 2 and
        // sail by without stopping.
        const nearest = Math.round(car.floor);
        const onFloor = Math.abs(car.floor - nearest) < 1e-6;
        const next = onFloor
          ? nearest + car.direction
          : car.direction > 0 ? Math.ceil(car.floor) : Math.floor(car.floor);

        // Never head out of the shaft. (Shouldn't happen — nobody can ask for
        // a floor the shaft doesn't reach — but a car that leaves its shaft
        // strands everyone inside, so it's worth a guard.)
        if (next > car.transit.floorTop || next < car.transit.floorBottom) {
          car.floor = nearest;
          car.direction = this.chooseDirection(car);
          if (car.direction === 0) car.state = "idle";
          continue;
        }

        const minutesPerFloor = this.minutesPerFloor(car);
        const timeToNext = Math.abs(next - car.floor) * minutesPerFloor;
        if (remaining < timeToNext - 1e-9) {
          car.floor += (car.direction * remaining) / minutesPerFloor;
          return;
        }
        car.floor = next;
        remaining = Math.max(0, remaining - timeToNext);
        if (this.shouldStop(car, next)) {
          this.openDoors(car);
        } else if (!this.hasRequestsBeyond(car, car.direction)) {
          car.direction = this.chooseDirection(car);
          if (car.direction === 0) car.state = "idle";
        }
      }
    }
  },
};

World.subscribe((event, transit) => {
  if (event === "transitAdded" && isLift(transit.kind)) {
    Elevators.cars.set(transit.id, {
      transit,
      floor: transit.floorBottom,
      direction: 0,
      state: "idle",
      doorTimer: 0,
      riders: [], // { person, dest }
      waiting: [], // { person, floor, dest, direction, since (when they pressed the button) }
      recentWaits: [], // { at, minutes }: see noteWait
    });
  }
  if (event === "transitRemoved") {
    Incidents.onShaftRemoved(transit); // (if its car was stuck)
    Elevators.cars.delete(transit.id);
  }
});
