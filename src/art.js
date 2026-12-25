// Detailed models (ADR 0057). Units and structures are built in code (models.js), and the game is playable with those
// alone. The models listed here load in the background and replace the matching parts by name, in the pools that draw
// them, so everything already on the field changes with them. A model that fails to load leaves the built one in place.
// Vehicles and structures come from TRELLIS.2 and are shrunk by tools/models/shrink.py. Soldiers and their weapons are
// free CC0 models by Quaternius, put together by tools/models/soldiers.py (ADR 0058, assets/models/CREDITS.md).
import { THREE } from './engine.js';
import { readGLB, teamMat, sceneryLooks, SCENERY } from './glb.js';
import { TEAM, query } from './config.js';
import { reskin } from './instancing.js';
import { VCM } from './models.js';
import { dress } from './scenery.js';
import { fogMaterial } from './fog.js';
import { groundReady } from './ground.js';

export const SIGHTS = {};   // role → height of the detailed weapon's sights above the shoulder line, for aiming (player.js)

const MODELS = ['tank', 'hq', 'power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'ctower', 'harvester', 'scout', 'apc', 'arty', 'wall', 'gate', 'door'];

async function load(name) {
  const { parts, map, paint } = await readGLB(new URL(`../assets/models/${name}.glb`, import.meta.url));
  TEAM.forEach((_, t) => { const mat = teamMat(map, paint, t); for (const [part, geo] of Object.entries(parts)) if (!part.endsWith('_far')) reskin(`${part}_${t}`, geo, mat, parts[part + '_far']); });
}
async function loadScenery(kind) {
  const looks = await sceneryLooks(kind); looks.forEach(l => fogMaterial(l.mat)); dress(kind, looks);
}
// soldiers have no texture: a colour per corner, where alpha marks the team's colours (0 main, 1/3 dark)
const teamPaint = (geo, team) => {
  const g = new THREE.BufferGeometry(), c = geo.attributes.color, out = new Float32Array(c.count * 3), main = new THREE.Color(TEAM[team].body), dark = new THREE.Color(TEAM[team].dark);
  for (let i = 0; i < c.count; i++) { const a = c.getW(i), t = a < 0.2 ? main : a < 0.6 ? dark : null; out.set(t ? [t.r, t.g, t.b] : [c.getX(i), c.getY(i), c.getZ(i)], i * 3); }
  g.setAttribute('position', geo.attributes.position); g.setIndex(geo.index); g.setAttribute('color', new THREE.BufferAttribute(out, 3)); g.boundingSphere = geo.boundingSphere; return g;
};
async function loadSoldiers() {
  const { parts, extras } = await readGLB(new URL('../assets/models/soldiers.glb', import.meta.url));
  TEAM.forEach((_, t) => { for (const name of Object.keys(parts)) if (!name.endsWith('_far')) { const near = teamPaint(parts[name], t); near.name = `${name}_${t}_art`; reskin(`${name}_${t}`, near, VCM, teamPaint(parts[name + '_far'], t)); } });
  Object.assign(SIGHTS, extras.sights);
}
export const ready = query('art') === '0' ? Promise.resolve([]) : Promise.allSettled([...MODELS.map(load), loadSoldiers(), ...Object.keys(SCENERY).map(loadScenery), groundReady]).then(r => { r.forEach((x, i) => { if (x.status === 'rejected') console.warn(`Model "${[...MODELS, 'soldiers', ...Object.keys(SCENERY)][i]}" not loaded, using the built-in one:`, x.reason); }); return r; });
