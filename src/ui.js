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
      <div class="stat letters" data-k="letters"></div>
      <div class="stat stones" data-k="stones"></div>
      <div class="stat"><i class="ic mote"></i><b data-k="motes">0</b></div>
      <div class="stat"><i class="ic heart"></i><b data-k="lives">3</b></div>
    </div>
    <div id="bonus" class="hidden"></div>
    <div id="boss" class="hidden"></div>
    <div id="toast"></div>
    <div id="bars"><i></i><i></i><span></span></div>
    <div id="tcard"><i></i><b></b><span></span><i></i></div>
    <div id="hint" class="hidden"></div>
    <div id="shade" class="hidden"></div>
    <div id="map" class="hidden"></div>
    <div id="shop" class="hidden"></div>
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
    const key = [secs, s.lead, s.partner, s.weapon, s.shield, s.motes, s.lives, s.stones.join(), (s.letters || []).join(), s.held, s.boss ? s.boss.active + ':' + s.boss.hp + s.boss.alive : '', s.bonus ? Math.ceil(s.bonus.timer) + ':' + s.bonus.got + s.bonus.clear : ''].join('|');
    if (key === lastHud) return;
    lastHud = key;
    for (const who of ['knight', 'mage']) {
      const c = k(who); c.classList.toggle('lead', s.lead === who); c.classList.toggle('lost', s.lead !== who && !s.partner);
    }
    k('weapon').innerHTML = s.weapon ? `${s.lead === 'knight' ? 'Sword' : 'Staff'} ${pips(s.weapon, s.uses || 2)}` : '';
    k('shield').innerHTML = s.shield ? `${s.lead === 'knight' ? 'Shield' : 'Ward'} ${pips(s.shield, s.soak || 2)}` : '';
    k('letters').innerHTML = (s.letters || []).map((on, i) => `<span style="opacity:${on ? 1 : 0.28};color:${on ? '#ffd76a' : 'inherit'};font-weight:bold;letter-spacing:.08em">${'MOSS'[i]}</span>`).join('');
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
    el.menu.innerHTML = `${head}${d.body ? `<div class="body${d.small ? ' small' : ''}">${d.body}</div>` : ''}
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
  // The map is one painted journey rather than five badges on a scatter of trees: each stop is a picture of
  // the place, the country around it is that place's own (broadleaf wood, pine and tents, marsh, bare crag),
  // and whatever lies past the last lit lantern is still in the dark.
  const INK = '#3a2a18';
  const o = (d, fill, w = 3) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const blob = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="3"/>`;
  const PLACES = {
    forest: () => o('M-30 22 v-30 h8 v30 z M18 26 v-26 h8 v26 z', '#7a5632') + blob(-26, -30, 26, '#5f8a3c') + blob(22, -18, 22, '#6f9a48') + blob(-2, -44, 20, '#4f7a34') + o('M-6 30 v-22 h4 v22 z', '#4a3a2a') + o('M-12 -8 h16 v-12 h-16 z', '#ffd76a', 2.5),
    stall: () => o('M-30 26 v-30 h60 v30 z', '#b98a52') + o('M-38 -4 L-30 -30 H30 L38 -4 Z', '#c8452f') + o('M-22 -4 L-18 -30 h12 L-8 -4 z M8 -4 L6 -30 h12 L22 -4 z', '#f1e4bf', 2) + o('M-20 26 v-18 h40 v18', 'none', 2.5) + `<circle cx="0" cy="-42" r="8" fill="#ffd76a" stroke="${INK}" stroke-width="2.5"/>` + o('M0 -34 v4', 'none', 2.5),
    camp: () => o('M-46 26 L-22 -22 L2 26 Z', '#d8a050') + o('M-22 -22 L-22 26', 'none', 2) + o('M-28 26 L-22 6 L-16 26 Z', '#3a2a18', 1) + o('M4 26 L26 -12 L48 26 Z', '#c8452f') + o('M20 26 L26 12 L32 26 Z', '#3a2a18', 1) + o('M-22 -22 v-20 h16 l-5 6 l5 6 h-16', '#c8452f', 2.5) + o('M-4 30 q4 -14 0 -22 q10 6 8 22 z', '#ffb040', 2),
    oak: () => o('M-22 34 C-16 10 -18 -6 -26 -20 H26 C18 -6 16 10 22 34 Z', '#8a6238') + `<ellipse cx="0" cy="14" rx="9" ry="14" fill="#2a1c10" stroke="${INK}" stroke-width="2.5"/><circle cx="0" cy="12" r="4" fill="#ffc46a"/>` + blob(-36, -36, 30, '#6a8f3c') + blob(36, -34, 30, '#5a7f34') + blob(0, -62, 36, '#7a9f48') + blob(-12, -30, 22, '#5f8a3c') + blob(16, -28, 20, '#6f9a48'),
    reach: () => `<ellipse cx="0" cy="18" rx="62" ry="20" fill="#7fa6a8" stroke="${INK}" stroke-width="3"/><ellipse cx="-22" cy="16" rx="14" ry="5" fill="#6f9a48" stroke="${INK}" stroke-width="2"/><ellipse cx="26" cy="22" rx="11" ry="4" fill="#6f9a48" stroke="${INK}" stroke-width="2"/>` + o('M2 14 C0 -10 4 -30 0 -52 M0 -30 L-18 -46 M2 -22 L22 -40 M-18 -46 l-8 -2 M22 -40 l4 -10', 'none', 5) + o('M-48 12 v-26 M-42 12 v-20 M44 10 v-28 M50 10 v-18', 'none', 3) + `<ellipse cx="-48" cy="-18" rx="3" ry="7" fill="#6b4a2b"/><ellipse cx="44" cy="-22" rx="3" ry="7" fill="#6b4a2b"/>`,
    keep: () => o('M-58 34 L-34 6 L-10 16 L14 -2 L40 14 L60 34 Z', '#9a968c') + o('M-18 16 V-52 h-6 v-14 h9 v7 h8 v-7 h9 v7 h8 v-7 h9 v14 h-6 V16 Z', '#b8b2a6') + o('M-5 16 v-16 a5 5 0 0 1 10 0 v16 z', '#2a1c10', 2) + `<rect x="-9" y="-40" width="6" height="10" fill="#ffd76a" stroke="${INK}" stroke-width="2"/><rect x="4" y="-26" width="6" height="10" fill="#ffd76a" stroke="${INK}" stroke-width="2"/>` + o('M0 -66 v-22 h18 l-5 6 l5 6 h-18', '#c8452f', 2.5),
  };
  // What grows round each place.
  const GLYPH = {
    forest: (r) => o('M-2 14 v-10 h4 v10 z', '#7a5632', 1.6) + `<circle cy="-6" r="12" fill="${r() < 0.5 ? '#5f8a3c' : '#6f9a48'}" stroke="${INK}" stroke-width="2"/>`,
    stall: (r) => GLYPH.forest(r),
    camp: (r) => o('M0 -18 L11 0 H5 L13 14 H-13 L-5 0 H-11 Z', r() < 0.5 ? '#c9742a' : '#7a8f48', 1.8) + o('M-2 14 v6 h4 v-6', '#7a5632', 1.4),
    oak: (r) => o('M-3 14 v-12 h6 v12 z', '#7a5632', 1.6) + `<circle cx="-6" cy="-6" r="10" fill="#6a8f3c" stroke="${INK}" stroke-width="2"/><circle cx="6" cy="-10" r="11" fill="#7a9f48" stroke="${INK}" stroke-width="2"/>`,
    reach: (r) => r() < 0.45 ? `<ellipse rx="${16 + r() * 16}" ry="6" fill="#8fb0b0" stroke="${INK}" stroke-width="1.6"/>` : r() < 0.6 ? o('M0 14 C-1 0 1 -10 0 -22 M0 -8 L-9 -16 M0 -2 L9 -12', 'none', 2.6) : o('M-5 12 v-16 M0 12 v-22 M5 12 v-14', 'none', 2),
    keep: (r) => r() < 0.6 ? o('M-14 12 L-4 -8 L4 0 L12 -10 L18 12 Z', '#aaa69a', 1.8) : o('M0 -18 L10 0 H4 L12 14 H-12 L-4 0 H-10 Z', '#5a6a5a', 1.8),
  };
  function drawMap() {
    const d = mapDef, r = rng(77), W = 1600, H = 900, N = d.nodes, pts = N.map((n) => [n.x, n.y]);
    // The road, and points along it for keeping the country clear of it.
    const segs = []; let road = `M ${pts[0][0] - 210} ${pts[0][1] + 70} Q ${pts[0][0] - 90} ${pts[0][1] + 50} ${pts[0][0]} ${pts[0][1] + 30}`;
    for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], c1 = [ax + (bx - ax) * 0.4, ay + 30 - 46], c2 = [bx - (bx - ax) * 0.4, by + 30 + 52]; road += ` C ${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${bx} ${by + 30}`; segs.push([[ax, ay + 30], c1, c2, [bx, by + 30]]); }
    const along = []; for (const [p0, p1, p2, p3] of segs) for (let t = 0; t <= 1.001; t += 0.1) { const u = 1 - t; along.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
    const fromRoad = (x, y) => { let m = 1e9; for (const [px, py] of along) m = Math.min(m, Math.hypot(x - px, y - py)); return m; };
    const land = [];
    for (let i = 0; i < 520; i++) {
      const x = 40 + r() * (W - 80), y = 110 + r() * (H - 190), dr = fromRoad(x, y);
      let near = 0, nd = 1e9; N.forEach((n, j) => { const q = Math.hypot(x - n.x, (y - n.y) * 1.2); if (q < nd) { nd = q; near = j; } });
      if (dr < 48 || nd < 96 || (x < 520 && y < 190) || r() < Math.min(0.92, Math.max(0, (dr - 150) / 330))) continue;      // thick by the road, thinning into bare paper
      land.push([y, `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.75 + r() * 0.6).toFixed(2)})">${(GLYPH[N[near].id] || GLYPH.forest)(r)}</g>`]);
    }
    land.sort((p, q) => p[0] - q[0]);
    let hills = '';
    for (let i = 0; i < 7; i++) { const x = 1080 + r() * 460, y = 70 + r() * 90, s = 44 + r() * 50; hills += `<path d="M${x - s} ${y + s * 0.6} L${x} ${y - s * 0.5} L${x + s} ${y + s * 0.6}" fill="#c9b384" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M${x - s * 0.25} ${y - s * 0.22} L${x} ${y - s * 0.5} L${x + s * 0.2} ${y - s * 0.2} L${x} ${y - s * 0.3} Z" fill="#f4ecd4"/>`; }
    const nodes = N.map((n, i) => {
      const lit = n.state === 'lit', at = i === d.at, post = n.id !== 'stall';
      return `<g class="node ${n.state}${at ? ' at' : ''}" data-i="${i}" transform="translate(${n.x} ${n.y})">
        <circle r="84" cy="-8" fill="rgba(255,240,200,${at ? 0.28 : 0})" stroke="${at ? '#9a2a1a' : 'none'}" stroke-width="4" stroke-dasharray="10 9"/>
        ${lit ? '<circle r="120" cy="-10" fill="url(#lamp)"/>' : ''}
        <g transform="scale(${n.id === 'oak' || n.id === 'keep' ? 1.25 : 1.08})" opacity="${n.state === 'locked' ? 0.62 : 1}">${(PLACES[n.id] || PLACES.forest)()}</g>
        ${post ? `<g transform="translate(64 6)"><path d="M0 28 v-44 h14" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><rect x="8" y="-16" width="12" height="16" rx="3" fill="${lit ? '#ffd76a' : '#6f6a5c'}" stroke="${INK}" stroke-width="2.5"/>${lit ? '<circle cx="14" cy="-8" r="22" fill="url(#lamp)"/>' : ''}</g>` : ''}
        <text y="72" text-anchor="middle" transform="rotate(${((i % 2) * 2 - 1) * 1.5})">${n.name}</text>
      </g>`;
    }).join('');
    // The dark: everything beyond the lanterns that are lit or within reach.
    const holes = N.map((n) => n.state === 'lit' ? `<circle cx="${n.x}" cy="${n.y}" r="330" fill="url(#hole)"/>` : n.state === 'open' ? `<circle cx="${n.x}" cy="${n.y}" r="210" fill="url(#hole)"/>` : '').join('');
    const at = N[d.at];
    el.map.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="paper" cx="50%" cy="48%" r="75%"><stop offset="0" stop-color="#f1e3bb"/><stop offset="0.62" stop-color="#dcc592"/><stop offset="1" stop-color="#8a6a3a"/></radialGradient>
        <radialGradient id="lamp"><stop offset="0" stop-color="rgba(255,196,80,0.8)"/><stop offset="1" stop-color="rgba(255,196,80,0)"/></radialGradient>
        <radialGradient id="hole"><stop offset="0" stop-color="#000"/><stop offset="0.55" stop-color="#000"/><stop offset="1" stop-color="rgba(0,0,0,0)"/></radialGradient>
        <mask id="dark"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${pts[0][0] - 120}" cy="${pts[0][1] + 40}" r="260" fill="url(#hole)"/>${holes}</mask>
        <filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#paper)"/>
      <rect width="${W}" height="${H}" filter="url(#rough)"/>
      <path d="M -20 300 C 260 360, 420 150, 700 230 S 980 330, 1130 440 S 1420 600, 1640 560" fill="none" stroke="#7fa6a8" stroke-width="26" opacity="0.75" stroke-linecap="round"/>
      <path d="M -20 300 C 260 360, 420 150, 700 230 S 980 330, 1130 440 S 1420 600, 1640 560" fill="none" stroke="${INK}" stroke-width="1.5" opacity="0.45" stroke-dasharray="26 34"/>
      ${hills}
      <path d="${road}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/><path d="${road}" fill="none" stroke="#ead9aa" stroke-width="19" stroke-linecap="round"/><path d="${road}" fill="none" stroke="#b89a62" stroke-width="2" stroke-dasharray="2 16" stroke-linecap="round"/>
      ${land.map((q) => q[1]).join('')}
      ${nodes}
      <rect width="${W}" height="${H}" fill="#161226" opacity="0.6" mask="url(#dark)" pointer-events="none"/>
      <rect x="22" y="22" width="${W - 44}" height="${H - 44}" fill="none" stroke="${INK}" stroke-width="5"/><rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${INK}" stroke-width="1.5"/>
      <g transform="translate(1490 770)" fill="none" stroke="${INK}" stroke-width="3"><circle r="46" fill="#f1e4bf"/><circle r="38" stroke-width="1"/><path d="M0 -58 L10 0 L0 58 L-10 0 Z" fill="#b8402f"/><path d="M-58 0 L0 -9 L58 0 L0 9 Z" fill="#f1e4bf"/><text y="-64" text-anchor="middle" font-size="26" fill="${INK}" stroke="none" font-family="Georgia, serif">N</text></g>
      <g class="party" transform="translate(${at.x - 70} ${at.y + 34})">
        <g class="bobA"><circle cx="-14" cy="-10" r="13" fill="#b9c5d6" stroke="#2a2a30" stroke-width="3"/><rect x="-24" y="-13" width="16" height="5" fill="#14171d"/><path d="M -14 -23 l -12 -12 l 14 4 z" fill="#c8452f"/></g>
        <g class="bobB"><circle cx="15" cy="-8" r="11" fill="#f0c9a0" stroke="#2a2a30" stroke-width="2"/><path d="M 0 -14 h 30 l -8 -4 l -4 -24 l -10 22 z" fill="#333789" stroke="#e3bb4e" stroke-width="2"/></g>
      </g>
    </svg>
    <div class="maphead"><b>The Mosswake</b><span>${d.percent}% of the forest relit${d.purse !== undefined ? ` &nbsp;·&nbsp; ${d.purse} lantern coins` : ''}</span></div>
    <div class="mapinfo"><h3>${at.name}</h3><p>${at.info}</p><p class="keys">${d.foot}</p></div>`;
  }
  el.map.addEventListener('click', (e) => { const n = e.target.closest('.node'); if (n && mapClick) mapClick(+n.dataset.i); });

  // ----------------------------------------------------------------- shop
  // Inside the lantern-keeper's stall: Old Wick behind his counter, his wares on the board beside him, and
  // whatever he has to say about the one you are looking at.
  let shopClick = null;
  function drawShop(d) {
    const ink = INK, lamp = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -40 v18" stroke="${ink}" stroke-width="3"/><circle r="46" fill="url(#slamp)"/><path d="M-14 -22 h28 l6 34 h-40 z" fill="#ffd76a" stroke="${ink}" stroke-width="3"/><path d="M-18 -22 h36 l-6 -10 h-24 z M-22 12 h44 v7 h-44 z" fill="#3a2a18"/></g>`;
    const rows = d.items.map((it, i) => `<button class="ware${i === d.at ? ' sel' : ''}${it.head ? ' head' : ''}" data-i="${i}"><span>${it.name}</span><em>${it.tag || ''}</em></button>`).join('');
    $('shop').innerHTML = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs><radialGradient id="slamp"><stop offset="0" stop-color="rgba(255,200,90,0.75)"/><stop offset="1" stop-color="rgba(255,200,90,0)"/></radialGradient>
        <linearGradient id="swall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a1c"/><stop offset="1" stop-color="#22160e"/></linearGradient></defs>
      <rect width="1600" height="900" fill="url(#swall)"/>
      ${Array.from({ length: 13 }, (_, i) => `<path d="M${i * 130 - 20} 0 V900" stroke="#2a1c12" stroke-width="5"/>`).join('')}
      <path d="M0 150 H1600" stroke="#1a100a" stroke-width="12"/>
      ${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 100 - 20} 60 h100 l-14 96 h-72 z" fill="${i % 2 ? '#c8452f' : '#f1e4bf'}" stroke="${ink}" stroke-width="4"/>`).join('')}
      <path d="M40 330 h620 v16 h-620 z M40 470 h620 v16 h-620 z" fill="#6b4a2b" stroke="${ink}" stroke-width="4"/>
      ${[90, 170, 250, 330, 560, 630].map((x, i) => `<path d="M${x} 330 v-${44 + (i % 3) * 14} q14 -22 28 0 v${44 + (i % 3) * 14} z" fill="${['#c8452f', '#6f9a48', '#7fa6c8', '#e3bb4e', '#9a7aff', '#d8a050'][i]}" stroke="${ink}" stroke-width="3"/>`).join('')}
      ${[80, 150, 560, 620].map((x, i) => `<rect x="${x}" y="${420 - (i % 2) * 14}" width="50" height="${50 + (i % 2) * 14}" rx="6" fill="${['#8a6238', '#b98a52', '#7a5632', '#9a7448'][i]}" stroke="${ink}" stroke-width="3"/>`).join('')}
      ${lamp(250, 230, 1.1)}${lamp(560, 250, 0.9)}${lamp(60, 250, 0.8)}
      <g class="keeper" transform="translate(390 640)">
        <path d="M-120 250 C-130 60 -90 -30 0 -30 C90 -30 130 60 120 250 Z" fill="#5a6a4a" stroke="${ink}" stroke-width="6"/>
        <path d="M-60 20 q60 40 120 0 l10 170 h-140 z" fill="#b98a52" stroke="${ink}" stroke-width="5"/>
        <circle cx="0" cy="-90" r="74" fill="#e8c9a0" stroke="${ink}" stroke-width="6"/>
        <path d="M-70 -70 C-90 30 -40 90 0 96 C40 90 90 30 70 -70 C40 -30 -40 -30 -70 -70 Z" fill="#f1ede0" stroke="${ink}" stroke-width="5"/>
        <path d="M-26 -60 q26 22 52 0" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
        <g class="eyes"><ellipse cx="-28" cy="-104" rx="8" ry="10" fill="${ink}"/><ellipse cx="28" cy="-104" rx="8" ry="10" fill="${ink}"/></g>
        <path d="M-48 -124 q20 -14 40 -2 M8 -126 q20 -12 40 2" fill="none" stroke="#f1ede0" stroke-width="9" stroke-linecap="round"/>
        <circle cx="0" cy="-84" r="13" fill="#d89a7a" stroke="${ink}" stroke-width="4"/>
        <path d="M-110 -140 C-90 -200 90 -200 110 -140 Z" fill="#3a4a34" stroke="${ink}" stroke-width="6"/><path d="M-140 -140 h280" stroke="${ink}" stroke-width="16" stroke-linecap="round"/><path d="M-136 -140 h272" stroke="#4a5c40" stroke-width="9" stroke-linecap="round"/>
        <g transform="translate(0 -196)"><rect x="-7" y="-22" width="14" height="26" fill="#f1e4bf" stroke="${ink}" stroke-width="3"/><path class="wick" d="M0 -56 q12 16 0 34 q-12 -18 0 -34" fill="#ffb040" stroke="${ink}" stroke-width="2.5"/><circle cy="-36" r="40" fill="url(#slamp)"/></g>
        <g class="arm"><path d="M96 60 q70 -20 96 -90" fill="none" stroke="${ink}" stroke-width="40" stroke-linecap="round"/><path d="M96 60 q70 -20 96 -90" fill="none" stroke="#5a6a4a" stroke-width="30" stroke-linecap="round"/><circle cx="194" cy="-36" r="22" fill="#e8c9a0" stroke="${ink}" stroke-width="5"/>${lamp(196, 44, 0.9)}</g>
      </g>
      <path d="M0 760 h720 v140 h-720 z" fill="#7a5632" stroke="${ink}" stroke-width="6"/><path d="M0 760 h720" stroke="#9a7448" stroke-width="10"/>
      ${[60, 200, 340, 480, 620].map((x) => `<path d="M${x} 770 v130" stroke="#5a3d26" stroke-width="4"/>`).join('')}
    </svg>
    <div class="shophead"><b>The Lantern-Keeper\u2019s Stall</b><span><i class="ic mote"></i> ${d.coins} lantern coin${d.coins === 1 ? '' : 's'}</span></div>
    <div class="say"><b>Old Wick</b>${d.say}</div>
    <div class="board">${rows}</div>
    <div class="shopfoot">${d.foot}</div>`;
    const s = $('shop').querySelector('.ware.sel'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
  }
  $('shop').addEventListener('click', (e) => { const n = e.target.closest('.ware'); if (n && shopClick) shopClick(+n.dataset.i); });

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
    shop(def, onClick) { shopClick = onClick; show($('shop'), !!def); if (def) drawShop(def); },
    map(def, onClick) { mapDef = def; mapClick = onClick; show(el.map, !!def); if (def) drawMap(); },
    // The opening's letterbox bars and the line of words under the picture.
    bars(on) { $('bars').classList.toggle('on', !!on); },
    caption(text) { const c = $('bars').querySelector('span'); if (c.dataset.t === text) return; c.dataset.t = text; c.classList.remove('on'); if (text) { c.textContent = text; void c.offsetWidth; c.classList.add('on'); } },
    // A title card: a level's name as you walk in, a chief's as he wakes.
    card(title, sub = '', seconds = 3.2, foe = false) { const c = $('tcard'); c.querySelector('b').textContent = title; c.querySelector('span').textContent = sub; c.className = foe ? 'foe' : ''; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = `tcard ${seconds}s ease both`; },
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
