// Music and effects. Files are listed in assets/audio/manifest.json; any effect
// with no file falls back to a small synthesised cue so nothing is ever silent.

const BASE = 'assets/audio/';

export function createAudio(settings) {
  let ctx = null, out = null, sfxGain = null, manifest = { music: {}, sfx: {} };
  const buffers = {}, lastPlayed = {}, tracks = {};
  let current = null, unlocked = false;

  const ready = fetch(BASE + 'manifest.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : manifest)).then((m) => { manifest = { music: m.music || {}, sfx: m.sfx || {} }; })
    .catch(() => {});

  const master = () => ((settings.master ?? 10) / 10) ** 1.4;
  const musicVol = () => (settings.music / 10) ** 1.6 * 0.6 * master();
  const sfxVol = () => (settings.sfx / 10) ** 1.6 * master();

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      out = ctx.createGain(); out.connect(ctx.destination);
      sfxGain = ctx.createGain(); sfxGain.gain.value = sfxVol(); sfxGain.connect(out);
    } catch { ctx = null; }
    ready.then(() => {
      if (!ctx) return;
      for (const name in manifest.sfx) {
        buffers[name] = [];
        for (const file of manifest.sfx[name]) {
          fetch(BASE + file).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => buffers[name].push(buf)).catch(() => {});
        }
      }
      if (current) { const want = current; current = null; music(want.name, want.loop); }
    });
  }

  // name -> [waveform, start Hz, end Hz, seconds, gain, noise?]
  const SYNTH = {
    jump: ['square', 300, 620, 0.12, 0.12], land: ['sine', 130, 60, 0.1, 0.25], roll: ['sawtooth', 160, 90, 0.18, 0.1], stomp: ['square', 220, 90, 0.12, 0.2],
    bounce: ['sine', 220, 760, 0.22, 0.25], hurt: ['sawtooth', 320, 90, 0.3, 0.2], death: ['sawtooth', 300, 50, 0.9, 0.2], sword_swing: ['sawtooth', 900, 240, 0.1, 0.08],
    sword_hit: ['square', 500, 140, 0.12, 0.2], weapon_break: ['square', 900, 120, 0.3, 0.16], staff_cast: ['sine', 500, 1300, 0.2, 0.2], bolt_hit: ['sine', 1100, 300, 0.15, 0.2],
    shield_hit: ['triangle', 420, 200, 0.16, 0.25], shield_break: ['triangle', 520, 90, 0.4, 0.25], pickup_weapon: ['triangle', 520, 1040, 0.25, 0.2], pickup_shield: ['triangle', 420, 840, 0.25, 0.2],
    mote: ['sine', 1250, 1700, 0.07, 0.1], moonstone: ['sine', 660, 1980, 0.7, 0.22], extra_life: ['triangle', 520, 1560, 0.6, 0.22], swap: ['sine', 420, 700, 0.12, 0.14],
    hero_lost: ['sine', 700, 180, 0.7, 0.2], hero_freed: ['sine', 300, 1200, 0.7, 0.2], checkpoint: ['triangle', 392, 784, 0.5, 0.22], vine_grab: ['sawtooth', 180, 140, 0.07, 0.12],
    vine_snap: ['sawtooth', 240, 60, 0.25, 0.18], bramble_break: ['sawtooth', 200, 50, 0.3, 0.2], spit: ['square', 240, 120, 0.12, 0.1], door: ['sine', 200, 420, 0.5, 0.2],
    bonus_clear: ['triangle', 660, 1320, 0.6, 0.22], timer_tick: ['square', 880, 880, 0.05, 0.1], menu_move: ['sine', 660, 700, 0.05, 0.1], menu_select: ['sine', 660, 990, 0.12, 0.14],
    menu_back: ['sine', 500, 330, 0.1, 0.12], pause: ['sine', 440, 330, 0.14, 0.14],
  };
  function synth(name, vol, rate) {
    const s = SYNTH[name]; if (!s) return;
    const [type, f0, f1, dur, gain] = s, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0 * rate, t); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1 * rate), t + dur);
    g.gain.setValueAtTime(gain * vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(sfxGain); o.start(t); o.stop(t + dur + 0.02);
  }

  // Newer, better-fitting effects fall back to the older sound they replace until their files exist.
  const ALIAS = { goblin_bop: 'hurt', goblin_alert: 'menu_move', crossbow: 'sword_swing', footstep: 'land', dash: 'roll', lift: 'vine_grab', throw: 'sword_swing', fire_burst: 'shield_break',
    stone_break: 'bramble_break', boss_roar: 'death', boss_slam: 'bramble_break', boss_hit: 'sword_hit', boss_down: 'bonus_clear', wipe: 'swap', map_move: 'menu_move' };
  function sfx(name, o = {}) {
    if (!ctx || settings.sfx <= 0) return;
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    if (now - (lastPlayed[name] || 0) < (o.gap ?? 0.04)) return;
    lastPlayed[name] = now;
    const own = buffers[name] && buffers[name].length, list = own ? buffers[name] : buffers[ALIAS[name]], rate = (own ? 1 : o.alt ?? 1) * (o.rate ?? 1), vol = o.vol ?? 1;
    if (!list || !list.length) return synth(SYNTH[name] ? name : ALIAS[name], vol, rate);
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = list[Math.floor(Math.random() * list.length)]; src.playbackRate.value = rate * (1 + (Math.random() - 0.5) * (o.vary ?? 0.06));
    g.gain.value = vol; src.connect(g).connect(sfxGain); src.start();
  }

  // Music uses streaming <audio> elements so big files never block the game.
  function music(name, loop = true) {
    if (current && current.name === name) return;
    if (unlocked && name && !manifest.music[name]) return;          // no such track: keep what is playing
    const old = current;
    current = { name, loop, el: null, vol: 0 };
    if (old && old.el) fadeOut(old);
    if (!unlocked || !name) return;
    const file = manifest.music[name];
    if (!file) return;
    const el = tracks[name] || (tracks[name] = new Audio(BASE + file));
    for (let i = fading.length - 1; i >= 0; i--) if (fading[i].el === el) fading.splice(i, 1);
    el.loop = loop; el.volume = 0; try { el.currentTime = 0; } catch { /* not seekable yet */ }
    current.el = el;
    el.play().catch(() => {});
  }
  const fading = [];
  function fadeOut(tr) { fading.push(tr); }
  function update(dt) {
    if (current && current.el) { current.vol = Math.min(1, current.vol + dt / (current.loop ? 1.5 : 0.05)); current.el.volume = Math.min(1, current.vol * musicVol() * (current.duck ?? 1)); }
    for (let i = fading.length - 1; i >= 0; i--) {
      const f = fading[i]; f.vol -= dt / 0.8;
      if (f.vol <= 0) { f.el.pause(); fading.splice(i, 1); } else f.el.volume = Math.min(1, f.vol * musicVol());
    }
  }
  return {
    unlock, sfx, music, update,
    duck(k) { if (current) current.duck = k; },
    applyVolumes() { if (sfxGain) sfxGain.gain.value = sfxVol(); },
    hasMusic: (name) => !!manifest.music[name],
    get hasFiles() { return Object.keys(manifest.sfx).length > 0; },
  };
}
