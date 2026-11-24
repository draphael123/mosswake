// Keyboard and gamepad, both remappable. The game asks for actions, never keys.

export const ACTIONS = ['left', 'right', 'up', 'down', 'jump', 'roll', 'attack', 'swap', 'view', 'pause'];
export const ACTION_LABELS = { left: 'Move left', right: 'Move right', up: 'Up / enter door', down: 'Down / drop', jump: 'Jump', roll: 'Run / dash / lift', attack: 'Attack', swap: 'Swap hero', view: 'Camera distance', pause: 'Pause' };
export const DEFAULT_KEYS = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  jump: ['Space', 'KeyZ'], roll: ['ShiftLeft', 'KeyX'], attack: ['KeyC', 'KeyJ'], swap: ['KeyV', 'KeyK'], view: ['KeyB', 'KeyQ'], pause: ['Escape', 'KeyP'],
};
export const DEFAULT_PAD = { left: 14, right: 15, up: 12, down: 13, jump: 0, roll: 2, attack: 1, swap: 3, view: 8, pause: 9 };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L-stick', 'R-stick', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Home'];
const KEY_NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', Escape: 'Esc', Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab' };

export const keyName = (code) => KEY_NAMES[code] || (code || '').replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ') || '—';
export const padName = (b) => PAD_NAMES[b] || `Button ${b}`;

export function createInput(bindings) {
  const down = new Set(), fresh = new Set();   // fresh: pressed since the last poll, so a tap shorter than a frame still counts
  let capture = null, lastDevice = 'keyboard', anyPress = false;
  const padPrev = [];
  const repeat = {};

  addEventListener('keydown', (e) => {
    if (capture && capture.kind === 'key') { e.preventDefault(); const c = capture; capture = null; c.done(e.code === 'Escape' ? null : e.code); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) { down.add(e.code); fresh.add(e.code); anyPress = true; lastDevice = 'keyboard'; }
  });
  addEventListener('keyup', (e) => down.delete(e.code));
  addEventListener('blur', () => { down.clear(); fresh.clear(); });

  function pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of list) if (g && g.connected) return g;
    return null;
  }

  // One snapshot of every action. Call once per frame.
  function poll() {
    const st = {}, g = pad();
    const on = (c) => down.has(c) || fresh.has(c);
    for (const a of ACTIONS) st[a] = bindings.keys[a].some(on);
    if (g) {
      const btn = (i) => !!(g.buttons[i] && g.buttons[i].pressed);
      for (let i = 0; i < g.buttons.length; i++) {
        const now = btn(i);
        if (now && !padPrev[i]) {
          anyPress = true; lastDevice = 'gamepad';
          if (capture && capture.kind === 'pad') { const c = capture; capture = null; c.done(i); }
        }
        padPrev[i] = now;
      }
      for (const a of ACTIONS) if (btn(bindings.pad[a])) st[a] = true;
      const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
      if (ax < -0.45) st.left = true; if (ax > 0.45) st.right = true;
      if (ay < -0.6) st.up = true; if (ay > 0.6) st.down = true;
      if (Math.abs(ax) > 0.45 || Math.abs(ay) > 0.6) lastDevice = 'gamepad';
    }
    st.confirm = st.jump || on('Enter') || on('NumpadEnter');
    st.back = st.roll || on('Escape') || on('Backspace');
    fresh.clear();
    return st;
  }

  // Edge-triggered menu navigation with key repeat for held directions.
  function menu(st, dt) {
    const out = {};
    for (const k of ['up', 'down', 'left', 'right', 'confirm', 'back', 'pause']) {
      const r = repeat[k] || (repeat[k] = { held: false, t: 0 });
      if (!st[k]) { r.held = false; continue; }
      if (!r.held) { r.held = true; r.t = 0.38; out[k] = true; }
      else if (k !== 'confirm' && k !== 'back' && k !== 'pause') { r.t -= dt; if (r.t <= 0) { r.t = 0.11; out[k] = true; } }
    }
    return out;
  }
  // Swallow whatever is held now so it does not fire as a fresh press in the next screen.
  function settle() { for (const k in repeat) repeat[k].held = true; }

  return {
    poll, menu, settle,
    capture(kind, done) { capture = { kind, done }; },
    cancelCapture() { capture = null; },
    get capturing() { return !!capture; },
    get device() { return lastDevice; },
    takeAnyPress() { const a = anyPress; anyPress = false; return a; },
    name(action) { return lastDevice === 'gamepad' ? padName(bindings.pad[action]) : keyName(bindings.keys[action][0]); },
    rebindKey(action, code) {
      for (const a of ACTIONS) bindings.keys[a] = bindings.keys[a].filter((c) => c !== code);
      bindings.keys[action] = [code, ...bindings.keys[action].slice(1)];
      for (const a of ACTIONS) if (!bindings.keys[a].length) bindings.keys[a] = [];
    },
    rebindPad(action, button) {
      for (const a of ACTIONS) if (bindings.pad[a] === button && a !== action) bindings.pad[a] = bindings.pad[action];
      bindings.pad[action] = button;
    },
  };
}
