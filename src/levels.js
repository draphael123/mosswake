// Levels two to five. Each has one idea of its own, its own look and light, a
// new kind of enemy, and a mini-boss before the lantern with his own mix of attacks.
//
// Reach limits (the knight is the tighter hero): step up 2.4, plain gap 4,
// a pickup up to about 4 above the ground. Headwind gaps 2.5; tailwind gaps 6.
const DEEP = -14;

function kit() {
  const L = { solids: [], slopes: [], pickups: [], enemies: [], vines: [], bounces: [], brambles: [], doors: [], checkpoints: [], shrines: [], decorTrunks: [], items: [], movers: [], crumbs: [], hazards: [], winds: [], pools: [], cannons: [], mounts: [], rooms: {} };
  const mote = (x, y) => L.pickups.push({ type: 'mote', x, y });
  return {
    L, mote,
    ground: (x0, x1, top, bottom = DEEP) => L.solids.push({ x0, x1, y0: bottom, y1: top, kind: 'ground' }),
    branch: (x0, x1, top, trunk = true) => { L.solids.push({ x0, x1, y0: top - 0.5, y1: top, oneWay: true, kind: 'branch' }); if (trunk) L.decorTrunks.push({ x: (x0 + x1) / 2, top: top + 30 }); },
    slope: (x0, x1, yA, yB) => L.slopes.push({ x0, x1, yA, yB, grad: (yB - yA) / (x1 - x0) }),
    line: (x0, x1, y, n) => { for (let i = 0; i < n; i++) mote(x0 + ((x1 - x0) * i) / Math.max(1, n - 1), y); },
    arc: (x0, x1, y, peak, n) => { for (let i = 0; i < n; i++) { const t = i / (n - 1); mote(x0 + (x1 - x0) * t, y + peak * 4 * t * (1 - t)); } },
    foe: (type, x, y, x0, x1, extra = {}) => L.enemies.push({ type, x, y, x0: x0 ?? x, x1: x1 ?? x, dir: -1, ...extra }),
    vine: (x, y, len = 7.5, wither = false) => L.vines.push({ x, y, len, wither }),
    rune: (x, y) => L.items.push({ type: 'rune', x, y }),
    flask: (x, y) => L.items.push({ type: 'flask', x, y }),
    weapon: (x, y) => L.pickups.push({ type: 'weapon', x, y: y + 1.4 }),
    shield: (x, y) => L.pickups.push({ type: 'shield', x, y: y + 1.4 }),
    stone: (id, x, y) => L.pickups.push({ type: 'moonstone', id, x, y }),
    life: (x, y) => L.pickups.push({ type: 'life', x, y }),
    bounce: (x, y) => L.bounces.push({ x, y }),
    lantern: (x, y) => L.checkpoints.push({ x, y }),
    shrine: (x, y) => L.shrines.push({ x, y }),
    // A platform on a set path: (ax, ay) is how far it swings either side of (x, y).
    mover: (x, y, w, ax, ay, period, phase = 0) => L.movers.push({ x, y, w, ax, ay, period, phase }),
    crumb: (x0, x1, y) => L.crumbs.push({ x0, x1, y }),
    spikes: (x0, x1, y) => L.hazards.push({ kind: 'spikes', x0, x1, y0: y, y1: y + 0.7 }),
    jet: (x, y, period = 2.6, phase = 0) => L.hazards.push({ kind: 'jet', x0: x - 0.45, x1: x + 0.45, y0: y, y1: y + 3.2, period, phase, duty: 0.42 }),
    wind: (x0, x1, y0, y1, ax) => L.winds.push({ x0, x1, y0, y1, ax }),
    // Standing water between two banks low enough to climb out onto: fall in and you swim.
    pool: (x0, x1, y = -0.22, depth = 4.6) => L.pools.push({ x0, x1, y, depth }),
    // A catapult: where its cup is, the angle it throws at (degrees up from level, over 90 throws left), how hard, and whether it fires itself.
    cannon: (x, y, ang, power, auto = true) => L.cannons.push({ x, y, ang, power, auto }),
    letter: (id, x, y) => L.pickups.push({ type: 'letter', id, x, y }),
    toad: (x, y) => L.mounts.push({ x, y }),
    bramble: (x0, x1, y0, y1, tough = false) => L.brambles.push({ x0, x1, y0, y1, tough }),
  };
}

// The clearing every level ends in: flat ground from X - 4 to X + 42 at height Y. Each chief fights on
// footing of his own: `kind` picks it. `pads` are where his fire-pots are aimed besides at you.
function arena(k, X, Y, boss, kind = 'boughs') {
  const { L } = k;
  k.lantern(X + 2.5, Y); k.weapon(X + 4.6, Y);
  let pads = [{ x: X + 11, y: Y + 2.4 }, { x: X + 23, y: Y + 2.4 }, { x: X + 17, y: Y + 4.7 }];
  if (kind === 'hoists') {            // Skrag's yard: two rope hoists rising and falling out of step, a cook-fire in the middle
    k.mover(X + 11, Y + 2.7, 3, 0, 1.7, 4.2); k.mover(X + 23, Y + 2.7, 3, 0, 1.7, 4.2, 0.5); k.jet(X + 17, Y, 3, 0);
    k.line(X + 10, X + 12, Y + 5.6, 3); k.line(X + 22, X + 24, Y + 5.6, 3);
    pads = [{ x: X + 11, y: Y + 2.7 }, { x: X + 23, y: Y + 2.7 }];
  } else if (kind === 'ledges') {     // Grubnash's hollow: the same three perches, but old bark that gives way under you
    k.crumb(X + 9.5, X + 12.5, Y + 2.4); k.crumb(X + 21.5, X + 24.5, Y + 2.4); k.crumb(X + 15, X + 19, Y + 4.7);
    k.line(X + 10, X + 12, Y + 3.5, 3); k.line(X + 22, X + 24, Y + 3.5, 3); k.line(X + 16, X + 18, Y + 5.8, 3);
  } else if (kind === 'caps') {       // Mirefang's bog: a red cap at either end to throw you over his witch-lights, one high bough
    k.bounce(X + 8.6, Y); k.bounce(X + 25.4, Y); k.branch(X + 15, X + 19, Y + 5.4);
    k.line(X + 16, X + 18, Y + 6.5, 3); mote3(k, X + 8.6, Y + 4); mote3(k, X + 25.4, Y + 4);
    pads = [{ x: X + 17, y: Y + 5.4 }];
  } else if (kind === 'roof') {       // the King's roof: two low merlons, a hoist that sweeps across above them, fire at both ends
    k.branch(X + 9.5, X + 12.5, Y + 2.4, false); k.branch(X + 21.5, X + 24.5, Y + 2.4, false); k.mover(X + 17, Y + 5, 3.4, 4.5, 0, 5.5);
    k.jet(X + 7.6, Y, 3.2, 0); k.jet(X + 26.4, Y, 3.2, 0.5);
    k.line(X + 10, X + 12, Y + 3.5, 3); k.line(X + 22, X + 24, Y + 3.5, 3); k.line(X + 15, X + 19, Y + 6.2, 3);
    pads = [{ x: X + 11, y: Y + 2.4 }, { x: X + 23, y: Y + 2.4 }];
  } else {
    k.branch(X + 9.5, X + 12.5, Y + 2.4); k.branch(X + 21.5, X + 24.5, Y + 2.4); k.branch(X + 15, X + 19, Y + 4.7);
    k.line(X + 10, X + 12, Y + 3.5, 3); k.line(X + 22, X + 24, Y + 3.5, 3); k.line(X + 16, X + 18, Y + 5.8, 3);
  }
  k.rune(X + 8, Y); k.flask(kind === 'hoists' ? X + 14.5 : X + 26, Y); if (kind === 'hoists') k.rune(X + 20, Y);
  if (boss.attacks.includes('summon')) for (const dx of [10.5, kind === 'hoists' ? 20 : 23.5]) k.foe(boss.gang || 'footpad', X + dx, Y, X + 7.5, X + (kind === 'hoists' ? 23.6 : 26.3), { reserve: true });
  let extra = {};
  if (kind === 'hoists') { k.ground(X + 24.4, X + 27.3, Y + 2.4, Y); extra = { style: 'perch', perch: { x: X + 25.9, y: Y + 2.4 } }; }      // the stack he will not come down from
  if (kind === 'ledges') extra = { style: 'hang' };
  if (kind === 'caps') extra = { style: 'ward', totems: [{ x: X + 11.5, y: Y }, { x: X + 17, y: Y + 5.4 }, { x: X + 22.5, y: Y }] };
  if (kind === 'roof') extra = { style: 'phases', attacks2: ['quakeUp', 'chargeUp', 'leapUp', 'chargeUp'] };
  L.boss = {
    type: 'tollkeeper', x: X + 18, y: Y, x0: X + 6.5, x1: X + 27.3,
    pads,
    gate: { x0: X + 27.3, x1: X + 28.5, y0: Y, y1: Y + 9, kind: 'gate' }, ...boss, ...extra,
  };
  L.goal = { x: X + 31.5, y: Y };
  k.ground(X + 42, X + 54, Y + 32);
  return X + 42;
}

// A hidden hollow: a timed sweep of motes across four ledges, far off to the side of the road, with a life
// charm for clearing it. `door` is where its mouth is in the level; finding that is the secret.
function hollow(k, id, door, timer = 28) {
  const { L } = k, X = 800, put = (x, y) => L.pickups.push({ type: 'mote', x, y, zone: id });
  k.ground(X - 12, X, 130, 96); k.ground(X, X + 40, 100, 96); k.ground(X + 40, X + 52, 130, 96);
  for (const [a, b, y] of [[6, 11, 102.4], [14, 19, 104.6], [23, 28, 102.4], [31, 36, 104.6]]) { k.branch(X + a, X + b, y, false); for (let i = 0; i < 3; i++) put(X + a + 1 + i * 1.5, y + 1.1); }
  for (let i = 0; i < 10; i++) put(X + 3 + i * 3.8, 101.2);
  L.doors.push({ id, x: door.x, y: door.y, zone: id }, { id: id + 'x', x: X + 38, y: 100, exit: true, zone: id });
  L.pickups.push({ type: 'life', x: X + 20.5, y: 101.4, zone: id, hidden: true });
  L.rooms[id] = { id, x0: X, x1: X + 40, y0: 97, y1: 116, bonus: true, timer, entry: { x: X + 2, y: 100 } };
}

function mote3(k, x, y) { for (let i = 0; i < 3; i++) k.mote(x, y + i * 1.3); }

function finish(k, meta, x1, yTop) {
  { let n = 0; for (const p of k.L.pickups) if (p.type === 'mote' && !p.zone && ++n % 19 === 10) p.type = 'coin'; }      // now and then a mote is a lantern coin
  return Object.assign(k.L, { spawn: { x: 5, y: 0 }, stones: 3, zones: { main: { id: 'main', x0: 0, x1, y0: -8, y1: yTop + 24 }, ...k.L.rooms } }, meta);
}

// ------------------------------------------------------------ 2. Bandit Camp
// Rope hoists: platforms that carry you across pits and up walls.
export function buildCamp() {
  const k = kit(), { ground, branch, slope, line, arc, foe, rune, flask, weapon, shield, stone, lantern, shrine, mover, spikes, jet, mote } = k;
  k.letter(0, 27, 3.2); k.letter(1, 162, 14.4); k.letter(2, 173.7, 16.7); k.letter(3, 212.5, 5.2);
  k.cannon(157, 9.9, 55, 21); k.cannon(166, 14.2, 40, 20);
  hollow(k, 'b1', { x: 20.6, y: 2.4 });                                          // secret: its mouth is up on the scaffold only Tansy's jump reaches
  k.toad(194.5, 2);                                                               // a toad to ride through the gang and over the cook-fires                       // a high road over the bruiser: one catapult throws you into the next
  ground(-12, 0, 32);
  ground(0, 30, 0); ground(30, 34, -1.5); spikes(30, 34, -1.5); ground(34, 60, 0);
  line(6, 11, 1.2, 4); foe('footpad', 16, 0, 12, 22); rune(24.5, 0);
  branch(17.5, 21.5, 2.4, false); stone(0, 19.5, 3.6);                       // a scaffold either hero can jump to (it was 3.3, which only Tansy could: Daniel could see the door and not reach it)
  arc(29.5, 34.5, 2.2, 1.2, 5);
  shield(38, 0); foe('rogue', 45, 0, 40, 50); line(46, 52, 1.2, 4); foe('archer', 57, 0);
  mover(65, 0, 3, 3, 0, 4); arc(61, 69, 1.5, 0.5, 5);
  ground(70, 84, 0); flask(72, 0); foe('footpad', 77, 0, 73, 82); foe('rogue', 81, 0, 75, 83);
  ground(84, 100, 2); weapon(86, 2); foe('bruiser', 93, 2, 88, 98);
  mover(102, 4.6, 3.2, 0, 2.9, 5); mote(102, 4.2); mote(102, 6.4); mote(102, 8.6); stone(1, 102, 10.6);     // jump from the top of the hoist
  ground(104, 130, 7.5); lantern(108, 7.5); line(110, 116, 8.7, 4); foe('rogue', 115, 7.5, 111, 119); foe('archer', 123, 7.5);
  mover(134.5, 7.5, 3, 2.5, 0, 4.4); mover(144.5, 7.5, 3, 2.5, 0, 4.4, 0.5);
  arc(131, 139, 8.9, 0.4, 4); arc(141, 149, 8.9, 0.4, 4);
  stone(2, 139.5, 10.9);                                                       // high over the gap between the two hoists
  ground(150, 180, 7.5); shrine(153, 7.5); foe('bruiser', 165, 7.5, 159, 172); rune(176, 7.5);
  slope(180, 192, 7.5, 2); for (let i = 0; i < 5; i++) mote(181.5 + i * 2.2, 7.5 - (i * 2.2 + 1.5) * (5.5 / 12) + 1.2);
  ground(192, 232, 2); for (let i = 0; i < 4; i++) foe('footpad', 196.5 + i * 2.2, 2, 194, 206);
  jet(210, 2, 2.6, 0); jet(215, 2, 2.6, 0.33); jet(220, 2, 2.6, 0.66); line(212.5, 217.5, 3.2, 2);
  foe('rogue', 227, 2, 223, 231);
  ground(236, 294, 2); foe('footpad', 242, 2, 238, 247); arc(232, 236, 3.2, 0.8, 3);
  const x1 = arena(k, 252, 2, { name: 'Skrag the Quartermaster', tag: 'He will not come down. Ride a hoist and throw a runestone at him', look: 'skrag', hp: 5, attacks: ['volleyUp', 'lobUp', 'summon'], gang: 'rogue', tint: 0x8a5a2a }, 'hoists');
  return finish(k, {
    id: 'camp', name: 'Bandit Camp', music: 'camp', tag: 'Hoists, cook-fires and catapults',
    regions: [{ x0: -20, x1: 130, kind: 'dusk' }, { x0: 130, x1: 400, kind: 'ember' }],
    dress: [{ x0: -20, x1: 300, kind: 'camp' }, { x0: 178, x1: 236, kind: 'hills' }],
    look: { far: ['peaks', 'pines'], ambient: 'ember', fore: 0x1a0e14, sun: [-24, 11, 14], treeModel: 'pine', treeStep: 9, treeH: 8, canopy: false, giants: false, shafts: false, sky: ['#ffd9a0', '#e8824a', '#6a3a58', '#1c1630'], moss: 0xc2b674, earth: 0xb09070 },
    hints: [[0, 11, 'The camp is lit and watched. Mind the spikes'], [39, 47, 'Goblin rogues crouch, then spring. Jump as they come'], [56.5, 60, 'Wait for the hoist, then step on'],
      [97, 100, 'This hoist goes up. Ride it to the top'], [205, 209, 'Cook-fires flare on a beat. Cross between flares']],
  }, x1, 12);
}

// ---------------------------------------------------------- 3. The Hollow Oak
// A climb inside the great tree on bark that crumbles underfoot.
export function buildOak() {
  const k = kit(), { ground, branch, slope, line, arc, foe, vine, rune, flask, weapon, shield, stone, bounce, lantern, shrine, crumb, mote } = k;
  k.letter(0, 30, 5.2); k.letter(1, 55.5, 8.7); k.letter(2, 175.8, 26.2); k.letter(3, 222, 27.2);
  k.cannon(170, 21.4, 60, 20);
  hollow(k, 'b1', { x: 1.3, y: 0 }); k.bramble(2.5, 3.4, 0, 3.4);                 // secret: go left at the very start and dash through the thorns
  ground(-12, 0, 40);
  ground(0, 20, 0); ground(20, 34, 2); ground(34, 46, 4);
  line(6, 12, 1.2, 4); foe('footpad', 14, 0, 9, 19); foe('footpad', 27, 2, 22, 33); weapon(22, 2);
  bounce(38, 4); mote(38, 7); mote(38, 9); stone(0, 38, 11.4);
  crumb(48, 51, 4.5); crumb(54, 57, 5.5); crumb(60, 63, 6.5);
  mote(49.5, 5.8); mote(55.5, 6.8); mote(61.5, 7.8);
  ground(66, 84, 7.5); lantern(69.5, 7.5); foe('spider', 76, 12.6, 76, 76, { drop: 3.6 }); line(72, 80, 8.7, 4); rune(82, 7.5);
  ground(84, 92, 9.8); ground(92, 100, 12); foe('footpad', 96, 12, 93, 99); shield(88, 9.8);
  vine(104.2, 22.5); vine(112.8, 22.5); arc(101, 108, 15.5, -0.8, 5); arc(109.5, 117, 15.5, -0.8, 5);
  ground(118.3, 140, 12); shrine(123, 12); foe('spider', 131, 17.2, 131, 131, { drop: 3.6 }); foe('bruiser', 134, 12, 127, 138); flask(125.5, 12);
  branch(127.5, 131.5, 15.4); stone(1, 129.5, 16.6);                            // only the mage reaches this bough
  crumb(142, 145, 13); crumb(148, 151, 14.5); crumb(154, 157, 16); crumb(160, 163, 17.5);
  mote(143.5, 14.3); mote(149.5, 15.8); mote(155.5, 17.3); mote(161.5, 18.8);
  ground(166, 190, 19); lantern(168.5, 19); foe('archer', 181, 19); foe('spider', 175, 24.2, 175, 175, { drop: 3.6 }); foe('footpad', 186, 19, 183, 189); weapon(171, 19);
  slope(190, 202, 19, 24); for (let i = 0; i < 5; i++) mote(191.5 + i * 2.2, 19 + (i * 2.2 + 1.5) * (5 / 12) + 1.2);
  ground(202, 214, 24); foe('spider', 209, 29.2, 209, 209, { drop: 3.6 }); crumb(204.5, 207.5, 26.3); stone(2, 206, 29.6);
  ground(218, 226, 24); foe('footpad', 222, 24, 219, 225);
  crumb(229, 232, 24.5); crumb(235, 238, 25);
  ground(241, 298, 25); arc(226, 241, 26.4, 0.5, 6);
  const x1 = arena(k, 256, 25, { name: 'Grubnash the Climber', tag: 'He only comes down to strike. Be on him when he lands', look: 'grub', hp: 5, attacks: ['rainUp', 'leapUp', 'lobUp', 'leapUp'], tint: 0x4a6a2a }, 'ledges');
  return finish(k, {
    id: 'oak', name: 'The Hollow Oak', music: 'oak', fallDepth: 11, tag: 'Up through the heartwood, on bark that will not hold',
    regions: [{ x0: -20, x1: 120, kind: 'hollow' }, { x0: 120, x1: 400, kind: 'heartwood' }],
    dress: [{ x0: -20, x1: 320, kind: 'grove' }],
    look: { body: 'bark', ambient: 'mote', fore: 0x140c06, sun: [-5, 30, 12], treeModel: null, canopy: false, giants: false, flutter: false, inside: { kind: 'bark', glow: 0xffe2a0 }, sky: ['#ffe6a8', '#d99a44', '#6a4420', '#1c1208'], moss: 0xb0a460, earth: 0x96704a, hues: [0xffb040, 0xff7a3a, 0xffe07a] },
    hints: [[43, 47.5, 'Old bark gives way a moment after you land. Keep moving'], [70, 75, 'Spiders drop on a thread. Slip under as they climb, or bounce on their backs']],
  }, x1, 30);
}

// -------------------------------------------------------- 4. Withered Reach
// Wind over a dead marsh: it carries you across some gaps and fights you on others.
export function buildReach() {
  const k = kit(), { ground, branch, slope, line, arc, foe, vine, rune, flask, weapon, shield, stone, life, lantern, shrine, crumb, wind, mote, pool } = k;
  ground(-12, 0, 32);
  k.letter(0, 12, 3.2); k.letter(1, 60, -3.6); k.letter(2, 107, 8.3); k.letter(3, 139, -3.4);      // two of them are under water
  k.cannon(100.2, 3.4, 55, 21);
  hollow(k, 'b1', { x: 134, y: -4.82 });                                          // secret: a door on the bed of the long pool, under the vines
  k.toad(156.5, 1);
  pool(26, 32); pool(50, 70); pool(90, 92.5); pool(96, 98.5); pool(120, 148.8); pool(236, 250);      // every gap with low banks; the high gap at 196 is still a fall
  line(53, 67, -2.6, 6); line(124, 145, -3, 8); line(238.5, 247.5, -2.6, 4);                          // something to swim down for
  ground(0, 26, 0); line(6, 12, 1.2, 4); foe('frog', 17, 0, 11, 24); weapon(8, 0);
  wind(23, 35, -3, 12, 3.2); arc(26, 32, 2.6, 0.9, 5);                           // a tailwind over a gap too wide to jump in still air
  ground(32, 50, 0); foe('frog', 40, 0, 34, 48); foe('footpad', 45, 0, 36, 49); shield(34.5, 0);
  crumb(52, 55, 0.3); crumb(58, 61, 0.3); crumb(64, 67, 0.3); mote(53.5, 1.6); mote(59.5, 1.6); mote(65.5, 1.6);
  ground(70, 90, 1); lantern(72.5, 1); foe('archer', 86, 1); foe('frog', 79, 1, 74, 84); rune(74.5, 1);
  wind(88, 100, -3, 12, -3);                                                      // a headwind: short hops only
  ground(92.5, 96, 1); ground(98.5, 120, 1); mote(91.2, 2.6); mote(97.2, 2.6);
  foe('bruiser', 108, 1, 102, 114); flask(101, 1); branch(109, 113, 4.3); stone(0, 111, 5.5);       // the mage's bough
  vine(124.2, 11.5, 7.5, true); vine(133.5, 11.5, 7.5, true); vine(142.8, 11.5, 7.5, true);
  arc(121, 128, 4.5, -0.8, 5); arc(130, 137, 4.5, -0.8, 5); arc(139.5, 146.5, 4.5, -0.8, 5);
  ground(148.8, 170, 1); shrine(152, 1); foe('frog', 158, 1, 154, 162); foe('frog', 165, 1, 160, 169); weapon(155, 1);
  slope(170, 180, 1, 5); ground(180, 196, 5); lantern(182.5, 5); foe('archer', 192, 5); foe('glider', 199, 6.4);
  wind(193, 205, 1, 16, 3.2); arc(196, 202, 7.2, 0.8, 5); stone(1, 199, 9.6);       // high in the tailwind, over the drifter
  ground(202, 216, 5); foe('footpad', 209, 5, 204, 214); rune(204, 5);
  slope(216, 226, 5, 0); ground(226, 236, 0); foe('frog', 231, 0, 227, 235);
  crumb(238, 241, 0.3); crumb(244, 247, 0.3); mote(239.5, 1.6); mote(245.5, 1.6);
  crumb(241.2, 243.8, 3.1); stone(2, 242.5, 6.2);                                 // a pad above the pads
  ground(250, 306, 0); life(253, 1.3);
  const x1 = arena(k, 264, 0, { name: 'Mirefang the Hexer', tag: 'Snuff all three witch-lamps and his ward fails', look: 'mire', hp: 5, attacks: ['hexUp', 'summon', 'lobUp'], gang: 'frog', tint: 0x5a4a7a }, 'caps');
  return finish(k, {
    id: 'reach', name: 'Withered Reach', music: 'reach', tag: 'Wind, water, and what sank in it',
    regions: [{ x0: -20, x1: 150, kind: 'marsh' }, { x0: 150, x1: 400, kind: 'mire' }],
    dress: [{ x0: -20, x1: 330, kind: 'marsh' }],
    look: { weather: 'rain', far: ['hills', 'dead'], ambient: 'wisp', fore: 0x0c1214, sun: [12, 20, 18], treeModel: null, canopy: false, giants: false, shafts: false, flutter: false, water: -0.22, sky: ['#cfd6c8', '#8a9a98', '#4a5068', '#1a1a2a'], moss: 0x8f9a70, earth: 0x6f6658,
      leaves: [0x6a6644, 0x4a4a36, 0x8a8454], bark: 0xa8b0b4, bush: 0xb0a070, vine: 0x8a7a40, rock: 0x7c8488 },
    hints: [[19, 25.5, 'The wind is at your back here. Jump and let it carry you'], [84, 90, 'Now it blows against you. Take the short hops'],
      [48, 51.5, 'Lily pads sink a moment after you land. Fall in and you swim: hold up or down to rise or dive, jump for a quick stroke, and jump at the surface to leap out'], [10, 17, 'Marsh frogs sit, then hop at you. Step in after they land']],
  }, x1, 12);
}

// ----------------------------------------------------------- 5. Lantern Keep
// Up the inside of the goblins' tower, floor by floor, by stair, hoist, crumbling step and ramp, with
// fire on a timer and everything the road has taught you. The Bandit King waits on the roof.
export function buildKeep() {
  const k = kit(), { ground, branch, slope, line, arc, foe, rune, flask, weapon, shield, stone, life, lantern, shrine, mover, crumb, spikes, jet, mote } = k;
  ground(-12, 0, 70);
  k.letter(0, 44.5, 7.6); k.letter(1, 183, 17.4); k.letter(2, 252, 25.8); k.letter(3, 302.6, 36.6);
  k.cannon(176, 12.6, 55, 21); k.cannon(296, 32, 55, 20.4);
  hollow(k, 'b1', { x: 124, y: 15.2 }); k.branch(121.8, 125.6, 15.2, false);         // secret: a ledge above the ledge above the crumbling bridge
  // The gatehouse
  ground(0, 24, 0); line(6, 12, 1.2, 4); foe('footpad', 15, 0, 11, 22); weapon(9, 0);
  ground(24, 36, 2.2); ground(36, 60, 4.4); foe('gknight', 33, 2.2, 29.5, 35); rune(25, 2.2);
  jet(42, 4.4, 2.6, 0); jet(47, 4.4, 2.6, 0.33); jet(52, 4.4, 2.6, 0.66); line(44.5, 49.5, 5.6, 2); foe('archer', 57.5, 4.4);
  ground(64, 80, 4.4); lantern(66.5, 4.4); foe('rogue', 73, 4.4, 68, 78); shield(69, 4.4); arc(60, 64, 5.6, 0.8, 3);
  branch(70, 74, 7.7, false); stone(0, 72, 8.9);                                  // the mage's ledge
  mover(82.4, 7.3, 3.2, 0, 2.9, 5); mote(82.4, 7); mote(82.4, 9.2); mote(82.4, 11.4);      // every lift runs flush against the wall it climbs, so nobody slips down beside it
  // The guardroom
  ground(84, 96, 10.2); ground(96, 100, 8.8); spikes(96, 100, 8.8); ground(100, 110, 10.2);
  foe('gknight', 90, 10.2, 86, 95); flask(85.5, 10.2); foe('footpad', 105, 10.2, 101, 109); arc(95.5, 100.5, 12.2, 1, 4);
  crumb(112, 115, 10.2); crumb(118, 121, 10.2); crumb(124, 127, 10.2); mote(113.5, 11.5); mote(119.5, 11.5); mote(125.5, 11.5);
  crumb(118, 121, 13); stone(1, 119.5, 16);                                       // a second ledge above the crumbling bridge
  ground(130, 150, 10.2); shrine(133, 10.2); foe('archer', 146, 10.2); foe('rogue', 140, 10.2, 135, 144); weapon(136, 10.2);
  mover(154.5, 10.2, 3, 2.5, 0, 4.4); mover(164.5, 10.2, 3, 2.5, 0, 4.4, 0.5); arc(151, 159, 11.6, 0.4, 4); arc(161, 169, 11.6, 0.4, 4);
  ground(170, 196, 10.2); lantern(172.5, 10.2); foe('gknight', 182, 10.2, 176, 188); foe('archer', 192, 10.2); rune(174.5, 10.2); life(190, 13.6);
  // The great stair and the kitchens
  ground(196, 204, 12.4); ground(204, 212, 14.6); ground(212, 236, 16.8); mote(200, 13.8); mote(208, 16); foe('footpad', 208, 14.6, 205, 211);
  jet(218, 16.8, 2.2, 0); jet(223, 16.8, 2.2, 0.5); jet(228, 16.8, 2.2, 0); line(220.5, 225.5, 18, 2); foe('rogue', 232.5, 16.8, 230, 235.5); flask(214, 16.8);
  mover(238.4, 19.7, 3.2, 0, 2.9, 5); mote(238.4, 19.4); mote(238.4, 21.6); mote(238.4, 23.8);
  // The barracks
  ground(240, 262, 22.6); lantern(242.5, 22.6); weapon(245, 22.6); foe('gknight', 252, 22.6, 247, 258); foe('archer', 259.5, 22.6); line(247, 255, 23.8, 4);
  crumb(264, 267, 23.6); crumb(270, 273, 25.1); crumb(276, 279, 26.6); crumb(282, 285, 28.1);
  mote(265.5, 24.9); mote(271.5, 26.4); mote(277.5, 27.9); mote(283.5, 29.4);
  // The armoury
  ground(288, 312, 29.6); shrine(291, 29.6); shield(294, 29.6); foe('rogue', 300, 29.6, 296, 305); foe('footpad', 308, 29.6, 304, 311); rune(289.5, 29.6);
  mover(316.5, 29.6, 3, 2.5, 0, 4.4); mover(326.5, 29.6, 3, 2.5, 0, 4.4, 0.5); arc(313, 321, 31, 0.4, 4); arc(323, 331, 31, 0.4, 4);
  ground(332, 356, 29.6); lantern(334.5, 29.6); jet(340, 29.6, 2.2, 0); jet(345, 29.6, 2.2, 0.5); foe('gknight', 351, 29.6, 348, 355); line(341.5, 343.5, 30.8, 2);
  // The last ramp and the lift to the roof
  slope(356, 368, 29.6, 34.6); for (let i = 0; i < 5; i++) mote(357.5 + i * 2.2, 29.6 + (i * 2.2 + 1.5) * (5 / 12) + 1.2);
  ground(368, 380, 34.6); foe('archer', 377, 34.6); life(372, 38);
  mover(382.4, 37.5, 3.2, 0, 2.9, 5); stone(2, 382.4, 43.6);                           // ride the lift to its top and jump
  ground(384, 442, 40.4);
  const x1 = arena(k, 400, 40.4, { name: 'The Bandit King', tag: 'Two blows, then his hammer is stuck. He will not stay calm', look: 'king', hp: 7, attacks: ['quakeUp', 'lobUp', 'leapUp', 'summon', 'chargeUp'], gang: 'rogue', tint: 0x7a1a1a }, 'roof');
  return finish(k, {
    id: 'keep', name: 'Lantern Keep', music: 'keep', fallDepth: 11, tag: 'Floor by floor to the roof',
    regions: [{ x0: -20, x1: 200, kind: 'tower' }, { x0: 200, x1: 386, kind: 'towerHigh' }, { x0: 386, x1: 520, kind: 'keep' }],
    dress: [{ x0: -20, x1: 384, kind: 'tower' }, { x0: 384, x1: 460, kind: 'keep' }],
    look: { cap: 'stone', body: 'stone', grass: false, far: ['peaks', 'peaks'], ambient: 'ember', fore: 0x0a0a10, sun: [16, 22, 9], treeModel: null, canopy: false, giants: false, shafts: false, flutter: false, moon: true, sky: ['#3a4a8a', '#26305e', '#141a38', '#070914'], moss: 0x8a8690, earth: 0x77737c, bark: 0x8a8690,
      leaves: [0x4a5a52, 0x34443c, 0x5a6a5a], rock: 0x8a8a96, bushes: false, inside: { kind: 'stone', x1: 384, top: 43.5, glow: 0xa8c0ff } },
    hints: [[25, 30, 'A goblin knight\'s shield stops everything from the front. Land on his helm, dash through him, or get behind him'], [37, 41, 'The keep\'s fires flare on a beat'],
      [2, 10, 'The goblins\' tower. The Bandit King is on the roof'], [236, 240, 'Another hoist. Up again']],
  }, x1, 56);
}
