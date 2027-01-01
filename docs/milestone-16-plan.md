# Milestone 16 plan: incidents, Security and the clinic

Scoped on 2026-12-31. Slice 1, kitchen fires and the guards who respond, is
built (see [What slice 1 built](#what-slice-1-built)). Milestone 17 is tools
and polish (see [roadmap.md](roadmap.md)).

## Goal

Things go wrong in a big tower, and how much it hurts depends on how
quickly someone gets there. Today a Security office stops night-time
break-ins just by being near. From this milestone guards also go to the
scene, so where the offices, stairs and staff lifts are starts to matter,
and a clinic looks after anyone who's hurt.

An incident should be a story, not a nuisance. Nobody ever dies: people get
hurt, are looked after and recover.

## Decisions

| Question | Decision |
| --- | --- |
| Which incidents | Kitchen fire, burst pipe, workshop accident, stuck elevator |
| When they start | At 3★, after a notice and about two weeks' grace |
| How often | About one a week in a tower of about 480 people, fewer in a smaller one, up to two a week on the way to 5★. Never two at once |
| Guards' hours | Around the clock, and an office costs twice as much to run: $1,600 a day, up from $800 |
| How guards get there | Whichever is quickest of stairs, staff lifts and public elevators. They queue for a public elevator like everyone else |
| How far guards go | Anywhere in the tower, however far: the guard who can get there soonest goes. Putting the offices somewhere sensible is up to the player |
| In time | Within 30 minutes of game time |
| The clinic unlocks | At 3★ |
| Its staff | 2 nurses and 1 doctor |
| Who can travel to it | Makers, condo residents and hotel guests. Not visitors from outside |
| House calls | One of the three goes, up to 5 floors above or below and 60 tiles either side |

## The incidents

| Incident | Where | Guards arrive in time | Guards are slow |
| --- | --- | --- | --- |
| **Kitchen fire** | Restaurants and cafés | $10,000 of repairs, closed for the day | $50,000, closed for 3 days, spreads next door, and people are hurt |
| **Burst pipe** | Condos and hotel rooms | $5,000, one room to clean | $30,000, and the rooms below close for 2 days |
| **Workshop accident** | Any studio | $5,000, back to work tomorrow | $25,000 of lost stock, closed for 3 days, and a maker is hurt |
| **Stuck elevator** | Any elevator | Out within half an hour, a little stress | Out within 2 hours, a lot more stress |

A workshop accident is told in the studio's own craft, so no one craft is
picked on: a kiln mishap in pottery, a jammed machine in sewing, a sawdust
fire in woodwork, a torch flare-up in jewellery.

A message says what happened, where, and how it ended: "Kitchen fire at the
Restaurant on 2F: a guard put it out in 18 minutes. $10,000 of repairs,
open again tomorrow."

**Can guards be in time?** In the day-72 tower (13 floors, 333 tiles wide),
its two Security offices and two staff lifts would put a guard within 30
minutes of about 209 of 230 rooms where something could happen: 24 of 25
kitchens, 52 of 56 condos and hotel rooms, and 133 of 149 studios. The
slowest was 34 minutes, at the far left end. That's worked out from the
routes, allowing 9 minutes' wait for a public elevator and 4 for a staff
lift, not from a played game. So a good layout is nearly always in time,
and a third office would cover the rest.

Suggested, to settle as each is built:

- A fire spreads to a room touching the kitchen on the same floor. A gap or
  a decoration between them stops it, as it stops noise.
- A burst pipe's room, and the rooms it drips on, need Housekeeping to
  clean them.
- An incident only happens while it makes sense: a fire while a kitchen is
  serving, an accident while makers are at work.
- A tower with no guards who can get there gets the slow result, and the
  message says why.

## Security

- Suggested: an office has four guards, two by day (8am–8pm) and two by
  night (8pm–8am). That's two more people in the tower for each office.
- One guard goes to an incident and the other stays, so an office goes on
  stopping break-ins. Break-ins work as they do now, and aren't one of the
  four incidents.
- An office's 5-floor reach is only for break-ins.
- In older saves, day guards are hired and the cost goes up when the grace
  ends, not when the save is loaded. The notice says so.
- The notice also names any floors guards can't reach within 30 minutes. A
  room's tooltip says so too.

## The clinic

A small urgent care clinic, not a full hospital. First numbers, to tune:

| | Proposed |
| --- | --- |
| Width | 10 tiles |
| Cost | $60,000 |
| To run | $2,000 a day |
| Where | 2F or higher, not in a basement |
| Hours | Open 8am–8pm with the doctor and a nurse; the other nurse is on call at night |

- **Hurt people** gain 25 stress, as a break-in's makers do, and can't rest
  it off until they've recovered. That takes a day once they've been seen,
  and 3 days without.
- **Stressed people** in the red can go too, once a week at most, and feel
  15 better. The clinic sees a limited number a day, suggested 10. It
  shouldn't rescue everyone before the weekly review, or elevators would
  stop mattering.
- **Travelling there:** only when it's a short trip, elevator queues and
  all. Someone hurt who's further away gets a house call.
- **House calls** come to hurt people first. With none, one a day goes to
  the most stressed person in reach. The one on call rides staff lifts, as
  housekeepers and guards do, so calls stay out of the public queues.
- **Visitors** who are hurt are seen to where they are, then go home.
- Its tooltip says which floors and how much of their width it reaches, and
  how many people it saw today.

## Edge cases to check

- An incident in a room that's demolished, or whose tenants leave, before
  the guard arrives.
- A guard whose way is cut off mid-trip, or whose shift ends on the way.
- A stuck elevator that's the guard's own way there, or has the guard in
  it. After 2 hours it always frees itself.
- A shaft demolished while its car is stuck.
- A closed shop or restaurant shouldn't be judged as too quiet at the
  weekly review for the days it was closed.
- Costs that put the tower in debt: the usual week's grace before
  bankruptcy.
- A save made mid-incident, mid-house call or during the grace period loads
  and carries on. The day-61, day-85 and older saves load, save back the
  same and play on.
- Speed: choosing a guard plans routes, so only do it when an incident
  starts.

## Build slices

Each slice is built, tested and reviewed before the next starts. Each has a
trial on real towers, with several runs.

1. **Kitchen fires, and guards who respond.** Done. The notice and grace, how
   often, guards around the clock at the new cost, one guard going to the
   scene, the two results, closed kitchens, spreading, and hurt people.
2. **The clinic.** The room, its staff and hours, visits, house calls and
   recovery. Second, so it can be ready before the two weeks' grace runs
   out.
3. **Burst pipes.** Water to the floor below, and cleaning by Housekeeping.
4. **Workshop accidents.** One rule, four stories.
5. **Stuck elevators.** Last, and gently: elevators are already the biggest
   cause of stress. A slow rescue is fair when the offices are badly
   placed, but a well-placed one should keep it to a little stress.
6. **Playtest and tune.** Costs, how often, and 30 minutes, on real towers.
   Update the README.

## What slice 1 built

`incidents.js` is what every kind of incident shares, and `fires.js` is
kitchen fires. The decisions above are built as they stand. This is what was
settled on the way:

- **When.** The notice comes four hours after the one about resident
  parking, which starts at 3★ too, so each can be read. Incidents begin at
  9am, two weeks after the notice, with a second message.
- **How often.** Population ÷ 480 a week, up to 2. The dice are rolled once a
  day, so there's never more than one a day. An incident that can't happen
  when its time comes waits, and is forgotten at midnight. At weekends cafés
  don't serve the tower's lunch, so only restaurants can catch fire.
- **Which guards, and what they cost.** Until incidents begin, every office
  has its two night guards at $800 a day, whether the tower is below 3★, the
  save is an old one or the office was built during the two weeks. That
  morning they all hire two day guards and cost $1,600. An office built later
  has all four from the start.
- **Shifts overlap by a few minutes,** so somebody is always in. Guards set
  off at about 7:30am or 7:30pm, and leave between 8 and 8:30.
- **Who goes.** Any guard at work in the building, even one still on the way
  to their office. "Quickest" is by the clock: a guard going to an incident
  counts stairs and queues once, where everyone else counts them twice for
  how they feel. They get no place ahead of anyone.
- **What a fire does.** The kitchen closes at once, and its diners leave
  without paying. The keeper and up to two diners stay to fight it, and
  they're the ones hurt if nobody comes in 30 minutes. It burns on until a
  guard arrives or, after an hour, a crew comes from outside.
- **Next door.** It spreads to one touching room at most, and not to a lobby
  or car park. That room gets the smoke: up to two people in it are hurt, and
  a studio or storefront closes for the rest of the day. The $50,000 covers
  it.
- **Hurt people** gain 25 stress. Rest can still take off their other stress,
  but not that 25 until they've recovered.
- **Demolishing a burning kitchen** ends the fire, and the bill as it stands
  is due: $10,000, or $50,000 once it's out of hand. Otherwise knocking a café
  down and rebuilding it would be cheaper than a fire.
- **A keeper who leaves** during a fire or the closed days isn't replaced
  until the kitchen can open.
- **Floors named in the notice** are those with a kitchen. A layout's
  estimate allows 9 minutes' wait for a public elevator and 4 for a staff
  lift, as above.

### Measured

A fire at every kitchen, at three times over lunch or four over dinner, two
runs each:

| Tower | Offices | Test fires | In time | Median | Slowest | Estimated / taken, on average |
| --- | --- | --- | --- | --- | --- | --- |
| Day-61 | 3, and a staff lift | 110 | 92 | 18 min | 50 min | 19 / 19 min |
| Day-85 | 2, both at the left end | 70 | 44 | 28 min | 54 min | 29 / 27 min |

Every late one was at a kitchen the notice names. Guards still got to 2 of
the 20 fires at those kitchens in time in the day-61 tower, and 12 of 38 in the
day-85 one, so it's a fair warning. A late fire hurt 1–5 people, about 3 on
average.

Ordinary play, over three weeks once incidents had begun (skipping the two
weeks' wait), four runs each:

| | Day-61 before | Day-61 after | Day-85 before | Day-85 after |
| --- | --- | --- | --- | --- |
| Fires a week | – | 0.5 | – | 0.75 |
| In time | – | 6 of 6 | – | 4 of 9 |
| Cost of fires a week | – | $5,000 | – | $24,000 |
| People hurt, in 12 weeks | – | 0 | – | 18 |
| Rooms that emptied, a run | 19–20 | 15–20 | 10–16 | 13–16 |
| Average public elevator wait | 7.3–7.4 min | 7.3–7.4 min | 7.7 min | 7.6–7.8 min |
| Average stress, makers and residents | 14–15 | 14–15 | 22–23 | 22–24 |
| Money made a week | $1.21–1.23 million | $1.19–1.21 million | $1.62–1.64 million | $1.57–1.62 million |

One room in the day-85 runs left with someone hurt in it. With a fire every
day, far more than the game ever has, waits (7.3 and 7.6 minutes) and rooms
emptying (17–18 and 15–18) stayed about the same.

**The day-72 tower** (about 480 people, 2 Security offices on 6F and 10F, 2
staff lifts), checked when the slice was merged into the working branch. With
a fire every day, far more than the game has, over four runs of a week: 23 of
24 fires were reached in time, in 5–27 minutes (about 21 in the middle), and
the late one took 35 and hurt 3 people. The notice names 10F. The average
elevator wait stayed at 8.5–8.6 minutes, against 8.6–8.7 with no fires. Two
ordinary weeks happened to have no fire at all.

### For later slices

- **A new kind of incident** goes in a file of its own and adds itself to
  `Incidents.kinds`; the list of what it needs is at the top of
  `incidents.js`. The notice, dice, guards, closed rooms, hurt people and
  saving are shared. If several kinds could happen on a day, one is picked,
  each as likely as the next.
- **The two messages** name kitchen fires only (`giveNotice` and `begin`), so
  each slice should add its own kind. A tower whose incidents have already
  begun won't get another notice, so decide whether a new kind needs one.
- **The clinic** shortens `hurtUntil` on a person (`stress.js`). A fire that
  gets out of hand hurts about 3 people.
- **Burst pipes** can close the rooms below with `Incidents.closeRoom`, which
  closes studios and storefronts. Condos and hotel rooms have no "closed" yet.
- **Workshop accidents** can use `closeRoom` as it is.
- **Stuck elevators** happen in a shaft, not a room. An incident has a `room`,
  which is saved by its id, and `Incidents.scene` is its middle, so those two
  need a shaft as well.
- **At night** an office has two guards, and break-ins are only stopped while
  one of them is in. One incident at a time never takes both.
- **For the playtest:** the bills are small beside what these towers make, and
  at 3× speed a fire can be over in a couple of seconds.
