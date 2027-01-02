// The Movie Theatre (4★; docs/cinema-plan.md): 24 tiles wide, and the first
// room two floors tall (rooms.js: `floors`). A proper night out: everyone
// arrives for the same showing, sits down together and leaves together.
//
// It goes where an Arcade does: in a basement, or with its lower floor on one of
// the first floors above a lobby or sky lobby (arcade.js: refusal). The way in is
// on its lower floor. It can't straddle the ground floor, and needs floor built
// and nothing in the way on both of its floors (World.canPlaceRoom).
//
// It has no tenant and no staff. There are two showings a day (SHOWING_HOURS),
// and a new film every Monday (FILMS). It costs its upkeep at midnight, less what
// visitors from outside have paid. Everyone who lives, works or stays in the
// tower watches free. Who comes:
//
//   - Makers, to the early showing on a weekday. About 1 in FILM_MAKER_ODDS goes
//     on the way home, if it adds no more than FILM_DETOUR_COST to the trip
//     out they'd make anyway. One whose day ends before the doors open stays at
//     their bench till they do (FILM_MAKER_WAIT).
//   - Residents and hotel guests, to either. Each evening about 1 in
//     FILM_EVENING_ODDS fancies a film, and goes if the nearest is no further than
//     they'd go for dinner (MAX_DINNER_TRIP_COST). They set off FILM_HEAD_START
//     minutes ahead: leaving too late was what made a night out stressful in
//     the trial. Each decides once a day, the first time they're at home in time
//     for a showing, and someone who gets in too late for the early one picks the late one.
//   - Visitors from outside, on foot or by car, from when the doors open until the
//     film starts, by exactly the rules for an arcade's (shops.js sends them: the
//     theatre's `visitors` are in rooms.js). They pay at the ticket desk on the
//     way in. They're shoppers whose room is the theatre (people.js).
//
// Seats belong to a showing, known by the game minute it starts (`filmStart`),
// so the next one's crowd can gather while a film is still on. There are
// FILM_SEATS, at most FILM_VISITORS of them for people from outside. Nobody sets
// off without one (`filmSeat`), and it's kept for them. The doors open
// FILM_DOORS_MINUTES before, and latecomers are let in for the first
// FILM_LATE_MINUTES. Anyone still on their way after that turns back.
//
// Whoever is there at the end loses FILM_RELIEF stress, once, as well as the usual
// rest for someone sitting down. Then everyone leaves at once, and queues for the
// elevators like anybody else.
//
// One evening out a night: the arcade or a film, not both. People decide about
// the film first, and one who means to go has made their plan for the arcade
// too (`arcadeDay`): none. Anyone who has already thought about the arcade tonight
// (in a theatre's first evening) leaves the film for another day.
//
// Dinner. Nobody loses one to a film. Someone back from the early showing has
// dinner when they're in, later than usual (`lateDinner`, restaurants.js). The
// late showing ends as the restaurants are closing, so before setting off
// for it, anyone whose dinner time is still to come settles whether they're eating out
// tonight, by the usual chance: if they are, they do that instead.
//
// Nobody hurt goes. If it's demolished or cut off, the film is off, and everyone
// goes back to what they'd otherwise be doing, with nothing off their stress.
//
// It's soundproofed: it makes no noise, and, as noise only travels between rooms
// that touch, none gets past it either (stress.js). No incident happens in it, and
// with nobody living or working there, smoke and leaks pass it by.
//
// On a person, only once there's something to say, so an older save saves back
// the same: `filmDay` (the game day their plan is for), `filmSetOff` (the game
// minute they mean to set off), `filmStart`, `filmSeat`, and `filmRoom` (the
// theatre they're at or on their way to). On a visitor: `filmStart`, `filmSeat` and
// `ticket`, what they paid. On a theatre: its `till`, `takenYesterday` and `came`
// ({ day, maker, resident, guest, visitor }, how many of each came today).

// Starting numbers from the plan, all still to be tuned in playtests. (Its
// size, price, upkeep and visitors are in rooms.js.)
const SHOWING_HOURS = [18.25, 20.75]; // 6:15pm and 8:45pm, every day
const FILM_MINUTES = 105;
const FILM_SEATS = 100; // a showing, counting those on their way
const FILM_VISITORS = 50; // ...and no more of them than this from outside
const FILM_DOORS_MINUTES = 75; // the doors open this long before
const FILM_LATE_MINUTES = 30; // latecomers are let in for this long
const FILM_MAKER_ODDS = 3; // about one maker in this many goes on the way home
const FILM_DETOUR_COST = 100; // what a maker will add to their trip out (an arcade's is 48)
const FILM_MAKER_WAIT = [0, 30]; // a maker done before the doors open leaves this long after they do
const FILM_EVENING_ODDS = 4; // about one resident or guest in this many, each evening
const FILM_HEAD_START = [40, 65]; // how long before the film they set off
const FILM_RELIEF = 40; // stress off for seeing it to the end
const FILM_SEATING_MINUTES = 15; // people take their seats in the last few minutes (only for show)
const FILM_LEAVING_MINUTES = 15; // the foyer stays lit this long after the last film
const FILM_HARDLY_ANYBODY = 20; // fewer than this near enough to come is worth a warning: about 6 a night

// A film a week, in this order and round again. Every one is our own. Their
// posters, and what's on the screen, are in films.js under the same `key`.
const FILMS = [
  { key: "stitch", title: "Who Dropped the Stitch?" },
  { key: "bobbin", title: "The Last Bobbin" },
  { key: "moth", title: "Attack of the Giant Moth" },
  { key: "kiln", title: "The Kiln at Midnight" },
  { key: "mittens", title: "Two Left Mittens" },
  { key: "loom", title: "The Haunted Loom" },
  { key: "button", title: "The Button Thief" },
  { key: "sock", title: "Revenge of the Odd Sock" },
  { key: "yarn", title: "Lost in the Yarn Basket" },
  { key: "teapot", title: "The Teapot That Sneezed" },
  { key: "sawdust", title: "Love Among the Sawdust" },
  { key: "glitter", title: "The Great Glitter Spill" },
  { key: "quilt", title: "Grandma's Quilt Goes to Space" },
  { key: "table", title: "The Wobbly Table Mystery" },
];

const MovieTheatres = {
  _version: -1,
  _all: [],

  // The tower's theatres. Kept until the building changes, since everyone at
  // home asks in the evening.
  all() {
    if (this._version !== World.version) {
      this._version = World.version;
      this._all = World.rooms.filter((room) => room.type === "movieTheatre");
    }
    return this._all;
  },

  // --- The programme ---

  // This week's film.
  film() {
    return FILMS[Math.floor(Clock.day / 7) % FILMS.length];
  },

  // When each of today's showings starts, in game minutes.
  showings() {
    return SHOWING_HOURS.map((hour) => Clock.day * MINUTES_PER_DAY + hour * 60);
  },

  // Is this game minute when a showing starts? (For save.js.)
  isShowing(start) {
    return Number.isInteger(start) && SHOWING_HOURS.some((hour) => start % MINUTES_PER_DAY === hour * 60);
  },

  // The showing on now, or null.
  onNow() {
    return this.showings().find((start) => Clock.totalMinutes >= start && Clock.totalMinutes < start + FILM_MINUTES) ?? null;
  },

  // The showing people are gathering for: its doors are open and it hasn't
  // begun. Null if there's none.
  gathering() {
    return this.showings().find((start) => Clock.totalMinutes >= start - FILM_DOORS_MINUTES && Clock.totalMinutes < start) ?? null;
  },

  // Is the foyer lit? While people are coming in, latecomers too, and for a
  // little while as they leave.
  isFoyerLit() {
    const now = Clock.totalMinutes;
    return this.showings().some((start) => (now >= start - FILM_DOORS_MINUTES && now < start + FILM_LATE_MINUTES) ||
      (now >= start + FILM_MINUTES && now < start + FILM_MINUTES + FILM_LEAVING_MINUTES));
  },

  // For shops.js: visitors come while the doors are open, until the film starts.
  isSelling() {
    return this.gathering() !== null;
  },

  // --- Seats ---

  // People of the tower at a showing here, or on their way to it.
  ownAt(theatre, start) {
    return People.list.filter((p) => p.filmRoom === theatre && p.filmStart === start);
  },

  // Visitors from outside, the same.
  visitorsAt(theatre, start) {
    return People.list.filter((p) => p.role === "shopper" && p.room === theatre && p.filmStart === start && p.bought === null && !p.movingOut);
  },

  bookedBy(theatre, start) {
    return [...this.ownAt(theatre, start), ...this.visitorsAt(theatre, start)];
  },

  hasSeat(theatre, start) {
    return this.bookedBy(theatre, start).length < FILM_SEATS;
  },

  // For shops.js: no seat for another visitor, on foot or by car.
  isFullForVisitors(theatre) {
    const start = this.gathering();
    return start === null || !this.hasSeat(theatre, start) || this.visitorsAt(theatre, start).length >= FILM_VISITORS;
  },

  // The best seat left. They're numbered from the best, even ones on the left and odd
  // ones on the right, so the rows fill evenly from the middle.
  freeSeat(theatre, start) {
    const taken = new Set(this.bookedBy(theatre, start).map((p) => p.filmSeat));
    let seat = 0;
    while (taken.has(seat)) seat++;
    return seat;
  },

  // Where someone with this seat waits in the foyer: in the wing on their seat's
  // side, as far out as its opposite number in the other wing.
  foyerX(theatre, seat) {
    const width = roomWidth(theatre);
    const out = 0.4 + (((seat >> 1) * 19) % (FILM_SEATS / 2)) * 0.1; // scattered over 5 tiles
    return theatre.tileStart + (seat % 2 ? width - out : out);
  },

  // --- Who goes ---

  // Called by people.js for a maker in their studio, before they think about the
  // arcade: once their weekday is over, do they see a film on the way home?
  planAfterWork(person, now) {
    if (person.filmSetOff !== undefined) {
      if (now >= person.filmSetOff) this.setOffFromWork(person);
      return;
    }
    if (Clock.isWeekend || person.filmDay === Clock.day || !this.all().length) return;
    if (now - Clock.day * MINUTES_PER_DAY < person.leaveAt) return;
    person.filmDay = Clock.day;
    if (person.arcadeDay === Clock.day || Math.random() * FILM_MAKER_ODDS >= 1) return;
    const [start] = this.showings();
    if (now >= start || Stress.isHurt(person) || !this.anyNear(person)) return;
    this.noArcadeTonight(person);
    person.filmStart = start;
    const doors = start - FILM_DOORS_MINUTES;
    person.filmSetOff = now >= doors ? now : doors + randomBetween(FILM_MAKER_WAIT);
    if (now >= person.filmSetOff) this.setOffFromWork(person);
  },

  setOffFromWork(person) {
    const start = person.filmStart;
    this.forget(person);
    if (Clock.totalMinutes >= start || Stress.isHurt(person)) return;
    const open = this.all().filter((theatre) => this.hasSeat(theatre, start) && this.isNear(theatre, person.room));
    const theatre = Arcades.leastDetour(Arcades.homeSpot(person), open, FILM_DETOUR_COST);
    if (theatre) this.sendTo(person, theatre, start);
  },

  // Is a maker staying on at their bench until it's time to go? (For people.js.)
  isWaitingForDoors(person, t) {
    return person.filmSetOff !== undefined && t < person.filmSetOff;
  },

  // Called by people.js for a resident or guest at home, after any dinner
  // has been planned and before the arcade is thought of. The first time they're in with time
  // to get to a showing, they decide whether to go, to which, and when to set off.
  planEvening(person, now) {
    if (person.filmSetOff === undefined && (person.filmDay === Clock.day || !this.all().length)) return;
    const [shortest, longest] = FILM_HEAD_START;
    if (person.filmDay !== Clock.day) {
      this.forget(person); // (yesterday's plan, if they never got home to it)
      if (!this.all().length) return;
      const inTime = this.showings().filter((start) => now < start - shortest);
      if (now < this.showings()[0] - longest || !inTime.length) return;
      person.filmDay = Clock.day;
      if (person.arcadeDay === Clock.day || Math.random() * FILM_EVENING_ODDS >= 1 || !this.anyNear(person)) return;
      this.noArcadeTonight(person);
      person.filmStart = inTime[Math.floor(Math.random() * inTime.length)];
      person.filmSetOff = randomBetween([Math.max(now, person.filmStart - longest), person.filmStart - shortest]);
    }
    if (now < person.filmSetOff) return;
    const start = person.filmStart;
    if (now < start - shortest && this.isDinnerTime(person, now)) return; // dinner first, and the film after if they're back in time
    this.forget(person);
    if (now >= start - shortest + 1 || Stress.isHurt(person) || this.isDinnerTime(person, now)) return; // (a minute's grace: a step can go past the last moment)
    if (this.eatsOutInstead(person, start, now)) return;
    const open = this.all().filter((theatre) => this.hasSeat(theatre, start));
    const theatre = open[Routing.cheapestOf(Arcades.homeSpot(person), open.map((t) => Shops.middle(t)), MAX_DINNER_TRIP_COST)];
    if (theatre) this.sendTo(person, theatre, start);
  },

  isDinnerTime(person, now) {
    return !!person.dinnerRoom && person.dinnerDay === Clock.day && Restaurants.isDinnerTime(person, now);
  },

  // The late showing would be over too late for dinner. So someone whose dinner
  // time is still to come settles now whether they're eating out tonight (and a
  // place is kept for them: restaurants.js, dinersAt).
  eatsOutInstead(person, start, now) {
    if (start === this.showings()[0]) return false; // home in time, for a late one
    if (person.dinnerDay !== Clock.day && now - Clock.day * MINUTES_PER_DAY < person.dinnerAt) Restaurants.decideTonight(person, Clock.day);
    return !!person.dinnerRoom && person.dinnerDay === Clock.day && now - Clock.day * MINUTES_PER_DAY < person.dinnerAt;
  },

  // This is their evening out, so they won't be playing as well.
  noArcadeTonight(person) {
    person.arcadeDay = Clock.day;
    delete person.arcadeAt;
  },

  // Off they go, at their next question of where to be (people.js).
  sendTo(person, theatre, start) {
    person.filmSeat = this.freeSeat(theatre, start); // before they count as having one
    person.filmStart = start;
    person.filmRoom = theatre;
  },

  // Called by people.js when shops.js sends a visitor from outside.
  onVisitorSent(person) {
    const start = this.gathering();
    person.filmSeat = this.freeSeat(person.room, start);
    person.filmStart = start;
    person.browseX = this.foyerX(person.room, person.filmSeat);
  },

  // --- At the theatre ---

  // Called by people.js when one of the tower's people gets there.
  onArrived(person) {
    if (person.movingOut || !person.filmRoom) return;
    if (this.isTooLate(person)) {
      this.goHome(person);
      return;
    }
    person.idleUntil = person.filmStart + FILM_MINUTES;
    this.count(person.filmRoom, person.role);
  },

  // ...and by shops.js for a visitor from outside, who pays for a ticket: less after
  // a long trip, and one that felt too long is no sale.
  onVisitorArrived(person) {
    const theatre = person.room;
    const late = this.isTooLate(person);
    person.ticket = late ? 0 : Math.round(person.budget * person.mood);
    if (!late) Shops.recordVisit(theatre, person.mood);
    if (!person.ticket) {
      person.bought = 0; // straight back out
      Economy.popupOverRoom(theatre, late ? "No sale: too late for the film" : "No sale: the trip took too long", "#d0d0d0");
      return;
    }
    person.idleUntil = person.filmStart + FILM_MINUTES;
    theatre.till = (theatre.till || 0) + person.ticket;
    this.count(theatre, "visitor");
    Economy.popupOverRoom(theatre, `+${World.formatMoney(person.ticket)}`, "#c8f7d4");
  },

  isTooLate(person) {
    return Clock.totalMinutes > person.filmStart + FILM_LATE_MINUTES;
  },

  // Called by people.js when someone who was watching is ready to go.
  finish(person) {
    if (!person.filmRoom) return; // sent away: they were leaving anyway
    const sawIt = Clock.totalMinutes >= person.filmStart + FILM_MINUTES;
    this.dinnerAfter(person);
    this.forget(person);
    if (sawIt) Stress.add(person, -FILM_RELIEF);
  },

  // Dinner time may have gone by during the early showing, or may on the way
  // home: tonight's is whenever they're back (restaurants.js), if that's later.
  // (Before the late one, dinner was settled already, or its time had passed.)
  dinnerAfter(person) {
    if (person.dinnerAt === undefined || person.dinnerDay === Clock.day || person.filmStart !== this.showings()[0]) return;
    person.lateDinner = { day: Clock.day, at: Math.max(Clock.minuteOfDay, person.dinnerAt) };
  },

  // Everyone inside, for render.js: theirs or from outside, seated or not.
  inside(theatre) {
    return People.list.filter((p) => this.isInside(p) && (p.filmRoom || p.room) === theatre);
  },

  isInside(person) {
    if (person.filmStart === undefined || person.movingOut) return false;
    return person.state === "watching" ? !!person.filmRoom : person.role === "shopper" && person.state === "inRoom" && person.bought === null;
  },

  // Have they sat down? The best seats fill first, over the last few minutes.
  isSeated(person) {
    return Clock.totalMinutes >= person.filmStart - FILM_SEATING_MINUTES * (1 - person.filmSeat / FILM_SEATS);
  },

  count(theatre, who) {
    if (!theatre.came || theatre.came.day !== Clock.day) theatre.came = { day: Clock.day, maker: 0, resident: 0, guest: 0, visitor: 0 };
    theatre.came[who]++;
  },

  cameToday(theatre) {
    return theatre.came && theatre.came.day === Clock.day ? theatre.came : { maker: 0, resident: 0, guest: 0, visitor: 0 };
  },

  // --- When it's off ---

  forget(person) {
    delete person.filmRoom;
    delete person.filmStart;
    delete person.filmSeat;
    delete person.filmSetOff;
  },

  // Someone watching or on their way goes back to whatever they'd be doing
  // otherwise: home, for most.
  goHome(person) {
    if (person.state === "watching") this.dinnerAfter(person);
    this.forget(person);
    const want = People.desiredLocation(person, Clock.totalMinutes);
    if (person.state === "watching") People.startTrip(person, want, { floor: person.floor, x: person.x }, true);
    else if (person.route && person.target === "film") {
      person.target = want;
      People.reroute(person);
    }
  },

  // Someone's leaving the tower for good (people.js), so they won't be
  // staying for the film. Anyone already there goes in a few minutes.
  onSentAway(person) {
    if (!person.filmRoom) return;
    if (person.state === "watching") this.forget(person);
    else this.goHome(person);
  },

  // Called by people.js when one is demolished. Its visitors from outside go
  // with it, as a shop's do.
  onClosed(theatre) {
    for (const person of People.list.filter((p) => p.filmRoom === theatre)) this.goHome(person);
  },

  // Called every step (main.js): once latecomers aren't let in any more, anyone
  // who hasn't got there turns back. Nobody holds that against the place.
  update() {
    if (!this.all().length) return;
    for (const person of [...People.list]) {
      if (person.filmStart === undefined || this.isInside(person) || !this.isTooLate(person)) continue;
      if (person.role !== "shopper") this.goHome(person);
      else if (person.route && person.target === "room") {
        person.bought = 0;
        person.target = "offsite";
        People.reroute(person);
      }
    }
  },

  // --- Money ---

  // For the top bar: what visitors have paid today, in all of them.
  takingsToday() {
    return this.all().reduce((sum, theatre) => sum + (theatre.till || 0), 0);
  },

  // --- For tooltips ---

  // Is a theatre here ({ floor, tileStart }) near enough to this room for its
  // people to come? By the layout, with nobody queueing (arcade.js: reachOf).
  isNear(spot, room) {
    return Arcades.reachOf(spot, this.reach())(room);
  },

  anyNear(person) {
    return this.all().some((theatre) => this.isNear(theatre, person.room));
  },

  reach() {
    return { width: ROOM_TYPES.movieTheatre.width, detour: FILM_DETOUR_COST };
  },

  whoCould(spot) {
    return Arcades.whoCould(spot, this.reach());
  },

  // "12 makers near enough to come on their way home, 30 residents and 2 guests near enough to come"
  describeWhoCould({ maker, resident, guest }) {
    return `near enough to come: ${countOf(maker, "maker")} on the way home, ${countOf(resident, "resident")} and ${countOf(guest, "guest")}`;
  },

  // What to say when hardly anybody is; null if plenty are.
  tooFewNote({ maker, resident, guest }) {
    const all = maker + resident + guest;
    if (all >= FILM_HARDLY_ANYBODY) return null;
    return `${all ? `Hardly anybody (${all === 1 ? "1 person" : `${all} people`})` : "Nobody"} who lives, works or stays here is near enough to come, and only about 1 in 3 or 4 of those go each night. ` +
      "It wants to be near the ground lobby, close to a busy elevator or stairs.";
  },

  // While aiming one: what it costs, and who could come, before it's paid for.
  describePlan(spot) {
    const { name, cost, floors, upkeepPerDay } = ROOM_TYPES.movieTheatre;
    const who = this.whoCould(spot);
    const few = this.tooFewNote(who);
    return `${name}: ${World.formatMoney(cost)} · ${floorsLabel(spot.floor, spot.floor + floors - 1)}, with the way in on ${floorLabel(spot.floor)} · ` +
      `${World.formatMoney(upkeepPerDay)} a day to run, less ticket sales · ${this.describeWhoCould(who)}${few ? `. ${few}` : ""}`;
  },

  // "showing now, until 8pm: 64 of 100 seats taken", for each of today's that isn't over.
  describeShowings(theatre) {
    const now = Clock.totalMinutes;
    const lines = [];
    for (const start of this.showings()) {
      if (now >= start + FILM_MINUTES) continue;
      const booked = this.bookedBy(theatre, start);
      const taken = booked.filter((p) => this.isInside(p)).length;
      const kept = booked.length - taken;
      const seats = `${taken} of ${FILM_SEATS} seats taken${kept ? `, ${kept} kept for people on their way` : ""}`;
      if (now >= start) lines.push(`showing now, until ${this.timeLabel(start + FILM_MINUTES)}: ${seats}`);
      else if (now >= start - FILM_DOORS_MINUTES) lines.push(`doors open for the ${this.timeLabel(start)} showing: ${seats}`);
      else lines.push(`next showing at ${this.timeLabel(start)}, doors open at ${this.timeLabel(start - FILM_DOORS_MINUTES)}`);
      if (now < start - FILM_DOORS_MINUTES) break; // one "next" is enough
    }
    return lines.length ? lines : [`no more showings today: tomorrow at ${SHOWING_HOURS.map((hour) => this.timeLabel(hour * 60)).join(" and ")}`];
  },

  // "6:15pm", or "8pm" on the hour.
  timeLabel(minutes) {
    const minute = minutes % MINUTES_PER_DAY;
    const hour = Math.floor(minute / 60);
    const past = Math.round(minute % 60);
    return `${hour % 12 || 12}${past ? `:${String(past).padStart(2, "0")}` : ""}${hour < 12 ? "am" : "pm"}`;
  },

  describe(theatre) {
    const { name, upkeepPerDay } = ROOM_TYPES.movieTheatre;
    const came = this.cameToday(theatre);
    const yesterday = theatre.takenYesterday === undefined ? "" : ` (yesterday ${World.formatMoney(theatre.takenYesterday)})`;
    return [
      `${name} on ${floorsLabel(theatre.floor, topFloor(theatre))}`,
      `this week's film: “${this.film().title}”`,
      ...this.describeShowings(theatre),
      `came today: ${countOf(came.maker, "maker")}, ${countOf(came.resident, "resident")}, ${countOf(came.guest, "guest")} and ${countOf(came.visitor, "visitor")}`,
      `visitors paid ${World.formatMoney(theatre.till || 0)} today${yesterday}, towards ${World.formatMoney(upkeepPerDay)} a day to run`,
      this.describeWhoCould(this.whoCould(theatre)),
      `the way in is on ${floorLabel(theatre.floor)}`,
      "soundproofed, so no noise",
    ].join(" · ");
  },

  // What's wrong with where it is, if anything: [line, ...].
  warnings(theatre) {
    if (!Routing.isReachable(theatre)) return [`! ${UI.unreachableAdvice(theatre)}`];
    const lines = [];
    const few = this.tooFewNote(this.whoCould(theatre));
    if (few) lines.push(few);
    const away = Shops.stayedAwayToday(theatre);
    if (away) lines.push(`${countOf(away, "visitor")} stayed away today: it's too far from the lobby or car park they'd have come by.`);
    return lines;
  },

  // With the Demolish tool on either floor: it all goes.
  demolishNote(theatre) {
    return `Demolish the whole ${ROOM_TYPES.movieTheatre.name}, both floors: ${World.formatMoney(roomRefund(theatre))} back`;
  },
};
