// Las doce tecnicas de rally/prompts.md aplicadas al tramo generativo. Cada una tiene su interruptor en N[1..12].
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

export const PALABRAS = [
  ['Ruido procedural', 'el relieve del terreno'],
  ['Mapas de normales', 'huellas marcadas en el camino'],
  ['Mapa de rugosidad', 'cada superficie brilla distinto'],
  ['Oclusión ambiental', 'sombra en los encuentros'],
  ['Cielo HDRI', 'entra el atardecer'],
  ['Sombras suaves', 'el bosque sobre el camino'],
  ['Reflexión planar', 'el lago es un espejo'],
  ['Dispersión subsuperficial', 'la nieve se enciende'],
  ['Partículas', 'polvo y nieve de las ruedas'],
  ['Luz volumétrica', 'los faros tienen haz'],
  ['Desenfoque de movimiento', 'se siente la velocidad'],
  ['Gradación de color', 'de juego a película'],
];
export const N = new Float32Array(13).fill(1);

// --- 2 y 3: mapas de normales y rugosidad generados en un canvas ------------------------
// Baldosa de 25.6 m de ancho (el camino ocupa los 6.4 m centrales) por 9.6 m de largo.
export const BALDOSA = [25.6, 9.6];
export function texturasSuelo() {
  const W = 512, H = 256, alto = new Float32Array(W * H), rug = new Uint8ClampedArray(W * H);
  const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y, px, py) => {                      // ruido periodico: no deja costura al repetir
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const g = (a, b) => h2(((a % px) + px) % px, ((b % py) + py) % py);
    return g(ix, iy) * (1 - fx) * (1 - fy) + g(ix + 1, iy) * fx * (1 - fy) + g(ix, iy + 1) * (1 - fx) * fy + g(ix + 1, iy + 1) * fx * fy;
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const m = (x - W / 2) / (W / BALDOSA[0]);        // metros desde el eje del camino
      const borde = Math.min(1, (W / 2 - Math.abs(x - W / 2)) / 40);
      let a = (vn(x / 16, y / 16, W / 16, H / 16) * 0.6 + vn(x / 5, y / 5, W / 5, H / 5) * 0.25
        + 0.15 * Math.sin((y / H) * Math.PI * 12 + vn(x / 30, y / 30, W / 30, H / 30) * 5)) * 0.05 * borde;
      let r = 235;
      for (const c of [-0.8, 0.8]) {                   // dos huellas a 1.6 m, con dibujo de tacos inclinados
        const d = Math.abs(m - c);
        if (d < 0.22) {
          const taco = ((x * 0.9 * Math.sign(m - c) + y * 1.0) % 14 + 14) % 14 < 8 ? 1 : 0.35;
          a -= (0.035 + 0.02 * taco) * (1 - (d / 0.22) ** 2);
          r = 120 + 40 * taco;
        }
      }
      if (Math.abs(m) < 3.2) r = Math.min(r, 205);
      alto[y * W + x] = a;
      rug[y * W + x] = r;
    }
  }
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cn = mk(), cr = mk(), gn = cn.getContext('2d'), gr = cr.getContext('2d');
  const dn = gn.createImageData(W, H), dr = gr.createImageData(W, H);
  const at = (x, y) => alto[((y + H) % H) * W + Math.max(0, Math.min(W - 1, x))];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = 34, nx = (at(x - 1, y) - at(x + 1, y)) * k, ny = (at(x, y - 1) - at(x, y + 1)) * k;
      const l = Math.hypot(nx, ny, 1), o = (y * W + x) * 4;
      dn.data.set([(nx / l * 0.5 + 0.5) * 255, (-ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255, 255], o);
      dr.data.set([255, rug[y * W + x], 0, 255], o);
    }
  }
  gn.putImageData(dn, 0, 0); gr.putImageData(dr, 0, 0);
  const tex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  };
  return { normal: tex(cn), rugosidad: tex(cr) };
}

// --- 5: cielo HDRI (del material de referencia) -----------------------------------------
export async function cargarCielo(renderer, azimutSol) {
  const [hdr, fondo] = await Promise.all([new HDRLoader().loadAsync('./tex/sky.hdr'),
    new THREE.TextureLoader().loadAsync('./tex/sky.webp')]);
  // direccion del sol: el pixel mas brillante del mapa
  const { data, width, height } = hdr.image;
  let mejor = 0, bi = 0;
  for (let i = 0; i < width * height; i++) { const v = data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]; if (v > mejor) { mejor = v; bi = i; } }
  const u = ((bi % width) + 0.5) / width, v = 1 - (Math.floor(bi / width) + 0.5) / height;
  const lat = (v - 0.5) * Math.PI, phi = (u - 0.5) * 2 * Math.PI;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  fondo.mapping = THREE.EquirectangularReflectionMapping;
  fondo.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(hdr).texture;
  pm.dispose(); hdr.dispose();
  const giro = phi - azimutSol;                         // gira el mapa para dejar el sol donde se pide
  const el = Math.max(lat, 0.14);
  return { fondo, env, giro, elevacion: el,
    sol: new THREE.Vector3(Math.cos(el) * Math.cos(azimutSol), Math.sin(el), Math.cos(el) * Math.sin(azimutSol)) };
}

// --- 4, 10, 11 y 12: cadena de pasadas despues del dibujo 3D ------------------------------
const VS = 'varying vec2 uv_; void main() { uv_ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const RUIDO = `float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

export function crearCadena(renderer, movil) {
  const sc = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: movil ? 0 : 4 });
  sc.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const mx = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const u = { tC: { value: sc.texture }, tD: { value: sc.depthTexture }, iVP: { value: new THREE.Matrix4() },
    pVP: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, px: { value: new THREE.Vector2() },
    fr: { value: 0 }, mb: { value: 0.55 }, n: { value: N }, car: { value: new THREE.Vector3() }, gy: { value: 0 },
    lampP: { value: [new THREE.Vector3(), new THREE.Vector3()] }, lampD: { value: new THREE.Vector3() },
    sunD: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Vector3(1, 1, 1) },
    fogC: { value: new THREE.Vector3(0.3, 0.35, 0.45) } };
  const P1 = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `varying vec2 uv_; ${RUIDO}
uniform sampler2D tC, tD; uniform mat4 iVP, pVP; uniform vec3 eye, car, lampP[2], lampD, sunD, sunC, fogC;
uniform vec2 px; uniform float fr, n[13], gy, mb;
vec3 wpos(vec2 q) { vec4 p = iVP * vec4(vec3(q, texture2D(tD, q).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  float z = texture2D(tD, uv_).x; vec3 p = wpos(uv_), c = texture2D(tC, uv_).rgb;
  float jit = fract(ign(gl_FragCoord.xy) + fr * 0.618034);
  // 11: desenfoque de movimiento. Cada punto se busca en el cuadro anterior; el auto no se mancha.
  if (n[11] > 0.5) {
    vec4 o = pVP * vec4(p, 1.0); vec2 vel = (uv_ - (o.xy / o.w * 0.5 + 0.5)) * mb;
    if (o.w <= 0.0 || distance(p, car) < 2.5) vel = vec2(0.0);
    float m = length(vel); vel *= min(1.0, 0.08 / max(m, 1e-5));
    if (m > 0.0008) { vec3 s = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 9; i++) { vec2 q = clamp(uv_ - vel * ((float(i) + jit) / 9.0 - 0.5), 0.001, 0.999);
        float g = distance(wpos(q), car) < 2.5 ? 0.0 : 1.0; s += texture2D(tC, q).rgb * g; w += g; }
      if (w > 0.5) c = s / w; }
  }
  vec3 v = p - eye; float dist = length(v); v /= dist;
  // 4: oclusion ambiental a partir de la profundidad
  if (n[4] > 0.5 && z < 0.99999 && dist < 80.0) {
    vec3 nn = normalize(cross(dFdx(p), dFdy(p))); if (dot(nn, v) > 0.0) nn = -nn;
    float R = 1.5, rp = min(R / dist * 0.9, 0.12), s = 0.0, a0 = jit * 6.2831853;
    for (int i = 0; i < 10; i++) { float f = (float(i) + 0.5) / 10.0, a = a0 + float(i) * 2.39996;
      vec3 d = wpos(uv_ + vec2(cos(a), sin(a)) * f * rp * vec2(px.x / px.y, 1.0)) - p; float l2 = dot(d, d);
      s += max(dot(d, nn) / sqrt(l2 + 1e-5) - 0.12, 0.0) * max(1.0 - l2 / (R * R), 0.0); }
    float ao = clamp(1.0 - s / 10.0 * 2.6, 0.0, 1.0);
    c *= mix(mix(vec3(0.78, 0.84, 1.0) * ao, vec3(ao), 0.6), vec3(1.0), smoothstep(50.0, 80.0, dist));
  }
  // 10: luz volumetrica. Se camina del ojo al punto juntando luz de una niebla baja y despareja.
  if (n[10] > 0.5) {
    float L = min(dist, 95.0), T = 1.0, pr = 0.0, back = pow(max(dot(v, sunD), 0.0), 8.0); vec3 s = vec3(0.0);
    for (int i = 0; i < 12; i++) { float f = (float(i) + jit) / 12.0, zz = L * f * f, dz = zz - pr; pr = zz; vec3 q = eye + v * zz;
      float den = 0.0058 * exp(-max(q.y - gy, 0.0) * 0.15) * (0.35 + 1.35 * (vn(q.xz * 0.16 + q.y * 0.22) * 0.65 + vn(q.xz * 0.55) * 0.35));
      vec3 li = fogC + sunC * vec3(0.040, 0.044, 0.050) * (0.22 + 2.2 * back);
      for (int k = 0; k < 2; k++) { vec3 r = q - lampP[k]; float d2 = dot(r, r), d1 = sqrt(d2), cc = dot(r / d1, lampD);
        li += vec3(1.0, 0.79, 0.60) * 9.0 * (0.16 * smoothstep(0.955, 0.99, cc) + 1.5 * smoothstep(0.9885, 0.9985, cc)) / (1.6 + d1 * 0.9 + d2 * 0.05) * smoothstep(0.0, 2.5, d1); }
      s += T * li * den * dz; T *= exp(-den * dz * 0.85); }
    c = c * T + s;
  }
  gl_FragColor = vec4(min(c, vec3(60.0)), 1.0);
}` }));
  const u2 = { t: { value: mx.texture }, n: { value: N }, seed: { value: 0 }, ex: { value: 1 } };
  const P2 = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: u2, vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `varying vec2 uv_; ${RUIDO} uniform sampler2D t; uniform float n[13], seed, ex;
vec3 film(vec3 x) { x *= 0.78; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec2 c = uv_ - 0.5; float r2 = dot(c, c); vec3 x = texture2D(t, uv_).rgb;
  if (n[12] > 0.5) { vec2 ca = c * r2 * 0.006; x.r = texture2D(t, uv_ + ca).r; x.b = texture2D(t, uv_ - ca).b; }
  x *= ex;
  vec3 plano = film(x);                                     // sin gradacion: solo la curva y sRGB
  vec3 g = film(x * (1.0 - 0.42 * smoothstep(0.10, 0.60, r2)));   // esquinas apenas mas oscuras
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722)); g = mix(vec3(l), g, 1.10);
  g += vec3(-0.014, 0.0, 0.016) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.028, 0.006, -0.026) * smoothstep(0.35, 0.95, l);
  g = mix(g, g * g * (3.0 - 2.0 * g), 0.34);
  vec3 o = srgb(mix(plano, g, n[12]));
  float gn = h21(floor(gl_FragCoord.xy) * 0.01373 + fract(seed * 0.618) * 3.1 + 0.37) + h21(floor(gl_FragCoord.yx) * 0.01171 + fract(seed * 0.7548) * 2.7 + 0.11) - 1.0;
  o += gn * 0.028 * n[12] * (1.0 - 0.6 * l);
  gl_FragColor = vec4(o, 1.0);
}` }));
  const VP = new THREE.Matrix4(), prev = new THREE.Matrix4();
  let cuadro = 0, primero = true;
  return { u,
    activa: () => N[4] + N[10] + N[11] + N[12] > 0,
    medida() { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); sc.setSize(s.x, s.y); mx.setSize(s.x, s.y); u.px.value.set(1 / s.x, 1 / s.y); },
    saltar() { primero = true; },
    dibujar(scene, camera) {
      const tm = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(sc); renderer.render(scene, camera);
      VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (primero) { prev.copy(VP); primero = false; }
      u.iVP.value.copy(VP).invert(); u.pVP.value.copy(prev); u.eye.value.copy(camera.position);
      u.fr.value = u2.seed.value = cuadro++ % 64;
      renderer.setRenderTarget(mx); P1.render(renderer);
      renderer.setRenderTarget(null); P2.render(renderer);
      renderer.toneMapping = tm;
      prev.copy(VP);
    } };
}
