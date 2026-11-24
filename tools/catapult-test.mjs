// Every catapult in every level: drop each hero into the cup and report where the chain sets them down
// and which letters it carries them through. Run: node tools/catapult-test.mjs
import { createSim, step } from '../src/sim.js';
import * as LV from '../src/levels.js';
import { buildForest } from '../src/level.js';
const B = { forest: buildForest, camp: LV.buildCamp, oak: LV.buildOak, reach: LV.buildReach, keep: LV.buildKeep };
let bad = 0;
for (const id in B) {
  const n = B[id]().cannons.length;
  for (let i = 0; i < n; i++) for (const who of ['knight', 'mage']) {
    const s = createSim(B[id]()), c = s.level.cannons[i]; s.lead = who; s.enemies.forEach((e) => (e.alive = false));
    Object.assign(s.p, { x: c.x, y: c.y, px: c.x, py: c.y, ground: false, safeX: c.x, safeY: c.y - 2.4 });
    let t = 0, cups = 0;
    for (; t < 900; t++) { step(s, {}); for (const e of s.events) if (e.type === 'cannonFire') cups++; s.events.length = 0; if (s.p.cannon < 0 && t > 5 && (s.p.ground || s.p.swim || s.mode !== 'play')) break; }
    const ok = s.mode === 'play' && s.p.ground && s.partner;
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${id} catapult ${i} as ${who}: ${cups} thrown, set down at ${s.p.x.toFixed(1)},${s.p.y.toFixed(1)}, letters ${s.letters.map((v, j) => (v ? 'MOSS'[j] : '.')).join('')}`);
  }
  console.log(`     ${id} letters: ${B[id]().pickups.filter((k) => k.type === 'letter').map((k) => `${'MOSS'[k.id]}@${k.x},${k.y}`).join('  ')}`);
}
console.log(bad ? `${bad} failed` : 'all catapults set their rider down safely');
process.exit(bad ? 1 : 0);
