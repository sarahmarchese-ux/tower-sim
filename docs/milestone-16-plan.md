# Milestone 16 plan: incidents, Security and the clinic

Scoped on 2026-12-31. Slice 1, kitchen fires and the guards who respond,
slice 2, the clinic, slice 3, burst pipes, slice 4, workshop accidents, and
slice 5, stuck elevators, are built (see
[What slice 1 built](#what-slice-1-built),
[What slice 2 built](#what-slice-2-built),
[What slice 3 built](#what-slice-3-built),
[What slice 4 built](#what-slice-4-built) and
[What slice 5 built](#what-slice-5-built)). Milestone 17 is tools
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
2. **The clinic.** Done. The room, its staff and hours, visits, house calls and
   recovery. Second, so it can be ready before the two weeks' grace runs
   out.
3. **Burst pipes.** Done. Water to the floor below, and cleaning by Housekeeping.
4. **Workshop accidents.** Done. One rule, four stories.
5. **Stuck elevators.** Done. Last, and gently: elevators are already the biggest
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
- **The notices** name every kind, from its `canHappen`. A tower that had its
  notice before a kind existed gets a short one by itself, from `newNotice`,
  and a few days' grace (since slice 3).
- **The clinic** looks after anyone passed to `Incidents.hurt`, so a workshop
  accident's makers need nothing more. Anything that empties a room should
  leave those who are waiting for the nurse (`Clinic.isWaiting`), as
  `Incidents.clearOut` does.
- **Closing a room** with `Incidents.closeRoom` works for studios, storefronts
  and, since slice 3, condos and hotel rooms.
- **If a room's people come and go** during the day, as makers do, give the kind
  a `drawnFrom` (since slice 4): one room is drawn first, each as likely as the
  next, and the incident waits for it.
- **An incident in a shaft** instead of a room has a `shaft`, saved by its id, and
  its kind has `inShaft` (since slice 5). `Incidents.scenes` is where a guard could
  deal with it, which may be several places.
- **At night** an office has two guards, and break-ins are only stopped while
  one of them is in. One incident at a time never takes both.
- **For the playtest:** the bills are small beside what these towers make, and
  at 3× speed a fire can be over in a couple of seconds.

## What slice 2 built

The Clinic is in `clinic.js`, with the proposed width, cost, wages, hours and
places. What was settled or changed on the way:

- **Who goes out.** The nurse on duty makes the house calls, one at a time.
  The doctor always stays, so the clinic stays open by day.
- **A short trip** is one that adds no stress: one that feels like up to 30
  minutes, with queueing counted twice, or 15 for a hotel guest. A limit of
  20 brought in only 1–3 people a day.
- **House calls to hurt people** go on day and night, straight from one to
  the next. If nobody hurt needs one, the day's one call to someone in the red
  sets off between 9am and 6pm.
- **Waiting for the nurse.** Someone hurt who can't make the trip stays where
  they are for up to 90 minutes, if a nurse is at work and has a way there.
  Visitors from outside do the same and then go home. If no nurse can come,
  they go home at once, as before.
- **Kitchen keepers and the tower's own staff** aren't on the list of people
  who can travel to the clinic, so they're only seen by the nurse. Medics see
  to each other.
- **Visits by people in the red** come 45–85 minutes apart, 10 a day at most,
  until 7pm. Who comes is chosen at random from those near enough, not by who
  needs it most, so it isn't a rescue service for the weekly review.
- **Messages.** A fire that hurt someone now ends by saying that the clinic
  will see them, or, without one, that a Clinic would have them better in a
  day. So a tower whose incidents had already begun hears about it too. The
  two notices say the same in a tower without a clinic.
- **In a save**, a visit, a nurse's patient and the clinic's notes for the day
  are only there when there's something to note. `SAVE_VERSION` is unchanged,
  and older saves load and save back the same.

### Measured

Ordinary play, over three weeks once incidents had begun, six runs each. The
clinic stood on 7F in place of one studio, which was knocked down in the runs
without a clinic too. Each cell is the range over the runs, then the average.

| | Day-61 without | Day-61 with | Day-85 without | Day-85 with |
| --- | --- | --- | --- | --- |
| Average public elevator wait, minutes | 7.25–7.38 (7.33) | 7.30–7.36 (7.34) | 7.72–7.85 (7.78) | 7.72–7.85 (7.80) |
| Makers and residents in the red at 8am | 18–23 (20.0) | 18–21 (19.0) | 37–43 (40.6) | 36–42 (38.6) |
| Average stress, makers and residents | 12.5–13.9 (13.1) | 12.4–13.6 (13.2) | 21.0–22.2 (21.8) | 20.5–22.4 (21.6) |
| Rooms that emptied, a run | 18–21 (19.0) | 15–17 (15.5) | 13–16 (14.8) | 7–17 (11.7) |
| Visits to the clinic a day | – | 2.7–3.3 (3.0) | – | 4.3–5.1 (4.7) |
| House calls a day | – | 0.4–0.5 | – | 0.5–0.7 |

So it's a comfort and not a cure: waits and average stress stayed the same,
and there were one or two fewer people in the red each morning. About three
fewer rooms emptied in three weeks, which is the biggest effect it has. If that
feels like too much in play, `RELIEF_STRESS` is the number to lower.

It sees fewer people than the 10 a day proposed. Each person in the red comes
once a week at most, and many are too far away. On some days nobody in reach
of a house call is in the red.

How quickly hurt people recovered, with a fire most days for 12 days and no
guard allowed to come, three runs each (60 fires in the day-61 tower and 42 in
the day-85 one). Visitors from outside aren't counted:

| | Day-61 without | Day-61 with | Day-85 without | Day-85 with |
| --- | --- | --- | --- | --- |
| Days to recover, average | 3.0 | 1.8 | 3.0 | 2.3 |
| Better within a day and a half | 0 of 53 | 28 of 47 | 0 of 41 | 14 of 38 |
| Time until they were seen, middle | – | 58 min | – | 42 min |
| Visitors seen to on the spot | – | 27 of 102 | – | 3 of 75 |

The time until they were seen includes the visitors. The rest were hurt at
kitchens out of reach of the nurse and too far to walk from. In both towers
the kitchens are spread over the whole width, and one clinic's 60 tiles cover
about 60% of its floors in the day-61 tower. So where it goes matters, and a
tower this wide has a use for a second one.

**The day-89 tower** (645 people, 14 floors, 374 tiles wide), for a week, two
runs each, with no clinic, one on 6F or a second on 9F as well. The clinics
saw 6 people a day with one and 14–16 with two. People in the red each morning
(26–28% of makers and residents), average stress and the 9-minute elevator
wait were the same in all three. With a late fire every day, in one run each,
hurt people recovered in 1.4 days on average with two clinics and 3.1 with
none. So in a tower this busy a clinic is for the hurt, and barely touches
everyday stress.

## What slice 3 built

Burst pipes are in `pipes.js`, with the decided costs, 30 minutes and 2 days.
What was settled on the way:

- **Where and when.** In sold condos, and hotel rooms guests can get to, at
  any time of day or night. An unsold condo has its water turned off. On a day
  when a fire could happen too, each is as likely as the other. The number of
  incidents is unchanged.
- **The burst room stays open** and only needs cleaning, in time or not. A
  condo's owners live round it. A hotel room's guests check out at once. They
  keep the nights they've slept, which were paid for each midnight, they
  don't pay for tonight, and there's no review. A booking for later today goes
  elsewhere.
- **"Below"** is every room on the floor underneath with at least a tile under
  the burst room, let or not. Studios, storefronts, condos and hotel rooms
  close. Housekeeping, Security and the Clinic get wet but stay open, as they
  do with smoke. A lobby, sky lobby, car park, decoration, shaft, stairs or
  bare floor takes no harm, and the message says nothing had to close.
- **"2 days" is today and tomorrow,** as 3 days was for a kitchen, so rooms open
  again at midnight, 1 to 2 days later.
- **What closed means.** A condo's owners stay elsewhere, out of the building,
  and come home when it opens. They rest meanwhile, so it costs them no stress
  but the trip out. Hotel guests check out as above, and nobody can book. Makers
  and keepers stay at home, and a studio still owes its rent. Nobody new moves
  in until it opens.
- **Nobody is judged at the weekly review** if their room was closed on the day
  before it. That now goes for studios closed by smoke too.
- **Owners with no way out** of the building stay at home, closed or not:
  failing to leave is stressful.
- **Cleaning.** Housekeeping cleans the burst room and those it dripped on, once
  the water has stopped. If it hasn't by the midnight two days on, cleaners come
  from outside, free. That's when rooms below reopen anyway, so what a tower
  with no housekeepers loses is a night or two in the burst hotel room. The
  message says so.
- **The short notice** comes as soon as a tower that had the old notice is
  played. The first burst can come at 9am three days later, or when the two
  weeks are up if that's later.
- **The slow-guard warning** is on a condo's or hotel room's tooltip. The notices
  name floors up to six, and after that say "24 of the 62 condos and hotel
  rooms".
- **A bug found on the way:** makers sent home from a studio closed in the
  afternoon could take the elevator queue for a lunch queue, give up, and walk
  back in. Smoke could already do that. They go home now.
- **In a save,** a wet room has `cleanersAt`, and `incidents` has `kindsFrom`:
  which kinds the tower has been told about. `SAVE_VERSION` is unchanged, and
  older saves load and save back the same.

### Measured

A burst in every sold condo and hotel room, in a mixed order round the clock,
about two hours apart:

| Tower | Test bursts | In time | Median | Slowest | Estimated / taken, on average | Rooms closed by a late one |
| --- | --- | --- | --- | --- | --- | --- |
| Day-61 | 62 | 37 | 24 min | 47 min | 25 / 25 min | 1, once 2 |
| Day-85 | 49 | 33 | 17 min | 38 min | 24 / 20 min | 1, twice 2 |

Rooms were closed for 1.1 to 2 days, 1.5 on average. Of the 41 late ones, all
but 2 were in a room whose tooltip warns of it, and only 1 of the 40 rooms with
a warning was reached in time.

Ordinary play, over three weeks once incidents had begun, eight runs each in the
day-61 tower and four in the day-85 one. "Before" is slice 2. Each cell is the
range over the runs, then the average:

| | Day-61 before | Day-61 after | Day-85 before | Day-85 after |
| --- | --- | --- | --- | --- |
| Fires a week | 0.7 | 0.3 | 0.3 | 0.3 |
| Burst pipes a week | – | 0.3 | – | 0.4 |
| Burst pipes in time | – | 7 of 8 | – | 4 of 5 |
| Cost of burst pipes a week | – | $2,700 | – | $4,200 |
| Cost of all incidents a week | $12,100 | $7,700 | $10,000 | $10,800 |
| Rooms closed by leaks, all runs | – | 1 | – | 1 |
| Rooms that emptied, a run | 15–20 (17.9) | 17–21 (18.3) | 11–20 (16.0) | 10–20 (15.8) |
| Average public elevator wait, minutes | 7.28–7.36 (7.32) | 7.32–7.41 (7.35) | 7.76–7.84 (7.80) | 7.74–7.82 (7.78) |
| Makers and residents in the red at 8am | 17–20 (18.7) | 18–24 (20.4) | 40–48 (43.2) | 38–48 (40.6) |
| Money made a week | $1.14–1.19 million | $1.16–1.20 million | $1.59–1.62 million | $1.59–1.61 million |

The day-61 tower's extra one or two people in the red look like chance. With
incidents turned off, the old and new code played the same three weeks to
exactly the same result, twice, and those two runs had 21 and 25 in the red.

With a burst every day, far more than the game ever has (four runs each):

| | Day-61 | Day-85 |
| --- | --- | --- |
| In time | 60 of 86 | 56 of 84 |
| Cost a week | $90,000 | $93,000 |
| Rooms closed by leaks, all runs | 29 | 31 |
| Rooms that emptied, a run | 18–20 (18.8) | 11–18 (14.5) |
| Average public elevator wait, minutes | 7.33–7.38 (7.36) | 7.70–7.81 (7.75) |
| Makers and residents in the red at 8am | 17–25 (20.6) | 39–43 (41.1) |

In two of those runs of each tower, 1 of the 32 closed rooms had emptied by the
end: a condo whose owners were too stressed at a later review.

**For the playtest:** a late burst usually closes only one room in these towers. At $30,000 against
about $1.2 million a week, a burst pipe is more a story than a cost.

**The day-89 tower** (645 people, 3 Security offices, 3 staff lifts), with a
burst nearly every day for a week, three runs: guards were in time for 19 of 19,
in 8–30 minutes, 18 in the middle. The only rooms they'd be slow to reach are
6 of its 85 condos and hotel rooms, all at the far right on tile 146. The
elevator wait stayed at 9.0–9.1 minutes, as without bursts.

## What slice 4 built

Workshop accidents are in `accidents.js`, with the decided costs, 30 minutes and
3 days. What was settled on the way:

- **Which studio.** One is drawn from all those let and open, each as likely as
  the next, and the accident waits until one of its makers is in. Picking from the
  studios with somebody in at the time would have favoured Jewellery, whose one
  maker is out at lunch more often than all three of Woodwork's.
- **When.** Between 9:30am and 4:30pm on weekdays, when everyone's at work but for
  lunch. On a weekday a fire, a burst pipe and an accident are each as likely as
  the next. At weekends only the first two can happen. The number of incidents is
  unchanged.
- **The makers who are in stay** to deal with it, through lunch and home time if
  need be. Once the guard has been, or 30 minutes are up, they go home. Anyone out
  at lunch or on their way in stays away. One maker is hurt at most, picked from
  those who stayed. If the makers have moved out meanwhile, nobody is.
- **"Tomorrow" is the next working day.** After an accident on a Friday the makers
  are back on Monday, in time or not, and the messages say so. After a late one on a
  Wednesday or Thursday they're back on Monday too. Three days still means today and
  the next two, as for a kitchen. The same goes for a studio closed by a leak or
  smoke: it now says "on Monday" rather than "tomorrow" on a Friday.
- **Stories.** Each craft has three ways of telling its accident, such as "A sewing
  machine has swallowed a quilt and won't stop" and, if it ends badly, "the quilt had
  taken the next three with it". Which one it is is picked when it starts, and saved.
- **The notices** are up to about 570 letters in these towers, which is 34 seconds on
  screen. The short one for a tower that has already had its notice is about 320. When
  more than six floors are too far they give a count: "33 of the 107 studios".
- **The slow-guard warning** is only on the tooltips of studios guards would be
  slow to reach. That's 3 of 81 in the day-61 tower and 33 of 107 in the day-85 one.
- **Two fixes on the way.** A maker the clinic's nurse was seeing when an accident
  started would have walked out in the middle of it. And makers or keepers of a
  closed room with no way out of the building tried the door every half hour, at 10
  stress a time. Now they carry on as usual, as a closed condo's owners did.
- **In a save,** the incident has its `story`, and one that's waiting for a maker to
  come back has the studio's `roomId`. `SAVE_VERSION` is unchanged, and older saves
  load and save back the same.

### Measured

An accident in every studio, in a mixed order in working hours, two runs each:

| Tower | Test accidents | In time | Median | Slowest | Estimated / taken, on average | Makers hurt |
| --- | --- | --- | --- | --- | --- | --- |
| Day-61 | 157 | 152 | 14 min | 46 min | 17 / 15 min | 5 |
| Day-85 | 211 | 171 | 19 min | 55 min | 26 / 21 min | 40 |

Of the 45 late ones, 43 were in a studio whose tooltip warns of it. Guards still got to
28 of the 71 in studios with a warning in time, so it's a fair one.

Ordinary play, over three weeks once incidents had begun, six runs each. "Before" is
slice 3. Each cell is the total or the range over the runs, then the average:

| | Day-61 before | Day-61 after | Day-85 before | Day-85 after |
| --- | --- | --- | --- | --- |
| Incidents of any kind a week | 0.9 | 0.9 | 1.2 | 0.7 |
| Workshop accidents, in 18 weeks | – | 2 | – | 2 |
| Reached in time | – | 2 of 2 | – | 1 of 2 |
| Cost of accidents a week | – | $600 | – | $1,700 |
| Cost of all incidents a week | $15,000 | $14,200 | $17,800 | $13,900 |
| People hurt, all kinds, in 18 weeks | 5 | 3 | 5 | 10 |
| Studios that emptied, a run | 3–6 (4.5) | 3–6 (4.3) | 7–13 (10.3) | 10–15 (12.5) |
| Rooms of any kind that emptied, a run | 16–19 (17.7) | 15–18 (16.8) | 9–15 (12.8) | 13–18 (15.5) |
| Average public elevator wait, minutes | 7.31–7.39 (7.34) | 7.29–7.44 (7.36) | 7.71–7.77 (7.76) | 7.70–7.84 (7.75) |
| Makers and residents in the red at 8am | 18–24 (21.1) | 21–26 (22.0) | 38–42 (40.6) | 37–43 (40.3) |
| Money made a week | $1.17–1.20 million | $1.16–1.20 million | $1.57–1.61 million | $1.56–1.61 million |

Accidents are rare enough that the rest is chance. None of the studios that emptied had
had one. With incidents turned off, the old and new code played the same three weeks to
exactly the same result, in two runs of each tower, and the day-85 tower then emptied
17 and 20 rooms.

With an accident every weekday, far more than the game ever has (three runs each):

| | Day-61 | Day-85 |
| --- | --- | --- |
| In time | 40 of 45 | 35 of 45 |
| Cost a week | $36,000 | $47,000 |
| Makers hurt, in 9 weeks | 5 | 10 |
| Studios that emptied, a run | 4–7 (5.7) | 10–12 (11.3) |
| Of those, ones that had had an accident | 0 | 2, both in one run |
| Average public elevator wait, minutes | 7.36–7.42 (7.38) | 7.72–7.75 (7.73) |
| Makers and residents in the red at 8am | 21–25 (22.8) | 34–38 (36.1) |

**For the playtest:** towers of this size had an accident only about every two months. So it may be
worth looking at whether players meet all four crafts' stories often enough.

**The day-89 tower** (184 studios, 3 Security offices), for a week in four runs,
three of them with an accident nearly every weekday: guards were in time for 14 of
14, in 6–27 minutes, 18 in the middle. 14 of the studios would usually take 30
minutes or more, most of them on the lowest and highest floors. The elevator wait
stayed at 9.0 minutes.

**For the playtest:** in the day-103 tower, a pipe burst in a condo at tile 146, and both
housekeepers from an office at tile -76 walked there and back, about 80 minutes each way,
ending the day at 80 and 87 stress. The condo could be lived in meanwhile, and cleaners
from outside would have come two days on. So maybe housekeepers should leave a wet room
to them if it's too far for a comfortable trip (hotel rooms excepted).

## What slice 5 built

Stuck elevators are in `stuck.js`, with the decided 30 minutes and 2 hours. What was
settled on the way:

- **Which one, and when.** One is drawn from all the elevators, expresses and staff
  lifts, each as likely as the next, leaving out an express with nowhere to go. That's
  some time between 7am and 10pm, any day. It then waits until somebody is riding in
  it, so there's always a story. On a weekday each of the four kinds is as likely as
  the next, and the number of incidents is unchanged.
- **How a guard frees it.** They wind the car to them by hand from any floor it
  passes, a minute for each floor, and open the doors. They go to whichever floor is
  quickest, winding included, and never by the stuck elevator itself. At first a guard
  had to get to the floor the car was on. In a small tower that could mean a 54-minute
  walk round by the other elevator, with the stuck one's own door just along their
  corridor. Now an office near an elevator is near all of it, even if it's the only
  one in the tower. Two or three minutes a floor made little difference: guards were
  in time as often, and took 1–5 minutes longer in the middle.
- **Free, not put out.** Once it's going, people ride on to their own floors. Having
  them all get out and queue again would only add to the stress.
- **A little stress is 5, and a lot more is 20:** 5 as it stops, and 15 more when 30
  minutes are up. The time inside isn't counted as part of the trip. If it were, 2
  hours would send anyone to 100.
- **People queueing for it** look for another way one after another, half a minute
  apart, so each sees the queue the last one joined. The route planner adds the time
  it's likely to be stuck to its queue, so they, and anyone setting off later, go
  another way if one's about as good. If there isn't one they wait, and only 5 minutes
  of the hold-up count as waiting. Visitors from outside go home after a while, as they
  would from any long queue.
- **Nobody gets out early.** If the room they were going to is demolished, or the way
  on from there, or they're moving out, they work out a new trip once they're free. At
  30 minutes a housekeeper's room or a nurse's patient goes to someone else who can.
- **Demolishing the shaft** lets everyone out where they are. There's no bill, in time
  or not.
- **The slow-guard warning** is on a shaft's tooltip, for how long it would take on
  average wherever the car stopped. The notices give a count: "4 of the 13 elevators".
  The longest notice in these towers is now about 620 letters, or 37 seconds on screen.
- **In a save,** the incident has a `shaftId` and its `roomId` is null. `SAVE_VERSION`
  is unchanged, and older saves load and save back the same.

### Measured

Every shaft stuck in turn between 7am and 9pm, in a mixed order, eight times round:

| Tower | Shafts | Times stuck | In time | Median | Slowest | Estimated / taken, on average |
| --- | --- | --- | --- | --- | --- | --- |
| Day-61 | 13 | 102 | 79 | 19 min | 45 min | 21 / 20 min |
| Day-85 | 9 | 70 | 54 | 17 min | 45 min | 21 / 19 min |

There were 1.4 and 1.8 people inside on average, and 7 at most. Shafts that warn of it
are 4 of 13 and 2 of 9. Guards got to those in time 8 times out of 31 in the day-61 tower
and never in 16 in the day-85 one. So 39 of the 39 late ones were at a shaft that warns of it.

What it did to people, by playing the same moment twice from the same save and dice,
with and without the elevator stuck, and comparing everyone 90 minutes after it was
freed:

| | Day-61, in time | Day-61, late | Day-85, in time | Day-85, late | Day-61, 2 hours | Day-85, 2 hours |
| --- | --- | --- | --- | --- | --- | --- |
| Times | 40 | 12 | 28 | 8 | 26 | 18 |
| Minutes stuck, average | 15 | 37 | 14 | 39 | 120 | 120 |
| Stress added to those inside | 4 | 21 | 4 | 22 | 19 | 17 |
| People who queued for it, each time | 0.7 | 0.3 | 1.4 | 1.0 | 0.5 | 1.1 |
| Stress added to them | 5 | 7 | 7 | 7 | 2 | 7 |
| Stress added to everyone else | 0.0 | 0.1 | 0.0 | 0.1 | 0.2 | 0.5 |

"2 hours" is with no guard allowed to go. The most anyone queueing gained was 34. They
walked to another elevator a long way off and queued again.

**At rush hour,** with the longest queue in the tower at the one that stuck (5–11 people),
three runs each at 8:30am and 5:15pm in both towers: the longest queue at any other elevator
went from 8–14 people to 9–13 with a guard on the way, and 9–15 with none for 2 hours. So
nobody stampedes. Between one and two hours after a morning one, 3–5 people were queueing in
the whole tower at any time, as against 3–4 without it. People who had been queueing for it
gained 9–22 stress over the three hours, against 2–13 on the same morning or evening without it.

Ordinary play, over three weeks once incidents had begun, six runs each. "Before" is
slice 4, and "every day" has an elevator stuck every day it could be, far more than the
game ever has. Each cell is the total or the range over the runs, then the average:

| | Day-61 before | Day-61 after | Day-61 every day | Day-85 before | Day-85 after | Day-85 every day |
| --- | --- | --- | --- | --- | --- | --- |
| Incidents of any kind a week | 0.8 | 0.7 | 6.7 | 0.7 | 0.8 | 6.3 |
| Stuck elevators, in 18 weeks | – | 1 | 121 | – | 3 | 114 |
| In time | – | 1 of 1 | 90 of 121 | – | 2 of 3 | 89 of 114 |
| Minutes stuck, in the middle | – | 8 | 22 | – | 30 | 18 |
| Average public elevator wait, minutes | 7.33–7.38 (7.36) | 7.32–7.39 (7.37) | 7.35–7.42 (7.37) | 7.76–7.83 (7.79) | 7.74–7.84 (7.79) | 7.70–7.82 (7.78) |
| Makers and residents in the red at 8am | 19–24 (21.8) | 20–23 (21.7) | 20–25 (22.2) | 39–45 (42.5) | 39–44 (41.8) | 41–48 (43.7) |
| Average stress, makers and residents | 12.3–14.3 (13.4) | 12.9–13.6 (13.2) | 12.8–14.1 (13.5) | 20.8–23.5 (22.2) | 20.9–23.3 (22.2) | 21.6–24.1 (22.7) |
| Rooms that emptied, a run | 13–20 (17.2) | 14–22 (17.2) | 17–21 (19.0) | 12–18 (16.0) | 13–21 (16.7) | 12–21 (15.5) |
| Money made a week | $1.17–1.19 million | $1.16–1.19 million | $1.18–1.20 million | $1.58–1.63 million | $1.56–1.63 million | $1.58–1.62 million |

So the decided numbers don't make a tower worse. Even with one every day, waits and
stress stay within their usual range, or a person or so above it. Of the 207 rooms that
emptied in those runs, 27 (13%) had had somebody stuck, and so had 11–15% of all rooms
by the end. In ordinary play it was 2 of 203.

With incidents turned off, the old and new code played ten days of each tower to exactly
the same result.

**For the playtest:**

- There were 4 stuck elevators in 36 weeks of ordinary play, over the two towers. With four
  kinds sharing one incident a week, or fewer, each is rare.
- Guards nearly always walk along their own floor to it, so how near an office is to the
  elevators matters, and staff lifts hardly do.

**The day-103 tower** (656 people, 21 elevators, 3 Security offices), with one stuck most
days for 4 days, three runs: guards were in time for 11 of 11, in 5–28 minutes, 17 in the
middle, with 1–8 people inside. No shaft warns of a slow guard. The elevator wait was 8.8
minutes and 15–16% of makers and residents were in the red, the same as without it.
