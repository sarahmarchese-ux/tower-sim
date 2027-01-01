# The dungeon adventure

The arcade's second game, after Scrap Basket: slice 3 of [arcade-plan.md](arcade-plan.md).
It's for a player who likes exploring for treasure and fighting monsters equally, and it
takes about 5 minutes. The name and rules were agreed on 2027-01-01. Built, and to be
playtested: see "As built", which has the numbers as they are now. The ones before it
are first guesses from a trial.

## The idea

**"Below B10".** The tower's basements stop at B10. This is what's
underneath. You send a maker down ten floors, from B11 to B20, to bring back
treasure. The things that live there are made of workshop leftovers: dust bunnies,
moths, a walking pincushion, a knot of yarn with teeth. At the bottom waits the Great
Tangle.

## How a go works

1. **Pick a maker.** Each has 12 hearts and is good at something:

   | Maker | Good at |
   | --- | --- |
   | Sewing | Patches up 1 heart after every fight won |
   | Pottery | 3 more hearts |
   | Woodwork | Hits 1 harder |
   | Jewellery | A quarter more from every treasure |

2. **Each floor has two doors,** and you can see what's behind both: a **monster**, a
   **treasure chest** or a **rest**. Choose one.
3. **Then go deeper, or go home.** Going home keeps all your treasure. Each floor down
   has better treasure and harder monsters.
4. **If you run out of hearts,** you're carried back up with half your treasure.
5. **On B20 is the Great Tangle.** Beat it for 100 more treasure, and you've won.

**Fights.** The monster shows how hard it's about to hit. You roll three dice and
choose, for each one, to hit with it or block with it. Once a fight you can roll all
three again. So every roll is a small puzzle, not only luck.

**Chests.** Roll a die to open a drawer. Each drawer has more treasure, up to three, but a
1 (or a 2, after the first drawer) sets off a trap. Stop whenever you like.

**Resting** gives back 5 hearts.

## Around it

- It opens in the arcade's window, where you choose between the two games.
- It waits for you. Nothing moves until you click, so you can look after the tower.
- Closing the window keeps your place, and it's saved with the tower.
- The arcade keeps your best treasure and how many times you've beaten the Great Tangle.
- It's just for fun: no money, no stress, and nothing in the tower changes.
- It works with the mouse, the keyboard or a finger.

## The trial

Robots played 3,000 goes each, with a maker who isn't good at anything in particular:

| How it plays | Beats the Great Tangle | Goes home early | Carried out | Average treasure |
| --- | --- | --- | --- | --- |
| Goes home at half its hearts | 20% | 40% | 40% | 209 |
| Goes home at a third | 27% | 13% | 60% | 197 |
| Never goes home | 29% | 0% | 71% | 186 |
| Doors and dice at random | 0% | 38% | 62% | 87 |

- Going home early and pushing on bring back about the same, so it's a real choice.
- Choosing well matters: it more than doubles the treasure.
- A go typically takes about 50 choices, or around 5 minutes at 6 seconds each.
- With the makers' skills, the robot that goes home at a third won 27% (jewellery) to 47%
  (woodwork), and brought back 210 (sewing) to 240 (woodwork). Even these out when it's built.

The trial used: monsters with 5 health and 1.6 more a floor, hitting for 2 to 4 and 0.65
to 0.8 more a floor; the Great Tangle with 28 health, hitting for 8 to 12; monsters worth
8 treasure and 4 more a floor; drawers worth 5 and 2.5 more a floor; traps costing 1
heart, and 1 more every 4 floors.

## As built

The rules are as agreed. The numbers that changed are the makers' and the Great Tangle's:

| Maker | Good at | In the trial |
| --- | --- | --- |
| Sewing | Patches up 2 hearts after every fight won | 1 heart |
| Pottery | 2 more hearts: 14, not 12 | 3 more |
| Woodwork | The first hit of every fight is 3 harder | Every hit 1 harder |
| Jewellery | 15% more from every treasure | A quarter more |

The Great Tangle has 36 health, not 28. The robot below plays better than the
trial's, and beat the old one 41–57% of the time.

Everything else is the trial's: monsters have 5 health and 1.6 more a floor, and hit for
2 to 4 on B11 and 7 to 10 on B19. They're worth 8 treasure and 4 more a floor. Drawers are
worth 5 and 2.5 more a floor, and traps cost 1 heart, 2 from B15 and 3 on B19.

**How it plays now.** The robot in the tests plays by the built rules and by what's on the
screen. It rests when it's 4 hearts down, takes a chest over a monster, and sets its dice to
lose few hearts for the harm they do. Each line is 3,000 goes:

| Goes home at a third of its hearts | Beats the Great Tangle | Goes home early | Carried out | Average treasure |
| --- | --- | --- | --- | --- |
| Sewing | 24% | 4% | 72% | 162 |
| Pottery | 29% | 3% | 68% | 164 |
| Woodwork | 25% | 10% | 65% | 163 |
| Jewellery | 20% | 10% | 69% | 176 |

| All four makers, on average | Beats the Great Tangle | Goes home early | Carried out | Average treasure |
| --- | --- | --- | --- | --- |
| Goes home at half its hearts | 20% | 28% | 52% | 173 |
| Goes home at a third | 25% | 7% | 68% | 166 |
| Never goes home | 25% | 0% | 75% | 161 |

- **It wins 1 time in 4,** and the makers are within 9 points of each other. Their treasure
  is within 14.
- **Going home early and pushing on** still bring back about the same.
- **Monsters and chests are about even.** A robot that takes the monster over the chest
  has about 7 fights a go instead of 3, wins 20–29%, and brings back 166–176.
- **Choosing well matters more than in the trial:** doors and dice at random never beat the
  Great Tangle in 1,000 goes, and brought back 49.
- **A go is 44 to 49 choices,** about 5 minutes at 6 seconds each.

What the plan left open, and what was chosen:

- **The two doors are never the same kind.** Two times in 5 they're a monster and a chest,
  two in 5 a monster and a rest, and one in 5 a chest and a rest.
- **You hit first,** so a monster you beat never lands its blow.
- **The dice are rolled for you** as each round begins, all set to hit. Turn over the
  ones you want to block with.
- **Each drawer of a chest holds the same.** The plan's "each drawer has more treasure" could
  also mean that the second holds more than the first. A trap shuts the chest, and you keep
  what you've found in it.
- **Eight monsters** besides the Great Tangle: Dust Bunny, Hungry Moth, Button Beetle,
  Walking Pincushion, Glue Blob, Snipper, Toothy Knot and Cracked Jug. Each lives on a few
  floors. Any two on the same floor are equally strong: it's depth that makes them fiercer.
- **Everything is said before it's chosen:** what's behind each door and what it's worth, what
  the dice will do to each side, a trap's odds and cost, and a warning when a choice could
  end the go.
- **A quick second press isn't taken** for 0.4 seconds after a choice, so a double click can't
  choose something you haven't seen yet.
- **The tower's messages** show over the picture, which is only for looks.
- **Its dice carry on** from one go to the next and are saved, so reloading gives the same rolls.
- **How to play** shows by itself until somebody has played in the tower, and after that from
  the ? button.
- **A finished go** isn't saved, only the best treasure, the count and the dice. It's there
  until the page closes.
- **A damaged go in a save** is dropped. The best, the count and the tower still load.

**Speed.** Each picture takes about 0.1 milliseconds to draw, 14 times a second while the
window is open. Closed, it does nothing.

## To settle in the playtest

- Whether a go really takes about 5 minutes.
- Whether losing half the treasure is the right cost for running out of hearts.
- Whether each drawer of a chest should hold more than the last.
- Whether pottery (29%) and jewellery (20%) are close enough.
