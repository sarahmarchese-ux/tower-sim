# The dungeon adventure

The arcade's second game, after Scrap Basket: slice 3 of [arcade-plan.md](arcade-plan.md).
It's for a player who likes exploring for treasure and fighting monsters equally, and it
takes about 5 minutes. The name and rules were agreed on 2027-01-01. The numbers are
first guesses from a trial, to tune in playtests. Not built yet.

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

## To settle when it's built

- Even out the four makers: woodwork is the strongest in the trial.

## To settle in the playtest

- Whether a go really takes about 5 minutes.
- Whether losing half the treasure is the right cost for running out of hearts.
