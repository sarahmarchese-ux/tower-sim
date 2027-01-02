// Saving and loading, so you can close the tab and pick up where you left off.
//
// The whole game is a handful of plain objects, so a save is just those
// objects turned into JSON text and kept in the browser's localStorage (a
// small key/value store that survives closing the tab). The one wrinkle is
// that some objects point at each other: a person points at their room, an
// elevator car points at the people riding it. JSON can't hold pointers, so
// each pointer is saved as an id and turned back into a pointer on load.
//
// There is one save slot. It's written automatically at the start of every
// game day and whenever you press Save, and read once when the page opens.
// The Save file panel (ui.js) copies it out as text or a file, to keep or
// to send, and loads one back in, replacing the tower being played. (So a
// tower can still be loaded, and copied out again, where storage is
// blocked; see importText.)
// A save carries a version number; a save from a different version of the
// game is ignored rather than risking a half-restored tower. A save is also
// checked from end to end before it's used (every room and shaft a known
// kind, everyone riding or queueing in exactly one car, and so on), since
// a pasted one may have been edited or damaged, and one bad value would
// otherwise stop the game on every reload.
//
// Milestone 14b's additions live on the rooms and shafts themselves, so they
// save with them: a car park's or planter strip's `width` and `paid`, a
// room's `rentLevel` (and a condo's `soldFor`/`soldAtLevel`, a hotel
// booking's `nextLevel` and stay's `stayLevel`, and `hardToLet` and
// `hoursWait`), and a staff lift's `usedToday`. A save from before has none
// of them, and loads (and saves back) as it was. Each is checked on load,
// like everything else. Resident parking adds a car park's `forResidents`
// the same way, and `parking.residentsFrom`, when condo owners start to
// expect a space. A save without that (from below 3★, or from before
// resident parking) starts the week's grace once it's played on at 3★.
//
// A Rooftop Garden (amenities.js) has `upkeepDue` from its 8pm lift until
// midnight takes the money. The lift itself needs nothing saved: it happens
// as the clock passes 8pm, and the clock is saved.
//
// A Makers' Market (market.js) is `market`: the booking, the one under way,
// the day's takings and how the last one went. It's left out while there's
// none of those. Its visitors are shoppers in a piece of lobby (`atMarket`,
// with `doorX`, the way they come in or go out).
//
// Someone with an evening at an Arcade (arcade.js) has `arcadeDay` and, as it
// goes along, `arcadeAt`, `arcadeRoom` (saved as an id), `arcadeX`,
// `arcadeDoneAt` and `lateDinner`. The arcade itself has its `till`,
// `takenYesterday` and the day's count of who `played`. All are left out until
// there's something to say.
//
// Someone with a film to see (movietheatre.js) has `filmDay` and, as the evening
// goes along, `filmSetOff`, `filmStart`, `filmRoom` (saved as an id) and `filmSeat`. Its
// visitors from outside have `filmStart`, `filmSeat` and their `ticket`. The theatre
// itself has its `till`, `takenYesterday` and the day's count of who `came`. Seats
// taken are counted from the people, so they needn't be saved.
//
// The quilt game (quilt.js) has `quilts`: the best quilt, the one in progress and
// whether the player takes their time. It belongs to the tower, not to an
// arcade, so demolishing the arcade keeps it. It's left out while there's
// nothing to keep. Damaged quilts are dropped and the tower still loads: a
// little game isn't worth losing a tower over.
//
// The dungeon adventure (dungeon.js) has `dungeon` in just the same way: its
// dice, the best treasure, how many Great Tangles are beaten, and the go in
// progress. It's left out until somebody has played.
//
// Incidents (milestone 16) work the same way. `incidents` holds when they
// begin, today's roll of the dice and the one happening now, if any, with
// its rooms (or, for a stuck elevator, its shaft) and guard as ids; it's left out until the notice that starts the
// two weeks. Its `kindsFrom` is left out of a save from before burst pipes
// until the tower has had its notice about them, and one from before workshop
// accidents or stuck elevators doesn't name those in it. A closed room's `closed`, a
// wet room's `cleanersAt` (and `needsCleaning`, which used to be only for
// hotel rooms) and a hurt person's `hurtUntil` are
// there only while they last. So are a visit to the clinic (`clinic`) and a
// nurse's `patient`, saved as ids, and what clinic.js notes on a person; the
// clinic's `today` lives on the room.
//
// Hotel rooms used to come in one size, 8 tiles wide (type "hotel"). They
// now come as Singles and Twins, so a save from before that has its old
// hotel rooms knocked down on load, their guests sent home and their full
// cost refunded; `refundNote` says so in the welcome-back message.

// The one-size hotel room from before Singles and Twins, and what it cost.
const OLD_HOTEL = { type: "hotel", cost: 14000 };

const SAVE_KEY = "tower-sim-save";
const SAVE_VERSION = 1;
// A stored save that couldn't be loaded is copied here before the new game
// that replaces it saves over it, so it can still be copied out (Save file).
const UNLOADABLE_KEY = "tower-sim-save-unloadable";
// Which tab last changed the save, so a tab can tell another tab's save
// from its own (a page saves as it closes, which reaches the page reloading
// in its place). A tab's id lives in sessionStorage, which a reload keeps
// and every other tab has its own of (a duplicated tab copies it, so it
// can't tell itself from its copy).
const SAVED_BY_KEY = "tower-sim-saved-by";
const TAB_ID_KEY = "tower-sim-tab";

// What a saved person or elevator car can be doing (see people.js and
// elevators.js), and the most game time a save can hold (about 190
// years), so a damaged clock can't make the game tally a million midnights.
const PERSON_STATES = ["offsite", "inRoom", "eating", "playing", "watching", "cleaning", "atIncident", "atClinic", "onCall", "walking", "onStairs", "waitingForElevator", "riding"];
const TRAVELLING_STATES = ["walking", "onStairs", "waitingForElevator", "riding"];
const CAR_STATES = ["idle", "moving", "doors"];
const MAX_SAVED_MINUTES = 1e8;

const SaveGame = {
  lastSavedDay: null,
  discarded: false, // set by "New game" so closing the tab doesn't re-save
  otherTab: false, // set (main.js) when another tab changed the save: this tab's tower is out of date
  refundNote: null, // set by load() when it refunded old hotel rooms

  // localStorage can be missing or full (private browsing, blocked cookies),
  // so every use goes through these two, which fail quietly.
  _read(key = SAVE_KEY) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  },
  _write(text, key = SAVE_KEY) {
    try {
      if (key === SAVE_KEY) localStorage.setItem(SAVED_BY_KEY, this.tabId());
      localStorage.setItem(key, text);
      return true;
    } catch (e) {
      return false;
    }
  },

  tabId() {
    try {
      let id = sessionStorage.getItem(TAB_ID_KEY);
      if (!id) {
        id = Math.random().toString(36).slice(2);
        sessionStorage.setItem(TAB_ID_KEY, id);
      }
      return id;
    } catch (e) {
      return "";
    }
  },

  // Was the save last changed by another tab?
  changedElsewhere() {
    return this._read(SAVED_BY_KEY) !== this.tabId();
  },

  // The stored save couldn't be loaded (from a newer version of the game,
  // say, or damaged): keep a copy aside before this new game saves over it.
  // Returns true if there was one to keep.
  keepUnloadable() {
    const text = this._read();
    return text !== null && this._write(text, UNLOADABLE_KEY);
  },

  unloadableText() {
    return this._read(UNLOADABLE_KEY);
  },

  hasSave() {
    return this._read() !== null;
  },

  clear() {
    try {
      localStorage.setItem(SAVED_BY_KEY, this.tabId());
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      // nothing to do
    }
  },

  // The whole game as one plain object.
  snapshot() {
    const cars = [];
    for (const car of Elevators.cars.values()) {
      cars.push({
        transitId: car.transit.id,
        floor: car.floor,
        direction: car.direction,
        state: car.state,
        doorTimer: car.doorTimer,
        riders: car.riders.map((r) => ({ personId: r.person.id, dest: r.dest })),
        waiting: car.waiting.map((w) => ({ personId: w.person.id, floor: w.floor, dest: w.dest, direction: w.direction, since: w.since })),
      });
    }

    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      clock: { totalMinutes: Clock.totalMinutes },
      camera: { x: Camera.x, y: Camera.y },
      world: {
        money: World.money,
        nextId: World.nextId,
        floors: [...World.floors].map(([floor, tiles]) => [floor, [...tiles]]),
        rooms: World.rooms,
        transit: World.transit,
      },
      people: {
        nextId: People.nextId,
        list: People.list.map((p) => ({
          ...p,
          room: undefined,
          roomId: p.room.id,
          lunchCafe: undefined,
          lunchCafeId: p.lunchCafe ? p.lunchCafe.id : null,
          dinnerRoom: undefined,
          dinnerRoomId: p.dinnerRoom ? p.dinnerRoom.id : null,
          // Left out when there's none, so a save from before Snack Bars
          // saves back exactly as it was.
          snackRoom: undefined,
          snackRoomId: p.snackRoom ? p.snackRoom.id : undefined,
          arcadeRoom: undefined,
          arcadeRoomId: p.arcadeRoom ? p.arcadeRoom.id : undefined,
          filmRoom: undefined,
          filmRoomId: p.filmRoom ? p.filmRoom.id : undefined,
          job: undefined,
          jobId: p.job ? p.job.id : null,
          cleaningAt: undefined, // the job, while they're at it (see load)
          parking: undefined,
          parkingId: p.parking ? p.parking.id : null,
          clinic: undefined,
          clinicId: p.clinic ? p.clinic.id : undefined,
          patient: undefined,
          patientId: p.patient ? p.patient.id : undefined,
        })),
      },
      elevators: cars,
      economy: {
        lastTallyDay: Economy.lastTallyDay,
        lastPayday: Economy.lastPayday,
        lastSales: Economy.lastSales,
        lastHotel: Economy.lastHotel,
        debtSince: Economy.debtSince,
      },
      ratings: { stars: Ratings.stars },
      // Left out until the week's grace has started, so an older save saves
      // back exactly as it was.
      parking: Parking.residentsFrom === null ? undefined : { residentsFrom: Parking.residentsFrom },
      incidents: Incidents.startsAt === null ? undefined : this.incidentsSnapshot(),
      market: this.marketSnapshot(),
      quilts: Quilts.snapshot(),
      dungeon: Dungeon.snapshot(),
    };
  },

  marketSnapshot() {
    const { booking, running, till, last } = Market;
    return booking || running || till || last ? { booking, running, till, last } : undefined;
  },

  incidentsSnapshot() {
    const { startsAt, rolledDay, due, current } = Incidents;
    const kindsFrom = Incidents.kindsFrom ?? undefined;
    if (!current) return { startsAt, kindsFrom, rolledDay, due, current };
    const { room, shaft, spreadTo, guard, ...rest } = current;
    return {
      startsAt, kindsFrom, rolledDay, due,
      current: { ...rest, roomId: room ? room.id : null, shaftId: shaft ? shaft.id : undefined, spreadToId: spreadTo ? spreadTo.id : null, guardId: guard ? guard.id : null },
    };
  },

  save() {
    // A finished game, or one the player just threw away, has nothing to
    // come back to; and a tab whose save another tab has replaced mustn't
    // put its older tower back over it.
    if (Economy.bankrupt || this.discarded || this.otherTab) return false;
    try {
      return this._write(JSON.stringify(this.snapshot()));
    } catch (e) {
      console.error("Couldn't save the game:", e);
      return false;
    }
  },

  // Once per game day, at the first moment of the day. A save that fails
  // (storage blocked or full) isn't retried until the next day: trying
  // again every frame would turn the whole game into JSON 60 times a second.
  autosave() {
    if (this.lastSavedDay === null || Clock.day === this.lastSavedDay) return;
    this.lastSavedDay = Clock.day;
    this.save();
  },

  // The game as text, for the Save file panel to copy or download.
  exportText() {
    return JSON.stringify(this.snapshot());
  },

  // A save pasted or opened in the Save file panel. It's checked first;
  // if it's good, it becomes the stored save and the page reloads into it,
  // just as if you'd closed the tab and come back. Where the browser won't
  // let the game store a save (private browsing, or an embedded page with
  // storage blocked), there'd be nothing to reload into, so it's swapped
  // in on this page instead. Returns { ok, reason } like World's actions,
  // with `inPlace` when it was swapped in here (the caller tidies up the
  // page); on a reason, nothing was changed.
  importText(text) {
    const trimmed = text.trim();
    const swapIn = this.parse(trimmed, true);
    if (!swapIn) {
      return { ok: false, reason: "That isn't a save this version of the game can load. Nothing was changed." };
    }
    if (!this._write(trimmed)) {
      swapIn();
      return { ok: true, inPlace: true };
    }
    this.discarded = true; // so leaving this page doesn't save the old tower over it
    location.reload();
    return { ok: true };
  },

  // Read a save (the one in storage, unless given another's text) and
  // rebuild the game from it. Returns true if a save was loaded.
  load(text = this._read()) {
    const swapIn = this.parse(text);
    if (!swapIn) return false;
    swapIn();
    return true;
  },

  // Check a save and build the game it holds, without touching the game
  // being played. Everything is built into local variables first, and the
  // function returned swaps them in, so a damaged save can't leave the game
  // half-restored, and an imported one can be checked before anything is
  // overwritten. Returns null if the save can't be used. `quiet`: a pasted
  // save that isn't one is the player's mistake, not the game's, so it
  // isn't logged as an error.
  parse(text, quiet = false) {
    if (typeof text !== "string") return null;

    let data;
    try {
      data = JSON.parse(text);
      if (!data || data.version !== SAVE_VERSION) return null;

      // A number that isn't one (missing, or damaged) would spread NaN
      // through the clock or the money, so it rejects the whole save.
      const number = (value) => {
        if (!Number.isFinite(value)) throw new Error("a saved number is missing");
        return value;
      };
      const personById = (id) => {
        const found = peopleById.get(id);
        if (!found) throw new Error("an elevator rider is missing");
        return found;
      };
      const check = (ok, problem) => {
        if (!ok) throw new Error(problem);
      };
      const isInt = Number.isInteger;
      const known = (table, key) => typeof key === "string" && Object.hasOwn(table, key);
      const ids = new Set(); // rooms and shafts share World.nextId
      const uniqueId = (id, ofWhat) => {
        check(isInt(id) && id > 0 && !ids.has(id), `${ofWhat} has a missing or repeated id`);
        ids.add(id);
      };

      // Old one-size hotel rooms are knocked down and refunded (see top).
      const oldHotelIds = new Set(data.world.rooms.filter((r) => r.type === OLD_HOTEL.type).map((r) => r.id));
      const oldGuestIds = new Set(data.people.list.filter((p) => oldHotelIds.has(p.roomId)).map((p) => p.id));
      const rooms = data.world.rooms.filter((r) => !oldHotelIds.has(r.id));
      data.people.list = data.people.list.filter((p) => !oldGuestIds.has(p.id));
      for (const saved of data.elevators) {
        saved.riders = saved.riders.filter((r) => !oldGuestIds.has(r.personId));
        saved.waiting = saved.waiting.filter((w) => !oldGuestIds.has(w.personId));
      }
      const refund = oldHotelIds.size * OLD_HOTEL.cost;

      for (const room of rooms) {
        uniqueId(room.id, "a room");
        check(known(ROOM_TYPES, room.type), "a room is of an unknown kind");
        check(isInt(room.floor) && isInt(room.tileStart), "a room's place is damaged");
        const type = ROOM_TYPES[room.type];
        // Only a room that can be any size keeps a width and a price, a car
        // park in whole bays.
        check(room.width === undefined || (type.sized && isInt(room.width) && room.width >= 1 &&
          (!type.bayWidth || room.width % type.bayWidth === 0)), "a room's width is damaged");
        check(room.paid === undefined || (type.sized && Number.isFinite(room.paid) && room.paid >= 0), "what a room cost is damaged");
        const level = (key) => key === undefined || known(RENT_LEVELS, key);
        check(level(room.rentLevel) && level(room.soldAtLevel) && level(room.stayLevel) && level(room.nextLevel), "a room's rent level is unknown");
        check(room.soldFor === undefined || (Number.isFinite(room.soldFor) && room.soldFor >= 0), "what a condo sold for is damaged");
        check(room.forResidents === undefined || (room.forResidents === true && room.type === "parking"), "who a car park is for is damaged");
        const today = room.today;
        check(today === undefined || (type === ROOM_TYPES.clinic && today && isInt(today.day) && [today.seen, today.calls, today.visits, today.nextVisitAt].every(Number.isFinite) &&
          (today.callAt === null || Number.isFinite(today.callAt))), "a clinic's notes for the day are damaged");
        const { played, came } = room;
        const headcount = (c) => c && isInt(c.day) && [c.maker, c.resident, c.guest, c.visitor].every((n) => isInt(n) && n >= 0);
        check(played === undefined || (type === ROOM_TYPES.arcade && headcount(played)), "who has played at an arcade is damaged");
        check(came === undefined || (room.type === "movieTheatre" && headcount(came)), "who has come to a movie theatre is damaged");
        check(room.type !== "movieTheatre" || [room.till ?? 0, room.takenYesterday ?? 0].every((n) => Number.isFinite(n) && n >= 0), "a movie theatre's takings are damaged");
        check(type !== ROOM_TYPES.arcade || [room.till ?? 0, room.takenYesterday ?? 0].every((n) => Number.isFinite(n) && n >= 0), "an arcade's takings are damaged");
        check(room.upkeepDue === undefined || (room.upkeepDue === true && !!type.openSky), "a roof garden's upkeep note is damaged");
        check(room.closed === undefined || (room.closed && Number.isFinite(room.closed.until) && known(CLOSED_FOR, room.closed.why)), "when a room opens again is damaged");
        check(room.cleanersAt === undefined || (Number.isFinite(room.cleanersAt) && room.needsCleaning === true && type.tenants > 0), "when cleaners come to a wet room is damaged");
      }
      for (const transit of data.world.transit) {
        uniqueId(transit.id, "a shaft or stairway");
        check(known(TRANSIT_TYPES, transit.kind), "a shaft or stairway is of an unknown kind");
        check(isInt(transit.tileStart) && isInt(transit.floorBottom) && isInt(transit.floorTop) &&
          transit.floorBottom <= transit.floorTop, "a shaft's or stairway's place is damaged");
        const used = transit.usedToday;
        check(used === undefined || (used && isInt(used.day) && Array.isArray(used.housekeeper) && Array.isArray(used.guard) && (used.medic === undefined || Array.isArray(used.medic))),
          "a staff lift's note of who used it is damaged");
      }
      const roomsById = new Map(rooms.map((room) => [room.id, room]));
      const transitById = new Map(data.world.transit.map((t) => [t.id, t]));
      const personIds = new Set();
      const patients = new Map(); // nurse -> their patient's id
      const people = data.people.list.map((saved) => {
        const { roomId, lunchCafeId, dinnerRoomId, snackRoomId, arcadeRoomId, filmRoomId, jobId, parkingId, clinicId, patientId, ...person } = saved;
        person.room = roomsById.get(roomId);
        if (!person.room) throw new Error("a person's room is missing");
        check(isInt(person.id) && person.id > 0 && !personIds.has(person.id), "a person has a missing or repeated id");
        personIds.add(person.id);
        check(PERSON_STATES.includes(person.state), "a person is doing something unknown");
        check([person.floor, person.x, person.stress].every(Number.isFinite), "a person's numbers are damaged");
        check(person.tripSeatedMinutes === undefined || (Number.isFinite(person.tripSeatedMinutes) && person.tripSeatedMinutes >= 0), "how long someone sat is damaged");
        check(person.hurtUntil === undefined || Number.isFinite(person.hurtUntil), "when a person recovers is damaged");
        check(person.role === "guard" || (person.state !== "atIncident" && person.target !== "incident"), "someone who isn't a guard is at an incident");
        // A visit to the clinic, or a nurse's patient (who may come later in
        // the list: see below).
        check([person.waitsUntil, person.clinicAt, person.clinicAsked].every((n) => n === undefined || Number.isFinite(n)), "someone's note about the clinic is damaged");
        if (clinicId !== undefined) {
          person.clinic = roomsById.get(clinicId);
          check(person.clinic && person.clinic.type === "clinic" && Number.isFinite(person.clinicX), "the clinic someone is visiting is missing");
        }
        check(person.role === "medic" || (patientId === undefined && person.state !== "onCall" && person.target !== "call"), "someone who isn't a nurse is on a house call");
        if (patientId !== undefined) patients.set(person, patientId);
        // An arcade they're playing at or on their way to.
        check([person.arcadeDay, person.arcadeAt, person.arcadeDoneAt].every((n) => n === undefined || Number.isFinite(n)), "someone's plan for an arcade is damaged");
        check(person.lateDinner === undefined || (person.lateDinner && isInt(person.lateDinner.day) && Number.isFinite(person.lateDinner.at)), "someone's late dinner is damaged");
        if (arcadeRoomId !== undefined) {
          person.arcadeRoom = roomsById.get(arcadeRoomId);
          check(person.arcadeRoom && person.arcadeRoom.type === "arcade" && Number.isFinite(person.arcadeX) && ["maker", "resident", "guest"].includes(person.role), "the arcade someone is playing at is missing");
        }
        check(arcadeRoomId !== undefined || !(person.target === "arcade" && person.route), "someone is on their way to an arcade that's missing");
        // A film they're at, on their way to or planning to see, or for a
        // visitor, one they've come to see.
        check([person.filmDay, person.filmSetOff, person.ticket].every((n) => n === undefined || Number.isFinite(n)), "someone's plan for a film is damaged");
        check(person.filmStart === undefined || (MovieTheatres.isShowing(person.filmStart) && person.filmStart < data.clock.totalMinutes + MINUTES_PER_DAY), "the showing someone is going to is damaged");
        check(person.filmSetOff === undefined || person.filmStart !== undefined, "someone is off to a film at no time");
        const visitsFilm = person.role === "shopper" && person.room.type === "movieTheatre";
        if (filmRoomId !== undefined) {
          person.filmRoom = roomsById.get(filmRoomId);
          check(person.filmRoom && person.filmRoom.type === "movieTheatre" && ["maker", "resident", "guest"].includes(person.role), "the theatre someone is at is missing");
        }
        check(filmRoomId !== undefined || !(person.target === "film" && person.route), "someone is on their way to a film that's missing");
        check(!(visitsFilm || person.filmRoom) || (person.filmStart !== undefined && isInt(person.filmSeat) && person.filmSeat >= 0 && person.filmSeat < FILM_SEATS), "someone's seat for a film is damaged");
        // Someone on their way somewhere needs a route, along shafts and
        // stairs that exist. (Any they've already been on may have been
        // demolished since.)
        const legs = person.route && person.route.legs;
        if (person.route != null || TRAVELLING_STATES.includes(person.state)) {
          check(Array.isArray(legs) && isInt(person.legIndex) && person.legIndex >= 0 &&
            person.legIndex <= legs.length, "a person's route is damaged");
          check(legs.slice(person.legIndex).every((leg) => leg && (leg.type === "walk" || transitById.has(leg.transitId))), "a person's route uses a missing shaft or stairway");
        }
        // A driver's car park (saves from before parking have none).
        if (person.role === "shopper") {
          person.parking = (parkingId != null && roomsById.get(parkingId)) || null;
          if (!person.parking) person.space = null;
          else check(person.parking.type === "parking" && isInt(person.space) && person.space >= 0 && person.space < parkingSpaces(person.parking), "a driver's parking space is damaged");
        }
        // Only a market's visitor can be shopping in a lobby, and nowhere else.
        check(person.atMarket === undefined || (person.atMarket === true && person.role === "shopper" && Number.isFinite(person.doorX) && Number.isFinite(person.browseX)), "a market visitor is damaged");
        check(person.role !== "shopper" || (person.room.type === "lobby") === !!person.atMarket, "a shopper is somewhere that isn't a shop");
        // A maker's lunch café, if they're eating at or heading for one.
        // Makers from before lunch breaks get their times now.
        if (person.role === "maker") {
          if (person.lunchAt == null) Object.assign(person, People.lunchTimes());
          person.lunchCafe = (lunchCafeId != null && roomsById.get(lunchCafeId)) || null;
          if (person.state === "eating" && !person.lunchCafe) person.state = "offsite";
        }
        // A resident's or guest's restaurant, if they're dining at or
        // heading for one. Those from before restaurants get dinner times now.
        if (person.role === "resident" || person.role === "guest") {
          if (person.dinnerAt == null) Object.assign(person, People.dinnerTimes());
          person.dinnerRoom = (dinnerRoomId != null && roomsById.get(dinnerRoomId)) || null;
          // ...and their Snack Bar, if they're having lunch at or heading
          // for one. Their lunchtime comes when it's first needed
          // (snackbars.js), so it isn't added here.
          person.snackRoom = (snackRoomId != null && roomsById.get(snackRoomId)) || null;
          const meal = person.target === "snack" ? person.snackRoom : person.dinnerRoom;
          if (person.state === "eating" && !meal) person.state = "offsite";
        }
        // A housekeeper's hotel room to clean, if they're on a job.
        if (person.role === "housekeeper") {
          person.job = (jobId != null && roomsById.get(jobId)) || null;
          person.cleaningAt = person.state === "cleaning" ? person.job : null;
        }
        return person;
      });
      const peopleById = new Map(people.map((p) => [p.id, p]));
      for (const [nurse, id] of patients) {
        nurse.patient = peopleById.get(id);
        check(nurse.patient && nurse.patient !== nurse, "a nurse's patient is missing");
      }

      const cars = new Map();
      const inCars = new Map(); // person -> how many cars they're riding or queueing for
      for (const saved of data.elevators) {
        const transit = transitById.get(saved.transitId);
        if (!transit) throw new Error("an elevator's shaft is missing");
        check(isLift(transit.kind) && !cars.has(transit.id), "an elevator's car is in the wrong place");
        const inShaft = (floor) => Number.isFinite(floor) && floor >= transit.floorBottom && floor <= transit.floorTop;
        const stop = (floor) => isInt(floor) && inShaft(floor);
        check(inShaft(saved.floor) && CAR_STATES.includes(saved.state) && [-1, 0, 1].includes(saved.direction) &&
          Number.isFinite(saved.doorTimer), "an elevator's car is damaged");
        check(saved.riders.length <= TRANSIT_TYPES[transit.kind].capacity && saved.riders.every((r) => stop(r.dest)) &&
          saved.waiting.every((w) => stop(w.floor) && stop(w.dest) && w.dest !== w.floor && w.direction === Math.sign(w.dest - w.floor)),
          "an elevator's riders or queue are damaged");
        for (const { personId } of [...saved.riders, ...saved.waiting]) {
          const person = personById(personId);
          inCars.set(person, (inCars.get(person) || 0) + 1);
        }
        const rides = (r) => personById(r.personId).state === "riding";
        const queues = (w) => personById(w.personId).state === "waitingForElevator";
        check(saved.riders.every(rides) && saved.waiting.every(queues), "an elevator holds someone who isn't riding or queueing");
        cars.set(transit.id, {
          transit,
          floor: saved.floor,
          direction: saved.direction,
          state: saved.state,
          doorTimer: saved.doorTimer,
          riders: saved.riders.map((r) => ({ person: personById(r.personId), dest: r.dest })),
          waiting: saved.waiting.map((w) => ({ person: personById(w.personId), floor: w.floor, dest: w.dest, direction: w.direction, since: Number.isFinite(w.since) ? w.since : null })),
          recentWaits: [],
        });
      }
      for (const transit of data.world.transit) {
        if (isLift(transit.kind) && !cars.has(transit.id)) throw new Error("an elevator's car is missing");
      }
      for (const person of people) {
        const expected = person.state === "riding" || person.state === "waitingForElevator" ? 1 : 0;
        check((inCars.get(person) || 0) === expected, "someone riding or queueing isn't in exactly one elevator");
      }

      // Everything else is read here too, before anything is swapped in, so
      // a damaged save can't leave the game half old and half new.
      const totalMinutes = number(data.clock.totalMinutes);
      check(totalMinutes >= 0 && totalMinutes <= MAX_SAVED_MINUTES, "the clock is out of range");
      const money = number(data.world.money) + refund;
      check(Math.abs(money) < 1e15, "the money is out of range");
      check(data.world.floors.every(([floor, tiles]) => isInt(floor) && Array.isArray(tiles) && tiles.every(isInt)), "a floor is damaged");
      const floors = new Map(data.world.floors.map(([floor, tiles]) => [floor, new Set(tiles)]));
      const economy = {
        lastTallyDay: number(data.economy.lastTallyDay),
        lastPayday: data.economy.lastPayday == null ? null : number(data.economy.lastPayday),
        lastSales: data.economy.lastSales == null ? null : number(data.economy.lastSales), // saves from before shops have none
        lastHotel: data.economy.lastHotel == null ? null : number(data.economy.lastHotel), // ...or hotels
        debtSince: data.economy.debtSince === null ? null : number(data.economy.debtSince),
      };
      // The day's takings are settled at midnight, so the last tally is
      // today's (or, in a save from mid-step, yesterday's).
      const daysUntallied = Math.floor(totalMinutes / MINUTES_PER_DAY) - economy.lastTallyDay;
      check(daysUntallied === 0 || daysUntallied === 1, "the clock and the books disagree");
      const stars = number(data.ratings.stars);
      check(isInt(stars) && stars >= 1 && stars <= STAR_TARGETS[STAR_TARGETS.length - 1].stars, "the star rating is out of range");
      const residentsFrom = data.parking === undefined ? null : number(data.parking.residentsFrom);
      check(residentsFrom === null || (residentsFrom >= 0 && residentsFrom <= 2 * MAX_SAVED_MINUTES), "when residents expect parking is out of range");
      const incidents = { startsAt: null, kindsFrom: null, rolledDay: null, due: null, current: null }; // a save from before incidents, or from below 3★
      if (data.incidents !== undefined) {
        const { startsAt, kindsFrom, rolledDay, due, current } = data.incidents;
        incidents.startsAt = number(startsAt);
        check(startsAt >= 0 && startsAt <= 2 * MAX_SAVED_MINUTES, "when incidents begin is out of range");
        check(kindsFrom === undefined || (kindsFrom && Object.keys(kindsFrom).every((kind) => known(Incidents.kinds, kind)) &&
          Object.values(kindsFrom).every(Number.isFinite)), "when a kind of incident begins is damaged");
        incidents.kindsFrom = kindsFrom ?? null;
        check(rolledDay === null || (isInt(rolledDay) && rolledDay <= Math.floor(totalMinutes / MINUTES_PER_DAY)), "the day of the last roll for incidents is damaged");
        incidents.rolledDay = rolledDay;
        check(due === null || (due && known(Incidents.kinds, due.kind) && Number.isFinite(due.at) && (due.roomId === undefined || isInt(due.roomId))), "today's incident is damaged");
        incidents.due = due;
        if (current !== null) {
          const { roomId, shaftId, spreadToId, guardId, ...rest } = current;
          const room = roomId === null ? null : roomsById.get(roomId);
          const shaft = shaftId === undefined ? null : transitById.get(shaftId);
          const guard = guardId === null ? null : peopleById.get(guardId);
          const spreadTo = spreadToId === null ? null : roomsById.get(spreadToId);
          check(rolledDay !== null && known(Incidents.kinds, rest.kind) && spreadTo !== undefined &&
            (Incidents.kinds[rest.kind].inShaft ? room === null && shaft && isLift(shaft.kind) : room && shaftId === undefined), "an incident's place is damaged");
          check(guard === null || (guard && guard.role === "guard" && Number.isFinite(rest.guardDueAt)), "the guard on the way to an incident is missing");
          check([rest.startedAt, rest.lookAt].every(Number.isFinite) && rest.startedAt <= totalMinutes && typeof rest.late === "boolean" && isInt(rest.hurt) &&
            (rest.arrivedAt === null || Number.isFinite(rest.arrivedAt)), "an incident is damaged");
          check(rest.kind !== "workshopAccident" || WorkshopAccidents.hasStory(room, rest.story), "a workshop accident is damaged");
          incidents.current = { ...rest, room, spreadTo, guard };
          if (shaft) incidents.current.shaft = shaft;
        }
      }
      const market = { booking: null, running: null, till: 0, last: null }; // a save from before markets, or with none
      if (data.market !== undefined) {
        const { booking, running, till, last } = data.market;
        const today = Math.floor(totalMinutes / MINUTES_PER_DAY);
        const stretch = (m) => isInt(m.from) && isInt(m.to) && m.from < m.to && m.to - m.from < 1e5;
        const isCount = (n) => isInt(n) && n >= 0;
        const flag = (value) => value === undefined || typeof value === "boolean";
        const saturday = (day) => isInt(day) && day % 7 === SATURDAY;
        check(booking === null || (booking && stretch(booking) && typeof booking.every === "boolean" && flag(booking.repeat) &&
          saturday(booking.day) && booking.day >= today && booking.day <= today + 14), "a market's booking is damaged");
        check(running === null || (running && stretch(running) && saturday(running.saturday) && (today === running.saturday || today === running.saturday + 1) && typeof running.repeat === "boolean" &&
          [running.visitors, running.crowd, running.sent].every(isCount) && running.sent <= running.crowd && running.crowd <= MARKET_MAX_STUDIOS * MARKET_ALL_CRAFTS &&
          Number.isFinite(running.takings) && (running.day === null || running.day === running.saturday || running.day === today) &&
          Array.isArray(running.crafts) && running.crafts.every((craft) => MARKET_CRAFTS.includes(craft))), "the market under way is damaged");
        check(Number.isFinite(till) && till >= 0, "the market's takings are damaged");
        check(last === null || (last && isCount(last.visitors) && Number.isFinite(last.takings) && Number.isFinite(last.middle)), "the last market's figures are damaged");
        Object.assign(market, { booking, running, till, last });
      }
      const quilts = Quilts.parse(data.quilts);
      const dungeon = Dungeon.parse(data.dungeon);
      const camera = { x: number(data.camera.x), y: number(data.camera.y) };
      // New rooms, shafts and people get ids past every one in use.
      const worldNextId = Math.max(number(data.world.nextId), Math.max(0, ...ids) + 1);
      const peopleNextId = Math.max(number(data.people.nextId), Math.max(0, ...personIds) + 1);

      // Everything parsed; the caller swaps it in.
      return () => {
        Clock.totalMinutes = totalMinutes;
        World.money = money;
        World.nextId = worldNextId;
        World.floors = floors;
        World.rooms = rooms;
        World.transit = data.world.transit;
        World.version++; // anything cached about the old building is now stale
        People.list = people;
        People.nextId = peopleNextId;
        Elevators.cars = cars;
        Economy.lastTallyDay = economy.lastTallyDay;
        Economy.lastPayday = economy.lastPayday;
        Economy.lastSales = economy.lastSales;
        Economy.lastHotel = economy.lastHotel;
        Economy.debtSince = economy.debtSince;
        Economy.bankrupt = false;
        Economy.popups = [];
        Ratings.stars = stars;
        Parking.residentsFrom = residentsFrom;
        Object.assign(Incidents, incidents);
        Object.assign(Market, market);
        Market.reset();
        Quilts.restore(quilts);
        Dungeon.restore(dungeon);
        Camera.x = camera.x;
        Camera.y = camera.y;
        RooftopGarden.reset(); // after the clock and the building are in
        Decorations.reset();
        Shops.refreshOpen(); // the game starts paused, so the shops' open/closed signs need this now...
        Stress.refreshWorking(); // ...and the noise readout (which needs to know which cafés and restaurants are open)
        this.lastSavedDay = Clock.day;
        this.refundNote = refund
          ? `Hotel rooms now come in two sizes, Single and Twin. Your ${oldHotelIds.size === 1 ? "old hotel room was" : `${oldHotelIds.size} old hotel rooms were`} taken down and refunded in full (${World.formatMoney(refund)}).`
          : null;
      };
    } catch (e) {
      if (!quiet) console.error("Couldn't load the saved game:", e);
      return null;
    }
  },
};
