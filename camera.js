// The camera decides which part of the (in principle infinite) grid is
// visible on screen right now, and lets the player scroll around.
//
// camera.x / camera.y are pixel offsets, in the same coordinate system as
// Grid.tileToX / Grid.floorToY. Moving the camera just changes these two
// numbers — nothing about the grid or the building itself ever moves.
//
// The one wrinkle: Grid.floorToY(0) = 0, i.e. "world y = 0" is ground level.
// But we want the ground to appear near the BOTTOM of the screen, not at the
// very top. So camera.y starts as a negative number: it's the world y that
// should land at screen y = 0, and making it negative pushes world y = 0
// (the ground) down to a positive screen position.

const Camera = {
  x: 0,
  y: 0,

  // Call once, when we know the canvas size and where the top bar and the
  // toolbar sit over it, to center the view sensibly: tile 0 in the middle,
  // and the ground three-quarters of the way down the part of the screen
  // between the two bars. (Three-quarters of the whole screen would put the
  // ground under the toolbar in a short window, or on a phone, where the
  // toolbar wraps to many rows.)
  reset(width, top, bottom) {
    this.x = -width / 2;
    this.y = -(top + (bottom - top) * 0.75);
  },

  // World-space (grid pixel) -> screen pixel.
  worldToScreenX(worldX) {
    return worldX - this.x;
  },
  worldToScreenY(worldY) {
    return worldY - this.y;
  },

  pan(dx, dy) {
    this.x += dx;
    this.y += dy;
  },
};

// --- Input handling -------------------------------------------------------
// Ways to scroll: right-click drag, the mouse wheel (or a trackpad's
// two-finger scroll), or hold an arrow key / WASD. The left button is
// reserved for building (see input.js) — splitting them this way means a
// drag never has to guess whether you meant to pan or build. Touch screens
// scroll by dragging a finger; input.js handles touch, since it has to tell
// a scroll from a tap or a build drag.
// Camera itself knows nothing about input devices, which keeps it easy to
// test or swap out later.
//
// Held keys are just recorded here; Camera.pollKeys() is called once per
// frame by the main loop (main.js), alongside the clock tick and the redraw
// — one heartbeat driving everything that changes over time, rather than
// this module running its own separate animation loop.

const heldKeys = new Set();
const PAN_SPEED = 8; // pixels per animation frame

Camera.pollKeys = function pollKeys() {
  let dx = 0;
  let dy = 0;
  if (heldKeys.has("arrowleft") || heldKeys.has("a")) dx -= PAN_SPEED;
  if (heldKeys.has("arrowright") || heldKeys.has("d")) dx += PAN_SPEED;
  if (heldKeys.has("arrowup") || heldKeys.has("w")) dy -= PAN_SPEED;
  if (heldKeys.has("arrowdown") || heldKeys.has("s")) dy += PAN_SPEED;
  if (dx !== 0 || dy !== 0) this.pan(dx, dy);
};

// Keys typed into a text box (the Save file panel's) aren't game keys.
function isTyping(e) {
  return e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA";
}

// Is a dialog (New game, Save file, game over, the Arcade's window) up? While
// one is, the game's keys are off: nothing should scroll, pause or speed up
// behind it.
function dialogOpen() {
  return document.querySelector("#newgame.shown, #savefile.shown, #gameover.shown, #arcadewindow.shown") !== null;
}

function attachCameraControls(canvas) {
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener("mousedown", (e) => {
    if (e.button !== 2) return; // right button only; left button builds
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button !== 2) return;
    dragging = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    // Dragging right should reveal what's to the left, so the camera moves
    // opposite to the mouse movement.
    Camera.pan(-(e.clientX - lastX), -(e.clientY - lastY));
    lastX = e.clientX;
    lastY = e.clientY;
  });

  // The wheel scrolls the way a page would: down shows lower floors. Some
  // mice report whole lines or pages rather than pixels.
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault(); // or the browser zooms or bounces the page instead
    const scale = e.deltaMode === 1 ? FLOOR_HEIGHT : e.deltaMode === 2 ? canvas.height : 1;
    Camera.pan(e.deltaX * scale, e.deltaY * scale);
  }, { passive: false });

  // Keys are stored lower-case: with Shift or Caps Lock, "w" can go down
  // and come back up as "W", which would leave it held forever. Keys let go
  // while another window had focus never report a keyup, so losing focus
  // lets go of everything.
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // a browser shortcut, not a scroll
    if (isTyping(e) || dialogOpen()) return;
    heldKeys.add(e.key.toLowerCase());
  });
  window.addEventListener("keyup", (e) => heldKeys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => heldKeys.clear());
}
