# Toyota GR Yaris, configuración de rally — referencia de modelado

Modelo didáctico: las proporciones generales son las del auto de calle; la carrocería es una
interpretación paramétrica, no una copia de planos. No lleva logotipos ni decoración oficial.

## Confirmado (fichas técnicas de Toyota para el GR Yaris de calle)
| Dato | Valor |
|---|---|
| Largo × ancho × alto | 3995 × 1805 × 1455 mm |
| Batalla | 2560 mm |
| Vía delantera / trasera | 1535 / 1565 mm |
| Motor | G16E-GTS, 3 cilindros en línea turbo, 1618 cc, 87.5 × 89.7 mm |
| Tracción | Integral GR-Four |
| Carrocería | 3 puertas, techo de fibra de carbono |

Fuentes: fichas técnicas de Toyota UK (media.toyota.co.uk), newsroom.toyota.eu, global.toyota,
toyotagazooracing.com. Se consultaron por resúmenes de búsqueda; las páginas no pudieron abrirse
desde el entorno de trabajo.

## Asumido para el modelado (sin fuente)
- Voladizo delantero 830 mm, despeje 200 mm, rueda de tierra de 650 mm con llanta de 400 mm.
- Forma de la carrocería, alerón, toma de techo, batería de faros, faldillas, jaula, butacas.
- Disposición del tren motriz (motor transversal, transferencia, árbol, diferencial trasero) como
  bloques esquemáticos.
- No se encontraron dimensiones publicadas de las versiones de competición (Rally1 / Rally2); el
  modelo no representa ninguna de ellas en particular.

Parámetros: `auto_parametros.json`. Script: `Blender/build_car.py`.
