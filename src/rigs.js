// Authored, rigged characters loaded from glTF files, as an alternative to the
// characters built from primitives in models.js. Each is normalised to stand
// on its feet at a given height, facing +x like everything else in the game.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/three/examples/jsm/utils/SkeletonUtils.js';

// file, standing height in game units, the turn that makes the model face +x,
// and which of the file's clips serves each thing the game asks for.
const RIGS = {
  goblin: {
    file: 'assets/models/goblin.glb', height: 1.2, turn: Math.PI / 2,
    tint: [0.78, 1.15, 0.74], glow: 0x1c4212,     // push it greener and lift it a little so it stands out from the grass
    size: 2.95, base: 0.014,        // its standing height and foot level as authored (its raw bounds are in a tiny pre-scale space)
    clips: { walk: /walk/i, run: /run|walk/i, idle: /idle/i, death: /death|die|dead/i, hit: /hit|hurt|react/i, attack: /attack|punch|slash|bite/i },
  },
};

const loaded = {};
export const hasRig = (name) => !!loaded[name];

export function loadRigs(onReady = () => {}) {
  const loader = new GLTFLoader();
  for (const name in RIGS) {
    const cfg = RIGS[name];
    loader.load(cfg.file, (gltf) => {
      const box = new THREE.Box3().setFromObject(gltf.scene), size = box.getSize(new THREE.Vector3());
      if (cfg.size) { size.y = cfg.size; box.min.y = cfg.base || 0; }
      if (!(size.y > 0)) return;
      gltf.scene.traverse((o) => { if (!o.isMesh || !o.material || !('metalness' in o.material)) return; o.material.metalness = 0; if (cfg.tint) o.material.color.setRGB(...cfg.tint); if (cfg.glow) { o.material.emissive.setHex(cfg.glow); o.material.emissiveIntensity = 0.9; } });   // no environment map here, so metal reads as black
      const clips = {};
      for (const state in cfg.clips) { const c = gltf.animations.find((a) => cfg.clips[state].test(a.name)); if (c) clips[state] = c; }
      loaded[name] = { cfg, scene: gltf.scene, clips, scale: cfg.height / size.y, lift: -box.min.y * (cfg.height / size.y), names: gltf.animations.map((a) => a.name) };
      onReady(name, loaded[name]);
    }, undefined, () => { /* no file, or it would not parse: the built-in models stay in use */ });
  }
}

// One independent copy with its own skeleton, materials and animation state.
export function spawnRig(name) {
  const L = loaded[name];
  const inner = cloneSkinned(L.scene);
  inner.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); } });
  inner.scale.setScalar(L.scale); inner.position.y = L.lift; inner.rotation.y = L.cfg.turn;
  const root = new THREE.Group(); root.add(inner);
  const mixer = new THREE.AnimationMixer(inner), actions = {};
  for (const state in L.clips) actions[state] = mixer.clipAction(L.clips[state]);
  let cur = null;
  return {
    root, inner,
    // Cross-fade to the clip for a state; `once` holds its last frame.
    play(state, { speed = 1, once = false } = {}) {
      const a = actions[state] || actions.idle || actions.walk || Object.values(actions)[0];
      if (!a) return;
      a.timeScale = speed;
      if (a === cur) return;
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once;
      a.fadeIn(0.14).play();
      if (cur) cur.fadeOut(0.14);
      cur = a;
    },
    update(dt) { mixer.update(dt); },
  };
}
