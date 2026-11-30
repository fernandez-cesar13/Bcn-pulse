# Investigación: umbrales oficiales de calidad del aire

**Fecha de consulta:** 30-11-2026
**Ticket:** [13 — Research: umbrales oficiales de calidad del aire](../issues/13-research-umbrales-oficiales-aire.md)
**Alcance:** definición oficial que BCN Pulse debe usar para clasificar lecturas de Estaciones de medición. No implementa el cálculo.

## Decisión

BCN Pulse clasifica cada Estación de medición con el **Índex Català de Qualitat de l'Aire (ICQA)** vigente de la Generalitat de Catalunya, no con una escala propia ni con el índice numérico anterior a 2022.

- La clasificación canónica tiene **seis categorías oficiales**. No se inventan umbrales de concentración para reducirlas a tres.
- El semáforo del producto (`buena` / `regular` / `mala`) es solo una agrupación de esas categorías, documentada abajo. No sustituye el nombre oficial.
- El conjunto abierto `tasf-thgu` publica concentraciones horarias y **no publica el ICQA**. Se puede calcular solo con la tabla versionada de esta nota. Si una fuente posterior publica la categoría, se usa la publicada y no se recalcula por encima.
- Si falta un dato, la unidad no coincide o la base temporal no es la exigida, ese contaminante no aporta categoría. Nunca se rellena con cero, con la categoría vecina ni con una media inventada.
- No hay índice numérico vigente. No se calcula la escala antigua de −100 a 100. El campo de índice queda vacío salvo que la fuente publique un número.

Versión de tabla que debe viajar con cada categoría calculada: `icqa-generalitat-2022-consulted-2026-11-30`.

Esto no contradice [ADR-0001](../../../docs/adr/0001-datos-oficiales-sin-interpolacion.md): no se interpola territorio ni se fusiona otra fuente. El comentario de `src/domain.js` que prohíbe derivar cualquier categoría queda superado solo por esta tabla versionada; el ticket 14 debe apuntar a esta nota en lugar de mantener la prohibición total.

`GLOSSARY.md` no define ICQA. No se introduce un sinónimo: en documentación formal se dice ICQA o categoría oficial. El hueco queda para `/domain-modeling`.

## Fuente canónica

La Fuente canónica de la Capa sigue siendo la Generalitat de Catalunya, ya enlazada en `docs/metodologia.md`. Para clasificar, la documentación vigente es:

| Uso | Fuente | URL consultada |
|---|---|---|
| Definición, revisión de 2022 y regla del peor contaminante | Generalitat, ICQA (catalán) | https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/icqa/index.html |
| Misma definición en castellano | Generalitat, ICQA (castellano) | https://mediambient.gencat.cat/es/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/icqa/index.html |
| Tabla de umbrales (imagen oficial) | Generalitat | https://mediambient.gencat.cat/web/.content/home/ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/ICQA/llegenda_ICQA.JPG_946805011.jpg y https://mediambient.gencat.cat/web/.content/home/ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/ICQA/llegenda_ICQA_cast.jpg_318782641.jpg |
| Base temporal, leyenda del mapa y estados sin categoría | Generalitat, «Vols saber què respires?» | https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/vols-saber-que-respires/ |
| Concentraciones horarias de estaciones automáticas | Portal de datos abiertos, `tasf-thgu` | https://analisi.transparenciacatalunya.cat/Medi-Ambient/Qualitat-de-l-aire-als-punts-de-mesurament-autom-t/tasf-thgu |
| Metadatos y columnas | API del portal | https://analisi.transparenciacatalunya.cat/api/views/tasf-thgu.json |
| Consulta de datos | API del portal | https://analisi.transparenciacatalunya.cat/resource/tasf-thgu.json |

La página del ICQA dice que el índice existe desde enero de 1995 y que **en 2022 se revisaron los umbrales para equipararse al Índice Europeo de Calidad del Aire**. La tabla consultada el 30-11-2026 es esa revisión. La página no anuncia una revisión posterior.

El ICQA se calcula con las estaciones automáticas de la XVPCA. Usa los datos disponibles de cada punto, aunque no se midan los ocho contaminantes. Por cada contaminante se asigna una categoría según la tabla. La categoría de la estación es la del contaminante con la calidad más desfavorable. Es una categoría con color y nombre, no un número.

La página de difusión precisa la base temporal: media horaria para todos los contaminantes, excepto PM10 y PM2,5 (media de las últimas 24 h mostrada en cada hora) y O₃ (media de las últimas 8 h). También distingue `Sense dades` y `No es mesura`, y advierte de que los datos del mapa son provisionales y están en validación.

## Qué no es la fuente

No usar estas definiciones para clasificar:

- **Escala numérica antigua** (−100 a 100; por debajo de 0 pobra, 0 a 50 regular, 51 a 100 bona). Sigue descrita en el [Idescat](https://www.idescat.cat/indicadors/?id=aec&n=15214), pero la página vigente de la Generalitat ya no la usa. No recalcularla.
- **Índice Europeo actual.** La ficha de la AEMA fue modificada el 12-03-2024 ([European Air Quality Index](https://www.eea.europa.eu/themes/air/air-quality-index/index)). El 30-11-2026 `https://airindex.eea.europa.eu/` respondió 502 y la ficha no expuso la tabla numérica en texto. Un extracto de búsqueda de ese visor mostraba bandas distintas (por ejemplo, NO₂ bueno en 0-10, no 0-40). No se adoptan: la Generalitat no las ha publicado en la página consultada. El informe [ETC HE 2024/17](https://www.eionet.europa.eu/etcs/etc-he/products/etc-he-products/etc-he-reports/etc-he-report-2024-17-eeas-revision-of-the-european-air-quality-index-bands) documenta esa revisión europea; no es la tabla catalana.
- **ICA del MITECO, ASPB, WAQI, mapas interpolados** (por ejemplo Lobelia) y el conjunto manual [`qg74-87s9`](https://analisi.transparenciacatalunya.cat/Medi-Ambient/Qualitat-de-l-aire-als-punts-de-mesurament-manuals/qg74-87s9). El ICQA no se calcula con captadores manuales.
- **Pronóstico** de «Vols saber què respires?». No es una Observación medida.

## Categorías oficiales

Orden de peor a mejor, de más favorable a más desfavorable. El rango de una estación es el máximo de este orden entre los contaminantes clasificables.

| id estable | Catalán | Castellano | Color en la tabla | Etiqueta de producto | Activa «aire mala» |
|---|---|---|---|---|---|
| `bona` | Bona | Buena | azul | `buena` | no |
| `raonablement-bona` | Raonablement bona | Razonablemente buena | verde | `buena` | no |
| `regular` | Regular | Regular | amarillo | `regular` | no |
| `desfavorable` | Desfavorable | Desfavorable | rojo | `mala` | sí |
| `molt-desfavorable` | Molt desfavorable | Muy desfavorable | granate | `mala` | sí |
| `extremadament-desfavorable` | Extremadament desfavorable | Extremadamente desfavorable | púrpura | `mala` | sí |

La agrupación en tres etiquetas no cambia ningún umbral. `raonablement-bona` sigue siendo una categoría oficial «buena»; pasarla a `regular` contradiría el nombre publicado. Las tres categorías desfavorables son las únicas que activan la Condición de aire mala. `regular` no la activa.

La interfaz debe mostrar el nombre oficial (catalán o castellano, según el idioma) además del texto, el icono y el color del semáforo. El color no puede ser el único portador. No se puede mostrar solo `buena` si la categoría oficial es `raonablement-bona`.

## Umbrales

Transcripción de las dos imágenes oficiales consultadas el 30-11-2026. Coinciden en todos los números. Unidades: µg/m³, excepto el CO, que es mg/m³. Los extremos impresos pertenecen al tramo que los nombra. `>N` significa estrictamente mayor que N.

| Contaminante | Base temporal | `bona` | `raonablement-bona` | `regular` | `desfavorable` | `molt-desfavorable` | `extremadament-desfavorable` |
|---|---|---|---|---|---|---|---|
| NO₂ | 1 hora | 0-40 | 41-90 | 91-120 | 121-230 | 231-340 | >340 |
| PM10 | 24 horas | 0-20 | 21-40 | 41-50 | 51-100 | 101-150 | >150 |
| PM2,5 | 24 horas | 0-10 | 11-20 | 21-25 | 26-50 | 51-75 | >75 |
| O₃ | 8 horas | 0-50 | 51-100 | 101-130 | 131-240 | 241-380 | >380 |
| SO₂ | 1 hora | 0-100 | 101-200 | 201-350 | 351-500 | 501-750 | >750 |
| CO | 1 hora | 0-2 | 3-5 | 6-10 | 11-20 | 21-50 | >50 |
| C₆H₆ | 1 hora | 0-5 | 6-10 | 11-20 | 21-50 | 51-100 | >100 |
| H₂S | 1 hora | 0-25 | 26-50 | 51-100 | 101-200 | 201-500 | >500 |

Lectura de intervalos, sin redondeo inventado:

- `0-40` es el intervalo cerrado `[0, 40]`. `41-90` es `[41, 90]`. `>340` es `(340, +∞)`.
- Un entero publicado cae siempre en un tramo si es ≥ 0: 40 es `bona` y 41 es `raonablement-bona`; 340 es `molt-desfavorable` y 341 es `extremadament-desfavorable`.
- Un valor no entero en el hueco abierto entre tramos no tiene categoría para ese contaminante. Ejemplos: NO₂ 40,5; CO 2,5. No se redondea, no se trunca y no se asigna el tramo peor ni el mejor.
- 0 es medición y es `bona`. No es ausencia.
- Un negativo no está en ningún tramo. No se recorta a 0.

La fuente no publica una regla de redondeo. Inventarla cambiaría categorías respecto de la tabla impresa.

## Cómo calcular, y cuándo no

Entrada permitida: concentraciones de estaciones automáticas, con la unidad exigida y la base temporal de la tabla. Salida: categoría oficial, contaminante o contaminantes que la determinan, valores y unidades usados, hora de la ventana y versión de tabla. La Procedencia debe decir que BCN Pulse calculó la categoría a partir de concentraciones oficiales; no debe presentarla como una categoría publicada por la Generalitat.

### Contaminantes y unidades

Solo entran NO₂, PM10, PM2,5, O₃, SO₂, CO, C₆H₆ y H₂S. NO, NOX, HCT, PS, HCNM, PM1, Hg, Cl₂ y HCl se conservan como valores si se muestran, pero no clasifican.

Unidades aceptadas, sin conversión:

- µg/m³: `µg/m3`, `µg/m³`, `ug/m3`, `μg/m3`, `μg/m³`. El conjunto mezcla `µg/m3` y `ug/m3` para el mismo tipo de magnitud.
- CO: solo `mg/m3` o `mg/m³`.

`ppm`, `ng/m3` y cualquier otra unidad no se convierten. Ese contaminante no clasifica. Una muestra del 30-11-2026 tenía PM10 en `µg/m3`, NO₂ en `ug/m3` y CO en `mg/m3`.

### Base temporal

- NO₂, SO₂, CO, C₆H₆ y H₂S: el valor de esa hora, si es numérico, ≥ 0 y cae en un tramo.
- PM10 y PM2,5: media aritmética de 24 horas consecutivas que terminan en la hora clasificada, incluida esa hora. Las 24 tienen que existir y ser válidas.
- O₃: igual, con 8 horas.

La página oficial dice «mitjana de les darreres 24h» y «de les darreres 8h», pero no dice si la hora actual entra en la ventana ni cuántas horas ausentes se toleran. Incluir la hora actual y exigir la ventana completa es una interpretación de BCN Pulse, no una cita literal. No se aplica la regla europea de 18 horas de 24: la Generalitat no la publica. No se imputan huecos. Una sola hora de PM10 u O₃ no es la base temporal de la tabla; usarla sería inventar la categoría.

Las columnas del conjunto son `h01`…`h24`. El visor lista 01:00…24:00, así que `h24` es las 24:00 de esa fecha civil, no las 00:00. La ventana puede cruzar fechas. La fuente no declara zona horaria; no se desplaza la hora publicada a UTC ni se sustituye por la hora de recepción.

### Estación

1. Se clasifica cada contaminante que tenga valor usable.
2. La categoría de la estación es la más desfavorable de esas. Si hay empate, la categoría es esa y se conservan todos los contaminantes que la determinan.
3. Un contaminante ausente no cuenta como `bona` ni como cero. La Generalitat calcula el ICQA aunque no se midan los ocho.

### Casos sin categoría

No se asigna `buena`, `regular` ni `mala`.

| Situación | Resultado | Motivo |
|---|---|---|
| Ninguno de los ocho contaminantes se mide en la estación | `no-es-mesura` | La leyenda oficial lo separa de la falta de dato |
| Se mide al menos uno, pero ninguno tiene valor usable en esa hora | `sense-dades` | Hueco, negativo, unidad incompatible, valor en un hueco de la tabla o ventana incompleta |
| Valor `null` o campo ausente | ese contaminante no entra | El conjunto omite nulos; no son cero. El metadato de `h01` incluye mínimos negativos y nulos |
| Valor negativo | ese contaminante no entra | Fuera de la tabla, que empieza en 0 |
| Unidad no aceptada | ese contaminante no entra | La tabla no autoriza la conversión |
| PM10, PM2,5 u O₃ con ventana incompleta, o una sola hora tratada como media | ese contaminante no entra | La base temporal no es la publicada |
| Valor en un hueco abierto (NO₂ 40,5, CO 2,5) | ese contaminante no entra | La tabla no define ese punto |
| Pronóstico, estación manual o contaminante fuera de los ocho | no clasifica | No es el ICQA de estaciones automáticas |
| La fuente publica ya una categoría oficial | se conserva la publicada | No se recalcula por encima. Si el cálculo local discrepa, se registra la discrepancia y prevalece la publicada |

`no-es-mesura` y `sense-dades` no son categorías del semáforo. La interfaz las distingue entre sí y de «dato desactualizado». Una categoría calculada con una hora antigua se puede mostrar con la advertencia de dato desactualizado; la antigüedad no borra la categoría ni la convierte en otra.

## Limitaciones

- La tabla oficial es una imagen, no una tabla HTML ni un campo del conjunto. Esta transcripción es la referencia de implementación hasta que la Generalitat publique los umbrales en texto o cambie la imagen.
- El conjunto se describe como horario, actualizado a diario y disponible hasta el día anterior. El 30-11-2026 una consulta devolvió filas de ese mismo día con solo las primeras horas pobladas (Barcelona, PM10 y NO₂). Una categoría no puede presentarse como más reciente que la hora de su ventana. El umbral de dato desactualizado de una hora ya decidido en el spec puede cumplirse pocas veces con este conjunto. No se ha encontrado un API documentado que entregue el ICQA ya calculado del mapa en vivo; no se raspa el visor.
- Los datos del mapa público son provisionales. `tasf-thgu` no trae una marca de validación. Una categoría calculada puede cambiar si la Generalitat valida o corrige la concentración. Se muestra igualmente, con esa limitación en la Procedencia.
- La página del ICQA dice que en 2022 se alineó con el índice europeo, pero no incorpora la revisión europea posterior visible en la ficha de la AEMA (modificada el 12-03-2024). Hasta que la Generalitat cambie su tabla, no se sustituyen los umbrales.
- Licencia del conjunto: `SEE_TERMS_OF_USE`, con enlace a la [Llicència oberta d’ús d’informació – Catalunya](https://administraciodigital.gencat.cat/ca/dades/dades-obertes/informacio-practica/llicencies/). Permite reutilizar y transformar, pero no alterar el contenido ni desnaturalizar el sentido. Hay que citar la fuente y la fecha de actualización. Atribución del conjunto: «Departament de Territori, Habitatge i Transició Ecològica». Forma exigida por la licencia: «Generalitat de Catalunya. Departament de Territori, Habitatge i Transició Ecològica». No usar logotipos de la Generalitat.

## Criterios para el ticket 14

Las pruebas de comportamiento, con fixtures y sin red, deben cubrir:

1. Cada una de las seis categorías, con un contaminante horario en el interior del tramo y en los dos extremos impresos. NO₂: 0 y 40 → `bona`; 41 y 90 → `raonablement-bona`; 91 y 120 → `regular`; 121 y 230 → `desfavorable`; 231 y 340 → `molt-desfavorable`; 340,1 y 1000 → `extremadament-desfavorable`.
2. El mismo esquema de extremos para PM10, PM2,5, O₃, SO₂, CO, C₆H₆ y H₂S, usando la media ya formada de la base temporal correcta, no una hora suelta de partículas u ozono.
3. La estación toma la categoría más desfavorable. NO₂ `bona` y SO₂ `regular` → `regular`. Dos contaminantes empatados en la peor categoría se conservan ambos como determinantes.
4. Un contaminante ausente no empeora ni mejora. Una estación que solo mide NO₂ se clasifica solo con NO₂.
5. Sin categoría de semáforo: ninguno de los ocho medidos (`no-es-mesura`); todos nulos (`sense-dades`); negativo; `ppm` o `ng/m3`; NO₂ 40,5; CO 2,5; PM10 horario suelto; ventana de 23 horas para PM10 o de 7 para O₃.
6. Cero es `bona`, no ausencia. `null` no es cero.
7. Si el fixture trae categoría publicada, se conserva aunque el cálculo local daría otra. El índice numérico no se inventa.
8. La etiqueta de producto y la alerta siguen la tabla de agrupación. `raonablement-bona` es `buena` y no alerta. `desfavorable` es `mala` y sí alerta. `regular` no alerta.
9. Cada categoría calculada guarda la versión `icqa-generalitat-2022-consulted-2026-11-30`, la hora publicada de la ventana y la Procedencia de cálculo. No se usa la hora de recepción como hora de la fuente.
