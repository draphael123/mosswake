// Screens, the frame loop, and the glue between rules, drawing, sound and menus.
import { createSim, step, DT } from './sim.js';
import { buildForest } from './level.js';
import { buildCamp, buildOak, buildReach, buildKeep } from './levels.js';
import { createView } from './render.js';
import { createInput, ACTIONS, ACTION_LABELS, DEFAULT_KEYS, DEFAULT_PAD, keyName, padName } from './input.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { loadRigs, rigInfo } from './rigs.js';
import { loadProps } from './props.js';

const STORE = 'mosswake.settings.v1', SAVE = 'mosswake.progress.v1';
// What's new, newest first. Shown from the title screen. Add to the top with each deploy.
const CHANGES = [
  ['26 November', [
    'Five different fights. Skrag will not leave his perch: ride a hoist and throw a runestone. Grubnash hangs overhead and only comes into reach when he drops. Mirefang is warded until all three witch-lamps are out. The Bandit King flies into a rage at half health',
  ]],
  ['25 November, night', [
    'Swimming: hold up or down to rise or dive, jump for a quick stroke. The heroes now pull a proper stroke, kick, and tread water when still',
    'You walk into the stall now: Old Wick is behind the counter with a word about everything he sells',
    'Colours to buy for both heroes: three cloaks for Corwin, three sets of robes for Tansy. Bought once, worn or not as you like',
    'The stall now takes lantern coins: rarer than motes, found in every level, and yours the moment you pick one up. Chiefs, hollows and M-O-S-S pay extra',
    'Everything it sells is used up: life charms, an oak heart, a packed blade, a feather charm that lifts you out of a pit, a whistle that calls a lost companion back, a finder wisp, an ember draught',
    'Before each level you choose up to three things from your pack to carry in',
  ]],
  ['25 November, evening', [
    'A toad to ride, in the forest, the camp and the marsh. Land on its back: it leaps far higher and flattens even spiked brutes. A hit frightens it off instead of costing you a hero',
    'A hidden hollow in every level, each with a life charm for clearing it. One is behind thorns to the left of a start, one is up where only Tansy can jump, one is on the bed of a pool',
  ]],
  ['25 November, later', [
    'Lantern Keep has a flagstone floor and coursed stone under it; the Hollow Oak is bark all the way down',
    'Rain and far-off lightning over Withered Reach',
    'A title card as you enter each level, and one for each chief with a word on how to beat him',
    'Portals: jump into a ring of carved stone and it carries you as a streak of light along its arc, sometimes into the next ring. Each level has at least one',
    'The letters M, O, S, S are hidden in every level. Find all four for a life. Two in the marsh are under water',
  ]],
  ['25 November', [
    'Distance: far skylines behind the open-air levels and dark growth along the near edge of the road',
    'Enemies and spikes carry a warm glow so they stand out from the scenery. New setting: Enemy glow',
    'Particles have shapes: leaves, stars, chips, droplets, bubbles. Leaves fall in the forest, embers rise in the camp and keep, mist drifts over the marsh',
  ]],
  ['24 November, late', [
    'The Lantern-Keeper\u2019s Stall on the map: motes from finished levels fill a purse, and buy spare hearts, a packed blade or shield, and three things kept for good',
    'A new map: each stop is a picture of the place, and the road ahead stays dark until you light it',
    'A button for camera distance (B, or Select on a pad): close, normal, far',
  ]],
  ['24 November, night', [
    'Jumps hang a moment at the top and come down quicker; the knight skids when he turns',
    'The camera leads where you are going, holds steady on vines and in boss fights. New setting: Camera lead',
    'Swapping heroes is a leapfrog, not a blink; blows push the camera the way they land',
  ]],
  ['24 November, evening', [
    'Lantern Keep rebuilt: a long climb up the inside of the goblins\u2019 tower, with the Bandit King on the roof',
    'Withered Reach has water. Fall in and you swim: tap jump to stroke up, leap out at the surface. Fish, weed and motes to dive for',
    'The dash now dodges: it slips through spiked brutes, shields, bosses and bolts',
    'Hold down on a slope to slide, and bowl goblins over',
    'Vines swing wider and throw you further',
    'Five different boss fights: each chief has his own arena, his own signature attack, and his own build, colours and weapon',
    'The Hollow Oak looks like the inside of a tree; its top third is no longer bare',
    'Smoother: the forest ran at about 45 frames a second and now holds 60. New setting: Steady frame rate',
    'New sword swing, overhead carry, vine hang, take-off and landing for both heroes',
    'One style of tree per level; no more tables hanging over gaps or rocks you walk through',
  ]],
  ['24 November, morning', ['Five levels, each ending in a goblin chief', 'Modelled scenery, a parchment map, framed menus']],
];
const NAMES = { knight: 'Sir Corwin', mage: 'Tansy' };
const clone = (o) => JSON.parse(JSON.stringify(o));

// The road through the forest. Only stops with a `build` exist yet; the rest
// are drawn on the map as dark lanterns so the shape of the journey shows.
const STOPS = [
  { id: 'forest', name: 'The Lantern Road', x: 230, y: 560, build: buildForest },
  { id: 'stall', name: 'The Lantern-Keeper\u2019s Stall', x: 440, y: 610, stall: true },
  { id: 'camp', name: 'Bandit Camp', x: 650, y: 440, build: buildCamp },
  { id: 'oak', name: 'The Hollow Oak', x: 900, y: 570, build: buildOak },
  { id: 'reach', name: 'Withered Reach', x: 1140, y: 400, build: buildReach },
  { id: 'keep', name: 'Lantern Keep', x: 1380, y: 270, build: buildKeep },
];
// The stall, after the shops of the later games it is modelled on: everything it sells is used up, it is
// paid for in lantern coins (rarer than motes, found in levels and banked the moment you pick them up), and
// before each level you choose up to three things from your pack to carry in.
const WARES = [
  { id: 'heart', name: 'Life charm', cost: 3, max: 9, what: 'One more life for the level' },
  { id: 'hearts', name: 'Three life charms', cost: 7, gives: ['heart', 3], what: 'A bundle, a little cheaper' },
  { id: 'guard', name: 'Oak heart', cost: 4, max: 5, what: 'Start with a shield or ward' },
  { id: 'blade', name: 'Packed blade', cost: 4, max: 5, what: 'Start with a sword or staff' },
  { id: 'feather', name: 'Feather charm', cost: 5, max: 5, what: 'Lifts you out of one fall into a pit' },
  { id: 'whistle', name: 'Companion\u2019s whistle', cost: 6, max: 5, what: 'Calls a lost companion straight back, once' },
  { id: 'wisp', name: 'Finder wisp', cost: 6, max: 5, what: 'Tugs toward letters, moonstones and hidden doors' },
  { id: 'draught', name: 'Ember draught', cost: 9, max: 5, what: 'The first three blows do nothing' },
];
const CARRY = 3;
const owned = (id) => (progress.wares && progress.wares[id]) || 0;
const purse = () => progress.coins || 0;
const earn = (n) => { progress.coins = purse() + n; saveProgress(); };
let carrying = [];          // what was chosen for the level being played


const defaults = () => ({
  master: 10, music: 7, sfx: 8, quality: 'high', glow: true, shake: true, zoom: 'normal',
  hints: true, timer: false, lives: 3, rumble: true, intro: true, rigs: true, openAll: false, vivid: 'vivid', brightness: 2, flashes: true, autoRun: false, hud: 'normal', particles: 'normal', steady: true, lead: 'normal', aura: true, keys: clone(DEFAULT_KEYS), pad: { ...DEFAULT_PAD },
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

let progress = {};
try { progress = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch { progress = {}; }
const saveProgress = () => { try { localStorage.setItem(SAVE, JSON.stringify(progress)); } catch { /* ignore */ } };
const hasProgress = () => Object.keys(progress).length > 0;

let level = buildForest(), stop = STOPS[0];
const view = createView(document.getElementById('view'));
const input = createInput(settings);
const audio = createAudio(settings);
const ui = createUI(document.getElementById('ui'), (n) => audio.sfx(n));
view.setLevel(level);
const applyDisplay = () => {
  view.setOptions({ quality: settings.quality, glow: settings.glow, shake: settings.shake, zoom: settings.zoom, flashes: settings.flashes, rigs: settings.rigs, steady: settings.steady, aura: settings.aura, lead: { off: 0, normal: 2.6, far: 3.8 }[settings.lead] ?? 2.6,
    sat: { soft: 1.08, vivid: 1.3, storybook: 1.55 }[settings.vivid] || 1.3, exposure: 0.9 + settings.brightness * 0.125, particles: { few: 0.45, normal: 1, lots: 1.6 }[settings.particles] || 1 });
  document.getElementById('ui').style.fontSize = { small: '1.8cqh', normal: '2.1cqh', large: '2.5cqh' }[settings.hud] || '2.1cqh';
};
applyDisplay();
loadRigs();
loadProps(() => view.setLevel(level));       // rebuild the scenery once the models are in

// A run starts knowing which moonstones were already found on earlier runs.
function newSim() {
  const s = createSim(level, { lives: settings.lives || Infinity, weaponUses: owned('whet') ? 3 : 2, shieldHits: owned('strap') ? 3 : 2, moteReach: owned('lode') ? 1.6 : 0 });
  const found = progress[level.id]?.stones || [];
  level.pickups.forEach((k, i) => { if (k.type === 'moonstone' && found[k.id]) { s.stones[k.id] = true; s.taken[i] = true; } });
  return s;
}

let sim = newSim();
let state = 'title';            // title | starting | map | play | paused | results
let time = 0, acc = 0, slowT = 0, resultsT = -1, moteStreak = 0, moteAt = 0, mapAt = 0;
const blocked = new Set();
let viewHeld = false;
const debug = { freeze: false };

// ------------------------------------------------------------------ menus
const bar = (n) => `◂ ${'●'.repeat(n)}${'○'.repeat(10 - n)} ▸`;
const footNav = () => `${input.device === 'gamepad' ? 'D-pad' : '↑ ↓'} choose · ${input.name('jump')} select · ${input.name('roll')} back`;

// The music a level asks for, or the forest's if that track is not there.
const levelMusic = () => (audio.hasMusic(level.music) ? level.music : 'forest');
function loadLevel(st) { if (st.id === level.id) return; stop = st; level = st.build(); view.setLevel(level); }

function titleMenu(drop) {
  if (level.id !== 'forest') { loadLevel(STOPS[0]); sim = newSim(); }       // the title scene is staged at the forest's edge
  state = 'title'; ui.showHud(false); ui.hint(''); ui.map(null);
  audio.music('title');
  const items = [
    { label: hasProgress() ? 'Continue' : 'Begin', act: openMap },
    { label: 'Settings', act: () => settingsMenu(() => titleMenu()) },
    { label: 'What\u2019s new', act: () => ui.menu({ title: 'What\u2019s new', back: () => titleMenu(), foot: footNav(),
      small: true, body: CHANGES.slice(0, 3).map(([when, list]) => `<b>${when}</b><br>` + list.map((t) => '\u2022 ' + t).join('<br>')).join('<br><br>'), items: [{ label: 'Back', act: () => titleMenu() }] }) },
  ];
  if (hasProgress()) items.push({ label: 'Start over', act: () => ui.menu({ title: 'Start over?', sub: 'Every lantern goes dark again', back: () => titleMenu(), start: 1, items: [
    { label: 'Yes, erase my progress', act: () => { progress = {}; saveProgress(); sim = newSim(); titleMenu(); ui.toast('Progress erased'); } },
    { label: 'No, keep it', act: () => titleMenu() },
  ] }) });
  ui.menu({ logo: true, drop: drop === true, clear: true, side: true, sub: 'A lantern-lighter’s road', foot: footNav(), items });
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
      toggle('Steady frame rate', 'steady', applyDisplay),
      toggle('Glow', 'glow', applyDisplay),
      option('Camera distance', 'zoom', ['close', 'normal', 'far'], ['Close', 'Normal', 'Far'], applyDisplay),
      toggle('Screen shake', 'shake', applyDisplay),
      option('Camera lead', 'lead', ['off', 'normal', 'far'], ['Off', 'Normal', 'Far'], applyDisplay),
      option('Colour', 'vivid', ['soft', 'vivid', 'storybook'], ['Soft', 'Vivid', 'Storybook'], applyDisplay),
      option('Brightness', 'brightness', [0, 1, 2, 3, 4], ['Darkest', 'Dark', 'Normal', 'Bright', 'Brightest'], applyDisplay),
      option('Particles', 'particles', ['few', 'normal', 'lots'], ['Few', 'Normal', 'Lots'], applyDisplay),
      toggle('Flashes', 'flashes', applyDisplay),
      toggle('Enemy glow', 'aura', applyDisplay),
      option('Characters', 'rigs', [true, false], ['Modelled', 'Simple'], applyDisplay),
      option('HUD size', 'hud', ['small', 'normal', 'large'], ['Small', 'Normal', 'Large'], applyDisplay),
      { label: 'Back', act: here(1) }] }) },
    { label: 'Gameplay', act: () => ui.menu({ title: 'Gameplay', back: here(2), foot: 'Lives apply from the next run', items: [
      option('Lives', 'lives', [3, 5, 0], ['3', '5', 'Unlimited']),
      toggle('Hints', 'hints'),
      toggle('Run timer', 'timer'),
      toggle('Controller rumble', 'rumble'),
      option('Run', 'autoRun', [false, true], ['Hold to run', 'Always run'], null),
      toggle('Opening scene', 'intro'),
      toggle('All levels open', 'openAll'),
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
    { label: 'Back to the map', act: openMap },
    { label: 'Quit to title', act: () => { sim = newSim(); view.cam.snap = true; titleMenu(); } },
  ] });
}
function resume() { ui.closeMenu(); state = 'play'; audio.duck(1); swallow(); }
function swallow() { for (const a of ACTIONS) blocked.add(a); input.settle(); }

function resultsMenu() {
  state = 'results'; ui.hint('');
  const won = sim.mode === 'complete', stones = sim.stones.filter(Boolean).length, best = progress[level.id]?.best;
  ui.menu({
    title: won ? 'The lantern burns again' : 'The forest goes dark', clear: won, top: won,
    body: won
      ? `Lantern coins this run <b>${sim.coins}</b> (you have <b>${purse()}</b>)<br>Time <b>${ui.clock(sim.time)}</b>${best !== undefined && Math.floor(best) === Math.floor(sim.time) ? ' (best)' : ''} &nbsp;·&nbsp; Motes <b>${sim.motes} / ${sim.motesTotal}</b><br>Moonstones <b>${stones} / ${level.stones}</b> &nbsp;·&nbsp; Falls <b>${sim.deaths}</b>`
      : 'Corwin and Tansy are lost among the trees.',
    foot: footNav(),
    items: won ? [{ label: 'Onward', act: openMap }, { label: 'Play again', act: () => begin() }] : [{ label: 'Try again', act: () => begin() }, { label: 'Back to the map', act: openMap }],
  });
}

// -------------------------------------------------------------- world map
// A level opens when the level before it is lit; the stall opens with the first lantern.
const levelBefore = (i) => { for (let j = i - 1; j >= 0; j--) if (STOPS[j].build) return STOPS[j]; return null; };
const stopState = (i) => { const st = STOPS[i], prev = levelBefore(i); return st.stall ? (settings.openAll || progress[prev.id]?.done ? 'open' : 'locked') : progress[st.id]?.done ? 'lit' : !prev || settings.openAll || progress[prev.id]?.done ? 'open' : 'locked'; };
function stopInfo(i) {
  const st = STOPS[i], rec = progress[st.id], state = stopState(i);
  if (st.stall) return state === 'locked' ? 'The keeper sets out his stall once the first lantern is lit.' : `He takes lantern coins. You have <b>${purse()}</b>`;
  if (!st.build) return state === 'locked' ? 'The road ahead is dark. Light the lantern before it first.' : 'This stretch of the road has not been built yet.';
  if (!rec) return 'Not yet travelled.';
  const stones = (rec.stones || []).filter(Boolean).length;
  return `${rec.moss ? '<b>M·O·S·S</b> &nbsp;·&nbsp; ' : ''}${rec.done ? `Best time <b>${ui.clock(rec.best)}</b> &nbsp;·&nbsp; ` : ''}Most motes <b>${rec.motes || 0}</b> &nbsp;·&nbsp; Moonstones <b>${'☾'.repeat(stones)}${'·'.repeat(3 - stones)}</b>`;
}
function percent() {
  const built = STOPS.filter((s) => s.build);
  let got = 0;
  for (const s of built) { const r = progress[s.id]; if (r?.done) got += 1; got += (r?.stones || []).filter(Boolean).length; }
  return Math.round((got / (built.length * 4)) * 100);
}
function drawMapScreen() {
  ui.map({
    at: mapAt, percent: percent(), purse: purse(),
    nodes: STOPS.map((s, i) => ({ id: s.id, name: s.name, x: s.x, y: s.y, state: stopState(i), info: stopInfo(i) })),
    foot: `${input.device === 'gamepad' ? 'D-pad' : '← →'} travel · ${input.name('jump')} enter · ${input.name('roll')} title`,
  }, (i) => { if (i === mapAt) enterStop(); else { mapAt = i; audio.sfx('menu_move'); drawMapScreen(); } });
}
// Back onto the map where you were standing (leaving the stall), without resetting anything.
function openMapAt() { state = 'map'; input.settle(); drawMapScreen(); }
function openMap() {
  ui.closeMenu(); ui.showHud(false); ui.hint('');
  state = 'map'; audio.duck(1); audio.music('title'); input.settle();
  sim = newSim(); view.cam.snap = true;
  drawMapScreen();
}
function enterStop() {
  const st = STOPS[mapAt], s = stopState(mapAt);
  if (s === 'locked') { audio.sfx('menu_back'); ui.toast('The road there is still dark', 1.8); return; }
  if (st.stall) { openShop(); return; }
  if (!st.build) { audio.sfx('menu_back'); ui.toast('That stretch of the road is not built yet', 2.2); return; }
  if (!enterStop.packed) return packMenu((chosen) => { carrying = chosen; enterStop.packed = true; enterStop(); });
  enterStop.packed = false;
  audio.sfx('menu_select'); stop = st;
  ui.iris(false, st.x / 1600, st.y / 900); audio.sfx('wipe'); state = 'starting';
  setTimeout(() => { ui.map(null); begin(); unpack(); setTimeout(() => ui.iris(true, ...view.toScreen(sim.p.x, sim.p.y + 1)), 80); }, 520);
}
// Colours for the heroes, sold beside the wares. Bought once, worn or not as you like.
const SKINS = [
  { id: 'k-moss', who: 'knight', name: 'Corwin, moss armour', cost: 8, cape: 0x3f8a3a, mul: [0.62, 1.12, 0.6] },
  { id: 'k-night', who: 'knight', name: 'Corwin, night armour', cost: 8, cape: 0x2a3a9a, mul: [0.5, 0.62, 1.3] },
  { id: 'k-gilt', who: 'knight', name: 'Corwin, gilded', cost: 14, cape: 0xe3bb4e, mul: [1.4, 1.12, 0.45] },
  { id: 'm-rose', who: 'mage', name: 'Tansy, rose robes', cost: 8, cape: 0xd0508a, mul: [1.4, 0.62, 0.9] },
  { id: 'm-ember', who: 'mage', name: 'Tansy, ember robes', cost: 8, cape: 0xe0702a, mul: [1.45, 0.82, 0.42] },
  { id: 'm-frost', who: 'mage', name: 'Tansy, frost robes', cost: 14, cape: 0xbfe8ff, mul: [0.6, 1.02, 1.4] },
];
const worn = (who) => SKINS.find((k) => k.id === (progress.worn || {})[who]) || null;
const applySkins = () => view.setOptions({ skins: { knight: worn('knight'), mage: worn('mage') } });
applySkins();
// Inside the stall. Old Wick has a word about whatever you are looking at.
let shopAt = 1, shopSay = '';
const shopRows = () => [{ head: true, name: 'To carry' }, ...WARES.map((w) => ({ w })), { head: true, name: 'To wear' }, ...SKINS.map((k) => ({ k })), { leave: true }];
function drawShop() {
  const rows = shopRows(), at = rows[shopAt];
  const pitch = at.leave ? 'Mind how you go. The road is darker than it was.' : at.w ? `${at.w.what}. ${at.w.cost} coin${at.w.cost > 1 ? 's' : ''}, and it is used up when you carry it.`
    : (progress.skins || {})[at.k.id] ? ((progress.worn || {})[at.k.who] === at.k.id ? 'Suits you. Say the word and I will fold it away again.' : 'That one is yours already. Want it on?') : `New colours, ${at.k.cost} coins. Yours for good once bought.`;
  ui.shop({ coins: purse(), at: shopAt, say: shopSay || pitch, foot: `${input.device === 'gamepad' ? 'D-pad' : '\u2191 \u2193'} look · ${input.name('jump')} buy · ${input.name('roll')} leave`,
    items: rows.map((q) => q.head ? { head: true, name: q.name } : q.leave ? { name: 'Back to the road' }
      : q.w ? { name: q.w.name, tag: `${q.w.cost} \u25CF${!q.w.gives && owned(q.w.id) ? ` · have ${owned(q.w.id)}` : ''}` }
      : { name: q.k.name, tag: (progress.skins || {})[q.k.id] ? ((progress.worn || {})[q.k.who] === q.k.id ? 'wearing' : 'owned') : `${q.k.cost} \u25CF` }) },
    (i) => { if (shopRows()[i].head) return; if (i === shopAt) shopBuy(); else { shopAt = i; shopSay = ''; audio.sfx('menu_move'); drawShop(); } });
}
function openShop() { state = 'shop'; ui.map(null); shopAt = 1; shopSay = purse() ? 'Lantern-lighters! Come in out of the dark. What will it be?' : 'Lantern-lighters! Come in. No coins yet? They turn up along the road, and the chiefs carry a few.'; audio.sfx('door'); drawShop(); }
function leaveShop() { ui.shop(null); audio.sfx('menu_back'); openMapAt(); }
function shopBuy() {
  const at = shopRows()[shopAt];
  if (at.leave) return leaveShop();
  const short = (cost) => { shopSay = `That is ${cost - purse()} more than you have. Come back when the road has paid you.`; audio.sfx('menu_back'); drawShop(); };
  if (at.w) {
    const w = at.w, item = w.gives ? w.gives[0] : w.id, n = w.gives ? w.gives[1] : 1, cap = (WARES.find((q) => q.id === item) || w).max || 9;
    if (owned(item) + n > cap) { shopSay = 'Your pack will not hold another. Use some first.'; audio.sfx('menu_back'); return drawShop(); }
    if (purse() < w.cost) return short(w.cost);
    progress.coins = purse() - w.cost; (progress.wares = progress.wares || {})[item] = owned(item) + n; saveProgress();
    shopSay = `${w.name}. A good choice. You choose what to carry when you set out.`; audio.sfx('pickup_weapon');
  } else {
    const k = at.k; progress.skins = progress.skins || {}; progress.worn = progress.worn || {};
    if (!progress.skins[k.id]) { if (purse() < k.cost) return short(k.cost); progress.coins = purse() - k.cost; progress.skins[k.id] = true; progress.worn[k.who] = k.id; shopSay = 'There. Now you look the part.'; audio.sfx('pickup_shield'); }
    else if (progress.worn[k.who] === k.id) { progress.worn[k.who] = ''; shopSay = 'Back to the old colours, then.'; audio.sfx('menu_select'); }
    else { progress.worn[k.who] = k.id; shopSay = 'On it goes.'; audio.sfx('menu_select'); }
    saveProgress(); applySkins();
  }
  drawShop();
}
function updateShop(p) {
  const rows = shopRows(), move = (d) => { let i = shopAt; do { i = (i + d + rows.length) % rows.length; } while (rows[i].head); shopAt = i; shopSay = ''; audio.sfx('menu_move'); drawShop(); };
  if (p.up) move(-1); else if (p.down) move(1); else if (p.confirm) shopBuy(); else if (p.back || p.pause) leaveShop();
}
// Before a level: choose what to carry from the pack. Nothing in the pack, nothing to ask.
function packMenu(go, chosen = [], start = 0) {
  const have = WARES.filter((w) => !w.gives && owned(w.id) > 0);
  if (!have.length) return go([]);
  ui.menu({ title: 'What will you carry?', sub: `Up to ${CARRY} things. Whatever you carry is used up.`, back: () => { ui.closeMenu(); drawMapScreen(); }, start, foot: footNav(),
    items: [...have.map((w, i) => ({ label: `${w.name} <small style="opacity:.65">${w.what}</small>`, value: () => (chosen.includes(w.id) ? '\u2713 carrying' : `have ${owned(w.id)}`),
      act: () => { const at = chosen.indexOf(w.id); if (at >= 0) chosen.splice(at, 1); else if (chosen.length < CARRY) chosen.push(w.id); else { ui.toast(`${CARRY} is all you can carry`, 1.4); audio.sfx('menu_back'); } packMenu(go, chosen, i); } })),
      { label: chosen.length ? 'Set out' : 'Set out with nothing', act: () => { ui.closeMenu(); go(chosen); } }] });
}
// Whatever is carried is taken from the pack and takes effect as the level begins.
function unpack() {
  const w = progress.wares || {};
  for (const id of carrying) if (w[id] > 0) w[id]--;
  if (carrying.includes('heart')) sim.lives += 1;
  if (carrying.includes('blade')) sim.weapon = sim.uses;
  if (carrying.includes('guard')) sim.shield = sim.soak;
  if (carrying.includes('feather')) sim.feather = true;
  if (carrying.includes('whistle')) sim.whistle = true;
  if (carrying.includes('draught')) sim.draught = 3;
  finder = carrying.includes('wisp');
  if (carrying.length) ui.toast('Carrying: ' + carrying.map((id) => WARES.find((q) => q.id === id).name).join(', '), 3);
  carrying = []; saveProgress();
}
let finder = false;
function updateMap(p) {
  if (p.right || p.up) { if (mapAt < STOPS.length - 1) { mapAt++; audio.sfx('map_move'); drawMapScreen(); } }
  else if (p.left || p.down) { if (mapAt > 0) { mapAt--; audio.sfx('map_move'); drawMapScreen(); } }
  else if (p.confirm) enterStop();
  else if (p.back || p.pause) { audio.sfx('menu_back'); ui.map(null); titleMenu(); }
}

function begin() {
  loadLevel(stop);
  sim = newSim();
  ui.closeMenu(); ui.map(null); ui.shop(null); ui.showHud(true);
  state = 'play'; acc = 0; resultsT = -1; view.cam.snap = true; swallow();
  audio.duck(1); audio.music(levelMusic());
  ui.card(stop.name, level.tag || '', 3.6);
}

function recordWin() {
  const r = progress[level.id] || (progress[level.id] = { stones: [] });
  r.done = true;
  r.best = r.best === undefined ? sim.time : Math.min(r.best, sim.time);
  r.motes = Math.max(r.motes || 0, sim.motes);
  if (sim.letters.every(Boolean)) r.moss = true;
  saveProgress();
}
function recordStones() {
  const r = progress[level.id] || (progress[level.id] = { stones: [] });
  sim.stones.forEach((on, i) => { if (on) r.stones[i] = true; });
  saveProgress();
}

// ---------------------------------------------------------- opening scene
// A goblin creeps up on the first lantern; the knight arrives shoulder-first,
// the mage floats down and lights it, and the name drops in. Any key skips.
let introT = 0;
const cues = new Set();
const cue = (id, at, fn) => { if (introT >= at && !cues.has(id)) { cues.add(id); fn(); } };
const INTRO_END = 12.6, K_HOME = 5, M_HOME = 3.9, LAMP = 6.5;
const mix = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
// The opening, in four beats under letterbox bars. The lantern burns; goblins creep in, one leaps and takes
// its flame, and the forest goes dark as they run. The knight arrives a moment too late; the mage comes down
// and relights it. They set out, and the name drops in. Any key skips.
const CAPTIONS = [[0.5, 3.3, 'Every night, the lanterns of the Mosswake are lit.'], [3.8, 6.9, 'Tonight the goblins took the light.'], [8.7, 12, 'Two lantern-lighters set out to take it back.']];
function introScene(t) {
  const I = { knight: { visible: false }, mage: { visible: false }, goblins: [], lit: t < 3.0 || t >= 9.5 };
  const thief = { visible: true, y: 0, face: -1 };
  if (t < 2.6) { thief.x = mix(15, LAMP + 0.9, t / 2.6); thief.face = t % 1.3 > 1.0 ? 1 : -1; }                                   // creeping in, glancing back
  else if (t < 3.4) { thief.x = LAMP + 0.9; thief.y = Math.sin(((t - 2.6) / 0.8) * Math.PI) * 1.5; thief.near = 1; }               // the leap for the flame
  else { const k = t - 3.4; thief.x = LAMP + 0.9 + k * 7.5; thief.face = 1; thief.y = Math.abs(Math.sin(k * 9)) * 0.5; thief.run = true; thief.flame = true; thief.visible = k < 2.6; }
  I.goblins.push(thief);
  for (const [i, x0] of [[1, 11.2], [2, 12.8]]) {      // two more keep watch, hop about as he gets it, and run with him
    const g = { visible: true, face: -1, y: 0 };
    if (t < 3.4) { g.x = x0 + mix(5, 0, t / 2.2); g.y = t > 2.6 ? Math.abs(Math.sin((t - 2.6) * 11 + i)) * 0.5 : 0; g.near = t > 2.6 ? 1 : 0; }
    else { const k = Math.max(0, t - 3.4 - i * 0.12); g.x = x0 + k * 7.5; g.face = 1; g.y = Math.abs(Math.sin(k * 9 + i)) * 0.5; g.run = true; g.visible = k < 2.4; }
    I.goblins.push(g);
  }
  const kn = I.knight;
  if (t >= 5.2) {
    kn.visible = true; kn.y = 0; kn.face = 1;
    if (t < 6.2) { kn.x = mix(-1.5, 9.4, t - 5.2); kn.anim = 'roll'; kn.vx = 11; }
    else if (t < 6.7) { kn.x = 9.4 + (t - 6.2) * 0.7; kn.anim = 'skid'; kn.vx = -3; }
    else if (t < 9.9) { kn.x = 9.75; kn.anim = 'idle'; kn.face = t > 7.7 ? -1 : 1; }                      // stares after them, then turns as she arrives
    else if (t < 11.1) { kn.x = mix(9.75, K_HOME, (t - 9.9) / 1.2); kn.anim = 'run'; kn.face = -1; kn.vx = -4; kn.phase = t * 4; }
    else { kn.x = K_HOME; kn.anim = 'idle'; }
  }
  const mg = I.mage;
  if (t >= 7.2) {
    mg.visible = true; mg.x = M_HOME; mg.face = 1;
    if (t < 8.4) { const k = (t - 7.2) / 1.2; mg.y = 7.5 * (1 - k) * (1 - k * 0.3); mg.anim = 'fall'; mg.vy = -4; }
    else { mg.y = 0; mg.land = Math.max(0, 1 - (t - 8.4) / 0.15); mg.weapon = 2; mg.anim = 'idle'; mg.attack = t > 9.1 && t < 9.5 ? (t - 9.1) / 0.4 : 0; }
  }
  I.dim = t < 3.0 ? 0.1 : t < 9.5 ? mix(0.1, 0.7, (t - 3.0) / 0.5) : mix(0.7, 0, (t - 9.5) / 0.8);
  I.cam = t < 3.4 ? { x: mix(12.5, 8.8, t / 3.4), y: 2.3, z: mix(19.5, 15.5, t / 3.4) }
    : t < 5.6 ? { x: mix(8.8, 10.8, (t - 3.4) / 2.2), y: 2.2, z: 16 }
    : t < 9.9 ? { x: mix(10.8, 7.2, (t - 5.6) / 1.2), y: 2.1, z: 14.5 }
    : { x: mix(7.2, 8.3, (t - 9.9) / 2.2), y: mix(2.1, 1.9, (t - 9.9) / 2.2), z: mix(14.5, 12, (t - 9.9) / 2.2) };
  return I;
}
function endIntro() { cues.clear(); ui.bars(false); ui.caption(''); view.setDim(0); titleMenu(true); audio.sfx('boss_slam', { alt: 0.9, vol: 0.7 }); view.cam.shake = 0.3; }
function updateIntro(dt, anyPress) {
  introT += dt;
  if (anyPress && introT > 0.5) introT = Math.max(introT, INTRO_END);
  ui.bars(true); view.setDim(introScene(introT).dim);
  { const c = CAPTIONS.find(([a, b]) => introT >= a && introT < b); ui.caption(c ? c[2] : ''); }
  cue('alert', 2.6, () => { audio.sfx('goblin_alert', { alt: 1.7 }); ui.float('!', ...view.toScreen(LAMP + 0.9, 1.6)); });
  cue('snatch', 3.0, () => { audio.sfx('vine_snap', { rate: 1.3 }); audio.sfx('hero_lost', { rate: 1.5, vol: 0.5 }); view.burst('spark', LAMP + 0.6, 1.9, 22, { color: 0xffc46a }); view.impact(LAMP + 0.6, 1.9, 0xffd27a, 3); view.cam.shake = 0.25; });
  cue('cackle', 3.5, () => audio.sfx('goblin_alert', { alt: 1.3, rate: 1.2 }));
  cue('dash', 5.2, () => audio.sfx('dash'));
  cue('skid', 6.2, () => { audio.sfx('land', { rate: 1.4 }); view.burst('dust', 9.6, 0.2, 10, { up: true, power: 1.4 }); });
  cue('land', 8.4, () => { audio.sfx('land'); view.burst('dust', M_HOME, 0.1, 6, { up: true }); });
  cue('cast', 9.1, () => audio.sfx('staff_cast'));
  cue('light', 9.5, () => { audio.sfx('checkpoint'); view.burst('spark', LAMP + 0.6, 1.9, 30, { color: 0xffc46a }); view.impact(LAMP + 0.6, 1.9, 0xffd27a, 3.6); });
  cue('music', 9.8, () => audio.music('title'));
  if (introT >= INTRO_END) endIntro();
}

// ------------------------------------------------------------------ hints
const kbd = (a) => `<kbd>${input.name(a)}</kbd>`;
const HINTS = [
  [0, 11, () => `Move ${kbd('left')}${kbd('right')} &nbsp; Jump ${kbd('jump')} &nbsp; Hold ${kbd('roll')} to run`],
  [12.5, 23, () => `Jump on a goblin, or tap ${kbd('roll')} on the move to dash through it`],
  [25, 30, () => `Hold ${kbd('roll')} beside a runestone or flask to lift it. Let go to throw; ${kbd('up')} lobs it, ${kbd('down')} sets it down`],
  [30.5, 37, () => `A sword lasts two blows. Swing with ${kbd('attack')}`],
  [39.5, 48, () => 'A goblin brute\'s spikes shrug off stomps and dashes. Use a blade or a runestone, or jump clear'],
  [55, 64, () => `Swap heroes with ${kbd('swap')}. Tansy jumps higher and floats`],
  [65.5, 72, () => `Leap to the vine. ${kbd('left')}${kbd('right')} swing, ${kbd('jump')} lets go`],
  [82.5, 88, () => 'A fire flask bursts where it lands and catches everything close by'],
  [90.5, 96.5, () => 'Red caps throw you high'],
  [300.5, 308, () => 'Downhill you run faster, and a runestone thrown downhill keeps rolling'],
  [279.5, 286, () => 'A sleeping toad. Land on its back to ride: it leaps far higher, and flattens even a brute'],
  [330, 336, () => `Hold ${kbd('down')} on a slope to slide. A slide bowls goblins over`],
  [394, 401, () => 'The Toll-Keeper bars the lantern. Branches clear his shockwaves; leave them when he lobs fire. Stomp him while his hammer is stuck'],
  [117, 122, () => 'Some walls only fire will open', 2],
  [134, 143.4, () => `Brambles give way to a dash or a thrown runestone`, 3],
  [149.5, 155, () => 'A lit lantern is where you return to'],
  [172, 175.5, () => `Stand still and hold ${kbd('down')} or ${kbd('up')} to look that way`],
  [155.5, 160, () => 'A shield soaks two hits, then breaks'],
  [161, 168, () => `Goblin crossbows shoot on sight. Duck under the bolt with ${kbd('down')}, or stomp them`],
  [203.5, 212, () => 'A shrine calls back a lost companion'],
  [221, 224, () => 'Withered vines will not hold for long'],
  [279, 284, () => 'A runestone thrown along the ground bowls through a whole gang'],
];
function updateHint() {
  if (state !== 'play' || sim.mode !== 'play') return ui.hint('');
  const p = sim.p;
  for (const d of level.doors) {
    if ((d.exit ? d.zone : 'main') === sim.zone && Math.abs(p.x - d.x) < 1.2 && Math.abs(p.y - d.y) < 1.5 && (d.exit || !sim.bonusDone[d.zone]))
      return ui.hint(`${kbd('up')} ${d.exit ? 'leave the hollow' : 'enter the hollow'}`);
  }
  if (finder && sim.zone === 'main') {      // the finder wisp: says which way the nearest hidden thing lies
    let best = null, bd = 18;
    level.pickups.forEach((k, i) => { if ((k.type === 'letter' || k.type === 'moonstone') && !sim.taken[i] && (k.zone ?? 'main') === 'main') { const d = Math.hypot(k.x - p.x, k.y - p.y); if (d < bd) { bd = d; best = k; } } });
    for (const d of level.doors) if (!d.exit && !sim.bonusDone[d.zone]) { const q = Math.hypot(d.x - p.x, d.y - p.y); if (q < bd) { bd = q; best = d; } }
    if (best && bd > 1.2) { const dx = best.x - p.x, dy = best.y - p.y; return ui.hint(`\u2726 The wisp tugs ${Math.abs(dy) > Math.abs(dx) * 1.2 ? (dy > 0 ? 'upward' : 'downward') : dx > 0 ? 'onward' : 'back the way you came'}${Math.abs(dy) > 2.5 && Math.abs(dy) <= Math.abs(dx) * 1.2 ? (dy > 0 ? ', and up' : ', and down') : ''}`); }
  }
  if (sim.zone !== 'main' || !settings.hints) return ui.hint('');
  const list = level.hints ? level.hints.map(([a, b, text]) => [a, b, () => text]) : HINTS;
  for (const [x0, x1, text, yMax] of list) if (p.x >= x0 && p.x <= x1 && (yMax === undefined || p.y < yMax)) return ui.hint(text());
  ui.hint('');
}

// ----------------------------------------------------------------- events
function handle(e) {
  view.onEvent(e, sim);
  const near = (x) => Math.max(0, 1 - Math.abs(x - sim.p.x) / 18);
  switch (e.type) {
    case 'jump': audio.sfx(e.vine ? 'vine_grab' : 'jump', { vol: 0.6, rate: sim.lead === 'mage' ? 1.18 : 1 }); break;
    case 'land': audio.sfx('land', { vol: e.hard ? 1 : 0.6 }); break;
    case 'step': audio.sfx('footstep', { vol: e.fast ? 0.4 : 0.28, alt: 1.6, rate: sim.lead === 'mage' ? 1.15 : 1, gap: 0.08 }); break;
    case 'roll': audio.sfx('dash', { vol: 0.8 }); break;
    case 'bounce': audio.sfx('bounce'); break;
    case 'mount': audio.sfx('bounce', { rate: 0.7 }); audio.sfx('pickup_shield', { vol: 0.6 }); ui.toast(`A toad to ride. ${input.name('swap')} climbs down`, 2.6); break;
    case 'mountLost': audio.sfx('hurt', { rate: 1.2 }); ui.toast('The toad bolts. Catch it before it is gone', 2.2); rumble(0.7, 180); break;
    case 'slide': audio.sfx('dash', { rate: 0.7, vol: 0.6 }); break;
    case 'skid': audio.sfx('land', { rate: 1.5, vol: 0.3, gap: 0.2 }); break;
    case 'splash': audio.sfx('land', { rate: 0.55, vol: 0.9 }); break;
    case 'stroke': audio.sfx('jump', { rate: 0.6, vol: 0.3 }); break;
    case 'lift': audio.sfx('lift', { alt: 0.8 }); break;
    case 'throw': audio.sfx('throw', { alt: 0.7, vol: e.soft ? 0.4 : 1 }); break;
    case 'itemLand': audio.sfx('land', { rate: 0.7 }); break;
    case 'itemBreak': if (e.kind === 'flask') { audio.sfx('fire_burst', { alt: 0.7, vol: near(e.x) }); rumble(0.7, 200); } else audio.sfx('stone_break', { vol: near(e.x), alt: 0.8 }); break;
    case 'bossStart': audio.music('boss'); audio.sfx('boss_roar', { alt: 0.6 }); ui.card(level.boss.name, level.boss.tag || '', 3, true); rumble(0.8, 400); break;
    case 'bossSlam': audio.sfx('boss_slam', { alt: 0.55 }); rumble(0.9, 250); break;
    case 'bossCharge': audio.sfx('roll', { rate: 0.6 }); break;
    case 'bossLob': audio.sfx('sword_swing', { rate: 0.5 }); break;
    case 'bombBurst': audio.sfx('fire_burst', { alt: 0.8, vol: 0.8 }); rumble(0.5, 120); break;
    case 'bossCrash': audio.sfx('shield_break', { rate: 0.6 }); rumble(1, 300); break;
    case 'bossHit': audio.sfx('boss_hit', { alt: 0.8 }); rumble(0.6, 150); break;
    case 'totem': audio.sfx(e.lit ? 'staff_cast' : 'bolt_hit', { rate: e.lit ? 0.7 : 1.2 }); break;
    case 'wardDown': audio.sfx('shield_break'); ui.toast('His ward is down. Strike!', 2.2); rumble(0.8, 220); break;
    case 'wardUp': audio.sfx('staff_cast', { rate: 0.6 }); break;
    case 'bossRage': audio.sfx('boss_roar', { alt: 0.6, rate: 1.2 }); ui.toast('The Bandit King is enraged!', 2.4); rumble(1, 400); break;
    case 'bossFall': audio.sfx('hero_lost', { rate: 0.6 }); slowT = 0.9; break;      // let the last blow hang in the air
    case 'bossDown': earn(3); audio.music(levelMusic()); audio.sfx('boss_down'); audio.sfx('stone_break', { alt: 1 }); ui.toast('The way is open'); break;
    case 'kill': audio.sfx(e.how === 'sword' ? 'sword_hit' : e.how === 'bolt' ? 'bolt_hit' : 'goblin_bop', { alt: 1.15, rate: 1 + Math.min(6, e.chain) * 0.09 }); rumble(0.3, 70); if (e.chain >= 2 && e.how !== 'sword' && e.how !== 'bolt') ui.float('×' + e.chain, ...view.toScreen(e.x, e.y + 1), e.chain >= 5); break;
    case 'swing': audio.sfx('sword_swing'); break;
    case 'cast': audio.sfx('staff_cast'); break;
    case 'weaponBreak': audio.sfx('weapon_break'); ui.toast(e.who === 'knight' ? 'The sword shatters' : 'The staff burns out', 1.6); break;
    case 'pickup':
      if (e.kind === 'mote') { moteStreak = time - moteAt < 0.7 ? Math.min(12, moteStreak + 1) : 0; moteAt = time; audio.sfx('mote', { rate: 2 ** (moteStreak / 12), vol: 0.55, gap: 0.03, vary: 0 }); }
      else if (e.kind === 'moonstone') { audio.sfx('moonstone'); ui.toast('A moonstone!'); recordStones(); }
      else if (e.kind === 'letter') audio.sfx('moonstone', { rate: 1.3, vol: 0.8 });
      else if (e.kind === 'coin') { audio.sfx('mote', { rate: 0.7, vol: 0.9 }); earn(1); ui.float('+1 coin', ...view.toScreen(e.x, e.y + 0.6)); }
      else if (e.kind !== 'life') audio.sfx(e.kind === 'weapon' ? 'pickup_weapon' : 'pickup_shield');
      break;
    case 'life': if (e.letters) earn(3); audio.sfx('extra_life'); ui.toast(e.letters ? 'M-O-S-S! One more life and three coins' : e.chain ? 'Eight in a row: one more life' : 'One more life'); break;
    case 'cannonIn': audio.sfx('door', { rate: 1.5, vol: 0.8 }); break;
    case 'cannonFire': audio.sfx('staff_cast', { rate: 0.7 }); audio.sfx('swap', { rate: 1.4, vol: 0.7 }); rumble(0.5, 140); break;
    case 'shieldHit': audio.sfx('shield_hit'); rumble(0.6, 140); if (settings.flashes) ui.hurtFlash(); break;
    case 'shieldBreak': if (settings.flashes) ui.hurtFlash(); rumble(0.8, 200); audio.sfx('shield_break'); ui.toast(e.who === 'knight' ? 'The shield splinters' : 'The ward bursts', 1.6); break;
    case 'heroLost': if (settings.flashes) ui.hurtFlash(); rumble(1, 260); audio.sfx('hero_lost'); audio.sfx('hurt', { rate: 0.8 }); ui.toast(`${NAMES[e.who]} is spirited away`); break;
    case 'death': audio.sfx('death'); rumble(1, 400); ui.hurtFlash(); { const at = view.toScreen(e.x, e.y + 1); setTimeout(() => { if (sim.mode === 'dead') ui.iris(false, at[0], at[1]); }, 750); } break;
    case 'respawn': audio.music(levelMusic()); setTimeout(() => ui.iris(true, ...view.toScreen(sim.p.x, sim.p.y + 1)), 100); break;
    case 'alert': ui.float('!', ...view.toScreen(e.x, e.y + 0.6)); audio.sfx('goblin_alert', { alt: 1.7, vol: 0.6, gap: 0.2 }); break;
    case 'crumbStart': audio.sfx('vine_snap', { vol: 0.5, rate: 1.3 }); break;
    case 'crumble': audio.sfx('stone_break', { vol: near(e.x) * 0.8, alt: 1.2 }); break;
    case 'hop': audio.sfx('bounce', { vol: near(e.x) * 0.5, rate: 0.8, gap: 0.15 }); break;
    case 'lunge': audio.sfx('dash', { vol: near(e.x) }); break;
    case 'summon': audio.sfx('goblin_alert', { alt: 1.4 }); break;
    case 'block': audio.sfx('shield_hit', { rate: 1.3 }); ui.float(e.why === 'ward' ? 'Warded' : e.why === 'helm' ? 'His helm holds' : 'Blocked', ...view.toScreen(e.x, e.y + 0.8)); break;
    case 'thud': audio.sfx('land', { rate: 0.6 }); ui.toast('Solid rock. It wants something stronger', 1.8); break;
    case 'gameover': audio.music('gameover', false); resultsT = 1.2; ui.iris(true); break;
    case 'checkpoint': audio.sfx('checkpoint'); ui.toast('Lantern lit'); break;
    case 'freed': audio.sfx('hero_freed'); ui.toast(`${NAMES[e.who]} returns`); break;
    case 'vineGrab': audio.sfx('vine_grab'); break;
    case 'vineSnap': audio.sfx('vine_snap'); break;
    case 'brambleBreak': audio.sfx('bramble_break'); break;
    case 'spit': audio.sfx('crossbow', { vol: near(e.x), alt: 1.5 }); break;
    case 'shotHit': audio.sfx('bolt_hit', { vol: 0.5 * near(e.x) }); break;
    case 'deflect': audio.sfx('shield_hit', { rate: 1.4 }); break;
    case 'swap': audio.sfx('swap', { rate: e.who === 'mage' ? 1.2 : 0.9 }); break;
    case 'enterBonus': audio.sfx('door'); audio.music('bonus'); ui.toast('A hidden hollow!'); break;
    case 'exitBonus': audio.sfx('door'); audio.music(levelMusic()); if (e.why === 'time') ui.toast('Too slow, this time'); else if (e.why === 'fall') ui.toast('Dropped out of the hollow'); break;
    case 'doorShut': ui.toast('This hollow is spent', 1.6); break;
    case 'bonusClear': audio.sfx('bonus_clear'); earn(2); ui.toast('Hollow cleared: two coins', 2); break;
    case 'draught': audio.sfx('shield_hit', { rate: 0.8 }); ui.toast(e.left ? `The draught holds: ${e.left} left` : 'The draught is spent', 1.4); break;
    case 'feather': audio.sfx('hero_freed', { rate: 1.3 }); ui.toast('The feather charm lifts you out', 2); break;
    case 'whistle': audio.sfx('hero_freed'); ui.toast(`${NAMES[e.who]} comes back to the whistle`, 2); break;
    case 'tick': audio.sfx('timer_tick'); break;
    case 'complete': audio.music('complete', false); recordWin(); resultsT = 4.2; break;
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
  out.autoRun = settings.autoRun;
  return out;
}

// ------------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt;
  const st = input.poll(), p = input.capturing ? {} : input.menu(st, dt);
  const anyPress = input.takeAnyPress();
  if (anyPress) audio.unlock();
  if (state === 'gate' && anyPress) { ui.gate(''); state = 'intro'; introT = 0; input.settle(); }
  else if (state === 'intro') updateIntro(dt, anyPress);

  if (ui.menuOpen) ui.nav(p);
  else if (state === 'map') updateMap(p);
  else if (state === 'shop') updateShop(p);
  else if (state === 'play') {
    if (p.pause && sim.mode === 'play') pauseMenu();
    else if (!debug.freeze) {
      // One button steps the camera in and out without opening the menu.
      if (st.view && !viewHeld) { const zs = ['close', 'normal', 'far']; settings.zoom = zs[(zs.indexOf(settings.zoom) + 1) % 3]; save(); applyDisplay(); ui.toast('Camera: ' + settings.zoom, 1.2); audio.sfx('menu_move'); }
      viewHeld = !!st.view;
      const gi = gameInput(st);
      slowT = Math.max(0, slowT - dt);
      acc += dt * (slowT > 0 ? 0.3 : 1);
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
  const staged = state === 'intro' || state === 'gate';
  if (state !== 'map' && state !== 'shop') view.draw(sim, sim.hitstop > 0 || state !== 'play' ? 1 : acc / DT, state === 'paused' ? 0 : dt, time, { title: state === 'title' || state === 'starting' || staged, intro: staged ? introScene(state === 'gate' ? 0 : introT) : null });
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && sim.mode === 'play') pauseMenu(); last = performance.now(); });
document.addEventListener('fullscreenchange', () => { view.resize(); ui.refresh(); });
addEventListener('pointerdown', () => { audio.unlock(); if (state === 'gate') { ui.gate(''); state = 'intro'; introT = 0; } else if (state === 'intro' && introT > 0.5) introT = INTRO_END; });
view.setDim(0);

if (settings.intro) { state = 'gate'; ui.gate('Press any key'); } else titleMenu();
requestAnimationFrame(frame);

// Hooks for testing from the console without the real-time loop.
window.mosswake = {
  debug, view, rigInfo,
  get level() { return level; },
  go(id) { stop = STOPS.find((q) => q.id === id) || STOPS[0]; begin(); },
  get sim() { return sim; }, get state() { return state; }, get progress() { return progress; },
  begin, titleMenu, resultsMenu, openMap,
  warp(x, y) { Object.assign(sim.p, { x, y, px: x, py: y, vx: 0, vy: 0, safeX: x, safeY: y, vine: -1 }); view.cam.snap = true; },
  step(n = 1, inp = {}) { for (let i = 0; i < n; i++) { step(sim, inp); for (const e of sim.events) handle(e); sim.events.length = 0; } },
  draw(dt = 1 / 60) { time += dt; ui.hud(sim, settings); updateHint(); view.draw(sim, 1, dt, time, { title: state === 'title' }); },
};
