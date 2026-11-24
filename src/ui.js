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
      <div class="stat"><i class="ic mote"></i><b data-k="motes">0</b></div>
      <div class="stat"><i class="ic heart"></i><b data-k="lives">3</b></div>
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
  // The map is drawn as an inked chart on old paper: each stop has its own little picture.
  const ICONS = [
    '<path d="M0 -22 L14 2 H5 L16 16 H-16 L-5 2 H-14 Z M-3 16 h6 v8 h-6 z"/>',                                   // forest: a fir
    '<path d="M0 -20 L20 18 H6 L0 2 L-6 18 H-20 Z M0 -20 v-8 h9 l-3 4 l3 4 h-9"/>',                              // camp: a tent with a pennant
    '<path d="M-7 22 V2 C-22 2 -24 -18 -8 -20 C-4 -30 12 -28 12 -18 C26 -16 22 2 7 2 V22 Z"/><circle cx="0" cy="12" r="4" fill="#2a1c10"/>',   // the hollow oak
    '<path d="M-16 20 C-14 -6 -12 -14 -10 -22 M-4 20 C-3 0 -1 -14 2 -24 M8 20 C9 2 12 -8 15 -18" fill="none" stroke-width="4" stroke-linecap="round"/><ellipse cx="-10" cy="-20" rx="3" ry="6"/><ellipse cx="2" cy="-22" rx="3" ry="6"/><ellipse cx="15" cy="-16" rx="3" ry="6"/>',  // reeds
    '<path d="M-14 22 V-10 h-4 v-10 h6 v5 h5 v-5 h6 v5 h5 v-5 h6 v10 h-4 V22 Z"/><path d="M-4 22 v-10 a4 4 0 0 1 8 0 v10 z" fill="#2a1c10"/>',  // the keep
  ];
  function drawMap() {
    const d = mapDef, r = rng(77), W = 1600, H = 900;
    const pts = d.nodes.map((n) => [n.x, n.y]);
    let road = `M ${pts[0][0] - 190} ${pts[0][1] + 60} Q ${pts[0][0] - 80} ${pts[0][1] + 40} ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; road += ` C ${ax + 110} ${ay - 70}, ${bx - 120} ${by + 80}, ${bx} ${by}`; }
    const nearRoad = (x, y) => pts.some(([px, py], i) => { const q = pts[i + 1] || [px, py]; for (let k = 0; k <= 1; k += 0.2) if (Math.hypot(x - (px + (q[0] - px) * k), y - (py + (q[1] - py) * k)) < 95) return true; return false; });
    let trees = '', hills = '';
    for (let i = 0; i < 230; i++) {
      const x = 40 + r() * (W - 80), y = 90 + r() * (H - 150), s = 9 + r() * 12;
      if (nearRoad(x, y) || (x < 460 && y < 150)) continue;
      trees += `<path transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(s / 14).toFixed(2)})" d="M0 -16 L10 2 H4 L12 14 H-12 L-4 2 H-10 Z" fill="${r() < 0.5 ? '#5f7a3c' : '#7a8f48'}" stroke="#3a2a18" stroke-width="1.6" opacity="${(0.55 + r() * 0.4).toFixed(2)}"/>`;
    }
    for (let i = 0; i < 9; i++) { const x = 1050 + r() * 480, y = 80 + r() * 150, s = 40 + r() * 50; hills += `<path d="M${x - s} ${y + s * 0.6} L${x} ${y - s * 0.5} L${x + s} ${y + s * 0.6}" fill="#c9b384" stroke="#3a2a18" stroke-width="3" stroke-linejoin="round"/><path d="M${x - s * 0.25} ${y - s * 0.22} L${x} ${y - s * 0.5} L${x + s * 0.2} ${y - s * 0.2} L${x} ${y - s * 0.3} Z" fill="#f4ecd4"/>`; }
    const nodes = d.nodes.map((n, i) => {
      const lit = n.state === 'lit', open = n.state === 'open';
      return `<g class="node ${n.state}${i === d.at ? ' at' : ''}" data-i="${i}" transform="translate(${n.x} ${n.y})">
        ${lit ? '<circle r="78" fill="url(#lamp)"/>' : ''}
        <circle r="40" fill="${lit ? '#ffd76a' : open ? '#f1e4bf' : '#b9a57a'}" stroke="#3a2a18" stroke-width="5"/>
        <circle r="33" fill="none" stroke="#3a2a18" stroke-width="1.5" stroke-dasharray="3 5"/>
        <g fill="${lit ? '#6a3d0c' : open ? '#3a2a18' : '#7d6c4c'}" stroke="${lit ? '#6a3d0c' : open ? '#3a2a18' : '#7d6c4c'}" stroke-width="0" transform="scale(0.95)">${ICONS[i % ICONS.length]}</g>
        <text y="78" text-anchor="middle">${n.name}</text>
      </g>`;
    }).join('');
    const at = d.nodes[d.at];
    el.map.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="paper" cx="50%" cy="48%" r="75%"><stop offset="0" stop-color="#f1e3bb"/><stop offset="0.62" stop-color="#dcc592"/><stop offset="1" stop-color="#8a6a3a"/></radialGradient>
        <radialGradient id="lamp"><stop offset="0" stop-color="rgba(255,196,80,0.85)"/><stop offset="1" stop-color="rgba(255,196,80,0)"/></radialGradient>
        <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#paper)"/>
      <rect width="${W}" height="${H}" filter="url(#rough)"/>
      <rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="#3a2a18" stroke-width="5"/><rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="#3a2a18" stroke-width="1.5"/>
      <path d="M -20 250 C 300 330, 420 120, 760 210 S 1250 520, 1640 430" fill="none" stroke="#6f9aa0" stroke-width="24" opacity="0.7" stroke-linecap="round"/>
      <path d="M -20 250 C 300 330, 420 120, 760 210 S 1250 520, 1640 430" fill="none" stroke="#3a2a18" stroke-width="1.5" opacity="0.5" stroke-dasharray="26 34"/>
      ${hills}${trees}
      <path d="${road}" fill="none" stroke="#3a2a18" stroke-width="7" stroke-linecap="round" stroke-dasharray="3 17"/>
      ${nodes}
      <g transform="translate(1490 760)" fill="none" stroke="#3a2a18" stroke-width="3"><circle r="46"/><circle r="38" stroke-width="1"/><path d="M0 -58 L10 0 L0 58 L-10 0 Z" fill="#b8402f"/><path d="M-58 0 L0 -9 L58 0 L0 9 Z" fill="#f1e4bf"/><text y="-64" text-anchor="middle" font-size="26" fill="#3a2a18" stroke="none" font-family="Georgia, serif">N</text></g>
      <g class="party" transform="translate(${at.x} ${at.y - 56})">
        <g class="bobA"><circle cx="-14" cy="-10" r="13" fill="#b9c5d6" stroke="#2a2a30" stroke-width="3"/><rect x="-24" y="-13" width="16" height="5" fill="#14171d"/><path d="M -14 -23 l -12 -12 l 14 4 z" fill="#c8452f"/></g>
        <g class="bobB"><circle cx="15" cy="-8" r="11" fill="#f0c9a0" stroke="#2a2a30" stroke-width="2"/><path d="M 0 -14 h 30 l -8 -4 l -4 -24 l -10 22 z" fill="#333789" stroke="#e3bb4e" stroke-width="2"/></g>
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
