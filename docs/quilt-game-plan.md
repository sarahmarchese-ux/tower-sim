# Quilt game plan: Scrap Basket

Drafted on 2027-01-01, and its rules agreed the same day. It's the first of the two little games in the arcade
(slice 2 of [arcade-plan.md](arcade-plan.md)). Built on 2027-01-01, and to be
playtested: see "As built". The numbers are starting points, to tune by playing.
Its name is Scrap Basket.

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

(This was the trial before it was built. "As built" has the game itself.)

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

## As built

The rules are as agreed. What the plan left open, and what was chosen:

- **The shapes:** hem (2 squares), band and elbow (3), bow (4), and collar, lapel,
  posy and pleat (5). Each is the same as its own mirror image, so anything sewn on the
  left can be matched on the right. Shape and fabric are both picked at random.
- **A tray above the quilt,** 3 rows tall, is where a patch comes in, so it can always be
  slid and turned before it goes down. One that would stick out over the top isn't
  sewn. It goes back up to the tray.
- **Under an overhang:** yes, a patch can slide under one on its way down. The down
  arrow lowers a patch a row, so this works with "Take your time" too.
- **"A patch no longer fits"** means there's nowhere at all it could be sewn, under
  overhangs included.
- **A scrap's fabric** matches the square's mirror image. If that's a gap too, it's the
  fabric its block has most of. Hovering a gap shows which. Letting the player choose would
  suit blocks of one fabric better, but needs more buttons.
- **Scraps can go on any gap,** not only a buried one. **Leftover scraps can be used
  after the last patch,** and the quilt finishes when they're gone. In a trial without
  this, the robot never covered a quilt.
- **Empty squares never match.** So only a covered quilt can be beautifully balanced.
- **Finish asks first,** while patches are still coming.
- **The best** has to beat the last one: a tie doesn't, nor does a quilt with no points. Only its
  squares are saved and the score is worked out from them, so tuning the points
  re-scores an old best fairly.
- **Speed:** a row in 0.85 seconds at first, 0.01 quicker for each patch, and never quicker than 0.5.
  A patch rests 0.9 seconds before it's sewn, and moving it starts that again.
- **How to play** shows by itself until the tower has a quilt, as that needs nothing
  more saved.
- **A finished quilt that isn't the best** isn't saved. It's there until the page closes.
- **A damaged quilt in a save** is dropped, and the tower still loads.
- **The quilt on the wall** is 26 pixels square, taller than the patch of wall, so it
  hangs in front of the lights.
- **Mending needs a mouse or a finger.** There's no way to do it with the keys alone yet.

The robot in the tests plays by the built rules. It buries as few gaps as it can,
stays low, and keeps fabrics together. In the middle 8 of 10 of its 300 quilts:

| | Lowest | Typical | Highest |
| --- | --- | --- | --- |
| Score | 284 | 370 | 506 |
| Patches used | 28 | 32 | 35 |
| Blocks stitched, of 16 | 12 | 15 | 16 |
| Gaps mended | 9 | 14 | 15 |
| Gaps left | 0 | 3 | 15 |

It covered the whole quilt 34% of the time, near the plan's 31%. With a 2 by 2
square in place of the posy, it covered 69%, which was too easy.

**Speed.** With the window open, it took about 0.1 milliseconds a frame in the day-85
tower, and the tower's own frames took no longer. Closed, it does nothing.

**The gold ribbon can't really be earned yet.** No robot got one in 300 quilts of
the one above, or in 600 by one that tries to match the two sides, whose best was 114
of 144 squares. With patches at random, a patch's match may never come.

**Suggested, not yet decided: patches come in pairs,** each followed by another the
same. As every shape is its own mirror image, the second can always be sewn opposite
the first. In a trial of 600 quilts, a robot doing just that got the ribbon in 11%, and
typically matched 126 squares. One ignoring the pairs covered 23% of its quilts, against
28% for the same robot with random patches, and its typical score was 326 against 318.

To decide in the playtest: whether the drift feels gentle, and whether a scrap should
be the player's choice of fabric.
