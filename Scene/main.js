import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const MODEL_URL = './models/motor_L3T.glb';
const REVS_PER_CLIP = 2; // la animacion exportada cubre 720 grados de cigueñal

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14171c);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.01, 50);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(1.5, 2.5, 2);
scene.add(key);

const grid = new THREE.GridHelper(2, 20, 0x39414c, 0x232830);
scene.add(grid);

const ui = {
  xray: document.getElementById('xray'),
  aux: document.getElementById('aux'),
  rpm: document.getElementById('rpm'),
  rpmv: document.getElementById('rpmv'),
  pausa: document.getElementById('pausa'),
  pieza: document.getElementById('pieza'),
  estado: document.getElementById('estado'),
};

const grupos = { carcasa: [], interno: [], auxiliar: [] };
const meshes = [];
let mixer = null;
let clipDuration = 0;
let paused = false;

function applyXray() {
  const on = ui.xray.checked;
  for (const mesh of grupos.carcasa) {
    const m = mesh.material;
    m.transparent = on;
    m.opacity = on ? 0.14 : 1;
    m.depthWrite = !on;
    m.needsUpdate = true;
    mesh.renderOrder = on ? 2 : 0;
  }
}

function applyAux() {
  for (const mesh of grupos.auxiliar) mesh.visible = ui.aux.checked;
}

function applyRpm() {
  const rpm = Number(ui.rpm.value);
  ui.rpmv.textContent = rpm;
  if (mixer) mixer.timeScale = (rpm / 60) * (clipDuration / REVS_PER_CLIP);
}

new GLTFLoader().load(MODEL_URL, (gltf) => {
  const root = gltf.scene;
  scene.add(root);

  for (const part of root.children) {
    const grupo = part.userData.grupo || 'auxiliar';
    part.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.pieza = part.name.replace(/_/g, ' ');
      o.userData.grupo = grupo;
      if (grupo === 'carcasa') o.material = o.material.clone();
      grupos[grupo].push(o);
      meshes.push(o);
    });
  }

  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  grid.position.y = box.min.y - 0.02;
  controls.target.copy(center);
  const dist = Math.max(size.x, size.y, size.z) * 1.9;
  camera.position.copy(center).add(new THREE.Vector3(-0.75, 0.45, 1).normalize().multiplyScalar(dist));
  controls.update();

  if (gltf.animations.length) {
    mixer = new THREE.AnimationMixer(root);
    for (const clip of gltf.animations) {
      clipDuration = Math.max(clipDuration, clip.duration);
      mixer.clipAction(clip).play();
    }
  }
  applyXray();
  applyAux();
  applyRpm();
  ui.estado.remove();
  window.__motorListo = true;
}, undefined, (err) => {
  ui.estado.textContent = 'No se pudo cargar el modelo. Sirva la carpeta por HTTP (ver README).';
  console.error(err);
});

ui.xray.addEventListener('change', applyXray);
ui.aux.addEventListener('change', applyAux);
ui.rpm.addEventListener('input', applyRpm);
ui.pausa.addEventListener('click', () => {
  paused = !paused;
  ui.pausa.textContent = paused ? 'Reanudar' : 'Pausar';
});

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let pointerDirty = false;
renderer.domElement.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  pointerDirty = true;
});

function pick() {
  pointerDirty = false;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(meshes.filter((m) => m.visible), false);
  // con carcasa transparente se prioriza lo que hay detras
  const hit = hits.find((h) => !(ui.xray.checked && h.object.userData.grupo === 'carcasa')) || hits[0];
  ui.pieza.textContent = hit ? hit.object.userData.pieza : 'Pase el cursor sobre una pieza';
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (mixer && !paused) mixer.update(dt);
  if (pointerDirty) pick();
  controls.update();
  renderer.render(scene, camera);
});
