// Everything drawn over the 3D view: HUD, menus, the world map, hints.

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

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
    <div id="boss" class="hidden"></div>
    <div id="toast"></div>
    <div id="hint" class="hidden"></div>
    <div id="shade" class="hidden"></div>
    <div id="map" class="hidden"></div>
    <div id="menu" class="hidden"></div>
    <div id="floats"></div>
    <div id="flash"></div>
    <div id="iris"></div>
    <div id="gate" class="hidden"><i></i><span></span></div>
    <div id="fade"></div>`;
  const $ = (id) => root.querySelector('#' + id), k = (name) => root.querySelector(`[data-k="${name}"]`);
  const el = { hud: $('hud'), bonus: $('bonus'), boss: $('boss'), toast: $('toast'), hint: $('hint'), shade: $('shade'), map: $('map'), menu: $('menu'), fade: $('fade') };
  let menuDef = null, sel = 0, toastT = 0, lastHud = '', irisR = 1, irisTo = 1, irisAt = [50, 50];
  const bump = (node, text) => { if (node.textContent === String(text)) return; node.textContent = text; node.classList.remove('bump'); void node.offsetWidth; node.classList.add('bump'); };
  const show = (node, on) => node.classList.toggle('hidden', !on);
  const pips = (n, max) => `<span class="pips">${'▮'.repeat(n)}<span class="off">${'▮'.repeat(max - n)}</span></span>`;
  const clock = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

  function hud(s, o = {}) {
    const secs = o.timer ? Math.floor(s.time) : -1;
    const key = [secs, s.lead, s.partner, s.weapon, s.shield, s.motes, s.lives, s.stones.join(), s.held, s.boss ? s.boss.active + ':' + s.boss.hp + s.boss.alive : '', s.bonus ? Math.ceil(s.bonus.timer) + ':' + s.bonus.got + s.bonus.clear : ''].join('|');
    if (key === lastHud) return;
    lastHud = key;
    for (const who of ['knight', 'mage']) {
      const c = k(who); c.classList.toggle('lead', s.lead === who); c.classList.toggle('lost', s.lead !== who && !s.partner);
    }
    k('weapon').innerHTML = s.weapon ? `${s.lead === 'knight' ? 'Sword' : 'Staff'} ${pips(s.weapon, 2)}` : '';
    k('shield').innerHTML = s.shield ? `${s.lead === 'knight' ? 'Shield' : 'Ward'} ${pips(s.shield, 2)}` : '';
    k('stones').innerHTML = s.stones.map((on) => `<span class="${on ? 'on' : ''}">☾</span>`).join('');
    bump(k('motes'), s.motes); bump(k('lives'), Number.isFinite(s.lives) ? s.lives : '∞');
    k('time').textContent = secs < 0 ? '' : clock(secs);
    const fight = s.boss && s.boss.active && s.boss.alive;
    show(el.boss, !!fight);
    if (fight) el.boss.innerHTML = `${s.level.boss.name} &nbsp; <b>${'◆'.repeat(Math.max(0, s.boss.hp))}</b><span class="off">${'◆'.repeat(s.boss.max - Math.max(0, s.boss.hp))}</span>`;
    show(el.bonus, !!s.bonus);
    if (s.bonus) el.bonus.innerHTML = s.bonus.clear ? 'Hollow cleared! <b>Take the moonstone</b>' : `Gather every mote &nbsp; <b>${s.bonus.got} / ${s.bonus.total}</b> &nbsp; · &nbsp; <b>${Math.max(0, Math.ceil(s.bonus.timer))}</b>s`;
  }

  function drawMenu() {
    const d = menuDef;
    const head = d.logo
      ? `<div class="logo${d.drop ? ' drop' : ''}"><span>${[...'Mosswake'].map((ch, i) => `<b style="animation-delay:${(i * 0.07).toFixed(2)}s">${ch}</b>`).join('')}</span><i></i><em>${d.sub || ''}</em></div>`
      : `<h2>${d.title}</h2>${d.sub ? `<p class="sub">${d.sub}</p>` : ''}`;
    el.menu.innerHTML = `${head}${d.body ? `<div class="body">${d.body}</div>` : ''}
      <div class="items">${d.items.map((it, i) => `<button class="item${i === sel ? ' sel' : ''}" data-i="${i}"><span>${it.label}</span>${it.value ? `<span>${it.value()}</span>` : ''}</button>`).join('')}</div>
      ${d.foot ? `<div class="foot">${d.foot}</div>` : ''}`;
    const s = el.menu.querySelector('.item.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }
  el.menu.addEventListener('mousemove', (e) => { const b = e.target.closest('.item'); if (b && menuDef && +b.dataset.i !== sel) { sel = +b.dataset.i; drawMenu(); } });
  el.menu.addEventListener('click', (e) => { const b = e.target.closest('.item'); if (b && menuDef) { sel = +b.dataset.i; act('act'); } });
  function act(kind) {
    const fn = menuDef.items[sel]?.[kind];
    if (!fn) return;
    onSound(kind === 'act' ? 'menu_select' : 'menu_move');
    const before = menuDef; fn();
    if (menuDef === before) drawMenu();
  }

  // ------------------------------------------------------------ world map
  // An inked map: a road of lanterns through the trees. Lit lanterns are levels
  // finished; the party stands at the selected one.
  let mapDef = null, mapClick = null;
  function drawMap() {
    const d = mapDef, r = rng(77), W = 1600, H = 900;
    const pts = d.nodes.map((n) => [n.x, n.y]);
    let road = `M ${pts[0][0] - 190} ${pts[0][1] + 60} Q ${pts[0][0] - 80} ${pts[0][1] + 40} ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; road += ` C ${ax + 110} ${ay - 70}, ${bx - 120} ${by + 80}, ${bx} ${by}`; }
    const nearRoad = (x, y) => pts.some(([px, py], i) => { const q = pts[i + 1] || [px, py]; for (let t = 0; t <= 1; t += 0.2) if (Math.hypot(x - (px + (q[0] - px) * t), y - (py + (q[1] - py) * t)) < 85) return true; return false; });
    let trees = '';
    for (let i = 0; i < 260; i++) {
      const x = r() * W, y = 70 + r() * (H - 110), s = 14 + r() * 22;
      if (nearRoad(x, y)) continue;
      const g = 40 + Math.floor(r() * 50);
      trees += `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" opacity="${(0.5 + (y / H) * 0.5).toFixed(2)}"><rect x="-2" y="${(s * 0.3).toFixed(0)}" width="4" height="${(s * 0.7).toFixed(0)}" fill="#2a1d14"/><circle r="${s.toFixed(0)}" fill="rgb(${Math.floor(g * 0.45)},${g + 50},${Math.floor(g * 0.7)})"/><circle cx="${(-s * 0.3).toFixed(0)}" cy="${(-s * 0.3).toFixed(0)}" r="${(s * 0.5).toFixed(0)}" fill="rgba(190,230,150,0.18)"/></g>`;
    }
    const nodes = d.nodes.map((n, i) => {
      const lit = n.state === 'lit', open = n.state === 'open';
      return `<g class="node ${n.state}${i === d.at ? ' at' : ''}" data-i="${i}" transform="translate(${n.x} ${n.y})">
        ${lit ? '<circle r="70" fill="url(#lamp)"/>' : ''}
        <circle r="30" fill="${lit ? '#ffd76a' : open ? '#24443a' : '#18241f'}" stroke="${lit ? '#fff3c4' : open ? '#e2c26a' : '#4a5a52'}" stroke-width="5"/>
        <path d="M -9 -12 h 18 l 4 22 h -26 z M -5 -18 h 10 v 6 h -10 z" fill="${lit ? '#7a4a10' : open ? '#e2c26a' : '#4a5a52'}"/>
        <text y="66" text-anchor="middle">${n.name}</text>
      </g>`;
    }).join('');
    const at = d.nodes[d.at];
    el.map.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="land" cx="45%" cy="55%" r="75%"><stop offset="0" stop-color="#2f5a47"/><stop offset="0.6" stop-color="#17352b"/><stop offset="1" stop-color="#08130f"/></radialGradient>
        <radialGradient id="lamp"><stop offset="0" stop-color="rgba(255,215,106,0.75)"/><stop offset="1" stop-color="rgba(255,215,106,0)"/></radialGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#land)"/>
      <path d="M -20 250 C 300 330, 420 120, 760 210 S 1250 520, 1640 430" fill="none" stroke="#3f8f95" stroke-width="26" opacity="0.45" stroke-linecap="round"/>
      <path d="M -20 250 C 300 330, 420 120, 760 210 S 1250 520, 1640 430" fill="none" stroke="#a8e6e0" stroke-width="3" opacity="0.35" stroke-dasharray="30 40"/>
      ${trees}
      <path d="${road}" fill="none" stroke="#0a1511" stroke-width="20" stroke-linecap="round" opacity="0.6"/>
      <path d="${road}" fill="none" stroke="#c9a868" stroke-width="9" stroke-linecap="round" stroke-dasharray="2 22"/>
      ${nodes}
      <g class="party" transform="translate(${at.x} ${at.y - 44})">
        <g class="bobA"><circle cx="-14" cy="-10" r="13" fill="#b9c5d6" stroke="#3c4657" stroke-width="3"/><rect x="-24" y="-13" width="16" height="5" fill="#14171d"/><path d="M -14 -23 l -12 -12 l 14 4 z" fill="#c8452f"/></g>
        <g class="bobB"><circle cx="15" cy="-8" r="11" fill="#f0c9a0"/><path d="M 0 -14 h 30 l -8 -4 l -4 -24 l -10 22 z" fill="#333789" stroke="#e3bb4e" stroke-width="2"/></g>
      </g>
    </svg>
    <div class="maphead"><b>The Mosswake</b><span>${d.percent}% of the forest relit</span></div>
    <div class="mapinfo"><h3>${at.name}</h3><p>${at.info}</p><p class="keys">${d.foot}</p></div>`;
  }
  el.map.addEventListener('click', (e) => { const n = e.target.closest('.node'); if (n && mapClick) mapClick(+n.dataset.i); });

  return {
    hud, showHud: (on) => show(el.hud, on), clock,
    menu(def) { menuDef = def; sel = def.start || 0; el.menu.className = [def.top ? 'top' : '', def.side ? 'side' : ''].join(' '); show(el.menu, true); show(el.shade, !def.clear); drawMenu(); },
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
    map(def, onClick) { mapDef = def; mapClick = onClick; show(el.map, !!def); if (def) drawMap(); },
    toast(text, seconds = 2.6) { el.toast.textContent = text; el.toast.classList.add('on'); toastT = seconds; },
    hint(html) { show(el.hint, !!html); if (html && el.hint.dataset.t !== html) { el.hint.dataset.t = html; el.hint.innerHTML = html; } },
    fade(on) { el.fade.classList.toggle('on', on); },
    gate(text) { const g = $('gate'); g.classList.toggle('hidden', !text); g.querySelector('span').textContent = text || ''; },
    // A number that pops at a spot on screen and drifts up.
    float(text, fx, fy, big) { const d = document.createElement('div'); d.className = 'float' + (big ? ' big' : ''); d.textContent = text; d.style.left = (fx * 100).toFixed(1) + '%'; d.style.top = (fy * 100).toFixed(1) + '%'; $('floats').appendChild(d); setTimeout(() => d.remove(), 900); },
    hurtFlash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); },
    // A circle that closes on a spot and opens again, for going in and out of a level.
    iris(open, fx = 0.5, fy = 0.5) { irisTo = open ? 1 : 0; irisAt = [fx * 100, fy * 100]; },
    get irisShut() { return irisR <= 0; },
    update(dt) {
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on');
      if (irisR !== irisTo) {
        irisR += Math.sign(irisTo - irisR) * Math.min(Math.abs(irisTo - irisR), dt * 2.3);
        const node = $('iris'), rad = Math.pow(irisR, 1.7) * 125;
        node.style.display = irisR >= 1 ? 'none' : 'block';
        node.style.background = `radial-gradient(circle at ${irisAt[0].toFixed(1)}% ${irisAt[1].toFixed(1)}%, rgba(5,9,8,0) ${rad.toFixed(2)}cqw, #050908 ${(rad + 0.35).toFixed(2)}cqw)`;
      }
    },
  };
}
