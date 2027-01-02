# Tower Sim

A SimTower-inspired tower-building game, with a twist: it's a maker's building.
Artisans (sewists, potters, woodworkers, jewellers) rent studios, sell in shops,
and live in condos, while visiting buyers stay in the hotel. Layout matters
because noisy studios stress out the neighbors.

Design doc: see the Claude Doc linked from the project this repo belongs to.

## Running it locally

No build step, no install. Just open `index.html` in a browser, or serve the
folder with any static file server, e.g.:

```
python3 -m http.server
```

Then visit `http://localhost:8000`.

## Controls

Pick something from the toolbar along the bottom, then click to build (drag
for Floor, the Lobby, Sky Lobby and elevators). Esc, a right-click, or clicking its
button again puts it down. Scroll around with a right-drag, the mouse wheel
(or a trackpad), or the arrow keys / WASD. Hover a room or an elevator shaft
for details. With nothing picked, click a studio, condo or hotel room to set
its rent level, a car park to choose who parks there, or (from 4★) the
ground-floor lobby to hold a Makers' Market. Click an Arcade to play its two
games, Scrap Basket and Below B10. Space pauses, and 1 and 3 set the speed.

In Scrap Basket, the left and right arrows slide a patch, up turns it, down lowers it
a row and Space drops it. Click a gap to mend it with a scrap. Esc closes the
window. There are buttons for all of it too.

In Below B10, the left and right arrows pick a button and Space presses it. In a fight
they pick a die, up sets it to hit and down to block, and Space fights the round.

On a touch screen, tap to build, and drag a finger to scroll (or, with
Floor, Lobby, Sky Lobby or Elevator picked, to build along the drag; two fingers still
scroll). Tap a room for its details (and, for a studio, condo or hotel room,
its rent level, for a car park, who it's for, or for the lobby, a Makers'
Market). Tap an Arcade to play; its details show once you close the window.

## Tests

Two test files, both run by GitHub Actions on every pull request
(`.github/workflows/smoke.yml`), and both with `npm test`.

**`tests/sim.mjs`** checks the game's rules without a browser, with nothing to
install (`npm run sim`). It runs its tests side by side, one for each of the
computer's processors, so it takes about a minute with four. To run only some,
`node tests/sim.mjs 1/4` is the first quarter of them. It loads the game's logic
into a sandbox with seeded dice, builds towers through the game's own
functions, and checks: someone at the front of an elevator queue keeps their
place while someone at the back of a long one switches; each full carload
ahead costs a round trip; a full car stops only to let people off; people
take stairs for a floor or two (and into a basement) and really climb them;
midnight rent, payday, upkeep and wages; condo sales and refunds; the weekly
review (red studios move out, quiet shops close); hotel stays of 1–3 nights
(1–2 from a Friday or Saturday); break-ins only at night from 2★ and never
under guard, and the warning when guards can't reach their office; a keeper
staying for a late shopper; seats held by diners on their way; visitors
turning back from a shop that closes; people rerouting when a lobby is
demolished; basements (3★, B10, which rooms, half back); the car park's
warnings; the ground floor (the lobby, storefronts and decorations only,
and a studio already there in an older save staying); the Snack Bar (3★, any storefront spot, basements included):
shoppers stopping for a snack after a shop next door (about 1 in 3) but
not after one three floors down, drivers coming too, makers eating there
only when the café is full and heading back to work before their break
is over, makers queueing for lunch with half their break gone (for a café
or to go out) giving up and eating at their desks, makers taking lunch
any time from 10:30am to 3pm, a new time each day, residents at weekends
and guests any day coming down at lunchtime, its noise from 10am to 9pm,
a quiet one closing, and a save reloading with someone mid-snack; ribbons
(mirrored decorations 2 and 3 tiles off, leftovers, pieces near the middle,
strip widths, crowded pieces, matching and spoilt displays, gold over
ordinary, noticed once and never on load, and changing nothing about how the
tower runs);
decorations (a bench between a woodwork studio and a condo keeps the
noise out, one above doesn't, shafts go
through them, none in a basement, half back); staff lifts (housekeepers and
guards ride one and nobody else does, staff still take a public elevator
when it's quicker, at most 4 aboard, 2★, prices and upkeep, and the warning
when no staff can reach one); car parks by the bay, and an old one keeping
its 20 spaces and $10,000 refund; visitors staying away from a place that's
too far, or behind a long elevator queue, without taking a seat or space
or denting its reputation; rent levels (a studio at Low pays 80% and
keeps makers at stress 70, at High loses them at 60, a condo sells and
refunds at its level and its owners keep their line, a Very low hotel room
books more often, earns less and keeps its guests at 70); a studio whose
makers left stressed sitting empty for days, and a rebuilt one re-letting in
hours; resident parking (nothing before 3★, one notice and a week's grace
for a new 3★ tower and for the day-85 save, 2 stress a night without a space
and 1 off with one, a single space going to the condo sold first, no
drivers in a residents' car park and no condos in a visitors' one, a car
park switched with drivers parked, a condo changing hands, demolition,
residents making exactly the same trips either way, and saving and
loading); the Residents' Lounge and the Makers' Common Room (their stars,
prices, upkeep and floors; residents resting 1.5 times as fast and makers
twice as fast within 3 floors, and nobody further off; two in reach counting
once, and one demolished; nothing extra for people who are out, hearing noise
or have a burst pipe or an accident in their room, and hurt people still not
resting below 25; burst pipes, smoke and guards passing them by; everyone
making exactly the same trips with and without them; their tooltips; and
saving and loading); the decorations' small jobs (a bench's 4 seats going to
those who've waited longest without changing the queue, once for each
elevator, none for a staff lift or a stuck one, and a tenth less stress for
the seated wait, saved mid-wait; a planter's tiles, one each, taking turns
day by day, added to a lounge up to twice as fast and doing nothing more
beside a common room; a mural's 6 extra visitors through opening hours, 12
for two, none if it's too far; a fountain's 8 at a time, in a lobby it splits
that still works from end to end; and their tooltips); kitchen fires (a notice at 3★ and two weeks before the first; about
one a week for 480 people and two at most, never two at once; only in a
kitchen that's serving; $10,000 and closed for the day with a guard in time,
$50,000 and three days without one; spreading only to a room that touches the
kitchen; people hurt, and recovering in three days; diners sent home without
paying; closed days left out of the quiet-shop review; a burning kitchen
demolished, or losing its keeper) and the guards who go to them (two by day
and two by night for $1,600 a day, and two at $800 until incidents begin; the
one who can get there soonest, by staff lift, stairs or at the back of an
elevator queue; one cut off, whose shift ends on the way, or whose office is
demolished; the floors they can't reach in time; and a save made mid-fire
or during the two weeks); the Clinic (3★, 2F or higher, $60,000 and $2,000 a
day; its shifts; a hurt resident going there and recovering in a day; house
calls within 5 floors and 60 tiles, day and night, hurt people first, by one
nurse and never the doctor; a staff lift for the nurse, or the back of an
elevator queue; visitors seen to where they are; 15 stress off once a week at
most; patients who move out or check out, a way cut off, and a clinic
demolished or emptied while it's busy; and a save made mid-visit or mid-house
call); burst pipes (the same dice as fires, at any hour, in rooms that are
lived in; $5,000 and one room to clean with a guard in time, $30,000 and the
rooms below closed for two days without one; owners staying elsewhere, guests
checking out and no bookings until it opens; nothing happening to a lobby, a
decoration or bare floor; cleaners from outside when Housekeeping can't;
closed rooms left out of the weekly review; rooms demolished or emptied, and a
guard cut off, mid-burst; a short notice and three days for a tower that had
its notice before there were any; saves made mid-burst, while rooms are closed
and just after demolishing something; and the worst-placed pipe in both real
towers); workshop accidents (the same dice again, in working hours on weekdays,
each studio as likely as the next, waiting for a maker who's out at lunch;
each craft's own story; $5,000 and back at work tomorrow with a guard in time,
$25,000, three days closed and one maker hurt without one, and no spreading;
the Clinic seeing them; an accident late on a Friday; a studio demolished or
emptied, makers out at lunch and a guard cut off, mid-accident; the short
notice; saves made mid-accident, while a studio is closed and just after
demolishing something; and the furthest studio in both real towers); stuck
elevators (the same dice again, each shaft as likely as the next, waiting until
somebody's riding in it; 5 stress with a guard in time, 20 and two hours without
one; the guard winding the car to their own floor, and never riding it;
people in its queue taking another way one after another, or waiting if there's
none; a guard, a nurse or a housekeeper inside; an empty car, a staff lift, an
express and a tower with only one elevator; the shaft demolished or made taller;
people inside whose home, job or way on is gone; midnight and the weekly review;
the short notice; saves made with people inside, and just after demolishing
something; and both real towers in the evening rush); 4★ needing both 600 people and 15 floors (basements and
demolished floors don't count), and never being lost; sky lobbies (4★,
only on 15F, 30F, 45F and so on, free, drawn and demolished tile by tile,
no way in or out, but a place to change elevators); express elevators
(their price, upkeep and speed, a car for 16, stops only at lobbies and the
lowest basement, makers changing from one to an ordinary elevator, long trips
going by express and short ones not, a basement stop that moves, and a
trip with an express ride feeling 20 minutes shorter); the
route planner noticing each shaft built or demolished; a save reloading to
the very same game,
which then plays on the same; a save loading after a shaft someone had
already ridden is demolished; and a save that won't load being kept; and the
Rooftop Garden (4★, its price and width, the top floor only, who gets the 8pm
lift and who doesn't, one lift a day across saving and reloading, no lift or
upkeep and all its money back once built over, and a garden on each real
tower saved and reloaded); and the Makers' Market (4★ and 24 tiles of lobby,
counted across pieces that adjoin; one booking, moved or cancelled for free;
paid at 10am on Saturday; the crowd for each number of studios and crafts;
$60 each, banked at midnight; nobody in an elevator but the 1 in 5 who go on
to a shop, and nobody at all when the shops are shut, full, too far or cut off;
too little money; booked with the weekend under way; the lobby narrowed,
cut, joined or demolished before it and during it; one announcement for a
market every weekend; saves made before, during and after one, and damaged
ones; and a market in each real tower), the Arcade (4★, its price, and only in a
basement or on the two floors above a lobby or sky lobby; its upkeep less its
takings, and no weekly review; about 1 maker in 3 stopping in, and only on a short
detour; about 1 resident or guest in 3 of an evening, if it's near enough; dinner
and a game on the same evening; 30 machines, 12 for visitors, drivers included; the nearest with
one free; visitors' hours and what they pay; its noise; 20 stress off, once;
closing time, demolishing it, a cut-off way, a stuck elevator, and people moving
out while they're at it; its tooltips; saves made with people there and on the
way, and damaged ones; and a day of it in each real tower), the
Movie Theatre (4★, its price, and where its two floors can go; what each refusal says, and
which floor it names; nothing going through either floor after; demolishing it from
either; its upkeep; noise, smoke, leaks and break-ins on both floors; height, walking past,
the Rooftop Garden and ribbons; saves, one with an overlap on its upper floor; and one in
each real tower), its showings (the times, the lights and a new film every Monday; who goes,
how far and when they set off; 40 stress off, once, and everyone leaving together; the 100 seats,
50 of them for visitors, and one crowd gathering while another watches; tickets; latecomers; dinner
around a film; the arcade or a film, never both; demolishing it before and during a film, a cut-off way, a
stuck elevator, moving out and being hurt; saves at every stage, and damaged ones; no dice rolled in a
tower without one; its tooltips; and a day of it in each real tower), and Scrap Basket, the Arcade's
quilt game (the eight shapes, each its own mirror image; sliding, turning,
lowering and dropping; under an overhang; a patch that would stick out; the
drift, and taking your time; every line of the score; mirror matching, and gaps
never matching; scraps and what they're made of; covered, out of room and
finished early; the best; patches in pairs; a simple robot quilter's 300 quilts, and 300 by one trying for balance; the same tower with and
without quilts being made; saves, and damaged ones, which lose only the quilt), and Below
B10, its dungeon adventure (the doors and which monsters live where; the dice doing just
what was said; rolling again; what each maker is good at; chests, traps and rests; going
home, being carried out and beating the Great Tangle; a sensible robot's 12,000 goes, for
how often it wins and how even the makers are; the same tower with and without it being
played; a save in every phase that rolls the same dice after a reload, and damaged ones,
which lose only the go). It also loads a real player's
tower, `tests/saves/day-85.json` (a 3★ game on day 85: 14 floors, about 300
people, nine elevators and four car parks), checks it saves back the same,
and plays it for a day: drivers come, shops sell, money goes up, and it
keeps its people and its third star. Then it loads it again, adds a staff
lift, a planter strip, a 2-bay car park, a common room, a lounge and rent levels, checks that saves
and reloads the same, and plays on. It loads a second real tower too,
`tests/saves/day-61.json` (3★ on a Friday morning: 212 tiles wide, about
340 people, 13 elevators and a staff lift, 22 car parks and 13 cafés),
checks it saves back the same, and plays it to Saturday: drivers come,
staff ride their lift, money goes up, and no maker who sits down to lunch
queued for more than half their break. The real towers take a good part
of the time.

**`tests/smoke.mjs`** plays the game in headless Chromium. It builds a
small tower with real mouse clicks (checking a condo is refused on the
ground floor, shops, hotel rooms,
restaurants and service rooms stay locked until 2★, and that building cost
exactly what it should), runs 8 game days (checking the shop sells
something, the hotel rooms earn a night, makers sit down to lunch at the
café, the restaurant sells dinners, some to residents or guests, and a
housekeeper cleans a room after a checkout), forces break-ins (checking the
money, the message and the stress tooltip), builds a Security office and
runs three nights with every valuable room tried every night (nothing is
taken), checks the 3★ and 4★ checklists and the basement, Parking, Snack Bar, Clinic and Common Room locks,
digs a basement, builds a Snack Bar on B1, drags out a 4-bay car park
($100,000, 20 spaces), runs it (and the Snack Bar) for 2 days, clicks it to
keep it for residents and then for visitors again (checking its tooltip and
a condo's), sets the restaurant on fire twice (once a guard gets there in
time, and once nobody can: checking the messages, the cost, the tooltips of
the kitchen, the guard and the room next door, and that a burning kitchen is
drawn as one), builds a Clinic (checking its price, its tooltip, a hurt
resident's visit at noon and a nurse's house call at night), bursts a condo's
pipe twice (once in time, and once when it comes through to three studios:
checking the messages, the cost, the tooltips and that it's drawn in blue), has
an accident in the pottery studio with a guard in time and one in the woodwork
studio with nobody to go (checking the messages, the cost, the tooltips, the
maker who's hurt, and that every craft's can be drawn), gets the elevator stuck
with people in it, once with a guard to wind it up and once for the whole 2 hours
(checking the messages, the tooltips of the shaft, the car and the guard, and that
it's drawn in violet), builds a
bench and a planter strip from the Decor button (and not a fountain in the
basement; checking their tooltips, and that aiming a bench beside an elevator
says it's near enough), earns 2F a gold ribbon with two mirrored planters and 3F an
ordinary one with a strip, a fountain and a strip (checking the Decor row's
hint, the notices, both ribbons, their tooltips, and that building under one
still works) and a staff lift (locked before 2★; hovering it says it's staff
only), drags out a sky lobby on 15F (locked before 4★; aiming at 16F says
where it goes) and an express elevator from it (checking its price, its
stops and its warnings), builds a common room and a lounge on 6F (checking the
lounge's 4★ lock, their prices, the floors shaded while aiming, and their
tooltips and those of a condo and studios in and out of reach), builds a
Rooftop Garden on the top floor (refused lower down; checking the aiming hint,
its price and tooltip, then building over it: the notice, and all its money
back on demolishing), builds an Arcade on 3F (locked at 3★, refused on 6F; checking
the aiming hint, its price, its tooltip open and shut, and its takings in the top
bar), clicks it to play Scrap Basket (how to play; the keys and buttons, held and
pressed once; Space never pausing the tower or pressing a button too; pausing the
tower from the window; its messages; closing it and coming back to the same
quilt; mending a gap; finishing; the quilt on the wall, saved and reloaded), plays Below B10
beside it (picking it from the list; a fight with the keys, and what it says will happen;
a second press straight after a choice; the tower's messages covering nothing at three
sizes of window; closing, saving and coming back to the same fight; the dice, a door in the
picture, a chest and going home with the mouse; the Great Tangle; being carried out; and
going bankrupt with the window open), builds a Movie Theatre across 3F
and 4F (locked at 3★; refused on 6F, and with 4F unfinished; the green or red outline on both
floors, its price, its tooltip from either floor; an evening of two showings, from the foyer lighting up to
the last person leaving, with the next crowd gathering during the film; every film's poster and
picture; a studio refused on its upper floor, and demolishing it from there), clicks the lobby for a Makers' Market (locked at 3★, and
refused until the lobby is drawn wider; booked, cancelled and booked again,
then open on Saturday with its stalls and crowd, reloaded, and its summary on
Sunday), clicks a studio with no tool to open its rent panel and sets its
floor to Low, demolishes the bench and staff lift for half back, hovers every room with people in it
and the elevator shaft, checks a shop's tooltip says when visitors stayed
away, and tries the controls: Space, 1 and 3, WASD and
the arrows, a right-drag, the wheel, Esc and a right-click to put a tool
down, losing focus mid-drag, and the Save file panel and New game question
(keys off behind them, Space and Esc). It saves and reloads (checking the
whole save comes back the same), exports a save file and loads it back in
(turning away one that isn't a save, or is from a newer version),
demolishes the car park with drivers about, checks a second tab's save
stops the first from saving over it, that a save that won't load is kept
for Save file's Old save, that New game starts over, on a phone-sized
touch screen, that the lobby starts in view, the toolbar leaves some tower showing on shorter phones, a tap builds, a drag
scrolls and both games fit and play upright and sideways, and that after an error in the game the clock stays stopped
however often Play is pressed. It fails on any page error, `console.error` or frozen game loop.
To run it yourself:

```
npm install
npx playwright install chromium   # first time only
npm run smoke
```

(The game itself still needs no install; `package.json` is only for the tests.)

## Status

**The Movie Theatre (4★), now showing, ready to playtest.** A proper night out: a crowd
arrives together, sits down together and leaves together. It's the first room two floors tall.
The rules, the measurements and how every part of the game treats a room this tall are in
[docs/cinema-plan.md](docs/cinema-plan.md).

- **Two showings a day,** at 6:15pm and 8:45pm, each 1 hour 45 minutes long. The foyer lights up
  as the doors open, 75 minutes before. People gather, take their seats in the last quarter of an hour, and
  watch by the flicker of the screen. At the end everyone leaves at once. It's dark between showings.
- **A new film every Monday,** 14 in all, such as "Who Dropped the Stitch?" and "Attack of the Giant
  Moth". Each has its own poster in the foyer and its own picture on the screen.
- **Makers** go to the early showing on weekdays, about 1 in 3, if it isn't too far out of their way
  home. One who finishes before 5pm stays at work until the doors open.
- **Residents and hotel guests** go to either, about 1 in 4 each evening, if it's no further than they'd go
  for dinner. They set off 40 to 65 minutes ahead.
- **Seeing a film to the end takes 40 stress off.** It's one evening out each a night, the arcade or a film,
  and nobody loses a restaurant dinner to one. Someone who'd miss it by going to the late showing eats out instead.
- **100 seats a showing,** up to 50 of them for visitors from outside, who pay $40–60, or less after a
  long trip. Nobody sets off without a seat. Latecomers get in for the first half hour.
- **It costs $1,500,000** to build and $25,000 a day to run, less tickets. Visitors pay about $4,800
  a day at best, so it costs about $20,000 a day. Demolishing it gives $750,000 back.
- **Hover it** to see what's on, the seats taken and kept, who came today, the day's takings and how
  many people are near enough to come. Aiming one says who could come too, and warns if hardly anybody could.
- **Where you put it matters.** In the day-85 tower, beside the elevators, makers' average stress went from
  23–25 to 15–18, and those in the red from 11–16% to 6–10%. Residents hardly changed.
  In the day-61 tower's best spot, far from most of its makers, it helped nobody, and evening elevator waits grew from
  5.8 to 7.3 minutes.
- **24 tiles wide and two floors tall,** with the way in on the lower floor. It goes in a
  basement, all of it below ground, or with its lower floor on one of the first two
  floors above a lobby or sky lobby. So on 3F it takes up 3F and 4F. Both floors need to be built and clear,
  and nothing else can go through either. If it can't go there, the message says which floor is the trouble.
- **It's one room,** hovered or demolished from either floor, and it's **soundproofed.**
- On a small phone, the toolbar now scrolls once it would cover the tower, as there's one more button in it.
- A tower without one runs exactly as it did before. Older saves load and save back unchanged.

<details>
<summary>Below B10, the dungeon adventure</summary>

**Below B10, the dungeon adventure in the Arcade (4★), ready to playtest.** The second
little game for you to play, just for fun: it never touches the tower's money, stress or
people. The rules and measurements are in
[docs/dungeon-game-plan.md](docs/dungeon-game-plan.md).

- **Click an Arcade** with nothing picked, and choose it from the list of games. After
  that the Arcade opens at the game you played last, and the Games button goes back to the list.
- **Send a maker down ten floors,** from B11 to B20, for treasure. Each starts with 12
  hearts and is good at something. Sewing patches up 2 hearts after every fight won,
  pottery has 2 more hearts, woodwork's first hit of every fight is 3 harder, and
  jewellery gets 15% more from every treasure.
- **Each floor has two doors,** and you see what's behind both: a monster, a chest or a rest.
  Then go deeper, where there's better treasure and fiercer monsters, or go home with all
  of it. Run out of hearts and you're carried home with half.
- **In a fight** you see how hard the monster is about to hit, and set each of three dice to
  hit it or block its blow. The game says what that will do to each side before you
  fight the round. Once a fight, you can roll all three again.
- **In a chest,** roll a die for each of three drawers. A 1 sets off a trap, and so does a 2 after the first.
- **The Great Tangle** waits on B20, with 36 health. Beat it for 100 more treasure.
- **It waits for you.** Nothing moves until you act. Closing the window keeps your place, and
  it's saved with the tower, as are your best treasure and how many Great Tangles you've beaten.
- A sensible robot, 3,000 goes with each maker, beat the Great Tangle 20% (jewellery) to 29%
  (pottery) of the time and brought back 162 to 176 treasure. A go took it 44 to 49 choices.
- Older saves load and save back unchanged.

</details>

<details>
<summary>Scrap Basket, the quilt game</summary>

**Scrap Basket, the quilt game in the Arcade (4★), ready to playtest.** A little
game for you to play, just for fun: it never touches the tower's money, stress or
people. The rules and measurements are in
[docs/quilt-game-plan.md](docs/quilt-game-plan.md).

- **Click an Arcade** with nothing picked and choose it, whether the Arcade is open or shut for
  the night. The tower carries on behind. Its messages show in the window, which
  has a button to pause the tower.
- **You're making a quilt** 12 squares wide and 12 tall. Patches of 2 to 5 squares
  drift down one at a time, in flowers, dots, stripes or checks, and you see the
  next one. Slide, turn and drop them. What you sew never disappears.
- **Fill a block of 9 squares** and it's stitched, which gives you a scrap: a single
  square that mends any gap you click. It takes the fabric of the square's mirror
  image, or if that's a gap too, the one its block has most of.
- **You can't lose.** When no patch fits any more you use up your scraps, and the
  quilt is bound, scored and shown. Finish does the same at any time.
- **The score** is 20 for each block stitched, 20 more for one all in one fabric, 1
  for each square that matches its mirror image, left and right, and 100 for leaving no
  gaps. If every square matches, the quilt is beautifully balanced and wears a gold ribbon.
- **Take your time:** patches drift a row in 0.85 seconds at first, and in 0.5 at the quickest. With
  the switch on, each one waits until you drop it.
- **Your best quilt hangs on the wall** of every Arcade. Closing the window keeps the
  quilt you're making just as it is, and both are saved with the tower. They stay if
  the Arcade is demolished.
- **Patches come in pairs,** each followed by another the same. Every shape is its own
  mirror image, so the second can always match the first on the other side.
- A simple robot quilter covered the whole quilt in 26% of 300 quilts. Its
  typical score was 372, and 8 in 10 of its quilts scored 220 to 524. One sewing each
  pair opposite each other earned the gold ribbon in 13% of 300.
- Older saves load and save back unchanged.

</details>

<details>
<summary>The Arcade</summary>

**The Arcade (4★).** Cabinets, a claw machine and coloured
lights: somewhere to play after work. The rules and measurements are in
[docs/arcade-plan.md](docs/arcade-plan.md).

- **It costs $400,000** to build, 16 tiles wide, and $8,000 a day to run, less what
  visitors pay. It's open 11am to 11pm every day, with no tenant or staff.
- **It goes in a basement, or on the first two floors above a lobby:** 2F and 3F,
  or the two above a sky lobby, anywhere along them. Aiming it elsewhere says
  where it can go.
- **Makers stop in on their way home.** On weekday evenings about 1 in 3 do, if it's
  a short detour: up to 48 tiles' worth of walking. It's best beside a busy
  elevator, with stairs from there down to the lobby.
- **Residents and hotel guests** at home between 6:30pm and 8:30pm: about 1 in 3
  go, if it's no further than they'd go for dinner. They play for 30 to 60 minutes and go home,
  and if dinner time has gone by, they have dinner then.
- **A visit takes 20 stress off.** Everyone who lives, works or stays in the tower
  plays free.
- **Visitors from outside** come all day, on foot or by car, and more in the evenings
  and at weekends. They pay $20 to $40, or less after a long trip.
- **There's room for 30 at once,** at most 12 of them from outside. Nobody sets off
  unless there's a machine free, and it's kept for them.
- **It's as noisy as a woodwork studio** while it's open, so keep it away from condos
  and hotel rooms.
- **Hover it** to see who's playing, who came today, what it took, and who could
  come. Aiming it says who could come before you pay.
- In a real tower on day 103, over four test weeks with an arcade in the middle of
  2F and four without, 21–24 makers stopped in each weekday. Makers' average stress
  was 25–26 with it and 26–27 without, so it's a treat rather than a cure.
- In eight earlier test weeks with the day-85 tower given 4★, when makers would only
  go half as far out of their way, a well-placed arcade drew 26–30
  makers a weekday and 23–26 residents a day. Makers' average stress went from
  25 to 23, and residents' from 21 to 19. Visitors paid about $3,300 on a weekday and
  $4,200 on a weekend day, so it costs more than it earns. Badly placed, it drew no makers and
  residents were about 1 point more stressed.
- Older saves load and save back unchanged.

</details>

<details>
<summary>The Makers' Market</summary>

**The Makers' Market (4★).** A weekend of stalls in the
lobby, and a crowd of shoppers who come for them. The rules and measurements
are in [docs/rewards-plan.md](docs/rewards-plan.md).

- **Click the ground-floor lobby** with nothing picked, and choose "Hold a
  market": this weekend only, or every weekend. It needs 24 tiles of lobby in
  one stretch. Pieces side by side count together, with elevators, stairs or
  decorations between them. There's one market a weekend for the whole tower.
- **It costs $20,000 a weekend,** paid as it opens at 10am on Saturday.
  Cancelling before then is free, and after that there are no refunds. If you
  can't pay by then, there's no market that weekend, and no debt.
- **It runs on Saturday and Sunday, 10am to 4pm,** with striped stalls of the
  crafts your studios make, and bunting along the lobby.
- **The crowd** is 1 visitor a day for each rented studio, up to 200, and half
  as many again if all four crafts are rented. Each spends $60 at the stalls,
  banked at midnight like the shops' takings. About 1 in 5 goes on to a shop or
  food place upstairs, if one is open, has room and isn't too far. The rest
  never use an elevator.
- **The panel says whether it pays** before you agree. With all four crafts it
  takes 111 rented studios to cover the cost, so a smaller tower loses money on
  the stalls.
- In test weekends (three each, with and without a market), the day-85 tower's
  crowd was 161 a day, and its wait for an elevator went from 5.8–5.9 minutes to
  5.9–6.0. A tower 430 tiles wide with 646 people drew 300 a day, and its wait
  went from 4.6 minutes to 4.4–4.5.
- Older saves load and save back unchanged.

</details>

<details>
<summary>The Rooftop Garden</summary>

**The Rooftop Garden (4★).** A garden for the top of the
tower, beside the Lounge on the toolbar. The rules and measurements are in
[docs/rewards-plan.md](docs/rewards-plan.md).

- **It costs $300,000** to build, 16 tiles wide, and $4,000 a day to run.
- **It goes on the top floor only,** your highest built floor, even if that's
  bare floor. It can share it with a sky lobby.
- **At 8pm each day,** every condo resident and hotel guest at home on the 5
  floors below loses 4 stress, all the way along. It adds to a Residents'
  Lounge, two gardens don't help twice, and nobody has to visit it.
- **Build any floor above it** and it loses its open sky: it stops working,
  costs nothing to run, and demolishing it gives all $300,000 back. Demolish
  that floor and it works again.
- In test runs (five each) with the day-61 and day-85 towers given 4★, the
  average stress of residents in reach went from 10–16 to 7–10 in day-61 and
  from 24–29 to 16–23 in day-85.
- Older saves load and save back unchanged.

</details>

<details>
<summary>Ribbons for your decorations</summary>

**Ribbons for your decorations.** A floor can now wear a ribbon beside its
number. Both kinds are only for show: they change nothing about how the tower
runs. A floor that earns both shows the gold one.

- **Ribbon (a rose bow):** a matching display anywhere on the floor. That's a
  group of decorations, each touching the next, that reads the same from both
  ends: at least 3 pieces of at least 2 kinds, such as a 4-tile Planter Strip,
  a Fountain and a 4-tile Planter Strip. The whole group has to match.
- **Gold ribbon (a frilled rosette):** the floor is beautifully balanced. Each
  decoration has a partner of the same kind on the other side of the middle of
  the floor as built, within 2 tiles of the mirrored spot, and none is left
  over. One within 2 tiles of the middle line can be its own match, but there
  has to be a real pair too.
- A pair of Planter Strips can differ in width by 1 tile in a display, and 2
  for gold. Strips drawn end to end count as one. A Planter and a Planter
  Strip are different kinds.
- Hover (or tap) the floor's number to see what its ribbon is for. The Decor
  row says how to earn them, and a floor gets a short notice when it first
  does.
- The day-61 and day-85 towers have neither as saved. Older saves load and
  save back unchanged.

</details>

<details>
<summary>Decorations with a small job</summary>

**Decorations with a small job.** Decorations are still for looks, and a
tower with none does fine, but each now helps a few people, never more at once
than it has tiles. The rules and measurements are in
[docs/decorations-plan.md](docs/decorations-plan.md).

- **Bench:** within 4 tiles of an elevator, on its floor, the 4 people who
  have waited longest sit down, and their wait feels 10% shorter. Nobody jumps
  the queue. Two benches at one elevator count once.
- **Planter and Planter Strip:** one person for each tile, resting in peace in
  a home, studio or hotel room touching it, rests 50% faster. It adds to a
  lounge's or common room's, up to twice as fast.
- **Mural:** up to 6 extra visitors a day to the shops, cafés, restaurants and
  Snack Bars on its floor, if it isn't too far from a lobby.
- **Fountain:** touching the ground-floor lobby, up to 8 people at a time come
  in past it with 1 stress off. A lobby split by one still works from end to
  end.
- **Hover one** to see whether it's doing its job there, and aim a bench to
  see whether it's near enough.
- In test runs (four each) with many added decorations, makers' stress went
  from 17–18 to 15–16 in the day-61 tower and from 22–24 to 18–20 in day-85,
  and residents' from 7–10 to 5–6 and from 19–21 to 12–17. Elevator waits went
  up a quarter of a minute in day-61 (from the murals' extra visitors) and not
  at all in day-85. With only the decorations day-61 already has, little
  changed.
- Older saves load and save back unchanged, and their decorations start
  working at once.

</details>

<details>
<summary>Milestone 16, so far: incidents, Security and the Clinic</summary>

**Milestone 16, so far: kitchen fires, guards who respond, a Clinic, burst
pipes, workshop accidents and stuck elevators.** The first five slices of the [Milestone 16 plan](docs/milestone-16-plan.md). Things can now
go wrong in a big tower, and where the Security offices are decides how much
it hurts.

- **Fires start in restaurants and cafés, from 3★**, while they're serving:
  dinner every day, or lunch on weekdays. A tower of about 480 people has
  one a week on average, a smaller one fewer, and one of 960 or more two a
  week. There's never more than one at a time.
- **There's two weeks' notice.** It comes a few hours after a tower reaches
  3★, or after you first play on an older 3★ save. It names any floors with
  a kitchen that guards would take 30 minutes or more to reach, and those
  kitchens' tooltips say so too.
- **Then guards work around the clock.** Each Security office gets two more
  guards, for 8am–8pm, and its two night guards stay from 8pm to 8am. It
  costs $1,600 a day. Until that morning every office keeps its two night
  guards at $800 a day. Break-ins work as before.
- **One guard goes to the fire**, from whichever office can get there
  soonest, however far. They take the stairs, a staff lift or an elevator,
  whichever is quickest, and wait their turn like everyone else.
- **In time, within 30 minutes:** $10,000 of repairs, and the kitchen opens
  again tomorrow.
- **Too late:** $50,000 in all, and the kitchen is closed for 3 days. The
  smoke spreads to one room touching it on the same floor, if there is one.
  A studio or storefront closes for the rest of the day; a condo or hotel
  room stays open. A gap or a decoration between them stops it.
- **People can be hurt, but nobody ever dies.** The keeper and up to two
  people who stayed to help are hurt if the fire gets out of hand, and so
  are up to two people next door. They gain 25 stress ("injuries") that rest
  can't take off for 3 days, or for a day once a clinic has seen them.
  Visitors from outside just go home, unless a clinic's nurse can come.
- **You can see it.** A burning kitchen is full of flames, a closed one has
  striped tape and a sign saying when it opens, and the guard on the way has
  a flashing blue light. Hover any of them for details. A message says when
  a fire starts, and another how it ended: "Kitchen fire at the Restaurant
  on 2F: a guard put it out in 18 minutes. $10,000 of repairs, open again
  tomorrow."
- Days a restaurant or café is closed for repairs don't count at the weekly
  review for quiet places. Demolishing a burning kitchen puts the fire out,
  but the bill so far is still due.
- In the day-61 test tower (three offices, one staff lift), guards got to 92
  of 110 test fires in time, taking 18 minutes at the median. In the day-85
  tower (two offices, both at one end, and no staff lift) it was 44 of 70, at
  28 minutes. Over three weeks and four runs of each, the average wait for an
  elevator hardly moved: 7.3–7.4 minutes before and after in the first, and
  7.7 before against 7.6–7.8 after in the second.
- **The Clinic** unlocks at 3★. It's 10 tiles wide, goes on 2F or higher, and
  costs $60,000 and $2,000 a day. A doctor and a nurse are in from 8am to 8pm,
  and another nurse is on call all night.
- **People come to it if it's a short trip**, elevator queues and all: makers,
  condo residents and hotel guests. Anyone hurt comes straight away. A few
  people in the red come each day too, and leave with 15 less stress, each of
  them once a week at most.
- **A nurse makes house calls**, up to 5 floors above or below and 60 tiles
  either side. Hurt people who can't make the trip come first, day or night,
  and visitors from outside are seen to where they are before they go home.
  When nobody's hurt, one call a day goes to the most stressed person in
  reach. The nurse can ride a staff lift, and queues for an elevator like
  everyone else.
- Hover the Clinic to see who's on duty, how many people it saw today and how
  far its house calls reach, or hold the Clinic tool to see the reach before
  you build. A nurse on a call carries a bag under a teal heart.
- **It's a comfort, not a cure for long waits.** Over three weeks and six runs
  each in the day-61 and day-85 test towers, 3–5 people a day came to the clinic
  and its nurse made a house call about every other day. The average elevator wait and
  average stress stayed the same. People in the red each morning went from
  about 20 to 19 in the first and from 41 to 39 in the second, and about three
  fewer rooms emptied. In a test with lots of bad fires, hurt people recovered
  in 1.8 and 2.3 days on average rather than 3: a clinic only helps those it
  can reach.
- **Pipes burst too**, in sold condos and in hotel rooms, at any time of day or
  night. They share the dice with fires, so there are no more incidents than
  before: about one of any kind a week in a tower of about 480 people.
- **In time, within 30 minutes:** $5,000, and one room for Housekeeping to
  clean. A condo's owners stay at home. A hotel room's guests check out at
  once: you keep what they've paid, and there's no bad review.
- **Too late:** $30,000, and the water comes through the floor. The rooms
  directly below close for 2 days (today and tomorrow) and need cleaning too.
  Makers and shopkeepers stay at home, a condo's owners stay elsewhere, and a
  hotel room's guests check out. They all keep their rooms: nobody is judged at
  the weekly review after a day their room was closed. Housekeeping, Security
  and the Clinic stay open, and water does no harm to a lobby, a decoration or
  an empty floor.
- **With no housekeepers**, or none who can get there, cleaners come from
  outside after two days, free. Until then a wet hotel room can't be booked.
- A tower whose incidents have already begun gets a short notice about burst
  pipes, and at least three days before the first. Condos and hotel rooms that
  guards would be slow to reach say so when you hover them.
- In the day-61 test tower, guards got to 37 of 62 test bursts in time, one in
  each condo and hotel room, taking 24 minutes at the median. In the day-85
  tower it was 33 of 49, at 17 minutes. A late one closed one room, or now and
  then two, for a day and a half on average. Over three weeks of ordinary
  play, elevator waits, stress and the number of rooms that emptied stayed
  within their usual range.
- **Accidents happen in studios**, on weekdays while the makers are at work. No
  craft is picked on: each studio is as likely as the next, and each craft has
  its own. It's a kiln mishap in pottery, a jammed machine in sewing, a sawdust
  fire in woodwork and a torch flare-up in jewellery. They share the dice with
  fires and burst pipes, so there still aren't any more incidents than before.
- **In time, within 30 minutes:** $5,000, and the makers are back at work
  tomorrow. They deal with it until the guard comes, then go home for the day.
- **Too late:** $25,000 of lost stock, the studio is closed for 3 days (today and
  the next two), and one of its makers is hurt. A sawdust fire doesn't spread to
  the rooms around it. Makers don't work at weekends, so after an accident on a
  Friday they're back on Monday either way.
- You can spot one by its yellow hazard stripes and its sign, with a smoking
  kiln, a tangled sewing machine, burning sawdust or a flaring torch. The guard
  on the way carries a yellow toolbox.
- A tower that has had its notice about fires or pipes gets a short one about
  accidents, and at least three days before the first. Only studios that guards
  would be slow to reach carry a warning when you hover them.
- In the day-61 test tower, guards got to 152 of 157 test accidents in time
  (one in each studio, twice), taking 14 minutes at the median. In the day-85
  tower it was 171 of 211, at 19 minutes. Over three weeks of ordinary play,
  elevator waits, stress and money stayed within their usual range.
- **Elevators get stuck**, with people inside: any elevator, express or staff lift,
  each as likely as the next. They share the dice with the other three kinds, so there
  still aren't any more incidents than before. It costs no money, and nobody's hurt.
- **A guard winds the car to them by hand**, a minute a floor, from whichever of the
  shaft's floors has everyone out soonest. They never ride the stuck elevator to get
  there. So an office near an elevator is near all of it, even if that's the only one
  in the tower.
- **In time, within 30 minutes:** everyone inside gains 5 stress. **Too late:** 20, and
  if no guard can come at all, it gets going by itself after 2 hours. The time in there
  doesn't count as part of their trip.
- **People waiting for it go another way** if there's one about as good, one after
  another so they don't all crowd onto the next elevator. If there's no other way they
  wait, and only 5 minutes of the hold-up count towards their stress.
- A stuck elevator has a violet outline from top to bottom, and its car a STUCK sign and
  a ringing bell. Hover the shaft to see how far away the guard is, or the car to see
  who's inside. The guard on the way carries a crank. A tower that has had its notice
  about the others gets a short one, and at least three days before the first. A shaft
  that guards would be slow to reach says so when you hover it.
- In the day-61 test tower, guards freed 79 of 102 in time, each of its shafts stuck
  eight times, and took 19 minutes at the median. In the day-85 tower it was 54 of 70,
  at 17 minutes. Over three weeks of ordinary play, and even with an elevator stuck
  every day, the average wait stayed at 7.4 minutes in the first and 7.8 in the second,
  and stress and the number of rooms that emptied stayed close to their usual range.
- Older saves load and save back unchanged. A save made just after
  demolishing an elevator or stairs, with someone still on a trip that had
  used it, sometimes wouldn't load. It does now.

**Also new: a Residents' Lounge and a Makers' Common Room.** Two more slices of
the [amenities plan](docs/amenities-plan.md), for the people rather than the
purse.

- **The Makers' Common Room** unlocks at 3★: a kettle, comfy chairs and a
  pinboard. It costs $40,000 and $500 a day, and makers in reach rest twice as
  fast while they're at work.
- **The Residents' Lounge** unlocks at 4★: sofas, a knitting circle and a tea
  urn. It costs $250,000 and $5,000 a day, and residents in reach rest half as
  fast again while they're at home, as long as it's quiet.
- **Each reaches its own floor and 3 floors above and below**, all the way
  along. They're 12 tiles wide and go on 2F or higher. Two in reach count once,
  so spread them out.
- **Nobody makes a trip to one**, so they add nothing to the elevator queues,
  and they have no staff.
- Hold the tool to see the floors one would reach and how many condos or
  studios that is, or hover one you've built. A condo or studio says whether it
  has one in reach.
- **They're a comfort, not a cure for long waits.** Over two weeks and four
  runs each, with everybody in reach, makers in the red each morning went from
  25–31 to 17–23 in the day-85 test tower and from 12–14 to 6–12 in the day-61
  one. Residents in the red went from 13–17 to 7–14, and from 5–6 to 1–3.
  Elevator waits stayed the same. It took two of each, which cost the towers
  $63,000–86,000 a week on average. With three elevators knocked down as well,
  people were far more stressed than with the elevators and no amenities.
- Older saves load and save back unchanged.
</details>

<details>
<summary>After Milestone 15: parking for residents</summary>

**Since Milestone 15: parking for residents.** The first slice of the
[amenities plan](docs/amenities-plan.md) to be built.

- **From 3★, each sold condo wants one parking space**, shared by its
  household. With no tool picked, click a car park and choose **Residents**
  or **Visitors**, or set every car park on its floor at once. Only those
  people use it. Every car park starts as Visitors.
- **There's a week's notice.** It starts when a tower reaches 3★, or when
  you first play on an older 3★ save. After that, residents without a space
  gain 2 stress every night, shown as "nowhere to park". Those with one lose
  1, from the first night. A full day's rest takes off 12, so elevators
  still matter most.
- **Spaces go to the condos sold longest ago first.** Residents still come
  and go by the lobby: a space isn't a way in. A car park switched to
  Residents takes no new drivers, and the ones already there finish their
  visit.
- **Hover a car park or a condo** to see how many condos are short of a
  space.
- In the day-85 test tower, over two weeks and four runs, residents'
  average stress went from 20–24 to 23–27 with no spaces for them, and 1–2
  of 29 condos moved out rather than 0–1. With two of its four car parks
  for residents it was 19–23, but drivers fell from 206–209 a day to
  159–162, which took visitor spending from $35,400–36,200 a day to
  $33,800–34,400.
- Older saves load and save back unchanged.
</details>

<details>
<summary>Milestone 15: height and 4★</summary>

**Milestone 15: height and 4★.** A new star to aim for, and a way to make
a very tall tower bearable.

- **4★ asks for 600 people and a tower 15 floors high.** From 3★ on, the
  top bar shows both: "4★: 480 / 600 people · Height: 12 / 15 floors".
  Height is the label of the highest floor with anything built on it, so
  basements don't count. The star is never lost. It unlocks sky lobbies
  and express elevators.
- **4★ used to ask for 1,000 people and 25 floors**, which meant climbing
  that high without the express elevators it unlocks. In a playtester's
  day-72 tower, taken straight up to 25 floors with every ordinary elevator
  running to the top, 993 people fell to 245 at the first weekly review, in
  each of two runs. With a sky lobby on 15F, two or four expresses and
  separate elevators above it, 955 fell to 613–641, over three runs.
- **The Sky Lobby** is a hall partway up where people change elevators.
  It's free, and it's drawn, joined and demolished tile by tile like the
  ground-floor lobby, but only on 15F, 30F, 45F and every 15th floor after
  that. Stairs and elevators can go through it. It isn't a way in or out:
  people still come and go by the ground-floor lobby or a car park.
- **The Express Elevator** is 6 tiles wide with a car for 16, and passes a
  floor in 0.125 minutes, four times as fast as an ordinary elevator. It
  costs $40,000 + $2,000 a floor and $2,500 a day, and its shaft can be any
  height. It stops only where a Lobby or Sky Lobby lies under all 6 tiles
  of its shaft, and on its lowest basement floor. Brass doors mark its
  stops, and aiming one shows them, with the price, before you pay. It
  warns if it has fewer than two stops, and a sky lobby warns if no express
  stops there. 1F to 30F takes about 4½ minutes, against 15½ by ordinary
  elevator.
- **People change elevators on long trips.** From 1F to 40F they ride the
  express to 30F and take an ordinary elevator from there. For a short
  trip, such as 1F to 7F, they still take the ordinary one.
- **A trip that includes an express ride feels 20 minutes shorter**, for
  everyone: tenants, staff, shoppers and hotel guests. People high up queue
  at least twice each way and queueing counts double, so a fast car alone
  didn't keep them.
- In a test tower of 45 floors and 857 people, with nine expresses and
  three ordinary elevators in each of three banks for every 15 floors,
  57–79 rooms moved out at the first weekly review, over three runs. With
  ordinary elevators in the expresses' place it was 267–276. The average
  elevator wait went from about 12 minutes to 7, trips to and from the top
  third from about 70 minutes to 42, and the share of people up there in
  the red from all of them to 29–42%. So a very tall tower can work, but
  it still needs plenty of elevators.
- **A big tower runs faster again.** The route planner keeps its map of
  the building between trips. A game day in the day-61 tower takes about a
  third of the time it did to work out, and people take the same routes.
- **Visitors don't set off for a place that's too far.** Before a shopper,
  diner or driver sets off for a shop, café, restaurant or Snack Bar, they
  size up the trip from a lobby or their car park, elevator queues and all.
  Past 100 tiles of walking's worth (about half an hour; stairs and queues
  count for more) they don't come. They take no seat or parking space, and
  the place's reputation is left alone, so somewhere too far at rush hour
  can be busy later. Hover it to see how many stayed away today: bring it
  closer to a lobby, elevator or car park. People who do set off can still
  give up if the queue turns out longer than expected.
- On the day-61 tower over five days, with four different sets of dice,
  visitors turning back fell from 89–96 a day to 20–22, and about 165 a day
  stayed away instead. Visitor spending rose from about $27,700 to $31,500
  a day, and the average elevator wait fell from 6.2 to 5.8 minutes.
  Drivers fell from about 280 a day to 177. The day-85 tower, which is more
  compact, didn't change at all.
- **The ground floor is for the lobby and storefronts.** Shops, cafés,
  restaurants and Snack Bars can go on 1F beside the lobby, and so can
  decorations. Studios, condos, hotel rooms, Housekeeping and Security
  offices go on 2F or higher, and aiming one at 1F says so. A tower that
  already has some down there keeps them.
- On a phone, the toolbar's buttons sit closer together, to leave more
  room for the tower.
- Older saves load and save back unchanged.
</details>

<details>
<summary>Milestone 14b: decorations, staff lifts and rent</summary>

**Milestone 14b: decorations, staff lifts and rent.** Things for a rich
tower to spend on, and new levers against stress.

- **Decorations** are unlocked from the start, under the toolbar's
  **Decor** button: a **Planter Strip** dragged along a floor ($5,000 a
  tile, any width), a **Planter** (2 tiles, $10,000), a **Bench** (4,
  $20,000), a **Mural** (6, $30,000) and a **Fountain** (8, $40,000).
  They go on any floor above ground, the ground floor included, but not
  in basements. In 14b they were just for looks (each has a small job now:
  see Status). They don't pass noise: on a floor, noise only travels between
  rooms that touch, so one between two rooms keeps them apart, as a gap
  does. (Noise to the floors above and below is as before.) Stairs and
  elevators can be built through them, as through a lobby, and
  demolishing one refunds half.
- **The Staff Lift** unlocks at 2★, with Housekeeping and Security. It's
  2 tiles wide with a car for 4, costs $10,000 + $500 a floor and $500 a
  day, spans up to 30 floors, and runs like an elevator (0.5 min a floor,
  1 min a stop). It's built and extended by dragging, as elevators are.
  Only housekeepers and guards ride it. They take whichever way is
  quickest: a staff lift, an elevator or the stairs. Everyone else plans
  as if it weren't there. Its shaft is drawn brown. Hover it to see how
  it's coping, plus who used it today ("Staff only: 2 housekeepers and 1
  guard used it today"). It warns when no Housekeeping or Security
  office's staff can get to it.
- In a test tower with Housekeeping on the 13th floor, hotel rooms on the
  2nd to 4th, and 104 makers sharing one elevator, both housekeeping
  crews were at stress 84–97 by Sunday and quit at the first weekly
  review, in each of three runs. With a staff lift beside them, they
  stayed at 0–65 and nobody quit. A staff lift spares staff the queues,
  not the distance: Housekeeping 20 floors from the hotel rooms still
  means waits of 10–20 minutes for its one car.
- **Parking is priced per space.** A car park is dragged along a basement
  floor in bays of 4 tiles and 5 spaces, at $25,000 a bay ($5,000 a
  space). One bay is the smallest; the old 16-tile car park is now 4
  bays, 20 spaces, $100,000. There's still no fee and no upkeep. Car
  parks in an older save keep their 20 spaces, and demolishing one
  refunds half of the $20,000 it cost.
- **Rent levels.** Click a studio, condo or hotel room with no tool picked
  (or tap it) to set its level, or press **Set for this floor** to give
  every studio, condo and hotel room on its floor the same one:

  | Level | Rent, price, rate | Moves out (or leaves early) at stress | New tenants or bookings |
  | --- | --- | --- | --- |
  | High | 125% | 55 | half as fast; bookings ×0.75 |
  | Normal | 100% | 65 | as before |
  | Low | 80% | 75 | twice as fast; bookings ×1.25 |
  | Very low | 60% | 85 | four times as fast; bookings ×1.5 |

  A level moves where tenants draw the line, not how fast they get
  stressed: rooms still turn pink at 35 and red at 65, so a layout
  problem still shows. A studio's level applies at once, rent and line
  alike, so raising the rent on a stressed studio can push its makers out
  at the next review. A condo's price is fixed when it sells, its owners
  keep the line that price gave them, and a refund pays back what they
  paid. A hotel room's level applies from the next booking, and a stay
  keeps the rate, the early-checkout line and the review bands (moved by
  the same 10 points a level) it was booked at. Shops, cafés,
  restaurants and Snack Bars pay no rent and have no level. A small tag
  ("−20%", "+25%") marks a room at another level, and its tooltip says
  "Low rent (80%): moves out at stress 75".
- **Moving out stressed now costs something.** A studio or condo whose
  tenants moved out stressed is hard to let: nobody moves in for 1–3 game
  days (half that at Low, double at High), and it says so ("Hard to let:
  last tenants left stressed"). A room that empties for any other reason,
  or is knocked down and rebuilt, re-lets in hours, as before.
- In a test with 12 Singles beside Housekeeping over two weeks, Singles at
  Low were booked 5–5⅓ nights in the second week against 3½ at Normal,
  and earned a little more ($16,000–17,100 a room over the two weeks,
  against $14,000–15,700). Very low filled them more (4⅔–5 nights) but
  earned less ($12,000–12,800), and High emptied them (2–2⅓ nights, about
  $12,000–12,500). So a lower rate pays only where it fills rooms that
  would sit empty.
- The day-85 save, and any save from before, loads and saves back
  unchanged; its four car parks keep 20 spaces each.
- **The lobby is drawn tile by tile.** Drag along the ground floor to
  build it, as wide as you like, from a single tile (still free). Lobby
  drawn touching lobby joins it, so a lobby built a bit at a time, or
  between two others, is one long hall. Demolish takes it down a tile at
  a time too: a tile off either end shortens it, and one from the middle
  splits it in two. Lobbies in an older save stay 20 tiles wide.
- **People come and go anywhere along a lobby**, at the spot nearest
  where they're going, rather than at its middle: right by their stairs
  or elevator if it's in the lobby, or else the lobby's nearer end. So a
  long lobby spreads people across every shaft in it, and they pick
  between them by the queues. Separate lobbies are still separate doors.
  Leaving is shorter now, so makers allow a café or Snack Bar up to 20
  tiles further than the way out (it was 10), which keeps lunch about as
  it was beside a 20-tile lobby.
- **A big tower runs faster.** A driver choosing a car park, and a maker,
  resident or guest choosing a café, restaurant or Snack Bar, now plan one
  route to all of them at once rather than one each. In a playtester's
  day-61 tower (14 floors, 212 tiles wide, 340 people, 22 car parks and
  13 cafés), that was most of the game's time: a game day now takes about
  a third of the work it did. Who goes where is unchanged (it's the same
  cheapest trip; between two equally near, either may be picked).
- **Makers give up on a lunch queue.** A maker who has spent half their
  lunch break queueing for an elevator on the way to lunch (a café, a
  Snack Bar, or out of the building) gives up: they step out of the
  queue, go back to their studio, and eat at their desk for the rest of
  their break ("Lunch at the desk: the queue was too long"). The café
  makes no sale, and the time they did queue still counts towards their
  stress. Before, they waited however long it took (an hour and a half,
  in the day-61 tower), only to sit down as their break ended and queue
  again to get back. In that tower, about 1 lunch in 13 now ends at the
  desk, lunch adds about half the stress it did, and 2–7 studios and
  condos move out at a weekly review rather than 5–9.
- **Lunch breaks are spread out.** A maker's lunch break now starts any
  time from 10:30am to 3pm (it was 11:30am to 1:30pm), and every maker
  picks a new time each midnight, so a tower saved before this spreads
  out within a day. Breaks are still 30–45 minutes, and cafés stay open
  for the late ones. Fewer makers are at lunch at once, so the lunchtime
  rush on the elevators is thinner. In the day-61 tower, makers' lunch
  trips added about 28% less stress again, 0–2 studios and condos moved
  out at the second weekly review rather than 3–4, and the longest queue
  for lunch was about 40–50 minutes rather than 45–55. Cafés' lunch crowd
  from outside still comes 11:30am–2pm.
</details>

<details>
<summary>Milestone 14: the Snack Bar</summary>

**Milestone 14: the Snack Bar.** Cheap, quick food, open all day, every
day, and the first room where one visit leads into another: shoppers stop
for a snack on their way out of a shop.

- **The Snack Bar** unlocks at 3★. It's 8 tiles wide and costs $10,000.
  Its keeper is in about 9:30am–9:30pm, and it serves 10am–9pm every day,
  with 12 seats. A meal is $8–12 and takes 10–15 minutes. It goes
  wherever shops, cafés and restaurants go, basements included.
- **Its own customers** walk in about every 20 minutes, 10am–8:30pm
  (twice as often at weekends), up to 6 at a time, with drivers half as
  many again, as at every storefront.
- **Shoppers, after a shop.** About 1 in 3 stop for a snack on their way
  out of a shop, if a Snack Bar is open, has a seat and is a short detour
  away: about one flight of stairs or a short walk. They walk over (with
  their shopping), eat, pay, and leave from there. That short leg decides
  what they spend, so a Snack Bar beside the shops gets their full spend.
- **Makers with no café seat.** On their weekday lunch break a maker picks
  a café first. With none open, with a seat and near enough, they go to
  the nearest Snack Bar within the same detour instead of going out, eat
  for 10–15 minutes, and head back to their studio for the rest of their
  break, which keeps them off the lifts to the lobby.
- **Residents at weekends, and hotel guests any day,** if they're at home
  at lunchtime, come down about 1 day in 3 to the nearest Snack Bar no
  further than they'd go for dinner. Otherwise they eat at home.
- Makers, residents and guests pay in full; visitors pay less after a
  long trip, as at any storefront.
- **It's noisy the whole time it serves:** noise 1 from 10am to 9pm,
  evenings included, when residents mind noise nearly four times as much.
  Hovering a condo or hotel room beside, above or below one warns about it.
- A Snack Bar that averages under $200 a day closes at the weekly review
  ("Closed: too few customers").
- **Hover a Snack Bar** to see whether it's open, how many of its 12 seats
  are taken, how many came over from the shops today, today's takings and
  this week's average a day.
- In a test tower with a Snack Bar between two shops by the lobby, a car
  park on B1 and a full café upstairs, a weekday brought about 30
  walk-ins, 15 drivers, 14 shoppers from next door and 7 makers: about
  $650. Weekends brought twice that, about $1,300. So it pays for itself
  in under two weeks.
- In the day-85 test tower, two Snack Bars on B1 beside the car parks took
  about $450–530 each on a weekday and $1,000 at weekends. With seven cafés
  there already, they kept only 7 to 30 more makers' lunches a week in
  the building, and a few more people at the first weekly review (5 to
  18, across three runs). They don't fix the elevator waits that stall that
  tower at about 265 people.
- The day-85 save, and any save from before Snack Bars, loads and saves
  back unchanged.
</details>

<details>
<summary>Milestone 13: 3★, basements and parking</summary>

**Milestone 13: 3★, basements and parking.** Stars become a tech tree
again: 3★ asks for more than a head count, and it opens up the ground
beneath the tower, with a second way in for visitors.

- **3★ needs 300 people, plus a Housekeeping room and a Security office
  with their staff hired** (whether or not they're on shift). The top bar
  shows the progress as a checklist: "3★: 214 / 300 people · Housekeeping
  ✓ · Security office ✗". As with 2★, the star is never lost, and a
  banner says what it unlocks.
- **Basements unlock at 3★.** Drag the Floor tool below ground to dig,
  for $400 a tile (twice floor above ground) at any depth, down to B10.
  Demolishing refunds half. Stairs and elevators go down into basements
  as they go up. Basement floor built in an older save stays as it is.
- **What goes underground:** shops, cafés, restaurants, Housekeeping,
  Security offices and Parking. Studios, condos and hotel rooms need
  daylight, and the red outline says so.
- **Parking** goes in a basement only. It's 16 tiles wide, costs $20,000
  and has 20 spaces. There's no fee and nothing to pay to run it: it pays
  off through the drivers it brings.
- **Drivers come on top of the walk-ins.** Every shop, café and
  restaurant gets half as many visitors again by car, on the same rushes,
  as long as a car park has a free space and a way through to it. Drivers
  park, ride or climb up from the car park, and go back to their car when
  they're done, taking a space the whole time. Like other visitors they
  spend less after a long trip, give up after one that feels like an
  hour, and don't count towards the population. A driver goes to the car
  park with the easiest trip.
- In a test tower with a Craft Shop and Café by the lobby, a Restaurant on
  the 2nd floor and one car park on B1, drivers came at half the rate of
  walk-ins (663 to 1,349 in two weeks). They took up to 17 of the 20
  spaces: up to 12 for the restaurant on weeknights and 15 on Fridays and
  Saturdays, 7 for the café's lunch crowd and 2–3 for the shop. Takings
  rose by about half: the shop from $13,600 to $20,300 a week, the café
  from $4,100 to $6,300 and the restaurant from $17,400 to $25,400. So
  that car park paid for itself in under ten days. A second car park
  added nothing for those three, and a shop on the 11th floor took
  $17,800, against $20,300 by the lobby.
- **Hover a car park** to see how many spaces are taken and how many
  drivers came today. It warns if no shop, café or restaurant can be
  reached from it. Parked cars are drawn in their spaces.
</details>

<details>
<summary>Milestone 12: service rooms</summary>

**Milestone 12: service rooms.** The tower's first rooms that cost money
and earn nothing: Housekeeping and the Security office. Both unlock at
2★, both will be needed for 3★ (milestone 13), and both make placement
matter, because their staff have to get to the rooms they look after.

- **Housekeeping** is 8 tiles wide and costs $12,000, plus $500 a day in
  wages, paid at midnight like elevator upkeep (once its staff are
  hired). Two housekeepers move in like shopkeepers, count towards the
  population, and work every day, 9am–5pm.
- **Hotel rooms need cleaning.** Once guests check out (or leave early),
  their room needs cleaning, and it can't be booked again until a
  housekeeper has been, as in SimTower. A housekeeper goes to the nearest
  room waiting, cleans it for 45 minutes, and moves straight on to the
  next. They leave a room to another housekeeper who's closer and has
  nothing to do, so each Housekeeping keeps to the rooms around it unless
  the others are busy. Without Housekeeping, a tower's hotel rooms stop taking bookings
  once each one's guests have gone; the room says "Needs cleaning", and
  its tooltip says why.
- **How many it can look after.** In a test with one elevator,
  Housekeeping beside the hotel rooms kept 18 of them as busy as rooms
  that clean themselves (about 3.6 nights a week each). With 36 rooms,
  bookings fell by about 8%, and with 54 by about 11%, with rooms still
  waiting at the end of the day. So a hotel of 30 rooms or more wants a
  second Housekeeping.
- **Where it goes matters, for the staff.** Housekeeping 20 floors above
  the hotel rooms, on the same elevator, sent its housekeepers red
  ("mostly elevator waits, then long trips"): they quit at every weekly
  review, and bookings fell to 3.5 nights.
- **The Security office** is 8 tiles wide and costs $20,000, plus $800 a
  day in wages. Two guards work nights, 8pm–6am, and commute like makers.
  While a guard is on duty, an office protects its own floor and the 5
  floors above and below. Hover an office, or hold the Security tool, to
  see the floors it covers shaded.
- **Break-ins** start once the tower reaches 2★. Between midnight and
  5am, each shop, jewellery studio and hotel room with guests in has
  about a 1 in 20 chance a night: a shop loses $1,000–3,000 of stock,
  straight out of your money; a jewellery studio's maker loses tools and
  stock and gains 25 stress; hotel guests are robbed, and the stay gets
  the worst review. A message says what happened ("Break-in at the Craft
  Shop on 4F: $2,100 of stock taken"). Protected rooms are never robbed,
  and an unprotected one's tooltip warns "No security within 5 floors"
  (or that the office nearby has no guards, or that they can't get to it).
  In a test with four shops, a jewellery studio and a Single, there were
  10–11 break-ins in four weeks; with an office in reach, none.
- **Stress names its cause.** Everyone keeps a running total of the
  stress they've gained over the last 7 days, by cause: long trips,
  elevator waits, stairs, noise by day, noise in the evening, no route,
  and break-ins. Hover a pink or red room to see its people's top one
  or two: "stress 96 (red): mostly elevator waits, then long trips".
  "Long trips" is time on the move (walking, and riding in the car,
  stops for other people included) beyond a comfortable trip;
  "elevator waits" is time queueing for the car, and "stairs" time
  climbing. So a short hop pushed over by a long queue is all
  "elevator waits".
- **Stairs for short hops.** Routes are costed by how long the trip
  feels: a flight of stairs like 4 minutes, an elevator like a typical
  wait plus the ride, plus the queue as someone at the call button
  would judge it. Up to a carload of people ahead of them (on their
  floor, or upstream going their way) costs a little; every full
  carload ahead means waiting out another round trip of the shaft. So
  people take stairs that are on their way for a floor or two, spread
  out across shafts at rush hour, and walk to the stairs rather than
  wait out several full cars. A full car only stops to let people off.
  Someone who has queued for 10 minutes looks again from where they
  stand, and switches to another shaft or the stairs if that's now
  clearly quicker (keeping their place if not: those who queued behind
  them don't count as being in their way). In a playtester's 242-person
  tower this took the worst wait of a weekday from 97 minutes to 36, and
  red rooms from about 20 to 13. Noise from the floor directly above or
  below counts as next door, and the warnings now say so.
- **Hover an elevator shaft** to see how it's coping: where its car is
  and how full, who's waiting now (and on which floors), and how many
  got on in the last hour and how long they waited (average and
  longest). An average of 10 minutes or more gets a warning, since
  waiting counts double towards stress.
- **Save file** (top bar) copies your tower out as text, or downloads it
  as a `.json` file, to keep or to send (say, to Claude, to look at a
  bug in your actual tower). Paste one in, or open its file, and press
  **Load** to play it instead: it's checked first, and a bad one changes
  nothing. Where the browser won't let the game keep a save (private
  browsing, or storage blocked), Load still works, and the tower lasts
  while the page is open. A saved tower that can't be loaded when the
  game opens (from a newer version, say) is kept aside, and **Old save**
  in this panel copies it out. With the game open in two tabs, a tab
  whose save the other one has replaced stops saving and says so. The
  game pauses while the panel is open, and its keys do nothing behind it. Esc closes the panel (or New game's question). In
  the claude.ai artifact, Download asks before saving the file.
- Both rooms together cost $1,300 a day, about $9,100 a week, so a tower
  needs steady income before it builds them.
- Hotel rooms in an older save load clean.
</details>

<details>
<summary>Milestone 11: the Restaurant</summary>

**Milestone 11: the Restaurant.** The tower's first room that's busy at
night, when residents and hotel guests are home. Evenings bring a fourth
rush to the elevators.

- **The Restaurant** unlocks at 2★, like shops and hotel rooms. It's 16
  tiles wide and costs $30,000. A restaurant owner moves in like a
  shopkeeper and keeps it open every day, about 5pm to 11pm. It serves
  dinner 6–11pm and seats 40. Diners stay 60–90 minutes and spend $40–80
  each. Takings are banked at midnight.
- **Diners from outside** come in from the lobby 6–9pm: steady on
  weeknights, twice as many on Fridays and Saturdays. Like shoppers,
  they spend less after a long trip in, and give up after one that feels
  like an hour.
- **Residents and hotel guests** eat there some evenings, at 7–9pm:
  residents about one night in four (one in two on Fridays and
  Saturdays), guests one in two. They go to the nearest restaurant
  that's open, has a seat, and isn't too far (about four flights of
  stairs with a short walk, or an elevator ride); otherwise they eat at home. Nobody leaves
  the building for dinner, so a tower without a restaurant has quiet
  evenings.
- **It's noisy at dinner.** While it's serving, a restaurant gives off
  noise 2 (like a pottery studio) to the rooms beside it and directly
  above and below. Studios are empty by then, but residents and guests
  are home, and residents mind noise nearly four times as much from 6pm
  as by day. In a test, a condo over a restaurant went pink in its first
  week and moved out at the second weekly review. A Single beside one got
  poor reviews, and by the third week nobody was booking it, while a
  quiet Single was booked 4 nights a week. Beside or
  under studios is the place for it. Hovering a condo or hotel room
  shows its evening noise, with a warning when a restaurant is next door.
- In a test tower with 30 residents, a restaurant by the lobby took
  about $2,600 a weeknight and $4,100 on Fridays and Saturdays, about
  $21,000 a week. Up on the 9th floor it took nearly as much. A
  restaurant that averages under $1,000 a day closes at the weekly
  review ("Closed: too few diners").
- **Hover a restaurant** to see whether it's open, how many are dining,
  today's takings and this week's average a day.
- Residents and guests in an older save get their dinner times when it
  loads.
</details>

<details>
<summary>Milestone 10: food & lunch trips</summary>

Makers now take a lunch break, and the tower can feed them. Lunchtime
brings a third rush to the elevators, after the morning and the evening.

- **Lunch breaks.** On weekdays every maker takes a 30–45 minute break,
  starting some time between 11:30am and 1:30pm. With no café in the
  tower, they go out of the building and come back, as in SimTower:
  two more trips through the lobby each, in the middle of the day.
- **The Café** (available from the start, 1★) is 12 tiles wide and costs
  $16,000. A café owner moves in like a shopkeeper and keeps it open every
  day, about 8am to 4pm. Makers eat at the nearest café that's open and
  has a seat, unless it's much further than going out; each pays $15–25.
  A lunch crowd also comes in from the lobby, 11:30am–2pm (half as many
  at weekends), and spends the same. Takings are banked at midnight.
- **Where it goes matters.** A café by the elevator on the studios' floors
  feeds nearly every maker. One at the far end of a floor only feeds the
  makers on that floor. One high up the tower pulls everyone up a single
  elevator at once: in a test with 48 makers and one elevator, a café on
  the 10th floor stretched lunchtime waits past an hour, and a fifth of
  the makers moved out.
- **It's noisy at lunch.** While it's serving lunch on weekdays, a café
  gives off noise 1 (like a sewing studio) to the rooms around it. Keep
  it away from hotel rooms.
- In a test tower with 48 makers, a café by the elevator took about
  $1,300 on a weekday and $350 at weekends, about $7,000 a week. A café
  that averages under $300 a day closes at the weekly review, as quiet
  shops do ("Closed: too few diners").
- **Hover a café** to see whether it's open, how many are at lunch,
  today's takings and this week's average a day.
- Makers in an older save get their lunch breaks when it loads.
</details>

<details>
<summary>Milestone 9: hotel rooms</summary>

**Milestone 9: hotel rooms.** Visiting buyers and tourists check in for a
night or a few, and pay for every night they stay. They're in their rooms
during the day, so studio noise now really matters.

Since milestone 9 shipped, hotel rooms come in two sizes, Single and
Twin, and guests mind long trips more. A save with the old 8-tile hotel
rooms has them taken down and refunded in full ($14,000 each) when it
loads.

- **Hotel rooms unlock at 2★**, like shops, and come in two sizes, as in
  SimTower. Each earns for every night guests sleep in it, paid at the
  midnight tally ("Night +$2,000", and "hotel tonight" in the top bar).
  - **Single Room:** 6 tiles, $10,000, $2,000 a night. Takes a buyer on
    their own.
  - **Twin Room:** 10 tiles, $17,000, $2,800 a night. Takes a pair of
    tourists. On a night no tourists book it, it takes a lone buyer if
    every Single is taken, but a buyer only pays the Single rate.
- **Bookings.** Each afternoon an empty room may get a booking, and the
  guests turn up at the lobby between 2pm and 9pm. Buyers come mostly in
  the week and tourists mostly on Fridays and Saturdays, so a tower needs
  both sizes to stay full all week. They stay 1–3 nights (1–2 if they
  arrive on a Friday or Saturday) and check out
  between 8 and 11 in the morning. Guests wheel a suitcase in and out.
  They're visitors, so they don't count towards the population. Nobody
  books a room they can't reach.
- **Guests are in by day.** Apart from the odd outing (tourists go
  sightseeing more than buyers), guests spend the day in their room, and
  studio noise stresses them 7½ times as fast as it does condo
  residents. A woodwork studio next door, or pottery below, makes for a
  stressful weekday; weekends are quiet whatever the layout. Long trips
  up from the lobby stress them too, more than residents: anything over
  15 minutes counts (stairs and queueing double, as ever), so two flights
  of stairs are fine but five are not.
- **Too much and they leave.** A guest who goes red checks out early
  ("Checked out early: too noisy"), and that night earns nothing.
- **Reviews set occupancy.** Every stay ends with a review: good if the
  guests hardly noticed a thing, poor if they went red. A room's
  reviews set how often it's booked, down to a quarter as often. In a
  test run over twelve weeks, a quiet Single was booked 4–5 nights a week
  (about $1,400–1,700 a tile), one beside a sewing studio about 3½, one
  five flights up by stairs alone 3⅓, and one beside a woodwork studio or
  over a pottery studio about 2 ($600–800 a tile). A quiet Twin was booked
  about 5½ nights ($1,250–1,400 a tile).
- **Hover a hotel room** to see who's staying and which night of how many,
  their stress, the room's reviews, how many of the last 7 nights it was
  booked, and the noise it gets now and in working hours. It warns when a
  room gets pottery-or-louder noise in working hours.
- Hotel rooms aren't part of the weekly stress review: guests are judged
  stay by stay instead.
</details>

<details>
<summary>Milestone 8: shops</summary>

Makers sell their work, and shoppers come to buy it: the first people in
the tower who are visiting rather than living or working there.

- **Shops unlock at 2★.** Until then the Shop button is greyed out, and
  hovering with it says what it takes. A Craft Shop is 10 tiles wide and
  costs $15,000.
- **A shopkeeper** moves in like any tenant and keeps shop every day,
  weekends too, from about 9:30am to 8:30pm. The shop is open (its sign
  says so) only while they're in. They count towards the population.
- **Shoppers** arrive at the lobby while a shop is open, 10am–7:30pm: one
  every 40 minutes or so on a weekday, twice as many at weekends, and more
  again after 5pm. Each walks (or climbs, or rides) to the shop, browses
  for 15–40 minutes, pays, and leaves with a bag. They don't count towards
  the population.
- **Layout sets the takings.** A shopper spends $50–150 after an easy trip
  in. If it felt longer than 30 minutes (stairs and queueing count
  double, as for stress) they spend less, and once it has felt like an
  hour they give up and go home ("Gave up: too far"). A shopper who
  arrives after closing buys nothing either. A shop by the lobby earns
  about $13–14k a week; one three flights up by stairs alone, less.
- **Word gets around.** A shop that keeps letting shoppers down draws
  fewer of them (down to a quarter), so a jammed elevator isn't swamped
  by shoppers who won't buy anything. Shoppers who do buy still ride the
  elevators, so busy shops need good transit.
- **Daily takings.** Each sale goes into the shop's till ("sales today" in
  the top bar and the shop's tooltip), and every till is banked at
  midnight ("Sales +$1,500").
- **Quiet shops close.** At the Sunday-night review, a shop that has
  traded at least 3 full days that week and averaged under $700 a day
  closes ("Closed: too few shoppers") and goes back on the market with a
  fresh name. Its tooltip shows the week's average a day, and warns while
  it's on course to close. Shops sell on their own: what they take
  doesn't depend on the tower's studios.
</details>

<details>
<summary>Milestone 7: save/load & polish</summary>

Close the tab and pick up where you left off. That completed the first
playable version: build a tower, fill it, keep it calm, and reach 2★.

- **Your tower is saved** in your browser: automatically at the start of
  every game day, whenever you close or switch away from the tab, and when
  you press **Save**. It's one save slot, kept on this browser only (a
  different browser or device starts fresh).
- **Coming back** restores everything: the clock, money, stars, every room,
  stair and elevator, every person (even mid-climb or mid-ride), what
  each studio owes in rent, and where you'd scrolled to. The game starts
  paused with a welcome-back note; press Play or space to carry on.
- **New game** (top bar) throws the save away and starts an empty lot,
  after asking. Going bankrupt also deletes the save.
- Saves carry a version number. A save from an incompatible version of the
  game, or a damaged one, is ignored and you get a new game instead. If
  your browser blocks storage the game still works; Save just says it
  can't.
- Polish: error messages fade after a few seconds instead of sticking.
</details>

<details>
<summary>Milestone 6: stress & ratings</summary>

Everyone has a stress level, drawn black (calm), pink or red. Long trips
(stairs and queueing count double, over 30 minutes) and noise next door
(Woodwork 3, Pottery 2, Sewing 1, only while makers are at work;
residents only) raise it; resting
lowers it. At the Sunday-night review, a room averaging red moves out (a
condo's owners get their $30,000 back). Hover a room to see its stress and
noise. The tower reaches **2★ at 100 people**, and stars are never lost.
</details>

<details>
<summary>Milestone 5: economy & move-in</summary>

New rooms started empty and filled after a delay, with tenants walking in
from the lobby (never into a room nobody could reach). Condos sold for
$30,000 on move-in; studios paid rent weekly on Sunday night (pro-rated for
a mid-week move-in); elevators cost $1,000/day upkeep. A full game week
below $0 meant bankruptcy.
</details>

<details>
<summary>Milestone 4: people & transit</summary>

Makers commuted to their studios on weekdays (8:00–9:30 in, 16:30–18:00
out) and residents left their condos in the morning and came back in the
evening, with about half going out around midday on weekends. Everyone
entered and left through a lobby, walked along built floor, and took the
stairs or a self-running elevator. Unreachable rooms got a red **!**.
</details>

<details>
<summary>Milestone 3: the game clock</summary>

The sky cycled through a full day as the clock ticked forward, with
pause/play and 1x / 3x speed controls (spacebar toggles pause; 1 / 3 set
speed).
</details>

<details>
<summary>Milestone 2: placement</summary>

Pick a tool from the bottom toolbar:

- **Floor** — drag across tiles on one level to build floor there ($200/tile,
  only charged for tiles not already built).
- **Lobby / Sewing / Pottery / Woodwork / Jewellery / Condo** — click a built
  tile to place that room. A green outline means it's a legal spot; red means
  it isn't (missing floor, overlapping another room, or — for the lobby —
  not the ground floor; for a studio or condo, on it). The reason for a red outline shows in the top bar.
- **Demolish** — click a room or floor tile to remove it, for half its cost
  back (from milestone 5, nothing for a condo that's been sold: it belongs
  to its owners).

Left-click (or drag) builds. Right-click drag, or arrow keys / WASD, still
scrolls the camera. Nothing walks around the building yet — that starts at
milestone 4 (people & transit). Money only ever goes down for now; income
arrives at milestone 5 (economy).
</details>

<details>
<summary>Milestone 1: grid & camera</summary>

The screen showed a scrollable floor/tile grid, with floor numbers down the
left edge and ground/basement shaded differently.
</details>

<details>
<summary>Milestone 0: repo + "hello tower" page</summary>

The page loaded and drew a placeholder scene (sky, ground, one block for
the building), to prove the setup worked end to end before any real code.
</details>

## Roadmap

What comes next is in [docs/roadmap.md](docs/roadmap.md):

- **Milestone 16: incidents, Security and the clinic** (under way): kitchen
  fires, the Clinic, burst pipes, workshop accidents and stuck elevators are built
  (see Status). Next comes a playtest, to tune them. The plan is in
  [docs/milestone-16-plan.md](docs/milestone-16-plan.md).
- **Milestone 17: tools and polish** (intended): finance and stress
  graphs, a tower overview panel, and saved tower names.
- **After that** (intended): a balance pass and a tutorial, themes, art and
  sound, a wizards and dragons theme, and Windows desktop apps.

## Stack

Plain HTML, CSS and JavaScript, drawn on an HTML5 `<canvas>`. No framework,
no build tools, no dependencies. This keeps every line of the game readable
and easy to explain, and it means the game can be played by opening a file
or visiting a GitHub Pages link.

## Files

- `index.html` — the page shell, canvas, and the HTML toolbar/topbar overlay.
- `grid.js` — the tower's coordinate system (tiles and floors) and the
  conversions between grid units and pixels.
- `camera.js` — what part of the grid is on screen, and the right-click-drag
  / keyboard controls that scroll it.
- `rooms.js` — the room and transit catalogue: widths, costs, colors, tenant
  counts, rent, sale prices and upkeep (starting numbers, for tuning),
  amenities, the Rooftop Garden, the Arcade, the Movie Theatre, decorations, the staff lift, the express elevator, car parks by the bay, sky lobbies, and rent
  levels; and how many floors tall a room is.
- `world.js` — the building's actual state (floors, rooms, stairs,
  elevators, money) and the placement rules. Announces every change so
  people and elevators can react. Knows nothing about pixels or the mouse.
- `routing.js` — plans a route through the building (walk / stairs /
  elevator legs) and works out which rooms can be reached from a lobby.
  Only housekeepers', guards' and medics' routes use staff lifts, and express
  elevators are only used between the floors they stop at, and judged by
  their own speed. A guard going to an incident, or a nurse to a patient, is
  given the quickest way by the clock. A stuck elevator costs the time it's
  likely to be stuck for, so most people go another way.
- `elevators.js` — self-running elevator cars ("collective control"),
  staff lifts' included, and who rode a staff lift today.
- `people.js` — every tenant, shopper and hotel guest: moving in, their
  daily schedule (makers' lunch breaks, residents' and guests' snacks and dinners,
  the staff's shifts, a guard's trip to an incident, and trips to and
  from the Clinic included),
  and how they work through a
  route.
- `economy.js` — who moves in (and out) when, condo sales and refunds,
  weekly rent, nightly shop takings, hotel nights, upkeep and wages, and
  bankruptcy; rent levels, and rooms that are hard to let.
- `shops.js` — shops, cafés, restaurants and Snack Bars: when they're open, sending
  shoppers (and the lunch crowd, and diners, and drivers) in unless it's too far,
  what each spends (less after a long trip), the day's takings, and closing quiet
  ones.
- `cafes.js` — makers' lunch: which café (if any) each maker eats at, what
  they pay, and when a café is serving lunch (and noisy).
- `restaurants.js` — residents' and guests' dinners: who eats out tonight,
  at which restaurant, what they pay, and when a restaurant is serving
  dinner (and noisy).
- `snackbars.js` — the Snack Bar's customers beyond its own crowd:
  shoppers stopping on their way out of a shop, makers with no café seat,
  and residents and guests at lunchtime; what they pay, and when it's
  serving (and noisy).
- `arcade.js` — the Arcade: which floors it can go on, which makers, residents and
  guests go and when, its machines, what a visit does, closing time, its
  takings, and its tooltip.
- `movietheatre.js` — the Movie Theatre: its showings and films, who goes and when, its seats,
  what a film does, latecomers, tickets, and what its tooltip, aiming and demolishing say.
- `films.js` — what each film looks like: its poster, and what's on the screen.
- `quilt.js` — Scrap Basket's rules: its shapes and fabrics, moving and sewing a
  patch, scraps, the score, its own dice and clock, and what's saved. Knows
  nothing of the screen.
- `quiltview.js` — draws Scrap Basket, turns keys, buttons and taps into
  moves, and paints the best quilt for the Arcade's wall.
- `dungeon.js` — Below B10's rules: its floors, doors, makers and monsters, fights, chests,
  how a go ends, its own dice, and what's saved. Knows nothing of the screen.
- `dungeonview.js` — draws Below B10 (the makers, the monsters and the rooms), says what each
  choice will do, and turns keys, buttons and taps into choices.
- `arcadewindow.js` — the Arcade's window, which a game goes in: the list of games, opening and closing it,
  which keys go where, pausing the tower, and the tower's messages.
- `hotels.js` — hotel rooms: bookings, checking guests in and out (early,
  if they're too stressed), reviews and occupancy, and nightly takings, at
  the rent level each stay was booked at.
- `housekeeping.js` — cleaning hotel rooms after their guests leave, and any
  room after a burst pipe: which housekeeper takes which room, the 45 minutes
  it takes, and the cleaners from outside when nobody can.
- `security.js` — night-time break-ins, the Security offices whose
  guards stop them within 5 floors, the guards' shifts, and how long they'd
  usually take to get to a room.
- `amenities.js` — the Residents' Lounge and the Makers' Common Room: which
  condos and studios they reach, how much faster people there rest, and their
  tooltips; and the Rooftop Garden: its open sky, its 8pm lift and its
  tooltip.
- `incidents.js` — what every kind of incident shares: the notice and the
  two weeks before they start, how often they come, which guard goes, rooms
  closed afterwards, and hurt people.
- `fires.js` — kitchen fires: where they start, what happens in time and too
  late, spreading next door, and the messages.
- `pipes.js` — burst pipes: where they burst, which rooms below get wet and
  which of those close, and the messages.
- `accidents.js` — workshop accidents: which studio has one, each craft's own
  story, what happens in time and too late, and the messages.
- `stuck.js` — stuck elevators: which shaft's car stops and when, the guard winding
  it free, what it does to the people inside and those waiting for it, and the
  messages.
- `clinic.js` — the Clinic: who comes to be seen, which trips are short
  enough, the nurse's house calls, what being seen does, and its tooltip.
- `market.js` — the Makers' Market: which stretches of lobby can hold one, the
  booking, its weekend, its crowd and takings, and what its panel says.
- `decorations.js` — decorations' small jobs: who sits on a bench, who has a
  planter's tile, a mural's extra visitors, who a fountain calms, which floors
  earn a ribbon, and their tooltips.
- `parking.js` — car parks: which one a driver uses, their spaces (5 a
  bay), which condos have a space in those kept for residents and what
  that does to their stress, the week's grace, and the car park's tooltip.
- `ratings.js` — the star rating, its population targets and the rooms
  or height each star needs (2★ unlocks shops, hotel rooms, restaurants and service
  rooms; 3★ unlocks basements, Parking, the Snack Bar, the Clinic and the Makers'
  Common Room; 4★ asks for a tower 15 floors high, and unlocks sky lobbies,
  express elevators, the Residents' Lounge, the Rooftop Garden, the Makers' Market, the Arcade and the
  Movie Theatre).
- `stress.js` — each person's stress: trips (and what an express ride
  takes off one), noise, break-ins, injuries, nowhere to park, rest (faster with an amenity in reach), what
  caused it over the last week, and the weekly review that decides who
  moves out (at the line their rent level sets).
- `save.js` — saving the whole game to the browser and loading it back,
  turning pointers between objects into ids and back.
- `input.js` — turns mouse events into grid coordinates and tool actions
  (left-click/drag builds; see camera.js for the right-click pan split;
  with no tool, a click opens a room's rent panel, a car park's or the lobby's,
  or an Arcade's window).
- `clock.js` — game time as one number (minutes elapsed), and the pause/speed
  controls on top of it.
- `ui.js` — the HTML toolbar (and its Decor row), money display, clock
  controls, status hint, tooltips, the rent panel, and the same panel for
  who a car park is for and for holding a market in the lobby.
- `render.js` — draws everything each frame: the sky (colored by time of
  day), the grid, built floors, rooms, fires, burst pipes, workshop accidents, stuck elevators, the Clinic, the Lounge and Common Room, the Rooftop Garden, the Arcade, the Movie Theatre, the Makers' Market, the floors a room reaches, and a live green/red placement preview.
- `main.js` — the game loop: once per animation frame, poll held keys for
  panning, advance the simulation in small fixed steps (clock, elevators,
  people, shops, the Arcade, the Movie Theatre, the market, hotels, stress, economy, ratings, parking, incidents, the Clinic), and redraw.
