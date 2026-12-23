// Skeletons. Every body is an ACTIVE RAGDOLL: joints are particles pulled by
// springs towards an animated pose while the unit lives, and released when it
// dies or gets knocked down. Bone matrices are derived from the particles and
// uploaded in one float texture that the vertex shader skins from.
import * as THREE from '../vendor/three.js';
import { clamp, lerp, smooth, TAU } from './geo.js';
import { J } from './human.js';
import { horseJ, elephantJ } from './machines.js';
import { GearInfo } from './gear.js';

const { TSL } = THREE;
export const BONES = 30, STRIDE = 92, PER_ROW = 11, CAP = 2310; // slots; the texture starts at a third of this and grows on demand
const W = STRIDE * PER_ROW, CAP0 = 770;

// ---- particle layout ----
export const P = { pelvis: 0, chest: 1, head: 2, shL: 3, shR: 4, elL: 5, elR: 6, haL: 7, haR: 8, hipL: 9, hipR: 10, knL: 11, knR: 12, ftL: 13, ftR: 14, grip: 15, tip: 16, ogrip: 17, otip: 18, cape: 19, F: 20, R: 21, N: 22, H: 23, kn: 24, hf: 28, tail: 32, trunk: 33 };
export const NP = 34;
const REST = [J.pelvis, J.chest, J.head, J.shL, J.shR, J.elL, J.elR, J.haL, J.haR, J.hipL, J.hipR, J.knL, J.knR, J.ftL, J.ftR];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const WL = .7; // weapon particle spacing
// distance constraints [a, b, length, minOnly]
const HC = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [0, 9], [0, 10], [9, 10], [3, 9], [4, 10], [3, 10], [4, 9], [2, 3], [2, 4], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14]]
  .map(([a, b]) => [a, b, dist(REST[a], REST[b]), 0]);
HC.push([2, 0, .62, 1], [13, 0, .4, 1], [14, 0, .4, 1], [11, 12, .16, 1], [13, 14, .14, 1], [7, 0, .2, 1], [8, 0, .2, 1], [5, 0, .3, 1], [6, 0, .3, 1], [11, 1, .5, 1], [12, 1, .5, 1]);
const LA1 = dist(J.shL, J.elL), LA2 = dist(J.elL, J.haL), LL1 = dist(J.hipL, J.knL), LL2 = dist(J.knL, J.ftL);
const quadRest = j => {
  const r = []; r[20] = j.F; r[21] = j.R; r[22] = j.N; r[23] = j.H; r[32] = j.tailE; r[33] = j.trunkE;
  for (let k = 0; k < 4; k++) { const s = k % 2 ? -1 : 1, b = k > 1; r[24 + k] = [s * j.hx, j.ky, (b ? j.hzB + j.kB : j.hzF + j.kF)]; r[28 + k] = [s * j.hx, j.fy, b ? j.hzB : j.hzF]; }
  const c = [[20, 21], [20, 22], [22, 23], [21, 22], [20, 23], [20, 32], [23, 33]].map(([a, b]) => [a, b, dist(r[a], r[b]), 0]);
  for (let k = 0; k < 4; k++) { const b = k > 1 ? 21 : 20; c.push([b, 24 + k, dist(r[b], r[24 + k]), 0], [24 + k, 28 + k, dist(r[24 + k], r[28 + k]), 0], [k > 1 ? 20 : 21, 24 + k, dist(r[k > 1 ? 20 : 21], r[24 + k]), 0]); }
  c.push([24, 25, j.hx * 2, 0], [26, 27, j.hx * 2, 0], [28, 29, j.hx * 1.5, 1], [30, 31, j.hx * 1.5, 1]);
  return { j, rest: r, c, l1: dist([j.hx, j.hy, j.hzF], r[24]), l2: dist(r[24], r[28]) };
};
export const Quads = { horse: quadRest(horseJ), elephant: quadRest(elephantJ) };

// ---- small matrix helpers (3x3 row-major in Float64Array) ----
const M9 = () => new Float64Array(9);
const I9 = Float64Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]);
const Ryaw = (o, a) => { const c = Math.cos(a), s = Math.sin(a); o[0] = c; o[1] = 0; o[2] = s; o[3] = 0; o[4] = 1; o[5] = 0; o[6] = -s; o[7] = 0; o[8] = c; return o; };
const Rpit = (o, a) => { const c = Math.cos(a), s = Math.sin(a); o[0] = 1; o[1] = o[2] = o[3] = 0; o[4] = c; o[5] = -s; o[6] = 0; o[7] = s; o[8] = c; return o; };
const mul = (o, a, b) => { for (let r = 0; r < 3; r++) { const x = a[r * 3], y = a[r * 3 + 1], z = a[r * 3 + 2]; for (let c = 0; c < 3; c++) o[r * 3 + c] = x * b[c] + y * b[3 + c] + z * b[6 + c]; } return o; };
// frame with column y = given direction and x as close as possible to xr
function frameYX(o, yx, yy, yz, xx, xy, xz) {
  let l = Math.hypot(yx, yy, yz) || 1; yx /= l; yy /= l; yz /= l;
  let zx = xy * yz - xz * yy, zy = xz * yx - xx * yz, zz = xx * yy - xy * yx; l = Math.hypot(zx, zy, zz);
  if (l < 1e-5) { zx = 0; zy = 0; zz = 1; l = 1; } zx /= l; zy /= l; zz /= l;
  xx = yy * zz - yz * zy; xy = yz * zx - yx * zz; xz = yx * zy - yy * zx;
  o[0] = xx; o[1] = yx; o[2] = zx; o[3] = xy; o[4] = yy; o[5] = zy; o[6] = xz; o[7] = yz; o[8] = zz; return o;
}
// R = minimalRotation(parent * d0 -> d) * parent
const tmpA = M9();
function swing(o, par, d0, dx, dy, dz) {
  const ax = par[0] * d0[0] + par[1] * d0[1] + par[2] * d0[2], ay = par[3] * d0[0] + par[4] * d0[1] + par[5] * d0[2], az = par[6] * d0[0] + par[7] * d0[1] + par[8] * d0[2];
  const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  const c = ax * dx + ay * dy + az * dz; let vx = ay * dz - az * dy, vy = az * dx - ax * dz, vz = ax * dy - ay * dx;
  if (c < -.9995) { o.set(par); return o; }
  const k = 1 / (1 + c), m = tmpA;
  m[0] = vx * vx * k + c; m[1] = vx * vy * k - vz; m[2] = vx * vz * k + vy; m[3] = vx * vy * k + vz; m[4] = vy * vy * k + c; m[5] = vy * vz * k - vx; m[6] = vx * vz * k - vy; m[7] = vy * vz * k + vx; m[8] = vz * vz * k + c;
  return mul(o, m, par);
}
const unit = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; return d.map(v => v / l); };
const D = { uaL: unit(J.shL, J.elL), uaR: unit(J.shR, J.elR), faL: unit(J.elL, J.haL), faR: unit(J.elR, J.haR), thL: unit(J.hipL, J.knL), thR: unit(J.hipR, J.knR), snL: unit(J.knL, J.ftL), snR: unit(J.knR, J.ftR), cape: unit(J.cape0, J.cape), z: [0, 0, 1] };

// ------------------------------------------------------------ GPU side ----
export class UnitRenderer {
  constructor(scene, { shadows = true } = {}) {
    this.scene = scene; this.shadows = shadows;
    this.free = []; this.cap = 0; this.grow(CAP0); this.lodDist = 30;
    this.batches = new Map(); this.mat = this.material(); this.dirty = true;
  }
  grow(n) {
    const old = this.data; this.data = new Float32Array(W * (n / PER_ROW) * 4); if (old) this.data.set(old);
    this.tex?.dispose(); this.tex = new THREE.DataTexture(this.data, W, n / PER_ROW, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const add = []; for (let i = n - 1; i >= this.cap; i--) add.push(i); this.free = add.concat(this.free); this.cap = n;
    if (this.mat) { this.mat.dispose(); this.mat = this.material(); for (const b of this.batches.values()) for (const t of b.tiers) t.mesh.material = this.mat; }
  }
  material() {
    const { Fn, attribute, textureLoad, ivec2, int, float, vec3, vec4, mix, dot, positionGeometry, normalGeometry, varyingProperty, cameraViewMatrix, normalize, fract, step, smoothstep, cameraPosition, positionWorld, max } = TSL;
    const m = new THREE.MeshStandardNodeMaterial();
    const vN = varyingProperty('vec3', 'vUnitN'), v0 = varyingProperty('vec4', 'vUnit0'), v1 = varyingProperty('vec4', 'vUnit1');
    const tex = this.tex;
    m.positionNode = Fn(() => {
      const slot = int(attribute('iSlot', 'float').add(.5)), sk = attribute('skin', 'vec3');
      const x0 = slot.mod(int(PER_ROW)).mul(int(STRIDE)).toVar(), y0 = slot.div(int(PER_ROW)).toVar();
      const f = i => textureLoad(tex, ivec2(x0.add(i), y0));
      const a = int(sk.x.add(.5)).mul(3).toVar(), b = int(sk.y.add(.5)).mul(3).toVar();
      const r0 = mix(f(a), f(b), sk.z).toVar(), r1 = mix(f(a.add(1)), f(b.add(1)), sk.z).toVar(), r2 = mix(f(a.add(2)), f(b.add(2)), sk.z).toVar();
      const p = vec4(positionGeometry, 1), n = normalGeometry;
      vN.assign(normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)).add(vec3(0, 1e-6, 0))));
      v0.assign(f(int(90))); v1.assign(f(int(91)));
      return vec3(dot(r0, p), dot(r1, p), dot(r2, p));
    })();
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(vN, 0)).xyz);
    const aux = attribute('aux', 'vec4'), col = attribute('color', 'vec3');
    const isTread = step(9.5, aux.w), tr = fract(aux.w.add(v1.y).mul(5.5)), link = smoothstep(.12, .2, tr).mul(smoothstep(.95, .86, tr));
    const base = mix(col, col.mul(v0.xyz), aux.x);
    const tc = mix(vec3(.012), vec3(.085, .083, .08), link);
    const burnt = mix(mix(base, tc, isTread), vec3(.022, .019, .017), v1.x);
    m.colorNode = mix(burnt, vec3(1, .95, .9), v0.w.mul(.5));
    m.roughnessNode = mix(aux.y, float(.95), v1.x);
    m.metalnessNode = aux.z.mul(float(1).sub(v1.x));
    const view = normalize(cameraPosition.sub(positionWorld)), rim = float(1).sub(max(dot(view, vN), 0)).pow(3.5).mul(vN.y.mul(.5).add(.6));
    m.emissiveNode = col.mul(aux.w.mul(float(1).sub(isTread)).mul(1.7)).mul(float(1).sub(v1.x)).add(burnt.mul(rim).mul(.45)).add(vec3(1, .22, .03).mul(v1.z)).add(vec3(1, .8, .6).mul(v0.w.mul(.22)));
    return m;
  }
  batch(type) { // two tiers per unit type: full detail, and a light one for the distance
    let b = this.batches.get(type.id); if (b) return b; b = { units: [], tiers: [] }; this.batches.set(type.id, b);
    for (const lod of [false, true]) {
      const mesh = new THREE.Mesh(type.geometry(lod), this.mat); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = this.shadows; mesh.count = 0; mesh.visible = false;
      const t = { mesh, cap: 0, n: 0, attr: null }; this.resize(t, 16); this.scene.add(mesh); b.tiers.push(t);
    }
    return b;
  }
  resize(t, n) { // a new geometry object, because a live buffer cannot change length
    const o = t.mesh.geometry, g = new THREE.BufferGeometry(); for (const k in o.attributes) if (k !== 'iSlot') g.setAttribute(k, o.attributes[k]); g.setIndex(o.index); g.boundingSphere = o.boundingSphere;
    const old = t.attr?.array; g.setAttribute('iSlot', t.attr = new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); if (old) t.attr.array.set(old); t.cap = n; t.mesh.geometry = g;
  }
  add(u) {
    if (!this.free.length) { if (this.cap >= CAP) return false; this.grow(CAP); } u.slot = this.free.pop(); const b = this.batch(u.type); b.units.push(u); u.batch = b;
    this.data.fill(0, this.off(u.slot), this.off(u.slot) + STRIDE * 4); return true;
  }
  remove(u) { if (u.slot < 0) return; const l = u.batch.units, i = l.indexOf(u); if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } this.free.push(u.slot); u.slot = -1; }
  off(slot) { return ((slot / PER_ROW | 0) * W + (slot % PER_ROW) * STRIDE) * 4; }
  sync(eye) {
    const L = this.lodDist;
    for (const b of this.batches.values()) {
      const [A, B] = b.tiers; A.n = B.n = 0;
      for (const u of b.units) { let t = A; if (eye) { const dx = u.x - eye.x, dy = u.y - eye.y, dz = u.z - eye.z, d = L * Math.sqrt(u.s) * (u.type.human && !u.type.machine ? 1 : 1.7); if (dx * dx + dy * dy + dz * dz > d * d) t = B; } if (t.n >= t.cap) this.resize(t, t.cap * 2); t.attr.array[t.n++] = u.slot; }
      for (const t of b.tiers) { if (t.n) t.attr.needsUpdate = true; t.mesh.count = t.n; t.mesh.visible = t.n > 0; }
    }
    this.tex.needsUpdate = true;
  }
}
// Moves an already written body without re-posing it (crowd updates).
export function shiftBones(R, u, dx, dy, dz) { const D = R.data, o = R.off(u.slot); for (let b = 0; b < BONES; b++) { const k = o + b * 12; D[k + 3] += dx; D[k + 7] += dy; D[k + 11] += dz; } }

// ------------------------------------------------------------- posing -----
const key = (a, ks) => { // ks: [t, x, y, z, dx, dy, dz] keyframes, eased
  let i = 0; while (i < ks.length - 2 && a > ks[i + 1][0]) i++; const p = ks[i], q = ks[i + 1], t = smooth(p[0], q[0], a), o = K; for (let k = 0; k < 6; k++) o[k] = lerp(p[k + 1], q[k + 1], t); return o;
}; const K = new Float64Array(6);
const SWING = {
  chop: [[0, -.33, -.30, .24, 0, .75, .6], [.38, -.36, .26, -.14, .1, .8, -.6], [.6, .0, -.10, .56, .2, -.3, .95], [.72, .04, -.26, .46, .3, -.6, .8], [1, -.33, -.30, .24, 0, .75, .6]],
  slash: [[0, -.33, -.30, .24, 0, .75, .6], [.38, -.56, .04, -.08, -.85, .3, -.35], [.6, .12, -.04, .52, .75, .05, .7], [.72, .2, -.12, .36, .95, .05, .2], [1, -.33, -.30, .24, 0, .75, .6]],
  stab: [[0, -.30, -.26, .16, .05, .15, 1], [.35, -.36, -.12, -.24, .05, .06, 1], [.55, -.08, -.04, .56, 0, 0, 1], [.68, -.08, -.06, .5, 0, 0, 1], [1, -.30, -.26, .16, .05, .15, 1]],
  heavy: [[0, -.16, -.26, .30, .3, .82, .35], [.45, -.12, .44, -.06, .05, .35, -.95], [.62, -.02, -.14, .52, 0, -.4, .92], [.76, 0, -.28, .42, 0, -.65, .75], [1, -.16, -.26, .30, .3, .82, .35]],
  sweep: [[0, -.16, -.26, .30, .3, .82, .35], [.42, -.42, -.02, .02, -.9, .35, -.3], [.62, .06, -.12, .5, .6, -.05, .8], [.76, .22, -.14, .32, .97, .05, .1], [1, -.16, -.26, .30, .3, .82, .35]],
  thrust: [[0, -.24, -.24, .02, .1, .12, 1], [.36, -.30, -.12, -.24, .06, .05, 1], [.55, -.12, -.06, .42, 0, 0, 1], [.7, -.12, -.08, .38, 0, 0, 1], [1, -.24, -.24, .02, .1, .12, 1]],
  throw: [[0, -.36, -.16, .12, 0, .3, 1], [.4, -.38, .36, -.30, 0, .35, .95], [.55, -.12, .30, .46, 0, .0, 1], [.7, .02, -.10, .46, 0, -.5, .8], [1, -.36, -.16, .12, 0, .3, 1]],
  punch: [[0, -.24, -.10, .28, 0, 0, 1], [.35, -.30, -.12, -.10, 0, 0, 1], [.55, -.02, .06, .54, 0, 0, 1], [1, -.24, -.10, .28, 0, 0, 1]],
  smash: [[0, -.38, -.34, .20, -.1, .1, .9], [.45, -.30, .50, -.10, 0, .6, -.75], [.62, -.06, -.36, .56, 0, -.7, .75], [.78, -.04, -.44, .5, 0, -.8, .6], [1, -.38, -.34, .20, -.1, .1, .9]],
  cast: [[0, -.32, -.18, .26, -.05, 1, .15], [.45, -.30, .22, .02, 0, .95, -.3], [.6, -.12, .16, .50, 0, .35, .95], [.8, -.14, .10, .46, 0, .5, .85], [1, -.32, -.18, .26, -.05, 1, .15]],
};
let U, T, S, cy, sy, ox, oy, oz; // current unit context
const set = (i, x, y, z) => { T[i * 3] = ox + (x * cy + z * sy) * S; T[i * 3 + 1] = oy + y * S; T[i * 3 + 2] = oz + (-x * sy + z * cy) * S; };
// two-bone IK in local space -> writes mid joint and (reachable) end joint
function ik(mid, end, ax, ay, az, ex, ey, ez, l1, l2, px, py, pz) {
  let dx = ex - ax, dy = ey - ay, dz = ez - az, d = Math.hypot(dx, dy, dz) || 1e-4; const mx = (l1 + l2) * .985; dx /= d; dy /= d; dz /= d;
  if (d > mx) { d = mx; ex = ax + dx * d; ey = ay + dy * d; ez = az + dz * d; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const l = Math.hypot(px, py, pz) || 1;
  set(mid, ax + dx * a + px / l * h, ay + dy * a + py / l * h, az + dz * a + pz / l * h); set(end, ex, ey, ez);
}

export function poseHuman(u, dt) {
  U = u; T = u.T; S = u.s; cy = Math.cos(u.yaw); sy = Math.sin(u.yaw); ox = u.x; oy = u.y; oz = u.z;
  const ty = u.type, st = ty.style, mount = ty.mount, a = u.atk, t = u.t + u.seed * 9;
  const lvx = (u.vx * cy - u.vz * sy) / S, lvz = (u.vx * sy + u.vz * cy) / S, sp = Math.hypot(lvx, lvz), run = clamp(sp / 5), dx = sp > .1 ? lvx / sp : 0, dz = sp > .1 ? lvz / sp : 1;
  const step = sp < .15 ? 0 : .34 + .15 * Math.min(sp, 6); if (!mount) u.phase += sp * dt / Math.max(step, .3) * Math.PI * .92;
  const ph = u.phase, sn = Math.sin(ph), cs = Math.cos(ph), cheer = u.cheer || 0;
  let px = 0, py = .895 - .04 * run - .012 * Math.sin(t * 2.2) + Math.abs(sn) * .06 * run, pz = 0;
  if (cheer) py += Math.max(0, Math.sin(t * 7)) * .22 * cheer;
  if (u.brace) py -= .10 * u.brace;
  let lean = .05 + .20 * run + (st === 'zombie' ? .2 : 0), roll = cs * .05 * run, twist = -sn * .22 * run * (mount ? 0 : 1);
  if (mount) { const M = u.seat; px = M[0]; py = M[1]; pz = M[2]; lean = .08 + run * .1; }
  if (st === 'crew' && !mount) { px = u.seat[0]; pz = u.seat[2]; lean += .12; }
  const fx = px, fz = pz;
  // attack body english
  const wind = a >= 0 ? smooth(0, .4, a) * (1 - smooth(.42, .6, a)) : 0, hit = a >= 0 ? smooth(.42, .6, a) * (1 - smooth(.7, 1, a)) : 0;
  const melee = st === 'sword' || st === 'twohand' || st === 'spear' || st === 'throw' || st === 'dual' || st === 'fist' || st === 'zombie' || st === 'smash' || st === 'staff';
  if (melee) { twist += .55 * wind - .5 * hit; lean += -.16 * wind + .26 * hit; if (!mount) { pz += hit * .12; py -= hit * .06; } }
  const aiming = st === 'rifle' || st === 'bow' || st === 'hip' || st === 'shoulder' || st === 'pistol';
  const aim = aiming ? u.aimT : 0; if (st === 'bow') twist += -.95 * aim; else if (st === 'rifle' || st === 'shoulder') twist += .42 * aim - .1; else if (st === 'pistol') twist += .3 * aim;
  lean -= u.recoil * .22;
  const cl = Math.cos(lean), sl = Math.sin(lean), hx = px + dx * sl * .40 + roll * .3, hy = py + .40 * cl, hz = pz + (dz * .5 + .5) * sl * .40;
  set(0, px, py, pz); set(1, hx, hy, hz);
  const pit = clamp(u.pitch, -1.2, 1.2), cp = Math.cos(pit), spt = Math.sin(pit);
  set(2, hx + dx * sl * .1, hy + .355, hz + sl * .12 + .01);
  const c2 = Math.cos(twist), s2 = Math.sin(twist);
  const sh = s => [hx + s * .225 * c2, hy + .06 + s * roll, hz - s * .225 * s2]; const SL = sh(1), SR = sh(-1); set(3, ...SL); set(4, ...SR);
  // ---- legs ----
  const hipTw = -twist * .35, ch = Math.cos(hipTw), shh = Math.sin(hipTw);
  for (let i = 0; i < 2; i++) {
    const s = i ? -1 : 1, q = ph + (i ? Math.PI : 0), hX = px + s * .105 * ch, hY = py - .04, hZ = pz - s * .105 * shh; set(9 + i, hX, hY, hZ);
    if (mount && ty.mount.kind !== 'machine') { const m = ty.mount.astride; ik(11 + i, 13 + i, hX, hY, hZ, px + s * (.30 * m), hY - .60 + (m > 1.3 ? .12 : 0), pz + .10, LL1, LL2, s * .6, .2, 1); u.footP[i] = .1; continue; }
    if (mount) { ik(11 + i, 13 + i, hX, hY, hZ, px + s * .16, py - .82, pz + s * .1, LL1, LL2, 0, 0, 1); u.footP[i] = 0; continue; }
    const l = Math.max(0, -Math.sin(q)), z = Math.cos(q) * step * .5, still = 1 - Math.min(1, step * 3);
    const stz = still * (s > 0 ? .13 : -.11) * (aiming || melee ? 1.3 : .4), lift = l * (.07 + .22 * run) + (cheer ? Math.max(0, Math.sin(t * 7)) * .22 * cheer : 0);
    const gx = fx + s * (.135 + still * .045) + dx * z, gz = fz + dz * z + stz + hit * (s > 0 ? .18 : -.04);
    ik(11 + i, 13 + i, hX, hY, hZ, gx, .09 + lift, gz, LL1, LL2, s * .16, .05, 1); u.footP[i] = l * .55 * run + (Math.cos(q) > .6 && run > .2 ? -.35 * run : 0) + (Math.sin(q) > .3 && Math.cos(q) < -.3 ? .5 * run : 0);
  }
  // ---- arms ----
  let gx, gy, gz, dX = 0, dY = 0, dZ = 1, two = false, lh = null, rh = null, oD = null; const off = ty.off, gi = GearInfo[ty.weapon] || {};
  const swingArm = (s, k = 1) => { const w = (s > 0 ? -sn : sn) * (.10 + .24 * run) * Math.min(1, sp); return [hx + s * (.31 + .03 * run), hy - .36 + run * .13 + Math.abs(w) * .1, hz + .05 + w * k + run * .1]; };
  if (cheer > .5) { const w = Math.sin(t * 9) * .1; gx = hx - .28; gy = hy + .58 + w; gz = hz + .1; dY = 1; dZ = .15; rh = 1; if (!off || !ty.offShield) lh = [hx + .28, hy + .56 - w, hz + .1]; else { lh = [hx + .3, hy + .4, hz + .2]; oD = [0, .3, 1]; } }
  else if (st === 'sword' || st === 'dual' || st === 'fist' || st === 'zombie' || st === 'throw' || st === 'smash' || st === 'staff') {
    const set1 = st === 'throw' ? SWING.throw : st === 'fist' ? SWING.punch : st === 'smash' || st === 'zombie' ? SWING.smash : st === 'staff' ? SWING.cast : ty.stab ? SWING.stab : u.swing & 1 ? SWING.slash : SWING.chop;
    const mir = (st === 'dual' || st === 'fist') && u.swing % 2 === 1, k = key(a < 0 || mir ? 0 : a, set1), w = st === 'staff' ? 0 : (sn * .08) * Math.min(1, sp);
    gx = hx + k[0]; gy = hy + k[1] + hit * spt * .4; gz = hz + k[2] + (a < 0 ? w : 0); dX = k[3]; dY = k[4] + hit * spt; dZ = k[5];
    if (st === 'throw' && a < 0 && !off) { gy += .02; }
    if (st === 'zombie' && a < 0) { gx = hx - .2; gy = hy + .02 + Math.sin(t * 3) * .05; gz = hz + .46; }
    if (st === 'dual' || st === 'fist' || st === 'zombie' || st === 'smash') { const k2 = key(a < 0 || (!mir && (st === 'dual' || st === 'fist')) ? 0 : a, set1); lh = [hx - k2[0], hy + k2[1] + hit * spt * .4, hz + k2[2] - (a < 0 ? w : 0)]; oD = [-k2[3], k2[4], k2[5]]; if (st === 'zombie' && a < 0) lh = [hx + .2, hy + .04 - Math.sin(t * 3 + 1) * .05, hz + .46]; if (st === 'smash' && ty.weapon) { lh = swingArm(1); oD = null; } }
    else if (off && ty.offShield) { const g = u.guard || 0; lh = [hx + .19 - hit * -.12, hy - .13 + g * .06, hz + .33 - hit * .12]; oD = [.12 + hit * .5, .02, 1]; }
    else if (st === 'throw' && a >= 0) lh = [hx + .3, hy + .1 * wind - .1, hz + .42 * wind + .1];
    else if (gi.hand2 && st !== 'staff') two = true;
  } else if (st === 'twohand') { const k = key(a < 0 ? 0 : a, u.swing & 1 ? SWING.sweep : SWING.heavy); gx = hx + k[0]; gy = hy + k[1] + hit * spt * .4; gz = hz + k[2]; dX = k[3]; dY = k[4] + hit * spt; dZ = k[5]; two = true; }
  else if (st === 'spear') { const k = key(a < 0 ? 0 : a, SWING.thrust), carry = ty.mount ? 0 : (1 - u.aimT) * .75; gx = hx + k[0]; gy = hy + k[1] + (ty.mount ? .02 : 0); gz = hz + k[2]; dX = k[3]; dY = k[4] + (a < 0 ? carry : spt); dZ = k[5]; if (off && ty.offShield) { lh = [hx + .2, hy - .12, hz + .33]; oD = [.1, .02, 1]; } else if (!ty.mount) two = true; }
  else if (st === 'rifle' || st === 'hip' || st === 'shoulder') {
    const r = u.recoil, up = gi.up || 0, hip = st === 'hip';
    const ax = hip ? -.17 : st === 'shoulder' ? -.21 : -.125, ay = (hip ? -.27 : st === 'shoulder' ? -.02 : .10) - up, az = hip ? .12 : .24;
    gx = hx + lerp(-.15, ax, aim); gy = hy + lerp(-.24, ay, aim); gz = hz + lerp(.24, az, aim) - r * .10; dX = lerp(.62, 0, aim); dY = lerp(-.22, spt + r * .16, aim); dZ = lerp(.75, cp, aim); two = true;
  } else if (st === 'pistol') { gx = hx + lerp(-.32, -.08, aim); gy = hy + lerp(-.30, .10 + spt * .5, aim) + u.recoil * .1; gz = hz + lerp(.14, .47 * cp, aim) - u.recoil * .1; dY = lerp(-.7, spt + u.recoil * .5, aim); dZ = lerp(.7, cp, aim); }
  else if (st === 'bow') {
    const draw = a < 0 ? 0 : smooth(.12, .5, a) * (1 - smooth(.6, .62, a));
    lh = [hx + lerp(.24, .13, aim), hy + lerp(-.26, .09 + spt * .5, aim), hz + lerp(.24, .5 * cp, aim)]; oD = [0, lerp(-.3, spt, aim), lerp(1, cp, aim)];
    if (aim > .3) { const b = lerp(.26, .56, draw); gx = lh[0] - .015; gy = lh[1] - spt * b; gz = lh[2] - cp * b; dY = spt; dZ = cp; } else { [gx, gy, gz] = swingArm(-1); dY = -.6; }
  } else if (st === 'crew') { gx = u.handR[0]; gy = u.handR[1]; gz = u.handR[2]; lh = u.handL; }
  else { [gx, gy, gz] = swingArm(-1); }
  { const l = Math.hypot(dX, dY, dZ) || 1; dX /= l; dY /= l; dZ /= l; }
  if (two && gi.hand2) lh = [gx + dX * gi.hand2, gy + dY * gi.hand2 - .0, gz + dZ * gi.hand2];
  if (!lh) lh = swingArm(1);
  ik(6, 8, ...SR, gx, gy, gz, LA1, LA2, -.75, -.7, -.25); ik(5, 7, ...SL, ...lh, LA1, LA2, .75, -.7, -.25);
  // weapon follows the reachable hand
  const wdx = (dX * cy + dZ * sy) * S * WL, wdy = dY * S * WL, wdz = (-dX * sy + dZ * cy) * S * WL; for (let k = 0; k < 3; k++) T[45 + k] = T[24 + k]; T[48] = T[45] + wdx; T[49] = T[46] + wdy; T[50] = T[47] + wdz;
  oD ||= ty.offShield ? [.5, -.1, .8] : [dX, dY, dZ]; { const l = Math.hypot(...oD) || 1; for (let k = 0; k < 3; k++) T[51 + k] = T[21 + k]; T[54] = T[51] + (oD[0] * cy + oD[2] * sy) / l * S * WL; T[55] = T[52] + oD[1] / l * S * WL; T[56] = T[53] + (-oD[0] * sy + oD[2] * cy) / l * S * WL; }
  const flut = Math.sin(t * 6) * .03 * (1 + run * 2); set(19, hx + flut, hy - .6 + run * .22, hz - .26 - run * .34);
}

export function poseQuad(u, dt) {
  U = u; T = u.T; S = u.s; cy = Math.cos(u.yaw); sy = Math.sin(u.yaw); ox = u.x; oy = u.y; oz = u.z;
  const q = Quads[u.type.mount.kind], j = q.j, sp = Math.hypot(u.vx, u.vz) / S, big = u.type.mount.kind === 'elephant', run = clamp(sp / (big ? 4 : 7)), t = u.t + u.seed * 9;
  const step = sp < .15 ? 0 : j.stride * (1 + sp * .16); u.phase += sp * dt / Math.max(step * 1.6, .4) * Math.PI; const ph = u.phase, gallop = big ? 0 : smooth(.35, .8, run);
  const rear = u.atk >= 0 && big ? smooth(.1, .45, u.atk) * (1 - smooth(.5, .65, u.atk)) : 0;
  const bob = Math.sin(ph * 2) * .025 * (run + .2) + gallop * Math.sin(ph) * .09, rock = gallop * Math.cos(ph) * .11 + rear * .22;
  const by = -.03 - .04 * run + bob + Math.sin(t * 1.6) * .008, Fy = j.F[1] + by + rock * j.F[2] + rear * .3, Ry = j.R[1] + by + rock * j.R[2];
  set(20, 0, Fy, j.F[2]); set(21, 0, Ry, j.R[2]);
  const nod = Math.sin(ph + .6) * .06 * (1 + gallop) + Math.sin(t * .9) * .02, fw = run * .12;
  set(22, Math.sin(t * .5) * .03, j.N[1] + by + rock * j.N[2] - fw + nod + rear * .3, j.N[2] + fw); set(23, Math.sin(t * .5) * .08, j.H[1] + by + rock * j.H[2] - fw * .6 + nod * 1.4 + rear * .4, j.H[2] + fw);
  for (let k = 0; k < 4; k++) {
    const s = k % 2 ? -1 : 1, back = k > 1, walk = [0, Math.PI, Math.PI, 0][k], gal = [0, .5, 3.4, 3.9][k], a = ph + lerp(walk, gal, gallop), z0 = back ? j.hzB : j.hzF, yb = back ? Ry - j.R[1] : Fy - j.F[1];
    const lift = Math.max(0, -Math.sin(a)) * (.10 + .26 * run) * (big ? 1.4 : 1) + (back ? 0 : rear * .7), z = Math.cos(a) * step * .5;
    ik(24 + k, 28 + k, s * j.hx, j.hy + yb, z0, s * j.hx * .92, j.fy + lift, z0 + z + (back ? 0 : rear * .3), q.l1 * 1.01, q.l2 * 1.01, 0, 0, back ? -1 : (big ? 1 : 1));
  }
  set(32, Math.sin(t * 2) * .12, j.tailE[1] + run * .35, j.tailE[2] - run * .25); const sw = u.atk >= 0 ? Math.sin(u.atk * Math.PI) : 0; set(33, Math.sin(t * 1.1) * .15 + sw * .3, j.trunkE[1] + sw * 1.1, j.trunkE[2] + sw * .6 + run * .2);
  // seat follows the back
  const f = (j.seat[2] - j.R[2]) / (j.F[2] - j.R[2]); u.seat[0] = 0; u.seat[1] = j.seat[1] + lerp(Ry - j.R[1], Fy - j.F[1], f) + (u.type.mount.seatY || 0); u.seat[2] = j.seat[2];
}

// ---------------------------------------------------------- simulation ----
let GRAV = -20;
export const Rules = { grav: 1, head: 1 }; // sandbox knobs: gravity scale, head size
export const setRules = (grav = 1, head = 1) => { Rules.grav = grav; Rules.head = head; GRAV = -20 * grav; };
export function snapPose(u) { u.X.set(u.T); u.V.fill(0); }
export function stepBody(u, dt, ground) {
  const { X, V, T } = u, n0 = u.type.human ? 0 : 20, n1 = u.quad ? 34 : 20, limp = u.limp, s = u.s, dxr = u.x - u.px, dyr = u.y - u.py, dzr = u.z - u.pz;
  const free = limp >= 1, inv = 1 / dt;
  const damp = free ? Math.exp(-.35 * dt) : Math.exp(-(limp > 0 ? 11 + 70 * (1 - limp) : 11) * dt);
  const prev = SCR; prev.set(X);
  for (let i = n0; i < n1; i++) {
    const k = i * 3; if (free) V[k + 1] += GRAV * dt;
    V[k] *= damp; V[k + 1] *= damp; V[k + 2] *= damp;
    if (!free) { X[k] += dxr; X[k + 1] += dyr; X[k + 2] += dzr; prev[k] = X[k]; prev[k + 1] = X[k + 1]; prev[k + 2] = X[k + 2]; }
    X[k] += V[k] * dt; X[k + 1] += V[k + 1] * dt; X[k + 2] += V[k + 2] * dt;
    if (!free) {
      const legs = i >= 9 && i <= 14 || i >= 24 && i < 32, w = (legs ? 55 : i >= 15 && i <= 18 ? 46 : i === 19 || i >= 32 ? 9 : i === 7 || i === 8 ? 42 : i === 2 ? 26 : 34) * (1 - limp) * (u.stiff || 1), f = Math.min(1, w * w * dt * dt);
      X[k] += (T[k] - X[k]) * f; X[k + 1] += (T[k + 1] - X[k + 1]) * f; X[k + 2] += (T[k + 2] - X[k + 2]) * f;
    }
  }
  const solve = (c) => { for (let q = 0; q < c.length; q++) { const e = c[q], a = e[0] * 3, b = e[1] * 3, L = e[2] * s; let dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; if (e[3] && d > L) continue; const m = (d - L) / d * .5; dx *= m; dy *= m; dz *= m; X[a] += dx; X[a + 1] += dy; X[a + 2] += dz; X[b] -= dx; X[b + 1] -= dy; X[b + 2] -= dz; } };
  const link = (a, b, L) => { a *= 3; b *= 3; let dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2]; const d = Math.hypot(dx, dy, dz) || 1e-5, m = (d - L) / d; X[b] -= dx * m; X[b + 1] -= dy * m; X[b + 2] -= dz * m; };
  for (let it = 0; it < (free ? 5 : 2); it++) {
    if (n0 === 0) { solve(HC); if (!free || !u.dropped) { for (let k = 0; k < 3; k++) { X[45 + k] = X[24 + k]; X[51 + k] = X[21 + k]; } } link(15, 16, WL * s); link(17, 18, WL * s); const d = Math.hypot(X[57] - X[3], X[58] - X[4], X[59] - X[5]); if (d > .7 * s) link(1, 19, .7 * s); }
    if (u.quad) solve(u.quad.c);
    if (free || limp > 0) for (let i = n0; i < n1; i++) { const k = i * 3, r = (i === 2 ? .17 : i < 2 ? .13 : i >= 20 && i <= 23 ? (u.quad ? u.quad.j.hx * 1.3 : .2) : .055) * s, g = ground(X[k], X[k + 2]) + r; if (X[k + 1] < g) { X[k + 1] = g; const fr = it === 0 ? .38 : .1; X[k] += (prev[k] - X[k]) * fr; X[k + 2] += (prev[k + 2] - X[k + 2]) * fr; } }
  }
  let e = 0; const vmax = !free && limp > 0 ? 6 : 45; for (let i = n0 * 3; i < n1 * 3; i++) { let v = (X[i] - prev[i]) * inv; v = v > vmax ? vmax : v < -vmax ? -vmax : v; V[i] = v; e += v * v; }
  u.energy = e / (n1 - n0);
}
const SCR = new Float32Array(NP * 3);
export function impulse(u, vx, vy, vz, at = -1, r = .7) { // kick particles, stronger near `at`
  const V = u.V, X = u.X; for (let i = 0; i < NP; i++) { let f = 1; if (at >= 0) { const d = Math.hypot(X[i * 3] - X[at * 3], X[i * 3 + 1] - X[at * 3 + 1], X[i * 3 + 2] - X[at * 3 + 2]) / u.s; f = .25 + .95 * Math.exp(-d * d / (r * r)); } V[i * 3] += vx * f; V[i * 3 + 1] += vy * f; V[i * 3 + 2] += vz * f; }
}

// ------------------------------------------------------ bone matrices -----
const Rp = M9(), Rc = M9(), Rh = M9(), R1 = M9(), R2 = M9(), R3 = M9(), Ry = M9(), Rt = M9(), Rx = M9();
let DT, O;
function put(b, R, s, px, py, pz, r) { // maps rest point r to world p
  const k = O + b * 12; for (let i = 0; i < 3; i++) { const a = R[i * 3] * s, q = R[i * 3 + 1] * s, c = R[i * 3 + 2] * s; DT[k + i * 4] = a; DT[k + i * 4 + 1] = q; DT[k + i * 4 + 2] = c; DT[k + i * 4 + 3] = (i === 0 ? px : i === 1 ? py : pz) - (a * r[0] + q * r[1] + c * r[2]); }
}
const zero = b => DT.fill(0, O + b * 12, O + b * 12 + 12);
const ORI = [0, 0, 0];
export function writeBones(R, u) {
  DT = R.data; O = R.off(u.slot); const X = u.X, s = u.s, ty = u.type;
  const v = i => [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]];
  if (ty.human) {
    Ryaw(Ry, u.yaw);
    const xhx = X[27] - X[30], xhy = X[28] - X[31], xhz = X[29] - X[32], ux = X[3] - X[0], uy = X[4] - X[1], uz = X[5] - X[2];
    frameYX(Rp, ux, uy, uz, xhx, xhy, xhz); put(0, Rp, s, X[0], X[1], X[2], J.pelvis);
    const sx = X[9] - X[12], syy = X[10] - X[13], sz = X[11] - X[14]; frameYX(Rc, ux, uy, uz, sx, syy, sz); put(1, Rc, s, X[3], X[4], X[5], J.chest);
    const lk = u.limp >= 1 ? 0 : 1; // living heads look where the unit looks
    frameYX(Rh, X[6] - X[3], X[7] - X[4], X[8] - X[5], sx * (1 - lk) + Ry[0] * lk, syy * (1 - lk), sz * (1 - lk) + Ry[6] * lk);
    if (lk) { Rpit(Rx, -clamp(u.pitch, -.6, .6) * .7); mul(R1, Rh, Rx); put(2, R1, s * Rules.head, X[6], X[7], X[8], J.head); } else put(2, Rh, s * Rules.head, X[6], X[7], X[8], J.head);
    const limb = (b0, b1, p0, p1, p2, d0, d1, par, r0, r1) => { swing(R1, par, d0, X[p1 * 3] - X[p0 * 3], X[p1 * 3 + 1] - X[p0 * 3 + 1], X[p1 * 3 + 2] - X[p0 * 3 + 2]); put(b0, R1, s, X[p0 * 3], X[p0 * 3 + 1], X[p0 * 3 + 2], r0); swing(R2, R1, d1, X[p2 * 3] - X[p1 * 3], X[p2 * 3 + 1] - X[p1 * 3 + 1], X[p2 * 3 + 2] - X[p1 * 3 + 2]); put(b1, R2, s, X[p1 * 3], X[p1 * 3 + 1], X[p1 * 3 + 2], r1); };
    limb(3, 5, 3, 5, 7, D.uaL, D.faL, Rc, J.shL, J.elL); limb(4, 6, 4, 6, 8, D.uaR, D.faR, Rc, J.shR, J.elR);
    limb(7, 9, 9, 11, 13, D.thL, D.snL, Rp, J.hipL, J.knL); if (u.limp < 1) { Rpit(Rx, u.footP[0]); mul(R2, Ry, Rx); } put(11, R2, s, X[39], X[40], X[41], J.ftL);
    limb(8, 10, 10, 12, 14, D.thR, D.snR, Rp, J.hipR, J.knR); if (u.limp < 1) { Rpit(Rx, u.footP[1]); mul(R2, Ry, Rx); } put(12, R2, s, X[42], X[43], X[44], J.ftR);
    if (u.hideW) zero(13); else { swing(R1, Ry, D.z, X[48] - X[45], X[49] - X[46], X[50] - X[47]); put(13, R1, s * (ty.gearScale || 1), X[45], X[46], X[47], ORI); }
    swing(R1, Ry, D.z, X[54] - X[51], X[55] - X[52], X[56] - X[53]); put(14, R1, s * (ty.gearScale || 1), X[51], X[52], X[53], ORI);
    const c0x = X[3] + (Rc[1] * .08 - Rc[2] * .15) * s, c0y = X[4] + (Rc[4] * .08 - Rc[5] * .15) * s, c0z = X[5] + (Rc[7] * .08 - Rc[8] * .15) * s; swing(R1, Rc, D.cape, X[57] - c0x, X[58] - c0y, X[59] - c0z); put(15, R1, s, c0x, c0y, c0z, J.cape0);
  }
  if (u.quad) {
    const q = u.quad, j = q.j, rs = q.rest, Fk = 60, Rk = 63, lx = X[72] - X[75], ly = X[73] - X[76], lz = X[74] - X[77], bx = X[78] - X[81], byy = X[79] - X[82], bz = X[80] - X[83];
    // body frame: z along R->F, x from the knees (stable enough while rag-dolling)
    const zx = X[Fk] - X[Rk], zy = X[Fk + 1] - X[Rk + 1], zz = X[Fk + 2] - X[Rk + 2]; const al = u.limp < 1; const mx = al ? Ry9(u.yaw, 0) : lx + bx, my = al ? 0 : ly + byy, mz = al ? Ry9(u.yaw, 1) : lz + bz;
    const Yx = zy * mz - zz * my, Yy = zz * mx - zx * mz, Yz = zx * my - zy * mx; frameYX(Rp, Yx, Yy, Yz, mx, my, mz);
    const rz = [0, 0, 1]; swing(Rc, Rp, unit(j.R, j.F), zx, zy, zz); put(16, Rc, s, X[Fk], X[Fk + 1], X[Fk + 2], j.F); put(17, Rc, s, X[Rk], X[Rk + 1], X[Rk + 2], j.R);
    swing(R1, Rc, q.dn ||= unit(j.F, j.N), X[66] - X[60], X[67] - X[61], X[68] - X[62]); put(18, R1, s, X[60], X[61], X[62], j.F); swing(R2, Rc, q.dh ||= unit(j.N, j.H), X[69] - X[66], X[70] - X[67], X[71] - X[68]); put(19, R2, s, X[66], X[67], X[68], j.N); Rh.set(R2);
    for (let k = 0; k < 4; k++) {
      const sd = k % 2 ? -1 : 1, b = k > 1, base = b ? j.R : j.F, bp = b ? Rk : Fk, h = [sd * j.hx, j.hy, b ? j.hzB : j.hzF], o = [h[0] - base[0], h[1] - base[1], h[2] - base[2]];
      const hx = X[bp] + (Rc[0] * o[0] + Rc[1] * o[1] + Rc[2] * o[2]) * s, hy = X[bp + 1] + (Rc[3] * o[0] + Rc[4] * o[1] + Rc[5] * o[2]) * s, hz = X[bp + 2] + (Rc[6] * o[0] + Rc[7] * o[1] + Rc[8] * o[2]) * s, kn = (24 + k) * 3, hf = (28 + k) * 3;
      swing(R1, Rc, unit(h, rs[24 + k]), X[kn] - hx, X[kn + 1] - hy, X[kn + 2] - hz); put(20 + k, R1, s, hx, hy, hz, h); swing(R2, R1, unit(rs[24 + k], rs[28 + k]), X[hf] - X[kn], X[hf + 1] - X[kn + 1], X[hf + 2] - X[kn + 2]); put(24 + k, R2, s, X[kn], X[kn + 1], X[kn + 2], rs[24 + k]);
    }
    const to = j.tail, bx2 = to[0] - j.R[0], by2 = to[1] - j.R[1], bz2 = to[2] - j.R[2], tx = X[63] + (Rc[0] * bx2 + Rc[1] * by2 + Rc[2] * bz2) * s, tyy = X[64] + (Rc[3] * bx2 + Rc[4] * by2 + Rc[5] * bz2) * s, tz = X[65] + (Rc[6] * bx2 + Rc[7] * by2 + Rc[8] * bz2) * s;
    swing(R1, Rc, unit(j.tail, j.tailE), X[96] - tx, X[97] - tyy, X[98] - tz); put(28, R1, s, tx, tyy, tz, j.tail);
    const ko = [j.trunk[0] - j.N[0], j.trunk[1] - j.N[1], j.trunk[2] - j.N[2]], kx = X[66] + (Rh[0] * ko[0] + Rh[1] * ko[1] + Rh[2] * ko[2]) * s, ky = X[67] + (Rh[3] * ko[0] + Rh[4] * ko[1] + Rh[5] * ko[2]) * s, kz = X[68] + (Rh[6] * ko[0] + Rh[7] * ko[1] + Rh[8] * ko[2]) * s; swing(R1, Rh, unit(j.trunk, j.trunkE), X[99] - kx, X[100] - ky, X[101] - kz); put(29, R1, s, kx, ky, kz, j.trunk);
  }
  if (u.mach) writeMachine(u);
  const d = O + 90 * 4, c = u.color; DT[d] = c[0]; DT[d + 1] = c[1]; DT[d + 2] = c[2]; DT[d + 3] = u.flash; DT[d + 4] = u.char; DT[d + 5] = u.tread; DT[d + 6] = u.glow; DT[d + 7] = u.seed;
}
const Ry9 = (y, k) => k ? -Math.sin(y) : Math.cos(y);

// ---- rigid machines ----
const Hm = M9(), Tm = M9(), Bm = M9(), Wm = M9();
const qm = (o, q) => { const { x, y, z, w } = q; o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y - z * w); o[2] = 2 * (x * z + y * w); o[3] = 2 * (x * y + z * w); o[4] = 1 - 2 * (x * x + z * z); o[5] = 2 * (y * z - x * w); o[6] = 2 * (x * z - y * w); o[7] = 2 * (y * z + x * w); o[8] = 1 - 2 * (x * x + y * y); return o; };
const app = (R, s, o, r) => [o[0] + (R[0] * r[0] + R[1] * r[1] + R[2] * r[2]) * s, o[1] + (R[3] * r[0] + R[4] * r[1] + R[5] * r[2]) * s, o[2] + (R[6] * r[0] + R[7] * r[1] + R[8] * r[2]) * s];
export function machineFrames(u) { // hull / turret / barrel transforms in world space
  const m = u.mach, I = m.info, s = u.s; qm(Hm, m.q); const o = [u.x, u.y + m.lift, u.z]; m.o = o;
  mul(Tm, Hm, Ryaw(Rt, m.ty)); const tp = app(Hm, s, o, I.turret); mul(Bm, Tm, Rpit(Rx, -m.bp));
  const rel = [I.barrel[0] - I.turret[0], I.barrel[1] - I.turret[1], I.barrel[2] - I.turret[2]], bp = app(Tm, s, tp, rel); const rc = -m.recoil * .55; bp[0] += Bm[2] * rc * s; bp[1] += Bm[5] * rc * s; bp[2] += Bm[8] * rc * s;
  return { o, tp, bp };
}
export function muzzle(u, out, side = 0) { const { bp } = machineFrames(u), I = u.mach.info; if (I.pods && side) { const p = app(Hm, u.s, u.mach.o, I.pods[side > 0 ? 0 : 1]); out.set(...p); return out; } const r = [I.muzzle[0] - I.barrel[0], I.muzzle[1] - I.barrel[1], I.muzzle[2] - I.barrel[2]]; out.set(...app(Bm, u.s, bp, r)); return out; }
export function hullPoint(u, r) { machineFrames(u); return app(Hm, u.s, u.mach.o, r); }
function writeMachine(u) {
  const m = u.mach, I = m.info, s = u.s;
  if (m.pieces) { // blown apart: each piece is its own tumbling body
    for (const p of m.pieces) { qm(Wm, p.q); for (const b of p.bones) put(b, Wm, s, p.x, p.y, p.z, p.r); } return;
  }
  const { o, tp, bp } = machineFrames(u); put(16, Hm, s, o[0], o[1], o[2], ORI); put(17, Tm, s, tp[0], tp[1], tp[2], I.turret); put(18, Bm, s, bp[0], bp[1], bp[2], I.barrel);
  I.wheels.forEach(([y, z, r], i) => { mul(Wm, Hm, Rpit(Rx, m.roll / Math.max(r, .1))); const p = app(Hm, s, o, [0, y, z]); p[1] += m.susp ? 0 : 0; put(19 + i, Wm, s, p[0], p[1], p[2], [0, y, z]); });
  if (u.type.machine === 'dragon') { const f = Math.sin(m.spin), a = .12 + f * .62; for (const [b, k, p] of [[28, a, I.extra], [29, -a, I.tail]]) { const c = Math.cos(k), q = Math.sin(k); Rx.set([c, -q, 0, q, c, 0, 0, 0, 1]); mul(Wm, Hm, Rx); const w = app(Hm, s, o, p); w[1] -= f * .12; put(b, Wm, s, ...w, p); } return; }
  if (I.extra) { if (m.hideX) zero(28); else if (u.type.machine === 'catapult') { mul(Wm, Hm, Rpit(Rx, m.arm)); put(28, Wm, s, ...app(Hm, s, o, I.extra), I.extra); } else if (u.type.machine === 'ballista') put(28, Bm, s, bp[0], bp[1], bp[2], I.barrel); else { mul(Wm, Hm, Ryaw(Rt, m.spin)); put(28, Wm, s, ...app(Hm, s, o, I.extra), I.extra); } }
  if (I.tail) { if (u.type.machine === 'heli') Rpit(Rx, m.spin * 1.4); else { const c = Math.cos(m.spin), q = Math.sin(m.spin); Rx.set([c, -q, 0, q, c, 0, 0, 0, 1]); } mul(Wm, Hm, Rx); put(29, Wm, s, ...app(Hm, s, o, I.tail), I.tail); }
}

// Shared state for anything with a skeleton (battle units, portraits).
export function newBody(type, x, y, z, yaw, color) {
  const u = {
    type, x, y, z, px: x, py: y, pz: z, vx: 0, vy: 0, vz: 0, yaw, s: type.s, seed: Math.random(), t: 0, phase: Math.random() * 6, atk: -1, swing: 0, pitch: 0, aimT: 0, recoil: 0, limp: 0, cheer: 0, guard: 0,
    X: new Float32Array(NP * 3), V: new Float32Array(NP * 3), T: new Float32Array(NP * 3), footP: [0, 0], seat: [0, 0, 0], handL: [0, 0, 0], handR: [0, 0, 0], stiff: type.stiff,
    color, flash: 0, char: 0, glow: 0, tread: 0, slot: -1, energy: 0, quad: type.mount && Quads[type.mount.kind] || null, mach: null,
  };
  return u;
}
export function newMachine(u, info) { u.mach = { info, q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), u.yaw), lift: 0, ty: 0, bp: 0, recoil: 0, roll: 0, spin: 0, arm: 0, hideX: false, pieces: null, sway: 0, swayV: 0, sideV: 0, side: 0 }; }
export function poseUnit(u, dt) {
  const ty = u.type;
  if (u.quad) poseQuad(u, dt);
  if (u.mach && ty.human) {
    const I = u.mach.info;
    if (ty.style === 'gunner') { const f = u.mach.ty, c = Math.cos(f), s = Math.sin(f), p = I.turret; u.seat[0] = p[0] - s * .62; u.seat[1] = I.seat[1] + .32 + u.mach.lift; u.seat[2] = p[2] - c * .62; }
    else { const h = I.handle; u.seat[0] = h[0]; u.seat[1] = 0; u.seat[2] = h[2] - .42; const w = .26; u.handL[0] = h[0] + w; u.handR[0] = h[0] - w; u.handL[1] = u.handR[1] = h[1] + .05; u.handL[2] = u.handR[2] = h[2]; }
  }
  if (ty.human) {
    if (ty.style === 'gunner') { // crew-served gun: hands on the grips, body turns with it
      const y = u.yaw, st = ty.style; u.type = Object.create(ty, { style: { value: 'crew' } }); const o = u.seat.slice(), f = u.mach.ty, c = Math.cos(f), s = Math.sin(f), p = I0(u); poseGunner(u, dt, o, p, c, s); u.type = ty; u.yaw = y;
    } else poseHuman(u, dt);
  }
}
const I0 = u => u.mach.info.barrel;
function poseGunner(u, dt, seat, p, c, s) {
  // solve in the gun's yaw frame: move the origin to the gun pivot
  const X = u.x, Z = u.z, Y = u.y, yaw = u.yaw, cy0 = Math.cos(yaw), sy0 = Math.sin(yaw);
  u.x = X + (p[0] * cy0 + p[2] * sy0) * u.s; u.z = Z + (-p[0] * sy0 + p[2] * cy0) * u.s; u.yaw = yaw + u.mach.ty;
  u.seat[0] = 0; u.seat[1] = seat[1]; u.seat[2] = -.72; const r = u.mach.recoil * .06;
  u.handL[0] = .13; u.handR[0] = -.13; u.handL[1] = u.handR[1] = p[1] - .02; u.handL[2] = u.handR[2] = -.34 - r; const vx = u.vx, vz = u.vz; u.vx = u.vz = 0; const mt = u.type.mount;
  poseHuman(u, dt); u.x = X; u.z = Z; u.y = Y; u.yaw = yaw; u.vx = vx; u.vz = vz;
}
