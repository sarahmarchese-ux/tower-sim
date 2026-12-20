# Tower Sim: notes for Claude

A tower-building game in the browser, with a maker's twist: artisans rent
studios, sell in shops, live in condos, and buyers stay in the hotel. It's
built milestone by milestone, for fun, with the owner playtesting real
towers. The README describes what's shipped; `docs/` holds what's next.

## Ground rules

- **Plain HTML, CSS and JavaScript, no build step, no dependencies.** The
  game runs by opening `index.html`. npm is only for the tests
  (`package.json`); never add a runtime dependency, bundler or framework.
- **Original game.** It's in the tower-sim genre, but every name, number,
  look and rule is our own. Don't copy another game's art, names, numbers
  or layouts.
- **Game logic in grid units.** Tiles and floors, never pixels, outside
  `render.js`, `camera.js` and `input.js` (see `grid.js`). `world.js`
  knows nothing about the mouse or the screen.
- **Comments explain the why.** Each file opens with a comment on what it
  does and how; keep it true when the code changes. Numbers are named
  constants, and anything still to be tuned says so.

## Saves must keep loading

Players keep their towers. Every older save, and the real towers in
`tests/saves/` (`day-61.json`, `day-85.json`), must load, save back the
same, and play on. A new feature in an old save starts off in a sensible
state (as old lobbies stayed 20 tiles wide, and old car parks kept their
20 spaces). Bump `SAVE_VERSION` in `save.js` only when there's no other
way, and then load the older version too.

## Tests

- `npm run sim`: `tests/sim.mjs`, the game's rules without a browser
  (seeded dice; about 40 seconds). New rules get a test here.
- `npm run smoke`: `tests/smoke.mjs`, the game played in headless Chromium
  with real clicks. New buttons, tools and panels get a step here. It
  fails on any page error, `console.error` or frozen game loop.
- `npm test` runs both, as GitHub Actions does on every pull request.
  Run it before every commit that changes game code.
- Use the Chromium that's already installed; don't run
  `playwright install` in a cloud session.

## Writing (README, plans, messages in the game)

- Plain, friendly English, in full sentences. Say what the player sees
  and does, with real numbers: costs, sizes, times.
- Back balance claims with a test tower: "In a test tower with …, X went
  from A to B." Give ranges over several runs, not one lucky run.
- The README's **Status** section describes the latest milestone; older
  ones fold into a `<details>` block below it. Update **Tests** and
  **Files** when they change.
- Messages in the game say what happened and why, and a locked or refused
  action says how to fix it ("Basements unlock at 3★: grow the tower to
  300 people, with Housekeeping and a Security office").

## How work is done

- Milestones are planned in `docs/` before they're built (see
  `docs/roadmap.md`), then built a slice at a time on a branch and merged
  into `main` by pull request. Each slice is built, tested and checked
  with the owner before the next starts.
- To build a slice, use the project skill `milestone-slice`
  (`.claude/skills/milestone-slice/`).
- Commit messages: a short title saying what changed for the player
  ("Lobby: any width, drawn and demolished tile by tile"), then a body
  in plain sentences.
