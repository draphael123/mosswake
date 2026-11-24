// Draws a sim state: real 3D models and lighting, gameplay on the z = 0 plane,
// a narrow lens from far back so depth layers slide past each other.
import * as THREE from 'three';
import * as M from './models.js';
import { view as rules, HEROES } from './sim.js';
import { hasRig, spawnRig } from './rigs.js';
import { propsReady, propCats } from './props.js';

// Which enemies have an authored, rigged model to use in place of the built-in one.
const RIG_FOR = {
  footpad: { rig: 'goblin', height: 1.2 },
  rogue: { rig: 'goblin', height: 1.25, tint: [0.5, 0.72, 0.62], glow: 0x10241c },
  bruiser: { rig: 'goblin', height: 1.85, tint: [0.72, 0.95, 0.5], glow: 0x1c3410 },
  gknight: { rig: 'goblin', height: 1.75, tint: [0.72, 0.85, 0.95], glow: 0x14202c },
  archer: { rig: 'goblin', height: 1.3, tint: [0.62, 0.95, 0.6], glow: 0x183414 },
  glider: { rig: 'goblin', height: 0.64 },
  spider: { rig: 'spider', height: 0.58 },
  frog: { rig: 'frog', height: 0.64 },
};

const FOG = 0x1f463d;
// How each stretch of the road is lit: fog, sky light, sun colour, sun strength, drifting motes.
const MOODS = {
  glade: [0x1f463d, 0xb4ead6, 0xffe2ac, 3.3, 0xd6ec8f],
  grove: [0x123f4a, 0x9fe6ee, 0xc9f1ff, 2.5, 0x8ff0e0],
  camp: [0x3b3322, 0xf5d9a2, 0xffbe72, 3.5, 0xffc27a],
  ravine: [0x1b3552, 0xa8cdf5, 0xd6e6ff, 2.4, 0xcfe4ff],
  autumn: [0x46331c, 0xf2c68a, 0xffac5a, 3.3, 0xff9a3a],
  ruins: [0x282646, 0xc3b8f5, 0xd9d0ff, 2.6, 0xc9b8ff],
  dusk: [0x5a3550, 0xffc9a0, 0xff9a5a, 3.0, 0xffb070], ember: [0x3a2030, 0xffb088, 0xff7a40, 2.6, 0xff8a40],
  hollow: [0x4a3418, 0xffdc9a, 0xffc070, 3.0, 0xffd070], heartwood: [0x3a2410, 0xffc880, 0xffa850, 2.6, 0xffb040],
  marsh: [0x5a6468, 0xd0dcd8, 0xdfe6e0, 2.3, 0xcfe0d0], mire: [0x3e4458, 0xb8c0e0, 0xc8d0f0, 2.0, 0xb0b8ff],
  keep: [0x161c3a, 0x9fb0ff, 0xb8c8ff, 2.2, 0xa0b8ff], keepDeep: [0x10142c, 0x8f9cf0, 0xa8b4ff, 2.0, 0xffb060],
  tower: [0x1c1612, 0xe0b890, 0xffb070, 2.3, 0xffa050], towerHigh: [0x161420, 0xc8b0c0, 0xff9a5a, 2.1, 0xff8a40],      // torchlit stone, no sky
  hills: [0x4a5d34, 0xfff2c2, 0xffe0a0, 4.1, 0xfff0a0],
};
const FOV = 30, ZOOMS = { close: 18.5, normal: 22, far: 26, macro: 5.5 };      // macro is for inspecting models up close

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

function noiseTexture(base, spread, streak = 0, size = 256, blots = 0) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), r = rng(base[0] * 7 + base[1] * 3 + base[2] + 1);
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, size, size);
  for (let i = 0; i < blots; i++) {
    const k = (r() - 0.5) * spread * 0.9, bx = r() * size, by = r() * size, br = size * (0.08 + r() * 0.16);
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const g = x.createRadialGradient(bx + ox, by + oy, 0, bx + ox, by + oy, br);
      g.addColorStop(0, `rgba(${Math.round(base[0] + k)},${Math.round(base[1] + k)},${Math.round(base[2] + k * 0.6)},0.5)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, size, size);
    }
  }
  for (let i = 0; i < 5200; i++) {
    const k = (r() - 0.5) * spread, w = 2 + r() * 5;
    x.fillStyle = `rgba(${Math.round(base[0] + k)},${Math.round(base[1] + k)},${Math.round(base[2] + k * 0.7)},0.55)`;
    x.fillRect(r() * size, r() * size, streak ? 1.5 + r() * 2 : w, streak ? w * streak : w);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Box whose texture repeats by size instead of stretching.
// A skyline, white on clear, that tiles sideways: the far planes behind an open-air level.
function ridgeTexture(kind, seed) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), r = rng(seed); x.fillStyle = '#fff';
  const hill = (base, amp, n) => { const ph = r() * 6; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 8) x.lineTo(i, H - base - amp * (0.5 + 0.5 * Math.sin((i / W) * Math.PI * 2 * n + ph)) - amp * 0.3 * Math.sin((i / W) * Math.PI * 2 * (n * 2 + 1) + ph * 2)); x.lineTo(W, H); x.fill(); };
  if (kind === 'peaks') { for (let i = 0; i < 9; i++) { const px = (i / 9) * W + r() * 60, h = 110 + r() * 120, w = 120 + r() * 120; for (const o of [-W, 0, W]) { x.beginPath(); x.moveTo(px + o - w, H); x.lineTo(px + o - w * 0.2, H - h * 0.7); x.lineTo(px + o, H - h); x.lineTo(px + o + w * 0.3, H - h * 0.6); x.lineTo(px + o + w, H); x.fill(); } } hill(30, 20, 2); }
  else if (kind === 'hills') { hill(70, 70, 2); hill(40, 50, 3); }
  else if (kind === 'trees') { hill(60, 30, 2); for (let i = 0; i < 70; i++) { const px = r() * W, rad = 26 + r() * 34, py = H - 70 - r() * 50; for (const o of [-W, 0, W]) { x.beginPath(); x.arc(px + o, py, rad, 0, 7); x.fill(); x.fillRect(px + o - 4, py, 8, H); } } }
  else if (kind === 'pines') { hill(50, 30, 2); for (let i = 0; i < 60; i++) { const px = r() * W, h = 70 + r() * 90, w = 22 + r() * 16, by = H - 40 - r() * 30; for (const o of [-W, 0, W]) { x.beginPath(); x.moveTo(px + o - w, by); x.lineTo(px + o, by - h); x.lineTo(px + o + w, by); x.fill(); x.fillRect(px + o - w, by, w * 2, H); } } }
  else if (kind === 'dead') { hill(36, 26, 2); x.strokeStyle = '#fff'; x.lineCap = 'round'; for (let i = 0; i < 26; i++) { const px = r() * W, h = 70 + r() * 110; for (const o of [-W, 0, W]) { x.lineWidth = 7; x.beginPath(); x.moveTo(px + o, H); x.lineTo(px + o + 6, H - h); x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(px + o + 3, H - h * 0.6); x.lineTo(px + o - 28, H - h * 0.85); x.moveTo(px + o + 4, H - h * 0.75); x.lineTo(px + o + 30, H - h); x.stroke(); } } }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Coursed stone for the inside of the keep.
function masonryTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'), r = rng(4242);
  x.fillStyle = '#3a3840'; x.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) for (let i = -1; i < 4; i++) {
    const k = 104 + Math.round((r() - 0.5) * 34), bx = i * 64 + (row % 2) * 32 + 2, by = row * 32 + 2;
    x.fillStyle = `rgb(${k},${k - 2},${k + 8})`; x.fillRect(bx, by, 60, 28);
    x.fillStyle = 'rgba(255,255,255,0.07)'; x.fillRect(bx, by, 60, 3); x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(bx, by + 24, 60, 4);
    for (let j = 0; j < 14; j++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.06)`; x.fillRect(bx + r() * 56, by + r() * 24, 2 + r() * 5, 1 + r() * 3); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function tiledBox(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile, uv.getY(k) * dims[f][1] / tile); }
  return g;
}

// Many copies of one shape. The copies are gathered while a level is built and
// then cut into stretches along the road (CELL wide), each its own instanced mesh
// with real bounds, so whatever is off screen is skipped in the view and in the shadow pass.
const CELL = 28;
class Batch {
  constructor(scene, geo, material, max, shadow = false, receive = false) {
    Object.assign(this, { scene, geo, material, max, shadow, receive, n: 0, cells: new Map(), o: new THREE.Object3D() });
    Batch.open.push(this);
  }
  add(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    const o = this.o; o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix();
    this.push(x, o.matrix);
  }
  push(x, matrix) {
    if (this.n >= this.max) return;
    this.n++;
    const key = Math.floor(x / CELL); let list = this.cells.get(key);
    if (!list) this.cells.set(key, list = []);
    for (let i = 0; i < 16; i++) list.push(matrix.elements[i]);
  }
  build() {
    for (const list of this.cells.values()) {
      const im = new THREE.InstancedMesh(this.geo, this.material, list.length / 16);
      im.instanceMatrix.array.set(list); im.castShadow = this.shadow; im.receiveShadow = this.receive;
      im.computeBoundingSphere(); im.matrixAutoUpdate = false; this.scene.add(im);
    }
    this.cells.clear();
  }
  static finish() { for (const b of Batch.open) b.build(); Batch.open.length = 0; }
}
Batch.open = [];

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 30, 105);
  scene.background = new THREE.Color(FOG);
  const camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 400);
  const options = { quality: 'high', glow: true, shake: true, zoom: 'normal', sat: 1.3, exposure: 1.15, particles: 1, flashes: true, rigs: true, steady: true, lead: 2.6, aura: true, skins: {} };
  // Steady frame rate: when frames are being missed the picture is drawn a little smaller and scaled up,
  // and it is tried at full size again later. A missed frame is one that took half as long again as the
  // quickest recent one, so this works whatever the display's refresh rate is.
  const res = { scale: 1, last: 0, base: 16.7, miss: 0, t: 0, since: 0, retry: 20000, grace: 2000 };
  function steadyRate() {
    const now = performance.now(), gap = now - res.last; res.last = now;
    if (!options.steady) { if (res.scale !== 1) { res.scale = 1; resize(); } return; }
    if (gap > 120 || gap < 2) return;                     // a load, a hidden tab, or a test stepping frames by hand
    if (res.grace > 0) { res.grace -= gap; return; }
    res.base = Math.min(res.base * 1.002, gap); res.miss += ((gap > res.base * 1.45 ? 1 : 0) - res.miss) * 0.02;
    res.t += gap; res.since += gap;
    if (res.t < 1200) return;
    res.t = 0;
    if (res.miss > 0.08 && res.scale > 0.61) { res.scale = Math.max(0.6, res.scale - 0.14); res.retry = Math.min(180000, res.retry * 2); res.since = 0; res.miss = 0; res.grace = 600; resize(); }
    else if (res.miss < 0.01 && res.scale < 1 && res.since > res.retry) { res.scale = Math.min(1, res.scale + 0.14); res.since = 0; res.grace = 600; resize(); }
  }

  // Glow: the scene is drawn to a float buffer, its brightest parts are blurred
  // at two sizes and added back, then graded and tone-mapped in one last pass.
  const post = (() => {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false; qScene.add(quad);
    const mk = (samples) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
    const full = mk(4), a = mk(0), b = mk(0), c = mk(0), d = mk(0);
    const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const flat = { vertexShader: vert, depthTest: false, depthWrite: false };
    const bright = new THREE.ShaderMaterial({ ...flat, toneMapped: false, uniforms: { t: { value: null } },
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(0.8, 1.7, l), 1.0); }' });
    const blur = new THREE.ShaderMaterial({ ...flat, toneMapped: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + d * 1.385).rgb + texture2D(t, vUv - d * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + d * 3.231).rgb + texture2D(t, vUv - d * 3.231).rgb) * 0.070; gl_FragColor = vec4(c, 1.0); }' });
    const final = new THREE.ShaderMaterial({ ...flat, uniforms: { t: { value: null }, b1: { value: null }, b2: { value: null }, glow: { value: 1 }, sat: { value: 1.3 } },
      fragmentShader: [
        'uniform sampler2D t; uniform sampler2D b1; uniform sampler2D b2; uniform float glow; uniform float sat; varying vec2 vUv;',
        'void main(){',
        '  vec3 c = texture2D(t, vUv).rgb;',
        '  c += (texture2D(b1, vUv).rgb * 0.5 + texture2D(b2, vUv).rgb * 0.8) * glow;',
        '  float l = dot(c, vec3(0.299, 0.587, 0.114));',
        '  c = mix(vec3(l), c, sat);',
        '  c *= mix(vec3(0.84, 0.98, 1.08), vec3(1.08, 1.0, 0.9), smoothstep(0.0, 0.8, l));',
        '  vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.8;',
        '  gl_FragColor = vec4(max(c, 0.0), 1.0);',
        '  #include <tonemapping_fragment>',
        '  #include <colorspace_fragment>',
        '}'].join('\n') });
    const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };
    return {
      setSize(w, h) { full.setSize(w, h); a.setSize(w >> 2, h >> 2); b.setSize(w >> 2, h >> 2); c.setSize(w >> 3, h >> 3); d.setSize(w >> 3, h >> 3); },
      render() {
        renderer.setRenderTarget(full); renderer.render(scene, camera);
        bright.uniforms.t.value = full.texture; pass(bright, a);
        const blurTo = (src, dst, dx, dy) => { blur.uniforms.t.value = src.texture; blur.uniforms.d.value.set(dx / dst.width, dy / dst.height); pass(blur, dst); };
        blurTo(a, b, 1, 0); blurTo(b, a, 0, 1);
        blurTo(a, c, 1, 0); blurTo(c, d, 0, 1); blurTo(d, c, 1.6, 0); blurTo(c, d, 0, 1.6);
        final.uniforms.sat.value = options.sat;
        final.uniforms.t.value = full.texture; final.uniforms.b1.value = a.texture; final.uniforms.b2.value = d.texture;
        pass(final, null);
      },
    };
  })();

  const hemi = new THREE.HemisphereLight(0xb4ead6, 0x3a2e1e, 1.25); scene.add(hemi);
  // Light from the sky itself: every surface picks up the level's sky colours, so shade is never flat.
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  function setEnvironment(sk) {
    const sc = new THREE.Scene(), geo = new THREE.SphereGeometry(10, 24, 16), pos = geo.attributes.position, col = [];
    const top = new THREE.Color(sk[0]), mid = new THREE.Color(sk[1]), low = new THREE.Color(sk[3]), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 10; c.copy(mid).lerp(y > 0 ? top : low, Math.min(1, Math.abs(y) * 1.4)); col.push(c.r, c.g, c.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    sc.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(sc, 0.04); scene.environment = envRT.texture; scene.environmentIntensity = 0.7;
    geo.dispose();
  }
  // A soft light from the lens side so faces are never in full shadow.
  const fill = new THREE.DirectionalLight(0xffeedd, 0.55); fill.position.set(3, 5, 20); scene.add(fill);
  // Soft dark pools under everything that stands on the ground.
  const blobs = [];
  for (let i = 0; i < 44; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: M.haloTexture(), color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })); q.rotation.x = -Math.PI / 2; q.visible = false; q.renderOrder = 2; scene.add(q); blobs.push(q); }
  const shadeC = document.createElement('canvas'); shadeC.width = 4; shadeC.height = 128;
  { const x = shadeC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.12, 'rgba(0,0,0,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.72)'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); }
  const shadeMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadeC), transparent: true, depthWrite: false });
  const sun = new THREE.DirectionalLight(0xffe2ac, 3.3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 20, bottom: -20, near: 1, far: 90 });
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0x8fdcff, 2.3); rim.position.set(6, 5, -10); scene.add(rim);
  // A soft warm pool that travels with the heroes so they never sink into the gloom.
  const heroLight = new THREE.PointLight(0xffe6bf, 7, 9, 1.7); scene.add(heroLight);

  // Wind: leaves, grass and blossom lean together in slow waves.
  const wind = { value: 0 };
  function sway(material, amp, speed = 1.6) {
    material.userData.sway = amp + '/' + speed;
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = wind;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <project_vertex>', [
        'vec4 mvPosition = vec4( transformed, 1.0 );',
        '#ifdef USE_INSTANCING', '  mvPosition = instanceMatrix * mvPosition;', '#endif',
        'mvPosition.x += sin( uTime * ' + speed.toFixed(2) + ' + mvPosition.x * 0.7 + mvPosition.z * 0.9 ) * ' + amp.toFixed(3) + ' * ( position.y + 0.5 );',
        'mvPosition = modelViewMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition;'].join('\n'));
    };
    return material;
  }

  const tex = {
    moss: noiseTexture([74, 124, 54], 64, 0, 256, 26), earth: noiseTexture([82, 58, 39], 46, 0, 256, 14), bark: noiseTexture([70, 49, 34], 42, 3, 256, 8),
  };
  // Flagstones: the floor of the keep.
  tex.flag = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rng(909); x.fillStyle = '#2e2c34'; x.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) for (let i = -1; i < 3; i++) { const k = 126 + Math.round((r() - 0.5) * 30), bx = i * 128 + (row % 2) * 64 + 3, by = row * 64 + 3; x.fillStyle = `rgb(${k},${k - 1},${k + 7})`; x.fillRect(bx, by, 122, 58); for (let j = 0; j < 30; j++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`; x.fillRect(bx + r() * 116, by + r() * 52, 2 + r() * 8, 1 + r() * 4); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
  tex.masonry = masonryTexture();
  const mats = {
    moss: new THREE.MeshStandardMaterial({ map: tex.moss, roughness: 1 }),
    earth: new THREE.MeshStandardMaterial({ map: tex.earth, roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 1 }),
    barkFar: new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x2f6f3a, roughness: 0.9 }),
    leafDark: new THREE.MeshStandardMaterial({ color: 0x1f5a38, roughness: 1, emissive: 0x0c2a1a, emissiveIntensity: 0.6 }),
    leafLight: new THREE.MeshStandardMaterial({ color: 0x4c8a3c, roughness: 0.9 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x6d7468, roughness: 1 }),
    fore: new THREE.MeshBasicMaterial({ color: 0x040a09, fog: false }),
    vine: new THREE.MeshStandardMaterial({ color: 0x4f8a3a, roughness: 0.9 }),
  };

  sway(mats.leaf, 0.07); sway(mats.leafLight, 0.12); sway(mats.leafDark, 0.09, 1.1);
  let world = null, level = null, dyn = null, topAtPlay = () => null;
  const mood = { fog: new THREE.Color(FOG), sky: new THREE.Color(0xb4ead6), sun: new THREE.Color(0xffe2ac), power: 3.3, drift: new THREE.Color(0xd6ec8f), a: new THREE.Color(), b: new THREE.Color() };
  const rings = [];
  { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(64, 64, 50, 0, 7); x.stroke(); x.lineWidth = 5; for (let i = 0; i < 8; i++) { const a = i * 0.785; x.beginPath(); x.moveTo(64 + Math.cos(a) * 16, 64 + Math.sin(a) * 16); x.lineTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); x.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); sp.visible = false; scene.add(sp); rings.push({ sp, t: 1, size: 1 }); } }
  let ringI = 0;
  // A quick starburst where a blow lands.
  function impact(x, y, color = 0xffffff, size = 2.2) { if (!options.flashes) return; const q = rings[ringI = (ringI + 1) % rings.length]; q.t = 0; q.size = size; q.sp.material.color.setHex(color); q.sp.position.set(x, y, 0.6); q.sp.material.rotation = Math.random() * 3; q.sp.visible = true; }
  const cam = { x: 0, y: 4, z: 22, look: 2, peek: 0, shake: 0, snap: true };
  const heroes = { knight: M.makeKnight(), mage: M.makeMage() };
  for (const k in heroes) { scene.add(heroes[k].root); heroes[k].rotY = 0; heroes[k].fx = 0; heroes[k].fy = 0; }
  let spirit = null;

  // ------------------------------------------------------------ particles
  const KINDS = {
    dust: { color: 0xd8cdb0, add: false, size: 0.55, speed: 1.6, grav: 1.5, life: 0.45, op: 0.5 },
    leaf: { color: 0x7fc24f, add: false, size: 0.3, speed: 5, grav: -9, life: 0.7, op: 0.95 },
    spark: { color: 0xfff0a0, add: true, size: 0.5, speed: 4.5, grav: -3, life: 0.5, op: 1 },
    magic: { color: 0x7fe9ff, add: true, size: 0.6, speed: 4, grav: 1, life: 0.6, op: 1 },
    spore: { color: 0xc77bff, add: true, size: 0.5, speed: 3.5, grav: -2, life: 0.55, op: 1 },
    bone: { color: 0xe6d9a8, add: false, size: 0.28, speed: 6, grav: -14, life: 0.7, op: 1 },
    shard: { color: 0x9fd9a8, add: true, size: 0.45, speed: 6, grav: -10, life: 0.6, op: 1 },
    soul: { color: 0xcbb8ff, add: true, size: 0.7, speed: 1.6, grav: 5, life: 1.1, op: 0.9 },
    drop: { color: 0xcfeee6, add: true, size: 0.32, speed: 5.5, grav: -15, life: 0.6, op: 0.9 },
    bubble: { color: 0xe2f8f2, add: true, size: 0.2, speed: 1.1, grav: 4.5, life: 0.9, op: 0.7 },
    drift: { color: 0xd6ec8f, add: true, size: 0.2, speed: 0.6, grav: -0.5, life: 6, op: 0.75 },
    confetti: { color: 0xffd76a, add: true, size: 0.4, speed: 7, grav: -7, life: 1.6, op: 1 },
  };
  // Each kind of particle has a shape of its own rather than every one being the same soft dot: a leaf is a
  // leaf, a spark is a four-pointed star, a chip of bone is a chip. The ones with edges tumble.
  const shape = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = x.strokeStyle = '#fff'; draw(x); return new THREE.CanvasTexture(c); };
  const SHAPES = {
    puff: M.haloTexture(),
    star: shape((x) => { x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? 6 : 30; x.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); } x.fill(); const g = x.createRadialGradient(32, 32, 0, 32, 32, 20); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }),
    leaf: shape((x) => { x.beginPath(); x.moveTo(6, 32); x.quadraticCurveTo(32, 4, 58, 32); x.quadraticCurveTo(32, 60, 6, 32); x.fill(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = 3; x.beginPath(); x.moveTo(10, 32); x.lineTo(54, 32); x.stroke(); }),
    chip: shape((x) => { x.beginPath(); x.moveTo(10, 40); x.lineTo(26, 10); x.lineTo(54, 22); x.lineTo(44, 52); x.fill(); }),
    slip: shape((x) => { x.fillRect(14, 22, 36, 20); }),
    drop: shape((x) => { x.beginPath(); x.moveTo(32, 4); x.quadraticCurveTo(54, 36, 32, 58); x.quadraticCurveTo(10, 36, 32, 4); x.fill(); }),
    ring: shape((x) => { x.lineWidth = 6; x.beginPath(); x.arc(32, 32, 24, 0, 7); x.stroke(); x.beginPath(); x.arc(24, 24, 4, 0, 7); x.fill(); }),
  };
  Object.assign(KINDS.leaf, { tex: 'leaf', spin: 7 }); Object.assign(KINDS.spark, { tex: 'star', spin: 3 }); Object.assign(KINDS.magic, { tex: 'star', spin: 4 }); Object.assign(KINDS.bone, { tex: 'chip', spin: 10 });
  Object.assign(KINDS.shard, { tex: 'chip', spin: 9 }); Object.assign(KINDS.confetti, { tex: 'slip', spin: 9 }); Object.assign(KINDS.drop, { tex: 'drop' }); Object.assign(KINDS.bubble, { tex: 'ring' }); Object.assign(KINDS.spore, { tex: 'star', spin: 2 });
  // What drifts through the air of each level.
  KINDS.fall = { color: 0x8fc24f, add: false, size: 0.3, speed: 0.7, grav: -0.9, life: 6, op: 0.95, tex: 'leaf', spin: 2.5 };
  KINDS.ember = { color: 0xffa040, add: true, size: 0.16, speed: 0.5, grav: 0.9, life: 4, op: 0.95, tex: 'star', spin: 3 };
  KINDS.mote = { color: 0xffd070, add: true, size: 0.2, speed: 0.3, grav: 0.15, life: 6, op: 0.8 };
  SHAPES.streak = shape((x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(30, 0, 3, 64); });
  KINDS.rain = { color: 0xcfe0e8, add: false, size: 1.1, speed: 0, grav: -12, life: 0.5, op: 0.45, tex: 'streak' };
  KINDS.wisp = { color: 0xd0dcd8, add: false, size: 1.8, speed: 0.5, grav: 0.05, life: 5, op: 0.14 };
  const parts = [];
  for (let i = 0; i < 180; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.haloTexture(), transparent: true, depthWrite: false }));
    sp.visible = false; scene.add(sp); parts.push({ sp, life: 0 });
  }
  let partI = 0;
  function burst(kind, x, y, n, o = {}) {
    const k = KINDS[kind];
    n = n > 1 ? Math.max(1, Math.round(n * options.particles)) : Math.random() < options.particles ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const p = parts[partI = (partI + 1) % parts.length], a = o.up ? Math.PI * (0.15 + Math.random() * 0.7) : Math.random() * Math.PI * 2, v = k.speed * (0.4 + Math.random() * 0.8) * (o.power || 1);
      p.sp.material.color.setHex(o.color ?? k.color); p.sp.material.blending = k.add ? THREE.AdditiveBlending : THREE.NormalBlending;
      p.x = x + (Math.random() - 0.5) * (o.spread ?? 0.4); p.y = y + (Math.random() - 0.5) * (o.spread ?? 0.4); p.z = (Math.random() - 0.5) * 0.8 + 0.4;
      p.vx = Math.cos(a) * v + (o.vx || 0); p.vy = Math.sin(a) * v + (o.vy || 0); p.grav = k.grav; p.life = p.max = k.life * (0.7 + Math.random() * 0.6); p.size = k.size * (0.6 + Math.random() * 0.8); p.op = k.op;
      p.sp.material.map = SHAPES[k.tex || 'puff']; p.rot = k.spin ? Math.random() * 6.283 : 0; p.spin = k.spin ? (Math.random() - 0.5) * 2 * k.spin : 0; p.sp.material.rotation = p.rot;
      p.sp.visible = true;
    }
  }
  function updateParticles(dt) {
    for (const p of parts) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.sp.visible = false; continue; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 1.5;
      const f = p.life / p.max;
      p.sp.position.set(p.x, p.y, p.z); p.sp.scale.setScalar(p.size * (0.4 + f * 0.6)); p.sp.material.opacity = p.op * Math.min(1, f * 2);
      if (p.spin) { p.rot += p.spin * dt; p.sp.material.rotation = p.rot; }
    }
  }

  // ---------------------------------------------------------------- world
  function setLevel(L) {
    if (world) { scene.remove(world); world.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !Object.values(M.geo).includes(o.geometry)) o.geometry.dispose(); }); }
    Batch.open.length = 0;
    level = L; world = new THREE.Group(); scene.add(world);
    const r = rng(20261123), look = L.look || {}, dens = look.trunks ?? 1;
    // Modelled scenery, drawn with instancing: put(category, x, groundY, z, height, turn).
    const P = options.rigs && propsReady() ? propCats() : null, sets = new Map();
    const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v4 = new THREE.Vector3(), v5 = new THREE.Vector3();
    // `o.wide` sizes a piece by its longest side instead of its height (flat stones); `o.tint` multiplies its colour.
    const tinted = new Map(), CASTS = new Set(['tree', 'autumnTree', 'conifer', 'pine', 'tent', 'pillar', 'deadTree']);
    const tintOf = (material, hex) => { const k = material.uuid + hex; if (!tinted.has(k)) { const m = material.clone(); m.color.multiply(new THREE.Color(hex)); tinted.set(k, m); } return tinted.get(k); };
    // How far each kind of piece reaches either side of where it stands. Nothing is set down unless the
    // ground runs level under all of it, so tables and tents never hang over a gap or straddle a step.
    const HALF = { tent: 1.9, cart: 1.3, table: 1.5, wall: 2.3, arch: 2.5, tower: 2.4, log: 1.7, rubble: 1.6, fence: 1.3, crate: 0.7, barrel: 0.7, campfire: 0.6, pillar: 0.7, gravestone: 0.6, torch: 0.3, banner: 0.4, tree: 0.7, autumnTree: 0.7, conifer: 0.8, pine: 1.0, deadTree: 0.5, bush: 0.6, mushroom: 0.3, rock: 0.3, grass: 0.2 };
    const BUILT = new Set(['tent', 'cart', 'table', 'wall', 'arch', 'tower', 'log', 'rubble', 'fence', 'crate', 'barrel', 'pillar', 'gravestone', 'campfire', 'banner']);
    const put = (cat, x, y, z, height, turn = r() * 6.283, o = {}) => {
      const list = P && P[cat]; if (!list || !list.length || y === null || y === undefined) return false;
      const e = list[Math.floor(r() * list.length) % list.length], sc = height / (o.wide ? Math.max(e.w, e.d, e.h) : e.h), key = o.tint === undefined ? e : e.file + o.tint;
      // Built things are checked against the size of the very model chosen (one fence is four across, another barely one); growing things by their trunk.
      if (!o.loose) { const half = BUILT.has(cat) ? Math.max(HALF[cat] ?? 0.6, Math.max(e.w, e.d) * sc * 0.55) : HALF[cat] ?? 0.6, g = topAt(x), a = topAt(x - half), b = topAt(x + half); if (g === null || a === null || b === null || Math.abs(a - g) > 0.7 || Math.abs(b - g) > 0.7) return false; }
      let set = sets.get(key);
      if (!set) { set = e.meshes.map((m) => ({ batch: new Batch(world, m.geometry, o.tint === undefined ? m.material : tintOf(m.material, o.tint), 320, CASTS.has(cat), true), local: m.matrix })); sets.set(key, set); }
      m4.compose(v4.set(x, y - e.minY * sc, z), q4.setFromEuler(e4.set(0, turn, 0)), v5.set(sc, sc, sc));
      for (const m of set) m.batch.push(x, m5.multiplyMatrices(m4, m.local));
      return true;
    };
    mats.moss.color.setHex(look.moss ?? 0xffffff); mats.earth.color.setHex(look.earth ?? 0xffffff);
    mats.moss.map = look.cap === 'stone' ? tex.flag : tex.moss; mats.earth.map = look.body === 'stone' ? tex.masonry : look.body === 'bark' ? tex.bark : tex.earth; mats.moss.needsUpdate = mats.earth.needsUpdate = true;
    mats.bark.color.setHex(look.bark ?? 0xffffff); mats.barkFar.color.setHex(look.barkFar ?? 0x3a2c20);
    { const lv = look.leaves || [0x2f6f3a, 0x1f5a38, 0x4c8a3c]; mats.leaf.color.setHex(lv[0]); mats.leafDark.color.setHex(lv[1]); mats.leafLight.color.setHex(lv[2]); mats.leafDark.emissive.setHex(lv[1]).multiplyScalar(0.45); mats.vine.color.setHex(look.vine ?? 0x4f8a3a); }
    const flareB = new Batch(world, M.geo.cone, mats.bark, 600), rootB = new Batch(world, M.geo.cone, mats.bark, 4200), mossB = new Batch(world, M.geo.ico, mats.leafDark, 2400), mossL = new Batch(world, M.geo.ico, mats.leafLight, 1200);
    const rootsAt = (x, base, z, rad) => {
      flareB.add(x, base + 3.4, z, rad * 1.42, 6.8, rad * 1.42);
      const n = 5 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r() * 0.7, len = rad * (1.7 + r() * 1.4), tilt = Math.PI - (1.0 + r() * 0.28), reach = rad * 0.55 + len * 0.36;
        rootB.add(x + Math.cos(a) * reach, base + len * 0.2, z + Math.sin(a) * reach, rad * (0.26 + r() * 0.12), len, rad * (0.26 + r() * 0.12), Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      }
      for (let i = 0; i < 6; i++) { const a = r() * 6.283, d = rad * (1.0 + r() * 1.3), s = 0.28 + r() * 0.5; (r() < 0.65 ? mossB : mossL).add(x + Math.cos(a) * d, base + s * 0.22, z + Math.sin(a) * d, s * 1.4, s * 0.55, s * 1.2, 0, r() * 3, 0); }
    };
    const grounds = L.solids.filter((q) => q.kind === 'ground');
    const zoneOf = (x) => Object.values(L.zones).find((z) => x >= z.x0 - 30 && x <= z.x1 + 30) || L.zones.main;
    for (const g of grounds) { const z = zoneOf((g.x0 + g.x1) / 2); g.wall = g.x1 <= z.x0 + 0.01 || g.x0 >= z.x1 - 0.01; }      // the walls at each end of a zone, not just any high ground
    // Everything else a hero can stand on or hang from, so the canopy is hung clear of it.
    const highs = [...L.solids.filter((q) => q.kind === 'branch'), ...(L.crumbs || []).map((c) => ({ x0: c.x0, x1: c.x1, y1: c.y })),
      ...(L.movers || []).map((m) => ({ x0: m.x - m.w / 2 - Math.abs(m.ax || 0), x1: m.x + m.w / 2 + Math.abs(m.ax || 0), y1: m.y + Math.abs(m.ay || 0) })), ...L.vines.map((v) => ({ x0: v.x - 4, x1: v.x + 4, y1: v.y - 11 }))];
    topAtPlay = (x) => topAt(x);
    const topAt = (x) => {
      let best = null;
      for (const g of grounds) if (!g.wall && x >= g.x0 && x <= g.x1 && (best === null || g.y1 > best)) best = g.y1;
      for (const q of L.slopes || []) if (x >= q.x0 && x <= q.x1) { const y = q.yA + (q.yB - q.yA) * ((x - q.x0) / (q.x1 - q.x0)); if (best === null || y > best) best = y; }
      return best;
    };
    const floorAt = (x) => topAt(x) ?? zoneOf(x).y0 - 8;
    const roofAt = (x) => { let m = -1e9; for (let d = -12; d <= 12; d += 4) { const t = topAt(x + d); if (t !== null) m = Math.max(m, t); } for (const h of highs) if (x + 12 > h.x0 && x - 12 < h.x1) m = Math.max(m, h.y1); return (m < -1e8 ? zoneOf(x).y0 + 6 : m) + 13.5; };

    // Slopes: the same earth and moss, with the top edge sheared to the ramp.
    for (const q of L.slopes || []) {
      const w = q.x1 - q.x0, base = Math.min(q.yA, q.yB) - 14;
      const shear = (geo, lift, thick) => { const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const k = (pos.getX(i) + w / 2) / w, top = q.yA + (q.yB - q.yA) * k + lift; pos.setY(i, pos.getY(i) > 0 ? top : thick ? top - thick : base); } pos.needsUpdate = true; geo.computeVertexNormals(); return geo; };
      const body = new THREE.Mesh(shear(tiledBox(w, 2, 74, 5), -0.3, 0), mats.earth); body.position.set(q.x0 + w / 2, 0, -33); body.receiveShadow = true; world.add(body);
      const cap = new THREE.Mesh(shear(tiledBox(w, 2, 74.4, 4), 0.02, 0.55), mats.moss); cap.position.set(q.x0 + w / 2, 0, -33); cap.receiveShadow = true; world.add(cap);
    }

    // Ground: earth blocks running far back into the forest, capped with moss.
    for (const g of grounds) {
      const w = g.x1 - g.x0, h = g.y1 - g.y0, wall = g.wall;
      const body = new THREE.Mesh(tiledBox(w, h, 74, 5), wall ? mats.bark : mats.earth);
      body.position.set(g.x0 + w / 2, g.y0 + h / 2, -33); body.receiveShadow = true; world.add(body);
      if (wall) continue;
      const lip = new THREE.Mesh(M.geo.cyl, mats.moss); lip.scale.set(0.3, w + 0.3, 0.3); lip.rotation.z = Math.PI / 2; lip.position.set(g.x0 + w / 2, g.y1 - 0.3, 4.15); lip.receiveShadow = true; world.add(lip);
      for (const ex of [g.x0 - 0.12, g.x1 + 0.12]) { const side = new THREE.Mesh(M.geo.cyl, mats.moss); side.scale.set(0.3, 74.2, 0.3); side.rotation.x = Math.PI / 2; side.position.set(ex, g.y1 - 0.3, -33); side.receiveShadow = true; world.add(side); }
      { const sh = Math.min(h, 18), shade = new THREE.Mesh(new THREE.PlaneGeometry(w, sh), shadeMat); shade.position.set(g.x0 + w / 2, g.y1 - sh / 2, 4.012); world.add(shade); }
      const cap = new THREE.Mesh(tiledBox(w + 0.36, 0.55, 74.4, 4), mats.moss);
      cap.position.set(g.x0 + w / 2, g.y1 - 0.26, -33); cap.receiveShadow = true; world.add(cap);
    }

    // Branch platforms, each hung on a trunk standing just behind the path.
    for (const b of L.solids.filter((q) => q.kind === 'branch')) {
      const w = b.x1 - b.x0, cx = b.x0 + w / 2;
      const limb = new THREE.Mesh(M.geo.cyl, mats.bark); limb.scale.set(0.34, w + 0.5, 0.95); limb.rotation.z = Math.PI / 2;
      limb.position.set(cx, b.y1 - 0.36, -0.1); limb.castShadow = limb.receiveShadow = true; world.add(limb);
      const top = new THREE.Mesh(tiledBox(w + 0.2, 0.16, 1.9, 3), mats.moss); top.position.set(cx, b.y1 - 0.07, -0.1); top.receiveShadow = true; world.add(top);
      for (const ex of [b.x0 - 0.2, b.x1 + 0.2, cx]) {
        const leaf = new THREE.Mesh(M.geo.ico, r() > 0.5 ? mats.leaf : mats.leafLight);
        leaf.scale.set(0.9 + r() * 0.5, 0.55 + r() * 0.3, 0.9 + r() * 0.4); leaf.position.set(ex, b.y1 - 0.5 - r() * 0.3, -1.3 - r() * 0.6); leaf.castShadow = true; world.add(leaf);
      }
    }
    const trunkGeo = new THREE.CylinderGeometry(1, 1.15, 1, 14);
    const standTrunk = (x, z, rad, base, top) => {
      const t = new THREE.Mesh(trunkGeo, mats.bark); t.scale.set(rad, top - base, rad); t.position.set(x, (top + base) / 2, z); t.receiveShadow = true; world.add(t);
      rootsAt(x, base, z, rad);
    };
    for (const d of L.decorTrunks) standTrunk(d.x, -2.9, 1.15, floorAt(d.x), d.top);

    // Vines hang from a bough under a knot of leaves.
    dyn = { vines: [], enemies: [], pickups: [], bouncers: [], brambles: [], doors: [], lanterns: [], shrines: [], goal: null, dying: {}, shots: [] };
    L.vines.forEach((v) => {
      standTrunk(v.x + 2.2, -3.2, 1.2, floorAt(v.x + 2.2), v.y + 30);
      const bough = new THREE.Mesh(M.geo.cyl, mats.bark); bough.scale.set(0.32, 5.4, 0.32); bough.rotation.z = Math.PI / 2 - 0.12; bough.rotation.y = 0.5;
      bough.position.set(v.x + 0.6, v.y + 0.35, -1.3); bough.castShadow = true; world.add(bough);
      for (let i = 0; i < 4; i++) { const leaf = new THREE.Mesh(M.geo.ico, i % 2 ? mats.leaf : mats.leafDark); leaf.scale.set(1.5 + r(), 0.9 + r() * 0.5, 1.4 + r()); leaf.position.set(v.x - 1.6 + i * 1.1, v.y + 0.9 + r() * 0.8, -0.8 - r() * 1.2); world.add(leaf); }
      const g = new THREE.Group(); g.position.set(v.x, v.y, 0);
      const material = mats.vine.clone();
      const rope = new THREE.Mesh(M.geo.cyl, material); rope.scale.set(0.075, v.len, 0.075); rope.position.y = -v.len / 2; rope.castShadow = true; g.add(rope);
      for (let y = 0.8; y < v.len; y += 0.75) {
        const leaf = new THREE.Mesh(M.geo.cone, material); leaf.scale.set(0.12, 0.42, 0.04);
        leaf.position.set((r() - 0.5) * 0.1, -y, 0); leaf.rotation.z = (r() > 0.5 ? 1 : -1) * (1.9 + r() * 0.5); g.add(leaf);
      }
      const knot = new THREE.Mesh(M.geo.sphere, material); knot.scale.setScalar(0.16); knot.position.y = -v.len; g.add(knot);
      world.add(g); dyn.vines.push({ g, material });
    });

    // Scatter: grass, ferns, stones, little glowing caps. Kept off the play line.
    const grass = new Batch(world, M.geo.cone, mats.leafLight, 2600), fern = new Batch(world, M.geo.cone, mats.leaf, 1400);
    const rock = new Batch(world, M.geo.ico, mats.rock, 260, true), stalk = new Batch(world, M.geo.cyl, M.material(0xe9dcc0), 200);
    const capA = new Batch(world, M.geo.dome, M.glowing(0x58e0c0, 0.9), 110), capB = new Batch(world, M.geo.dome, M.glowing(0xffa64a, 0.8), 110);
    for (const g of grounds) {
      const w = g.x1 - g.x0; if (g.wall || w < 2) continue;
      if (P && P.rock) rock.add = (x, y, z, sx) => { const s = z > -3.5 ? Math.min(sx, 0.2) : sx; put('rock', x, y - sx * 0.3, z, s * 2.1, undefined, { wide: true, tint: look.rock ?? 0x8f9a86 }); };
      for (let i = 0, n = Math.round(w * 5.5); i < n; i++) {
        const x = g.x0 + 0.3 + r() * (w - 0.6), front = r() < 0.2, z = front ? 1.5 + r() * 2.2 : -1.3 - Math.pow(r(), 1.6) * 20, k = r();
        if (k < 0.62) { const h = (front ? 0.2 : 0.3) + r() * 0.45; grass.add(x, g.y1 + h / 2, z, 0.05, h, 0.05, (r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); }
        else if (k < 0.82 && !front) { for (let j = 0; j < 5; j++) { const a = j * 1.26 + r(), h = 0.7 + r() * 0.5; fern.add(x + Math.cos(a) * 0.25, g.y1 + h * 0.36, z + Math.sin(a) * 0.25, 0.14, h, 0.035, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); } }
        else if (k < 0.9) { const s = 0.2 + r() * (front ? 0.2 : 0.6); rock.add(x, g.y1 + s * 0.3, z, s, s * 0.65, s * 0.9, r() * 3, r() * 3, 0); }
        else if (!front) { const h = 0.22 + r() * 0.3, c = r() < 0.6 ? capA : capB; stalk.add(x, g.y1 + h / 2, z, 0.035, h, 0.035); c.add(x, g.y1 + h, z, 0.13, 0.1, 0.13); }
      }
    }

    // The cut face of the ground toward the lens: stones and roots, so it is not a plain brown band.
    const faceRock = new Batch(world, M.geo.ico, mats.rock, 900), faceRoot = new Batch(world, M.geo.cyl, mats.bark, 500);
    const droopMat = sway(new THREE.MeshStandardMaterial({ color: new THREE.Color(0x6fae4a).multiply(new THREE.Color(look.moss ?? 0xffffff)), roughness: 0.9 }), 0.05);
    const droop = new Batch(world, M.geo.cone, droopMat, 6000), drip = new Batch(world, M.geo.ico, mats.moss, 1800);
    for (const g of grounds) {
      if (g.wall) continue;
      for (let x = g.x0; x < g.x1; x += 0.34 + r() * 0.3) droop.add(x, g.y1 - 0.28 - r() * 0.25, 4.42 + r() * 0.08, 0.05, 0.4 + r() * 0.6, 0.05, Math.PI - 0.2, 0, (r() - 0.5) * 0.5);
      for (let x = g.x0 + 0.4; x < g.x1 - 0.2; x += 0.6 + r() * 0.9) { const s = 0.28 + r() * 0.5; drip.add(x, g.y1 - 0.42 - s * 0.45, 4.1, s, s * (0.7 + r() * 0.9), 0.14); }
      for (let x = g.x0 + 0.3; x < g.x1 - 0.3; x += 0.5 + r() * 0.9) {
        const y = g.y1 - 0.9 - Math.pow(r(), 1.5) * 6, s = 0.12 + r() * 0.3;
        if (y < g.y0 + 0.3) continue;
        if (r() < 0.75) faceRock.add(x, y, 4.02, s, s * 0.7, 0.1, 0, 0, r() * 3); else faceRoot.add(x, y, 4.03, 0.05 + r() * 0.05, 0.8 + r() * 1.6, 0.05, 0, 0, 0.5 + r() * 2.2);
      }
    }
    const bush = new Batch(world, M.geo.ico, mats.leaf, 420, true), bushB = new Batch(world, M.geo.ico, mats.leafLight, 260, true);
    const petal = [0xffffff, 0xff8fc0, 0x8fb8ff, 0xffe04a, 0xff9a4a, 0xc79aff].map((c) => new Batch(world, M.geo.low, sway(M.glowing(c, 0.9), 0.1), 520));
    const hang = new Batch(world, M.geo.cone, mats.leafDark, 500);
    for (const g of grounds) {
      const w = g.x1 - g.x0; if (g.wall || w < 2) continue;
      if (P && P.bush) bush.add = bushB.add = (x, y, z, sx) => put('bush', x, y - (sx / 1.25) * 0.38, z, (sx / 1.25) * 2.1, undefined, look.bush === undefined ? {} : { tint: look.bush });
      for (let i = 0, n = Math.round(w * 1.1); i < n; i++) {
        const x = g.x0 + 0.4 + r() * (w - 0.8), k = r();
        if (k < 0.4) { if (look.bushes === false) continue; const z = -4.5 - Math.pow(r(), 1.4) * 16, s = 0.45 + r() * 0.75; (r() < 0.6 ? bush : bushB).add(x, g.y1 + s * 0.38, z, s * 1.25, s * 0.75, s, r() * 3, r() * 3, 0); }
        else { const z = r() < 0.25 ? 1.6 + r() * 2 : -1.3 - r() * 7, h = 0.16 + r() * 0.2, b = petal[Math.floor(r() * petal.length)]; grass.add(x, g.y1 + h / 2, z, 0.02, h, 0.02); b.add(x, g.y1 + h, z, 0.11, 0.07, 0.11, 0, r() * 3, 0); }
      }
    }
    for (const q of L.slopes || []) for (let x = q.x0 + 0.2; x < q.x1; x += 0.16 + r() * 0.2) {
      const y = topAt(x), front = r() < 0.2, z = front ? 1.5 + r() * 2.2 : -1.3 - Math.pow(r(), 1.6) * 20, h = 0.25 + r() * 0.45;
      if (r() < 0.8) grass.add(x, y + h / 2, z, 0.05, h, 0.05, (r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); else petal[Math.floor(r() * petal.length)].add(x, y + 0.2, z, 0.08, 0.06, 0.08, 0, r() * 3, 0);
    }
    for (const b of L.solids.filter((q) => q.kind === 'branch')) for (let x = b.x0 + 0.2; x < b.x1; x += 0.45 + r() * 0.5) { const h = 0.3 + r() * 1.0; hang.add(x, b.y1 - 0.6 - h / 2, (r() - 0.5) * 1.2 - 0.1, 0.05, h, 0.03, Math.PI, 0, (r() - 0.5) * 0.2); }
    for (const v of L.vines) for (let i = 0; i < 9; i++) { const h = 0.5 + r() * 1.6; hang.add(v.x - 2 + r() * 5, v.y + 0.3 - h / 2, -0.6 - r() * 1.4, 0.05, h, 0.03, Math.PI, 0, (r() - 0.5) * 0.2); }
    for (const z of Object.values(L.zones)) for (let x = z.x0 - 20; x < z.x1 + 30; x += 15 + r() * 14) {
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.haloTexture(), color: 0xfff0b4, transparent: true, opacity: 0.5 + r() * 0.25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      gl.scale.set(34 + r() * 22, 46 + r() * 20, 1); gl.position.set(x, floorAt(x) + 17 + r() * 8, -74); world.add(gl);
    }

    // Dress each stretch of the road in its own things.
    dyn.falls = [];
    const propMesh = (geo, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shadow = true) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); m.castShadow = shadow; m.receiveShadow = true; world.add(m); return m; };
    // Dressing is placed piece by piece but drawn in batches: pieces that share a shape and a look
    // (two materials that would draw the same count as one) become one instanced mesh per stretch.
    const looks = new Map(), propBatches = new Map();
    const sameLook = (m) => { const k = [m.type, m.color && m.color.getHex(), m.emissive && m.emissive.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.side, m.transparent, m.opacity, m.blending, m.depthWrite, m.fog, m.map && m.map.uuid, m.userData.sway].join('|'); if (!looks.has(k)) looks.set(k, m); return looks.get(k); };
    const prop = (geo, material, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, shadow = true) => { const m = sameLook(material), k = geo.uuid + m.uuid + shadow; let b = propBatches.get(k); if (!b) propBatches.set(k, b = new Batch(world, geo, m, 1e9, shadow, true)); b.add(x, y, z, sx, sy, sz, rx, ry, rz); };
    const stone = M.material(0x7d8479, { roughness: 1 }), stoneDark = M.material(0x5c6259, { roughness: 1 }), canvas = M.material(0xb9a67c, { roughness: 1 }), red = M.material(0x8a2a22, { side: THREE.DoubleSide }), wood = M.material(0x5a3d26, { roughness: 1 });
    const autumnA = new Batch(world, M.geo.ico, new THREE.MeshStandardMaterial({ color: 0xb8621c, roughness: 0.9, emissive: 0x3a1804, emissiveIntensity: 0.5 }), 260), autumnB = new Batch(world, M.geo.ico, new THREE.MeshStandardMaterial({ color: 0xd9962a, roughness: 0.9 }), 200);
    const litter = new Batch(world, M.geo.low, M.material(0xc9742a), 500);
    const glowAt = (x, y, z, c, size) => M.halo(world, c, size, 0.5, [x, y, z]);
    // Where a stretch can be dressed with models it is, and the built-in shapes are skipped.
    const dressModels = (reg, spots) => {
      const k = reg.kind;
      if (k === 'camp') {
        spots(7.5, (x, y) => { const z = -4.5 - r() * 5; put('tent', x, y, z, 3 + r() * 0.8, (r() - 0.5) * 0.8); put('banner', x + 2.6, topAt(x + 2.6), z + 0.8, 3.2, 0); });
        spots(3.2, (x, y) => put(r() < 0.5 ? 'crate' : 'barrel', x, y, -2.6 - r() * 4, 0.75 + r() * 0.35));
        spots(7, (x, y) => { const z = -2.5 - r() * 1.5; if (put('torch', x, y, z, 2.1, 0)) glowAt(x, y + 2.0, z + 0.3, 0xff9a3a, 3.4); });
        spots(11, (x, y) => put('fence', x, y, -7.6, 1.7, 0));
        spots(36, (x, y) => { put('cart', x, y, -6, 1.9); put('table', x + 5, topAt(x + 5), -4.6, 1.1); });
        spots(24, (x) => { const y = topAt(x + 3); if (put('campfire', x + 3, y, -3.6, 0.8)) glowAt(x + 3, y + 0.7, -3.3, 0xff8a3a, 4.5); });
        return true;
      }
      if (k === 'ruins') {
        spots(6, (x, y) => put('pillar', x, y, -3 - r() * 6, 3 + r() * 3.5));
        spots(24, (x, y) => put('arch', x, y, -6.5, 5.5, 0));
        spots(15, (x, y) => put('wall', x, y, -9, 5, 0));
        spots(3.5, (x, y) => put('rubble', x, y, -1.8 - r() * 7, 0.5 + r() * 0.5));
        spots(11, (x, y) => put('gravestone', x, y, -2.6 - r() * 3, 1.2 + r() * 0.5, (r() - 0.5) * 0.6));
        return true;
      }
      if (k === 'keep') {
        for (let x = reg.x0; x < reg.x1; x += 9) { const y = topAt(x + 4.5) ?? topAt(x); if (y === null || y === undefined) continue; put('wall', x + 4.5, y - 1, -8.6, 9.4, 0, { loose: true }); if (r() < 0.6) put('banner', x + 4.5, y + 3.2, -7.2, 3.4, 0, { loose: true }); }
        spots(46, (x) => { const y = topAt(x + 8); if (y !== null) put('tower', x + 8, y - 1, -13, 17, 0); });
        spots(8, (x, y) => { const z = -2.6 - r() * 2; if (put('torch', x, y, z, 2.2, 0)) glowAt(x, y + 2.1, z + 0.3, 0xff9a3a, 3.6); });
        spots(9, (x, y) => put(r() < 0.5 ? 'barrel' : 'crate', x, y, -3 - r() * 3, 0.8 + r() * 0.3));
        return true;
      }
      if (k === 'tower') {      // the goblins' own tower: stores, mess tables, torches and their colours on every pillar
        spots(8, (x, y) => { const z = -2.4 - r() * 1.6; if (put('torch', x, y, z, 2.2, 0)) glowAt(x, y + 2.1, z + 0.3, 0xff9a3a, 3.8); });
        spots(5, (x, y) => put(r() < 0.5 ? 'barrel' : 'crate', x, y, -3 - r() * 4.5, 0.8 + r() * 0.5));
        spots(13, (x, y) => { if (put('pillar', x, y, -7.6, 6.5 + r() * 2, 0)) put('banner', x, y + 2.6, -6.7, 3.2, 0, { loose: true }); });
        spots(27, (x, y) => put('table', x, y, -4.8, 1.1));
        spots(19, (x, y) => put('rubble', x, y, -6 - r() * 2, 0.7 + r() * 0.5));
        return true;
      }
      if (k === 'marsh') {
        spots(5, (x, y) => put('deadTree', x, y - 0.2, -3 - r() * 13, 5 + r() * 6));
        spots(7, (x, y) => put('deadTree', x, y - 0.4, -19 - r() * 30, 12 + r() * 10));      // the drowned wood going back into the mist
        spots(1.6, (x, y) => put('grass', x, y, r() < 0.2 ? 1.6 + r() * 2 : -1.4 - r() * 8, 0.7 + r() * 0.9));
        spots(13, (x, y) => put('gravestone', x, y, -2.6 - r() * 4, 1.1 + r() * 0.4, (r() - 0.5)));
        const pool = new THREE.MeshBasicMaterial({ color: 0x6fd8c0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
        spots(9, (x, y) => { const z = -3 - r() * 8, s = 1.5 + r() * 2.5; prop(M.geo.cyl, pool, x, y + 0.04, z, s, 0.02, s * 0.6, 0, 0, 0, false); M.halo(world, 0x6fd8c0, s * 3, 0.16, [x, y + 0.6, z]); });
        return true;
      }
      if (k === 'hills') { spots(3.4, (x, y) => { const s = 1.2 + r() * 2.4; put('rock', x, y, -4 - s * 0.7 - r() * 11, s, undefined, { wide: true, tint: look.rock ?? 0x8f9a86 }); }); spots(14, (x, y) => put('log', x, y, -3 - r() * 4, 0.7)); return true; }
      if (k === 'grove' || k === 'glade' || k === 'autumn') { spots(17, (x, y) => put('log', x, y, -3 - r() * 5, 0.75)); spots(5, (x, y) => put('mushroom', x, y, r() < 0.2 ? 1.6 + r() * 2 : -1.6 - r() * 6, 0.45 + r() * 0.6)); }
      return false;
    };
    for (const reg of L.dress || L.regions || []) {
      const spots = (step, fn) => { for (let x = reg.x0 + 1; x < reg.x1 - 1; x += step * (0.7 + r() * 0.6)) { const y = topAt(x); if (y !== null) fn(x, y); } };
      if (reg.kind === 'glade' || reg.kind === 'hills' || reg.kind === 'autumn') {   // tall glowing blooms and coloured toadstools
        spots(3.1, (x, y) => {
          const z = r() < 0.2 ? 1.7 + r() * 1.8 : -2.4 - r() * 8, h = 0.7 + r() * 1.3, hue = [0xff6fb0, 0xffa23a, 0x6fb8ff, 0xffe04a, 0xc98aff][Math.floor(r() * 5)];
          if (r() < 0.6) {
            prop(M.geo.cyl, mats.leaf, x, y + h / 2, z, 0.03, h, 0.03, 0, 0, (r() - 0.5) * 0.3, false);
            for (let i = 0; i < 5; i++) { const a = i * 1.257; prop(M.geo.sphere, sway(M.glowing(hue, 1.1), 0.05), x + Math.cos(a) * 0.14, y + h, z + Math.sin(a) * 0.14, 0.11, 0.07, 0.11, 0, 0, 0, false); }
            prop(M.geo.sphere, M.glowing(0xfff2a0, 2), x, y + h + 0.03, z, 0.06, 0.06, 0.06, 0, 0, 0, false);
          } else {
            const s = 0.25 + r() * 0.35;
            prop(M.geo.cyl, M.material(0xf0e6d0), x, y + s * 0.5, z, s * 0.22, s, s * 0.22);
            prop(M.geo.dome, M.material(hue, { roughness: 0.5 }), x, y + s, z, s * 0.75, s * 0.5, s * 0.75);
            for (let i = 0; i < 4; i++) prop(M.geo.sphere, M.material(0xfff8ec), x + Math.cos(i * 1.6) * s * 0.4, y + s * 1.28, z + Math.sin(i * 1.6) * s * 0.4, s * 0.1, s * 0.05, s * 0.1, 0, 0, 0, false);
          }
        });
      }
      if (P && dressModels(reg, spots)) continue;
      if (reg.kind === 'grove') {        // giant lantern-capped mushrooms
        spots(4.2, (x, y) => {
          const h = 2 + r() * 5, rad = 1 + r() * 1.7, z = -3.2 - r() * 9, hue = look.hues ? look.hues[Math.floor(r() * look.hues.length)] : r() < 0.6 ? 0x4fe3d0 : 0xa88bff;
          prop(M.geo.cyl, M.material(0xe6dcc6), x, y + h / 2, z, 0.16 + rad * 0.12, h, 0.16 + rad * 0.12, 0, 0, (r() - 0.5) * 0.12);
          prop(M.geo.dome, new THREE.MeshStandardMaterial({ color: hue, emissive: hue, emissiveIntensity: 0.55, roughness: 0.6 }), x, y + h, z, rad, rad * 0.55, rad);
          prop(M.geo.cyl, M.material(0xf4ecd8), x, y + h, z, rad * 0.94, 0.06, rad * 0.94, 0, 0, 0, false);
          M.halo(world, hue, rad * 4.5, 0.22, [x, y + h, z + 0.5]);
        });
      } else if (reg.kind === 'camp') {  // tents, banners, crates and torches of the bandits' camp
        spots(6.5, (x, y) => {
          const z = -4.5 - r() * 5, s = 1 + r() * 0.5;
          prop(M.geo.cone, canvas, x, y + 1.3 * s, z, 1.9 * s, 2.6 * s, 1.9 * s, 0, r() * 3, 0);
          prop(M.geo.cone, M.material(0x1a130d), x + 0.25, y + 0.9 * s, z + 1.3 * s, 0.6 * s, 1.8 * s, 0.25);
          prop(M.geo.cyl, wood, x + 2.2, y + 2, z + 1, 0.06, 4, 0.06); prop(M.geo.box, red, x + 2.55, y + 3.3, z + 1, 0.7, 1.2, 0.03, 0, 0, 0.05);
        });
        spots(4, (x, y) => { const z = -2.8 - r() * 4, s = 0.5 + r() * 0.4; prop(M.geo.box, wood, x, y + s / 2, z, s, s, s, 0, r(), 0); if (r() < 0.5) prop(M.geo.box, wood, x + 0.1, y + s * 1.4, z, s * 0.8, s * 0.8, s * 0.8, 0, r(), 0); });
        spots(7, (x, y) => { const z = -2.6 - r() * 2; prop(M.geo.cyl, wood, x, y + 1, z, 0.06, 2, 0.06); prop(M.geo.cone, M.glowing(0xff9a3a, 2.6), x, y + 2.25, z, 0.14, 0.45, 0.14, 0, 0, 0, false); M.halo(world, 0xff9a3a, 3.2, 0.5, [x, y + 2.3, z + 0.3]); });
      } else if (reg.kind === 'ravine') { // waterfalls dropping into the mist behind the vines
        if (!dyn.fallTex) {
          const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x2 = c.getContext('2d');
          for (let i = 0; i < 260; i++) { x2.fillStyle = `rgba(${200 + r() * 55},${230 + r() * 25},255,${0.15 + r() * 0.5})`; x2.fillRect(r() * 64, r() * 256, 1 + r() * 3, 20 + r() * 70); }
          dyn.fallTex = new THREE.CanvasTexture(c); dyn.fallTex.wrapS = dyn.fallTex.wrapT = THREE.RepeatWrapping; dyn.fallTex.repeat.set(2, 3);
        }
        for (let x = reg.x0 + 9; x < reg.x1 - 4; x += 17 + r() * 6) {
          const w = 4 + r() * 4, z = -13 - r() * 6, base = reg.kind ? L.zones.main.y0 - 6 : 0;
          const f = propMesh(new THREE.PlaneGeometry(w, 70), new THREE.MeshBasicMaterial({ map: dyn.fallTex, color: 0xcfe8ff, transparent: true, opacity: 0.7, depthWrite: false, fog: false }), x, base + 35, z, 1, 1, 1, 0, 0, 0, false);
          f.receiveShadow = false; dyn.falls.push(f);
          prop(M.geo.box, stoneDark, x, base + 36, z - 1.2, w + 5, 72, 2);
          for (let i = 0; i < 4; i++) M.halo(world, 0xdcefff, 9, 0.2, [x + (r() - 0.5) * w, base + 6 + r() * 3, z + 1.5]);
        }
      } else if (reg.kind === 'autumn') { // the canopy turns and sheds
        for (let x = reg.x0; x < reg.x1; x += 1.6 + r() * 1.6) { const s = 2.6 + r() * 3.4, z = -3 - Math.pow(r(), 1.3) * 30; (r() < 0.6 ? autumnA : autumnB).add(x, roofAt(x) - 1.5 + r() * 6, z, s, s * 0.6, s, r() * 3, r() * 3, 0); }
        spots(0.45, (x, y) => { const z = r() < 0.3 ? 1.5 + r() * 2.2 : -1.2 - r() * 9; litter.add(x, y + 0.03, z, 0.12 + r() * 0.1, 0.02, 0.09 + r() * 0.08, 0, r() * 3, 0); });
        spots(3.2, (x, y) => { const s = 0.5 + r() * 0.7, z = -4.5 - r() * 10; autumnB.add(x, y + s * 0.4, z, s * 1.2, s * 0.75, s, r() * 3, r() * 3, 0); });
      } else if (reg.kind === 'hills') {  // open, sunlit hillside: boulders, wildflowers, a few way-stones
        spots(3.4, (x, y) => { const s = 0.5 + r() * 1.3, z = -2.8 - r() * 12; prop(M.geo.ico, r() < 0.5 ? stone : stoneDark, x, y + s * 0.3, z, s * 1.2, s * 0.8, s, r() * 3, r() * 3, 0); });
        spots(0.5, (x, y) => { const z = r() < 0.25 ? 1.5 + r() * 2.2 : -1.2 - r() * 10, h = 0.2 + r() * 0.25; petal[Math.floor(r() * petal.length)].add(x, y + h, z, 0.09, 0.06, 0.09, 0, r() * 3, 0); grass.add(x, y + h / 2, z, 0.02, h, 0.02); });
        spots(11, (x, y) => { const z = -3 - r() * 3, h = 1.4 + r(); prop(M.geo.box, stone, x, y + h / 2, z, 0.5, h, 0.4, 0, r() * 0.5, (r() - 0.5) * 0.2); prop(M.geo.box, M.glowing(0xffd27a, 1.6), x, y + h * 0.65, z + 0.22, 0.1, h * 0.3, 0.02, 0, 0, 0, false); });
      } else if (reg.kind === 'marsh') {  // drowned, leaning trunks, reeds and pools that glow faintly
        const dead = M.material(0x4a463e, { roughness: 1 }), reed = M.material(0x7a8050), head = M.material(0x5a3a22), pool = new THREE.MeshBasicMaterial({ color: 0x6fd8c0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
        spots(5.5, (x, y) => { const z = -3 - r() * 14, h = 5 + r() * 9; prop(M.geo.cyl, dead, x, y + h / 2 - 0.3, z, 0.25 + r() * 0.3, h, 0.25 + r() * 0.3, (r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.5); if (r() < 0.6) prop(M.geo.cyl, dead, x + 0.6, y + h * 0.7, z, 0.08, 2 + r() * 2, 0.08, 0, 0, 0.9 + r() * 0.5); });
        spots(0.8, (x, y) => { const z = r() < 0.25 ? 1.5 + r() * 2 : -1.3 - r() * 9, h = 0.9 + r() * 1.3; prop(M.geo.cyl, reed, x, y + h / 2, z, 0.02, h, 0.02, 0, 0, (r() - 0.5) * 0.2, false); if (r() < 0.5) prop(M.geo.cap, head, x, y + h, z, 0.05, 0.08, 0.05, 0, 0, 0, false); });
        spots(9, (x, y) => { const z = -3 - r() * 8, s = 1.5 + r() * 2.5; prop(M.geo.cyl, pool, x, y + 0.04, z, s, 0.02, s * 0.6, 0, 0, 0, false); M.halo(world, 0x6fd8c0, s * 3, 0.16, [x, y + 0.6, z]); });
      } else if (reg.kind === 'keep') {   // curtain wall, battlements, banners and torches
        for (let x = reg.x0; x < reg.x1; x += 9) {
          const y = topAt(x + 4.5) ?? topAt(x); if (y === null || y === undefined) continue;
          const h = 9 + r() * 4;
          prop(M.geo.box, stoneDark, x + 4.5, y + h / 2 - 1, -8.5, 9.2, h + 2, 2.2);
          for (let i = 0; i < 4; i++) prop(M.geo.box, stoneDark, x + 1.1 + i * 2.3, y + h + 0.6, -8.5, 1.2, 1.3, 2.2);
          if (r() < 0.6) { prop(M.geo.box, red, x + 4.5, y + h * 0.55, -7.3, 1.5, 4.2, 0.05, 0, 0, 0, false); prop(M.geo.octa, M.material(0xe9dfc0), x + 4.5, y + h * 0.62, -7.25, 0.4, 0.4, 0.03, 0, 0, 0, false); }
          if (r() < 0.5) prop(M.geo.box, new THREE.MeshBasicMaterial({ color: 0xffc46a }), x + 2 + r() * 5, y + h * 0.5, -7.38, 0.5, 1.1, 0.02, 0, 0, 0, false);
        }
        spots(8, (x, y) => { const z = -2.6 - r() * 2; prop(M.geo.cyl, wood, x, y + 1.1, z, 0.06, 2.2, 0.06); prop(M.geo.cone, M.glowing(0xff9a3a, 2.6), x, y + 2.45, z, 0.15, 0.5, 0.15, 0, 0, 0, false); M.halo(world, 0xff9a3a, 3.4, 0.5, [x, y + 2.5, z + 0.3]); });
      } else if (reg.kind === 'ruins') {  // what stood here before the forest took it back
        spots(5.5, (x, y) => {
          const z = -3 - r() * 7, h = 2.5 + r() * 4.5, k = r();
          if (k < 0.4) { prop(M.geo.cyl, stone, x, y + h / 2, z, 0.5, h, 0.5); prop(M.geo.box, stone, x, y + 0.18, z, 1.4, 0.36, 1.4); prop(M.geo.box, stoneDark, x, y + h + 0.15, z, 1.2, 0.3, 1.2, 0, r(), (r() - 0.5) * 0.3); }
          else if (k < 0.7) { for (const dx of [-1.4, 1.4]) prop(M.geo.box, stone, x + dx, y + 2, z, 0.8, 4, 0.9); prop(M.geo.box, stoneDark, x, y + 4.3, z, 4, 0.7, 1.1, 0, 0, (r() - 0.5) * 0.08); prop(M.geo.box, mats.moss, x, y + 4.7, z, 4.1, 0.14, 1.2); }
          else { const sh = 1.6 + r() * 1.6; prop(M.geo.box, stoneDark, x, y + sh / 2, z, 0.9, sh, 0.5, 0, r() * 0.6, (r() - 0.5) * 0.25); prop(M.geo.box, M.glowing(0xb89cff, 1.8), x, y + sh * 0.6, z + 0.27, 0.12, sh * 0.4, 0.02, 0, 0, 0.3, false); M.halo(world, 0xb89cff, 2.6, 0.3, [x, y + sh * 0.6, z + 0.6]); }
        });
        spots(2.2, (x, y) => { const s = 0.25 + r() * 0.5, z = -1.6 - r() * 8; prop(M.geo.box, stone, x, y + s * 0.3, z, s * 1.4, s * 0.6, s, r() * 0.4, r() * 3, r() * 0.4); });
      }
    }

    // Modelled trees stand between the path and the giants behind it.
    if (P) {
      // One family of tree per level; within the forest the autumn stretch turns, and the open hillside thins out.
      const kind = look.treeModel === undefined ? (look.canopy === false ? null : 'tree') : look.treeModel;
      const regionAt = (x) => (L.regions || []).find((q) => x >= q.x0 && x < q.x1);
      if (kind) for (const z of Object.values(L.zones)) for (let x = z.x0 - 4; x < z.x1 + 10; x += (look.treeStep || 6.5) * (0.7 + r() * 0.6)) {
        const reg = z.id === 'main' ? regionAt(x) : null, here = kind === 'tree' && reg && reg.kind === 'autumn' ? 'autumnTree' : kind;
        if (reg && reg.kind === 'hills' && r() < 0.55) continue;
        put(here, x, topAt(x), -3.6 - r() * 9, (look.treeH || 6.5) * (0.75 + r() * 0.6));
      }
    }

    // The forest itself: three depths of giant trunks under a closed canopy.
    const zones = Object.values(L.zones);
    const tNear = new Batch(world, trunkGeo, mats.bark, 200), tFar = new Batch(world, trunkGeo, mats.barkFar, 300);
    const flare = new Batch(world, M.geo.cone, mats.bark, 200);
    const crownA = new Batch(world, M.geo.ico, mats.leafDark, 1500), crownB = new Batch(world, M.geo.ico, mats.leaf, 700);
    for (const z of zones) {
      if (look.giants !== false) for (let x = z.x0 - 34; x < z.x1 + 34; x += (7 + r() * 9) / dens) {
        const zz = -9 - r() * 7, rad = 1.3 + r() * 1.3, base = floorAt(x);
        tNear.add(x, base + 45, zz, rad, 90, rad, 0, r() * 6, (r() - 0.5) * 0.05); rootsAt(x, base, zz, rad);
      }
      if (look.giants !== false) for (let x = z.x0 - 50; x < z.x1 + 50; x += (5 + r() * 7) / dens) { const rad = 2.2 + r() * 2.4; tFar.add(x, floorAt(x) + 45, -22 - r() * 14, rad, 90, rad); }
      if (look.giants !== false) for (let x = z.x0 - 70; x < z.x1 + 70; x += (6 + r() * 8) / dens) { const rad = 3.5 + r() * 4; tFar.add(x, floorAt(x) + 45, -44 - r() * 20, rad, 90, rad); }
      if (look.canopy !== false) for (let x = z.x0 - 40; x < z.x1 + 40; x += 2.2 + r() * 2.2) {
        const s = 3.2 + r() * 4.5, zz = -3.5 - Math.pow(r(), 1.3) * 55;
        (r() < 0.3 ? crownB : crownA).add(x, roofAt(x) + r() * 9 + (zz > -8 ? 1.5 : 0), zz, s, s * (0.55 + r() * 0.3), s, r() * 3, r() * 3, 0);
      }
    }

    // Near silhouettes sliding past the lens.
    const fLeaf = new Batch(world, M.geo.ico, mats.fore, 160);
    for (const z of zones) for (let x = z.x0 + 26; x < z.x1 + 20; x += 26 + r() * 26) {
      const rad = 0.28 + r() * 0.25, zz = 9 + r() * 2;
    }

    // Sky glow behind everything, light shafts, mist in the low places, fireflies.
    const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256;
    const sx = skyC.getContext('2d'), sg = sx.createLinearGradient(0, 0, 0, 256);
    const sk = look.sky || ['#f4f1bd', '#8fc7a0', '#2c6557', '#0c1f1c'];
    setEnvironment(sk);
    sg.addColorStop(0, sk[0]); sg.addColorStop(0.3, sk[1]); sg.addColorStop(0.62, sk[2]); sg.addColorStop(1, sk[3]);
    sx.fillStyle = sg; sx.fillRect(0, 0, 4, 256);
    const skyT = new THREE.CanvasTexture(skyC); skyT.colorSpace = THREE.SRGBColorSpace;
    dyn.sky = new THREE.Mesh(new THREE.PlaneGeometry(700, 150), new THREE.MeshBasicMaterial({ map: skyT, fog: false, depthWrite: false }));
    dyn.sky.position.z = -120; dyn.sky.renderOrder = -10; world.add(dyn.sky);
    dyn.moon = null;
    if (look.moon) { dyn.moon = new THREE.Group(); M.halo(dyn.moon, 0xdfe8ff, 26, 0.5); M.halo(dyn.moon, 0xffffff, 9, 1); world.add(dyn.moon); }

    const shaftC = document.createElement('canvas'); shaftC.width = 64; shaftC.height = 256;
    const hx = shaftC.getContext('2d'), hg = hx.createLinearGradient(0, 0, 64, 0);
    hg.addColorStop(0, 'rgba(255,255,255,0)'); hg.addColorStop(0.5, 'rgba(255,255,255,1)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    hx.fillStyle = hg; hx.fillRect(0, 0, 64, 256);
    const vg = hx.createLinearGradient(0, 0, 0, 256); vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.2, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0.25)'); vg.addColorStop(1, 'rgba(0,0,0,1)');      // fades out at both ends: the top shows where the road climbs
    hx.globalCompositeOperation = 'destination-out'; hx.fillStyle = vg; hx.fillRect(0, 0, 64, 256);
    const shaftT = new THREE.CanvasTexture(shaftC);
    dyn.shafts = [];
    if (look.shafts !== false) for (const z of zones) for (let x = z.x0 - 6; x < z.x1 + 16; x += 8 + r() * 13) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.5 + r() * 4.5, 46), new THREE.MeshBasicMaterial({ map: shaftT, color: 0xfff1bd, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.position.set(x, floorAt(x) + 15, r() < 0.25 ? 2.5 : -2.5 - r() * 9); m.rotation.z = -0.42 - r() * 0.1; m.userData = { base: 0.2 + r() * 0.22, ph: r() * 6 };
      world.add(m); dyn.shafts.push(m);
    }
    // The far planes: two skylines well behind everything, each paler than the one in front, so an open-air level
    // has distance in it. They are real depth, so they slide slower than the road; they follow the climb up and down.
    dyn.ridges = [];
    (look.far || []).forEach((kind, i) => {
      const zm = L.zones.main, wide = zm.x1 - zm.x0 + 520, tall = i ? 34 : 46, z = i ? -78 : -104;
      const tx = ridgeTexture(kind, 900 + i * 37 + kind.length); tx.repeat.set(wide / (tall * 4), 1);
      const tone = new THREE.Color(sk[2]).lerp(new THREE.Color(i ? sk[3] : sk[1]), i ? 0.3 : 0.45);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), new THREE.MeshBasicMaterial({ map: tx, color: tone, transparent: true, fog: false, depthWrite: false }));
      m.position.set((zm.x0 + zm.x1) / 2, 0, z); m.renderOrder = -9 + i; m.userData = { lift: (i ? -3 : 3) + tall / 2 - 9, k: i ? 0.9 : 0.96 }; world.add(m); dyn.ridges.push(m);
    });
    // The near plane: dark growth along the lip of the ground between the path and the lens. It is rooted below
    // the walking line, so it frames the road and slides past fastest without ever covering a hero's feet.
    if (look.fore !== false) {
      const fm = new THREE.MeshBasicMaterial({ color: look.fore ?? 0x07120e, fog: false }), tuft = new Batch(world, M.geo.cone, sway(fm, 0.05, 1.2), 2600), clump = new Batch(world, M.geo.ico, fm, 700);
      for (const g of grounds) {
        if (g.wall || g.x1 - g.x0 < 3) continue;
        for (let x = g.x0 + 0.4; x < g.x1 - 0.4; x += 0.9 + r() * 2.6) {
          const z = 6.2 + r() * 2.6, n = 2 + Math.floor(r() * 4);
          for (let j = 0; j < n; j++) { const h = 0.7 + r() * 1.1; tuft.add(x + (j - n / 2) * 0.22, g.y1 - 1.25 + h / 2 - r() * 0.3, z, 0.1 + r() * 0.07, h, 0.05, (r() - 0.5) * 0.3, 0, (j - n / 2) * 0.16); }
          if (r() < 0.3) { const s = 0.5 + r() * 0.7; clump.add(x + 0.5, g.y1 - 1.3, z + 0.3, s * 1.3, s * 0.6, s); }
        }
      }
    }
    // Indoors: a wall close behind the path instead of a forest and a sky, ribbed so it reads as curved,
    // with openings that let the outside light in. Bark for the hollow oak, coursed stone for the keep.
    if (look.inside) {
      const I = look.inside, zm = L.zones.main, ix0 = zm.x0 - 40, ix1 = I.x1 ?? zm.x1 + 40, yb = zm.y0 - 12, yt = I.top ?? zm.y1 + 20, wz = I.z ?? -10, stone = I.kind === 'stone';
      const wm = new THREE.MeshStandardMaterial({ map: stone ? masonryTexture() : tex.bark, color: I.color ?? (stone ? 0xa29ca8 : 0xc09a6a), roughness: 1 });
      const wall = new THREE.Mesh(tiledBox(ix1 - ix0, yt - yb, 2, stone ? 6 : 9), wm); wall.position.set((ix0 + ix1) / 2, (yb + yt) / 2, wz - 1); wall.receiveShadow = true; world.add(wall);
      const ribM = stone ? new THREE.MeshStandardMaterial({ color: I.rib ?? 0x6a6672, roughness: 1 }) : new THREE.MeshStandardMaterial({ map: tex.bark, color: I.rib ?? 0x9a7448, roughness: 1 });
      const ribs = new Batch(world, stone ? M.geo.box : trunkGeo, ribM, 500, false, true), shelf = new Batch(world, M.geo.dome, M.material(I.shelf ?? 0xd9a04a, { roughness: 0.7 }), 300);
      for (let x = ix0; x < ix1; x += stone ? 9 : 4.5 + r() * 5.5) {
        if (stone) { ribs.add(x, (yb + yt) / 2, wz + 0.45, 1.3, yt - yb, 1.1); continue; }
        const rad = 1.1 + r() * 1.7; ribs.add(x, (yb + yt) / 2, wz + 0.2, rad, yt - yb, rad * 0.55, 0, r() * 6, (r() - 0.5) * 0.05);
        const fy = topAt(x); if (fy !== null) for (let i = 0, n = 1 + Math.floor(r() * 3); i < n; i++) { const s = 0.5 + r() * 0.7; shelf.add(x + (r() - 0.5) * rad, fy + 2.5 + i * 1.3 + r() * 5, wz + 0.2 + rad * 0.5, s, s * 0.35, s * 0.8); }      // bracket fungus up the ribs
      }
      const oc = document.createElement('canvas'); oc.width = 64; oc.height = 96;
      { const x2 = oc.getContext('2d');
        if (stone) { x2.fillStyle = '#fff'; x2.beginPath(); x2.moveTo(8, 96); x2.lineTo(8, 34); x2.arc(32, 34, 24, Math.PI, 0); x2.lineTo(56, 96); x2.fill(); x2.fillStyle = 'rgba(20,18,26,1)'; x2.fillRect(30, 6, 4, 90); x2.fillRect(8, 52, 48, 4); }
        else { const g = x2.createRadialGradient(32, 48, 4, 32, 48, 46); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.95)'); g.addColorStop(0.75, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x2.fillStyle = g; x2.save(); x2.translate(32, 48); x2.scale(0.62, 1); x2.translate(-32, -48); x2.fillRect(-40, 0, 150, 96); x2.restore(); } }
      const ot = new THREE.CanvasTexture(oc), om = new THREE.MeshBasicMaterial({ map: ot, color: I.glow ?? 0xffe2a0, transparent: true, fog: false });
      for (let x = zm.x0 + 5 + r() * 6; x < Math.min(ix1, zm.x1) - 4; x += 12 + r() * 9) {
        const fy = topAt(x); if (fy === null) continue;
        const w = stone ? 1.7 : 1.6 + r() * 1.6, h = stone ? 3.6 : w * (1.3 + r() * 0.6), y = fy + 4.6 + r() * 2.4;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), om); m.position.set(x, y, wz + 0.08); world.add(m);
        M.halo(world, I.glow ?? 0xffe2a0, w * 4.2, 0.26, [x, y, wz + 0.5]);
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, 15), new THREE.MeshBasicMaterial({ map: shaftT, color: I.glow ?? 0xffe2a0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        sh.position.set(x + 2.6, y - 5.6, wz + 4); sh.rotation.z = -0.44; sh.userData = { base: 0.13 + r() * 0.08, ph: r() * 6 }; world.add(sh); dyn.shafts.push(sh);
      }
    }
    const mistT = M.haloTexture();
    // Standing water: a still surface running back from the cut, and the cut itself seen through its depth.
    dyn.water = null; dyn.fish = [];
    if (look.water !== undefined) {
      const wy = look.water, zm = L.zones.main, wide = zm.x1 - zm.x0 + 180, mid = (zm.x0 + zm.x1) / 2;
      const top = new THREE.Mesh(new THREE.PlaneGeometry(wide, 78), new THREE.MeshStandardMaterial({ color: look.waterColor ?? 0x24484a, roughness: 0.1, transparent: true, opacity: 0.88 }));
      top.rotation.x = -Math.PI / 2; top.position.set(mid, wy, -35); top.receiveShadow = true; world.add(top);
      const fc = document.createElement('canvas'); fc.width = 4; fc.height = 128;
      { const x2 = fc.getContext('2d'), g = x2.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(190,235,225,0.75)'); g.addColorStop(0.035, 'rgba(90,160,160,0.3)'); g.addColorStop(0.32, 'rgba(40,96,104,0.42)'); g.addColorStop(1, 'rgba(10,30,40,0.9)'); x2.fillStyle = g; x2.fillRect(0, 0, 4, 128); }
      const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(wide, 16), new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false })); face.position.set(mid, wy - 8, 4.2); face.renderOrder = 3; world.add(face);
      const gc = document.createElement('canvas'); gc.width = 256; gc.height = 64;
      { const x2 = gc.getContext('2d'); for (let i = 0; i < 46; i++) { const w = 14 + r() * 50, gx = r() * 256, gy = r() * 64; const g = x2.createLinearGradient(gx, 0, gx + w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + (0.25 + r() * 0.5) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)'); x2.fillStyle = g; x2.fillRect(gx, gy, w, 1 + r() * 1.5); } }
      const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(wide / 22, 7);
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(wide, 78), new THREE.MeshBasicMaterial({ map: gt, color: look.waterGlint ?? 0xd8f4ec, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      glint.rotation.x = -Math.PI / 2; glint.position.set(mid, wy + 0.02, -35); world.add(glint);
      dyn.water = { y: wy, glint: gt, wet: false };
      // Each pool has a silted bed, weed growing up from it, and a few fish that keep to the far side of the path.
      const silt = new THREE.MeshStandardMaterial({ color: look.silt ?? 0x4a5648, roughness: 1 }), weed = sway(new THREE.MeshStandardMaterial({ color: look.weed ?? 0x3f7a5a, roughness: 0.9, emissive: 0x0c2a1c, emissiveIntensity: 0.8 }), 0.16, 1.1);
      const weeds = new Batch(world, M.geo.cone, weed, 900), pebbles = new Batch(world, M.geo.ico, mats.rock, 300);
      const fishMats = [0xffa23a, 0xdfe8ee, 0xff6a5a, 0x8fd8ff].map((c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.5 }));
      for (const q of L.pools || []) {
        const w = q.x1 - q.x0, bed = q.y - (q.depth || 4.6);
        const floor = new THREE.Mesh(tiledBox(w, 1.2, 74, 5), silt); floor.position.set(q.x0 + w / 2, bed - 0.6, -33); floor.receiveShadow = true; world.add(floor);
        for (let x = q.x0 + 0.3; x < q.x1 - 0.2; x += 0.3 + r() * 0.5) { const z = r() < 0.2 ? 1.2 + r() * 2 : -1.2 - r() * 9, h = 0.5 + r() * 1.9; weeds.add(x, bed + h / 2, z, 0.07, h, 0.03, (r() - 0.5) * 0.3, r() * 3, (r() - 0.5) * 0.3); }
        for (let x = q.x0 + 0.5; x < q.x1 - 0.5; x += 0.9 + r() * 1.6) { const s = 0.12 + r() * 0.3; pebbles.add(x, bed + s * 0.3, r() < 0.25 ? 1 + r() * 2 : -1 - r() * 8, s, s * 0.6, s * 0.9, r() * 3, r() * 3, 0); }
        for (let i = 0, n = Math.max(2, Math.round(w / 3.2)); i < n; i++) {
          const g = new THREE.Group(), fm = fishMats[Math.floor(r() * fishMats.length)], s = 0.7 + r() * 0.7;
          const body = new THREE.Mesh(M.geo.sphere, fm); body.scale.set(0.3 * s, 0.14 * s, 0.07 * s); g.add(body);
          const tail = new THREE.Mesh(M.geo.cone, fm); tail.scale.set(0.13 * s, 0.2 * s, 0.03 * s); tail.rotation.z = -Math.PI / 2; tail.position.x = -0.36 * s; g.add(tail);
          const fin = new THREE.Mesh(M.geo.cone, fm); fin.scale.set(0.07 * s, 0.12 * s, 0.02 * s); fin.position.set(0, 0.13 * s, 0); g.add(fin);
          world.add(g); dyn.fish.push({ g, tail, mid: q.x0 + w / 2, half: Math.max(0.3, w / 2 - 0.9), y: bed + 0.7 + r() * ((q.depth || 4.6) - 1.4), z: -0.9 - r() * 4.5, ph: r() * 6.283, sp: (0.25 + r() * 0.3) * Math.min(1, 8 / w) });
        }
      }
    }
    for (const z of zones) for (let x = z.x0; x < z.x1; x += 3.5) {
      if (topAt(x) !== null || look.water !== undefined) continue;
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistT, color: 0x9fd6c4, transparent: true, opacity: 0.16, depthWrite: false }));
      m.scale.set(16, 7, 1); m.position.set(x, z.y0 + 5.5 + r() * 2.5, -3 + r() * 5); world.add(m);
    }
    const flyN = 520, pos = new Float32Array(flyN * 3);
    for (let i = 0; i < flyN; i++) {
      const z = zones[i % 7 === 0 ? 1 + (i % 2) : 0] || zones[0], x = z.x0 + r() * (z.x1 - z.x0);
      pos[i * 3] = x; pos[i * 3 + 1] = floorAt(x) + 0.8 + r() * 11; pos[i * 3 + 2] = -9 + r() * 12;
    }
    const flyG = new THREE.BufferGeometry(); flyG.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    dyn.flies = new THREE.Points(flyG, new THREE.PointsMaterial({ map: M.haloTexture(), color: 0xe9ff9a, size: 0.34, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    dyn.flies.frustumCulled = false; world.add(dyn.flies);

    // A letter of the level's name-word: a gold token with the letter cut into it.
    const makeLetter = (id) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const g = x.createRadialGradient(54, 50, 6, 64, 64, 60); g.addColorStop(0, '#fff3c0'); g.addColorStop(0.6, '#ffc94a'); g.addColorStop(1, '#b8741a');
      x.fillStyle = g; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = '#6a3d0c'; x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(64, 64, 47, 0, 7); x.stroke();
      x.fillStyle = '#5a2c08'; x.font = 'bold 84px Georgia, "Palatino Linotype", serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (id >= 0) x.fillText('MOSS'[id], 64, 70);
      else { x.beginPath(); x.moveTo(64, 26); x.lineTo(84, 52); x.lineTo(84, 92); x.lineTo(44, 92); x.lineTo(44, 52); x.closePath(); x.fill(); x.fillStyle = '#ffe9a0'; x.fillRect(54, 58, 20, 24); x.fillStyle = '#5a2c08'; x.fillRect(58, 16, 12, 12); }      // a coin: a little lantern struck into it
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const root = new THREE.Group(), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); sp.scale.setScalar(id >= 0 ? 1.05 : 0.72); root.add(sp);
      M.halo(root, 0xffd76a, 2.6, 0.45, [0, 0, -0.2]);
      const ring = new THREE.Object3D(); root.add(ring);
      return { root, ring };
    };
    // Things the rules know about.
    const moteList = [];
    L.pickups.forEach((k, i) => {
      if (k.type === 'mote') { moteList.push(i); return; }
      const m = k.type === 'weapon' ? M.makeWeaponPickup() : k.type === 'shield' ? M.makeShieldPickup() : k.type === 'life' ? M.makeLifeCharm() : k.type === 'letter' ? makeLetter(k.id) : k.type === 'coin' ? makeLetter(-1) : M.makeMoonstone();
      m.root.position.set(k.x, k.y, 0); world.add(m.root); dyn.pickups.push({ i, k, m });
    });
    dyn.moteList = moteList;
    dyn.motes = new THREE.InstancedMesh(M.geo.octa, M.glowing(0xffe07a, 2.2), moteList.length); dyn.motes.frustumCulled = false; world.add(dyn.motes);
    dyn.moteGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: M.haloTexture(), color: 0xffd76a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), moteList.length);
    dyn.moteGlow.frustumCulled = false; world.add(dyn.moteGlow);
    L.enemies.forEach((e) => { const m = M.makeEnemy(e.type); m.kind = e.type; world.add(m.root); dyn.enemies.push(m); m.rotY = Math.PI; });
    L.bounces.forEach((b) => { const m = M.makeBouncer(); m.root.position.set(b.x, b.y, 0); m.squash = 0; world.add(m.root); dyn.bouncers.push(m); });
    L.brambles.forEach((b) => { const m = b.tough ? M.makeRockWall(b.x1 - b.x0, b.y1 - b.y0) : M.makeBramble(b.x1 - b.x0, b.y1 - b.y0); m.root.position.set((b.x0 + b.x1) / 2, b.y0, 0); world.add(m.root); dyn.brambles.push(m); });
    L.doors.forEach((d) => { const m = M.makeDoor(d.exit); m.root.position.set(d.x, d.y, 0); world.add(m.root); dyn.doors.push(m); });
    L.checkpoints.forEach((c) => { const m = M.makeLantern(false); m.root.position.set(c.x, c.y, 0); world.add(m.root); dyn.lanterns.push(m); });
    L.shrines.forEach((c) => { const m = M.makeShrine(); m.root.position.set(c.x, c.y, 0); world.add(m.root); dyn.shrines.push(m); });
    dyn.items = (L.items || []).map((k) => { const m = k.type === 'flask' ? M.makeFlask() : M.makeRune(); world.add(m.root); return m; });
    if (L.boss) { dyn.boss = M.makeBoss(L.boss.look); if (L.boss.tint) { const cm = M.material(L.boss.tint, { side: THREE.DoubleSide }); dyn.boss.cape.forEach((g) => g.traverse((o) => { if (o.isMesh) o.material = cm; })); } dyn.boss.rotY = Math.PI; world.add(dyn.boss.root); dyn.gate = M.makeGate(); dyn.gate.root.position.set(L.boss.gate.x0 + 0.3, L.boss.y, 0); world.add(dyn.gate.root); }
    // The hexer's witch-lamps and the ward they hold up.
    dyn.totems = ((L.boss && L.boss.totems) || []).map((t) => { const g = new THREE.Group(); g.position.set(t.x, t.y, 0);
      const post = new THREE.Mesh(M.geo.cyl, M.material(0x3a3448, { roughness: 0.9 })); post.scale.set(0.09, 1.3, 0.09); post.position.y = 0.65; post.castShadow = true; g.add(post);
      const bowl = new THREE.Mesh(M.geo.dome, M.material(0x4a4460)); bowl.scale.set(0.34, 0.22, 0.34); bowl.rotation.x = Math.PI; bowl.position.y = 1.42; g.add(bowl);
      const flame = new THREE.Mesh(M.geo.cone, M.glowing(0xb07aff, 3)); flame.scale.set(0.2, 0.55, 0.2); flame.position.y = 1.7; g.add(flame);
      const glow = M.halo(g, 0xb07aff, 3.4, 0.6, [0, 1.7, 0.2]); world.add(g); return { g, flame, glow }; });
    if (dyn.totems.length) { dyn.ward = new THREE.Mesh(M.geo.sphere, new THREE.MeshBasicMaterial({ color: 0xb07aff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })); dyn.ward.visible = false; world.add(dyn.ward); } else dyn.ward = null;
    dyn.pots = []; for (let i = 0; i < 6; i++) { const pot = M.makeFirePot(); pot.visible = false; world.add(pot); const mark = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.7, 28), new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); mark.rotation.x = -Math.PI / 2; mark.visible = false; world.add(mark); dyn.pots.push({ pot, mark }); }
    if (L.campfire) { dyn.fire = M.makeCampfire(); dyn.fire.root.position.set(L.campfire.x, L.campfire.y, -1.1); world.add(dyn.fire.root); }
    // Butterflies that drift about wherever the camera is.
    { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x2 = c.getContext('2d'); x2.fillStyle = '#fff';
      for (const sx of [1, -1]) { x2.beginPath(); x2.ellipse(32 + sx * 14, 16, 13, 12, sx * 0.4, 0, 7); x2.fill(); x2.beginPath(); x2.ellipse(32 + sx * 10, 34, 9, 9, -sx * 0.3, 0, 7); x2.fill(); }
      x2.fillStyle = '#222'; x2.fillRect(30, 8, 4, 32);
      const bt = new THREE.CanvasTexture(c);
      dyn.flutter = []; for (let i = 0; i < (look.flutter === false ? 0 : 22); i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bt, color: [0xffd04a, 0xff8fc0, 0x8fd0ff, 0xffffff, 0xff9a4a, 0xc79aff][i % 6], transparent: true, depthWrite: false })); world.add(sp); dyn.flutter.push({ sp, ox: (i * 37.7) % 30 - 15, oy: 0.8 + (i * 13.3) % 6, oz: -5 + (i * 7.1) % 7.5, ph: i * 1.7, home: 0 }); } }
    dyn.introGob = M.makeEnemy('footpad'); dyn.introGob.root.visible = false; world.add(dyn.introGob.root);
    if (L.startLantern) { dyn.startLantern = M.makeLantern(false); dyn.startLantern.root.position.set(L.startLantern.x, L.startLantern.y, 0); dyn.startLantern.lit = 1; world.add(dyn.startLantern.root); }
    // Hoists, crumbling ledges, spikes and fire jets.
    const plank = M.material(0x7a5a36, { roughness: 1 }), rope = M.material(0xb8a070);
    dyn.movers = (L.movers || []).map((d) => {
      const g = new THREE.Group();
      const add = (geo, material, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); };
      add(M.geo.box, plank, 0, -0.2, -0.1, d.w, 0.36, 2.3);
      for (let i = 0; i < Math.ceil(d.w / 0.6); i++) add(M.geo.box, M.material(0x5a3d26), -d.w / 2 + 0.3 + i * 0.6, -0.01, -0.1, 0.05, 0.03, 2.3);
      for (const sx of [-1, 1]) for (const z of [0.95, -1.15]) add(M.geo.cyl, rope, sx * (d.w / 2 - 0.15), 20, z, 0.035, 40, 0.035);
      world.add(g); return g;
    });
    const lily = L.id === 'reach';
    dyn.crumbs = (L.crumbs || []).map((d) => {
      const g = new THREE.Group(), w = d.x1 - d.x0;
      const slab = new THREE.Mesh(lily ? M.geo.cyl : M.geo.box, lily ? M.material(0x4f8a4a, { roughness: 0.8 }) : mats.bark); slab.scale.set(lily ? w * 0.55 : w, 0.5, lily ? 1.2 : 2); slab.position.set(0, -0.25, -0.1); slab.castShadow = slab.receiveShadow = true; g.add(slab);
      if (lily) { const fl = new THREE.Mesh(M.geo.dome, M.glowing(0xff9ad0, 0.8)); fl.scale.set(0.22, 0.2, 0.22); fl.position.set(w * 0.25, 0.02, 0.4); g.add(fl); }
      else { const top = new THREE.Mesh(M.geo.box, mats.moss); top.scale.set(w * 0.96, 0.1, 1.9); top.position.set(0, 0.02, -0.1); g.add(top); for (let i = 0; i < 3; i++) { const cr = new THREE.Mesh(M.geo.box, M.material(0x1a120c)); cr.scale.set(0.04, 0.3, 0.02); cr.position.set(-w / 3 + i * w / 3, -0.25, 0.91); cr.rotation.z = 0.4 - i * 0.4; g.add(cr); } }
      g.userData.x = (d.x0 + d.x1) / 2; g.position.set(g.userData.x, d.y, 0); world.add(g); return g;
    });
    // Portals: a ring of carved stone hanging in the air with a slow whirl of light inside it, and a drift of
    // sparks leaving it along the line it will carry you. No ropes, no frame: it is magic, and reads as it.
    const whirlT = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64);
      const g = x.createRadialGradient(0, 0, 2, 0, 0, 62); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128);
      x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 3; x.lineCap = 'round'; for (let i = 0; i < 5; i++) { x.rotate(1.2566); x.beginPath(); for (let t = 0; t < 1; t += 0.05) x.lineTo(Math.cos(t * 3.4) * t * 56, Math.sin(t * 3.4) * t * 56); x.stroke(); }
      return new THREE.CanvasTexture(c); })();
    const ringGeo = new THREE.TorusGeometry(1.15, 0.2, 8, 20), stoneM = M.material(look.portalStone ?? 0x6a6478, { roughness: 0.9 });
    dyn.cannons = (L.cannons || []).map((c) => {
      const g = new THREE.Group(), hue = 0x9a7aff, a = (c.ang * Math.PI) / 180;
      g.position.set(c.x, c.y + 0.75, 0);
      const ring = new THREE.Mesh(ringGeo, stoneM); ring.castShadow = true; g.add(ring);
      const runes = []; for (let i = 0; i < 8; i++) { const r2 = new THREE.Mesh(M.geo.box, M.glowing(hue, 1.6)); const t = (i / 8) * 6.283; r2.position.set(Math.cos(t) * 1.15, Math.sin(t) * 1.15, 0.2); r2.scale.set(0.09, 0.26, 0.04); r2.rotation.z = t + Math.PI / 2; g.add(r2); runes.push(r2); }
      const whirl = new THREE.Mesh(new THREE.CircleGeometry(1.02, 24), new THREE.MeshBasicMaterial({ map: whirlT, color: hue, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); whirl.position.z = 0.02; g.add(whirl);
      const glow = M.halo(g, hue, 5.5, 0.35, [0, 0, -0.3]);
      world.add(g); return { g, ring, runes, whirl, glow, kick: 0, dx: Math.cos(a), dy: Math.sin(a), x: c.x, y: c.y + 0.75 };
    });
    // The light a hero becomes between portals.
    dyn.wisp = new THREE.Group(); { const core = new THREE.Mesh(M.geo.sphere, M.glowing(0xffffff, 3)); core.scale.setScalar(0.28); dyn.wisp.add(core); dyn.wispGlow = M.halo(dyn.wisp, 0xbfa8ff, 3.2, 0.8); } dyn.wisp.visible = false; world.add(dyn.wisp);
    // The toad you can ride: the marsh frog's rig grown large, russet where the wild ones are green, saddled in the lantern-lighters' red.
    dyn.mounts = (L.mounts || []).map(() => ({ root: new THREE.Group(), rig: null, rotY: 0, sq: 1 }));
    for (const q of dyn.mounts) { q.zz = M.halo(q.root, 0xffd98a, 2.6, 0.3, [0, 1.0, -0.4]); world.add(q.root); }
    dyn.jets = [];
    const spike = new Batch(world, M.geo.cone, M.material(0xe6d9a8, { roughness: 0.5 }), 600, true);
    for (const h of L.hazards || []) {
      if (h.kind === 'spikes') { M.halo(world, 0xff4a34, (h.x1 - h.x0) * 1.3, 0.2, [(h.x0 + h.x1) / 2, h.y0 + 0.5, -0.6]); for (let x = h.x0 + 0.25; x < h.x1; x += 0.5) for (const z of [-0.9, -0.3, 0.3, 0.9]) spike.add(x + (z > 0 ? 0.12 : 0), h.y0 + 0.4, z, 0.16, 0.85, 0.16); continue; }
      const x = (h.x0 + h.x1) / 2;
      const grate = new THREE.Mesh(M.geo.cyl, M.material(0x2a2622, { metalness: 0.5, roughness: 0.6 })); grate.scale.set(0.6, 0.18, 0.6); grate.position.set(x, h.y0 + 0.06, 0); world.add(grate);
      const flame = new THREE.Mesh(M.geo.cone, new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); flame.position.set(x, h.y0, 0); world.add(flame);
      const core = new THREE.Mesh(M.geo.cone, new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })); flame.add(core); core.scale.set(0.5, 0.8, 0.5); core.position.y = -0.08;
      dyn.jets.push({ h, x, flame, halo: M.halo(world, 0xff8a3a, 5, 0.1, [x, h.y0 + 1.4, 0.4]) });
    }
    dyn.goal = M.makeLantern(true); dyn.goal.root.position.set(L.goal.x, L.goal.y, 0); world.add(dyn.goal.root);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(M.geo.sphere, M.glowing(0x7fe9ff, 2.8)); m.visible = false; world.add(m);
      m.userData.halo = M.halo(m, 0x7fe9ff, 6, 0.6);
      const arrow = M.makeArrow(); arrow.visible = false; world.add(arrow); m.userData.arrow = arrow; dyn.shots.push(m);
    }
    if (look.grass === false) for (const b of [grass, fern, stalk, capA, capB, droop, drip, ...petal]) b.cells.clear();      // a paved floor grows nothing
    Batch.finish(); res.grace = 2500;
    // Scenery never moves: work out where each piece sits once, not every frame.
    const moving = new Set([dyn.sky, ...dyn.shots, ...dyn.jets.map((j) => j.flame), ...dyn.pots.map((q) => q.mark)]);
    for (const o of world.children) if (o.isMesh && !o.isInstancedMesh && !moving.has(o)) { o.updateMatrix(); o.matrixAutoUpdate = false; }
    world.updateMatrixWorld(true);
    cam.snap = true;
  }

  // --------------------------------------------------------------- events
  function onEvent(e, s) {
    switch (e.type) {
      case 'jump': if (!e.vine) burst('dust', e.x, e.y + 0.1, 4, { up: true }); break;
      case 'land': burst('dust', e.x, e.y + 0.1, e.hard ? 10 : 5, { up: true, spread: 0.8 }); cam.ky = e.hard ? -0.22 : -0.08; if (e.hard) cam.shake = 0.18;
        if (dyn.wisp && dyn.wisp.visible) { burst('magic', e.x, e.y + 0.6, 14, { color: 0xbfa8ff, power: 1.3 }); impact(e.x, e.y + 0.6, 0xe0d0ff, 2.6); } break;      // stepping out of the light
      case 'roll': burst('dust', e.x, e.y + 0.15, 6, { up: true }); cam.kx = s.p.face * 0.14; break;
      case 'skid': burst('dust', e.x + s.p.face * 0.3, e.y + 0.1, 5, { up: true, vx: -s.p.face * 3 }); break;
      case 'step': if (e.fast) burst('dust', e.x - s.p.face * 0.3, e.y + 0.08, 2, { up: true, power: 0.6 }); break;
      case 'lift': burst('dust', e.x, e.y + 0.1, 5, { up: true }); break;
      case 'throw': heroes[s.lead].threw = (heroes[s.lead].threw || 0) + 1; if (!e.soft) burst('dust', e.x, e.y, 3); break;
      case 'itemLand': burst('dust', e.x, e.y + 0.1, 6, { up: true }); break;
      case 'itemBreak':
        if (e.kind === 'flask') { burst('spark', e.x, e.y, 34, { color: 0xff9a3a, power: 2.2, spread: 1 }); burst('confetti', e.x, e.y, 14, { color: 0xffe08a, power: 0.9 }); burst('dust', e.x, e.y, 12, { power: 2 }); cam.shake = Math.max(cam.shake, 0.4); }
        else { burst('bone', e.x, e.y, 16, { color: 0x8f9a96, power: 1.2 }); burst('magic', e.x, e.y, 8); cam.shake = Math.max(cam.shake, 0.2); }
        break;
      case 'bossStart': cam.shake = 0.45; burst('dust', e.x, e.y + 0.2, 14, { up: true, spread: 2 }); break;
      case 'bossSlam': cam.shake = 0.5; burst('dust', e.x, e.y + 0.1, 24, { up: true, spread: 1.6, power: 1.6 }); burst('spark', e.x, e.y + 0.2, 14, { color: 0xff9a3a }); break;
      case 'bossCharge': burst('dust', e.x, e.y + 0.1, 10, { up: true }); break;
      case 'bossLob': burst('spark', e.x, e.y, 10, { color: 0xff9a3a }); break;
      case 'bombBurst': burst('spark', e.x, e.y, 26, { color: 0xff9a3a, power: 1.9, spread: 0.8 }); burst('dust', e.x, e.y, 10, { power: 1.8 }); impact(e.x, e.y + 0.2, 0xffb060, 3.6); cam.shake = Math.max(cam.shake, 0.3); break;
      case 'bossCrash': cam.shake = 0.6; burst('dust', e.x, e.y + 1, 26, { spread: 1.5, power: 1.8 }); burst('bone', e.x, e.y + 1.2, 12, { color: 0x8a5f34 }); break;
      case 'bossHit': cam.kx = (e.x >= s.p.x ? 1 : -1) * 0.34; burst('spark', e.x, e.y, 22, { power: 1.6 }); impact(e.x, e.y, 0xffd08a, 4.2); cam.shake = Math.max(cam.shake, 0.35); break;
      case 'bossDown': cam.shake = 0.5; burst('soul', e.x, e.y + 1, 30, { power: 1.6 }); burst('bone', level.boss.gate.x0 + 0.5, e.y + 2.2, 40, { color: 0x6b4a2b, spread: 4, power: 1.5 }); burst('dust', level.boss.gate.x0 + 0.5, e.y + 1.5, 20, { spread: 3, power: 1.6 }); break;
      case 'bounce': { const i = level.bounces.findIndex((b) => b.x === e.x); if (i >= 0) dyn.bouncers[i].squash = 1; burst('spark', e.x, e.y + 0.8, 8, { up: true, color: 0xffc9a0 }); break; }
      case 'kill': {
        dyn.dying[e.id] = { t: 0, how: e.how, vx: (e.x >= s.p.x ? 1 : -1) * (4 + Math.random() * 3), vy: 9 + Math.random() * 3, spin: (e.x >= s.p.x ? -1 : 1) * (8 + Math.random() * 6) };
        burst(e.enemy === 'bruiser' ? 'bone' : 'dust', e.x, e.y, 12, { power: 1.6 }); impact(e.x, e.y, e.how === 'bolt' ? 0x9fefff : e.how === 'flask' ? 0xffb060 : 0xfff3c0, e.how === 'stomp' ? 2.0 : 2.8);
        if (e.how === 'stomp' || e.how === 'roll') heroes[s.lead].pop = 1;
        burst('spark', e.x, e.y, 5); cam.shake = Math.max(cam.shake, e.how === 'sword' ? 0.22 : 0.12);
        if (e.how === 'stomp') cam.ky = -0.2; else cam.kx = (e.x >= s.p.x ? 1 : -1) * (e.how === 'sword' ? 0.3 : 0.2); break;
      }
      case 'pickup':
        if (e.kind !== 'mote') heroes[s.lead].cheer = 0.7;
        if (e.kind === 'mote') burst('spark', e.x, e.y, 3, { color: 0xffe07a, power: 0.6 });
        else burst(e.kind === 'moonstone' ? 'soul' : 'spark', e.x, e.y, e.kind === 'moonstone' ? 26 : 14, { color: e.kind === 'shield' ? 0x9fe8ff : undefined });
        break;
      case 'thud': burst('dust', e.x + 0.6, e.y, 5); break;
      case 'totem': burst(e.lit ? 'magic' : 'soul', e.x, e.y + 1.7, 14, { color: 0xb07aff }); if (!e.lit) impact(e.x, e.y + 1.7, 0xd0b0ff, 2.4); break;
      case 'wardDown': impact(e.x, e.y + 1.5, 0xe0d0ff, 5); burst('magic', e.x, e.y + 1.5, 30, { color: 0xb07aff, power: 1.8, spread: 2 }); cam.shake = Math.max(cam.shake, 0.35); break;
      case 'bossRage': impact(e.x, e.y + 1.5, 0xff5a3a, 6); burst('spark', e.x, e.y + 1.5, 34, { color: 0xff5a3a, power: 2, spread: 2 }); cam.shake = 0.55; break;
      case 'draught': impact(e.x, e.y + 0.8, 0xffb060, 3.2); burst('spark', e.x, e.y + 0.8, 16, { color: 0xffb060, power: 1.3 }); cam.shake = Math.max(cam.shake, 0.2); break;
      case 'feather': burst('magic', e.x, e.y + 0.8, 22, { color: 0xdff6ff, power: 1.3 }); impact(e.x, e.y + 0.8, 0xdff6ff, 3.4); break;
      case 'whistle': burst('magic', e.x, e.y + 1, 18, { color: 0xffe2a0 }); break;
      case 'mount': burst('dust', e.x, e.y + 0.1, 8, { up: true, spread: 1 }); burst('spark', e.x, e.y + 1.2, 10, { color: 0xffd98a }); cam.ky = -0.16; heroes[s.lead].cheer = 0.5; break;
      case 'mountLost': impact(e.x, e.y + 1, 0xff9a6a, 3); burst('dust', e.x, e.y + 0.2, 10, { up: true }); cam.shake = Math.max(cam.shake, 0.3); break;
      case 'cannonIn': if (dyn.cannons[e.id]) dyn.cannons[e.id].kick = 0.6; burst('magic', e.x, e.y + 0.75, 12, { color: 0xbfa8ff, spread: 1.2 }); impact(e.x, e.y + 0.75, 0xbfa8ff, 2.6); break;
      case 'cannonFire': if (dyn.cannons[e.id]) dyn.cannons[e.id].kick = 1; burst('magic', e.x + Math.cos(e.ang) * 1.2, e.y + 0.75 + Math.sin(e.ang) * 1.2, 18, { color: 0xbfa8ff, power: 1.6 }); impact(e.x, e.y + 0.75, 0xe0d0ff, 3.4);
        cam.kx = Math.cos(e.ang) * 0.3; cam.ky = Math.sin(e.ang) * 0.22; break;
      case 'splash': if (e.out) { burst('drop', e.x, e.y + 0.1, 14, { up: true, spread: 0.8 }); impact(e.x, e.y + 0.1, 0xbfe8e0, 2.2); } break;
      case 'stroke': burst('bubble', e.x, e.y, 6, { up: true, spread: 0.7 }); break;
      case 'crumbStart': burst('dust', e.x, e.y, 4, { spread: 1.5 }); break;
      case 'crumble': burst('bone', e.x, e.y - 0.2, 12, { color: 0x6b4a2b, spread: 2 }); burst('dust', e.x, e.y, 6, { spread: 2 }); break;
      case 'hop': case 'lunge': burst('dust', e.x, e.y + 0.1, 5, { up: true }); break;
      case 'summon': burst('magic', e.x, e.y + 0.6, 16, { color: 0xc98aff }); burst('dust', e.x, e.y + 0.1, 6, { up: true }); if (dyn.enemies[e.id]) dyn.enemies[e.id].hop = 1; break;
      case 'block': burst('spark', e.x, e.y, 10, { color: 0xdfe8f2 }); impact(e.x, e.y, 0xdfe8f2, 2.2); break;
      case 'alert': if (dyn.enemies[e.id]) dyn.enemies[e.id].hop = 1; break;
      case 'brambleBreak': if (e.tough) { burst('bone', e.x, e.y, 30, { spread: 2.4, color: 0x7d8479, power: 1.6 }); burst('dust', e.x, e.y, 16, { spread: 2, power: 1.8 }); cam.shake = 0.4; break; }
        burst('bone', e.x, e.y, 22, { spread: 2, color: 0x7a3a48 }); burst('leaf', e.x, e.y, 10, { spread: 2 }); cam.shake = 0.2; break;
      case 'cast': burst('magic', e.x + s.p.face * 0.8, e.y + 1, 6, { vx: s.p.face * 4 }); break;
      case 'shotHit': burst(e.friendly ? 'magic' : 'bone', e.x, e.y, e.friendly ? 8 : 4); break;
      case 'deflect': burst('spark', e.x, e.y, 8); break;
      case 'spit': burst('dust', e.x + (s.p.x < e.x ? -0.8 : 0.8), e.y + 0.8, 3); break;
      case 'shieldHit': case 'shieldBreak': impact(e.x, e.y + 0.8, 0x9fe8ff, 3); burst(e.who === 'mage' ? 'magic' : 'shard', e.x, e.y + 0.8, e.type === 'shieldBreak' ? 22 : 10, { power: 1.2 }); cam.shake = 0.28; break;
      case 'weaponBreak': burst(e.who === 'mage' ? 'magic' : 'bone', e.x + s.p.face * 0.6, e.y + 1.1, 16, { color: e.who === 'mage' ? undefined : 0xdfe8f2 }); break;
      case 'heroLost': s.enemies.forEach((q, i) => { if (q.alive && Math.abs(q.x - e.x) < 9) dyn.enemies[i].laugh = 1.8; });      // the goblins think it is hilarious
        impact(e.x, e.y + 0.8, 0xff7a6a, 3.4); spirit = { who: e.who, x: e.x, y: e.y, t: 0 }; burst('soul', e.x, e.y + 0.8, 18); cam.shake = 0.4; break;
      case 'rescue': cam.snap = true; break;
      case 'death': burst('soul', e.x, e.y + 0.8, 24); cam.shake = 0.5; break;
      case 'checkpoint': burst('spark', e.x + 0.6, e.y + 1.9, 24, { color: 0xffc46a }); break;
      case 'freed': burst('soul', e.x, e.y + 1.4, 30, { power: 1.4 }); break;
      case 'vineGrab': burst('leaf', e.x, e.y, 5); break;
      case 'vineSnap': burst('leaf', e.x, e.y + 1.5, 14, { color: 0x9a7a3a }); break;
      case 'swap': burst('magic', e.x, e.y + 0.8, 10, { color: e.who === 'mage' ? 0x9aa0ff : 0xbfe0c0 }); heroes[e.who].pop = 1;
        for (const k in heroes) { const m = heroes[k]; if (m.lastX !== undefined) { m.fromX = m.lastX; m.fromY = m.lastY; m.swapT = 1; m.swapUp = k === e.who; } } break;
      case 'bonusClear': burst('spark', s.p.x, s.p.y + 1, 30, { power: 1.5 }); break;
      case 'enterBonus': case 'exitBonus': case 'respawn': cam.snap = true; spirit = null; dyn.dying = {}; break;
      case 'complete': burst('spark', level.goal.x, level.goal.y + 3.1, 50, { power: 1.8, color: 0xffc46a }); heroes.knight.danceY = heroes.mage.danceY = undefined; heroes.knight.fx = heroes.mage.fx = undefined; heroes.knight.fy = heroes.mage.fy = undefined; break;
      case 'partnerFly': burst('magic', e.x, e.y + 0.8, 8, { color: 0xcbb8ff }); break;
    }
  }

  // ----------------------------------------------------------------- draw
  const lerp = (a, b, t) => a + (b - a) * t;
  function whiten(body, on) {
    if (!!body.userData.white === on) return;
    body.userData.white = on;
    body.traverse((o) => {
      const mt = o.material; if (!mt || !mt.emissive) return;
      if (on) { if (!mt.userData.keep) mt.userData.keep = [mt.emissive.getHex(), mt.emissiveIntensity]; mt.emissive.setHex(0xffffff); mt.emissiveIntensity = 1.6; }
      else if (mt.userData.keep) { mt.emissive.setHex(mt.userData.keep[0]); mt.emissiveIntensity = mt.userData.keep[1]; }
    });
  }
  function drawHero(m, x, y, z, face, st, dt, turn = null, extra = 0) {
    m.lastX = x; m.lastY = y;
    if (m.swapT > 0) {      // mid-swap: travel from where this hero stood, the one coming forward over the top
      m.swapT = Math.max(0, m.swapT - dt * 5.5); const k = m.swapT * m.swapT * (3 - 2 * m.swapT);
      x += (m.fromX - x) * k; y += (m.fromY - y) * k + Math.sin(Math.PI * m.swapT) * (m.swapUp ? 0.9 : 0.25);
    }
    const target = turn ?? (face > 0 ? 0 : Math.PI);
    m.rotY += (target - m.rotY) * Math.min(1, dt * (turn === null ? 11 : 7));
    m.facing = face >= 0 ? 1 : -1;
    m.root.position.set(x, y, z); m.root.rotation.y = m.rotY + extra;
    M.poseHero(m, st);
    // An authored rig, when there is one, replaces the built body; the slash arc and ward stay.
    const useRig = options.rigs && hasRig(m.kind);
    if (useRig && !m.authored) { const sk = options.skins[m.kind]; m.authored = spawnRig(m.kind, sk ? { mul: sk.mul } : {}); dressHero(m); m.root.add(m.authored.root); }      // (m.rig is already the built model's own inner group)
    m.spin.visible = !useRig; if (m.authored) m.authored.root.visible = useRig;
    if (useRig) rigHero(m, st, dt);
  }
  // ------------------------------------------------ our own touches on the rigs
  // Every goblin wears the gang's red mask; every lantern-lighter carries a little lantern.
  const bit = (geo, material, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, material); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); return m; };      // too small to be worth a place in the shadow pass
  const RED = M.material(0xb8281e, { roughness: 0.9 }), IRON = M.material(0x8a929c, { metalness: 0.6, roughness: 0.4 }), BONE = M.material(0xe9dfc0, { roughness: 0.6 });
  function dressGoblin(rig, type, built, H) {
    if (type === 'frog') return;
    if (type === 'spider') { const th = bit(M.geo.cyl, new THREE.MeshBasicMaterial({ color: 0xe8e8f0, transparent: true, opacity: 0.5 }), 0.012, 13.6, 0.012); th.castShadow = false; th.position.y = 7.2; rig.root.add(th); return; }
    const band = new THREE.Group();
    band.add(bit(M.geo.cyl, RED, 0.2 * H, 0.075 * H, 0.2 * H));
    const knot = bit(M.geo.cone, RED, 0.05 * H, 0.2 * H, 0.03 * H, 0, 0, 1.9); knot.position.set(-0.24 * H, -0.02 * H, 0.04 * H); band.add(knot);
    const knot2 = bit(M.geo.cone, RED, 0.04 * H, 0.16 * H, 0.03 * H, 0, 0, 2.4); knot2.position.set(-0.22 * H, -0.06 * H, -0.03 * H); band.add(knot2);
    for (const z of [0.07, -0.07]) { const eye = bit(M.geo.sphere, M.glowing(0xffe36a, 2.4), 0.03 * H, 0.03 * H, 0.03 * H); eye.position.set(0.19 * H, 0.005 * H, z * H); band.add(eye); }
    rig.attach('Head', band, [0.01 * H, 0.77 * H, 0]);
    const hood = (hex) => rig.attach('Head', bit(M.geo.cone, M.material(hex, { roughness: 1 }), 0.19 * H, 0.34 * H, 0.19 * H, 0, 0, 0.35), [-0.05 * H, 1.02 * H, 0]);
    if (type === 'glider') { if (built.canopy) { const c = built.canopy.clone(); rig.root.add(c); c.position.set(0, 0.74, 0); } }
    else if (type === 'rogue') { hood(0x3a2a4a); for (const z of [0.3, -0.3]) rig.attach(z > 0 ? 'ArmL' : 'ArmR', bit(M.geo.cone, IRON, 0.03 * H, 0.3 * H, 0.012 * H, 0, 0, -1.4), [0.3 * H, 0.42 * H, z * H]); }
    else if (type === 'archer') { hood(0x33452a); if (built.bow) { const bow = built.bow.clone(); bow.scale.setScalar(1.05); rig.root.add(bow); bow.position.set(0.34, 0.66, 0.06); } }
    else if (type === 'bruiser' || type === 'gknight') {
      if (type === 'gknight') rig.attach('Head', bit(M.geo.dome, IRON, 0.215 * H, 0.2 * H, 0.215 * H), [0, 0.84 * H, 0]);
      for (const x of type === 'gknight' ? [0] : [-0.1, 0.02, 0.14]) rig.attach('Head', bit(M.geo.cone, type === 'gknight' ? RED : BONE, 0.035 * H, (type === 'gknight' ? 0.3 : 0.2) * H, 0.035 * H), [x * H, (type === 'gknight' ? 1.12 : 1.0) * H, 0]);
      if (built.shield) { const sh = built.shield.clone(); sh.scale.setScalar(type === 'gknight' ? 1.25 : 1.1); rig.root.add(sh); sh.position.set(0.5, 0.42 * H, 0.14); }
    } else if (type === 'footpad') rig.attach('ArmR', bit(M.geo.cyl, M.material(0x7a5a36), 0.035 * H, 0.34 * H, 0.035 * H, 0, 0, -0.5), [0.2 * H, 0.42 * H, -0.36 * H]);
  }
  // The five chiefs: the same goblin grown large, each with his own colour, headgear and weapon.
  const CHIEFS = {
    // On the orc each chief has his own hide, cloth and hair, his own build (bones resized), and his own weapon in hand.
    toll: { H: 2.45, wide: 1.05, tint: [0.78, 1.15, 0.74], glow: 0x1c4212, skin: 0x6f8a34, cloth: 0x5a3d26, hair: 0x2a2620, shape: {} },                                                             // the plain mossy brute
    skrag: { H: 2.15, wide: 1.5, tint: [1.05, 1.0, 0.5], glow: 0x33300c, skin: 0xd08a34, cloth: 0xe6dcc0, hair: 0x7a2a1a, shape: { Abdomen: [1.35, 1, 1.4], Head: [0.9] } },                           // squat, fat and ochre
    grub: { H: 3.1, wide: 0.74, tint: [0.45, 0.85, 0.5], glow: 0x0c2a14, skin: 0x3f6f62, cloth: 0x2f5a2a, hair: 0x9ad06a, shape: { UpperArmL: [1, 1.3, 1], UpperArmR: [1, 1.3, 1], Head: [0.86] } },    // tall, thin, long in the arm, bark-teal
    mire: { H: 2.3, wide: 0.92, tint: [0.72, 0.7, 1.15], glow: 0x1a1640, skin: 0x8f86c8, cloth: 0x3a2a5a, hair: 0xe9dfc0, shape: { Head: [1.18], Abdomen: [0.9, 1, 0.9] } },                         // small, big-headed, the colour of marsh light
    king: { H: 3.35, wide: 1.2, tint: [1.15, 0.78, 0.55], glow: 0x3a1608, skin: 0xa8402c, cloth: 0x6a1420, hair: 0xe3bb4e, shape: { Torso: [1.15, 1.08, 1.15], Head: [1.08] } },                       // the biggest, blood-red and gilded
  };
  function makeBossRig(look) {
    const c = CHIEFS[look] || CHIEFS.toll, orc = hasRig('chief'), H = orc ? c.H * 1.08 : c.H;
    const rig = orc ? spawnRig('chief', { height: H }) : spawnRig('goblin', { height: H, tint: c.tint, glow: c.glow });
    if (orc) {
      rig.tintPart(/^Orc_1$/, c.skin); rig.tintPart(/^Orc_3$/, c.cloth); rig.tintPart(/^Orc_8$/, c.hair);
      rig.inner.traverse((o) => { if (/Weapon/.test(o.name)) o.visible = false; });      // every chief carries his own weapon instead of the one spiked club
    }
    const gold = M.material(0xe3bb4e, { metalness: 0.8, roughness: 0.3 }), wood = M.material(0x5a3b22, { roughness: 1 });
    // Headgear was sized for the goblin's head; on the orc it is fitted to where his head bone is.
    const hp = orc ? rig.bonePos('Head') : null, lift = hp ? hp.y / H + 0.1 - 0.77 : 0, big = orc ? 1.25 : 1;
    const on = (bone, mesh, x, y, z) => { if (bone === 'Head') mesh.scale.multiplyScalar(big); return rig.attach(orc && bone === 'Body' ? 'Torso' : bone, mesh, [x * H * (bone === 'Head' ? big : 1), (y + (bone === 'Head' ? lift + (y - 0.77) * (big - 1) : 0)) * H, z * H * (bone === 'Head' ? big : 1)]); };
    if (!orc) dressGoblin(rig, 'chief', {}, H);
    const weapon = new THREE.Group(), w = (mesh, x, y, z) => { mesh.position.set(x * H, y * H, z * H); weapon.add(mesh); return mesh; };
    w(bit(M.geo.cyl, wood, 0.022 * H, (look === 'mire' ? 0.82 : 0.62) * H, 0.022 * H), 0, look === 'mire' ? 0.36 : 0.28, 0);
    if (look === 'skrag') {                 // a cooking pot for a helm, an apron, a cleaver
      on('Head', bit(M.geo.dome, IRON, 0.22 * H, 0.19 * H, 0.22 * H), 0, 0.85, 0); on('Head', bit(M.geo.cyl, IRON, 0.265 * H, 0.018 * H, 0.265 * H), 0, 0.855, 0); on('Head', bit(M.geo.cyl, IRON, 0.03 * H, 0.06 * H, 0.03 * H), 0, 1.06, 0);
      on('Body', bit(M.geo.box, M.material(0xe6dcc0, { roughness: 1 }), 0.02 * H, 0.3 * H, 0.3 * H), 0.19, 0.36, 0);
      w(bit(M.geo.box, M.material(0xd8dde4, { metalness: 0.9, roughness: 0.2 }), 0.02 * H, 0.3 * H, 0.2 * H), 0, 0.5, 0.09);
    } else if (look === 'grub') {           // a leaf hood, a thorned club
      on('Head', bit(M.geo.cone, M.material(0x3f7a33, { roughness: 1 }), 0.21 * H, 0.4 * H, 0.21 * H, 0, 0, 0.35), -0.04, 1.02, 0);
      for (const z of [0.15, -0.15]) on('Head', bit(M.geo.cone, M.material(0x6fae4f), 0.06 * H, 0.26 * H, 0.02 * H, z * 5, 0, 1.2), -0.16, 0.95, z);
      w(bit(M.geo.ico, wood, 0.1 * H, 0.2 * H, 0.1 * H), 0, 0.62, 0);
      for (let i = 0; i < 7; i++) { const a = i * 0.9, th = bit(M.geo.cone, BONE, 0.02 * H, 0.09 * H, 0.02 * H, Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4); w(th, Math.cos(a) * 0.1, 0.56 + (i % 3) * 0.06, Math.sin(a) * 0.1); }
    } else if (look === 'mire') {           // a tall hood, bone charms, a witch-light on a staff
      on('Head', bit(M.geo.cone, M.material(0x4a3a7a, { roughness: 1 }), 0.21 * H, 0.62 * H, 0.21 * H, 0, 0, 0.28), -0.07, 1.13, 0);
      for (let i = 0; i < 5; i++) on('Body', bit(M.geo.sphere, BONE, 0.028 * H, 0.028 * H, 0.028 * H), 0.2, 0.55 - Math.abs(i - 2) * 0.02, (i - 2) * 0.07);
      const orb = w(bit(M.geo.sphere, M.glowing(0xb07aff, 3), 0.07 * H, 0.07 * H, 0.07 * H), 0, 0.84, 0); orb.castShadow = false; M.halo(weapon, 0xb07aff, H, 0.6, [0, 0.84 * H, 0]);
    } else {                                // toll and king: crown and hammer; the king's are bigger and gilded
      const king = look === 'king', metal = king ? gold : IRON;
      on('Head', bit(M.geo.cyl, gold, 0.2 * H, (king ? 0.08 : 0.045) * H, 0.2 * H), 0, king ? 0.96 : 0.94, 0);
      if (king) { for (let i = 0; i < 6; i++) { const a = i * 1.047; on('Head', bit(M.geo.cone, gold, 0.03 * H, 0.12 * H, 0.03 * H), Math.cos(a) * 0.18, 1.05, Math.sin(a) * 0.18); on('Head', bit(M.geo.sphere, M.glowing(0xff3a3a, 2.4), 0.02 * H, 0.02 * H, 0.02 * H), Math.cos(a) * 0.2, 0.96, Math.sin(a) * 0.2); }
        on('Body', bit(M.geo.sphere, M.material(0xb8b0a0, { roughness: 1 }), 0.2 * H, 0.05 * H, 0.24 * H), 0, 0.6, 0); on('Body', bit(M.geo.box, M.material(0xa01a1a, { side: THREE.DoubleSide }), 0.02 * H, 0.46 * H, 0.42 * H), -0.2, 0.36, 0);
      } else for (const z of [0.15, -0.15]) { on('Head', bit(M.geo.cone, BONE, 0.028 * H, 0.34 * H, 0.028 * H, z * 4.5, 0, 0), 0, 1.1, z); on('Head', bit(M.geo.cone, BONE, 0.02 * H, 0.16 * H, 0.02 * H, z * 4.5, 0, -0.9), 0.06, 1.12, z * 1.25); }
      w(bit(M.geo.box, metal, (king ? 0.3 : 0.26) * H, (king ? 0.2 : 0.17) * H, (king ? 0.2 : 0.17) * H), 0, 0.6, 0);
      for (const z of [0.09, -0.09]) w(bit(M.geo.box, M.glowing(king ? 0xff3a3a : 0xff8a3a, 2.2), 0.11 * H, 0.04 * H, 0.008 * H), 0, 0.6, king ? z * 1.15 : z);
    }
    weapon.position.set(0.12 * H, 0.5 * H, 0.2 * H);
    if (!orc) rig.root.add(weapon);
    else {      // set in the right fist, lying along the forearm, before anything is reshaped
      const hand = rig.bonePos('Middle1R') || rig.bonePos('LowerArmR'), elbow = rig.bonePos('LowerArmR');
      if (hand && elbow) {
        weapon.scale.setScalar(1.45); weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.42, 0.9, 0).normalize());      // held upright and a little forward; it then swings with the arm
        const grip = new THREE.Vector3(0, 0.12 * H * 1.45, 0).applyQuaternion(weapon.quaternion);
        rig.attach('LowerArmR', weapon, [hand.x - grip.x, hand.y - grip.y, hand.z - grip.z]);
      }
      for (const b in c.shape) rig.scaleBone(b, ...c.shape[b]);
    }
    rig.root.scale.set(c.wide, 1, c.wide);
    return { rig, weapon, orc, ang: 0.5, lean: 0, last: '' };
  }
  const CHIEF_CLIP = { volleyUp: 'idle', volley: 'attack', rainUp: 'attack', rain: 'idle', hexUp: 'idle', hex: 'attack', quakeUp: 'idle', quake: 'attack', wait: 'idle', roar: 'attack', stalk: 'walk', windup: 'idle', slam: 'attack', lobUp: 'idle', lob: 'attack', chargeUp: 'idle', charge: 'run', leapUp: 'idle', leap: 'jump', summon: 'attack', dazed: 'dizzy', reel: 'hit', dying: 'death' };
  const CHIEF_ARM = { wait: 0.5, stalk: 0.5, roar: 0.1, summon: 0.1, windup: 1.15, slam: -1.75, lobUp: 0.7, lob: 0.5, chargeUp: -0.9, charge: -1.2, leapUp: 0.9, leap: 1.0, dazed: -2.3, reel: 0.9, dying: -2.4 };
  const CHIEF_LEAN = { windup: 0.22, slam: -0.28, chargeUp: -0.18, charge: -0.32, leapUp: -0.15, reel: 0.3, roar: 0.15 };
  function poseBossRig(q, b, time, dt) {
    const k = Math.min(1, dt * (b.state === 'slam' ? 26 : 10)), fresh = q.last !== b.state;
    const ORC = { volleyUp: 'wave', volley: 'punch', rainUp: 'roar', rain: 'wave', hexUp: 'wave', hex: 'punch', quakeUp: 'duck', quake: 'attack', roar: 'roar', windup: 'duck', lobUp: 'wave', lob: 'punch', chargeUp: 'duck', leapUp: 'duck', summon: 'wave' };
    q.rig.play((q.orc && ORC[b.state]) || CHIEF_CLIP[b.state] || 'idle', { speed: b.state === 'charge' ? 1.7 : b.state === 'stalk' ? 1.3 : b.state === 'leap' ? 0.4 : 1, restart: fresh });
    q.last = b.state; q.rig.update(dt);
    if (q.orc) { q.lean += (((b.state === 'charge' ? -0.2 : 0)) - q.lean) * k; q.rig.root.rotation.z = q.lean; return; }
    q.ang += ((CHIEF_ARM[b.state] ?? 0.5) - q.ang) * k; q.weapon.rotation.z = q.ang + (b.state === 'stalk' ? Math.sin(time * 6.5) * 0.08 : 0);
    q.lean += (((CHIEF_LEAN[b.state] || 0) + (b.state === 'dazed' ? Math.sin(time * 5) * 0.16 : 0)) - q.lean) * k; q.rig.root.rotation.z = q.lean;
    const crouch = b.state === 'chargeUp' || b.state === 'leapUp' || b.state === 'windup' ? 0.88 : 1;
    q.rig.root.scale.y += (crouch - q.rig.root.scale.y) * k;
  }

  function dressHero(m) {
    const rig = m.authored, lamp = new THREE.Group();
    lamp.add(bit(M.geo.sphere, M.glowing(0xffc46a, 2.8), 0.055, 0.065, 0.055));
    const cap = bit(M.geo.cone, M.material(0x2a2d33, { metalness: 0.6 }), 0.07, 0.06, 0.07); cap.position.y = 0.09; lamp.add(cap);
    const foot = bit(M.geo.cyl, M.material(0x2a2d33, { metalness: 0.6 }), 0.06, 0.02, 0.06); foot.position.y = -0.07; lamp.add(foot);
    M.halo(lamp, 0xffc46a, 0.9, 0.55);
    rig.attach('hips', lamp, [0.1, 0.56, 0.24]);
    const sk = options.skins[m.kind];      // a bought set of colours: the cloak's own, and a cast over the rest
    if (m.kind === 'knight') {
      rig.tintPart(/Cape/, sk ? sk.cape : 0xd0402c);
      rig.attach('head', bit(M.geo.cone, M.material(sk ? sk.cape : 0xd0402c), 0.07, 0.42, 0.05, 0, 0, 0.9), [-0.2, 1.7, 0]);
      rig.attach('chest', bit(M.geo.octa, M.material(0xe3bb4e, { metalness: 0.6, roughness: 0.35 }), 0.02, 0.09, 0.09), [0.27, 0.98, 0]);      // a gold lantern badge
    } else {
      rig.tintPart(/Cape/, sk ? sk.cape : 0x2aa198);
      m.spark = new THREE.Group(); m.spark.add(bit(M.geo.sphere, M.glowing(0x9fefff, 3), 0.045, 0.045, 0.045)); M.halo(m.spark, 0x7fe9ff, 0.8, 0.6); rig.root.add(m.spark);   // her familiar spark
    }
  }

  const vineAim = new THREE.Vector3();
  // Pick the clip for what the hero is doing and show only what they hold.
  function rigHero(m, st, dt) {
    const g = m.authored, sp = Math.abs(st.vx || 0) / (st.run || 7), a = st.anim;
    g.hold('weapon', st.weapon > 0); g.hold('shield', st.shield > 0);
    // On a vine the body hangs from the hands: swing it about the grip, not the feet.
    const vine = a === 'vine', th = st.theta || 0, grip = HEROES[m.kind].h * 0.9, side = Math.cos(m.root.rotation.y) >= 0 ? 1 : -1;
    // The body trails the rope rather than swinging as a rigid plank with it: it hangs nearer plumb and lags the turn.
    m.hangA = vine ? (m.hangA ?? th * 0.7) + (th * 0.7 - (st.omega || 0) * 0.1 - (m.hangA ?? th * 0.7)) * Math.min(1, dt * 9) : undefined;
    const ha = vine ? m.hangA : 0;
    g.root.rotation.z = vine ? ha * side : 0;
    const hang = 1.8;      // how far below the grip the feet hang: arms at full stretch above the head
    g.root.position.x = vine ? hang * Math.sin(ha) * side : 0;
    g.root.position.y = vine ? grip - hang * Math.cos(ha) : (a === 'duck' || a === 'slide') && !g.has('duck') ? -0.45 : 0;
    // One-shot moves (a swing, a throw, a take-off, a landing) start past the clip's wind-up, timed so the
    // clip's own strike falls inside the moment the rules count it, and are left to follow through.
    const once = (clip, at, speed, hold, fade = 0.05) => { g.play(clip, { speed, restart: true, fade, at }); m.busy = hold; m.busyClip = clip; };
    m.busy = Math.max(0, (m.busy || 0) - dt);
    const air = a === 'jump' || a === 'fall' || a === 'swim';
    if (st.attack > 0 && !m.swinging) {
      m.swinging = true; m.swingN = (m.swingN || 0) + 1;
      if (m.kind === 'knight') { if (m.swingN % 2 && g.has('attack2')) once('attack2', 0.15, 1.4, 0.42, 0.04); else once('attack', 0.24, 1.4, 0.42, 0.04); }
      else once('attack', 0.14, 1.6, 0.36, 0.04);
    } else if (st.attack <= 0) m.swinging = false;
    if (st.threw && m.threwAt !== st.threw) { m.threwAt = st.threw; once('throw', 0.44, 1.35, 0.4); }
    if (st.carry && !m.carrying) once('pickup', 0.3, 2.2, 0.2);
    m.carrying = !!st.carry;
    if (a === 'jump' && m.lastAnim !== 'jump' && m.lastAnim !== 'fall' && m.busy <= 0 && !st.carry) once('jumpStart', 0.5, 1.25, 0.2);
    if (st.land > 0.9 && !air && sp < 0.35 && m.busy <= 0 && !st.carry) once('land', 0.3, 1.5, 0.26, 0.06);
    // Anything that takes the body over cuts a one-shot short.
    if (a === 'roll' || a === 'hurt' || vine || (air && m.busyClip === 'land') || (!air && m.busyClip === 'jumpStart') || (sp > 0.5 && m.busyClip === 'land')) m.busy = 0;
    if (m.busy <= 0) {
      if (st.cheer > 0 || a === 'dance') g.play('cheer');
      else if (a === 'run' || (a === 'attack' && sp > 0.15 && !air)) g.play(st.carry ? 'walk' : 'run', { speed: Math.max(0.6, Math.min(2, sp * (st.carry ? 1.7 : 1.2))), fade: 0.14 });
      else if (a === 'roll') { if (m.lastAnim !== 'roll') g.play('dash', { restart: true, fade: 0.05 }); }
      else if (vine) g.play('idle', { speed: 0.3, fade: 0.1 });
      else if (air || (a === 'attack' && air)) g.play('air', { fade: 0.16 });
      else if (a === 'hurt') g.play('death');
      else if (a === 'duck' || a === 'slide') g.play('duck', { fade: 0.1 });
      else if (a === 'skid') g.play('run', { speed: 0.45 });
      else g.play(st.carry ? 'carry' : 'idle', { fade: 0.16 });
    }
    m.lastAnim = a === 'attack' ? m.lastAnim : a;
    g.update(dt);
    if (a === 'slide') g.root.rotation.z = side * 0.3;      // sat back on the heels
    if (a === 'skid') g.root.rotation.z = side * 0.26;      // heels dug in against the old direction
    m.swimK = Math.max(0, Math.min(1, (m.swimK || 0) + (a === 'swim' ? dt * 5 : -dt * 7)));
    if (m.swimK > 0 && !vine) {
      // Swimming: laid out along the way you are going when you move, upright and treading when you hang still,
      // angled up or down with a climb or a dive. Arms pull in a breaststroke, legs kick like a frog's.
      const going = Math.min(1, Math.abs(st.vx || 0) / 3), climb = Math.max(-1, Math.min(1, (st.vy || 0) / 5));
      const lie = (0.3 + going * 0.95) * (1 - Math.abs(climb) * 0.5) - (climb < 0 ? climb * 0.5 : 0);
      m.lie = (m.lie ?? lie) + (lie - (m.lie ?? lie)) * Math.min(1, dt * 6);
      g.root.rotation.z = -side * m.lie * m.swimK; g.root.position.y = 0.5 * m.swimK * Math.min(1, m.lie); g.root.position.x = -side * 0.3 * m.swimK * Math.min(1, m.lie);
      m.strokeP = (m.strokeP || 0) + dt * (2.2 + going * 5 + (st.stroke > 0 ? 9 : 0));
      const ph = m.strokeP, pull = 0.5 - 0.5 * Math.cos(ph);      // 0 = arms out ahead, 1 = swept back to the hips
      const ca = Math.cos(g.root.rotation.z), sa = Math.sin(g.root.rotation.z), bx = m.root.position.x + g.root.position.x, by = m.root.position.y + g.root.position.y;
      for (const [sd, z] of [['l', 1], ['r', -1]]) {
        const up = 1.55 - pull * 1.0, out = 0.25 + Math.sin(pull * Math.PI) * 0.75;      // along the body, and out to the side at mid-pull
        g.reach(['upperarm' + sd, 'lowerarm' + sd, 'wrist' + sd], vineAim.set(bx - sa * up, by + ca * up, m.root.position.z + z * out * side), m.swimK);
      }
      const kick = Math.sin(ph + 1.2) * 0.5 * m.swimK;
      g.turn('upperlegl', kick * 0.6 + 0.15); g.turn('upperlegr', -kick * 0.6 - 0.15); g.turn('lowerlegl', -side * Math.max(0, kick) * 0.9); g.turn('lowerlegr', -side * Math.max(0, -kick) * 0.9);
      g.turn('head', side * Math.min(0.75, m.lie * 0.6) * m.swimK);      // chin up, eyes ahead
    }
    // Squash on landing, stretch on the way up: the rig has none of its own.
    { const want = st.land > 0 ? 1 - 0.17 * st.land : a === 'jump' ? 1 + Math.min(0.09, Math.max(0, st.vy) * 0.007) : a === 'fall' ? 1.04 : 1;
      m.sq = (m.sq ?? 1) + (want - (m.sq ?? 1)) * Math.min(1, dt * 22); const wide = 1 / Math.sqrt(m.sq); g.root.scale.set(wide, m.sq, wide); }
    // Carrying: both arms straight up under the load, eased in as it comes off the ground.
    m.carryK = Math.max(0, Math.min(1, (m.carryK || 0) + (st.carry ? dt * 7 : -dt * 9)));
    if (m.carryK > 0 && !vine) {
      const top = m.root.position.y + HEROES[m.kind].h + 0.1 + (m.j.bob || 0), fx = Math.cos(m.root.rotation.y) * 0.1;
      for (const [sd, z] of [['l', 0.3], ['r', -0.3]]) g.reach(['upperarm' + sd, 'lowerarm' + sd, 'wrist' + sd], vineAim.set(m.root.position.x + fx, top, m.root.position.z + z * Math.cos(m.root.rotation.y) ), m.carryK);
    }
    if (m.spark) m.spark.position.set(Math.cos(st.time * 2.3) * 0.55, 1.15 + Math.sin(st.time * 3.1) * 0.3, Math.sin(st.time * 2.3) * 0.55);
    if (vine) {      // both hands up on the rope, one above the other
      const at = (up) => vineAim.set(m.root.position.x - Math.sin(th) * up, m.root.position.y + grip + Math.cos(th) * up, m.root.position.z);
      g.reach(['upperarml', 'lowerarml', 'wristl'], at(0.16)); g.reach(['upperarmr', 'lowerarmr', 'wristr'], at(0));
      // The legs are not along for the ride: they trail the swing and tuck at the top of each arc.
      m.legLag = (m.legLag || 0) + (Math.max(-0.34, Math.min(0.34, -(st.omega || 0) * 0.22)) - (m.legLag || 0)) * Math.min(1, dt * 7);
      const tuck = 0.1 + Math.abs(th) * 0.22;
      g.turn('upperlegl', m.legLag + side * tuck * 0.5); g.turn('lowerlegl', -side * tuck);
      g.turn('upperlegr', m.legLag * 0.75 - side * 0.12); g.turn('lowerlegr', -side * tuck * 0.6);
      g.turn('head', -m.legLag * 0.35);
    }
  }
  // Victory: turn to the audience. The knight rocks side to side; the mage throws in a twirl.
  const danceTurn = (m, time) => (m.kind === 'knight' ? [-Math.PI / 2 + Math.sin(time * 3.6) * 0.55, 0] : [-Math.PI / 2, time % 3.4 < 0.8 ? ((time % 3.4) / 0.8) * Math.PI * 2 : 0]);

  function draw(s, alpha, dt, time, opts = {}) {
    if (!dyn) return;
    const p = s.p, L = level, lead = heroes[s.lead], follow = heroes[s.lead === 'knight' ? 'mage' : 'knight'];
    const px = lerp(p.px, p.x, alpha), py = lerp(p.py, p.y, alpha);

    // Heroes. When the lantern is lit they stop where they are and dance.
    const done = s.mode === 'complete', otherKind = s.lead === 'knight' ? 'mage' : 'knight';
    const attackLen = s.lead === 'knight' ? 0.3 : 0.26;
    lead.pop = Math.max(0, (lead.pop || 0) - dt * 5); lead.cheer = Math.max(0, (lead.cheer || 0) - dt);
    if (done) lead.danceY = lerp(lead.danceY ?? py, L.goal.y, Math.min(1, dt * 7));
    const lt = done ? danceTurn(lead, time) : [null, 0];
    drawHero(lead, px, (done ? lead.danceY : py) + (s.riding && !done ? 0.92 : 0), 0, p.face, {
      anim: done ? 'dance' : s.mode === 'dead' ? 'hurt' : s.riding && p.anim !== 'attack' ? 'duck' : p.anim, phase: p.runPhase, time, dt, vx: done ? 0 : p.vx, vy: done ? 0 : p.vy, run: HEROES[s.lead].run,
      attack: p.attackT > 0 && !done ? 1 - p.attackT / attackLen : 0, theta: p.vine >= 0 ? s.vines[p.vine].theta : 0, omega: p.vine >= 0 ? s.vines[p.vine].omega : 0,
      weapon: s.held >= 0 ? 0 : s.weapon, shield: s.shield, land: done ? 0 : p.landT / 0.14, threw: lead.threw || 0, stroke: p.strokeT || 0, pop: lead.pop, carry: s.held >= 0 && !done, sprint: p.sprint, look: done ? 0 : p.look, cheer: done ? 0 : lead.cheer,
    }, dt, lt[0], lt[1]);
    lead.root.visible = !(p.invuln > 0 && s.mode === 'play' && Math.floor(time * 22) % 2 === 0);
    // In a portal, and carried between portals, there is no body to see: only a light with a tail.
    const carried = s.mode === 'play' && (p.cannon >= 0 || (p.shot > 0 && !p.ground));
    if (carried) lead.root.visible = false;
    dyn.wisp.visible = carried && p.cannon < 0;
    if (dyn.wisp.visible) {
      const hue = s.lead === 'mage' ? 0x8fd0ff : 0xffd98a;
      dyn.wisp.position.set(px, py + 0.8, 0.2); dyn.wisp.scale.setScalar(1 + Math.sin(time * 30) * 0.12); dyn.wispGlow.material.color.setHex(hue);
      if (dt > 0) { burst('magic', px, py + 0.8, 2, { color: hue, power: 0.25, spread: 0.3 }); burst('spark', px, py + 0.8, 1, { color: 0xbfa8ff, power: 0.2 }); }
    }
    for (const q of dyn.cannons || []) {
      q.kick += (0 - q.kick) * Math.min(1, dt * 7);
      const here = s.mode === 'play' && p.cannon >= 0 && Math.abs(q.x - p.x) < 0.1 && Math.abs(q.y - 0.75 - p.y) < 0.1;
      q.whirl.rotation.z = -time * (here ? 9 : 1.6); q.whirl.scale.setScalar(1 + q.kick * 0.5 + (here ? Math.sin(time * 24) * 0.06 : 0)); q.whirl.material.opacity = 0.75 + q.kick * 0.25;
      q.ring.rotation.z = Math.sin(time * 0.7 + q.x) * 0.08; q.g.position.y = q.y + Math.sin(time * 1.3 + q.x) * 0.12; q.g.scale.setScalar(1 + q.kick * 0.14);
      q.runes.forEach((r2, i) => { r2.material.emissiveIntensity = 0.7 + Math.max(0, Math.sin(time * 4 - i * 0.785)) * (here ? 4 : 1.8); });
      q.glow.material.opacity = 0.3 + q.kick * 0.4 + (here ? 0.25 : 0);
      if (dt > 0 && Math.abs(q.x - cam.x) < 26 && Math.random() < dt * 9) burst('spark', q.x + q.dx * 1.2, q.y + q.dy * 1.2, 1, { color: 0xbfa8ff, power: 0.15, vx: q.dx * 5.5, vy: q.dy * 5.5, spread: 0.5 });      // which way it sends you
    }
    if (done && Math.random() < dt * 14) burst('confetti', px + (Math.random() - 0.5) * 7, L.goal.y + 5.5, 1, { color: [0xffd76a, 0xff8fb0, 0x8fd8ff, 0xb6ff8a][Math.floor(Math.random() * 4)], power: 0.3 });

    // The partner has a body of its own in the rules; draw it where it is.
    if (s.partner && s.mode !== 'dead') {
      const f = s.f, slot = p.x - 1.5;
      let fx = lerp(f.px, f.x, alpha), fy = lerp(f.py, f.y, alpha);
      if (done) {       // walk over beside the leader, then join the dance
        follow.fx = (follow.fx ?? fx) + Math.sign(slot - (follow.fx ?? fx)) * Math.min(Math.abs(slot - (follow.fx ?? fx)), dt * 5);
        follow.fy = lerp(follow.fy ?? fy, L.goal.y, Math.min(1, dt * 7)); fx = follow.fx; fy = follow.fy;
      } else { follow.fx = fx; follow.fy = fy; }
      const there = done && Math.abs(fx - slot) < 0.05, ft = there ? danceTurn(follow, time + 0.3) : [null, 0];
      drawHero(follow, fx, fy, done ? 0.15 : -0.75, done ? (there ? 1 : Math.sign(slot - fx) || 1) : f.face, {
        anim: done ? (there ? 'dance' : 'run') : f.anim, phase: done ? time * 6 : f.phase, time: time + 0.4, dt,
        vx: done ? (there ? 0 : 5) : f.vx, vy: done ? 0 : f.vy, run: HEROES[otherKind].run, sprint: !done && f.ground && Math.abs(f.vx) > HEROES[otherKind].run + 0.4,
        attack: 0, theta: f.theta, omega: f.omega, weapon: 0, shield: 0, land: 0,
      }, dt, ft[0], ft[1]);
      follow.root.visible = true; if (!done) follow.root.scale.multiplyScalar(0.94);
      if (f.mode === 'fly' && Math.random() < dt * 30) burst('magic', fx, fy + 0.8, 1, { color: otherKind === 'mage' ? 0x9aa0ff : 0xffe2a0, power: 0.3 });
    } else if (spirit) {
      spirit.t += dt;
      const m = heroes[spirit.who], f = Math.max(0, 1 - spirit.t / 1.3);
      m.root.visible = f > 0; m.root.position.set(spirit.x, spirit.y + spirit.t * 3.2, -0.4); m.root.rotation.y += dt * 14; m.root.scale.setScalar(f);
      if (f > 0 && Math.random() < 0.5) burst('soul', spirit.x, spirit.y + spirit.t * 3.2 + 0.8, 1);
      if (f <= 0) spirit = null;
    } else follow.root.visible = false;

    // The opening scene is staged: it tells every actor where to stand and what to do.
    if (opts.intro) {
      const I = opts.intro;
      for (const who of ['knight', 'mage']) {
        const a = I[who], m = heroes[who];
        m.root.visible = !!a.visible; if (!a.visible) continue;
        drawHero(m, a.x, a.y, who === 'mage' ? -0.45 : 0, a.face ?? 1, { anim: a.anim || 'idle', phase: a.phase || 0, time, dt, vx: a.vx || 0, vy: a.vy || 0, run: 7, attack: a.attack || 0, theta: 0, omega: 0, weapon: a.weapon || 0, shield: 0, land: a.land || 0 }, dt, a.turn ?? null, a.spin || 0);
      }
      // The gang: as many goblins as the scene calls for, the first of them carrying off the lantern's flame.
      dyn.introGobs = dyn.introGobs || [dyn.introGob];
      const cast = I.goblins || [I.goblin];
      cast.forEach((a, i) => {
        const g = dyn.introGobs[i] || (dyn.introGobs[i] = M.makeEnemy('footpad')); if (!g.root.parent) { g.root.visible = false; world.add(g.root); }
        if (!g.rig && options.rigs && hasRig('goblin')) { g.rig = spawnRig('goblin'); dressGoblin(g.rig, 'footpad', g, 1.2); world.add(g.rig.root); }
        const useRig = !!g.rig && options.rigs, body = useRig ? g.rig.root : g.root;
        g.root.visible = false; if (g.rig) g.rig.root.visible = false;
        body.visible = !!a.visible;
        if (!a.visible) return;
        body.position.set(a.x, a.y, 0.25 - i * 0.5); body.rotation.set(0, a.face > 0 ? 0 : Math.PI, a.spin || 0);
        if (useRig) { g.rig.play(a.spin ? 'death' : a.run ? 'run' : a.near ? 'attack' : 'walk', { speed: a.run ? 1.6 : 1 }); g.rig.update(dt); }
        else M.poseEnemy(g, { t: time, cool: 1 }, time, a.near || 0);
      });
      for (let i = cast.length; i < dyn.introGobs.length; i++) { const g = dyn.introGobs[i]; g.root.visible = false; if (g.rig) g.rig.root.visible = false; }
      const thief = cast.find((a) => a.flame && a.visible);
      if (!dyn.introFlame) { dyn.introFlame = new THREE.Group(); const core = new THREE.Mesh(M.geo.sphere, M.glowing(0xffd27a, 3)); core.scale.setScalar(0.16); dyn.introFlame.add(core); M.halo(dyn.introFlame, 0xffc46a, 2.6, 0.8); world.add(dyn.introFlame); }
      dyn.introFlame.visible = !!thief;
      if (thief) { dyn.introFlame.position.set(thief.x + 0.2, thief.y + 1.45 + Math.sin(time * 14) * 0.05, 0.5); if (dt > 0 && Math.random() < dt * 20) burst('spark', thief.x, thief.y + 1.3, 1, { color: 0xffc46a, power: 0.3 }); }
    } else {
      for (const g of dyn.introGobs || [dyn.introGob]) if (g) { g.root.visible = false; if (g.rig) g.rig.root.visible = false; }
      if (dyn.introFlame) dyn.introFlame.visible = false;
    }

    // Enemies. A stomped bandit is flattened; anything else sends them tumbling.
    // Where an authored rig exists (and is switched on) it stands in for the built-in model.
    s.enemies.forEach((e, i) => {
      const m = dyn.enemies[i], d = dyn.dying[i], vr = RIG_FOR[e.type];
      if (!m.rig && options.rigs && vr && hasRig(vr.rig)) { m.rig = spawnRig(vr.rig, vr); dressGoblin(m.rig, e.type, m, vr.height); m.rig.root.visible = false; world.add(m.rig.root); }
      // Anyone far off down the road is taken out of the scene altogether: no animation, no bones, no draw.
      if (m.aura) m.aura.visible = false;
      const away = Math.abs(e.x - cam.x) > 34 && !d;
      for (const b of [m.root, m.rig && m.rig.root]) if (b && !!b.parent === away) { if (away) world.remove(b); else world.add(b); }
      if (away) return;
      const useRig = !!m.rig && options.rigs, body = useRig ? m.rig.root : m.root;
      (useRig ? m.root : m.rig ? m.rig.root : body).visible = useRig ? false : m.rig ? false : body.visible;
      if (!e.alive) {
        if (!d || d.t > 0.8) { body.visible = false; return; }
        d.t += dt;
        whiten(body, d.t < 0.09);
        if (d.t < 0.09) { body.scale.setScalar(1.18); return; }
        if (d.how === 'stomp') { const f = Math.min(1, d.t / 0.14); body.scale.set(1 + f * 0.7, 1 - f * 0.85, 1 + f * 0.7); body.visible = d.t < 0.45; }
        else { d.vy -= 28 * dt; body.position.x += d.vx * dt; body.position.y += d.vy * dt; body.rotation.z += d.spin * dt; body.scale.setScalar(Math.max(0.05, 1 - d.t * 0.7)); }
        if (useRig) { m.rig.play('death', { once: true }); m.rig.update(dt); }
        return;
      }
      body.visible = true; body.scale.setScalar(1); body.rotation.z = 0; whiten(body, false);
      // A warm glow behind anything that can hurt you, so it reads against any scenery at a glance.
      if (options.aura) { if (!m.aura) m.aura = M.halo(world, 0xff5a34, 1, 0.2); m.aura.visible = true; m.aura.scale.setScalar(e.h * 2.3 + 0.8); m.aura.material.opacity = 0.17 + Math.sin(time * 3 + i) * 0.03; m.aura.position.set(lerp(e.px, e.x, alpha), lerp(e.py, e.y, alpha) + e.h * 0.5, -0.9); }
      m.hop = Math.max(0, (m.hop || 0) - dt * 3.2);
      m.rotY += ((e.face > 0 ? 0 : Math.PI) - m.rotY) * Math.min(1, dt * 10);
      body.position.set(lerp(e.px, e.x, alpha), lerp(e.py, e.y, alpha), e.type === 'glider' ? 0 : -0.05); body.rotation.y = m.rotY;
      if (useRig) {
        const st = e.type === 'spider' ? 'walk' : e.type === 'frog' ? (e.hop ? 'hop' : 'idle') : e.type === 'glider' ? 'idle' : e.type === 'archer' ? (e.cool > 2.2 ? 'attack' : 'idle') : e.type === 'rogue' && e.lt > 0 ? (e.lt < 0.4 || e.lt > 1 ? 'idle' : 'run') : e.alert ? 'run' : 'walk';
        m.rig.play(st, { speed: st === 'run' ? (e.type === 'rogue' ? 2 : 1.35) : 1, restart: st === 'attack' || st === 'hop' }); m.rig.update(dt);
        if (e.type === 'rogue' && e.lt > 0 && e.lt < 0.4) body.scale.set(1.12, 0.72, 1.12);      // coiled to spring
      }
      else M.poseEnemy(m, e, time, Math.max(0, 1 - Math.hypot(e.x - p.x, e.y - p.y) / 6));
      if (m.hop > 0) body.position.y += Math.sin(m.hop * Math.PI) * 0.45;      // a start of surprise
      if (m.laugh > 0) { m.laugh -= dt; body.position.y += Math.abs(Math.sin(time * 15)) * 0.3; body.rotation.z = Math.sin(time * 15) * 0.15; }
      if (e.type === 'archer' && e.alert && e.cool < 0.55 && Math.random() < dt * 30) burst('spark', e.x + e.face * 0.95, e.y + 0.82, 1, { color: 0xff6a4a, power: 0.25 });
    });

    // Shots: the mage's bolts glow, the crossbowmen's bolts are plain wood and iron.
    let n = 0;
    for (const sh of s.shots) {
      if (sh.life <= 0 || n >= dyn.shots.length) continue;
      const m = dyn.shots[n++], a = m.userData.arrow, x = lerp(sh.px, sh.x, alpha);
      const orb = sh.friendly || sh.wave || sh.orb, c = sh.wave ? 0xff9a3a : sh.orb ? 0xb07aff : 0x7fe9ff;
      m.visible = orb; a.visible = !orb;
      if (orb) {
        const k = 1 + Math.sin(time * 30) * 0.15;
        m.material.color.setHex(c); m.material.emissive.setHex(c); m.userData.halo.material.color.setHex(c);
        m.position.set(x, sh.y, 0.1); if (sh.orb) m.scale.setScalar(0.42 * k); else m.scale.set(sh.wave ? 0.3 : 0.4, (sh.wave ? 0.34 : 0.2) * k, 0.2 * k);
        if (sh.wave) { if (dt > 0) burst('dust', x, sh.y - 0.2, 1, { up: true, power: 1.2 }); } else if (Math.random() < 0.4) burst('magic', x, sh.y, 1, { power: 0.3 });
      } else { a.position.set(x, sh.y, 0.1); a.rotation.y = sh.vx < 0 ? Math.PI : 0; a.rotation.x = time * 14; a.rotation.z = sh.blade ? time * 22 : 0; a.scale.setScalar(sh.blade ? 1.7 : 1); }      // a thrown cleaver tumbles end over end
    }
    for (; n < dyn.shots.length; n++) { dyn.shots[n].visible = false; dyn.shots[n].userData.arrow.visible = false; }

    // Fire-pots in the air, each with a ring on the spot it will land.
    dyn.pots.forEach((q, i) => {
      const b = (s.bombs || [])[i], on = !!b && b.t >= 0;
      q.pot.visible = on; q.mark.visible = !!b;
      if (!b) return;
      q.mark.position.set(b.tx, b.ty + 0.06, 0.2); q.mark.material.opacity = 0.35 + Math.sin(time * 22) * 0.25; q.mark.scale.setScalar(1 - Math.max(0, b.t) / b.T * 0.45);
      if (on) { q.pot.position.set(b.x, b.y, 0.1); q.pot.rotation.z = time * 9; if (Math.random() < dt * 40) burst('spark', b.x, b.y, 1, { color: 0xff9a3a, power: 0.3 }); }
    });

    // The mini-boss and the barricade he guards.
    if (dyn.boss) {
      const b = s.boss, m = dyn.boss;
      m.root.visible = !!b && b.alive && !(b.hurtT > 0 && b.state !== 'dying' && Math.floor(time * 24) % 2 === 0);
      dyn.gate.root.visible = !!b && b.alive;
      if (b && b.alive) {
        m.rotY += ((b.face > 0 ? 0 : Math.PI) - m.rotY) * Math.min(1, dt * 9);
        m.root.position.set(lerp(b.px, b.x, alpha), b.y, -0.1); m.root.rotation.y = m.rotY;
        const chief = options.rigs && hasRig('goblin');
        if (chief && !m.chief) { m.chief = makeBossRig(L.boss.look || 'toll'); m.root.add(m.chief.rig.root); }
        m.spin.visible = !chief; if (m.chief) m.chief.rig.root.visible = chief;
        m.root.scale.setScalar((b.state === 'dying' ? Math.max(0.05, 1 - Math.max(0, b.t - 0.9) * 1.6) : 1) * (chief ? 1 : m.size || 1));
        if (chief) poseBossRig(m.chief, b, time, dt || 1 / 60); else M.poseBoss(m, b, time, dt || 1 / 60);
        if (b.state === 'dazed' && Math.random() < dt * 12) burst('spark', b.x + (Math.random() - 0.5), b.y + 2.6, 1, { color: 0xfff0a0, power: 0.3 });
        if (b.state === 'charge' && Math.random() < dt * 40) burst('dust', b.x - b.face * 0.8, b.y + 0.1, 1, { up: true });
      }
    }

    // The toad: asleep where it waits, under the rider when ridden, bounding off when frightened.
    (s.mounts || []).forEach((m, i) => {
      const q = dyn.mounts[i]; if (!q) return;
      if (!q.rig && options.rigs && hasRig('frog')) {
        q.rig = spawnRig('frog', { height: 1.5, tint: [0.6, 0.33, 0.14], glow: 0x140a03 }); q.root.add(q.rig.root);
        const cloth = bit(M.geo.box, RED, 0.62, 0.1, 0.78); cloth.position.set(-0.05, 1.02, 0); q.root.add(cloth);
        const trim = bit(M.geo.box, M.material(0xe3bb4e, { metalness: 0.5, roughness: 0.4 }), 0.66, 0.04, 0.82); trim.position.set(-0.05, 0.96, 0); q.root.add(trim);
      } else if (!q.rig && !q.body) { q.body = M.makeEnemy('frog').root; q.body.scale.setScalar(2.2); q.root.add(q.body); }
      q.root.visible = m.state !== 'gone' && s.zone === 'main';
      if (!q.root.visible) return;
      const ridden = m.state === 'ridden', loose = m.state === 'loose', air = ridden && !p.ground;
      const x = ridden ? px : m.x, y = (ridden ? py : m.y) + (loose ? Math.abs(Math.sin(m.t * 9)) * 0.7 : 0);
      q.rotY += (((ridden ? p.face : loose ? m.dir : 1) > 0 ? 0 : Math.PI) - q.rotY) * Math.min(1, dt * 10);
      q.root.position.set(x, y, 0); q.root.rotation.y = q.rotY;
      const want = ridden ? (air ? 1.1 : 1 - Math.abs(Math.sin(p.runPhase * 1.5)) * 0.1 * Math.min(1, Math.abs(p.vx) / 4)) : 1 + Math.sin(time * 1.6 + i) * 0.03;      // it gathers and springs as it goes
      q.sq += (want - q.sq) * Math.min(1, dt * 16); q.root.scale.set(1 / Math.sqrt(q.sq), q.sq, 1 / Math.sqrt(q.sq));
      if (q.rig) { const st = air || loose ? 'hop' : 'idle'; q.rig.play(st, { restart: st === 'hop' && q.last !== 'hop', speed: 1 }); q.last = st; q.rig.update(dt); }
      q.zz.visible = m.state === 'wait'; q.zz.material.opacity = 0.22 + Math.sin(time * 2.2) * 0.1;
    });
    (s.totems || []).forEach((t, i) => { const q = dyn.totems[i]; if (!q) return; q.flame.visible = t.lit; q.glow.visible = t.lit; q.flame.scale.y = 0.55 + Math.sin(time * 12 + i) * 0.08; });
    if (dyn.ward) { const b = s.boss, on = !!b && b.alive && b.active && (s.totems || []).some((t) => t.lit); dyn.ward.visible = on; if (on) { dyn.ward.position.set(b.x, b.y + 1.5, 0); dyn.ward.scale.setScalar(2.3 + Math.sin(time * 4) * 0.08); } }
    // Runestones and flasks: upright at rest or overhead, tumbling once thrown.
    s.items.forEach((it, i) => {
      const m = dyn.items[i];
      m.root.visible = it.state !== 'gone' && s.zone === 'main';
      if (!m.root.visible) return;
      const held = it.state === 'held', fly = it.state === 'thrown';
      m.liftK = held ? Math.min(1, (m.liftK || 0) + dt * 7) : 0;
      const up = 1 - (1 - m.liftK) * (1 - m.liftK);
      m.root.position.set(held ? px + p.face * 0.7 * (1 - up) : lerp(it.px, it.x, alpha), held ? py + (rules.boxH(s) + 0.02 + (lead.j.bob || 0)) * up : lerp(it.py, it.y, alpha), held ? 0 : -0.1);
      m.tilt.rotation.z = fly ? it.spin : 0;
      if (m.hal) m.hal.material.opacity = 0.45 + Math.sin(time * 7 + i) * 0.15;
    });
    if (dyn.fire) {
      dyn.fire.flames.forEach((f, i) => { const k = 1 + Math.sin(time * (11 + i * 3) + i) * 0.18 + Math.sin(time * 23 + i * 2) * 0.08; f.scale.set(f.userData.r * (2 - k), f.userData.h * k, f.userData.r * (2 - k)); f.position.y = 0.2 + f.userData.h * k / 2; });
      const fl = 1 + Math.sin(time * 9) * 0.08 + Math.sin(time * 17.3) * 0.06;
      dyn.fire.light.intensity = 22 * fl; dyn.fire.glowS.material.opacity = 0.5 * fl;
      if (dt > 0 && Math.random() < dt * 5) burst('spark', dyn.fire.root.position.x + (Math.random() - 0.5) * 0.3, dyn.fire.root.position.y + 0.8, 1, { up: true, color: 0xffb060, power: 0.5 });
    }

    dyn.movers.forEach((g, i) => { const m = s.movers[i]; if (m) g.position.set((m.x0 + m.x1) / 2, m.y1, 0); });
    dyn.crumbs.forEach((g, i) => { const c = s.crumbs[i]; if (!c) return; g.visible = c.state !== 'gone'; g.position.x = g.userData.x + (c.state === 'shaking' ? Math.sin(time * 70) * 0.07 : 0); g.position.y = c.y1 - (c.state === 'shaking' ? c.t * 0.35 : 0); g.rotation.z = c.state === 'shaking' ? Math.sin(time * 50) * 0.03 : 0; });
    for (const j of dyn.jets) {
      const on = rules.jetOn(s, j.h), soon = !on && rules.jetOn({ time: s.time + 0.55 }, j.h), k = on ? 1 + Math.sin(time * 40) * 0.12 : soon ? 0.16 + Math.sin(time * 30) * 0.04 : 0.05;
      j.flame.scale.set(0.42 * (on ? 1 : 0.6), 3.2 * k, 0.42 * (on ? 1 : 0.6)); j.flame.position.y = j.h.y0 + 1.6 * k; j.halo.material.opacity = on ? 0.7 : soon ? 0.3 : 0.06;
      if (on && dt > 0 && Math.random() < dt * 24) burst('spark', j.x, j.h.y0 + Math.random() * 3, 1, { color: 0xff9a3a, power: 0.4, up: true });
    }
    if (dt > 0) for (const w of L.winds || []) if (Math.abs((w.x0 + w.x1) / 2 - cam.x) < 30 && Math.random() < dt * 34) burst('dust', w.x0 + Math.random() * (w.x1 - w.x0), w.y0 + 3 + Math.random() * (w.y1 - w.y0 - 3), 1, { vx: w.ax * 3.4, color: 0xf0f6f0, power: 0.12 });
    if (dyn.moon) dyn.moon.position.set(cam.x + 10, cam.y + 8.5, -100);

    // Vines
    s.vines.forEach((v, i) => {
      const d = dyn.vines[i];
      d.g.visible = !(v.gone > 0); d.g.rotation.z = v.theta;
      if (v.wither) { const w = Math.min(1, v.held / rules.WITHER_TIME); d.material.color.setRGB(lerp(0.62, 0.5, w), lerp(0.56, 0.3, w), lerp(0.2, 0.12, w)); d.g.position.x = L.vines[i].x + (w > 0.5 ? Math.sin(time * 60) * 0.04 * w : 0); }
    });

    // Motes and other pickups
    const o = new THREE.Object3D();
    dyn.moteList.forEach((pi, j) => {
      const k = L.pickups[pi], gone = s.taken[pi] || (k.zone ?? 'main') !== s.zone;
      const y = k.y + Math.sin(time * 2.6 + k.x) * 0.1;
      o.position.set(k.x, y, 0); o.rotation.set(0, time * 2.4 + k.x, 0); o.scale.setScalar(gone ? 0 : 0.15); o.scale.y *= 1.5; o.updateMatrix(); dyn.motes.setMatrixAt(j, o.matrix);
      o.position.z = -0.2; o.rotation.set(0, 0, 0); o.scale.setScalar(gone ? 0 : 0.95 + Math.sin(time * 4 + k.x * 2) * 0.15); o.updateMatrix(); dyn.moteGlow.setMatrixAt(j, o.matrix);
    });
    dyn.motes.instanceMatrix.needsUpdate = true; dyn.moteGlow.instanceMatrix.needsUpdate = true;
    for (const q of dyn.pickups) {
      const k = q.k, hidden = s.taken[q.i] || (k.hidden && !(s.bonus && s.bonus.clear && s.zone === k.zone));
      q.m.root.visible = !hidden; if (hidden) continue;
      q.m.root.position.y = k.y + Math.sin(time * 2.2 + k.x) * 0.14;
      if (k.type === 'weapon') {
        q.m.sword.visible = s.lead === 'knight'; q.m.staff.visible = s.lead === 'mage';
        q.m.root.rotation.y = Math.sin(time * 1.6) * 0.7; q.m.root.rotation.z = s.lead === 'knight' ? 0.35 : 0.15;
      } else if (k.type === 'shield') {
        q.m.shield.visible = s.lead === 'knight'; q.m.orb.visible = s.lead === 'mage';
        q.m.shield.rotation.y = Math.sin(time * 1.6) * 0.8; q.m.ring.rotation.set(time * 1.2, time * 1.7, 0);
      } else { q.m.root.rotation.y = time * 1.5; q.m.ring.rotation.x = Math.PI / 2 + Math.sin(time * 2) * 0.4; }
    }

    // Props
    dyn.bouncers.forEach((m) => { m.squash = Math.max(0, m.squash - dt * 4); const k = Math.sin(m.squash * Math.PI * 2.5) * m.squash; m.cap.scale.set(1 + k * 0.25, 1 - k * 0.5, 1 + k * 0.25); m.cap.position.y = 0.45 - k * 0.12; });
    dyn.brambles.forEach((m, i) => { m.root.visible = !s.broken[i]; });
    L.doors.forEach((d, i) => {
      const m = dyn.doors[i], open = d.exit || !s.bonusDone[d.zone];
      m.rim.material.emissiveIntensity = open ? 1.8 + Math.sin(time * 3) * 0.5 : 0.05; m.light.material.opacity = open ? 0.4 : 0;
    });
    const lamp = (m, on) => {
      const t = on ? 1 : 0; m.lit = lerp(m.lit ?? 0, t, Math.min(1, dt * 3));
      const flick = 1 + Math.sin(time * 13) * 0.05 + Math.sin(time * 7.3) * 0.05;
      m.core.material.emissiveIntensity = m.lit * 2.4 * flick; m.glowS.material.opacity = m.lit * 0.5 * flick; m.light.intensity = m.lit * (m.big ? 38 : 22) * flick;
      m.lamp.rotation.z = Math.sin(time * 1.4 + m.root.position.x) * 0.06;
    };
    dyn.lanterns.forEach((m, i) => lamp(m, s.lit[i]));
    lamp(dyn.goal, s.mode === 'complete');
    if (dyn.startLantern) lamp(dyn.startLantern, opts.intro ? opts.intro.lit : true);
    dyn.shrines.forEach((m, i) => {
      const call = !s.partner && !s.shrineUsed[i], spent = s.shrineUsed[i];
      m.crystal.position.y = 1.7 + Math.sin(time * 2) * 0.12; m.crystal.rotation.y = time * (call ? 3 : 0.8);
      m.crystal.material.emissiveIntensity = spent ? 0.05 : call ? 2.6 + Math.sin(time * 6) : 0.5; m.glowS.material.opacity = spent ? 0 : call ? 0.8 : 0.2;
    });
    for (const m of dyn.shafts) m.material.opacity = m.userData.base * (0.75 + Math.sin(time * 0.5 + m.userData.ph) * 0.25);
    dyn.flies.position.y = Math.sin(time * 0.6) * 0.3; dyn.flies.position.x = Math.sin(time * 0.23) * 0.6; dyn.flies.material.opacity = 0.65 + Math.sin(time * 2.2) * 0.25;
    wind.value = time;
    for (const q of dyn.flutter) {      // each keeps a loose home near the camera and wanders round it
      if (Math.abs(q.home - cam.x) > 17) q.home = cam.x + (q.home < cam.x ? 15 : -15) * (0.7 + Math.random() * 0.3);
      const bx = q.home + q.ox + Math.sin(time * 0.5 + q.ph) * 2.2, flap = Math.abs(Math.sin(time * 17 + q.ph));
      q.sp.position.set(bx, cam.y - 2.5 + q.oy + Math.sin(time * 1.3 + q.ph * 2) * 0.9, q.oz);
      q.sp.scale.set(0.34 * (0.25 + flap * 0.75), 0.26, 1); q.sp.material.rotation = Math.sin(time * 0.7 + q.ph) * 0.4;
    }
    updateParticles(dt);
    { let bi = 0;
      const blob = (x, y, rad, a) => { const q = blobs[bi++]; if (!q) return; q.visible = true; q.position.set(x, y + 0.04, 0.1); q.scale.set(rad, rad * 0.6, 1); q.material.opacity = a; };
      if (s.mode !== 'dead') { if (p.ground) cam.gy = py; const gy = Math.min(cam.gy ?? py, py); blob(px, gy, 0.8, 0.5 * Math.max(0.2, 1 - (py - gy) / 6)); }
      if (s.partner && follow.root.visible && s.mode !== 'dead') blob(follow.root.position.x, s.f.ground ? follow.root.position.y : Math.min(cam.gy ?? s.f.y, follow.root.position.y), 0.7, 0.4);
      for (const e of s.enemies) if (e.alive && e.type !== 'glider' && e.type !== 'spider') blob(e.x, e.type === 'frog' ? e.baseY : e.y, e.w * 0.75, 0.42);
      if (s.boss && s.boss.alive && s.zone === 'main') blob(s.boss.x, L.boss.y, 1.6, 0.5);
      for (const it of s.items) if (it.state === 'rest') blob(it.x, it.y, 0.6, 0.4);
      for (; bi < blobs.length; bi++) blobs[bi].visible = false;
    }

    // Camera: lead the hero a little, stay inside the zone, never jerk. Push in for the dance.
    const fight = s.boss && s.boss.active && s.boss.alive;
    cam.z += ((opts.intro && opts.intro.cam ? opts.intro.cam.z : done ? 13.5 : opts.title ? 12 : (ZOOMS[options.zoom] || 22) + (fight ? 2.5 : 0)) - cam.z) * Math.min(1, dt * 1.5);
    const zone = L.zones[s.zone], halfH = Math.tan((FOV * Math.PI) / 360) * cam.z, halfW = halfH * camera.aspect;
    let tx, ty;
    if (opts.intro && opts.intro.cam) { tx = opts.intro.cam.x; ty = opts.intro.cam.y; }      // the opening directs its own camera
    else if (opts.title) { tx = 8.3 + Math.sin(time * 0.11) * 0.5; ty = 1.9 + Math.sin(time * 0.17) * 0.1; }
    else if (done) { tx = px - (s.partner ? 0.75 : 0); ty = L.goal.y + 2.7; }
    else {
      // Lead by motion, not by facing: turning on the spot no longer swings the view, and it settles ahead once you commit.
      if (Math.abs(p.vx) > 1.5) cam.look += (Math.max(-1, Math.min(1, p.vx / 7)) * options.lead - cam.look) * Math.min(1, dt * 1.8);
      cam.peek += ((p.look || 0) * 4.4 - cam.peek) * Math.min(1, dt * 3.5);
      tx = px + (options.zoom === 'macro' ? 0 : cam.look); ty = py + (options.zoom === 'macro' ? 0.9 : 3.0) + cam.peek;
      if (s.boss && s.boss.active && s.boss.alive && L.boss) tx = (L.boss.x0 + L.boss.x1) / 2 + 0.4;      // hold the whole clearing in frame
      if (p.swim) ty = py + 1.4;      // a dive is followed all the way down
      else if (!p.ground && p.vine < 0 && Math.abs(ty - cam.y) < 2.2 && !cam.snap) ty = cam.y;      // ignore ordinary jumps
      if (p.vine >= 0) { const v = s.vines[p.vine]; tx = px * 0.4 + v.x * 0.6 + cam.look * 0.6; ty = v.y - v.len * 0.8 + 1.1; }      // on a vine the view rides the anchor, not the swinger
      if (fight && L.boss) ty = L.boss.y + 4.3;      // and in a fight it does not bob as you take to the platforms
    }
    tx = Math.max(zone.x0 + halfW - 1, Math.min(zone.x1 - halfW + 1, tx));
    ty = Math.max(zone.y0 + halfH + 1.5, Math.min(zone.y1 - halfH, ty));
    if (cam.snap) { cam.x = tx; cam.y = ty; cam.snap = false; }
    else { cam.x += (tx - cam.x) * Math.min(1, dt * (done ? 2.5 : 5.5)); cam.y += (ty - cam.y) * Math.min(1, dt * (p.ground || p.vine >= 0 ? 4 : 6)); }
    cam.shake = Math.max(0, cam.shake - dt * 1.4);
    // A kick is a push in one direction that springs back, where a shake is a rattle. Both obey the Screen shake setting.
    cam.kx = (cam.kx || 0) * Math.max(0, 1 - dt * 11); cam.ky = (cam.ky || 0) * Math.max(0, 1 - dt * 11);
    const sh = options.shake ? cam.shake * cam.shake * 4 : 0, shx = (Math.random() - 0.5) * sh + (options.shake ? cam.kx : 0), shy = (Math.random() - 0.5) * sh + (options.shake ? cam.ky : 0);
    camera.position.set(cam.x + shx, cam.y + 0.35 + shy, cam.z);
    camera.lookAt(cam.x + shx, cam.y + shy, 0);
    const so = (L.look && L.look.sun) || [-12, 26, 18];
    sun.position.set(cam.x + so[0], cam.y + so[1], so[2]); sun.target.position.set(cam.x, cam.y, 0);
    heroLight.position.set(px, (done ? L.goal.y : py) + 1.8, 2.8);
    heroLight.color.setHex(s.draught > 0 ? 0xff9a50 : 0xffe6bf); heroLight.intensity = s.draught > 0 ? 11 + Math.sin(time * 9) * 2 : 7;      // the draught burns in you while it lasts
    if (s.draught > 0 && dt > 0 && Math.random() < dt * 14) burst('ember', px + (Math.random() - 0.5) * 0.6, py + 0.4 + Math.random(), 1, { color: 0xffa040 });
    dyn.sky.position.set(cam.x, cam.y + 10, -120);
    for (const m of dyn.ridges || []) m.position.y = cam.y * m.userData.k + m.userData.lift;
    { const amb = (L.look && L.look.ambient) || (L.id === 'forest' ? 'fall' : null), reg = (L.regions || []).find((q) => cam.x >= q.x0 && cam.x < q.x1);
      if (amb && dt > 0 && Math.random() < dt * (amb === 'wisp' ? 1.2 : 2.4)) burst(amb, cam.x + (Math.random() - 0.5) * halfW * 2.6, cam.y + (amb === 'ember' || amb === 'mote' ? -halfH * Math.random() : halfH * (0.5 + Math.random() * 0.6)), 1,
        { spread: 1, vx: amb === 'fall' ? -0.8 : 0, color: amb === 'fall' ? (reg && reg.kind === 'autumn' ? [0xd9862a, 0xc9622a, 0xe0a83a][Math.floor(Math.random() * 3)] : [0x8fc24f, 0x6fae4a, 0xb6d86a][Math.floor(Math.random() * 3)]) : undefined }); }
    if (L.look && L.look.weather === 'rain' && dt > 0) for (let i = 0; i < 2; i++) burst('rain', cam.x + (Math.random() - 0.5) * halfW * 2.5, cam.y + halfH * (0.1 + Math.random() * 1.0), 1, { vy: -27, vx: -3.5, spread: 0 });
    if (dt > 0 && Math.random() < dt * 3) burst('drift', cam.x + (Math.random() - 0.5) * halfW * 2.4, cam.y + halfH * (0.2 + Math.random()), 1, { spread: 1, color: mood.drift.getHex() });

    // Light and fog shift as the road passes from one stretch to the next.
    const regs = L.regions || [], here = s.zone === 'main' ? cam.x : -100;
    let ia = 0; for (let i = 0; i < regs.length; i++) if (here >= regs[i].x0) ia = i;
    const ra = regs[ia], rb = regs[ia + 1], A = MOODS[ra ? ra.kind : 'glade'], B = rb ? MOODS[rb.kind] : A;
    const mix = rb ? Math.max(0, Math.min(1, (here - (ra.x1 - 16)) / 16)) : 0, ease = mix * mix * (3 - 2 * mix), f = Math.min(1, (dt || 0.016) * 2.5);
    const toward = (c, i) => c.lerp(mood.a.setHex(A[i]).lerp(mood.b.setHex(B[i]), ease), cam.snap ? 1 : f);
    toward(mood.fog, 0); toward(mood.sky, 1); toward(mood.sun, 2); toward(mood.drift, 4);
    mood.power += (A[3] + (B[3] - A[3]) * ease - mood.power) * f;
    scene.fog.color.copy(mood.fog); scene.background.copy(mood.fog); hemi.color.copy(mood.sky); sun.color.copy(mood.sun); sun.intensity = mood.power;
    dyn.sky.material.color.copy(mood.sky).lerp(mood.a.setHex(0xffffff), 0.45);
    if (L.look && L.look.weather === 'rain' && options.flashes) {      // sheet lightning far off, now and then; off with Flashes
      dyn.boltT = (dyn.boltT ?? 5) - dt; if (dyn.boltT < 0) { dyn.boltT = 9 + Math.random() * 14; dyn.bolt = 1; }
      dyn.bolt = Math.max(0, (dyn.bolt || 0) - dt * 3.2);
      const k = dyn.bolt * (Math.sin(time * 55) > 0 ? 1 : 0.45); dyn.sky.material.color.lerp(mood.a.setHex(0xffffff), k * 0.8); hemi.intensity = 1.25 + k * 0.9;
    } else hemi.intensity = 1.25;
    if (dyn.fallTex) dyn.fallTex.offset.y += dt * 0.55;
    if (dyn.water) {      // glints drift; anything dropping through the surface throws up a splash
      dyn.water.glint.offset.x += dt * 0.012; dyn.water.glint.offset.y = Math.sin(time * 0.4) * 0.02;
      const under = py < dyn.water.y - 0.1 && topAtPlay(px) === null;
      if (under && !dyn.water.wet && dt > 0) { burst('drop', px, dyn.water.y + 0.1, 16, { up: true, spread: 0.9 }); impact(px, dyn.water.y + 0.1, 0xbfe8e0, 2.6); }
      dyn.water.wet = under;
      for (const f of dyn.fish) {      // back and forth along their pool, turning at each end, scattering a little from a swimmer
        const a = time * f.sp + f.ph, heading = Math.cos(a) >= 0 ? 1 : -1, fx = f.mid + Math.sin(a) * f.half, shy = Math.max(0, 1 - Math.hypot(fx - px, f.y - py - 0.8) / 2.2);
        f.g.position.set(fx, f.y + Math.sin(time * 1.7 + f.ph) * 0.18 + shy * 0.5 * Math.sign(f.y - py - 0.8 || 1), f.z - shy * 1.5);
        f.turn = (f.turn ?? 0) + ((heading > 0 ? 0 : Math.PI) - (f.turn ?? 0)) * Math.min(1, dt * 5); f.g.rotation.y = f.turn + Math.sin(time * 9 + f.ph) * 0.12;
        f.tail.rotation.y = Math.sin(time * 11 + f.ph) * 0.6;
      }
      if (p.swim && dt > 0 && Math.random() < dt * 5) burst('bubble', px + p.face * 0.3, py + 1.2, 1, { up: true, power: 0.5 });
    }
    for (const q of rings) { if (!q.sp.visible) continue; q.t += dt / 0.2; if (q.t >= 1) { q.sp.visible = false; continue; } const e = 1 - (1 - q.t) * (1 - q.t); q.sp.scale.setScalar(q.size * (0.25 + e * 0.75)); q.sp.material.opacity = 1 - q.t * q.t; }
    if (usePost()) post.render(); else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
    steadyRate();
  }
  // How dark the opening is at this moment (the forest with its lantern out), folded into the exposure.
  function setDim(k) { renderer.toneMappingExposure = options.exposure * (1 - Math.max(0, Math.min(1, k)) * 0.86); }

  const usePost = () => options.glow && options.quality !== 'low';
  function setOptions(o) {
    const worn = JSON.stringify(options.skins);
    Object.assign(options, o);
    if (JSON.stringify(options.skins) !== worn) for (const k in heroes) { const m = heroes[k]; if (m.authored) { m.root.remove(m.authored.root); m.authored = null; m.spark = null; } }      // re-dress the heroes
    renderer.toneMappingExposure = options.exposure;
    sun.castShadow = options.quality !== 'low';
    sun.shadow.mapSize.set(options.quality === 'high' ? 2048 : 1024, options.quality === 'high' ? 2048 : 1024);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    resize();
  }
  function resize() {
    const w = canvas.clientWidth || 1280, h = canvas.clientHeight || 720;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, options.quality === 'high' ? 1.5 : options.quality === 'medium' ? 1.25 : 1) * res.scale);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2()); post.setSize(buf.x, buf.y);
  }
  addEventListener('resize', resize); resize();
  const spot = new THREE.Vector3();
  // Where a point on the play plane sits on screen, as fractions of width and height.
  const toScreen = (x, y) => { spot.set(x, y, 0).project(camera); return [(spot.x + 1) / 2, (1 - spot.y) / 2]; };
  return { setLevel, draw, onEvent, resize, setOptions, burst, impact, toScreen, renderer, scene, camera, cam, options, res, makeBossRig, setDim };
}
