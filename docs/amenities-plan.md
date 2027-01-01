# Amenities plan: the lounge, the common room, and resident parking

Drafted on 2026-12-31, from a playtest of a day-72 tower. Resident parking
(slice 3) was built first, as it's usable at 3★. The lounge and the common
room (slices 1 and 2) are built too, together, as they share one rule. Next
is a playtest to tune all three. The plan has no milestone number: where it fits beside Milestones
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

Every number here is what was built, and is still to be tuned in playtests.

## The Residents' Lounge (built)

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

| | Built |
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

## The Makers' Common Room (built)

- A new room: a kettle, comfy chairs and a pinboard. Decided on
  2026-12-31, because parking and the lounge do nothing for makers.
- It works like the lounge. Makers whose studio is within reach unwind
  faster while they're in peace at work, nobody makes a trip to it, and two
  in reach count once.
- It unlocks at 3★, so it helps on the climb to 4★.
- Built at 12 tiles, $40,000, $500 a day, 3 floors above and below. It's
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

## The lounge and the common room, as built

Every number is as proposed. The rules the plan left open:

- **The reach goes by floors only**, all the way along, as a Security
  office's does. Basements and the ground floor are out for building, but an
  old condo or studio down there is still helped if it's within 3 floors.
- **Only in their own room.** Residents who are out or at dinner, and makers
  who've gone home, rest at the usual speed.
- **In peace.** Someone hearing noise isn't resting, as before, so it does
  nothing for them. A burst pipe, an accident or smoke in somebody's own room
  also puts them back to the usual speed until it's over.
- **People who are hurt** rest faster too, but still not below 25 stress until
  they've recovered.
- **No staff.** It costs its upkeep from the first midnight, and demolishing
  one refunds half. With nobody in it, it's never closed: a burst pipe above
  or a fire next door does it no harm, and smoke doesn't spread to it, so it
  keeps a kitchen fire from the room on its other side, as a gap does. People
  walk past it as they do any room. Stairs and elevators can't go through it.
- **Room for decorations later.** Anything else that speeds up rest adds to
  the bonus rather than multiplying it, and rest is never more than twice as
  fast in all (`MAX_REST_BONUS` in `amenities.js`). So a planter that makes
  rest 50% faster would take a resident with a lounge from 1.5× to 2×, and do
  nothing more for a maker with a common room, who's at 2× already. That's to
  settle when decorations are built.
- **Tooltips and a preview.** Aiming one says which floors it would reach, how
  many condos or studios that is and how many have one already, and shades the
  floors. One that helps nobody, or nobody new, says so. A condo or studio
  says whether it has one in reach, once they're unlocked.
- **Saves.** Nothing new is saved but the rooms themselves, so older saves
  load and save back the same, and `SAVE_VERSION` didn't change.

### How much one covers

One covers 7 floors, however wide the tower is, so **two cover everybody in a
14-floor tower**. Two on 4F and 11F do it in both test towers.

| The best place for one | Condos in reach | Studios in reach |
| --- | --- | --- |
| Day-61 (14 floors, 212 tiles wide) | 30 of 45, from 6F | 46 of 81, from 8F |
| Day-85 (14 floors, 177 tiles wide) | 24 of 29, from 11F | 62 of 107, from 5F or 6F |

That makes placing them easy: there's no choosing between one end of the tower
and the other. If that's too easy in a playtest, the Clinic's 60 tiles either
side is the natural limit to try. The best place for one would then reach 16
of 45 condos and 46 of 81 studios in the day-61 tower, and 24 of 29 and 53 of
107 in the day-85 one.

### Measured

Two weeks in each test save, four runs of each with different dice. "One" is
one lounge and one common room, each on its best floor. "Two" is two of each,
on 4F and 11F, which reaches everybody. Both saves are 3★, so the lounge was
put in without its star. Building costs are left out, but upkeep isn't.
Stress and people in the red are averages from day 4 on, the red counted each
morning at 7am.

| Makers | Average stress | In the red | Studios that left stressed |
| --- | --- | --- | --- |
| Day-85, none | 23–25 | 25–31 of 203 | 6–8 of 107 |
| Day-85, one | 20–22 | 22–29 | 6–8 |
| Day-85, two | 16–18 | 17–23 | 4–5 |
| Day-61, none | 14–15 | 12–14 of 156 | 4–5 of 81 |
| Day-61, one | 12–15 | 9–13 | 2–4 |
| Day-61, two | 10–14 | 6–12 | 1–4 |

| Residents | Average stress | In the red | Condos that left | Refunds |
| --- | --- | --- | --- | --- |
| Day-85, none | 23–25 | 13–17 of 87 | 0–2 of 29 | $0–60,000 |
| Day-85, one | 17–21 | 8–14 | 0 | $0 |
| Day-85, two | 15–20 | 7–14 | 0 | $0 |
| Day-61, none | 11 | 5–6 of 134 | 2–3 of 45 | $60,000–90,000 |
| Day-61, one | 9 | 4–5 | 2 | $60,000 |
| Day-61, two | 7 | 1–3 | 1–2 | $30,000–60,000 |

| The whole tower | Minutes queueing, on a trip with a queue | Money a week |
| --- | --- | --- |
| Day-85, none | 7.8–7.9 | $1.60–1.63 million |
| Day-85, one | 7.8–7.9 | $1.58–1.60 million |
| Day-85, two | 7.8 | $1.54–1.57 million |
| Day-61, none | 7.8–7.9 | $1.21–1.22 million |
| Day-61, one | 7.8–7.9 | $1.15–1.18 million |
| Day-61, two | 7.8–7.9 | $1.11–1.14 million |

So waits don't move, and neither room pays for itself: two of each cost
$77,000 a week to run, and the tower is $63,000–86,000 a week worse off on
average. They buy calmer people, not money.

**The day-103 tower** (4★, 14 floors, about 390 tiles wide, 70 condos and 178
studios), with lounges on 4F and 11F and common rooms on 5F and 12F. Together
they reach everybody, for $580,000 and $11,000 a day. Averages of mornings 3
to 7 of a week, three runs each. The last row only marks who would be in
reach (two runs), with two of each in their best places and a limit of 60
tiles either side: 50 of 70 condos and 95 of 178 studios.

| | Makers' stress | Makers in the red | Residents' stress | Residents in the red | Elevator wait |
| --- | --- | --- | --- | --- | --- |
| None | 29–30 | 20–24% | 26–28 | 15–18% | 9.1 minutes |
| Two of each, as built | 24–25 | 17–19% | 20–21 | 11–12% | 9.1 minutes |
| Two of each, with a 60-tile limit | 26–27 | 18–20% | 21 | 10–11% | 9.1 minutes |

**They don't make up for bad elevators.** The same two towers with their three
tallest elevators that could be spared knocked down, two runs each:

| Three elevators fewer | Makers' stress | Residents' stress | Studios and condos that left stressed |
| --- | --- | --- | --- |
| Day-85, no amenities | 36 | 36–37 | 32–39 |
| Day-85, two of each | 31–33 | 27–29 | 17–23 |
| Day-61, no amenities | 44 | 24–28 | 27–35 |
| Day-61, two of each | 38–41 | 22–23 | 21 |

Even with everybody in reach, both towers were much worse off than with their
elevators and no amenities at all.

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

1. **The lounge.** Done. The room, its 4★ lock, its reach, faster rest,
   tooltips, tests, and a check on the day-61 and day-85 saves.
2. **The Makers' Common Room.** Done, together with slice 1. The same rule for
   studios, measured on both saves.
3. **Resident parking.** Done, ahead of slice 1. Spaces for condos, the
   stress and the bonus, the notice and grace week, tooltips, and tests
   with older saves.
4. **Playtest.** Next. Tune them together on real towers, and update the
   README. To look at: whether two covering a whole 14-floor tower is too
   easy, and whether the lounge feels worth $5,000 a day.
