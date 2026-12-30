# turbo - Motor GM L3T 1.3 Turbo (3 cilindros)

Modelo geometrico parametrico del motor GM L3T (Ecotec 1.3 Turbo, 3 cilindros en linea),
construido con Blender y visualizado con three.js / WebGL.

![Vista en corte](Ref/capturas/corte.png)

| Carpeta | Contenido |
|---|---|
| `Ref/` | Documentacion tecnica, fuentes, parametros de modelado (`parametros.json`) y capturas |
| `Blender/` | `build_engine.py` (genera la geometria) y `motor_L3T.blend` |
| `Scene/` | Visor three.js: `index.html`, `app.js` (empaquetado), `src/main.js` (fuente), `models/motor_L3T.glb` |

## Ver la escena

Los modulos ES y el GLB requieren HTTP (no funciona abriendo `index.html` con doble clic):

```bash
cd Scene
python -m http.server 8000
```

Luego abrir http://localhost:8000. Controles: menu plegable (icono arriba a la izquierda, cerrado
por defecto en celular); orbitar con mouse o dedo; vistas Solido, Rayos X y Corte (plano
deslizable); seis encuadres de camara; colores didacticos; ocultar auxiliares; regimen visual;
control exacto del angulo de cigueñal; indicador del ciclo de 4 tiempos por cilindro; clic en
una pieza para ver su funcion. El encuadre se ajusta a la pantalla, incluso en vertical.

La iluminacion (estudio de tres paneles + sombra de contacto), la variacion procedural de
superficie por material y las revisiones de claridad siguen las pautas del skill
[3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max) (MIT). No se copio codigo del skill
al repositorio.

## Deploy en Vercel

`vercel.json` publica la carpeta `Scene/` como raiz del sitio, sin build. Si el proyecto de
Vercel tiene configurado otro "Root Directory" u "Output Directory", dejar ambos vacios.

## Regenerar el modelo y el visor

Requiere Node para comprimir el modelo y empaquetar el visor:

```bash
npm install
```

Modelo (editar `Ref/parametros.json` y ejecutar; tambien sirve `pip install bpy` y `npm run modelo`):

```bash
blender --background --python Blender/build_engine.py
```

Genera `Blender/motor_L3T.blend` y `Scene/models/motor_L3T.glb` (soldado, remuestreado y
comprimido con meshopt). Visor (tras editar `Scene/src/main.js`):

```bash
npm run bundle
```

`Scene/app.js` y el GLB se versionan, asi que Vercel no ejecuta ningun build.

## Rendimiento

- Modelo: ~75 mil triangulos, GLB con meshopt (~0.7 MB antes de la compresion HTTP).
- Visor: un solo archivo JS con three.js incluido; el GLB se precarga en paralelo.
- Iluminacion de estudio horneada en el mapa de entorno; una sola luz dinamica con sombra.
- Se dibuja solo cuando algo cambia; la resolucion interna baja sola si el equipo no llega a ~40 fps.

## Alcance

Diametro, carrera, cilindrada y arquitectura provienen de fuentes publicas. Las cotas
restantes (distancia entre cilindros, biela, posicion de perifericos) son estimaciones:
ver `Ref/README.md`. No es una reproduccion CAD del motor real.

## Auto: Toyota GR Yaris de rally

El visor alterna entre motor y auto con el segundo icono de la barra superior (o abriendo `#auto`).
El auto se genera con `python Blender/build_car.py` a partir de `Ref/auto_parametros.json` y se
publica en `Scene/models/gr_yaris_rally.glb`. `Blender/geo.py` contiene las utilidades de geometría
compartidas por ambos scripts. Fuentes y supuestos: `Ref/auto.md`.

Nota: el motor del visor es el GM L3T 1.3; el GR Yaris monta el G16E-GTS 1.6 (también 3 cilindros turbo).
