// Amenities: rooms that help people rest (docs/amenities-plan.md). The
// Residents' Lounge (4★) is for the residents of condos, and the Makers'
// Common Room (3★) for the makers of studios.
//
// Both follow one rule. Each reaches its own floor and the `reach` floors
// above and below (rooms.js: 3), all the way along, as a Security office
// does. People whose own room is in reach rest faster while they're in it
// and in peace: residents at home half as fast again, and makers at work
// twice as fast (`restBonus`). That's all. Nobody makes a trip to one, since
// that would be one more elevator ride, and it has no staff, only upkeep
// (economy.js). So it's a comfort, and doesn't stand in for good elevators.
//
// It changes how fast people rest and nothing else (stress.js), so the rest
// of the rules about resting still hold. Someone hearing noise isn't resting,
// so it does nothing for them. Someone hurt can't rest below HURT_STRESS until
// they've recovered. Nobody away from their room gets any more from it, and
// nor does anyone with a fire, a leak or an accident in their room right now.
//
// Two in reach count once. Planters beside a room help too, a person for each
// tile (decorations.js), and anything else that helps people rest should be
// added in restBonus() below. Bonuses add up rather than multiply, and stop at
// MAX_REST_BONUS, so no pile of them can make up for bad elevators.
//
// What's in reach only changes when the building does, so it's worked out
// then (World.version) and kept. Nothing here is saved: it all follows from
// where the rooms are.

const MAX_REST_BONUS = 1; // rest is never more than twice as fast, whatever helps (to be tuned)

const Amenities = {
  _version: -1,
  _floors: new Map(), // amenity type -> the floors its rooms reach, between them

  // The kind of amenity that helps the people of this room ("lounge" for a
  // condo, "commonRoom" for a studio), or null if none does.
  kindFor(room) {
    const { role } = ROOM_TYPES[room.type];
    return role === "resident" ? "lounge" : role === "maker" ? "commonRoom" : null;
  },

  // Does this amenity's reach take in this room's floor?
  covers(amenity, room) {
    return Math.abs(amenity.floor - room.floor) <= ROOM_TYPES[amenity.type].reach;
  },

  // Is there one of the right kind in reach of this condo or studio?
  isInReach(room) {
    if (this._version !== World.version) {
      this._version = World.version;
      this._floors = new Map();
      for (const { type, floor } of World.rooms) {
        const { helps, reach } = ROOM_TYPES[type];
        if (!helps) continue;
        if (!this._floors.has(type)) this._floors.set(type, new Set());
        for (let f = floor - reach; f <= floor + reach; f++) this._floors.get(type).add(f);
      }
    }
    const floors = this._floors.get(this.kindFor(room));
    return !!floors && floors.has(room.floor);
  },

  // How much faster the people of this room rest while they're in it: 0 for
  // no faster, 0.5 for half as fast again. With a `person`, theirs, including
  // a planter's tile if they have one.
  restBonus(room, person) {
    let bonus = this.isInReach(room) ? ROOM_TYPES[this.kindFor(room)].restBonus : 0;
    if (person && Decorations.hasPlanter(person)) bonus += PLANTER_REST_BONUS;
    return Math.min(MAX_REST_BONUS, bonus);
  },

  // --- For tooltips ---

  // The condos (or studios) an amenity of this kind on this floor reaches,
  // and how many of those another one reaches already.
  roomsReached(amenity) {
    const rooms = World.rooms.filter((room) => this.kindFor(room) === amenity.type && this.covers(amenity, room));
    const others = World.rooms.filter((other) => other !== amenity && other.type === amenity.type);
    return { rooms, shared: rooms.filter((room) => others.some((other) => this.covers(other, room))).length };
  },

  // "reaches 3F–9F: 24 condos (2 empty)", for one that's built or about to
  // be ({ type, floor } is enough).
  describeReach(amenity) {
    const { helps } = ROOM_TYPES[amenity.type];
    const { rooms } = this.roomsReached(amenity);
    const what = helps === "resident" ? "condo" : "studio";
    const empty = rooms.filter((room) => room.status !== "occupied").length;
    return `reaches ${Security.coverageLabel(amenity)}: ${rooms.length} ${what}${rooms.length === 1 ? "" : "s"}${empty ? ` (${empty} empty)` : ""}`;
  },

  // What one does, and what it costs to run.
  describe(amenity) {
    const { name, restBonus, helps, upkeepPerDay } = ROOM_TYPES[amenity.type];
    const who = helps === "resident" ? "residents at home" : "makers at work";
    return `${name} · ${this.describeReach(amenity)} · ${who} there rest ${1 + restBonus}× as fast · ${World.formatMoney(upkeepPerDay)} a day to run · nobody has to visit it`;
  },

  // Why one helps nobody, or nobody new, if so; null otherwise.
  warning(amenity) {
    const { name, helps, reach } = ROOM_TYPES[amenity.type];
    const { rooms, shared } = this.roomsReached(amenity);
    const what = helps === "resident" ? "condos" : "studios";
    if (!rooms.length) return `No ${what} within ${reach} floors, so it helps nobody: it's for ${what} up to ${reach} floors above or below.`;
    if (shared === rooms.length) return `Another ${name} reaches all of these ${what} already, and two don't help twice. Put them further apart.`;
    return null;
  },

  // For a condo's or studio's tooltip, once the star that unlocks its
  // amenity is earned (or there's one in reach all the same). Null for any
  // other room.
  describeRoom(room) {
    const kind = this.kindFor(room);
    if (!kind) return null;
    const { name, restBonus, reach, unlocksAt } = ROOM_TYPES[kind];
    if (this.isInReach(room)) return `${name} in reach: rests ${1 + restBonus}× as fast ${kind === "lounge" ? "at home in peace" : "at work"}`;
    return Ratings.stars >= unlocksAt ? `no ${name} within ${reach} floors` : null;
  },
};
