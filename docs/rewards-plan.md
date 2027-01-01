# 4★ rewards plan: the Rooftop Garden and the Makers' Market

Drafted and agreed on 2027-01-01. Both are 4★ perks (see "4★ rewards and the
road to 5★" in [roadmap.md](roadmap.md)). Both are built and
waiting to be playtested. The rules are decided; the numbers are starting points, to tune in playtests.

## The Rooftop Garden

- It unlocks at 4★, goes on the top floor only, cheers up
  residents on the floors below, and nobody travels to it.
- It works differently from the Residents' Lounge, so that owning both is
  worth it. The lounge makes rest faster. The garden gives everyone at home
  in its reach a lift once a day: at 8pm, they lose 4 stress. So it adds to
  a lounge, and isn't held back by the limit on how fast people rest.
- It reaches the 5 floors below it, all the way along, for condo residents
  and hotel guests. Two in reach count once.
- It's for the top of the tower, where the rides are longest.
- It needs open sky. If anything is built above its floor, it stops working
  and says so. Demolishing it then gives all its money back, not half, so
  growing the tower never punishes the player for having one.
- It can share a floor with a sky lobby.

| | Starting point |
| --- | --- |
| Width | 16 tiles |
| Cost | $300,000 |
| Upkeep | $4,000 a day |
| Reach | 5 floors below |
| Lift | 4 stress, every evening at 8pm |

A trial in the day-103 tower, over mornings 3 to 9, as if a garden reached
10F to 14F. It has no lounge:

| Lift each evening | Runs | Residents on those floors, average stress | All residents | In the red |
| --- | --- | --- | --- | --- |
| None | 3 | 32–34 | 28–29 | 19% |
| 3 | 2 | 28 | 27 | 18–19% |
| 6 | 3 | 18–26 | 21–27 | 13–19% |

So 4 is the starting point: enough to notice, without taking over from the
elevators.

The day-103 tower already has bare floor on 16F, above a sky lobby on 15F, so
its top floor is 16F and a garden there would reach 11F to 15F, not the 10F to
14F of the trial.

Built, and tried there on 16F over mornings 3 to 7, three runs each way, the
average stress of residents on 11F to 14F went from 29–32 to 24–26, and those
in the red from 16–21% to 14–15%. All residents went from 27–28 to 24–26.

### As built

- **Top floor** means the highest built floor, bare floor included. It reaches
  the 5 floors below it, not its own floor, so a condo beside the garden gets
  nothing.
- **Who gets the lift:** condo residents and hotel guests in their own room at
  8pm. Noise and incidents don't stop it. Someone hurt goes no lower than 25
  stress, as with rest.
- **Upkeep** ($4,000) is paid at midnight for each evening the garden was open
  to the sky at 8pm. So a covered garden costs nothing, and neither does one
  built after 8pm, until the next evening. Demolishing it between 8pm and
  midnight pays that evening's $4,000 there and then, or building over it,
  demolishing it and building it again would get the lift for about $100.
- **Covered,** it says so on the room, in its tooltip and in one notice, and
  demolishing it gives all $300,000 back.
- A condo or hotel room in reach says so in its tooltip.
- It blocks elevator shafts and stairs through its 16 tiles, like the lounge.

In test runs (five each, mornings 3 to 16) with the two saved towers given 4★:

| | Residents in reach, average stress | All residents | In the red |
| --- | --- | --- | --- |
| Day-61, no garden | 10–16 | 9–11 | 3–6% |
| Day-61, garden on 14F (42 residents in reach) | 7–10 | 7–9 | 2–4% |
| Day-85, no garden | 24–29 | 20–24 | 12–19% |
| Day-85, garden on a new 15F (about 60 in reach) | 16–23 | 14–20 | 8–15% |

## The Makers' Market

- It unlocks at 4★, it's a weekend event in the lobby, and it
  brings a crowd of shoppers.
- The player holds one from the ground-floor lobby: click a stretch of
  lobby at least 24 tiles wide and choose "Hold a market". It runs on
  Saturday and Sunday, 10am–4pm, with stalls and bunting along that stretch.
  A choice of "every weekend" saves asking again.
- **The crowd shops at the stalls, in the lobby**, so most of it never uses
  an elevator. One in five goes on to a shop or food place upstairs, by the
  same rules as any visitor. That is how it stays out of the queues.
- The stalls sell what the tower's studios make. Each rented studio adds to
  the takings, and having all four crafts brings a bigger crowd. So it
  rewards a tower full of makers.
- People still walk through the lobby as usual. Makers don't make a trip for
  it: their stalls are run by friends and family.
- One market a weekend, however many lobbies there are.

| | Starting point |
| --- | --- |
| Cost | $20,000 a weekend |
| Crowd | 1 visitor a day for each rented studio, up to 200, and half as many again with all four crafts |
| Spending at the stalls | $60 each |
| Going upstairs | 1 in 5 |

The day-103 tower has 178 rented studios and all four crafts, so it would get
about 267 people a day. They would spend about $32,000 over a weekend, or
$12,000 more than the market costs. About 53 a day would go upstairs.

A trial there of the people going upstairs, over two weekends, as extra
visitors between 10am and 4pm:

| Going upstairs, a day | Runs | Elevator wait at weekends |
| --- | --- | --- |
| None | 3 | 8.2–8.3 minutes |
| 60 | 2 | 8.3–8.4 |
| 150 | 2 | 8.4 |

It already has about 3,500 visitors a day at weekends, so 1 in 5 is safe.

### As built

- **The stretch** is a run of lobby pieces. An elevator, stairs or a decoration
  between two of them doesn't break it, but only tiles of lobby count towards
  the 24. Stalls and bunting go along all of it, however long, and the stalls
  keep clear of the shafts.
- **Paying:** the $20,000 is taken as it opens, at 10am on Saturday. Until then
  cancelling is free, and nothing is refunded after. With less than $20,000
  then, there's no market that weekend: one booked for every weekend tries again
  the next, and one for a single weekend is dropped.
- **Booked once the weekend has begun** (after 10am on Saturday), it's for the
  next one. Cancelling while one is on only stops the ones after it.
- **The lobby made too narrow before it opens:** a notice says so at once, and
  if it isn't put right by 10am on Saturday the booking is dropped, free.
- **The lobby changed while it's on:** it carries on along what's left, and
  closes early, with no refund, only if none is.
- **The crowd** is counted each morning as it opens. They come in steadily from
  10am to 3:15pm, at the lobby 6 to 20 tiles from a stall, and stay 30 to 60
  minutes, so that all have paid by 4pm. They only ever walk along the ground
  floor.
- **Going upstairs:** shops and food places above the ground floor, one picked at
  random from those that will do. They come on top of its usual visitors, as a
  mural's do. Food places need to be in their visiting hours, so restaurants
  (from 6pm) never get any.
- **The money:** it goes into the market's own till, shown in the top bar as
  "market today" and banked at midnight. One label an hour over the stalls says
  what has come in.
- **The summary** is a notice on Sunday at 4pm. Held every weekend, there's a
  notice the first time and whenever it starts making or losing money. Otherwise
  it's a label over the lobby, and the panel keeps the last weekend's figures.
- **Breaking even** takes 167 visitors a day: 111 rented studios with all four
  crafts, or 167 without.

Three weekends with a market and three without, in the saved towers given 4★ (and
4 more tiles of lobby for day-85, whose lobbies are 20 wide), and a wider test
tower: day-61 with four more blocks of studios, shops and cafés beside it, 430
tiles wide, with 646 people. In the day-103 tower it was one weekend each, over three
runs.

| | Rented studios | Visitors a day | Takings, a weekend | Went upstairs, a day | Wait at the weekend, without | With |
| --- | --- | --- | --- | --- | --- | --- |
| Day-61 | 81 | 122 | $14,640 | 24–27 | 6.2 minutes | 6.3–6.5 |
| Day-85 | 107 | 161 | $19,320 | 26–37 | 5.8–5.9 | 5.9–6.0 |
| Wide test tower | 266 | 300 | $36,000 | 64–73 | 4.6 | 4.4–4.5 |
| Day-103 | 178 | 267 | $32,040 | 54–62 | 8.2–8.3 | 8.2–8.3 |

So the day-61 and day-85 towers lose a little on the stalls, before what those going
upstairs spend.

**Speed.** In a tower 430 tiles wide with 856 people, a Saturday step of the game
(a quarter of a game minute; no more than one a frame at 3x) took 2.7
milliseconds with a 300-a-day market on and 2.4 without (one run each). In the
646-person tower it was 2.1–2.3 against 1.9–2.1 (three runs each). Drawing the
stalls and crowd adds about 1 millisecond to a frame, at 1500 by 900 without a
graphics card.

## Build slices

1. **The Rooftop Garden.** Built; to be playtested.
2. **The Makers' Market.** Built; to be playtested.
