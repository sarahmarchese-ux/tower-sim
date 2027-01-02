# The movie theatre

The last of the 4★ perks (see Entertainment in [roadmap.md](roadmap.md)). Agreed on
2027-01-02. The room is built (slice 1; see "As built"). The showings are next.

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
  "A Stitch in Crime", "The Last Bobbin" and "Attack of the Giant Moth".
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

1. **A room two floors tall.** Built; to be looked at. Every room so far is one floor tall, so this comes first and
   is the riskiest part: building, demolishing, drawing, noise, smoke, leaks and saves.
2. **The showings:** who goes, seats, tickets, films and posters.

## As built: slice 1, the room

The Movie Theatre can be built, looked at and demolished. It's dark and closed: nobody goes, and
it earns nothing. Its tooltip, its toolbar button and the message while aiming all say so,
before any money is spent. It costs its $25,000 every midnight all the same, as an
arcade with no visitors costs its $8,000.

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
| Hovering, clicking, demolishing | Either floor is the whole room. With Demolish in hand, both floors light up, and the tooltip says what comes back. Clicking does nothing yet. |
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

**For slice 2**

- `movietheatre.js` is where the showings go. The screen, seats and ticket desk are each drawn
  by a part of `drawMovieTheatre` (`render.js`), ready to light up.
- `Arcades.reachOf` measures from the middle of an arcade, 16 tiles wide. The theatre will need
  its own width.
- Anyone inside is on the lower floor. Seeing people sit in the rows will need seats to draw
  them in.
- To ask the owner: should anything go wrong in it, such as a fire at the popcorn counter?

## Decided

- **Two floors tall** (2027-01-01). It needs 24 clear tiles on two floors, one above the
  other.
- **$1,500,000 to build, and $25,000 a day to run,** less ticket sales (2027-01-02).
- **The rest of the numbers** above are starting points, to tune in playtests.
