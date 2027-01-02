// The Movie Theatre (4★; docs/cinema-plan.md): 24 tiles wide, and the first
// room two floors tall (rooms.js: `floors`).
//
// It goes where an Arcade does: in a basement, or with its lower floor on one of
// the first floors above a lobby or sky lobby (arcade.js: refusal). The way in is
// on its lower floor. It can't straddle the ground floor, and needs floor built
// and nothing in the way on both of its floors (World.canPlaceRoom).
//
// It's dark and closed for now: it has no films to show, so nobody comes. It
// still costs its upkeep every midnight (economy.js), as an Arcade with no
// visitors does. The showings are the next slice of the plan, and will go here.
//
// It's soundproofed: it makes no noise, and, as noise only travels between rooms
// that touch, none gets past it either (stress.js). No incident happens in it, and
// with nobody living or working there, smoke and leaks pass it by.
//
// It keeps nothing of its own in a save. People walk past it on both floors, as
// they do any room.

const MovieTheatres = {
  // While aiming one: what it costs, and that it doesn't do anything yet, before
  // it's paid for.
  describePlan(spot) {
    const { name, cost, floors, upkeepPerDay } = ROOM_TYPES.movieTheatre;
    return `${name}: ${World.formatMoney(cost)} · ${floorsLabel(spot.floor, spot.floor + floors - 1)}, with the way in on ${floorLabel(spot.floor)} · ` +
      `${World.formatMoney(upkeepPerDay)} a day to run · no films are showing yet, so it will be dark and closed for now`;
  },

  describe(theatre) {
    const { name, upkeepPerDay } = ROOM_TYPES.movieTheatre;
    return [
      `${name} on ${floorsLabel(theatre.floor, topFloor(theatre))}`,
      "dark and closed for now: no films are showing yet",
      `the way in is on ${floorLabel(theatre.floor)}`,
      `${World.formatMoney(upkeepPerDay)} a day to run`,
      "soundproofed, so no noise",
    ].join(" · ");
  },

  warnings(theatre) {
    return Routing.isReachable(theatre) ? [] : [`! ${UI.unreachableAdvice(theatre)}`];
  },

  // With the Demolish tool on either floor: it all goes.
  demolishNote(theatre) {
    return `Demolish the whole ${ROOM_TYPES.movieTheatre.name}, both floors: ${World.formatMoney(roomRefund(theatre))} back`;
  },
};
