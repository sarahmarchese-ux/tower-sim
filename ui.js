// The toolbar, money display, and status hint are ordinary HTML elements
// layered over the canvas (see index.html), not drawn on it. Buttons, text
// and hover states are things browsers already know how to do well — no
// reason to reinvent them in canvas drawing code.

const BANNER_MS_PER_LETTER = 60; // an unhurried reading speed

const UI = {
  defaultHint: "Pick something to build below (Esc or right-click puts it down). Right-drag, the wheel, WASD/arrows or a finger scrolls. Hover (or tap) a room for details.",

  // An error (e.g. "Build the floor here first") shows for a few seconds,
  // then the hint goes back to the default or to the room being hovered.
  showHint(message) {
    const el = document.getElementById("hint");
    el.textContent = message || this.defaultHint;
    el.classList.toggle("hint-error", !!message);
    clearTimeout(this._hintTimer);
    if (message) this._hintTimer = setTimeout(() => this.showHint(null), 4000);
  },

  // Hovering a room with tenants shows a tooltip beside the mouse: who's
  // there, how stressed they are, and (for condos) how much noise reaches
  // it. A room nobody can reach (the red "!") also says how to fix that.
  // Hovering an elevator shaft shows how it's coping: its queue now and
  // the waits of the last hour.
  // A guard on the way to an incident says so wherever they are.
  updateInspect() {
    const tip = document.getElementById("tooltip");
    const room = Pointer.floor !== null && World.roomAt(Pointer.floor, Pointer.tile);
    const tenanted = room && ROOM_TYPES[room.type].tenants > 0;
    const transit = Pointer.floor !== null && World.transitAt(Pointer.floor, Pointer.tile);
    const shaft = transit && isLift(transit.kind) && Elevators.cars.get(transit.id);
    tip.textContent = "";
    const guard = !Pointer.dragging && !Tool.current && this.responderUnderPointer();
    const nurse = !Pointer.dragging && !Tool.current && this.nurseUnderPointer();

    const ribbon = Pointer.dragging ? null : this.ribbonUnderPointer();
    if (guard) {
      const winding = guard.state === "atIncident"; // only a stuck elevator keeps them there
      tip.textContent = winding ? `Security guard · at the ${Incidents.describeScene()}` : `Security guard · on the way to the ${Incidents.describeScene()}`;
      if (winding) this.addLine(tip, `Winding it to ${floorLabel(guard.floor)} by hand`);
      else this.addLine(tip, guard.state === "waitingForElevator" ? "Queueing for an elevator, like everyone else. A staff lift can save them the wait." : `${Incidents.guardAway()[0].toUpperCase()}${Incidents.guardAway().slice(1)}`);
    } else if (nurse) {
      tip.textContent = `Nurse · on a house call to someone at the ${Clinic.whereabouts(nurse.patient)}`;
      if (nurse.state === "waitingForElevator") this.addLine(tip, "Queueing for an elevator, like everyone else. A staff lift can save them the wait.");
    } else if (room && ROOM_TYPES[room.type].decoration && !Pointer.dragging && !shaft && !Tool.current) {
      const { text, warning } = Decorations.describe(room);
      tip.textContent = text;
      if (warning) this.addWarning(tip, warning);
    } else if (room && room.type === "lobby" && Ratings.stars >= MARKET_UNLOCKS_AT && !Pointer.dragging && !shaft && !Tool.current && !this.panelRoom) {
      tip.textContent = Market.describeLobby(room);
    } else if (room && room.type === "skyLobby" && !Pointer.dragging && !shaft && !Tool.current) {
      this.describeSkyLobby(tip, room);
    } else if (room && room.type === "parking" && !Pointer.dragging) {
      tip.textContent = Parking.describe(room);
      const warning = Parking.warning(room);
      if (warning) this.addWarning(tip, warning);
      const wanted = Parking.residentsNote(room);
      if (wanted) this.addLine(tip, wanted);
    } else if (room && ROOM_TYPES[room.type].openSky && !Pointer.dragging) {
      // With the Demolish tool, what it would give back comes first.
      if (Tool.current === "demolish") this.addLine(tip, RooftopGarden.demolishNote(room));
      this.addLine(tip, RooftopGarden.describe(room));
      const warning = RooftopGarden.warning(room);
      if (warning) this.addWarning(tip, warning);
    } else if (room && ROOM_TYPES[room.type].helps && !Pointer.dragging) {
      tip.textContent = Amenities.describe(room);
      const warning = Amenities.warning(room);
      if (warning) this.addWarning(tip, warning);
    } else if (room && room.type === "arcade" && !Pointer.dragging) {
      tip.textContent = Arcades.describe(room);
      for (const line of Arcades.warnings(room)) this.addWarning(tip, line);
      if (!Tool.current) this.addLine(tip, `Click it to play Scrap Basket, the quilt game, or Below B10, the dungeon adventure${Quilts.best === null ? "" : ` · best quilt ${countOf(Quilts.bestPoints(), "point")}`}${Dungeon.best ? ` · best treasure ${Dungeon.best}` : ""}`);
    } else if (room && room.type === "movieTheatre" && !Pointer.dragging && (!Tool.current || Tool.current === "demolish")) {
      // (With a tool to build in hand, why it can't go here matters more.)
      if (Tool.current === "demolish") this.addLine(tip, MovieTheatres.demolishNote(room));
      this.addLine(tip, MovieTheatres.describe(room));
      for (const line of MovieTheatres.warnings(room)) this.addWarning(tip, line);
    } else if (tenanted && !Pointer.dragging) {
      tip.textContent = this.describeRoom(room);
      if (!Routing.isReachable(room)) this.addWarning(tip, "! " + this.unreachableAdvice(room));
      if (room.hardToLet && room.status === "vacant") {
        this.addWarning(tip, "Hard to let: last tenants left stressed. A lower rent finds new ones sooner.");
      }
      if (isStorefront(room) && room.status === "occupied" && Shops.isQuiet(room)) {
        const visitors = ROOM_TYPES[room.type].visitors;
        const Who = visitors.who[0].toUpperCase() + visitors.who.slice(1);
        this.addWarning(tip, `Too few ${visitors.who}: closes at the weekly review if takings stay under ${World.formatMoney(visitors.quietPerDay)} a day. ${Who} give up on long trips: bring it nearer the lobby or the elevators.`);
      }
      const stayedAway = isStorefront(room) && room.status === "occupied" ? Shops.stayedAwayToday(room) : 0;
      if (stayedAway > 0) {
        this.addWarning(tip, `${stayedAway} visitor${stayedAway === 1 ? "" : "s"} stayed away today: too far. Bring it closer to a lobby, elevator or car park.`);
      }
      if (isHotel(room)) {
        const arcade = Arcades.noiseBeside(room); // has a warning of its own, below
        const loudByDay = Stress.noiseAt(room, "working") - arcade >= 2;
        const loudAtNight = Stress.noiseAt(room, "evening") - arcade >= 2;
        if (loudByDay) {
          this.addWarning(tip, "Noisy in working hours: guests are in by day, and studio noise stresses them fast. Rooms beside, above or below pottery and woodwork count as next door: leave a floor between them.");
        }
        if (loudAtNight) {
          this.addWarning(tip, "Noisy in the evening: a restaurant next door, above or below keeps guests up. Leave a floor between hotel rooms and restaurants.");
        }
        if (!loudByDay && !loudAtNight && !arcade && Hotels.reviewsLabel(room) === "poor") {
          this.addWarning(tip, "Poor reviews mean fewer bookings. Guests mind long trips up from the lobby: bring the room nearer the lobby or the elevators.");
        }
      }
      if (room.type === "condo" && room.status === "occupied" && Stress.noiseAt(room, "evening") - Arcades.noiseBeside(room) >= 2) {
        this.addWarning(tip, "Noisy in the evening: residents are home to unwind, and a restaurant next door, above or below stresses them. Leave a floor between condos and restaurants.");
      }
      const noSpace = room.type === "condo" && Parking.condoWarning(room);
      if (noSpace) this.addWarning(tip, noSpace);
      if ((room.type === "condo" || isHotel(room)) && Stress.noisyNeighbours(room).some((n) => n.type === "snackbar" && n.status === "occupied")) {
        this.addWarning(tip, "A Snack Bar next door, above or below is noisy 10am–9pm, every day, evenings included. Leave a gap or a floor between them: residents and guests come down to eat there anyway.");
      }
      if ((room.type === "condo" || isHotel(room)) && Arcades.noiseBeside(room)) {
        this.addWarning(tip, "An Arcade next door, above or below is noisy 11am–11pm, every day, when people are home to unwind. Leave a gap or a floor between them.");
      }
      if (isHotel(room) && room.needsCleaning && !Housekeeping.staffed()) {
        const without = room.cleanersAt === undefined ? "and the tower has no housekeepers" : `and with no housekeepers that won't be until cleaners come from outside ${dayLabel(room.cleanersAt)}`;
        this.addWarning(tip, `Can't be booked until it's cleaned, ${without}. Build Housekeeping, near the hotel rooms.`);
      }
      const slowGuards = !Incidents.isHappeningIn(room) && !Incidents.isClosed(room) && Incidents.reachWarning(room);
      if (slowGuards) this.addWarning(tip, slowGuards);
      const noWalkIns = room.type === "clinic" && Clinic.warning(room);
      if (noWalkIns) this.addWarning(tip, noWalkIns);
      const unguarded = Security.warning(room);
      if (unguarded) this.addWarning(tip, unguarded);
    } else if (Pointer.buildCheck && !Pointer.buildCheck.ok) {
      // A build that would be refused says why, right where you're aiming,
      // before you click.
      this.addWarning(tip, Pointer.buildCheck.reason);
    } else if (Pointer.buildNote) {
      tip.textContent = Pointer.buildNote;
    } else if (shaft && !Pointer.dragging) {
      this.describeElevator(tip, shaft);
    } else if (ribbon === null) {
      tip.classList.remove("shown");
      return;
    }
    // A ribboned floor's label says so, after whatever else is under it.
    if (ribbon !== null) this.addLine(tip, this.describeRibbon(ribbon));
    tip.classList.add("shown");
    this.placeTooltip(tip);
  },

  // The floor whose ribbon the mouse (or a tap) is on, or null.
  ribbonUnderPointer() {
    if (!Pointer.overCanvas) return null;
    const rect = canvas.getBoundingClientRect();
    return ribbonLabelAt(Pointer.screenX - rect.left, Pointer.screenY - rect.top);
  },

  describeRibbon(floor) {
    if (Decorations.ribbonOf(floor) === "gold") {
      return `Gold ribbon: ${floorLabel(floor)} is beautifully balanced, with all its decorations matching on the left and right`;
    }
    return `Ribbon: ${floorLabel(floor)} has a matching display, a group that reads the same from both ends. For gold, mirror all the floor's decorations across its middle`;
  },

  // A floor that has just earned a ribbon, or gone up to gold, gets a
  // friendly word, once. It waits for the banner to be free, so it never
  // covers other news (and anything newer covers it).
  updateRibbons() {
    const [news] = Decorations.unannounced();
    if (!news || document.getElementById("banner").classList.contains("shown")) return;
    Decorations.announced(news.floor, news.ribbon);
    const label = floorLabel(news.floor);
    this.announce(news.ribbon === "gold"
      ? `${label} is beautifully balanced! All its decorations match on the left and right, so it wears a gold ribbon.`
      : `${label} has a matching display, so it wears a ribbon! Mirror all its decorations across the middle for a gold one.`);
  },

  // The guard on the way to an incident, if the mouse is on (or right
  // beside) them.
  responderUnderPointer() {
    const guard = Incidents.current && Incidents.current.guard;
    if (!guard || Pointer.floor === null) return null;
    return Math.round(guard.floor) === Pointer.floor && Math.abs(guard.x - (Pointer.tile + 0.5)) <= 1 ? guard : null;
  },

  // The same for a nurse on the way to a patient.
  nurseUnderPointer() {
    if (Pointer.floor === null) return null;
    return People.list.find((p) => p.patient && p.route && Math.round(p.floor) === Pointer.floor && Math.abs(p.x - (Pointer.tile + 0.5)) <= 1) || null;
  },

  addWarning(tip, text) {
    const warn = document.createElement("div");
    warn.className = "warn";
    warn.textContent = text;
    tip.appendChild(warn);
  },

  addLine(tip, text) {
    const div = document.createElement("div");
    div.textContent = text;
    tip.appendChild(div);
  },

  placeTooltip(tip) {
    // Just below and right of the cursor, flipped to the other side near
    // the window's right or bottom edge so it never goes off-screen.
    const gap = 14;
    let x = Pointer.screenX + gap;
    let y = Pointer.screenY + gap;
    if (x + tip.offsetWidth > window.innerWidth - 4) x = Pointer.screenX - gap - tip.offsetWidth;
    if (y + tip.offsetHeight > window.innerHeight - 4) y = Pointer.screenY - gap - tip.offsetHeight;
    tip.style.left = `${Math.max(4, x)}px`;
    tip.style.top = `${Math.max(4, y)}px`;
  },

  // "Elevator 1F–13F · car at 7F going up, 5 of 8 aboard", then the queue
  // and the last hour's waits, with a warning when people wait long. A
  // staff lift also says which staff have used it today, or warns if no
  // service room's staff can get to it. An express elevator says where it
  // stops, or warns if that's too few places to take anyone anywhere.
  // One that's stuck says so first, with the guard on the way, and who's inside
  // if the mouse is on the car. Otherwise it says how long guards would take.
  describeElevator(tip, car) {
    const t = car.transit;
    const type = TRANSIT_TYPES[t.kind];
    const at = floorLabel(Math.round(car.floor));
    const heading = car.direction > 0 ? " going up" : car.direction < 0 ? " going down" : "";
    const stuck = Incidents.isHappeningIn(t);
    tip.textContent = `${type.name} ${floorLabel(t.floorBottom)}–${floorLabel(t.floorTop)} · ${stuck ? Incidents.describeHere(t) : `car at ${at}${heading}`}, ${car.riders.length} of ${type.capacity} aboard`;
    const r = Elevators.report(car);
    const lines = [];
    if (stuck) {
      const guard = Incidents.describeGuard();
      this.addWarning(tip, `${guard[0].toUpperCase()}${guard.slice(1)}`);
      if (Math.abs(Pointer.floor - car.floor) < 1) lines.push(StuckElevators.describeInside());
    }
    const stops = World.stopFloors(t);
    if (type.lobbyStopsOnly) lines.push(this.describeStops(stops));
    if (type.staffOnly) {
      const { housekeepers, guards, medics } = Elevators.staffToday(t);
      const who = [];
      if (housekeepers) who.push(`${housekeepers} housekeeper${housekeepers === 1 ? "" : "s"}`);
      if (guards) who.push(`${guards} guard${guards === 1 ? "" : "s"}`);
      if (medics) who.push(`${medics} from the Clinic`);
      lines.push(who.length ? `Staff only: ${listOf(who)} used it today` : "Staff only: nobody has used it today");
    }
    if (r.waitingNow) {
      const floors = r.busiestFloors.slice(0, 3).map(([floor, n]) => `${n} on ${floorLabel(floor)}`).join(", ");
      lines.push(`Waiting now: ${r.waitingNow} (${floors}${r.busiestFloors.length > 3 ? ", …" : ""})`);
    } else {
      lines.push("Nobody waiting now");
    }
    lines.push(r.boarded
      ? `Last hour: ${r.boarded} got on, waiting ${Math.round(r.averageWait)} min on average (longest ${Math.round(r.longestWait)})`
      : "Last hour: nobody got on");
    const reach = !stuck && Incidents.describeReach(t);
    if (reach) lines.push(`If it got stuck: ${reach}`);
    for (const line of lines) this.addLine(tip, line);
    const slowGuards = !stuck && Incidents.reachWarning(t);
    if (slowGuards) this.addWarning(tip, slowGuards);
    if (!stuck && r.boarded && r.averageWait >= BUSY_WAIT_MINUTES) {
      this.addWarning(tip, type.lobbyStopsOnly
        ? "Busy: waiting counts double towards stress. Add another express elevator with the same stops."
        : "Busy: waiting counts double towards stress. Add a shaft nearer the busiest rooms, or stairs for trips of a floor or two.");
    }
    if (type.lobbyStopsOnly && stops.length < 2) {
      this.addWarning(tip, `Nobody can use it with fewer than two stops. It stops where a Lobby or Sky Lobby lies under all ${type.width} tiles of its shaft, and on its lowest basement floor: draw more lobby under it, or extend it to reach some.`);
    }
    if (type.staffOnly && !Elevators.staffCanReach(t)) {
      this.addWarning(tip, "No staff use this lift: connect it to Housekeeping, a Security office or a Clinic.");
    }
  },

  // "Stops at 1F, 15F and 30F".
  describeStops(floors) {
    if (floors.length === 0) return "Stops nowhere yet";
    const names = floors.map(floorLabel);
    const last = names.pop();
    return `Stops ${names.length ? "" : "only "}at ${names.length ? `${names.join(", ")} and ` : ""}${last}`;
  },

  // A sky lobby works as a place to change elevators, but it's there for
  // the express: it says how many stop here, and warns if none does.
  describeSkyLobby(tip, room) {
    const count = World.transit.filter((t) => TRANSIT_TYPES[t.kind].lobbyStopsOnly &&
      t.tileStart >= room.tileStart && t.tileStart < room.tileStart + roomWidth(room) &&
      World.stopFloors(t).includes(room.floor)).length;
    tip.textContent = `Sky Lobby on ${floorLabel(room.floor)} · ${count ? `${count} express elevator${count === 1 ? " stops" : "s stop"} here` : "a place to change elevators"}`;
    if (!count) {
      const width = TRANSIT_TYPES.expressElevator.width;
      this.addWarning(tip, `No express elevator stops here. Drag one up from the Lobby, with this sky lobby under all ${width} tiles of its shaft.`);
    }
  },

  describeRoom(room) {
    const type = ROOM_TYPES[room.type];
    const parts = [type.name];
    if (Incidents.isHappeningIn(room)) parts.push(Incidents.describeHere(room));
    else if (Incidents.isClosed(room)) {
      parts.push(Incidents.describeClosed(room));
      if (type.role === "resident" && room.status === "occupied") parts.push("its owners are staying elsewhere until then");
    }
    // (A hotel room's status says so itself.)
    if (room.cleanersAt !== undefined && !isHotel(room) && !Incidents.isHappeningIn(room)) parts.push(Housekeeping.describeRoom(room));
    if (isHotel(room)) parts.push(...this.describeHotel(room));
    else if (room.status === "vacant") parts.push(type.role === "shopkeeper" ? "looking for a shopkeeper" : vacantLabel(type).toLowerCase());
    else if (room.status === "movingIn") parts.push("moving in");
    else {
      if (room.type === "housekeeping") parts.push(...this.describeHousekeeping(room));
      if (room.type === "security") parts.push(...this.describeSecurity(room));
      if (room.type === "clinic") parts.push(...Clinic.describe(room));
      const stress = Stress.roomReadout(room);
      if (stress) parts.push(stress);
    }
    const hurt = this.describeHurt(room);
    if (hurt) parts.push(hurt);
    if (isStorefront(room) && room.status === "occupied") {
      if (!Incidents.isClosed(room)) parts.splice(1, 0, Shops.isOpen(room) ? "open" : "closed"); // right after its name
      if (Incidents.isClosed(room)) {
        // Anyone still here is on their way out.
      } else if (room.type === "cafe") {
        const eating = Cafes.seated(room);
        if (eating > 0) parts.push(`${eating} at lunch`);
      } else if (room.type === "restaurant") {
        const dining = Restaurants.seated(room);
        if (dining > 0) parts.push(`${dining} dining`);
      } else if (room.type === "snackbar") {
        const eating = SnackBars.seated(room);
        if (eating > 0) parts.push(`${eating} of ${SNACK_BAR_SEATS} seats taken`);
        const fromShops = SnackBars.afterShopToday(room);
        if (fromShops > 0) parts.push(`${fromShops} from the shops today`);
      } else {
        const shoppers = Shops.shoppersFor(room);
        if (shoppers > 0) parts.push(`${shoppers} shopper${shoppers === 1 ? "" : "s"}`);
      }
      let sales = `sales today ${World.formatMoney(room.till || 0)}`;
      if (room.salesYesterday !== undefined) sales += ` (yesterday ${World.formatMoney(room.salesYesterday)})`;
      parts.push(sales);
      const average = Shops.weekAverage(room);
      if (average !== null) parts.push(`this week ${World.formatMoney(average)}/day`);
    }
    parts.push(...this.describeRent(room));
    const reach = !Incidents.isClosed(room) && Incidents.describeReach(room);
    if (reach) parts.push(reach);
    const space = room.type === "condo" && Parking.describeCondo(room);
    if (space) parts.push(space);
    const amenity = Amenities.describeRoom(room);
    if (amenity) parts.push(amenity);
    const garden = RooftopGarden.describeRoom(room);
    if (garden) parts.push(garden);
    if (type.role === "resident" || type.role === "guest") {
      // Studios are only noisy while their makers work, and restaurants
      // while they serve dinner, so show those too.
      const now = Stress.noiseAt(room);
      const working = Stress.noiseAt(room, "working");
      const evening = Stress.noiseAt(room, "evening");
      const other = [];
      if (working > 0) other.push(`${working} in working hours`);
      if (evening > 0) other.push(`${evening} in the evening`);
      parts.push(other.length ? `noise here: ${now} now, ${other.join(", ")}` : `noise here: ${now}`);
    }
    else if (room.type === "cafe") parts.push(`noise ${type.noise} while serving lunch`);
    else if (room.type === "restaurant") parts.push(`noise ${type.noise} while serving dinner`);
    else if (room.type === "snackbar") parts.push(`noise ${type.noise} while serving, 10am–9pm`);
    else if (type.noise > 0) parts.push(`makes noise ${type.noise}`);
    else if (room.type !== "security" && room.type !== "clinic") parts.push("quiet"); // their reach says more
    return parts.join(" · ");
  },

  // A studio's, condo's or hotel room's rent level, when it isn't Normal:
  // "Low rent (80%): moves out at stress 75". A condo's owners keep the
  // terms they bought at, and a hotel stay those it was booked at, so
  // those are shown, and the level for the next sale or booking beside
  // them if it differs.
  describeRent(room) {
    if (!hasRentLevel(room)) return [];
    const role = ROOM_TYPES[room.type].role;
    const what = role === "resident" ? "price" : role === "guest" ? "rate" : "rent";
    const leaves = role === "guest" ? "guests leave early at stress" : "moves out at stress";
    const terms = (level) => `${RENT_LEVELS[level].name} ${what} (${Math.round(RENT_LEVELS[level].factor * 100)}%)`;
    const next = rentLevel(room);
    // Owners or guests in now keep the level they came at.
    const holds = role === "resident" ? room.status === "occupied" : role === "guest" && room.status !== "vacant";
    const kept = role === "resident" ? room.soldAtLevel : room.stayLevel;
    const held = holds ? (RENT_LEVELS[kept] ? kept : "normal") : null;
    const parts = [];
    if (held && held !== "normal") {
      const bought = role === "resident" ? "Bought" : "Booked";
      parts.push(`${bought} at ${terms(held).toLowerCase()}: ${leaves} ${RENT_LEVELS[held].line}`);
    }
    if (held && next !== held) parts.push(`${terms(next)} from the next ${role === "resident" ? "sale" : "booking"}`);
    if (!held && next !== "normal") parts.push(`${terms(next)}: ${leaves} ${RENT_LEVELS[next].line}`);
    return parts;
  },

  // Who's staying in a hotel room (and how they're feeling), how it's been
  // reviewed, and how many of the last week's nights it was booked.
  describeHotel(room) {
    const parts = [];
    if (room.status === "vacant" && room.needsCleaning) parts.push(Housekeeping.describeRoom(room));
    else if (room.status === "vacant") parts.push(room.nextGuestsAt != null ? "booked: guests arrive later today" : "vacant");
    else if (room.status === "checkingIn") parts.push(`${room.party === "tourists" ? "2 tourists" : "a buyer"} checking in`);
    else {
      parts.push(Hotels.describeStay(room));
      const stress = Stress.roomReadout(room);
      if (stress) parts.push(stress);
    }
    const reviews = Hotels.reviewsLabel(room);
    if (reviews) parts.push(`${reviews} reviews`);
    const history = room.nightHistory || [];
    if (history.length) {
      const booked = history.filter(Boolean).length;
      if (history.length === 1) parts.push(booked ? "booked last night" : "empty last night");
      else parts.push(`booked ${booked} of the last ${history.length} nights`);
    }
    return parts;
  },

  // Housekeeping: who's working, the rooms waiting, and today's tally.
  describeHousekeeping(room) {
    const staff = People.list.filter((p) => p.room === room && !p.movingIn && !p.movingOut);
    const cleaning = staff.filter((p) => p.job).length;
    const atWork = staff.filter((p) => p.state !== "offsite").length;
    const parts = [atWork ? `${atWork} of ${staff.length} at work${cleaning ? `, ${cleaning} cleaning` : ""}` : "off duty (works 9am–5pm)"];
    const waiting = Housekeeping.waitingRooms().length;
    parts.push(`${waiting} room${waiting === 1 ? "" : "s"} waiting`);
    parts.push(`cleaned today ${Housekeeping.cleanedToday(room)}`);
    return parts;
  },

  // "2 people hurt, better in 3 days" for a room whose people were hurt in
  // an incident, and what a clinic would do for them; null if none were.
  // (Visitors waiting for the nurse go home once they've been seen to.)
  describeHurt(room) {
    const all = People.list.filter((p) => p.room === room && Stress.isHurt(p));
    const hurt = all.filter((p) => p.role !== "shopper");
    const visitors = all.length - hurt.length;
    if (visitors && !hurt.length) return `${visitors} visitor${visitors === 1 ? "" : "s"} hurt, waiting for the Clinic's nurse`;
    if (!hurt.length) return null;
    const days = Math.ceil((Math.max(...hurt.map((p) => p.hurtUntil)) - Clock.totalMinutes) / MINUTES_PER_DAY);
    const unseen = hurt.some((p) => Clinic.needsSeeing(p));
    return `${hurt.length} ${hurt.length === 1 ? "person" : "people"} hurt, better in ${days} day${days === 1 ? "" : "s"}${unseen ? " (1 day once a Clinic has seen them)" : ""}`;
  },

  // Security: whether the guards are on duty, whether one has gone to an
  // incident, and what's in their reach.
  describeSecurity(room) {
    const covered = Security.roomsCovered(room);
    const guard = Incidents.current && Incidents.current.guard;
    const away = guard && guard.room === room ? [`a guard is ${guard.state === "atIncident" ? "at" : "on the way to"} the ${Incidents.describeScene()}`] : [];
    const offDuty = Incidents.begun() ? "off duty (guards on their way in)" : "off duty (guards work 8pm–6am)";
    return [
      Security.onDuty(room) ? "on duty" : offDuty,
      ...away,
      `${World.formatMoney(Security.wagesPerDay())} a day for ${Security.guardSlots().length} guards`,
      `covers ${Security.coverageLabel(room)}: ${covered} room${covered === 1 ? "" : "s"} worth robbing`,
    ];
  },

  // Nobody moves into a room they can't walk to from a lobby. The usual
  // reasons, most basic first.
  unreachableAdvice(room) {
    if (!World.rooms.some((r) => r.type === "lobby")) {
      return "Can't be reached: there's no Lobby yet. Build one on the ground floor so people can enter the tower.";
    }
    // Which floors can be climbed to from a lobby floor, ignoring walking?
    // Stairs join just their two floors; an elevator joins every floor it
    // spans, an express just those it stops at (and a staff lift does, for its staff).
    const staff = isStaffRole(ROOM_TYPES[room.type].role);
    const reached = new Set(World.rooms.filter((r) => r.type === "lobby").map((r) => r.floor));
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of World.transit) {
        if (TRANSIT_TYPES[t.kind].staffOnly && !staff) continue;
        const floors = World.stopFloors(t);
        if (floors.some((f) => reached.has(f)) && floors.some((f) => !reached.has(f))) {
          floors.forEach((f) => reached.add(f));
          grew = true;
        }
      }
    }
    if (!reached.has(room.floor)) {
      // Name the first missing step on the way from the lobby to this room.
      const below = [...reached].filter((f) => f < room.floor);
      const lower = below.length ? Math.max(...below) : Math.min(...reached) - 1;
      const upper = lower + 1;
      return `Can't be reached: nothing connects ${floorLabel(lower)} and ${floorLabel(upper)}. ` +
        `Stairs join the floor you click on to the one above, so click Stairs on ${floorLabel(lower)}, ` +
        "or drag an Elevator across both.";
    }
    return "Can't be reached from a Lobby: check for gaps in the Floor along the way, between the lobby, stairs or elevators, and this room.";
  },

  // A message across the top of the screen (a new star, say) that fades
  // after a while (longer for a long one) or when clicked.
  announce(message) {
    const el = document.getElementById("banner");
    el.textContent = message;
    el.classList.add("shown");
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.remove("shown"), Math.max(8000, message.length * BANNER_MS_PER_LETTER));
  },

  attachBanner() {
    const el = document.getElementById("banner");
    el.addEventListener("click", () => el.classList.remove("shown"));
  },

  reportResult(result) {
    this.showHint(result.ok ? null : result.reason);
    if (result.ok) this.updateMoney();
  },

  updateMoney() {
    const money = document.getElementById("money");
    money.textContent = World.formatMoney(World.money);
    money.classList.toggle("in-debt", World.money < 0);

    // Shop takings and hotel nights banked at midnight, and rent building
    // up towards Sunday night's payday.
    const sales = Shops.takingsToday();
    const tonight = Hotels.tonight();
    const due = Economy.rentDue();
    const ledger = [];
    if (sales > 0) ledger.push(`sales today +${World.formatMoney(sales)}`);
    const arcade = Arcades.takingsToday();
    if (arcade > 0) ledger.push(`arcade today +${World.formatMoney(arcade)}`);
    const films = MovieTheatres.takingsToday();
    if (films > 0) ledger.push(`films today +${World.formatMoney(films)}`);
    if (Market.till > 0) ledger.push(`market today +${World.formatMoney(Market.till)}`);
    if (tonight > 0) ledger.push(`hotel tonight +${World.formatMoney(tonight)}`);
    if (due > 0) ledger.push(`rent due Sun night +${World.formatMoney(due)}`);
    document.getElementById("ledger").textContent = ledger.length ? `(${ledger.join(" · ")})` : "";

    // In the red: count down to bankruptcy.
    const left = Economy.minutesUntilBankrupt();
    let warning = "";
    if (left !== null) {
      const days = Math.floor(left / MINUTES_PER_DAY);
      const hours = Math.floor((left % MINUTES_PER_DAY) / 60);
      warning = `· bankrupt in ${days}d ${hours}h`;
    }
    document.getElementById("debt").textContent = warning;
  },

  showGameOver() {
    SaveGame.clear(); // a bankrupt tower isn't worth coming back to
    ArcadeWindow.close(); // it was in that tower
    this.setSpeed(0);
    document.getElementById("gameover").classList.add("shown");
  },

  updateClock() {
    document.getElementById("clock-label").textContent = Clock.label();
  },

  updatePopulation() {
    document.getElementById("stars").textContent = "★".repeat(Ratings.stars);
    // Room types the tower hasn't earned yet are greyed out on the toolbar.
    // (Only redone when the stars change, not every frame.)
    if (this._lockedForStars !== Ratings.stars) {
      this._lockedForStars = Ratings.stars;
      document.querySelectorAll("#toolbar button[data-tool]").forEach((button) => {
        const type = ROOM_TYPES[button.dataset.tool] || TRANSIT_TYPES[button.dataset.tool];
        button.classList.toggle("locked", !!type && !!type.unlocksAt && Ratings.stars < type.unlocksAt);
      });
    }
    // Progress to the next star, as a checklist: "3★: 214 / 300 people ·
    // Housekeeping ✓ · Security office ✗", or "4★: 480 / 600 people ·
    // Height: 12 / 15 floors".
    const next = Ratings.nextTarget();
    const population = People.population();
    if (!next) {
      document.getElementById("population").textContent = `Pop ${population.toLocaleString()}`;
      return;
    }
    const items = [`${next.stars}★: ${population.toLocaleString()} / ${next.population.toLocaleString()} people`];
    for (const need of Ratings.checklist(next)) items.push(need.text);
    document.getElementById("population").textContent = items.join(" · ");
  },

  // Pause/play and speed buttons all need to agree on which one is
  // "active", so every path that changes the speed goes through this one
  // function to update both the clock and the buttons together.
  setSpeed(speed) {
    Clock.setSpeed(speed);
    document.getElementById("pause-btn").textContent = speed === 0 ? "Play" : "Pause";
    document.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.speed) === speed && speed !== 0);
    });
  },

  // A fresh start is a fresh page with the save thrown away.
  startOver() {
    SaveGame.discarded = true;
    SaveGame.clear();
    location.reload();
  },

  attachGameOver() {
    document.getElementById("restart-btn").addEventListener("click", () => this.startOver());
  },

  attachSaveControls() {
    const saveBtn = document.getElementById("save-btn");
    saveBtn.addEventListener("click", () => {
      const ok = SaveGame.save();
      saveBtn.textContent = ok ? "Saved" : "Can't save";
      saveBtn.classList.toggle("saved", ok);
      setTimeout(() => {
        saveBtn.textContent = "Save";
        saveBtn.classList.remove("saved");
      }, 1500);
    });
    // "New game" asks first, on the page itself: the browser's own
    // confirm() is silently refused where the game is embedded in a
    // sandboxed frame, which made the button do nothing.
    const ask = document.getElementById("newgame");
    document.getElementById("new-btn").addEventListener("click", () => {
      ask.classList.add("shown");
      document.getElementById("newgame-no").focus(); // Space or Enter keeps playing
    });
    document.getElementById("newgame-no").addEventListener("click", () => ask.classList.remove("shown"));
    document.getElementById("newgame-yes").addEventListener("click", () => this.startOver());
  },

  // The Save file panel: copy the tower out as text or a file (to keep, or
  // to send to someone who can load it and look), or load one in. The
  // game pauses while it's open (and the game's keys are off; Esc closes
  // it). In the claude.ai artifact a file is offered through the page's
  // downloads capability, which asks before saving; opened straight from
  // disk, an ordinary browser download.
  attachSaveFile() {
    const panel = document.getElementById("savefile");
    const text = document.getElementById("savefile-text");
    const note = document.getElementById("savefile-note");
    const picker = document.getElementById("savefile-picker");
    let speedBefore = 1;
    const say = (message, isError = false) => {
      note.textContent = message;
      note.classList.toggle("error", isError);
    };

    document.getElementById("savefile-btn").addEventListener("click", () => {
      speedBefore = Clock.speed;
      this.setSpeed(0);
      text.value = SaveGame.exportText();
      say("This is your tower as it is right now. Copy it or download it to keep it or send it. To play a save from somewhere else, paste it in here (or open its file) and press Load.");
      document.getElementById("savefile-old").hidden = SaveGame.unloadableText() === null;
      panel.classList.add("shown");
      // Keys go to the panel, not the Save file button left behind it
      // (Space would press that again).
      document.getElementById("savefile-close").focus();
    });

    // A save that couldn't be loaded when the game opened (see main.js),
    // to copy out and keep, or send.
    document.getElementById("savefile-old").addEventListener("click", () => {
      text.value = SaveGame.unloadableText() || "";
      say("This is the save that couldn't be loaded when the game opened. Copy it or download it to keep it, or to send it (say, to Claude) to see what's wrong.");
    });
    document.getElementById("savefile-close").addEventListener("click", () => {
      panel.classList.remove("shown");
      this.setSpeed(speedBefore);
    });

    document.getElementById("savefile-copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text.value);
        say("Copied.");
        return;
      } catch (e) {
        // Embedded pages can be refused the clipboard; try the old way.
      }
      text.select();
      let copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (e) {
        copied = false;
      }
      say(copied ? "Copied." : "Couldn't copy here: the text is selected, so press Ctrl+C (or ⌘C) to copy it.", !copied);
    });

    document.getElementById("savefile-download").addEventListener("click", async () => {
      const filename = `tower-sim-day-${Clock.day + 1}.json`;
      let downloads = null;
      try {
        downloads = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
      } catch (e) {
        downloads = null; // not offered here: fall back to an ordinary download
      }
      if (downloads) {
        try {
          await downloads.save({ filename, data: text.value });
          say(`Saved as ${filename}.`);
        } catch (e) {
          if (e && e.code === "declined") say("Download cancelled.");
          else say("Couldn't download here. Use Copy instead.", true);
        }
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text.value], { type: "application/json" }));
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      say(`Downloading ${filename}. If nothing appears, use Copy instead.`);
    });

    document.getElementById("savefile-open").addEventListener("click", () => picker.click());
    picker.addEventListener("change", async () => {
      const file = picker.files[0];
      picker.value = ""; // so picking the same file again still counts
      if (!file) return;
      text.value = await file.text();
      say(`Opened ${file.name}. Press Load to play it instead of this tower.`);
    });

    document.getElementById("savefile-load").addEventListener("click", () => {
      const result = SaveGame.importText(text.value);
      if (!result.ok) {
        say(result.reason, true);
        return;
      }
      if (!result.inPlace) return; // the page is reloading into it
      // Loaded on this page, as a fresh page would: paused, nothing in hand.
      panel.classList.remove("shown");
      this.setSpeed(0);
      this.selectTool(null);
      Pointer.dragging = false;
      const note = SaveGame.refundNote ? ` ${SaveGame.refundNote}` : "";
      this.announce(`Loaded.${note} Your browser won't let the game keep a save here, so this tower lasts only while the page is open: use Save file to keep a copy. Press Play (or space) to carry on.`);
    });
  },

  // The rent panel: a studio's, condo's or hotel room's four rent levels
  // (rooms.js: RENT_LEVELS), opened by clicking or tapping the room with
  // no tool picked (input.js). Picking a level sets it on this room at
  // once; "Set for this floor" gives every studio, condo and hotel room on
  // its floor the same level. The game keeps running behind it.
  // A car park opens the same panel, with who parks there, visitors or
  // residents (parking.js), in place of the rent levels, and the ground-floor
  // lobby opens it to hold a Makers' Market (market.js).
  panelRoom: null,

  openRoomPanel(room) {
    this.panelRoom = room;
    document.getElementById("decorbar").classList.remove("shown");
    const panel = document.getElementById("roompanel");
    // Just above the toolbar, whose height depends on the window's width.
    const toolbarTop = document.getElementById("toolbar").getBoundingClientRect().top;
    panel.style.bottom = `${Math.max(8, window.innerHeight - toolbarTop + 8)}px`;
    panel.classList.add("shown");
    document.getElementById("roompanel-floor").hidden = room.type === "lobby"; // nothing there to set for a floor
    this.updateRoomPanel(true);
  },

  closeRoomPanel() {
    this.panelRoom = null;
    document.getElementById("roompanel").classList.remove("shown");
  },

  // Called every frame (render.js), so the panel follows the room: its
  // status, and closing if it's demolished. `rebuild` redoes the buttons.
  updateRoomPanel(rebuild = false) {
    const room = this.panelRoom;
    if (!room) return;
    if (!World.rooms.includes(room)) {
      this.closeRoomPanel();
      return;
    }
    const type = ROOM_TYPES[room.type];
    const role = type.role;
    document.getElementById("roompanel-title").textContent = `${type.name} on ${floorLabel(room.floor)}`;
    if (room.type === "parking") {
      this.updateParkingPanel(room, rebuild);
      return;
    }
    if (room.type === "lobby") {
      this.updateMarketPanel(room, rebuild);
      return;
    }
    const terms = this.describeRent(room);
    const base = role === "maker" ? `rent ${World.formatMoney(type.rentPerWeek)}/wk, moves out`
      : role === "resident" ? `sells for ${World.formatMoney(type.salePrice)}, moves out`
        : `${World.formatMoney(type.ratePerNight)}/night, guests leave early`;
    const note = role === "resident" ? "A new level sets the price of the next sale; owners keep what they paid."
      : role === "guest" ? "A new level applies from the next booking."
        : "A new level applies at once, to the makers there now.";
    document.getElementById("roompanel-terms").textContent =
      `At Normal: ${base} at stress ${RENT_LEVELS.normal.line}. ${terms.length ? `${terms.join(". ")}. ` : ""}${note}`;
    if (!rebuild && this._panelLevel === rentLevel(room)) return;
    this._panelLevel = rentLevel(room);
    this.setPanelButtons("Every studio, condo and hotel room on this floor gets this room's level", Object.entries(RENT_LEVELS).map(([key, level]) => {
      const fills = level.letSpeed === 1 ? "" : level.letSpeed > 1 ? ` · fills ${level.letSpeed}× as fast` : " · fills half as fast";
      return {
        key,
        active: key === rentLevel(room),
        text: `${level.name} · ${Math.round(level.factor * 100)}%`,
        small: `${role === "guest" ? "leave early" : "moves out"} at ${level.line}${fills}`,
        pick: () => Economy.setRentLevel(room, key),
      };
    }));
  },

  // The panel's choices, and what "Set for this floor" would do with the
  // one picked.
  setPanelButtons(floorTitle, choices) {
    document.getElementById("roompanel-floor").title = floorTitle;
    const levels = document.querySelector("#roompanel .levels");
    levels.textContent = "";
    for (const { key, active, text, small, pick } of choices) {
      const button = document.createElement("button");
      button.dataset.level = key;
      button.classList.toggle("active", active);
      button.textContent = text;
      const note = document.createElement("small");
      note.textContent = small;
      button.appendChild(note);
      button.addEventListener("click", () => {
        pick();
        this.updateRoomPanel(true);
      });
      levels.appendChild(button);
    }
  },

  // The panel for a car park: who it's for.
  updateParkingPanel(room, rebuild) {
    const { condos, short } = Parking.shortage();
    const need = !condos ? "No condos are sold yet." : short ? `${Parking.shortageLabel()}.` : "Every sold condo has one.";
    const when = Parking.expected() ? "Owners expect one, and are a little more stressed each night without it."
      : `Owners will expect one ${Parking.expectedWhen()}.`;
    document.getElementById("roompanel-terms").textContent =
      `${Parking.takenLabel(room)}. Each sold condo wants one space. ${need} ${when}`;
    const use = room.forResidents ? "residents" : "visitors";
    if (!rebuild && this._panelLevel === use) return;
    this._panelLevel = use;
    this.setPanelButtons("Every car park on this floor is for the same people as this one", [
      { key: "visitors", active: use === "visitors", text: "Visitors", small: "drivers come to shop and eat", pick: () => Parking.setForResidents(room, false) },
      { key: "residents", active: use === "residents", text: "Residents", small: "one space per sold condo, no drivers", pick: () => Parking.setForResidents(room, true) },
    ]);
  },

  // The panel for the lobby: a Makers' Market along this stretch of it. The
  // buttons are only redone when what they say changes, so a click isn't
  // lost to the figures ticking over.
  updateMarketPanel(room, rebuild) {
    const { text, choices } = Market.panel(room);
    document.getElementById("roompanel-terms").textContent = text;
    const now = choices.map((c) => `${c.text}:${c.active}`).join("|");
    if (!rebuild && this._panelLevel === now) return;
    this._panelLevel = now;
    this.setPanelButtons("", choices);
  },

  attachRoomPanel() {
    document.getElementById("roompanel-close").addEventListener("click", () => this.closeRoomPanel());
    document.getElementById("roompanel-floor").addEventListener("click", () => {
      const room = this.panelRoom;
      if (!room) return;
      if (room.type === "parking") {
        const carParks = World.rooms.filter((r) => r.floor === room.floor && r.type === "parking");
        for (const r of carParks) Parking.setForResidents(r, !!room.forResidents);
        this.showHint(null);
        document.getElementById("hint").textContent =
          `${carParks.length} car park${carParks.length === 1 ? "" : "s"} on ${floorLabel(room.floor)} set to ${room.forResidents ? "Residents" : "Visitors"}`;
        this.updateRoomPanel(true);
        return;
      }
      const level = rentLevel(room);
      const rooms = World.rooms.filter((r) => r.floor === room.floor && hasRentLevel(r));
      for (const r of rooms) Economy.setRentLevel(r, level);
      this.showHint(null);
      document.getElementById("hint").textContent =
        `${rooms.length} room${rooms.length === 1 ? "" : "s"} on ${floorLabel(room.floor)} set to ${RENT_LEVELS[level].name} (${Math.round(RENT_LEVELS[level].factor * 100)}%)`;
      this.updateRoomPanel(true);
    });
  },

  attachClockControls() {
    const pauseBtn = document.getElementById("pause-btn");
    pauseBtn.addEventListener("click", () => {
      Clock.togglePause();
      this.setSpeed(Clock.speed);
    });

    document.querySelectorAll(".speed-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.setSpeed(Number(btn.dataset.speed)));
    });

    window.addEventListener("keydown", (e) => {
      if (Economy.bankrupt) return;
      if (dialogOpen()) {
        // Keys belong to the dialog (Space presses its focused button, as
        // usual), and Esc closes it the way its own close button would.
        if (e.key === "Escape") {
          const close = document.querySelector("#savefile.shown #savefile-close, #newgame.shown #newgame-no");
          if (close) close.click();
        }
        return;
      }
      if (isTyping(e)) return;
      if (e.key === " ") {
        e.preventDefault();
        if (e.repeat) return; // holding Space would flick pause on and off
        Clock.togglePause();
        this.setSpeed(Clock.speed);
      } else if (e.key === "1") {
        this.setSpeed(1);
      } else if (e.key === "3") {
        this.setSpeed(3);
      } else if (e.key === "Escape") {
        this.selectTool(null);
        this.closeRoomPanel();
      }
    });
  },

  attachToolbar() {
    document.querySelectorAll("#toolbar button[data-tool], #decorbar button[data-tool]").forEach((button) => {
      // Clicking the picked tool again puts it down.
      button.addEventListener("click", () => {
        const tool = button.dataset.tool;
        this.selectTool(Tool.current === tool ? null : tool);
      });
    });
    // Decor opens (or closes) the row of decorations above the toolbar.
    // Picking one closes it again, and the Decor button stays lit while
    // one's in hand.
    const bar = document.getElementById("decorbar");
    const place = () => {
      const toolbarTop = document.getElementById("toolbar").getBoundingClientRect().top;
      bar.style.bottom = `${window.innerHeight - toolbarTop + 6}px`;
    };
    document.getElementById("decor-btn").addEventListener("click", () => {
      if (bar.classList.contains("shown")) {
        bar.classList.remove("shown");
        return;
      }
      this.closeRoomPanel();
      place();
      bar.classList.add("shown");
    });
    // The toolbar re-wraps when the window changes size.
    window.addEventListener("resize", () => {
      if (bar.classList.contains("shown")) place();
    });
  },

  // Pick a tool (or put it down, with null) and light up its button. The
  // rent panel is for looking, so picking a tool closes it.
  selectTool(tool) {
    if (tool) this.closeRoomPanel();
    Tool.current = tool;
    document.querySelectorAll("#toolbar button[data-tool], #decorbar button[data-tool]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tool === tool);
    });
    const decoration = !!tool && !!ROOM_TYPES[tool] && !!ROOM_TYPES[tool].decoration;
    document.getElementById("decor-btn").classList.toggle("active", decoration);
    document.getElementById("decorbar").classList.remove("shown");
    this.showHint(null);
  },
};

// "1F" for the ground floor, "B1" for the first basement, as drawn beside
// the tower.
function floorLabel(floor) {
  return floor >= 0 ? `${floor + 1}F` : `B${-floor}`;
}
