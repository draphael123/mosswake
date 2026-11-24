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
  ground(278, 335, 0);
  ground(335, 347, 30);                     // right wall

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
  checkpoints.push({ x: 298, y: 0 });
  pickups.push({ type: 'weapon', x: 300.4, y: 1.4 });
  branch(305, 308, 2.4);
  branch(313.5, 316.5, 2.4);
  rune(302.5, 0);
  flask(318.6, 0);
  moteLine(305.5, 307.5, 3.5, 3);
  moteLine(314, 316, 3.5, 3);
  const boss = { type: 'tollkeeper', name: 'The Toll-Keeper', x: 312, y: 0, x0: 301.5, x1: 320.3, gate: { x0: 320.3, x1: 321.5, y0: 0, y1: 9, kind: 'gate' } };
  const goal = { x: 324, y: 0 };

  // ------------------------------------------------------------ bonus room 1
  // A timed mote sweep across stepped branches.
  ground(388, 400, 130, 96);
  ground(400, 440, 100, 96);
  ground(440, 452, 130, 96);
  branch(406, 411, 102.4);
  branch(414, 419, 104.6);
  branch(423, 428, 102.4);
  branch(431, 436, 104.6);
  moteLine(403, 437, 101.2, 10, 'b1');
  moteLine(407, 410, 103.5, 3, 'b1');
  moteLine(415, 418, 105.7, 3, 'b1');
  moteLine(424, 427, 103.5, 3, 'b1');
  moteLine(432, 435, 105.7, 3, 'b1');
  doors.push({ id: 'b1x', x: 438, y: 100, exit: true, zone: 'b1' });
  pickups.push({ type: 'moonstone', id: 1, x: 420.5, y: 101.4, zone: 'b1', hidden: true });

  // ------------------------------------------------------------ bonus room 2
  // A timed vine run; falling just ends the room.
  ground(488, 500, 130, 90);
  ground(500, 508, 100, 90);
  ground(537, 545, 100, 90);
  ground(545, 557, 130, 90);
  vine(512.2, 110.5, 7.5);
  vine(521.5, 110.5, 7.5);
  vine(530.5, 110.5, 7.5);
  moteArc(509, 517, 103.5, -0.8, 6, 'b2');
  moteArc(518.5, 526, 103.5, -0.8, 6, 'b2');
  moteArc(527.5, 535.5, 103.5, -0.8, 6, 'b2');
  doors.push({ id: 'b2x', x: 543, y: 100, exit: true, zone: 'b2' });
  pickups.push({ type: 'moonstone', id: 2, x: 540, y: 101.4, zone: 'b2', hidden: true });

  const zones = {
    main: { id: 'main', x0: 0, x1: 335, y0: -8, y1: 44 },
    b1: { id: 'b1', x0: 400, x1: 440, y0: 97, y1: 116, bonus: true, timer: 26, entry: { x: 402, y: 100 } },
    b2: { id: 'b2', x0: 500, x1: 545, y0: 93, y1: 116, bonus: true, timer: 30, entry: { x: 502.5, y: 100 } },
  };

  return {
    name: 'The Mosswake', spawn: { x: 5, y: 0 }, zones, solids, pickups, enemies, vines, bounces,
    brambles, doors, checkpoints, shrines, goal, decorTrunks, items, boss, stones: 3, id: 'forest',
    // Stretches of the road with their own look. The renderer dresses and lights each one differently.
    regions: [
      { x0: -20, x1: 70, kind: 'glade' }, { x0: 70, x1: 148, kind: 'grove' }, { x0: 148, x1: 178, kind: 'camp' },
      { x0: 178, x1: 236, kind: 'ravine' }, { x0: 236, x1: 282, kind: 'autumn' }, { x0: 282, x1: 360, kind: 'ruins' },
    ], campfire: { x: 8.4, y: 0 },
  };
}
