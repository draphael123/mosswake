// Authored, rigged characters loaded from glTF files, as an alternative to the
// characters built from primitives in models.js. Each is normalised to stand
// on its feet at a given height, facing +x like everything else in the game.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/three/examples/jsm/utils/SkeletonUtils.js';

// The knight and mage share one skeleton and one set of clips.
const HERO_CLIPS = {
  idle: /^Idle$/, run: /^Running_A$/, walk: /^Walking_A$/, air: /^Jump_Idle$/, dash: /^Dodge_Forward$/, hit: /^Hit_A$/, death: /^Death_A$/,
  cheer: /^Cheer$/, duck: /^Sit_Floor_Idle$/, carry: /^Unarmed_Idle$/, skid: /^Dodge_Backward$/,
  jumpStart: /^Jump_Start$/, land: /^Jump_Land$/, pickup: /^PickUp$/, throw: /^Throw$/,
};

// file; standing height in game units; the turn that makes the model face +x;
// its height and foot level as authored (when its raw bounds cannot be trusted);
// which of the file's clips serves each thing the game asks for; parts to hide
// for good; and parts that show only while something is held.
const RIGS = {
  goblin: {
    file: 'assets/models/goblin.glb', height: 1.2, turn: Math.PI / 2, size: 2.95, base: 0.014,
    tint: [0.78, 1.15, 0.74], glow: 0x1c4212,     // push it greener and lift it a little so it stands out from the grass
    clips: { walk: /walk/i, run: /run|walk/i, idle: /idle/i, death: /death|die|dead/i, hit: /hit|hurt|react/i, dizzy: /hit|hurt|react/i, jump: /jump/i, attack: /attack|punch|slash|bite/i },
  },
  spider: { file: 'assets/models/spider.glb', height: 0.5, turn: Math.PI / 2, size: 2.0, base: 0, clips: { walk: /Walk/, idle: /Idle/, death: /Death/, attack: /Attack/ } },
  frog: { file: 'assets/models/frog.glb', height: 0.5, turn: Math.PI / 2, size: 1.43, base: -0.033, clips: { idle: /Idle/, hop: /Jump/, death: /Death/ } },
  chief: {     // a heavy orc with a spiked club: the body of every mini-boss
    file: 'assets/models/chief.glb', height: 3.0, turn: Math.PI / 2, size: 3.06, base: -0.01,
    clips: { idle: /\|Idle$/, walk: /Walk$/, run: /Run$/, attack: /Weapon$/, punch: /Punch$/, hit: /HitReact$/, dizzy: /\|No$/, death: /Death$/, jump: /\|Jump$/, duck: /Duck$/, wave: /Wave$/, roar: /Yes$/ },
  },
  knight: {
    file: 'assets/models/knight.glb', height: 1.62, turn: Math.PI / 2, size: 2.32, base: 0,
    clips: { ...HERO_CLIPS, attack: /^1H_Melee_Attack_Slice_Diagonal$/, attack2: /^1H_Melee_Attack_Slice_Horizontal$/ },
    hide: /^(2H_Sword|1H_Sword_Offhand|Badge_Shield|Rectangle_Shield|Spike_Shield)$/, props: { weapon: /^1H_Sword$/, shield: /^Round_Shield$/ },
  },
  mage: {
    file: 'assets/models/mage.glb', height: 1.62, turn: Math.PI / 2, size: 2.2, base: 0,
    clips: { ...HERO_CLIPS, attack: /^Spellcast_Shoot$/ },
    hide: /^(1H_Wand|Spellbook|Spellbook_open)$/, props: { weapon: /^2H_Staff$/ },
  },
};
const ONCE = new Set(['dash', 'hit', 'death', 'attack', 'attack2', 'skid', 'hop', 'jump', 'punch', 'jumpStart', 'land', 'pickup', 'throw']);

const loaded = {};
export const hasRig = (name) => !!loaded[name];
export const rigInfo = () => Object.fromEntries(Object.entries(loaded).map(([k, v]) => [k, { clips: Object.fromEntries(Object.entries(v.clips).map(([s, c]) => [s, c.name])), all: v.names, nodes: v.nodes }]));

export function loadRigs(onReady = () => {}) {
  const loader = new GLTFLoader();
  for (const name in RIGS) {
    const cfg = RIGS[name];
    loader.load(cfg.file, (gltf) => {
      const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
      if (cfg.size) { size.y = cfg.size; box.min.y = cfg.base || 0; }
      if (!(size.y > 0)) return;
      const nodes = [];
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        nodes.push(o.name);
        if (!o.material || !('metalness' in o.material)) return;
        o.material.metalness = 0;                      // no environment map here, so metal reads as black
        if (cfg.tint) o.material.color.setRGB(...cfg.tint);
        if (cfg.glow) { o.material.emissive.setHex(cfg.glow); o.material.emissiveIntensity = 0.9; }
      });
      const clips = {};
      for (const state in cfg.clips) { const c = gltf.animations.find((a) => cfg.clips[state].test(a.name)); if (c) clips[state] = c; }
      loaded[name] = { cfg, scene: gltf.scene, clips, scale: cfg.height / size.y, lift: -box.min.y * (cfg.height / size.y), names: gltf.animations.map((a) => a.name), nodes };
      onReady(name, loaded[name]);
    }, undefined, () => { /* no file, or it would not parse: the built-in models stay in use */ });
  }
}

// One independent copy with its own skeleton, materials and animation state.
export function spawnRig(name, variant = {}) {
  const L = loaded[name], cfg = L.cfg;
  const inner = cloneSkinned(L.scene), props = {};
  inner.traverse((o) => {
    if (cfg.hide && cfg.hide.test(o.name)) o.visible = false;
    for (const key in cfg.props || {}) if (cfg.props[key].test(o.name)) { props[key] = o; o.visible = false; }
    if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); }
  });
  const size = (variant.height || cfg.height) / cfg.height;
  inner.scale.setScalar(L.scale * size); inner.position.y = L.lift * size; inner.rotation.y = cfg.turn;
  if (variant.mul) inner.traverse((o) => { if (o.isMesh && o.material.color) o.material.color.multiply(new THREE.Color(...variant.mul)); });
  if (variant.tint) inner.traverse((o) => { if (o.isMesh && o.material.color) { o.material.color.setRGB(...variant.tint); if (variant.glow !== undefined) o.material.emissive.setHex(variant.glow); } });
  const root = new THREE.Group(); root.add(inner);
  const mixer = new THREE.AnimationMixer(inner), actions = {};
  for (const state in L.clips) actions[state] = mixer.clipAction(L.clips[state]);
  let cur = null, curState = '';
  const bones = {}; inner.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
  // Bones posed by hand this frame, with what they were before. They are put back before the next frame's
  // animation runs: a clip that has no track for a bone would otherwise leave each frame's turn on top of the last.
  const posed = new Map();
  const keep = (b) => { if (!posed.has(b)) posed.set(b, b.quaternion.clone()); };
  return {
    root, inner,
    has: (state) => !!actions[state],
    // Cross-fade to the clip for a state. One-shot states hold their last frame;
    // `restart` plays a one-shot again from the top (a second swing, a second dash).
    // `at` starts a clip part-way through, as a fraction of its length (past a wind-up the game has no time for).
    play(state, { speed = 1, restart = false, fade = 0.12, at = 0 } = {}) {
      const a = actions[state] || actions.idle || actions.walk || Object.values(actions)[0];
      if (!a) return;
      a.timeScale = speed;
      if (a === cur && !(restart && curState !== state + '*')) return;
      const once = ONCE.has(state);
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
      if (at) a.time = at * a.getClip().duration;
      a.fadeIn(fade).play();
      if (cur && cur !== a) cur.fadeOut(fade);
      cur = a; curState = state + (restart ? '*' : '');
    },
    hold(key, on) { if (props[key]) props[key].visible = !!on; },
    // Fix something of our own to a bone. `at` is where it sits on the standing model, in game units
    // from the feet (x forward, y up). Must be called straight after spawning, before any animation.
    attach(bone, obj, at) {
      root.add(obj); obj.position.set(at[0], at[1], at[2]);
      if (!bones[bone]) return obj;
      root.updateWorldMatrix(true, true); bones[bone].attach(obj);
      return obj;
    },
    bonePos(bone) { const b = bones[bone]; if (!b) return null; root.updateWorldMatrix(true, true); return root.worldToLocal(b.getWorldPosition(new THREE.Vector3())); },
    tintPart(match, hex) { inner.traverse((o) => { if (o.isMesh && match.test(o.name) && o.material.color) o.material.color.setHex(hex); }); },
    // Turn a chain of bones (shoulder, elbow, wrist) so the limb points at a spot in the world. Call after update().
    reach(names, target, weight = 1) {
      for (let i = 0; i < names.length - 1; i++) {
        const b = bones[names[i]], c = bones[names[i + 1]];
        if (!b || !c) return;
        root.updateWorldMatrix(true, true);
        keep(b);
        b.getWorldPosition(vA); c.getWorldPosition(vB); vB.sub(vA).normalize(); vC.copy(target).sub(vA).normalize();
        qA.setFromUnitVectors(vB, vC); b.getWorldQuaternion(qB); b.parent.getWorldQuaternion(qC);
        qC.invert().multiply(qA).multiply(qB);
        if (weight >= 1) b.quaternion.copy(qC); else b.quaternion.slerp(qC, weight);
      }
    },
    // Swing a bone about the axis the game is viewed along (positive is anticlockwise on screen). Call after update(), parents first.
    turn(name, angle) {
      const b = bones[name]; if (!b || !angle) return;
      keep(b);
      root.updateWorldMatrix(true, true);
      b.getWorldQuaternion(qB); b.parent.getWorldQuaternion(qC);
      qA.setFromAxisAngle(vA.set(0, 0, 1), angle);
      b.quaternion.copy(qC.invert().multiply(qA).multiply(qB));
    },
    length: (state) => (L.clips[state] ? L.clips[state].duration : 0),
    // Reshape the body: a bone's size carries to everything hung from it.
    scaleBone(name, x, y = x, z = x) { if (bones[name]) bones[name].scale.set(x, y, z); },
    // Where a bone is, in the rig's own space, at a given moment of a clip. For timing clips against the rules.
    probe(state, time, bone) { const a = actions[state]; if (!a) return null; mixer.stopAllAction(); a.reset().play(); a.time = time; mixer.update(0); cur = null; return this.bonePos(bone); },
    update(dt) { for (const [b, q] of posed) b.quaternion.copy(q); posed.clear(); mixer.update(dt); },
  };
}
