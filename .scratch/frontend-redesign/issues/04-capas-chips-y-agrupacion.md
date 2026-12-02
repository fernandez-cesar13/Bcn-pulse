# 04: Capas como chips, marcadores por forma y agrupación estable

**What to build:** Las capas se activan con chips sobre el mapa en lugar de casillas en el panel. Cada capa tiene una forma de marcador propia. Los marcadores cercanos se agrupan con una rejilla fijada al mapa que solo cambia por escalones de zoom. Una leyenda explica las capas de aire, tráfico y obras activas. La agrupación va en `src/marker-clusters.js` con tests.

**Blocked by:** 02 — Vista del mapa

**Status:** ready-for-agent

**Spec:** historias 18–26; decisiones "Agrupación de marcadores" y "Marcadores individuales"; testing "marker-clusters".

- [ ] Chips con icono y texto (Bicing, Calidad del aire, Tráfico, Obras), con `aria-pressed`; la persistencia actual de capas (`src/layer-selection.js`) sigue funcionando.
- [ ] Formas por capa: Bicing, círculo con el número de bicis; aire, cuadrado redondeado con la categoría 1–5; obras, rombo con "N" si es Obra nueva; tramos con un trazo distinto por estado.
- [ ] Rejilla fijada a las coordenadas del mapa, con tamaño de celda cuantizado por medios niveles de zoom: desplazar no cambia los grupos y el zoom solo los cambia al cruzar un escalón.
- [ ] Se agrupan todos los elementos de la capa y después se descartan los grupos fuera de pantalla; cada capa se agrupa por separado.
- [ ] Un grupo es un círculo blanco con anillo del color de la capa y el número de elementos; pulsarlo acerca el mapa sobre él.
- [ ] El grupo de aire muestra además la peor categoría ICQA (número, y texto en el `aria-label`), nunca una media ni un color intermedio.
- [ ] Los marcadores fuera del barrio elegido se atenúan.
- [ ] Marcadores, grupos y tramos se pueden enfocar y tienen `aria-label`.
- [ ] Leyenda visible para las capas activas de aire, tráfico y obras (en móvil puede ir en el panel).
- [ ] Pulsar un marcador individual sigue mostrando su información con el mecanismo actual (la ficha en el panel llega en el ticket 06).
- [ ] `src/marker-clusters.js` con tests: invariancia al desplazar; estabilidad dentro de un escalón; cambio al cruzarlo; ningún elemento perdido ni duplicado; peor categoría de aire.
- [ ] `npm test` y `npm run typecheck` en verde.

## Notes

- Referencia: `renderOverlays`, `singleMarker` y `clusterMarker` en el `proto.js` del prototipo, ya con el arreglo de la rejilla fijada al mapa.
- Mostrar la peor categoría del grupo no es interpolación: es una de las categorías publicadas (ADR 0001 y ADR 0005).
