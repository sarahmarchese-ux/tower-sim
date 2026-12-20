---
name: milestone-slice
description: Build one slice of a Tower Sim milestone from its plan in docs/ - read the plan, build only that slice, add sim and smoke tests, run npm test, check old saves, review, update the plan doc and README, commit, then wrap up. Use when asked to build, start or continue a milestone slice ("build slice 2", "let's start Milestone 15").
---

# Build a milestone slice

One slice at a time, from the plan, tested and checked with the owner
before the next. Follow `CLAUDE.md` throughout.

## 1. Get oriented

1. Read `docs/roadmap.md` and the milestone's plan (`docs/milestone-NN-plan.md`).
   Find the slice asked for. If none was named, take the first slice the
   plan doesn't mark as done.
2. If the milestone has no plan yet, stop: it needs scoping first
   (decisions, edge cases, build slices), with the owner's answers.
3. Check the slice's open questions. Any the plan leaves undecided that
   this slice needs: ask the owner before writing code, one question at a
   time, with a recommendation.
4. Tell the owner which model and effort suit the slice: Sonnet for most
   slices, Opus for route planning (`routing.js`), elevator logic or a
   playtest analysis, Haiku for README and doc-only work.
5. Work on the session's branch. Read the files the slice touches,
   including their opening comments, before changing them.

## 2. Build only this slice

- Stay inside the slice. Something the plan puts in a later slice waits,
  even if it's small. Something worth doing that isn't in the plan gets
  mentioned to the owner, not built.
- Keep `CLAUDE.md`'s ground rules: no dependencies, grid units, named
  constants, comments that explain why.
- Player-facing text (tooltips, banners, refusals) says what happened and
  how to fix it, in the README's voice.

## 3. Test it

1. Add tests in `tests/sim.mjs` for the slice's rules, including its edge
   cases from the plan. New buttons, tools or panels get a step in
   `tests/smoke.mjs`.
2. Run `npm test`. Fix failures in the code, not by weakening a test. If
   an existing test's expectation really should change, say why to the
   owner.
3. Saves: the day-61 and day-85 saves, and the older-save tests, must
   still pass. If the slice adds anything to a save, add a test that saves
   and reloads it.
4. If the slice changes what players see, run the game in headless
   Chromium and take a screenshot to check it (the `run` skill can help).

## 4. Review

Run `/code-review` on the slice's diff (medium effort; high for route
planning or elevators). Fix what's real, then run `npm test` again.

## 5. Record it

1. In the plan doc, mark the slice done, note any number or rule that
   changed from the plan and why, and add anything learned that later
   slices need.
2. Update the README only as far as the slice goes: **Tests** and
   **Files** if they changed. The milestone's **Status** entry is written
   in the last slice (usually the playtest), once the numbers are tuned.
3. Commit with a title that says what changed for the player, and push
   the branch. Open a pull request only if the owner asks.

## 6. Check in and wrap up

1. Tell the owner what the slice does, what was tested (with any numbers
   from test towers), anything that differs from the plan, and what the
   next slice is. Wait for their go-ahead before starting it.
2. Do the owner's weekly planning hub wrap-up: propose the hub changes for
   this project (the finished slice to Done, the next slice and any
   decisions as new rows) and wait for their yes before writing.
