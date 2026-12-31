# Amenities plan: the lounge, the common room, and resident parking

Drafted on 2026-12-31, from a playtest of a day-72 tower. Resident parking
(slice 2) is built, ahead of the lounge because it's usable at 3★; the
lounge and the common room aren't yet. The plan has no milestone number: where it fits beside Milestones
16 and 17 (see [roadmap.md](roadmap.md)) is still to be decided.

## Goal

Give condo residents something to like. Today they can be stressed by
trips and noise, and the only thing that makes them feel better is
resting, slowly, at home or out of the building. In the day-72 tower
(13 floors, 46 condos), about 97% of their stress came from elevator waits
and the rest from stairs.

Amenities should help, not cancel out bad elevators: moving people around
stays the main puzzle.

## Decisions

| Question | Decision |
| --- | --- |
| The first amenity | A Residents' Lounge, unlocked at 4★ as one of its rewards |
| For makers | A Makers' Common Room, unlocked at 3★ |
| Prices | Anything unlocking at 4★ or higher costs more, to build and to run (see [roadmap.md](roadmap.md)) |
| Resident parking | From 3★, when parking unlocks, residents expect it: no space is a stress, a space is a small bonus |
| Whose spaces | Residents get their own reserved spaces, apart from visitors' |
| Parking and elevators | Kept apart. A space doesn't change how residents travel, and gives nobody a shortcut past a queue |

Every number for the lounge is a proposal, to tune in playtests. Resident
parking's are what was built, and are still to be tuned too.

## The Residents' Lounge

- A new room: sofas, a knitting circle and a tea urn.
- Residents whose condo is within reach unwind faster while they're at
  home in peace. It reaches its own floor and a few either side, as a
  Security office does.
- Nobody makes a trip to it. A visit would mean another elevator ride,
  the very thing that stresses them.
- Two lounges in reach count once, so they're for spreading out, not
  stacking.
- It doesn't help a resident who's hearing noise: they aren't resting.
- It goes on 2F or higher: not in a basement, and not on the ground floor,
  which is for the lobby and storefronts.
- Its tooltip says which floors it reaches and how many condos that is. A
  condo's tooltip says whether it has a lounge.

| | Proposed |
| --- | --- |
| Width | 12 tiles |
| Cost | $250,000 (first drafted at $40,000) |
| Upkeep | $5,000 a day (first drafted at $500) |
| Unlocks at | 4★ (decided) |
| Reach | 3 floors above and below |
| Rest at home | Half as fast again (1.5×) |

A trial in the day-72 tower, as if every condo had a lounge in reach, over
12 days (two runs each):

| Rest at home | Residents' average stress | In the red, of 138 | Condos that left stressed | Refunds |
| --- | --- | --- | --- | --- |
| As now | 26–32 | 30–40 | 7 | $210,000 |
| 1.5× | 21–23 | 25–31 | 1–2 | $30,000–60,000 |
| 2× | 13–15 | 8–9 | 0 | $0 |

At 2× the elevators hardly matter to residents any more, so 1.5× is the
starting point: a comfort, not a cure. Two lounges would reach every condo
in that tower.

## The Makers' Common Room

- A new room: a kettle, comfy chairs and a pinboard. Decided on
  2026-12-31, because parking and the lounge do nothing for makers.
- It works like the lounge. Makers whose studio is within reach unwind
  faster while they're in peace at work, nobody makes a trip to it, and two
  in reach count once.
- It unlocks at 3★, so it helps on the climb to 4★.
- Proposed: 12 tiles, $40,000, $500 a day, 3 floors above and below. It's
  a 3★ room, so it isn't priced like the lounge.
- It needs a stronger effect than the lounge. In a trial in the day-72
  tower, as if every studio had one in reach, 45–47 makers were in the red
  on the eighth morning as now (three runs), 39–41 when they unwound 1.5
  times as fast (three runs), and 35 at twice as fast (one run). So 2× is
  the starting point.

In the day-72 tower, over eight days and three runs, 23–65 of about 285
makers were in the red each morning, and 23–38 of about 135 residents. So
residents are the more stressed of the two for their number, but most of
the people in the red are usually makers.

## Resident parking (built)

- Each sold condo wants one space, shared by its household.
- Spaces are reserved. The player marks a car park "Residents" or
  "Visitors", and only those people use it, so it's clear who is short.
  A new car park, and every one in an older save, starts as "Visitors".
- **Without a space**, its residents gain a little stress each day, named
  in the tooltip as "nowhere to park".
- **With a space**, they get a small daily bonus.
- Residents still come and go by the lobby, exactly as now. The space is
  theirs; it isn't a way in.
- It has to be gentle: an unhappy condo owner who leaves gets their money
  back, so a harsh rule would cost a tower a lot at once.
- Older saves: residents shouldn't all turn unhappy on loading. The demand
  starts at 3★, after a notice in the game and a week's grace.

In the day-72 tower, 46 condos would want 46 spaces. It has 135, of which
visitors use about 60 on average on weekdays and 81 at weekends, and all
of them at the busiest times.

### What was built

- **The numbers.** Without a space, each resident gains 2 stress a night;
  with one, they lose 1 (`NO_SPACE_STRESS` and `SPACE_COMFORT` in
  `parking.js`). A full day's rest takes off 12, so calm residents sleep
  off a missing space, and it tells on those who already have long waits.
- **When.** At midnight, after any weekly review.
- **The week's grace** starts, with a notice, when a tower reaches 3★ or
  when an older 3★ save is first played on. A second notice comes when the
  week is up, if any condo is short. A space is a comfort from the first
  night, even during the week.
- **Who gets a space.** The condos sold longest ago come first. It's
  worked out afresh rather than saved, so a condo sold later never takes
  one from an earlier one.
- **Switching.** With no tool picked, click a car park and choose Visitors
  or Residents; "Set for this floor" does the whole floor. Drivers already
  parked finish their visit, and a condo gets the space once their car has
  gone.
- **Who's short.** Car park and condo tooltips, and the car park's panel,
  say how many sold condos are short of a space.

### Measured

Four runs of each, with different dice, on the two test saves (both
already 3★). Spending is everything the shops, cafés, restaurants and Snack
Bars took.

| Two weeks past the grace week | Residents' average stress | In the red | Condos that left | Refunds | Visitor spending a day | Drivers a day |
| --- | --- | --- | --- | --- | --- | --- |
| Day-85, as before | 20–24 | 13–17 of 87 | 0–1 of 29 | $0–30,000 | $35,400–36,200 | 206–209 |
| Day-85, no residents' spaces | 23–27 | 14–18 | 1–2 | $30,000–60,000 | $35,400–36,200 | 207–209 |
| Day-85, 2 of 4 car parks for residents | 19–23 | 11–16 | 0–1 | $0–30,000 | $33,800–34,400 | 159–162 |
| Day-61, as before | 11–13 | 4–9 of 134 | 2–3 of 45 | $60,000–90,000 | $34,000–34,700 | 154–156 |
| Day-61, no residents' spaces | 14–16 | 8–13 | 2–3 | $60,000–90,000 | $34,000–35,000 | 154–157 |
| Day-61, 8 of 22 car parks for residents | 9–10 | 3–6 | 2 | $60,000 | $34,500–34,800 | 148–151 |

At 3 stress a night, having no spaces raised the average to 24–29 in the
day-85 tower and 16–18 in the day-61 one, with 1–3 condos leaving. The
gentler 2 was kept, as the day-72 tower's residents were more stressed to
begin with. Over four weeks in the day-85 tower, 1–5 condos left without
spaces, against 1–2 as before (two runs each).

Then the day-72 tower (46 condos, 138 residents), over 12 days with the
grace week skipped, two runs each:

| | Residents' average stress, day 5 | Day 12 | Condos that left | Refunds | Drivers a day |
| --- | --- | --- | --- | --- | --- |
| As before | 31–32 | 25–26 | 6–7 | $180,000–210,000 | 601–604 |
| No residents' spaces | 36 | 27–31 | 8–9 | $240,000–270,000 | 598–603 |
| 50 of 135 spaces for residents | 27–29 | 26–28 | 3 | $90,000 | 461–463 |

The tower's money after 12 days came out the same, $5.02–5.05 million, in
all six runs. So 2 and 1 are kept for now.

## Still to decide

1. Does a content condo pay anything back beyond fewer refunds, such as a
   small weekly fee? Suggested: not at first.
2. What else 4★ gives, and what 5★ asks for: see "4★ rewards and the road
   to 5★" in [roadmap.md](roadmap.md).

## Build slices

1. **The lounge.** The room, its 4★ lock, its reach, faster rest, tooltips,
   tests, and a check on the day-61 and day-85 saves.
2. **The Makers' Common Room.** The same rule for studios, with a trial on
   real towers first to set its numbers.
3. **Resident parking.** Done, ahead of slice 1. Spaces for condos, the
   stress and the bonus, the notice and grace week, tooltips, and tests
   with older saves.
4. **Playtest.** Tune them together on real towers, and update the README.
