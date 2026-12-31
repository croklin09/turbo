# Referencia tecnica - GM L3T 1.3 Turbo (3 cilindros)

> Esta ficha corresponde al modelo anterior (GM L3T). El motor actual del visor es el Toyota G16E-GTS: ver [`motor_G16E.md`](motor_G16E.md).

Documentacion reunida para modelar el motor en Blender y renderizarlo en three.js.
Los valores geometricos que usa el modelo estan en [`parametros_L3T.json`](parametros_L3T.json);
el script `Blender/build_engine.py` los lee de ahi.

## 1. Datos confirmados por las fuentes

| Dato | Valor | Fuente |
|---|---|---|
| Configuracion | 3 cilindros en linea, transversal | Wikipedia, boletin GM |
| Cilindrada | 1341 cc (1.35 L) | Wikipedia, boletin GM |
| Diametro x carrera | 79.0 x 91.2 mm | Wikipedia (CSS 45T), foro |
| Relacion de compresion | 10.0:1 (variante L3T) | Wikipedia, boletin GM |
| Potencia | 115 kW / 155 hp | boletin GM |
| Torque | 236 Nm / 174 lb-ft | boletin GM |
| Bloque y culata | aluminio | Wikipedia, boletin GM |
| Valvulas | DOHC, 4 por cilindro (12), VVT | boletin GM |
| Variadores de fase | en ambos arboles | foro (una sola fuente) |
| Distribucion | cadena de acero | tabla comparativa (blog) |
| Inyeccion | directa | boletin GM |
| Sobrealimentacion | turbocompresor con control electronico | boletin GM, foro |
| Eje de balanceo | uno, interno al bloque | boletin GM |
| Pistones | aluminio fundido | boletin GM |
| Vehiculos | Chevrolet Trailblazer (2021+), Buick Encore GX | varias |

Verificacion: pi/4 x 7.9^2 x 9.12 x 3 = 1341 cc, coincide con la cilindrada publicada.

## 2. Datos no confirmados

| Dato | Valor usado | Estado |
|---|---|---|
| Orden de encendido | 1-2-3 | solo un post de foro |
| Colector de escape integrado en culata | modelado como colector compacto | no hallado para el L3T |
| Tipo de wastegate | actuador electrico | no hallado para el L3T |
| Peso y dimensiones exteriores | - | no hallado |

## 3. Valores asumidos para el modelado

No se encontraron planos ni cotas de fabrica. Estos valores son estimaciones de
ingenieria coherentes con el diametro y la carrera, no datos de GM:

| Parametro | Valor | Criterio |
|---|---|---|
| Distancia entre cilindros | 86 mm | diametro 79 + 7 mm de pared |
| Longitud de biela | 140 mm | relacion biela/carrera ~1.54 |
| Altura de compresion del piston | 30 mm | tipica en motores de este tamano |
| Altura de bloque (eje a plano de junta) | 215.6 mm | 45.6 + 140 + 30 |
| Munon de bancada / de biela | diam. 48 / 42 mm | tipico |
| Largo del bloque | 290 mm | 3 x 86 + extremos |
| Calado del cigueñal | 120 grados entre munones | estandar en 3 cilindros |
| Posicion de turbo, admision, alternador, compresor A/C, filtro | representativa | sin fuente |
| Diagrama de levas | lift max. admision 110 grados DPMS, escape 110 grados APMS | generico |

## 4. Convencion de ejes del modelo

- X: eje del cigueñal. -X = lado distribucion/polea, +X = lado volante.
- Y: -Y = lado admision, +Y = lado escape/turbo.
- Z: vertical. Origen en el eje del cigueñal, cilindro 2.
- Unidades: metros. Cilindros numerados 1 a 3 desde -X.

## 5. Cinematica animada

Con theta = angulo de cigueñal y fase_i del munon i (r = 45.6 mm, L = 140 mm):

- Piston: z = r cos(a) + sqrt(L^2 - r^2 sin^2(a)), con a = theta + fase_i
- Biela: inclinacion = asin(-r sin(a) / L)
- Arboles de levas: theta / 2
- Eje de balanceo: -theta (contrarrotante a velocidad de cigueñal)

- Valvulas: alzada = max(0, e cos(d) + rn - rb), leva de base rb = 15 mm, nariz rn = 10 mm,
  excentricidad e = 11 mm (alzada maxima 6 mm), d = angulo entre la nariz y el botador

La animacion cubre 720 grados (un ciclo de 4 tiempos) en 144 pasos. La rueda del turbo
gira en el visor, no en la animacion exportada.

## 6. Limitaciones

- Es un modelo geometrico parametrico, no una copia CAD del motor real.
- Las paginas completas de las fuentes no pudieron descargarse desde el entorno
  de trabajo (hosts bloqueados por la red); los datos provienen de los resumenes
  de busqueda. Conviene contrastar con el manual de servicio de GM.

Fuentes: ver [`fuentes.md`](fuentes.md).
