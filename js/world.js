// Terrain with craters, sky, grass, props and the map list.
import * as THREE from '../vendor/three.js';
import { Geo, TAU, lerp, clamp, smooth, rng } from './geo.js';
import { pc } from './human.js';
import { makeEnv } from './env.js';
const { TSL } = THREE;

export const FIELD = { x: 60, z: 38, gap: 5 };
export const MAPS = [
  { id: 'meadow', name: 'Green Valley', g: ['#6fa03c', '#8bb84a', '#9a8558'], sky: ['#3f8fe0', '#cfe8f7'], fog: '#cfe4f0', sun: ['#fff0d2', 3.5, [-.5, .75, .5]], hemi: ['#cfe6ff', '#7f8f4c', 1.0], grass: ['#5c9130', '#a9cf58'], props: 'oak', amp: 1.5, hills: '#6c9650' },
  { id: 'desert', name: 'Desert Ruins', g: ['#d9b172', '#e8c98d', '#b98a55'], sky: ['#4a9ad8', '#f3e2c0'], fog: '#efdcb8', sun: ['#ffe9bd', 4.0, [-.6, .7, .35]], hemi: ['#dcecff', '#c79a5e', 1.0], props: 'ruins', amp: 2.0, hills: '#cf9f62', weather: 'dust' },
  { id: 'winter', name: 'Frozen Pass', g: ['#e9f0f6', '#ffffff', '#a9b4bd'], sky: ['#7fa9cf', '#e6eff6'], fog: '#dfe9f1', sun: ['#fff4e2', 2.9, [-.55, .55, .6]], hemi: ['#d8e8fb', '#b9c6d4', 1.05], props: 'pine', amp: 1.8, hills: '#dbe5ee', weather: 'snow' },
  { id: 'warzone', name: 'Bombed Town', g: ['#756651', '#87775d', '#54483a'], sky: ['#7b8792', '#d6cfc0'], fog: '#c6bfb0', sun: ['#ffe2b8', 3.0, [-.7, .5, .4]], hemi: ['#d5dade', '#6f6048', 1.05], grass: ['#7b7a44', '#a09a5c'], sparse: 1, props: 'town', amp: 1.6, hills: '#867c68', scars: 26, weather: 'ash' },
  { id: 'ember', name: 'Ember Wastes', g: ['#43383a', '#57464a', '#251e20'], sky: ['#231a35', '#e0663a'], fog: '#9a4a3a', sun: ['#ffab70', 3.0, [-.75, .38, .35]], hemi: ['#a08cc0', '#5e3430', 1.25], props: 'lava', amp: 2.2, hills: '#4c3436', weather: 'ember', lava: 1 },
];

// tileable value noise baked to a texture, shared by every shader
let noiseTex;
export function noise() {
  if (noiseTex) return noiseTex; const N = 256, r = rng(7), d = new Uint8Array(N * N * 4);
  const layer = f => { const g = Float32Array.from({ length: f * f }, r); return (x, y) => { x = x / N * f; y = y / N * f; const i = x | 0, j = y | 0, u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), a = (p, q) => g[(q % f) * f + p % f]; return lerp(lerp(a(i, j), a(i + 1, j), u), lerp(a(i, j + 1), a(i + 1, j + 1), u), v); }; };
  const mk = b => { const L = [layer(b), layer(b * 2), layer(b * 4), layer(b * 8)]; return (x, y) => (L[0](x, y) * 8 + L[1](x, y) * 4 + L[2](x, y) * 2 + L[3](x, y)) / 15; }, A = mk(4), C = mk(8), D = layer(128), E = mk(6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; d[k] = A(x, y) * 255; d[k + 1] = C(x, y) * 255; d[k + 2] = D(x, y) * 255; d[k + 3] = E(x, y) * 255; }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true; return noiseTex;
}
export function propMaterial() { const m = new THREE.MeshStandardNodeMaterial(), a = TSL.attribute('aux', 'vec4'), c = TSL.attribute('color', 'vec3'); m.colorNode = c; m.roughnessNode = a.y; m.metalnessNode = a.z; m.emissiveNode = c.mul(a.w).mul(2.2); return m; }

const Props = {
  oak(g, r) { pc(g, '#6b4a2e', { rough: .95 }); g.tube([[0, -.3, 0], [.05, 1, 0], [-.05, 2.1, .05], [.05, 3.2, 0]], [.34, .22, .18, .1], { seg: 8, crease: 30 }); g.tube([[0, 1.9, 0], [.6, 2.7, .2]], [.1, .05], { seg: 6 }); for (let i = 0; i < 9; i++) { const a = i * 2.4, R = i ? .95 : 0, y = 3.3 + (i % 3) * .55; pc(g, ['#4f8a34', '#5f9c3b', '#74ac45'][i % 3], { rough: .95 }); g.push(Math.cos(a) * R, y, Math.sin(a) * R, r() * 3, r() * 3, 0); g.ball(0, 0, 0, 1.0 + r() * .3, .8 + r() * .2, 1.0 + r() * .3, { seg: 9, rows: 6 }); g.pop(); } },
  pine(g) { pc(g, '#5a4030', { rough: .95 }); g.cyl(0, .6, 0, .22, .16, 1.8, { seg: 8 }); for (let i = 0; i < 5; i++) { const y = 1.2 + i * .95, R = 1.7 - i * .31; pc(g, i % 2 ? '#2f5d47' : '#396b50', { rough: .95 }); g.lathe([[R, y], [R * .55, y + .62], [.03, y + 1.45]], 10, { crease: 25 }); pc(g, '#f4f9fc', { rough: .7 }); g.lathe([[R * .78, y + .36], [R * .56, y + .66], [.05, y + 1.5]], 10, { crease: 25 }); } },
  rock(g, r) { pc(g, '#8b8a85', { rough: .95 }); g.push(0, .3, 0, r() * 2, r() * 6, 0); g.ball(0, 0, 0, 1, .7, .85, { seg: 7, rows: 5 }); g.pop(); g.ball(.8, .1, .3, .45, .35, .4, { seg: 6, rows: 4 }); },
  drock(g, r) { pc(g, '#c08c58', { rough: .95 }); for (let i = 0; i < 4; i++) { const w = 1.3 - i * .2; g.push((r() - .5) * .3, .3 + i * .55, (r() - .5) * .3, 0, r() * 3, 0); pc(g, i % 2 ? '#c99762' : '#b37d4c', { rough: .95 }); g.box(0, 0, 0, w * 1.8, .6, w * 1.5, .14); g.pop(); } },
  column(g) { pc(g, '#e8dcc2', { rough: .85 }); g.box(0, .15, 0, 1.3, .4, 1.3, .05); g.lathe([[.5, .35], [.55, .42], [.5, .55], [.43, .62], [.4, 3.6], [.48, 3.7], [.55, 3.85]], 14, { crease: 35 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.cyl(Math.cos(a) * .4, 2.1, Math.sin(a) * .4, .05, .045, 2.9, { seg: 5 }); } g.box(0, 4.0, 0, 1.25, .28, 1.25, .04); },
  broken(g, r) { pc(g, '#dccfb2', { rough: .9 }); g.box(0, .15, 0, 1.3, .4, 1.3, .05); g.push(0, 0, 0, .0, 0, 0); g.lathe([[.5, .35], [.43, .6], [.41, 1.5]], 14); g.push(.05, 1.6, 0, .25, 0, .15); g.cyl(0, 0, 0, .41, .3, .4, { seg: 9 }); g.pop(); g.pop(); g.push(1.4, .35, .5, 0, .6, Math.PI / 2); g.lathe([[.4, -.9], [.4, .8]], 12); g.pop(); },
  arch(g) { pc(g, '#e2d4b5', { rough: .88 }); for (const s of [-1, 1]) { g.box(s * 2, 1.9, 0, 1.1, 3.9, 1.3, .06); g.box(s * 2, 3.95, 0, 1.4, .3, 1.6, .05); } const n = 9; for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI; g.push(Math.cos(a) * 1.85, 4.1 + Math.sin(a) * 1.85, 0, 0, 0, a - Math.PI / 2); pc(g, i % 2 ? '#e2d4b5' : '#d2c19c', { rough: .88 }); g.box(0, 0, 0, .72, .95, 1.25, .04); g.pop(); } pc(g, '#e2d4b5'); g.box(0, 6.6, 0, 5.4, .6, 1.5, .06); },
  cactus(g) { pc(g, '#5f9150', { rough: .8 }); g.tube([[0, -.2, 0], [0, 1.4, 0], [0, 2.4, 0], [0, 2.62, 0]], [.27, .29, .24, .1], { seg: 9 }); g.tube([[0, 1.1, 0], [.65, 1.15, 0], [.72, 1.9, 0], [.72, 2.05, 0]], [.15, .17, .15, .06], { seg: 8 }); g.tube([[0, 1.5, 0], [-.55, 1.55, 0], [-.6, 2.1, 0], [-.6, 2.22, 0]], [.13, .15, .13, .05], { seg: 8 }); },
  wall(g, r) { for (let i = 0; i < 6; i++) { const h = [2.9, 3.4, 2.3, 1.5, 2.0, .8][i] + r() * .4, x = -2.5 + i; pc(g, i % 2 ? '#a5684f' : '#99604a', { rough: .95 }); if (i !== 1) g.box(x, h / 2, 0, 1.02, h, .45, .02); else { g.box(x, .5, 0, 1.02, 1.0, .45, .02); g.box(x, h - .35, 0, 1.02, .9, .45, .02); pc(g, '#d9cfbb'); g.box(x, 1.03, 0, 1.15, .1, .6, .02); } } pc(g, '#d9cfbb', { rough: .95 }); g.box(-1.6, .1, 0, 3, .3, .6, .03); for (let i = 0; i < 12; i++) { pc(g, ['#a5684f', '#8b8378', '#7a4c3b'][i % 3], { rough: .95 }); g.push(-2.5 + r() * 5.5, .12, (r() - .5) * 2.6, r(), r() * 3, r()); g.box(0, 0, 0, .3 + r() * .4, .2 + r() * .2, .3, .03); g.pop(); } },
  sandbags(g, r) { for (let y = 0; y < 3; y++) for (let i = 0; i < 6 - y; i++) { const a = (i - (5 - y) / 2) * .19; pc(g, ['#b7a06f', '#a8925f', '#c2ac7a'][(i + y) % 3], { rough: 1 }); g.push(Math.sin(a) * 3.6, .16 + y * .27, Math.cos(a) * 3.6 - 3.6, 0, a, 0); g.ball(0, 0, 0, .37, .165, .22, { seg: 9, rows: 5, e: 2.8 }); g.pop(); } },
  hedgehog(g) { pc(g, 'M#6d5a4c', { rough: .7, metal: .5 }); for (const [x, y, z] of [[.6, .78, 0], [-.6, .78, .4], [0, .78, 1.57]]) { g.push(0, .72, 0, y, z, x); g.box(0, 0, 0, .13, 2.0, .13, .015); g.pop(); } },
  deadtree(g) { pc(g, '#453a34', { rough: 1 }); g.tube([[0, -.2, 0], [.1, 1.2, 0], [-.05, 2.3, .1], [.2, 3.4, 0]], [.28, .2, .14, .03], { seg: 7, crease: 25 }); g.tube([[.05, 1.6, 0], [.8, 2.4, .2], [1.0, 3.0, .3]], [.11, .06, .015], { seg: 6 }); g.tube([[0, 2.0, .05], [-.7, 2.6, -.2], [-.9, 3.2, -.2]], [.1, .05, .012], { seg: 6 }); },
  spire(g, r) { pc(g, '#3a3034', { rough: .8 }); g.tube([[0, -.4, 0], [.1, 1.1, 0], [-.05, 2.6, .1], [.15, 4.4, 0]], [1.0, .75, .45, .04], { seg: 7, crease: 20 }); g.tube([[.7, -.3, .4], [.85, 1.0, .5], [.9, 2.0, .5]], [.5, .3, .03], { seg: 6, crease: 20 }); pc(g, 'G#ff6a22'); for (let i = 0; i < 5; i++) g.ball(Math.sin(i * 1.7) * .7, .2 + i * .35, Math.cos(i * 1.7) * .62, .1, .2, .1, { seg: 5, rows: 4 }); },
};
const Sets = {
  oak: [['oak', 34, 1.1, .5, 1], ['rock', 14, .9, 1.0]], pine: [['pine', 46, 1.1, .5, 1], ['rock', 14, .9, 1]], ruins: [['column', 12, .8, .8], ['broken', 9, .9, .9], ['arch', 2, .9, 0], ['cactus', 14, 1, .3, 1], ['drock', 12, 1, 1.4]],
  town: [['wall', 13, 1, 1.4], ['sandbags', 14, 1, .8], ['hedgehog', 14, 1, .6], ['deadtree', 14, 1, .3, 1]], lava: [['spire', 17, 1.1, .9], ['deadtree', 18, 1, .3, 1], ['drock', 8, .8, 1.2]],
};

const SIZE = 252, CELLS = 168, CELL = SIZE / CELLS, NV = CELLS + 1, SP = 1024, SPAN = 180;
export class World {
  constructor(scene, renderer, quality) {
    this.scene = scene; this.renderer = renderer; this.q = quality; this.group = new THREE.Group(); scene.add(this.group); this.h = new Float32Array(NV * NV); this.obstacles = []; this.time = TSL.uniform(0); this.envs = {};
    this.splat = new Uint8Array(SP * SP * 4); this.splatTex = new THREE.DataTexture(this.splat, SP, SP); this.splatTex.magFilter = this.splatTex.minFilter = THREE.LinearFilter; this.splatTex.needsUpdate = true; this.splatDirty = 0; this.splatT = 0;
    this.sun = new THREE.DirectionalLight('#fff', 3); this.sun.castShadow = true; scene.add(this.sun, this.sun.target); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(this.hemi); this.shadowRes(quality);
    this.propMat = propMaterial(); this.setMap(MAPS[0]);
  }
  shadowRes(q) { const s = this.sun.shadow, n = q === 'low' ? 1024 : q === 'high' ? 4096 : 2048; this.sun.castShadow = q !== 'low'; if (s.map) { s.map.dispose(); s.map = null; } s.mapSize.set(n, n); s.bias = -.0006; s.normalBias = .035; s.radius = 2.2; s.camera.near = 10; s.camera.far = 260; }
  height(x, z) { const u = clamp((x + SIZE / 2) / CELL, 0, CELLS - .001), v = clamp((z + SIZE / 2) / CELL, 0, CELLS - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, k = j * NV + i; return a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + NV] - h[k]) * b : h[k + NV + 1] + (h[k + NV] - h[k + NV + 1]) * (1 - a) + (h[k + 1] - h[k + NV + 1]) * (1 - b); }
  setMap(map, seed = 11) {
    this.map = map; const g = this.group; for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose(); } this.obstacles.length = 0; this.splat.fill(0); const r = rng(seed + map.id.length * 77);
    const ph = [r() * 9, r() * 9, r() * 9, r() * 9];
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const x = i * CELL - SIZE / 2, z = j * CELL - SIZE / 2, e = Math.max(Math.abs(x) / 72, Math.abs(z) / 52), out = smooth(1, 2.0, e); this.h[j * NV + i] = map.amp * (Math.sin(x * .055 + ph[0]) * Math.cos(z * .07 + ph[1]) * .6 + Math.sin(x * .13 + z * .09 + ph[2]) * .22 + Math.sin(z * .16 - x * .05 + ph[3]) * .18) + out * (5 + 6 * Math.sin(x * .05 + ph[1]) * Math.sin(z * .055 + ph[2]) + out * 9); }
    this.h0 = this.h.slice(); this.buildTerrain(map); this.buildSky(map); this.buildProps(map, r); if (map.grass) this.buildGrass(map, r); else this.grass = null;
    for (let i = 0; i < (map.scars || 0); i++) this.crater((r() - .5) * 120, (r() - .5) * 78, 1.6 + r() * 2.4, .7);
    const s = this.sun, [c, I, d] = map.sun; s.color.set(c); s.intensity = I; this.sunDir = new THREE.Vector3(...d).normalize(); this.hemi.color.set(map.hemi[0]); this.hemi.groundColor.set(map.hemi[1]); this.hemi.intensity = map.hemi[2];
    this.scene.fog = new THREE.Fog(map.fog, 95, 330); this.scene.environment = this.envs[map.id] ||= makeEnv(this.renderer, map.sky[0], map.sky[1], map.g[0], 10); this.scene.environmentIntensity = .42; this.flush(true); this.splatTex.needsUpdate = true;
  }
  buildTerrain(map) {
    const { texture, positionWorld, vec2, vec3, color, mix, smoothstep, normalWorldGeometry, float, normalView } = TSL, P = new Float32Array(NV * NV * 3), I = [];
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const k = (j * NV + i) * 3; P[k] = i * CELL - SIZE / 2; P[k + 1] = this.h[j * NV + i]; P[k + 2] = j * CELL - SIZE / 2; if (i < CELLS && j < CELLS) { const a = j * NV + i; I.push(a, a + NV, a + 1, a + 1, a + NV, a + NV + 1); } }
    const g = this.tg = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .96, metalness: 0 }), n = noise(), w = positionWorld.xz, big = texture(n, w.mul(.009)).r, mid = texture(n, w.mul(.045)).g, fine = texture(n, w.mul(.31)).b;
    let c = mix(color(map.g[0]), color(map.g[1]), smoothstep(.35, .65, big.mul(.6).add(mid.mul(.4)))); c = mix(c, color(map.g[2]), smoothstep(.56, .70, mid.mul(.65).add(big.mul(.35))).mul(.75)); c = mix(c, color(map.g[2]), smoothstep(.9, .74, normalWorldGeometry.y).mul(.8)); c = c.mul(fine.mul(.28).add(.86));
    const su = w.div(SPAN).add(.5), sp = texture(this.splatTex, su), inside = smoothstep(.5, .49, su.x.sub(.5).abs()).mul(smoothstep(.5, .49, su.y.sub(.5).abs())), nn = mid.mul(.7).add(fine.mul(.75)).add(.25);
    c = mix(c, color(map.g[2]).mul(.62), sp.b.mul(inside).mul(.85)); c = mix(c, color(map.g[2]).mul(.2).add(.012), smoothstep(.1, .8, sp.r.mul(nn)).mul(inside).mul(.85)); c = mix(c, vec3(.15, .008, .008), smoothstep(.2, .42, sp.g.mul(nn)).mul(inside).mul(.8));
    m.colorNode = c; if (map.lava) { const v = texture(n, w.mul(.022)).a, crack = smoothstep(.022, .0, v.sub(.5).abs()), far = smoothstep(26, 46, w.y.abs()).add(smoothstep(50, 70, w.x.abs())).min(1); m.emissiveNode = mix(vec3(1.0, .12, .01), vec3(1.6, .75, .12), crack).mul(crack).mul(far.mul(2.2).add(.12)).add(vec3(1, .16, .02).mul(sp.r.mul(inside)).mul(.06)); }
    const t = this.terrain = new THREE.Mesh(g, m); t.receiveShadow = true; t.frustumCulled = false; this.group.add(t);
    // hills on the horizon
    const hg = new Geo(), rr = rng(5); for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 30; i++) { const a = i / 30 * TAU + rr() * .1, R = 165 + ring * 75 + rr() * 25, H = (18 + rr() * 26) * (1 + ring * .75) * (map.id === 'desert' ? .6 : 1); pc(hg, map.hills, { rough: 1 }); hg.push(Math.cos(a) * R, -4, Math.sin(a) * R, 0, rr() * 6, 0); if (map.id === 'desert') hg.lathe([[34, 0], [27, H * .55], [22, H * .6], [20, H], [.1, H * 1.02]], 9, { crease: 20 }); else hg.lathe([[42 + rr() * 14, 0], [24, H * .5], [9, H * .87], [.1, H]], 8, { crease: 20 }); hg.pop(); }
    const hm = new THREE.Mesh(hg.build(), this.propMat); hm.frustumCulled = false; this.group.add(hm);
  }
  buildSky(map) {
    const { positionLocal, normalize, color, mix, smoothstep, texture, vec2, vec3, dot, float, max } = TSL, m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }), d = normalize(positionLocal), s = new THREE.Vector3(...map.sun[2]).normalize(), sd = max(dot(d, vec3(s.x, s.y, s.z)), 0);
    let c = mix(color(map.sky[1]), color(map.sky[0]), smoothstep(-.02, .55, d.y).pow(.75)); const uv = d.xz.div(max(d.y, .02).add(.12)).mul(.1).add(vec2(this.time.mul(.0012), 0)), n = texture(noise(), uv).r.mul(.65).add(texture(noise(), uv.mul(2.7)).g.mul(.35)), cl = smoothstep(.52, .72, n).mul(smoothstep(.03, .2, d.y));
    c = mix(c, mix(color(map.sky[1]), vec3(1), .65).mul(map.lava ? .45 : 1.05), cl.mul(.8)); c = c.add(color(map.sun[0]).mul(sd.pow(500).mul(12).add(sd.pow(12).mul(.22)))); c = mix(c, color(map.fog), smoothstep(.1, -.02, d.y)); m.colorNode = c;
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), m); sky.frustumCulled = false; sky.renderOrder = -10; this.group.add(sky);
  }
  buildProps(map, r) {
    this.props = [];
    for (const [k, n, sc, rad, tree] of Sets[map.props]) {
      const g = new Geo(); Props[k](g, r); const mesh = new THREE.InstancedMesh(g.build(), this.propMat, n * 2); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; let c = 0; const M = new THREE.Matrix4();
      for (let i = 0; i < n * 2; i++) {
        const inner = i < n * (tree ? .16 : .3); let x, z, tries = 0; do { if (inner) { x = (r() - .5) * 110; z = (r() - .5) * 74; } else { const a = r() * TAU, R = 1 + r() * .75; x = Math.cos(a) * 72 * R; z = Math.sin(a) * 50 * R; } } while (++tries < 30 && (this.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < 4.5) || (inner && Math.abs(x) < 6) || (!inner && z > 0 && z < 70 && Math.abs(x) < 70 && k !== 'rock' && r() < .8)));
        const s = sc * (.8 + r() * .5), rot = k === 'sandbags' ? (x > 0 ? 1 : -1) * Math.PI / 2 : k === 'wall' ? Math.round(r() * 4) * Math.PI / 2 + r() * .1 : r() * TAU, p = { mesh, i: c, x, z, y: this.height(x, z), s, rot, tree: !!tree, fall: 0, fv: 0, dead: false, dir: 0, r: rad * s, hp: tree ? 60 : 400 };
        if (rad) { p.ob = { x, z, r: rad * s, p }; this.obstacles.push(p.ob); if (k === 'wall') { p.ob.r = 1.0; const cs = Math.cos(rot), sn = Math.sin(rot); for (const o of [-1.9, 1.9]) this.obstacles.push({ x: x + cs * o, z: z - sn * o, r: .9 }); } }
        this.props.push(p); this.place(p, M); c++;
      }
      mesh.count = c; this.group.add(mesh);
    }
  }
  place(p, M = new THREE.Matrix4()) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)); if (p.fall) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(p.dir), 0, -Math.sin(p.dir)), p.fall)); M.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s, p.s)); p.mesh.setMatrixAt(p.i, M); p.mesh.instanceMatrix.needsUpdate = true; }
  buildGrass(map, r) {
    const { attribute, positionGeometry, vec3, sin, cos, color, mix, varying, texture, cameraViewMatrix, vec4, normalize } = TSL, N = Math.round((this.q === 'low' ? 5000 : this.q === 'high' ? 26000 : 15000) * (map.sparse ? .3 : 1)), g = new THREE.BufferGeometry(), P = [], I = [];
    for (let b = 0; b < 5; b++) { const a = b * 1.26, ox = Math.cos(a) * .11, oz = Math.sin(a) * .11, h = .3 + (b % 3) * .09, w = .032, lx = Math.cos(a + 1) * .1, lz = Math.sin(a + 1) * .1, cx = Math.cos(a + 1.5) * w, cz = Math.sin(a + 1.5) * w, k = P.length / 3; P.push(ox - cx, 0, oz - cz, ox + cx, 0, oz + cz, ox + lx * .4 - cx * .7, h * .55, oz + lz * .4 - cz * .7, ox + lx * .4 + cx * .7, h * .55, oz + lz * .4 + cz * .7, ox + lx, h, oz + lz); I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const D = new Float32Array(N * 4), S = new Float32Array(N * 2); let c = 0; const nd = noise().image.data;
    for (let i = 0; i < N * 3 && c < N; i++) { const x = (r() - .5) * 150, z = (r() - .5) * 104, u = ((x * .045 * 256 | 0) & 255), v = ((z * .045 * 256 | 0) & 255); if (nd[(v * 256 + u) * 4 + 1] / 255 > .56) continue; D.set([x, this.height(x, z) - .03, z, .75 + r() * .8], c * 4); S.set([r() * TAU, r()], c * 2); c++; }
    this.gA = new THREE.InstancedBufferAttribute(D, 4); g.setAttribute('gA', this.gA); g.setAttribute('gB', new THREE.InstancedBufferAttribute(S, 2)); const a = attribute('gA', 'vec4'), b = attribute('gB', 'vec2'), p = positionGeometry, cs = cos(b.x), sn = sin(b.x), m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: .9 });
    const wind = sin(this.time.mul(1.7).add(a.x.mul(.22)).add(a.z.mul(.17))).mul(.5).add(sin(this.time.mul(3.9).add(a.x.mul(.9))).mul(.2)).mul(p.y).mul(.32);
    m.positionNode = vec3(p.x.mul(cs).add(p.z.mul(sn)), p.y, p.z.mul(cs).sub(p.x.mul(sn))).mul(a.w).add(vec3(wind, 0, wind.mul(.4))).add(a.xyz); m.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz); m.colorNode = mix(color(map.grass[0]), color(map.grass[1]), varying(p.y.mul(2.2)).mul(varying(b.y).mul(.6).add(.55))).mul(varying(p.y.mul(1.5).add(.55)));
    const mesh = this.grass = new THREE.Mesh(g, m); mesh.count = c; mesh.frustumCulled = false; mesh.receiveShadow = true; this.group.add(mesh);
  }
  // ---- destruction ----
  stamp(x, z, r, ch, amt, hard = 0) { const cx = (x / SPAN + .5) * SP, cz = (z / SPAN + .5) * SP, R = r / SPAN * SP, a = Math.max(0, cx - R | 0), b = Math.min(SP - 1, cx + R | 0), c = Math.max(0, cz - R | 0), d = Math.min(SP - 1, cz + R | 0), S = this.splat; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const q = Math.hypot(i - cx, j - cz) / R; if (q >= 1) continue; const k = (j * SP + i) * 4 + ch, v = (1 - q * q) * amt * 255; if (hard) { if (v > S[k]) S[k] = v; } else S[k] = Math.min(255, S[k] + v); } this.splatDirty = 1; }
  crater(x, z, r, depth = 1) {
    const R = r * 1.35, a = Math.max(1, Math.floor((x - R + SIZE / 2) / CELL)), b = Math.min(CELLS - 1, Math.ceil((x + R + SIZE / 2) / CELL)), c = Math.max(1, Math.floor((z - R + SIZE / 2) / CELL)), d = Math.min(CELLS - 1, Math.ceil((z + R + SIZE / 2) / CELL)), pos = this.tg.attributes.position, nor = this.tg.attributes.normal;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const q = Math.hypot(i * CELL - SIZE / 2 - x, j * CELL - SIZE / 2 - z) / r; if (q > 1.35) continue; const k = j * NV + i, dig = q < .85 ? -(1 - (q / .85) ** 2) * depth * r * .21 : Math.sin((q - .85) / .5 * Math.PI) * depth * r * .045; this.h[k] = Math.max(this.h[k] + dig, this.h0[k] - 1.7); pos.array[k * 3 + 1] = this.h[k]; }
    for (let j = c - 1; j <= d + 1; j++) for (let i = a - 1; i <= b + 1; i++) { if (i < 1 || j < 1 || i >= CELLS || j >= CELLS) continue; const k = j * NV + i, dx = this.h[k - 1] - this.h[k + 1], dz = this.h[k - NV] - this.h[k + NV], l = Math.hypot(dx, dz, 2 * CELL); nor.array[k * 3] = dx / l; nor.array[k * 3 + 1] = 2 * CELL / l; nor.array[k * 3 + 2] = dz / l; }
    this.geoDirty = true; this.stamp(x, z, r * 1.5, 0, depth * .95);
    if (this.grass) { const A = this.gA.array; for (let i = 0; i < A.length; i += 4) { const q = Math.hypot(A[i] - x, A[i + 2] - z); if (q < r) { A[i + 3] = 0; this.grassDirty = true; } else if (q < R) A[i + 1] = this.height(A[i], A[i + 2]) - .03; } }
  }
  blast(x, z, r, power = 60) { for (const p of this.props) { if (!p.tree || p.dead) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r + .6) { p.hp -= power * (1 - d / (r + 1)); if (p.hp <= 0) this.fell(p, Math.atan2(p.x - x, p.z - z)); } } }
  fell(p, dir) { if (p.dead) return; p.dead = true; p.dir = dir; p.fv = .9; const i = this.obstacles.indexOf(p.ob); if (i >= 0) this.obstacles.splice(i, 1); this.onFell?.(p); }
  flush(now) { if (this.geoDirty) { this.tg.attributes.position.needsUpdate = this.tg.attributes.normal.needsUpdate = true; this.geoDirty = false; } if (this.grassDirty) { this.gA.needsUpdate = true; this.grassDirty = false; } if (this.splatDirty && (now || this.splatT <= 0)) { this.splatTex.needsUpdate = true; this.splatDirty = 0; this.splatT = .15; } }
  update(dt, focus, dist) {
    this.time.value += dt; this.splatT -= dt; this.flush(false); for (const p of this.props) if (p.dead && p.fall < 1.5) { p.fv += Math.sin(p.fall + .15) * 4.2 * dt; p.fall += p.fv * dt; if (p.fall >= 1.5) { p.fall = 1.5; this.onThud?.(p); } this.place(p); }
    // shadow frustum follows the camera focus, snapped to texels
    const s = this.sun, R = clamp(dist * .95, 22, 85), c = s.shadow.camera; if (Math.abs((this.sR || 0) - R) > R * .1) { this.sR = R; c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); } const t = 2 * this.sR / s.shadow.mapSize.x * 4, fx = Math.round(focus.x / t) * t, fz = Math.round(focus.z / t) * t; s.target.position.set(fx, 0, fz); s.position.set(fx, 0, fz).addScaledVector(this.sunDir, 130); s.target.updateMatrixWorld();
  }
}
