// Humanoid modeller: a smooth-skinned base body plus stackable outfit pieces.
import { Geo, TAU, lerp, smooth } from './geo.js';

// Bone indices shared with rig.js
export const B = { pelvis: 0, chest: 1, head: 2, uaL: 3, uaR: 4, faL: 5, faR: 6, thL: 7, thR: 8, shL: 9, shR: 10, ftL: 11, ftR: 12, weapon: 13, off: 14, cape: 15 };
// Rest pose joints (metres, facing +z, left = +x)
export const J = {
  pelvis: [0, .90, 0], chest: [0, 1.30, 0], head: [0, 1.66, .01],
  shL: [.225, 1.36, 0], shR: [-.225, 1.36, 0], elL: [.36, 1.11, -.01], elR: [-.36, 1.11, -.01], haL: [.45, .87, .05], haR: [-.45, .87, .05],
  hipL: [.105, .86, 0], hipR: [-.105, .86, 0], knL: [.135, .47, .02], knR: [-.135, .47, .02], ftL: [.145, .09, 0], ftR: [-.145, .09, 0],
  cape0: [0, 1.38, -.15], cape: [0, .72, -.3],
};

// Paint codes: '#rrggbb' cloth, 'T#rrggbb' team colour times shade, 'M#..' metal,
// 'L#..' leather, 'G#..' glowing.
export function pc(g, c, o = {}) {
  const k = c[0], hex = c.slice(1);
  if (k === 'T') return g.paint(hex || '#ffffff', { team: 1, rough: .78, ...o });
  if (k === 'M') return g.paint(hex || '#c4cbd3', { metal: .9, rough: .34, ...o });
  if (k === 'L') return g.paint(hex || '#6b4426', { rough: .62, ...o });
  if (k === 'G') return g.paint(hex || '#ffcc66', { emis: 1, ...o });
  return g.paint(c, o);
}
export const shade = (hex, f) => { if (hex.length < 2) hex += '#ffffff'; const n = parseInt(hex.replace(/^[A-Z]?#/, ''), 16), h = x => Math.max(0, Math.min(255, Math.round(x * f))).toString(16).padStart(2, '0'); return (hex[0] === '#' ? '#' : hex[0] + '#') + h(n >> 16) + h(n >> 8 & 255) + h(n & 255); };

const torsoSkin = p => { const w = smooth(.96, 1.22, p.y); return [B.pelvis, B.chest, w]; };
const legSkin = s => p => {
  const th = s > 0 ? B.thL : B.thR, sh = s > 0 ? B.shL : B.shR;
  if (p.y > .74) return [th, B.pelvis, smooth(.78, .92, p.y) * .85];
  return [th, sh, 1 - smooth(.40, .54, p.y)];
};
const armT = (s, p) => { // 0 at shoulder, 1 at elbow, 2 at hand
  const a = J.shL, b = J.elL, c = J.haL, x = p.x * s;
  const d1 = [b[0] - a[0], b[1] - a[1]], l1 = d1[0] ** 2 + d1[1] ** 2, t1 = ((x - a[0]) * d1[0] + (p.y - a[1]) * d1[1]) / l1;
  if (t1 < 1) return t1;
  const d2 = [c[0] - b[0], c[1] - b[1]], l2 = d2[0] ** 2 + d2[1] ** 2;
  return 1 + Math.max(0, ((x - b[0]) * d2[0] + (p.y - b[1]) * d2[1]) / l2);
};
const armSkin = s => p => {
  const t = armT(s, p), ua = s > 0 ? B.uaL : B.uaR, fa = s > 0 ? B.faL : B.faR;
  if (t < .3) return [ua, B.chest, (1 - smooth(-.35, .28, t)) * .8];
  return [ua, fa, smooth(.78, 1.2, t)];
};
const skirtSkin = (y0, y1, k = 1) => p => [B.pelvis, p.x > 0 ? B.thL : B.thR, (1 - smooth(y0, y1, p.y)) * Math.min(1, Math.abs(p.x) / .1) * .92 * k];
const footB = s => s > 0 ? B.ftL : B.ftR, faB = s => s > 0 ? B.faL : B.faR, uaB = s => s > 0 ? B.uaL : B.uaR, thB = s => s > 0 ? B.thL : B.thR, shB = s => s > 0 ? B.shL : B.shR;
const mirX = (s, p) => [p[0] * s, p[1], p[2]];
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
// Position along the arm for t in 0..2
const armP = (s, t) => mirX(s, t < 1 ? mix3(J.shL, J.elL, t) : mix3(J.elL, J.haL, t - 1));
const legP = (s, t) => mirX(s, t < 1 ? mix3(J.hipL, J.knL, t) : mix3(J.knL, J.ftL, t - 1));

const TORSO = [ // y, rx, rz, cx, cz, e
  [.80, .118, .098, 0, 0, 2.3], [.85, .168, .128, 0, -.004, 2.4], [.92, .178, .132, 0, -.004, 2.4], [1.02, .163, .118, 0, .002, 2.4],
  [1.14, .178, .126, 0, .008, 2.5], [1.26, .205, .140, 0, .008, 2.6], [1.35, .205, .130, 0, 0, 2.5], [1.415, .150, .100, 0, -.004, 2.2], [1.45, .085, .078, 0, 0, 2]];
// Inflated copy of part of the torso: base for every kind of body armour
const torso = (inf, y0, y1) => {
  const at = y => { for (let i = 0; i < TORSO.length - 1; i++) if (y <= TORSO[i + 1][0]) { const t = (y - TORSO[i][0]) / (TORSO[i + 1][0] - TORSO[i][0]); return TORSO[i].map((v, k) => lerp(v, TORSO[i + 1][k], t)); } return TORSO.at(-1); };
  const ys = [y0, ...TORSO.map(r => r[0]).filter(y => y > y0 + .01 && y < y1 - .01), y1];
  return ys.map(y => { const r = at(y); return [y, r[1] + inf, r[2] + inf, r[3], r[4], r[5]]; });
};

export const Body = {
  legs(g, o) {
    g.mirror(s => {
      g.bone(legSkin(s)); pc(g, o.pants);
      const P = [], R = [], prof = o.baggy ? [.112, .118, .108, .098, .106, .1, .06] : [.105, .104, .088, .073, .078, .066, .05];
      [-.08, .3, .65, .98, 1.3, 1.65, 1.97].forEach((t, i) => { P.push(legP(s, t)); R.push(prof[i] * (o.thick || 1)); });
      g.tube(P, R, { seg: 10 });
    });
  },
  shoes(g, o) {
    g.mirror(s => {
      const x = J.ftL[0] * s;
      g.bone(footB(s)); pc(g, o.boots || 'L#4a3020');
      // sole + upper with a rounded toe
      const ring = (y, inf, z0, z1, w) => { const a = []; for (let i = 0; i < 12; i++) { const q = i / 12 * TAU, c = Math.cos(q), sn = Math.sin(q), m = (z0 + z1) / 2, h = (z1 - z0) / 2; a.push([x + sn * (w + inf) * (c > 0 ? 1.08 : .9), y, m + Math.sign(c) * Math.pow(Math.abs(c), .8) * (h + inf)]); } return a; };
      g.skinRings([ring(.03, 0, -.085, .165, .062), ring(.065, .004, -.085, .165, .064), ring(.10, -.004, -.078, .12, .06), ring(.145, -.004, -.07, .065, .056), ring(.17, 0, -.066, .055, .056)], { crease: 50 });
      pc(g, o.sole || '#1d1815'); g.skinRings([ring(0, .002, -.088, .165, .062), ring(.034, .009, -.088, .168, .062)], { crease: 40 });
      if (o.tall) { // boot shaft with a cuff
        pc(g, o.boots || 'L#4a3020'); g.bone(shB(s));
        g.tube([legP(s, 1.97), legP(s, 1.7), legP(s, 1.35)], [.068, .078, .09], { seg: 10 });
        pc(g, shade(o.boots?.replace('L', '') || '#4a3020', .75)); g.tube([legP(s, 1.42), legP(s, 1.30)], [.096, .099], { seg: 10 });
      }
    });
  },
  torso(g, o) { g.bone(torsoSkin); pc(g, o.shirt); g.loft(torso(0, .925, 1.45), { seg: 16 }); pc(g, o.pants); g.loft(torso(.002, .80, .95), { seg: 16 }); },
  arms(g, o) {
    g.mirror(s => {
      const long = o.sleeves !== 'short' && o.sleeves !== 'none', skin = o.skin;
      const T = [-.12, .12, .45, .8, 1, 1.25, 1.6, 1.9], R = [.062, .082, .074, .062, .061, .064, .055, .046].map(r => r * (o.beefy || 1));
      const run = (a, b, inf, c) => { const P = [], Q = []; T.forEach((t, i) => { if (t >= a && t <= b) { P.push(armP(s, t)); Q.push(R[i] + inf); } }); pc(g, c); g.bone(armSkin(s)); g.tube(P, Q, { seg: 10 }); };
      if (long) run(-.2, 2, .004, o.shirt); else { run(-.2, 2, 0, skin); if (o.sleeves !== 'none') run(-.2, .8, .016, o.shirt); }
      Body.hand(g, s, o.gloves || skin);
    });
  },
  hand(g, s, c) { // closed fist with individual fingers and thumb
    g.bone(faB(s)); pc(g, c, { rough: .7 });
    const [x, y, z] = mirX(s, J.haL);
    g.push(x, y, z, 0, 0, s * .36);
    g.ball(0, .012, 0, .042, .055, .05, { seg: 10, rows: 6, e: 2.4 });
    for (let i = 0; i < 4; i++) g.ball(-s * .012, -.035 + (i === 0 || i === 3 ? .004 : 0), -.036 + i * .024 + .002, .034, .021, .0135, { seg: 6, rows: 4 });
    g.tube([[-s * .03, .02, .03], [-s * .046, -.006, .046], [-s * .036, -.03, .036]], [.016, .0165, .013], { seg: 6 });
    g.pop();
  },
  head(g, o) {
    const { skin } = o; g.bone(p => [B.head, B.chest, 1 - smooth(1.40, 1.50, p.y)]);
    pc(g, skin, { rough: .68 });
    g.tube([[0, 1.38, -.01], [0, 1.45, -.005], [0, 1.55, 0]], [.075, .066, .07], { seg: 10 }); // neck
    g.bone(B.head);
    g.loft([[1.475, .05, .055, 0, .035], [1.495, .092, .094, 0, .025, 2.3], [1.54, .131, .132, 0, .012, 2.4], [1.60, .150, .151, 0, .004, 2.35], [1.67, .157, .160, 0, 0, 2.25], [1.74, .154, .160, 0, -.004, 2.2], [1.80, .134, .143, 0, -.008, 2.1], [1.84, .096, .105, 0, -.01], [1.862, .045, .05, 0, -.01], [1.866, .004, .004, 0, -.01]], { seg: 16, crease: 80 });
    pc(g, shade(skin, .93), { rough: .68 });
    g.ball(0, 1.628, .163, .026, .03, .031, { seg: 8, rows: 5 }); // nose
    g.mirror(s => { g.push(s * .155, 1.645, -.008, 0, s * .35, 0); g.ball(0, 0, 0, .02, .043, .032, { seg: 8, rows: 5 }); g.pop(); });
    if (o.face !== 'none') Body.face(g, o);
  },
  face(g, o) {
    g.bone(B.head);
    const er = o.eye || .045;
    g.mirror((s, i) => {
      const x = s * .062, r = er * (i && o.wonky ? .82 : 1);
      pc(g, o.eyeWhite || '#ffffff', { rough: .18, emis: o.eyeGlow || .06 }); g.ball(x, 1.682, .132, r, r * 1.06, r * .72, { seg: 12, rows: 7 });
      pc(g, o.pupil || '#0b0b0d', { rough: .1, emis: o.eyeGlow || 0 }); g.ball(x - s * .008, 1.678, .132 + r * .52, r * .48, r * .52, r * .3, { seg: 10, rows: 5 });
      pc(g, '#ffffff', { rough: .1, emis: .5 }); g.ball(x + .008, 1.694, .132 + r * .76, r * .13, r * .13, r * .1, { seg: 5, rows: 3 });
      // brow
      pc(g, o.brow || o.hair || '#3a2718'); g.push(x, 1.74, .15, 0, s * .3, s * (o.angry ?? .26)); g.box(0, 0, 0, .072, .017, .022, .006); g.pop();
    });
    if (!o.noMouth) { pc(g, '#5c2320'); g.push(0, 1.553, .138, -.25, 0, 0); g.ball(0, 0, 0, .036, o.shout ? .024 : .0085, .012, { seg: 10, rows: 4 }); g.pop(); if (o.shout) { pc(g, '#fff'); g.box(0, 1.566, .148, .046, .009, .008, .002); } }
  },
};

// ---------------------------------------------------------------- outfits --
const ring = (g, y, inf, h, c, o) => { pc(g, c, o); g.shell(torso(inf, y - h / 2, y + h / 2), { seg: 16, t: .03 }); };
const headShell = (inf, y0, y1 = 1.868) => { // dome that follows the skull
  const H = [[1.54, .131, .132, 0, .012, 2.4], [1.60, .150, .151, 0, .004, 2.35], [1.67, .157, .160, 0, 0, 2.25], [1.74, .154, .160, 0, -.004, 2.2], [1.80, .134, .143, 0, -.008, 2.1], [1.84, .096, .105, 0, -.01, 2], [1.862, .045, .05, 0, -.01, 2], [1.866, .001, .001, 0, -.01, 2]];
  const out = []; for (const r of H) if (r[0] >= y0 - .031 && r[0] <= y1) out.push([Math.max(r[0], y0) + (r[0] > 1.74 ? inf * (r[0] - 1.7) / .166 : 0), r[1] + inf, r[2] + inf, r[3], r[4], r[5]]);
  out[out.length - 1][1] = out[out.length - 1][2] = .002; return out;
};
const FACE = .62; // half-angle of a face opening

export const Fit = {
  // ----- torso ---
  belt(g, c = 'L', buckle = 'M#c8a24a') { g.bone(torsoSkin); ring(g, .955, .036, .055, c); pc(g, buckle); g.box(0, .955, .172, .06, .05, .016, .008); },
  lorica(g, c = 'M#b9c2cc') { // segmented Roman plate
    g.bone(torsoSkin);
    for (let i = 0; i < 5; i++) { const y = .985 + i * .062; pc(g, i % 2 ? c : shade(c, .9)); g.shell(torso(.030 - i * .001, y, y + .066).map((r, k) => k ? r : [r[0], r[1] + .009, r[2] + .009, r[3], r[4], r[5]]), { seg: 16, t: .02 }); }
    pc(g, c); g.shell(torso(.026, 1.29, 1.41), { seg: 16, t: .02 });
    pc(g, 'M#d1a544'); for (let i = 0; i < 4; i++) g.mirror(s => g.box(s * .028, 1.03 + i * .062, .168 - (i === 3 ? 0 : .002) + i * .002, .022, .018, .014, .004));
    g.mirror(s => { g.bone(p => [B.chest, uaB(s), .55]); for (let i = 0; i < 4; i++) { pc(g, i % 2 ? shade(c, .9) : c); const t = -.12 + i * .17, a = armP(s, t), b = armP(s, t + .2); a[1] += .012; b[1] += .012; g.tube([a, b], [.098 - i * .003, .104 - i * .003], { seg: 12, crease: 40 }); } });
  },
  muscle(g, c = 'M#c89b3c') { // bronze muscle cuirass
    g.bone(torsoSkin); pc(g, c, { rough: .28 }); g.shell(torso(.026, .95, 1.40), { seg: 18, t: .02 });
    g.mirror(s => { g.ball(s * .075, 1.265, .118, .082, .06, .05, { seg: 10, rows: 6 }); for (let i = 0; i < 3; i++) g.ball(s * .04, 1.165 - i * .062, .118 - i * .002, .038, .029, .034, { seg: 8, rows: 5 }); });
    pc(g, shade(c, .8)); g.shell(torso(.036, .94, .965), { seg: 18, t: .02 }); pc(g, 'T'); g.shell(torso(.034, 1.0, 1.035), { seg: 18, t: .02 });
  },
  plate(g, c = 'M#c9d1da') { // knightly breastplate, faulds, gorget
    g.bone(torsoSkin); pc(g, c, { rough: .24 });
    g.loft(torso(.028, .97, 1.42).map(r => [r[0], r[1], r[2] + .02 * Math.sin((r[0] - .97) / .45 * Math.PI), 0, r[4] + .012, 2.2]), { seg: 18 });
    for (let i = 0; i < 3; i++) { pc(g, shade(c, .94 - i * .05), { rough: .28 }); g.shell([[.98 - i * .06, .192 + i * .012, .15 + i * .012], [.905 - i * .06, .208 + i * .012, .165 + i * .012]], { seg: 16 }); }
    pc(g, 'M#d8b45a'); g.box(0, 1.2, .178, .014, .34, .012, .004); pc(g, c); g.shell([[1.385, .13, .12], [1.455, .1, .095], [1.485, .108, .102]], { seg: 14, t: .02 });
  },
  mail(g, c = 'M#8f979f') { // hauberk with a hem
    g.bone(p => [B.pelvis, B.chest, smooth(.96, 1.22, p.y)]); pc(g, c, { metal: .7, rough: .55 }); g.shell([[.70, .215, .175, 0, 0, 2.3], ...torso(.02, .86, 1.43)], { seg: 16 });
    for (let i = 0; i < 9; i++) { pc(g, shade(c, i % 2 ? .82 : 1), { metal: .7, rough: .55 }); g.shell(torso(.026, .90 + i * .058, .917 + i * .058), { seg: 16, t: .01 }); }
    g.mirror(s => { g.bone(armSkin(s)); pc(g, c, { metal: .7, rough: .55 }); g.tube([armP(s, -.1), armP(s, .3), armP(s, .85)], [.088, .094, .084], { seg: 10 }); });
  },
  vest(g, c = '#59624a', pouch = null) { // modern plate carrier
    pouch ||= shade(c, .82); g.bone(torsoSkin); pc(g, c); g.shell(torso(.032, 1.0, 1.36), { seg: 16, t: .03 });
    g.box(0, 1.2, .162, .24, .29, .045, .016); g.box(0, 1.2, -.155, .25, .31, .045, .016);
    g.mirror(s => { g.push(s * .115, 1.385, 0, 0, 0, s * .12); g.box(0, 0, 0, .066, .04, .27, .012); g.pop(); });
    pc(g, pouch); for (let i = -1; i < 2; i++) { g.box(i * .078, 1.105, .198, .066, .105, .045, .012); pc(g, shade(pouch, .8)); g.box(i * .078, 1.147, .203, .07, .03, .048, .008); pc(g, pouch); }
    g.mirror(s => g.box(s * .2, 1.03, .03, .05, .1, .11, .014));
    pc(g, '#22252a'); g.box(.085, 1.31, .19, .05, .085, .03, .008); g.tube([[.1, 1.35, .19], [.105, 1.47, .175]], .005, { seg: 5 });
    pc(g, 'T'); g.box(-.07, 1.28, .189, .1, .075, .008, .003); g.box(0, 1.3, -.182, .17, .08, .008, .003); Fit.armband(g);
  },
  coat(g, c = 'T', trim = '#efe6cf', cuffs = null) { // 18th century tail coat
    g.bone(torsoSkin); pc(g, c); g.shell(torso(.018, .90, 1.43), { seg: 18, t: .02 });
    g.bone(p => [B.pelvis, B.thL, p.x > .02 ? .35 : 0]); g.shell([[.93, .197, .152], [.75, .222, .19, 0, -.02], [.58, .235, .215, 0, -.035]], { seg: 14, arc: [.9, TAU - .9] });
    g.bone(torsoSkin); pc(g, trim); g.mirror(s => { g.push(s * .058, 1.2, .158, 0, s * .2, s * -.07); g.box(0, 0, 0, .034, .38, .014, .005); g.pop(); pc(g, 'M#d9b44c'); for (let i = 0; i < 5; i++) g.ball(s * .056, 1.05 + i * .072, .168, .0125, .0125, .01, { seg: 6, rows: 4 }); pc(g, trim); });
    g.shell([[1.41, .115, .105], [1.475, .094, .09]], { seg: 12, t: .02 });
    g.mirror(s => { g.bone(faB(s)); pc(g, cuffs || trim); g.tube([armP(s, 1.6), armP(s, 1.84)], [.075, .08], { seg: 10 }); });
    // crossed belts
    pc(g, '#f4f0e4'); g.bone(torsoSkin); g.mirror(s => { const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = lerp(-.95, .95, t) * s, y = lerp(1.38, .98, t); const r = torso(.03, y, y + .02)[0]; P.push([Math.sin(a) * r[1], y, Math.cos(a) * r[2]]); } g.tube(P, P.map(() => [.022, .008]), { seg: 6, up: [0, 0, 1], crease: 30 }); });
  },
  tunic(g, c = 'T', hem = .62, trim = null) { // skirted tunic
    g.bone(skirtSkin(.76, .92)); pc(g, c);
    g.shell([[.97, .192, .146], [.9, .222, .178], [.84, .240, .200], [(hem + .84) / 2, .256, .218], [hem, .268, .232]], { seg: 20 });
    if (trim) { pc(g, trim); g.shell([[hem + .035, .269, .233], [hem - .005, .274, .238]], { seg: 20, t: .02 }); }
  },
  pteruges(g, c = 'L#7c3d22', tip = 'M#c8a24a') { // hanging leather strips
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, x = Math.sin(a), z = Math.cos(a); g.bone(skirtSkin(.74, .92)); g.push(x * .262, .81, z * .222, -z * 0 + .0, a, 0); g.push(0, 0, 0, -.12, 0, 0); pc(g, c); g.box(0, 0, 0, .066, .23, .016, .006); pc(g, tip); g.box(0, -.09, .008, .036, .03, .012, .004); g.pop(); g.pop(); }
  },
  robe(g, c = 'T', trim = '#e8c661') {
    g.bone(skirtSkin(.5, .92, .8)); pc(g, c); g.shell([[1.0, .19, .146], [.88, .235, .2], [.7, .262, .235], [.45, .285, .27], [.14, .315, .315]], { seg: 20 });
    pc(g, trim); g.shell([[.19, .314, .312], [.135, .322, .322]], { seg: 20, t: .02 });
    g.bone(torsoSkin); g.box(0, 1.2, .148, .05, .42, .016, .005);
    g.mirror(s => { g.bone(faB(s)); pc(g, c); g.tube([armP(s, 1.1), armP(s, 1.5), armP(s, 1.88)], [.066, .085, .115], { seg: 12 }); pc(g, trim); g.tube([armP(s, 1.86), armP(s, 1.93)], [.119, .121], { seg: 12 }); });
  },
  samurai(g, c = 'T', lace = '#f1e7cf', metal = 'M#33363d') {
    g.bone(torsoSkin); for (let i = 0; i < 6; i++) { const y = .97 + i * .068; pc(g, i % 2 ? metal : c, { rough: .4 }); g.shell(torso(.034, y, y + .064), { seg: 16, t: .02 }); pc(g, lace); g.shell(torso(.036, y + .052, y + .062), { seg: 16, t: .01 }); }
    for (let k = 0; k < 6; k++) { const a = (k + .5) / 6 * TAU, x = Math.sin(a); g.bone(skirtSkin(.74, .92)); g.push(x * .255, .8, Math.cos(a) * .212, 0, a, 0); g.push(0, 0, 0, -.2, 0, 0); for (let i = 0; i < 4; i++) { pc(g, i % 2 ? metal : c, { rough: .4 }); g.box(0, .085 - i * .062, i * .004, .19, .058, .022, .007); pc(g, lace); g.box(0, .085 - i * .062 - .02, .012 + i * .004, .17, .008, .01, .002); } g.pop(); g.pop(); }
    g.mirror(s => { g.bone(p => [uaB(s), B.chest, .25]); g.push(s * .315, 1.29, 0, 0, s * Math.PI / 2, 0); g.push(0, 0, 0, -.42, 0, 0); for (let i = 0; i < 5; i++) { pc(g, i % 2 ? metal : c, { rough: .4 }); g.box(0, .11 - i * .054, .02, .23, .05, .024, .008); pc(g, lace); g.box(0, .092 - i * .054, .033, .21, .008, .008, .002); } g.pop(); g.pop(); });
  },
  bones(g, c = '#e9e2cc') { // skeleton torso
    g.bone(torsoSkin); pc(g, c); g.tube([[0, .86, -.03], [0, 1.1, -.045], [0, 1.42, -.02]], [.035, .032, .032], { seg: 8 });
    for (let i = 0; i < 5; i++) { g.torus(0, 1.09 + i * .066, -.005, .135 + Math.sin(i / 4 * 2.4) * .035, .0145, { seg: 16, tube: 6, sx: 1.18 }); }
    g.box(0, 1.24, .15, .04, .26, .024, .01); g.ball(0, .89, 0, .15, .062, .095, { seg: 12, rows: 5, e: 2.6 }); g.mirror(s => g.tube([[s * .02, 1.4, .09], [s * .2, 1.4, .02]], .018, { seg: 6 }));
  },
  sash(g, c = 'T') { g.bone(torsoSkin); pc(g, c); const P = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, y = 1.18 + Math.sin(a + .1) * .17; const r = torso(.028, y, y + .02)[0]; P.push([Math.sin(a) * r[1], y, Math.cos(a) * r[2]]); } g.tube(P, P.map(() => [.038, .012]), { seg: 6, crease: 30, cap: false }); },
  bandolier(g, c = 'L#51351f', b = 'M#d1a343') { g.bone(torsoSkin); const P = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, y = 1.18 - Math.sin(a + .1) * .17; const r = torso(.03, y, y + .02)[0]; P.push([Math.sin(a) * r[1], y, Math.cos(a) * r[2]]); } pc(g, c); g.tube(P, P.map(() => [.032, .011]), { seg: 6, crease: 30, cap: false }); pc(g, b); P.forEach((p, i) => { if (i % 18 < 5 || i > 13) g.push(p[0] * 1.09, p[1], p[2] * 1.09, 0, 0, .7) && g.cyl(0, 0, 0, .011, .008, .065, { seg: 6 }) && g.pop(); }); },
  scarf(g, c = 'T') { g.bone(B.chest); pc(g, c); g.torus(0, 1.435, .005, .098, .036, { seg: 14, tube: 7 }); g.push(.06, 1.35, .15, -.1, 0, .2); g.box(0, 0, 0, .06, .16, .024, .01); g.pop(); },
  epaulettes(g, c = 'M#e0b94f') { g.mirror(s => { g.bone(p => [B.chest, uaB(s), .5]); pc(g, c); g.ball(s * .235, 1.415, 0, .08, .025, .07, { seg: 10, rows: 4 }); for (let i = 0; i < 7; i++) { const a = lerp(-1.3, 1.3, i / 6); g.cyl(s * (.24 + Math.cos(a) * .072), 1.385, Math.sin(a) * .064, .009, .007, .06, { seg: 5 }); } }); },
  // ----- limbs ---
  pauldrons(g, c = 'M#c9d1da', size = 1) { g.mirror(s => { g.bone(p => [B.chest, uaB(s), .6]); for (let i = 0; i < 3; i++) { pc(g, shade(c, 1 - i * .07), { rough: .26 }); const p = armP(s, .02 + i * .17); g.push(p[0], p[1] + .02, p[2], 0, 0, s * .47); g.ball(0, 0, 0, (.115 - i * .008) * size, (.09 - i * .004) * size, (.115 - i * .008) * size, { seg: 12, rows: 5, from: .38, to: 1 }); g.pop(); } }); },
  armplates(g, c = 'M#c9d1da') { g.mirror(s => { pc(g, c, { rough: .28 }); g.bone(faB(s)); g.tube([armP(s, 1.18), armP(s, 1.5), armP(s, 1.82)], [.08, .076, .066], { seg: 10 }); g.bone(uaB(s)); g.tube([armP(s, .45), armP(s, .85)], [.09, .08], { seg: 10 }); g.bone(faB(s)); const e = armP(s, 1.02); g.ball(e[0], e[1], e[2], .078, .07, .082, { seg: 10, rows: 6 }); }); },
  bracers(g, c = 'L#6b4426') { g.mirror(s => { g.bone(faB(s)); pc(g, c); g.tube([armP(s, 1.3), armP(s, 1.8)], [.074, .062], { seg: 10 }); pc(g, shade(c, .65)); g.tube([armP(s, 1.4), armP(s, 1.45)], .076, { seg: 10 }); g.tube([armP(s, 1.65), armP(s, 1.7)], .071, { seg: 10 }); }); },
  legplates(g, c = 'M#c9d1da') { g.mirror(s => { pc(g, c, { rough: .28 }); g.bone(thB(s)); g.tube([legP(s, .28), legP(s, .82)], [.122, .096], { seg: 10 }); g.bone(shB(s)); g.tube([legP(s, 1.14), legP(s, 1.4), legP(s, 1.9)], [.09, .096, .07], { seg: 10 }); const k = legP(s, 1); g.ball(k[0], k[1], k[2] + .02, .09, .08, .092, { seg: 10, rows: 6 }); g.bone(footB(s)); g.ball(J.ftL[0] * s, .09, .055, .072, .062, .125, { seg: 10, rows: 6 }); }); },
  greaves(g, c = 'M#c89b3c') { g.mirror(s => { pc(g, c); g.bone(shB(s)); g.tube([legP(s, 1.02), legP(s, 1.2), legP(s, 1.45), legP(s, 1.88)], [[.07, .075], [.09, .096], [.092, .095], [.066, .066]], { seg: 10 }); }); },
  kneepads(g, c = '#33372f') { g.mirror(s => { const k = legP(s, 1.0); pc(g, c); g.bone(p => [thB(s), shB(s), .5]); g.ball(k[0], k[1], k[2] + .045, .066, .078, .05, { seg: 10, rows: 5, e: 2.8 }); }); },
  puttees(g, c = '#8b7a56') { g.mirror(s => { g.bone(shB(s)); for (let i = 0; i < 6; i++) { pc(g, i % 2 ? c : shade(c, .86)); g.tube([legP(s, 1.18 + i * .12), legP(s, 1.31 + i * .12)], [.088 - i * .003, .085 - i * .003], { seg: 10 }); } }); },
  wraps(g, c = '#d8cba6') { g.mirror(s => { g.bone(shB(s)); pc(g, c); g.tube([legP(s, 1.15), legP(s, 1.4), legP(s, 1.95)], [.083, .087, .064], { seg: 10 }); pc(g, 'L#5a3a20'); for (let i = 0; i < 4; i++) g.tube([legP(s, 1.25 + i * .17), legP(s, 1.28 + i * .17)], .09 - i * .006, { seg: 10 }); }); },
  furBoots(g, c = '#8a6a48') { g.mirror(s => { g.bone(shB(s)); pc(g, c); for (let i = 0; i < 4; i++) g.tube([legP(s, 1.3 + i * .15), legP(s, 1.5 + i * .15)], [.112 - i * .006, .088 - i * .004], { seg: 9, crease: 20 }); }); },
  armband(g, c = 'T') { g.mirror(s => { g.bone(uaB(s)); pc(g, c); g.tube([armP(s, .42), armP(s, .68)], [.088, .08], { seg: 10 }); }); },
  holster(g, c = 'L#2d2a26') { g.bone(B.thR); pc(g, c); g.box(-.225, .76, .0, .05, .17, .08, .014); pc(g, '#1a1c20'); g.box(-.225, .86, .01, .034, .06, .05, .008); },
  // ----- back ---
  pack(g, c = '#6a6a4c') { g.bone(B.chest); pc(g, c); g.box(0, 1.2, -.235, .32, .36, .16, .035); pc(g, shade(c, .85)); g.box(0, 1.36, -.245, .33, .08, .175, .025); g.mirror(s => g.box(s * .185, 1.13, -.225, .06, .19, .11, .018)); pc(g, shade(c, 1.2)); g.push(0, 1.45, -.235, 0, 0, Math.PI / 2); g.cyl(0, 0, 0, .062, .062, .36, { seg: 12, b: .012 }); g.pop(); pc(g, 'L#3a2a1c'); g.mirror(s => g.box(s * .09, 1.45, -.235, .024, .132, .132, .01)); },
  quiver(g, c = 'L#6e4526', f = 'T') { g.bone(B.chest); g.push(-.06, 1.24, -.19, .1, 0, -.38); pc(g, c); g.cyl(0, 0, 0, .05, .062, .42, { seg: 10, b: .01 }); pc(g, shade(c, .7)); g.cyl(0, .19, 0, .066, .066, .035, { seg: 10 }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; const x = Math.cos(a) * .032, z = Math.sin(a) * .032; pc(g, '#d9b98a'); g.cyl(x, .25, z, .006, .006, .14, { seg: 5 }); pc(g, f); g.box(x, .3, z, .034, .075, .005, .001); g.box(x, .3, z, .005, .075, .034, .001); } g.pop(); },
  tanks(g, c = 'M#b04a32') { g.bone(B.chest); g.mirror(s => { pc(g, c, { rough: .45, metal: .4 }); g.cyl(s * .085, 1.21, -.235, .08, .08, .4, { seg: 12, b: .035 }); pc(g, '#2b2d30'); g.cyl(s * .085, 1.43, -.235, .025, .025, .06, { seg: 8 }); g.box(s * .085, 1.21, -.235, .17, .025, .17, .005); }); g.tube([[-.08, 1.0, -.24], [-.24, .92, -.2], [-.34, 1.0, .02]], .015, { seg: 6 }); },
  medpack(g) { g.bone(B.chest); pc(g, '#f2f2ee'); g.box(0, 1.2, -.235, .32, .34, .17, .035); pc(g, '#d6322d'); g.box(0, 1.2, -.324, .19, .06, .012, .003); g.box(0, 1.2, -.324, .06, .19, .012, .003); },
  cape(g, c = 'T', len = .62, trim = null) { // skinned to its own spring bone
    g.bone(p => [B.chest, B.cape, smooth(1.40, .95, p.y) || (1 - smooth(.95, 1.40, p.y))]); pc(g, c, { rough: .9 });
    const y = 1.42, hem = y - len - .1, cols = [], n = 12;
    for (let i = 0; i <= n; i++) { const q = i / n, u = q * 2 - 1, c1 = [], c2 = []; for (let j = 0; j <= 6; j++) { const t = j / 6, w = lerp(.21, .33, t), fold = Math.sin(q * 15) * .018 * t, z = lerp(-.115, -.29, t) + Math.abs(u) ** 3 * lerp(.1, .07, t) + fold; c1.push([u * w, lerp(y, hem, t), z]); c2.push([u * w, lerp(y, hem, t), z - .016]); } cols.push([...c1, ...c2.reverse()]); }
    g.skinRings(cols, { crease: 60 }); if (trim) { pc(g, trim); g.bone(B.chest); g.torus(0, 1.42, -.005, .13, .03, { seg: 14, tube: 6, sx: 1.25 }); }
  },
  furCollar(g, c = '#7a6047') { g.bone(B.chest); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; pc(g, shade(c, i % 2 ? 1 : .82)); g.ball(Math.sin(a) * .16, 1.42 - Math.cos(a) * .015, Math.cos(a) * .112, .066, .046, .055, { seg: 7, rows: 4 }); } },
  // ----- heads ---
  hair(g, c = '#4a2f1b', style = 'short') {
    g.bone(B.head); pc(g, c, { rough: .7 });
    if (style === 'bald') return; if (style === 'under') { g.shell([[1.78, .168, .175], [1.66, .17, .172, 0, -.006], [1.55, .145, .14, 0, -.03]], { seg: 14, arc: [1.25, TAU - 1.25], t: .02 }); return; }
    g.shell(headShell(.015, 1.70), { seg: 16, arc: [FACE + .1, TAU - FACE - .1] }); g.shell(headShell(.02, 1.775), { seg: 16 });
    if (style === 'short') { g.shell(headShell(.013, 1.60).slice(0, 4), { seg: 12, arc: [1.7, TAU - 1.7] }); for (let i = 0; i < 5; i++) g.ball(-.08 + i * .04, 1.80, .122 - Math.abs(i - 2) * .008, .032, .03, .03, { seg: 6, rows: 4 }); }
    if (style === 'long') { g.shell([[1.80, .16, .17, 0, -.01], [1.6, .175, .17, 0, -.02], [1.42, .17, .15, 0, -.04], [1.34, .13, .1, 0, -.07]], { seg: 14, arc: [1.15, TAU - 1.15], t: .035 }); g.ball(.05, 1.80, .115, .07, .035, .04, { seg: 7, rows: 4 }); }
    if (style === 'wild') for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .03 + (i % 4) * .036; g.push(Math.sin(a) * r * 1.1, 1.86 - (i % 4) ** 2 * .009, Math.cos(a) * r - .02, Math.cos(a) * .7, 0, -Math.sin(a) * .7); g.lathe([[.05, -.03], [.036, .04], [.003, .12]], 6); g.pop(); }
    if (style === 'mohawk') for (let i = 0; i < 7; i++) { const a = -.75 + i * .38; g.push(0, 1.7 + Math.cos(a) * .15, -Math.sin(a) * .16 - .0, -a, 0, 0); g.lathe([[.034, -.02], [.028, .06], [.004, .13]], 6); g.pop(); }
    if (style === 'topknot') { g.ball(0, 1.885, -.05, .042, .05, .042, { seg: 8, rows: 5 }); pc(g, 'T'); g.torus(0, 1.855, -.05, .034, .012, { seg: 10, tube: 5 }); }
  },
  beard(g, c = '#8a5a2b', len = .1) { g.bone(B.head); pc(g, c, { rough: .8 }); g.shell([[1.625, .163, .164, 0, .006, 2.3], [1.56, .155, .16, 0, .014, 2.3], [1.5, .115, .125, 0, .032], [1.475 - len * .5, .08, .075, 0, .075], [1.47 - len, .015, .015, 0, .1]], { seg: 12, arc: [-1.45, 1.45], t: .05 }); g.mirror(s => g.push(s * .032, 1.588, .165, 0, 0, s * -.35) && g.ball(0, 0, 0, .042, .015, .02, { seg: 7, rows: 4 }) && g.pop()); },
  galea(g, c = 'M#b9c2cc', crest = 'T', across = false) { // Roman helmet
    g.bone(B.head); pc(g, c, { rough: .27 }); g.shell(headShell(.022, 1.70), { seg: 18, t: .02 }); pc(g, 'M#d1a544'); g.shell([[1.70, .184, .188], [1.728, .183, .187]], { seg: 18, t: .02 });
    g.push(0, 1.745, .165, .5, 0, 0); g.box(0, 0, 0, .24, .02, .07, .008); g.pop(); pc(g, c);
    g.shell([[1.72, .18, .184], [1.60, .186, .2, 0, -.012], [1.545, .215, .25, 0, -.02]], { seg: 10, arc: [2.0, TAU - 2.0], t: .018 });
    g.mirror(s => { g.push(s * .152, 1.6, .055, 0, s * 1.2, 0); g.slab([[-.05, .11], [.05, .11], [.06, .02], [.035, -.075], [-.025, -.06], [-.045, .02]], .018, { b: .008 }); g.pop(); });
    if (crest) Fit.crest(g, crest, across);
  },
  crest(g, c = 'T', across = false) { g.bone(B.head); g.push(0, 0, 0, 0, across ? Math.PI / 2 : 0, 0); pc(g, 'M#d1a544'); g.box(0, 1.89, -.01, .028, .05, .07, .006); for (let i = 0; i < 13; i++) { const a = lerp(-1.15, 1.55, i / 12); pc(g, i % 2 ? c : shade(c.length > 1 ? c : c + '#ffffff', .84)); g.push(0, 1.68 + Math.cos(a) * .205, -.01 - Math.sin(a) * .205, -a, 0, 0); g.box(0, .06, 0, .046, .125, .058, .014, { tz: 1.3 }); g.pop(); } g.pop(); },
  greatHelm(g, c = 'M#c9d1da', plume = 'T') {
    g.bone(B.head); pc(g, c, { rough: .24 }); g.loft([[1.475, .165, .175, 0, .008, 2.3], [1.62, .186, .196, 0, .004, 2.3], [1.76, .184, .192, 0, 0, 2.3], [1.84, .15, .158, 0, -.005], [1.885, .07, .075, 0, -.008], [1.893, .002, .002, 0, -.008]], { seg: 20, crease: 35 });
    pc(g, '#08090b', { rough: 1 }); g.mirror(s => { g.push(s * .072, 1.69, .186, 0, s * .36, 0); g.box(0, 0, 0, .105, .02, .02, .003); g.pop(); for (let i = 0; i < 6; i++) g.ball(s * (.05 + (i % 3) * .03), 1.585 - (i > 2 ? .03 : 0), .191 - (i % 3) * .012, .008, .008, .008, { seg: 5, rows: 3 }); });
    pc(g, 'M#d8b45a'); g.box(0, 1.65, .199, .024, .31, .014, .005); g.shell([[1.715, .194, .202], [1.738, .193, .201]], { seg: 20 });
    if (plume) { pc(g, plume); g.tube([[0, 1.88, -.02], [0, 1.99, -.05], [0, 2.02, -.15], [0, 1.94, -.26], [0, 1.80, -.31]], [.022, .045, .06, .05, .008], { seg: 8 }); }
  },
  kettle(g, c = 'M#aab2bb') { g.bone(B.head); pc(g, c); g.lathe([[.25, 1.735], [.255, 1.745], [.185, 1.775], [.175, 1.82], [.12, 1.885], [.02, 1.91]], 18, { crease: 35 }); },
  coif(g, c = 'M#8f979f') { g.bone(p => [B.head, B.chest, 1 - smooth(1.42, 1.52, p.y)]); pc(g, c, { metal: .7, rough: .55 }); g.shell(headShell(.018, 1.76), { seg: 16 }); g.shell([[1.80, .17, .176], [1.62, .172, .172], [1.5, .15, .145], [1.42, .19, .15]], { seg: 14, arc: [FACE + .12, TAU - FACE - .12] }); g.shell([[1.525, .152, .16, 0, .012], [1.47, .13, .13, 0, .01], [1.41, .19, .15]], { seg: 14 }); },
  nasal(g, c = 'M#a9b1ba') { g.bone(B.head); pc(g, c); g.shell([[1.725, .18, .184], [1.80, .158, .165], [1.88, .085, .09], [1.925, .004, .004]], { seg: 16 }); pc(g, 'M#c8a24a'); g.shell([[1.715, .186, .19], [1.75, .184, .188]], { seg: 16, t: .02 }); g.box(0, 1.655, .187, .028, .15, .018, .006); g.box(0, 1.84, .1, .02, .16, .03, .004); },
  horns(g, c = '#e8dcc0') { Fit.nasal(g); g.bone(B.head); g.mirror(s => { pc(g, 'M#c8a24a'); g.ball(s * .17, 1.79, 0, .042, .042, .042, { seg: 8, rows: 5 }); pc(g, c); g.tube([[s * .17, 1.79, 0], [s * .27, 1.82, .01], [s * .325, 1.91, .03], [s * .32, 2.02, .05]], [.04, .034, .022, .003], { seg: 8 }); }); },
  bearHood(g, c = '#6d4b2f') { g.bone(B.head); pc(g, c, { rough: .95 }); g.shell(headShell(.045, 1.72), { seg: 14, t: .04 }); g.shell([[1.80, .2, .2], [1.6, .2, .19, 0, -.02], [1.44, .22, .17, 0, -.03]], { seg: 12, arc: [.95, TAU - .95], t: .05 }); g.mirror(s => { pc(g, c); g.ball(s * .12, 1.9, .02, .05, .052, .03, { seg: 8, rows: 5 }); pc(g, '#c49a77'); g.ball(s * .12, 1.9, .04, .03, .032, .018, { seg: 7, rows: 4 }); pc(g, '#111'); g.ball(s * .06, 1.875, .175, .014, .014, .012, { seg: 6, rows: 4 }); }); pc(g, shade(c, 1.25)); g.ball(0, 1.835, .195, .06, .042, .07, { seg: 9, rows: 5 }); pc(g, '#161210'); g.ball(0, 1.852, .26, .022, .016, .016, { seg: 6, rows: 4 }); pc(g, '#fff6df'); g.mirror(s => g.push(s * .035, 1.79, .235, Math.PI, 0, 0) && g.lathe([[.01, 0], [.001, .035]], 5) && g.pop()); },
  hood(g, c = 'T') { g.bone(p => [B.head, B.chest, 1 - smooth(1.42, 1.54, p.y)]); pc(g, c, { rough: .92 }); g.shell([[1.64, .178, .185], [1.74, .18, .19], [1.83, .15, .165, 0, -.015], [1.89, .08, .1, 0, -.04], [1.93, .004, .01, 0, -.08]], { seg: 14, arc: [FACE, TAU - FACE], t: .025 }); g.shell(headShell(.024, 1.79), { seg: 14, t: .02 }); g.shell([[1.66, .18, .187], [1.52, .17, .172], [1.43, .2, .165], [1.37, .235, .17]], { seg: 14, arc: [FACE, TAU - FACE], t: .025 }); g.shell([[1.47, .15, .155], [1.36, .225, .175]], { seg: 14 }); },
  brodie(g, c = '#5c6147') { g.bone(B.head); pc(g, c, { rough: .6, metal: .25 }); g.lathe([[.238, 1.735], [.24, 1.745], [.19, 1.778], [.168, 1.83], [.105, 1.88], [.01, 1.895]], 18, { crease: 45 }); pc(g, 'L#3a2a1c'); g.mirror(s => g.tube([[s * .158, 1.74, .03], [s * .15, 1.58, .04], [s * .06, 1.49, .1]], .008, { seg: 5 })); },
  combatHelmet(g, c = '#4e5740', nvg = true, band = 'T') { g.bone(B.head); pc(g, c, { rough: .75 }); g.shell(headShell(.032, 1.72), { seg: 18, t: .03 }); g.shell([[1.74, .188, .19], [1.63, .192, .19, 0, -.008]], { seg: 14, arc: [1.05, TAU - 1.05], t: .03 }); pc(g, band); g.shell([[1.735, .194, .197], [1.762, .193, .196]], { seg: 18 }); pc(g, '#1c1f22'); g.mirror(s => { g.box(s * .186, 1.7, .0, .02, .035, .15, .006); g.tube([[s * .16, 1.64, .05], [s * .14, 1.52, .07], [s * .03, 1.475, .1]], .008, { seg: 5 }); }); if (nvg) { g.box(0, 1.81, .175, .055, .06, .035, .008); g.mirror(s => { g.push(s * .036, 1.865, .19, .4, 0, 0); g.cyl(0, 0, 0, .024, .026, .09, { seg: 9, axis: 'z', b: .005 }); pc(g, 'G#46e07a'); g.cyl(0, 0, .046, .019, .019, .006, { seg: 9, axis: 'z' }); pc(g, '#1c1f22'); g.pop(); }); } },
  goggles(g, c = '#1b1d20', lens = '#e8a33a') { g.bone(B.head); pc(g, c); g.shell([[1.655, .164, .168], [1.715, .163, .167]], { seg: 16, t: .02 }); pc(g, c); g.box(0, 1.685, .155, .2, .09, .05, .022); pc(g, lens, { rough: .08, metal: .3, emis: .1 }); g.box(0, 1.685, .172, .17, .062, .03, .018); },
  gasmask(g, c = '#3a3f37') { g.bone(B.head); pc(g, c, { rough: .5 }); g.loft([[1.49, .06, .05, 0, .08], [1.53, .115, .11, 0, .055], [1.62, .15, .14, 0, .03], [1.72, .158, .148, 0, .02], [1.77, .15, .13, 0, .015]], { seg: 14 }); g.mirror(s => { g.push(s * .066, 1.68, .165, 0, s * .3, 0); pc(g, 'M#777d80'); g.cyl(0, 0, 0, .05, .046, .035, { seg: 12, axis: 'z', b: .006 }); pc(g, '#d7a441', { rough: .08, emis: .25 }); g.cyl(0, 0, .014, .038, .038, .014, { seg: 12, axis: 'z' }); g.pop(); }); pc(g, '#2a2d2a'); g.push(0, 1.575, .19, .3, 0, 0); g.cyl(0, 0, .03, .05, .05, .09, { seg: 12, axis: 'z', b: .008 }); pc(g, 'M#8a8f92'); g.cyl(0, 0, .078, .038, .038, .008, { seg: 12, axis: 'z' }); g.pop(); },
  beret(g, c = 'T') { g.bone(B.head); pc(g, c, { rough: .95 }); g.shell([[1.735, .172, .176], [1.77, .171, .175]], { seg: 16, t: .03 }); g.push(-.03, 1.835, -.01, 0, 0, .16); g.ball(0, 0, 0, .2, .068, .195, { seg: 14, rows: 6 }); g.pop(); pc(g, 'M#e0b94f'); g.box(.07, 1.78, .165, .03, .038, .012, .004); },
  tricorne(g, c = '#25211f', trim = 'M#d9b44c') { g.bone(B.head); pc(g, c, { rough: .85 }); g.lathe([[.17, 1.755], [.16, 1.83], [.125, 1.875], [.02, 1.885]], 16); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + Math.PI; g.push(Math.sin(a) * .155, 1.80, Math.cos(a) * .155, 0, a, 0); g.push(0, 0, 0, .22, 0, 0); pc(g, c, { rough: .85 }); g.slab([[-.21, -.05], [.21, -.05], [.17, .035], [0, .075], [-.17, .035]], .024, { b: .006, bend: 1.7 }); pc(g, trim); g.tube([[-.17, .037, .012 - .05], [-.08, .06, 0], [0, .076, .012], [.08, .06, 0], [.17, .037, .012 - .05]], .008, { seg: 5 }); g.pop(); g.pop(); } },
  shako(g, c = '#22242b', plume = 'T') { g.bone(B.head); pc(g, c); g.lathe([[.168, 1.745], [.162, 1.80], [.182, 1.98], [.186, 1.99], [.17, 2.0], [.01, 2.002]], 16, { crease: 35 }); pc(g, '#0e0f12', { rough: .25 }); g.push(0, 1.752, .15, .35, 0, 0); g.ball(0, 0, .02, .135, .012, .09, { seg: 12, rows: 4 }); g.pop(); pc(g, 'M#e0b94f'); g.shell([[1.975, .187, .187], [1.998, .19, .19]], { seg: 16, t: .02 }); g.slab([[0, 1.95], [.045, 1.9], [.032, 1.84], [0, 1.82], [-.032, 1.84], [-.045, 1.9]].map(p => [p[0], p[1]]).reverse(), .37, { b: .01 }); pc(g, plume); g.tube([[0, 1.98, .14], [0, 2.08, .145], [0, 2.17, .14]], [.02, .04, .008], { seg: 8 }); },
  bearskin(g, c = '#17151a') { g.bone(B.head); pc(g, c, { rough: 1 }); for (let i = 0; i < 5; i++) g.loft([[1.75 + i * .065, .19 - Math.abs(i - 2) * .01, .19 - Math.abs(i - 2) * .01], [1.835 + i * .065, .165 - (i > 3 ? .05 : 0), .165 - (i > 3 ? .05 : 0)]], { seg: 14, crease: 20 }); pc(g, 'M#e0b94f'); g.box(0, 1.84, .19, .08, .09, .02, .008); },
  kabuto(g, c = 'M#2e3138', gold = 'M#e0b94f', mask = false) {
    g.bone(B.head); pc(g, c, { rough: .3 }); g.shell(headShell(.028, 1.73), { seg: 18, t: .02 }); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.tube([[Math.sin(a) * .185, 1.75, Math.cos(a) * .187], [Math.sin(a) * .155, 1.84, Math.cos(a) * .165], [Math.sin(a) * .04, 1.892, Math.cos(a) * .04]], .006, { seg: 4 }); }
    for (let i = 0; i < 4; i++) { pc(g, i % 2 ? c : 'T'); g.shell([[1.74 - i * .05, .19 + i * .016, .19 + i * .014, 0, -.01], [1.68 - i * .05, .21 + i * .018, .21 + i * .016, 0, -.01]], { seg: 12, arc: [1.15, TAU - 1.15], t: .016 }); }
    pc(g, c); g.push(0, 1.76, .19, .35, 0, 0); g.box(0, 0, 0, .27, .02, .07, .008); g.pop();
    pc(g, gold, { rough: .2 }); g.mirror(s => g.tube([[s * .02, 1.80, .19], [s * .09, 1.86, .2], [s * .135, 1.96, .2], [s * .125, 2.08, .195]], [[.03, .009], [.036, .009], [.027, .008], [.003, .003]], { seg: 6, crease: 30 })); g.ball(0, 1.805, .195, .034, .034, .014, { seg: 10, rows: 5 });
    if (mask) { pc(g, '#7e1c1c', { rough: .35 }); g.shell([[1.655, .164, .172, 0, .006, 2.3], [1.56, .148, .166, 0, .014, 2.3], [1.485, .09, .115, 0, .04]], { seg: 12, arc: [-1.2, 1.2], t: .03 }); pc(g, '#f6efda'); g.mirror(s => { g.push(s * .035, 1.55, .18, 0, 0, 0); g.lathe([[.009, 0], [.001, .035]], 5); g.pop(); }); }
  },
  jingasa(g, c = 'T#e6e6e6') { g.bone(B.head); pc(g, c, { rough: .4 }); g.lathe([[.31, 1.745], [.313, 1.755], [.16, 1.84], [.02, 1.915]], 18, { crease: 25 }); pc(g, 'M#e0b94f'); g.ball(0, 1.92, 0, .02, .02, .02, { seg: 7, rows: 4 }); },
  ninja(g, c = '#23252d') { g.bone(B.head); pc(g, c, { rough: .9 }); g.shell(headShell(.018, 1.745), { seg: 16, t: .02 }); g.shell([[1.63, .167, .17, 0, .004, 2.3], [1.55, .155, .157, 0, .01, 2.3], [1.47, .1, .105, 0, .02], [1.42, .1, .1]], { seg: 16, t: .02 }); g.shell([[1.78, .165, .173], [1.6, .168, .168]], { seg: 12, arc: [FACE + .35, TAU - FACE - .35], t: .02 }); pc(g, 'T'); g.shell([[1.735, .179, .183], [1.785, .172, .178]], { seg: 16, t: .02 }); g.mirror(s => { g.push(s * .03, 1.72, -.2, .5, 0, s * .25); g.box(0, -.07, 0, .045, .18, .012, .004); g.pop(); }); },
  wizardHat(g, c = 'T', band = 'M#e0b94f') { g.bone(B.head); pc(g, c, { rough: .85 }); g.lathe([[.33, 1.75], [.335, 1.76], [.19, 1.785], [.165, 1.83]], 18); g.tube([[0, 1.80, 0], [0, 1.95, -.01], [.02, 2.1, -.05], [.05, 2.21, -.13], [.07, 2.24, -.21]], [.165, .115, .068, .035, .004], { seg: 12 }); pc(g, band); g.shell([[1.785, .182, .182], [1.83, .172, .172]], { seg: 16, t: .02 }); pc(g, 'G#ffe27a'); g.ball(0, 1.81, .175, .024, .024, .012, { seg: 6, rows: 4 }); },
  crown(g, c = 'M#f0c24b') { g.bone(B.head); pc(g, c, { rough: .2 }); g.shell([[1.76, .172, .176], [1.82, .178, .182]], { seg: 18, t: .02 }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.push(Math.sin(a) * .176, 1.855, Math.cos(a) * .18, 0, a, 0); pc(g, c, { rough: .2 }); g.slab([[-.045, -.045], [.045, -.045], [0, .05]], .014, { b: .004 }); pc(g, i % 2 ? '#d6322d' : '#3f7ee8', { rough: .1, emis: .15 }); g.ball(0, .058, 0, .017, .017, .017, { seg: 6, rows: 4 }); g.pop(); } },
  bandana(g, c = 'T') { g.bone(B.head); pc(g, c, { rough: .9 }); g.shell(headShell(.017, 1.735), { seg: 16 }); g.shell([[1.725, .175, .179], [1.765, .173, .177]], { seg: 16, t: .02 }); g.push(0, 1.72, -.19, .4, 0, .15); g.box(-.03, -.06, 0, .05, .14, .014, .004); g.box(.035, -.05, 0, .05, .12, .014, .004); g.pop(); },
  eyepatch(g) { g.bone(B.head); pc(g, '#17130f'); g.push(.064, 1.682, .172, 0, .25, 0); g.ball(0, 0, 0, .05, .05, .022, { seg: 10, rows: 5 }); g.pop(); g.push(0, 1.71, 0, 0, 0, -.2); g.torus(0, 0, 0, .166, .007, { seg: 18, tube: 5 }); g.pop(); },
  strawHat(g, c = '#dcb765') { g.bone(B.head); pc(g, c, { rough: .95 }); g.lathe([[.31, 1.755], [.315, 1.77], [.17, 1.785], [.155, 1.86], [.11, 1.895], [.01, 1.9]], 16, { crease: 30 }); pc(g, 'T'); g.shell([[1.785, .176, .176], [1.82, .168, .168]], { seg: 16 }); },
  gladiatorHelm(g, c = 'M#c89b3c') { g.bone(B.head); pc(g, c, { rough: .25 }); g.shell(headShell(.03, 1.60), { seg: 18, t: .025 }); g.lathe([[.27, 1.755], [.275, 1.768], [.19, 1.80]], 18); g.loft([[1.475, .12, .13, 0, .03], [1.53, .16, .17, 0, .01, 2.3], [1.62, .18, .187, 0, .004, 2.3]], { seg: 16 }); pc(g, '#0a0a0c', { rough: 1 }); for (let y = 0; y < 3; y++) for (let x = -3; x < 4; x++) { const a = x * .22; g.ball(Math.sin(a) * .186, 1.665 + y * .032 - .02, Math.cos(a) * .19, .011, .01, .006, { seg: 5, rows: 3 }); } pc(g, c); g.box(0, 1.92, -.02, .026, .1, .26, .01); pc(g, 'T'); g.tube([[0, 1.95, .12], [0, 2.02, .0], [0, 1.98, -.16], [0, 1.86, -.27]], [[.02, .03], [.03, .055], [.03, .05], [.01, .01]], { seg: 6 }); },
  skull(g, c = '#ece5d0') { g.bone(B.head); pc(g, c, { rough: .6 }); g.loft([[1.56, .1, .115, 0, .02, 2.3], [1.6, .14, .14, 0, .01, 2.4], [1.68, .16, .162, 0, 0, 2.3], [1.76, .156, .162], [1.82, .12, .13, 0, -.008], [1.862, .04, .045, 0, -.01], [1.866, .002, .002]], { seg: 16 }); g.box(0, 1.515, .07, .15, .055, .13, .02); pc(g, '#0b090a', { rough: 1 }); g.mirror(s => g.ball(s * .063, 1.685, .137, .046, .044, .034, { seg: 10, rows: 5 })); g.ball(0, 1.62, .155, .016, .024, .014, { seg: 5, rows: 4 }); pc(g, 'G#ff5533'); g.mirror(s => g.ball(s * .063, 1.685, .162, .015, .015, .015, { seg: 6, rows: 4 })); pc(g, c); for (let i = -3; i < 4; i++) g.box(i * .02, 1.555, .137 - Math.abs(i) * .003, .015, .032, .014, .003); g.bone(p => [B.head, B.chest, 1 - smooth(1.40, 1.5, p.y)]); g.tube([[0, 1.38, -.02], [0, 1.56, -.01]], .035, { seg: 7 }); },
  // ----- mech ---
  mechHead(g, c = 'T') { g.bone(B.head); pc(g, c, { rough: .4, metal: .35 }); g.box(0, 1.63, -.01, .3, .2, .3, .05, { tx: .8, tz: .75, oz: -.02 }); pc(g, '#17191d'); g.box(0, 1.63, .13, .24, .075, .06, .02); pc(g, 'G#ffb52e'); g.box(0, 1.63, .155, .19, .026, .022, .006); pc(g, 'M#50565e'); g.mirror(s => { g.box(s * .17, 1.65, -.02, .05, .13, .17, .015); g.tube([[s * .17, 1.7, -.08], [s * .19, 1.95, -.12]], .006, { seg: 5 }); }); g.cyl(0, 1.49, 0, .09, .08, .1, { seg: 12 }); },
  mechBody(g, c = 'T') {
    g.bone(torsoSkin); g.bone(B.chest); pc(g, c, { rough: .42, metal: .35 }); g.box(0, 1.26, .0, .48, .32, .34, .06, { tx: 1.1, tz: .85 }); g.box(0, 1.22, .18, .2, .2, .12, .035); pc(g, '#17191d'); g.mirror(s => { for (let i = 0; i < 4; i++) g.box(s * .165, 1.17 + i * .036, .172, .1, .018, .02, .004); }); pc(g, 'G#5fd2ff'); g.cyl(0, 1.24, .243, .045, .045, .012, { seg: 14, axis: 'z' });
    pc(g, 'M#4a5058'); g.mirror(s => { g.cyl(s * .12, 1.33, -.22, .06, .075, .3, { seg: 12, b: .012 }); pc(g, 'G#ff8a2e'); g.cyl(s * .12, 1.175, -.22, .05, .05, .012, { seg: 12 }); pc(g, 'M#4a5058'); }); g.bone(torsoSkin); g.loft([[.92, .12, .1], [1.0, .1, .085], [1.1, .13, .1]], { seg: 12 });
    g.bone(B.pelvis); pc(g, c, { rough: .42, metal: .35 }); g.box(0, .89, 0, .3, .13, .24, .035); pc(g, 'M#50565e'); g.box(0, .85, .1, .1, .14, .08, .02);
    g.mirror(s => {
      const f = (b, a, z, w, d, cc, o = {}) => { g.bone(b); pc(g, cc, { rough: .42, metal: .35 }); const m = a.map((v, i) => (v + z[i]) / 2), L = Math.hypot(a[0] - z[0], a[1] - z[1]); g.push(m[0], m[1], m[2], 0, 0, Math.atan2(z[0] - a[0], a[1] - z[1])); g.box(0, 0, 0, w, L * .74, d, .025, o); g.pop(); };
      const ball = (b, p, r) => { g.bone(b); pc(g, 'M#50565e'); g.ball(p[0], p[1], p[2], r, r, r, { seg: 12, rows: 7 }); };
      ball(uaB(s), armP(s, 0), .095); ball(faB(s), armP(s, 1), .07); ball(thB(s), legP(s, 0), .085); ball(shB(s), legP(s, 1), .08); ball(footB(s), legP(s, 2), .06);
      f(uaB(s), armP(s, .1), armP(s, .95), .115, .13, c); f(faB(s), armP(s, 1.05), armP(s, 2.0), .14, .15, c, { tx: .85 }); f(thB(s), legP(s, .1), legP(s, .95), .15, .17, c); f(shB(s), legP(s, 1.05), legP(s, 1.95), .17, .19, c, { tx: .8 });
      g.bone(uaB(s)); pc(g, c, { rough: .42, metal: .35 }); g.push(s * .29, 1.42, 0, 0, 0, s * -.25); g.box(0, 0, 0, .2, .14, .28, .045); pc(g, '#f0f0ea'); g.box(0, .072, .0, .07, .012, .2, .004); g.pop();
      g.bone(shB(s)); pc(g, 'M#50565e'); g.box(s * .137, .46, .1, .1, .13, .05, .02); g.bone(footB(s)); pc(g, c, { rough: .42, metal: .35 }); g.box(s * .145, .055, .035, .16, .1, .3, .03, { tz: .7 }); pc(g, 'M#3c4148'); g.box(s * .145, .015, .035, .175, .03, .32, .008);
    });
  },
};

// look: { skin, shirt, pants, ..., fit: [[piece, ...args], ...] }
export function buildHuman(g, o) {
  o = { skin: '#e2ab7f', shirt: '#cdbb95', pants: '#6d5b41', ...o };
  if (!o.mech) {
    if (o.skeleton) {
      const c = o.skin;
      g.mirror(s => { pc(g, c); g.bone(legSkin(s)); g.tube([0, .1, .5, .9, 1, 1.1, 1.5, 1.95].map(t => legP(s, t)), [.045, .032, .026, .034, .045, .036, .024, .034], { seg: 7 }); g.bone(armSkin(s)); g.tube([0, .15, .5, .9, 1, 1.1, 1.5, 1.9].map(t => armP(s, t)), [.042, .028, .022, .03, .036, .03, .02, .028], { seg: 7 }); Body.hand(g, s, c); });
      Body.shoes(g, { ...o, boots: c, sole: shade(c, .8) }); Fit.bones(g, c); Fit.skull(g, c);
    } else { Body.legs(g, o); Body.shoes(g, o); Body.torso(g, o); Body.arms(g, o); if (!o.noHead) Body.head(g, o); }
  }
  for (const [k, ...a] of o.fit || []) Fit[k](g, ...a);
  return g;
}
