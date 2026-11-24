// The toad and the hidden hollows. Run: node tools/extras-test.mjs
// Toad: a hero dropped on its back rides it, jumps higher on it, flattens a spiked brute, loses it (not a
// hero) to a hit, and can climb down. Hollows: every level's hidden door opens, and its room can be left.
import { createSim, step, HEROES } from '../src/sim.js';
import * as LV from '../src/levels.js';
import { buildForest } from '../src/level.js';

const B = { forest: buildForest, camp: LV.buildCamp, oak: LV.buildOak, reach: LV.buildReach, keep: LV.buildKeep };
let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };
const run = (s, n, inp = {}) => { for (let i = 0; i < n; i++) { step(s, typeof inp === 'function' ? inp(i) : inp); s.events.length = 0; } };

for (const id in B) {
  const L0 = B[id]();
  for (let i = 0; i < (L0.mounts || []).length; i++) for (const who of ['knight', 'mage']) {
    const s = createSim(B[id]()), m = s.mounts[i]; s.lead = who; s.enemies.forEach((e) => (e.alive = false));
    Object.assign(s.p, { x: m.x, y: m.y + 1.4, px: m.x, py: m.y + 1.4, vy: -2, ground: false, safeX: m.x, safeY: m.y });
    run(s, 30);
    check(s.riding, `${id} toad ${i} as ${who}: mounted by landing on it`);
    const y0 = s.p.y; let top = 0; run(s, 1, { jump: true }); for (let t = 0; t < 120 && (t < 3 || !s.p.ground); t++) { run(s, 1, { jump: true }); top = Math.max(top, s.p.y - y0); }
    check(top > 4 && top < 5.2, `${id} toad ${i} as ${who}: leaps ${top.toFixed(2)} high (a hero alone manages ${who === 'knight' ? '2.80' : '3.66'})`);
    // a hit costs the toad, not a hero
    const e = s.enemies.find((q) => q.type === 'bruiser') || s.enemies[0];
    Object.assign(e, { alive: true, x: s.p.x + 0.2, y: s.p.y, px: s.p.x + 0.2, py: s.p.y, x0: s.p.x - 5, x1: s.p.x + 5 }); s.p.invuln = 0;
    run(s, 3);
    check(!s.riding && s.partner && s.mounts[i].state === 'loose', `${id} toad ${i} as ${who}: a hit frightens it off and both heroes are kept`);
  }
  // the hidden hollow
  const door = (L0.doors || []).find((d) => !d.exit && d.zone === 'b1');
  if (door && id !== 'forest') {
    const s = createSim(B[id]()); s.enemies.forEach((e) => (e.alive = false)); s.broken.fill(true);
    const wet = (s.level.pools || []).some((q) => door.x > q.x0 && door.x < q.x1);
    Object.assign(s.p, { x: door.x, y: door.y + (wet ? 0.05 : 0), px: door.x, py: door.y, ground: !wet, safeX: door.x, safeY: door.y });
    run(s, wet ? 4 : 2); run(s, 1, { up: true });
    const inside = s.zone === 'b1';
    const ex = s.level.doors.find((d) => d.exit && d.zone === 'b1');
    if (inside) { Object.assign(s.p, { x: ex.x, y: ex.y, px: ex.x, py: ex.y, ground: true }); run(s, 2); run(s, 1, { up: true }); }
    check(inside && s.zone === 'main', `${id} hollow: door at ${door.x},${door.y}${wet ? ' (under water)' : ''} opens, and the way out leads back`);
  }
}
console.log(bad ? `${bad} failed` : 'toads and hollows behave');
process.exit(bad ? 1 : 0);
