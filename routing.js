// How does someone get from where they are to where they want to be?
//
// The building is turned into a small map of "stops": the start, the goal,
// and every place you can get on or off stairs or an elevator. Two stops are
// connected if you can walk between them along the same floor (with no gap
// in the floor between), or if one stairway/elevator links them. Each
// connection has a cost, and Dijkstra's algorithm finds the cheapest chain
// of connections from start to goal. That chain becomes a list of "legs":
//
//   { type: "walk", floor, toX }
//   { type: "stairs" | "elevator", transitId, fromFloor, toFloor }
//
// (A ride in a staff lift is an "elevator" leg too: it runs the same way.)
// Staff lifts (milestone 14b) are only for housekeepers, guards and medics
// (isStaffRole), so only a plan made for them (`staff`) uses them; everyone else plans as if
// they weren't there. An express elevator (milestone 15) is only a stop on
// the floors its car serves (World.stopFloors). Staff take whichever way is quickest: a staff lift,
// an elevator or the stairs.
//
// Positions along a floor (`x`) are in tiles and can be fractional — 3.5 is
// the middle of tile 3.
//
// A start or goal can also be a stretch of floor, from `xMin` to `xMax`:
// a lobby, which people enter or leave anywhere along. A route uses the
// spot on it nearest the next stop (or the last one), so people come in
// at the end of the lobby nearest where they're going, or right by the
// stairs or elevator they want if it's in the lobby. A long lobby spreads
// them across every shaft in it, rather than favouring those near its
// middle. Separate lobbies are still separate doors.

// Costs are in "tiles of walking" (3 tiles a minute), set to match how
// long each kind of travel *feels* (stress.js counts stairs and queueing
// twice). A flight of stairs takes 2 minutes, so it feels like 4: 12 tiles.
// An elevator costs a typical wait (counted twice) to board, plus the ride.
// On top of that comes the queue, judged the way someone at the call
// button would: the people who'll fill the car before them (waiting on
// their floor, or "upstream", where the car comes from, going the same
// way, and riders in a car on its way to them who are going past). Up to a carload costs only a little (the car takes them all);
// every full carload ahead means waiting out another round trip of the
// shaft. Anyone else waiting adds a stop. With these numbers people take
// nearby stairs for a floor or two, spread out across shafts at rush
// hour, and walk to the stairs rather than wait out several full cars.
// An express elevator is judged the same way by what it's like: a floor
// goes by in a quarter of the time, its car takes 16, and its round trip
// has only a few stops. So people ride it for a long trip even when that
// means changing to an ordinary elevator at a sky lobby.
// An elevator that's stuck (stuck.js) costs the wait until it's likely to be
// freed as well, so people go another way if there's one about as good.
const STAIRS_COST_PER_FLOOR = 12;
const ELEVATOR_BOARD_COST = 15;
const ELEVATOR_COST_PER_FLOOR = 1.5; // at an ordinary elevator's speed; see rideCost
const TILES_PER_FELT_MINUTE = 6; // 3 tiles a minute, a queueing minute felt twice
//
// A guard on their way to an incident (milestone 16), or a nurse on a house
// call, doesn't mind what a
// trip feels like, only how long it takes. So their `pace` counts stairs and
// queueing once, not twice, and a route's cost is then simply its minutes
// (costMinutes). They queue like anyone else; they only choose differently.
// Each ride also allows for the car's stops to let other people on and off.
// A guard on the way to a stuck elevator keeps out of its shaft (`avoid`).
// The typical pace is for judging a layout rather than making a trip: it
// allows a usual wait for each elevator, whatever its queue is right now. The
// quiet pace is for the same thing by feel, with nobody queueing (costsFrom).
const TILES_PER_MINUTE = TILES_PER_FELT_MINUTE / 2;
const TYPICAL_WAIT_MINUTES = 9; // for a public elevator
const TYPICAL_STAFF_WAIT_MINUTES = 4; // for a staff lift
const PACES = {
  felt: { weight: 1, stopsMinutes: 0 },
  hurry: { weight: 0.5, stopsMinutes: 3 },
  typical: { weight: 0.5, typicalWait: true },
  quiet: { weight: 1, noQueue: true },
};
const ELEVATOR_AHEAD_COST = 2; // per person ahead, within the car's first load
const ELEVATOR_STOP_COST = 2; // per other person waiting (another stop)

const Routing = {
  _segmentsVersion: -1,
  _segments: new Map(), // floor -> Map(tile -> segment id)
  _graphVersion: -1,
  _graphs: new Map(), // for staff (true) and for everyone else (false): see _graphFor
  _reachableVersion: -1,
  _reachable: new Map(), // room id -> boolean

  // Where you stand to get on or off a piece of transit on a given floor.
  // Stairs climb diagonally from the bottom-left to the top-right corner of
  // their footprint; elevators are boarded from their first tile.
  stopX(transit, floor) {
    const width = TRANSIT_TYPES[transit.kind].width;
    if (transit.kind === "stairs") {
      return floor === transit.floorBottom ? transit.tileStart + 0.5 : transit.tileStart + width - 0.5;
    }
    return transit.tileStart + 0.5;
  },

  // Every lobby, as a stretch people can enter or leave anywhere along
  // (the middle of its first tile to the middle of its last).
  lobbyPoints() {
    return World.rooms
      .filter((room) => room.type === "lobby")
      .map((room) => ({
        floor: room.floor,
        x: room.tileStart + roomWidth(room) / 2,
        xMin: room.tileStart + 0.5,
        xMax: room.tileStart + roomWidth(room) - 0.5,
      }));
  },

  // The nearest two spots on stops a and b, on the same floor: each a
  // point (`x`) or a stretch (`xMin`..`xMax`). Returns [x on a, x on b].
  nearestSpots(a, b) {
    const aMin = a.xMin ?? a.x;
    const aMax = a.xMax ?? a.x;
    const bMin = b.xMin ?? b.x;
    const bMax = b.xMax ?? b.x;
    if (aMax < bMin) return [aMax, bMin];
    if (bMax < aMin) return [aMin, bMax];
    const overlap = Math.max(aMin, bMin);
    return [overlap, overlap];
  },

  // Split every floor into runs of connected built tiles ("segments"), so
  // "can I walk from here to there?" is just "same segment?". Rebuilt only
  // when the building changes, not on every question.
  segmentOf(floor, x) {
    if (this._segmentsVersion !== World.version) {
      this._segments = new Map();
      let nextSegment = 0;
      for (const [f, tiles] of World.floors) {
        const byTile = new Map();
        const sorted = [...tiles].sort((a, b) => a - b);
        let previous = null;
        for (const tile of sorted) {
          if (previous === null || tile !== previous + 1) nextSegment++;
          byTile.set(tile, nextSegment);
          previous = tile;
        }
        this._segments.set(f, byTile);
      }
      this._segmentsVersion = World.version;
    }
    const byTile = this._segments.get(floor);
    return byTile ? byTile.get(Math.floor(x)) : undefined;
  },

  canWalk(floor, x1, x2) {
    const a = this.segmentOf(floor, x1);
    return a !== undefined && a === this.segmentOf(floor, x2);
  },

  // The part of the map that only changes when the building does: every
  // stop on every stairway and elevator (staff lifts only for `staff`),
  // which stops can be walked to from it and how far that is, and which
  // are the same shaft's other floors. Kept until the building changes,
  // since every trip needs it. (What riding costs depends on the queues,
  // so that's worked out during each plan.)
  _graphFor(staff) {
    if (this._graphVersion !== World.version) {
      this._graphs = new Map();
      this._graphVersion = World.version;
    }
    let graph = this._graphs.get(staff);
    if (graph) return graph;
    const nodes = [];
    const byFloor = new Map();
    for (const t of World.transit) {
      if (TRANSIT_TYPES[t.kind].staffOnly && !staff) continue;
      const first = nodes.length;
      const stops = World.stopFloors(t);
      const shaft = stops.map((_, i) => first + i); // every stop of this shaft
      for (const floor of stops) {
        if (!byFloor.has(floor)) byFloor.set(floor, []);
        byFloor.get(floor).push(nodes.length);
        nodes.push({ floor, x: this.stopX(t, floor), transit: t, shaft, walks: [] });
      }
    }
    for (const [floor, here] of byFloor) {
      for (const i of here) {
        for (const j of here) {
          if (i !== j && this.canWalk(floor, nodes[i].x, nodes[j].x)) nodes[i].walks.push({ to: j, cost: Math.abs(nodes[i].x - nodes[j].x) });
        }
      }
    }
    graph = { nodes, byFloor };
    this._graphs.set(staff, graph);
    return graph;
  },

  // starts / goals: arrays of { floor, x }. Several starts or goals are
  // allowed (e.g. "any lobby") — the cheapest one wins. `staff`: the trip
  // is one of the tower's staff's, who can ride staff lifts too. `pace`:
  // how the time is counted (see PACES). `avoid`: a shaft not to ride.
  // A goal's `extra` is what it costs on top of getting there. `onStop` is
  // told each stop as its cost is settled (see costsFrom).
  // Returns { start, goal, legs, cost } or null if there's no way through.
  plan(starts, goals, { staff = false, pace = PACES.felt, avoid = null, onStop = null } = {}) {
    const graph = this._graphFor(staff);
    const nodes = [];
    for (const s of starts) nodes.push({ floor: s.floor, x: s.x, xMin: s.xMin, xMax: s.xMax, isStart: true });
    for (const g of goals) nodes.push({ floor: g.floor, x: g.x, xMin: g.xMin, xMax: g.xMax, extra: g.extra, isGoal: true });
    const ends = nodes.length; // the shafts' and stairs' stops come after these
    for (const stop of graph.nodes) nodes.push(stop);

    const dist = new Array(nodes.length).fill(Infinity);
    const prev = new Array(nodes.length).fill(-1);
    const done = new Array(nodes.length).fill(false);

    // The stops still to look at, nearest first. One whose distance drops
    // goes in again, and its old entry is passed over once it's done.
    const queue = new RouteQueue();
    let current = -1;
    const relax = (next, cost) => {
      const total = dist[current] + cost;
      if (done[next] || !(total < dist[next])) return;
      dist[next] = total;
      prev[next] = current;
      queue.push(total, next);
    };
    for (let i = 0; i < starts.length; i++) {
      dist[i] = 0;
      queue.push(0, i);
    }

    while ((current = queue.pop()) !== -1) {
      if (done[current]) continue;
      const node = nodes[current];
      if (node.isGoal) return { ...this._legsTo(current, nodes, prev), cost: dist[current] };
      done[current] = true;
      if (onStop) onStop(node, dist[current]);

      // Walking to a goal on the same floor, or from a start to the stops
      // on it.
      const walkTo = (next) => {
        const [from, to] = this.nearestSpots(node, nodes[next]);
        if (this.canWalk(node.floor, from, to)) relax(next, Math.abs(from - to) + (nodes[next].extra || 0));
      };
      for (let i = starts.length; i < ends; i++) if (nodes[i].floor === node.floor) walkTo(i);
      if (!node.transit) {
        for (const i of graph.byFloor.get(node.floor) || []) walkTo(ends + i);
        continue;
      }
      for (const walk of node.walks) relax(ends + walk.to, walk.cost);

      // Riding or climbing to the same transit's stops on other floors.
      const t = node.transit;
      if (t === avoid) continue;
      const lift = isLift(t.kind);
      const up = lift ? this.waitCost(t, node.floor, 1, pace) : 0;
      const down = lift ? this.waitCost(t, node.floor, -1, pace) : 0;
      for (const i of node.shaft) {
        const floor = graph.nodes[i].floor;
        if (floor === node.floor || done[ends + i]) continue;
        const floors = Math.abs(floor - node.floor);
        relax(ends + i, lift ? (floor > node.floor ? up : down) + this.rideCost(t, floors) : STAIRS_COST_PER_FLOOR * pace.weight * floors);
      }
    }
    return null; // nothing left to explore: no route
  },

  // Which of `places` ({ floor, x } each) is the cheapest trip from
  // `from`, if it's no more than `maxCost`: its index, or -1 if none. One
  // plan to all of them at once: a plan apiece, for every maker choosing
  // among a dozen cafés, was a third of a big tower's time.
  cheapestOf(from, places, maxCost = Infinity) {
    if (!places.length) return -1;
    const route = this.plan([from], places);
    if (!route || route.cost > maxCost) return -1;
    return places.findIndex((p) => p.floor === route.goal.floor && p.x === route.goal.x);
  },

  // What it costs to get to anywhere from the nearest of `starts`, with nobody
  // queueing: a function of a place ({ floor, x }), Infinity if there's no way.
  // One look at the whole tower (a plan with no goal goes everywhere it can),
  // then a place only needs its own floor's stops. For judging a layout for
  // hundreds of people at once. (It costs the same the other way.)
  costsFrom(starts) {
    const stops = new Map(); // floor -> [{ node, cost }]
    this.plan(starts, [], {
      pace: PACES.quiet,
      onStop: (node, cost) => {
        if (!stops.has(node.floor)) stops.set(node.floor, []);
        stops.get(node.floor).push({ node, cost });
      },
    });
    return (place) => {
      let best = Infinity;
      for (const { node, cost } of stops.get(place.floor) || []) {
        const [from, to] = this.nearestSpots(node, place);
        const total = cost + Math.abs(from - to);
        if (total < best && this.canWalk(place.floor, from, to)) best = total;
      }
      return best;
    };
  },

  // What getting on costs at this pace.
  waitCost(transit, floor, direction, pace) {
    if (pace.noQueue) return ELEVATOR_BOARD_COST * pace.weight;
    if (!pace.typicalWait) return this.boardCost(transit, floor, direction) * pace.weight + pace.stopsMinutes * TILES_PER_MINUTE;
    return (TRANSIT_TYPES[transit.kind].staffOnly ? TYPICAL_STAFF_WAIT_MINUTES : TYPICAL_WAIT_MINUTES) * TILES_PER_MINUTE;
  },

  // How many minutes a route planned at a hurried or typical pace takes.
  costMinutes(cost) {
    return cost / TILES_PER_MINUTE;
  },

  // What riding this elevator past `floors` floors costs, once aboard: a
  // quarter as much in an express, which goes four times as fast.
  rideCost(transit, floors) {
    return ELEVATOR_COST_PER_FLOOR * floors * (TRANSIT_TYPES[transit.kind].minutesPerFloor / ELEVATOR_MINUTES_PER_FLOOR);
  },

  // How long this shaft's car takes to go down and back up, in minutes.
  // An ordinary elevator is taken to open on most of its floors on the way.
  // An express goes no further than its first and last stops, and opens at
  // each end once and at those between twice.
  roundTripMinutes(transit) {
    const { minutesPerFloor, lobbyStopsOnly } = TRANSIT_TYPES[transit.kind];
    const stops = World.stopFloors(transit);
    if (stops.length < 2) return 0;
    const floors = stops[stops.length - 1] - stops[0];
    const doors = lobbyStopsOnly ? 2 * (stops.length - 1) : floors;
    return floors * 2 * minutesPerFloor + doors * ELEVATOR_DOOR_MINUTES;
  },

  // What getting on this elevator (or staff lift) at `floor`, going
  // `direction`, costs right now (see the costs at the top). A staff
  // lift's small car fills sooner.
  boardCost(transit, floor, direction) {
    const car = Elevators.cars.get(transit.id);
    if (!car) return ELEVATOR_BOARD_COST;
    // Riders in a car still coming this way will fill seats first.
    const coming = car.direction === direction && (car.floor - floor) * direction < 0;
    let ahead = coming ? car.riders.filter((r) => (r.dest - floor) * direction > 0).length : 0;
    let others = 0;
    for (const w of car.waiting) {
      if (w.direction === direction && (w.floor - floor) * direction <= 0) ahead++;
      else others++;
    }
    const { capacity, lobbyStopsOnly } = TRANSIT_TYPES[transit.kind];
    // Everyone else waiting is another stop, but an express has only so many.
    if (lobbyStopsOnly) others = Math.min(others, World.stopFloors(transit).length);
    const fullLoads = Math.floor(ahead / capacity);
    const firstLoad = ahead - fullLoads * capacity;
    return ELEVATOR_BOARD_COST + StuckElevators.minutesLeft(transit) * TILES_PER_FELT_MINUTE + fullLoads * this.roundTripMinutes(transit) * TILES_PER_FELT_MINUTE +
      firstLoad * ELEVATOR_AHEAD_COST + others * ELEVATOR_STOP_COST;
  },

  // Walk the `prev` links back from the goal and turn them into legs. A
  // start or goal that's a stretch (a lobby) becomes the spot on it nearest
  // the stop after (or before) it.
  _legsTo(goalIndex, nodes, prev) {
    const path = [];
    for (let i = goalIndex; i !== -1; i = prev[i]) path.unshift(nodes[i]);
    for (let i = 0; i < path.length; i++) {
      const node = path[i];
      if (node.xMin === undefined) continue;
      const x = i === 0
        ? (path.length > 1 ? this.nearestSpots(node, path[1])[0] : node.x)
        : this.nearestSpots(path[i - 1], node)[1];
      path[i] = { floor: node.floor, x, isStart: node.isStart, isGoal: node.isGoal };
    }
    const legs = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (a.floor === b.floor) {
        if (a.x !== b.x) legs.push({ type: "walk", floor: a.floor, toX: b.x });
      } else {
        legs.push({ type: isLift(a.transit.kind) ? "elevator" : "stairs", transitId: a.transit.id, fromFloor: a.floor, toFloor: b.floor });
      }
    }
    return { start: path[0], goal: path[path.length - 1], legs };
  },

  // Can people get from a lobby to this room at all? Cached until the
  // building changes, since the drawing code asks every frame. A service
  // room's staff can use staff lifts to get there.
  isReachable(room) {
    if (this._reachableVersion !== World.version) {
      this._reachable = new Map();
      this._reachableVersion = World.version;
    }
    if (!this._reachable.has(room.id)) {
      const target = { floor: room.floor, x: room.tileStart + roomWidth(room) / 2 };
      const staff = isStaffRole(ROOM_TYPES[room.type].role);
      this._reachable.set(room.id, this.plan(this.lobbyPoints(), [target], { staff }) !== null);
    }
    return this._reachable.get(room.id);
  },
};

// The stops a plan has still to look at, handed back nearest first (and, of
// two equally near, the one listed first, so a plan always comes out the
// same way). A binary heap: each entry comes before the two "below" it, at
// 2i + 1 and 2i + 2, so finding the nearest never means going through them
// all. In a tall tower with hundreds of stops, that was most of the game's
// time.
class RouteQueue {
  constructor() {
    this.costs = [];
    this.ids = [];
  }

  before(a, b) {
    return this.costs[a] < this.costs[b] || (this.costs[a] === this.costs[b] && this.ids[a] < this.ids[b]);
  }

  swap(a, b) {
    [this.costs[a], this.costs[b]] = [this.costs[b], this.costs[a]];
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
  }

  push(cost, id) {
    let i = this.ids.length;
    this.costs.push(cost);
    this.ids.push(id);
    while (i > 0) {
      const above = (i - 1) >> 1;
      if (!this.before(i, above)) break;
      this.swap(i, above);
      i = above;
    }
  }

  // The nearest stop's id, taken off the queue, or -1 if it's empty.
  pop() {
    if (this.ids.length === 0) return -1;
    const id = this.ids[0];
    this.swap(0, this.ids.length - 1);
    this.costs.pop();
    this.ids.pop();
    for (let i = 0; ;) {
      let least = i;
      for (const below of [2 * i + 1, 2 * i + 2]) if (below < this.ids.length && this.before(below, least)) least = below;
      if (least === i) return id;
      this.swap(i, least);
      i = least;
    }
  }
}

// Housekeepers, guards and the clinic's doctor and nurses: the staff who can
// ride staff lifts.
function isStaffRole(role) {
  return role === "housekeeper" || role === "guard" || role === "medic";
}
