// Small studio/sky probe so metal has something to reflect.
import * as THREE from '../vendor/three.js';
export function makeEnv(renderer, top = '#6ea6e6', mid = '#e9f1f7', low = '#8d7a5e', sun = 14) {
  const s = new THREE.Scene(), { TSL } = THREE, d = TSL.normalize(TSL.positionLocal);
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }), c = x => TSL.color(x);
  const sky = TSL.mix(c(mid), c(top), TSL.smoothstep(0, .6, d.y)), g = TSL.mix(sky, c(low), TSL.smoothstep(.04, -.12, d.y));
  m.colorNode = g.add(TSL.smoothstep(.93, .99, TSL.dot(d, TSL.normalize(TSL.vec3(-.45, .62, .6)))).mul(sun)).add(TSL.smoothstep(.9, .99, TSL.dot(d, TSL.normalize(TSL.vec3(.8, .3, -.4)))).mul(sun * .15));
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 20), m));
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, .02).texture; return t;
}
