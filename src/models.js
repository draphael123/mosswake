// Every character and prop is built from primitives here. All models face +x
// with their origin at the feet, and are posed in code rather than keyframed.
import * as THREE from 'three';

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
const glow = (color, power = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.4 });
const G = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  low: new THREE.IcosahedronGeometry(1, 0),
  ico: new THREE.IcosahedronGeometry(1, 1),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  cone: new THREE.ConeGeometry(1, 1, 10),
  cap: new THREE.CapsuleGeometry(1, 1, 6, 12),
  octa: new THREE.OctahedronGeometry(1, 0),
  dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
};

function part(parent, geo, material, pos, scale, rot) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (scale) m.scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const group = (parent, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); parent.add(g); return g; };

let haloTex;
export function haloTexture() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}
export function halo(parent, color, size, opacity = 0.7, pos = [0, 0, 0]) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1); s.position.set(...pos); parent.add(s);
  return s;
}

// ------------------------------------------------------------------ sword
function makeSword() {
  const g = new THREE.Group();
  part(g, G.box, mat(0xdfe8f2, { metalness: 0.85, roughness: 0.22, emissive: 0x6688aa, emissiveIntensity: 0.35 }), [0, 0.52, 0], [0.09, 0.82, 0.03]);
  part(g, G.cone, mat(0xdfe8f2, { metalness: 0.85, roughness: 0.22 }), [0, 0.99, 0], [0.045, 0.14, 0.015]);
  part(g, G.box, mat(0xc9a03a, { metalness: 0.7, roughness: 0.35 }), [0, 0.1, 0], [0.34, 0.07, 0.08]);
  part(g, G.cyl, mat(0x4a2f1c), [0, -0.02, 0], [0.04, 0.2, 0.04]);
  part(g, G.sphere, mat(0xc9a03a, { metalness: 0.7, roughness: 0.35 }), [0, -0.14, 0], 0.06);
  return g;
}
function makeStaff() {
  const g = new THREE.Group();
  part(g, G.cyl, mat(0x6b4a2b), [0, 0.35, 0], [0.04, 1.35, 0.04]);
  part(g, G.octa, glow(0x7fe9ff, 2.4), [0, 1.14, 0], [0.12, 0.17, 0.12]);
  part(g, G.cone, mat(0x6b4a2b), [0.07, 1.0, 0], [0.03, 0.2, 0.03], [0, 0, -0.5]);
  part(g, G.cone, mat(0x6b4a2b), [-0.07, 1.0, 0], [0.03, 0.2, 0.03], [0, 0, 0.5]);
  g.userData.halo = halo(g, 0x7fe9ff, 0.9, 0.6, [0, 1.14, 0]);
  return g;
}
function makeRoundShield() {
  const g = new THREE.Group();
  part(g, G.cyl, mat(0x2f6b45, { roughness: 0.6 }), [0, 0, 0], [0.4, 0.07, 0.4], [Math.PI / 2, 0, 0]);
  part(g, G.cyl, mat(0xc9a03a, { metalness: 0.7, roughness: 0.35 }), [0, 0, 0], [0.43, 0.05, 0.43], [Math.PI / 2, 0, 0]);
  part(g, G.sphere, mat(0xc9a03a, { metalness: 0.7, roughness: 0.35 }), [0, 0, 0.04], [0.12, 0.12, 0.08]);
  return g;
}

// ----------------------------------------------------------------- heroes
// Limbs are two segments (hip + knee, shoulder + elbow). Poses are targets the
// joints ease toward every frame, so nothing snaps from one stance to the next,
// and capes, scarves and hat tips trail a little behind the body.
function limb(parent, pos, upper, lower, upperMat, lowerMat, r) {
  const a = group(parent, pos);
  part(a, G.cap, upperMat, [0, -upper / 2, 0], [r, (upper + r * 0.9) / 3, r]);
  const b = group(a, [0, -upper, 0]);
  part(b, G.cap, lowerMat, [0, -lower / 2, 0], [r * 0.9, (lower + r * 0.8) / 3, r * 0.9]);
  part(a, G.sphere, upperMat, [0, 0, 0], r * 1.02); part(b, G.sphere, lowerMat, [0, 0, 0], r * 0.95);                 // joint ball so a bent limb never shows a gap
  return { a, b };
}
function tail(parent, pos, n, len, width, material) {
  const segs = []; let p = parent, at = pos;
  for (let i = 0; i < n; i++) {
    const g = group(p, at);
    part(g, G.box, material, [0, -len / 2, 0], [0.035, len, width * (1 + i * 0.12)]);
    segs.push(g); p = g; at = [0, -len, 0];
  }
  return segs;
}

export function makeKnight() {
  const root = new THREE.Group();
  const spin = group(root, [0, 0.7, 0]);          // rolls about its own middle
  const rig = group(spin, [0, -0.7, 0]);
  const steel = mat(0xa9b6ca, { metalness: 0.7, roughness: 0.32 });
  const dark = mat(0x525d72, { metalness: 0.5, roughness: 0.5 });
  const cloth = mat(0x2f7a4b), gold = mat(0xd9ae3e, { metalness: 0.7, roughness: 0.35 });

  const legs = [-1, 1].map((sgn) => {
    const l = limb(rig, [0, 0.52, sgn * 0.17], 0.26, 0.24, dark, steel, 0.12);
    part(l.b, G.box, steel, [0.07, -0.24, 0], [0.32, 0.13, 0.22]);
    return l;
  });
  const torso = group(rig, [0, 0.54, 0]);
  part(torso, G.cap, steel, [0, 0.26, 0], [0.3, 0.2, 0.33]);
  part(torso, G.box, cloth, [0.24, 0.16, 0], [0.12, 0.5, 0.36]);
  part(torso, G.box, gold, [0.31, 0.28, 0], [0.02, 0.14, 0.14], [Math.PI / 4, 0, 0]);
  part(torso, G.cyl, mat(0x5a3b22), [0, 0.02, 0], [0.31, 0.08, 0.34]);
  const head = group(torso, [0, 0.71, 0]);
  part(head, G.sphere, steel, [0, 0, 0], [0.29, 0.3, 0.29]);
  part(head, G.box, mat(0x14171d), [0.2, 0.0, 0], [0.2, 0.09, 0.4]);
  part(head, G.sphere, glow(0xfff2c4, 1.8), [0.26, 0.0, 0.1], 0.04);
  part(head, G.sphere, glow(0xfff2c4, 1.8), [0.26, 0.0, -0.1], 0.04);
  part(head, G.box, steel, [0.02, 0.28, 0], [0.4, 0.06, 0.07]);
  const plume = part(head, G.cone, mat(0xc8452f), [-0.14, 0.42, 0], [0.11, 0.5, 0.08], [0, 0, 0.75]);
  const cape = tail(torso, [-0.27, 0.5, 0], 3, 0.24, 0.5, mat(0xa83a2e, { side: THREE.DoubleSide }));

  const arms = [-1, 1].map((sgn) => {
    const l = limb(torso, [0, 0.46, sgn * 0.4], 0.24, 0.2, dark, dark, 0.09);
    part(l.a, G.sphere, steel, [0, 0.02, 0], [0.17, 0.16, 0.17]);
    part(l.b, G.sphere, steel, [0, -0.21, 0], 0.115);
    return l;
  });
  const sword = makeSword(); sword.position.set(0, -0.21, 0.02); sword.rotation.z = -Math.PI / 2 + 0.2; arms[1].b.add(sword);
  const shield = makeRoundShield(); shield.position.set(0.14, -0.1, -0.1); arms[0].b.add(shield);

  const arc = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.0, 24, 1, -1.0, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
  arc.position.set(0.1, 0.9, 0.3); root.add(arc);
  return { root, spin, rig, legs, arms, torso, head, plume, cape, sword, shield, arc, kind: 'knight', j: {}, base: 0.7 };
}

export function makeMage() {
  const root = new THREE.Group();
  const spin = group(root, [0, 0.75, 0]);
  const rig = group(spin, [0, -0.75, 0]);
  const robe = mat(0x4a51b4), trim = mat(0xe3bb4e, { metalness: 0.5, roughness: 0.4 }), skin = mat(0xf0c9a0), hatM = mat(0x333789);

  const legs = [-1, 1].map((sgn) => {
    const l = limb(rig, [0, 0.3, sgn * 0.14], 0.14, 0.12, mat(0x2c2f73), mat(0x2c2f73), 0.07);
    part(l.b, G.sphere, mat(0x3a2a22), [0.07, -0.12, 0], [0.14, 0.08, 0.1]);
    return l;
  });
  const torso = group(rig, [0, 0.14, 0]);
  const skirt = part(torso, new THREE.CylinderGeometry(0.2, 0.44, 0.95, 14), robe, [0, 0.42, 0]);
  part(torso, G.cyl, trim, [0, -0.03, 0], [0.45, 0.07, 0.45]);
  part(torso, G.box, trim, [0.27, 0.37, 0], [0.03, 0.8, 0.07], [0, 0, 0.26]);
  part(torso, G.cyl, mat(0x2aa198), [0, 0.87, 0], [0.24, 0.12, 0.24]);
  const scarf = tail(torso, [-0.2, 0.88, 0.05], 2, 0.22, 0.14, mat(0x2aa198, { side: THREE.DoubleSide }));
  const head = group(torso, [0, 1.02, 0]);
  part(head, G.sphere, skin, [0, 0, 0], 0.24);
  part(head, G.sphere, mat(0x1b1b22), [0.2, 0.04, 0.09], 0.035);
  part(head, G.sphere, mat(0x1b1b22), [0.2, 0.04, -0.09], 0.035);
  part(head, G.sphere, mat(0xe8a583), [0.23, -0.03, 0], 0.035);
  const hat = group(head, [-0.02, 0.17, 0]);
  part(hat, G.cyl, hatM, [0, 0, 0], [0.46, 0.04, 0.46]);
  part(hat, G.cone, hatM, [0, 0.2, 0], [0.27, 0.4, 0.27]);
  part(hat, G.cyl, trim, [0, 0.06, 0], [0.275, 0.07, 0.275]);
  const hatTop = group(hat, [0, 0.36, 0]);
  part(hatTop, G.cone, hatM, [0, 0.14, 0], [0.15, 0.32, 0.15]);
  const hatTip = group(hatTop, [0, 0.27, 0]);
  part(hatTip, G.cone, hatM, [0, 0.1, 0], [0.07, 0.24, 0.07]);
  part(hatTip, G.sphere, glow(0xffe58a, 2.2), [0, 0.24, 0], 0.055);

  const arms = [-1, 1].map((sgn) => {
    const a = group(torso, [0, 0.78, sgn * 0.3]);
    part(a, new THREE.CylinderGeometry(0.07, 0.1, 0.22, 10), robe, [0, -0.11, 0]);
    const b = group(a, [0, -0.22, 0]);
    part(b, new THREE.CylinderGeometry(0.09, 0.15, 0.22, 10), robe, [0, -0.1, 0]);
    part(b, G.sphere, skin, [0, -0.23, 0], 0.08);
    return { a, b };
  });
  const staff = makeStaff(); staff.position.set(0.04, -0.23, 0.03); staff.rotation.z = -0.5; arms[1].b.add(staff);
  const ward = new THREE.Mesh(G.sphere, new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
  ward.scale.setScalar(1.05); ward.position.y = 0.85; root.add(ward);
  const wardRim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.025, 8, 40), new THREE.MeshBasicMaterial({ color: 0xbff6ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  wardRim.position.y = 0.85; root.add(wardRim);
  return { root, spin, rig, legs, arms, torso, skirt, head, hat, hatTop, hatTip, scarf, staff, ward, wardRim, kind: 'mage', j: {}, base: 0.75 };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function trail(segs, m, key, target, k, time, flutter) {
  segs.forEach((g, i) => {
    const id = key + i, cur = m.j[id] ?? 0;
    m.j[id] = cur + (target * (0.55 + i * 0.35) - cur) * Math.min(1, k * (1 - i * 0.22));
    g.rotation.z = m.j[id] + Math.sin(time * 7 - i * 1.1) * flutter;
  });
}

// Pose a hero for one frame.
// st: { anim, phase, time, dt, vx, vy, run, attack (0..1), theta, omega, weapon, shield, land, pop }
export function poseHero(m, st) {
  const t = st.time, knight = m.kind === 'knight', dt = st.dt ?? 1 / 60;
  const sp = clamp(Math.abs(st.vx || 0) / (st.run || 7), 0, 1.5);
  const T = { hipA: 0.05, kneeA: -0.08, hipB: -0.05, kneeB: -0.08, shA: 0.1, elA: 0.3, shB: -0.1, elB: 0.3, spread: 0, lean: 0, twist: 0, head: 0, headY: 0, bob: 0, sx: 1, sy: 1 };
  let roll = 0, quick = false;
  switch (st.anim) {
    case 'run': {
      const ph = st.phase * (knight ? 2.3 : 2.5), s = Math.sin(ph), c = Math.cos(ph), amp = Math.min(1, 0.45 + sp * 0.6);
      T.hipA = s * (knight ? 1.0 : 0.8) * amp; T.hipB = -T.hipA;
      T.kneeA = -(0.2 + Math.max(0, c) * 1.3 * amp); T.kneeB = -(0.2 + Math.max(0, -c) * 1.3 * amp);
      T.shA = -T.hipA * 0.9; T.shB = -T.hipB * 0.9; T.elA = T.elB = knight ? 1.2 : 0.9;
      T.lean = -(knight ? 0.24 : 0.16) * Math.min(1.3, sp); T.twist = s * 0.2; T.bob = Math.abs(c) * 0.08; T.head = 0.14;
      quick = true; break;
    }
    case 'skid': T.lean = 0.32; T.hipA = 0.75; T.kneeA = -0.15; T.hipB = -0.3; T.kneeB = -1.0; T.shA = -1.0; T.shB = -1.3; T.elA = T.elB = 0.5; T.bob = -0.06; break;
    case 'jump': case 'fall': {
      const up = clamp((st.vy || 0) / 9, -1, 1), apex = 1 - Math.abs(up);
      if (up > 0) { T.hipA = 1.0; T.kneeA = -1.4; T.hipB = -0.3; T.kneeB = -0.35; T.shA = 2.6; T.shB = 2.1; T.elA = 0.2; T.elB = 0.45; T.lean = -0.1; T.sx = 0.93; T.sy = 1.09; }
      else {
        const k = Math.sin(t * 17) * 0.28;
        T.hipA = 0.35 + k; T.kneeA = -0.6; T.hipB = -0.35 - k; T.kneeB = -0.8; T.lean = 0.1; T.sy = 1.05; T.sx = 0.97;
        if (knight) { T.shA = 2.7 + k; T.shB = 2.7 - k; T.elA = T.elB = 0.3; } else { T.shA = 0.5; T.shB = 0.5; T.spread = 1.25 + Math.sin(t * 9) * 0.08; T.elA = T.elB = 0.15; T.sx = 1.08; }
      }
      // Hang at the top of the arc with knees tucked.
      T.hipA += (0.85 - T.hipA) * apex * 0.7; T.kneeA += (-1.5 - T.kneeA) * apex * 0.7; T.hipB += (0.55 - T.hipB) * apex * 0.7; T.kneeB += (-1.25 - T.kneeB) * apex * 0.7;
      break;
    }
    case 'roll': roll = -st.phase * 2.4 - t * 6; T.hipA = T.hipB = 2.0; T.kneeA = T.kneeB = -2.3; T.shA = T.shB = 1.3; T.elA = T.elB = 1.7; T.sx = T.sy = 0.88; T.head = -0.5; quick = true; break;
    case 'vine': {
      const sw = clamp(-(st.omega || 0) * 0.5, -0.9, 0.9);
      T.shA = T.shB = 3.05; T.elA = T.elB = 0.05; T.hipA = sw + 0.3; T.hipB = sw - 0.15; T.kneeA = -0.7; T.kneeB = -0.4; T.head = 0.2; break;
    }
    case 'hurt': T.shA = 2.9; T.shB = -1.2; T.hipA = 0.8; T.hipB = -0.6; T.kneeA = -0.9; T.lean = 0.5; T.head = -0.3; break;
    case 'dance': {
      const b = t * 7.2 + (knight ? 0 : 1.2), s = Math.sin(b), half = Math.sin(b * 0.5);
      T.bob = Math.abs(s) * (knight ? 0.24 : 0.2);
      const step = knight ? 1.1 : 0.45;
      T.hipA = Math.max(0, s) * step; T.kneeA = -Math.max(0, s) * step * 1.4 - 0.1; T.hipB = Math.max(0, -s) * step; T.kneeB = -Math.max(0, -s) * step * 1.4 - 0.1;
      if (knight) { T.shA = half > 0 ? 2.9 : 0.5; T.shB = half > 0 ? 0.5 : 2.9; T.elA = T.elB = 0.5 + Math.abs(s) * 0.7; T.twist = half * 0.55; T.lean = half * 0.14; }
      else { T.shA = 2.7 + s * 0.45; T.shB = 2.7 - s * 0.45; T.spread = 0.35 + Math.abs(half) * 0.4; T.elA = T.elB = 0.2; T.lean = half * 0.2; T.twist = half * 0.3; }
      T.headY = half * 0.5; T.head = 0.15; T.sy = 1 + Math.abs(s) * 0.05; quick = true; break;
    }
    default: {   // idle: breathe, shift weight, look about now and then
      const br = Math.sin(t * 2.2);
      T.bob = br * (knight ? 0.02 : 0.035); T.shA = 0.12 + br * 0.04; T.shB = -0.1 - br * 0.04; T.elA = T.elB = knight ? 0.35 : 0.5;
      T.headY = Math.sin(t * 0.7) * (Math.sin(t * 0.23) > 0.2 ? 0.55 : 0.08); T.head = Math.sin(t * 1.1) * 0.04; T.twist = Math.sin(t * 0.7) * 0.08;
      T.hipA = 0.08; T.hipB = -0.08; T.sy = 1 + br * 0.012;
      if (!knight) { T.spread = 0.12; T.lean = Math.sin(t * 1.1) * 0.03; }
    }
  }
  if (st.sprint && st.anim === 'run') { T.lean -= 0.14; T.head += 0.1; }
  if (st.carry) { T.shA = T.shB = 3.0; T.elA = T.elB = 0.12; T.spread = 0; T.twist *= 0.3; if (st.anim === 'run') T.lean *= 0.4; }
  if (st.attack > 0) {
    const a = st.attack; quick = true;
    if (knight) {   // wind back over the shoulder, then cut down through the front with a step in
      T.shB = a < 0.28 ? 3.0 + a : 3.0 - (a - 0.28) * 5.2; T.elB = a < 0.28 ? 1.2 : 0.15;
      T.twist = a < 0.28 ? -0.5 : 0.55; T.lean -= 0.22 * Math.sin(a * Math.PI); T.hipA = 0.6; T.kneeA = -0.5; T.hipB = -0.5; T.kneeB = -0.2;
    } else { T.shB = 1.55 - Math.sin(a * Math.PI) * 0.35; T.elB = 0.05; T.spread = 0; T.lean += a < 0.4 ? -0.12 : 0.14; T.shA = -0.6; }
  }

  const k = 1 - Math.exp(-dt * (quick ? 30 : 16)), j = m.j;
  for (const key in T) j[key] = (j[key] ?? T[key]) + (T[key] - (j[key] ?? T[key])) * k;
  const [la, lb] = m.legs, [aa, ab] = m.arms;
  la.a.rotation.z = j.hipA; la.b.rotation.z = j.kneeA; lb.a.rotation.z = j.hipB; lb.b.rotation.z = j.kneeB;
  aa.a.rotation.z = j.shA; aa.b.rotation.z = j.elA; ab.a.rotation.z = j.shB; ab.b.rotation.z = j.elB;
  aa.a.rotation.x = -j.spread; ab.a.rotation.x = j.spread;
  m.spin.rotation.z = roll + (st.anim === 'roll' ? 0 : j.lean) + (st.anim === 'vine' ? st.theta * 0.8 : 0);
  m.torso.rotation.y = j.twist; m.torso.rotation.z = st.anim === 'roll' ? 0.5 : 0;
  m.head.rotation.z = j.head; m.head.rotation.y = j.headY - j.twist * 0.6;
  m.rig.position.y = -m.base + j.bob;
  const land = st.land || 0, pop = st.pop || 0;
  m.root.scale.set(j.sx * (1 + land * 0.2) * (1 + pop * 0.15), j.sy * (1 - land * 0.24) * (1 + pop * 0.15), j.sx * (1 + land * 0.2) * (1 + pop * 0.15));

  // Cloth and hat follow the body late.
  const drag = clamp(-(st.vx || 0) * 0.11 * (m.facing ?? 1) + clamp((st.vy || 0) * 0.05, -0.5, 0.9) - 0.12, -1.5, 1.2);
  if (knight) {
    trail(m.cape, m, 'cape', st.anim === 'roll' ? -0.2 : drag - j.lean, k * 0.5, t, 0.05 + sp * 0.07);
    m.plume.rotation.z = 0.75 - drag * 0.35 + Math.sin(t * 9 + st.phase) * 0.1;
    m.sword.visible = st.weapon > 0; m.shield.visible = st.shield > 0;
    const arcOn = st.attack > 0.3 && st.attack < 0.85 && st.weapon > 0;
    m.arc.material.opacity = arcOn ? 0.75 * (1 - Math.abs(st.attack - 0.55) / 0.3) : 0;
    m.arc.rotation.z = 1.2 - st.attack * 2.6;
  } else {
    trail(m.scarf, m, 'scarf', drag * 1.2 - 0.3, k * 0.5, t, 0.08 + sp * 0.08);
    j.hat = (j.hat ?? 0) + ((0.2 - drag * 0.3) - (j.hat ?? 0)) * k * 0.35;
    m.hat.rotation.z = 0.12 + j.hat * 0.3; m.hatTop.rotation.z = j.hat * 0.9 + Math.sin(t * 3) * 0.04; m.hatTip.rotation.z = j.hat * 1.3 + Math.sin(t * 3 + 1) * 0.08;
    m.skirt.scale.set(1 + sp * 0.06 + (st.anim === 'fall' ? 0.14 : 0), 1, 1 + (st.anim === 'fall' ? 0.14 : 0)); m.skirt.rotation.z = clamp(drag * 0.18, -0.2, 0.2);
    m.staff.visible = st.weapon > 0;
    m.ward.visible = m.wardRim.visible = st.shield > 0;
    if (st.shield > 0) {
      const pulse = 1 + Math.sin(t * 5) * 0.03;
      m.ward.scale.setScalar(1.05 * pulse); m.ward.material.opacity = st.shield > 1 ? 0.2 : 0.1;
      m.wardRim.rotation.set(t * 0.9, t * 1.3, 0);
    }
  }
}

// ---------------------------------------------------------------- bandits
const GOB = 0x86b851;
function goblinHead(parent, pos, s = 1) {
  const h = group(parent, pos); h.scale.setScalar(s);
  const skin = mat(GOB, { roughness: 0.9 });
  part(h, G.sphere, skin, [0, 0, 0], [0.27, 0.25, 0.26]);
  const ears = [1, -1].map((sgn) => { const e = group(h, [-0.04, 0.05, sgn * 0.2]); part(e, G.cone, skin, [0, 0.16, 0], [0.09, 0.4, 0.045]).castShadow = true; e.rotation.x = sgn * 1.25; return e; });
  part(h, G.cone, skin, [0.3, -0.04, 0], [0.065, 0.24, 0.065], [0, 0, -Math.PI / 2]);
  part(h, G.box, mat(0x8a2a22), [0.03, 0.07, 0], [0.5, 0.1, 0.5]);          // bandit mask
  for (const z of [0.11, -0.11]) part(h, G.sphere, glow(0xffe36a, 1.6), [0.24, 0.07, z], 0.045);
  part(h, G.box, mat(0x2a1a14), [0.2, -0.13, 0], [0.12, 0.03, 0.2]);
  return { h, ears };
}
function humanHead(parent, pos, hoodColor) {
  const h = group(parent, pos);
  part(h, G.sphere, mat(0xd9a77e), [0, 0, 0], 0.22);
  part(h, G.box, mat(0x3a1f1a), [0.06, -0.06, 0], [0.36, 0.14, 0.42]);        // kerchief over nose and mouth
  for (const z of [0.09, -0.09]) part(h, G.sphere, mat(0x15110f), [0.19, 0.05, z], 0.035);
  if (hoodColor !== undefined) { part(h, G.sphere, mat(hoodColor), [-0.05, 0.05, 0], [0.26, 0.26, 0.26]); part(h, G.cone, mat(hoodColor), [-0.2, 0.2, 0], [0.13, 0.34, 0.13], [0, 0, 1.0]); }
  return h;
}

export function makeEnemy(type) {
  const root = new THREE.Group(), body = group(root);
  const m = { root, body, type };
  const leather = mat(0x6b4a2b), darkL = mat(0x3c2a1c), iron = mat(0x70767f, { metalness: 0.7, roughness: 0.4 }), wood = mat(0x7a5a36);
  if (type === 'footpad') {            // goblin cutpurse: small, quick, all ears
    m.legs = [-1, 1].map((sgn) => { const l = limb(body, [0, 0.3, sgn * 0.12], 0.15, 0.14, darkL, mat(GOB), 0.065); part(l.b, G.sphere, darkL, [0.05, -0.14, 0], [0.13, 0.07, 0.09]); return l; });
    m.torso = group(body, [0, 0.3, 0]);
    part(m.torso, G.cap, leather, [0, 0.14, 0], [0.2, 0.1, 0.19]);
    part(m.torso, G.cyl, darkL, [0, 0.02, 0], [0.21, 0.05, 0.2]);
    part(m.torso, G.box, mat(0x8a2a22), [-0.05, 0.25, 0], [0.34, 0.06, 0.4]);
    const gh = goblinHead(m.torso, [0.03, 0.44, 0]); m.head = gh.h; m.ears = gh.ears;
    m.arms = [-1, 1].map((sgn) => limb(m.torso, [0, 0.26, sgn * 0.23], 0.14, 0.13, mat(GOB), mat(GOB), 0.055));
    const club = group(m.arms[1].b, [0, -0.13, 0]); club.rotation.z = -1.2;
    part(club, new THREE.CylinderGeometry(0.075, 0.035, 0.42, 8), wood, [0, 0.2, 0]);
    part(club, G.sphere, iron, [0, 0.4, 0], 0.07);
  } else if (type === 'bruiser') {     // human strongarm: spiked helm, spiked shield held out front
    m.legs = [-1, 1].map((sgn) => { const l = limb(body, [0, 0.62, sgn * 0.18], 0.32, 0.3, darkL, darkL, 0.13); part(l.b, G.box, mat(0x2a1c14), [0.07, -0.29, 0], [0.34, 0.13, 0.24]); return l; });
    m.torso = group(body, [0, 0.62, 0]);
    part(m.torso, G.cap, leather, [0, 0.36, 0], [0.36, 0.26, 0.38]);
    part(m.torso, G.cyl, darkL, [0, 0.04, 0], [0.36, 0.09, 0.38]);
    part(m.torso, G.sphere, mat(0x8f8068, { roughness: 1 }), [0, 0.68, 0], [0.4, 0.16, 0.44]);     // fur collar
    m.head = humanHead(m.torso, [0.02, 0.88, 0]);
    part(m.head, G.dome, iron, [0, 0.03, 0], [0.25, 0.26, 0.25]);
    for (const [x, z] of [[0, 0], [0.12, 0.13], [0.12, -0.13], [-0.14, 0]]) part(m.head, G.cone, mat(0xe6d9a8), [x, 0.33, z], [0.055, 0.26, 0.055]);
    for (const z of [0.44, -0.44]) part(m.torso, G.cone, mat(0xe6d9a8), [0, 0.74, z], [0.07, 0.3, 0.07], [z > 0 ? 0.7 : -0.7, 0, 0]);
    m.arms = [-1, 1].map((sgn) => limb(m.torso, [0, 0.6, sgn * 0.44], 0.3, 0.26, leather, mat(0xd9a77e), 0.1));
    m.shield = group(m.torso, [0.5, 0.3, 0.12]);
    part(m.shield, G.cyl, wood, [0, 0, 0], [0.56, 0.08, 0.56], [0, 0, Math.PI / 2]);
    part(m.shield, G.cyl, iron, [0.01, 0, 0], [0.6, 0.05, 0.6], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 6; i++) { const a = i * 1.047; part(m.shield, G.cone, mat(0xe6d9a8), [0.16, Math.sin(a) * 0.36, Math.cos(a) * 0.36], [0.06, 0.26, 0.06], [0, 0, -Math.PI / 2]); }
    part(m.shield, G.cone, mat(0xe6d9a8), [0.2, 0, 0], [0.09, 0.36, 0.09], [0, 0, -Math.PI / 2]);
    const club = group(m.arms[0].b, [0, -0.26, 0]); club.rotation.z = -0.4;
    part(club, new THREE.CylinderGeometry(0.1, 0.045, 0.7, 8), wood, [0, 0.3, 0]);
  } else if (type === 'glider') {      // goblin drifting under a patched canopy; the canopy is the bouncy bit
    m.canopy = group(body, [0, 0.55, 0]);
    part(m.canopy, G.dome, mat(0xc9a468, { roughness: 1, side: THREE.DoubleSide }), [0, 0, 0], [0.62, 0.34, 0.56]);
    part(m.canopy, G.dome, mat(0x9a4a3a, { roughness: 1 }), [0.2, 0.03, 0.1], [0.3, 0.3, 0.3]);
    part(m.canopy, G.dome, mat(0x5f7a4a, { roughness: 1 }), [-0.26, 0.02, -0.12], [0.26, 0.28, 0.26]);
    for (const [x, z] of [[0.5, 0.2], [-0.5, 0.2], [0.5, -0.2], [-0.5, -0.2]]) part(m.canopy, G.cyl, darkL, [x * 0.55, -0.22, z * 0.6], [0.01, 0.5, 0.01], [z * 0.8, 0, -x * 0.9]);
    m.torso = group(body, [0, 0.02, 0]);
    part(m.torso, G.cap, leather, [0, 0.1, 0], [0.13, 0.08, 0.13]);
    const gh = goblinHead(m.torso, [0.02, 0.3, 0], 0.72); m.head = gh.h; m.ears = gh.ears;
    m.arms = [-1, 1].map((sgn) => { const l = limb(m.torso, [0, 0.2, sgn * 0.14], 0.12, 0.12, mat(GOB), mat(GOB), 0.04); l.a.rotation.z = 2.9; return l; });
    m.legs = [-1, 1].map((sgn) => limb(m.torso, [0, 0.03, sgn * 0.08], 0.11, 0.1, darkL, mat(GOB), 0.045));
  } else if (type === 'archer') {      // hooded human kneeling behind a crossbow
    part(body, G.box, darkL, [-0.18, 0.12, 0.14], [0.5, 0.2, 0.2]);                 // back leg folded under
    part(body, G.cap, darkL, [0.18, 0.28, -0.14], [0.11, 0.3, 0.11]);               // front knee up
    part(body, G.box, mat(0x2a1c14), [0.3, 0.07, -0.14], [0.3, 0.13, 0.2]);
    m.torso = group(body, [0, 0.42, 0]);
    part(m.torso, G.cap, mat(0x55613a), [0, 0.2, 0], [0.27, 0.2, 0.28]);
    part(m.torso, G.cyl, darkL, [0, -0.02, 0], [0.28, 0.07, 0.29]);
    part(m.torso, G.cyl, wood, [-0.26, 0.3, 0.08], [0.08, 0.5, 0.08], [0, 0, 0.3]);           // quiver
    for (const dx of [-0.03, 0.03]) part(m.torso, G.cone, mat(0xe9e2d0), [-0.33 + dx, 0.6, 0.08], [0.03, 0.14, 0.03], [0, 0, 0.3]);
    m.head = humanHead(m.torso, [0.03, 0.6, 0], 0x33452a);
    m.bow = group(m.torso, [0.3, 0.3, 0]);
    part(m.bow, G.box, wood, [0.18, 0, 0], [0.62, 0.07, 0.08]);
    part(m.bow, G.box, darkL, [0.46, 0.01, 0], [0.06, 0.05, 0.74]);
    m.bolt = part(m.bow, G.cyl, mat(0xe9e2d0), [0.3, 0.05, 0], [0.018, 0.5, 0.018], [0, 0, Math.PI / 2]);
    m.arms = [-1, 1].map((sgn) => { const l = limb(m.torso, [0.02, 0.36, sgn * 0.3], 0.22, 0.22, mat(0x55613a), mat(0xd9a77e), 0.075); l.a.rotation.z = 1.25; l.b.rotation.z = 0.3; l.a.rotation.x = -sgn * 0.5; return l; });
  }
  return m;
}

// near: 0..1, how close the heroes are (bandits get worked up as you approach)
export function poseEnemy(m, e, time, near = 0) {
  const t = e.t;
  if (m.type === 'footpad') {
    const ph = t * 10, s = Math.sin(ph), c = Math.cos(ph);
    m.legs[0].a.rotation.z = s * 0.8; m.legs[1].a.rotation.z = -s * 0.8;
    m.legs[0].b.rotation.z = -(0.2 + Math.max(0, c) * 1.0); m.legs[1].b.rotation.z = -(0.2 + Math.max(0, -c) * 1.0);
    m.body.position.y = Math.abs(c) * 0.06 + near * Math.abs(Math.sin(t * 13)) * 0.12;
    m.torso.rotation.z = -0.2 + s * 0.06; m.head.rotation.z = 0.2 + Math.sin(ph * 0.5) * 0.08; m.head.rotation.y = Math.sin(t * 2.3) * 0.25;
    m.arms[0].a.rotation.z = -s * 0.8; m.arms[0].b.rotation.z = 0.7;
    m.arms[1].a.rotation.z = near > 0.3 ? 2.6 + Math.sin(t * 14) * 0.35 : s * 0.8 + 0.4; m.arms[1].b.rotation.z = 0.5;
    m.ears[0].rotation.x = 1.25 + Math.sin(t * 7) * 0.15 - near * 0.4; m.ears[1].rotation.x = -1.25 - Math.sin(t * 7 + 1) * 0.15 + near * 0.4;
  } else if (m.type === 'bruiser') {
    const ph = t * 5.2, s = Math.sin(ph), c = Math.cos(ph);
    m.legs[0].a.rotation.z = s * 0.55; m.legs[1].a.rotation.z = -s * 0.55;
    m.legs[0].b.rotation.z = -(0.15 + Math.max(0, c) * 0.8); m.legs[1].b.rotation.z = -(0.15 + Math.max(0, -c) * 0.8);
    m.body.position.y = Math.abs(c) * 0.05; m.body.rotation.z = s * 0.035;
    m.torso.rotation.z = -0.1; m.torso.rotation.y = s * 0.12; m.head.rotation.y = Math.sin(t * 1.3) * 0.2 - s * 0.08;
    m.shield.position.y = 0.3 + Math.abs(c) * 0.04 + near * 0.12; m.shield.rotation.z = Math.sin(ph) * 0.05 + near * 0.12;
    m.arms[1].a.rotation.z = 1.1; m.arms[1].b.rotation.z = 0.9;
    m.arms[0].a.rotation.z = near > 0.4 ? 2.4 + Math.sin(t * 9) * 0.3 : -s * 0.4 - 0.2; m.arms[0].b.rotation.z = 0.5;
  } else if (m.type === 'glider') {
    const sw = Math.sin(t * 2.1);
    m.body.rotation.z = sw * 0.14; m.torso.rotation.z = -sw * 0.3;
    const puff = 1 + Math.sin(t * 4.2) * 0.05;
    m.canopy.scale.set(puff, 2 - puff, puff);
    m.legs[0].a.rotation.z = Math.sin(t * 9) * 0.7; m.legs[1].a.rotation.z = -Math.sin(t * 9) * 0.7; m.legs[0].b.rotation.z = m.legs[1].b.rotation.z = -0.6;
    m.head.rotation.y = Math.sin(t * 1.7) * 0.5; m.ears[0].rotation.x = 1.25 + sw * 0.25; m.ears[1].rotation.x = -1.25 + sw * 0.25;
  } else if (m.type === 'archer') {
    const draw = Math.max(0, 1 - e.cool / 0.6), recoil = e.cool > 2.2 ? (e.cool - 2.2) / 0.3 : 0;   // tense before the shot, kick after
    m.torso.rotation.z = -0.12 + Math.sin(t * 1.8) * 0.025 - draw * 0.08 + recoil * 0.22;
    m.bow.position.x = 0.3 - recoil * 0.12; m.bow.rotation.z = recoil * 0.25 + Math.sin(t * 1.8) * 0.02;
    m.bolt.visible = e.cool < 1.6; m.head.rotation.z = -draw * 0.12; m.head.rotation.y = Math.sin(t * 0.9) * 0.1 * (1 - draw);
  }
}

export function makeArrow() {
  const g = new THREE.Group();
  part(g, G.cyl, mat(0xd8c9a0), [0, 0, 0], [0.025, 0.7, 0.025], [0, 0, Math.PI / 2]);
  part(g, G.cone, mat(0xb9c2cc, { metalness: 0.8, roughness: 0.3 }), [0.4, 0, 0], [0.06, 0.16, 0.06], [0, 0, -Math.PI / 2]);
  part(g, G.box, mat(0xb8402f), [-0.3, 0, 0], [0.16, 0.12, 0.01]);
  part(g, G.box, mat(0xb8402f), [-0.3, 0, 0], [0.16, 0.01, 0.12]);
  return g;
}

// ------------------------------------------------------------------ props
export function makeWeaponPickup() {
  const root = new THREE.Group();
  const sword = makeSword(); sword.position.y = -0.4; sword.scale.setScalar(0.95);
  const staff = makeStaff(); staff.position.y = -0.55; staff.scale.setScalar(0.85);
  root.add(sword, staff);
  halo(root, 0xfff0b0, 2.4, 0.5);
  return { root, sword, staff };
}
export function makeShieldPickup() {
  const root = new THREE.Group();
  const shield = makeRoundShield(); shield.scale.setScalar(1.1);
  const orb = new THREE.Group();
  part(orb, G.sphere, glow(0x7fe9ff, 1.4), [0, 0, 0], 0.22);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 30), glow(0xbff6ff, 2)); orb.add(ring);
  root.add(shield, orb);
  halo(root, 0xa8e8ff, 2.4, 0.5);
  return { root, shield, orb, ring };
}
export function makeMoonstone() {
  const root = new THREE.Group();
  part(root, G.octa, glow(0xcfe6ff, 2.2), [0, 0, 0], [0.26, 0.38, 0.26]);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 36, Math.PI * 1.4), glow(0xffffff, 2.5)); root.add(ring);
  halo(root, 0xbfdcff, 3.4, 0.75);
  return { root, ring };
}
export function makeBouncer() {
  const root = new THREE.Group();
  part(root, new THREE.CylinderGeometry(0.3, 0.42, 0.5, 12), mat(0xefe2c8), [0, 0.25, 0]);
  const cap = group(root, [0, 0.45, 0]);
  part(cap, G.dome, mat(0xd9532f, { roughness: 0.5 }), [0, 0, 0], [1.0, 0.5, 1.0]);
  part(cap, G.cyl, mat(0xf3d9c4), [0, 0, 0], [0.95, 0.06, 0.95]);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; part(cap, G.sphere, mat(0xfff4e0), [Math.cos(a) * 0.55, 0.3, Math.sin(a) * 0.55], [0.14, 0.06, 0.14]); }
  part(cap, G.sphere, mat(0xfff4e0), [0, 0.47, 0], [0.18, 0.06, 0.18]);
  return { root, cap };
}
export function makeBramble(w, h) {
  const root = new THREE.Group();
  const stem = mat(0x4a1f2a, { roughness: 0.9 }), thorn = mat(0xc9b08a);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 16; i++) {
    const x = (rnd() - 0.5) * w, y = rnd() * h, z = (rnd() - 0.5) * 2.4, r = 0.32 + rnd() * 0.3;
    const knot = part(root, G.ico, stem, [x, y, z], [r, r * 0.8, r], [rnd() * 3, rnd() * 3, 0]);
    for (let j = 0; j < 4; j++) {
      const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.3, rnd() - 0.5).normalize();
      const s = part(knot, G.cone, thorn, [d.x, d.y, d.z], [0.14, 0.6, 0.14]);
      s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    }
  }
  return { root };
}
export function makeDoor(exit) {
  const root = new THREE.Group();
  const bark = mat(0x3b2a1d, { roughness: 1 });
  part(root, new THREE.CylinderGeometry(1.5, 1.9, 4.4, 12), bark, [0, 2.2, -1.9]);
  part(root, G.cone, bark, [0, 0.5, -1.9], [2.6, 1.2, 2.2]);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: 0x06070a }));
  hole.scale.set(0.75, 1.25, 1); hole.position.set(0, 1.15, -0.36); root.add(hole);
  const color = exit ? 0x8fd8ff : 0xffc46a;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), glow(color, 2.2));
  rim.scale.set(0.78, 1.28, 1); rim.position.set(0, 1.15, -0.34); root.add(rim);
  const light = halo(root, color, 4.5, 0.45, [0, 1.2, 0.1]);
  return { root, rim, light, hole };
}
export function makeLantern(big) {
  const root = new THREE.Group();
  const wood = mat(0x3b2a1d), iron = mat(0x23262b, { metalness: 0.6, roughness: 0.5 });
  const s = big ? 1.9 : 1;
  if (big) {
    for (const x of [-1.5, 1.5]) part(root, G.box, mat(0x6f7568, { roughness: 1 }), [x, 2.2, -0.6], [0.8, 4.4, 1.0]);
    part(root, G.box, mat(0x6f7568, { roughness: 1 }), [0, 4.7, -0.6], [4.4, 0.7, 1.2]);
    part(root, G.box, mat(0x4f7a3a, { roughness: 1 }), [0, 5.1, -0.6], [4.6, 0.18, 1.3]);
    part(root, G.cyl, iron, [0, 4.0, -0.6], [0.03, 0.9, 0.03]);
  } else {
    part(root, G.cyl, wood, [0, 1.25, -0.5], [0.09, 2.5, 0.09]);
    part(root, G.cyl, wood, [0.3, 2.42, -0.5], [0.05, 0.7, 0.05], [0, 0, Math.PI / 2]);
    part(root, G.cyl, iron, [0.6, 2.25, -0.5], [0.015, 0.3, 0.015]);
  }
  const lamp = group(root, big ? [0, 3.1, -0.6] : [0.6, 1.9, -0.5]);
  part(lamp, G.box, iron, [0, 0.25 * s, 0], [0.34 * s, 0.05 * s, 0.34 * s]);
  part(lamp, G.box, iron, [0, -0.25 * s, 0], [0.34 * s, 0.05 * s, 0.34 * s]);
  part(lamp, G.cone, iron, [0, 0.36 * s, 0], [0.22 * s, 0.2 * s, 0.22 * s]);
  const core = part(lamp, G.sphere, new THREE.MeshStandardMaterial({ color: 0x555a60, emissive: 0xffb347, emissiveIntensity: 0 }), [0, 0, 0], 0.17 * s);
  const glowS = halo(lamp, 0xffc46a, big ? 9 : 5, 0, [0, 0, 0.2]);
  const light = new THREE.PointLight(0xffb347, 0, big ? 26 : 14, 1.6); lamp.add(light);
  return { root, lamp, core, glowS, light, big };
}
export function makeShrine() {
  const root = new THREE.Group();
  const stone = mat(0x77806f, { roughness: 1 });
  part(root, G.cyl, stone, [0, 0.12, -0.6], [1.3, 0.24, 1.3]);
  for (const x of [-0.95, 0.95]) part(root, G.box, stone, [x, 1.1, -0.9], [0.42, 2.0, 0.42], [0, 0, x * 0.08]);
  part(root, G.box, mat(0x4f7a3a, { roughness: 1 }), [0, 0.26, -0.6], [1.9, 0.06, 1.6]);
  const crystal = part(root, G.octa, new THREE.MeshStandardMaterial({ color: 0xbfa8ff, emissive: 0x9a7bff, emissiveIntensity: 0.3, roughness: 0.3 }), [0, 1.7, -0.6], [0.3, 0.5, 0.3]);
  const glowS = halo(root, 0xb89cff, 5, 0, [0, 1.7, -0.3]);
  return { root, crystal, glowS };
}
export function makeKeg() {
  const root = new THREE.Group(), tilt = group(root, [0, 0.42, 0]), lay = group(tilt);
  const wood = mat(0x8a5f34, { roughness: 0.85 }), iron = mat(0x4a4f57, { metalness: 0.7, roughness: 0.45 });
  part(lay, new THREE.CylinderGeometry(0.34, 0.34, 0.84, 14), wood, [0, 0, 0]);
  part(lay, new THREE.CylinderGeometry(0.41, 0.41, 0.4, 14), wood, [0, 0, 0]);
  for (const y of [-0.28, 0.28]) part(lay, G.cyl, iron, [0, y, 0], [0.385, 0.06, 0.385]);
  for (const y of [-0.42, 0.42]) part(lay, G.cyl, mat(0x6b4726), [0, y, 0], [0.31, 0.02, 0.31]);
  part(lay, G.cyl, mat(0x2a1c14), [0.4, 0, 0], [0.05, 0.05, 0.05], [0, 0, Math.PI / 2]);   // bung
  return { root, tilt, lay };
}
export function makeCampfire() {
  const root = new THREE.Group();
  const log = mat(0x3a2618, { roughness: 1 });
  for (let i = 0; i < 4; i++) part(root, G.cyl, log, [0, 0.1, 0], [0.09, 0.9, 0.09], [Math.PI / 2, 0, 0]).rotation.set(Math.PI / 2 - 0.25, 0, i * 0.8);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; part(root, G.ico, mat(0x777c74, { roughness: 1 }), [Math.cos(a) * 0.62, 0.08, Math.sin(a) * 0.62], [0.16, 0.12, 0.16]); }
  const flames = [[0xffb347, 0.3, 0.8], [0xff7a2f, 0.24, 0.6], [0xffe08a, 0.16, 0.5]].map(([c, r, h], i) => {
    const f = part(root, G.cone, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), [(i - 1) * 0.12, 0.2 + h / 2, (i - 1) * 0.08], [r, h, r]);
    f.castShadow = false; f.userData = { h, r };
    return f;
  });
  const glowS = halo(root, 0xffa040, 5, 0.55, [0, 0.6, 0.3]);
  const light = new THREE.PointLight(0xff9a4a, 22, 12, 1.6); light.position.set(0, 1, 0.8); root.add(light);
  return { root, flames, glowS, light };
}
export const geo = G;
export const material = mat;
export const glowing = glow;
