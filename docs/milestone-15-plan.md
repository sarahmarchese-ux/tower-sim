# Milestone 15 plan: height and 4★

Scoped on 2026-12-20. Slices 1 to 4 are built; see **Build slices** for what's
done. All numbers are starting points, to be tuned in playtest.

Roadmap after this: Milestone 16 is incidents and Security, Milestone 17
is tools and polish (see [roadmap.md](roadmap.md)).

## Goal

Give a 3★ tower something to aim for, and make tall towers bearable. A 4★
target asks for a big, tall tower; reaching it unlocks express elevators
and sky lobbies, which carry people up and down a tall tower without
everyone queueing for the same local elevators.

## Decisions

| Question | Decision |
| --- | --- |
| What 4★ asks for | 1,000 people and a tower at least 25 floors high |
| Where sky lobbies go | Only on every 15th floor: 15, 30, 45 and so on |
| The express elevator | Big and fast (below) |

## 4★

- Target: 1,000 people, and a tower at least 25 floors high (the highest
  built floor above ground). Like 2★ and 3★, the star is never lost.
- The top bar shows it as a checklist, as 3★ does:
  "4★: 640 / 1,000 people · Height: 18 / 25 floors".
- The banner says what it unlocks: "Express elevators and sky lobbies
  unlock."
- Code: a new entry in `STAR_TARGETS` (`ratings.js`), with a new kind of
  need, a height, beside the room needs. `howToReach` learns to word it:
  "grow the tower to 1,000 people, 25 floors high".

## Sky lobby

- A new room type, **Sky Lobby**, unlocked at 4★. It goes only on floors
  15, 30, 45 and so on; anywhere else, the red outline says
  "Sky lobbies go on every 15th floor (15, 30, 45…)".
- It's free and drawn tile by tile, joining and demolishing like the
  ground-floor lobby (`sized`, `joins`, `allowsTransit`), so stairs and
  elevators can pass through it.
- It is **not** a way into or out of the building: people still arrive
  and leave by the ground-floor lobby (or a car park). A sky lobby is
  only a place to change lifts, and an express stop.
- The rest of its floor can hold anything a floor above ground can.

## Express elevator

| | Express elevator | (Elevator today) |
| --- | --- | --- |
| Width | 6 tiles | 4 |
| Car | 16 people | 8 |
| Speed | 0.25 min a floor | 0.5 |
| Cost | $40,000 + $2,000 a floor | $20,000 + $1,000 |
| Upkeep | $2,500 a day | $1,000 |
| Span | No limit | 30 floors |
| Stops at | The ground floor, sky lobbies and its lowest basement floor only | Every floor |

- Unlocked at 4★, built and extended by dragging, like an elevator.
- Its shaft passes every floor in between, but its car stops only where
  there's a lobby (ground floor or sky lobby) under the shaft, plus its
  lowest basement floor (for car parks). A floor it skips is drawn
  without a door.
- Everyone can ride it (it isn't staff-only).
- Hover it to see how it's coping, as for an elevator, plus a warning if
  it has fewer than two stops.

## Route planning

The route planner (`routing.js`) already finds routes that change lifts:
it links every place someone can get on or off, and people walk along a
floor between shafts. So changing from an express to a local elevator at
a sky lobby needs no new idea. What changes:

- An express elevator only offers stops on its stop floors.
- Its ride cost per floor is half an elevator's, to match its speed.
- Its queue cost uses its car of 16.

## Edge cases to check

- A sky lobby left with no express elevator, or an express elevator with
  fewer than two stops: both warn, nothing breaks.
- Demolishing a sky lobby tile under an express shaft: that floor stops
  being a stop. Anyone riding to it re-plans.
- Floors dug or built after an express elevator is placed: its stops
  follow the lobbies, not a stored list.
- Saves: the day-61 and day-85 saves, and any older save, load and save
  back unchanged. Express elevators and sky lobbies need new fields in
  the save only if they can't be told apart by type.
- Speed: a tower of 1,000+ people should still run at least as fast as
  the day-61 tower does now.

## Build slices

Each slice is built, tested and reviewed before the next starts.

1. **4★ target.** (Done, 2026-12-27.) The height need, the checklist and banner, and the
   locked reasons. Tests: a tower reaches 4★ only with both people and
   height.
   - Floors are counted as labelled: the ground floor is 1F, so a tower
     built up to 25F is 25 floors high (`World.height()`). Basements and
     floors demolished to the last tile don't count.
   - Any built tile counts, as decided, so a single $200 tile on 25F is
     enough for the height. Look at this again in the playtest.
2. **Sky lobby.** (Done, 2026-12-27.) The room type, the every-15th-floor rule, tile-by-tile
   drawing and demolition, and not being an exit. Tests: placement rules,
   joining and splitting, old saves still load.
   - "Floor 15, 30, 45" means 15F, 30F and 45F as labelled, which are 14,
     29 and 44 in the code (`everyFloors` in `rooms.js`). The refusal
     names them that way: "(15F, 30F, 45F…)".
   - Sky lobbies stay non-exits (confirmed 2026-12-27). They're their own
     room type, `skyLobby`, so everything that looks for a `lobby` to come
     and go by passes them over.
3. **Express elevator.** (Done, 2026-12-27.) The transit type, stop floors, speed, cost and
   upkeep, drawing (wider shaft, doors only at stops), and the hover
   tooltip. Tests: it stops only at lobby floors, and its ride time.
   - A stop needs lobby or sky lobby under all 6 tiles of the shaft
     (`World.stopsFor`, cached in `World.stopFloors`). Lobby drawn under a
     shaft that's already there counts. Aiming one says where it would
     stop and what it costs before it's built.
   - Moved here from slice 4: the route planner only offers an express's
     stops. Without that, people would have ridden it to any floor.
   - Demolish takes the shaft before the lobby under it, so a lobby stop
     can't go while the shaft stands. A basement stop can: extending from
     B1 to B3 moves it to B3. Anyone re-routed mid-ride
     (`People.reroute`, as when the lobby changes) steps off at the
     nearest floor the express stops at.
4. **Route planning.** (Done, 2026-12-27.) Express stops, cost and queue in `routing.js`, and
   re-planning when a stop goes away. Tests: a trip to floor 40 uses the
   express to the 30th-floor sky lobby and a local elevator from there.
   - A ride costs by the shaft's own speed (`Routing.rideCost`). A full
     car ahead costs one round trip (`Routing.roundTripMinutes`): for an
     express that's its span at its own speed and a minute at each stop,
     so 18.5 minutes for 1F–30F, against 58 for an ordinary elevator.
   - Everyone else waiting counts as another stop, as before, but no more
     than the express has.
   - In a test tower with an express and an ordinary elevator side by side
     from 1F to 30F, and studios above and below, trips between 1F and 30F
     by express went from 57–62% to 94–96% (4 runs of 5 days).
   - Extending an express to a deeper basement sends anyone counting on
     its old basement stop another way.
5. **Playtest and tune.** A test tower of about 1,000 people and 45
   floors, compared with and without express elevators (stress, queue
   times, move-outs), then tune the numbers above. Update the README's
   Status section.
