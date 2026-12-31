import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const MOVIL = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;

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

function reiniciarTrazado() {
  rng = mulberry(SEED);
  for (const k of Object.keys(T)) T[k].length = 0;
  gen = { x: 0, z: 0, h: 0, k: 0, kt: 0, rem: 40, curva: false };
  notas = [{ i: 0, texto: 'Largada' }];
}

function siguientePieza() {
  const i = T.x.length;
  const dif = Math.min(1, (i * DS) / 6000);                 // dificultad progresiva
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
    T.raw.push(relieve(gen.x, gen.z));
  }
  for (let i = T.y.length; i <= n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - SUAV); j <= i + SUAV; j++) { s += T.raw[j]; c++; }
    T.y.push(s / c);
  }
}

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
const mezcla = (i, campo, out) => { const [a, b, f] = bioma(i); return out.copy(campo(a)).lerp(campo(b), f); };

// --- Escena ----------------------------------------------------------------------
let pixelRatio = Math.min(window.devicePixelRatio, MOVIL ? 1.5 : 2);
const renderer = new THREE.WebGLRenderer({ antialias: !MOVIL || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c7e0);
scene.fog = new THREE.Fog(0xa9c7e0, 140, 640);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
pmrem.dispose();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, 900);
scene.add(new THREE.HemisphereLight(0xffffff, 0x6b6253, 1.1));
const sol = new THREE.DirectionalLight(0xfff1d8, 2.2);
sol.castShadow = true;
sol.shadow.mapSize.set(MOVIL ? 1024 : 2048, MOVIL ? 1024 : 2048);
Object.assign(sol.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 10, far: 160 });
sol.shadow.bias = -0.0008;
sol.shadow.normalBias = 0.06;
scene.add(sol, sol.target);

// --- Terreno por tramos: una cinta transversal al camino ------------------------------
const CH = 80;                                              // muestras por tramo (160 m)
const DESP = [-90, -62, -42, -27, -16, -9.5, -6, -4.3, -ANCHO, -1.6, 0, 1.6, ANCHO, 4.3, 6, 9.5, 16, 27, 42, 62, 90];
const matTerreno = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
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
  if (a <= 4.3) return T.y[i] - 0.45 * ((a - ANCHO) / (4.3 - ANCHO));  // cuneta
  const f = THREE.MathUtils.smoothstep(a, 6, 30);
  return THREE.MathUtils.lerp(T.y[i] + (a < 6 ? -0.45 + 0.75 * ((a - 4.3) / 1.7) : 0.3), relieve(x, z), f);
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
  for (let r = 0; r < filas; r++) {
    const i = i0 + r;
    mezcla(i, (b) => b.suelo[0], cA); mezcla(i, (b) => b.suelo[1], cB); mezcla(i, (b) => b.camino, cC);
    for (let c = 0; c < cols; c++) {
      punto(i, DESP[c], v3);
      const o = (r * cols + c) * 3;
      pos.set([v3.x, v3.y, v3.z], o);
      const a = Math.abs(DESP[c]);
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
      if (r() > (color ? b.densidad : b.rocas) || !lejosDelCamino(v3.x, v3.z)) continue;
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
const est = { s: 6, v: 0, lat: 0, giro: 0, deriva: 0, rolido: 0 };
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

function avanzar(dt) {
  const i = Math.floor(est.s);
  asegurar(i + 100);
  const vObj = velocidadObjetivo(i);
  est.v += THREE.MathUtils.clamp(vObj - est.v, -9 * dt, 5.5 * dt);
  est.s += (est.v * dt) / DS;
  const k = interp(T.k, est.s), h = interp(T.h, est.s);
  est.lat += (THREE.MathUtils.clamp(k * 60, -1.5, 1.5) - est.lat) * Math.min(1, dt * 2);   // busca el vertice
  est.deriva += (THREE.MathUtils.clamp(k * est.v * 0.55, -0.4, 0.4) - est.deriva) * Math.min(1, dt * 4);
  est.rolido += (THREE.MathUtils.clamp(-k * est.v * est.v * 0.004, -0.07, 0.07) - est.rolido) * Math.min(1, dt * 5);
  const y = interp(T.y, est.s);
  pAuto.set(interp(T.x, est.s) + Math.cos(h) * est.lat, y + 0.05, interp(T.z, est.s) - Math.sin(h) * est.lat);
  auto.position.copy(pAuto);
  auto.rotation.y = h + est.deriva + Math.PI;                       // el frente del modelo mira a -Z
  chasis.rotation.x = Math.atan((T.y[i + 1] - T.y[i]) / DS);
  chasis.rotation.z = est.rolido;
  est.giro += (est.v * dt) / WR;
  for (const w of ruedas) {
    w.userData.giro.rotation.x = -est.giro;
    if (w.userData.delantera) w.rotation.y = THREE.MathUtils.clamp(k * 9 - est.deriva * 0.8, -0.5, 0.5);
  }
  // polvo detras de las ruedas traseras, mas denso al derrapar
  const fuerza = Math.min(1, est.v / 25 + Math.abs(est.deriva) * 2);
  const n = Math.round(fuerza * (MOVIL ? 1 : 2));
  mezcla(i, (b) => b.camino, cC);
  for (let e = 0; e < n; e++) {
    v3.set(e % 2 ? WX : -WX, 0, WZ[0]).applyQuaternion(auto.quaternion).add(pAuto);
    emitir(v3, cC, fuerza);
  }
  mezcla(i, (b) => b.cielo, cA);
  scene.background.copy(cA);
  scene.fog.color.copy(cA);
  sol.position.copy(pAuto).add(v3.set(35, 60, 22));
  sol.target.position.copy(pAuto);
  actualizarTramos(Math.floor(est.s / CH));
}

function moverCamara(dt, inmediato) {
  const h = interp(T.h, est.s);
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
  $('vel').textContent = Math.round(est.v * 3.6);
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
  Object.assign(est, { s: 6, v: 0, lat: 0, deriva: 0, rolido: 0 });
  polvo.vida.fill(0);
  polvo.col.fill(0);
  asegurar(120);
  actualizarTramos(0, 99);
  avanzar(0);
  moverCamara(0, true);
  $('semilla').value = SEED;
  history.replaceState(null, '', `#s=${SEED}`);
}
$('nuevo').addEventListener('click', () => { SEED = Math.floor(Math.random() * 90000) + 10000; iniciar(); });
$('semilla').addEventListener('change', (e) => { SEED = Math.abs(parseInt(e.target.value, 10)) || 1; iniciar(); });
$('cam').addEventListener('click', () => { camara = (camara + 1) % 3; moverCamara(0, true); });
function setPausa(v) { pausa = v; $('pausa').textContent = pausa ? 'Reanudar' : 'Pausar'; }
$('pausa').addEventListener('click', () => setPausa(!pausa));
setPausa(pausa);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let lentoAcc = 0, lentoN = 0;
function bucle(now) {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!pausa) { avanzar(dt); moverPolvo(dt); }
  moverCamara(dt, false);
  hud(now);
  renderer.render(scene, camera);
  // si el equipo no llega a ~40 fps se baja la resolucion interna y luego las sombras
  lentoAcc += dt;
  if (++lentoN >= 60) {
    if (lentoAcc / lentoN > 0.025) {
      if (pixelRatio > 1) renderer.setPixelRatio(pixelRatio = Math.max(1, pixelRatio - 0.25));
      else sol.castShadow = false;
    }
    lentoAcc = lentoN = 0;
  }
}

new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('./models/rally_car.glb').then((gltf) => {
  armarAuto(gltf);
  iniciar();
  $('estado').style.display = 'none';
  renderer.setAnimationLoop(bucle);
  window.__rallyListo = true;
  window.__rally = { est, T, notas: () => notas };
}).catch((err) => {
  $('estado').textContent = 'No se pudo cargar el auto. Sirva la carpeta por HTTP (ver README).';
  console.error(err);
});
