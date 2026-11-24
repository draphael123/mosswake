// The forest level as plain data. No DOM, no three.js: the sim and the renderer
// both read this. Units are metres-ish; x is along the path, y is up, a hero's
// y is their feet.
//
// Reach limits the layout is built to (the knight is the tighter of the two):
//   standing jump height 2.9, so steps are at most 2.5
//   running jump length about 5.4, so plain gaps are at most 4
//   a vine anchor sits about 4 past a ledge with its tip about 3 above it

const DEEP = -14;

export function buildForest() {
  const solids = [];
  const pickups = [];
  const enemies = [];
  const vines = [];
  const bounces = [];
  const brambles = [];
  const doors = [];
  const decorTrunks = [];
  const items = [];
  const slopes = [];
  const slope = (x0, x1, yA, yB) => slopes.push({ x0, x1, yA, yB, grad: (yB - yA) / (x1 - x0) });
  const hillWalker = (type, x, x0, x1, dir = -1) => enemies.push({ type, x, y: 0, x0, x1, dir, hill: true });
  const rune = (x, y) => items.push({ type: 'rune', x, y });        // carved stone: thrown, it lands rolling
  const flask = (x, y) => items.push({ type: 'flask', x, y });      // alchemist's fire: bursts where it lands

  const ground = (x0, x1, top, bottom = DEEP) => solids.push({ x0, x1, y0: bottom, y1: top, kind: 'ground' });
  const branch = (x0, x1, top) => {
    solids.push({ x0, x1, y0: top - 0.5, y1: top, oneWay: true, kind: 'branch' });
    decorTrunks.push({ x: (x0 + x1) / 2, top: top + 30 });
  };
  const mote = (x, y, zone = 'main') => pickups.push({ type: 'mote', x, y, zone });
  const moteLine = (x0, x1, y, n, zone) => { for (let i = 0; i < n; i++) mote(x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y, zone); };
  const moteArc = (x0, x1, y, peak, n, zone) => {
    for (let i = 0; i < n; i++) { const t = i / (n - 1); mote(x0 + (x1 - x0) * t, y + peak * 4 * t * (1 - t), zone); }
  };
  const walker = (type, x, y, x0, x1, dir = -1) => enemies.push({ type, x, y, x0, x1, dir });
  const glider = (x, y, ax = 0) => enemies.push({ type: 'glider', x, y, ax });
  const vine = (x, y, len, wither = false) => vines.push({ x, y, len, wither });

  // ---------------------------------------------------------------- main path
  ground(-12, 0, 30);                       // left wall
  ground(0, 24, 0);
  ground(24, 50, 1.5);
  ground(53.5, 70, 1);
  ground(82, 100, 1);
  ground(100, 108, 2.5);
  ground(108, 116, 4, 2.6);                // an overhang: a walled-up hollow lies under it
  ground(108, 148, 0);                      // low road under the canopy climb, running back under the overhang
  ground(148, 175, 8);                      // lantern plateau
  ground(203.5, 212, 8);                      // shrine island in the ravine
  ground(239, 262, 6);
  ground(262, 270, 4);
  ground(270, 278, 2);
  ground(278, 302, 0);
  // The hillside: up, over, down into a dip, up again and a long run down to the clearing.
  slope(302, 318, 0, 6);
  ground(318, 332, 6);
  slope(332, 344, 6, 2);
  ground(344, 350, 2);
  ground(354.5, 362, 2);
  slope(362, 372, 2, 5.5);
  ground(372, 380, 5.5);
  slope(380, 394, 5.5, 0);
  ground(394, 436, 0);                      // the Toll-Keeper's clearing and the lantern
  ground(436, 448, 30);                     // right wall

  // A: first steps
  moteLine(6, 12, 1.2, 4);
  walker('footpad', 18, 0, 14, 23);
  moteArc(22, 27, 2.2, 1.2, 4);
  rune(27.5, 1.5);
  pickups.push({ type: 'weapon', x: 33, y: 2.9 });
  walker('footpad', 39, 1.5, 36, 42);
  walker('bruiser', 44, 1.5, 42, 46);
  moteArc(49.5, 54, 2.6, 1.4, 5);
  moteLine(58, 66, 2.2, 5);
  branch(59.5, 63.5, 4.3);                 // only Tansy's jump reaches this one
  moteLine(60.3, 62.7, 5.4, 4);
  mote(61.5, 6.3);
  walker('footpad', 63, 1, 57, 68);

  // B: the first vine
  vine(74.2, 11, 7);
  moteArc(71.5, 81, 4.2, -0.9, 6);
  walker('footpad', 88, 1, 84, 92);
  walker('footpad', 97, 1, 95, 99.5, 1);
  flask(84.5, 1);
  bounces.push({ x: 93.5, y: 1 });
  moteLine(93.5, 93.5, 4, 1); mote(93.5, 5.5); mote(93.5, 7);
  branch(85, 91.5, 6.5);
  pickups.push({ type: 'moonstone', id: 0, x: 87, y: 7.7 });
  moteLine(88.5, 91, 7.5, 3);

  // C: canopy climb (high road) and the low road beneath it
  moteLine(102, 106, 3.6, 3);
  branch(118.5, 123, 5.5);
  branch(126, 131, 7.5);
  branch(134, 138, 9);
  moteLine(119.5, 122, 6.6, 3);
  moteLine(127, 130, 8.6, 3);
  glider(141.4, 9.1);
  glider(144.9, 9.3);
  moteArc(139.5, 147, 11, 0.8, 5);
  branch(138.5, 146.5, 6);
  walker('bruiser', 128, 0, 120, 136);
  moteLine(118, 126, 1.2, 5);
  flask(119.5, 0);
  bounces.push({ x: 140.8, y: 0 });
  brambles.push({ x0: 143.6, x1: 145.4, y0: 0, y1: 3.6 });
  doors.push({ id: 'b1', x: 146.7, y: 0, zone: 'b1' });
  // Secret: only a fire flask opens the wall under the overhang.
  brambles.push({ x0: 115.1, x1: 116, y0: 0, y1: 2.6, tough: true });
  pickups.push({ type: 'life', x: 110, y: 1.3 });
  moteLine(111.2, 114.2, 1.2, 4);

  // plateau: lantern, shield, first spitter
  const checkpoints = [{ x: 152, y: 8 }];
  pickups.push({ type: 'shield', x: 157, y: 9.4 });
  pickups.push({ type: 'weapon', x: 161.5, y: 9.4 });
  walker('footpad', 164, 8, 159, 167);
  enemies.push({ type: 'archer', x: 171, y: 8 });
  moteLine(154, 158, 9.2, 3);
  flask(159, 8);

  // D: the ravine. Vines in a chain, then vines that wither in the hand.
  vine(179.2, 18.5, 7.5);
  vine(188.5, 18.5, 7.5);
  vine(197.5, 18.5, 7.5);
  moteArc(176, 184, 11.5, -0.8, 5);
  moteArc(185.5, 193, 11.5, -0.8, 5);
  moteArc(194.5, 202.5, 11.5, -0.8, 5);
  const shrines = [{ x: 207.5, y: 8 }];
  vine(215.2, 18.5, 7.5);
  vine(224.5, 18.5, 7.5, true);
  vine(233.5, 18.5, 7.5, true);
  moteArc(212, 219, 11.5, -0.8, 5);
  moteArc(221.5, 229, 11.5, -0.8, 5);
  moteArc(230.5, 238, 11.5, -0.8, 5);

  // E: far bank, the second secret, the descent
  pickups.push({ type: 'weapon', x: 243, y: 7.4 });
  rune(241, 6);
  walker('bruiser', 250, 6, 245.5, 256);
  glider(259.3, 8.0);
  glider(262.8, 10.6);
  mote(259.3, 9.6); mote(262.8, 12.2); mote(265.5, 14.2);
  branch(265, 271.5, 12.5);
  doors.push({ id: 'b2', x: 269, y: 12.5, zone: 'b2' });
  moteLine(264, 268, 5.2, 3);
  enemies.push({ type: 'archer', x: 276, y: 2 });
  pickups.push({ type: 'shield', x: 281, y: 1.4 });
  rune(279.5, 0);
  for (let i = 0; i < 5; i++) walker('footpad', 287 + i * 2.4, 0, 283, 300, -1);
  moteLine(286, 298, 1.2, 7);
  // F: the hillside. Downhill you run faster and a thrown runestone keeps rolling.
  for (let i = 0; i < 6; i++) mote(304 + i * 2.4, 0.75 + i * 0.9 + 1.2);
  rune(319.5, 6);
  walker('bruiser', 326, 6, 322, 330.5);
  moteLine(321, 329, 7.2, 4);
  hillWalker('footpad', 338, 333, 343.5);
  for (let i = 0; i < 5; i++) mote(333.5 + i * 2.2, 6 - (i * 2.2 + 1.5) / 3 + 1.2);
  glider(352.2, 3.3);
  moteArc(349.5, 355, 4.6, 0.7, 5);
  flask(356.5, 2);
  for (let i = 0; i < 3; i++) hillWalker('footpad', 365 + i * 2.5, 362.5, 371.5, -1);
  enemies.push({ type: 'archer', x: 377.5, y: 5.5 });
  pickups.push({ type: 'shield', x: 374, y: 6.9 });
  for (let i = 0; i < 7; i++) mote(381 + i * 2, 5.5 - (i * 2 + 1) * (5.5 / 14) + 1.2);

  // The letters M, O, S, S: one early and easy, one over the red cap, and two that only the catapults reach.
  const letter = (id, x, y) => pickups.push({ type: 'letter', id, x, y });
  letter(0, 36, 4.7); letter(1, 93.5, 9.3); letter(2, 329, 13.9); letter(3, 351.8, 9.2);
  // Catapults on the hillside: cups a jump above the path, so the low road is still there for anyone who walks under.
  const cannons = [{ x: 320, y: 8.4, ang: 50, power: 24, auto: true }, { x: 346, y: 4.4, ang: 60, power: 20, auto: true }];

  // G: the Toll-Keeper's clearing. Low branches clear his shockwaves and his charge;
  // the high one is reached from a low one; his fire-pots land on all three.
  checkpoints.push({ x: 396.5, y: 0 });
  pickups.push({ type: 'weapon', x: 398.6, y: 1.4 });
  branch(403.5, 406.5, 2.4);
  branch(415.5, 418.5, 2.4);
  branch(409, 413, 4.7);
  rune(402, 0);
  flask(420, 0);
  moteLine(404, 406, 3.5, 3);
  moteLine(416, 418, 3.5, 3);
  moteLine(410, 412, 5.8, 3);
  const boss = {
    type: 'tollkeeper', name: 'The Toll-Keeper', tag: 'Stomp him while his hammer is stuck', x: 412, y: 0, x0: 400.5, x1: 421.3,
    pads: [{ x: 405, y: 2.4 }, { x: 417, y: 2.4 }, { x: 411, y: 4.7 }],
    gate: { x0: 421.3, x1: 422.5, y0: 0, y1: 9, kind: 'gate' },
  };
  const goal = { x: 425.5, y: 0 };

  // ------------------------------------------------------------ bonus room 1
  // A timed mote sweep across stepped branches. (Bonus rooms sit far off to the side of the road.)
  ground(788, 800, 130, 96);
  ground(800, 840, 100, 96);
  ground(840, 852, 130, 96);
  branch(806, 811, 102.4);
  branch(814, 819, 104.6);
  branch(823, 828, 102.4);
  branch(831, 836, 104.6);
  moteLine(803, 837, 101.2, 10, 'b1');
  moteLine(807, 810, 103.5, 3, 'b1');
  moteLine(815, 818, 105.7, 3, 'b1');
  moteLine(824, 827, 103.5, 3, 'b1');
  moteLine(832, 835, 105.7, 3, 'b1');
  doors.push({ id: 'b1x', x: 838, y: 100, exit: true, zone: 'b1' });
  pickups.push({ type: 'moonstone', id: 1, x: 820.5, y: 101.4, zone: 'b1', hidden: true });

  // ------------------------------------------------------------ bonus room 2
  // A timed vine run; falling just ends the room.
  ground(888, 900, 130, 90);
  ground(900, 908, 100, 90);
  ground(937, 945, 100, 90);
  ground(945, 957, 130, 90);
  vine(912.2, 110.5, 7.5);
  vine(921.5, 110.5, 7.5);
  vine(930.5, 110.5, 7.5);
  moteArc(909, 917, 103.5, -0.8, 6, 'b2');
  moteArc(918.5, 926, 103.5, -0.8, 6, 'b2');
  moteArc(927.5, 935.5, 103.5, -0.8, 6, 'b2');
  doors.push({ id: 'b2x', x: 943, y: 100, exit: true, zone: 'b2' });
  pickups.push({ type: 'moonstone', id: 2, x: 940, y: 101.4, zone: 'b2', hidden: true });

  const zones = {
    main: { id: 'main', x0: 0, x1: 436, y0: -8, y1: 44 },
    b1: { id: 'b1', x0: 800, x1: 840, y0: 97, y1: 116, bonus: true, timer: 26, entry: { x: 802, y: 100 } },
    b2: { id: 'b2', x0: 900, x1: 945, y0: 93, y1: 116, bonus: true, timer: 30, entry: { x: 902.5, y: 100 } },
  };

  { let n = 0; for (const k of pickups) if (k.type === 'mote' && (k.zone ?? 'main') === 'main' && ++n % 19 === 10) k.type = 'coin'; }
  return {
    name: 'The Mosswake', id: 'forest', tag: 'Relight the lantern at the end of the road', spawn: { x: 5, y: 0 }, zones, solids, slopes, pickups, enemies, vines, bounces,
    brambles, doors, checkpoints, shrines, goal, decorTrunks, items, boss, stones: 3, campfire: { x: 8.4, y: 0 }, startLantern: { x: 6.5, y: 0 },
    look: { far: ['hills', 'trees'] }, cannons, mounts: [{ x: 283.6, y: 0 }],      // a toad to ride through the gang and over the hill
    // Stretches of the road with their own look. The renderer dresses and lights each one differently.
    regions: [
      { x0: -20, x1: 70, kind: 'glade' }, { x0: 70, x1: 148, kind: 'grove' }, { x0: 148, x1: 178, kind: 'camp' },
      { x0: 178, x1: 236, kind: 'ravine' }, { x0: 236, x1: 284, kind: 'autumn' }, { x0: 284, x1: 392, kind: 'hills' },
      { x0: 392, x1: 470, kind: 'ruins' },
    ],
  };
}
