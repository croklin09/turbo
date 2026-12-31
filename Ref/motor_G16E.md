# Toyota G16E-GTS — referencia de modelado

Motor del GR Yaris y GR Corolla. Es el motor que muestra el visor; parámetros en `parametros_G16E.json`.

## Confirmado (resúmenes de búsqueda; las páginas no pudieron abrirse desde el entorno de trabajo)
| Dato | Valor |
|---|---|
| Arquitectura | 3 cilindros en línea, 4 tiempos, DOHC 12 válvulas, cadena |
| Cilindrada | 1618 cc |
| Diámetro × carrera | 87.5 × 89.7 mm |
| Compresión | 10.5:1 |
| Potencia (2020) | 272 CV en Japón, 261 CV en Europa; versiones posteriores hasta ~300 CV |
| Par (2020) | 360–370 Nm según mercado |
| Inyección | D-4ST: directa + en conducto |
| Turbo | Una entrada, rodamientos de bolas, integrado al colector de escape |

Fuentes: Wikipedia "Toyota G16E engine", toyota-club.net (FAQ G16), car.motor-fan.jp, enginelabs.com,
slashgear.com. Las fuentes discrepan sobre el fabricante del turbo (IHI o BorgWarner).

## No confirmado
- Orden de encendido (se usa 1-2-3).
- Eje de balanceo: se modela uno, sin fuente que lo detalle.

## Asumido para el modelado (sin fuente)
- Distancia entre cilindros 96 mm, largo de bloque 320 mm, biela 140 mm, altura de compresión 30 mm,
  muñones de 24 / 21 mm de radio.
- La forma exterior (tapas, colectores, accesorios) es la misma geometría genérica del modelo
  anterior, reescalada: no reproduce las piezas reales del G16E-GTS. Los inyectores en conducto no
  están modelados.

El modelo anterior (GM L3T 1.3) se conserva en `parametros_L3T.json`, `README.md` y `fuentes.md`
de esta carpeta, y se regenera con `MOTOR=L3T python Blender/build_engine.py`.
