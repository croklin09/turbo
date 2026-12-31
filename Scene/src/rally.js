import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { N, PALABRAS, BALDOSA, texturasSuelo, cargarCielo, crearCadena } from './rally_fx.js';

const $ = (id) => document.getElementById(id);
const MOVIL = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;
const FIJO = /fijo/.test(location.search);      // ?fijo: no se apagan efectos aunque el equipo vaya lento
if (MOVIL) for (const k of [4, 7, 10, 11]) N[k] = 0;

// --- Semilla ---------------------------------------------------------------------
const leerSemilla = () => {
  const m = /s=(\d+)/.exec(location.hash);
  return m ? Number(m[1]) : Math.floor(Math.random() * 90000) + 10000;
};
let SEED = leerSemilla();
function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let rng = mulberry(SEED);

// --- Relieve: ruido de valor en capas, funcion global de (x, z) ---------------------
const hash = (ix, iz) => {
  const s = Math.sin(ix * 127.1 + iz * 311.7 + SEED * 0.013) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function relieve(x, z) {
  if (!N[1]) return 12;                                   // 1: sin ruido el terreno es una hoja plana
  let h = 0, amp = 22, f = 1 / 260;
  for (let o = 0; o < 4; o++) { h += vnoise(x * f, z * f) * amp; amp *= 0.45; f *= 2.1; }
  return h;
}

// --- Trazado: piezas de rally encadenadas, muestreadas cada DS metros ------------------
const DS = 2;          // paso de muestreo
const SUAV = 9;        // ventana para suavizar la rasante
const ANCHO = 3.2;     // semiancho de calzada
const CLASES = [[26, 1], [38, 2], [55, 3], [80, 4], [120, 5], [200, 6]];   // radio (m), numero de nota
const T = { x: [], z: [], h: [], k: [], raw: [], y: [] };
let gen;
let notas;
let lagos;

function reiniciarTrazado() {
  rng = mulberry(SEED);
  for (const k of Object.keys(T)) T[k].length = 0;
  gen = { x: 0, z: 0, h: 0, k: 0, kt: 0, rem: 40, curva: false, ultLago: -500, plano: null, planoV: 0 };
  notas = [{ i: 0, texto: 'Largada' }];
  lagos = [];
}

function siguientePieza() {
  const i = T.x.length;
  const dif = Math.min(1, (i * DS) / 6000);                 // dificultad progresiva
  if (i * DS - gen.ultLago > 900 && rng() < 0.5) {           // lago: recta a nivel sobre un terraplen
    Object.assign(gen, { kt: 0, rem: 140, curva: true, ultLago: i * DS, plano: [i + 10, i + 130] });
    lagos.push({ a: i + 25, b: i + 115 });
    notas.push({ i: i + 25, texto: 'Lago' });
    return;
  }
  if (gen.curva && rng() < 0.55) {
    const len = 30 + rng() * (130 - 60 * dif);
    Object.assign(gen, { kt: 0, rem: Math.round(len / DS), curva: false });
    if (len > 100) notas.push({ i, texto: `Recta ${Math.round(len / 10) * 10}` });
    return;
  }
  const pesos = CLASES.map((_, c) => 1 + (c < 3 ? dif * 2.2 : 0));
  let r = rng() * pesos.reduce((a, b) => a + b, 0);
  let c = 0;
  while (r > pesos[c]) r -= pesos[c++];
  const [radio, num] = CLASES[c];
  let ang = (25 + rng() * (radio < 40 ? 125 : 70)) * Math.PI / 180;
  let lado = rng() < 0.5 ? 1 : -1;
  if (Math.abs(gen.h + lado * ang) > 1.35) lado = -lado;   // el tramo nunca vuelve sobre si mismo
  if (Math.abs(gen.h + lado * ang) > 1.35) ang = Math.max(0.3, 1.35 - Math.abs(gen.h));
  Object.assign(gen, { kt: lado / radio, rem: Math.max(4, Math.round((ang * radio) / DS)), curva: true });
  const extra = num === 1 && ang > 1.7 ? ' horquilla' : ang > 1.5 ? ' larga' : '';
  notas.push({ i, texto: `${lado > 0 ? 'Izquierda' : 'Derecha'} ${num}${extra}`, lado, num });
}

function asegurar(n) {
  while (T.x.length < n + SUAV + 2) {
    if (gen.rem-- <= 0) siguientePieza();
    gen.k += (gen.kt - gen.k) * 0.18;                       // transicion suave de curvatura
    gen.h += gen.k * DS;
    gen.x += Math.sin(gen.h) * DS;
    gen.z += Math.cos(gen.h) * DS;
    T.x.push(gen.x); T.z.push(gen.z); T.h.push(gen.h); T.k.push(gen.k);
    let r = relieve(gen.x, gen.z);
    const idx = T.raw.length;
    if (gen.plano && idx >= gen.plano[0] && idx <= gen.plano[1]) {
      if (idx === gen.plano[0]) gen.planoV = T.raw[idx - 1];
      r = gen.planoV;
    }
    T.raw.push(r);
  }
  for (let i = T.y.length; i <= n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - SUAV); j <= i + SUAV; j++) { s += T.raw[j]; c++; }
    T.y.push(s / c);
  }
}

const lagoF = (i) => {
  for (const l of lagos) if (i > l.a && i < l.b) return Math.min(1, (i - l.a) / 8, (l.b - i) / 8);
  return 0;
};

// --- Biomas ----------------------------------------------------------------------
const BIOMAS = [
  { nombre: 'Nieve', suelo: [0xeef2f5, 0xcfd9df], camino: 0xb7b0a6, cielo: 0xd3dee8, arbol: 0x2b4a3d, densidad: 0.7, rocas: 0.4 },
  { nombre: 'Bosque', suelo: [0x4f6e3b, 0x73823f], camino: 0x9c8567, cielo: 0xa9c7e0, arbol: 0x2f5d34, densidad: 1, rocas: 0.25 },
  { nombre: 'Desierto', suelo: [0xc9a66b, 0xb58a52], camino: 0xdcc094, cielo: 0xead6ae, arbol: 0x7b8a4a, densidad: 0.12, rocas: 1 },
].map((b) => ({ ...b, suelo: b.suelo.map((c) => new THREE.Color(c)), camino: new THREE.Color(b.camino),
  cielo: new THREE.Color(b.cielo), arbol: new THREE.Color(b.arbol) }));
const LARGO_BIOMA = 1400;
function bioma(i) {
  const t = (i * DS) / LARGO_BIOMA;
  const n = Math.floor(t);
  const f = THREE.MathUtils.smoothstep(t - n, 0.8, 1);
  return [BIOMAS[n % 3], BIOMAS[(n + 1) % 3], f];
}
const nieve = (i) => { const [a, b, f] = bioma(i); return a.nombre === 'Nieve' ? 1 - f : b.nombre === 'Nieve' ? f : 0; };
const mezcla = (i, campo, out) => { const [a, b, f] = bioma(i); return out.copy(campo(a)).lerp(campo(b), f); };

// --- Escena ----------------------------------------------------------------------
let pixelRatio = Math.min(window.devicePixelRatio, MOVIL ? 1.5 : 2);
const renderer = new THREE.WebGLRenderer({ antialias: !MOVIL || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;          // 6: sombras suaves
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const colorCielo = new THREE.Color(0xd3dee8);
scene.fog = new THREE.Fog(0xd3dee8, 140, 640);
const pmrem = new THREE.PMREMGenerator(renderer);
const envSala = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, 900);
const hemi = new THREE.HemisphereLight(0xffffff, 0x6b6253, 1.1);
scene.add(hemi);
const sol = new THREE.DirectionalLight(0xfff1d8, 2.2);
sol.shadow.mapSize.set(MOVIL ? 1024 : 2048, MOVIL ? 1024 : 2048);
Object.assign(sol.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 320 });
sol.shadow.bias = -0.0008;
sol.shadow.normalBias = 0.08;
sol.shadow.radius = 2.5;
scene.add(sol, sol.target);
const dirSol = new THREE.Vector3(35, 60, 22).normalize();
const cadena = crearCadena(renderer, MOVIL);
// si la placa de video rechaza algun shader de las pasadas de imagen, se sigue sin ellas
renderer.debug.onShaderError = (gl, prog, vs, fs) => {
  console.error('shader', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
  for (const k of [4, 10, 11, 12]) N[k] = 0;
  setTimeout(aplicar, 0);
};
cadena.medida();
let cielo = null;                                           // 5: se carga aparte; mientras, cielo plano

function aplicarCielo() {
  const on = N[5] && cielo;
  scene.background = on ? cielo.fondo : colorCielo;
  scene.environment = on ? cielo.env : envSala;
  scene.environmentIntensity = on ? 1 : 0.55;
  scene.backgroundRotation.y = scene.environmentRotation.y = on ? cielo.giro : 0;
  if (on) dirSol.copy(cielo.sol); else dirSol.set(35, 60, 22).normalize();
  sol.color.setHex(on ? 0xffc48a : 0xfff1d8);
  sol.intensity = on ? 3.4 : 2.2;
  hemi.intensity = on ? 0.5 : 1.1;
  if (on) scene.fog.color.setHex(0xc9b4ac);
  cadena.u.sunC.value.set(sol.color.r, sol.color.g, sol.color.b).multiplyScalar(sol.intensity);
}

// --- Terreno por tramos: una cinta transversal al camino ------------------------------
const CH = 80;                                              // muestras por tramo (160 m)
const DESP = [-90, -62, -42, -27, -16, -9.5, -6, -4.3, -ANCHO, -1.6, 0, 1.6, ANCHO, 4.3, 6, 9.5, 16, 27, 42, 62, 90];
const TEX = texturasSuelo();
const matTerreno = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
matTerreno.normalScale.set(1.6, 1.6);
// 8: dispersion subsuperficial barata. Las crestas de nieve a contraluz dejan pasar luz calida.
const uSSS = { sunV: { value: new THREE.Vector3() }, sunK: { value: new THREE.Vector3() }, sss: { value: 1 } };
matTerreno.onBeforeCompile = (sh) => {
  Object.assign(sh.uniforms, uSSS);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aux; varying vec2 vAux;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAux; uniform vec3 sunV, sunK; uniform float sss;')
    .replace('#include <opaque_fragment>', `float contra = pow(max(dot(-normalize(vViewPosition), sunV), 0.0), 3.0);
outgoingLight += (sunK * 0.55 * vAux.x * contra + vec3(0.010, 0.022, 0.045) * (1.0 - contra)) * vAux.y * sss;
#include <opaque_fragment>`);
};
const geoArbol = (() => {
  const pintar = (g, c) => {
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) col.set([c.r, c.g, c.b], i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  return mergeGeometries([
    pintar(new THREE.ConeGeometry(1.7, 4.2, 7).translate(0, 4.0, 0), new THREE.Color(1, 1, 1)),
    pintar(new THREE.ConeGeometry(1.2, 3.2, 7).translate(0, 6.2, 0), new THREE.Color(1.1, 1.1, 1.1)),
    pintar(new THREE.CylinderGeometry(0.22, 0.3, 2.2, 5).translate(0, 1.1, 0), new THREE.Color(0.55, 0.38, 0.25)),
  ]);
})();
const matArbol = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
const geoRoca = new THREE.DodecahedronGeometry(1, 0);
const matRoca = new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.95, flatShading: true });

// desplazamiento lateral real: del lado interno de la curva no se pasa del centro de giro
function lateral(i, d) {
  let k = 0;
  for (let j = Math.max(0, i - 6); j <= i + 6; j++) if (Math.abs(T.k[j]) > Math.abs(k)) k = T.k[j];
  if (k * d > 0) d = Math.sign(d) * Math.min(Math.abs(d), 0.7 / Math.abs(k));
  return d;
}
function alturaLateral(i, d, x, z) {
  const a = Math.abs(d);
  if (a <= ANCHO) return T.y[i] + 0.06 * (1 - (a / ANCHO) ** 2);       // bombeo
  if (a <= 4.3) return T.y[i] - 0.45 * ((a - ANCHO) / (4.3 - ANCHO)) * (1 - 0.8 * lagoF(i));  // cuneta (en el lago, terraplen)
  const f = THREE.MathUtils.smoothstep(a, 6, 30);
  const base = THREE.MathUtils.lerp(T.y[i] + (a < 6 ? -0.45 * (1 - 0.8 * lagoF(i)) + 0.75 * ((a - 4.3) / 1.7) * (1 - lagoF(i)) : 0.3), relieve(x, z), f);
  return THREE.MathUtils.lerp(base, T.y[i] - 0.35, lagoF(i) * THREE.MathUtils.smoothstep(a, 4.6, 7));   // cuenca del lago
}
const punto = (i, d, out) => {
  const dd = lateral(i, d);
  const x = T.x[i] + Math.cos(T.h[i]) * dd, z = T.z[i] - Math.sin(T.h[i]) * dd;
  return out.set(x, alturaLateral(i, dd, x, z), z);
};

const tramos = new Map();
const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color(), v3 = new THREE.Vector3();
const dummy = new THREE.Object3D();

function crearTramo(n) {
  const i0 = n * CH;
  asegurar(i0 + CH + 8);
  const filas = CH + 1, cols = DESP.length;
  const pos = new Float32Array(filas * cols * 3), col = new Float32Array(filas * cols * 3);
  const uv = new Float32Array(filas * cols * 2), aux = new Float32Array(filas * cols * 2);
  for (let r = 0; r < filas; r++) {
    const i = i0 + r;
    mezcla(i, (b) => b.suelo[0], cA); mezcla(i, (b) => b.suelo[1], cB); mezcla(i, (b) => b.camino, cC);
    for (let c = 0; c < cols; c++) {
      punto(i, DESP[c], v3);
      const o = (r * cols + c) * 3;
      const a = Math.abs(DESP[c]), nv = nieve(i);
      if (a === 6) v3.y += 0.9 * nv * (1 - lagoF(i));          // bancos de nieve a los lados
      pos.set([v3.x, v3.y, v3.z], o);
      uv.set([0.5 + DESP[c] / BALDOSA[0], (i * DS) / BALDOSA[1]], (r * cols + c) * 2);
      aux.set([a === 6 ? 1 : a > 9 ? 0.25 : 0, nv], (r * cols + c) * 2);
      const g = vnoise(v3.x * 0.09, v3.z * 0.09);
      const out = a <= ANCHO ? cA.clone().copy(cC).multiplyScalar(0.9 + g * 0.2)
        : a <= 4.3 ? cA.clone().copy(cC).lerp(cB, 0.5).multiplyScalar(0.8)
          : cA.clone().lerp(cB, g).multiplyScalar(0.85 + vnoise(v3.x * 0.5, v3.z * 0.5) * 0.25);
      col.set([out.r, out.g, out.b], o);
    }
  }
  const idx = [];
  for (let r = 0; r < filas - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aux', new THREE.BufferAttribute(aux, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const grupo = new THREE.Group();
  const suelo = new THREE.Mesh(geo, matTerreno);
  suelo.receiveShadow = true;
  grupo.add(suelo);

  // vegetacion y rocas: sembrado determinista por tramo
  const r = mulberry(SEED * 131 + n * 977);
  const lejosDelCamino = (x, z) => {
    for (let j = Math.max(0, i0 - 60); j < Math.min(T.x.length, i0 + CH + 60); j += 3) {
      if ((T.x[j] - x) ** 2 + (T.z[j] - z) ** 2 < 49) return false;
    }
    return true;
  };
  const sembrar = (geoI, matI, cantidad, escala, color) => {
    const im = new THREE.InstancedMesh(geoI, matI, cantidad);
    let k = 0;
    for (let t = 0; t < cantidad; t++) {
      const i = i0 + Math.floor(r() * CH);
      const d = (r() < 0.5 ? -1 : 1) * (7 + r() ** 1.6 * 78);
      punto(i, d, v3);
      const [ba, bb, f] = bioma(i);
      const b = r() < f ? bb : ba;
      if (r() > (color ? b.densidad : b.rocas) || !lejosDelCamino(v3.x, v3.z) || lagoF(i) > 0.05) continue;
      const s = escala[0] + r() * escala[1];
      dummy.position.copy(v3);
      dummy.position.y -= color ? 0.1 : s * 0.4;
      dummy.rotation.set(color ? 0 : r() * 3, r() * 6.28, color ? 0 : r() * 3);
      dummy.scale.set(s, s * (color ? 0.85 + r() * 0.5 : 0.7), s);
      dummy.updateMatrix();
      im.setMatrixAt(k, dummy.matrix);
      if (color) im.setColorAt(k, cA.copy(b.arbol).multiplyScalar(0.8 + r() * 0.5));
      k++;
    }
    im.count = k;
    im.castShadow = true;
    im.frustumCulled = false;
    grupo.add(im);
  };
  sembrar(geoArbol, matArbol, MOVIL ? 90 : 170, [0.7, 0.9], true);
  sembrar(geoRoca, matRoca, MOVIL ? 20 : 40, [0.5, 1.6], false);
  scene.add(grupo);
  tramos.set(n, grupo);
}

function quitarTramo(n) {
  const g = tramos.get(n);
  scene.remove(g);
  g.children[0].geometry.dispose();
  for (const c of g.children) if (c.isInstancedMesh) c.dispose();
  tramos.delete(n);
}

function actualizarTramos(nAuto, max = 1) {
  for (const n of [...tramos.keys()]) if (n < nAuto - 1 || n > nAuto + 5) quitarTramo(n);
  let hechos = 0;
  for (let n = Math.max(0, nAuto - 1); n <= nAuto + 4 && hechos < max; n++) {
    if (!tramos.has(n)) { crearTramo(n); hechos++; }
  }
}

// --- Auto ------------------------------------------------------------------------
const auto = new THREE.Group();      // posicion y rumbo
const chasis = new THREE.Group();    // cabeceo y rolido
auto.add(chasis);
scene.add(auto);
const ruedas = [];
const matsAuto = [];
const faro = new THREE.SpotLight(0xffe2b8, 0, 70, 0.5, 0.7, 2);
faro.position.set(0, 0.8, -1.9);
faro.target.position.set(0, 0, -22);
chasis.add(faro, faro.target);
// Medidas y materiales del auto de rally/car.js: el GLB trae solo geometria, nombrada pieza_material
const WR = 0.335, WZ = [1.23, -1.27], WX = 0.805, DORSAL = 'n56';
const P = { paint: ['#ee7a10', 0.24, 0, 1], white: ['#eceae4', 0.32, 0, 0.6], black: ['#15161a', 0.58, 0, 0],
  glass: ['#0a0f16', 0.05, 0, 1], steel: ['#b4b8bd', 0.24, 1, 0], dark: ['#0b0b0d', 0.92, 0, 0],
  rubber: ['#17181a', 0.86, 0, 0], rim: ['#e2dfd8', 0.36, 0.15, 0.3], red: ['#a80f0b', 0.12, 0, 0.8],
  amber: ['#d9730c', 0.12, 0, 0.8], clear: ['#cdd2d6', 0.10, 0, 0.8], flap: ['#d2cec4', 0.75, 0, 0],
  ink: ['#101012', 0.5, 0, 0], stud: ['#c9ccd0', 0.22, 1, 0], tail: ['#ff2a1c', 0.3, 0, 0], lamp: ['#fff3da', 0.2, 0, 0] };
const EMISION = { tail: [0xff2a1c, 2.5], lamp: [0xfff3da, 3], red: [0xa80f0b, 0.4] };
function armarAuto(gltf) {
  const partes = {}, mats = {};
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) partes[o.name.replace(/\.\d+$/, '')] = o; });
  const mat = (k) => {
    if (mats[k]) return mats[k];
    const [color, roughness, metalness, clearcoat] = P[k] || P.ink;
    const m = new THREE.MeshPhysicalMaterial({ color, roughness, metalness, clearcoat, clearcoatRoughness: 0.1 });
    if (EMISION[k]) { m.emissive.setHex(EMISION[k][0]); m.emissiveIntensity = EMISION[k][1]; }
    m.userData = { roughness, metalness, clearcoat };
    matsAuto.push(m);
    return (mats[k] = m);
  };
  const malla = (k, m) => {
    const o = new THREE.Mesh(partes[k].geometry, mat(m));
    o.applyMatrix4(partes[k].matrixWorld);          // la compresion deja la escala en el nodo
    o.castShadow = m !== 'glass';
    o.receiveShadow = true;
    return o;
  };
  for (const k of Object.keys(partes)) {
    const [pieza, m] = k.split('_');
    if (pieza !== 'car' || (/^n\d+$/.test(m) && m !== DORSAL)) continue;
    chasis.add(malla(k, /^n\d+$/.test(m) ? 'ink' : m));
  }
  for (const z of WZ) {
    for (const lado of [1, -1]) {
      const rueda = new THREE.Group(), giro = new THREE.Group(), interior = new THREE.Group();
      for (const k of Object.keys(partes)) if (k.startsWith('wheel_')) interior.add(malla(k, k.split('_')[1]));
      interior.rotation.z = -lado * Math.PI / 2;
      giro.add(interior);
      rueda.add(giro);
      rueda.position.set(lado * WX, WR, z);
      rueda.userData = { giro, delantera: z < 0 };
      chasis.add(rueda);
      ruedas.push(rueda);
    }
  }
}

// --- Lago: espejo planar (7) o, apagado, una placa lisa ---------------------------------
const espejo = new Reflector(new THREE.PlaneGeometry(1, 1), { clipBias: 0.003, color: 0x93a3b0,
  textureWidth: MOVIL ? 512 : 1024, textureHeight: MOVIL ? 512 : 1024 });
const hielo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x8e9eab, roughness: 0.25 }));
hielo.receiveShadow = true;
espejo.visible = hielo.visible = false;
scene.add(espejo, hielo);

// --- Interruptores de las doce tecnicas -------------------------------------------------
function aplicar() {
  matTerreno.normalMap = N[2] ? TEX.normal : null;
  matTerreno.roughnessMap = N[3] ? TEX.rugosidad : null;
  matTerreno.roughness = N[3] ? 1 : 0.95;
  matTerreno.needsUpdate = true;
  for (const m of matsAuto) {
    m.roughness = N[3] ? m.userData.roughness : 0.9;
    m.metalness = N[3] ? m.userData.metalness : 0;
    m.clearcoat = N[3] ? m.userData.clearcoat : 0;
  }
  sol.castShadow = !!N[6];
  uSSS.sss.value = N[8];
  nube.visible = !!N[9];
  faro.intensity = N[10] ? 320 : 0;
  aplicarCielo();
  cadena.saltar();
  PALABRAS.forEach((_, k) => { const e = $(`fx${k + 1}`); if (e) e.checked = !!N[k + 1]; });
}

// --- Polvo -----------------------------------------------------------------------
const NP = MOVIL ? 140 : 260;
const polvo = { pos: new Float32Array(NP * 3), col: new Float32Array(NP * 4), vel: new Float32Array(NP * 3),
  vida: new Float32Array(NP), sig: 0 };
const geoPolvo = new THREE.BufferGeometry();
geoPolvo.setAttribute('position', new THREE.BufferAttribute(polvo.pos, 3));
geoPolvo.setAttribute('color', new THREE.BufferAttribute(polvo.col, 4));
const texPolvo = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const nube = new THREE.Points(geoPolvo, new THREE.PointsMaterial({ size: 3.2, map: texPolvo, vertexColors: true,
  transparent: true, depthWrite: false, sizeAttenuation: true }));
nube.frustumCulled = false;
scene.add(nube);
function emitir(p, color, fuerza) {
  const k = polvo.sig = (polvo.sig + 1) % NP;
  polvo.pos.set([p.x + (Math.random() - 0.5), p.y + 0.2, p.z + (Math.random() - 0.5)], k * 3);
  polvo.vel.set([(Math.random() - 0.5) * 2, 0.8 + Math.random() * 1.5, (Math.random() - 0.5) * 2], k * 3);
  polvo.col.set([color.r, color.g, color.b, 0.5 * fuerza], k * 4);
  polvo.vida[k] = 1;
}
function moverPolvo(dt) {
  for (let k = 0; k < NP; k++) {
    if (polvo.vida[k] <= 0) continue;
    polvo.vida[k] -= dt * 0.7;
    for (let a = 0; a < 3; a++) polvo.pos[k * 3 + a] += polvo.vel[k * 3 + a] * dt;
    polvo.col[k * 4 + 3] = Math.max(0, polvo.col[k * 4 + 3] - dt * 0.4);
  }
  geoPolvo.attributes.position.needsUpdate = true;
  geoPolvo.attributes.color.needsUpdate = true;
}

// --- Conduccion automatica ---------------------------------------------------------
const VMAX = 42;        // m/s en recta (150 km/h)
const ALAT = 11;        // aceleracion lateral admitida en grava
const est = { s: 6, v: 0, lat: 0, giro: 0, deriva: 0, rolido: 0, rumbo: 0 };
let camara = 0;
let pausa = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ritmo = () => Number($('ritmo').value) / 100;

function velocidadObjetivo(i) {
  let lim = VMAX * ritmo();
  for (let j = i + 90; j >= i; j--) {
    const vc = Math.min(VMAX * ritmo(), Math.sqrt(ALAT * ritmo() / Math.max(Math.abs(T.k[j]), 1e-4)));
    lim = Math.min(vc, Math.sqrt(lim * lim + 2 * 8 * DS));
  }
  return lim;
}
const interp = (a, s) => { const i = Math.floor(s); return a[i] + (a[i + 1] - a[i]) * (s - i); };
const pAuto = new THREE.Vector3(), pCam = new THREE.Vector3(), pMira = new THREE.Vector3();

// --- Conduccion manual: modelo simple de bicicleta con agarre limitado ------------------------
const man = { on: false, x: 0, z: 0, h: 0, hv: 0, v: 0, st: 0 };
const ctl = { izq: 0, der: 0, acel: 0, freno: 0 };
const difAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// muestra del trazado mas cercana a (x, z), buscando alrededor de la ultima conocida
function cerca(x, z) {
  const i0 = Math.max(0, Math.floor(est.s) - 15);
  let mj = i0, md = 1e9;
  for (let j = i0; j < i0 + 60; j++) { const d = (T.x[j] - x) ** 2 + (T.z[j] - z) ** 2; if (d < md) { md = d; mj = j; } }
  const fx = Math.sin(T.h[mj]), fz = Math.cos(T.h[mj]), dx = x - T.x[mj], dz = z - T.z[mj];
  return { s: Math.max(1, mj + (dx * fx + dz * fz) / DS), d: dx * fz - dz * fx };
}
function alturaEn(x, z) {
  const c = cerca(x, z), i = Math.floor(c.s);
  const y = alturaLateral(i, c.d, x, z);
  return lagoF(i) > 0 ? Math.max(y, T.y[i] - 0.2) : y;       // sobre el lago se anda por el hielo
}
function alCamino() {
  const i = Math.floor(est.s);
  Object.assign(man, { x: T.x[i], z: T.z[i], h: T.h[i], hv: T.h[i], v: THREE.MathUtils.clamp(man.v, 0, 8), st: 0 });
}
function manual(dt) {
  const fuera = THREE.MathUtils.smoothstep(Math.abs(cerca(man.x, man.z).d), ANCHO, ANCHO + 2.5);
  man.st += THREE.MathUtils.clamp(ctl.izq - ctl.der - man.st, -4 * dt, 4 * dt);
  if (ctl.acel) man.v += 8.5 * (1 - (Math.max(man.v, 0) / 46) ** 2) * (1 - 0.5 * fuera) * dt;
  if (ctl.freno) man.v -= (man.v > 0.5 ? 16 : 4) * dt;
  man.v -= man.v * (0.05 + 0.9 * fuera) * dt;
  man.v = THREE.MathUtils.clamp(man.v, -8, 46);
  const ang = (0.55 / (1 + Math.abs(man.v) / 12)) * man.st;
  man.h += (man.v * Math.tan(ang) / 2.5) * dt;
  // la velocidad sigue al rumbo con retraso: de ahi sale el derrape (mas largo si se frena girando)
  man.hv += difAng(man.h - man.hv) * Math.min(1, (ctl.freno && Math.abs(man.st) > 0.3 ? 1.5 : 3.2) * dt);
  man.x += Math.sin(man.hv) * man.v * dt;
  man.z += Math.cos(man.hv) * man.v * dt;
  const c = cerca(man.x, man.z);
  est.s = c.s;
  if (Math.abs(c.d) > 45) alCamino();
  const fx = Math.sin(man.h), fz = Math.cos(man.h), y = alturaEn(man.x, man.z);
  const yF = alturaEn(man.x + fx * 1.3, man.z + fz * 1.3), yB = alturaEn(man.x - fx * 1.3, man.z - fz * 1.3);
  const yL = alturaEn(man.x + fz * 0.8, man.z - fx * 0.8), yR = alturaEn(man.x - fz * 0.8, man.z + fx * 0.8);
  est.v = man.v;
  est.deriva = difAng(man.h - man.hv);
  est.rumbo += difAng(man.hv - est.rumbo) * Math.min(1, dt * 5);
  const rol = Math.atan((yR - yL) / 1.6) + THREE.MathUtils.clamp(-est.deriva * 0.25, -0.07, 0.07);
  est.rolido += (rol - est.rolido) * Math.min(1, dt * 8);
  pAuto.set(man.x, Math.max(y, (yF + yB) / 2) + 0.05, man.z);
  auto.rotation.y = man.h + Math.PI;
  chasis.rotation.x += (Math.atan((yF - yB) / 2.6) - chasis.rotation.x) * Math.min(1, dt * 10);
  return ang;
}
function setManual(on) {
  if (on) Object.assign(man, { x: pAuto.x, z: pAuto.z, h: interp(T.h, est.s), hv: interp(T.h, est.s), v: est.v, st: 0 });
  else { est.lat = THREE.MathUtils.clamp(cerca(pAuto.x, pAuto.z).d, -1.5, 1.5); est.v = Math.max(0, est.v); }
  man.on = on;
  document.body.classList.toggle('manual', on);
  $('modo').textContent = on ? 'Piloto automático' : 'Manejar';
  $('modo').setAttribute('aria-pressed', String(on));
}

function avanzar(dt) {
  const i = Math.floor(est.s);
  asegurar(i + 100);
  let dirRueda;
  if (man.on) {
    dirRueda = manual(dt);
  } else {
    const vObj = velocidadObjetivo(i);
    est.v += THREE.MathUtils.clamp(vObj - est.v, -9 * dt, 5.5 * dt);
    est.s += (est.v * dt) / DS;
    const k = interp(T.k, est.s), h = interp(T.h, est.s);
    est.lat += (THREE.MathUtils.clamp(k * 60, -1.5, 1.5) - est.lat) * Math.min(1, dt * 2);   // busca el vertice
    est.deriva += (THREE.MathUtils.clamp(k * est.v * 0.55, -0.4, 0.4) - est.deriva) * Math.min(1, dt * 4);
    est.rolido += (THREE.MathUtils.clamp(-k * est.v * est.v * 0.004, -0.07, 0.07) - est.rolido) * Math.min(1, dt * 5);
    const y = interp(T.y, est.s);
    pAuto.set(interp(T.x, est.s) + Math.cos(h) * est.lat, y + 0.05, interp(T.z, est.s) - Math.sin(h) * est.lat);
    auto.rotation.y = h + est.deriva + Math.PI;                     // el frente del modelo mira a -Z
    chasis.rotation.x = Math.atan((T.y[i + 1] - T.y[i]) / DS);
    est.rumbo = h;
    dirRueda = THREE.MathUtils.clamp(k * 9 - est.deriva * 0.8, -0.5, 0.5);
  }
  auto.position.copy(pAuto);
  chasis.rotation.z = est.rolido;
  est.giro += (est.v * dt) / WR;
  for (const w of ruedas) {
    w.userData.giro.rotation.x = -est.giro;
    if (w.userData.delantera) w.rotation.y = dirRueda;
  }
  // polvo detras de las ruedas traseras, mas denso al derrapar
  const fuerza = Math.min(1, Math.abs(est.v) / 25 + Math.abs(est.deriva) * 2);
  const n = Math.round(fuerza * (MOVIL ? 1 : 2));
  mezcla(i, (b) => b.camino, cC);
  for (let e = 0; e < n; e++) {
    v3.set(e % 2 ? WX : -WX, 0, WZ[0]).applyQuaternion(auto.quaternion).add(pAuto);
    emitir(v3, cC, fuerza);
  }
  mezcla(i, (b) => b.cielo, cA);
  colorCielo.copy(cA);
  if (!(N[5] && cielo)) scene.fog.color.copy(cA);
  sol.position.copy(pAuto).addScaledVector(dirSol, 130);
  sol.target.position.copy(pAuto);
  // 7: el espejo se coloca sobre el lago mas cercano
  const l = lagos.find((q) => q.b > est.s - 40);
  const hay = !!l && l.a < est.s + 500 && T.y.length > l.b;
  if (hay) {
    const m = Math.floor((l.a + l.b) / 2);
    for (const o of [espejo, hielo]) {
      o.position.set(T.x[m], T.y[m] - 0.2, T.z[m]);
      o.rotation.set(-Math.PI / 2, T.h[m], 0, 'YXZ');
      o.scale.set(180, (l.b - l.a + 6) * DS, 1);
    }
  }
  espejo.visible = hay && !!N[7];
  hielo.visible = hay && !N[7];
  actualizarTramos(Math.floor(est.s / CH));
}

function moverCamara(dt, inmediato) {
  const h = est.rumbo;
  const f = v3.set(Math.sin(h), 0, Math.cos(h));
  const [atras, alto, mira] = camara === 0 ? [9.5, 3.6, 6] : camara === 1 ? [30, 34, 10] : [-7, 1.5, -1];
  const m = camera.aspect < 1 ? (camara === 2 ? 2.2 : 1.25) : 1;      // en vertical la camara se aleja
  pCam.copy(pAuto).addScaledVector(f, -atras * m);
  pCam.y += alto * m;
  if (camara === 2) pCam.addScaledVector(v3.set(Math.cos(h), 0, -Math.sin(h)), 3.2 * m);
  camera.position.lerp(pCam, inmediato ? 1 : 1 - Math.exp(-dt * 4));
  pMira.copy(pAuto).addScaledVector(v3.set(Math.sin(h), 0, Math.cos(h)), mira);
  pMira.y += 1;
  camera.lookAt(pMira);
}

// --- HUD -------------------------------------------------------------------------
let ultimoHud = 0;
function hud(now) {
  if (now - ultimoHud < 120) return;
  ultimoHud = now;
  $('vel').textContent = Math.round(Math.abs(est.v) * 3.6);
  $('dist').textContent = ((est.s * DS) / 1000).toFixed(2);
  const [a, b, f] = bioma(Math.floor(est.s));
  $('bioma').textContent = (f > 0.5 ? b : a).nombre;
  let j = notas.findIndex((n) => n.i > est.s);
  if (j < 0) j = notas.length;
  const act = notas[j - 1], sig = notas[j];
  $('notaA').textContent = act ? act.texto : '';
  $('notaS').textContent = sig ? `${Math.round(((sig.i - est.s) * DS) / 10) * 10} m · ${sig.texto}` : '';
  $('flecha').style.transform = `rotate(${sig && sig.lado ? -sig.lado * (100 - sig.num * 13) : 0}deg)`;
}

// --- Inicio y controles -------------------------------------------------------------
function iniciar() {
  for (const n of [...tramos.keys()]) quitarTramo(n);
  reiniciarTrazado();
  Object.assign(est, { s: 6, v: 0, lat: 0, deriva: 0, rolido: 0, rumbo: 0 });
  Object.assign(man, { x: 0, z: 0, h: 0, hv: 0, v: 0, st: 0 });
  polvo.vida.fill(0);
  polvo.col.fill(0);
  asegurar(120);
  if (man.on) alCamino();
  actualizarTramos(0, 99);
  avanzar(0);
  moverCamara(0, true);
  cadena.saltar();
  $('semilla').value = SEED;
  history.replaceState(null, '', `#s=${SEED}`);
}
$('nuevo').addEventListener('click', () => { SEED = Math.floor(Math.random() * 90000) + 10000; iniciar(); });
$('semilla').addEventListener('change', (e) => { SEED = Math.abs(parseInt(e.target.value, 10)) || 1; iniciar(); });
$('cam').addEventListener('click', () => { camara = (camara + 1) % 3; moverCamara(0, true); cadena.saltar(); });
function setPausa(v) { pausa = v; $('pausa').textContent = pausa ? 'Reanudar' : 'Pausar'; }
$('pausa').addEventListener('click', () => setPausa(!pausa));
setPausa(pausa);
$('modo').addEventListener('click', () => { setManual(!man.on); $('modo').blur(); });
const TECLAS = { ArrowLeft: 'izq', a: 'izq', ArrowRight: 'der', d: 'der', ArrowUp: 'acel', w: 'acel', ArrowDown: 'freno', s: 'freno', ' ': 'freno' };
const tecla = (e, v) => {
  const k = TECLAS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  if (!man.on || e.target.tagName === 'INPUT') return;
  if (k) { ctl[k] = v; e.preventDefault(); }
  if (v && e.key.toLowerCase() === 'r') alCamino();
};
window.addEventListener('keydown', (e) => tecla(e, 1));
window.addEventListener('keyup', (e) => tecla(e, 0));
for (const b of document.querySelectorAll('#pad button')) {
  const k = b.dataset.k;
  const set = (v) => (e) => { e.preventDefault(); if (k === 'r') { if (v) alCamino(); } else ctl[k] = v; };
  b.addEventListener('pointerdown', set(1));
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(0));
}
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  cadena.medida();
});

const clock = new THREE.Clock();
let lentoAcc = 0, lentoN = 0;
function bucle(now) {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!pausa) { avanzar(dt); moverPolvo(dt); }
  moverCamara(dt, false);
  hud(now);
  // datos para las pasadas de imagen y la nieve
  uSSS.sunV.value.copy(dirSol).transformDirection(camera.matrixWorldInverse);
  uSSS.sunK.value.set(sol.color.r, sol.color.g, sol.color.b).multiplyScalar(sol.intensity);
  if (cadena.activa()) {
    const u = cadena.u;
    u.car.value.copy(pAuto).y += 0.8;
    u.gy.value = pAuto.y;
    u.sunD.value.copy(dirSol);
    u.fogC.value.set(scene.fog.color.r, scene.fog.color.g, scene.fog.color.b).multiplyScalar(0.55);
    u.lampP.value[0].set(0.6, 0.72, -1.95); u.lampP.value[1].set(-0.6, 0.72, -1.95);
    for (const q of u.lampP.value) chasis.localToWorld(q);
    u.lampD.value.set(0, -0.07, -1).normalize().transformDirection(chasis.matrixWorld);
    u.mb.value = Math.min(1, 0.0167 / Math.max(dt, 0.001)) * 0.55;   // el rastro no crece si bajan los fps
    cadena.dibujar(scene, camera);
  } else {
    renderer.render(scene, camera);
  }
  // si el equipo no llega a ~35 fps se baja la resolucion interna y luego se apagan los efectos mas caros
  lentoAcc += dt;
  if (++lentoN >= 60) {
    if (!FIJO && lentoAcc / lentoN > 0.028) {
      if (pixelRatio > 1) { renderer.setPixelRatio(pixelRatio = Math.max(1, pixelRatio - 0.25)); cadena.medida(); }
      else { const k = [10, 4, 11, 7, 6].find((q) => N[q]); if (k) { N[k] = 0; aplicar(); } }
    }
    lentoAcc = lentoN = 0;
  }
}

$('fxLista').innerHTML = PALABRAS.map(([n, d], k) =>
  `<label><input type="checkbox" id="fx${k + 1}" data-k="${k + 1}"><span><b>${k + 1}. ${n}</b><small>${d}</small></span></label>`).join('');
$('fxLista').addEventListener('change', (e) => {
  const k = Number(e.target.dataset.k);
  N[k] = e.target.checked ? 1 : 0;
  if (k === 1) iniciar();
  aplicar();
});
$('fxBtn').addEventListener('click', () => {
  const abierto = $('fx').hidden;
  $('fx').hidden = !abierto;
  $('fxBtn').setAttribute('aria-expanded', String(abierto));
});

new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./models/rally_car.glb').then((gltf) => {
  armarAuto(gltf);
  aplicar();
  iniciar();
  cargarCielo(renderer, Math.PI / 2 - 0.5).then((c) => { cielo = c; aplicarCielo(); }).catch((e) => console.warn('cielo', e));
  $('estado').style.display = 'none';
  renderer.setAnimationLoop(bucle);
  window.__rallyListo = true;
  window.__rally = { est, T, N, aplicar, man, ctl, salto(s2, v = 30) { est.s = s2; est.v = v; avanzar(0); moverCamara(0, true); cadena.saltar(); }, notas: () => notas, lagos: () => lagos, cielo: () => cielo && { giro: cielo.giro, el: cielo.elevacion, sol: cielo.sol.toArray() }, luz: () => ({ cast: sol.castShadow, pos: sol.position.toArray(), int: sol.intensity }) };
}).catch((err) => {
  $('estado').textContent = 'No se pudo cargar el auto. Sirva la carpeta por HTTP (ver README).';
  console.error(err);
});
