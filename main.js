// The one continuous heartbeat: each animation frame, poll held keys for
// camera panning, move the simulation forward, and redraw. Before milestone
// 3, the game only redrew in reaction to something the player did (a click,
// a drag, a resize) — fine when nothing changes on its own, but the clock
// needs to keep ticking, and people need to keep moving, whether or not the
// player touches anything.

// If the tab was in the background, the next frame can arrive seconds late.
// Rather than simulating all of that in one lurch, cap how much real time a
// single frame is allowed to cover.
const MAX_FRAME_MS = 250;

// The simulation always moves in steps of at most this many game minutes,
// however fast the game is running. At 3x speed a frame covers more game
// time, so it just takes more steps — each one small enough that nobody
// walks through a wall or overshoots a floor.
const SIM_STEP_MINUTES = 0.25;

function advanceSimulation(minutes) {
  if (Economy.bankrupt) return; // the game is over; time stops
  let remaining = minutes;
  while (remaining > 1e-9) {
    const step = Math.min(remaining, SIM_STEP_MINUTES);
    Clock.advance(step);
    Elevators.update(step);
    Decorations.seat(); // before People counts who waited sitting down
    People.update(step);
    Shops.update();
    Arcades.update(); // after Shops has sent visitors: turns back anyone not there by closing
    MovieTheatres.update(); // the same for anyone too late for the film
    Decorations.update(); // the murals' visitors
    Market.update(); // after People, so the last to finish have paid by closing
    Hotels.update();
    Security.update();
    Stress.update(step);
    RooftopGarden.update(); // the 8pm lift, before midnight takes its upkeep
    Economy.update();
    Ratings.update();
    Parking.update(step);
    Incidents.update(step);
    Clinic.update(step);
    if (Economy.bankrupt) {
      UI.showGameOver();
      return;
    }
    remaining -= step;
  }
}

let lastFrameTime = performance.now();
let frameFailed = false;
let simulating = false; // is the tower being moved on right now, rather than drawn?

// The next frame is asked for first, so a problem in this one (a bug, or a
// save that slipped past save.js's checks) can't stop every frame after
// it. The first one pauses the game and says so. If it was the tower itself
// that couldn't be moved on, every later one does too: otherwise the clock
// would run while everyone stood still, and anybody on their way somewhere
// would seem to have been travelling for hours.
function frame(now) {
  requestAnimationFrame(frame);
  const deltaMs = Math.min(now - lastFrameTime, MAX_FRAME_MS);
  lastFrameTime = now;

  try {
    Camera.pollKeys();
    updatePointer(canvas); // the camera may have moved under a still mouse
    simulating = true;
    advanceSimulation(Clock.gameMinutesFor(deltaMs));
    simulating = false;
    SaveGame.autosave();
    draw();
  } catch (e) {
    const stopAgain = simulating;
    simulating = false;
    if (frameFailed && !stopAgain) return;
    frameFailed = true;
    console.error("Something went wrong in the game:", e);
    UI.setSpeed(0);
    UI.announce("Something went wrong, so the game has paused. If it keeps happening, Save file → Copy keeps a copy of your tower (to send to Claude, say), and New game starts over.");
  }
}

// Pick up where the last session left off. A restored game starts paused,
// so nothing happens before you're ready.
if (SaveGame.load()) {
  UI.setSpeed(0);
  const note = SaveGame.refundNote ? ` ${SaveGame.refundNote}` : "";
  UI.announce(`Welcome back! Your tower is as you left it.${note} Press Play (or space) to carry on.`);
} else {
  SaveGame.lastSavedDay = Clock.day;
  if (SaveGame.keepUnloadable()) {
    UI.announce("Your saved tower couldn't be loaded (it may be from a newer version of the game, or damaged), so this is a new game. The old save is kept: Save file → Old save copies it out.");
  }
}

// There's one save slot for every tab. When another tab saves (or starts a
// new game), this tab's tower is out of date, so it stops saving over the
// newer one and says so.
window.addEventListener("storage", (e) => {
  if (e.key !== SAVE_KEY || SaveGame.otherTab || !SaveGame.changedElsewhere()) return;
  SaveGame.otherTab = true;
  UI.announce("Your tower was saved from another tab, so this tab won't save over it. Reload to carry on from that save.");
});

// Closing or switching away from the tab saves too, so you never lose more
// than you'd expect. (Not after "New game" or bankruptcy: SaveGame.save
// checks for both.)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") SaveGame.save();
});
window.addEventListener("pagehide", () => SaveGame.save());

requestAnimationFrame(frame);
