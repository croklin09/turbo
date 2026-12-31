import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Descripcion y color didactico por pieza (se busca por prefijo del nombre)
const PIEZAS_MOTOR = [
  ['Piston', 0xe8b23a, 'Pistón', 'Recibe la presión de la combustión y la transmite a la biela. Diámetro 87.5 mm, carrera 89.7 mm.'],
  ['Biela', 0x5fba6a, 'Biela', 'Convierte el movimiento alternativo del pistón en giro del cigüeñal.'],
  ['Ciguenal', 0x9fb0c2, 'Cigüeñal, volante y polea', 'Tres muñones calados a 120°. Lleva el volante (lado caja), el piñón de la cadena y la polea de accesorios.'],
  ['Arbol_Admision', 0x3d8bfd, 'Árbol de levas de admisión', 'Gira a la mitad de la velocidad del cigüeñal y abre las 6 válvulas de admisión. Tiene variador de fase.'],
  ['Arbol_Escape', 0xf0554a, 'Árbol de levas de escape', 'Gira a la mitad de la velocidad del cigüeñal y abre las 6 válvulas de escape. Tiene variador de fase.'],
  ['Valvula_Adm', 0x3d8bfd, 'Válvula de admisión', 'Deja entrar el aire al cilindro durante la carrera de admisión.'],
  ['Valvula_Esc', 0xf0554a, 'Válvula de escape', 'Deja salir los gases quemados durante la carrera de escape.'],
  ['Resortes', null, 'Resortes y guías de válvula', 'Cierran las válvulas cuando la leva deja de empujar.'],
  ['Eje_Balanceo', 0xa678e8, 'Eje de balanceo', 'Compensa el cabeceo propio de un motor de 3 cilindros. Su existencia, posición y sentido de giro aquí son representativos (sin fuente confirmada).'],
  ['Cadena', 0xf2d13c, 'Cadena de distribución', 'Sincroniza el cigüeñal con los árboles de levas (relación 2:1). Incluye guías y tensor.'],
  ['Captacion_Aceite', 0xc98a3a, 'Captación de aceite', 'Toma el aceite del cárter y lo lleva a la bomba.'],
  ['Bloque', null, 'Bloque', 'Aluminio. Aloja cilindros, cigüeñal y eje de balanceo.'],
  ['Culata', null, 'Culata', 'Aluminio. Contiene cámaras de combustión, válvulas, levas y conductos.'],
  ['Tapa_Valvulas', null, 'Tapa de válvulas', 'Cierra la parte superior de la culata y retiene el aceite.'],
  ['Tapa_Distribucion', null, 'Tapa de distribución', 'Cubre la cadena en el frente del motor.'],
  ['Carter', null, 'Cárter', 'Depósito de aceite en la parte inferior del motor.'],
  ['Bobinas', 0xf29a3c, 'Bobinas y bujías', 'Una bobina por cilindro; la bujía enciende la mezcla al final de la compresión.'],
  ['Inyeccion', 0x35c2a1, 'Inyección directa', 'La bomba de alta presión alimenta la rampa y los inyectores, que pulverizan dentro del cilindro. El motor real suma inyectores en el conducto de admisión (D-4ST), no modelados.'],
  ['Admision', 0x3d8bfd, 'Colector de admisión', 'Reparte el aire comprimido a los tres cilindros. La mariposa regula el caudal.'],
  ['Rotor_Turbo', 0x7fd0ff, 'Rueda compresora', 'Movida por la turbina, comprime el aire de admisión.'],
  ['Turbo', null, 'Turbocompresor', 'Turbo de una sola entrada con rodamientos de bolas, integrado al colector de escape: los gases mueven la turbina, que acciona el compresor.'],
  ['Escape', 0xf0554a, 'Escape y catalizador', 'Conduce los gases desde la turbina al catalizador.'],
  ['Accesorios', null, 'Accesorios', 'Alternador, compresor de A/C, motor de arranque, filtro de aceite, termostato y varilla de nivel.'],
  ['Correa', null, 'Correa de accesorios', 'Transmite el giro del cigüeñal al alternador y al compresor de A/C.'],
];
const PIEZAS_AUTO = [
  ['Carroceria', null, 'Carrocería', 'Monocasco de 3 puertas con pasos de rueda ensanchados. 3995 × 1805 × 1455 mm, batalla 2560 mm.'],
  ['Cabina', null, 'Cabina y techo', 'Techo de fibra de carbono y línea de techo baja hacia atrás, pensada para alimentar el alerón.'],
  ['Detalles_Carroceria', null, 'Faros, tomas y paragolpes', 'Ópticas, tomas de aire, splitter, difusor, escapes y ganchos de remolque.'],
  ['Aleron', 0x3d8bfd, 'Alerón trasero', 'Genera carga aerodinámica sobre el eje trasero. Dos planos con derivas laterales.'],
  ['Toma_Techo', 0x3d8bfd, 'Toma de techo', 'Ventila el habitáculo, que en rally va cerrado y sin climatización.'],
  ['Faros_Rally', 0xf29a3c, 'Batería de faros', 'Cuatro faros auxiliares para los tramos nocturnos.'],
  ['Espejos', null, 'Espejos', 'Retrovisores exteriores.'],
  ['Faldillas', 0xf0554a, 'Faldillas', 'Protegen la carrocería y a los autos que vienen detrás de las piedras que levantan las ruedas.'],
  ['Rueda', 0xa678e8, 'Rueda de tierra', 'Llanta de 15 a 16 pulgadas con neumático de tacos y flanco alto para grava.'],
  ['Frenos_Suspension', 0x5fba6a, 'Frenos y suspensión', 'Discos con pinza, amortiguadores de largo recorrido con resorte, brazos y palieres en las cuatro ruedas.'],
  ['Tren_Motriz', 0xe8b23a, 'Tren motriz GR-Four', 'Motor G16E-GTS de 3 cilindros turbo (1618 cc) transversal, caja, transferencia, árbol de transmisión y diferencial trasero: tracción integral.'],
  ['Habitaculo', 0x35c2a1, 'Habitáculo', 'Dos butacas con arnés, volante, palanca secuencial y freno de mano hidráulico.'],
  ['Jaula', 0xf2d13c, 'Jaula antivuelco', 'Estructura tubular de acero soldada al monocasco; protege a la tripulación y rigidiza el chasis.'],
];
const FASES = [['Expansión', '#f29a3c'], ['Escape', '#f0554a'], ['Admisión', '#3d8bfd'], ['Compresión', '#a678e8']];

const MODELOS = {
  motor: {
    url: './models/motor_G16E.glb',
    titulo: 'Toyota G16E-GTS 1.6 Turbo', sub: '3 cilindros en línea · motor del GR Yaris',
    piezas: PIEZAS_MOTOR,
    matColor: { Turbo: { fundicion: 0xf0554a, aluminio: 0x3d8bfd } },
    leyenda: [[0x3d8bfd, 'Admisión / aire'], [0xf0554a, 'Escape / gases'], [0xe8b23a, 'Pistones'], [0x5fba6a, 'Bielas'],
      [0xa678e8, 'Eje de balanceo'], [0xf2d13c, 'Cadena'], [0x35c2a1, 'Combustible'], [0xf29a3c, 'Encendido']],
    aux: 'Mostrar auxiliares',
    vel: { label: 'Régimen (visual)', unidad: 'rpm', max: 600, paso: 10, valor: 40 },
    corte: [-0.12, 0.26, 0.005],
    escala: [0.1, '100 mm'],
    vistas: [['Inicio', [-0.8, 0.42, 1]], ['Admisión', [0, 0.25, 1]], ['Escape', [0.15, 0.3, -1]],
      ['Distrib.', [-1, 0.2, 0.25]], ['Volante', [1, 0.2, 0.2]], ['Superior', [0, 1, 0.02]]],
    specs: '<b>1618 cc</b> · 87.5 × 89.7 mm · 10.5:1<br><b>192–200 kW (261–272 CV)</b> · <b>360–370 Nm</b> según mercado<br>DOHC 12V · inyección directa + en conducto · cadena',
  },
  auto: {
    url: './models/gr_yaris_rally.glb',
    titulo: 'Toyota GR Yaris', sub: 'Configuración de rally · modelo didáctico',
    piezas: PIEZAS_AUTO,
    matColor: {},
    leyenda: [[0xe8b23a, 'Tren motriz'], [0x5fba6a, 'Frenos y suspensión'], [0xf2d13c, 'Jaula'], [0x35c2a1, 'Habitáculo'],
      [0xa678e8, 'Ruedas'], [0x3d8bfd, 'Aerodinámica'], [0xf29a3c, 'Iluminación'], [0xf0554a, 'Faldillas']],
    aux: 'Mostrar accesorios de rally',
    vel: { label: 'Giro de ruedas (visual)', unidad: 'km/h', max: 30, paso: 1, valor: 6 },
    corte: [-1.0, 1.0, 0.02],
    escala: [1, '1 m'],
    vistas: [['Inicio', [-1, 0.42, 0.95]], ['Lateral', [0, 0.12, 1]], ['Frente', [-1, 0.2, 0.02]],
      ['Trasera', [1, 0.3, -0.75]], ['Atrás', [1, 0.22, 0.02]], ['Superior', [0, 1, 0.02]]],
    specs: '<b>3995 × 1805 × 1455 mm</b> · batalla 2560 mm<br><b>G16E-GTS</b> 1618 cc · 3 cil. turbo · 87.5 × 89.7 mm<br>Tracción integral GR-Four · 3 puertas',
  },
};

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

const SUBJECT = new THREE.Vector3();
const KEY_DIR = new THREE.Vector3(-0.9, 1.6, 1.3).normalize();
const key = new THREE.DirectionalLight(0xfff2e0, 1.5);
key.castShadow = true;
key.shadow.mapSize.set(MOVIL ? 1024 : 2048, MOVIL ? 1024 : 2048);
scene.add(key, key.target);

const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 64), new THREE.ShadowMaterial({ opacity: 0.45 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);
const grid = new THREE.GridHelper(6, 24, 0x3a4350, 0x262c35);
grid.material.transparent = true;
grid.material.opacity = 0.5;
scene.add(grid);

// --- Estado ---------------------------------------------------------------------
const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const cargados = {};
let M = null;            // modelo activo
let vista = 'xray';
let paused = false;
let dirty = true;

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

function matFor(mod, grupo, base, color) {
  const k = `${grupo}|${base.uuid}|${color ?? ''}`;
  if (!mod.matCache.has(k)) {
    const m = base.clone();
    addSuperficie(m, base.name);
    if (color != null) {
      m.color.setHex(color);
      m.metalness = Math.min(m.metalness, 0.35);
      m.roughness = Math.max(m.roughness, 0.45);
    }
    m.userData.base = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
    mod.matCache.set(k, m);
    mod.mats[grupo].add(m);
  }
  return mod.matCache.get(k);
}

const piezaDe = (name) => M.cfg.piezas.find((p) => name.startsWith(p[0]));

function applyVista() {
  const xray = vista === 'xray';
  const corte = vista === 'corte';
  for (const m of M.mats.carcasa) {
    const b = m.userData.base;
    m.transparent = xray || b.transparent;
    m.opacity = xray ? Math.min(b.opacity, 0.13) : b.opacity;
    m.depthWrite = xray ? false : b.depthWrite;
  }
  for (const g of ['carcasa', 'auxiliar']) {
    for (const m of M.mats[g]) {
      m.clippingPlanes = corte ? [clipPlane] : [];
      m.clipShadows = true;
      m.side = corte ? THREE.DoubleSide : THREE.FrontSide;
      m.needsUpdate = true;
    }
  }
  for (const mesh of M.meshes) {
    const g = mesh.userData.grupo;
    mesh.renderOrder = g === 'carcasa' && xray ? 2 : 0;
    mesh.castShadow = !(g === 'carcasa' && xray);
  }
  $('corteBox').style.display = corte ? 'block' : 'none';
  for (const b of $('vista').children) b.classList.toggle('on', b.dataset.v === vista);
  dirty = true;
}

function applyColores() {
  const on = $('col').checked;
  for (const mesh of M.meshes) mesh.material = on ? mesh.userData.matDid : mesh.userData.matBase;
  $('leyenda').style.display = on ? 'grid' : 'none';
}

function applyAux() {
  for (const mesh of M.meshes) if (mesh.userData.grupo === 'auxiliar') mesh.visible = $('aux').checked;
}

function applyVel() {
  const v = Number($('rpm').value);
  $('rpmv').textContent = v;
  if (M.mixer) M.mixer.timeScale = (v / 60) * (M.clipDuration / 2);
}

// --- Carga ----------------------------------------------------------------------
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function cargar(id) {
  if (cargados[id]) return cargados[id];
  const cfg = MODELOS[id];
  const gltf = await loader.loadAsync(cfg.url);
  const root = gltf.scene;
  const mod = { id, cfg, root, meshes: [], mats: { carcasa: new Set(), interno: new Set(), auxiliar: new Set() },
    matCache: new Map(), mixer: null, clipDuration: 6, rotor: null, ruedas: [], flashes: [], extra: new THREE.Group(),
    meta: JSON.parse(root.userData.meta || '{}') };
  root.add(mod.extra);
  scene.add(root);

  for (const part of root.children) {
    if (part === mod.extra) continue;
    const grupo = part.userData.grupo || 'auxiliar';
    const info = cfg.piezas.find((p) => part.name.startsWith(p[0]));
    if (part.name === 'Rotor_Turbo') mod.rotor = part;
    if (part.name.startsWith('Rueda_')) mod.ruedas.push(part);
    part.traverse((o) => {
      if (!o.isMesh) return;
      let color = info ? info[1] : null;
      if (cfg.matColor[part.name]) color = cfg.matColor[part.name][o.material.name] ?? null;
      o.userData = { grupo, parte: part.name, matBase: matFor(mod, grupo, o.material, null) };
      o.userData.matDid = color != null ? matFor(mod, grupo, o.material, color) : o.userData.matBase;
      o.material = o.userData.matBase;
      o.castShadow = true;
      o.receiveShadow = true;
      mod.meshes.push(o);
    });
  }

  mod.box = new THREE.Box3().setFromObject(root);
  mod.center = mod.box.getCenter(new THREE.Vector3());
  mod.radius = mod.box.getBoundingSphere(new THREE.Sphere()).radius;
  addEscala(mod);

  // destello de combustion en cada camara (solo emisivo: sin luces dinamicas)
  if (mod.meta.cil_x) {
    const discGeo = new THREE.CylinderGeometry(mod.meta.diametro * 0.46, mod.meta.diametro * 0.46, 0.003, 24);
    for (const x of mod.meta.cil_x) {
      const disc = new THREE.Mesh(discGeo,
        new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false }));
      disc.position.set(x, mod.meta.plano_junta + 0.004, 0);
      disc.renderOrder = 3;
      disc.visible = false;
      mod.extra.add(disc);
      mod.flashes.push(disc);
    }
  }
  if (gltf.animations.length) {
    mod.mixer = new THREE.AnimationMixer(root);
    mod.clipDuration = Math.max(...gltf.animations.map((c) => c.duration));
    for (const clip of gltf.animations) mod.mixer.clipAction(clip).play();
  }
  cargados[id] = mod;
  return mod;
}

// Barra de escala sobre el piso
function addEscala(mod) {
  const [len, texto] = mod.cfg.escala;
  const { box } = mod;
  const t = len * 0.03;
  const y = box.min.y + t;
  const x0 = box.max.x + len * 0.3;
  const z = box.max.z - len * 0.2;
  const mat = new THREE.MeshBasicMaterial({ color: 0xcfd6de });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(len, t, t * 2.6), mat);
  bar.position.set(x0 + len / 2, y, z);
  mod.extra.add(bar);
  for (const dx of [0, len / 2, len]) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(t, t, len * 0.24), mat);
    tick.position.set(x0 + dx, y, z);
    mod.extra.add(tick);
  }
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#cfd6de';
  g.font = '500 40px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText(texto, 128, 46);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
  label.scale.set(len * 1.2, len * 0.3, 1);
  label.position.set(x0 + len / 2, y + len * 0.34, z);
  mod.extra.add(label);
}

// --- Camara --------------------------------------------------------------------
let viewDist = 1;
let camGoal = null;
// Distancia a la que la esfera envolvente entra en el lado mas angosto de la pantalla
function fitDist() {
  const v = THREE.MathUtils.degToRad(camera.fov) / 2;
  const h = Math.atan(Math.tan(v) * camera.aspect);
  return (M.radius * 0.9) / Math.sin(Math.min(v, h));
}
function setVista3D(i, inmediato = false) {
  const goal = SUBJECT.clone().add(new THREE.Vector3(...M.cfg.vistas[i][1]).normalize().multiplyScalar(viewDist));
  if (inmediato) {
    controls.target.copy(SUBJECT);
    camera.position.copy(goal);
    controls.update();
  } else {
    camGoal = goal;
  }
  dirty = true;
}

// --- Activar un modelo: escena, luces y controles se ajustan a su tamaño ------------
function activar(mod) {
  for (const o of Object.values(cargados)) o.root.visible = o === mod;
  M = mod;
  const { cfg } = mod;
  const r = mod.radius;
  SUBJECT.copy(mod.center);
  floor.position.y = grid.position.y = mod.box.min.y - r * 0.01;
  floor.scale.setScalar(r);
  grid.scale.setScalar(r);
  key.position.copy(SUBJECT).addScaledVector(KEY_DIR, r * 4);
  key.target.position.copy(SUBJECT);
  Object.assign(key.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: r, far: r * 8 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0006 * r;
  key.shadow.normalBias = 0.003 * r;
  camera.near = r / 40;
  camera.far = r * 80;
  camera.updateProjectionMatrix();
  controls.minDistance = r * 0.5;
  controls.maxDistance = r * 14;
  camGoal = null;
  viewDist = fitDist();
  setVista3D(0, true);

  $('tituloB').textContent = cfg.titulo;
  $('tituloS').textContent = cfg.sub;
  document.title = cfg.titulo;
  document.body.dataset.modelo = mod.id;
  $('auxL').textContent = cfg.aux;
  $('velL').textContent = cfg.vel.label;
  $('velU').textContent = cfg.vel.unidad;
  Object.assign($('rpm'), { max: cfg.vel.max, step: cfg.vel.paso, value: mod.vel ?? cfg.vel.valor });
  const [c0, c1, cs] = cfg.corte;
  Object.assign($('corte'), { min: c0, max: c1, step: cs, value: 0 });
  clipPlane.constant = 0;
  $('specs').innerHTML = cfg.specs;
  $('leyenda').innerHTML = cfg.leyenda.map(([c, t]) =>
    `<span><i style="background:#${c.toString(16).padStart(6, '0')}"></i>${t}</span>`).join('');
  $('vistas3d').innerHTML = cfg.vistas.map(([t], i) => `<button data-c="${i}">${t}</button>`).join('');
  $('ciclo').innerHTML = (mod.meta.cil_x || []).map((_, i) =>
    `<div><span>Cilindro ${i + 1}</span><span class="f" id="fase${i}"></span></div>`).join('');
  $('info').style.display = 'none';
  $('pieza').textContent = 'Clic en una pieza para ver su función';
  lastDeg = -1;
  applyVista();
  applyColores();
  applyAux();
  applyVel();
  dirty = true;
}

let cambiando = false;
async function mostrar(id) {
  if (cambiando || (M && M.id === id)) return;
  cambiando = true;
  if (M) M.vel = Number($('rpm').value);
  if (!cargados[id]) {
    $('estado').style.display = 'grid';
    $('estado').textContent = 'Cargando modelo…';
  }
  try {
    activar(await cargar(id));
    $('estado').style.display = 'none';
    history.replaceState(null, '', id === 'motor' ? location.pathname : '#auto');
  } catch (err) {
    $('estado').textContent = 'No se pudo cargar el modelo. Sirva la carpeta por HTTP (ver README).';
    console.error(err);
  }
  cambiando = false;
}

// --- Ciclo de 4 tiempos ---------------------------------------------------------
let lastDeg = -1;
function updateCiclo() {
  if (!M.mixer || !M.meta.orden_encendido) return;
  const { meta } = M;
  const deg = ((M.mixer.time % M.clipDuration) / M.clipDuration) * meta.grados_por_clip;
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
    const f = M.flashes[cil - 1];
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
$('modeloBtn').addEventListener('click', () => mostrar(M && M.id === 'motor' ? 'auto' : 'motor'));

$('vista').addEventListener('click', (e) => {
  if (!e.target.dataset.v || !M) return;
  vista = e.target.dataset.v;
  applyVista();
});
$('corte').addEventListener('input', (e) => { clipPlane.constant = Number(e.target.value); });
$('aux').addEventListener('change', () => M && applyAux());
$('col').addEventListener('change', () => M && applyColores());
$('rpm').addEventListener('input', () => M && applyVel());
function setPaused(v) {
  paused = v;
  $('pausa').textContent = paused ? 'Reanudar' : 'Pausar';
}
$('pausa').addEventListener('click', () => setPaused(!paused));
let scrubbing = false;
$('angSl').addEventListener('input', (e) => {
  if (!M || !M.mixer) return;
  scrubbing = true;
  setPaused(true);
  const ts = M.mixer.timeScale;
  M.mixer.timeScale = 1;
  M.mixer.setTime((Number(e.target.value) / M.meta.grados_por_clip) * M.clipDuration);
  M.mixer.timeScale = ts;
});
$('angSl').addEventListener('change', () => { scrubbing = false; });
$('vistas3d').addEventListener('click', (e) => { if (e.target.dataset.c) setVista3D(Number(e.target.dataset.c)); });
controls.addEventListener('start', () => { camGoal = null; });
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDirty = false;
let downAt = null;

function hitAt() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(M.meshes.filter((m) => m.visible), false).filter((h) => {
    const g = h.object.userData.grupo;
    return !(vista === 'corte' && g !== 'interno' && clipPlane.distanceToPoint(h.point) < 0);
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
  if (!M || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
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
  if (!M) return;
  const prev = viewDist;
  viewDist = fitDist();
  camGoal = null;
  const off = camera.position.clone().sub(controls.target).multiplyScalar(viewDist / prev);
  camera.position.copy(controls.target).add(off);
});

// --- Bucle: se dibuja solo cuando algo cambia --------------------------------------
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
  if (!M) return;
  const v = Number($('rpm').value);
  const animando = !paused && v > 0 && (M.mixer || M.ruedas.length > 0);
  if (animando) {
    if (M.mixer) M.mixer.update(dt);
    if (M.rotor) M.rotor.rotateX(dt * (v / 60) * Math.PI * 2 * 3);
    // ruedas: velocidad angular = v / radio (el eje Y de Blender es -Z en three.js)
    for (const w of M.ruedas) w.rotateZ(dt * (v / 3.6) / M.meta.radio_rueda);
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
    if (camera.position.distanceTo(camGoal) < M.radius * 0.005) camGoal = null;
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

mostrar(location.hash === '#auto' ? 'auto' : 'motor').then(() => {
  window.__motorListo = true;
  // el otro modelo se descarga en segundo plano para que el cambio sea inmediato
  const otro = M && M.id === 'motor' ? 'auto' : 'motor';
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => { fetch(MODELOS[otro].url).catch(() => {}); });
});
