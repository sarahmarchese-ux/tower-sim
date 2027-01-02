// Restaurants (milestone 11): dinner for the tower's residents and hotel
// guests.
//
// A restaurant is a storefront (shops.js does its keeper, its till, its
// diners from outside and its weekly review). This file adds the residents
// and guests.
//
// Every resident and guest has their own dinner time (people.js:
// `dinnerAt`, `dinnerMinutes`). When it comes round and they're at home,
// they decide, once a day, whether to eat out tonight: about one night in
// four for a resident (one in two on Fridays and Saturdays), one in two
// for a guest. If they do, they go to the nearest restaurant that's open,
// has a seat, and isn't too far (MAX_DINNER_TRIP_COST, in the route
// planner's "tiles of walking"; a flight of stairs is 12, so that's about
// four flights with a short walk). Without one,
// they eat at home: unlike makers at lunch, nobody leaves the building for
// dinner, so a tower without a restaurant has quiet evenings.
//
// Someone who was playing at an Arcade when their dinner time came round has it
// when they're back, for that night only (`lateDinner`; arcade.js). So does
// someone back from the early showing at a Movie Theatre. Anyone off to the late one
// decides about dinner first, and has it instead if they're eating out
// (movietheatre.js).
//
// While it's serving dinner (every day, its `dinnerHours`), a restaurant
// is busy and noisy: it gives off its `noise` to the rooms around it
// (stress.js). The studios are empty by then, but residents and guests are
// home, so where it goes matters.

const MAX_DINNER_TRIP_COST = 100; // further than this, they eat at home
const RESTAURANT_SEATS = 40; // residents, guests and diners from outside at once
// The chance someone eats out tonight, by day of the week (Mon ... Sun).
const DINNER_CHANCE = {
  resident: [0.25, 0.25, 0.25, 0.25, 0.5, 0.5, 0.25],
  guest: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
};

const Restaurants = {
  // Every day in its dinner hours, while it's open.
  isServingDinner(room) {
    const [from, to] = ROOM_TYPES[room.type].dinnerHours;
    return Shops.isOpen(room) && Clock.hour >= from && Clock.hour < to;
  },

  // Called by people.js for a resident or guest at home: once their
  // dinner time has come, decide about tonight (if not decided already).
  planDinner(person, now) {
    const day = Math.floor(now / MINUTES_PER_DAY);
    if (person.dinnerDay === day || !this.isDinnerTime(person, now)) return;
    if (person.lateDinner && person.lateDinner.day === day) person.lateDinner.at = now - day * MINUTES_PER_DAY; // from when they're home
    this.decideTonight(person, day);
  },

  // Are they eating out tonight, and where? (movietheatre.js asks early, for
  // someone off to a film that would take up their dinner time.)
  decideTonight(person, day) {
    person.dinnerDay = day;
    person.dinnerRoom = Math.random() < DINNER_CHANCE[person.role][day % 7] ? this.pick(person) : null;
    if (person.dinnerRoom) {
      const width = ROOM_TYPES.restaurant.width;
      person.seatX = person.dinnerRoom.tileStart + 0.5 + Math.random() * (width - 1);
    }
  },

  // Is it this person's dinner time, wherever they're eating? As long as
  // usual, but a late one is over by the time restaurants close.
  isDinnerTime(person, t) {
    const day = Math.floor(t / MINUTES_PER_DAY);
    const minute = t - day * MINUTES_PER_DAY;
    const late = person.lateDinner && person.lateDinner.day === day ? person.lateDinner.at : null;
    if (late === null) return minute >= person.dinnerAt && minute < person.dinnerAt + person.dinnerMinutes;
    return minute >= late && minute < Math.min(late + person.dinnerMinutes, ROOM_TYPES.restaurant.dinnerHours[1] * 60);
  },

  // The restaurant closest to this person's home that's open, has a seat,
  // and isn't too far; null if none.
  pick(person) {
    const home = { floor: person.room.floor, x: People.homeX(person) };
    const open = World.rooms.filter((room) => room.type === "restaurant" && Shops.isOpen(room) && this.seated(room) < RESTAURANT_SEATS);
    const seats = open.map((room) => ({ floor: room.floor, x: room.tileStart + ROOM_TYPES.restaurant.width / 2 }));
    return open[Routing.cheapestOf(home, seats, MAX_DINNER_TRIP_COST)] || null;
  },

  // Called by people.js when a resident or guest sits down: they pay for
  // dinner. If it's shut, they go home and eat there instead. A guest who
  // checked out early on the way down doesn't stop to eat.
  onDinerArrived(person) {
    const room = person.dinnerRoom;
    if (person.movingOut) return;
    if (!Shops.isOpen(room)) {
      Economy.popupOverRoom(room, "Closed: dinner at home", "#d0d0d0");
      this.goHome(person);
      return;
    }
    const spend = Math.round(randomBetween(ROOM_TYPES.restaurant.visitors.spend));
    room.till = (room.till || 0) + spend;
    Economy.popupOverRoom(room, `+${World.formatMoney(spend)}`, "#c8f7d4");
  },

  // A restaurant has closed (its owner moved out, or there's been an
  // incident) or been knocked down: residents and guests eating there or on
  // their way go home instead, except anyone in `staying` (fires.js: those
  // helping to fight a fire).
  onClosed(room, staying = []) {
    for (const person of People.list) {
      if (person.dinnerRoom === room && !staying.includes(person)) this.goHome(person);
    }
  },

  // Only someone eating here or on their way moves: since Snack Bars, a
  // resident or guest still pointing at last night's restaurant may be
  // eating somewhere else.
  goHome(person) {
    person.dinnerRoom = null; // keeps `dinnerDay`: tonight's plan is now "at home"
    const want = People.desiredLocation(person, Clock.totalMinutes);
    if (person.state === "eating" && person.target === "restaurant") {
      People.startTrip(person, want, { floor: person.floor, x: person.x }, true);
    } else if (person.route && person.target === "restaurant") {
      person.target = want;
      People.reroute(person);
    }
  },

  // Residents and guests having dinner here tonight, or on their way, and any who
  // settled on it ahead of their dinner time rather than see a film.
  dinersAt(room) {
    return People.list.filter(
      (p) => p.dinnerRoom === room && p.dinnerDay === Clock.day &&
        ((p.target === "restaurant" && (p.state === "eating" || p.route)) || Clock.minuteOfDay < p.dinnerAt),
    ).length;
  },

  // Everyone eating here or on their way: residents, guests and diners
  // from outside.
  seated(room) {
    return this.dinersAt(room) + Shops.shoppersFor(room);
  },
};
