// Draws everything: the grid itself (floor lines, tile columns, the ground,
// a ruler of floor numbers — milestone 1), what's been built on it and a
// live preview of what the selected tool would do next (milestone 2), and
// the stairs, elevators and people moving through it (milestone 4), and
// which rooms are still empty plus the money floating up from rent, sales
// and upkeep (milestone 5), how stressed everyone is (milestone 6), and
// which shops are open and who's carrying a shopping bag (milestone 8), and
// which hotel rooms have guests and who's carrying a suitcase (milestone 9),
// and which hotel rooms need cleaning, whether the guards are on duty and
// which floors they cover (milestone 12), and the cars parked in each car
// park (milestone 13), and decorations, staff lifts and the rent level of
// each room not at Normal (milestone 14b), and which car parks are kept for
// residents, and kitchen fires, rooms closed after one, and the guard on
// the way, and the Clinic, its nurse and how far house calls go, and burst
// pipes, the rooms they drip on and the puddles they leave, and workshop
// accidents, each craft's in its own way, and stuck elevators (milestone 16),
// and the Residents' Lounge, the Makers' Common Room, the Rooftop Garden and
// the floors they reach, the Arcade and its cabinets, the Movie Theatre across its two floors with its audience, and the stalls of a Makers' Market in the lobby.
// This file only draws; World (world.js), Elevators and People decide what's
// true, and input.js decides what the player is doing.

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// How many floors/tiles to draw above and below/around whatever's on
// screen. A little slack means fast scrolling never shows a blank edge.
const DRAW_MARGIN_FLOORS = 2;
const DRAW_MARGIN_TILES = 2;

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  draw();
}

function draw() {
  const w = canvas.width;
  const h = canvas.height;

  drawSky(w, h);
  drawFloorLines(w, h);
  drawTileLines(w, h);
  drawGroundHighlight(w, h);
  drawBuiltFloors(w, h);
  drawRooms(w, h);
  drawMarket(w, h); // behind the shafts and the people
  drawTransit(w, h);
  drawPeople(w, h);
  drawStuckElevator(w, h);
  drawFires(w, h);
  drawBurstPipe(w, h);
  drawAccident(w, h);
  drawFloorCoverage(w, h);
  drawClinicCoverage(w, h);
  drawMoneyPopups(w, h);
  drawHoverPreview(w, h);
  drawFloorLabels(h);
  UI.updateMoney();
  UI.updateClock();
  UI.updateRibbons();
  UI.updatePopulation();
  UI.updateInspect();
  UI.updateRoomPanel();
}

// Sky color keyframes through the day, keyed by hour. Drawn colors between
// two keyframes are interpolated, so the sky shifts continuously rather
// than snapping. The first and last keyframe (0 and 24) share the same
// colors, so the cycle wraps around midnight without a visible seam.
const SKY_KEYFRAMES = [
  { hour: 0, top: "#0b1026", bottom: "#1b2550" }, // midnight
  { hour: 5, top: "#2b3a67", bottom: "#e8935f" }, // dawn
  { hour: 7, top: "#4a90d9", bottom: "#bfe3f7" }, // morning
  { hour: 12, top: "#4a90d9", bottom: "#bfe3f7" }, // midday
  { hour: 17, top: "#4a80c9", bottom: "#e8935f" }, // dusk begins
  { hour: 19, top: "#2b3a67", bottom: "#5b4b8a" }, // dusk ends
  { hour: 21, top: "#0b1026", bottom: "#1b2550" }, // night
  { hour: 24, top: "#0b1026", bottom: "#1b2550" }, // wraps to midnight
];

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(hexA, hexB, t) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
}

function skyColorsAt(hour) {
  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    const a = SKY_KEYFRAMES[i];
    const b = SKY_KEYFRAMES[i + 1];
    if (hour >= a.hour && hour <= b.hour) {
      const t = (hour - a.hour) / (b.hour - a.hour);
      return { top: lerpColor(a.top, b.top, t), bottom: lerpColor(a.bottom, b.bottom, t) };
    }
  }
  return SKY_KEYFRAMES[0];
}

function drawSky(w, h) {
  const { top, bottom } = skyColorsAt(Clock.hour);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, top);
  sky.addColorStop(1, bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
}

// Horizontal lines, one per floor boundary, across the whole visible height.
function drawFloorLines(w, h) {
  const topFloor = Grid.yToFloor(Camera.y) + DRAW_MARGIN_FLOORS;
  const bottomFloor = Grid.yToFloor(Camera.y + h) - DRAW_MARGIN_FLOORS;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  for (let floor = bottomFloor; floor <= topFloor; floor++) {
    const y = Camera.worldToScreenY(Grid.floorToY(floor));
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

// Vertical lines, one per tile boundary. Drawn faint so they read as a grid,
// not as walls — actual room walls come later.
function drawTileLines(w, h) {
  const leftTile = Grid.xToTile(Camera.x) - DRAW_MARGIN_TILES;
  const rightTile = Grid.xToTile(Camera.x + w) + DRAW_MARGIN_TILES;

  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  for (let tile = leftTile; tile <= rightTile; tile++) {
    const x = Camera.worldToScreenX(Grid.tileToX(tile));
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
}

// Ground level (the boundary between floor 0 and basement floor -1) gets a
// solid line and a tinted fill below it, so "underground" reads at a glance.
function drawGroundHighlight(w, h) {
  const groundY = Camera.worldToScreenY(Grid.floorToY(0));
  ctx.fillStyle = "rgba(107, 91, 74, 0.5)";
  ctx.fillRect(0, groundY, w, h - groundY);
  ctx.strokeStyle = "#6b5b4a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  ctx.lineTo(w, groundY);
  ctx.stroke();
}

// Where the floor numbers are written, and the ribbon that goes beside
// some of them.
const FLOOR_LABEL_X = 6;
const FLOOR_LABEL_FONT = "12px sans-serif";
const RIBBON_GAP = 3; // between the number and its ribbon
const RIBBON_WIDTH = 12;

// A ruler of floor numbers down the left edge, like the original game's
// floor indicator. Makes it obvious which floor you're looking at while
// scrolling.
function drawFloorLabels(h) {
  const topFloor = Grid.yToFloor(Camera.y) + DRAW_MARGIN_FLOORS;
  const bottomFloor = Grid.yToFloor(Camera.y + h) - DRAW_MARGIN_FLOORS;

  ctx.font = FLOOR_LABEL_FONT;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  for (let floor = bottomFloor; floor <= topFloor; floor++) {
    const yTop = Camera.worldToScreenY(Grid.floorToY(floor));
    const yBottom = Camera.worldToScreenY(Grid.floorToY(floor + 1));
    const label = floorLabel(floor);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, FLOOR_LABEL_X, (yTop + yBottom) / 2);
    const ribbon = Decorations.ribbonOf(floor);
    if (ribbon) {
      drawRibbon(ribbon, FLOOR_LABEL_X + ctx.measureText(label).width + RIBBON_GAP, (yTop + yBottom) / 2);
    }
  }
}

// A floor's ribbon, its left edge at `x`. The gold one is a round prize
// rosette with a frilled edge; the ordinary one a rose-pink bow, so they're
// told apart by shape as well as colour. Outlined dark, to show against day
// sky, night sky and built floor alike.
function drawRibbon(kind, x, y) {
  const middle = x + RIBBON_WIDTH / 2;
  ctx.save();
  ctx.fillStyle = kind === "gold" ? "#ffd54a" : "#e8618c";
  ctx.strokeStyle = kind === "gold" ? "#5c4300" : "#5a1f36";
  ctx.lineWidth = 1;
  ctx.lineJoin = "round";
  const shape = (points) => {
    ctx.beginPath();
    points.forEach(([dx, dy], i) => ctx[i ? "lineTo" : "moveTo"](middle + dx, y + dy));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  const dot = (dy, radius) => {
    ctx.beginPath();
    ctx.arc(middle, y + dy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  };
  if (kind === "gold") {
    for (const side of [-1, 1]) shape([[0, 0], [side, 9], [side * 3, 7], [side * 5, 8], [side * 4, 0]]); // tail
    // The frill: points all round, in and out.
    shape(Array.from({ length: 20 }, (_, i) => {
      const r = i % 2 ? 4.8 : 6;
      return [r * Math.sin((i * Math.PI) / 10), -2 - r * Math.cos((i * Math.PI) / 10)];
    }));
    ctx.fillStyle = "#fff3b8";
    dot(-2, 2.4);
  } else {
    for (const side of [-1, 1]) {
      shape([[0, 0], [side * 2, 7], [side * 3.5, 5], [side * 5, 6]]); // tail
      shape([[0, -1], [side * 6, -5], [side * 6, 2]]); // loop
    }
    ctx.fillStyle = "#ffffff";
    dot(-1, 2.2);
  }
  ctx.restore();
}

// The floor with a ribbon whose number or ribbon is at this point on screen
// (in canvas pixels), or null. The number counts too: the ribbon alone is a
// small thing to tap.
function ribbonLabelAt(x, y) {
  const floor = Grid.yToFloor(y + Camera.y);
  if (!Decorations.ribbonOf(floor)) return null;
  ctx.font = FLOOR_LABEL_FONT;
  const right = FLOOR_LABEL_X + ctx.measureText(floorLabel(floor)).width + RIBBON_GAP + RIBBON_WIDTH;
  return x >= 0 && x <= right + 2 ? floor : null;
}

// Built floor tiles get a light fill, so an empty-but-built tile reads
// differently from bare sky/grid before anything is placed on it.
function drawBuiltFloors(w, h) {
  ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
  for (const [floor, tiles] of World.floors) {
    const yTop = Camera.worldToScreenY(Grid.floorToY(floor + 1));
    const yBottom = Camera.worldToScreenY(Grid.floorToY(floor));
    if (yBottom < 0 || yTop > h) continue; // whole floor off-screen
    for (const tile of tiles) {
      const x = Camera.worldToScreenX(Grid.tileToX(tile));
      if (x + Grid.TILE_SIZE < 0 || x > w) continue; // tile off-screen
      ctx.fillRect(x, yTop, Grid.TILE_SIZE, yBottom - yTop);
    }
  }
}

function drawRooms(w, h) {
  for (const room of World.rooms) {
    const type = ROOM_TYPES[room.type];
    const box = roomScreenBox(room);
    if (box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) continue;
    if (type.decoration) {
      drawDecoration(room, box);
      continue;
    }

    // A room nobody has moved into yet is drawn faded, with a dashed
    // outline and a sign saying it's on the market.
    const empty = room.status === "vacant" || room.status === "movingIn" || room.status === "checkingIn";
    ctx.globalAlpha = empty ? 0.4 : 1;
    ctx.fillStyle = type.color;
    ctx.fillRect(box.left, box.top, box.width, box.height);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
    ctx.lineWidth = 1;
    if (empty) ctx.setLineDash([4, 3]);
    ctx.strokeRect(box.left, box.top, box.width, box.height);
    ctx.setLineDash([]);

    // Label near the top, leaving the lower half of the room for its people.
    ctx.fillStyle = type.labelColor || "#2b2b2b";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // (A residents' car park says so here: its cars take up the rest.)
    // (A lobby with a market in it has the market's banner here instead.)
    const label = Market.isOpen() && room.type === "lobby" && room.tileStart < Market.running.to && room.tileStart + roomWidth(room) > Market.running.from ? ""
      : room.forResidents ? `${type.name}: residents`
        : room.type === "movieTheatre" ? "" // its name is up in lights instead
        : type.openSky && !RooftopGarden.hasOpenSky(room) ? `${type.name}: no open sky` : type.name;
    ctx.fillText(label, box.left + box.width / 2, box.top + 9, box.width - 6);
    if (Incidents.isClosed(room)) {
      if (!Incidents.isHappeningIn(room)) drawClosedRoom(room, box); // let or not
    } else if (empty) {
      const sign = room.status === "movingIn" ? "Moving in" : room.status === "checkingIn" ? "Checking in"
        : room.needsCleaning ? "Needs cleaning" : room.hardToLet ? "Hard to let" : vacantLabel(type);
      ctx.font = "italic 10px sans-serif";
      ctx.fillText(sign, box.left + box.width / 2, box.top + 21, box.width - 6);
    } else if (isStorefront(room)) {
      // In the corner, clear of the shopkeeper standing in the middle.
      ctx.font = "italic 10px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(Shops.isOpen(room) ? "Open" : "Closed", box.left + 5, box.top + 22, box.width - 10);
      ctx.textAlign = "center";
    } else if (room.type === "security") {
      ctx.font = "italic 10px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(Security.onDuty(room) ? "On duty" : "Off duty", box.left + 5, box.top + 22, box.width - 10);
      ctx.textAlign = "center";
    } else if (room.type === "clinic") {
      drawClinic(room, box);
    } else if (room.type === "lounge") {
      drawLounge(box);
    } else if (room.type === "commonRoom") {
      drawCommonRoom(box);
    } else if (room.type === "roofGarden") {
      drawRoofGarden(box, RooftopGarden.hasOpenSky(room));
    } else if (room.type === "arcade") {
      drawArcade(room, box);
    } else if (room.type === "movieTheatre") {
      drawMovieTheatre(room, box);
    } else if (room.type === "parking") {
      drawParkedCars(room, box);
    }
    if (room.cleanersAt !== undefined) drawPuddles(box);

    // A pink or red dot on rooms whose people are getting stressed, so
    // trouble spots stand out before the weekly review.
    const average = room.status === "occupied" ? Stress.roomAverage(room) : null;
    const band = average === null ? "calm" : Stress.band(average);
    if (band !== "calm") {
      ctx.fillStyle = STRESS_COLORS[band];
      ctx.beginPath();
      ctx.arc(box.left + 8, box.top + 9, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
      ctx.stroke();
    }

    // A small tag on a studio, condo or hotel room whose rent isn't Normal:
    // "-20%", "+25%".
    const level = heldRentLevel(room);
    if (level !== "normal") drawRentTag(box, RENT_LEVELS[level].factor);

    // A red "!" on rooms nobody can get to from a lobby.
    if ((type.tenants > 0 || type.aboveLobby) && !Routing.isReachable(room)) {
      ctx.fillStyle = "#c94444";
      ctx.beginPath();
      ctx.arc(box.right - 9, box.top + 9, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText("!", box.right - 9, box.top + 9.5);
    }
  }
}

// A room closed after an incident: dimmed, with striped tape across it and
// a sign saying why and when it opens again.
function drawClosedRoom(room, box) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top, box.width, box.height);
  ctx.clip();
  ctx.fillStyle = "rgba(40, 40, 40, 0.45)";
  ctx.fillRect(box.left, box.top, box.width, box.height);
  const tapeTop = box.bottom - 9;
  ctx.fillStyle = "#f2c230";
  ctx.fillRect(box.left, tapeTop, box.width, 6);
  ctx.fillStyle = "#2b2b2b";
  for (let x = box.left - 6; x < box.right; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, tapeTop + 6);
    ctx.lineTo(x + 6, tapeTop);
    ctx.lineTo(x + 12, tapeTop);
    ctx.lineTo(x + 6, tapeTop + 6);
    ctx.fill();
  }
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 10px sans-serif";
  ctx.fillText(`${CLOSED_FOR[room.closed.why].sign}, opens ${Incidents.opensWhen(room)}`, box.left + box.width / 2, box.top + 21, box.width - 6);
  ctx.restore();
}

// A burning kitchen: an orange glow, a row of flickering flames along its
// floor, smoke rising past its ceiling and a red outline, so it stands out
// from the far side of the tower. Next door gets the smoke. Drawn over the
// people, who are in the thick of it.
function drawFires(w, h) {
  const incident = Incidents.current;
  if (!incident || incident.kind !== "kitchenFire") return;
  const t = performance.now() / 1000;
  for (const room of [incident.spreadTo, incident.room]) {
    if (!room) continue;
    const box = roomScreenBox(room);
    if (box.right < 0 || box.left > w || box.bottom < -40 || box.top > h) continue;
    const kitchen = room === incident.room;
    ctx.fillStyle = kitchen ? `rgba(255, 110, 20, ${0.3 + 0.08 * Math.sin(t * 7)})` : "rgba(70, 70, 70, 0.4)";
    ctx.fillRect(box.left, box.top, box.width, box.height);
    for (let i = 0; i < roomWidth(room); i++) {
      const x = box.left + (i + 0.5) * Grid.TILE_SIZE;
      // Smoke drifts up and fades, each puff in its own time.
      const rise = (t * 0.6 + i * 0.37) % 1;
      ctx.fillStyle = `rgba(60, 60, 60, ${0.45 * (1 - rise)})`;
      ctx.beginPath();
      ctx.arc(x + 5 * Math.sin(t + i * 2), box.top + 8 - rise * 34, 5 + rise * 7, 0, Math.PI * 2);
      ctx.fill();
      if (kitchen) drawFlame(x, box.bottom - 1, 13 + 6 * Math.sin(t * 9 + i * 1.7), Grid.TILE_SIZE * 0.42);
    }
    ctx.strokeStyle = kitchen ? "#e02b1f" : "#5a5a5a";
    ctx.lineWidth = 3;
    ctx.strokeRect(box.left, box.top, box.width, box.height);
    const sign = kitchen ? "FIRE" : "Smoke";
    ctx.font = "bold 11px sans-serif";
    const width = ctx.measureText(sign).width + 10;
    ctx.fillStyle = kitchen ? "#e02b1f" : "#5a5a5a";
    ctx.fillRect(box.left, box.top, width, 15); // in the corner, clear of the room's name
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sign, box.left + width / 2, box.top + 8);
  }
}

// One flame, standing on `y`: orange, with a yellow heart.
function drawFlame(x, y, height, halfWidth) {
  for (const [color, scale] of [["#f2661b", 1], ["#ffd447", 0.55]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - halfWidth * scale, y);
    ctx.quadraticCurveTo(x - halfWidth * scale, y - height * scale * 0.6, x, y - height * scale);
    ctx.quadraticCurveTo(x + halfWidth * scale, y - height * scale * 0.6, x + halfWidth * scale, y);
    ctx.fill();
  }
}

// A burst pipe: a broken pipe under the ceiling with water fanning out of it,
// and the room filling up. Once it comes through, it rains into the rooms
// below. Blue where a fire is red, with the same outline and sign, so either
// can be found from across the tower. Drawn over the people, as fires are.
function drawBurstPipe(w, h) {
  const incident = Incidents.current;
  if (!incident || incident.kind !== "burstPipe") return;
  const t = performance.now() / 1000;
  for (const room of [...(incident.late ? BurstPipes.roomsBelow(incident.room) : []), incident.room]) {
    const box = roomScreenBox(room);
    if (box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) continue;
    const source = room === incident.room;
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.left, box.top, box.width, box.height);
    ctx.clip();
    ctx.fillStyle = source ? "rgba(40, 130, 220, 0.3)" : "rgba(60, 110, 160, 0.3)";
    ctx.fillRect(box.left, box.top, box.width, box.height);
    if (source) drawSpray(box, t);
    else {
      // Drops from all along the ceiling, each falling in its own time.
      ctx.fillStyle = "#bfe4ff";
      for (let i = 0; i < roomWidth(room) * 2; i++) {
        const fall = (t * 1.3 + i * 0.37) % 1;
        ctx.fillRect(box.left + (i + 0.5) * (Grid.TILE_SIZE / 2), box.top + fall * box.height, 2, 5);
      }
    }
    // Water over the floor, with ripples running along the top of it.
    const depth = source ? 8 : 4;
    ctx.fillStyle = "rgba(47, 140, 232, 0.8)";
    ctx.beginPath();
    ctx.moveTo(box.left, box.bottom);
    for (let x = box.left; x <= box.right; x += 4) ctx.lineTo(x, box.bottom - depth - 1.5 * Math.sin(x / 9 + t * 5));
    ctx.lineTo(box.right, box.bottom);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = source ? "#1766c2" : "#4f86b8";
    ctx.lineWidth = 3;
    ctx.strokeRect(box.left, box.top, box.width, box.height);
    const sign = source ? "BURST PIPE" : "Leak";
    ctx.font = "bold 11px sans-serif";
    const width = Math.min(box.width, ctx.measureText(sign).width + 10);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillRect(box.left, box.top, width, 15);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(sign, box.left + width / 2, box.top + 8);
  }
}

// The pipe itself, broken at the middle of the room, and its jets.
function drawSpray(box, t) {
  const x = box.left + box.width / 2;
  const y = box.top + 17;
  for (let i = -3; i <= 3; i++) {
    const reach = i * (9 + Math.sin(t * 8 + i)); // it sputters
    ctx.strokeStyle = i % 2 ? "#dff2ff" : "#7cc4ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + reach * 0.8, y - 5, x + reach * 1.5, box.bottom - 6);
    ctx.stroke();
  }
  ctx.fillStyle = "#8a6a55";
  ctx.fillRect(box.left, y - 2, box.width / 2 - 4, 4);
  ctx.fillRect(x + 4, y - 2, box.width / 2 - 4, 4);
}

// A workshop accident: an amber wash, hazard stripes along the floor and a
// sign naming it, where a fire is red and a burst pipe blue, with the craft's
// own trouble in the middle. Drawn over the people, as those are.
function drawAccident(w, h) {
  const incident = Incidents.current;
  if (!incident || incident.kind !== "workshopAccident") return;
  const { room } = incident;
  const box = roomScreenBox(room);
  if (box.right < 0 || box.left > w || box.bottom < -40 || box.top > h) return;
  const t = performance.now() / 1000;
  ctx.fillStyle = `rgba(255, 190, 30, ${0.32 + 0.08 * Math.sin(t * 6)})`;
  ctx.fillRect(box.left, box.top, box.width, box.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top, box.width, box.height);
  ctx.clip();
  ctx.fillStyle = "#ffc400";
  ctx.fillRect(box.left, box.bottom - 5, box.width, 5);
  ctx.fillStyle = "#2b2b2b";
  for (let x = box.left - 6; x < box.right; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x, box.bottom);
    ctx.lineTo(x + 5, box.bottom - 5);
    ctx.lineTo(x + 10, box.bottom - 5);
    ctx.lineTo(x + 5, box.bottom);
    ctx.fill();
  }
  ctx.restore();

  ACCIDENT_ART[room.type](box.right - 28, box.bottom - 5, t); // clear of the sign

  ctx.strokeStyle = "#d98200";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.left, box.top, box.width, box.height);
  const sign = WorkshopAccidents.called.toUpperCase();
  ctx.font = "bold 11px sans-serif";
  const width = Math.min(box.width, ctx.measureText(sign).width + 10);
  ctx.fillStyle = "#ffc400";
  ctx.fillRect(box.left, box.top, width, 15);
  ctx.fillStyle = "#2b2b2b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sign, box.left + width / 2, box.top + 8, width - 6);
}

// What's gone wrong in each craft, standing on `y` with its middle at `x`.
const ACCIDENT_ART = {
  // A brick kiln, glowing through a crack, with smoke coming off it.
  pottery(x, y, t) {
    drawPuffs(x, y - 15, t, "90, 80, 75");
    ctx.fillStyle = "#9c4a2f";
    ctx.fillRect(x - 11, y - 12, 22, 12);
    ctx.beginPath();
    ctx.arc(x, y - 11, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = `rgba(255, ${150 + Math.round(60 * Math.sin(t * 9))}, 40, 1)`;
    ctx.fillRect(x - 5, y - 9, 10, 9);
    ctx.strokeStyle = "#ffe27a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 2, y - 20);
    ctx.lineTo(x + 6, y - 15);
    ctx.lineTo(x + 3, y - 11);
    ctx.stroke();
  },

  // A sewing machine shuddering on its table, with thread everywhere and
  // needles flying.
  sewing(x, y, t) {
    const shake = Math.sin(t * 40);
    ctx.fillStyle = "#6b4a33";
    ctx.fillRect(x - 15, y - 6, 30, 2);
    ctx.fillRect(x - 13, y - 4, 2, 4);
    ctx.fillRect(x + 11, y - 4, 2, 4);
    ctx.fillStyle = "#2f3b52";
    ctx.fillRect(x - 10 + shake, y - 9, 20, 3);
    ctx.fillRect(x + 5 + shake, y - 16, 5, 8);
    ctx.fillRect(x - 10 + shake, y - 17, 20, 4);
    ctx.fillRect(x - 9 + shake, y - 14, 3, 4);
    ctx.strokeStyle = "#d6336c";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let a = 0; a < 14; a += 0.4) ctx.lineTo(x - 8 + (4 + a * 0.5) * Math.cos(a + t), y - 9 + (2 + a * 0.3) * Math.sin(a * 1.3));
    ctx.stroke();
    drawSparks(x - 8, y - 10, t, "#ffffff");
  },

  // A pile of sawdust alight under a saw.
  woodwork(x, y, t) {
    drawPuffs(x, y - 14, t, "80, 70, 60");
    ctx.fillStyle = "#c8ced4";
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const angle = (i * Math.PI) / 12;
      const r = i % 2 ? 8 : 10;
      ctx.lineTo(x + 14 + r * Math.cos(angle), y - 8 + r * Math.sin(angle));
    }
    ctx.fill();
    ctx.fillStyle = "#e3c184";
    ctx.beginPath();
    ctx.ellipse(x - 6, y, 20, 6, 0, Math.PI, 0);
    ctx.fill();
    for (let i = 0; i < 3; i++) drawFlame(x - 16 + i * 10, y - 3, 9 + 3 * Math.sin(t * 9 + i * 2), 4);
  },

  // A torch lying on a bench, with a long blue flame.
  jewellery(x, y, t) {
    const reach = 20 + 5 * Math.sin(t * 13);
    ctx.fillStyle = "#6b4a33";
    ctx.fillRect(x - 24, y - 5, 48, 2);
    ctx.fillStyle = "#b08d3c";
    ctx.fillRect(x - 22, y - 10, 15, 4);
    for (const [color, scale] of [["#2f7bff", 1], ["#aee3ff", 0.6]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 11);
      ctx.quadraticCurveTo(x - 7 + reach * scale * 0.5, y - 8 - 9 * scale, x - 7 + reach * scale, y - 9);
      ctx.quadraticCurveTo(x - 7 + reach * scale * 0.5, y - 8 + 3 * scale, x - 7, y - 6);
      ctx.fill();
    }
    drawSparks(x + 12, y - 9, t, "#ffe27a");
  },
};

// A stuck elevator: violet, where a fire is red, a burst pipe blue and an
// accident amber. The whole shaft is outlined, so it can be found from across
// the tower. The car's light flickers and it shudders on its cable, with its
// alarm ringing above it and a sign saying STUCK. Drawn over the people, as
// the others are, but lightly enough to see who's inside.
function drawStuckElevator(w, h) {
  const t = Incidents.stuckShaft();
  if (!t) return;
  const { width } = TRANSIT_TYPES[t.kind];
  const box = areaScreenBox(t.floorBottom, t.floorTop, t.tileStart, t.tileStart + width - 1);
  if (box.right < -60 || box.left > w + 60 || box.bottom < 0 || box.top > h) return;
  const time = performance.now() / 1000;
  ctx.fillStyle = "rgba(139, 84, 214, 0.18)";
  ctx.fillRect(box.left, box.top, box.width, box.height);
  ctx.strokeStyle = "#8b54d6";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.left, box.top, box.width, box.height);

  const { floor } = Elevators.cars.get(t.id);
  const middle = box.left + box.width / 2;
  const top = Camera.worldToScreenY(Grid.floorToY(floor + 1)) + 3;
  const height = Grid.FLOOR_HEIGHT - 6;
  // The cable, twanging.
  const sway = 2 * Math.sin(time * 9);
  ctx.strokeStyle = "#e9dcff";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(middle, box.top);
  ctx.quadraticCurveTo(middle + sway, (box.top + top) / 2, middle, top);
  ctx.stroke();
  const lit = Math.sin(time * 5) + Math.sin(time * 13) > -0.4;
  ctx.fillStyle = lit ? "rgba(255, 214, 90, 0.3)" : "rgba(50, 20, 90, 0.35)";
  ctx.fillRect(box.left + 3, top, box.width - 6, height);
  ctx.strokeStyle = "#6a2fc0";
  ctx.lineWidth = 3;
  ctx.strokeRect(box.left + 3, top, box.width - 6, height);

  // Its sign, over the car and a little wider than a narrow shaft.
  const sign = "STUCK";
  ctx.font = "bold 11px sans-serif";
  const signWidth = Math.max(box.width, ctx.measureText(sign).width + 10);
  ctx.fillStyle = "#6a2fc0";
  ctx.fillRect(middle - signWidth / 2, top - 15, signWidth, 15);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(sign, middle, top - 7);
  drawAlarmBell(middle, top - 24, time);
}

// A brass bell swinging, with a ring of sound either side of it.
function drawAlarmBell(x, y, time) {
  ctx.save();
  ctx.translate(x, y - 6);
  ctx.rotate(0.35 * Math.sin(time * 16));
  ctx.fillStyle = "#ffd447";
  ctx.beginPath();
  ctx.arc(0, 4, 5, Math.PI, 0);
  ctx.lineTo(7, 11);
  ctx.lineTo(-7, 11);
  ctx.fill();
  ctx.fillStyle = "#8a6a1f";
  ctx.fillRect(-1.5, 11, 3, 3); // its clapper
  ctx.restore();
  ctx.strokeStyle = "#ffd447";
  ctx.lineWidth = 2;
  for (const side of [0, Math.PI]) {
    const spread = 11 + 3 * ((time * 3) % 1);
    ctx.beginPath();
    ctx.arc(x, y, spread, side - 0.6, side + 0.6);
    ctx.stroke();
  }
}

// Smoke rising from a point, each puff in its own time.
function drawPuffs(x, y, t, rgb) {
  for (let i = 0; i < 5; i++) {
    const rise = (t * 0.5 + i * 0.2) % 1;
    ctx.fillStyle = `rgba(${rgb}, ${0.5 * (1 - rise)})`;
    ctx.beginPath();
    ctx.arc(x + 6 * Math.sin(t + i * 2), y - rise * 34, 4 + rise * 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Bits flying off in all directions.
function drawSparks(x, y, t, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 8; i++) {
    const out = ((t * 1.6 + i * 0.29) % 1) * 18;
    ctx.fillRect(x + out * Math.cos(i * 2.4), y - Math.abs(out * Math.sin(i * 2.4)) * 0.8, 2, 2);
  }
}

// What a burst pipe leaves behind, until somebody has cleaned it up.
function drawPuddles(box) {
  ctx.fillStyle = "rgba(47, 140, 232, 0.75)";
  for (const [at, size] of [[0.2, 0.13], [0.52, 0.18], [0.84, 0.1]]) {
    ctx.beginPath();
    ctx.ellipse(box.left + box.width * at, box.bottom - 2, box.width * size, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Inside a clinic: its sign, a heart with a pulse across it, a couch to lie
// on with a pillow at one end, and a curtain on a rail to draw round it.
function drawClinic(room, box) {
  const tile = Grid.TILE_SIZE;
  const floorY = box.bottom - 1;
  ctx.font = "italic 10px sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#2b2b2b";
  ctx.fillText(Clinic.sign(room), box.left + 5, box.top + 22, box.width * 0.45);
  ctx.textAlign = "center";

  drawHeart(box.left + box.width / 2, box.top + 21, 6);

  const couch = box.right - tile * 3.4;
  ctx.fillStyle = "#2f9c8a";
  ctx.fillRect(couch, floorY - 8, tile * 2.6, 3);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(couch + tile * 2, floorY - 11, tile * 0.6, 3); // pillow
  ctx.fillStyle = "#5f7f79";
  ctx.fillRect(couch + 3, floorY - 5, 2, 5);
  ctx.fillRect(couch + tile * 2.6 - 5, floorY - 5, 2, 5);

  ctx.fillStyle = "#5f7f79";
  ctx.fillRect(couch - 4, floorY - 16, tile * 3, 1);
  ctx.fillStyle = "rgba(122, 190, 178, 0.9)";
  for (let i = 0; i < 3; i++) ctx.fillRect(couch - 4 + i * 4, floorY - 15, 3, 14);
}

// Inside a Residents' Lounge: a sofa at one end, a knitting circle round a
// basket of wool in the middle, and a tea urn steaming on its table at the
// other. (A floor is 32 pixels high, and the room's name takes the top 15.)
function drawLounge(box) {
  const floorY = box.bottom - 1;
  ctx.fillStyle = "rgba(160, 70, 60, 0.45)"; // a rug under the lot
  ctx.fillRect(box.left + 6, floorY - 2, box.width - 12, 2);

  drawSofa(box.left + 10, floorY, 46, "#b4534a");

  // Three chairs round the basket, each with something on the needles.
  const middle = box.left + box.width * 0.54;
  const knitting = [["#4f7cac", -46], ["#e0a030", 30], ["#7a9e5b", 52]];
  for (const [wool, at] of knitting) {
    const x = middle + at;
    const back = at < 0 ? x : x + 12; // they face the basket
    ctx.fillStyle = "#8a6242";
    ctx.fillRect(x, floorY - 7, 14, 3);
    ctx.fillRect(back, floorY - 15, 2, 15);
    ctx.fillRect(at < 0 ? x + 12 : x, floorY - 5, 2, 5);
    ctx.fillStyle = wool;
    ctx.fillRect(x + 3, floorY - 10, 8, 5);
    ctx.strokeStyle = "#f7f1e3";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 3, floorY - 15);
    ctx.lineTo(x + 9, floorY - 9);
    ctx.moveTo(x + 11, floorY - 15);
    ctx.lineTo(x + 5, floorY - 9);
    ctx.stroke();
  }
  for (const [wool, dx, dy] of [["#d6336c", -5, 9], ["#4f7cac", 5, 9], ["#f0c040", 0, 12]]) {
    ctx.fillStyle = wool;
    ctx.beginPath();
    ctx.arc(middle + dx, floorY - dy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#9a7048";
  ctx.fillRect(middle - 11, floorY - 8, 22, 8);

  // The urn, with its tap, and two cups.
  const table = box.right - 52;
  ctx.fillStyle = "#6b4a33";
  ctx.fillRect(table, floorY - 7, 44, 2);
  ctx.fillRect(table + 3, floorY - 5, 2, 5);
  ctx.fillRect(table + 39, floorY - 5, 2, 5);
  ctx.fillStyle = "#c7ccd1";
  ctx.fillRect(table + 6, floorY - 18, 11, 11);
  ctx.fillRect(table + 9, floorY - 20, 5, 2); // its lid
  ctx.fillStyle = "#4b5258";
  ctx.fillRect(table + 17, floorY - 11, 4, 2); // its tap
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(table + 25, floorY - 11, 5, 4);
  ctx.fillRect(table + 34, floorY - 11, 5, 4);
  drawSteam(table + 27, floorY - 12);
  drawSteam(table + 36, floorY - 12);
}

// A Rooftop Garden, open to the air: brick flower beds, two little trees, a
// bench and a string of lights on two poles, which glow from dusk until
// morning. Built over, it's greyed out under a low ceiling, with its flowers
// closed, its trees bare and the lights off.
const GARDEN_BLOOMS = ["#e0567a", "#f2c230", "#ffffff", "#8f6bd1", "#f28c3a"];

function drawRoofGarden(box, open) {
  const floorY = box.bottom - 1;
  const dark = Clock.hour >= 18.5 || Clock.hour < 6;
  if (!open) {
    ctx.fillStyle = "#b9b8b0";
    ctx.fillRect(box.left + 1, box.top + 15, box.width - 2, box.height - 16);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.18)"; // shade from the floor above
    ctx.lineWidth = 2;
    for (let x = box.left + 8; x < box.right - 12; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, box.top + 16);
      ctx.lineTo(x + 9, box.top + 22);
      ctx.stroke();
    }
  } else {
    if (dark) {
      ctx.fillStyle = "rgba(25, 35, 80, 0.42)"; // under the night sky, leaving the name's strip light
      ctx.fillRect(box.left + 1, box.top + 15, box.width - 2, box.height - 16);
    }
    ctx.fillStyle = "#8fb872"; // lawn
    ctx.fillRect(box.left + 1, floorY - 3, box.width - 2, 3);
  }

  // Two trees, one near each end: a trunk and a round crown, or bare twigs.
  for (const x of [box.left + 14, box.right - 16]) {
    ctx.fillStyle = "#7a5636";
    ctx.fillRect(x - 1.5, floorY - 10, 3, 10);
    if (open) {
      for (const [dx, dy, r, color] of [[-4, 11, 5, "#4f8a45"], [4, 12, 5, "#5d9a4f"], [0, 15, 5, "#6fae5b"]]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + dx, floorY - dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = "#7a5636";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const [dx, dy] of [[-5, 15], [0, 17], [5, 14]]) {
        ctx.moveTo(x, floorY - 9);
        ctx.lineTo(x + dx, floorY - dy);
      }
      ctx.stroke();
    }
  }

  // A flower bed either side of the bench.
  for (const start of [0.17, 0.62]) {
    const left = box.left + box.width * start;
    const width = box.width * 0.2;
    ctx.fillStyle = "#b0603f";
    ctx.fillRect(left, floorY - 5, width, 5);
    for (let i = 0; i * 7 + 3 < width; i++) {
      const x = left + 3 + i * 7;
      ctx.fillStyle = open ? "#3f7d3a" : "#6f705c";
      ctx.fillRect(x, floorY - 9, 1.5, 4);
      ctx.fillStyle = open ? GARDEN_BLOOMS[i % GARDEN_BLOOMS.length] : "#8a8676";
      ctx.beginPath();
      ctx.arc(x + 0.75, floorY - (open ? 10 : 7), open ? 2.6 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The bench, in the middle.
  const middle = box.left + box.width * 0.5;
  ctx.fillStyle = "#8a6242";
  ctx.fillRect(middle - 13, floorY - 7, 26, 2);
  ctx.fillRect(middle - 13, floorY - 12, 26, 2);
  for (const dx of [-12, 10]) ctx.fillRect(middle + dx, floorY - 12, 2, 12);

  // String lights, sagging between two poles and the middle.
  const top = box.top + 15;
  ctx.fillStyle = "#5b5f66";
  for (const x of [box.left + 27, box.right - 29]) ctx.fillRect(x, top, 1.5, floorY - top);
  const ends = [box.left + 27, middle, box.right - 28];
  for (let s = 0; s < 2; s++) {
    const [from, to] = [ends[s], ends[s + 1]];
    ctx.strokeStyle = "rgba(40, 40, 40, 0.7)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(from, top);
    ctx.quadraticCurveTo((from + to) / 2, top + 9, to, top);
    ctx.stroke();
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      const x = from + (to - from) * t;
      const y = top + 18 * t * (1 - t) + 1.5; // on the curve just drawn
      if (open && dark) {
        ctx.fillStyle = "rgba(255, 220, 120, 0.35)";
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = !open ? "#77766f" : dark ? "#ffe9a0" : "#f4a93c";
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Inside an Arcade: a row of cabinets of our own invention along the back wall,
// a claw machine full of plush toys, and coloured lights strung under the
// ceiling. Open, the screens play and the lights chase; closed, it's all dark
// but for an exit light. There's a bare patch of wall between the cabinets and
// the claw machine, with a picture rail over it. The best quilt from the quilt
// game hangs there (quiltview.js paints it, once), from the ceiling to just above
// the carpet so it can be made out.
const ARCADE_LIGHTS = ["#ff5d8f", "#ffd447", "#4fe0c4", "#7aa8ff", "#c58bff"];
const ARCADE_CABINETS = [ // left to right: the cabinet's colour, and what's on its screen
  { body: "#d9486f", show: "ripples" }, { body: "#2f9e8f", show: "fish" }, { body: "#e08a2e", show: "hills" },
  { body: "#5a7be0", show: "kite" }, { body: "#8d55c9", show: "petals" }, { body: "#c9a227", show: "ripples" },
];
const ARCADE_QUILT_PATCH = { from: 0.63, to: 0.75 }; // the bare wall, as shares of the room's width

function drawArcade(room, box) {
  const open = Arcades.isOpen();
  const t = performance.now() / 1000;
  const floorY = box.bottom - 1;
  const wallTop = box.top + 15;
  ctx.fillStyle = open ? "#6f5cab" : "#2b2344";
  ctx.fillRect(box.left + 1, wallTop, box.width - 2, box.height - 16);
  // A carpet with a fleck in it.
  ctx.fillStyle = open ? "#8a3f78" : "#2e2340";
  ctx.fillRect(box.left + 1, floorY - 2, box.width - 2, 2);

  // The lights, chasing along under the ceiling.
  for (let i = 0, x = box.left + 6; x < box.right - 3; i++, x += 9) {
    const lit = open && Math.floor(t * 4 + i) % 3 !== 0;
    const color = ARCADE_LIGHTS[i % ARCADE_LIGHTS.length];
    if (lit) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, wallTop + 1.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = lit ? color : open ? "#51437f" : "#1d1730";
    ctx.fillRect(x - 1, wallTop + 0.5, 2, 2);
  }

  const pitch = (box.width * ARCADE_QUILT_PATCH.from - 8) / ARCADE_CABINETS.length;
  ARCADE_CABINETS.forEach((cabinet, i) => drawCabinet(box.left + 7 + i * pitch, floorY, cabinet, open, t + i * 1.7));

  // The bare patch of wall, lighter than the rest, with its rail.
  const patch = box.left + box.width * ARCADE_QUILT_PATCH.from;
  const patchWidth = box.width * (ARCADE_QUILT_PATCH.to - ARCADE_QUILT_PATCH.from);
  ctx.fillStyle = open ? "#8a78c4" : "#3a3058";
  ctx.fillRect(patch + 2, wallTop + 4, patchWidth - 4, floorY - wallTop - 7);
  ctx.fillStyle = open ? "#a98a5a" : "#4d4437";
  ctx.fillRect(patch + 1, wallTop + 4, patchWidth - 2, 1);
  const quilt = wallQuiltPicture();
  if (quilt) {
    const left = Math.round(patch + (patchWidth - WALL_QUILT_SIZE) / 2);
    const top = Math.round(floorY - 2 - WALL_QUILT_SIZE);
    ctx.drawImage(quilt, left, top);
    if (!open) {
      ctx.fillStyle = "rgba(15, 10, 30, 0.45)";
      ctx.fillRect(left, top, WALL_QUILT_SIZE, WALL_QUILT_SIZE);
    }
  }

  drawClawMachine(box.left + box.width * ARCADE_QUILT_PATCH.to + 3, floorY, box.width * 0.17, open, t);

  // The way out, lit day and night.
  ctx.fillStyle = "#3fbf7a";
  ctx.fillRect(box.right - 9, wallTop + 5, 6, 3);
}

// One cabinet, its left edge at `x`: a body with a lit sign on top, a screen,
// and a shelf of buttons sticking out below it.
function drawCabinet(x, floorY, { body, show }, open, t) {
  const width = 12;
  const top = floorY - 15;
  ctx.fillStyle = body;
  ctx.fillRect(x, top, width, 15);
  ctx.fillRect(x - 1, floorY - 6, width + 2, 2); // the shelf
  if (!open) {
    ctx.fillStyle = "rgba(15, 10, 30, 0.6)";
    ctx.fillRect(x - 1, top, width + 2, 15);
  }
  ctx.fillStyle = open ? "#fff3b8" : "#4a4458";
  ctx.fillRect(x + 1, top + 1, width - 2, 1.5); // its sign
  const screen = { x: x + 1.5, y: top + 3.5, width: width - 3, height: 5 };
  ctx.fillStyle = open ? "#10233f" : "#16131f";
  ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
  if (!open) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(screen.x, screen.y, screen.width, screen.height);
  ctx.clip();
  ARCADE_SHOWS[show](screen, t);
  ctx.restore();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + 2, floorY - 6, 1.5, 1);
  ctx.fillStyle = ARCADE_LIGHTS[Math.floor(t * 2) % ARCADE_LIGHTS.length];
  ctx.fillRect(x + 7, floorY - 6, 1.5, 1);
}

// What's on the screens: little moving pictures, rather than any game.
const ARCADE_SHOWS = {
  // Rings spreading across a pond.
  ripples({ x, y, width, height }, t) {
    ctx.strokeStyle = "#6fe3ff";
    ctx.lineWidth = 1;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(x + width / 2, y + height / 2, ((t * 2.5 + i * 3) % 6) + 0.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  // A fish crossing, with a tail.
  fish({ x, y, width }, t) {
    const at = x + ((t * 3) % (width + 6)) - 3;
    ctx.fillStyle = "#ffb04f";
    ctx.beginPath();
    ctx.ellipse(at, y + 2.5, 2, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(at - 3.2, y + 1.5, 1.4, 2);
  },
  // Green hills rolling by under a sun.
  hills({ x, y, width, height }, t) {
    ctx.fillStyle = "#ff9ec2";
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = "#fff0a0";
    ctx.fillRect(x + width - 3, y + 0.5, 1.5, 1.5);
    ctx.fillStyle = "#3f9d5c";
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(x + ((i * 5 - t * 2) % 20 + 20) % 20 - 4, y + height + 1, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  // A kite on a string, swaying.
  kite({ x, y, width, height }, t) {
    ctx.fillStyle = "#a9dcff";
    ctx.fillRect(x, y, width, height);
    const at = x + width / 2 + 2 * Math.sin(t * 1.6);
    ctx.fillStyle = "#e0446a";
    ctx.beginPath();
    ctx.moveTo(at, y + 0.3);
    ctx.lineTo(at + 1.8, y + 1.8);
    ctx.lineTo(at, y + 3.6);
    ctx.lineTo(at - 1.8, y + 1.8);
    ctx.fill();
    ctx.strokeStyle = "#5a4a6a";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(at, y + 3.6);
    ctx.lineTo(x + width / 2, y + height);
    ctx.stroke();
  },
  // A flower turning.
  petals({ x, y, width, height }, t) {
    for (let i = 0; i < 5; i++) {
      const angle = t + (i * Math.PI * 2) / 5;
      ctx.fillStyle = ARCADE_LIGHTS[i];
      ctx.beginPath();
      ctx.arc(x + width / 2 + 1.7 * Math.cos(angle), y + height / 2 + 1.7 * Math.sin(angle), 1, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

// A glass case of plush toys on a pink base, with a claw that runs back and
// forth and dips.
function drawClawMachine(x, floorY, width, open, t) {
  const top = floorY - 16;
  ctx.fillStyle = open ? "#e86fa0" : "#543349";
  ctx.fillRect(x, top, width, 2);
  ctx.fillRect(x, floorY - 5, width, 5);
  ctx.fillStyle = open ? "rgba(190, 235, 255, 0.4)" : "rgba(90, 100, 130, 0.35)";
  ctx.fillRect(x, top + 2, width, 9);
  const toys = open ? ["#ffd447", "#7ec98f", "#ff8f6b", "#9db8ff", "#f4a6c0"] : ["#5c5340", "#3d5044", "#5a433b", "#434a5e", "#574350"];
  for (let i = 0; 3 + i * 4.5 < width - 1; i++) {
    const at = x + 3 + i * 4.5;
    ctx.fillStyle = toys[i % toys.length];
    ctx.beginPath();
    ctx.arc(at, floorY - 6.5, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(at - 2, floorY - 9.5, 1.3, 1.5); // ears
    ctx.fillRect(at + 0.7, floorY - 9.5, 1.3, 1.5);
  }
  const at = x + width / 2 + (open ? (width / 2 - 5) * Math.sin(t * 0.7) : 0);
  const drop = open ? 2 + 2 * Math.max(0, Math.sin(t * 2.1)) : 1;
  ctx.strokeStyle = open ? "#eef3f8" : "#6d6a78";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(at, top + 2);
  ctx.lineTo(at, top + 2 + drop);
  ctx.moveTo(at - 2, top + 4.5 + drop);
  ctx.lineTo(at, top + 2 + drop);
  ctx.lineTo(at + 2, top + 4.5 + drop);
  ctx.stroke();
  ctx.fillStyle = open ? "#fff3b8" : "#4a4458";
  ctx.fillRect(x + 2, floorY - 3.5, 3, 2); // where the prizes come out
}

// A Movie Theatre, across both its floors, and the same on the left as on the
// right: the auditorium in the middle, with a big screen between red curtains
// and rows of seats facing it, and a wing of the foyer on either side, with a
// gallery upstairs and the week's poster hung there. The popcorn counter is in
// the left wing and the ticket desk in the right. Its name is up in lights.
//
// The foyer's lights come on with the doors. People wait in it, in the wing their
// seat is on, then sit down one after another in the last few minutes, the best seats
// first. The lights go down, the film plays (films.js) and flickers over them, and the foyer lights up
// again for the way out. Between showings it's all dark. Everyone inside is drawn
// here rather than by drawPeople.
const THEATRE_WING = 6; // tiles of foyer each side of the auditorium
const THEATRE_COUNTER = 54; // how wide the popcorn counter and the ticket desk are
const THEATRE_GOLD = "#d9ac54";
const THEATRE_SEAT_ROWS = [ // back to front: seats each side of the aisle, how wide the row is (a share of the auditorium), how far up it stands, and its colour. 100 in all
  { seats: 11, share: 0.68, up: 15, color: "#5e1c2e" },
  { seats: 12, share: 0.76, up: 10.5, color: "#6c2134" },
  { seats: 13, share: 0.84, up: 6, color: "#80283d" },
  { seats: 14, share: 0.92, up: 1, color: "#953047" },
];
const THEATRE_SEAT_HEIGHT = 5;
const THEATRE_BEST_SEAT = { x: 10, row: 2 }; // numbered from here, outwards
const THEATRE_GALLERY_FROM = 60; // people with seats from this one up wait in the gallery, so the foyer isn't a crush

function drawMovieTheatre(room, box) {
  const middle = Math.round(box.left + box.width / 2);
  const wing = THEATRE_WING * Grid.TILE_SIZE;
  const floorY = box.bottom - 1;
  const lit = MovieTheatres.isFoyerLit();
  const inside = MovieTheatres.inside(room);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left + 1, box.top + 1, box.width - 2, box.height - 2);
  ctx.clip();
  drawAuditorium(middle, box.top, floorY, box.width / 2 - wing, lit, inside.filter((p) => MovieTheatres.isSeated(p)));
  // Both wings are drawn as the left one, the right one mirrored.
  for (const side of [1, -1]) {
    ctx.save();
    ctx.translate(middle, 0);
    ctx.scale(side, 1);
    drawFoyerWing(-box.width / 2, box.top, floorY, wing, lit);
    ctx.restore();
  }
  drawPopcornCounter(box.left + 34, floorY, lit);
  drawTicketDesk(box.right - 34 - THEATRE_COUNTER, floorY, lit);
  if (!lit) {
    ctx.fillStyle = "rgba(18, 8, 24, 0.55)";
    for (const left of [box.left, box.right - wing]) ctx.fillRect(left, box.top, wing, box.height);
  }
  for (const person of inside) if (!MovieTheatres.isSeated(person)) drawInFoyer(person, room, box);
  drawTheatreSign(middle, box.top + 2);
  ctx.restore();
}

// Someone waiting for the film: where they came in to, or up in the gallery, either
// side of the poster.
function drawInFoyer(person, room, box) {
  const seat = person.filmSeat;
  const upstairs = seat >= THEATRE_GALLERY_FROM;
  let out = (MovieTheatres.foyerX(room, seat & ~1) - room.tileStart) * Grid.TILE_SIZE; // from the outer wall
  if (upstairs) {
    const spot = (((seat - THEATRE_GALLERY_FROM) >> 1) * 7) % 20;
    out = (spot < 10 ? 10 : 94) + (spot % 10) * 4.5;
  }
  const feet = box.bottom - 3 - (upstairs ? Grid.FLOOR_HEIGHT : 0);
  drawFigure(seat % 2 ? box.right - out : box.left + out, feet, STRESS_COLORS[Stress.band(person.stress)]);
}

// Where every seat is, from the best: its row, and how far its middle is from the
// middle of the auditorium. Even ones are on the left.
const THEATRE_SEATS = (() => {
  const half = 6 * Grid.TILE_SIZE;
  const pairs = THEATRE_SEAT_ROWS.flatMap(({ seats, share }, row) => {
    const pitch = (half * share - 7) / seats;
    return Array.from({ length: seats }, (_, i) => ({ row, pitch, out: 7 + (i + 0.5) * pitch }));
  });
  const far = ({ row, out }) => Math.hypot(out - THEATRE_BEST_SEAT.x, (row - THEATRE_BEST_SEAT.row) * 16);
  pairs.sort((a, b) => far(a) - far(b));
  return pairs.flatMap((pair) => [{ ...pair, x: -pair.out }, { ...pair, x: pair.out }]);
})();

// The room in the middle, `half` its width either side of `middle`, with
// `seated` the people in it. Dark but for the screen during a film; the house
// lights are up while people come in and go out.
function drawAuditorium(middle, top, floorY, half, lit, seated) {
  const film = MovieTheatres.film();
  const showing = MovieTheatres.onNow() !== null;
  const t = performance.now() / 1000;
  ctx.fillStyle = "#1c1220";
  ctx.fillRect(middle - half, top, half * 2, floorY - top + 1);

  // The screen: the film, its name before it starts, or blank with the
  // faintest sheen.
  const screen = { left: middle - FILM_SCREEN.width / 2, top: top + 17, ...FILM_SCREEN };
  ctx.fillStyle = "#0e0910";
  ctx.fillRect(screen.left - 2, screen.top - 2, screen.width + 4, screen.height + 4);
  if (showing) drawFilm(film.key, screen.left, screen.top, t);
  else if (MovieTheatres.gathering() !== null) drawTitleCard(film, screen.left, screen.top);
  else {
    const sheen = ctx.createLinearGradient(0, screen.top, 0, screen.top + screen.height);
    sheen.addColorStop(0, "#8f8c9c");
    sheen.addColorStop(1, "#666373");
    ctx.fillStyle = sheen;
    ctx.fillRect(screen.left, screen.top, screen.width, screen.height);
  }

  // The curtains, in folds, gathered in by a gold tie.
  for (const side of [-1, 1]) {
    const inner = middle + side * 80;
    const outer = middle + side * (half - 4);
    const folds = 8;
    const fold = (outer - inner) / folds;
    for (let i = 0; i < folds; i++) {
      ctx.fillStyle = i % 2 ? "#a32a40" : "#7f1e32";
      ctx.beginPath();
      ctx.moveTo(inner + i * fold, top + 14);
      ctx.lineTo(inner + (i + 1) * fold, top + 14);
      // Drawn in towards the wall at the tie, and falling to the floor from there.
      const tied = (n) => outer - (outer - inner - n * fold) * 0.62;
      ctx.quadraticCurveTo(inner + (i + 1) * fold, top + 29, tied(i + 1), top + 35);
      ctx.lineTo(tied(i + 1), floorY);
      ctx.lineTo(tied(i), floorY);
      ctx.lineTo(tied(i), top + 35);
      ctx.quadraticCurveTo(inner + i * fold, top + 29, inner + i * fold, top + 14);
      ctx.fill();
    }
    ctx.fillStyle = THEATRE_GOLD;
    const tie = (outer - inner) * 0.62;
    ctx.fillRect(Math.min(outer, outer - tie), top + 34, Math.abs(tie), 2);
  }
  // A scalloped pelmet along the top of them, edged in gold.
  const scallops = 16;
  const wide = (half * 2 - 8) / scallops;
  for (let i = 0; i < scallops; i++) {
    const x = middle - half + 4 + (i + 0.5) * wide;
    for (const [color, y] of [[THEATRE_GOLD, 15.2], ["#8f2339", 14]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, top + y, wide / 2, 5, 0, 0, Math.PI);
      ctx.fill();
    }
  }
  ctx.fillStyle = "#8f2339";
  ctx.fillRect(middle - half + 4, top + 1, half * 2 - 8, 13.5);

  // The rows of seats, seen from behind, with an aisle up the middle, and the
  // heads of whoever's in them.
  const heads = new Map(seated.map((person) => [person.filmSeat, person]));
  for (const row of THEATRE_SEAT_ROWS.keys()) {
    const { up, color } = THEATRE_SEAT_ROWS[row];
    const y = floorY - up - THEATRE_SEAT_HEIGHT;
    THEATRE_SEATS.forEach((seat, number) => {
      if (seat.row !== row) return;
      const x = middle + seat.x;
      const person = heads.get(number);
      if (person) {
        ctx.fillStyle = STRESS_COLORS[Stress.band(person.stress)];
        ctx.fillRect(x - 2.5, y - 1, 5, 3); // shoulders
        ctx.beginPath();
        ctx.arc(x, y - 2.5, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      const width = seat.pitch - 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x - width / 2 + 2, y + 2, 2, Math.PI, 1.5 * Math.PI);
      ctx.arc(x + width / 2 - 2, y + 2, 2, 1.5 * Math.PI, 0);
      ctx.lineTo(x + width / 2, y + THEATRE_SEAT_HEIGHT);
      ctx.lineTo(x - width / 2, y + THEATRE_SEAT_HEIGHT);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 190, 190, 0.22)"; // the light from the foyer
      ctx.fillRect(x - width / 2 + 2, y + 1, width - 4, 0.8);
    });
  }

  if (!showing) {
    ctx.fillStyle = lit ? "rgba(255, 196, 120, 0.08)" : "rgba(18, 8, 24, 0.45)";
    ctx.fillRect(middle - half, top, half * 2, floorY - top + 1);
    return;
  }
  // The lights are down, all round the screen...
  ctx.fillStyle = "rgba(14, 6, 20, 0.5)";
  ctx.beginPath();
  ctx.rect(middle - half, top, half * 2, floorY - top + 1);
  ctx.rect(screen.left + 4, screen.top + 2, screen.width - 8, screen.height - 2);
  ctx.fill("evenodd");
  // ...and the film flickers over the rows, and on the top of every head.
  const { glow } = FILM_ART[film.key];
  const flicker = 0.6 + 0.2 * Math.sin(t * 7.3) + 0.12 * Math.sin(t * 17.1) + 0.08 * Math.sin(t * 3.1);
  const light = ctx.createRadialGradient(middle, screen.top + 14, 20, middle, screen.top + 14, half);
  light.addColorStop(0, `rgba(${glow}, ${0.5 * flicker})`);
  light.addColorStop(1, `rgba(${glow}, 0)`);
  ctx.fillStyle = light;
  ctx.fillRect(middle - half, screen.top + screen.height + 2, half * 2, floorY - screen.top - screen.height - 1);
  ctx.strokeStyle = `rgba(${glow}, ${0.35 + 0.6 * flicker})`;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (const number of heads.keys()) {
    const { x, row } = THEATRE_SEATS[number];
    const y = floorY - THEATRE_SEAT_ROWS[row].up - THEATRE_SEAT_HEIGHT - 2.5;
    ctx.moveTo(middle + x - 1.9, y - 0.8);
    ctx.arc(middle + x, y, 2.1, Math.PI * 1.13, Math.PI * 1.87);
  }
  ctx.stroke();
}

// One wing of the foyer, its outer wall at `left`: a gallery upstairs with a
// brass rail, two lamps (`lit` or not) and the week's poster, and downstairs a palm and the door to the seats.
function drawFoyerWing(left, top, floorY, width, lit) {
  const gallery = top + Grid.FLOOR_HEIGHT; // the gallery's floor
  ctx.fillStyle = "#8a4450";
  ctx.fillRect(left, top, width, floorY - top + 1);
  ctx.fillStyle = "#74353f"; // panelling along the foot of each wall
  ctx.fillRect(left, gallery - 9, width, 9);
  ctx.fillRect(left, floorY - 10, width, 10);
  ctx.fillStyle = "#b98a45";
  ctx.fillRect(left, gallery - 10, width, 1);
  ctx.fillRect(left, floorY - 11, width, 1);

  // Lamps, evenly along the gallery, each with its pool of light while they're
  // on.
  for (const share of [0.25, 0.75]) {
    const x = left + width * share;
    if (lit) {
      const glow = ctx.createRadialGradient(x, top + 11, 1, x, top + 11, 17);
      glow.addColorStop(0, "rgba(255, 214, 130, 0.75)");
      glow.addColorStop(1, "rgba(255, 214, 130, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 17, top, 34, gallery - top);
    }
    ctx.fillStyle = lit ? "#fff0c2" : "#a08c66";
    ctx.beginPath();
    ctx.arc(x, top + 10, 4, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = THEATRE_GOLD;
    ctx.fillRect(x - 4, top + 9, 8, 1);
    ctx.fillRect(x - 0.5, top + 14, 1, 4);
  }
  drawPoster(MovieTheatres.film().key, left + width / 2, top + 3, 17, 20);

  // The gallery: its edge, its rail and the posts under it.
  ctx.fillStyle = "#4d1f2b";
  ctx.fillRect(left, gallery - 1, width, 4);
  ctx.fillStyle = THEATRE_GOLD;
  ctx.fillRect(left, gallery + 2, width, 1);
  ctx.fillRect(left, gallery - 9, width, 1);
  for (let x = left + 4; x < left + width - 4; x += 8) ctx.fillRect(x, gallery - 8, 1, 7);

  // Carpet, and the palm by the outer wall.
  ctx.fillStyle = "#a8324a";
  ctx.fillRect(left, floorY - 1, width, 2);
  const palm = left + 17;
  ctx.fillStyle = THEATRE_GOLD;
  ctx.beginPath();
  ctx.moveTo(palm - 5, floorY - 8);
  ctx.lineTo(palm + 5, floorY - 8);
  ctx.lineTo(palm + 3.5, floorY - 1);
  ctx.lineTo(palm - 3.5, floorY - 1);
  ctx.fill();
  ctx.lineWidth = 1.5;
  for (const [dx, dy, color] of [[-10, 13, "#3f7d4a"], [10, 13, "#3f7d4a"], [-7, 19, "#4f9458"], [7, 19, "#4f9458"], [0, 21, "#5fa866"]]) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(palm, floorY - 8);
    ctx.quadraticCurveTo(palm + dx * 0.3, floorY - dy - 3, palm + dx, floorY - dy);
    ctx.stroke();
  }

  // The double doors to the seats, shut, with a round window in each.
  const door = left + width - 36;
  ctx.fillStyle = THEATRE_GOLD;
  ctx.fillRect(door - 1, floorY - 24, 26, 24);
  ctx.fillStyle = "#4d1f2b";
  ctx.fillRect(door, floorY - 23, 11.5, 22);
  ctx.fillRect(door + 12.5, floorY - 23, 11.5, 22);
  for (const x of [door + 5.75, door + 18.25]) {
    ctx.fillStyle = THEATRE_GOLD;
    ctx.beginPath();
    ctx.arc(x, floorY - 16, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1c1220"; // dark inside
    ctx.beginPath();
    ctx.arc(x, floorY - 16, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = THEATRE_GOLD;
  ctx.fillRect(door + 9, floorY - 11, 1, 4);
  ctx.fillRect(door + 14, floorY - 11, 1, 4);

  // The gilded column between the foyer and the auditorium.
  ctx.fillStyle = "#b98a45";
  ctx.fillRect(left + width - 6, top, 6, floorY - top + 1);
  ctx.fillStyle = "#f0cf85";
  ctx.fillRect(left + width - 4.5, top, 1.5, floorY - top + 1);
}

// The counter both desks stand on: red and cream stripes under a top.
function drawTheatreCounter(x, floorY) {
  for (let i = 0; i < 9; i++) { // an odd number, so both ends match
    ctx.fillStyle = i % 2 ? "#fff1d6" : "#c43a4b";
    ctx.fillRect(x + i * 6, floorY - 9, 6, 9);
  }
  ctx.fillStyle = THEATRE_GOLD;
  ctx.fillRect(x - 1, floorY - 11, THEATRE_COUNTER + 2, 2);
}

// Popcorn: a glass case of it in the middle, lit and popping while the foyer's `lit`,
// and a striped tub either side.
function drawPopcornCounter(x, floorY, lit) {
  drawTheatreCounter(x, floorY);
  const top = floorY - 11;
  ctx.fillStyle = "#c43a4b";
  ctx.fillRect(x + 16, top - 15, 22, 3);
  ctx.fillStyle = "#ffe3a0";
  ctx.fillRect(x + 17, top - 12, 20, 12);
  for (const [row, pieces] of [7, 5, 3].entries()) { // heaped up in the middle
    for (let i = 0; i < pieces; i++) {
      ctx.fillStyle = (i + row) % 2 ? "#f6cf5f" : "#fffbe8";
      ctx.beginPath();
      ctx.arc(x + THEATRE_COUNTER / 2 + (i - (pieces - 1) / 2) * 2.7, top - 1.8 - row * 2.4, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (lit) {
    for (const [i, out] of [0, 3.5, 7].entries()) {
      const hop = Math.abs(Math.sin(performance.now() / 260 + i * 1.3));
      ctx.fillStyle = "#fffbe8";
      for (const side of out ? [-1, 1] : [1]) {
        ctx.beginPath();
        ctx.arc(x + THEATRE_COUNTER / 2 + side * out, top - 5 - 4 * hop, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = "#8f2339";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 16.5, top - 12.5, 21, 12);
  for (const at of [x + 5, x + 43]) {
    for (const dx of [1, 3, 5]) {
      ctx.fillStyle = dx === 3 ? "#fffbe8" : "#f6cf5f";
      ctx.beginPath();
      ctx.arc(at + dx, top - 7 - (dx === 3 ? 1 : 0), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 ? "#fff1d6" : "#c43a4b";
      ctx.fillRect(at + i * 2, top - 6, 2, 6);
    }
  }
}

// Tickets: a booth the size of the popcorn case. While the foyer's `lit` its
// window is bright, with somebody at it; otherwise the blind is down, with the times of
// the showings on it.
function drawTicketDesk(x, floorY, lit) {
  drawTheatreCounter(x, floorY);
  const top = floorY - 11;
  const middle = x + THEATRE_COUNTER / 2;
  ctx.fillStyle = "#c43a4b";
  ctx.fillRect(x + 9, top - 15, 36, 3);
  ctx.fillStyle = lit ? "#ffe3a0" : "#5a2733";
  ctx.fillRect(x + 10, top - 12, 34, 12);
  if (lit) {
    ctx.fillStyle = "#8f2339"; // their waistcoat
    ctx.fillRect(middle - 3, top - 5, 6, 5);
    ctx.fillStyle = "#f2d2b0";
    ctx.beginPath();
    ctx.arc(middle, top - 7.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) { // a roll of tickets either side
      ctx.fillStyle = "#35b39c";
      ctx.beginPath();
      ctx.arc(middle + side * 11, top - 3, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe3a0";
      ctx.beginPath();
      ctx.arc(middle + side * 11, top - 3, 1, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = "#fff1d6";
  ctx.fillRect(x + 11.5, top - 10.5, 31, 9);
  ctx.fillStyle = "#8f2339";
  ctx.font = "bold 7px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(SHOWING_HOURS.map((hour) => MovieTheatres.timeLabel(hour * 60).slice(0, -2)).join(" · "), middle, top - 5.5, 29);
}

// Its name, in a frame of bulbs that twinkle in turn.
function drawTheatreSign(middle, top) {
  const width = 126;
  const height = 13;
  const left = middle - width / 2;
  ctx.fillStyle = THEATRE_GOLD;
  ctx.fillRect(left, top, width, height);
  ctx.fillStyle = "#3a1220";
  ctx.fillRect(left + 3, top + 2.5, width - 6, height - 5);
  ctx.fillStyle = "#ffe9a8";
  ctx.font = "bold 9px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("MOVIE THEATRE", middle, top + height / 2 + 0.5, width - 10);
  const step = Math.floor(performance.now() / 400);
  for (let i = 0; i <= 20; i++) {
    const x = left + 3 + i * 6;
    for (const y of [top + 1.3, top + height - 1.3]) {
      // Counted from the middle, so both halves twinkle alike.
      ctx.fillStyle = (Math.abs(i - 10) + step) % 3 ? "#fffbe0" : "#b07f2c";
      ctx.beginPath();
      ctx.arc(x, y, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Inside a Makers' Common Room: a pinboard on the wall with notes all over
// it, comfy chairs under it, and a kettle and mugs on a counter.
function drawCommonRoom(box) {
  const floorY = box.bottom - 1;
  const counter = box.left + 8;
  ctx.fillStyle = "#7c5a3c";
  ctx.fillRect(counter, floorY - 9, 62, 9);
  ctx.fillStyle = "#e9dfcb";
  ctx.fillRect(counter - 2, floorY - 11, 66, 2);
  // The kettle: a round body with a spout and a handle over the top.
  ctx.fillStyle = "#c0392b";
  ctx.beginPath();
  ctx.arc(counter + 16, floorY - 11, 7, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(counter + 21, floorY - 12);
  ctx.lineTo(counter + 28, floorY - 17);
  ctx.lineTo(counter + 22, floorY - 15);
  ctx.fill();
  ctx.strokeStyle = "#3a2a20";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(counter + 16, floorY - 16, 4, Math.PI, 0);
  ctx.stroke();
  drawSteam(counter + 30, floorY - 17);
  for (const [i, mug] of ["#4f7cac", "#f0c040", "#7a9e5b"].entries()) {
    ctx.fillStyle = mug;
    ctx.fillRect(counter + 37 + i * 8, floorY - 15, 5, 4);
  }

  const board = box.left + box.width * 0.42;
  ctx.fillStyle = "#8a6242";
  ctx.fillRect(board, box.top + 15, 62, 13);
  ctx.fillStyle = "#d9b380";
  ctx.fillRect(board + 1.5, box.top + 16.5, 59, 10);
  const notes = ["#ffffff", "#ffe27a", "#f4a6c0", "#a9d6f5", "#ffffff", "#b8e0a0"];
  notes.forEach((note, i) => {
    const y = box.top + 18 + (i % 2) * 2;
    ctx.fillStyle = note;
    ctx.fillRect(board + 5 + i * 9, y, 6, 6);
    ctx.fillStyle = "#c0392b";
    ctx.fillRect(board + 7 + i * 9, y, 2, 1.5); // its pin
  });

  drawSofa(box.right - 88, floorY, 24, "#3f7f86");
  drawSofa(box.right - 52, floorY, 24, "#d08a3c");
  ctx.fillStyle = "#7c5a3c"; // a little table at the end
  ctx.fillRect(box.right - 22, floorY - 8, 13, 2);
  ctx.fillRect(box.right - 17, floorY - 6, 3, 6);
}

// A sofa, or a comfy chair if it's short: a back, a seat and two fat arms.
function drawSofa(x, floorY, width, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 3, floorY - 15, width - 6, 9);
  ctx.fillRect(x, floorY - 11, 5, 9);
  ctx.fillRect(x + width - 5, floorY - 11, 5, 9);
  ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
  ctx.fillRect(x + 5, floorY - 7, width - 10, 2); // the cushions catch the light
  ctx.fillStyle = color;
  ctx.fillRect(x + 5, floorY - 5, width - 10, 3);
  ctx.fillStyle = "#3a2a20";
  ctx.fillRect(x + 3, floorY - 2, 2, 2);
  ctx.fillRect(x + width - 5, floorY - 2, 2, 2);
}

// A wisp of steam, swaying.
function drawSteam(x, y) {
  const sway = 1.5 * Math.sin(performance.now() / 400 + x);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + sway * 2, y - 3, x, y - 6);
  ctx.stroke();
}

// The clinic's badge: a teal heart with a white pulse.
function drawHeart(x, y, size) {
  ctx.fillStyle = "#1f8f7c";
  ctx.beginPath();
  ctx.moveTo(x, y + size);
  ctx.bezierCurveTo(x - size * 1.9, y - size * 0.2, x - size * 0.9, y - size * 1.3, x, y - size * 0.4);
  ctx.bezierCurveTo(x + size * 0.9, y - size * 1.3, x + size * 1.9, y - size * 0.2, x, y + size);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - size * 0.9, y);
  ctx.lineTo(x - size * 0.3, y);
  ctx.lineTo(x, y - size * 0.5);
  ctx.lineTo(x + size * 0.3, y + size * 0.4);
  ctx.lineTo(x + size * 0.5, y);
  ctx.lineTo(x + size * 0.9, y);
  ctx.stroke();
}

// The rent level a room's tag shows: the terms its people hold (a condo's
// owners, the level they bought at; a hotel room's guests, the level they
// booked at), or else the room's own level for its next tenants.
function heldRentLevel(room) {
  if (!hasRentLevel(room)) return "normal";
  const holding = room.type === "condo" ? room.status === "occupied" : isHotel(room) && room.status !== "vacant";
  if (!holding) return rentLevel(room);
  const kept = room.type === "condo" ? room.soldAtLevel : room.stayLevel;
  return RENT_LEVELS[kept] ? kept : "normal";
}

// "-20%" in the bottom corner of a room let at Low rent, and so on.
function drawRentTag(box, factor) {
  const percent = Math.round((factor - 1) * 100);
  const text = `${percent > 0 ? "+" : "−"}${Math.abs(percent)}%`;
  ctx.font = "bold 9px sans-serif";
  const width = ctx.measureText(text).width + 6;
  const left = box.right - width - 3;
  const top = box.bottom - 13;
  ctx.fillStyle = percent > 0 ? "#b5452f" : "#2f7a4a";
  ctx.fillRect(left, top, width, 11);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + width / 2, top + 6);
}

// Decorations are drawn as what they are, on the floor's own background:
// a planter strip's bushes, a planter, a bench, a mural, a fountain.
function drawDecoration(room, box) {
  const type = ROOM_TYPES[room.type];
  const floorY = box.bottom - 2;
  const tile = box.width / roomWidth(room);
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.left, box.top, box.width, box.height);
  ctx.clip();
  if (room.type === "planterStrip" || room.type === "planter") {
    // A box of soil with a bush (or a row of them) in it.
    const tall = room.type === "planter" ? 0.75 : 0.5;
    ctx.fillStyle = "#8a6a4a";
    ctx.fillRect(box.left + 1, floorY - 7, box.width - 2, 7);
    ctx.fillStyle = type.color;
    const bushes = room.type === "planter" ? 1 : roomWidth(room);
    const step = box.width / bushes;
    for (let i = 0; i < bushes; i++) {
      const cx = box.left + step * (i + 0.5);
      const r = Math.min(step * 0.45, box.height * tall * 0.5);
      ctx.beginPath();
      ctx.arc(cx, floorY - 7 - r * 0.8, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (room.type === "bench") {
    ctx.fillStyle = type.color;
    ctx.fillRect(box.left + tile * 0.4, floorY - 11, box.width - tile * 0.8, 4); // seat
    ctx.fillRect(box.left + tile * 0.4, floorY - 19, box.width - tile * 0.8, 3); // back
    ctx.fillStyle = "#5a4a3a";
    ctx.fillRect(box.left + tile * 0.6, floorY - 7, 3, 7); // legs
    ctx.fillRect(box.right - tile * 0.6 - 3, floorY - 7, 3, 7);
  } else if (room.type === "mural") {
    // Bands of colour on the back wall.
    const colours = ["#d98bb0", "#f2c48d", "#8cc7e8", "#9fd18f", "#c9a0dc"];
    const band = (box.width - 4) / colours.length;
    colours.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(box.left + 2 + i * band, box.top + 4, band, box.height - 8);
    });
    ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
    ctx.strokeRect(box.left + 2, box.top + 4, box.width - 4, box.height - 8);
  } else if (room.type === "fountain") {
    ctx.fillStyle = "#b9b4a8";
    ctx.fillRect(box.left + tile, floorY - 8, box.width - 2 * tile, 8); // basin
    ctx.fillStyle = type.color;
    ctx.fillRect(box.left + tile + 2, floorY - 7, box.width - 2 * tile - 4, 4); // water
    ctx.fillRect(box.left + box.width / 2 - 1.5, box.top + 8, 3, floorY - 8 - box.top - 8); // spout
    ctx.strokeStyle = type.color;
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(box.left + box.width / 2, box.top + 8);
      ctx.quadraticCurveTo(box.left + box.width / 2 + side * tile * 1.5, box.top + 2, box.left + box.width / 2 + side * tile * 2.5, floorY - 8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// A Makers' Market while it's on: bunting along the lobby, a banner over each
// piece of it (in its widest gap between shafts), and stalls wherever there's open lobby between the shafts
// (Market.stallsAlong), each with a striped awning and one craft's goods. The
// crafts take turns along the row. People stand in front, so the goods sit
// high on the counter and some hang from the awning.
const BUNTING_COLORS = ["#d9534f", "#f2c230", "#3f8fb0", "#7fb069", "#b06fc0"];
const STALL_COLORS = { sewing: "#8f5bb5", pottery: "#c2683a", woodwork: "#4f7f46", jewellery: "#2f7f9e" };
const STALL_CREAM = "#fff6e0";

function drawMarket(w, h) {
  if (!Market.isOpen()) return;
  const { from, to, crafts } = Market.running;
  const top = Camera.worldToScreenY(Grid.floorToY(1));
  const bottom = Camera.worldToScreenY(Grid.floorToY(0));
  if (bottom < 0 || top > h) return;
  const toX = (tile) => Camera.worldToScreenX(Grid.tileToX(tile));

  for (let tile = from; tile < to; tile++) {
    const x = toX(tile);
    if (x + Grid.TILE_SIZE < 0 || x > w || !Market.isLobby(tile)) continue;
    drawBunting(x, top + 1, tile);
  }
  if (crafts.length) Market.stallsAlong(Market.running).forEach((tile, i) => {
    const x = toX(tile);
    const width = STALL_TILES * Grid.TILE_SIZE;
    if (x + width < 0 || x > w) return;
    drawStall(x, top, bottom, width, crafts[i % crafts.length]);
  });
  for (const room of World.rooms) {
    if (room.type !== "lobby" || room.tileStart >= to || room.tileStart + roomWidth(room) <= from) continue;
    const open = Market.widestOpen({ from: room.tileStart, to: room.tileStart + roomWidth(room) });
    if (!open || (open.to - open.from) * Grid.TILE_SIZE < 90) continue;
    const x = toX((open.from + open.to) / 2);
    if (x + 42 < 0 || x - 42 > w) continue;
    ctx.fillStyle = "#7a2e3a";
    ctx.fillRect(x - 42, top + 1, 84, 11);
    ctx.fillStyle = STALL_CREAM;
    ctx.font = "bold 9px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Makers' Market", x, top + 7);
  }
}

// One tile's worth of bunting: a sagging string with three little flags.
function drawBunting(x, y, tile) {
  const sag = (t) => y + 4 * t * (1 - t) * 3;
  ctx.strokeStyle = "#6b5b4a";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + Grid.TILE_SIZE / 2, y + 6, x + Grid.TILE_SIZE, y);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const t = (i + 0.5) / 3;
    const middle = x + t * Grid.TILE_SIZE;
    ctx.fillStyle = BUNTING_COLORS[(((tile * 3 + i) % 5) + 5) % 5];
    ctx.beginPath();
    ctx.moveTo(middle - 3, sag(t));
    ctx.lineTo(middle + 3, sag(t));
    ctx.lineTo(middle, sag(t) + 6);
    ctx.fill();
  }
}

// A stall: two posts, a counter with a cloth over it, goods on top, and an
// awning in stripes with a scalloped edge.
function drawStall(x, top, bottom, width, craft) {
  const color = STALL_COLORS[craft];
  const counter = bottom - 8;
  const awning = top + 10;
  ctx.fillStyle = "rgba(60, 40, 20, 0.16)"; // the shade under the awning
  ctx.fillRect(x + 3, awning, width - 6, counter - awning);
  ctx.fillStyle = "#7d5a3a";
  ctx.fillRect(x + 2, awning, 2, bottom - awning);
  ctx.fillRect(x + width - 4, awning, 2, bottom - awning);
  ctx.fillStyle = STALL_CREAM;
  ctx.fillRect(x + 1, counter, width - 2, bottom - counter);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, counter + 3, width - 2, 2);
  ctx.fillStyle = "#a67c52";
  ctx.fillRect(x, counter - 1, width, 2);
  STALL_GOODS[craft](x, counter - 1, width);
  const stripes = 9;
  const stripe = width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? STALL_CREAM : color;
    ctx.beginPath();
    ctx.rect(x + i * stripe, awning - 1, stripe + 0.3, 4);
    ctx.arc(x + (i + 0.5) * stripe, awning + 3, stripe / 2, 0, Math.PI);
    ctx.fill();
  }
}

// What's on each craft's counter (whose top is at `y`).
const STALL_GOODS = {
  // Folded cloth in a pile, a row of thread and a quilt hung up at the back.
  sewing(x, y, width) {
    for (const [i, color] of ["#e58fb1", "#f4d35e", "#7ec4cf"].entries()) {
      ctx.fillStyle = color;
      ctx.fillRect(x + 8, y - 3 * (i + 1), 14, 3);
    }
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = ["#c0392b", "#fff6e0", "#2e7d6b", "#fff6e0", "#c0392b", "#fff6e0"][i];
      ctx.fillRect(x + 29 + (i % 3) * 5, y - 10 + Math.floor(i / 3) * 5, 5, 5);
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = BUNTING_COLORS[i];
      ctx.fillRect(x + width - 22 + i * 4, y - 5, 3, 5);
    }
  },
  // A tall vase, a round pot, bowls and a mug.
  pottery(x, y, width) {
    const pot = (at, halfWidth, height, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(at, y - height / 2, halfWidth, height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(at - halfWidth * 0.5, y - height - 1, halfWidth, 2);
      ctx.fillRect(at - halfWidth * 0.6, y - 1, halfWidth * 1.2, 1);
    };
    pot(x + 12, 4, 10, "#b5542f");
    pot(x + 23, 5, 7, "#3f8fb0");
    pot(x + width - 12, 5, 8, "#8a5a3c");
    for (const [at, color] of [[x + 37, "#e0a458"], [x + 49, "#6a9f86"]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(at, y - 5, 5, 0, Math.PI);
      ctx.fill();
    }
  },
  // A bird house, a toy boat, a stool and spoons in a jar.
  woodwork(x, y, width) {
    ctx.fillStyle = "#c48a52";
    ctx.fillRect(x + 9, y - 6, 9, 6);
    ctx.fillStyle = "#8b3f2b";
    ctx.beginPath();
    ctx.moveTo(x + 7, y - 6);
    ctx.lineTo(x + 13.5, y - 11);
    ctx.lineTo(x + 20, y - 6);
    ctx.fill();
    ctx.fillStyle = "#3a2415";
    ctx.fillRect(x + 12, y - 4, 3, 3);
    ctx.fillStyle = "#8b5e34";
    ctx.beginPath(); // the boat's hull
    ctx.moveTo(x + 26, y - 4);
    ctx.lineTo(x + 40, y - 4);
    ctx.lineTo(x + 37, y);
    ctx.lineTo(x + 29, y);
    ctx.fill();
    ctx.fillStyle = "#fffdf5";
    ctx.beginPath();
    ctx.moveTo(x + 33, y - 11);
    ctx.lineTo(x + 39, y - 5);
    ctx.lineTo(x + 33, y - 5);
    ctx.fill();
    ctx.fillStyle = "#a86f3d";
    ctx.fillRect(x + 45, y - 7, 9, 2);
    ctx.fillRect(x + 46, y - 5, 2, 5);
    ctx.fillRect(x + 51, y - 5, 2, 5);
    for (let i = 0; i < 3; i++) ctx.fillRect(x + width - 12 + i * 2.5, y - 10 + (i % 2), 1.5, 8);
    ctx.fillStyle = "#d8c9a3";
    ctx.fillRect(x + width - 13, y - 5, 8, 5);
  },
  // Necklaces on stands, and a tray of rings with bright stones.
  jewellery(x, y, width) {
    for (const [at, gem] of [[x + 13, "#e0567a"], [x + width - 14, "#39b58a"]]) {
      ctx.fillStyle = "#3b2f4a";
      ctx.beginPath(); // the stand
      ctx.moveTo(at - 5, y);
      ctx.lineTo(at - 2, y - 11);
      ctx.lineTo(at + 2, y - 11);
      ctx.lineTo(at + 5, y);
      ctx.fill();
      ctx.strokeStyle = "#ffd54a";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(at, y - 9, 3.5, 0, Math.PI);
      ctx.stroke();
      ctx.fillStyle = gem;
      ctx.fillRect(at - 1.5, y - 6, 3, 3);
    }
    ctx.fillStyle = "#3b2f4a";
    ctx.fillRect(x + 23, y - 3, 26, 3);
    for (let i = 0; i < 4; i++) {
      const at = x + 27 + i * 6;
      ctx.fillStyle = ["#7ec4ff", "#ff6f61", "#c9a0ff", "#7dffa0"][i];
      ctx.beginPath();
      ctx.moveTo(at, y - 9);
      ctx.lineTo(at + 2.5, y - 6);
      ctx.lineTo(at, y - 3);
      ctx.lineTo(at - 2.5, y - 6);
      ctx.fill();
    }
  },
};

// Screen rectangle covering tiles [tileStart, tileEnd] on every floor from
// floorBottom to floorTop. Shared by transit, previews and anything else
// that spans a block of the grid.
function areaScreenBox(floorBottom, floorTop, tileStart, tileEnd) {
  const left = Camera.worldToScreenX(Grid.tileToX(tileStart));
  const right = Camera.worldToScreenX(Grid.tileToX(tileEnd + 1));
  const top = Camera.worldToScreenY(Grid.floorToY(floorTop + 1));
  const bottom = Camera.worldToScreenY(Grid.floorToY(floorBottom));
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

function drawTransit(w, h) {
  for (const t of World.transit) {
    const width = TRANSIT_TYPES[t.kind].width;
    // Stairs are one floor tall: the flight climbs within the floor it
    // starts on and lets people off on the floor above.
    const top = t.kind === "stairs" ? t.floorBottom : t.floorTop;
    const box = areaScreenBox(t.floorBottom, top, t.tileStart, t.tileStart + width - 1);
    if (box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) continue;
    if (t.kind === "stairs") drawStairs(box);
    else drawElevator(t, box);
  }
}

// A pair of brass doors across an express shaft, on a floor it stops at.
function drawExpressDoors(box, floor) {
  const top = Camera.worldToScreenY(Grid.floorToY(floor + 1)) + 5;
  const height = Grid.FLOOR_HEIGHT - 6;
  const middle = box.left + box.width / 2;
  ctx.fillStyle = "#c9a24b";
  ctx.fillRect(box.left + 8, top, box.width - 16, height);
  ctx.strokeStyle = "#5d4715";
  ctx.lineWidth = 1;
  ctx.strokeRect(box.left + 8, top, box.width - 16, height);
  ctx.beginPath();
  ctx.moveTo(middle, top);
  ctx.lineTo(middle, top + height);
  ctx.stroke();
}

// A light block with a zigzag of steps running from bottom-left to top-right.
function drawStairs(box) {
  ctx.fillStyle = "rgba(235, 235, 235, 0.95)";
  ctx.fillRect(box.left, box.top, box.width, box.height);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(box.left, box.top, box.width, box.height);

  const steps = 6;
  ctx.strokeStyle = "#7a7a7a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(box.left + 4, box.bottom - 2);
  for (let i = 0; i < steps; i++) {
    const x = box.left + 4 + ((box.width - 8) * (i + 1)) / steps;
    const y = box.bottom - 2 - ((box.height - 4) * (i + 1)) / steps;
    ctx.lineTo(x, box.bottom - 2 - ((box.height - 4) * i) / steps);
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}

// A dark shaft with a mark at each floor, and the car wherever it is now.
// A staff lift's shaft is brown and an express elevator's blue, so they
// stand out from the ordinary ones. An express shaft has doors drawn on the
// floors its car stops at, and nothing on those it passes.
function drawElevator(t, box) {
  const type = TRANSIT_TYPES[t.kind];
  ctx.fillStyle = type.staffOnly ? "#6b5646" : type.lobbyStopsOnly ? "#34506e" : "#4f555c";
  ctx.fillRect(box.left, box.top, box.width, box.height);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 1;
  for (let floor = t.floorBottom; floor <= t.floorTop + 1; floor++) {
    const y = Camera.worldToScreenY(Grid.floorToY(floor));
    ctx.beginPath();
    ctx.moveTo(box.left, y);
    ctx.lineTo(box.right, y);
    ctx.stroke();
  }

  if (type.lobbyStopsOnly) for (const floor of World.stopFloors(t)) drawExpressDoors(box, floor);

  const car = Elevators.cars.get(t.id);
  if (!car) return;
  const carTop = Camera.worldToScreenY(Grid.floorToY(car.floor + 1)) + 3;
  ctx.fillStyle = car.state === "doors" ? "#fff3c4" : "#d9d9d9";
  ctx.fillRect(box.left + 3, carTop, box.width - 6, Grid.FLOOR_HEIGHT - 6);
  ctx.strokeStyle = "#2b2b2b";
  ctx.strokeRect(box.left + 3, carTop, box.width - 6, Grid.FLOOR_HEIGHT - 6);
}

// Stress colours, as in SimTower: black when calm, pink when stressed,
// red when they're thinking of leaving.
const STRESS_COLORS = { calm: "#1e1e1e", pink: "#e8609e", red: "#d62828" };

// Somebody: a body and a head, standing on `feet`.
function drawFigure(x, feet, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2, feet - 9, 4, 9);
  ctx.beginPath();
  ctx.arc(x, feet - 12, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

// Little stick figures: a body and a head, standing on whatever floor
// they're on (fractional while riding or climbing). Riders are drawn inside
// their car rather than at their own x, so a full car looks full.
function drawPeople(w, h) {
  const riderX = new Map();
  for (const car of Elevators.cars.values()) {
    // Close enough together that a full car's riders all fit inside it.
    const type = TRANSIT_TYPES[car.transit.kind];
    const apart = Math.min(0.4, (type.width - 1.2) / (type.capacity - 1));
    car.riders.forEach((rider, i) => riderX.set(rider.person, car.transit.tileStart + 0.6 + i * apart));
  }

  for (const person of People.list) {
    if (person.state === "offsite" || MovieTheatres.isInside(person)) continue; // (drawMovieTheatre has those at a film)
    const tileX = riderX.get(person) ?? person.x;
    const x = Camera.worldToScreenX(Grid.tileToX(tileX));
    const feet = Camera.worldToScreenY(Grid.floorToY(person.floor)) - 3;
    if (x < -10 || x > w + 10 || feet < -20 || feet > h + 20) continue;

    drawFigure(x, feet, STRESS_COLORS[Stress.band(person.stress)]);

    // A shopper who bought something carries a bag out (and to a Snack
    // Bar, if they stop for a snack on the way).
    if (person.role === "shopper" && ((person.bought > 0 && person.room.type === "shop") || person.hasBag)) {
      ctx.fillStyle = "#e07a2f";
      ctx.fillRect(x + 2, feet - 6, 4, 4);
    }

    // A housekeeper on a job carries a bucket.
    if (person.role === "housekeeper" && person.job) {
      ctx.fillStyle = "#3aa3c9";
      ctx.fillRect(x + 2, feet - 4, 4, 4);
    }

    // A guard on the way to an incident carries an extinguisher (or a wrench
    // for a burst pipe, a yellow toolbox for a workshop accident, or a crank to
    // wind a stuck elevator), under a blue light that flashes, so they can be found in a crowd or a car.
    if (Incidents.isResponder(person)) {
      const { kind } = Incidents.current;
      ctx.fillStyle = kind === "burstPipe" ? "#8b959e" : kind === "workshopAccident" ? "#ffc400" : kind === "stuckElevator" ? "#8b54d6" : "#d62828";
      if (kind === "workshopAccident") {
        ctx.fillRect(x + 2, feet - 6, 8, 5);
        ctx.fillRect(x + 4, feet - 8, 4, 2); // its handle
      } else if (kind === "burstPipe") {
        ctx.fillRect(x + 3, feet - 9, 2, 8);
        ctx.fillRect(x + 1, feet - 11, 2, 4); // its jaws
        ctx.fillRect(x + 5, feet - 11, 2, 4);
      } else if (kind === "stuckElevator") {
        ctx.fillRect(x + 2, feet - 10, 3, 7); // its arm...
        ctx.fillRect(x + 2, feet - 5, 7, 3);
        ctx.fillRect(x + 7, feet - 5, 3, 6); // ...and its handle
      } else ctx.fillRect(x + 2, feet - 8, 4, 7);
      const flash = Math.floor(performance.now() / 250) % 2 === 0;
      ctx.fillStyle = flash ? "#2f7bff" : "#bcd6ff";
      ctx.beginPath();
      ctx.arc(x, feet - 19, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#2f7bff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, feet - 8, 14, 0, Math.PI * 2);
      ctx.stroke();
    }

    // A clinic's doctor and nurses wear a teal tabard. A nurse on a house
    // call carries a bag, under the clinic's heart.
    if (person.role === "medic") {
      ctx.fillStyle = "#35b39c";
      ctx.fillRect(x - 2, feet - 9, 4, 5);
      if (person.patient) {
        ctx.fillStyle = "#1f8f7c";
        ctx.fillRect(x + 2, feet - 5, 5, 4);
        drawHeart(x, feet - 20, 5);
      }
    }

    // Someone hurt has an arm in a sling.
    if (Stress.isHurt(person)) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x - 3, feet - 7, 6, 3);
    }

    // A hotel guest wheels a suitcase in when they check in, and out again
    // when they leave.
    if (person.role === "guest" && (!person.arrived || person.movingOut)) {
      ctx.fillStyle = "#3b5b92";
      ctx.fillRect(x + 3, feet - 7, 4, 7);
    }
  }
}

// Money labels ("+$1,600", "Sold +$30,000", "-$1,000") drift up from where
// the money came from, and fade out.
const POPUP_MS = 2500;
const POPUP_RISE_PX = 24;

function drawMoneyPopups(w, h) {
  const now = performance.now();
  Economy.popups = Economy.popups.filter((p) => now - p.bornAt < POPUP_MS);

  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const p of Economy.popups) {
    const age = (now - p.bornAt) / POPUP_MS;
    const x = Camera.worldToScreenX(Grid.tileToX(p.x));
    const y = Camera.worldToScreenY(Grid.floorToY(p.floor + 1)) - 6 - age * POPUP_RISE_PX;
    if (x < -60 || x > w + 60 || y < -20 || y > h + 20) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillText(p.text, x + 1, y + 1);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, x, y);
  }
  ctx.globalAlpha = 1;
}

// What an empty room's sign says: condos are sold, studios rented, a shop
// is waiting for someone to run it, a hotel room for its next guests, and
// a service room for its staff.
function vacantLabel(type) {
  if (type.salePrice) return "For sale";
  if (type.role === "guest") return "Vacancy";
  if (type.role === "shopkeeper") return "Vacant";
  if (isStaffRole(type.role)) return "Hiring";
  return "For rent";
}

// Hovering a Security office, or holding the Security tool, shades the
// floors it protects (its own and `reach` above and below): every
// office's, and the one about to be placed. The same goes for a Residents'
// Lounge and a Makers' Common Room, each in a colour of its own.
const COVERAGE_COLORS = {
  security: "rgba(90, 140, 230, 0.12)", lounge: "rgba(240, 130, 60, 0.18)", commonRoom: "rgba(150, 200, 40, 0.18)", roofGarden: "rgba(230, 110, 170, 0.16)",
};

function drawFloorCoverage(w, h) {
  const hovered = Pointer.floor !== null && World.roomAt(Pointer.floor, Pointer.tile);
  let typeKey = Tool.current;
  let floors = [];
  if (COVERAGE_COLORS[typeKey]) {
    floors = World.rooms.filter((room) => room.type === typeKey).map((room) => room.floor);
    if (Pointer.floor !== null) floors.push(Pointer.floor);
  } else if (hovered && COVERAGE_COLORS[hovered.type]) {
    typeKey = hovered.type;
    floors = [hovered.floor];
  }
  if (!floors.length) return;
  const { reach, openSky } = ROOM_TYPES[typeKey];
  const covered = new Set();
  for (const floor of floors) {
    // A Rooftop Garden only reaches downwards, and not from where it can't go.
    if (openSky) {
      if (floor === World.height() - 1) for (const f of RooftopGarden.floorsReached(floor)) covered.add(f);
    } else for (let f = floor - reach; f <= floor + reach; f++) covered.add(f);
  }
  ctx.fillStyle = COVERAGE_COLORS[typeKey];
  for (const floor of covered) {
    const top = Camera.worldToScreenY(Grid.floorToY(floor + 1));
    const bottom = Camera.worldToScreenY(Grid.floorToY(floor));
    if (bottom < 0 || top > h) continue;
    ctx.fillRect(0, top, w, bottom - top);
  }
}

// The same for a Clinic's house calls, which also only go so far along each
// floor.
function drawClinicCoverage(w, h) {
  const hovered = Pointer.floor !== null && World.roomAt(Pointer.floor, Pointer.tile);
  let clinics = [];
  if (Tool.current === "clinic") {
    clinics = World.rooms.filter((room) => room.type === "clinic");
    if (Pointer.floor !== null) clinics.push({ type: "clinic", floor: Pointer.floor, tileStart: Pointer.tile });
  } else if (hovered && hovered.type === "clinic") {
    clinics = [hovered];
  }
  const { reach, reachTiles } = ROOM_TYPES.clinic;
  for (const clinic of clinics) {
    const box = areaScreenBox(clinic.floor - reach, clinic.floor + reach, clinic.tileStart - reachTiles, clinic.tileStart + roomWidth(clinic) + reachTiles - 1);
    if (box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) continue;
    ctx.fillStyle = "rgba(53, 179, 156, 0.14)";
    ctx.fillRect(box.left, box.top, box.width, box.height);
    ctx.strokeStyle = "rgba(53, 179, 156, 0.7)";
    ctx.lineWidth = 1;
    ctx.strokeRect(box.left, box.top, box.width, box.height);
  }
}

// A car park's spaces, marked along its floor, and a car in each one
// that's taken, in one of a few colours (by driver, or by condo in a car
// park for residents, so it stays put).
const CAR_COLORS = ["#c94444", "#3b6fb6", "#e0c341", "#f4f4f4", "#3a3a3a", "#4f9a5b"];

function drawParkedCars(room, box) {
  const spaces = parkingSpaces(room);
  const spaceWidth = box.width / spaces;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
  ctx.lineWidth = 1;
  for (let i = 1; i < spaces; i++) {
    const x = box.left + i * spaceWidth;
    ctx.beginPath();
    ctx.moveTo(x, box.bottom - 9);
    ctx.lineTo(x, box.bottom);
    ctx.stroke();
  }
  const cars = Parking.drivers(room).map((driver) => ({ space: driver.space, owner: driver.id }));
  if (room.forResidents) {
    for (const [condo, spot] of Parking.residentSpaces()) if (spot.carPark === room) cars.push({ space: spot.space, owner: condo.id });
  }
  for (const { space, owner } of cars) {
    const left = box.left + space * spaceWidth + 2;
    const width = spaceWidth - 4;
    ctx.fillStyle = CAR_COLORS[owner % CAR_COLORS.length];
    ctx.fillRect(left, box.bottom - 10, width, 6); // body
    ctx.fillRect(left + width * 0.2, box.bottom - 14, width * 0.6, 4); // cabin
    ctx.fillStyle = "#1e1e1e";
    ctx.fillRect(left + 1, box.bottom - 4, 3, 3); // wheels
    ctx.fillRect(left + width - 4, box.bottom - 4, 3, 3);
  }
}

function roomScreenBox(room) {
  const tileEnd = room.tileStart + roomWidth(room) - 1;
  const left = Camera.worldToScreenX(Grid.tileToX(room.tileStart));
  const right = Camera.worldToScreenX(Grid.tileToX(tileEnd + 1));
  const top = Camera.worldToScreenY(Grid.floorToY(topFloor(room) + 1));
  const bottom = Camera.worldToScreenY(Grid.floorToY(room.floor));
  return { left, right, top, bottom, width: right - left, height: bottom - top };
}

// What the currently selected tool would do at the mouse's current
// position, colored green if it's a legal move and red if it isn't — so you
// find out a placement is invalid before you click, not after.
function drawHoverPreview(w, h) {
  Pointer.buildCheck = null; // set below by the tools that can be refused
  Pointer.buildNote = null; // a line about what the click would do, if worth saying
  if (Pointer.tile === null || Pointer.floor === null) return;

  if (Tool.current === "floor") {
    const floor = Pointer.dragging ? Pointer.dragStartFloor : Pointer.floor;
    const start = Pointer.dragging ? Math.min(Pointer.dragStartTile, Pointer.tile) : Pointer.tile;
    const end = Pointer.dragging ? Math.max(Pointer.dragStartTile, Pointer.tile) : Pointer.tile;
    const check = World.canBuildFloorRun(floor, start, end);
    Pointer.buildCheck = check;
    const dug = check.ok && floor < 0 ? check.cost / DIG_COST_PER_TILE : 0;
    if (dug > 0) Pointer.buildNote = `Dig ${dug} tile${dug === 1 ? "" : "s"} of basement: ${World.formatMoney(check.cost)}`;
    drawAreaPreview(floor, floor, start, end, check.ok);
    return;
  }

  if (Tool.current === "demolish") {
    const onTop = World.transitAt(Pointer.floor, Pointer.tile) || World.roomAt(Pointer.floor, Pointer.tile);
    const landing = !onTop && World.stairsLandingAt(Pointer.floor, Pointer.tile);
    if (landing) Pointer.buildCheck = { ok: false, reason: "Stairs land here: demolish the stairs first" };
    const hasTarget = onTop || (!landing && World.isFloorBuilt(Pointer.floor, Pointer.tile));
    // A room more than one floor tall is shown whole, since it all goes.
    if (onTop && roomFloors(onTop) > 1) drawAreaPreview(onTop.floor, topFloor(onTop), onTop.tileStart, onTop.tileStart + roomWidth(onTop) - 1, true);
    else drawAreaPreview(Pointer.floor, Pointer.floor, Pointer.tile, Pointer.tile, !!hasTarget);
    return;
  }

  if (Tool.current === "stairs") {
    const width = TRANSIT_TYPES.stairs.width;
    const tile = stairsTileAt(Pointer.floor, Pointer.tile);
    const check = World.canPlaceTransit("stairs", tile, Pointer.floor, Pointer.floor + 1);
    Pointer.buildCheck = check;
    drawAreaPreview(Pointer.floor, Pointer.floor, tile, tile + width - 1, check.ok);
    return;
  }

  if (LIFT_TOOLS.includes(Tool.current)) {
    const width = TRANSIT_TYPES[Tool.current].width;
    const plan = elevatorPlan();
    const check = elevatorPlanCheck(plan);
    Pointer.buildCheck = check;
    const type = TRANSIT_TYPES[Tool.current];
    if (plan.extend && check.ok) {
      Pointer.buildNote = `Extend ${type.name.toLowerCase()} to ${floorLabel(plan.bottom)}–${floorLabel(plan.top)}: ${World.formatMoney(check.cost)}`;
    }
    // An express elevator says where it would stop before it's paid for.
    if (type.lobbyStopsOnly && check.ok) {
      const what = Pointer.buildNote || `${type.name} ${floorLabel(plan.bottom)}–${floorLabel(plan.top)}: ${World.formatMoney(transitCost(plan.kind, plan.bottom, plan.top))}`;
      Pointer.buildNote = `${what} · ${UI.describeStops(World.stopsFor(plan.kind, plan.tile, plan.bottom, plan.top))}`;
    }
    drawAreaPreview(plan.bottom, plan.top, plan.tile, plan.tile + width - 1, check.ok);
    return;
  }

  const type = ROOM_TYPES[Tool.current];
  if (!type) return;
  // A lobby, sky lobby, car park or planter strip, dragged to size: say what it comes to.
  if (type.sized) {
    const plan = roomRunPlan();
    const check = roomRunCheck(plan);
    Pointer.buildCheck = check;
    if (check.ok) {
      const size = type.bayWidth
        ? `${plan.width / type.bayWidth} bay${plan.width === type.bayWidth ? "" : "s"}, ${(plan.width / type.bayWidth) * type.spacesPerBay} spaces`
        : `${plan.width} tile${plan.width === 1 ? "" : "s"}`;
      Pointer.buildNote = `${type.name}: ${size}, ${World.formatMoney(check.cost)}`;
    }
    drawAreaPreview(plan.floor, plan.floor, plan.tileStart, plan.tileStart + plan.width - 1, check.ok);
    return;
  }
  const check = World.canPlaceRoom(Tool.current, Pointer.floor, Pointer.tile);
  Pointer.buildCheck = check;
  // An amenity says who it would reach before it's paid for.
  if (type.helps && check.ok) {
    const planned = { type: Tool.current, floor: Pointer.floor };
    const { shared } = Amenities.roomsReached(planned);
    Pointer.buildNote = `${type.name}: ${World.formatMoney(type.cost)} · ${Amenities.describeReach(planned)}${shared ? `, ${shared} with one in reach already` : ""}`;
  }
  // A Rooftop Garden says which floors it would reach.
  if (type.openSky && check.ok) {
    Pointer.buildNote = `${type.name}: ${World.formatMoney(type.cost)} · ${RooftopGarden.describeReach({ floor: Pointer.floor })}`;
  }
  // An Arcade says who could come.
  if (Tool.current === "arcade" && check.ok) Pointer.buildNote = Arcades.describePlan({ floor: Pointer.floor, tileStart: Pointer.tile });
  // A Movie Theatre says which floors it takes up, and who could come.
  if (Tool.current === "movieTheatre" && check.ok) Pointer.buildNote = MovieTheatres.describePlan({ floor: Pointer.floor, tileStart: Pointer.tile });
  // A bench says whether anyone would sit on it there.
  if (Tool.current === "bench" && check.ok) {
    Pointer.buildNote = `Bench: ${World.formatMoney(type.cost)} · ${Decorations.benchNote(Pointer.floor, Pointer.tile)}`;
  }
  const tileEnd = Pointer.tile + type.width - 1;
  drawAreaPreview(Pointer.floor, Pointer.floor + (type.floors ?? 1) - 1, Pointer.tile, tileEnd, check.ok);
}

function drawAreaPreview(floorBottom, floorTop, tileStart, tileEnd, valid) {
  const box = areaScreenBox(floorBottom, floorTop, tileStart, tileEnd);
  ctx.fillStyle = valid ? "rgba(80, 200, 120, 0.35)" : "rgba(220, 70, 70, 0.35)";
  ctx.fillRect(box.left, box.top, box.width, box.height);
  ctx.strokeStyle = valid ? "#3ea45c" : "#c94444";
  ctx.lineWidth = 2;
  ctx.strokeRect(box.left, box.top, box.width, box.height);
}

window.addEventListener("resize", resize);
Camera.reset(
  window.innerWidth,
  document.getElementById("topbar").getBoundingClientRect().bottom,
  document.getElementById("toolbar").getBoundingClientRect().top,
);
attachCameraControls(canvas);
attachBuildControls(canvas);
UI.attachToolbar();
UI.attachClockControls();
UI.attachGameOver();
UI.attachBanner();
UI.attachSaveControls();
UI.attachSaveFile();
UI.attachRoomPanel();
ArcadeWindow.attach();
UI.showHint(null);
resize();
