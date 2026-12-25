// Detailed models (ADR 0057). Units and structures are built in code (models.js), and the game is playable with those
// alone. The models listed here load in the background and replace the matching parts by name, in the pools that draw
// them, so everything already on the field changes with them. A model that fails to load leaves the built one in place.
// Raw models come from TRELLIS.2 and are shrunk by tools/models/shrink.py.
import { THREE } from './engine.js';
import { TEAM, query } from './config.js';
import { reskin } from './instancing.js';

const MODELS = ['tank', 'hq', 'power', 'refinery', 'barracks', 'factory', 'armory', 'gtower', 'ctower'];

// Reads the GLBs shrink.py writes: one mesh per part, plain accessors, one embedded WebP. Not a general glTF loader
async function readGLB(url) {
  const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const buf = await res.arrayBuffer(), head = new DataView(buf); if (head.getUint32(0, true) !== 0x46546C67) throw new Error(`${url}: not a GLB`);
  const n = head.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = 28 + n;
  const attr = (i, size) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5120: Int8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
    const stride = v.byteStride ? v.byteStride / T.BYTES_PER_ELEMENT : size, data = new T(buf, bin + v.byteOffset, a.count * stride);
    return stride === size ? new THREE.BufferAttribute(data, size, !!a.normalized) : new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(data, stride), size, 0, !!a.normalized);
  };
  const parts = {};
  for (const m of j.meshes) {
    const p = m.primitives[0], g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(p.attributes.POSITION, 3)); g.setAttribute('normal', attr(p.attributes.NORMAL, 3)); g.setAttribute('uv', attr(p.attributes.TEXCOORD_0, 2));
    g.setIndex(attr(p.indices, 1)); g.computeBoundingSphere(); parts[m.name] = g;
  }
  const v = j.bufferViews[j.images[0].bufferView], img = await createImageBitmap(new Blob([new Uint8Array(buf, bin + v.byteOffset, v.byteLength)], { type: 'image/webp' }));
  const map = new THREE.Texture(img); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
  return { parts, map, paint: j.materials[0].extras.teamPaint };   // how bright the plain team paint is in this texture
}

// The models are painted with saturated blue where the team colour goes. The shader finds that blue and swaps in the
// team's colour, keeping the paint's light and dark, so three teams share one texture
const teamMat = (map, paint, team) => {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0 }), tint = { value: new THREE.Color(TEAM[team].body).multiplyScalar(1 / paint) };
  m.onBeforeCompile = sh => {
    sh.uniforms.teamTint = tint;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 teamTint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float paint = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float isTeam = smoothstep(0.35, 0.7, (diffuseColor.b - diffuseColor.r) / max(paint, 0.001));
        diffuseColor.rgb = mix(diffuseColor.rgb, min(teamTint * paint, vec3(1.0)), isTeam);`);
  };
  m.customProgramCacheKey = () => 'team-paint';
  return m;
};

async function load(name) {
  const { parts, map, paint } = await readGLB(new URL(`../assets/models/${name}.glb`, import.meta.url));
  TEAM.forEach((_, t) => { const mat = teamMat(map, paint, t); for (const [part, geo] of Object.entries(parts)) reskin(`${part}_${t}`, geo, mat); });
}
export const ready = query('art') === '0' ? Promise.resolve([]) : Promise.allSettled(MODELS.map(load)).then(r => { r.forEach((x, i) => { if (x.status === 'rejected') console.warn(`Model "${MODELS[i]}" not loaded, using the built-in one:`, x.reason); }); return r; });
