// Headless checks on the rules: jump metrics for both heroes, the pickups and
// tag-team rules, and a simple bot that must cross each stretch of the level
// as the knight and as the mage. Run: node tools/sim-test.mjs
import { createSim, step, DT, HEROES } from '../src/sim.js';
import { buildForest } from '../src/level.js';

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? '  ' + detail : ''}`); };
const fresh = (who, x, y, extra = {}) => {
  const s = createSim(buildForest(), { lives: 0 });
  s.lead = who; Object.assign(s, extra);
  if (x !== undefined) { Object.assign(s.p, { x, y, px: x, py: y, safeX: x, safeY: y }); s.checkpoint = { x, y }; }
  return s;
};
const run = (s, n, input) => { for (let i = 0; i < n; i++) step(s, typeof input === 'function' ? input(s, i) : input); };

// ---- metrics
for (const who of ['knight', 'mage']) {
  const s = fresh(who, 10, 0);
  s.enemies.forEach((e) => (e.alive = false));
  let top = 0;
  run(s, 90, () => { top = Math.max(top, s.p.y); return { jump: true }; });
  const s2 = fresh(who, 4, 0); s2.enemies.forEach((e) => (e.alive = false));
  run(s2, 40, { right: true });
  const x0 = s2.p.x; let air = 0;
  run(s2, 1, { right: true, jump: true });
  while (!s2.p.ground && air < 200) { step(s2, { right: true, jump: true }); air++; }
  console.log(`     ${who}: jump height ${top.toFixed(2)}, running jump length ${(s2.p.x - x0).toFixed(2)}, air time ${(air * DT).toFixed(2)}s, run ${HEROES[who].run}`);
  check(`${who} clears a 2.5 step`, top >= 2.6, top.toFixed(2));
  check(`${who} clears a 4.0 gap`, s2.p.x - x0 >= 4.4, (s2.p.x - x0).toFixed(2));
}

// ---- rules
{
  const s = fresh('knight', 31.5, 1.5); run(s, 25, { right: true });
  check('weapon pickup gives two uses', s.weapon === 2, `weapon=${s.weapon}`);
  // walk to the footpad at ~39 and swing twice
  let hits = 0;
  for (let i = 0; i < 600 && s.weapon > 0; i++) {
    const e = s.enemies.find((q) => q.alive && Math.abs(q.x - s.p.x) < 1.8 && Math.abs(q.y - s.p.y) < 1);
    step(s, { right: !e, attack: !!e && i % 2 === 0 });
    hits += s.events.filter((v) => v.type === 'kill' && v.how === 'sword').length; s.events.length = 0;
  }
  check('sword breaks after two landed strikes', s.weapon === 0 && hits === 2, `kills=${hits} weapon=${s.weapon}`);
}
{
  const s = fresh('mage', 30, 1.5, { weapon: 2 });
  run(s, 2, { attack: true }); run(s, 30, {}); run(s, 2, { attack: true });
  check('staff fires two bolts then burns out', s.weapon === 0 && s.events.filter((v) => v.type === 'cast').length === 2);
}
{
  const s = fresh('knight', 16, 0, { shield: 2 });
  const hit = () => { s.p.invuln = 0; const e = s.enemies[0]; e.x = s.p.x; e.y = s.p.y; step(s, {}); };
  hit(); const a = s.shield; hit(); const b = s.shield; const stillBoth = s.partner;
  hit(); const lost = !s.partner && s.lead === 'mage';
  hit();
  check('shield soaks two hits, third loses the lead, fourth kills', a === 1 && b === 0 && stillBoth && lost && s.mode !== 'play', `a=${a} b=${b} mode=${s.mode}`);
}
{
  const s = fresh('knight', 206, 8, { partner: false });
  run(s, 30, { right: true });
  check('shrine frees the lost partner', s.partner === true);
}
{
  const s = fresh('knight', 141.5, 0);
  s.enemies.forEach((e) => (e.alive = false));
  run(s, 40, { right: true }); run(s, 1, { right: true, roll: true }); run(s, 40, { right: true });
  check('rolling breaks the bramble', s.broken[0] === true, `x=${s.p.x.toFixed(1)}`);
  run(s, 60, { right: true }); run(s, 2, { up: true });
  check('door behind it leads to bonus room', s.zone === 'b1', `zone=${s.zone} x=${s.p.x.toFixed(1)}`);
}

{
  const s = fresh('knight', 26.6, 1.5);
  s.enemies.forEach((e) => { if (e.type !== 'bruiser') e.alive = false; });
  run(s, 2, { right: true }); run(s, 4, { roll: true });
  const lifted = s.held >= 0;
  run(s, 60, { roll: true, right: true });
  const fast = Math.abs(s.p.vx);
  run(s, 1, { right: true }); run(s, 150, {});
  const bruiser = s.enemies.find((e) => e.type === 'bruiser' && e.x < 60);
  check('holding run by a runestone lifts it; letting go throws it and fells the bruiser', lifted && s.held < 0 && !bruiser.alive, `lifted=${lifted} carrySpeed=${fast.toFixed(1)} bruiserAlive=${bruiser.alive}`);
}
{
  const s = fresh('knight', 4, 0); s.enemies.forEach((e) => (e.alive = false)); s.items.forEach((k) => (k.state = 'gone'));
  run(s, 90, { right: true }); const walk = s.p.vx;
  const s2 = fresh('knight', 4, 0); s2.enemies.forEach((e) => (e.alive = false)); s2.items.forEach((k) => { k.state = 'gone'; k.back = 99; });
  run(s2, 90, { right: true, roll: true });
  check('holding run is faster than walking', s2.p.vx > walk + 1.5, `walk=${walk.toFixed(1)} run=${s2.p.vx.toFixed(1)}`);
}

{
  const setup = () => { const s = fresh('knight', 166, 8); s.enemies.forEach((e) => { if (e.type !== 'archer') e.alive = false; }); s.items.forEach((k) => (k.state = 'gone')); return s; };
  const a = setup(); run(a, 420, { down: true });
  const b = setup(); run(b, 420, {});
  check('ducking lets a crossbow bolt pass overhead; standing gets hit', a.partner && a.lead === 'knight' && !b.partner, `ducked: partner=${a.partner}  stood: partner=${b.partner}`);
}
{
  const s = fresh('knight', 10, 0); s.enemies.forEach((e) => (e.alive = false));
  run(s, 60, { up: true }); const up = s.p.look; run(s, 5, { right: true }); const moving = s.p.look;
  check('holding up while standing still looks up; moving cancels it', up === 1 && moving === 0);
}
{
  // The partner's own body should keep up across the opening, the canopy climb and the far bank.
  for (const [name, x, y, goalX] of [['opening', 3, 0, 69], ['canopy climb', 109, 4, 150], ['far bank', 241, 6, 296]]) {
    const s = fresh('knight', x, y, { shield: 2 }), b = bot();
    Object.assign(s.f, { x: x - 1, y, px: x - 1, py: y });
    let flies = 0, worst = 0;
    for (let i = 0; i < 60 * 90 && s.mode === 'play' && s.p.x < goalX; i++) { step(s, b(s)); flies += s.events.filter((e) => e.type === 'partnerFly').length; s.events.length = 0; if (s.partner) worst = Math.max(worst, Math.hypot(s.p.x - s.f.x, s.p.y - s.f.y)); }
    run(s, 120, {});
    const gapEnd = Math.hypot(s.p.x - s.f.x, s.p.y - s.f.y);
    check(`partner keeps up: ${name}`, !s.partner || (gapEnd < 2.5 && Number.isFinite(s.f.x)), `end gap ${gapEnd.toFixed(1)}, worst ${worst.toFixed(1)}, flew back ${flies}x, partner=${s.partner}`);
  }
}

{
  // Fire flask: lob it into the goblins on the second bank and it should take more than one.
  const s = fresh('knight', 83.6, 1); s.enemies.forEach((e) => { if (e.x > 100 || e.x < 80) e.alive = false; else { e.x = 89 + (e.id % 2); e.x0 = e.x; e.x1 = e.x; } });
  run(s, 2, { right: true }); run(s, 5, { roll: true }); const lifted = s.held >= 0 && s.items[s.held].type === 'flask';
  run(s, 1, {}); run(s, 120, {});
  const dead = s.enemies.filter((e) => e.baseX > 80 && e.baseX < 100 && !e.alive).length;
  check('a thrown fire flask bursts and takes every bandit close by', lifted && dead >= 2, `lifted=${lifted} felled=${dead}`);
}
{
  // Slopes: walk up and over without snagging at the top, and run faster going down than going up.
  const s = fresh('knight', 300, 0); s.enemies.forEach((e) => (e.alive = false)); s.items.forEach((k) => { k.state = 'gone'; k.back = 99; });
  let upV = 0, downV = 0;
  for (let i = 0; i < 600 && s.p.x < 343; i++) { step(s, { right: true }); if (s.p.x > 306 && s.p.x < 316) upV = Math.max(upV, s.p.vx); if (s.p.x > 334 && s.p.x < 342) downV = Math.max(downV, s.p.vx); }
  check('slopes carry you up and over, quicker down than up', s.p.x >= 343 && s.p.ground && Math.abs(s.p.y - 2) < 0.4 && downV > upV + 1, `x=${s.p.x.toFixed(1)} y=${s.p.y.toFixed(2)} up=${upV.toFixed(1)} down=${downV.toFixed(1)}`);
}
{
  // The Toll-Keeper: the barricade holds until he falls; stomps only count while he is stuck or stunned; his fire-pots burn the branches.
  const s = fresh('knight', 399, 0, { lives: 0 }); s.enemies.forEach((e) => (e.alive = false));
  const B = s.level.boss, hpAtStart = s.boss.hp;
  const drop = () => { const b = s.boss; Object.assign(s.p, { x: b.x, y: b.y + 3.2, px: b.x, py: b.y + 3.4, vx: 0, vy: -6, ground: false, invuln: 0 }); };
  run(s, 40, { right: true }); const started = s.boss.active;
  Object.assign(s.p, { x: B.gate.x0 - 1, y: 0, px: B.gate.x0 - 1, py: 0, vx: 0 }); run(s, 20, { right: true }); const barred = s.p.x < B.gate.x0 && s.mode === 'play';
  let stomps = 0, closedStompHurt = false, potBurned = false, potsSeen = 0;
  for (let i = 0; i < 60 * 120 && s.boss.alive && s.mode === 'play'; i++) {
    const b = s.boss;
    if (!closedStompHurt && b.state === 'stalk' && b.t > 0.2) { const had = s.partner; drop(); run(s, 12, {}); closedStompHurt = had && !s.partner; s.partner = true; s.p.invuln = 0; continue; }
    if ((b.state === 'slam' || b.state === 'dazed') && b.hurtT <= 0 && b.t > 0.1) { const hp = b.hp; drop(); run(s, 12, {}); if (s.boss.hp < hp) stomps++; }
    if (!potBurned && s.bombs.length) {           // stand on a branch a pot is aimed at
      potsSeen = Math.max(potsSeen, s.bombs.length);
      const q = s.bombs[0]; s.partner = true; s.shield = 0;
      for (let k = 0; k < 140 && s.bombs.includes(q); k++) { Object.assign(s.p, { x: q.tx, y: q.ty, px: q.tx, py: q.ty, vx: 0, vy: 0, ground: true, invuln: 0 }); step(s, {}); s.events.length = 0; }
      potBurned = !s.partner; s.partner = true;
    }
    Object.assign(s.p, { x: B.x0 + 1.5, y: 9, px: B.x0 + 1.5, py: 9, vy: 0 }); s.p.invuln = 5;      // hover out of reach between openings
    step(s, {}); s.events.length = 0;
  }
  const fell = !s.boss.alive;
  Object.assign(s.p, { x: B.gate.x0 - 1.5, y: 0, px: B.gate.x0 - 1.5, py: 0, vx: 0, vy: 0, ground: true }); run(s, 140, { right: true });
  check('the Toll-Keeper wakes, bars the lantern, punishes a stomp on his crown, burns a branch with a fire-pot, falls to stomps, and the way opens',
    started && barred && closedStompHurt && potBurned && potsSeen === 4 && fell && stomps === hpAtStart && s.mode === 'complete',
    `started=${started} barred=${barred} crown=${closedStompHurt} pot=${potBurned} pots=${potsSeen} stomps=${stomps}/${hpAtStart} fell=${fell} mode=${s.mode}`);
}

// ---- a bot crosses each stretch
function bot() {
  let held = false;
  return (s) => {
    const p = s.p, L = s.level, inp = { right: true };
    const groundAt = (x, drop = 1.6) => (L.slopes || []).some((q) => x >= q.x0 && x <= q.x1) || L.solids.some((r) => x > r.x0 && x < r.x1 && r.y1 <= p.y + 0.1 && r.y1 >= p.y - drop);
    const wallAt = (x) => L.solids.some((r) => !r.oneWay && x > r.x0 && x < r.x1 && p.y + 0.4 > r.y0 && p.y + 0.4 < r.y1);
    if (p.vine >= 0) {
      const v = s.vines[p.vine];
      inp.down = true; inp.jump = v.theta > 0.5 && v.omega > 0.4 && !held;
    } else if (p.ground) {
      const foe = s.enemies.some((e) => e.alive && e.x - p.x > 0.4 && e.x - p.x < 2.3 && Math.abs(e.y - p.y) < 1.2);
      inp.jump = (!groundAt(p.x + 0.7) || wallAt(p.x + 0.75) || foe) && !held;
    } else {
      inp.jump = p.vy > 0 && held;
      // Falling with land below and none ahead: stop drifting, like a player would.
      if (p.vy < 0 && groundAt(p.x, 9) && !groundAt(p.x + p.vx * 0.5, 9)) { inp.right = false; inp.left = p.vx > 1; }
    }
    held = !!inp.jump;
    return inp;
  };
}
const stretches = [
  ['start to the first step past the vine', 3, 0, 101],
  ['canopy climb to the plateau', 109, 4, 150],
  ['ravine vines to the far bank', 173, 8, 241],
  ['far bank to the foot of the hill', 241, 6, 300],
  ['over the hillside to the Toll-Keeper\'s clearing', 300, 0, 398],
];
for (const who of ['knight', 'mage']) {
  for (const [name, x, y, goalX] of stretches) {
    let best = 0, wins = 0;
    const tries = 6;
    for (let t = 0; t < tries; t++) {
      const s = fresh(who, x, y, { shield: 2 });
      run(s, t * 7, {});                      // vary the timing against patrols and vines
      const b = bot();
      for (let i = 0; i < 60 * 90 && s.mode === 'play' && s.p.x < goalX; i++) { step(s, b(s)); s.events.length = 0; }
      best = Math.max(best, s.p.x);
      if (s.p.x >= goalX || s.mode === 'complete') wins++;
    }
    check(`${who}: ${name}`, wins > 0, `${wins}/${tries} runs, furthest x=${best.toFixed(1)}`);
  }
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
