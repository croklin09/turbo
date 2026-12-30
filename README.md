# turbo - Motor GM L3T 1.3 Turbo (3 cilindros)

Modelo geometrico parametrico del motor GM L3T (Ecotec 1.3 Turbo, 3 cilindros en linea),
construido con Blender y visualizado con three.js / WebGL.

![Vista en corte](Ref/capturas/corte.png)

| Carpeta | Contenido |
|---|---|
| `Ref/` | Documentacion tecnica, fuentes, parametros de modelado (`parametros.json`) y capturas |
| `Blender/` | `build_engine.py` (genera la geometria) y `motor_L3T.blend` |
| `Scene/` | Visor three.js: `index.html`, `main.js`, `models/motor_L3T.glb`, three.js r188 en `vendor/` |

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

## Regenerar el modelo

Editar `Ref/parametros.json` y ejecutar:

```bash
blender --background --python Blender/build_engine.py
```

Tambien funciona con `pip install bpy` y `python Blender/build_engine.py`.
Sobrescribe `Blender/motor_L3T.blend` y `Scene/models/motor_L3T.glb`.

## Alcance

Diametro, carrera, cilindrada y arquitectura provienen de fuentes publicas. Las cotas
restantes (distancia entre cilindros, biela, posicion de perifericos) son estimaciones:
ver `Ref/README.md`. No es una reproduccion CAD del motor real.
