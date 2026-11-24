// Modelled scenery: trees, rocks, tents, walls and the rest, listed in
// assets/models/props/props.json by category. Loaded once; the renderer draws
// many copies of each with instancing.
import { GLTFLoader } from '../vendor/three/examples/jsm/loaders/GLTFLoader.js';

const BASE = 'assets/models/props/';
const cats = {};
let ready = false;

export const propsReady = () => ready;
export const propCats = () => cats;

export function loadProps(onReady = () => {}) {
  fetch(BASE + 'props.json', { cache: 'no-cache' }).then((r) => r.json()).then((list) => {
    const loader = new GLTFLoader();
    let left = 0;
    const done = () => { if (--left === 0) { ready = true; onReady(); } };
    for (const cat in list) for (const entry of list[cat]) {
      left++;
      loader.load(BASE + entry.file, (g) => {
        g.scene.updateMatrixWorld(true);
        const meshes = [];
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          if (o.material && 'metalness' in o.material) { o.material.metalness = 0; o.material.flatShading = true; }     // every pack is drawn faceted, so they read as one hand
          meshes.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() });
        });
        if (meshes.length && entry.h > 0) (cats[cat] = cats[cat] || []).push({ ...entry, meshes });
        done();
      }, undefined, done);
    }
  }).catch(() => { /* no props: the built-in scenery stays */ });
}
