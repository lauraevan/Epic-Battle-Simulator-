// Renders a posed portrait of every unit for the roster cards.
import * as THREE from '../vendor/three.js';
import { UnitRenderer, newBody, newMachine, poseUnit, snapPose, stepBody, writeBones } from './rig.js';
import { MInfo } from './machines.js';

export class Portraits {
  constructor(renderer, env) {
    this.r = renderer; const s = this.scene = new THREE.Scene(); if (env) { s.environment = env; s.environmentIntensity = .55; }
    s.add(new THREE.HemisphereLight('#dfeaff', '#b59f86', .9)); const k = new THREE.DirectionalLight('#fff2dc', 2.5); k.position.set(-3, 5, 5); s.add(k); const b = new THREE.DirectionalLight('#9fc4ff', 1.8); b.position.set(4, 3, -5); s.add(b);
    this.units = new UnitRenderer(s, { shadows: false }); this.cam = new THREE.PerspectiveCamera(26, 1, .1, 200);
  }
  pose(type, color = [.02, .13, .78]) {
    const u = newBody(type, 0, 0, 0, type.machine && !type.human ? .7 : .42, color); if (type.machine) newMachine(u, MInfo[type.machine]); u.seed = .3; u.phase = .9;
    u.aimT = type.ranged ? 1 : 0; if (type.mount) u.pitch = 0; if (type.machine === 'heli') u.mach.spin = .5; if (type.machine === 'dragon') u.mach.spin = 1.1; if (u.mach) u.mach.bp = type.steep ? 1.1 : type.lob && type.vehicle ? .3 : 0;
    for (let i = 0; i < 3; i++) poseUnit(u, 0); snapPose(u); for (let i = 0; i < 40; i++) { u.t += 1 / 60; poseUnit(u, 1 / 60); stepBody(u, 1 / 60, () => 0); } return u;
  }
  frame(type, zoom = 1) {
    const s = type.s, v = type.machine && MInfo[type.machine], big = type.mount?.kind; let c = [0, .98 * s, 0], d = 4.6 * s;
    if (big === 'horse') { c = [0, 1.45, .1]; d = 7.4; } if (big === 'elephant') { c = [0, 2.2, .3]; d = 13; }
    if (v) { const r = Math.max(v.size[2] * 1.35, v.size[1], v.size[0] * 1.6); c = [0, v.size[1] * .52, 0]; d = r * 4.1; if (type.style === 'crew') { c = [0, .85, -.45]; d = 6.6; } if (v.view) d = v.view; if (type.machine === 'heli') d = 15; if (type.machine === 'biplane') d = 17; if (type.machine === 'heli') c = [0, 1.7, -1]; }
    this.cam.position.set(c[0] - d * .12, c[1] + d * .24, c[2] + d); this.cam.lookAt(...c); this.cam.zoom = zoom; this.cam.updateProjectionMatrix();
  }
  draw(type, color, zoom) { const u = this.pose(type, color); this.units.add(u); writeBones(this.units, u); this.units.sync(); this.frame(type, zoom); this.r.render(this.scene, this.cam); this.units.remove(u); this.units.sync(); }
}
