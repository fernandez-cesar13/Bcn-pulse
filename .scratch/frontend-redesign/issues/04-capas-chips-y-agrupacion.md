# 04: Capas como chips, marcadores por forma y agrupación estable

**What to build:** Las capas se activan con chips sobre el mapa en lugar de casillas en el panel. Cada capa tiene una forma de marcador propia. Los marcadores cercanos se agrupan con una rejilla fijada al mapa que solo cambia por escalones de zoom. Una leyenda explica las capas de aire, tráfico y obras activas. La agrupación va en `src/marker-clusters.js` con tests.

**Blocked by:** 02 — Vista del mapa

**Status:** resolved

**Spec:** historias 18–26; decisiones "Agrupación de marcadores" y "Marcadores individuales"; testing "marker-clusters".

- [x] Chips con icono y texto (Bicing, Calidad del aire, Tráfico, Obras), con `aria-pressed`; la persistencia actual de capas (`src/layer-selection.js`) sigue funcionando.
- [x] Formas por capa: Bicing, círculo con el número de bicis; aire, cuadrado redondeado con el número de la categoría ICQA publicada (1–6); obras, rombo con "N" si es Obra nueva; tramos con un trazo distinto por estado.
- [x] Rejilla fijada a las coordenadas del mapa, con tamaño de celda cuantizado por medios niveles de zoom: desplazar no cambia los grupos y el zoom solo los cambia al cruzar un escalón.
- [x] Se agrupan todos los elementos de la capa y después se descartan los grupos fuera de pantalla; cada capa se agrupa por separado.
- [x] Un grupo es un círculo blanco con anillo del color de la capa y el número de elementos; pulsarlo acerca el mapa sobre él.
- [x] El grupo de aire muestra además la peor categoría ICQA (número, y texto en el `aria-label`), nunca una media ni un color intermedio.
- [x] Los marcadores fuera del barrio elegido se atenúan.
- [x] Marcadores, grupos y tramos se pueden enfocar y tienen `aria-label`.
- [x] Leyenda visible para las capas activas de aire, tráfico y obras (en móvil puede ir en el panel).
- [x] Pulsar un marcador individual sigue mostrando su información con el mecanismo actual (la ficha en el panel llega en el ticket 06).
- [x] `src/marker-clusters.js` con tests: invariancia al desplazar; estabilidad dentro de un escalón; cambio al cruzarlo; ningún elemento perdido ni duplicado; peor categoría de aire.
- [x] `npm test` y `npm run typecheck` en verde.

## Notes

- Referencia: `renderOverlays`, `singleMarker` y `clusterMarker` en el `proto.js` del prototipo, ya con el arreglo de la rejilla fijada al mapa.
- Mostrar la peor categoría del grupo no es interpolación: es una de las categorías publicadas (ADR 0001 y ADR 0005).

## Resolución

Implementado en f44525f.

- Pendiente de verificar a mano en Chrome y Firefox y en un móvil real o a 390 px. La comprobación automática se hizo en Chrome headless con datos sintéticos para aire, tráfico y obras, porque esas fuentes no estaban disponibles.
- La leyenda y los marcadores usan las 6 categorías ICQA del dominio, incluida "Extremadamente desfavorable", como define la fuente (ADR 0001). El texto original decía "1–5" y se corrigió aquí y en la spec.
- Decisiones abiertas tras la revisión:
  - el anillo del grupo de aire es un gris neutro fijo, sin color de categoría;
  - las obras en curso muestran "!", que viene del prototipo;
  - con el zoom al máximo, unas estaciones casi en el mismo punto pueden seguir agrupadas;
  - los marcadores individuales y los Tramos solo muestran su información en `title` y `aria-label` hasta la ficha del ticket 06;
  - la etiqueta del marcador de Bicing sigue en castellano (ticket 08).
- El botón "Usar mi ubicación" pasa debajo de la fila de chips.
