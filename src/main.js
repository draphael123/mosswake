// Placeholder scene: proves the 3D-on-a-2D-plane setup (side-on camera, fog,
// layered depth) before the game itself is built. Replaced by the real level.
import * as THREE from 'three';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1512);
scene.fog = new THREE.Fog(0x0b1512, 14, 60);

// Narrow field of view from far back keeps the side-on, near-orthographic read
// while still giving real parallax between depth layers.
const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 200);
camera.position.set(0, 4, 26);
camera.lookAt(0, 3.5, 0);

scene.add(new THREE.HemisphereLight(0x9fd6b0, 0x1a120a, 0.9));
const sun = new THREE.DirectionalLight(0xffe2a8, 2.2);
sun.position.set(-8, 14, 6);
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.BoxGeometry(200, 2, 60),
  new THREE.MeshStandardMaterial({ color: 0x24402a, roughness: 1 }),
);
ground.position.set(0, -1, -20);
scene.add(ground);

// Deterministic scatter so the scene is the same on every load.
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3c, roughness: 0.9 });
for (let i = 0; i < 70; i++) {
  const depth = -2 - rand() * 50;
  const height = 8 + rand() * 14;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, height, 7), trunkMat);
  trunk.position.y = height / 2;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + rand() * 2.5, 1), leafMat);
  crown.position.y = height;
  tree.add(trunk, crown);
  tree.position.set((rand() - 0.5) * 120, 0, depth);
  scene.add(tree);
}

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

renderer.setAnimationLoop((ms) => {
  camera.position.x = Math.sin(ms / 9000) * 6;
  renderer.render(scene, camera);
});
