// What the Movie Theatre's films look like (movietheatre.js has their titles, in
// the order they're shown): a poster for the foyer, and something moving on the screen.
//
// Every film has one picture of its own, `motif`, which is the middle of its poster
// and the star of its `scene`. A motif fits a square from -1 to 1 each way. A scene
// is drawn from the middle of the screen, in pixels, FILM_SCREEN wide and high,
// and is much the same on the left as on the right, like the theatre. `sky` is the
// two colours behind both, top and bottom, and `glow` the light the
// screen throws on the audience. `t` is real seconds, so a film plays
// at the same speed however fast the tower runs, as the arcade's games do.
//
// This file only draws, on render.js's canvas. Everything here is our own.

const FILM_SCREEN = { width: 168, height: 25 };

// A few brushes, to keep the pictures short.
const Brush = {
  box(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  },
  disc(x, y, r, color, tall = r) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, r, tall, 0, 0, Math.PI * 2);
    ctx.fill();
  },
  shape(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  },
  line(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.stroke();
  },
  ring(x, y, r, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  },
  heart(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.bezierCurveTo(x - 2 * r, y - r * 0.4, x - r * 0.8, y - r * 1.5, x, y - r * 0.4);
    ctx.bezierCurveTo(x + r * 0.8, y - r * 1.5, x + 2 * r, y - r * 0.4, x, y + r);
    ctx.fill();
  },
  // Draw something the size of 1 at (x, y), `size` times as big, leaning by `turn`.
  at(x, y, size, draw, turn = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(size, size);
    draw();
    ctx.restore();
  },
  // The same again on the other side.
  bothSides(draw) {
    for (const side of [1, -1]) {
      ctx.save();
      ctx.scale(side, 1);
      draw(side);
      ctx.restore();
    }
  },
};

const FILM_ART = {
  // A magnifying glass over a line of very suspicious red stitches.
  stitch: {
    sky: ["#16233f", "#33507a"], glow: "150, 185, 255",
    motif() {
      for (const x of [-0.9, -0.45, 0, 0.45]) Brush.line([[x, 0.05], [x + 0.28, -0.15]], "#ff5a5a", 0.13);
      Brush.disc(0, -0.15, 0.6, "rgba(200, 230, 255, 0.35)");
      Brush.ring(0, -0.15, 0.6, "#f0cf85", 0.15);
      Brush.line([[0, 0.5], [0, 1]], "#c98b3c", 0.24);
    },
    scene(t) {
      const sewn = (t * 9) % 110;
      Brush.bothSides(() => {
        Brush.shape([[40, 13], [30 + 22 * Math.sin(t * 0.7), -13], [56 + 22 * Math.sin(t * 0.7), -13]], "rgba(255, 245, 190, 0.22)"); // a searchlight
        for (let x = 84; x > 84 - sewn && x > 14; x -= 7) Brush.line([[x, 3], [x - 4, 1]], "#ff5a5a", 1.4);
      });
      Brush.at(2.5 * Math.sin(t * 1.3), 0, 11, this.motif);
    },
  },
  // One bobbin, alone at sundown.
  bobbin: {
    sky: ["#b2434a", "#f6b25e"], glow: "255, 185, 120",
    motif() {
      Brush.box(-0.45, -0.55, 0.9, 1.1, "#3f8fb0");
      for (let y = -0.4; y < 0.5; y += 0.22) Brush.line([[-0.45, y], [0.45, y - 0.08]], "#bfe6f2", 0.06);
      for (const y of [-0.8, 0.55]) Brush.box(-0.75, y, 1.5, 0.25, "#7a4a28");
    },
    scene(t) {
      Brush.disc(0, 6, 13, "#ffe08a");
      Brush.box(-84, 7, 168, 6, "#8a3b34");
      Brush.bothSides(() => {
        Brush.shape([[40, 7], [52, -3], [66, -3], [78, 7]], "#a04a3e"); // a far hill
        const x = 84 - ((t * 8) % 70); // tumbleweed, of thread
        for (const r of [3, 2, 1]) Brush.ring(x, 6 - Math.abs(2 * Math.sin(t * 3)), r, "#f4dcc0", 0.6);
      });
      Brush.at(0, 1, 8, this.motif);
    },
  },
  // It likes wool.
  moth: {
    sky: ["#2a1a4a", "#7a3f7c"], glow: "215, 160, 255",
    motif(t = 0) {
      const spread = 0.8 + 0.2 * Math.sin(t * 6);
      Brush.bothSides(() => {
        Brush.shape([[0, -0.1], [spread, -0.85], [spread * 1.05, -0.15], [0.1, 0.25]], "#d8b27a");
        Brush.shape([[0, 0.05], [spread * 0.8, 0.2], [spread * 0.5, 0.75], [0.05, 0.4]], "#b98a55");
        Brush.disc(spread * 0.65, -0.4, 0.14, "#5a2e5f");
        Brush.line([[0.05, -0.45], [0.3, -0.9]], "#f4dcc0", 0.06);
        Brush.disc(0.11, -0.36, 0.08, "#ff5a5a");
      });
      Brush.disc(0, 0, 0.14, "#6b4630", 0.45);
    },
    scene(t) {
      Brush.bothSides(() => {
        Brush.shape([[70, 13], [0, -6], [14, -10]], "rgba(255, 245, 190, 0.2)");
        [[14, 6], [24, 10], [34, 5], [45, 12], [57, 8], [68, 11]].forEach(([x, high]) => {
          Brush.box(x, 13 - high, 9, high, "#1a1030");
          for (let y = 14.5 - high; y < 12; y += 3) Brush.box(x + 2, y, 1.5, 1.2, "#ffd76a");
        });
      });
      Brush.at(0, -1 + 1.5 * Math.sin(t * 2), 14, () => this.motif(t));
    },
  },
  // Something in there is still warm.
  kiln: {
    sky: ["#150f22", "#402032"], glow: "255, 140, 70",
    motif(t = 0) {
      Brush.disc(0, -0.1, 0.8, "#8c4a36");
      Brush.box(-0.8, -0.1, 1.6, 1, "#8c4a36");
      for (const y of [-0.35, 0, 0.35, 0.7]) Brush.line([[-0.75, y], [0.75, y]], "#6b3427", 0.06);
      Brush.disc(0, 0.3, 0.42, `rgba(255, ${150 + 40 * Math.sin(t * 9)}, 60, 1)`);
      Brush.box(-0.42, 0.3, 0.84, 0.6, `rgba(255, ${150 + 40 * Math.sin(t * 9)}, 60, 1)`);
      for (const x of [-0.17, 0.17]) Brush.disc(x, 0.35, 0.09, "#3a1410"); // eyes, in the fire
    },
    scene(t) {
      Brush.disc(0, 4, 40 + 3 * Math.sin(t * 7), "rgba(255, 130, 50, 0.18)", 14);
      Brush.bothSides(() => {
        [24, 38, 52, 66, 79].forEach((x, i) => { // pots that hop when nobody's looking
          const hop = Math.max(0, 5 * Math.sin(t * 3 - i * 0.9) - 3);
          Brush.disc(x, 9 - hop, 4, ["#d2965a", "#7fa6b8", "#c96a4a", "#9fb06a", "#b98ac0"][i], 3.6);
          Brush.box(x - 2.2, 4.2 - hop, 4.4, 2, "#f0d3a8");
        });
      });
      Brush.at(0, 1, 12, () => this.motif(t));
    },
  },
  // They were knitted for each other. By somebody in a hurry.
  mittens: {
    sky: ["#8fc7e8", "#e6f4fb"], glow: "205, 235, 255",
    mitten(color) {
      Brush.disc(0, -0.3, 0.5, color, 0.6);
      Brush.box(-0.5, -0.3, 1, 0.8, color);
      Brush.disc(0.55, 0.05, 0.26, color, 0.32); // both thumbs on the same side: that's the trouble
      Brush.box(-0.55, 0.5, 1.1, 0.4, "#ffffff");
    },
    motif() {
      Brush.at(-0.55, 0.15, 0.72, () => this.mitten("#d9486f"));
      Brush.at(0.45, 0.15, 0.72, () => this.mitten("#2f9e8f"));
      Brush.heart(-0.02, -0.72, 0.24, "#ff6f91");
    },
    scene(t) {
      const apart = 7 + 34 * (0.5 + 0.5 * Math.cos(t * 0.5));
      for (let i = 0; i < 26; i++) { // snow
        Brush.disc(((i * 37) % 168) - 84 + 3 * Math.sin(t + i), ((i * 11 + t * 6) % 27) - 13, 0.9, "#ffffff");
      }
      Brush.box(-84, 10, 168, 3, "#ffffff");
      Brush.at(-apart, 2 - Math.abs(Math.sin(t * 4)), 9, () => this.mitten("#d9486f"));
      Brush.at(apart, 2 - Math.abs(Math.sin(t * 4)), 9, () => this.mitten("#2f9e8f"));
      if (apart < 14) Brush.heart(0, -8, 3, "#ff6f91");
    },
  },
  // It weaves at night, and nobody has been near the pedals.
  loom: {
    sky: ["#10202a", "#2c5a5c"], glow: "140, 235, 210",
    motif(t = 0) {
      for (let x = -0.6; x < 0.7; x += 0.2) Brush.line([[x, -0.8], [x, 0.8]], "#d9f2e6", 0.05);
      Brush.box(-0.65, 0.2, 1.3, 0.55, "#7d5fb0");
      for (const x of [-0.85, 0.65]) Brush.box(x, -0.95, 0.2, 1.9, "#8a5a34");
      for (const y of [-0.95, 0.75]) Brush.box(-0.85, y, 1.7, 0.2, "#a86f42");
      for (const x of [-0.25, 0.25]) Brush.disc(x, -0.25, 0.15, "#c8ffe0", Math.sin(t * 0.9) > 0.96 ? 0.03 : 0.2); // it blinks
    },
    scene(t) {
      Brush.bothSides((side) => {
        for (const [x, late] of [[34, 0], [62, 2]]) { // ghosts, in a fringe
          const y = 1 + 3 * Math.sin(t * 1.2 + late);
          ctx.globalAlpha = 0.75;
          Brush.disc(x, y - 3, 5, "#e8fff6");
          Brush.box(x - 5, y - 3, 10, 7, "#e8fff6");
          for (let i = 0; i < 5; i++) Brush.box(x - 5 + i * 2.2, y + 4, 1.2, 2 + Math.sin(t * 5 + i), "#e8fff6");
          ctx.globalAlpha = 1;
          for (const eye of [-1.8, 1.8]) Brush.disc(x + eye, y - 3, 0.9, "#10202a");
        }
      });
      Brush.at(0, 0, 11.5, () => this.motif(t));
    },
  },
  // Every coat in town, done up with string.
  button: {
    sky: ["#3a3a52", "#8a7f9c"], glow: "235, 220, 255",
    motif() {
      Brush.disc(0, 0, 0.85, "#e0a92e");
      Brush.ring(0, 0, 0.68, "#b57f1c", 0.1);
      Brush.box(-0.84, -0.42, 1.68, 0.42, "#1e1a2a"); // the mask
      for (const x of [-0.3, 0.3]) {
        Brush.disc(x, -0.2, 0.17, "#ffffff");
        Brush.disc(x, -0.2, 0.08, "#1e1a2a");
        Brush.disc(x, 0.32, 0.1, "#7a5410");
      }
    },
    scene(t) {
      const beat = (t * 1.2) % 7;
      Brush.box(-84, 9, 168, 4, "#4c4560");
      Brush.disc(0, 9, 24, "rgba(255, 246, 200, 0.35)", 5);
      Brush.bothSides(() => {
        [26, 38, 50, 62, 74].forEach((x, i) => { // they go one by one
          const color = ["#d9486f", "#3f8fb0", "#7fb069", "#b06fc0", "#e07a2f"][i];
          if (i < beat - 1) return Brush.ring(x, 4, 4, "rgba(255, 255, 255, 0.35)", 0.6);
          Brush.disc(x, 4, 4, color);
          for (const dx of [-1.2, 1.2]) for (const dy of [-1.2, 1.2]) Brush.disc(x + dx, 4 + dy, 0.6, "#2b2b2b");
        });
      });
      Brush.at(0, 0, 11, this.motif, 0.15 * Math.sin(t * 2.4));
    },
  },
  // The dryer took the other one.
  sock: {
    sky: ["#6a1f2b", "#d9683a"], glow: "255, 170, 130",
    motif() {
      const sock = [[-0.45, -0.95], [0.25, -0.95], [0.25, 0.15], [0.85, 0.45], [0.75, 0.9], [-0.1, 0.9], [-0.45, 0.45]];
      Brush.shape(sock, "#f4f0e0");
      Brush.shape([[-0.45, -0.95], [0.25, -0.95], [0.25, -0.7], [-0.45, -0.7]], "#3f8fb0");
      Brush.shape([[-0.45, 0.1], [0.25, 0.1], [0.3, 0.3], [-0.45, 0.3]], "#3f8fb0");
      Brush.shape([[0.85, 0.45], [0.75, 0.9], [0.45, 0.9], [0.5, 0.28]], "#3f8fb0");
      for (const [x, lean] of [[-0.27, 0.1], [0.09, -0.1]]) { // it isn't happy about it
        Brush.disc(x, -0.3, 0.13, "#d62828");
        Brush.line([[x - 0.16, -0.5 - lean], [x + 0.16, -0.5 + lean]], "#2b2b2b", 0.09);
      }
    },
    scene(t) {
      Brush.bothSides(() => {
        Brush.line([[84, -11], [45, -8], [0, -11]], "#f4dcc0", 0.7); // the washing line
        [24, 40, 56, 72].forEach((x, i) => {
          Brush.at(x, -9, 1, () => {
            const color = ["#e0c341", "#7fb069", "#b06fc0", "#e8618c"][i];
            Brush.box(-2, 0, 4, 9, color);
            Brush.box(-2, 7, 7, 4, color);
          }, 0.25 * Math.sin(t * 2 + i));
        });
      });
      const size = 8 + 4 * Math.abs(Math.sin(t * 0.6)); // closer...
      Brush.at(0, 1, size, this.motif);
    },
  },
  // Nobody has ever seen the bottom.
  yarn: {
    sky: ["#3c2a5a", "#c77fa0"], glow: "255, 190, 220",
    ball(color, light) {
      Brush.disc(0, 0, 1, color);
      ctx.strokeStyle = light;
      ctx.lineWidth = 0.1;
      for (const r of [0.35, 0.65, 0.95]) {
        ctx.beginPath();
        ctx.ellipse(0, 0, 0.95, r * 0.9, 0.6, 0.3, Math.PI - 0.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.9, 0.95, 0.6, Math.PI + 0.4, 2 * Math.PI - 0.4);
        ctx.stroke();
      }
    },
    motif() {
      Brush.at(0, 0.1, 0.8, () => this.ball("#e8618c", "#ffc2d6"));
      for (const side of [-1, 1]) {
        Brush.line([[side * 0.95, -0.9], [side * -0.55, 0.8]], "#f0cf85", 0.1); // needles, crossed
        Brush.disc(side * 0.95, -0.9, 0.13, "#f0cf85");
      }
    },
    scene(t) {
      const colors = [["#e8618c", "#ffc2d6"], ["#3f8fb0", "#bfe6f2"], ["#7fb069", "#d9f0c8"], ["#e0a92e", "#fbe7a6"]];
      Brush.bothSides(() => {
        for (let i = 0; i < 4; i++) { // hills of it, rolling by
          const x = (((i * 24 - t * 4) % 96) + 96) % 96;
          Brush.at(x + 12, 11, 11, () => this.ball(...colors[i]), -t * 0.35);
        }
      });
      // An explorer on top of the nearest, with a lantern.
      Brush.at(0, 13, 12, () => this.ball("#b06fc0", "#ecd0f2"));
      Brush.disc(0, -4, 9 + Math.sin(t * 5), "rgba(255, 235, 150, 0.35)");
      Brush.box(-1.5, -5, 3, 6, "#2b2340");
      Brush.disc(0, -6.5, 1.9, "#2b2340");
      for (const x of [-3, 3]) Brush.disc(x, -3, 1.1, "#fff3b8");
    },
  },
  // Bless you.
  teapot: {
    sky: ["#f3d7a6", "#e79a6a"], glow: "255, 225, 170",
    motif() {
      Brush.ring(-0.72, 0.1, 0.28, "#2f9e8f", 0.14); // handle
      Brush.shape([[0.5, 0.35], [1, -0.4], [0.82, -0.45], [0.45, -0.05]], "#2f9e8f"); // spout
      Brush.disc(0, 0.2, 0.68, "#35b39c", 0.6);
      Brush.box(-0.32, -0.5, 0.64, 0.13, "#1f8f7c");
      Brush.disc(0, -0.6, 0.12, "#f0cf85");
      for (const x of [-0.2, 0.25]) Brush.disc(x, 0.1, 0.07, "#1e1e1e");
      Brush.disc(0.03, 0.34, 0.09, "#f4a6a0");
    },
    scene(t) {
      const beat = t % 4; // it builds up, and then...
      const sneeze = beat > 3;
      Brush.box(-84, 9, 168, 4, "#8a5a34");
      Brush.bothSides(() => {
        [30, 46, 62, 78].forEach((x, i) => { // cups, hanging on
          const lean = sneeze ? 0.5 : 0;
          Brush.at(x, 8, 1, () => {
            Brush.box(-3, -5, 6, 5, ["#d9486f", "#3f8fb0", "#e0c341", "#b06fc0"][i]);
            Brush.ring(3.6, -2.8, 1.4, "#ffffff", 0.8);
          }, lean);
        });
        if (sneeze) for (let i = 0; i < 8; i++) Brush.disc(12 + (beat - 3) * (20 + i * 7), -6 + ((i * 5) % 12), 1.6 + (i % 3), "rgba(255, 255, 255, 0.8)");
      });
      Brush.at(sneeze ? 1.5 * Math.sin(t * 40) : 0, 0.5, 11 + (sneeze ? 0 : beat * 0.5), this.motif);
    },
  },
  // Two carpenters. One workbench.
  sawdust: {
    sky: ["#7a4a5e", "#f2b98a"], glow: "255, 200, 170",
    motif() {
      Brush.box(-0.95, -0.7, 1.9, 1.4, "#c98b4a");
      for (const y of [-0.45, -0.1, 0.25, 0.55]) Brush.line([[-0.95, y], [-0.4, y + 0.06], [0.4, y - 0.06], [0.95, y]], "#a86f38", 0.05);
      Brush.heart(0, 0.05, 0.42, "#8f2339");
    },
    carpenter(color) {
      Brush.box(-2, -3, 4, 9, color);
      Brush.disc(0, -5.5, 2.3, "#f2d2b0");
      Brush.box(-2.6, -8, 5.2, 1.6, "#5a3d28"); // a flat cap
    },
    scene(t) {
      const near = 20 + 12 * Math.cos(t * 0.45);
      for (let i = 0; i < 40; i++) { // sawdust, in the evening sun
        Brush.box(((i * 29) % 168) - 84 + 2 * Math.sin(t * 0.8 + i), ((i * 7 + t * 4) % 27) - 13, 1.2, 1.2, "#ffe6b0");
      }
      Brush.box(-84, 9, 168, 4, "#6b4630");
      Brush.at(-near, 3, 1, () => this.carpenter("#3f6f8f"));
      Brush.at(near, 3, 1, () => this.carpenter("#4f7f46"));
      Brush.at(0, 5, 6, this.motif);
      if (near < 14) Brush.heart(0, -6, 2.6 + 0.5 * Math.sin(t * 4), "#ff6f91");
    },
  },
  // It's still in the carpet.
  glitter: {
    sky: ["#3a1f5c", "#a04fa8"], glow: "255, 215, 255",
    twinkle(x, y, size, color) {
      Brush.shape([[x, y - size], [x + size * 0.25, y - size * 0.25], [x + size, y], [x + size * 0.25, y + size * 0.25], [x, y + size],
        [x - size * 0.25, y + size * 0.25], [x - size, y], [x - size * 0.25, y - size * 0.25]], color);
    },
    motif() {
      Brush.box(-0.45, -0.25, 0.9, 1.1, "rgba(215, 240, 255, 0.65)"); // a jar, open
      Brush.box(-0.4, 0.15, 0.8, 0.65, "#ffd447");
      Brush.box(-0.55, -0.4, 1.1, 0.17, "#f4f4f4");
      for (const [x, y, size, color] of [[0, -0.72, 0.28, "#ffffff"], [-0.6, -0.65, 0.2, "#ff8fc0"], [0.6, -0.65, 0.2, "#7fe0e8"], [-0.75, 0.2, 0.17, "#ffd447"], [0.75, 0.2, 0.17, "#ffd447"]]) {
        this.twinkle(x, y, size, color);
      }
    },
    scene(t) {
      const colors = ["#ffd447", "#ff8fc0", "#7fe0e8", "#ffffff"];
      Brush.bothSides(() => {
        for (let i = 0; i < 30; i++) { // up out of the jar, and everywhere
          const age = (t * 0.35 + i * 0.137) % 1;
          const x = 4 + age * (18 + ((i * 23) % 64));
          const y = -4 - 22 * age + 38 * age * age * (0.7 + (i % 5) * 0.1);
          this.twinkle(x, Math.min(y, 11), 1.2 + Math.abs(Math.sin(t * 5 + i)) * 1.3, colors[i % 4]);
        }
      });
      Brush.at(0, 3, 10, () => this.motif());
    },
  },
  // One small patch for a grandmother.
  quilt: {
    sky: ["#070a1c", "#1f2b5e"], glow: "170, 190, 255",
    motif(t = 0) {
      const flame = 0.25 + 0.1 * Math.sin(t * 15);
      for (const x of [-0.4, 0, 0.4]) Brush.shape([[x - 0.15, 0.55], [x + 0.15, 0.55], [x, 0.7 + flame]], "#ffb04f");
      const patches = ["#d9486f", "#ffd447", "#d9486f", "#4fb0c8", "#ffffff", "#4fb0c8", "#d9486f", "#ffd447", "#d9486f"];
      patches.forEach((color, i) => Brush.box(-0.66 + (i % 3) * 0.44, -0.8 + Math.floor(i / 3) * 0.44, 0.44, 0.44, color));
      Brush.heart(0, -0.13, 0.13, "#d9486f");
    },
    scene(t) {
      Brush.bothSides(() => {
        for (let i = 0; i < 22; i++) { // stars, streaming past
          const x = ((i * 31) % 84 + t * (6 + (i % 4) * 5)) % 84;
          Brush.box(x, ((i * 17) % 25) - 12.5, 1 + (i % 3) * 1.1, 0.9, "#ffffff");
        }
        Brush.disc(60, -2, 6, "#e0a46a"); // a planet of its own each side, in a ring of yarn
        Brush.line([[50, 1], [60, -1], [70, -5]], "#f4a6c0", 1);
      });
      Brush.at(0, -1 + Math.sin(t * 2), 11, () => this.motif(t));
    },
  },
  // Four legs. One of them is lying.
  table: {
    sky: ["#28402f", "#7d9a63"], glow: "215, 240, 170",
    motif() {
      Brush.box(-0.95, -0.15, 1.9, 0.2, "#c98b4a");
      for (const [x, long] of [[-0.8, 0.8], [-0.3, 0.8], [0.18, 0.8], [0.66, 0.6]]) Brush.box(x, 0.05, 0.14, long, "#a86f38"); // one's short
      ctx.fillStyle = "#fff3b8";
      ctx.font = "bold 1px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText("?", 0, -0.25);
    },
    scene(t) {
      const tip = 0.14 * Math.sin(t * 2.2);
      Brush.box(-84, 10, 168, 3, "#1e2f22");
      Brush.bothSides(() => { // everybody's a suspect
        [34, 50, 66].forEach((x, i) => {
          Brush.shape([[x - 4, 10], [x - 3, 1], [x + 3, 1], [x + 4, 10]], "#1a261d");
          Brush.disc(x, -1.5, 2.6, "#1a261d");
          Brush.box(x - 4, -3.6, 8, 1.1, "#1a261d"); // a hat
          if (Math.sin(t * 1.5 + i * 2) > 0) for (const eye of [-1, 1]) Brush.disc(x + eye, -1.5, 0.6, "#fff3b8");
        });
      });
      Brush.at(0, 2, 13, () => this.motif(), tip);
    },
  },
};

// A film's sky, over a rectangle.
function drawFilmSky({ sky }, left, top, width, height) {
  const fade = ctx.createLinearGradient(0, top, 0, top + height);
  fade.addColorStop(0, sky[0]);
  fade.addColorStop(1, sky[1]);
  ctx.fillStyle = fade;
  ctx.fillRect(left, top, width, height);
}

// A poster, `middle` its middle: the picture in a gilt frame, with a band for the
// names. (Too small for words, so the one in the other wing can be its mirror image.)
function drawPoster(key, middle, top, width, height) {
  const art = FILM_ART[key];
  const left = middle - width / 2;
  Brush.box(left - 1.5, top - 1.5, width + 3, height + 3, "#d9ac54");
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  drawFilmSky(art, left, top, width, height);
  Brush.at(middle, top + height * 0.42, width * 0.44, () => art.motif());
  Brush.box(left + 2, top + height - 4, width - 4, 1.2, "#fff6e0");
  Brush.box(left + 4, top + height - 2, width - 8, 0.8, "#fff6e0");
  ctx.restore();
}

// What's on the screen, its top left corner at (left, top).
function drawFilm(key, left, top, t) {
  const art = FILM_ART[key];
  const { width, height } = FILM_SCREEN;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width, height);
  ctx.clip();
  drawFilmSky(art, left, top, width, height);
  ctx.translate(left + width / 2, top + height / 2);
  art.scene(t);
  ctx.restore();
}

// The film's name on the screen while people find their seats.
function drawTitleCard({ key, title }, left, top) {
  const { width, height } = FILM_SCREEN;
  drawFilmSky(FILM_ART[key], left, top, width, height);
  ctx.fillStyle = "#fff6e0";
  ctx.font = "bold 11px serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, left + width / 2, top + height / 2 + 1, width - 16);
}
