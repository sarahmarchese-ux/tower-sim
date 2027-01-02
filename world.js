// The building itself: what floor tiles exist, what rooms and transit sit
// where, and how much money the player has. Nothing in here knows about
// pixels, the camera, or the mouse — it only works in grid units (tiles and
// floors) and answers yes/no questions like "can I build this?". That
// separation means we can test or change these rules without touching any
// drawing code.
//
// World also announces every change it makes ("a room was added", "an
// elevator was removed", ...) to anyone who subscribed. People and elevators
// listen for those announcements and react — World itself never has to know
// they exist. Every change to the building's layout also bumps `version`, a
// counter other modules can compare against to know when something they
// cached (like a route) might be out of date.

const World = {
  money: STARTING_MONEY,
  floors: new Map(), // floor number -> Set of built tile indices
  rooms: [], // { id, type: "sewing", floor: 0, tileStart: 3, status: "vacant" } (+ width and paid, if it can be any size; `floor` is the lowest, if it's taller than one)
  transit: [], // { id, kind: "stairs" | "elevator" | "expressElevator" | "staffLift", tileStart, floorBottom, floorTop }
  version: 0,
  nextId: 1,
  listeners: [],
  _stopsVersion: -1,
  _stops: new Map(), // transit id -> the floors it serves; see stopFloors

  subscribe(listener) {
    this.listeners.push(listener);
  },

  emit(event, payload, { layout = true } = {}) {
    if (layout) this.version++;
    for (const listener of this.listeners) listener(event, payload);
  },

  isFloorBuilt(floor, tile) {
    const tiles = this.floors.get(floor);
    return !!tiles && tiles.has(tile);
  },

  // How many floors high the tower stands: the number of its highest built
  // floor, as labelled beside it (ground is 1F, so 25F is 25 floors high).
  // Basements don't count, and nor does a floor demolished to its last tile.
  height() {
    let highest = -1;
    for (const [floor, tiles] of this.floors) {
      if (tiles.size > 0 && floor > highest) highest = floor;
    }
    return highest + 1;
  },

  // The floors stairs or a lift like this would serve, lowest first: every
  // floor it spans, except for an express elevator (`lobbyStopsOnly`). That
  // stops where lobby or sky lobby lies under its whole width, so its doors
  // open onto lobby, and at its lowest floor if that's a basement, for the
  // car parks. (Checked tile by tile, not for one lobby under it all: saves
  // from before lobbies joined up can have two side by side.)
  stopsFor(kind, tileStart, floorBottom, floorTop) {
    const type = TRANSIT_TYPES[kind];
    const floors = [];
    for (let floor = floorBottom; floor <= floorTop; floor++) floors.push(floor);
    if (!type.lobbyStopsOnly) return floors;
    const lobbies = this.rooms.filter((room) => room.type === "lobby" || room.type === "skyLobby");
    const lobbyAt = (floor, tile) => lobbies.some((room) => room.floor === floor && tile >= room.tileStart && tile < room.tileStart + roomWidth(room));
    const allLobby = (floor) => {
      for (let tile = tileStart; tile < tileStart + type.width; tile++) if (!lobbyAt(floor, tile)) return false;
      return true;
    };
    return floors.filter((floor) => (floor === floorBottom && floor < 0) || allLobby(floor));
  },

  // The same, for stairs or a lift that's built. An express elevator's
  // stops follow the lobbies as they're drawn, so they're worked out afresh
  // whenever the building changes, and kept until then, since every route
  // planned asks.
  stopFloors(transit) {
    if (this._stopsVersion !== this.version) {
      this._stops = new Map();
      this._stopsVersion = this.version;
    }
    let stops = this._stops.get(transit.id);
    if (!stops) {
      stops = this.stopsFor(transit.kind, transit.tileStart, transit.floorBottom, transit.floorTop);
      this._stops.set(transit.id, stops);
    }
    return stops;
  },

  // The room (if any) whose footprint covers this tile on this floor: any of
  // its floors, for one more than a floor tall.
  roomAt(floor, tile) {
    return this.rooms.find((room) => {
      const width = roomWidth(room);
      return (
        isOnFloor(room, floor) &&
        tile >= room.tileStart &&
        tile < room.tileStart + width
      );
    });
  },

  // Every stairs or elevator shaft taking up this tile on this floor.
  // Stairs take up only the floor they start on: the flight climbs within
  // that floor's height and lets you off on the floor above, so that floor
  // stays free (for a room, or the next set of stairs stacked on top).
  transitsAt(floor, tile) {
    return this.transit.filter((t) => {
      const width = TRANSIT_TYPES[t.kind].width;
      const top = t.kind === "stairs" ? t.floorBottom : t.floorTop;
      return (
        floor >= t.floorBottom &&
        floor <= top &&
        tile >= t.tileStart &&
        tile < t.tileStart + width
      );
    });
  },

  // Stairs whose top landing is this tile, on the floor above the flight.
  stairsLandingAt(floor, tile) {
    return this.transit.find(
      (t) =>
        t.kind === "stairs" &&
        t.floorTop === floor &&
        tile >= t.tileStart &&
        tile < t.tileStart + TRANSIT_TYPES.stairs.width,
    );
  },

  // The stairs or elevator shaft (if any) taking up this tile on this floor.
  transitAt(floor, tile) {
    return this.transitsAt(floor, tile)[0];
  },

  // Only tiles that aren't already built cost money — re-dragging over
  // existing floor is free, which makes the drag gesture forgiving to use.
  // Below ground, each tile is dug out, for more (rooms.js: floorTileCost).
  floorRunCost(floor, tileStart, tileEnd) {
    let newTiles = 0;
    for (let tile = tileStart; tile <= tileEnd; tile++) {
      if (!this.isFloorBuilt(floor, tile)) newTiles++;
    }
    return newTiles * floorTileCost(floor);
  },

  // Like canPlaceRoom, for a drag of floor. Basements can only be dug from
  // 3★, and only so deep. (Floor already dug, in a save from before
  // basements had rules, can still be dragged over: it costs nothing.)
  canBuildFloorRun(floor, tileStart, tileEnd) {
    const cost = this.floorRunCost(floor, tileStart, tileEnd);
    if (floor < 0 && cost > 0) {
      if (Ratings.stars < BASEMENTS_AT_STARS) {
        return { ok: false, reason: `Basements unlock at ${BASEMENTS_AT_STARS}★: ${howToReach(starTarget(BASEMENTS_AT_STARS))}` };
      }
      if (floor < -BASEMENT_FLOORS) {
        return { ok: false, reason: `Basements go down to B${BASEMENT_FLOORS}` };
      }
    }
    if (cost > this.money) {
      return { ok: false, reason: floor < 0 ? "Not enough money to dig that floor" : "Not enough money to build that floor" };
    }
    return { ok: true, cost };
  },

  buildFloorRun(floor, tileStart, tileEnd) {
    const check = this.canBuildFloorRun(floor, tileStart, tileEnd);
    if (!check.ok) return check;
    const cost = check.cost;
    if (!this.floors.has(floor)) this.floors.set(floor, new Set());
    const tiles = this.floors.get(floor);
    for (let tile = tileStart; tile <= tileEnd; tile++) tiles.add(tile);
    this.money -= cost;
    this.emit("floorsChanged", { floor });
    return { ok: true };
  },

  // The first thing in the way of a room of this type on one floor, or null:
  // { kind: "unbuilt" }, { kind: "room", room } or { kind: "transit", transit }.
  inTheWay(type, floor, tileStart, width) {
    for (let tile = tileStart; tile < tileStart + width; tile++) {
      if (!this.isFloorBuilt(floor, tile)) return { kind: "unbuilt" };
      const room = this.roomAt(floor, tile);
      if (room) return { kind: "room", room };
      const transit = !type.allowsTransit && this.transitAt(floor, tile);
      if (transit) return { kind: "transit", transit };
    }
    return null;
  },

  // Why something can't go where a room is. A room more than one floor tall
  // says which floors it takes up, since from some of them it may not be plain
  // what's in the way; for any other, it's `usual`.
  overlapReason(room, usual) {
    if (roomFloors(room) === 1) return usual;
    return `The ${ROOM_TYPES[room.type].name} takes up ${floorsLabel(room.floor, topFloor(room))} here, and nothing can go through it: build to one side of it`;
  },

  // Why a room more than one floor tall can't have its lowest floor here, going
  // by the floors alone; null if it can. One in a basement has to be all of it
  // below ground, as the ground floor is kept for other things.
  tallRoomRefusal(type, floor) {
    const highest = floor + type.floors - 1;
    const deepest = floorLabel(-BASEMENT_FLOORS);
    const first = floorLabel(-type.floors); // the highest its lowest floor can be
    if (floor < -BASEMENT_FLOORS) {
      return `Its lower floor would be on ${floorLabel(floor)}, and basements go down to ${deepest}: put its lower floor on ${first} to ${deepest}`;
    }
    if (floor < 0 && highest >= 0) {
      return `The ${type.name} is ${type.floors} floors tall, so with its lower floor on ${floorLabel(floor)} its upper floor would be on the ground floor, which is kept for the lobby and shops: ` +
        `put its lower floor on ${first} to ${deepest}, digging there first if you need to`;
    }
    return null;
  },

  // The same, for what's in the way on each of its floors, lowest first
  // (`problems`, from inTheWay): which floor is the trouble, and what to do.
  tallRoomReason(type, floor, problems) {
    const at = problems.findIndex((problem) => problem);
    const { kind, room, transit } = problems[at];
    const all = floorsLabel(floor, floor + problems.length - 1);
    if (kind === "unbuilt") {
      const both = problems.every((problem) => problem && problem.kind === kind);
      const which = both ? `Both its floors, ${all}, need` : `Its ${at ? "upper" : "lower"} floor, ${floorLabel(floor + at)}, needs`;
      return `${which} floor built under all ${type.width} tiles: drag Floor along ${both ? all : floorLabel(floor + at)} first`;
    }
    const name = room ? ROOM_TYPES[room.type].name : TRANSIT_TYPES[transit.kind].name;
    const what = transit && transit.kind === "stairs" ? "stairs" : `${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}`;
    return `Its ${at ? "upper" : "lower"} floor, ${floorLabel(floor + at)}, overlaps ${what}: ` +
      `it needs ${type.width} clear tiles on ${all}, so aim to one side, or demolish what's in the way`;
  },

  // Checked both before placing (to charge money) and every frame while
  // hovering (to color the preview green or red) — kept as one function so
  // the rules can never drift between "what we check" and "what we allow".
  // A room that can be any size (`sized`: the lobby, a car park, a planter
  // strip) is as wide as `width` says; anything else is its type's width.
  canPlaceRoom(typeKey, floor, tileStart, width) {
    const type = ROOM_TYPES[typeKey];
    if (!type) return { ok: false, reason: "Unknown room type" };
    if (!type.sized || width === undefined) width = type.width;
    if (type.bayWidth && (width < type.bayWidth || width % type.bayWidth !== 0)) {
      return { ok: false, reason: `${type.name} is built in bays of ${type.bayWidth} tiles` };
    }
    if (!(width >= 1)) return { ok: false, reason: "Drag along the floor to build it" };

    // New room types are the reward for each star (ratings.js).
    if (type.unlocksAt && Ratings.stars < type.unlocksAt) {
      const target = starTarget(type.unlocksAt);
      const how = target ? `: ${howToReach(target)}` : "";
      return { ok: false, reason: `${type.plural || `${type.name}s`} unlock at ${type.unlocksAt}★${how}` };
    }

    // A Rooftop Garden goes on the highest built floor, bare floor included,
    // and never on the ground floor. (This says more than the ground floor's
    // and basements' own refusals, so it comes before them.)
    const top = this.height() - 1;
    if (type.openSky && (floor !== top || floor < 1)) {
      const where = top >= 1 ? `on the top floor, ${floorLabel(top)}` : "on 2F or higher: build a floor above the ground floor first";
      return { ok: false, reason: `The ${type.name} needs open sky: build it ${where}` };
    }

    // An Arcade or Movie Theatre stays close to a lobby, or below ground. (This
    // says where, so it comes before the others.)
    const noLobby = type.aboveLobby && Arcades.refusal(floor, typeKey);
    if (noLobby) return { ok: false, reason: noLobby };
    const tooTall = type.floors > 1 && this.tallRoomRefusal(type, floor);
    if (tooTall) return { ok: false, reason: tooTall };

    if (type.groundOnly && floor !== 0) {
      return { ok: false, reason: "The lobby has to be on the ground floor" };
    }
    if (type.ground === false && floor === 0) {
      return { ok: false, reason: `The ground floor is for the lobby, shops, cafés, restaurants and Snack Bars: build ${type.plural || `${type.name}s`} on 2F or higher` };
    }
    // Counted as the floors are labelled, so 15F, not the 15th above it.
    if (type.everyFloors && (floor < 0 || (floor + 1) % type.everyFloors !== 0)) {
      const n = type.everyFloors;
      return { ok: false, reason: `${type.plural} go on every ${n}th floor (${n}F, ${2 * n}F, ${3 * n}F…)` };
    }
    if (type.basementOnly && floor >= 0) {
      return { ok: false, reason: `${type.name} goes underground: build it on a basement floor` };
    }
    if (type.underground === false && floor < 0) {
      if (type.decoration) return { ok: false, reason: "Decorations go above ground, not in basements" };
      if (typeKey === "clinic" || type.helps) return { ok: false, reason: `${type.plural || `${type.name}s`} go above ground: build one on 2F or higher` };
      return { ok: false, reason: "Studios, condos and hotel rooms need daylight: they can't go underground" };
    }

    const tileEnd = tileStart + width - 1;
    const problems = [];
    for (let up = 0; up < (type.floors ?? 1); up++) problems.push(this.inTheWay(type, floor + up, tileStart, width));
    const problem = problems.find((p) => p);
    if (problem && type.floors > 1) return { ok: false, reason: this.tallRoomReason(type, floor, problems) };
    if (problem) {
      const reason = problem.kind === "unbuilt" ? "Build the floor here first"
        : problem.kind === "room" ? this.overlapReason(problem.room, "Overlaps another room") : "Overlaps stairs or an elevator";
      return { ok: false, reason };
    }

    const cost = sizedCost(typeKey, width);
    if (cost > this.money) {
      if (type.floors > 1) {
        return { ok: false, reason: `Not enough money: the ${type.name} costs ${this.formatMoney(cost)}, so you need ${this.formatMoney(Math.ceil(cost - this.money))} more` };
      }
      return { ok: false, reason: "Not enough money" };
    }

    return { ok: true, tileEnd, width, cost };
  },

  // Occupancy changes go through here so they're announced like any other
  // change. They don't move any walls, so they leave `version` alone: that
  // would throw away every cached route each time someone moved in, which
  // stutters a big tower while it fills.
  setRoomStatus(room, status) {
    room.status = status;
    this.emit("roomStatusChanged", room, { layout: false });
  },

  placeRoom(typeKey, floor, tileStart, width) {
    const check = this.canPlaceRoom(typeKey, floor, tileStart, width);
    if (!check.ok) return check;
    // Rooms with tenants start empty; economy.js moves people in later and
    // updates `status` ("vacant" -> "movingIn" -> "occupied"). The lobby has
    // no tenants, so it has no status.
    const hasTenants = ROOM_TYPES[typeKey].tenants > 0;
    this.money -= check.cost;
    if (ROOM_TYPES[typeKey].joins && this.joinRoom(typeKey, floor, tileStart, check)) return { ok: true };
    const room = { id: this.nextId++, type: typeKey, floor, tileStart, status: hasTenants ? "vacant" : null };
    if (ROOM_TYPES[typeKey].sized) {
      room.width = check.width;
      room.paid = check.cost;
    }
    this.rooms.push(room);
    this.emit("roomAdded", room);
    return { ok: true };
  },

  // A lobby drawn touching another lobby (on either side, or between two)
  // becomes part of it, rather than a separate room: the one on the left
  // (or else the right) grows to cover the lot, and one on the other side,
  // if any, is folded in. Returns whether there was one to join.
  joinRoom(typeKey, floor, tileStart, check) {
    const left = this.roomAt(floor, tileStart - 1);
    const right = this.roomAt(floor, check.tileEnd + 1);
    const joinLeft = left && left.type === typeKey ? left : null;
    const joinRight = right && right.type === typeKey ? right : null;
    const room = joinLeft || joinRight;
    if (!room) return false;
    const start = joinLeft ? joinLeft.tileStart : tileStart;
    const end = joinRight ? joinRight.tileStart + roomWidth(joinRight) - 1 : check.tileEnd;
    let paid = roomCost(room) + check.cost;
    if (joinLeft && joinRight) {
      paid += roomCost(joinRight);
      this.rooms = this.rooms.filter((r) => r !== joinRight);
    }
    room.tileStart = start;
    room.width = end - start + 1;
    room.paid = paid;
    this.emit("roomResized", room);
    // Anyone heading for the lobby that was folded in goes to this one.
    if (joinLeft && joinRight) this.emit("roomRemoved", joinRight);
    return true;
  },

  // Same idea as canPlaceRoom, for a stairway or a lift shaft (an
  // elevator, an express or a staff lift) covering every floor from floorBottom to
  // floorTop.
  canPlaceTransit(kind, tileStart, floorBottom, floorTop) {
    const type = TRANSIT_TYPES[kind];
    if (!type) return { ok: false, reason: "Unknown transit type" };

    if (type.unlocksAt && Ratings.stars < type.unlocksAt) {
      const target = starTarget(type.unlocksAt);
      const how = target ? `: ${howToReach(target)}` : "";
      return { ok: false, reason: `${type.plural} unlock at ${type.unlocksAt}★${how}` };
    }
    const floorCount = floorTop - floorBottom + 1;
    if (kind === "stairs" && floorCount !== 2) {
      return { ok: false, reason: "Stairs join two neighbouring floors" };
    }
    const what = type.staffOnly ? "the lift" : `the ${type.name.toLowerCase()}`;
    if (isLift(kind) && floorCount < 2) {
      return { ok: false, reason: `Drag up or down so ${what} spans at least 2 floors` };
    }
    if (isLift(kind) && floorCount > type.maxFloors) {
      return { ok: false, reason: `${what[0].toUpperCase()}${what.slice(1)} can span at most ${type.maxFloors} floors` };
    }

    for (let floor = floorBottom; floor <= floorTop; floor++) {
      for (let tile = tileStart; tile < tileStart + type.width; tile++) {
        if (!this.isFloorBuilt(floor, tile)) {
          return { ok: false, reason: "Build floor on every level it passes through first" };
        }
        // Stairs only take up their bottom floor (see transitsAt); the
        // floor above just needs to be built for people to step off onto.
        const occupies = kind !== "stairs" || floor === floorBottom;
        if (!occupies) continue;
        const room = this.roomAt(floor, tile);
        if (room && !ROOM_TYPES[room.type].allowsTransit) {
          return { ok: false, reason: this.overlapReason(room, "Overlaps a room (only lobbies and decorations can share space)") };
        }
        if (this.transitAt(floor, tile)) {
          return { ok: false, reason: "Overlaps other stairs or an elevator" };
        }
      }
    }

    if (transitCost(kind, floorBottom, floorTop) > this.money) {
      return { ok: false, reason: "Not enough money" };
    }

    return { ok: true };
  },

  placeTransit(kind, tileStart, floorBottom, floorTop) {
    const check = this.canPlaceTransit(kind, tileStart, floorBottom, floorTop);
    if (!check.ok) return check;
    const transit = { id: this.nextId++, kind, tileStart, floorBottom, floorTop };
    this.transit.push(transit);
    this.money -= transitCost(kind, floorBottom, floorTop);
    this.emit("transitAdded", transit);
    return { ok: true };
  },

  // The lift shaft of this kind (an elevator, say; if any) in
  // this tile's column that a drag over floors floorLo..floorHi would
  // extend: one it overlaps or touches end to end.
  elevatorToExtend(tile, floorLo, floorHi, kind = "elevator") {
    return this.transit.find(
      (t) =>
        t.kind === kind &&
        tile >= t.tileStart &&
        tile < t.tileStart + TRANSIT_TYPES[kind].width &&
        floorLo <= t.floorTop + 1 &&
        floorHi >= t.floorBottom - 1,
    );
  },

  // Growing a shaft up or down to floorBottom..floorTop. Only the new
  // floors are checked and paid for (`costPerFloor` each); the
  // car and anyone riding or waiting carry on as before.
  canExtendElevator(t, floorBottom, floorTop) {
    const type = TRANSIT_TYPES[t.kind];
    const added = t.floorBottom - floorBottom + (floorTop - t.floorTop);
    if (added <= 0) return { ok: false, reason: "Drag up or down from the shaft's end to extend it" };
    if (floorTop - floorBottom + 1 > type.maxFloors) {
      return { ok: false, reason: `${t.kind === "elevator" ? "An elevator" : "A lift"} can span at most ${type.maxFloors} floors` };
    }
    for (let floor = floorBottom; floor <= floorTop; floor++) {
      if (floor >= t.floorBottom && floor <= t.floorTop) continue; // already shaft
      for (let tile = t.tileStart; tile < t.tileStart + type.width; tile++) {
        if (!this.isFloorBuilt(floor, tile)) {
          return { ok: false, reason: "Build floor on every level it passes through first" };
        }
        const room = this.roomAt(floor, tile);
        if (room && !ROOM_TYPES[room.type].allowsTransit) {
          return { ok: false, reason: this.overlapReason(room, "Overlaps a room (only lobbies and decorations can share space)") };
        }
        if (this.transitAt(floor, tile)) {
          return { ok: false, reason: "Overlaps other stairs or an elevator" };
        }
      }
    }
    if (added * type.costPerFloor > this.money) return { ok: false, reason: "Not enough money" };
    return { ok: true, cost: added * type.costPerFloor };
  },

  extendElevator(t, floorBottom, floorTop) {
    const check = this.canExtendElevator(t, floorBottom, floorTop);
    if (!check.ok) return check;
    t.floorBottom = floorBottom;
    t.floorTop = floorTop;
    this.money -= check.cost;
    this.emit("transitChanged", t);
    return { ok: true };
  },

  // Demolishing refunds half the build cost. Free would make floor tiles a
  // way to launder money (build, demolish, rebuild for no reason); charging
  // the full cost again would make misclicks too punishing. A sold condo
  // refunds nothing (see roomRefund in rooms.js).
  //
  // Whatever is drawn on top goes first: transit (drawn over the lobby),
  // then a room, then the bare floor tile. A lobby comes down a tile at a
  // time, as it went up (see removeRoomTile).
  demolishAt(floor, tile) {
    const transit = this.transitAt(floor, tile);
    if (transit) {
      this.transit = this.transit.filter((t) => t !== transit);
      this.money += transitCost(transit.kind, transit.floorBottom, transit.floorTop) / 2;
      this.emit("transitRemoved", transit);
      return { ok: true };
    }
    const room = this.roomAt(floor, tile);
    if (room && ROOM_TYPES[room.type].joins && roomWidth(room) > 1) {
      this.removeRoomTile(room, tile);
      return { ok: true };
    }
    if (room) {
      this.rooms = this.rooms.filter((r) => r !== room);
      this.money += roomRefund(room);
      this.emit("roomRemoved", room);
      return { ok: true };
    }
    if (this.isFloorBuilt(floor, tile)) {
      // Stairs take up only their bottom floor, but people step off onto
      // the floor above, so that landing has to stay.
      if (this.stairsLandingAt(floor, tile)) {
        return { ok: false, reason: "Stairs land here: demolish the stairs first" };
      }
      this.floors.get(floor).delete(tile);
      this.money += floorTileCost(floor) / 2;
      this.emit("floorsChanged", { floor });
      return { ok: true };
    }
    return { ok: false, reason: "Nothing here to demolish" };
  },

  // One tile of a lobby goes: one at either end shortens it, and one in
  // the middle cuts it in two. What it cost is shared out by the tile, so
  // the tile refunds half its share (nothing, for a lobby, which is free).
  removeRoomTile(room, tile) {
    const width = roomWidth(room);
    const perTile = roomCost(room) / width;
    const leftWidth = tile - room.tileStart;
    const rightWidth = width - leftWidth - 1;
    if (leftWidth > 0 && rightWidth > 0) {
      const right = { id: this.nextId++, type: room.type, floor: room.floor, tileStart: tile + 1, status: room.status };
      right.width = rightWidth;
      right.paid = perTile * rightWidth;
      this.rooms.push(right);
      this.emit("roomAdded", right);
    }
    if (leftWidth === 0) room.tileStart = tile + 1;
    room.width = leftWidth > 0 ? leftWidth : rightWidth;
    room.paid = perTile * room.width;
    this.money += perTile / 2;
    this.emit("roomResized", room);
  },

  formatMoney(amount) {
    const sign = amount < 0 ? "-" : "";
    return `${sign}$${Math.abs(Math.round(amount)).toLocaleString()}`;
  },
};


// "3F and 4F", or "3F–5F": the floors from one to another.
function floorsLabel(from, to) {
  if (from === to) return floorLabel(from);
  return `${floorLabel(from)}${to === from + 1 ? " and " : "–"}${floorLabel(to)}`;
}
