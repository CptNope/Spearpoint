// Low-poly mesh builders. Each returns plain references the sim animates.
import { THREE, scene, flat, TAU } from './engine.js';
import { TEAM } from './config.js';

const TM = TEAM.map(t => ({ body: flat(t.body), dark: flat(t.dark), color: flat(t.color) }));
const SKIN = flat(0xd6a57a), GUN = flat(0x26292c), STEEL = flat(0x6d6f6a), CONCRETE = flat(0x8a8676), CONCRETE2 = flat(0x77736a), DOOR = flat(0x2b2d2f), ROOF = flat(0x5e5a50);
const SELM = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.9, depthWrite: false });
export const FLASHM = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const RING = new THREE.RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2);
const FLASH = new THREE.SphereGeometry(0.17, 6, 4);

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function add(g, geo, mat, x, y, z, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (shadow) { m.castShadow = true; m.receiveShadow = true; } g.add(m); return m; }
function selRing(g, r) { const ring = add(g, RING, SELM, 0, 0.1, 0, false); ring.scale.setScalar(r); ring.visible = false; ring.renderOrder = 2; return ring; }

/* ---------- infantry ---------- */
const IG = { leg: box(0.26, 0.9, 0.3).translate(0, -0.45, 0), torso: box(0.72, 0.8, 0.44), pack: box(0.52, 0.6, 0.26), head: new THREE.SphereGeometry(0.23, 10, 8), helm: new THREE.SphereGeometry(0.29, 10, 6, 0, TAU, 0, Math.PI / 2), gun: box(0.1, 0.14, 1.0), ant: new THREE.CylinderGeometry(0.02, 0.02, 1.1, 4), tube: new THREE.CylinderGeometry(0.1, 0.1, 1.3, 8).rotateX(Math.PI / 2) };
export function makeInfantry(team, role) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; const M = TM[team];
  const lL = add(g, IG.leg, M.dark, -0.17, 0.9, 0, false), lR = add(g, IG.leg, M.dark, 0.17, 0.9, 0, false);
  add(g, IG.torso, M.body, 0, 1.3, 0); add(g, IG.pack, M.dark, 0, 1.34, -0.33, false); add(g, IG.head, SKIN, 0, 1.9, 0.02); add(g, IG.helm, M.dark, 0, 1.94, 0, false);
  let gun;
  if (role === 'rocket') { gun = add(g, IG.tube, flat(0x4a5a3a), -0.3, 1.62, 0.15); }
  else { gun = add(g, IG.gun, GUN, -0.3, 1.32, 0.42, false); if (role === 'gunner') gun.scale.set(1.7, 1.4, 1.05); if (role === 'marksman') { gun.scale.set(0.9, 0.9, 1.5); gun.position.z = 0.62; } }
  const ant = add(g, IG.ant, GUN, 0.16, 1.95, -0.38, false);
  const ring = selRing(g, 1);
  const fl = add(g, FLASH, FLASHM, -0.3, role === 'rocket' ? 1.62 : 1.34, role === 'rocket' ? 0.85 : gun.position.z + 0.5 * gun.scale.z + 0.12, false); fl.visible = false;
  scene.add(g);
  return { g, lL, lR, ant, ring, fl };
}

/* ---------- vehicles ---------- */
const WHEEL = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10).rotateZ(Math.PI / 2);
export function makeVehicle(team, type) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; const M = TM[team];
  const r = { g, turret: null, barrel: null, fill: null, wheels: [], tracks: [], fl: null };
  if (type === 'harvester') {
    add(g, box(2.8, 0.8, 5.2), STEEL, 0, 1.0, 0);
    add(g, box(2.6, 1.5, 1.6), M.body, 0, 2.0, 1.7); add(g, box(2.2, 0.6, 0.1), flat(0x9fc6e8), 0, 2.3, 2.52, false);
    add(g, box(2.9, 1.7, 3.2), M.dark, 0, 2.2, -0.9);
    r.fill = add(g, box(2.6, 1, 2.9), flat(0xf2c14e, { emissive: 0x5a3800, emissiveIntensity: 0.6 }), 0, 2.6, -0.9, false); r.fill.scale.y = 0.01;
    add(g, box(2.95, 0.25, 3.3), M.color, 0, 1.35, -0.9, false);
    for (const [x, z] of [[-1.5, 1.6], [1.5, 1.6], [-1.5, -1.6], [1.5, -1.6]]) r.wheels.push(add(g, WHEEL, DOOR, x, 0.6, z, false));
  } else if (type === 'scout') {
    add(g, box(2, 0.6, 3.4), M.body, 0, 0.9, 0);
    add(g, box(1.8, 0.5, 1.2), M.dark, 0, 1.35, -0.3);
    const cage = flat(0x2f3133); add(g, box(0.08, 0.9, 0.08), cage, -0.85, 1.6, 0.3, false); add(g, box(0.08, 0.9, 0.08), cage, 0.85, 1.6, 0.3, false); add(g, box(1.8, 0.08, 0.08), cage, 0, 2.05, 0.3, false);
    for (const [x, z] of [[-1.1, 1.1], [1.1, 1.1], [-1.1, -1.1], [1.1, -1.1]]) r.wheels.push(add(g, WHEEL, DOOR, x, 0.55, z, false));
    r.turret = new THREE.Group(); r.turret.position.set(0, 1.75, -0.4); g.add(r.turret);
    add(r.turret, box(0.3, 0.5, 0.3), GUN, 0, 0, 0, false); add(r.turret, box(0.12, 0.14, 1.3), GUN, 0, 0.2, 0.6, false);
    r.fl = add(r.turret, FLASH, FLASHM, 0, 0.2, 1.35, false); r.fl.visible = false;
  } else if (type === 'tank') {
    add(g, box(3, 1.0, 5), M.body, 0, 1.05, 0);
    add(g, box(2.6, 0.5, 1.2), M.body, 0, 1.3, 2.4).rotation.x = -0.35;
    for (const x of [-1.65, 1.65]) r.tracks.push(add(g, box(0.75, 1.0, 5.4), DOOR, x, 0.62, 0));
    r.turret = new THREE.Group(); r.turret.position.set(0, 1.85, -0.2); g.add(r.turret);
    add(r.turret, box(2.2, 0.85, 2.5), M.dark, 0, 0, 0); add(r.turret, box(0.7, 0.35, 0.7), M.body, 0.55, 0.55, -0.4, false);
    r.barrel = new THREE.Group(); r.barrel.position.set(0, 0.05, 1.1); r.turret.add(r.barrel);
    add(r.barrel, new THREE.CylinderGeometry(0.14, 0.17, 3.4, 8).rotateX(Math.PI / 2), GUN, 0, 0, 1.7, false);
    r.fl = add(r.barrel, FLASH, FLASHM, 0, 0, 3.55, false); r.fl.scale.setScalar(2.2); r.fl.visible = false;
  }
  r.ant = add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.6, 4), GUN, 0.9, 2.4, -1.5, false); r.ant.visible = false;
  r.ring = selRing(g, type === 'scout' ? 2 : 2.8);
  scene.add(g);
  return r;
}

/* ---------- buildings ---------- */
export function makeBuilding(team, type, B) {
  const g = new THREE.Group(); const M = TM[team];
  const body = new THREE.Group(); g.add(body);
  const r = { g, body, head: null, barrel: null, fl: null, chev: [], scaffold: null, ring: null, dock: null };
  // foundation that hides slope
  add(g, new THREE.CylinderGeometry(B.r + 1.4, B.r + 1.8, 4, 20), CONCRETE2, 0, -1.8, 0).castShadow = false;
  const R = B.r;
  if (type === 'hq') {
    add(body, box(15, 3, 15), CONCRETE, 0, 1.5, 0); add(body, box(15.3, 0.6, 15.3), M.color, 0, 2.7, 0, false);
    add(body, box(10, 3, 10), CONCRETE2, 0, 4.5, -0.5); add(body, new THREE.CylinderGeometry(1.4, 1.8, 5, 8), CONCRETE, 3, 8, -3);
    add(body, new THREE.ConeGeometry(1.6, 0.8, 10).rotateX(Math.PI), STEEL, 3, 11, -3); add(body, box(4, 2.4, 0.3), DOOR, 0, 1.2, 7.55, false);
    add(body, box(3, 1.2, 3), M.body, -2.5, 6.6, 0);
  } else if (type === 'refinery') {
    add(body, box(10, 5, 7), CONCRETE, 0, 2.5, -1); add(body, box(10.2, 0.5, 7.2), M.color, 0, 4.4, -1, false);
    for (const x of [-3, 0.2, 3.4]) add(body, new THREE.CylinderGeometry(1.5, 1.5, 7.5, 10), STEEL, x, 3.75, -4.5);
    add(body, box(4.5, 3, 0.3), DOOR, 0, 1.5, 2.6, false);
    r.dock = add(g, box(6, 0.25, 5), flat(0x4b4a44), 0, 0.12, R + 1.5, false);
  } else if (type === 'barracks') {
    add(body, box(12, 3.2, 7), CONCRETE, 0, 1.6, 0);
    add(body, new THREE.CylinderGeometry(4.2, 4.2, 12.4, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.5, 0.95), M.dark, 0, 4.1, 0);
    add(body, box(2.2, 2.4, 0.3), DOOR, 0, 1.2, 3.55, false); add(body, box(12.2, 0.4, 7.2), M.color, 0, 2.9, 0, false);
  } else if (type === 'factory') {
    add(body, box(15, 6, 12), CONCRETE, 0, 3, -1); add(body, box(15.2, 0.5, 12.2), M.color, 0, 5.6, -1, false);
    add(body, box(8, 5, 0.3), DOOR, 0, 2.5, 5.05, false); add(body, new THREE.CylinderGeometry(0.8, 1, 5, 8), STEEL, 5.5, 8, -4.5);
    add(body, box(15.4, 0.8, 1.5), ROOF, 0, 6.4, -1);
  } else if (type === 'armory') {
    add(body, box(9, 3.5, 9), CONCRETE, 0, 1.75, 0); add(body, new THREE.SphereGeometry(3.6, 14, 8, 0, TAU, 0, Math.PI / 2), M.dark, 0, 3.5, 0);
    add(body, box(9.2, 0.4, 9.2), M.color, 0, 3.3, 0, false); add(body, box(2, 2.2, 0.3), DOOR, 0, 1.1, 4.55, false);
  } else if (type === 'gtower' || type === 'ctower') {
    const big = type === 'ctower';
    add(body, new THREE.CylinderGeometry(R * 0.75, R, 3.6, 8), CONCRETE, 0, 1.8, 0); add(body, new THREE.CylinderGeometry(R * 0.78, R * 0.78, 0.4, 8), M.color, 0, 3.4, 0, false);
    r.head = new THREE.Group(); r.head.position.y = 4.2; body.add(r.head);
    add(r.head, box(big ? 2.2 : 1.6, big ? 1.3 : 1.1, big ? 2.4 : 1.6), M.dark, 0, 0, 0);
    if (big) { r.barrel = add(r.head, new THREE.CylinderGeometry(0.17, 0.2, 3, 8).rotateX(Math.PI / 2), GUN, 0, 0.1, 2.4, false); r.fl = add(r.head, FLASH, FLASHM, 0, 0.1, 4, false); r.fl.scale.setScalar(2); }
    else { add(r.head, box(0.12, 0.14, 1.4), GUN, -0.3, 0.1, 1.2, false); add(r.head, box(0.12, 0.14, 1.4), GUN, 0.3, 0.1, 1.2, false); r.fl = add(r.head, FLASH, FLASHM, 0, 0.1, 1.95, false); }
    r.fl.visible = false;
  }
  // level chevrons on the front
  for (let i = 0; i < 2; i++) { const c = add(g, box(0.9, 0.22, 0.2), flat(0xffcf5a), (i - 0.5) * 1.2, 0.55, R + 0.6, false); c.visible = false; r.chev.push(c); }
  const sb = new THREE.LineSegments(new THREE.EdgesGeometry(box(R * 2, B.h, R * 2)), new THREE.LineBasicMaterial({ color: 0xffcf5a, transparent: true, opacity: 0.8 }));
  sb.position.y = B.h / 2; g.add(sb); r.scaffold = sb;
  r.ring = add(g, new THREE.RingGeometry(R + 1.4, R + 1.9, 48).rotateX(-Math.PI / 2), SELM, 0, 0.35, 0, false); r.ring.visible = false;
  scene.add(g);
  return r;
}
const GHOSTM = new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0.38, depthWrite: false });
export function makeGhost(type, B) {
  const r = makeBuilding(0, type, B);
  r.g.traverse(o => { if (o.isMesh) { o.material = GHOSTM; o.castShadow = false; } });
  r.scaffold.visible = false;
  const rad = new THREE.Mesh(new THREE.RingGeometry(B.r + 0.5, B.r + 1, 40).rotateX(-Math.PI / 2), GHOSTM); rad.position.y = 0.4; r.g.add(rad);
  r.mat = GHOSTM;
  return r;
}
