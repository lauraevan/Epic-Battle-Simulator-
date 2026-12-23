// Procedural modelling kit. Every model in the game is built from these
// primitives into one skinned, vertex-coloured BufferGeometry.
//
// Per-vertex data:
//   color  rgb (linear)
//   skin   (boneA, boneB, weightOfB)
//   aux    (teamMask, roughness, metalness, special)
//          special: 0..1 = emissive strength, >= 10 = tank-tread coordinate
import * as THREE from '../vendor/three.js';

const V = THREE.Vector3;
const _v = new V(), _c = new THREE.Color();
export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const spow = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);

// While Geo.lod is set, primitives use fewer segments and tiny parts are left
// out. Crowds far from the camera are drawn with these versions.
const few = (n, lo) => Geo.lod ? Math.max(lo, Math.round(n * .42)) : n;
export class Geo {
  static lod = false;
  constructor() {
    this.P = []; this.N = []; this.C = []; this.S = []; this.A = []; this.I = [];
    this.m = new THREE.Matrix4(); this.stack = [];
    this.col = [1, 1, 1]; this.team = 0; this.rough = .8; this.metal = 0; this.spec = 0;
    this.sk = 0;
  }
  // ---- state -------------------------------------------------------------
  paint(c, o = {}) {
    _c.set(c); this.col = [_c.r, _c.g, _c.b];
    this.team = o.team || 0; this.rough = o.rough ?? .82; this.metal = o.metal || 0; this.spec = o.emis || 0;
    return this;
  }
  steel(c = '#c9d0d8', r = .32) { return this.paint(c, { metal: .85, rough: r }); }
  teamPaint(shade = '#ffffff', o = {}) { return this.paint(shade, { team: 1, ...o }); }
  bone(b) { this.sk = b; return this; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
    const sc = Array.isArray(s) ? new V(...s) : new V(s, s, s);
    this.m.multiply(new THREE.Matrix4().compose(new V(x, y, z), q, sc));
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  at(x, y, z, rx, ry, rz, s, fn) { this.push(x, y, z, rx, ry, rz, s); fn(this); return this.pop(); }
  // Runs fn twice, mirrored over x. fn(side, index): side +1 = left, -1 = right.
  mirror(fn) { fn(1, 0); fn(-1, 1); return this; }

  // ---- emit: faces with crease-angle smoothing ----------------------------
  emit(pts, faces, crease = 48, colorFn = null, specFn = null) {
    const w = pts.map(p => new V(p[0], p[1], p[2]).applyMatrix4(this.m));
    if (Geo.lod) { const lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9); for (const p of w) { lo.min(p); hi.max(p); } hi.sub(lo); if (Math.max(hi.x, hi.y, hi.z) < .085) return this; }
    // Every primitive is a closed solid, so its signed volume tells us whether
    // the faces wind outwards. Fix them up here instead of trusting each caller.
    const mid = new V(); for (const p of w) mid.add(p); mid.divideScalar(w.length);
    let vol = 0; const a = new V(), b = new V(), c = new V();
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) vol += a.subVectors(w[f[0]], mid).dot(b.subVectors(w[f[i]], mid).cross(c.subVectors(w[f[i + 1]], mid)));
    const flip = vol < 0;
    const key = new Map(), weld = w.map(p => {
      const k = Math.round(p.x * 5e3) + ',' + Math.round(p.y * 5e3) + ',' + Math.round(p.z * 5e3);
      if (!key.has(k)) key.set(k, key.size); return key.get(k);
    });
    const tris = [], fn = [], adj = [];
    const e1 = new V(), e2 = new V();
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) {
      const t = flip ? [f[0], f[i + 1], f[i]] : [f[0], f[i], f[i + 1]];
      if (weld[t[0]] === weld[t[1]] || weld[t[1]] === weld[t[2]] || weld[t[0]] === weld[t[2]]) continue;
      const n = new V().crossVectors(e1.subVectors(w[t[1]], w[t[0]]), e2.subVectors(w[t[2]], w[t[0]]));
      const area = n.length(); if (area < 1e-10) continue;
      n.divideScalar(area);
      const id = tris.length; tris.push(t); fn.push({ n, area });
      for (const v of t) (adj[weld[v]] ||= []).push(id);
    }
    const cosC = Math.cos(crease * Math.PI / 180), out = new Map();
    for (let ti = 0; ti < tris.length; ti++) for (const v of tris[ti]) {
      const n = new V(), base = fn[ti].n;
      for (const o of adj[weld[v]]) if (fn[o].n.dot(base) >= cosC) n.addScaledVector(fn[o].n, fn[o].area);
      n.normalize();
      const k = v + '|' + Math.round(n.x * 50) + ',' + Math.round(n.y * 50) + ',' + Math.round(n.z * 50);
      let id = out.get(k);
      if (id === undefined) {
        id = this.P.length / 3; out.set(k, id);
        const p = w[v]; this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z);
        const c = colorFn ? colorFn(pts[v], v) : null;
        if (c) this.C.push(c[0], c[1], c[2]); else this.C.push(...this.col);
        const s = typeof this.sk === 'function' ? this.sk(p) : [this.sk, this.sk, 0];
        this.S.push(s[0], s[1], s[2]);
        this.A.push(this.team, this.rough, this.metal, specFn ? specFn(pts[v], v) : this.spec);
      }
      this.I.push(id);
    }
    return this;
  }

  // ---- primitives ---------------------------------------------------------
  // Rings of points joined into a skin. rings: arrays of equal length.
  skinRings(rings, { closed = true, cap0 = true, cap1 = true, crease = 48, colorFn, specFn } = {}) {
    const n = rings[0].length, pts = rings.flat(), f = [];
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n; f.push([r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i]);
    }
    if (cap0) f.push([...Array(n).keys()].reverse());
    if (cap1) f.push([...Array(n).keys()].map(i => (rings.length - 1) * n + i));
    return this.emit(pts, f, crease, colorFn, specFn);
  }
  // Vertical loft. rings: [y, rx, rz, cx=0, cz=0, exp=2]. exp > 2 squares it off.
  loft(rings, { seg = 12, crease = 60, cap0 = true, cap1 = true, colorFn } = {}) {
    seg = few(seg, 5); if (Geo.lod && rings.length > 5) rings = rings.filter((_, i) => i % 2 === 0 || i === rings.length - 1);
    const R = rings.map(([y, rx, rz, cx = 0, cz = 0, e = 2]) => {
      const a = [];
      for (let i = 0; i < seg; i++) { const t = i / seg * TAU; a.push([cx + spow(Math.sin(t), 2 / e) * rx, y, cz + spow(Math.cos(t), 2 / e) * rz]); }
      return a;
    });
    return this.skinRings(R, { cap0, cap1, crease, colorFn });
  }
  // Same, but a thin double-sided shell over an arc (skirts, robes, collars).
  shell(rings, { seg = 12, arc = [0, TAU], crease = 60, t = .014 } = {}) {
    seg = few(seg, 5);
    const full = Math.abs(arc[1] - arc[0] - TAU) < 1e-4, cols = [];
    const pt = ([y, rx, rz, cx = 0, cz = 0, e = 2], q, k) => [cx + spow(Math.sin(q), 2 / e) * (rx - k), y, cz + spow(Math.cos(q), 2 / e) * (rz - k)];
    for (let i = 0; i <= seg; i++) {
      const q = lerp(arc[0], arc[1], i / seg);
      cols.push([...rings.map(r => pt(r, q, 0)), ...[...rings].reverse().map(r => pt(r, q, t))]);
    }
    return this.skinRings(cols, { cap0: !full, cap1: !full, crease });
  }
  // Tube along points, radius per point; r may be [rx, ry].
  tube(points, radii, { seg = 8, crease = 60, cap = true, colorFn, up = [0, 0, 1], e = 2 } = {}) {
    seg = few(seg, 4);
    const ps = points.map(p => new V(...p)), n = ps.length, R = [];
    let ref = new V(...up);
    for (let i = 0; i < n; i++) {
      const t = new V().subVectors(ps[Math.min(i + 1, n - 1)], ps[Math.max(i - 1, 0)]).normalize();
      if (Math.abs(t.dot(ref)) > .98) ref = Math.abs(t.x) < .8 ? new V(1, 0, 0) : new V(0, 1, 0);
      const x = new V().crossVectors(t, ref).normalize(), y = new V().crossVectors(x, t).normalize();
      ref = y.clone();
      const r = Array.isArray(radii) ? radii[i] : radii, rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
      const ring = [];
      for (let k = 0; k < seg; k++) {
        const a = -k / seg * TAU;
        _v.copy(ps[i]).addScaledVector(x, spow(Math.cos(a), 2 / e) * rx).addScaledVector(y, spow(Math.sin(a), 2 / e) * ry);
        ring.push([_v.x, _v.y, _v.z]);
      }
      R.push(ring);
    }
    return this.skinRings(R, { cap0: cap, cap1: cap, crease, colorFn });
  }
  // Lathe about y. profile: [r, y] from bottom to top.
  lathe(profile, seg = 14, { crease = 40, sx = 1, sz = 1 } = {}) {
    return this.loft(profile.map(([r, y]) => [y, Math.max(r, .0005) * sx, Math.max(r, .0005) * sz]), { seg, crease });
  }
  ball(x, y, z, rx, ry = rx, rz = rx, { seg = 12, rows = 7, from = 0, to = 1, e = 2 } = {}) {
    const p = [];
    for (let i = 0; i <= rows; i++) { const a = lerp(from, to, i / rows) * Math.PI; p.push([y - Math.cos(a) * ry, Math.max(.0005, Math.sin(a) * rx), Math.max(.0005, Math.sin(a) * rz), x, z, e]); }
    return this.loft(p, { seg, crease: 80 });
  }
  // Chamfered box centred at x,y,z. b = chamfer; tx/tz scale the top.
  box(x, y, z, w, h, d, b = .012, { tx = 1, tz = 1, ox = 0, oz = 0, crease = 30 } = {}) {
    b = Math.min(b, w * .45, h * .45, d * .45);
    if (Geo.lod) { const q = (yy, W, D, cx, cz) => [[W, D], [W, -D], [-W, -D], [-W, D]].map(([a, c]) => [x + cx + a / 2, y + yy, z + cz + c / 2]); return this.skinRings([q(-h / 2, w, d, 0, 0), q(h / 2, w * tx, d * tz, ox, oz)], { crease }); }
    const r = (yy, W, D, cx, cz, c) => {
      const X = W / 2, Z = D / 2;
      return [[X - c, Z], [X, Z - c], [X, -Z + c], [X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c], [-X + c, Z]].map(([a, q]) => [x + cx + a, y + yy, z + cz + q]);
    };
    const H = h / 2;
    return this.skinRings([
      r(-H, w - 2 * b, d - 2 * b, 0, 0, b * .5), r(-H + b, w, d, 0, 0, b),
      r(H - b, w * tx, d * tz, ox, oz, b), r(H, w * tx - 2 * b, d * tz - 2 * b, ox, oz, b * .5)
    ].map(q => q), { crease });
  }
  cyl(x, y, z, r0, r1, h, { seg = 12, axis = 'y', b = 0, crease = 40 } = {}) {
    this.push(x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
    const H = h / 2; if (Geo.lod) b = 0;
    const p = b ? [[r0 - b, -H], [r0, -H + b], [r1, H - b], [r1 - b, H]] : [[r0, -H], [r1, H]];
    this.lathe(p, seg, { crease }); return this.pop();
  }
  // Flat outline (counter-clockwise in xy) extruded in z, with a chamfer/edge.
  // edge: 0 = plain slab, >0 = bevel width; blade-like shapes use a big bevel.
  slab(outline, d, { b = 0, crease = 25, bend = 0 } = {}) {
    if (Geo.lod) b = 0;
    let cx = 0, cy = 0; for (const p of outline) { cx += p[0]; cy += p[1]; } cx /= outline.length; cy /= outline.length;
    let area = 0; outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; area += p[0] * q[1] - q[0] * p[1]; });
    const o = area < 0 ? [...outline].reverse() : outline;
    const z = (px, zz) => zz - bend * px * px;
    const inset = p => { const dx = cx - p[0], dy = cy - p[1], l = Math.hypot(dx, dy) || 1, k = Math.min(b / l, .9); return [p[0] + dx * k, p[1] + dy * k]; };
    const D = d / 2, R = [];
    if (b) R.push(o.map(p => { const q = inset(p); return [q[0], q[1], z(q[0], -D)]; }));
    const dd = b ? D * .25 : D;
    R.push(o.map(p => [p[0], p[1], z(p[0], -dd)])); R.push(o.map(p => [p[0], p[1], z(p[0], dd)]));
    if (b) R.push(o.map(p => { const q = inset(p); return [q[0], q[1], z(q[0], D)]; }));
    // caps as fans round a centre point so concave-ish outlines still fill well
    const n = o.length, pts = R.flat(), f = [];
    for (let r = 0; r < R.length - 1; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push([r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i]); }
    const last = (R.length - 1) * n, c0 = pts.length; pts.push([cx, cy, z(cx, -D)], [cx, cy, z(cx, D)]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; f.push([c0, j, i], [c0 + 1, last + i, last + j]); }
    return this.emit(pts, f, crease);
  }
  // Bent panel on a cylinder in front (+z) of the origin: shields, visors.
  curved(w, h, depth, R, { seg = 8, rows = 1, profile = null, crease = 40 } = {}) {
    seg = few(seg, 3);
    const cols = [];
    const pt = (r, i, j) => { const t = j / rows, q = (i / seg - .5) * w * (profile ? profile(t) : 1) / R; return [Math.sin(q) * r, (t - .5) * h, Math.cos(q) * r - R]; };
    for (let i = 0; i <= seg; i++) { const c = []; for (let j = 0; j <= rows; j++) c.push(pt(R + depth, i, j)); for (let j = rows; j >= 0; j--) c.push(pt(R, i, j)); cols.push(c); }
    return this.skinRings(cols, { crease });
  }
  torus(x, y, z, R, r, { seg = 20, tube = 6, axis = 'y', arc = TAU, sx = 1 } = {}) {
    seg = few(seg, 7); tube = few(tube, 3);
    this.push(x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0);
    const full = arc === TAU, rings = [];
    for (let i = 0; i <= seg; i++) { const a = i / seg * arc, o = []; for (let k = 0; k < tube; k++) { const b = k / tube * TAU; o.push([Math.sin(a) * (R + Math.cos(b) * r) * sx, Math.sin(b) * r, Math.cos(a) * (R + Math.cos(b) * r)]); } rings.push(o); }
    this.skinRings(rings.map(q => q.reverse()), { cap0: !full, cap1: !full, crease: 70 }); return this.pop();
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('skin', new THREE.Float32BufferAttribute(this.S, 3));
    g.setAttribute('aux', new THREE.Float32BufferAttribute(this.A, 4));
    g.setIndex(this.I);
    g.boundingSphere = new THREE.Sphere(new V(), 1e4);
    return g;
  }
}
