# The movie theatre

The last of the 4★ perks (see Entertainment in [roadmap.md](roadmap.md)). Agreed on
2027-01-02. Both slices are built, the room and the showings (see "As built"), to be playtested.

## The idea

**A proper night out.** The arcade is somewhere to drop in. The movie theatre has two
showings a night, so a crowd arrives together, sits down together and leaves
together. It's good for people's spirits, and a test of the elevators around it.

| | Starting point |
| --- | --- |
| Size | 24 tiles wide and two floors tall, with the way in on the lower floor |
| Cost | $1,500,000 |
| Upkeep | $25,000 a day, less ticket sales |
| Showings | 6:15pm and 8:45pm every day, 1 hour 45 minutes each |
| Seats | 100 a showing, up to 50 of them for visitors from outside |
| Tickets | $40–60 for visitors; free for everyone who lives, works or stays in the tower |
| A film takes off | 40 stress |
| Noise | None: it's soundproofed |

**Where it goes:** in a basement, or on the first two floors above a lobby or sky
lobby, like the arcade. Its lower floor is the one that counts, so on 3F it reaches
up to 4F.

## Who goes

- **Makers, on their way home.** About 1 in 3 go to the early showing on a weekday, if
  it isn't too far out of their way: about twice the detour they'd make for the arcade.
- **Residents and hotel guests.** About 1 in 4 fancy a film each evening, and go if it's no
  further than they'd go for dinner. They set off 40 to 65 minutes ahead.
- **Visitors from outside** fill up to 50 seats at each showing, on foot or by car.
- **Everyone queues for elevators** like everyone else.
- **Nobody sets off without a seat,** and it's kept for them. Latecomers are let in for
  the first half hour.
- **One evening out each a night:** the arcade or a film, not both. Going to a film never
  costs anybody their dinner.

## What the player sees

- The crowd gathering in the foyer, the lights going down, the flicker of the screen on
  the audience, and everyone streaming out at the end.
- **A new film every week,** with its poster outside. The films are all our own, such as
  "Who Dropped the Stitch?", "The Last Bobbin" and "Attack of the Giant Moth".
- The tooltip says what's on, how many seats are taken, and how many people live or
  work near enough to come, before it's built too.

## The trial

In the day-103 tower, over four days, two runs each. The movie theatre stood in the middle
of 2F, where two sewing studios had been, and one floor tall. Each range is the two runs.

| | Makers' stress | Makers in the red | Residents' stress | Residents in the red |
| --- | --- | --- | --- | --- |
| No movie theatre | 23–24 | 16% | 24–25 | 13% |
| 30 off a film | 22–23 | 13–15% | 24 | 13–15% |
| **40 off a film** | **20–22** | **12–14%** | **23** | **13–14%** |

- About 50 makers went each weekday, and about 8 residents each evening. Visitors
  took all 100 of their seats, and paid about $5,000 a day, so it cost about $20,000 a day to run.
- Evening elevator waits hardly changed: 8.4 minutes against 8.1 to 8.3.
- **It mostly helps makers.** Residents were about the same, give or take what two runs
  can show.
- **Residents mustn't travel far for it.** When they'd go twice as far, their average
  rose from about 25 to 33–34: the trip cost more than the film gave back.
- **They must leave in good time.** Setting off 10 to 25 minutes ahead, and willing to go that
  far, most missed the start, and their average rose to 37.
- **On 16F it does little in this tower,** as only 3 residents and no makers are close enough.
  It wants to be near the ground lobby.

Not tried: the arcade and the movie theatre in the same tower, two floors tall, and a weekend
matinee.

## Build slices

1. **A room two floors tall.** Built. Every room so far is one floor tall, so this comes first and
   is the riskiest part: building, demolishing, drawing, noise, smoke, leaks and saves.
2. **The showings:** who goes, seats, tickets, films and posters. Built; to be playtested.

## As built: slice 1, the room

The Movie Theatre could be built, looked at and demolished, but it had no films yet, so nobody went.
It cost its $25,000 every midnight all the same, as an arcade with no visitors costs its $8,000.

**How a room gets more than one floor.** A room type can have `floors` (`rooms.js`), and every
type that doesn't say has 1. The room belongs to its lowest floor, where its way in is.
Three small helpers, `roomFloors`, `topFloor` and `isOnFloor`, answer the rest, so another tall
room would need no new rules. Nothing extra is saved.

**Where it goes**

- On 2F or 3F above the ground lobby, so up to 3F or 4F, or the same above a sky lobby,
  anywhere along the floor.
- In a basement, its lower floor goes on B2 to B10. On B1, its upper floor would be the ground
  floor, so that's refused, and the message says to use B2 or deeper.
- Stairs that come up into its lower floor from the floor below are fine, as for any room: stairs
  only take up the floor they start from.

**What we checked, and chose**

| Part of the game | What it does with the two floors |
| --- | --- |
| Hovering, clicking, demolishing | Either floor is the whole room. With Demolish in hand, both floors light up, and the tooltip says what comes back. Clicking does nothing. |
| The floor under it | Can't be demolished on either floor until the theatre is gone. |
| The tower's height | Counts built floors, as before. The upper floor has to be built first, so it was already counted. |
| Moving around it | People walk past it on both floors, as they pass every room. Closing off the upper floor would cut that floor of the tower in two. They show in front of the screen as they go by. |
| Getting to it | Judged by its lower floor. A red "!" shows if there's no way there from a lobby. |
| Rooftop Garden | Can go beside the upper floor if that's the top of the tower, but not on it. The theatre itself never shades a garden; the floor built for it does, as any floor does. |
| Ribbons and mirrored floors | Look only at decorations, and at how wide the floor is, so nothing changes. On both floors it's like any other room between decorations. |
| Noise | It makes none, and hears none. Noise only travels between rooms that touch, so the theatre keeps the rooms around it apart, on both floors. |
| Kitchen fires and smoke | Smoke stops at it on either floor, as it does at an arcade. No fire starts in its popcorn. |
| Burst pipes and leaks | Water from above drains away at its upper floor. It does no harm, and goes no further down. |
| Break-ins | Thieves leave it alone, as they do an arcade. |
| Upkeep | The amount floats up from the top of it. |
| Saves | It saves as a room like any other. Two rooms overlapping on its upper floor load as they are, as overlapping rooms always have, and are demolished one at a time. |

**How it looks.** The same on the left as on the right: the auditorium in the middle, a wing of
the foyer on either side with a gallery upstairs, the popcorn counter in the left wing and the
ticket desk in the right. Its name in lights takes the place of the usual label. Checked with
the browser zoomed from 50% to 200%.

**Nothing else changed.** The day-61 and day-85 towers, given an arcade, played five days
in the old game and the new one with the same dice. Their saves matched at every hour.

**The toolbar on a small phone.** One more button would have made it cover the last of the
tower on a screen 640 to 664 pixels tall. It now stops growing there, leaves two floors showing, and
scrolls to its last buttons, Demolish among them. Bigger screens are as they were.

## As built: slice 2, the showings

Every number agreed above is as it was. What was chosen along the way:

**Who goes**

- **A maker who finishes before 5pm** stays at work until the doors open, and leaves up to 30 minutes after.
  Makers finish between 4:30pm and 6pm, so about a third would otherwise have stood outside a dark foyer.
- **Residents and guests** decide the first time they're at home with time to get to a showing, from 5:10pm.
  If they could make either, it's a coin toss. On a weekday most get home too late for the early one.
- **Visitors** set off while the doors are open, until the film starts, often enough to fill their 50 seats.
  They pay at the desk on the way in. After a trip so long they'd pay nothing, they go straight home.
- **The film comes before the arcade.** People think about a film first, and anyone who means to see one
  doesn't play that night, even if the film falls through.
- **Seats** are numbered from the best, and the rows fill evenly from the middle, left and right. One is
  kept from the moment somebody sets off, not from when they make their plan.

**Dinner**

- After the early showing, anyone whose dinner time has gone by has it once they're home, as after the arcade.
- The late one ends at 10:30pm, too late for that. So anyone who hasn't had dinner settles it just before setting off,
  by the usual chance. If they're eating out, they do that instead, and the restaurant keeps them a place.

**When things go wrong**

- Half an hour into the film, anyone still on their way turns back. Nobody holds it against the theatre.
- Demolished or cut off, the film's off, and takes no stress off. Anyone whose dinner time went by in it still gets dinner.
- A demolished theatre takes its visitors, and the day's takings, with it, as an arcade does.
- People stuck in an elevator lose their seat half an hour in, and go home when they're freed.

**What it looks like**

- There are 14 films, in `movietheatre.js`, each with a poster and a moving picture in `films.js`. Before the
  film the screen shows its name.
- There are now 100 seats in four rows, one for everybody, where there were 48 in three. The poster hangs in the
  gallery of each wing, where a gilt fan was, and the two are mirror images.
- While it's dark, the blind on the ticket desk shows the times of the showings.
- It warns that hardly anybody can come when fewer than 20 people are near enough, which is about 6 a night.

**Measured**

Over a week from a Monday in the day-85 tower given 4★ (196 makers and 87 residents), five runs each. The
theatre is on 2F and 3F, 24 tiles between two elevators, in place of two shops and two pottery studios. The arcade is on
2F at the other end. All four towers had the same rooms cleared and the same stairs. Stress is at 7am, and waits are
for trips between 4:30pm and 11:30pm that used an elevator. Ranges are over the runs, with the average in brackets.

| | Neither | Arcade | Movie theatre | Both |
| --- | --- | --- | --- | --- |
| Makers' average stress | 23–25 (23.7) | 21–22 (21.4) | 15–18 (16.7) | 14–17 (15.2) |
| Makers in the red | 11–16% (13) | 10–13% (12) | 6–10% (8) | 6–7% (6) |
| Residents' average stress | 17–22 (19.9) | 17–21 (19.0) | 16–23 (19.8) | 18 (18.2) |
| Residents in the red | 9–16% (12) | 9–15% (12) | 7–15% (12) | 9–11% (10) |
| Elevator wait, weekday evenings | 7.3–7.7 min (7.5) | 7.2–7.7 (7.5) | 7.5–8.3 (7.7) | 7.4–8.0 (7.7) |
| Elevator wait, weekend evenings | 4.6–5.2 min (4.8) | 5.1–5.9 (5.4) | 5.0–5.7 (5.3) | 5.4–5.9 (5.7) |
| Guests who left early, a week | 3–10 (7) | 4–12 (9) | 5–10 (7) | 7–16 (11) |
| At a film, a weekday: makers | | | 42–47 | 39–44 |
| residents and guests | | | 3–4 | 2–5 |
| visitors | | | 100 | 100 |
| Film takings, a day | | | $4,760–4,930 | $4,780–4,910 |
| Makers at the arcade, a weekday | | 30–33 | | 26–29 |

Two more places, to see how much the spot matters:

| | Day-85, far left of 2F: none | Theatre | Day-61, 2F: none | Theatre |
| --- | --- | --- | --- | --- |
| Runs | 3 | 3 | 4 | 4 |
| Near enough to come | | 139 makers, 72 residents | | 56 makers, 36 residents |
| Went, a weekday | | 45–47 makers, 12–14 residents | | 16–21 makers, 5–6 residents |
| Makers' average stress | 25 (25.2) | 18–19 (18.4) | 12–13 (12.8) | 12–15 (13.8) |
| Makers in the red | 15–16% | 8–10% | 5–7% | 5–8% |
| Residents' average stress | 19–21 (20.1) | 20–24 (21.4) | 6–8 (7.0) | 7–9 (7.7) |
| Residents in the red | 9–14% | 10–14% | 1–3% | 1–3% |
| Elevator wait, weekday evenings | 7.3–7.7 min | 8.1–8.4 | 5.7–5.9 min | 7.2–7.6 |
| Elevator wait, weekend evenings | 3.9–4.2 min | 6.2–6.6 | 4.3–4.6 min | 6.1–6.6 |

- **It's very good for makers** where plenty of them can reach it: 7 to 8 points off their average, more than
  the 2 or 3 the trial found in the day-103 tower. That tower has more makers, so the same 50 or so a night probably
  go less far.
- **It doesn't help residents** on average, even when 72 of them are near enough. Their own trips and the crowd's
  take back what the film gives.
- **In the day-61 tower it helps nobody.** It went in the best spot there, in place of four condos. Only about
  18 makers went a day, in a tower that was calm already, and elevator waits grew by a minute and a half.
- **Makers' seats run out** at times: in a well-placed theatre up to 50 of them are after the 50 that visitors leave.
- **With the arcade as well** it works as it should. Fewer makers play, as some are at a film, and together
  they're a little better than the theatre alone. More hotel guests left early, about 11 a week against 7.
- **It never pays for itself.** Tickets cover about a fifth of the $25,000, so it costs about $20,000 a day, as the trial said.
- **Speed:** a step of the game between 4:30pm and 10:30pm took 0.6 milliseconds with one and 0.45 without.

**In the owner's day-103 tower** (342 makers and 210 residents), on 2F and 3F above the middle of the
lobby, four runs each of five days from a Friday, with the same rooms cleared in both:

| | None | Theatre |
| --- | --- | --- |
| Makers' average stress | 23–25 | 20–22 |
| Makers in the red | 17–18% | 10–14% |
| Residents' average stress | 23–24 | 23–25 |
| Residents in the red | 11–13% | 11–12% |
| Elevator wait, evenings | 8.1–8.3 min | 8.3–8.5 min |
| Takings a day | | $4,900–5,000 |

About 50 makers went a weekday, and 8 to 12 residents an evening. That's much as the trial found.

**A title was changed.** The plan's "A Stitch in Crime" is also the name of an old television
episode, so the film is now "Who Dropped the Stitch?".

**Nothing else changed.** The day-61 and day-85 towers, with and without an arcade, played five days in the
old game and the new one with the same dice. Their saves matched at every hour.

**To ask the owner**

- Should anything go wrong in it, such as a fire at the popcorn counter? Nothing does now.
- It takes more stress off makers than the trial suggested. Is 40 still right?
- Should it do more for residents, or is it the makers' treat?

## Decided

- **Two floors tall** (2027-01-01). It needs 24 clear tiles on two floors, one above the
  other.
- **$1,500,000 to build, and $25,000 a day to run,** less ticket sales (2027-01-02).
- **The rest of the numbers** above are starting points, to tune in playtests.
