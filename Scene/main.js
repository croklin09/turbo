import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_URL = './models/motor_L3T.glb';
const META_URL = './models/motor_L3T.json';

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
  ['Eje_Balanceo', 0xa678e8, 'Eje de balanceo', 'Gira en sentido contrario al cigüeñal para compensar el cabeceo propio de un motor de 3 cilindros.'],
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
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.75;

const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.25;
controls.maxDistance = 4;

const key = new THREE.DirectionalLight(0xfff2e0, 2.6);
key.position.set(-0.9, 1.6, 1.3);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 5 });
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.002;
scene.add(key);
const rim = new THREE.DirectionalLight(0x9ec4ff, 1.2);
rim.position.set(1.2, 0.8, -1.5);
scene.add(rim);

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

function matFor(grupo, base, color) {
  const k = `${grupo}|${base.uuid}|${color ?? ''}`;
  if (!matCache.has(k)) {
    const m = base.clone();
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
const loader = new GLTFLoader();
Promise.all([loader.loadAsync(MODEL_URL), fetch(META_URL).then((r) => r.json())]).then(([gltf, m]) => {
  meta = m;
  const root = gltf.scene;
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
  controls.target.copy(center);
  const dist = Math.max(size.x, size.y, size.z) * 2.0;
  camera.position.copy(center).add(new THREE.Vector3(-0.8, 0.42, 1).normalize().multiplyScalar(dist));
  controls.update();

  // destello de combustion en cada camara
  for (const x of meta.cil_x) {
    const light = new THREE.PointLight(0xff8a2a, 0, 0.11, 2);
    light.position.set(x, meta.plano_junta + 0.004, 0);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(meta.diametro * 0.46, meta.diametro * 0.46, 0.003, 32),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false }));
    disc.position.copy(light.position);
    disc.renderOrder = 3;
    scene.add(light, disc);
    flashes.push({ light, disc });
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
  window.__motorListo = true;
}).catch((err) => {
  $('estado').textContent = 'No se pudo cargar el modelo. Sirva la carpeta por HTTP (ver README).';
  console.error(err);
});

// --- Ciclo de 4 tiempos ---------------------------------------------------------
function updateCiclo() {
  if (!mixer || !meta) return;
  const deg = ((mixer.time % clipDuration) / clipDuration) * meta.grados_por_clip;
  $('ang').textContent = Math.round(deg);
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
    f.light.intensity = glow * 0.6;
    f.disc.material.opacity = glow * 0.85;
  });
}

// --- UI -------------------------------------------------------------------------
$('vista').addEventListener('click', (e) => {
  if (!e.target.dataset.v) return;
  vista = e.target.dataset.v;
  applyVista();
});
$('corte').addEventListener('input', (e) => { clipPlane.constant = Number(e.target.value); });
$('aux').addEventListener('change', applyAux);
$('col').addEventListener('change', applyColores);
$('rpm').addEventListener('input', applyRpm);
$('pausa').addEventListener('click', () => {
  paused = !paused;
  $('pausa').textContent = paused ? 'Reanudar' : 'Pausar';
});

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
renderer.domElement.addEventListener('pointermove', (e) => { setPointer(e); pointerDirty = true; });
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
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
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (mixer && !paused) {
    mixer.update(dt);
    if (rotor) rotor.rotateX(dt * (Number($('rpm').value) / 60) * Math.PI * 2 * 3);
  }
  updateCiclo();
  if (pointerDirty) {
    pointerDirty = false;
    const hit = hitAt();
    const info = hit && piezaDe(hit.object.userData.parte);
    $('pieza').textContent = info ? info[2] : 'Clic en una pieza para ver su función';
    renderer.domElement.style.cursor = info ? 'pointer' : 'grab';
  }
  controls.update();
  renderer.render(scene, camera);
});
