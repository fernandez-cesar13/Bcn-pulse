# 02: Vista del mapa: proyección real, zoom, desplazamiento y selección por clic

**What to build:** El mapa SVG conserva la relación de aspecto real de Barcelona, permite zoom y desplazamiento cambiando el `viewBox` (botones +/−, volver a toda la ciudad, rueda, arrastre y pellizco), deja elegir un barrio pulsando su polígono y encuadra automáticamente el barrio elegido. La lógica pura va en un módulo nuevo, `src/map-view.js`, con tests.

**Blocked by:** 01 — Esqueleto de app de mapa

**Status:** ready-for-agent

**Spec:** historias 7, 8, 13–17 y 43; decisiones "Mapa", "Selección de barrio" y "Polígonos neutros"; testing "map-view".

- [ ] La proyección conserva la relación de aspecto (equirectangular con corrección `cos(lat)`) en lugar de estirar la ciudad a 100×100.
- [ ] Todo lo que hoy proyecta coordenadas (marcadores, tramos, ubicación del dispositivo, `centerMapViewport`) usa la nueva proyección; se adaptan `tests/location.test.js` y `tests/launch.test.js` si dependen de los valores antiguos.
- [ ] Zoom con botones, rueda y pellizco; desplazamiento con arrastre; botón para volver a toda la ciudad; límites de zoom mínimo y máximo.
- [ ] Pulsar un polígono selecciona el barrio; un arrastre no cuenta como selección.
- [ ] Barrio resaltado al pasar el cursor y al estar seleccionado; polígonos neutros, sin colorear por ninguna capa.
- [ ] Al elegir barrio por cualquier vía, el mapa lo encuadra descontando lo que tapa la interfaz (chips arriba y hoja inferior en móvil).
- [ ] Nombres de distrito a escala de ciudad y de barrio al acercarse; el seleccionado siempre rotulado.
- [ ] Transiciones animadas en escala logarítmica y desactivadas con `prefers-reduced-motion`.
- [ ] `src/map-view.js` con tests: el encuadre deja el bbox dentro del área visible; el zoom en un punto deja fijo ese punto; los límites se respetan; la proyección conserva el aspecto.
- [ ] `npm test` y `npm run typecheck` en verde (añadiendo el módulo nuevo a `typecheck`).

## Notes

- Hoy la proyección está en `src/map.js` (`createMapProjection`) y se usa en `public/app.js` y `src/location.js`. Decide si `map-view.js` la sustituye o la amplía, pero no dejes dos proyecciones vivas.
- Referencia: `viewFor`, `zoomAt` y `animateTo` en el `proto.js` del prototipo.
