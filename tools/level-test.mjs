// A bot crosses each of levels two to five as each hero, to prove every gap,
// step, hoist and vine can be made. It ignores damage: this checks the ground, not the fights.
// Run: node tools/level-test.mjs [id]
import { createSim, step } from '../src/sim.js';
import { buildCamp, buildOak, buildReach, buildKeep } from '../src/levels.js';

const LEVELS = { camp: buildCamp, oak: buildOak, reach: buildReach, keep: buildKeep };
let failed = 0;

function bot() {
  let held = false;
  return (s) => {
    const p = s.p, L = s.level, inp = { right: true };
    const tops = [...L.solids, ...s.movers, ...s.crumbs.filter((c) => c.state !== 'gone')];
    const onSlope = (x) => L.slopes.some((q) => x >= q.x0 && x <= q.x1);
    const groundAt = (x, drop = 1.6) => onSlope(x) || tops.some((r) => x > r.x0 && x < r.x1 && r.y1 <= p.y + 0.1 && r.y1 >= p.y - drop);
    const wallH = (x) => { let h = 0; for (const r of L.solids) if (!r.oneWay && x > r.x0 && x < r.x1 && p.y + 0.4 > r.y0 && p.y + 0.4 < r.y1) h = Math.max(h, r.y1 - p.y); return h; };
    let jump = false;
    if (p.cannon >= 0 || p.shot > 0) { inp.jump = p.cannon >= 0 && s.tick % 6 < 3; held = inp.jump; return inp; }      // in a catapult or flung from one: nothing to steer
    if (p.swim) { inp.jump = s.tick % 10 < 5; held = inp.jump; return inp; }      // in the water: stroke up and keep heading right
    if (p.vine >= 0) { const v = s.vines[p.vine]; inp.down = true; jump = v.theta > 0.5 && v.omega > 0.4; }
    else if (p.ground) {
      const wh = wallH(p.x + 0.75), noFloor = !groundAt(p.x + 0.7);
      const reach = tops.some((r) => r.x1 > p.x + 0.9 && r.x0 < p.x + 4.4 && r.y1 <= p.y + (r.mover !== undefined ? 0.8 : 2.4) && r.y1 >= p.y - 3.5 && !(r.x0 <= p.x && r.x1 >= p.x)) || onSlope(p.x + 3);
      const vineNear = s.vines.some((v) => v.gone <= 0 && v.x > p.x && v.x < p.x + 6.5);
      const moverNear = s.movers.some((m, i) => i !== p.plat && m.def.x + Math.abs(m.def.ax || 0) + m.def.w / 2 > p.x && m.def.x - Math.abs(m.def.ax || 0) - m.def.w / 2 < p.x + 6);
      if (wh > 2.5) { if (p.plat >= 0 || moverNear) inp.right = false; else jump = true; }
      else if (wh > 0.5) jump = true;
      else if (noFloor) { if (reach || vineNear) jump = true; else if (moverNear || p.plat >= 0) inp.right = false; else jump = true; }
    } else {
      inp.jump = p.vy > 0 && held;
      if (p.vy < 0 && groundAt(p.x, 9) && !groundAt(p.x + (p.vx + p.wind) * 0.45, 9)) { inp.right = false; inp.left = p.vx + p.wind > 1; }
    }
    if (p.ground || p.vine >= 0) inp.jump = jump && !held;
    held = !!inp.jump;
    return inp;
  };
}

for (const id of process.argv[2] ? [process.argv[2]] : Object.keys(LEVELS)) {
  for (const who of ['knight', 'mage']) {
    let wins = 0, best = 0, where = '';
    const tries = 8, goalX = LEVELS[id]().boss.x0 - 1.5;
    for (let t = 0; t < tries; t++) {
      const s = createSim(LEVELS[id](), { lives: 0 });
      s.lead = who; s.enemies.forEach((e) => (e.alive = false));
      for (let i = 0; i < t * 11; i++) step(s, {});
      const b = bot();
      let stuck = 0, lastX = 0;
      for (let i = 0; i < 60 * 240 && s.mode === 'play' && s.p.x < goalX; i++) {
        s.p.invuln = 5; s.partner = false;
        step(s, b(s)); s.events.length = 0;
        if (Math.abs(s.p.x - lastX) < 0.01) { if (++stuck > 60 * 25) break; } else { stuck = 0; lastX = s.p.x; }
      }
      if (s.p.x >= goalX) wins++;
      else if (s.p.x > best || !where) { where = `${s.mode === 'play' ? 'stuck' : 'fell'} at x=${s.p.x.toFixed(1)} y=${s.p.y.toFixed(1)}`; }
      best = Math.max(best, s.p.x);
    }
    const ok = wins >= 3;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} as ${who}: ${wins}/${tries} crossings${wins < tries ? `, furthest x=${best.toFixed(1)} (${where})` : ''}`);
  }
}
console.log(failed ? `\n${failed} failed` : '\nall levels can be crossed');


// Every mini-boss: he must wake, bar the lantern, and fall to the blows that are meant to fell him and to no
// others. The Toll-Keeper, Grubnash and the King: stomps while open. Skrag: thrown runestones, never stomps.
// Mirefang: nothing at all until every witch-lamp is out.
{
  const { buildForest } = await import('../src/level.js');
  for (const [id, build] of Object.entries({ forest: buildForest, ...LEVELS })) {
    const s = createSim(build(), { lives: 0 }), B = s.level.boss, hp0 = s.boss.hp, seen = new Set();
    const put = (x, y, o = {}) => Object.assign(s.p, { x, y, px: x, py: y, vx: 0, vy: 0, ground: false, invuln: 5, rolling: 0, ...o });
    const stomp = () => { const b = s.boss, hp = b.hp; put(b.x, b.y + 3.2, { vy: -6, invuln: 0, py: b.y + 3.4 }); for (let k = 0; k < 12; k++) step(s, {}); return s.boss.hp < hp; };
    const lob = () => { const b = s.boss, hp = b.hp, it = s.items.find((q) => q.type === 'rune'); Object.assign(it, { state: 'thrown', x: b.x, y: b.y + 0.6, px: b.x - 0.5, py: b.y + 0.6, vx: 4, vy: 0, life: 2, rolling: false, hits: 0 }); for (let k = 0; k < 6; k++) step(s, {}); return s.boss.hp < hp; };
    put(B.x0 + 1.5, B.y, { ground: true }); for (let i = 0; i < 20; i++) step(s, {});
    let blows = 0, ticks = 0, summoned = 0, wrong = 0, tried = false;
    for (; ticks < 60 * 300 && s.boss.alive && s.mode === 'play'; ticks++) {
      const b = s.boss; seen.add(b.state);
      for (const e of s.enemies) if (e.reserve && e.alive) { summoned++; e.alive = false; }
      const ready = b.hurtT <= 0 && b.state !== 'roar' && b.state !== 'dying' && b.active;
      if (B.style === 'perch') {
        if (ready && !tried && b.state === 'dazed') { tried = true; if (stomp()) wrong++; }             // a stomp must do nothing
        else if (ready && ticks % 90 === 0 && lob()) blows++;
      } else if (B.style === 'ward') {
        if (ready && !tried && s.totems.every((t) => t.lit) && b.state === 'stalk') { tried = true; if (lob()) wrong++; }      // nor anything, while warded
        else if (ready && ticks % 200 === 0) s.totems.forEach((t) => { t.lit = false; });
        if (b.state === 'dazed' && b.hurtT <= 0 && b.t > -2 && stomp()) blows++;
      } else if ((b.state === 'slam' || b.state === 'dazed' || b.state === 'quake') && b.hurtT <= 0 && b.t > 0.1 && stomp()) blows++;
      put(B.x0 + 1.5, B.y + 9); s.partner = true;
      step(s, {}); s.events.length = 0;
    }
    const fell = !s.boss.alive;
    put(B.gate.x0 - 1.5, B.perch ? B.perch.y : B.y, { ground: true, invuln: 0 }); for (let i = 0; i < 160 && s.mode === 'play'; i++) step(s, { right: true });
    const ok = fell && blows === hp0 && wrong === 0 && s.mode === 'complete';
    if (!ok) { failed++; process.exitCode = 1; }
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${B.name} (${B.style || 'brawler'}): fell=${fell} in ${(ticks / 60).toFixed(0)}s, blows ${blows}/${hp0}, wrong blows that landed ${wrong}, summoned ${summoned}, level ${s.mode}; states seen: ${[...seen].join(' ')}`);
  }
}
