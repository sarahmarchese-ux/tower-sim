# Quilt game plan: Scrap Basket

Drafted on 2027-01-01, and its rules agreed the same day. It's the first of the two little games in the arcade
(slice 2 of [arcade-plan.md](arcade-plan.md)). Nothing here is built yet.
The
numbers are starting points, to tune by playing. "Scrap Basket" is a working name.

## Decided before this plan

- It opens in a window by clicking a built arcade with nothing picked. The
  tower carries on behind, its messages still show, and there's a pause button
  for the tower.
- Patches fall, and you fit them into a quilt. Its name, look and rules are
  our own.
- It's just for fun: no money, no stress relief, never a chore.
- Closing the window pauses it. The best score is kept with the tower's save,
  and the best quilt hangs on the arcade's wall.

## How it plays

**You're making one whole quilt, and nothing you place ever disappears.** That
is what makes it a quilting game.

- The quilt is 12 squares wide and 12 tall, marked into 16 blocks of 9 squares.
- Patches drift down one at a time, in eight shapes of 2 to 5 squares and four
  fabrics: flowers, dots, stripes and checks. You see the next one. Slide it,
  turn it, and drop it.
- **Fill all 9 squares of a block and it's stitched,** with a little quilting
  pattern over it.
- **Each stitched block gives you a scrap:** a single square. Click a gap to
  mend it. Patches pile up, so gaps get covered over, and this is how you reach
  them.
- **The quilt is done** when a patch no longer fits, when it's all covered, or
  when you press Finish. You can't lose: every quilt is bound, scored and shown.

**Scoring** rewards a quilt that looks good:

| | Points |
| --- | --- |
| Each block stitched | 20 |
| A block all in one fabric | 20 more |
| Each square whose fabric matches its mirror image, left and right | 1 |
| The whole quilt covered, with no gaps | 100 |

A quilt with every square matching its mirror image is **beautifully
balanced**, and is hung with a gold ribbon, like a floor.

**Speed:** it starts gently and gets a little quicker, never frantic. A switch
offers "Take your time", where a patch waits until you drop it. Both count for
the best score.

**Controls:** arrow keys to slide and turn, and Space to drop. The keys belong
to the game while its window is open, so Space doesn't pause the tower. There
are on-screen buttons too, for a phone or tablet.

## Does it work?

A simple robot quilter played 300 quilts by the placing, block and scrap rules.
It tries to avoid gaps and keep fabrics together. In the middle 8 of 10 quilts:

| | Lowest | Typical | Highest |
| --- | --- | --- | --- |
| Patches used | 31 | 34 | 37 |
| Blocks stitched, of 16 | 8 | 12 | 14 |
| Gaps mended | 2 | 5 | 9 |
| Gaps left | 0 | 4 | 18 |

It covered the whole quilt 31% of the time. So a full quilt is a treat without
being a fluke. At about 5 seconds a patch, a quilt takes about 3 minutes. A
quilt 9 squares wide came out harder, covered 20% of the time.

## What's saved

The best score, its quilt and the one in progress go in the tower's save, as
optional fields. A save without them loads and saves back the same.

## Still to decide

1. The name.
