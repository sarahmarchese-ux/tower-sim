# Decorations with a small job

Decorations are for looks first: a tower with none does fine. Each also does
a small job, and never helps more people at once than it has tiles. **Built,
next to be playtested.** The rules are in `decorations.js`.

They still do what they did before: rooms either side of one don't hear each
other's noise, stairs and elevators go through them, and a fire doesn't
spread across one.

## What was built

| Decoration | Job |
| --- | --- |
| Bench (4 tiles) | Near an elevator, the 4 who have waited longest sit, and their wait feels 10% shorter. |
| Planter, Planter Strip | One person for each tile, in the homes, studios and hotel rooms touching it, rests 50% faster. |
| Mural (6 tiles) | Up to 6 extra visitors a day to the shops, cafés, restaurants and Snack Bars on its floor. |
| Fountain (8 tiles) | In the lobby, up to 8 people at a time come in past it with 1 stress off. |

Each has a tooltip that says what it does and whether it's doing it there.

### Bench

- **Near enough** is on the same floor, no more than 4 tiles from the
  elevator's shaft, with floor all the way (`BENCH_REACH_TILES`). That's
  about where a queue stands (8 people take up 3 tiles) and a bench's own
  length, so "a bench's length from the doors" is easy to place by. Aiming a
  bench says whether it's near enough, before you pay.
- Public and express elevators are served. Staff lifts aren't.
- Each elevator's line on a floor gets one bench, and two count once. One
  bench near two elevators seats 4 between both lines, unless the second has
  a bench of its own. Where there are benches enough, each line gets one.
- The seats go to whoever has waited longest (decided on 2027-01-01). Nobody jumps the queue, and routes and boarding don't
  change. Movers don't sit, and nobody waiting for a stuck elevator does.
- It only changes the stress the wait adds: 20 minutes seated counts as 36
  rather than 40. Shoppers take seats like anyone, but what they spend is as
  before.

### Planter

- The bonus adds to a lounge's or common room's, and rest is never more than
  twice as fast (`Amenities.restBonus`). So a planter does nothing more for a
  maker with a common room in reach, and its tooltip says so.
- Only people resting in their own room in peace count: not out, not hearing
  noise, and not with a fire, leak or accident in the room. Someone with no
  stress left to lose doesn't take a tile.
- Where more people are resting than there are tiles, they take turns by a
  fixed order that changes each day. Nobody gets two.

### Mural

- Its 6 visitors are spread through the visiting hours of the floor's open
  places, and two murals on a floor take turns. Two bring 12.
- They go by the same rules as other visitors: they come in at a lobby, only
  to a place that's open, in its hours, with a seat, and within the distance
  visitors will go. They don't take the ordinary walk-ins' places, so they
  really are extra, but a place that's already full turns them away. Nobody
  who can't go is counted as "stayed away".

### Fountain

- "In a lobby" means on the ground floor, touching the lobby. Demolish 8
  tiles of lobby and put it there. People still come and go anywhere along
  each half, so nothing is lost but the 8 tiles.
- "At a time" is the 3 minutes it takes to walk past (`FOUNTAIN_MINUTES`).
  Someone with no stress doesn't use up a place. Movers and drivers don't
  count.

## Saves

Only the time a person has sat on their current trip (`tripSeatedMinutes`)
and a mural visitor's mark (`forMural`) are new in a save, and they're there
only when they apply. Older saves load and save back the same, and their
decorations start working at once. `SAVE_VERSION` didn't change. The counts
in the tooltips ("6 today") start again after a reload.

## Ribbons (built, to be playtested)

A floor can wear a ribbon beside its number. Both kinds are only for show:
they change no stress, money, visitors or rating. A floor that earns both
shows only the gold one.

Gold, for a **beautifully balanced** floor (decided by the owner):

- The decorations on the left half mirror those on the right, give or take
  2 tiles (`BALANCE_SLACK_TILES`), with at least one on each side.
- The middle is halfway between the floor's leftmost and rightmost built
  tiles, gaps and all. Building floor on one side can lose the gold.
- A pair is two of the same kind, one each side. Each pairs once and none may
  be left over. Pairing looks at every arrangement, not just the nearest, so
  crowded ones still count.
- One whose middle is within 2 tiles of the middle line
  (`BALANCE_CENTRE_TILES`) can be its own match, or pair with one across the
  line. A real pair is still needed.
- A pair of Planter Strips may differ in width by 2 tiles.

Ordinary, for a **matching display** anywhere on the floor (the owner asked
for it because towers are up to 400 tiles wide; the details were suggested
with that request):

- A group of decorations each touching the next, which reads the same from
  the left and from the right. The whole group has to match, so an extra
  piece on one end spoils it.
- At least 3 pieces of at least 2 kinds, so a row of identical planters
  doesn't count, and one with no centre piece has at least 4. A 4-tile
  Planter Strip, a Fountain and a 4-tile Planter Strip counts.
- A pair of Planter Strips may differ in width by 1 tile.

For both:

- Planter Strips touching end to end count as one run. A Planter and a Planter
  Strip are different kinds, as they're drawn differently. Two Planters side
  by side stay two.
- Stairs and elevators going through a decoration are ignored, even if one
  hides part of it.
- The gold ribbon is a frilled rosette and the ordinary one a rose bow, so
  they're told apart by shape as well as colour.
- Hovering or tapping the floor's number or ribbon says which it is and why,
  and on an ordinary one how to get gold. The Decor button and its row say
  how to earn them.
- A notice says so the first time a floor earns a ribbon, and again if it
  goes up to gold, once each in a sitting. It waits for any other banner to go
  first. Ribbons a tower loads with get none.
- Nothing is saved. It's worked out when the building changes.

Neither the day-61 tower (13 decorated floors) nor day-85 (none) has a floor
that earns either ribbon as saved. In the day-103 tower, 7F
earns the ordinary one, for a fountain with a planter strip on each side.

## Measurements

The day-61 and day-85 towers, 8 days, four runs each. "Added" puts up more
decorations in the same tower: day-61 went to 32 benches, 130 planters and 17
strips, 14 murals and 8 fountains, and day-85, which has none of its own, to
32 benches, 141 planters, 6 murals and 3 fountains. A little floor was added
for murals and some lobby swapped for fountains. Stress and red are averages
of each morning's.

| | Maker stress | Makers in the red | Resident stress | Residents in the red | Elevator wait (min) | Visitor spending a day |
| --- | --- | --- | --- | --- | --- | --- |
| day-61, no jobs | 16.5–17.9 | 17–18 of 154 | 7.3–9.6 | 3–4 of 133 | 7.29–7.35 | $29,400–30,100 |
| day-61, as saved, with jobs | 16.1–17.6 | 14–18 | 6.8–7.9 | 2–4 | 7.37–7.48 | $29,600–30,200 |
| day-61, added, with jobs | 14.6–15.6 | 13–17 | 4.8–5.6 | 1–2 | 7.51–7.65 | $30,400–31,300 |
| day-85, as saved | 21.4–23.2 | 24–28 of 203 | 18.6–21.9 | 9–14 of 87 | 7.80–7.96 | $30,900–31,600 |
| day-85, added, no jobs | 21.8–24.4 | 25–33 | 18.7–21.1 | 10–13 | 7.77–7.85 | $30,900–31,200 |
| day-85, added, with jobs | 18.0–19.6 | 17–24 | 12.4–16.6 | 6–10 | 7.74–8.01 | $32,300–32,800 |

(With no decorations' jobs, day-61 with the added ones measured exactly as
day-61 without them.)

People helped a day (a person counts once a day for each kind):

| | Benches | Planters | Murals (visitors brought) | Fountains |
| --- | --- | --- | --- | --- |
| day-61 as saved (7 benches, 45 planters and strips, 4 murals) | 33–36 | 50–54 | 23 of 24 | none built |
| day-61, added | 335–338 | 176–186 | 81–82 of 84 | 76–83 |
| day-85, added | 156–158 | 182–190 | 35 of 36 | 126–130 |

One job at a time, with the added decorations:

- **Planters** do the most for residents: 5.2–6.1 in day-61 and 14.0–17.0 in
  day-85. They hardly change makers in day-61, and take 2 off in day-85.
- **Benches** take about 1 off makers' stress.
- **Fountains** take off about 1.
- **Murals** add $1,300 a day in day-61 and $1,800 in day-85, and are the only
  job that moves the elevator wait: in day-61, 14 murals took it from 7.3 to
  7.5–7.6 minutes, because 81 more visitors a day ride up. Day-85 didn't move.

**The day-103 tower**, with the decorations its player had already built (75
of them), over a week, three runs with the jobs and three without: about 100 people a day sat
on a bench, 50 had a planter's tile, and the murals brought all 30 of their
visitors. The elevator wait stayed at 9.1 minutes. Makers' average stress was 26–27
rather than 29–30, and residents' didn't change (27–28 and 26–28).
10 of its 17 benches were near enough to an elevator.

### What to watch in the playtest

- A tower as it is hardly changes. A tower with a planter beside nearly every
  room (about $1.4 million) takes residents' stress down by a quarter to a
  half: 2–5 points, and 2–4 fewer in the red. If that's too much for a
  decoration, 25% rather than 50% faster is the change to try.
- Waits should not move, and with many murals they do, a little (0.25 of a
  minute). If that matters, 4 visitors a mural rather than 6 is the change to
  try.
