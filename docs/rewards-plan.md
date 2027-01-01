# 4★ rewards plan: the Rooftop Garden and the Makers' Market

Drafted and agreed on 2027-01-01. Both are 4★ perks (see "4★ rewards and the
road to 5★" in [roadmap.md](roadmap.md)). The Rooftop Garden is built and
waiting to be playtested; the Makers' Market isn't built yet. The rules are
decided; the numbers are starting points, to tune in playtests.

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

## Build slices

1. **The Rooftop Garden.** Built; to be playtested.
2. **The Makers' Market.**
