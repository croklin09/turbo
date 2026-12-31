# turbo - Motor Toyota G16E-GTS 1.6 Turbo y GR Yaris de rally

Modelo geometrico parametrico del motor Toyota G16E-GTS (1.6 turbo, 3 cilindros en linea; antes GM L3T 1.3),
construido con Blender y visualizado con three.js / WebGL.

![Vista en corte](Ref/capturas/corte.png)

| Carpeta | Contenido |
|---|---|
| `Ref/` | Documentacion tecnica, fuentes, parametros de modelado (`parametros_G16E.json`, `parametros_L3T.json`) y capturas |
| `Blender/` | `build_engine.py` (genera la geometria) y `motor_G16E.blend` |
| `Scene/` | Visor three.js: `index.html`, `app.js` (empaquetado), `src/main.js` (fuente), `models/motor_G16E.glb` |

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

Modelo (editar `Ref/parametros_G16E.json` y ejecutar; tambien sirve `pip install bpy` y `npm run modelo`):

```bash
blender --background --python Blender/build_engine.py
```

Genera `Blender/motor_G16E.blend` y `Scene/models/motor_G16E.glb` (soldado, remuestreado y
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

El motor del visor es el G16E-GTS del propio GR Yaris (`Ref/motor_G16E.md`). El GM L3T anterior se regenera con `MOTOR=L3T python Blender/build_engine.py`.

## Tramo de rally generativo

`Scene/rally.html` (tercer icono del visor): el GR Yaris recorre solo un tramo infinito generado por
semilla. Fuente en `Scene/src/rally.js`, empaquetado a `Scene/rally.js` con `npm run bundle`.

- Trazado: piezas de rally encadenadas (rectas y curvas de clase 1 a 6) con transicion suave de
  curvatura; el rumbo esta acotado para que el tramo nunca se cruce consigo mismo.
- Terreno: ruido en capas como funcion global; cada tramo de 160 m es una cinta transversal al
  camino que talla calzada, cunetas y taludes y se funde con el relieve.
- Biomas (bosque, desierto, nieve) cada 1.4 km, notas de copiloto generadas del propio trazado,
  dificultad creciente, polvo y tres camaras. La semilla va en la URL (`#s=4242`) y repite el tramo.
- Piloto automatico (frena segun la curvatura que viene y busca el vertice) o conduccion manual con el
  boton "Manejar": flechas o WASD, R vuelve al camino; en pantalla tactil aparecen botones. El modelo
  manual es simple (bicicleta con agarre limitado, mas lento fuera de la calzada); no hay colisiones.

### Auto y tecnicas tomadas de `rally/`

La carpeta `rally/` es el material de referencia subido al repo ("doce prompts para que un juego se vea
real", con su codigo y `finished-game.html`). De ahi salen:

- El auto: `car.glb` extraido de `finished-game.html`, comprimido a `Scene/models/rally_car.glb`, con la
  tabla de materiales y las medidas de ruedas de `rally/car.js`.
- El cielo: `Scene/tex/sky.hdr` y `sky.webp`, extraidos del mismo archivo.
- Las doce tecnicas, cada una con su interruptor en el boton "Efectos" (`Scene/src/rally_fx.js`):
  ruido procedural, mapas de normales y de rugosidad generados en canvas, oclusion ambiental, cielo HDRI,
  sombras suaves, reflexion planar en lagos, dispersion subsuperficial en la nieve, particulas, luz
  volumetrica de faros y sol, desenfoque de movimiento y gradacion de color.

Son versiones reducidas, escritas para este tramo: no hay resplandor (bloom), la niebla no usa el mapa
de sombras (no hay rayos entre arboles), el espejo no mezcla por angulo ni tiene grietas, y las particulas
siguen siendo el polvo simple. En celular arrancan apagadas las cuatro mas caras, y en cualquier equipo
se apagan solas si baja de ~35 fps (`?fijo` en la URL lo evita).
