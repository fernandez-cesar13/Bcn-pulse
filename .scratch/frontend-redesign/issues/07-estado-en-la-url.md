# 07: Estado compartible en la URL

**What to build:** El fragmento de la URL refleja el barrio elegido y las capas activas (`#barrio=<id>&capas=<lista>`), de modo que una vista se puede compartir o guardar. Al cargar, la URL tiene prioridad sobre la selección de capas guardada en el navegador. La lógica va en `src/url-state.js` con tests.

**Blocked by:** 02 — Vista del mapa; 03 — Buscador de barrios; 04 — Capas como chips

**Status:** ready-for-agent

**Spec:** historias 37 y 38; decisión "Estado en la URL"; testing "url-state".

- [ ] Elegir o cerrar un barrio y activar o desactivar capas actualiza el fragmento con `history.replaceState`, sin llenar el historial.
- [ ] Al cargar con fragmento, se aplican el barrio (encuadrado) y las capas de la URL antes que lo guardado.
- [ ] Al cargar sin fragmento o con uno inválido, se usa lo guardado (`src/layer-selection.js`), como hoy.
- [ ] Se ignoran los ids de barrio y las capas desconocidos.
- [ ] La selección se sigue guardando en el navegador.
- [ ] `src/url-state.js` con tests: ida y vuelta, prioridad de la URL y entradas inválidas.
- [ ] `npm test` y `npm run typecheck` en verde.
