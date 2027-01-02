// Below B10 on the screen: draws the dungeon, and turns keys, buttons, clicks and
// taps into choices. The rules are in dungeon.js, and the window around it in
// arcadewindow.js. It borrows `byId` and `disc` from quiltview.js.
//
// Everything the player needs to know or press is ordinary text and buttons, in
// the rows round the picture (index.html). The picture is only for looks, so the
// tower's messages can be shown over it. Clicking a door in it does open it.
//
// It's turn-based: time only moves the animations. For a moment after each choice
// (DUNGEON_PAUSE_MS) the next isn't taken, so a double click or tap can't make a
// choice the player hasn't seen yet. Turning a die over is free of that.
//
// Keys: left and right pick one of the buttons, and Space presses it. In a fight
// they pick a die, up sets it to hit and down to block, and Space fights the
// round (or rolls again, with that picked).
//
// The drawings are on a stage DUNGEON_STAGE units wide and tall, scaled to fit. They
// wobble with the time, never with Math.random, which belongs to the tower.

const DUNGEON_PAUSE_MS = 400; // ...which is also how long the dice tumble
const DUNGEON_FRAME_MS = 70; // how often the picture is drawn while all it does is breathe
const DUNGEON_STAGE = { width: 320, height: 190, floor: 160 };
const DUNGEON_INK = "#2a1a2e";

// Each maker: how they look, and what they're good at in words.
const MAKER_LOOKS = {
  sewing: { skin: "#e8b48c", hair: "#6b2f2a", top: "#c94f72", apron: "#f7dfe6" },
  pottery: { skin: "#8d5a3b", hair: "#241a1a", top: "#3f7f86", apron: "#e0c49a" },
  woodwork: { skin: "#f0c8a4", hair: "#c98a35", top: "#4f7a45", apron: "#a8713f" },
  jewellery: { skin: "#b97f56", hair: "#39304f", top: "#6d55b0", apron: "#d9d2ee" },
};
const MAKER_SKILLS = {
  sewing: ({ patch }) => `Patches up ${countOf(patch, "heart")} after every fight won`,
  pottery: ({ hearts }) => `${hearts} more hearts: ${DUNGEON_HEARTS + hearts}, not ${DUNGEON_HEARTS}`,
  woodwork: ({ harder }) => `First hit of every fight is ${harder} harder`,
  jewellery: ({ richer }) => `${Math.round(richer * 100)}% more from every treasure`,
};

// --- Drawing: small helpers ---

// A filled and outlined shape: pathOf draws it with the canvas's own calls.
function blob(c, fill, pathOf, line = 2) {
  c.beginPath();
  pathOf(c);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.strokeStyle = DUNGEON_INK;
  c.lineWidth = line;
  c.lineJoin = c.lineCap = "round";
  c.stroke();
}
const oval = (x, y, rx, ry, turn = 0) => (c) => c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
const box = (x, y, w, h, r = 2) => (c) => c.roundRect(x, y, w, h, r);
const poly = (...points) => (c) => {
  points.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
};
function stroke(c, color, width, pathOf) {
  c.beginPath();
  pathOf(c);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = "round";
  c.stroke();
}
// A pair of eyes that blink now and then.
function eyes(c, x, y, apart, size, t, { white = "#fff8e0", cross = false } = {}) {
  const shut = t % 4.3 > 4.15;
  for (const side of [-1, 1]) {
    const at = x + side * apart;
    if (shut) stroke(c, DUNGEON_INK, 2, (p) => (p.moveTo(at - size, y), p.lineTo(at + size, y)));
    else {
      blob(c, white, oval(at, y, size, size * 1.1), 1.5);
      c.fillStyle = DUNGEON_INK;
      disc(c, at - size * 0.25, y + size * 0.15, size * 0.48);
    }
    if (cross) stroke(c, DUNGEON_INK, 2.5, (p) => (p.moveTo(at + side * size * 1.2, y - size * 1.7), p.lineTo(at - side * size * 0.8, y - size * 0.9)));
  }
}
function teeth(c, x, y, width, count, size, up = false) {
  for (let i = 0; i < count; i++) {
    const at = x - width / 2 + (width * i) / count;
    blob(c, "#fffbe8", poly([at, y], [at + width / count, y], [at + width / count / 2, y + (up ? -size : size)]), 1);
  }
}

// --- The monsters, each standing on (0, 0), about 90 tall ---

const MONSTER_ART = {
  dustBunny(c, t) {
    const puff = Math.sin(t * 2) * 1.5;
    for (const side of [-1, 1]) blob(c, "#a79fae", oval(side * 12, -66 + puff, 7, 22, side * 0.25));
    c.fillStyle = "#8f8798";
    for (let i = 0; i < 11; i++) disc(c, Math.cos(i * 0.571) * 29, -28 - Math.sin(i * 0.571) * (24 + puff), 11);
    blob(c, "#b9b1c0", oval(0, -28, 31, 27 + puff));
    stroke(c, "#8f8798", 1.5, (p) => {
      for (const [x, y] of [[-20, -20], [14, -12], [21, -32], [-9, -47]]) p.moveTo(x, y), p.quadraticCurveTo(x + 5, y - 7, x + 9, y);
    });
    eyes(c, -3, -35, 9, 5, t);
    teeth(c, -3, -22, 10, 2, 7);
    blob(c, "#d9486f", box(13, -14, 9, 9, 4), 1.5); // a lost button caught in it
  },
  moth(c, t) {
    const flap = 0.75 + Math.sin(t * 7) * 0.2;
    c.translate(0, -14 + Math.sin(t * 2.5) * 5);
    for (const side of [-1, 1]) {
      blob(c, "#c9a77a", (p) => (p.moveTo(0, -45), p.bezierCurveTo(side * 30 * flap, -88, side * 66 * flap, -72, side * 54 * flap, -42), p.quadraticCurveTo(side * 30 * flap, -26, 0, -34)));
      blob(c, "#a87f55", (p) => (p.moveTo(0, -34), p.quadraticCurveTo(side * 46 * flap, -30, side * 34 * flap, -4), p.quadraticCurveTo(side * 12, -10, 0, -24)));
      blob(c, "#f3dfb4", oval(side * 36 * flap, -56, 8 * flap, 8), 1.5);
      c.fillStyle = DUNGEON_INK;
      disc(c, side * 36 * flap, -56, 3);
      stroke(c, DUNGEON_INK, 2, (p) => (p.moveTo(side * 4, -60), p.quadraticCurveTo(side * 8, -78, side * 18, -80)));
    }
    blob(c, "#7d5a3c", oval(0, -34, 10, 24));
    eyes(c, 0, -49, 5, 4.5, t);
    // A bite of somebody's jumper.
    blob(c, "#3f9a8a", poly([-9, -36], [9, -37], [12, -24], [5, -27], [0, -20], [-6, -26], [-11, -22]), 1.5);
  },
  buttonBeetle(c, t) {
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
      const step = Math.sin(t * 5 + i * 2 + side) * 2;
      stroke(c, DUNGEON_INK, 3.5, (p) => (p.moveTo(side * 20, -20), p.lineTo(side * (34 + i * 5), -26 + i * 6), p.lineTo(side * (38 + i * 6) + step, 0)));
    }
    blob(c, "#2f7f8f", oval(6, -30, 38, 29));
    blob(c, "#4ba5b2", oval(6, -32, 29, 21), 1.5);
    for (const [x, y] of [[-3, -39], [15, -39], [-3, -25], [15, -25]]) blob(c, "#173f4a", oval(x, y, 4, 4), 1);
    stroke(c, "#f3dfb4", 2, (p) => (p.moveTo(-3, -39), p.lineTo(15, -25), p.moveTo(15, -39), p.lineTo(-3, -25)));
    blob(c, "#20515c", oval(-31, -24, 14, 13));
    eyes(c, -33, -28, 5.5, 4, t, { cross: true });
    for (const side of [-1, 1]) blob(c, "#f3dfb4", (p) => (p.moveTo(-40, -18 + side * 2), p.quadraticCurveTo(-54, -18 + side * 9, -52, -18), p.quadraticCurveTo(-46, -18 + side * 3, -40, -18 + side * 2)), 1.5);
  },
  pincushion(c, t) {
    const sway = Math.sin(t * 2.2) * 2;
    for (const side of [-1, 1]) blob(c, "#7a2530", oval(side * 14 - 3, -4, 10, 5));
    for (let i = 0; i < 9; i++) {
      const angle = -Math.PI * (0.1 + i * 0.1);
      const long = 20 + (i % 3) * 7;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      stroke(c, "#d5dae2", 2.5, (p) => (p.moveTo(x * 32 + sway, -36 + y * 26), p.lineTo(x * (32 + long) + sway, -36 + y * (26 + long))));
      blob(c, ["#ffd447", "#4fe0c4", "#ff8fb0"][i % 3], oval(x * (32 + long) + sway, -36 + y * (26 + long), 4, 4), 1.5);
    }
    blob(c, "#c7323f", oval(sway / 2, -34, 38, 29));
    stroke(c, "#8f1f2c", 2, (p) => {
      for (const x of [-20, 0, 20]) p.moveTo(x / 3 + sway / 2, -62), p.quadraticCurveTo(x * 1.5, -34, x / 3, -6);
    });
    blob(c, "#4f9a52", poly([-13, -60], [-4, -64], [0, -73], [5, -64], [14, -60], [4, -56]), 1.5);
    eyes(c, -5, -38, 11, 6.5, t, { cross: true });
    stroke(c, DUNGEON_INK, 2.5, (p) => (p.moveTo(-18, -19), p.quadraticCurveTo(-5, -27, 8, -19)));
    teeth(c, -5, -22, 14, 3, 5);
  },
  glueBlob(c, t) {
    const ooze = Math.sin(t * 2) * 3;
    blob(c, "#e9dca4", (p) => (p.moveTo(-48, 0), p.bezierCurveTo(-52, -18, -32, -20, -30 - ooze, -44), p.bezierCurveTo(-24, -82 - ooze, 24, -84 + ooze, 31, -46), p.bezierCurveTo(34, -20, 54, -20, 50, 0), p.closePath()));
    c.fillStyle = "rgba(255, 255, 255, 0.65)";
    c.beginPath();
    c.ellipse(14, -58, 6, 11, 0.5, 0, Math.PI * 2);
    c.fill();
    for (const [x, y, color, size] of [[-22, -12, "#5a7be0", 6], [22, -20, "#d9486f", 5], [33, -7, "#4f9a52", 4]]) blob(c, color, oval(x, y + ooze / 2, size, size), 1.5);
    stroke(c, "#98a1b0", 3, (p) => (p.moveTo(4, -6), p.lineTo(20, -12 + ooze)));
    eyes(c, -5, -52, 11, 8, t);
    blob(c, "#6b5523", oval(-5, -32, 12, 7 + ooze / 2));
    for (const x of [-10, 1]) stroke(c, "#e9dca4", 3, (p) => (p.moveTo(x, -39), p.lineTo(x, -26)));
  },
  snipper(c, t) {
    const snip = 0.2 + Math.abs(Math.sin(t * 3)) * 0.35;
    for (const side of [-1, 1]) for (let i = 0; i < 2; i++) stroke(c, DUNGEON_INK, 4, (p) => (p.moveTo(side * 16, -16), p.lineTo(side * (34 + i * 9), -20 + i * 6), p.lineTo(side * (38 + i * 10), 0)));
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 31, -40);
      c.rotate(side * 0.25);
      stroke(c, "#b5452f", 7, (p) => (p.moveTo(-side * 10, 16), p.lineTo(0, 0)));
      for (const way of [-1, 1]) {
        c.save();
        c.rotate(way * snip);
        blob(c, "#d5dae2", poly([-3.5, 2], [3.5, 2], [way * 1.5, -44]), 1.5);
        c.restore();
      }
      blob(c, "#ffd447", oval(0, 0, 4.5, 4.5), 1.5);
      c.restore();
    }
    blob(c, "#d3563c", oval(0, -23, 31, 20));
    for (const side of [-1, 1]) {
      c.strokeStyle = "#8f2f20";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(side * 13, -17, 7, 0, Math.PI * 2); // the scissors' finger holes
      c.stroke();
      stroke(c, "#8f2f20", 3.5, (p) => (p.moveTo(side * 8, -38), p.lineTo(side * 9, -50)));
    }
    eyes(c, 0, -53, 9, 6, t, { cross: true });
  },
  knot(c, t) {
    yarnBall(c, 0, -38, 37, ["#7d4bb0", "#a06ad0", "#5d3390"], t);
    for (const side of [-1, 1]) stroke(c, "#7d4bb0", 5, (p) => (p.moveTo(side * 28, -18), p.bezierCurveTo(side * 52, -30 + Math.sin(t * 3 + side) * 9, side * 46, 2, side * 64, -6)));
    eyes(c, -4, -52, 13, 8, t, { cross: true });
    blob(c, "#3a1038", oval(-4, -26, 23, 12));
    teeth(c, -4, -35, 36, 6, 9);
    teeth(c, -4, -17, 30, 5, 8, true);
  },
  crackedJug(c, t) {
    const lid = Math.abs(Math.sin(t * 2.4)) * 7;
    for (const side of [-1, 1]) blob(c, "#8c4a2c", box(side * 17 - 10, -9, 20, 9, 4));
    stroke(c, DUNGEON_INK, 11, (p) => p.arc(38, -46, 15, -1.6, 1.6));
    stroke(c, "#b5653c", 7, (p) => p.arc(38, -46, 15, -1.6, 1.6));
    blob(c, "#c9774a", (p) => (p.moveTo(-22, -84), p.lineTo(22, -84), p.bezierCurveTo(24, -70, 46, -60, 40, -34), p.quadraticCurveTo(36, -8, 20, -7), p.lineTo(-20, -7), p.quadraticCurveTo(-36, -8, -40, -34), p.bezierCurveTo(-46, -60, -24, -70, -22, -84)));
    c.fillStyle = "#2b1230";
    c.fillRect(-21, -87 - lid, 42, lid + 3);
    c.fillStyle = "#ffe27a";
    for (const side of [-1, 1]) if (lid > 4) disc(c, side * 7, -85 - lid / 3, 2.2); // somebody's in there
    blob(c, "#b5653c", box(-26, -95 - lid, 52, 9, 4));
    stroke(c, "#e8c9a4", 3, (p) => (p.moveTo(-38, -28), p.quadraticCurveTo(0, -14, 39, -28)));
    stroke(c, DUNGEON_INK, 2, (p) => (p.moveTo(20, -78), p.lineTo(12, -66), p.lineTo(22, -58), p.lineTo(14, -46)));
    eyes(c, -6, -58, 12, 7, t, { white: "#ffe27a", cross: true });
    blob(c, "#2b1230", poly([-27, -40], [-18, -34], [-11, -41], [-4, -34], [4, -41], [13, -35], [18, -41], [12, -26], [-20, -25]));
  },
  tangle(c, t) {
    const colors = ["#c2314f", "#2f9e8f", "#e0a32e", "#5a7be0", "#8d55c9"];
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1;
      const reach = 62 + (i * 13) % 34;
      const lift = Math.sin(t * 1.6 + i) * 9;
      stroke(c, DUNGEON_INK, 10, (p) => tendril(p, side, reach, i, lift));
      stroke(c, colors[i % 5], 6.5, (p) => tendril(p, side, reach, i, lift));
    }
    yarnBall(c, 0, -58, 56, ["#54306e", "#c2314f", "#2f9e8f", "#e0a32e", "#5a7be0"], t);
    blob(c, "#1d0b24", oval(-3, -40, 35, 19));
    teeth(c, -3, -54, 58, 8, 13);
    teeth(c, -3, -26, 48, 7, 11, true);
    eyes(c, -3, -82, 20, 11, t, { white: "#ffe27a", cross: true });
    blob(c, "#ffe27a", oval(-3, -99, 6, 6), 1.5);
    c.fillStyle = DUNGEON_INK;
    disc(c, -4, -98, 2.8);
    // Needles stuck through it, like a crown.
    for (const side of [-1, 1]) {
      stroke(c, DUNGEON_INK, 5, (p) => (p.moveTo(side * 18, -104), p.lineTo(side * 34, -130)));
      stroke(c, "#d5dae2", 2.5, (p) => (p.moveTo(side * 18, -104), p.lineTo(side * 34, -130)));
      blob(c, "#ffd447", oval(side * 34, -130, 5, 5), 1.5);
    }
  },
};
function tendril(p, side, reach, i, lift) {
  p.moveTo(side * 32, -34);
  p.bezierCurveTo(side * reach, -80 + i * 8 + lift, side * (reach - 22), -8, side * (reach + 14), -18 - ((i * 17) % 50) + lift);
}
// A ball of yarn, wound this way and that.
function yarnBall(c, x, y, radius, colors, t) {
  const r = radius + Math.sin(t * 2) * 1.2;
  c.save();
  c.translate(x, y);
  blob(c, colors[0], oval(0, 0, r, r), 2.5);
  c.clip();
  for (let i = 0; i < 14; i++) {
    c.save();
    c.rotate(i * 2.4);
    const far = ((i * 7) % 10) / 10;
    stroke(c, colors[i % colors.length], radius / 13, (p) => p.ellipse(0, r * (0.3 + far), r * 1.1, r * 0.75, 0, Math.PI, Math.PI * 2));
    c.restore();
  }
  c.restore();
}

function paintMonster(c, kind, x, y, size, t) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  MONSTER_ART[kind](c, t);
  c.restore();
}

// --- The makers, each standing on (0, 0), about 62 tall, facing right ---

function paintMaker(c, maker, x, y, size, t, { tired = false } = {}) {
  const look = MAKER_LOOKS[maker];
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const breath = Math.sin(t * 2) * 0.7;
  for (const side of [-1, 1]) blob(c, "#4a3a55", box(side * 6 - 4, -14, 8, 14, 3), 1.5);
  blob(c, look.top, box(-12, -36 - breath, 24, 26, 8), 2);
  blob(c, look.apron, box(-7, -28 - breath, 15, 18, 3), 1.5);
  const hand = [21, -25 - breath];
  const tool = {
    // A darning needle for a sword.
    sewing() {
      stroke(c, DUNGEON_INK, 4.5, (p) => (p.moveTo(17, -20), p.lineTo(39, -53)));
      stroke(c, "#dfe4ec", 2.5, (p) => (p.moveTo(17, -20), p.lineTo(39, -53)));
      stroke(c, "#c94f72", 1.5, (p) => (p.moveTo(18, -21), p.quadraticCurveTo(9, -9, 20, -5)));
    },
    // A rolling pin for clay.
    pottery() {
      stroke(c, DUNGEON_INK, 5, (p) => (p.moveTo(17, -18), p.lineTo(36, -51)));
      stroke(c, DUNGEON_INK, 11, (p) => (p.moveTo(23, -29), p.lineTo(32, -44)));
      stroke(c, "#d9b27c", 8, (p) => (p.moveTo(23, -29), p.lineTo(32, -44)));
    },
    woodwork() {
      stroke(c, DUNGEON_INK, 5.5, (p) => (p.moveTo(18, -16), p.lineTo(28, -46)));
      stroke(c, "#c89a5f", 3, (p) => (p.moveTo(18, -16), p.lineTo(28, -46)));
      c.save();
      c.translate(29, -49);
      c.rotate(0.3);
      blob(c, "#8a5a33", box(-12, -8, 24, 14, 3));
      c.restore();
    },
    // A lantern made of a big cut stone.
    jewellery() {
      stroke(c, DUNGEON_INK, 2.5, (p) => (p.moveTo(21, -25), p.lineTo(28, -33)));
      c.fillStyle = `rgba(130, 240, 255, ${0.22 + Math.sin(t * 3) * 0.06})`;
      disc(c, 29, -41, 17);
      blob(c, "#7fe3f2", poly([29, -52], [38, -44], [29, -30], [20, -44]), 1.5);
      stroke(c, "#ffffff", 1.2, (p) => (p.moveTo(21, -44), p.lineTo(37, -44), p.moveTo(29, -51), p.lineTo(26, -44), p.lineTo(29, -32)));
    },
  };
  tool[maker]();
  stroke(c, DUNGEON_INK, 8, (p) => (p.moveTo(9, -30 - breath), p.lineTo(...hand)));
  stroke(c, look.top, 5, (p) => (p.moveTo(9, -30 - breath), p.lineTo(...hand)));
  blob(c, look.skin, oval(...hand, 3.6, 3.6), 1.5);
  c.translate(0, -breath);
  if (maker === "sewing") blob(c, look.hair, oval(-12, -58, 7, 7), 1.5); // a bun...
  blob(c, look.skin, oval(0, -48, 13, 13));
  blob(c, look.hair, (p) => (p.arc(0, -49, 13.5, Math.PI * 0.85, Math.PI * 1.85), p.quadraticCurveTo(2, -55, -6, -49), p.closePath()), 1.5);
  if (maker === "sewing") stroke(c, "#dfe4ec", 2, (p) => (p.moveTo(-19, -64), p.lineTo(-5, -53))); // ...with a pin through it
  if (maker === "pottery") blob(c, "#c9774a", (p) => (p.moveTo(-15, -54), p.lineTo(15, -54), p.lineTo(10, -69), p.lineTo(-10, -69), p.closePath())); // a pot for a helmet
  if (maker === "woodwork") {
    stroke(c, DUNGEON_INK, 3, (p) => (p.moveTo(-13, -54), p.lineTo(13, -54)));
    for (const at of [1, 9]) blob(c, "#bfe6ef", oval(at, -56, 4.5, 4), 1.5); // goggles, pushed up
  }
  if (maker === "jewellery") blob(c, "#ffd447", poly([-12, -58], [-9, -67], [-3, -61], [1, -70], [5, -61], [11, -66], [12, -57]), 1.5);
  c.fillStyle = DUNGEON_INK;
  for (const at of [3, 9]) {
    if (tired) stroke(c, DUNGEON_INK, 1.5, (p) => (p.moveTo(at - 2, -50), p.lineTo(at + 2, -46), p.moveTo(at + 2, -50), p.lineTo(at - 2, -46)));
    else disc(c, at, -48, 1.7);
  }
  stroke(c, DUNGEON_INK, 1.5, (p) => (tired ? p.arc(6, -39, 2.5, Math.PI, 0) : p.arc(6, -43, 3, 0.2, Math.PI - 0.2)));
  c.restore();
}

// A chest of drawers with brass corners. `open` drawers are out, and glitter.
function paintChest(c, x, y, size, open, t) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  blob(c, "#7a4a28", box(-36, -78, 72, 74, 5), 2.5);
  for (const side of [-1, 1]) blob(c, "#5c361c", box(side * 27 - 6, -6, 12, 7, 3));
  blob(c, "#93602f", box(-40, -84, 80, 10, 4), 2.5);
  for (let i = 0; i < DUNGEON_DRAWERS; i++) {
    const top = -72 + i * 22;
    const out = i < open;
    blob(c, out ? "#2b1230" : "#a8713f", box(-30, top, 60, 18, 3));
    if (out) {
      for (let n = 0; n < 6; n++) blob(c, ["#ffd447", "#7fe3f2", "#ff8fb0"][n % 3], oval(-22 + n * 9, top + 5 - (n % 2) * 3, 4, 4), 1);
      const glint = (t * 1.5 + i * 0.4) % 1;
      c.fillStyle = `rgba(255, 244, 190, ${1 - glint})`;
      disc(c, -14 + i * 15, top - glint * 14, 2);
      blob(c, "#b98149", box(-33, top + 8, 66, 13, 3));
    }
    blob(c, "#ffd447", oval(0, top + (out ? 15 : 9), 3.5, 3.5), 1.5);
  }
  c.restore();
}

// Somewhere to rest: a heap of cushions under a patchwork blanket, and a candle.
function paintRest(c, x, y, size, t) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = `rgba(255, 200, 90, ${0.22 + Math.sin(t * 5) * 0.04})`;
  disc(c, 32, -24, 30);
  blob(c, "#5a7be0", oval(-18, -13, 24, 11, -0.1));
  blob(c, "#d9486f", oval(-22, -28, 18, 10, 0.15));
  blob(c, "#3f9a8a", (p) => (p.moveTo(-12, -20), p.quadraticCurveTo(12, -28, 22, -2), p.lineTo(-22, -2), p.closePath()));
  stroke(c, "#fff8e0", 1.5, (p) => (p.moveTo(-15, -11), p.lineTo(17, -11), p.moveTo(0, -23), p.lineTo(2, -3)));
  blob(c, "#f7efd8", box(28, -18, 9, 18, 2), 1.5);
  blob(c, "#ffb02e", (p) => (p.moveTo(32.5, -34 + Math.sin(t * 6) * 1.5), p.quadraticCurveTo(39, -24, 32.5, -20), p.quadraticCurveTo(26, -24, 32.5, -34)), 1);
  c.restore();
}

// A die in a button: its pips, and a needle if it's hitting or a thimble if it's
// blocking, so that doesn't rest on the colour.
function paintDie(canvas, rolled, hit, scale) {
  const [width, height] = [64, 38];
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = canvas.getContext("2d");
  c.setTransform(scale, 0, 0, scale, 0, 0);
  blob(c, "#fffdf4", box(2, 2, 34, 34, 7));
  c.fillStyle = DUNGEON_INK;
  const spots = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  for (const [x, y] of spots[rolled]) disc(c, 19 + x * 9, 19 + y * 9, 3.3);
  if (hit) {
    stroke(c, DUNGEON_INK, 5.5, (p) => (p.moveTo(44, 32), p.lineTo(59, 6)));
    stroke(c, "#f3f6fb", 3, (p) => (p.moveTo(44, 32), p.lineTo(59, 6)));
    stroke(c, "#ffd447", 2, (p) => (p.moveTo(45, 31), p.quadraticCurveTo(39, 22, 46, 17)));
  } else {
    blob(c, "#cfd8e6", (p) => (p.moveTo(42, 32), p.lineTo(45, 12), p.quadraticCurveTo(52, 2, 58, 12), p.lineTo(61, 32), p.closePath()));
    stroke(c, DUNGEON_INK, 1.5, (p) => (p.moveTo(43, 26), p.lineTo(60, 26)));
    c.fillStyle = DUNGEON_INK;
    for (const [x, y] of [[48, 14], [54, 14], [47, 20], [51.5, 20], [56, 20]]) disc(c, x, y, 1.2);
  }
}

const DungeonView = {
  title: "Below B10",
  element: "dungeon",
  blurb: "A dungeon adventure. Send a maker down ten floors under the basement, past things made of workshop leftovers, for treasure. It waits for you.",
  card: false, // true while how to play is over everything
  _picked: 0, // which of the buttons the arrow keys are on
  _wait: 0, // milliseconds until the next choice is taken
  _time: 0, // seconds of animation
  _sinceDraw: 0,
  _jolt: null, // "hit" or "hurt", for a moment after a blow
  _rested: false, // the last room was a rest, for the picture
  scale: 1,

  // In words, for the window's list of games.
  progress() {
    const { go, best, tangles } = Dungeon;
    return [
      Dungeon.isGoing() ? `Your maker is on ${Dungeon.label(go.floor)}` : "",
      best ? `best treasure ${best}` : "",
      tangles ? `${countOf(tangles, "Great Tangle")} beaten` : "",
    ].filter(Boolean).join(" · ") || "Not played yet";
  },

  paintCard(c, width, height) {
    this._backdrop(c, width, height, 9, 0);
    paintMonster(c, "tangle", width * 0.52, height * 0.98, height / 150, 1);
  },

  // --- Opening, closing and time ---

  open() {
    this._wait = 0;
    this._picked = 0;
    this._jolt = null;
    byId("arcadewindow").classList.add("dungeon");
    // The first time in this tower, how to play comes first.
    this._say(Dungeon.isGoing() ? "Here you are, just as you left it." : "");
    this._show();
    this._showCard(Dungeon.dice === null);
  },

  close() {
    this.card = false;
    byId("arcadewindow").classList.remove("dungeon", "dungeon-card");
  },

  tick(ms) {
    if (this.card) return;
    const waited = this._wait > 0;
    this._wait = Math.max(0, this._wait - ms);
    if (!this._still()) this._time += ms / 1000;
    this._sinceDraw += ms;
    if (waited) {
      if (this._wait === 0) this._jolt = null;
      if (Dungeon.is("fight")) this._paintDice();
    }
    if (waited || (this._sinceDraw >= DUNGEON_FRAME_MS && !this._still())) this._draw();
  },

  // People can ask their computer for less movement.
  _still() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  },

  wantsKeys() {
    return !this.card;
  },

  keyUp() {},
  letGo() {},

  keyDown(key) {
    if (this.card) return;
    const buttons = this._buttons();
    const fighting = Dungeon.is("fight");
    if (key === " ") {
      const button = buttons[this._picked];
      if (fighting && button !== byId("dungeon-again")) byId("dungeon-fight").click();
      else if (button) button.click();
    } else if (fighting && (key === "ArrowUp" || key === "ArrowDown")) {
      if (this._picked < DUNGEON_DICE) this._setDie(this._picked, key === "ArrowUp");
    } else {
      const by = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
      this._picked = Math.max(0, Math.min(buttons.length - 1, this._picked + by));
      this._showPicked();
    }
  },

  // The buttons the arrows go along: what can be chosen now. In a fight that's
  // the dice and Roll again, as Space does the fighting.
  _buttons() {
    const phase = Dungeon.go ? Dungeon.go.phase : "makers";
    return [...document.querySelectorAll(`#dungeon-panel [data-phase="${phase}"] button`)].filter((button) => !button.disabled && button.id !== "dungeon-fight");
  },

  _showPicked() {
    const picked = this._buttons()[this._picked];
    for (const button of document.querySelectorAll("#dungeon-panel button")) button.classList.toggle("picked", button === picked);
  },

  // --- Choices ---

  // Make a choice, unless the last was only a moment ago, and show what came of it.
  _choose(choice) {
    if (this.card || this._wait > 0) return;
    const came = choice();
    if (!came) return;
    this._wait = DUNGEON_PAUSE_MS;
    this._picked = 0;
    this._show();
  },

  _setDie(which, hit) {
    if (!Dungeon.setDie(which, hit)) return;
    this._showFight();
    this._showPicked();
  },

  _start(maker) {
    this._choose(() => {
      this._rested = false;
      this._say(`Down to ${Dungeon.label(1)}. Two doors, and a light under each.`);
      return Dungeon.start(maker);
    });
  },

  _openDoor(which) {
    this._choose(() => {
      const came = Dungeon.openDoor(which);
      if (!came) return came;
      this._rested = came.room === "rest";
      this._say({
        monster: () => `A ${DUNGEON_MONSTERS[Dungeon.go.fight.kind].name}! Set each die to hit or block.`,
        chest: () => "An old chest of drawers. Something inside it is ticking.",
        rest: () => (came.healed ? `Cushions and a candle. You get ${countOf(came.healed, "heart")} back.` : "Cushions and a candle. You were already as well as can be."),
      }[came.room]());
      return came;
    });
  },

  _strike() {
    this._choose(() => {
      const came = Dungeon.strike();
      if (!came) return came;
      const { name } = DUNGEON_MONSTERS[came.kind];
      this._jolt = came.hurt ? "hurt" : "hit";
      if (came.beaten) this._say(`You beat the ${name}, and find ◆ ${came.worth}.${came.patched ? ` You patch up ${countOf(came.patched, "heart")}.` : ""}`);
      else this._say(`${came.hit ? `You hit the ${name} for ${came.hit}. ` : ""}${came.hurt ? `It gets you for ${countOf(came.hurt, "heart")}.` : "You block all of its blow."}`);
      return came;
    });
  },

  _rollAgain() {
    this._choose(() => {
      const came = Dungeon.rollAgain();
      if (came) this._say("All three dice, rolled again. That's the once for this fight.");
      return came;
    });
  },

  _openDrawer() {
    this._choose(() => {
      const came = Dungeon.openDrawer();
      if (!came) return came;
      if (came.trap) this._jolt = "hurt";
      this._say(came.trap ? `You roll a ${came.rolled}: it's the trap! You lose ${countOf(came.hurt, "heart")}, and the chest snaps shut.`
        : `You roll a ${came.rolled}, and find ◆ ${came.worth}.${came.last ? " That's every drawer." : ""}`);
      return came;
    });
  },

  _deeper() {
    this._choose(() => {
      const came = Dungeon.deeper();
      if (!came) return came;
      this._rested = false;
      this._say(Dungeon.is("fight") ? "No doors here. The whole floor is yarn, and it's looking at you." : `${Dungeon.label(Dungeon.go.floor)}. Two more doors.`);
      return came;
    });
  },

  // --- The page round the picture ---

  _say(text) {
    byId("dungeon-say").textContent = text;
  },

  _showCard(shown) {
    const had = byId("dungeon-card").contains(document.activeElement);
    this.card = shown;
    byId("arcadewindow").classList.toggle("dungeon-card", shown);
    byId("dungeon-start").textContent = Dungeon.dice === null ? "Pick a maker" : "Back to the dungeon";
    byId("dungeon-card").scrollTop = 0;
    // So Space or Enter presses its button, and then goes back to the game.
    if (shown) byId("dungeon-start").focus({ preventScroll: true });
    else {
      if (had) ArcadeWindow.focus();
      this.resize();
    }
  },

  _show() {
    const { go, best, tangles } = Dungeon;
    const phase = go ? go.phase : "makers";
    for (const part of document.querySelectorAll("#dungeon-panel > div")) part.hidden = part.dataset.phase !== phase;
    byId("dungeon-floor").textContent = go ? Dungeon.label(go.floor) : "–";
    byId("dungeon-hearts").textContent = go ? `♥ ${go.hearts}/${Dungeon.heartsOf(go.maker)}` : "♥ –";
    byId("dungeon-treasure").textContent = `◆ ${go ? (phase === "over" ? go.brought : go.treasure) : 0}`;
    byId("dungeon-best").textContent = best || "–";
    byId("dungeon-tangles").textContent = tangles;
    if (phase === "makers") this._showMakers();
    if (phase === "doors") this._showDoors();
    if (phase === "fight") this._showFight();
    if (phase === "chest") this._showChest();
    if (phase === "stairs") this._showStairs();
    if (phase === "over") this._showOver();
    this._showPicked();
    this.resize(); // there may be different room for the picture now
  },

  _showMakers() {
    byId("dungeon-say").textContent ||= "Who's going down? Pick a maker.";
    for (const button of document.querySelectorAll("#dungeon-makers button")) {
      const { maker } = button.dataset;
      const canvas = button.querySelector("canvas");
      canvas.width = 46 * this._pixels();
      canvas.height = 48 * this._pixels();
      const c = canvas.getContext("2d");
      c.scale(this._pixels(), this._pixels());
      paintMaker(c, maker, 15, 47, 0.66, 0);
      button.querySelector("b").textContent = DUNGEON_MAKERS[maker].name;
      button.querySelector("small").textContent = MAKER_SKILLS[maker](DUNGEON_MAKERS[maker]);
    }
  },

  _showDoors() {
    const { go } = Dungeon;
    go.doors.forEach(({ room, kind }, i) => {
      const [name, ...lines] = {
        monster: () => {
          const { name, health, blow, worth } = Dungeon.monster(kind, go.floor);
          return [name, `${health} health`, `Hits for ${blow[0]} to ${blow[1]}`, `◆ ${worth} if you beat it`];
        },
        chest: () => {
          const { worth, hurt } = Dungeon.drawer(go.floor, 0);
          return ["Treasure chest", `${DUNGEON_DRAWERS} drawers`, `◆ ${worth} in each`, `Trap costs ${countOf(hurt, "heart")}`];
        },
        rest: () => {
          const after = Math.min(Dungeon.heartsOf(go.maker), go.hearts + DUNGEON_REST);
          return ["A rest", `${DUNGEON_REST} hearts back`, `♥ ${go.hearts} → ${after}`, "No treasure"];
        },
      }[room]();
      const button = byId(`dungeon-door-${i}`);
      button.querySelector("b").textContent = name;
      button.querySelector("small").textContent = lines.join("\n");
    });
  },

  _showFight() {
    const { go } = Dungeon;
    const { kind, health, blow, again } = go.fight;
    const { name, health: full } = Dungeon.monster(kind, go.floor);
    const after = Dungeon.preview();
    byId("dungeon-foe").textContent = name;
    byId("dungeon-foe-health").textContent = `${health}/${full} health`;
    byId("dungeon-foe-bar").style.width = `${(health / full) * 100}%`;
    byId("dungeon-foe-after").style.width = `${(after.health / full) * 100}%`;
    byId("dungeon-blow").textContent = `About to hit you for ${blow}`;
    byId("dungeon-again").disabled = !again;
    byId("dungeon-again").querySelector("small").textContent = again ? "once a fight" : "used";
    byId("dungeon-will-hit").textContent = after.beaten ? `You hit for ${after.hit}: that beats it! ◆ ${after.worth}`
      : after.hit ? `You hit for ${after.hit}: its health ${health} → ${after.health}` : "No dice hitting: you don't hurt it";
    byId("dungeon-will-hurt").textContent = after.beaten ? `Its blow never lands: you stay at ♥ ${go.hearts}`
      : after.hearts === 0 ? `You block ${after.blocked} of ${blow}: ♥ ${go.hearts} → 0. You'd be carried out!`
        : `You block ${after.blocked} of ${blow}: ${after.hurt ? `♥ ${go.hearts} → ${after.hearts}` : `you stay at ♥ ${go.hearts}`}`;
    byId("dungeon-will").classList.toggle("danger", after.hearts === 0);
    this._paintDice();
  },

  // The dice, tumbling for a moment when they've just been rolled.
  _paintDice() {
    const { rolled, hits } = Dungeon.go.fight;
    const tumbling = this._wait > 0 && !this._still();
    document.querySelectorAll("#dungeon-dice button[data-die]").forEach((button, i) => {
      const shows = tumbling ? 1 + ((Math.floor(this._wait / 60) * (i + 2) + rolled[i]) % 6) : rolled[i];
      const face = `${shows} ${hits[i]} ${this._pixels()}`;
      if (button.dataset.face === face) return;
      button.dataset.face = face;
      paintDie(button.querySelector("canvas"), shows, hits[i], this._pixels());
      button.classList.toggle("blocks", !hits[i]);
      button.querySelector("small").textContent = hits[i] ? "Hit" : "Block";
      button.setAttribute("aria-label", `Die ${i + 1}: ${rolled[i]}, ${hits[i] ? "hitting" : "blocking"}. Press to ${hits[i] ? "block" : "hit"} with it.`);
    });
  },

  _showChest() {
    const { go } = Dungeon;
    const { opened } = go.chest;
    const { worth, trapOn, hurt } = Dungeon.drawer(go.floor, opened);
    const left = Math.max(0, go.hearts - hurt);
    byId("dungeon-odds").textContent = `Drawer ${opened + 1} of ${DUNGEON_DRAWERS}. Roll ${trapOn + 1} or more to find ◆ ${worth}. ${trapOn === 1 ? "A 1" : "A 1 or a 2"} is the trap: ♥ ${go.hearts} → ${left}, and the chest shuts.${left ? "" : " You'd be carried out!"}`;
    byId("dungeon-odds").classList.toggle("danger", left === 0);
    byId("dungeon-drawer").querySelector("small").textContent = `for ◆ ${worth}`;
    byId("dungeon-leave").querySelector("small").textContent = opened ? "keep what you've found" : "open none of it";
  },

  _showStairs() {
    const { go } = Dungeon;
    const next = go.floor + 1;
    byId("dungeon-deeper").querySelector("b").textContent = `Deeper, to ${Dungeon.label(next)}`;
    byId("dungeon-deeper").querySelector("small").textContent = next === DUNGEON_FLOORS
      ? `The Great Tangle: ${TANGLE_HEALTH} health, hits for ${TANGLE_BLOW[0]} to ${TANGLE_BLOW[1]}, ◆ ${Dungeon.monster("tangle", next).worth}`
      : "Better treasure, fiercer monsters";
    byId("dungeon-home").querySelector("small").textContent = `Keep all of your ◆ ${go.treasure}`;
  },

  _showOver() {
    const { go } = Dungeon;
    byId("dungeon-verdict").textContent = `${{
      home: `Home from ${Dungeon.label(go.floor)}, with all ◆ ${go.brought} of your treasure.`,
      carried: `Out of hearts on ${Dungeon.label(go.floor)}. You're carried back up in a laundry basket, with ◆ ${go.brought} of your ◆ ${go.treasure}.`,
      won: `You've beaten the Great Tangle! It's wound into a neat ball, and you bring home ◆ ${go.brought}.`,
    }[go.end]}${go.newBest ? " That's your best yet!" : Dungeon.best ? ` Your best is ◆ ${Dungeon.best}.` : ""}`;
  },

  attach() {
    for (const button of document.querySelectorAll("#dungeon-makers button")) button.addEventListener("click", () => this._start(button.dataset.maker));
    for (const which of [0, 1]) byId(`dungeon-door-${which}`).addEventListener("click", () => this._openDoor(which));
    document.querySelectorAll("#dungeon-dice button[data-die]").forEach((button, i) => button.addEventListener("click", () => {
      if (!Dungeon.is("fight")) return;
      this._picked = i;
      this._setDie(i, !Dungeon.go.fight.hits[i]);
    }));
    const press = { again: "_rollAgain", fight: "_strike", drawer: "_openDrawer", deeper: "_deeper" };
    for (const [id, does] of Object.entries(press)) byId(`dungeon-${id}`).addEventListener("click", () => this[does]());
    byId("dungeon-leave").addEventListener("click", () => this._choose(() => {
      this._say("You leave the rest of the chest alone.");
      return Dungeon.leaveChest();
    }));
    byId("dungeon-home").addEventListener("click", () => this._choose(() => {
      this._say("");
      return Dungeon.goHome();
    }));
    // The last go is over and counted, so it can make way for picking a maker.
    byId("dungeon-new").addEventListener("click", () => this._choose(() => {
      this._say("");
      Dungeon.go = null;
      return {};
    }));
    byId("dungeon-help").addEventListener("click", () => this._showCard(true));
    byId("dungeon-start").addEventListener("click", () => this._showCard(false));
    byId("dungeon-scene").addEventListener("click", (e) => {
      const which = this._doorAt(e);
      if (which !== null) this._openDoor(which);
    });
    byId("dungeon-scene").addEventListener("pointermove", (e) => {
      byId("dungeon-scene").style.cursor = this._doorAt(e) === null ? "" : "pointer";
    });
  },

  // --- The picture ---

  _pixels() {
    return Math.min(3, window.devicePixelRatio || 1);
  },

  resize() {
    if (this.card) return;
    const area = byId("dungeon-scene-area");
    const canvas = byId("dungeon-scene");
    const scale = this._pixels();
    const [width, height] = [Math.round(area.clientWidth * scale), Math.round(area.clientHeight * scale)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    this.scale = scale;
    if (Dungeon.is("fight")) this._paintDice();
    this._draw();
  },

  // How the stage sits in a picture this big: as large as fits, on its floor.
  _stage(width, height) {
    const size = Math.min(width / DUNGEON_STAGE.width, height / DUNGEON_STAGE.height);
    return { size, left: (width - DUNGEON_STAGE.width * size) / 2, top: (height - DUNGEON_STAGE.height * size) * 0.7 };
  },

  // Which door of the picture is under the mouse, or null.
  _doorAt({ clientX, clientY }) {
    if (!Dungeon.is("doors")) return null;
    const rect = byId("dungeon-scene").getBoundingClientRect();
    const { size, left, top } = this._stage(rect.width, rect.height);
    const x = (clientX - rect.left - left) / size;
    const y = (clientY - rect.top - top) / size;
    const which = [105, 225].findIndex((middle) => Math.abs(x - middle) < 44 && y > 30 && y < DUNGEON_STAGE.floor + 4);
    return which < 0 ? null : which;
  },

  // The walls and floor, darker and stranger the deeper it is.
  _backdrop(c, width, height, down, t) {
    const { size, left, top } = this._stage(width, height);
    const floorY = top + DUNGEON_STAGE.floor * size;
    const hue = 28 - down * 11; // from workshop brown to a purple dark
    const tint = (light, much = 24) => `hsl(${(hue + 360) % 360}, ${much}%, ${light - down * 0.9}%)`;
    c.fillStyle = tint(25);
    c.fillRect(0, 0, width, height);
    const [brickWide, brickTall] = [34 * size, 15 * size];
    c.fillStyle = tint(29);
    for (let row = 0, y = floorY - brickTall; y > -brickTall; row++, y -= brickTall) {
      for (let col = -1; col * brickWide < width; col++) {
        if ((row * 7 + col * 5 + 40) % 4) c.fillRect(col * brickWide + (row % 2) * brickWide * 0.5 + 1.5, y + 1.5, brickWide - 3, brickTall - 3);
      }
    }
    c.fillStyle = tint(15);
    c.fillRect(0, floorY, width, height - floorY);
    c.fillStyle = tint(21);
    c.fillRect(0, floorY, width, 3 * size);
    // A cobweb in the corner, more of them further down.
    for (let i = 0; i <= Math.floor(down / 3); i++) {
      c.save();
      c.translate(i % 2 ? width : 0, i > 1 ? floorY * 0.3 : 0);
      if (i % 2) c.scale(-1, 1);
      stroke(c, "rgba(255, 255, 255, 0.22)", 1, (p) => {
        for (const angle of [0.1, 0.55, 1, 1.45]) p.moveTo(0, 0), p.lineTo(Math.cos(angle) * 46 * size, Math.sin(angle) * 46 * size);
        for (const r of [16, 28, 40]) for (const angle of [0.1, 0.55, 1]) {
          p.moveTo(Math.cos(angle) * r * size, Math.sin(angle) * r * size);
          p.quadraticCurveTo(Math.cos(angle + 0.22) * r * 0.82 * size, Math.sin(angle + 0.22) * r * 0.82 * size, Math.cos(angle + 0.45) * r * size, Math.sin(angle + 0.45) * r * size);
        }
      });
      c.restore();
    }
    // Lamplight, flickering, in the middle.
    const glow = c.createRadialGradient(width / 2, floorY - 50 * size, 10 * size, width / 2, floorY - 50 * size, 190 * size);
    glow.addColorStop(0, `rgba(255, 205, 120, ${0.3 + Math.sin(t * 7) * 0.02})`);
    glow.addColorStop(1, "rgba(10, 4, 20, 0.5)");
    c.fillStyle = glow;
    c.fillRect(0, 0, width, height);
  },

  _draw() {
    this._sinceDraw = 0;
    const canvas = byId("dungeon-scene");
    const c = canvas.getContext("2d");
    const [width, height] = [canvas.width / this.scale, canvas.height / this.scale];
    const t = this._time;
    const { go } = Dungeon;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    c.clearRect(0, 0, width, height);
    this._backdrop(c, width, height, go ? go.floor - 1 : 0, t);
    const { size, left, top } = this._stage(width, height);
    c.translate(left, top);
    c.scale(size, size);
    const jolt = this._still() ? 0 : Math.sin(this._wait / 18) * (this._wait / DUNGEON_PAUSE_MS) * 6;
    const phase = go ? go.phase : "makers";
    this[{ makers: "_drawMakers", doors: "_drawDoors", fight: "_drawFight", chest: "_drawChest", stairs: "_drawStairs", over: "_drawOver" }[phase]](c, go, DUNGEON_STAGE.floor, t, this._jolt ? jolt : 0);
  },

  _drawMakers(c, go, floor, t) {
    blob(c, "#12081a", (p) => (p.moveTo(128, floor), p.lineTo(128, 66), p.arc(160, 66, 32, Math.PI, 0), p.lineTo(192, floor), p.closePath()), 6);
    eyes(c, 160, 92, 9, 5, t, { white: "#ffe27a" });
    blob(c, "#a8713f", box(122, 10, 76, 20, 4));
    c.fillStyle = "#fff3d0";
    c.font = "bold 12px Georgia, serif";
    c.textAlign = "center";
    c.fillText("BELOW B10", 160, 24);
    Object.keys(DUNGEON_MAKERS).forEach((maker, i) => paintMaker(c, maker, [36, 88, 222, 272][i], floor + 6, 1, t + i));
  },

  _drawDoors(c, go, floor, t) {
    go.doors.forEach(({ room, kind }, i) => {
      const x = [105, 225][i];
      blob(c, "#9a8f86", (p) => (p.moveTo(x - 46, floor + 2), p.lineTo(x - 46, 72), p.arc(x, 72, 46, Math.PI, 0), p.lineTo(x + 46, floor + 2), p.closePath()), 3);
      blob(c, "#7a4a28", (p) => (p.moveTo(x - 37, floor + 2), p.lineTo(x - 37, 74), p.arc(x, 74, 37, Math.PI, 0), p.lineTo(x + 37, floor + 2), p.closePath()), 3);
      stroke(c, "#5c361c", 2, (p) => {
        for (const plank of [-18, 0, 18]) p.moveTo(x + plank, 44), p.lineTo(x + plank, floor);
      });
      // A window in it, with whatever it is behind.
      c.save();
      blob(c, room === "rest" ? "#6b4a2a" : "#1c0f26", box(x - 28, 54, 56, 60, 10), 4);
      c.clip();
      if (room === "monster") paintMonster(c, kind, x, 113, 0.58, t + i);
      else if (room === "chest") paintChest(c, x, 113, 0.58, 0, t);
      else paintRest(c, x - 1, 110, 0.62, t);
      c.restore();
      stroke(c, DUNGEON_INK, 3, box(x - 28, 54, 56, 60, 10));
      blob(c, "#ffd447", oval(x + (i ? -28 : 28), 130, 4.5, 4.5));
      c.fillStyle = "rgba(255, 220, 130, 0.5)";
      c.fillRect(x - 35, floor - 1, 70, 2);
    });
    paintMaker(c, go.maker, 32, floor + 14, 1, t);
  },

  _drawFight(c, go, floor, t, jolt) {
    const hurt = this._jolt === "hurt";
    const tangle = go.fight.kind === "tangle";
    paintMonster(c, go.fight.kind, 218 + (hurt ? 0 : jolt), floor + 8, tangle ? 1.15 : 1.25, t);
    paintMaker(c, go.maker, 58 + (hurt ? jolt : 0), floor + 12, 1.25, t);
  },

  _drawChest(c, go, floor, t) {
    paintChest(c, 200, floor + 8, 1.5, go.chest.opened, t);
    paintMaker(c, go.maker, 76, floor + 12, 1.25, t);
  },

  _drawStairs(c, go, floor, t, jolt) {
    // Down into the dark on the right, and a rope ladder up to the light on the left.
    blob(c, "#0d0614", (p) => (p.moveTo(206, floor + 6), p.lineTo(206, 78), p.arc(246, 78, 40, Math.PI, 0), p.lineTo(286, floor + 6), p.closePath()), 5);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = `rgba(190, 170, 200, ${0.5 - i * 0.1})`;
      c.fillRect(210 + i * 6, floor + 2 - i * 11, 72 - i * 12, 4);
    }
    eyes(c, 246, 86, 8, 4, t, { white: "#ffe27a" });
    c.fillStyle = "rgba(255, 240, 190, 0.28)";
    c.beginPath();
    poly([24, -600], [62, -600], [82, floor + 4], [4, floor + 4])(c);
    c.fill();
    for (const width of [5, 2.5]) stroke(c, width === 5 ? DUNGEON_INK : "#d9b27c", width, (p) => {
      for (const x of [30, 56]) p.moveTo(x, -600), p.lineTo(x, floor);
      for (let y = -602; y < floor; y += 18) p.moveTo(30, y), p.lineTo(56, y);
    });
    if (this._rested) paintRest(c, 176, floor + 2, 0.72, t);
    this._paintSack(c, go, 92, floor + 12);
    paintMaker(c, go.maker, 124 + jolt, floor + 14, 1.2, t);
  },

  // A sack that grows with the treasure.
  _paintSack(c, go, x, y) {
    if (!go.treasure) return;
    const size = Math.min(1.5, 0.6 + go.treasure / 200);
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    for (const [at, color] of [[-7, "#7fe3f2"], [0, "#ffd447"], [7, "#ff8fb0"]]) blob(c, color, oval(at, -33, 5, 5), 1.5);
    blob(c, "#c9a77a", (p) => (p.moveTo(-11, -32), p.bezierCurveTo(-28, -20, -24, 0, -14, 0), p.lineTo(14, 0), p.bezierCurveTo(24, 0, 28, -20, 11, -32), p.closePath()));
    stroke(c, "#8a5a33", 2.5, (p) => (p.moveTo(-12, -28), p.quadraticCurveTo(0, -24, 12, -28)));
    c.restore();
  },

  _drawOver(c, go, floor, t) {
    // Back up in the lobby's light.
    const light = c.createRadialGradient(160, 90, 30, 160, 90, 150);
    light.addColorStop(0, "rgba(255, 226, 160, 0.6)");
    light.addColorStop(1, "rgba(255, 226, 160, 0)");
    c.fillStyle = light;
    disc(c, 160, 90, 150);
    if (go.end === "carried") {
      const sway = Math.sin(t * 2) * 2;
      paintMaker(c, go.maker, 160, floor - 4 + sway / 2, 1.3, t, { tired: true });
      blob(c, "#c9a063", (p) => (p.moveTo(104, 112), p.lineTo(216, 112), p.lineTo(202, floor + 12), p.lineTo(118, floor + 12), p.closePath()), 3);
      stroke(c, "#8a5a33", 2, (p) => {
        for (const y of [124, 138, 152]) p.moveTo(108, y), p.lineTo(212, y);
        for (let x = 120; x < 210; x += 14) p.moveTo(x, 114), p.lineTo(x, floor + 10);
      });
      for (let i = 0; i < 3; i++) {
        const angle = t * 2 + i * 2.1;
        blob(c, "#ffd447", oval(160 + Math.cos(angle) * 32, 52 + Math.sin(angle) * 9, 4, 4), 1.5);
      }
      return;
    }
    if (go.end === "won") {
      // The Great Tangle, wound up at last, with a bow on.
      yarnBall(c, 236, floor - 30, 42, ["#54306e", "#c2314f", "#2f9e8f", "#e0a32e", "#5a7be0"], t);
      for (const side of [-1, 1]) blob(c, "#ffd447", poly([236, floor - 72], [236 + side * 24, floor - 84], [236 + side * 24, floor - 62]));
      blob(c, "#ffd447", oval(236, floor - 72, 5, 5));
      for (const side of [-1, 1]) {
        blob(c, "#ffe27a", oval(236 + side * 14, floor - 38, 9, 7), 2);
        stroke(c, DUNGEON_INK, 3, (p) => p.arc(236 + side * 14, floor - 40, 5, 0, Math.PI)); // fast asleep
      }
    }
    paintMaker(c, go.maker, go.end === "won" ? 130 : 172, floor + 12, 1.5, t);
    this._paintSack(c, { treasure: Math.max(go.brought, 1) * 1.5 }, go.end === "won" ? 68 : 104, floor + 12);
  },
};
