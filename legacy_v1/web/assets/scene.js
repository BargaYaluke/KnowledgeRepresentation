/* Original 384 x 192 pixel scenery. All artwork uses integer coordinates and a
 * limited palette. A cached background keeps animated frames inexpensive. */
(() => {
  'use strict';

  const WIDTH = 384,
    HEIGHT = 192,
    DECK = 145;
  const ink = '#0b1724',
    dark = '#142937',
    metal = '#304b56';
  const rim = '#536968',
    pale = '#90a39a',
    rust = '#996447';
  const ochre = '#c78a50',
    gold = '#efbe73',
    lamp = '#ffe2a3';
  const sea = '#458c98',
    mint = '#9de4cb';

  // Straight pixel rows keep even diagonal hull plates and sea cliffs crisp.
  function brush(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = false;
    function box(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
    }
    function line(x0, y0, x1, y1, color, size = 1) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0),
        dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1,
        sy = y0 < y1 ? 1 : -1;
      let error = dx + dy;
      while (true) {
        box(x0, y0, size, size, color);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * error;
        if (e2 >= dy) {
          error += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          error += dx;
          y0 += sy;
        }
      }
    }
    function poly(points, color) {
      const ys = points.map((p) => p[1]);
      for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
        const cuts = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i],
            b = points[(i + 1) % points.length];
          if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y))
            cuts.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
        }
        cuts.sort((a, b) => a - b);
        for (let j = 0; j + 1 < cuts.length; j += 2)
          box(Math.ceil(cuts[j]), y, Math.ceil(cuts[j + 1]) - Math.ceil(cuts[j]), 1, color);
      }
    }
    function round(x, y, w, h, cut, color) {
      poly(
        [
          [x + cut, y],
          [x + w - cut, y],
          [x + w, y + cut],
          [x + w, y + h - cut],
          [x + w - cut, y + h],
          [x + cut, y + h],
          [x, y + h - cut],
          [x, y + cut],
        ],
        color,
      );
    }
    return { ctx, box, line, poly, round };
  }

  function noise(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function scatter(p, count, seed, x, y, w, h, colors) {
    const r = noise(seed);
    for (let i = 0; i < count; i++)
      p.box(x + r() * w, y + r() * h, r() > 0.8 ? 2 : 1, 1, colors[i % colors.length]);
  }
  function kelp(p, x, y, h, color, seed) {
    let px = x;
    for (let n = 0; n < h; n += 3) {
      const xx = Math.round(x + Math.sin(n * 0.13 + seed) * (1 + (n / h) * 3));
      p.line(px, y - n + 2, xx, y - n, color, 2);
      if (n % 6 === 0) p.line(xx, y - n, xx + (n % 12 === 0 ? 4 : -3), y - n - 3, color);
      px = xx;
    }
  }
  function rocks(p, base, span, seed, color) {
    const r = noise(seed),
      points = [
        [-8, HEIGHT],
        [-8, base],
      ];
    for (let x = -8; x < WIDTH + 12; x += 4 + Math.floor(r() * 9)) {
      const slope =
        Math.sin(x * 0.024 + seed) * 0.56 + Math.cos(x * 0.063 + seed) * 0.28 + r() * 0.31;
      points.push([x, Math.floor(base + slope * span)]);
    }
    points.push([WIDTH + 14, base], [WIDTH + 14, HEIGHT]);
    p.poly(points, color);
  }
  function ocean(p, seed, night = false) {
    const bands = night
      ? ['#15334c', '#163852', '#183f56', '#194252', '#193d4b', '#173846']
      : ['#265363', '#2b5b69', '#305d69', '#315e67', '#2a5660', '#284c59'];
    bands.forEach((col, i) => p.box(0, i * 32, WIDTH, 32, col));
    // Long, interrupted shafts of surface light.
    p.poly(
      [
        [38, 0],
        [53, 0],
        [4, 100],
        [-8, 100],
      ],
      night ? '#1a4057' : '#356673',
    );
    p.poly(
      [
        [64, 0],
        [70, 0],
        [15, 115],
        [11, 115],
      ],
      night ? '#1a4057' : '#356673',
    );
    p.poly(
      [
        [211, 0],
        [243, 0],
        [166, 132],
        [151, 132],
      ],
      night ? '#1d4457' : '#376775',
    );
    p.poly(
      [
        [250, 0],
        [259, 0],
        [193, 125],
        [189, 125],
      ],
      night ? '#1d4457' : '#376775',
    );
    scatter(p, 135, 1463 + seed, 0, 0, WIDTH, 143, ['#42717b', '#355966', '#59838a']);
    rocks(p, 97, 26, 67, '#264854');
    const r = noise(822);
    for (let j = 0; j < 44; j++) {
      const x = Math.floor(r() * WIDTH),
        h = Math.floor(r() * 38);
      p.box(x, 114 - h, 3 + r() * 3, h, '#264854');
      if (j % 6 === 0) {
        p.box(x - 4, 115 - h, 12, 2, '#264854');
        p.box(x, 108 - h, 1, 8, '#264854');
      }
    }
    for (let i = 0; i < 13; i++) {
      const x = (i * 47 + 53) % 362,
        y = 29 + ((i * 31) % 59);
      p.box(x, y, 3, 1, '#254754');
      p.box(x + 3, y - 1, 1, 1, '#254754');
    }
    rocks(p, 122, 26, 445, '#203d4a');
    for (let i = 0; i < 30; i++)
      kelp(p, (i * 31 + 3) % WIDTH, 137 + (i % 6), 11 + ((i * 17) % 28), '#23414b', i);
    rocks(p, 147, 22, 132, '#193440');
  }
  function sub(p, x, y, scale = 1) {
    // Survey submersible: ballast tanks, brass pressure shell and glass canopy.
    const r = (a, b, w, h, c) => p.box(x + a * scale, y + b * scale, w * scale, h * scale, c);
    const body = (a, b, w, h, cut, c) =>
      p.round(x + a * scale, y + b * scale, w * scale, h * scale, cut * scale, c);
    r(15, -7, 2, 11, metal);
    r(14, -8, 7, 2, pale);
    r(18, -5, 1, 6, rim);
    r(-8, 6, 2, 19, ink);
    r(-10, 8, 2, 6, rust);
    r(-6, 19, 2, 8, ochre);
    r(-6, 14, 9, 4, metal);
    body(0, 2, 56, 24, 7, ink);
    body(1, 3, 52, 19, 5, rust);
    body(1, 4, 49, 13, 4, ochre);
    r(6, 4, 28, 2, gold);
    r(7, 8, 8, 2, rust);
    r(7, 13, 8, 1, rust);
    body(33, 3, 18, 15, 4, '#2a555e');
    body(35, 4, 14, 10, 3, '#88bdaf');
    r(38, 5, 7, 2, '#c4dfbd');
    r(42, 7, 2, 7, sea);
    r(28, 1, 3, 19, rust);
    r(27, 3, 1, 11, gold);
    r(9, 18, 22, 2, '#794b3b');
    r(49, 13, 6, 3, lamp);
    r(9, 24, 2, 3, rim);
    r(42, 21, 2, 6, rim);
    r(7, 27, 40, 2, metal);
    r(10, 27, 35, 1, pale);
  }
  function pane(p, x, y, w, h) {
    // Paint only the frame; open glass reveals the ocean behind it.
    const k = 8;
    p.box(x, y, w, 3, ink);
    p.box(x, y + h - 4, w, 5, ink);
    p.box(x, y + 2, 4, h - 2, metal);
    p.box(x + w - 4, y, 4, h, ink);
    p.box(x + 3, y + 3, w - 7, 2, rim);
    p.box(x + 4, y + h - 5, w - 8, 2, '#619196');
    for (const a of [x + 4, x + w - 4 - k]) {
      p.line(a, y + 3, a + (a === x + 4 ? k : -k), y + 9, metal, 3);
    }
    for (let a = x + 35; a < x + w - 5; a += 43) {
      p.box(a, y + 4, 3, h - 8, '#233a45');
      p.box(a + 3, y + 4, 1, h - 8, '#526b70');
    }
  }
  function panel(p, x, y, w, h) {
    p.round(x, y, w, h, 3, ink);
    p.round(x + 1, y + 1, w - 2, h - 3, 2, metal);
    p.box(x + 3, y + 2, w - 6, 1, rim);
    p.box(x + 2, y + h - 5, w - 4, 2, dark);
    for (const a of [x + 3, x + w - 5])
      for (const b of [y + 4, y + h - 7]) {
        p.box(a, b, 2, 2, dark);
        p.box(a, b, 1, 1, pale);
      }
  }
  function tube(p, x, y, w, h, vertical = false, color = metal) {
    p.box(x, y, w, h, ink);
    p.box(x + 1, y + 1, w - 2, h - 2, color);
    if (vertical) {
      p.box(x + 2, y + 1, 1, h - 2, rim);
      for (let b = y + 8; b < y + h - 3; b += 16) {
        p.box(x - 1, b, w + 2, 3, dark);
        p.box(x, b, w, 1, rim);
      }
    } else {
      p.box(x + 1, y + 1, w - 2, 1, rim);
      for (let a = x + 8; a < x + w - 3; a += 21) {
        p.box(a, y - 1, 3, h + 2, dark);
        p.box(a, y, 1, h, rim);
      }
    }
  }
  function stripe(p, x, y, w) {
    p.box(x, y, w, 4, '#574335');
    for (let a = x; a < x + w - 3; a += 7)
      for (let i = 0; i < 3; i++) p.box(a + 2 - i, y + i, 3, 1, ochre);
  }
  function gauge(p, x, y, r = 8) {
    p.round(x - r, y - r, 2 * r, 2 * r, Math.ceil(r * 0.52), ink);
    p.round(x - r + 1, y - r + 1, 2 * r - 2, 2 * r - 2, Math.ceil(r * 0.45), rim);
    p.round(x - r + 2, y - r + 2, 2 * r - 4, 2 * r - 4, Math.ceil(r * 0.4), '#c6c6a7');
    for (const [a, b] of [
      [-0.55, -0.2],
      [-0.33, -0.5],
      [0, -0.62],
      [0.33, -0.48],
      [0.55, -0.2],
    ])
      p.box(x + a * r, y + b * r, 1, 2, '#6a7972');
    p.line(x - 1, y + 1, x + Math.floor(r * 0.44), y - Math.floor(r * 0.48), '#965642');
    p.box(x - 1, y, 3, 2, dark);
  }
  const digits = [
    '111101101101111',
    '010110010010111',
    '111001111100111',
    '111001111001111',
    '101101111001001',
    '111100111001111',
    '111100111101111',
    '111001010010010',
    '111101111101111',
    '111101111001111',
  ];
  function serial(p, n, x, y) {
    const num = String(n).padStart(2, '0');
    for (let i = 0; i < 2; i++)
      Array.from(digits[Number(num[i])]).forEach((v, k) => {
        if (v === '1') p.box(x + i * 8 + (k % 3) * 2, y + Math.floor(k / 3) * 2, 2, 2, '#9faaa0');
      });
  }
  function architecture(p, code, accent) {
    // A cutaway pressure hull, with the sea visible through the left gallery.
    p.poly(
      [
        [0, 0],
        [384, 0],
        [384, 128],
        [195, 128],
        [190, 113],
        [190, 47],
        [178, 32],
        [30, 32],
        [20, 43],
        [20, 120],
        [0, 131],
      ],
      dark,
    );
    for (let a = 200; a < WIDTH; a += 34) {
      panel(p, a, 33, 33, 77);
      p.box(a + 3, 38, 27, 1, '#374a52');
      p.box(a + 4, 104, 22, 1, ink);
    }
    p.box(8, 12, 372, 11, ink);
    tube(p, 7, 13, 372, 7);
    tube(p, 14, 23, 362, 4);
    pane(p, 17, 31, 176, 83);
    for (const x of [9, 183, 366]) {
      p.poly(
        [
          [x, 24],
          [x + 9, 24],
          [x + 9, 87],
          [x + 17, 114],
          [x + 15, 137],
          [x + 3, 137],
          [x + 4, 113],
          [x, 91],
        ],
        '#344853',
      );
      p.line(x + 1, 26, x + 1, 89, rim);
      p.line(x + 1, 90, x + 6, 111, rim);
      stripe(p, x + 3, 117, 10);
      p.box(x + 4, 28, 3, 2, pale);
    }
    p.box(0, 0, WIDTH, 6, ink);
    for (let a = 4; a < WIDTH; a += 63) {
      p.poly(
        [
          [a, 0],
          [a + 38, 0],
          [a + 22, 12],
          [a + 14, 12],
        ],
        ink,
      );
      p.line(a + 16, 10, a + 34, 1, '#35464c');
    }
    p.box(37, 25, 35, 5, ink);
    p.box(40, 27, 29, 2, accent);
    p.box(205, 25, 24, 5, ink);
    p.box(207, 26, 20, 2, accent);
    p.box(198, 45, 24, 18, '#273b44');
    serial(p, code, 202, 48);
    p.box(199, 66, 20, 2, accent);
    scatter(p, 35, code * 45, 192, 68, 160, 45, ['#384c53', '#435158']);
  }
  function deck(p) {
    p.box(0, DECK, WIDTH, 47, ink);
    p.box(0, DECK, WIDTH, 2, '#9aaba0');
    p.box(0, DECK + 2, WIDTH, 2, '#485e62');
    for (let x = -5; x < WIDTH; x += 24) {
      p.box(x, DECK - 1, 19, 1, '#607573');
      p.box(x + 2, DECK + 5, 20, 4, metal);
      p.box(x + 3, DECK + 5, 2, 1, pale);
    }
    for (let x = -25; x < WIDTH; x += 64) {
      p.line(x, DECK + 10, x + 31, 186, '#263742', 5);
      p.line(x + 31, 186, x + 62, DECK + 10, '#263742', 5);
      p.line(x + 1, DECK + 10, x + 32, 185, '#435058');
      p.box(x + 1, DECK + 10, 3, 35, '#30414a');
    }
    tube(p, 0, 173, WIDTH, 5);
    p.box(0, 189, WIDTH, 3, '#102632');
  }
  function rail(p, x, to) {
    for (let a = x; a < to; a += 23) {
      p.box(a, 128, 2, 17, '#34484e');
      p.box(a, 128, 1, 14, '#72817b');
    }
    p.box(x, 126, to - x, 2, '#828b7b');
    p.box(x, 128, to - x, 1, '#334650');
    p.box(x, 134, to - x, 1, metal);
  }
  function crate(p, x, y, w = 27) {
    p.round(x, y - 17, w, 17, 2, ink);
    p.box(x + 1, y - 15, w - 2, 13, '#655649');
    p.box(x + 2, y - 15, w - 4, 1, '#a88761');
    p.box(x + 3, y - 12, w - 6, 6, '#473f39');
    for (let a = x + 3; a < x + w - 2; a += w - 9) {
      p.box(a, y - 15, 3, 15, '#96775c');
      p.box(a, y - 14, 1, 9, '#c0a079');
    }
    p.box(x + w / 2 - 2, y - 8, 5, 3, '#c5b491');
  }
  function cylinder(p, x, y, h, shade) {
    p.round(x, y - h, 12, h, 3, ink);
    p.round(x + 1, y - h + 2, 10, h - 3, 2, shade);
    p.box(x + 3, y - h + 3, 2, h - 8, '#9db8a9');
    p.box(x + 1, y - h + 6, 10, 3, dark);
    p.box(x + 1, y - 7, 10, 3, dark);
    p.box(x + 4, y - h - 3, 4, 3, rim);
  }
  function display(p, x, y, w, h, color = sea) {
    p.round(x, y, w, h, 3, ink);
    p.box(x + 2, y + 2, w - 4, h - 4, '#254350');
    for (let a = x + 5; a < x + w - 3; a += 7) p.box(a, y + 4, 1, h - 8, '#305463');
    for (let b = y + 5; b < y + h - 4; b += 5) p.box(x + 4, b, w - 8, 1, '#305463');
    let old = y + h / 2;
    for (let i = 3; i < w - 4; i++) {
      const b = Math.round(y + h / 2 + Math.sin(i * 0.45) * 2 + (i % (w - 8) === 10 ? -4 : 0));
      p.line(x + i - 1, old, x + i, b, color);
      old = b;
    }
  }
  function cog(p, x, y, r) {
    p.round(x - r, y - r, r * 2, r * 2, Math.floor(r * 0.55), ink);
    p.round(x - r + 2, y - r + 2, r * 2 - 4, r * 2 - 4, Math.floor(r * 0.44), rust);
    p.round(x - r + 5, y - r + 5, r * 2 - 10, r * 2 - 10, Math.floor(r * 0.35), dark);
    p.line(x - r + 3, y - r + 3, x + r - 4, y + r - 4, ochre, 2);
    p.line(x - r + 3, y + r - 4, x + r - 4, y - r + 3, ochre, 2);
    p.box(x - 2, y - 2, 5, 5, gold);
  }
  function hatch(p, x, y, w, h, open) {
    p.round(x, y, w, h, 9, ink);
    p.round(x + 2, y + 2, w - 4, h - 2, 7, '#687777');
    p.round(x + 4, y + 5, w - 8, h - 5, 5, '#283b48');
    if (open) {
      p.round(x + 9, y + 9, w - 18, h - 9, 4, '#102430');
      p.box(x + 13, y + 11, 2, h - 12, '#3b555c');
    } else {
      p.round(x + 8, y + 8, w - 16, h - 8, 4, '#415662');
      p.box(x + w / 2, y + 8, 2, h - 8, ink);
      cog(p, x + w / 2, y + h / 2, 10);
    }
    for (let a = y + 12; a < y + h - 5; a += 12) {
      p.box(x + 2, a, 2, 2, pale);
      p.box(x + w - 5, a, 2, 2, pale);
    }
  }
  function dock(p) {
    // Dry dock crane and survey sub, suspended from two overhead slings.
    for (const a of [253, 314]) {
      p.box(a, 28, 3, 24, dark);
      p.box(a, 29, 1, 21, rim);
      p.line(a, 50, a - 8, 69, rim);
    }
    sub(p, 227, 58, 2);
    p.box(216, 125, 141, 4, metal);
    p.box(216, 125, 141, 1, pale);
    stripe(p, 221, 128, 128);
    p.box(223, 132, 6, 13, dark);
    p.box(344, 132, 6, 13, dark);
    crate(p, 12, 145, 26);
    crate(p, 36, 145, 24);
  }
  function hub(p, locked) {
    hatch(p, 254, 45, 60, 100, !locked);
    tube(p, 228, 53, 9, 88, true);
    gauge(p, 231, 76, 8);
    panel(p, 322, 72, 27, 35);
    p.box(328, 80, 15, 3, locked ? ochre : mint);
    p.box(328, 88, 7, 1, rim);
    p.box(10, 115, 12, 29, metal);
    cog(p, 16, 110, 9);
  }
  function stacks(p) {
    for (let a = 226; a < 359; a += 32) {
      panel(p, a, 52, 31, 79);
      for (let b = 58; b < 126; b += 10) {
        p.box(a + 5, b, 21, 7, '#223a49');
        p.box(a + 7, b + 1, 1, 3, sea);
        p.box(a + 10, b + 2, 8, 1, rim);
        p.box(a + 20, b + 1, 3, 1, b % 4 ? mint : ochre);
      }
    }
  }
  function supply(p) {
    for (let a = 227; a < 364; a += 42) {
      p.box(a, 60, 4, 85, ink);
      p.box(a, 61, 1, 82, rim);
      for (const y of [90, 122]) {
        p.box(a, y, 40, 4, metal);
        p.box(a, y, 40, 1, pale);
        if (a === 269 || y === 90) {
          for (let i = 0; i < 2; i++) cylinder(p, a + 5 + i * 16, y, 18 + i * 2, '#64928c');
        } else crate(p, a + 5, y, 27);
      }
    }
    crate(p, 12, 145, 37);
    crate(p, 19, 129, 28);
  }
  function control(p) {
    panel(p, 225, 45, 122, 51);
    display(p, 232, 53, 46, 29, '#93dcb8');
    display(p, 280, 53, 26, 30, '#e4b978');
    display(p, 309, 54, 31, 16);
    p.box(311, 75, 23, 3, '#536b6d');
    p.poly(
      [
        [219, 98],
        [341, 98],
        [353, 113],
        [350, 120],
        [218, 120],
      ],
      metal,
    );
    p.line(221, 98, 340, 98, pale);
    p.box(218, 119, 132, 4, ink);
    for (let i = 0; i < 19; i++)
      p.box(228 + i * 6, 105 + (i % 3) * 2, 4, 2, [gold, sea, rim][i % 3]);
    p.box(225, 123, 7, 22, dark);
    p.box(338, 123, 7, 22, dark);
    p.box(292, 120, 4, 16, metal);
    p.box(280, 123, 24, 5, ink);
    p.box(282, 120, 23, 4, rust);
  }
  function spareRack(p, x, y, devices) {
    p.box(x, y - 30, 19, 31, ink);
    p.box(x + 1, y - 29, 17, 3, metal);
    p.box(x + 2, y - 25, 2, 25, rim);
    p.box(x + 2, y - 1, 15, 2, rim);
    if (devices.rack_full !== false) cylinder(p, x + 4, y - 1, 23, '#648a84');
    if (devices.rack_released === false && devices.rack_full !== false) {
      p.box(x + 1, y - 12, 17, 3, ochre);
      p.box(x + 8, y - 13, 4, 5, dark);
    }
  }
  function transfer(p, _, devices) {
    hatch(p, 278, 53, 65, 76, true);
    stripe(p, 274, 53, 73);
    p.round(214, 115, 138, 19, 8, ink);
    p.round(216, 117, 134, 13, 5, '#596965');
    for (let x = 220; x < 347; x += 9) {
      p.round(x, 119, 7, 8, 2, dark);
      p.box(x + 2, 120, 2, 2, pale);
    }
    p.box(229, 133, 6, 12, metal);
    p.box(336, 133, 6, 12, metal);
    crate(p, 243, 115, 29);
    spareRack(p, 13, 145, devices);
  }
  function relay(p, _, devices) {
    const { grid_offline: offline, medical_power: medical, freight_diverted: spent } = devices;
    const coil = offline ? '#5e504d' : '#9a644b';
    for (let x = 226; x < 338; x += 23) {
      panel(p, x, 50, 20, 80);
      for (let y = 61; y < 98; y += 5) {
        p.box(x + 4, y, 12, 3, coil);
        p.box(x + 5, y, 9, 1, offline ? '#766960' : '#d6a877');
      }
      p.box(x + 7, 99, 4, 22, dark);
      p.box(x + 5, 103, 9, 6, ochre);
      p.box(x + 6, 55, 7, 2, offline ? '#ed8774' : medical ? mint : gold);
    }
    tube(p, 219, 132, 135, 6);
    p.box(327, 67, 8, 47, dark);
    const handle = medical || spent ? 119 : 81;
    p.line(330, 103, 342, handle, rust, 4);
    p.box(337, handle - 3, 12, 6, medical ? mint : gold);
    // Red trip beacon goes dark once the engineer restores freight.
    p.round(328, 37, 17, 10, 3, ink);
    p.round(
      331,
      39,
      11,
      5,
      2,
      offline ? '#f58f75' : medical ? '#98e4c4' : spent ? '#84c7ac' : '#906e4f',
    );
  }
  function manifold(p) {
    for (const [i, x] of [234, 267, 300, 333].entries()) {
      tube(p, x, 39, 12, 105, true, i % 2 ? metal : '#496165');
      gauge(p, x + 6, 61 + (i % 2) * 10, 10);
      if (i % 2 === 0) cog(p, x + 5, 104, 10);
    }
    tube(p, 214, 121, 145, 12);
    gauge(p, 286, 103, 14);
  }
  function infirmary(p, _, devices) {
    const on = devices.medical_power;
    const cross = on ? '#b6f5b1' : '#72877f';
    panel(p, 227, 47, 35, 37);
    p.box(242, 54, 6, 19, cross);
    p.box(235, 61, 20, 6, cross);
    hatch(p, 285, 41, 51, 92, true);
    p.round(294, 55, 33, 61, 8, on ? '#436f61' : '#304350');
    p.round(298, 58, 25, 49, 6, on ? '#7cac8e' : '#47606a');
    p.box(302, 63, 3, 30, on ? '#b4e1ad' : '#758c8a');
    p.box(313, 80, 5, 18, on ? '#467e6d' : '#344d59');
    p.box(307, 96, 14, 4, on ? '#80cfaa' : '#57716f');
    stripe(p, 290, 120, 40);
    p.box(302, 46, 16, 3, on ? '#a5ebb2' : '#596a63');
    display(p, 231, 91, 35, 22, on ? '#c6edad' : '#546d73');
    p.box(241, 113, 8, 30, metal);
  }
  const indoor = {
    dock,
    hub,
    archive: stacks,
    supply,
    control,
    transfer,
    relay,
    manifold,
    infirmary,
  };
  const roomOrder = Object.keys(indoor);
  // Pixel masks use one transparent cell (.) and palette indices. Feet rest
  // on the same deck line for all three independently positioned actors.
  const sprites = {
    diver: {
      colors: {
        k: ink,
        d: '#39505b',
        t: '#608b8f',
        l: '#c28d58',
        o: '#e3ac68',
        h: '#ffe6a6',
        m: '#6b453b',
        u: '#c7794f',
        b: '#295668',
        g: '#7dced0',
        w: '#d7f2d9',
      },
      pixels: [
        '........kkk.......',
        '......kldlllk.....',
        '.....klhoooook....',
        '....kloobbbbgok...',
        '....klobwgggbok...',
        '....kloobggbbok...',
        '..kkkmlollloook...',
        '.ktddkmllllmmk....',
        '.ktldkkdttddk.....',
        '.kttdkduuuomdk....',
        '.ktldkuuohomkkk...',
        '.ktldklmuuumkldk..',
        '.kttdklmlldmkldk..',
        '.kdddkdggddkkduk..',
        '..kkkklmdlmkkhhk..',
        '.....klmdkmk.kk...',
        '.....kldkkmk......',
        '.....ktdkktdk.....',
        '....kkddkkddkk....',
        '....khllkklllhk...',
        '....kkkkkkkkkkk...',
      ],
    },
    technician: {
      colors: {
        k: ink,
        d: '#475654',
        s: '#737c67',
        a: '#9fa18a',
        h: '#cfba91',
        v: '#90b7ad',
        b: '#3c5c63',
        w: '#cae1c7',
        t: '#c66f50',
        g: '#7d8d74',
      },
      pixels: [
        '......kkkk......',
        '.....ksshhk.....',
        '....kshhhshk....',
        '....ksbvwvbk....',
        '....ksbbbvbk....',
        '...kkgssgssk....',
        '..kaddsgsgk.....',
        '..kasdgddggk....',
        '..kasdsgttgdk...',
        '..kgddsgssggk...',
        '..kddkggsskkdk..',
        '...kkksdssdkhk..',
        '.....kddgddkk...',
        '.....ksdkdsk....',
        '.....ksdkdsk....',
        '....kkgdkdgkk...',
        '....khhdkdhhk...',
        '....kkkkkkkkk...',
      ],
    },
    engineer: {
      colors: {
        k: ink,
        d: '#30475b',
        s: '#4e7790',
        u: '#609bb7',
        b: '#93bcd1',
        w: '#d1ebdb',
        m: '#78bbb1',
        r: '#e5a662',
      },
      pixels: [
        '......k....rk.......',
        '.....k....kd........',
        '.....kk..kd.........',
        '......kdbbukk.......',
        '....kkbbwwbubk......',
        '...kusddddddusk.....',
        '...kubkmmmwkubk.....',
        '...kubkmmmwkubk.....',
        '....kdubbbbusk......',
        '....ksddddddsk......',
        '..kkksbbbbbbbsk.kk..',
        '.kdskubbbubbbskduk..',
        '.ksdkubduddubskdusk.',
        '.kukkudkkkdduk.kubk.',
        'kwk..ksurrsuk..kddk.',
        'kk...kdssssdsk..kukk',
        '....kukk..kkuk...k.k',
        '...kudk....kduk.....',
        '..kbuk......kubk....',
        '.kdddk......kdddk...',
      ],
    },
    hauler: {
      colors: {
        k: ink,
        d: '#4b4748',
        m: '#885a44',
        c: '#aa7048',
        o: '#cf9155',
        a: '#e9b772',
        h: '#ffe2a0',
        w: '#b9e2cb',
        s: '#61797d',
      },
      pixels: [
        '..............kkk........',
        '............kkooak.......',
        '........kkkkkoomck.......',
        '.......kcooaoockk........',
        '......kooooooomk.........',
        '...kkkkooohhoook..kkk....',
        '..kaaaakkwwwwmdk.kooak...',
        '.kcoooockwwwwmckkocmkk...',
        '.koodmddkkkkkkokoock.....',
        '.kooccccoooooookock......',
        '.kmmdcccooaaoookock...kk.',
        '.kddkddddcccoookoskkkkhk.',
        '.kkkksddskddmmmkohhhhak..',
        '..kkkddddddddddkkkkkkk...',
        '.ksssddssddssddssk.......',
        'kddksmdksmdksmdkddk......',
        'ksdkkddkkddkkddkssk......',
        '.ksssssssssssssssk.......',
        '..kkkkkkkkkkkkkkk........',
      ],
    },
  };
  function sprite(p, role, cx, bottom, bob = 0) {
    const { pixels, colors } = sprites[role],
      scale = 2;
    const left = cx - Math.floor((pixels[0].length * scale) / 2);
    const top = bottom - pixels.length * scale + bob;
    pixels.forEach((row, y) => {
      Array.from(row).forEach((cell, x) => {
        if (cell !== '.') p.box(left + x * scale, top + y * scale, scale, scale, colors[cell]);
      });
    });
  }
  function bell(p) {
    // Brass rescue bell anchored by a long hoist cable, with a glass viewport.
    const x = 292;
    tube(p, x - 2, 0, 5, 55, true);
    p.round(x - 6, 52, 13, 10, 3, ink);
    p.poly(
      [
        [x - 6, 60],
        [x + 7, 60],
        [x + 18, 70],
        [x + 23, 85],
        [x + 29, 126],
        [x + 34, 132],
        [x + 34, 139],
        [x - 34, 139],
        [x - 34, 131],
        [x - 28, 124],
        [x - 23, 84],
        [x - 17, 70],
      ],
      ink,
    );
    p.poly(
      [
        [x - 5, 63],
        [x + 6, 63],
        [x + 17, 73],
        [x + 21, 87],
        [x + 26, 126],
        [x + 30, 131],
        [x - 30, 131],
        [x - 25, 125],
        [x - 20, 85],
        [x - 14, 72],
      ],
      ochre,
    );
    p.poly(
      [
        [x - 9, 67],
        [x - 5, 65],
        [x - 12, 81],
        [x - 17, 122],
        [x - 23, 128],
        [x - 18, 85],
      ],
      gold,
    );
    p.poly(
      [
        [x + 5, 64],
        [x + 13, 71],
        [x + 20, 86],
        [x + 25, 126],
        [x + 14, 126],
        [x + 12, 91],
      ],
      rust,
    );
    p.round(x - 16, 83, 32, 31, 8, rust);
    p.round(x - 14, 84, 28, 27, 8, ink);
    p.round(x - 11, 87, 22, 21, 6, sea);
    p.round(x - 8, 89, 14, 13, 4, '#96c3b1');
    p.box(x - 8, 92, 4, 6, '#c6d7b4');
    p.box(x - 29, 130, 60, 4, rust);
    for (let a = x - 24; a < x + 27; a += 8) p.box(a, 131, 2, 2, gold);
    for (const a of [x - 21, x + 20]) p.box(a, 138, 5, 7, metal);
  }
  function seafloor(p, room, devices) {
    ocean(p, room === 'bell' ? 16 : 50, true);
    p.poly(
      [
        [0, 0],
        [47, 0],
        [39, 9],
        [34, 12],
        [27, 25],
        [21, 29],
        [15, 54],
        [8, 60],
        [0, 87],
      ],
      '#183343',
    );
    rocks(p, 158, 13, 49, '#142d38');
    rocks(p, 171, 18, 87, '#10232e');
    p.poly(
      [
        [0, 153],
        [41, 151],
        [83, 146],
        [130, 145],
        [166, 148],
        [205, 146],
        [252, 146],
        [298, 144],
        [351, 145],
        [384, 149],
        [384, 163],
        [0, 169],
      ],
      '#385254',
    );
    p.line(0, 153, 84, 146, '#65766c');
    p.line(84, 146, 158, 146, '#6a8177');
    p.line(158, 146, 289, 145, '#536d6a');
    p.line(289, 145, 383, 148, '#71817a');
    scatter(p, 150, 33, 0, 152, WIDTH, 35, ['#2b4146', '#4d6462', '#1d3039']);
    for (let a = 7; a < 384; a += 38) {
      p.box(a, 128, 2, 20, rim);
      p.box(a - 1, 127, 4, 3, gold);
    }
    for (let a = 8; a < 384; a += 38) {
      p.line(a, 129, a + 17, 133, rim);
      p.line(a + 17, 133, a + 38, 129, rim);
    }
    for (const [x, h] of [
      [2, 41],
      [19, 27],
      [34, 11],
      [72, 15],
      [332, 15],
      [368, 23],
      [380, 49],
    ])
      kelp(p, x, 153, h, '#385c59', x);
    if (room === 'bell') bell(p);
    else {
      spareRack(p, 40, 148, devices);
      // Broken comms mast beside the stranded technician's emergency shelter.
      p.poly(
        [
          [258, 140],
          [260, 128],
          [273, 116],
          [300, 116],
          [310, 128],
          [313, 144],
        ],
        dark,
      );
      p.poly(
        [
          [259, 139],
          [263, 129],
          [274, 119],
          [297, 119],
          [303, 126],
          [273, 128],
          [267, 139],
        ],
        '#56645e',
      );
      p.box(270, 139, 34, 4, ink);
      p.line(298, 120, 320, 86, '#69807c', 3);
      p.line(311, 94, 327, 98, metal, 2);
      p.box(317, 84, 5, 3, gold);
    }
  }
  // Each bay looks out onto a different part of the station.
  function vista(p, room) {
    if (room === 'dock' || room === 'transfer') {
      for (const x of [42, 143]) {
        p.line(x, 112, x, 64, '#2d454f', 3);
        p.line(x, 64, x + 24, 89, '#38515b', 2);
      }
      p.line(39, 66, 148, 66, '#314d58', 3);
      for (let x = 41; x < 142; x += 14) {
        p.line(x, 66, x + 7, 75, '#385360');
        p.line(x + 7, 75, x + 14, 66, '#385360');
      }
      for (const x of [50, 113]) {
        p.box(x, 67, 1, 18, '#365561');
        p.box(x - 3, 84, 8, 4, '#47626a');
      }
    } else if (room === 'archive' || room === 'infirmary') {
      const r = noise(room === 'archive' ? 27 : 72);
      for (let i = 0; i < 8; i++) {
        const x = 25 + Math.floor(r() * 144),
          y = 42 + Math.floor(r() * 50),
          size = 3 + (i % 3);
        p.round(x, y, size * 2, size, size > 3 ? 2 : 1, i % 3 ? '#62969b' : '#83b6ab');
        p.box(x + 1, y + 2, size * 2 - 2, 1, '#719c9c');
        for (let j = 1; j < size * 2; j += 3)
          p.line(x + j, y + size, x + j - 1, y + size + 2 + (i % 3), '#4d7f89');
      }
    } else if (room === 'hub' || room === 'relay') {
      p.line(18, 104, 179, 60, '#334f5e', 2);
      p.line(18, 99, 179, 55, '#496672');
      for (let x = 24; x < 177; x += 24) {
        const y = 103 - Math.round((x - 18) * 0.273);
        p.line(x, y, x + 5, y + 8, '#3b5964', 2);
        p.line(x + 5, y + 8, x + 16, y - 5, '#3b5964');
      }
      if (room === 'relay') {
        p.box(113, 44, 3, 67, '#324955');
        p.line(115, 46, 132, 38, '#3c5860', 2);
        p.box(131, 37, 3, 2, '#be9b6b');
      }
    } else if (room === 'manifold') {
      for (const [x, y] of [
        [39, 80],
        [70, 69],
        [120, 81],
      ]) {
        p.poly(
          [
            [x - 6, y],
            [x - 3, y - 4],
            [x + 5, y - 4],
            [x + 8, y],
            [x + 12, 111],
            [x - 12, 111],
          ],
          '#365866',
        );
        p.box(x - 3, y - 5, 7, 2, '#708e8c');
        for (let i = 0; i < 9; i++) p.box(x + (i % 3) * 2 - 4, y - i * 3 - 7, 2, 1, '#668b8c');
      }
    } else {
      for (let i = 0; i < 25; i++) {
        const x = 40 + ((i * 15) % 125),
          y = 52 + ((i * 7) % 21) + Math.round(Math.sin(x * 0.05) * 5);
        p.box(x, y, 3 + (i % 3), 1, '#69939a');
        p.box(x + 4 + (i % 3), y - 1, 1, 2, '#5b8490');
      }
    }
  }

  function backdrop(room, locked, devices) {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = HEIGHT;
    const p = brush(layer);
    if (room === 'trench' || room === 'bell') seafloor(p, room, devices);
    else {
      const i = Math.max(0, roomOrder.indexOf(room));
      const accents = [gold, mint, '#9fc9f6', gold, mint, gold, ochre, '#99cbd0', mint];
      ocean(p, i * 13 + 35);
      vista(p, room);
      const light =
        room === 'infirmary'
          ? devices.medical_power
            ? mint
            : '#6a8582'
          : room === 'relay' && devices.grid_offline
            ? '#dc746a'
            : accents[i];
      architecture(p, i + 1, light);
      if (['relay', 'manifold', 'infirmary'].includes(room)) {
        const paints = {
          relay: ['#4c3d39', '#765347'],
          manifold: ['#263f4b', '#416771'],
          infirmary: ['#415753', '#66817a'],
        };
        const [base, top] = paints[room];
        p.box(201, 31, 158, 13, base);
        p.box(201, 32, 158, 2, top);
        for (let x = 202; x < 360; x += 17) {
          p.box(x, 36, 2, 2, top);
          p.box(x + 8, 39, 5, 1, dark);
        }
      }
      if (indoor[room]) indoor[room](p, locked, devices);
      rail(p, 24, 176);
      deck(p);
    }
    return layer;
  }
  function titleLayer() {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = HEIGHT;
    const p = brush(layer);
    ocean(p, 48, true);
    // Remote abyssal habitat visible behind the title.
    const habitats = [
      [177, 110, 48, 27],
      [223, 104, 47, 32],
      [268, 91, 60, 39],
      [326, 110, 43, 22],
    ];
    for (const [x, y, w, h] of habitats) {
      p.box(x + w / 2, y - 33, 1, 36, rim);
      p.box(x + w / 2 - 6, y - 19, 13, 1, metal);
      p.round(x, y, w, h, 7, ink);
      p.round(x + 1, y + 1, w - 2, h - 5, 6, '#344952');
      p.box(x + 5, y + 6, w - 10, 1, '#74766c');
      p.box(x + 3, y + h - 6, w - 6, 2, rust);
      for (let a = x + 7; a < x + w - 8; a += 8) {
        p.box(a, y + h / 2, 5, 5, '#9a7452');
        p.box(a + 1, y + h / 2 + 1, 3, 2, gold);
      }
      for (const a of [x + 5, x + w - 8]) {
        p.box(a, y + h, 4, 30, dark);
        p.line(a, y + h + 2, a + 15, y + h + 19, metal, 2);
      }
    }
    for (let i = 0; i < 8; i++) kelp(p, 159 + i * 31, 170, 19 + (i % 3) * 6, '#1f3941', i);
    rocks(p, 174, 18, 91, ink);
    sub(p, 306, 33, 1);
    return layer;
  }
  function particles(p, time, title) {
    for (let i = 0; i < 23; i++) {
      const x = (i * 53 + 19 + Math.floor(Math.sin(time * 0.7 + i) * 2)) % WIDTH;
      const y = 138 - ((i * 23 + Math.floor(time * (3 + (i % 3)))) % 116);
      if (!title && x > 181) continue;
      if (i % 5 === 0) {
        p.box(x, y, 2, 1, '#79a7a7');
        p.box(x - 1, y + 1, 1, 1, '#628b91');
        p.box(x + 2, y + 1, 1, 1, '#527984');
        p.box(x, y + 2, 2, 1, '#467079');
      } else p.box(x, y, 1, 1, '#64888d');
    }
  }
  function dropped(p, floor) {
    (floor || []).slice(0, 3).forEach((item, i) => {
      const x = 147 + i * 14;
      if (item.id === 'oxygen_tank') cylinder(p, x, 145, 16, '#638f88');
      else if (item.id === 'black_box') {
        p.round(x, 136, 16, 9, 2, ink);
        p.box(x + 2, 138, 12, 5, ochre);
        p.box(x + 4, 135, 7, 2, rim);
        p.box(x + 9, 139, 3, 2, lamp);
      } else {
        p.box(x, 136, 9, 9, ink);
        p.box(x + 1, 138, 7, 5, '#91674d');
        p.box(x + 3, 139, 2, 2, mint);
        p.box(x + 6, 130, 1, 8, rim);
      }
    });
  }
  const berths = { diver: 114, engineer: 206, hauler: 260 };
  const machinesAndDiver = ['engineer', 'hauler', 'diver'];
  const technicianX = (tethered) => tethered ? 78 : 246;
  const castNames = { diver: '你', engineer: '工程机', hauler: '搬运机', technician: '技师' };

  // A rescued technician uses the outside rope too. Keep the identities on
  // the actual sprites, including on the narrow screen's cropped canvas.
  function labelCast(layer, state) {
    const present = machinesAndDiver.filter(role => state.positions?.[role] === state.room);
    const tethered = state.devices?.crew_tethered;
    if (tethered || state.room === 'trench') present.push('technician');
    const key = present.join(',') + '/' + Boolean(tethered);
    if (layer.dataset.cast === key) return;
    layer.dataset.cast = key;
    layer.replaceChildren(...present.map(role => {
      const tag = document.createElement('span');
      const x = role === 'technician' ? technicianX(tethered) : berths[role];
      tag.className = 'cast-tag cast-' + role;
      tag.style.left = (100 * x / WIDTH) + '%';
      tag.textContent = castNames[role];
      if (role === 'technician') tag.setAttribute('aria-label', tethered ? '随行技师' : '等待救援的技师');
      return tag;
    }));
  }
  function drawActors(p, state, time, entry) {
    const room = state.room || 'dock',
      loc = state.positions || { diver: room };
    const tethered = state.devices?.crew_tethered;
    if (tethered || room === 'trench') {
      const x = technicianX(tethered);
      if (tethered) {
        p.line(x + 7, DECK - 13, x + 19, DECK - 9, '#d7be81');
        p.line(x + 19, DECK - 9, 106, DECK - 18, '#d7be81');
      } else {
        // Distress strobe beside the damaged mast. A static frame is lit.
        p.box(x - 13, DECK - 9, 4, 9, dark);
        p.box(x - 13, DECK - 10, 4, 3, Math.floor(time * 2) % 3 === 0 ? '#ffb38b' : '#a26150');
      }
      sprite(p, 'technician', x, DECK);
    }
    for (const role of machinesAndDiver) {
      if (loc[role] !== room) continue;
      const standingX = berths[role];
      const progress =
        entry && state.motion !== false ? Math.min(1, (time - entry.time) / 0.34) : 1;
      const walking = entry && entry.roles.has(role) && progress < 1;
      const x = standingX + (walking ? Math.round((1 - progress) * entry.offset) : 0);
      p.round(x - 16, DECK - 2, 35, 3, 1, '#23373e');
      const rhythm = walking ? time * 45 : time * 2;
      const bob =
        role === 'hauler' ? 0 : Math.sin(rhythm + (role === 'diver' ? 0 : 1.5)) > 0.7 ? -1 : 0;
      sprite(p, role, x, DECK, bob);
      if (role === 'diver') {
        for (let i = 0; i < 3; i++) {
          const rise = Math.floor((time * 7 + i * 9) % 27);
          if (rise < 2) continue;
          p.box(
            x + 11 + Math.floor(Math.sin(rise * 0.28) * 2),
            DECK - 36 - rise,
            i === 1 ? 2 : 1,
            1,
            '#9bbcb7',
          );
        }
      }
    }
    dropped(p, state.floor);
  }
  function mount(canvas, options = {}) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const p = brush(canvas);
    let state = { mode: 'room', room: 'dock', motion: true, ...options };
    const frameParent = canvas.closest('.porthole');
    const nameplates = frameParent ? document.createElement('div') : null;
    if (nameplates) {
      nameplates.className = 'cast-labels';
      nameplates.setAttribute('role', 'group');
      nameplates.setAttribute('aria-label', '舱内人员');
      frameParent.append(nameplates);
    }
    let layer = null,
      signature = '',
      animation = 0,
      priorFrame = -1,
      entry = null;
    function draw(t) {
      const devices = state.devices || {};
      const key = [
        state.mode,
        state.room,
        state.locked,
        devices.grid_offline,
        devices.freight_diverted,
        devices.medical_power,
        devices.rack_full,
        devices.rack_released,
      ].join('|');
      if (signature !== key) {
        signature = key;
        layer = state.mode === 'title' ? titleLayer() : backdrop(state.room, state.locked, devices);
      }
      p.ctx.drawImage(layer, 0, 0);
      const seconds = state.motion === false ? 0 : t / 1000;
      particles(p, seconds, state.mode === 'title');
      if (state.mode !== 'title') drawActors(p, state, seconds, entry);
    }
    function frame(t) {
      // Limited-animation artwork updates at 10 fps.
      if (t - priorFrame >= 100) {
        draw(t);
        priorFrame = t;
      }
      animation = requestAnimationFrame(frame);
    }
    function update(next = {}) {
      const previous = state;
      state = { ...state, ...next };
      if (nameplates && state.positions) labelCast(nameplates, state);
      if (state.mode === 'room' && state.positions) {
        const arrivals = Object.keys(state.positions).filter(
          (role) =>
            state.positions[role] === state.room && previous.positions?.[role] !== state.room,
        );
        if (arrivals.length) {
          const cols = {
            relay: 0,
            dock: 0,
            supply: 0,
            manifold: 1,
            hub: 1,
            control: 1,
            bell: 1,
            infirmary: 2,
            archive: 2,
            transfer: 2,
            trench: 2,
          };
          entry = {
            time: performance.now() / 1000,
            roles: new Set(arrivals),
            offset: cols[previous.room] > cols[state.room] ? 18 : -18,
          };
        }
      }
      cancelAnimationFrame(animation);
      priorFrame = performance.now();
      draw(priorFrame);
      if (state.motion !== false) animation = requestAnimationFrame(frame);
    }
    update();
    return { update, destroy() { cancelAnimationFrame(animation); nameplates?.remove(); } };
  }
  function drawPortrait(canvas, role) {
    canvas.width = 60;
    canvas.height = 50;
    const p = brush(canvas);
    p.box(0, 0, canvas.width, canvas.height, '#142b33');
    sprite(p, role, 30, 46);
  }
  window.AbyssScene = Object.freeze({ mount, drawPortrait });
})();
