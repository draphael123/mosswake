// Screens, the frame loop, and the glue between rules, drawing, sound and menus.
import { createSim, step, DT } from './sim.js';
import { buildForest } from './level.js';
import { createView } from './render.js';
import { createInput, ACTIONS, ACTION_LABELS, DEFAULT_KEYS, DEFAULT_PAD, keyName, padName } from './input.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';

const STORE = 'mosswake.settings.v1';
const NAMES = { knight: 'Sir Corwin', mage: 'Tansy' };
const clone = (o) => JSON.parse(JSON.stringify(o));

const defaults = () => ({
  master: 10, music: 7, sfx: 8, quality: 'high', glow: true, shake: true, zoom: 'normal',
  hints: true, timer: false, lives: 3, rumble: true, keys: clone(DEFAULT_KEYS), pad: { ...DEFAULT_PAD },
});
function loadSettings() {
  const d = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(STORE) || '{}');
    for (const k in d) if (k !== 'keys' && k !== 'pad' && typeof s[k] === typeof d[k]) d[k] = s[k];
    for (const a of ACTIONS) { if (Array.isArray(s.keys?.[a])) d.keys[a] = s.keys[a]; if (typeof s.pad?.[a] === 'number') d.pad[a] = s.pad[a]; }
  } catch { /* storage blocked or corrupt: defaults */ }
  return d;
}
const settings = loadSettings();
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* ignore */ } };

const level = buildForest();
const view = createView(document.getElementById('view'));
const input = createInput(settings);
const audio = createAudio(settings);
const ui = createUI(document.getElementById('ui'), (n) => audio.sfx(n));
view.setLevel(level);
const applyDisplay = () => view.setOptions({ quality: settings.quality, glow: settings.glow, shake: settings.shake, zoom: settings.zoom });
applyDisplay();
const newSim = () => createSim(level, { lives: settings.lives || Infinity });

let sim = newSim();
let state = 'title';            // title | intro | play | paused | results
let time = 0, acc = 0, introT = 0, introI = 0, resultsT = -1, moteStreak = 0, moteAt = 0;
const blocked = new Set();
const debug = { freeze: false };

// ------------------------------------------------------------------ menus
const bar = (n) => `◂ ${'●'.repeat(n)}${'○'.repeat(10 - n)} ▸`;
const footNav = () => `${input.device === 'gamepad' ? 'D-pad' : '↑ ↓'} choose · ${input.name('jump')} select · ${input.name('roll')} back`;

function titleMenu() {
  state = 'title'; ui.showHud(false); ui.hint(''); ui.card(''); ui.skip('');
  audio.music('title');
  ui.menu({ big: true, clear: true, title: 'Mosswake', sub: 'A tale of two lantern-lighters', foot: footNav(), items: [
    { label: 'Begin', act: startIntro },
    { label: 'Settings', act: () => settingsMenu(titleMenu) },
  ] });
}

// A setting that steps through a fixed list of values.
function option(label, key, values, names, after) {
  const move = (d) => () => { const i = Math.max(0, values.indexOf(settings[key])); settings[key] = values[(i + d + values.length) % values.length]; save(); after?.(); };
  return { label, value: () => `◂ ${names[Math.max(0, values.indexOf(settings[key]))]} ▸`, act: move(1), right: move(1), left: move(-1) };
}
const toggle = (label, key, after) => option(label, key, [true, false], ['On', 'Off'], after);
const volume = (label, key) => {
  const set = (v) => () => { settings[key] = Math.max(0, Math.min(10, v())); audio.applyVolumes(); save(); };
  return { label, value: () => bar(settings[key]), left: set(() => settings[key] - 1), right: set(() => settings[key] + 1), act: set(() => (settings[key] + 1) % 11) };
};

function settingsMenu(back, start = 0) {
  const here = (i) => () => settingsMenu(back, i);
  ui.menu({ title: 'Settings', back, start, foot: footNav(), items: [
    { label: 'Sound', act: () => ui.menu({ title: 'Sound', back: here(0), foot: footNav(), items: [volume('Master volume', 'master'), volume('Music', 'music'), volume('Sound effects', 'sfx'), { label: 'Back', act: here(0) }] }) },
    { label: 'Display', act: () => ui.menu({ title: 'Display', back: here(1), foot: footNav(), items: [
      { label: 'Fullscreen', value: () => (document.fullscreenElement ? 'On' : 'Off'), act: () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => {}); setTimeout(() => ui.refresh(), 300); } },
      option('Graphics quality', 'quality', ['low', 'medium', 'high'], ['Low', 'Medium', 'High'], applyDisplay),
      toggle('Glow', 'glow', applyDisplay),
      option('Camera distance', 'zoom', ['close', 'normal', 'far'], ['Close', 'Normal', 'Far'], applyDisplay),
      toggle('Screen shake', 'shake', applyDisplay),
      { label: 'Back', act: here(1) }] }) },
    { label: 'Gameplay', act: () => ui.menu({ title: 'Gameplay', back: here(2), foot: 'Lives apply from the next run', items: [
      option('Lives', 'lives', [3, 5, 0], ['3', '5', 'Unlimited']),
      toggle('Hints', 'hints'),
      toggle('Run timer', 'timer'),
      toggle('Controller rumble', 'rumble'),
      { label: 'Back', act: here(2) }] }) },
    { label: 'Keyboard controls', act: () => bindMenu('key', here(3)) },
    { label: 'Gamepad controls', act: () => bindMenu('pad', here(4)) },
    { label: 'Restore defaults', act: () => { Object.assign(settings, defaults()); audio.applyVolumes(); applyDisplay(); save(); ui.toast('Defaults restored'); } },
    { label: 'Back', act: back },
  ] });
}

function bindMenu(kind, back, start = 0) {
  let waiting = null;
  const leave = () => { input.cancelCapture(); back(); };
  ui.menu({ title: kind === 'key' ? 'Keyboard controls' : 'Gamepad controls', back: leave, start, foot: kind === 'key' ? 'Select an action, then press its new key · Esc cancels' : 'Select an action, then press its new button',
    items: [
      ...ACTIONS.map((a, i) => ({
        label: ACTION_LABELS[a],
        value: () => (waiting === a ? 'press…' : kind === 'key' ? keyName(settings.keys[a][0]) : padName(settings.pad[a])),
        act: () => {
          waiting = a;
          input.capture(kind, (code) => {
            waiting = null;
            if (code !== null && code !== undefined) { if (kind === 'key') input.rebindKey(a, code); else input.rebindPad(a, code); save(); }
            input.settle(); bindMenu(kind, back, i);
          });
        },
      })),
      { label: 'Back', act: leave },
    ] });
}

function pauseMenu() {
  state = 'paused'; audio.sfx('pause'); audio.duck(0.4);
  ui.menu({ title: 'Paused', back: resume, foot: footNav(), items: [
    { label: 'Resume', act: resume },
    { label: 'Settings', act: () => settingsMenu(pauseMenu) },
    { label: 'Restart level', act: () => begin() },
    { label: 'Quit to title', act: () => { sim = newSim(); view.cam.snap = true; titleMenu(); } },
  ] });
}
function resume() { ui.closeMenu(); state = 'play'; audio.duck(1); swallow(); }
function swallow() { for (const a of ACTIONS) blocked.add(a); input.settle(); }

function resultsMenu() {
  state = 'results'; ui.hint('');
  const won = sim.mode === 'complete', t = Math.floor(sim.time), stones = sim.stones.filter(Boolean).length;
  ui.menu({
    title: won ? 'The lantern burns again' : 'The forest goes dark', clear: won, top: won,
    body: won
      ? `Time <b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b> &nbsp;·&nbsp; Motes <b>${sim.motes} / ${sim.motesTotal}</b><br>Moonstones <b>${stones} / ${level.stones}</b> &nbsp;·&nbsp; Falls <b>${sim.deaths}</b>${stones === level.stones ? '<br>Every secret of the Mosswake found.' : '<br>The forest is still keeping secrets.'}`
      : 'Corwin and Tansy are lost among the trees.',
    foot: footNav(),
    items: [{ label: won ? 'Play again' : 'Try again', act: () => begin() }, { label: 'Title', act: () => { sim = newSim(); view.cam.snap = true; titleMenu(); } }],
  });
}

// ------------------------------------------------------------------ intro
const CARDS = [
  'Beyond the last farm lies the Mosswake, a forest older than any map of the kingdom.',
  'Each autumn its lanterns go dark, one by one, and the roads beneath the trees are lost.',
  'Sir Corwin set out with nothing but his fists. Tansy the mage brought her wits and a very large hat.',
  'What the forest lends, it soon takes back. Together they go in, to light the lanterns again.',
];
function startIntro() { ui.closeMenu(); state = 'intro'; introT = 0; introI = 0; input.settle(); ui.skip(`${input.name('jump')} next · ${input.name('pause')} skip`); }
function updateIntro(dt, p) {
  introT += dt;
  if (p.confirm) introT = Math.max(introT, 4.6);
  if (p.pause || p.back) introI = CARDS.length;
  if (introT > 5.4) { introI++; introT = 0; }
  if (introI >= CARDS.length) { ui.card(''); ui.skip(''); ui.fade(true); state = 'starting'; setTimeout(() => { begin(); ui.fade(false); }, 550); return; }
  ui.card(introT > 0.35 && introT < 4.6 ? CARDS[introI] : '');
}

function begin() {
  sim = newSim();
  ui.closeMenu(); ui.card(''); ui.skip(''); ui.showHud(true);
  state = 'play'; acc = 0; resultsT = -1; view.cam.snap = true; swallow();
  audio.duck(1); audio.music('forest');
}

// ------------------------------------------------------------------ hints
const kbd = (a) => `<kbd>${input.name(a)}</kbd>`;
const HINTS = [
  [0, 12, () => `Move ${kbd('left')}${kbd('right')} &nbsp; Jump ${kbd('jump')}`],
  [12.5, 23, () => `Jump on a goblin, or roll through it with ${kbd('roll')}`],
  [29, 37, () => `A sword lasts two blows. Swing with ${kbd('attack')}`],
  [39.5, 48, () => 'A bruiser\'s spikes shrug off stomps and rolls. Use the blade, or jump clear'],
  [55, 64, () => `Swap heroes with ${kbd('swap')}. Tansy jumps higher and floats`],
  [65.5, 72, () => `Leap to the vine. ${kbd('left')}${kbd('right')} swing, ${kbd('jump')} lets go`],
  [90.5, 96.5, () => 'Red caps throw you high'],
  [134, 143.4, () => `Brambles give way to a roll ${kbd('roll')}`, 3],
  [149.5, 155, () => 'A lit lantern is where you return to'],
  [155.5, 160, () => 'A shield soaks two hits, then breaks'],
  [161, 168, () => 'Crossbowmen shoot on sight. Stomp them, or cut the bolt from the air'],
  [203.5, 212, () => 'A shrine calls back a lost companion'],
  [221, 224, () => 'Withered vines will not hold for long'],
];
function updateHint() {
  if (state !== 'play' || sim.mode !== 'play') return ui.hint('');
  const p = sim.p;
  for (const d of level.doors) {
    if ((d.exit ? d.zone : 'main') === sim.zone && Math.abs(p.x - d.x) < 1.2 && Math.abs(p.y - d.y) < 1.5 && (d.exit || !sim.bonusDone[d.zone]))
      return ui.hint(`${kbd('up')} ${d.exit ? 'leave the hollow' : 'enter the hollow'}`);
  }
  if (sim.zone !== 'main' || !settings.hints) return ui.hint('');
  for (const [x0, x1, text, yMax] of HINTS) if (p.x >= x0 && p.x <= x1 && (yMax === undefined || p.y < yMax)) return ui.hint(text());
  ui.hint('');
}

// ----------------------------------------------------------------- events
function handle(e) {
  view.onEvent(e, sim);
  const near = (x) => Math.max(0, 1 - Math.abs(x - sim.p.x) / 18);
  switch (e.type) {
    case 'jump': audio.sfx(e.vine ? 'vine_grab' : 'jump', { vol: 0.6, rate: sim.lead === 'mage' ? 1.18 : 1 }); break;
    case 'land': audio.sfx('land', { vol: e.hard ? 1 : 0.6 }); break;
    case 'roll': audio.sfx('roll', { vol: 0.7 }); break;
    case 'bounce': audio.sfx('bounce'); break;
    case 'kill': audio.sfx(e.how === 'sword' ? 'sword_hit' : e.how === 'bolt' ? 'bolt_hit' : 'hurt', { rate: 1.15 + Math.min(6, e.chain) * 0.09 }); rumble(0.3, 70); break;
    case 'swing': audio.sfx('sword_swing'); break;
    case 'cast': audio.sfx('staff_cast'); break;
    case 'weaponBreak': audio.sfx('weapon_break'); ui.toast(e.who === 'knight' ? 'The sword shatters' : 'The staff burns out', 1.6); break;
    case 'pickup':
      if (e.kind === 'mote') { moteStreak = time - moteAt < 0.7 ? Math.min(12, moteStreak + 1) : 0; moteAt = time; audio.sfx('mote', { rate: 2 ** (moteStreak / 12), vol: 0.55, gap: 0.03, vary: 0 }); }
      else if (e.kind === 'moonstone') { audio.sfx('moonstone'); ui.toast('A moonstone!'); }
      else audio.sfx(e.kind === 'weapon' ? 'pickup_weapon' : 'pickup_shield');
      break;
    case 'life': audio.sfx('extra_life'); ui.toast('One more life'); break;
    case 'shieldHit': audio.sfx('shield_hit'); rumble(0.6, 140); break;
    case 'shieldBreak': rumble(0.8, 200); audio.sfx('shield_break'); ui.toast(e.who === 'knight' ? 'The shield splinters' : 'The ward bursts', 1.6); break;
    case 'heroLost': rumble(1, 260); audio.sfx('hero_lost'); audio.sfx('hurt', { rate: 0.8 }); ui.toast(`${NAMES[e.who]} is spirited away`); break;
    case 'death': audio.sfx('death'); rumble(1, 400); break;
    case 'gameover': audio.music('gameover', false); resultsT = 1.2; break;
    case 'checkpoint': audio.sfx('checkpoint'); ui.toast('Lantern lit'); break;
    case 'freed': audio.sfx('hero_freed'); ui.toast(`${NAMES[e.who]} returns`); break;
    case 'vineGrab': audio.sfx('vine_grab'); break;
    case 'vineSnap': audio.sfx('vine_snap'); break;
    case 'brambleBreak': audio.sfx('bramble_break'); break;
    case 'spit': audio.sfx('sword_swing', { vol: near(e.x), rate: 1.5 }); break;
    case 'shotHit': audio.sfx('bolt_hit', { vol: 0.5 * near(e.x) }); break;
    case 'deflect': audio.sfx('shield_hit', { rate: 1.4 }); break;
    case 'swap': audio.sfx('swap', { rate: e.who === 'mage' ? 1.2 : 0.9 }); break;
    case 'enterBonus': audio.sfx('door'); audio.music('bonus'); ui.toast('A hidden hollow!'); break;
    case 'exitBonus': audio.sfx('door'); audio.music('forest'); if (e.why === 'time') ui.toast('Too slow, this time'); else if (e.why === 'fall') ui.toast('Dropped out of the hollow'); break;
    case 'doorShut': ui.toast('This hollow is spent', 1.6); break;
    case 'bonusClear': audio.sfx('bonus_clear'); break;
    case 'tick': audio.sfx('timer_tick'); break;
    case 'complete': audio.music('complete', false); resultsT = 4.2; break;
  }
}

function rumble(strength, ms) {
  if (!settings.rumble || input.device !== 'gamepad') return;
  for (const g of navigator.getGamepads?.() || []) g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 })?.catch?.(() => {});
}

function gameInput(st) {
  const out = {};
  for (const a of ACTIONS) {
    if (blocked.has(a)) { if (st[a]) continue; blocked.delete(a); }
    out[a] = st[a];
  }
  return out;
}

// ------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt;
  const st = input.poll(), p = input.capturing ? {} : input.menu(st, dt);
  if (input.takeAnyPress()) audio.unlock();

  if (ui.menuOpen) ui.nav(p);
  else if (state === 'intro') updateIntro(dt, p);
  else if (state === 'play') {
    if (p.pause && sim.mode === 'play') pauseMenu();
    else if (!debug.freeze) {
      const gi = gameInput(st);
      acc += dt;
      let n = 0;
      while (acc >= DT && n < 5) {
        acc -= DT; n++;
        if (sim.hitstop > 0) { sim.hitstop--; continue; }
        step(sim, gi);
        for (const e of sim.events) handle(e);
        sim.events.length = 0;
      }
      if (n === 5) acc = 0;
      if (resultsT > 0 && (resultsT -= dt) <= 0) resultsMenu();
    }
  }
  updateHint();
  ui.showHud(state === 'play' || state === 'paused' || state === 'results');
  ui.hud(sim, settings); ui.update(dt); audio.update(dt);
  view.draw(sim, sim.hitstop > 0 || state !== 'play' ? 1 : acc / DT, state === 'paused' ? 0 : dt, time, { title: state === 'title' || state === 'intro' || state === 'starting' });
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && sim.mode === 'play') pauseMenu(); last = performance.now(); });
document.addEventListener('fullscreenchange', () => { view.resize(); ui.refresh(); });
addEventListener('pointerdown', () => audio.unlock());

titleMenu();
requestAnimationFrame(frame);

// Hooks for testing from the console without the real-time loop.
window.mosswake = {
  debug, view, level,
  get sim() { return sim; }, get state() { return state; },
  begin, titleMenu, resultsMenu,
  warp(x, y) { Object.assign(sim.p, { x, y, px: x, py: y, vx: 0, vy: 0, safeX: x, safeY: y, vine: -1 }); view.cam.snap = true; },
  step(n = 1, inp = {}) { for (let i = 0; i < n; i++) { step(sim, inp); for (const e of sim.events) handle(e); sim.events.length = 0; } },
  draw(dt = 1 / 60) { time += dt; ui.hud(sim, settings); updateHint(); view.draw(sim, 1, dt, time, { title: state === 'title' || state === 'intro' }); },
};
