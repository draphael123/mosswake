// Everything drawn over the 3D view: HUD, menus, intro cards, hints.

export function createUI(root, onSound) {
  root.innerHTML = `
    <div id="hud" class="hidden">
      <div class="chip knight" data-k="knight"><i></i>Corwin</div>
      <div class="chip mage" data-k="mage"><i></i>Tansy</div>
      <div class="stat" data-k="weapon"></div>
      <div class="stat" data-k="shield"></div>
      <div class="spacer"></div>
      <div class="stat" data-k="time"></div>
      <div class="stat stones" data-k="stones"></div>
      <div class="stat">✦ <b data-k="motes">0</b></div>
      <div class="stat">♥ <b data-k="lives">3</b></div>
    </div>
    <div id="bonus" class="hidden"></div>
    <div id="toast"></div>
    <div id="hint" class="hidden"></div>
    <div id="shade" class="hidden"></div>
    <div id="card"></div>
    <div id="skip" class="hidden"></div>
    <div id="menu" class="hidden"></div>
    <div id="fade"></div>`;
  const $ = (id) => root.querySelector('#' + id), k = (name) => root.querySelector(`[data-k="${name}"]`);
  const el = { hud: $('hud'), bonus: $('bonus'), toast: $('toast'), hint: $('hint'), shade: $('shade'), card: $('card'), skip: $('skip'), menu: $('menu'), fade: $('fade') };
  let menuDef = null, sel = 0, toastT = 0, lastHud = '';
  const show = (node, on) => node.classList.toggle('hidden', !on);
  const pips = (n, max) => `<span class="pips">${'▮'.repeat(n)}<span class="off">${'▮'.repeat(max - n)}</span></span>`;

  function hud(s, o = {}) {
    const secs = o.timer ? Math.floor(s.time) : -1;
    const key = [secs, s.lead, s.partner, s.weapon, s.shield, s.motes, s.lives, s.stones.join(), s.bonus ? Math.ceil(s.bonus.timer) + ':' + s.bonus.got + s.bonus.clear : ''].join('|');
    if (key === lastHud) return;
    lastHud = key;
    for (const who of ['knight', 'mage']) {
      const c = k(who); c.classList.toggle('lead', s.lead === who); c.classList.toggle('lost', s.lead !== who && !s.partner);
    }
    k('weapon').innerHTML = s.weapon ? `${s.lead === 'knight' ? 'Sword' : 'Staff'} ${pips(s.weapon, 2)}` : '';
    k('shield').innerHTML = s.shield ? `${s.lead === 'knight' ? 'Shield' : 'Ward'} ${pips(s.shield, 2)}` : '';
    k('stones').innerHTML = s.stones.map((on) => `<span class="${on ? 'on' : ''}">☾</span>`).join('');
    k('motes').textContent = s.motes; k('lives').textContent = Number.isFinite(s.lives) ? s.lives : '∞';
    k('time').textContent = secs < 0 ? '' : `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    show(el.bonus, !!s.bonus);
    if (s.bonus) el.bonus.innerHTML = s.bonus.clear ? 'Hollow cleared! <b>Take the moonstone</b>' : `Gather every mote &nbsp; <b>${s.bonus.got} / ${s.bonus.total}</b> &nbsp; · &nbsp; <b>${Math.max(0, Math.ceil(s.bonus.timer))}</b>s`;
  }

  function drawMenu() {
    const d = menuDef;
    el.menu.innerHTML = `${d.big ? `<h1>${d.title}</h1>` : `<h2>${d.title}</h2>`}${d.sub ? `<p class="sub">${d.sub}</p>` : ''}${d.body ? `<div class="body">${d.body}</div>` : ''}
      <div class="items">${d.items.map((it, i) => `<button class="item${i === sel ? ' sel' : ''}" data-i="${i}"><span>${it.label}</span>${it.value ? `<span>${it.value()}</span>` : ''}</button>`).join('')}</div>
      ${d.foot ? `<div class="foot">${d.foot}</div>` : ''}`;
    const s = el.menu.querySelector('.item.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }
  el.menu.addEventListener('mousemove', (e) => { const b = e.target.closest('.item'); if (b && menuDef && +b.dataset.i !== sel) { sel = +b.dataset.i; drawMenu(); } });
  el.menu.addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b && menuDef) { sel = +b.dataset.i; act('act'); } });
  function act(kind) {
    const it = menuDef.items[sel]; if (!it) return;
    const fn = it[kind] || (kind !== 'act' ? null : null);
    if (!fn) return false;
    onSound(kind === 'act' ? 'menu_select' : 'menu_move');
    const before = menuDef; fn();
    if (menuDef === before) drawMenu();
    return true;
  }

  return {
    hud, showHud: (on) => show(el.hud, on),
    menu(def) { menuDef = def; sel = def.start || 0; el.menu.classList.toggle('top', !!def.top); show(el.menu, true); show(el.shade, !def.clear); drawMenu(); },
    closeMenu() { menuDef = null; show(el.menu, false); show(el.shade, false); },
    get menuOpen() { return !!menuDef; },
    refresh() { if (menuDef) drawMenu(); },
    nav(p) {
      if (!menuDef) return;
      const n = menuDef.items.length;
      if (p.up) { sel = (sel + n - 1) % n; onSound('menu_move'); drawMenu(); }
      if (p.down) { sel = (sel + 1) % n; onSound('menu_move'); drawMenu(); }
      if (p.left) act('left');
      if (p.right) act('right');
      if (p.confirm) act('act');
      else if ((p.back || p.pause) && menuDef.back) { onSound('menu_back'); menuDef.back(); }
    },
    toast(text, seconds = 2.6) { el.toast.textContent = text; el.toast.classList.add('on'); toastT = seconds; },
    hint(html) { show(el.hint, !!html); if (html && el.hint.dataset.t !== html) { el.hint.dataset.t = html; el.hint.innerHTML = html; } },
    card(text) { el.card.textContent = text || el.card.textContent; el.card.classList.toggle('on', !!text); show(el.shade, !!text || !!menuDef); },
    skip(text) { show(el.skip, !!text); el.skip.textContent = text || ''; },
    fade(on) { el.fade.classList.toggle('on', on); },
    update(dt) { if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on'); },
  };
}
