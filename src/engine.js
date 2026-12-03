// Renderer, scene, camera, sky and lights. No game logic here.
import * as THREE from 'three';
export { THREE };

export const TAU = Math.PI * 2;
export const rand = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const fwd = h => [Math.sin(h), Math.cos(h)];
export const rgt = h => [-Math.cos(h), Math.sin(h)];
export const dxz = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

export const scene = new THREE.Scene();
const HORIZON = 0xd9b68c;
scene.fog = new THREE.Fog(HORIZON, 170, 520);
export const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 1000);
scene.add(camera);
export const ghost = new THREE.PerspectiveCamera();

export const SUN = new THREE.Vector3(-0.6, 0.5, 0.7).normalize();
export const sky = new THREE.Mesh(
  new THREE.SphereGeometry(700, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x24405f) }, mid: { value: new THREE.Color(HORIZON) }, sun: { value: SUN } },
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 top,mid,sun;varying vec3 vP;void main(){float h=clamp(vP.y,0.,1.);vec3 c=mix(mid,top,pow(h,.55));float s=max(dot(vP,sun),0.);c+=vec3(1.,.78,.5)*pow(s,40.)*.7+vec3(1.,.6,.3)*pow(s,5.)*.14;gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  }));
sky.renderOrder = -1;
scene.add(sky);

scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x6b5536, 1.9));
export const sun = new THREE.DirectionalLight(0xffdcb0, 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);
let shadowSpan = 0;
export function setShadow(s) {
  s = Math.round(s / 10) * 10;
  if (s === shadowSpan) return;
  shadowSpan = s;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 10, far: 520 });
  sun.shadow.camera.updateProjectionMatrix();
}
setShadow(70);

const matCache = new Map();
export const flat = (c, opts) => {
  const k = c + (opts ? JSON.stringify(opts) : '');
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 1, metalness: 0, ...opts }));
  return matCache.get(k);
};

export function resize(onResize) {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (onResize) onResize();
}
