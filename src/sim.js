// Mosswake rules. Fixed-step, no DOM, no rendering: everything the game *is*
// lives here so movement and feel can be tested by stepping it directly.
// A hero's (x, y) is the centre of their feet.

export const DT = 1 / 60;

export const HEROES = {
  // Heavy and quick on the ground, short sharp jump.
  // `fall` is how much harder gravity pulls on the way down; `hang` eases it at the top of a held jump (within
  // `hangV` of the apex); `turn` is how hard he can brake against his own momentum when reversing.
  knight: { w: 0.8, h: 1.5, run: 7.5, sprint: 9.8, accel: 60, turn: 46, airAccel: 34, friction: 55, jumpV: 16, gravity: 44, fall: 1.5, hang: 0.7, hangV: 2.2, maxFall: 27, rollSpeed: 11.5, rollTime: 0.42 },
  // Light and floaty: slower, higher, hangs in the air and drifts down.
  mage: { w: 0.7, h: 1.6, run: 6.3, sprint: 8.2, accel: 38, turn: 34, airAccel: 26, friction: 32, jumpV: 15, gravity: 30, fall: 1.75, hang: 0.67, hangV: 2.1, maxFall: 13, rollSpeed: 9.6, rollTime: 0.42 },
};

// The mini-boss that bars the way to a level's lantern.
export const BOSS = { w: 1.6, h: 2.0, hp: 5 };

export const ENEMIES = {
  footpad: { w: 1.0, h: 0.9, speed: 1.7 },
  bruiser: { w: 1.1, h: 1.7, speed: 1.1, spiked: true },
  glider: { w: 0.9, h: 0.8, flying: true },
  archer: { w: 1.0, h: 1.3 },
  rogue: { w: 0.9, h: 1.0, speed: 2.2 },            // crouches, then lunges
  spider: { w: 1.0, h: 0.8, flying: true },         // drops on a thread and climbs back
  frog: { w: 1.0, h: 0.7 },                         // sits, then hops
  gknight: { w: 1.1, h: 1.6, speed: 1.2 },          // shield up: nothing gets through from the front
};

const ROLL_H = 0.9;
const DUCK_H = 0.55;        // low enough for a crossbow bolt to pass overhead
const VINE_G = 32;
const SHOT_G = 30;
const BOUNCE_HEIGHT = 7.6;
const WEAPON_USES = 2;
const SHIELD_HITS = 2;
const WITHER_TIME = 1.6;
const NO_INPUT = { left: false, right: false, up: false, down: false, jump: false, roll: false, attack: false, swap: false };

export function createSim(level, opts = {}) {
  const s = {
    level, tick: 0, time: 0, mode: 'play', deadT: 0,
    lead: 'knight', partner: true, weapon: 0, shield: 0,
    lives: opts.lives ?? 3, motes: 0, stones: [false, false, false], letters: [false, false, false, false], deaths: 0,
    checkpoint: { ...level.spawn }, zone: 'main', bonus: null, bonusDone: {},
    taken: level.pickups.map(() => false),
    broken: level.brambles.map(() => false),
    shrineUsed: level.shrines.map(() => false),
    lit: level.checkpoints.map(() => false),
    enemies: [], shots: [], vines: [], items: [], held: -1, trail: [], events: [], prev: { ...NO_INPUT },
    p: null, chain: 0, hitstop: 0,
    // What the lantern-keeper's stall can change: how long a blade and a shield last, and how far motes come to you.
    uses: opts.weaponUses ?? WEAPON_USES, soak: opts.shieldHits ?? SHIELD_HITS, reach: opts.moteReach ?? 0,
    // Things carried in from the stall, each spent as it is used: a draught that shrugs off blows, a charm
    // that lifts you out of one pit, a whistle that calls a lost companion straight back.
    draught: 0, feather: false, whistle: false, coins: 0,
  };
  s.motesTotal = level.pickups.filter((k) => k.type === 'mote' && (k.zone ?? 'main') === 'main').length;
  resetActors(s);
  placeHero(s, level.spawn.x, level.spawn.y);
  return s;
}

function placeHero(s, x, y) {
  s.p = {
    x, y, px: x, py: y, vx: 0, vy: 0, ground: true, face: 1, rolling: 0, rollCd: 0, attackT: 0, slashHit: false,
    invuln: 0, vine: -1, vineR: 0, lastVine: -1, vineCd: 0, coyote: 0, jumpBuf: 0, swapCd: 0, dropT: 0,
    cannon: -1, cannonT: 0, cannonCd: 0, lastCannon: -1, shot: 0, noCut: false, anim: 'idle', safeX: x, safeY: y, runPhase: 0, landT: 0, stride: 0, sprint: false, duck: false, look: 0, lookT: 0, plat: -1, wind: 0,
  };
  s.trail.length = 0;
  s.f = { x: x - 1.1, y, px: x - 1.1, py: y, vx: 0, vy: 0, ground: true, oneWay: false, face: 1, anim: 'idle', phase: 0, mode: 'follow', stuck: 0, tries: 0, dropT: 0, theta: 0, omega: 0, plat: -1 };
}

function resetActors(s) {
  const L = s.level;
  s.enemies = L.enemies.map((e, i) => {
    const d = ENEMIES[e.type];
    return { ...e, id: i, w: d.w, h: d.h, px: e.x, py: e.y, baseX: e.x, baseY: e.y, alive: !e.reserve, t: i * 1.7, cool: 1.2 + (i % 3) * 0.5, face: -1 };
  });
  s.shots = [];
  s.mounts = (L.mounts || []).map((m, i) => ({ id: i, x: m.x, y: m.y, state: 'wait', t: 0, dir: 1 })); s.riding = false; s.mount = -1;
  s.held = -1;
  s.bombs = [];
  s.movers = (L.movers || []).map((d, i) => ({ def: d, mover: i, oneWay: true, x0: d.x - d.w / 2, x1: d.x + d.w / 2, y1: d.y, y0: d.y - 0.4 }));
  s.crumbs = (L.crumbs || []).map((d, i) => ({ crumb: i, oneWay: true, x0: d.x0, x1: d.x1, y1: d.y, y0: d.y - 0.5, state: 'solid', t: 0 }));
  s.totems = ((L.boss && L.boss.totems) || []).map((t) => ({ ...t, lit: true, t: 0 }));
  s.boss = L.boss ? { x: L.boss.perch ? L.boss.perch.x : L.boss.x, px: L.boss.perch ? L.boss.perch.x : L.boss.x, y: L.boss.perch ? L.boss.perch.y : L.boss.y, hp: L.boss.hp ?? BOSS.hp, max: L.boss.hp ?? BOSS.hp, state: 'wait', t: 0, face: -1, alive: true, active: false, hurtT: 0, cycle: 0 } : null;
  s.items = (L.items || []).map((k, i) => ({ id: i, type: k.type, ox: k.x, oy: k.y, x: k.x, y: k.y, px: k.x, py: k.y, vx: 0, vy: 0, state: 'rest', rolling: false, hits: 0, life: 0, spin: 0, back: 0 }));
  s.vines = L.vines.map((v, i) => ({ ...v, id: i, theta: 0, omega: 0, held: 0, gone: 0 }));
  // Weapons and shields come back after a death; motes and moonstones do not.
  L.pickups.forEach((k, i) => { if (k.type === 'weapon' || k.type === 'shield') s.taken[i] = false; });
  s.shrineUsed.fill(false);
}

// Riding the toad: taller in the saddle, quicker, and a far bigger leap. Whoever rides, it is the toad's legs doing the work.
const RIDE = Object.fromEntries(Object.entries(HEROES).map(([k, H]) => [k, { ...H, h: H.h + 0.55, run: 8.4, sprint: 10.6, accel: 46, turn: 40, friction: 46, airAccel: 30, jumpV: 19.5, gravity: 42, fall: 1.4, hang: 0.7, hangV: 2.4, maxFall: 26 }]));
const hero = (s) => (s.riding ? RIDE[s.lead] : HEROES[s.lead]);
// Pools of standing water: stretches of a level where a fall ends in a swim, not a loss.
const poolAt = (s, x) => { for (const q of s.level.pools || []) if (x > q.x0 && x < q.x1) return q; return null; };
const boxH = (s) => (s.p.rolling > 0 || s.p.sliding ? ROLL_H : s.p.duck ? DUCK_H : hero(s).h);
const other = (who) => (who === 'knight' ? 'mage' : 'knight');
const emit = (s, type, data) => s.events.push({ type, ...data });
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

// Slopes are ramps of ground: a height at each end, walked like floor.
const surf = (sl, x) => sl.yA + (sl.yB - sl.yA) * ((x - sl.x0) / (sl.x1 - sl.x0));
function slopeAt(s, x) { for (const sl of s.level.slopes || []) if (x >= sl.x0 && x <= sl.x1) return sl; return null; }
// Rest a falling body on a slope. `stick` keeps one that was already grounded glued on the way down.
function onSlope(s, b, stick) {
  const sl = slopeAt(s, b.x);
  if (!sl || b.vy > 0) return null;
  const sy = surf(sl, b.x);
  if (b.y > sy + (stick ? 0.5 : 0.02) || b.y < sy - 1.2) return null;
  b.y = sy; b.vy = 0;
  return sl;
}

function overlaps(ax0, ax1, ay0, ay1, bx0, bx1, by0, by1) {
  return ax0 < bx1 && ax1 > bx0 && ay0 < by1 && ay1 > by0;
}

export function step(s, input = NO_INPUT) {
  if (s.mode === 'complete' || s.mode === 'gameover') return;
  s.tick++; s.time += DT;
  const pressed = {};
  for (const k in NO_INPUT) pressed[k] = !!input[k] && !s.prev[k];
  s.prev = { ...NO_INPUT, ...input };

  updateVines(s);
  if (s.mode === 'dead') {
    s.deadT -= DT;
    s.p.px = s.p.x; s.p.py = s.p.y;
    s.p.vy -= 30 * DT; s.p.y += s.p.vy * DT;
    updateEnemies(s); updateShots(s); updateItems(s);
    if (s.deadT <= 0) respawn(s);
    return;
  }
  updateMovers(s);
  updatePlayer(s, input, pressed);
  for (const m of s.mounts) {      // the toad goes where its rider goes; frightened off, it hops away and is gone
    if (m.state === 'ridden') { m.x = s.p.x; m.y = s.p.y; }
    else if (m.state === 'loose') { m.t += DT; m.x += m.dir * 5.5 * DT; if (m.t > 4) m.state = 'gone'; }
  }
  updateFollower(s);
  updateEnemies(s);
  updateShots(s);
  updateItems(s);
  updateBoss(s);
  updateBombs(s);
  touchEnemies(s, input);
  touchBoss(s, input);
  touchTotems(s);
  touchHazards(s);
  touchThings(s, pressed);
  if (s.mode !== 'play') return;

  const p = s.p;
  s.trail.push({ x: p.x, y: p.y, face: p.face, anim: p.anim, phase: p.runPhase, vine: p.vine, r: p.vineR, vx: p.vx, vy: p.vy });
  if (s.trail.length > 60) s.trail.shift();

  if (s.bonus && !s.bonus.clear) {
    const before = Math.ceil(s.bonus.timer);
    s.bonus.timer -= DT;
    if (Math.ceil(s.bonus.timer) < before && s.bonus.timer < 5.01 && s.bonus.timer > 0) emit(s, 'tick');
    if (s.bonus.timer <= 0) exitBonus(s, 'time');
  }
  // In a level that climbs, the bottom of the zone is a long way down: a fall well below the last safe footing counts.
  const fellFar = s.level.fallDepth && s.zone === 'main' && !p.ground && p.vine < 0 && !p.swim && p.y < p.safeY - s.level.fallDepth;
  if (s.mode === 'play' && (p.y < s.level.zones[s.zone].y0 || fellFar)) {
    if (s.bonus) exitBonus(s, 'fall'); else pitFall(s);
  }
}

// ------------------------------------------------------------------ vines
function updateVines(s) {
  for (const v of s.vines) {
    if (v.gone > 0) { v.gone -= DT; if (v.gone <= 0) { v.held = 0; v.theta = 0; v.omega = 0; } continue; }
    if (s.p.vine === v.id && s.mode === 'play') continue;   // driven by the player update
    // Idle: a slow sway so a hanging vine reads as alive and grabbable.
    v.omega = 0;
    v.theta = approach(v.theta, 0.1 * Math.sin(s.time * 1.3 + v.id * 2.1), 1.5 * DT);
    if (v.held > 0) v.held = Math.max(0, v.held - DT * 0.5);
  }
}

function updateOnVine(s, input, pressed) {
  const p = s.p, v = s.vines[p.vine], H = hero(s);
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const k = VINE_G / v.len;
  v.omega += (-k * Math.sin(v.theta) + dir * 2.6 * Math.cos(v.theta)) * DT;
  // Keep a held vine swinging at a useful size without asking for perfect pumping.
  const energy = 0.5 * v.omega * v.omega + k * (1 - Math.cos(v.theta));
  if (energy < k * (1 - Math.cos(1.12))) v.omega += (v.omega >= 0 ? 1 : -1) * 1.9 * DT;
  if (energy > k * (1 - Math.cos(1.32))) v.omega *= 0.97;
  v.theta += v.omega * DT;
  if (dir) p.face = dir;
  p.vineR = Math.max(2.5, Math.min(v.len, p.vineR + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 3.2 * DT));
  const hx = v.x + p.vineR * Math.sin(v.theta), hy = v.y - p.vineR * Math.cos(v.theta);
  p.px = p.x; p.py = p.y;
  p.x = hx; p.y = hy - H.h * 0.9;
  p.vx = 0; p.vy = 0; p.ground = false; p.anim = 'vine'; p.rolling = 0;

  let snapped = false;
  if (v.wither) { v.held += DT; if (v.held >= WITHER_TIME) snapped = true; }
  if (pressed.jump || snapped) {
    const vt = p.vineR * v.omega;
    p.vx = vt * Math.cos(v.theta) * (snapped ? 1 : 1.18) + (snapped ? 0 : dir * 2);      // a let-go throws you on, further than the swing alone would
    p.vy = vt * Math.sin(v.theta) + (snapped ? 0 : Math.sqrt(2 * H.gravity * 0.92));   // same lift for both heroes
    p.noCut = true; p.lastVine = p.vine; p.vineCd = 0.45; p.vine = -1; p.anim = 'jump';
    if (snapped) { v.gone = 3.5; emit(s, 'vineSnap', { x: p.x, y: p.y }); } else emit(s, 'jump', { vine: true });
  }
}

function tryGrabVine(s) {
  const p = s.p, H = hero(s);
  if (s.riding) return false;      // a toad cannot climb
  const cx = p.x, cy = p.y + H.h * 0.85;
  for (const v of s.vines) {
    if (v.gone > 0) continue;
    if (v.id === p.lastVine && p.vineCd > 0) continue;
    const sx = Math.sin(v.theta), sy = -Math.cos(v.theta);
    const along = (cx - v.x) * sx + (cy - v.y) * sy;
    if (along < 2 || along > v.len + 1.3) continue;      // a generous reach for the tip: a near miss still catches
    const perp = Math.abs((cx - v.x) * sy - (cy - v.y) * sx);
    if (perp > 0.65) continue;
    p.vine = v.id; p.vineR = Math.max(2.5, Math.min(v.len, along));
    v.omega = Math.max(-1.7, Math.min(1.7, p.vx / p.vineR));
    if (Math.abs(v.omega) < 0.5) v.omega = p.face * 0.5;
    p.rolling = 0; s.chain = 0;
    emit(s, 'vineGrab', { x: cx, y: cy });
    return true;
  }
  return false;
}

// ----------------------------------------------------------------- player
function updatePlayer(s, input, pressed) {
  const p = s.p, H = hero(s);
  p.invuln = Math.max(0, p.invuln - DT);
  p.swapCd = Math.max(0, p.swapCd - DT);
  p.vineCd = Math.max(0, p.vineCd - DT);
  p.rollCd = Math.max(0, p.rollCd - DT);
  p.dropT = Math.max(0, p.dropT - DT);
  p.landT = Math.max(0, p.landT - DT);
  p.jumpBuf = pressed.jump ? 0.12 : Math.max(0, p.jumpBuf - DT);
  p.cannonCd = Math.max(0, p.cannonCd - DT);
  // A dash is a dodge: for as long as it lasts, and a breath after, bodies and bolts pass through.
  p.ghost = p.rolling > 0 ? 0.14 : Math.max(0, (p.ghost || 0) - DT);

  if (pressed.swap && s.riding) { dismount(s, 0, false); p.vy = 11; p.ground = false; p.swapCd = 0.4; pressed.swap = false; }      // the swap button climbs down
  if (pressed.swap && s.partner && p.swapCd <= 0 && p.vine < 0) {
    s.lead = other(s.lead); p.swapCd = 0.5; p.rolling = 0; p.attackT = 0;
    emit(s, 'swap', { who: s.lead, x: p.x, y: p.y });
    return updatePlayer(s, input, {});   // carry on this tick as the new hero, with no fresh presses
  }

  if (p.cannon >= 0) return inCatapult(s, pressed);
  updateAttack(s, pressed);
  if (p.vine >= 0) return updateOnVine(s, input, pressed);

  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const wasGround = p.ground;
  { const pool = poolAt(s, p.x); if (pool && p.y + H.h * 0.55 < pool.y) return swim(s, input, pressed, dir, pool); }
  // Step or fall into a catapult's cup and it has you.
  for (let i = 0; i < (s.level.cannons || []).length; i++) {
    const c = s.level.cannons[i];
    if ((i === p.lastCannon && p.cannonCd > 0) || Math.abs(p.x - c.x) > 0.95 || p.y > c.y + 1.3 || p.y + H.h < c.y - 0.2) continue;
    if (s.held >= 0) breakItem(s, s.items[s.held]);
    Object.assign(p, { cannon: i, cannonT: 0, rolling: 0, attackT: 0, shot: 0, sliding: false, duck: false }); s.chain = 0;
    emit(s, 'cannonIn', { x: c.x, y: c.y, id: i });
    return inCatapult(s, {});
  }
  p.swim = false;

  // One button runs, rolls and lifts: hold it to run, tap it on the move to roll,
  // hold it beside a keg to lift the keg, and let go to throw.
  if (s.held >= 0) { if (!input.roll) throwItem(s, input); }
  else if (pressed.roll && p.ground && p.rolling <= 0) tryLift(s);
  let top = s.held >= 0 ? H.run * 0.85 : (input.autoRun ? !input.roll : input.roll) ? H.sprint : H.run;
  if (p.grad && dir) top *= 1 - Math.max(-0.5, Math.min(0.5, p.grad * dir)) * 0.5;      // quicker downhill, slower up
  p.duck = p.ground && !!input.down && p.rolling <= 0 && s.held < 0 && !pressed.roll;

  // Roll: a committed burst along the ground that can be jumped out of, even
  // after it has carried you off a ledge.
  if (pressed.roll && p.ground && p.rolling <= 0 && p.rollCd <= 0 && s.held < 0) {
    if (dir) p.face = dir;
    p.rolling = H.rollTime; p.rollCd = H.rollTime + 0.22; s.chain = 0;
    emit(s, 'roll', { x: p.x, y: p.y });
  }
  const wasSliding = p.sliding; p.sliding = false;
  if (p.shot > 0 && !p.ground) {
    p.shot -= DT;      // flung: the arc is the catapult's, not yours, until you land or catch something
  } else if (p.rolling > 0) {
    p.rolling -= DT;
    p.vx = p.face * H.rollSpeed;
    if (p.rolling <= 0) { p.rolling = 0; if (!canStand(s)) p.rolling = DT; }
  } else if (p.ground && input.down && s.held < 0 && (p.grad || (wasSliding && Math.abs(p.vx) > 3))) {
    // Hold down on a slope to sit back and slide. It gathers speed downhill, carries on along the flat
    // until it runs out, and bowls over anything a dash would.
    const down = p.grad ? -Math.sign(p.grad) : Math.sign(p.vx);
    if (!wasSliding) { s.chain = 0; emit(s, 'slide', { x: p.x, y: p.y }); }
    p.sliding = true; p.duck = false; p.face = down;
    p.vx = p.grad ? approach(p.vx, down * 15.5, 30 * DT) : approach(p.vx, 0, 8 * DT);
  } else if (p.ground && p.duck) {
    p.vx = approach(p.vx, 0, H.friction * 1.2 * DT); if (dir) p.face = dir;
  } else if (p.ground) {
    if (dir) {
      p.face = dir;
      // Above run speed (out of a roll): bleed it off slowly so momentum carries.
      if (Math.sign(p.vx) === dir && Math.abs(p.vx) > top) p.vx = approach(p.vx, dir * top, 14 * DT);
      else p.vx = approach(p.vx, dir * top, (Math.sign(p.vx) === -dir ? H.turn : H.accel) * DT);      // reversing is a skid: weight carries
    } else p.vx = approach(p.vx, 0, H.friction * DT);
  } else if (dir) {
    p.face = dir;
    if (!(Math.sign(p.vx) === dir && Math.abs(p.vx) > top)) p.vx = approach(p.vx, dir * top, H.airAccel * DT);
  } else p.vx = approach(p.vx, 0, H.airAccel * 0.3 * DT);

  // Jump (buffered, with coyote time; allowed any time during a roll).
  if (p.jumpBuf > 0) {
    if (input.down && p.ground && p.groundOneWay) { p.dropT = 0.25; p.jumpBuf = 0; p.ground = false; }
    else if (p.ground || p.coyote > 0 || p.rolling > 0) {
      p.vy = H.jumpV; p.ground = false; p.coyote = 0; p.jumpBuf = 0; p.noCut = false;
      if (p.rolling > 0 && !canStand(s)) { /* stay tucked under a low ceiling */ } else p.rolling = 0;
      emit(s, 'jump', { x: p.x, y: p.y });
    }
  }
  if (!input.jump && p.vy > H.jumpV * 0.45 && !p.noCut) p.vy = H.jumpV * 0.45;
  if (p.vy <= 0) p.noCut = false;

  // The shape of a jump: a held one hangs a moment at the top, and the way down is quicker than the way up.
  // The hang is earned by holding jump on the way up and then lasts through the top whether or not it is still
  // held, so how far a full jump carries does not depend on when the button is let go.
  const nearTop = Math.abs(p.vy) < H.hangV && !p.noCut && (p.hung || (input.jump && p.vy > 0));
  if (p.ground) p.hung = false; else if (nearTop) p.hung = true;
  const pull = nearTop ? H.hang : p.vy < 0 ? H.fall : 1;
  if (p.shot > 0) p.vy = Math.max(-22, p.vy - SHOT_G * DT);      // one arc for both heroes, so a chain of catapults can be built to it
  else p.vy = Math.max(-H.maxFall, p.vy - H.gravity * pull * DT);
  p.coyote = Math.max(0, p.coyote - DT);

  moveHero(s);

  if (wasGround && !p.ground && p.vy <= 0) p.coyote = 0.1;
  if (p.ground) p.shot = 0;
  if (!wasGround && p.ground) { s.chain = 0; if (p.landV < -9) { p.landT = 0.14; emit(s, 'land', { x: p.x, y: p.y, hard: p.landV < -17 }); } }
  if (!p.ground && p.vy < 6 && s.held < 0 && tryGrabVine(s)) return;

  // Mushroom caps throw you to a fixed height whoever you are.
  if (p.vy <= 0) {
    for (const b of s.level.bounces) {
      if (Math.abs(p.x - b.x) < 0.95 && p.y >= b.y + 0.15 && p.y <= b.y + 0.85) {
        p.y = b.y + 0.85; p.vy = Math.sqrt(2 * H.gravity * BOUNCE_HEIGHT); p.ground = false; p.noCut = true; p.rolling = 0;
        emit(s, 'bounce', { x: b.x, y: b.y }); break;
      }
    }
  }

  p.runPhase += Math.abs(p.vx) * DT;
  p.sprint = p.ground && Math.abs(p.vx) > H.run + 0.4;
  // Stand still and hold up or down for a moment to peek that way.
  p.lookT = p.ground && !dir && Math.abs(p.vx) < 0.3 && (input.up || input.down) ? p.lookT + DT : 0;
  p.look = input.up ? (p.lookT > 0.45 ? 1 : 0) : p.lookT > 1.1 ? -0.7 : 0;   // down is also duck, so it waits longer and peeks less
  if (p.ground && p.rolling <= 0 && Math.abs(p.vx) > 2) { p.stride += Math.abs(p.vx) * DT; if (p.stride > 1.75) { p.stride = 0; emit(s, 'step', { x: p.x, y: p.y, fast: p.sprint }); } }
  const skid = dir && Math.sign(p.vx) === -dir && Math.abs(p.vx) > 2.5;
  if (skid && p.ground && !p.skidding) emit(s, 'skid', { x: p.x, y: p.y });
  p.skidding = !!skid && p.ground;
  p.anim = p.attackT > 0 ? 'attack' : p.sliding ? 'slide' : p.rolling > 0 ? 'roll' : !p.ground ? (p.vy > 0 ? 'jump' : 'fall') : p.duck ? 'duck' : skid ? 'skid' : Math.abs(p.vx) > 0.6 ? 'run' : 'idle';
}

// Under water: a slow sink, a stroke upward on each press of jump, and a leap clear from the surface.
// Heavy or light, both heroes swim alike; the bed is soft and holds nobody.
function swim(s, input, pressed, dir, pool) {
  const p = s.p, H = hero(s);
  if (!p.swim) {
    p.swim = true; p.rolling = 0; p.attackT = 0; s.chain = 0; p.vy = Math.max(p.vy * 0.3, -5);
    if (s.held >= 0) breakItem(s, s.items[s.held]);
    emit(s, 'splash', { x: p.x, y: pool.y });
  }
  if (dir) p.face = dir;
  p.vx = approach(p.vx, dir * H.run * 0.72, 24 * DT);
  if (pressed.jump) {
    if (p.y + H.h > pool.y - 0.9) { p.vy = H.jumpV * 0.95; p.noCut = true; emit(s, 'jump', { x: p.x, y: p.y }); emit(s, 'splash', { x: p.x, y: pool.y, out: true }); }
    else { p.vy = 6.6; p.vx += p.face * 2.2; p.strokeT = 0.45; emit(s, 'stroke', { x: p.x, y: p.y + H.h * 0.6 }); }      // a stroke: up, and a push the way you face
  }
  p.strokeT = Math.max(0, (p.strokeT || 0) - DT);
  // Hold up to swim up, down to dive; let go and you sink only slowly. Jump is the quick stroke on top of that.
  const sink = input.up ? 3.6 : input.down ? -4.6 : -0.7;
  p.vy = p.vy > sink ? Math.max(sink, p.vy - 13 * DT) : Math.min(sink, p.vy + 22 * DT);
  p.duck = false; p.coyote = 0; p.jumpBuf = 0; p.sprint = false; p.look = 0; p.lookT = 0;
  moveHero(s);
  const bed = pool.y - (pool.depth || 4.6);
  if (p.y < bed) { p.y = bed; p.vy = Math.max(0, p.vy); }
  p.runPhase += (Math.abs(p.vx) + 1.5) * DT;
  p.anim = 'swim';
}

// Portals: the set piece (called cannons in the data, from their first form as catapults; Daniel asked for
// portals instead). Each carries whoever enters it along one fixed arc, usually into the next. `auto` ones
// send you on by themselves; the rest wait for jump, and send you anyway if you dither.
function inCatapult(s, pressed) {
  const p = s.p, c = s.level.cannons[p.cannon];
  p.px = p.x; p.py = p.y; p.x = c.x; p.y = c.y; p.vx = 0; p.vy = 0; p.ground = false; p.anim = 'cannon'; p.invuln = Math.max(p.invuln, 0.15);
  p.cannonT += DT;
  if (c.auto ? p.cannonT < 0.5 : !(pressed.jump && p.cannonT > 0.12) && p.cannonT < 3.5) return;
  const a = (c.ang * Math.PI) / 180;
  Object.assign(p, { vx: Math.cos(a) * c.power, vy: Math.sin(a) * c.power, shot: 4, noCut: true, lastCannon: p.cannon, cannonCd: 0.5, cannon: -1, face: Math.cos(a) >= 0 ? 1 : -1, anim: 'jump' });
  emit(s, 'cannonFire', { x: c.x, y: c.y, id: p.lastCannon, ang: a });
}

function canStand(s) {
  const p = s.p, H = hero(s), hw = H.w / 2;
  for (const r of solidsNear(s, p.x)) {
    if (r.oneWay) continue;
    if (overlaps(p.x - hw, p.x + hw, p.y + 0.05, p.y + H.h, r.x0, r.x1, r.y0, r.y1)) return false;
  }
  return true;
}

function* solidsNear(s, x) {
  for (const r of s.level.solids) if (r.x1 > x - 3 && r.x0 < x + 3) yield r;
  for (const m of s.movers) if (m.x1 > x - 3 && m.x0 < x + 3) yield m;
  for (const c of s.crumbs) if (c.state !== 'gone' && c.x1 > x - 3 && c.x0 < x + 3) yield c;
  for (let i = 0; i < s.level.brambles.length; i++) {
    const b = s.level.brambles[i];
    if (!s.broken[i] && b.x1 > x - 3 && b.x0 < x + 3) { b.bramble = i; yield b; }
  }
  if (s.boss && s.boss.alive) { const g = s.level.boss.gate; if (g.x1 > x - 3 && g.x0 < x + 3) yield g; }
}

// Brambles give to anything; a walled-up hollow (tough) only to a fire flask.
function breakBramble(s, i, how) {
  const b = s.level.brambles[i];
  if (s.broken[i]) return true;
  if (b.tough && how !== 'flask') { if (s.time - (b.thud || -9) > 0.5) { b.thud = s.time; emit(s, 'thud', { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }); } return false; }
  s.broken[i] = true;
  emit(s, 'brambleBreak', { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, tough: !!b.tough });
  return true;
}

function moveHero(s) {
  const p = s.p, H = hero(s), hw = H.w / 2;
  let h = boxH(s);
  const was = p.ground;
  p.px = p.x; p.py = p.y;

  // Wind carries anyone off the ground along with it.
  p.wind = 0;
  if (!was) for (const w of s.level.winds || []) if (p.x > w.x0 && p.x < w.x1 && p.y > w.y0 && p.y < w.y1) p.wind = w.ax;
  p.x += (p.vx + p.wind) * DT;
  for (const r of solidsNear(s, p.x)) {
    if (r.oneWay) continue;
    if (!overlaps(p.x - hw, p.x + hw, p.y + 0.02, p.y + h, r.x0, r.x1, r.y0, r.y1)) continue;
    if (r.bramble !== undefined && p.rolling > 0 && breakBramble(s, r.bramble)) continue;
    if (was && r.bramble === undefined && r.y1 > p.y && r.y1 - p.y <= 0.5) { p.y = r.y1; continue; }     // a lip no higher than a stair: step up
    if (p.vx > 0) p.x = r.x0 - hw; else if (p.vx < 0) p.x = r.x1 + hw;
    else p.x = p.x < (r.x0 + r.x1) / 2 ? r.x0 - hw : r.x1 + hw;
    p.vx = 0;
    if (p.rolling > 0 && canStand(s)) p.rolling = 0;
  }

  const wasY = p.y;
  p.y += p.vy * DT;
  p.landV = p.vy;
  p.ground = false; p.groundOneWay = false; p.plat = -1;
  h = boxH(s);
  for (const r of solidsNear(s, p.x)) {
    if (!overlaps(p.x - hw, p.x + hw, p.y, p.y + h, r.x0, r.x1, r.y0, r.y1)) continue;
    if (r.oneWay) {
      if (p.vy > 0 || p.dropT > 0 || wasY < r.y1 - 0.02) continue;
      p.y = r.y1; p.vy = 0; p.ground = true; p.groundOneWay = true; setSafe(p, r);
      if (r.mover !== undefined) p.plat = r.mover;
      if (r.crumb !== undefined && r.state === 'solid') { r.state = 'shaking'; r.t = 0; emit(s, 'crumbStart', { x: (r.x0 + r.x1) / 2, y: r.y1 }); }
    } else if (p.vy <= 0 && wasY >= r.y1 - 0.6) {
      p.y = r.y1; p.vy = 0; p.ground = true; p.groundOneWay = false; setSafe(p, r);
    } else if (p.vy > 0) { p.y = r.y0 - h; p.vy = 0; }
  }
  p.grad = 0;
  if (!p.ground) { const sl = onSlope(s, p, was); if (sl) { p.ground = true; p.groundOneWay = false; p.grad = sl.grad; p.safeX = p.x; p.safeY = p.y; } }
}

function setSafe(p, r) {
  if (r.bramble !== undefined || r.mover !== undefined || r.crumb !== undefined) return;
  if (p.x > r.x0 + 0.9 && p.x < r.x1 - 0.9) { p.safeX = p.x; p.safeY = r.y1; }
}

// The sword costs a use when a swing lands; the staff costs one per bolt.
function updateAttack(s, pressed) {
  const p = s.p;
  if (s.held >= 0) { if (pressed.attack) throwItem(s, s.prev); return; }
  if (p.attackT > 0) p.attackT = Math.max(0, p.attackT - DT);
  if (pressed.attack && p.attackT <= 0 && p.rolling <= 0) {
    if (s.weapon <= 0) emit(s, 'noWeapon');
    else if (s.lead === 'knight') { p.attackT = 0.3; p.slashHit = false; emit(s, 'swing', { x: p.x, y: p.y }); }
    else {
      p.attackT = 0.26;
      s.shots.push({ friendly: true, x: p.x + p.face * 0.7, y: p.y + 1.0, px: p.x, py: p.y + 1, vx: p.face * 17, life: 0.85 });
      s.weapon--; emit(s, 'cast', { x: p.x, y: p.y });
      if (s.weapon === 0) emit(s, 'weaponBreak', { who: 'mage', x: p.x, y: p.y });
    }
  }
  if (s.lead !== 'knight' || !slashActive(s)) return;
  const [x0, x1, y0, y1] = slashBox(s);
  let landed = false;
  for (const e of s.enemies) {
    if (!e.alive || !overlaps(x0, x1, y0, y1, e.x - e.w / 2, e.x + e.w / 2, e.y, e.y + e.h)) continue;
    if (!blocked(s, e, p.x)) killEnemy(s, e, 'sword');
    landed = true;
  }
  for (let i = 0; i < s.level.brambles.length; i++) {
    const b = s.level.brambles[i];
    if (!s.broken[i] && overlaps(x0, x1, y0, y1, b.x0, b.x1, b.y0, b.y1)) breakBramble(s, i);
  }
  if (bossHit(s, x0, x1, y0, y1, 'sword')) landed = true;
  for (const sh of s.shots) if (!sh.friendly && !sh.wave && sh.life > 0 && overlaps(x0, x1, y0, y1, sh.x - 0.3, sh.x + 0.3, sh.y - 0.3, sh.y + 0.3)) { sh.life = 0; emit(s, 'deflect', { x: sh.x, y: sh.y }); }
  if (landed && !p.slashHit) {
    p.slashHit = true; s.weapon--; s.hitstop = 5;
    if (s.weapon === 0) emit(s, 'weaponBreak', { who: 'knight', x: p.x, y: p.y });
  }
}

const slashActive = (s) => s.p.attackT > 0.08 && s.p.attackT < 0.25 && s.weapon + (s.p.slashHit ? 1 : 0) > 0;
function slashBox(s) {
  const p = s.p;
  return p.face > 0 ? [p.x - 0.1, p.x + 2.1, p.y - 0.1, p.y + 2.1] : [p.x - 2.1, p.x + 0.1, p.y - 0.1, p.y + 2.1];
}

// ---------------------------------------------------------------- partner
// The partner is a body of its own with its own hero's weight: it runs after
// the leader, jumps gaps and steps by itself, hangs on below on a vine, and
// when it is left stranded it comes sailing back. Enemies ignore it.
function moveBody(s, b, w, h, drop) {
  const hw = w / 2;
  let wall = false;
  const was = b.ground;
  b.px = b.x; b.py = b.y;
  b.x += b.vx * DT;
  for (const r of solidsNear(s, b.x)) {
    if (r.oneWay || !overlaps(b.x - hw, b.x + hw, b.y + 0.02, b.y + h, r.x0, r.x1, r.y0, r.y1)) continue;
    if (was && r.bramble === undefined && r.y1 > b.y && r.y1 - b.y <= 0.5) { b.y = r.y1; continue; }
    b.x = b.vx > 0 ? r.x0 - hw : b.vx < 0 ? r.x1 + hw : b.x < (r.x0 + r.x1) / 2 ? r.x0 - hw : r.x1 + hw; b.vx = 0; wall = true;
  }
  const wasY = b.y;
  b.y += b.vy * DT; b.ground = false; b.oneWay = false; b.plat = -1;
  for (const r of solidsNear(s, b.x)) {
    if (!overlaps(b.x - hw, b.x + hw, b.y, b.y + h, r.x0, r.x1, r.y0, r.y1)) continue;
    if (r.oneWay) { if (b.vy > 0 || drop || wasY < r.y1 - 0.02) continue; b.y = r.y1; b.vy = 0; b.ground = true; b.oneWay = true; if (r.mover !== undefined) b.plat = r.mover; }
    else if (b.vy <= 0 && wasY >= r.y1 - 0.6) { b.y = r.y1; b.vy = 0; b.ground = true; }
    else if (b.vy > 0) { b.y = r.y0 - h; b.vy = 0; }
  }
  if (!b.ground && onSlope(s, b, was)) b.ground = true;
  return wall;
}

function updateFollower(s) {
  if (!s.partner || s.mode !== 'play') return;
  const f = s.f, p = s.p, F = HEROES[other(s.lead)], zone = s.level.zones[s.zone];
  if (p.vine >= 0) {                       // hang on just below the leader
    const v = s.vines[p.vine], r = Math.min(v.len, p.vineR + 1.25);
    const tx = v.x + r * Math.sin(v.theta), ty = v.y - r * Math.cos(v.theta) - F.h * 0.9;
    f.px = f.x; f.py = f.y;
    if (f.mode !== 'cling') { f.x += (tx - f.x) * 0.22; f.y += (ty - f.y) * 0.22; if (Math.hypot(tx - f.x, ty - f.y) < 0.35) f.mode = 'cling'; }
    else { f.x = tx; f.y = ty; }
    Object.assign(f, { anim: f.mode === 'cling' ? 'vine' : 'jump', theta: v.theta, omega: v.omega, vx: 0, vy: 0, ground: false, face: p.face });
    return;
  }
  if (f.mode === 'cling') f.mode = 'fly';
  f.theta = 0; f.omega = 0;
  const far = Math.hypot(p.x - f.x, p.y - f.y);
  const wet = poolAt(s, f.x);
  if (f.mode === 'follow' && (far > 12 || f.y < zone.y0 + 0.5 || f.stuck > 1 || f.tries >= 3 || p.swim || (wet && f.y < wet.y - 1))) { f.mode = 'fly'; emit(s, 'partnerFly', { x: f.x, y: f.y }); }
  if (f.mode === 'fly') {
    const tx = p.x - p.face * 1.1, ty = p.y + (p.ground ? 0 : 0.4), dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy);
    const go = Math.min(d, Math.max(15, d * 4.5) * DT);
    f.px = f.x; f.py = f.y;
    if (d > 0.001) { f.x += (dx / d) * go; f.y += (dy / d) * go; }
    Object.assign(f, { vx: dx, vy: 3, face: d > 0.6 ? (dx >= 0 ? 1 : -1) : p.face, anim: p.swim ? 'swim' : 'jump', ground: false });      // beside a swimming leader it swims too
    if (d < 0.5 && p.ground) Object.assign(f, { mode: 'follow', y: p.y, vx: 0, vy: 0, ground: true, stuck: 0, tries: 0 });
    return;
  }
  const rec = s.trail[Math.max(0, s.trail.length - 20)] || p;
  const resting = p.ground && Math.abs(p.vx) < 0.5;
  const tx = resting ? p.x - p.face * 1.15 : rec.x, ty = resting ? p.y : rec.y, gap = tx - f.x;
  const dir = Math.abs(gap) > 0.3 ? Math.sign(gap) : 0;
  const top = Math.max(F.run, Math.min(F.sprint + 2.5, Math.abs(p.vx) + (Math.abs(gap) > 2 ? 2.5 : 0)));
  if (dir) { f.face = dir; f.vx = approach(f.vx, dir * top, (f.ground ? F.accel : F.airAccel) * DT); }
  else { f.vx = approach(f.vx, 0, F.friction * DT); if (resting) f.face = p.face; }
  let drop = false;
  if (f.ground) {
    const ahead = f.x + dir * 0.75;
    const floor = !!slopeAt(s, ahead) || s.movers.some((r) => ahead > r.x0 && ahead < r.x1 && Math.abs(r.y1 - f.y) < 2.2) || s.crumbs.some((r) => r.state !== 'gone' && ahead > r.x0 && ahead < r.x1 && Math.abs(r.y1 - f.y) < 2.2) || s.level.solids.some((r) => ahead > r.x0 && ahead < r.x1 && r.y1 <= f.y + 0.1 && r.y1 >= f.y - 2.2);
    const wall = s.level.solids.some((r) => !r.oneWay && ahead > r.x0 && ahead < r.x1 && f.y + 0.4 > r.y0 && f.y + 0.4 < r.y1);
    const above = ty > f.y + 0.8 && Math.abs(gap) < 3.5;
    if (above) f.tries++; else if (Math.abs(ty - f.y) < 0.8) f.tries = 0;
    if ((dir && (!floor || wall)) || above) { f.vy = F.jumpV; f.ground = false; }
    else if (f.oneWay && p.ground && p.y < f.y - 1.2) drop = true;
  }
  f.dropT = drop ? 0.25 : Math.max(0, f.dropT - DT);
  f.vy = Math.max(-F.maxFall, f.vy - F.gravity * DT);
  const hit = moveBody(s, f, F.w, F.h, f.dropT > 0);
  f.stuck = dir && f.ground && (hit || Math.abs(f.vx) < 0.6) ? f.stuck + DT : Math.max(0, f.stuck - DT * 2);
  f.phase += Math.abs(f.vx) * DT;
  f.anim = !f.ground ? (f.vy > 0 ? 'jump' : 'fall') : Math.abs(f.vx) > 0.6 ? 'run' : 'idle';
}

// ------------------------------------------------------------------- kegs
function tryLift(s) {
  const p = s.p;
  if (s.riding) return false;
  for (const it of s.items) {
    if (it.state !== 'rest' || Math.abs(it.x - p.x) > 1.25 || Math.abs(it.y - p.y) > 0.9) continue;
    it.state = 'held'; s.held = it.id; p.rollCd = 0.2;
    emit(s, 'lift', { x: it.x, y: it.y });
    return true;
  }
  return false;
}

// Straight ahead by default; up lobs it high, down sets it at your feet.
function throwItem(s, input) {
  const p = s.p, it = s.items[s.held];
  s.held = -1; p.rollCd = 0.25;
  it.state = 'thrown'; it.rolling = false; it.hits = 0; it.life = 6;
  it.x = p.x + p.face * 0.3; it.y = p.y + hero(s).h * 0.75; it.px = it.x; it.py = it.y;
  if (input.down) { it.vx = p.face * 1.5; it.vy = 1; it.x = p.x + p.face * 0.9; it.y = p.y + 0.3; }
  else if (input.up) { it.vx = p.face * 3.5 + p.vx * 0.5; it.vy = 16; }
  else { it.vx = p.face * 13 + p.vx * 0.4; it.vy = 4.5; }
  emit(s, 'throw', { x: it.x, y: it.y, soft: !!input.down });
}

function breakItem(s, it) {
  if (s.held === it.id) s.held = -1;
  it.state = 'gone'; it.back = 5;
  emit(s, 'itemBreak', { kind: it.type, x: it.x, y: it.y + 0.4 });
  if (it.type !== 'flask') return;
  // A fire flask bursts: everything close by is caught in it.
  const R = 2.4, cx = it.x, cy = it.y + 0.4;
  for (const e of s.enemies) if (e.alive && Math.hypot(e.x - cx, e.y + e.h / 2 - cy) < R + e.w / 2) { chainUp(s); killEnemy(s, e, 'flask'); }
  for (let i = 0; i < s.level.brambles.length; i++) { const b = s.level.brambles[i]; if (!s.broken[i] && cx > b.x0 - R && cx < b.x1 + R && cy > b.y0 - R && cy < b.y1 + R) breakBramble(s, i, 'flask'); }
  bossHit(s, cx - R, cx + R, cy - R, cy + R, 'flask');
  for (const sh of s.shots) if (!sh.friendly && sh.life > 0 && Math.hypot(sh.x - cx, sh.y - cy) < R) sh.life = 0;
}

function updateItems(s) {
  if (s.zone !== 'main') return;
  const p = s.p;
  for (const it of s.items) {
    it.px = it.x; it.py = it.y;
    if (it.state === 'held') { it.x = p.x; it.y = p.y + boxH(s) + 0.05; it.px = p.px; it.py = p.py + boxH(s) + 0.05; continue; }
    if (it.state === 'gone') { if ((it.back -= DT) <= 0 && Math.abs(it.ox - p.x) > 3) Object.assign(it, { state: 'rest', x: it.ox, y: it.oy, px: it.ox, py: it.oy, vx: 0, vy: 0, rolling: false }); continue; }
    if (it.state !== 'thrown') continue;
    it.life -= DT;
    it.x += it.vx * DT;
    let broke = false;
    for (const r of solidsNear(s, it.x)) {
      if (r.oneWay || !overlaps(it.x - 0.4, it.x + 0.4, it.y + 0.05, it.y + 0.8, r.x0, r.x1, r.y0, r.y1)) continue;
      if (r.bramble !== undefined) breakBramble(s, r.bramble);
      broke = true;
    }
    const wasY = it.y;
    it.vy = Math.max(-26, it.vy - 34 * DT); it.y += it.vy * DT;
    let landed = false;
    for (const r of solidsNear(s, it.x)) {
      if (!overlaps(it.x - 0.4, it.x + 0.4, it.y, it.y + 0.8, r.x0, r.x1, r.y0, r.y1)) continue;
      if (it.vy <= 0 && wasY >= r.y1 - 0.5 && (!r.oneWay || wasY >= r.y1 - 0.02)) { it.y = r.y1; landed = true; }
    }
    { const sl = onSlope(s, it, it.rolling); if (sl) { landed = true; if (it.rolling) it.vx -= 18 * sl.grad * DT; } }
    if (landed) {
      const hard = it.vy < -8 || Math.abs(it.vx) >= 3;
      if (it.vy < -8 && !it.rolling) emit(s, 'itemLand', { x: it.x, y: it.y });
      it.vy = 0;
      if (it.type === 'flask' && hard) { breakItem(s, it); continue; }
      if (Math.abs(it.vx) < 3) { it.state = 'rest'; it.vx = 0; it.rolling = false; continue; }   // set down gently: it stays put
      if (!it.rolling) it.vx = Math.sign(it.vx) * Math.max(9, Math.abs(it.vx) * 0.85);
      it.rolling = true; it.vx = Math.sign(it.vx) * Math.max(7, Math.min(17, Math.abs(it.vx)));
    }
    it.spin -= it.vx * DT * 2.4;
    for (const e of s.enemies) {
      if (!e.alive || !overlaps(it.x - 0.45, it.x + 0.45, it.y, it.y + 0.85, e.x - e.w / 2, e.x + e.w / 2, e.y, e.y + e.h)) continue;
      if (it.type !== 'flask' && blocked(s, e, it.px)) { broke = true; continue; }
      chainUp(s); killEnemy(s, e, it.type); s.hitstop = 3;
      if (it.type === 'flask') broke = true;
      if (!it.rolling || ++it.hits >= 5 || ENEMIES[e.type].spiked) broke = true;   // a rolling keg bowls through the small fry
    }
    if (!broke && bossHit(s, it.x - 0.45, it.x + 0.45, it.y, it.y + 0.85, it.type)) broke = true;
    if (broke || it.life <= 0) breakItem(s, it);
    else if (it.y < s.level.zones.main.y0) { it.state = 'gone'; it.back = 4; }
  }
}

// ---------------------------------------------------------------- enemies
function updateEnemies(s) {
  const p = s.p;
  for (const e of s.enemies) {
    if (!e.alive) continue;
    e.px = e.x; e.py = e.y; e.t += DT;
    if (e.type === 'footpad' || e.type === 'bruiser' || e.type === 'rogue' || e.type === 'gknight') {
      // On their own stretch of ground they notice you, turn, and come on faster.
      const seen = s.mode === 'play' && Math.abs(p.x - e.x) < 5.5 && Math.abs(p.y - e.y) < 1.6 && p.x > e.x0 - 1.5 && p.x < e.x1 + 1.5;
      if (seen && !e.alert) emit(s, 'alert', { id: e.id, x: e.x, y: e.y + e.h });
      e.alert = seen;
      const want = p.x < e.x ? -1 : 1;
      if (seen && Math.abs(p.x - e.x) > 0.3 && !(e.lt > 0.4)) {
        if (e.type === 'gknight' && want !== e.dir) { e.bt = (e.bt || 0) + DT; if (e.bt > 0.8) { e.dir = want; e.bt = 0; } }     // slow to turn: get behind him
        else e.dir = want;
      }
      let mul = seen ? 1.35 : 1;
      if (e.type === 'rogue') {          // crouch 0.4, spring 0.6, catch breath 0.9
        e.lt = seen || e.lt > 0 ? (e.lt || 0) + DT : 0;
        if (e.lt > 1.9) e.lt = 0;
        if (e.lt > 0.4 && e.lt - DT <= 0.4) emit(s, 'lunge', { id: e.id, x: e.x, y: e.y });
        mul = !e.lt ? 1 : e.lt < 0.4 ? 0 : e.lt < 1.0 ? 3.6 : 0;
      }
      e.x += e.dir * ENEMIES[e.type].speed * mul * DT;
      if (e.x < e.x0) { e.x = e.x0; e.dir = 1; } else if (e.x > e.x1) { e.x = e.x1; e.dir = -1; }
      e.face = e.dir;
      if (e.hill) { const sl = slopeAt(s, e.x); if (sl) e.y = surf(sl, e.x); }
    } else if (e.type === 'spider') {
      e.y = e.baseY - (e.drop || 3.4) * (0.5 - 0.5 * Math.cos(e.t * 1.5));
    } else if (e.type === 'frog') {
      e.ht = (e.ht ?? -(e.id % 3) * 0.35) + DT;
      if (e.ht >= 1.1) {
        if (!e.hop) {
          e.hop = true; e.hx = e.x;
          if (s.mode === 'play' && Math.abs(p.x - e.x) < 7 && Math.abs(p.y - e.y) < 3) e.dir = p.x < e.x ? -1 : 1;
          if (e.x + e.dir * 2.8 < e.x0 || e.x + e.dir * 2.8 > e.x1) e.dir = -e.dir;
          emit(s, 'hop', { id: e.id, x: e.x, y: e.y });
        }
        const k = (e.ht - 1.1) / 0.7;
        if (k >= 1) { e.x = e.hx + e.dir * 2.8; e.y = e.baseY; e.ht = 0; e.hop = false; }
        else { e.x = e.hx + e.dir * 2.8 * k; e.y = e.baseY + 8 * k * (1 - k); }
      }
      e.face = e.dir;
    } else if (e.type === 'glider') {
      e.y = e.baseY + 0.35 * Math.sin(e.t * 2.1);
      e.x = e.baseX + (e.ax || 0) * Math.sin(e.t * 0.9);
    } else if (e.type === 'archer') {
      e.face = p.x < e.x ? -1 : 1;
      e.cool -= DT;
      const dx = Math.abs(p.x - e.x);
      // Only shoots at what is on screen with him, and never the instant you arrive.
      const inRange = dx < 11.5 && dx > 1.5 && Math.abs(p.y - e.y) < 5 && s.mode === 'play';
      if (!inRange) e.cool = Math.max(e.cool, 0.9);
      else if (!e.alert) emit(s, 'alert', { id: e.id, x: e.x, y: e.y + e.h });
      e.alert = inRange;
      if (e.cool <= 0 && inRange) {
        e.cool = 2.5;
        s.shots.push({ friendly: false, x: e.x + e.face * 0.6, y: e.y + 0.85, px: e.x, py: e.y + 0.85, vx: e.face * 6.5, life: 3.2 });
        emit(s, 'spit', { x: e.x, y: e.y, id: e.id });
      }
    }
  }
}

function updateShots(s) {
  for (const sh of s.shots) {
    if (sh.life <= 0) continue;
    sh.px = sh.x; sh.py = sh.y;
    sh.x += sh.vx * DT; sh.life -= DT;
    if (sh.wob) { sh.t += DT; sh.y = sh.y0 + Math.sin(sh.t * 2.4 + sh.ph) * sh.wob; }
    { const sl = slopeAt(s, sh.x); if (sl && sh.y < surf(sl, sh.x) + 0.1) { sh.life = 0; emit(s, 'shotHit', { x: sh.x, y: sh.y, friendly: sh.friendly }); continue; } }
    for (const r of solidsNear(s, sh.x)) {
      if (r.oneWay || !overlaps(sh.x - 0.2, sh.x + 0.2, sh.y - 0.2, sh.y + 0.2, r.x0, r.x1, r.y0, r.y1)) continue;
      if (r.bramble !== undefined && sh.friendly) breakBramble(s, r.bramble);
      sh.life = 0; emit(s, 'shotHit', { x: sh.x, y: sh.y, friendly: sh.friendly });
    }
    if (sh.life <= 0) continue;
    if (sh.friendly) {
      for (const e of s.enemies) {
        if (!e.alive || !overlaps(sh.x - 0.35, sh.x + 0.35, sh.y - 0.35, sh.y + 0.35, e.x - e.w / 2, e.x + e.w / 2, e.y, e.y + e.h)) continue;
        if (!blocked(s, e, sh.px)) killEnemy(s, e, 'bolt');
        sh.life = 0; emit(s, 'shotHit', { x: sh.x, y: sh.y, friendly: true }); break;
      }
      if (sh.life > 0 && bossHit(s, sh.x - 0.35, sh.x + 0.35, sh.y - 0.35, sh.y + 0.35, 'bolt')) { sh.life = 0; emit(s, 'shotHit', { x: sh.x, y: sh.y, friendly: true }); }
    } else if (s.mode === 'play') {
      const p = s.p, hw = hero(s).w / 2;
      if (!(p.ghost > 0 && !sh.wave) && overlaps(sh.x - 0.25, sh.x + 0.25, sh.y - 0.25, sh.y + 0.25, p.x - hw, p.x + hw, p.y, p.y + boxH(s))) { sh.life = 0; hurt(s, Math.sign(sh.vx)); }
    }
  }
  if (s.shots.length > 24) s.shots = s.shots.filter((sh) => sh.life > 0);
}

// A run of kills without touching the ground. Eight in a row earns a life.
function chainUp(s) { if (++s.chain === 8) { s.lives++; emit(s, 'life', { x: s.p.x, y: s.p.y + 1, chain: true }); } }

// A goblin knight's shield turns aside anything that comes at his front.
function blocked(s, e, fromX) {
  if (e.type !== 'gknight' || Math.sign(fromX - e.x) !== e.face) return false;
  if (s.time - (e.blockT || -9) > 0.25) { e.blockT = s.time; emit(s, 'block', { id: e.id, x: e.x + e.face * 0.6, y: e.y + 0.9 }); }
  return true;
}

function killEnemy(s, e, how) {
  e.alive = false;
  emit(s, 'kill', { how, enemy: e.type, id: e.id, x: e.x, y: e.y + e.h / 2, chain: s.chain });
}

function touchEnemies(s, input) {
  const p = s.p, H = hero(s), hw = H.w / 2;
  for (const e of s.enemies) {
    if (!e.alive || s.mode !== 'play') continue;
    if (!overlaps(p.x - hw, p.x + hw, p.y, p.y + boxH(s), e.x - e.w / 2, e.x + e.w / 2, e.y, e.y + e.h)) continue;
    const spiked = ENEMIES[e.type].spiked;
    const fromAbove = p.vine < 0 && !p.ground && p.vy < 0 && p.py >= e.py + e.h * 0.45;
    if (fromAbove && (!spiked || s.riding)) {      // the toad's weight flattens spikes and all
      chainUp(s);
      killEnemy(s, e, 'stomp');
      p.vy = input.jump ? 17 : 12; p.noCut = true; p.rolling = 0; p.y = Math.max(p.y, e.y + e.h * 0.5); s.hitstop = s.lead === 'knight' ? 4 : 3;      // the heavier hero lands the heavier blow
    } else if ((p.rolling > 0 || p.shot > 0 || (p.sliding && Math.abs(p.vx) > 4)) && !spiked && !blocked(s, e, p.px)) {
      chainUp(s);
      killEnemy(s, e, 'roll');
      if (p.rolling > 0) { p.rolling = Math.max(p.rolling, 0.22); p.rollCd = Math.max(p.rollCd, 0.3); } s.hitstop = s.lead === 'knight' ? 3 : 2;   // a kill keeps the roll going
    } else if (p.ghost > 0 && !fromAbove) {
      /* dashing: spikes and shields are slipped past, not struck */
    } else {
      if (fromAbove) { p.vy = 10; p.noCut = true; }
      hurt(s, p.x < e.x ? -1 : 1);
    }
  }
}

// ------------------------------------------------------------- mini-boss
// The Toll-Keeper: stalks, then either slams his hammer (jump the shockwaves;
// while the hammer is stuck his head is open to a stomp) or charges the length
// of the clearing (get out of the way; he stuns himself on the far end).
// Blades, bolts, runestones and flasks hurt him at any time he is not reeling.
const bossBox = (b) => [b.x - BOSS.w / 2, b.x + BOSS.w / 2, b.y, b.y + BOSS.h];
const bossOpen = (b) => b.state === 'slam' || b.state === 'dazed' || b.state === 'quake';
const bossSet = (b, state) => { b.state = state; b.t = 0; };

function bossHit(s, x0, x1, y0, y1, how) {
  const b = s.boss;
  if (!b || !b.alive || !b.active || b.hurtT > 0 || b.state === 'dying' || b.state === 'roar') return false;
  const [bx0, bx1, by0, by1] = bossBox(b);
  if (!overlaps(x0, x1, y0, y1, bx0, bx1, by0, by1)) return false;
  const L = s.level.boss, turned = (why) => { if (s.time - (b.blockT || -9) > 0.4) { b.blockT = s.time; emit(s, 'block', { x: b.x, y: b.y + 1.6, why }); } return false; };
  if (L.style === 'perch' && how === 'stomp') return turned('helm');                    // a pot for a helm: nothing lands from above. Throw something
  if (L.style === 'ward' && s.totems.some((t) => t.lit)) return turned('ward');          // his ward holds while a witch-lamp burns
  b.hp -= how === 'flask' ? 2 : 1; b.hurtT = 1.0; s.hitstop = 6;
  if (L.style === 'phases' && !b.rage && b.hp <= b.max / 2 && b.hp > 0) { b.rage = true; emit(s, 'bossRage', { x: b.x, y: b.y }); }
  emit(s, 'bossHit', { how, hp: Math.max(0, b.hp), x: b.x, y: b.y + 1.2 });
  b.y = L.perch ? L.perch.y : L.y;
  if (b.hp <= 0) { bossSet(b, 'dying'); s.bombs = []; for (const e of s.enemies) if (e.reserve && e.alive) killEnemy(s, e, 'flask'); s.shots = s.shots.filter((sh) => !sh.wave); emit(s, 'bossFall', { x: b.x, y: b.y }); }
  else bossSet(b, 'reel');
  return true;
}

function updateBoss(s) {
  const b = s.boss;
  if (!b || !b.alive || s.zone !== 'main') return;
  const p = s.p, L = s.level.boss;
  b.px = b.x; b.t += DT; b.hurtT = Math.max(0, b.hurtT - DT);
  if (!b.active) { if (p.x > L.x0 + 0.6 && s.mode === 'play') { b.active = true; bossSet(b, 'roar'); emit(s, 'bossStart', { x: b.x, y: b.y }); } return; }
  const haste = 1 + (b.max - b.hp) * 0.13 + (b.rage ? 0.4 : 0), lo = L.x0 + 1, hi = L.x1 - 1;
  // Witch-lamps (the hexer's fight): each relights in time; with all three dark his ward fails and he drops, open.
  if (s.totems.length) {
    const out = s.totems.every((t) => !t.lit);
    for (const t of s.totems) if (!t.lit && !out && (t.t += DT) > 10) { t.lit = true; emit(s, 'totem', { x: t.x, y: t.y, lit: true }); }
    if (out && !b.down && b.state !== 'dying') { b.down = true; bossSet(b, 'dazed'); b.t = -2.2; b.y = L.y; s.shots = s.shots.filter((sh) => !sh.orb); emit(s, 'wardDown', { x: b.x, y: b.y }); }
    if (b.down && b.state !== 'dazed' && b.state !== 'reel') { b.down = false; for (const t of s.totems) { t.lit = true; t.t = 0; } emit(s, 'wardUp', { x: b.x, y: b.y }); }
  }
  switch (b.state) {
    case 'roar': b.face = p.x < b.x ? -1 : 1; if (b.t > 1.3) bossSet(b, 'stalk'); break;
    case 'stalk': {
      // Between attacks each chief keeps to his own ground: one walks you down, one never leaves his perch,
      // one hangs overhead out of reach, one floats behind his ward.
      b.face = p.x < b.x ? -1 : 1;
      const list = (b.rage && L.attacks2) || L.attacks || ['windup', 'lobUp', 'chargeUp'], next = () => bossSet(b, list[b.cycle++ % list.length]);
      if (L.style === 'perch') { b.x = L.perch.x; b.y = L.perch.y; b.face = -1; if (b.t > 1.2 / haste) next(); }
      else if (L.style === 'hang') {
        b.y = approach(b.y, L.y + 6.6, 9 * DT); b.x = Math.max(lo, Math.min(hi, approach(b.x, p.x, 3.2 * DT)));
        if (b.t > 1.7 / haste && b.y > L.y + 6.4) next();
      } else if (L.style === 'ward') {
        b.y = L.y + 1.3 + Math.sin(s.time * 2) * 0.3; b.x = Math.max(lo, Math.min(hi, b.x + b.face * 1.5 * DT));
        if (b.t > 1.9 / haste) next();
      } else {
        b.x = Math.max(lo, Math.min(hi, b.x + b.face * 2.4 * haste * DT));
        if (b.t > 1.5 / haste || Math.abs(p.x - b.x) < 2.3) next();
      }
      break;
    }
    case 'windup':
      if (b.t > 0.7) {
        bossSet(b, 'slam');
        const wx = b.x + b.face * 1.7;
        for (const d of [-1, 1]) s.shots.push({ friendly: false, wave: true, x: wx + d * 0.4, y: b.y + 0.3, px: wx, py: b.y + 0.3, vx: d * 9.5, life: 1.5 });
        emit(s, 'bossSlam', { x: wx, y: b.y });
      }
      break;
    case 'slam': if (b.t > 1.8) bossSet(b, 'stalk'); break;
    case 'chargeUp': b.face = p.x < b.x ? -1 : 1; if (b.t > 0.75) { bossSet(b, 'charge'); emit(s, 'bossCharge', { x: b.x, y: b.y }); } break;
    case 'charge':
      b.x += b.face * 11.5 * DT;
      if (b.x <= lo || b.x >= hi) { b.x = Math.max(lo, Math.min(hi, b.x)); bossSet(b, 'dazed'); emit(s, 'bossCrash', { x: b.x + b.face * 0.9, y: b.y }); }
      break;
    case 'dazed': if (b.t > 1.7) bossSet(b, 'stalk'); break;
    case 'lobUp':                       // holds a fire-pot high, then lobs one at every branch and one at you
      b.face = p.x < b.x ? -1 : 1;
      if (b.t > 0.8) {
        bossSet(b, 'lob');
        const spots = [...(L.pads || []), { x: Math.max(lo, Math.min(hi, p.x)), y: p.ground ? p.y : p.safeY }];
        spots.forEach((q, i) => {
          const T = 1.25 + i * 0.22, x0 = b.x + b.face * 0.6, y0 = b.y + 2.6;
          s.bombs.push({ x0, y0, x: x0, y: y0, tx: q.x, ty: q.y, vx: (q.x - x0) / T, vy: (q.y - y0) / T + 13 * T, t: -i * 0.16, T });
        });
        emit(s, 'bossLob', { x: b.x, y: b.y + 2.4 });
      }
      break;
    case 'lob': if (b.t > 1.5) bossSet(b, 'stalk'); break;
    case 'leapUp':                      // crouches, then jumps to where you stand
      b.face = p.x < b.x ? -1 : 1;
      if (b.t > 0.55) { bossSet(b, 'leap'); b.lx = b.x; b.ly = b.y - L.y; b.tx = Math.max(lo, Math.min(hi, p.x)); emit(s, 'bossCharge', { x: b.x, y: b.y }); }
      break;
    case 'leap': {
      const k = Math.min(1, b.t / 0.85);
      b.x = b.lx + (b.tx - b.lx) * k; b.y = L.y + (b.ly || 0) * (1 - k) + (b.ly > 1 ? 4 : 22) * k * (1 - k);      // from the ground it is a leap; from overhead, a drop
      if (k >= 1) {
        b.y = L.y; bossSet(b, 'slam');
        for (const d of [-1, 1]) s.shots.push({ friendly: false, wave: true, x: b.x + d * 1.2, y: b.y + 0.3, px: b.x, py: b.y + 0.3, vx: d * 9.5, life: 1.5 });
        emit(s, 'bossSlam', { x: b.x, y: b.y });
      }
      break;
    }
    case 'summon':                      // whistles up two of the gang
      if (b.t > 0.6 && !b.did) {
        b.did = true; let n = 0;
        for (const e of s.enemies) if (e.reserve && !e.alive && n < 2) { n++; Object.assign(e, { alive: true, x: e.baseX, px: e.baseX, y: e.baseY, py: e.baseY, lt: 0 }); emit(s, 'summon', { id: e.id, x: e.x, y: e.y }); }
      }
      if (b.t > 1.3) { b.did = false; bossSet(b, 'stalk'); }
      break;
    // Signature attacks, one per chief.
    case 'volleyUp':                    // Skrag: three cleavers along the ground and at head height. Jump, duck, jump; then he is winded
      b.face = p.x < b.x ? -1 : 1;
      if (b.t > 0.7) { bossSet(b, 'volley'); b.n = 0; }
      break;
    case 'volley':
      if (b.n < 3 && b.t > b.n * 0.5) {
        const y = (L.style === 'perch' ? L.y : b.y) + (b.n % 2 ? 1.25 : 0.45);      // from his perch they still skim the floor
        s.shots.push({ friendly: false, blade: true, x: b.x + b.face * 1.2, y, px: b.x + b.face * 1.2, py: y, vx: b.face * 8.5, life: 3 });
        b.n++; emit(s, 'bossLob', { x: b.x, y: b.y + 1.4 });
      }
      if (b.t > 2.3) bossSet(b, 'dazed');
      break;
    case 'rainUp':                      // Grubnash: shakes thorn-pods out of the dark above. They fall the length of the floor; the ledges are clear
      if (b.t > 0.8) {
        bossSet(b, 'rain');
        const n = 7, shift = (b.cycle % 2) * 1.4;
        for (let i = 0; i < n; i++) { const tx = lo + 0.8 + shift + i * ((hi - lo - 3) / (n - 1)), T = 1.15 + (i % 3) * 0.16; s.bombs.push({ x0: tx, y0: L.y + 13, x: tx, y: L.y + 13, tx, ty: L.y, vx: 0, vy: -13 / T + 13 * T, t: -i * 0.08, T }); }
        emit(s, 'bossLob', { x: b.x, y: b.y + 2.4 });
      }
      break;
    case 'rain': if (b.t > 2.1) bossSet(b, 'stalk'); break;
    case 'hexUp':                       // Mirefang: two slow witch-lights that weave as they come. Read the gap and go through it
      b.face = p.x < b.x ? -1 : 1;
      if (b.t > 0.8) {
        bossSet(b, 'hex');
        for (const d of [0, 1]) { const y = b.y + 1.3 + d * 1.7; s.shots.push({ friendly: false, orb: true, x: b.x + b.face, y, px: b.x + b.face, py: y, y0: y, ph: d * Math.PI, wob: 1.05, t: 0, vx: b.face * 3.6, life: 5.5 }); }
        emit(s, 'bossLob', { x: b.x, y: b.y + 2.2 });
      }
      break;
    case 'hex': if (b.t > 1.5) bossSet(b, 'stalk'); break;
    case 'quakeUp':                     // the Bandit King: two hammer-blows, two sets of shockwaves. His hammer is stuck after the second
      if (b.t > 0.9) { bossSet(b, 'quake'); b.n = 0; for (const d of [-1, 1]) s.shots.push({ friendly: false, wave: true, x: b.x + d * 1.2, y: b.y + 0.3, px: b.x, py: b.y + 0.3, vx: d * 9.5, life: 1.5 }); emit(s, 'bossSlam', { x: b.x, y: b.y }); }
      break;
    case 'quake':
      if (!b.n && b.t > 0.6) { b.n = 1; for (const d of [-1, 1]) s.shots.push({ friendly: false, wave: true, x: b.x + d * 1.2, y: b.y + 0.3, px: b.x, py: b.y + 0.3, vx: d * 7, life: 2 }); emit(s, 'bossSlam', { x: b.x, y: b.y }); }
      if (b.t > 2.2) bossSet(b, 'stalk');
      break;
    case 'reel': b.x = Math.max(lo, Math.min(hi, b.x - b.face * 2.5 * DT * Math.max(0, 1 - b.t * 2))); if (b.t > 0.75) bossSet(b, 'stalk'); break;
    case 'dying': if (b.t > 1.5) { b.alive = false; emit(s, 'bossDown', { x: b.x, y: b.y }); } break;
  }
}

// Fire-pots fly a fixed arc to where they were aimed and burst there.
function updateBombs(s) {
  if (!s.bombs.length) return;
  const p = s.p;
  for (const q of s.bombs) {
    q.t += DT;
    if (q.t < 0) continue;
    q.x = q.x0 + q.vx * q.t; q.y = q.y0 + q.vy * q.t - 13 * q.t * q.t;
    if (q.t < q.T) continue;
    q.done = true;
    emit(s, 'bombBurst', { x: q.tx, y: q.ty + 0.3 });
    if (s.mode === 'play' && Math.hypot(p.x - q.tx, p.y + 0.7 - (q.ty + 0.5)) < 1.75) hurt(s, p.x < q.tx ? -1 : 1);
  }
  s.bombs = s.bombs.filter((q) => !q.done);
}

// Lifts and hoists move on a set path and carry whoever stands on them; old bark
// and lily pads give way a moment after they are stepped on, and grow back.
function updateMovers(s) {
  const p = s.p, f = s.f;
  for (const m of s.movers) {
    const d = m.def, k = Math.sin((s.time / d.period + (d.phase || 0)) * Math.PI * 2);
    const nx = d.x + (d.ax || 0) * k, ny = d.y + (d.ay || 0) * k, dx = nx - (m.x0 + d.w / 2);
    m.x0 += dx; m.x1 += dx; m.y1 = ny; m.y0 = ny - 0.4;
    if (s.mode === 'play' && p.ground && p.plat === m.mover && p.vine < 0) { p.x += dx; p.y = ny; }
    if (s.partner && f.mode === 'follow' && f.ground && f.plat === m.mover) { f.x += dx; f.y = ny; }
  }
  for (const c of s.crumbs) {
    if (c.state === 'shaking') { if ((c.t += DT) > 0.55) { c.state = 'gone'; c.t = 0; emit(s, 'crumble', { x: (c.x0 + c.x1) / 2, y: c.y1 }); } }
    else if (c.state === 'gone' && (c.t += DT) > 3.5) { c.state = 'solid'; c.t = 0; }
  }
}

// Spikes always bite; fire jets only while they are lit.
const jetOn = (s, h) => ((s.time / h.period + (h.phase || 0)) % 1) < (h.duty || 0.45);
function touchHazards(s) {
  if (s.mode !== 'play' || s.zone !== 'main') return;
  const p = s.p, hw = hero(s).w / 2;
  for (const h of s.level.hazards || []) {
    if (h.kind === 'jet' && !jetOn(s, h)) continue;
    if (!overlaps(p.x - hw, p.x + hw, p.y, p.y + boxH(s), h.x0, h.x1, h.y0, h.y1)) continue;
    const had = p.invuln > 0;
    hurt(s, p.vx >= 0 ? -1 : 1);
    if (!had && h.kind === 'spikes' && s.mode === 'play') p.vy = Math.max(p.vy, 11);
  }
}

// A witch-lamp goes out to a stomp, a dash, a blade or being flung through it.
function touchTotems(s) {
  if (!s.totems.length || s.mode !== 'play' || !s.boss || !s.boss.active) return;
  const p = s.p, hw = hero(s).w / 2;
  for (const t of s.totems) {
    if (!t.lit) continue;
    const slash = s.lead === 'knight' && slashActive(s) && (() => { const [x0, x1, y0, y1] = slashBox(s); return overlaps(x0, x1, y0, y1, t.x - 0.5, t.x + 0.5, t.y, t.y + 1.7); })();
    const body = overlaps(p.x - hw, p.x + hw, p.y, p.y + boxH(s), t.x - 0.5, t.x + 0.5, t.y, t.y + 1.7);
    const stomp = body && !p.ground && p.vy < 0;
    if (!(slash || stomp || (body && (p.rolling > 0 || p.shot > 0)))) continue;
    t.lit = false; t.t = 0;
    if (stomp) { p.vy = 12; p.noCut = true; }
    emit(s, 'totem', { x: t.x, y: t.y, lit: false });
  }
}

function touchBoss(s, input) {
  const b = s.boss, p = s.p;
  if (!b || !b.alive || !b.active || s.mode !== 'play' || b.state === 'dying') return;
  const hw = hero(s).w / 2, [bx0, bx1, by0, by1] = bossBox(b);
  if (!overlaps(p.x - hw, p.x + hw, p.y, p.y + boxH(s), bx0, bx1, by0, by1)) return;
  const fromAbove = p.vine < 0 && !p.ground && p.vy < 0 && p.py >= by1 - 0.7;
  if (fromAbove) {
    p.vy = input.jump ? 17 : 13; p.noCut = true; p.rolling = 0; p.y = Math.max(p.y, by1 - 0.2);
    if (bossOpen(b)) bossHit(s, bx0, bx1, by0, by1, 'stomp');
    else if (b.state !== 'reel') hurt(s, p.x < b.x ? -1 : 1);      // antlers up: no landing there
  } else if (p.ghost > 0) { /* dashed through him */
  } else if (b.state === 'stalk' || b.state === 'charge' || b.state === 'windup' || b.state === 'chargeUp' || b.state === 'lobUp' || b.state === 'leapUp' || b.state === 'leap' || b.state === 'summon' || b.state === 'volleyUp' || b.state === 'volley' || b.state === 'rainUp' || b.state === 'hexUp' || b.state === 'hex' || b.state === 'quakeUp') hurt(s, p.x < b.x ? -1 : 1);
}

// ---------------------------------------------------- damage, loss, death
// Climb down (calmly: it waits where you leave it) or be thrown (it bolts, and can be caught again for a few moments).
function dismount(s, dir, scared) {
  const m = s.mounts[s.mount]; if (!m) return;
  s.riding = false; s.mount = -1; m.t = 0; m.x = s.p.x; m.y = s.p.y;
  m.state = scared ? 'loose' : 'wait'; m.dir = -dir || -s.p.face;
  emit(s, scared ? 'mountLost' : 'dismount', { x: m.x, y: m.y });
}

function hurt(s, pushDir) {
  const p = s.p;
  if (p.invuln > 0 || s.mode !== 'play') return;
  if (s.draught > 0) {      // the ember draught: the blow lands and does nothing
    s.draught--; p.invuln = 1.0; s.hitstop = 3; p.rolling = 0;
    emit(s, 'draught', { x: p.x, y: p.y, left: s.draught });
    return;
  }
  if (s.riding) {      // the toad takes the fright instead of you
    dismount(s, pushDir, true);
    p.rolling = 0; p.attackT = 0; p.invuln = 1.3; p.vx = pushDir * 5; p.vy = 9; p.ground = false; s.hitstop = 5;
    return;
  }
  if (p.vine >= 0) { p.lastVine = p.vine; p.vineCd = 0.6; p.vine = -1; }
  if (s.held >= 0) breakItem(s, s.items[s.held]);
  p.rolling = 0; p.attackT = 0;
  if (s.shield > 0) {
    s.shield--; p.invuln = 1.0; p.vx = pushDir * 5; p.vy = Math.max(p.vy, 7); p.ground = false; s.hitstop = 4;
    emit(s, s.shield ? 'shieldHit' : 'shieldBreak', { x: p.x, y: p.y, who: s.lead });
  } else if (s.partner) {
    loseLead(s); p.vx = pushDir * 5; p.vy = Math.max(p.vy, 8); p.ground = false; s.hitstop = 6;
  } else die(s);
}

function loseLead(s) {
  const p = s.p;
  emit(s, 'heroLost', { who: s.lead, x: p.x, y: p.y });
  s.partner = false; s.lead = other(s.lead); p.invuln = 1.7; s.trail.length = 0;
  if (s.whistle) {      // one blast and the other is back at your shoulder
    s.whistle = false; s.partner = true;
    Object.assign(s.f, { x: p.x - p.face, y: p.y + 4, px: p.x - p.face, py: p.y + 4, vx: 0, vy: 0, mode: 'fly', ground: false, stuck: 0, tries: 0 });
    emit(s, 'whistle', { who: other(s.lead), x: p.x, y: p.y });
  }
}

function pitFall(s) {
  const p = s.p;
  if (s.feather) {      // the feather charm: lifted out and set down where you last stood, nothing lost
    s.feather = false;
    if (s.riding) { s.mounts[s.mount].state = 'wait'; s.mounts[s.mount].x = p.safeX; s.mounts[s.mount].y = p.safeY; s.riding = false; s.mount = -1; }
    Object.assign(p, { x: p.safeX, y: p.safeY, px: p.safeX, py: p.safeY, vx: 0, vy: 0, ground: true, vine: -1, rolling: 0, shot: 0, invuln: 1.5 });
    emit(s, 'feather', { x: p.x, y: p.y }); emit(s, 'rescue', { x: p.x, y: p.y });
    return;
  }
  if (s.riding) { s.mounts[s.mount].state = 'gone'; s.riding = false; s.mount = -1; }
  if (!s.partner) return die(s);
  loseLead(s);
  p.x = p.safeX; p.y = p.safeY; p.px = p.x; p.py = p.y; p.vx = 0; p.vy = 0; p.ground = true; p.vine = -1; p.rolling = 0;
  emit(s, 'rescue', { x: p.x, y: p.y });
}

function die(s) {
  s.mode = 'dead'; s.deadT = 1.5; s.deaths++; s.p.vy = 13; s.p.vx = 0; s.p.vine = -1; s.p.anim = 'hurt';
  emit(s, 'death', { x: s.p.x, y: s.p.y, who: s.lead });
}

function respawn(s) {
  if (s.lives <= 0) { s.mode = 'gameover'; emit(s, 'gameover'); return; }
  s.lives--;
  s.mode = 'play'; s.lead = 'knight'; s.partner = true; s.weapon = 0; s.shield = 0; s.chain = 0;
  resetActors(s);
  placeHero(s, s.checkpoint.x, s.checkpoint.y);
  s.p.invuln = 1.5;
  emit(s, 'respawn', { x: s.p.x, y: s.p.y });
}

// ------------------------------------------------- pickups, doors, places
function touchThings(s, pressed) {
  if (s.mode !== 'play') return;
  const p = s.p, L = s.level, H = hero(s), hw = H.w / 2, h = boxH(s);
  const near = (x, y, rx, ry) => Math.abs(p.x - x) < rx + hw && p.y < y + ry && p.y + h > y - ry;

  // Land on the toad's back and it is yours to ride.
  if (!s.riding && s.zone === 'main') for (const m of s.mounts) {
    if ((m.state !== 'wait' && m.state !== 'loose') || p.ground || p.vy >= 0 || p.vine >= 0 || p.swim || Math.abs(p.x - m.x) > 0.95 || p.y < m.y + 0.25 || p.y > m.y + 1.6) continue;
    if (s.held >= 0) breakItem(s, s.items[s.held]);
    s.riding = true; s.mount = m.id; m.state = 'ridden'; p.y = m.y; p.vy = 0; p.rolling = 0; p.noCut = false;
    emit(s, 'mount', { x: m.x, y: m.y }); break;
  }
  for (let i = 0; i < L.pickups.length; i++) {
    const k = L.pickups[i];
    if (s.taken[i] || (k.zone ?? 'main') !== s.zone) continue;
    if (k.hidden && !(s.bonus && s.bonus.clear)) continue;
    const far = k.type === 'mote' ? 0.45 + s.reach : 0.45;
    if (!near(k.x, k.y, far, far)) continue;
    if (k.type === 'weapon') { if (s.weapon >= s.uses) continue; s.weapon = s.uses; }
    else if (k.type === 'shield') { if (s.shield >= s.soak) continue; s.shield = s.soak; }
    else if (k.type === 'mote') {
      if (s.bonus) s.bonus.got++; else if (++s.motes % 100 === 0) { s.lives++; emit(s, 'life', { x: k.x, y: k.y }); }
    } else if (k.type === 'moonstone') s.stones[k.id] = true;
    else if (k.type === 'coin') s.coins++;
    else if (k.type === 'letter') { s.letters[k.id] = true; if (s.letters.every(Boolean)) { s.lives++; emit(s, 'life', { x: k.x, y: k.y, letters: true }); } }
    else if (k.type === 'life') { s.lives++; emit(s, 'life', { x: k.x, y: k.y }); }
    s.taken[i] = true;
    emit(s, 'pickup', { kind: k.type, x: k.x, y: k.y, who: s.lead, index: i });
  }

  if (s.bonus && !s.bonus.clear && s.bonus.got >= s.bonus.total) {
    s.bonus.clear = true; s.bonusDone[s.zone] = true;
    emit(s, 'bonusClear', { zone: s.zone });
  }

  L.checkpoints.forEach((c, i) => {
    if (!s.lit[i] && near(c.x, c.y + 1, 0.8, 1.5)) { s.lit[i] = true; s.checkpoint = { x: c.x, y: c.y }; emit(s, 'checkpoint', { x: c.x, y: c.y, index: i }); }
  });
  L.shrines.forEach((c, i) => {
    if (!s.partner && !s.shrineUsed[i] && near(c.x, c.y + 1, 1.0, 1.5)) {
      s.partner = true; s.shrineUsed[i] = true; s.trail.length = 0;
      Object.assign(s.f, { x: c.x, y: c.y, px: c.x, py: c.y, vx: 0, vy: 0, mode: 'follow', ground: true, stuck: 0, tries: 0 });
      emit(s, 'freed', { who: other(s.lead), x: c.x, y: c.y, index: i });
    }
  });

  if (pressed.up && (p.ground || p.swim)) {      // a door on the bed of a pool opens to a swimmer
    for (const d of L.doors) {
      if ((d.exit ? d.zone : 'main') !== s.zone || !near(d.x, d.y + 1, 0.7, 1.2)) continue;
      if (d.exit) exitBonus(s, 'door'); else if (!s.bonusDone[d.zone]) enterBonus(s, d); else emit(s, 'doorShut', { x: d.x, y: d.y });
      return;
    }
  }
  if (s.zone === 'main' && !(s.boss && s.boss.alive) && near(L.goal.x, L.goal.y + 1.5, 0.8, 2)) { s.mode = 'complete'; emit(s, 'complete'); }
}

function enterBonus(s, door) {
  const z = s.level.zones[door.zone];
  let total = 0;
  s.level.pickups.forEach((k, i) => { if (k.zone === door.zone && k.type === 'mote') { s.taken[i] = false; total++; } });
  s.bonus = { timer: z.timer, total, got: 0, clear: false, back: { x: door.x, y: door.y } };
  s.zone = door.zone;
  warp(s, z.entry.x, z.entry.y);
  emit(s, 'enterBonus', { zone: door.zone });
}

function exitBonus(s, why) {
  const b = s.bonus;
  s.bonus = null; s.zone = 'main';
  warp(s, b.back.x, b.back.y);
  emit(s, 'exitBonus', { why, clear: b.clear });
}

function warp(s, x, y) {
  const p = s.p;
  if (s.held >= 0) { const it = s.items[s.held]; s.held = -1; Object.assign(it, { state: 'rest', x: it.ox, y: it.oy, px: it.ox, py: it.oy, vx: 0, vy: 0 }); }
  p.x = x; p.y = y; p.px = x; p.py = y; p.vx = 0; p.vy = 0; p.ground = true; p.vine = -1; p.rolling = 0; p.safeX = x; p.safeY = y;
  s.trail.length = 0; s.shots.length = 0;
  Object.assign(s.f, { x: x - 1, y, px: x - 1, py: y, vx: 0, vy: 0, mode: 'follow', ground: true, stuck: 0, tries: 0 });
}

// Read-only helpers for drawing and tests.
export const view = { jetOn, slashActive, slashBox, boxH, WITHER_TIME, WEAPON_USES, SHIELD_HITS };
