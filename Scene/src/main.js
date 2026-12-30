import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const MODEL_URL = './models/motor_L3T.glb';

// Descripcion y color didactico por pieza (se busca por prefijo del nombre)
const PIEZAS = [
  ['Piston', 0xe8b23a, 'Pistón', 'Recibe la presión de la combustión y la transmite a la biela. Diámetro 79 mm, carrera 91.2 mm.'],
  ['Biela', 0x5fba6a, 'Biela', 'Convierte el movimiento alternativo del pistón en giro del cigüeñal.'],
  ['Ciguenal', 0x9fb0c2, 'Cigüeñal, volante y polea', 'Tres muñones calados a 120°. Lleva el volante (lado caja), el piñón de la cadena y la polea de accesorios.'],
  ['Arbol_Admision', 0x3d8bfd, 'Árbol de levas de admisión', 'Gira a la mitad de la velocidad del cigüeñal y abre las 6 válvulas de admisión. Tiene variador de fase.'],
  ['Arbol_Escape', 0xf0554a, 'Árbol de levas de escape', 'Gira a la mitad de la velocidad del cigüeñal y abre las 6 válvulas de escape. Tiene variador de fase.'],
  ['Valvula_Adm', 0x3d8bfd, 'Válvula de admisión', 'Deja entrar el aire al cilindro durante la carrera de admisión.'],
  ['Valvula_Esc', 0xf0554a, 'Válvula de escape', 'Deja salir los gases quemados durante la carrera de escape.'],
  ['Resortes', null, 'Resortes y guías de válvula', 'Cierran las válvulas cuando la leva deja de empujar.'],
  ['Eje_Balanceo', 0xa678e8, 'Eje de balanceo', 'Compensa el cabeceo propio de un motor de 3 cilindros. GM confirma un eje único dentro del bloque; su posición y sentido de giro aquí son representativos.'],
  ['Cadena', 0xf2d13c, 'Cadena de distribución', 'Sincroniza el cigüeñal con los árboles de levas (relación 2:1). Incluye guías y tensor.'],
  ['Captacion_Aceite', 0xc98a3a, 'Captación de aceite', 'Toma el aceite del cárter y lo lleva a la bomba.'],
  ['Bloque', null, 'Bloque', 'Aluminio. Aloja cilindros, cigüeñal y eje de balanceo.'],
  ['Culata', null, 'Culata', 'Aluminio. Contiene cámaras de combustión, válvulas, levas y conductos.'],
  ['Tapa_Valvulas', null, 'Tapa de válvulas', 'Cierra la parte superior de la culata y retiene el aceite.'],
  ['Tapa_Distribucion', null, 'Tapa de distribución', 'Cubre la cadena en el frente del motor.'],
  ['Carter', null, 'Cárter', 'Depósito de aceite en la parte inferior del motor.'],
  ['Bobinas', 0xf29a3c, 'Bobinas y bujías', 'Una bobina por cilindro; la bujía enciende la mezcla al final de la compresión.'],
  ['Inyeccion', 0x35c2a1, 'Inyección directa', 'La bomba de alta presión alimenta la rampa y los inyectores, que pulverizan dentro del cilindro.'],
  ['Admision', 0x3d8bfd, 'Colector de admisión', 'Reparte el aire comprimido a los tres cilindros. La mariposa regula el caudal.'],
  ['Rotor_Turbo', 0x7fd0ff, 'Rueda compresora', 'Movida por la turbina, comprime el aire de admisión.'],
  ['Turbo', null, 'Turbocompresor', 'Los gases de escape mueven la turbina (hierro fundido), que acciona el compresor (aluminio).'],
  ['Escape', 0xf0554a, 'Escape y catalizador', 'Conduce los gases desde la turbina al catalizador.'],
  ['Accesorios', null, 'Accesorios', 'Alternador, compresor de A/C, motor de arranque, filtro de aceite, termostato y varilla de nivel.'],
  ['Correa', null, 'Correa de accesorios', 'Transmite el giro del cigüeñal al alternador y al compresor de A/C.'],
];
const TURBO_MAT = { fundicion: 0xf0554a, aluminio: 0x3d8bfd };
const LEYENDA = [[0x3d8bfd, 'Admisión / aire'], [0xf0554a, 'Escape / gases'], [0xe8b23a, 'Pistones'],
  [0x5fba6a, 'Bielas'], [0xa678e8, 'Eje de balanceo'], [0xf2d13c, 'Cadena'], [0x35c2a1, 'Combustible'], [0xf29a3c, 'Encendido']];
const FASES = [['Expansión', '#f29a3c'], ['Escape', '#f0554a'], ['Admisión', '#3d8bfd'], ['Compresión', '#a678e8']];

const piezaDe = (name) => PIEZAS.find((p) => name.startsWith(p[0]));
const $ = (id) => document.getElementById(id);

// --- Render ---------------------------------------------------------------------
// Calidad segun dispositivo: en celular se evita el MSAA a alta densidad y el ruido procedural.
const MOVIL = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 720;
let pixelRatio = Math.min(window.devicePixelRatio, MOVIL ? 1.5 : 2);
const renderer = new THREE.WebGLRenderer({ antialias: !MOVIL || window.devicePixelRatio < 2, alpha: true,
  powerPreference: 'high-performance' });
renderer.setPixelRatio(pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.localClippingEnabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Estudio de tres paneles horneado en el mapa de entorno: da los brillos y la luz difusa sin
// costo por cuadro (antes eran tres RectAreaLight evaluadas en cada pixel).
function estudio() {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0x3a4049, side: THREE.BackSide })));
  const panel = (color, k, w, h, elev, azim, dist) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.setFromSphericalCoords(dist, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(azim));
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  panel(0xfff4e6, 11, 3.0, 3.6, 38, 322, 3.2);   // key: forma y brillos
  panel(0xdfe8ff, 4, 4.0, 2.8, 12, 55, 3.4);  // fill: abre sombras
  panel(0xffffff, 8, 1.4, 3.2, 28, 175, 3.2);   // rim: separa la silueta
  panel(0xffffff, 3.5, 4.0, 4.0, 89, 0, 3.6);   // cenital suave
  panel(0x596270, 1, 8, 8, -89, 0, 3.6);        // rebote del piso
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  env.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}
scene.environment = estudio();
scene.environmentIntensity = 1.0;

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.25;
controls.maxDistance = 6;

const SUBJECT = new THREE.Vector3(0, 0.12, 0);
const key = new THREE.DirectionalLight(0xfff2e0, 1.5);
key.position.set(-0.9, 1.6, 1.3);
key.castShadow = true;
key.shadow.mapSize.set(MOVIL ? 1024 : 2048, MOVIL ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -0.55, right: 0.55, top: 0.55, bottom: -0.55, near: 0.5, far: 4 });
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.0015;
scene.add(key);

const floor = new THREE.Mesh(new THREE.CircleGeometry(1.2, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(2.4, 24, 0x3a4350, 0x262c35);
grid.material.transparent = true;
grid.material.opacity = 0.5;
scene.add(grid);

// --- Estado ---------------------------------------------------------------------
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const matCache = new Map();
const mats = { carcasa: new Set(), interno: new Set(), auxiliar: new Set() };
const meshes = [];
let vista = 'xray';
let mixer = null;
let clipDuration = 6;
let paused = false;
let rotor = null;
let meta = null;
const flashes = [];

// Variacion de rugosidad por material: [frecuencia 1/m, amplitud]. Solo en escritorio.
const SUPERFICIE = {
  aluminio: [520, 0.07], aluminio_oscuro: [520, 0.07], fundicion: [380, 0.10],
  inox_escape: [45, 0.10], acero: [260, 0.05],
};

function addSuperficie(m, name) {
  const cfg = SUPERFICIE[name];
  if (!cfg || MOVIL) return;
  const [freq, rough] = cfg.map((v) => v.toFixed(4));
  m.customProgramCacheKey = () => `sup-${name}`;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vObjPos;
float supHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float supNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(supHash(i), supHash(i + vec3(1,0,0)), f.x), mix(supHash(i + vec3(0,1,0)), supHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(supHash(i + vec3(0,0,1)), supHash(i + vec3(1,0,1)), f.x), mix(supHash(i + vec3(0,1,1)), supHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (supNoise(vObjPos * ${freq}) + supNoise(vObjPos * ${freq} * 2.1) * 0.5 - 0.75) * ${rough}, 0.05, 1.0);`);
  };
}

function matFor(grupo, base, color) {
  const k = `${grupo}|${base.uuid}|${color ?? ''}`;
  if (!matCache.has(k)) {
    const m = base.clone();
    addSuperficie(m, base.name);
    if (color != null) {
      m.color.setHex(color);
      m.metalness = Math.min(m.metalness, 0.35);
      m.roughness = Math.max(m.roughness, 0.45);
    }
    matCache.set(k, m);
    mats[grupo].add(m);
  }
  return matCache.get(k);
}

function applyVista() {
  const xray = vista === 'xray';
  const corte = vista === 'corte';
  for (const m of mats.carcasa) {
    m.transparent = xray;
    m.opacity = xray ? 0.13 : 1;
    m.depthWrite = !xray;
  }
  for (const g of ['carcasa', 'auxiliar']) {
    for (const m of mats[g]) {
      m.clippingPlanes = corte ? [clipPlane] : [];
      m.clipShadows = true;
      m.side = corte ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
  }
  for (const mesh of meshes) {
    const g = mesh.userData.grupo;
    mesh.renderOrder = g === 'carcasa' && xray ? 2 : 0;
    mesh.castShadow = !(g === 'carcasa' && xray);
  }
  $('corteBox').style.display = corte ? 'block' : 'none';
  for (const b of $('vista').children) b.classList.toggle('on', b.dataset.v === vista);
}

function applyColores() {
  const on = $('col').checked;
  for (const mesh of meshes) mesh.material = on ? mesh.userData.matDid : mesh.userData.matBase;
  $('leyenda').style.display = on ? 'grid' : 'none';
}

function applyAux() {
  for (const mesh of meshes) if (mesh.userData.grupo === 'auxiliar') mesh.visible = $('aux').checked;
}

function applyRpm() {
  const rpm = Number($('rpm').value);
  $('rpmv').textContent = rpm;
  if (mixer) mixer.timeScale = (rpm / 60) * (clipDuration / 2);
}

// --- Carga ----------------------------------------------------------------------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.loadAsync(MODEL_URL).then((gltf) => {
  const root = gltf.scene;
  meta = JSON.parse(root.userData.meta);
  scene.add(root);

  for (const part of root.children) {
    const grupo = part.userData.grupo || 'auxiliar';
    const info = piezaDe(part.name);
    if (part.name === 'Rotor_Turbo') rotor = part;
    part.traverse((o) => {
      if (!o.isMesh) return;
      let color = info ? info[1] : null;
      if (part.name === 'Turbo') color = TURBO_MAT[o.material.name] ?? null;
      o.userData = { grupo, parte: part.name, matBase: matFor(grupo, o.material, null) };
      o.userData.matDid = color != null ? matFor(grupo, o.material, color) : o.userData.matBase;
      o.material = o.userData.matBase;
      o.castShadow = true;
      o.receiveShadow = true;
      meshes.push(o);
    });
  }

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  floor.position.y = grid.position.y = box.min.y - 0.015;
  SUBJECT.copy(center);
  fitRadius = box.getBoundingSphere(new THREE.Sphere()).radius;
  viewDist = fitDist();
  setVista3D('inicio', true);
  addEscala(box);

  // destello de combustion en cada camara (solo emisivo: sin luces dinamicas)
  const discGeo = new THREE.CylinderGeometry(meta.diametro * 0.46, meta.diametro * 0.46, 0.003, 24);
  for (const x of meta.cil_x) {
    const disc = new THREE.Mesh(discGeo,
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false }));
    disc.position.set(x, meta.plano_junta + 0.004, 0);
    disc.renderOrder = 3;
    disc.visible = false;
    scene.add(disc);
    flashes.push(disc);
  }

  if (gltf.animations.length) {
    mixer = new THREE.AnimationMixer(root);
    clipDuration = Math.max(...gltf.animations.map((c) => c.duration));
    for (const clip of gltf.animations) mixer.clipAction(clip).play();
  }

  $('leyenda').innerHTML = LEYENDA.map(([c, t]) =>
    `<span><i style="background:#${c.toString(16).padStart(6, '0')}"></i>${t}</span>`).join('');
  $('ciclo').innerHTML = meta.cil_x.map((_, i) =>
    `<div><span>Cilindro ${i + 1}</span><span class="f" id="fase${i}"></span></div>`).join('');

  applyVista();
  applyColores();
  applyAux();
  applyRpm();
  $('estado').remove();
  dirty = true;
  window.__motorListo = true;
}).catch((err) => {
  $('estado').textContent = 'No se pudo cargar el modelo. Sirva la carpeta por HTTP (ver README).';
  console.error(err);
});

// --- Camara --------------------------------------------------------------------
const VISTAS3D = {
  inicio: [-0.8, 0.42, 1],
  admision: [0, 0.25, 1],
  escape: [0.15, 0.3, -1],
  distribucion: [-1, 0.2, 0.25],
  volante: [1, 0.2, 0.2],
  superior: [0, 1, 0.02],
};
let viewDist = 1;
let fitRadius = 0.4;
// Distancia a la que la esfera envolvente entra en el lado mas angosto de la pantalla
function fitDist() {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  const h = Math.atan(Math.tan(v) * camera.aspect);
  return (fitRadius * 0.9) / Math.sin(Math.min(v, h));
}
let camGoal = null;
function setVista3D(nombre, inmediato = false) {
  const goal = SUBJECT.clone().add(new THREE.Vector3(...VISTAS3D[nombre]).normalize().multiplyScalar(viewDist));
  if (inmediato) {
    controls.target.copy(SUBJECT);
    camera.position.copy(goal);
    controls.update();
  } else {
    camGoal = goal;
  }
}

// Barra de escala de 100 mm sobre el piso
function addEscala(box) {
  const y = box.min.y - 0.013;
  const x0 = box.max.x + 0.03;
  const z = box.max.z - 0.02;
  const mat = new THREE.MeshBasicMaterial({ color: 0xcfd6de });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.003, 0.008), mat);
  bar.position.set(x0 + 0.05, y, z);
  scene.add(bar);
  for (const dx of [0, 0.05, 0.1]) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.024), mat);
    tick.position.set(x0 + dx, y, z);
    scene.add(tick);
  }
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#cfd6de';
  g.font = '500 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('100 mm', 128, 46);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  label.scale.set(0.12, 0.03, 1);
  label.position.set(x0 + 0.05, y + 0.034, z);
  scene.add(label);
}

// --- Ciclo de 4 tiempos ---------------------------------------------------------
let lastDeg = -1;
function updateCiclo() {
  if (!mixer || !meta) return;
  const deg = ((mixer.time % clipDuration) / clipDuration) * meta.grados_por_clip;
  const degR = Math.round(deg);
  if (degR !== lastDeg) {
    lastDeg = degR;
    $('ang').textContent = degR;
    if (!scrubbing) $('angSl').value = degR;
  }
  meta.orden_encendido.forEach((cil, k) => {
    const rel = (deg - k * 240 + 720) % 720;
    const [nombre, color] = FASES[Math.floor(rel / 180)];
    const el = $(`fase${cil - 1}`);
    if (el.textContent !== nombre) {
      el.textContent = nombre;
      el.style.background = color;
      el.style.color = '#101216';
    }
    const glow = rel < 60 ? 1 - rel / 60 : 0;
    const f = flashes[cil - 1];
    f.visible = glow > 0;
    f.material.opacity = glow * 0.85;
  });
}

// --- UI -------------------------------------------------------------------------
function setMenu(open) {
  document.body.classList.toggle('menu-abierto', open);
  $('menuBtn').setAttribute('aria-expanded', String(open));
}
$('menuBtn').addEventListener('click', () => setMenu(!document.body.classList.contains('menu-abierto')));
setMenu(window.innerWidth > 720);

$('vista').addEventListener('click', (e) => {
  if (!e.target.dataset.v) return;
  vista = e.target.dataset.v;
  applyVista();
});
$('corte').addEventListener('input', (e) => { clipPlane.constant = Number(e.target.value); });
$('aux').addEventListener('change', applyAux);
$('col').addEventListener('change', applyColores);
$('rpm').addEventListener('input', applyRpm);
function setPaused(v) {
  paused = v;
  $('pausa').textContent = paused ? 'Reanudar' : 'Pausar';
}
$('pausa').addEventListener('click', () => setPaused(!paused));
let scrubbing = false;
$('angSl').addEventListener('input', (e) => {
  if (!mixer) return;
  scrubbing = true;
  setPaused(true);
  const ts = mixer.timeScale;
  mixer.timeScale = 1;
  mixer.setTime((Number(e.target.value) / meta.grados_por_clip) * clipDuration);
  mixer.timeScale = ts;
});
$('angSl').addEventListener('change', () => { scrubbing = false; });
$('vistas3d').addEventListener('click', (e) => { if (e.target.dataset.c) setVista3D(e.target.dataset.c); });
controls.addEventListener('start', () => { camGoal = null; });
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDirty = false;
let downAt = null;

function hitAt() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(meshes.filter((m) => m.visible), false).filter((h) => {
    const g = h.object.userData.grupo;
    if (vista === 'corte' && g !== 'interno' && clipPlane.distanceToPoint(h.point) < 0) return false;
    return true;
  });
  // en rayos X se prioriza lo que hay detras de la carcasa
  return hits.find((h) => !(vista === 'xray' && h.object.userData.grupo === 'carcasa')) || hits[0];
}

function setPointer(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || e.buttons) return;
  setPointer(e);
  pointerDirty = true;
});
renderer.domElement.addEventListener('pointerdown', (e) => {
  downAt = [e.clientX, e.clientY];
  if (window.innerWidth <= 720) setMenu(false);
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
  setPointer(e);
  const hit = hitAt();
  const info = hit && piezaDe(hit.object.userData.parte);
  $('info').style.display = info ? 'block' : 'none';
  if (info) {
    $('infoT').textContent = info[2];
    $('infoD').textContent = info[3];
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  dirty = true;
  const prev = viewDist;
  viewDist = fitDist();
  camGoal = null;
  const off = camera.position.clone().sub(controls.target).multiplyScalar(viewDist / prev);
  camera.position.copy(controls.target).add(off);
});

// --- Bucle: se dibuja solo cuando algo cambia --------------------------------------
let dirty = true;
for (const ev of ['input', 'change', 'click']) document.addEventListener(ev, () => { dirty = true; });

const clock = new THREE.Clock();
let frame = 0;
let slowAcc = 0;
let slowN = 0;
let lastPick = 0;

// Si el equipo no llega a ~40 fps se baja la resolucion interna y, como ultimo recurso, las sombras.
function adaptar(dt) {
  slowAcc += dt;
  if (++slowN < 45) return;
  const avg = slowAcc / slowN;
  slowAcc = slowN = 0;
  if (avg < 0.025) return;
  if (pixelRatio > 1) {
    pixelRatio = Math.max(1, pixelRatio - 0.25);
    renderer.setPixelRatio(pixelRatio);
  } else if (renderer.shadowMap.enabled) {
    renderer.shadowMap.enabled = false;
    key.castShadow = false;
    floor.visible = false;
  }
}

renderer.setAnimationLoop((now) => {
  const dt = Math.min(clock.getDelta(), 0.1);
  const rpm = Number($('rpm').value);
  const animando = mixer && !paused && rpm > 0;
  if (animando) {
    mixer.update(dt);
    if (rotor) rotor.rotateX(dt * (rpm / 60) * Math.PI * 2 * 3);
  }
  if (pointerDirty && now - lastPick > 90) {
    pointerDirty = false;
    lastPick = now;
    const hit = hitAt();
    const info = hit && piezaDe(hit.object.userData.parte);
    $('pieza').textContent = info ? info[2] : 'Clic en una pieza para ver su función';
    renderer.domElement.style.cursor = info ? 'pointer' : 'grab';
  }
  if (camGoal) {
    camera.position.lerp(camGoal, 1 - Math.exp(-dt * 6));
    controls.target.lerp(SUBJECT, 1 - Math.exp(-dt * 6));
    if (camera.position.distanceTo(camGoal) < 0.002) camGoal = null;
    dirty = true;
  }
  const movida = controls.update();
  if (!(animando || movida || dirty)) return;
  updateCiclo();
  // la sombra solo depende de las piezas: se recalcula cuando se mueven (en cuadros alternos) o cambia la vista
  if (dirty || (animando && frame++ % 2 === 0)) renderer.shadowMap.needsUpdate = true;
  dirty = false;
  renderer.render(scene, camera);
  if (animando) adaptar(dt);
});
