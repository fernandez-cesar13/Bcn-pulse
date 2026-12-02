# 07: Estado compartible en la URL

**What to build:** El fragmento de la URL refleja el barrio elegido y las capas activas (`#barrio=<id>&capas=<lista>`), de modo que una vista se puede compartir o guardar. Al cargar, la URL tiene prioridad sobre la selección de capas guardada en el navegador. La lógica va en `src/url-state.js` con tests.

**Blocked by:** 02 — Vista del mapa; 03 — Buscador de barrios; 04 — Capas como chips

**Status:** resolved

**Spec:** historias 37 y 38; decisión "Estado en la URL"; testing "url-state".

- [x] Elegir o cerrar un barrio y activar o desactivar capas actualiza el fragmento con `history.replaceState`, sin llenar el historial.
- [x] Al cargar con fragmento, se aplican el barrio (encuadrado) y las capas de la URL antes que lo guardado.
- [x] Al cargar sin fragmento o con uno inválido, se usa lo guardado (`src/layer-selection.js`), como hoy.
- [x] Se ignoran los ids de barrio y las capas desconocidos.
- [x] La selección se sigue guardando en el navegador.
- [x] `src/url-state.js` con tests: ida y vuelta, prioridad de la URL y entradas inválidas.
- [x] `npm test` y `npm run typecheck` en verde.

## Resolución

Implementado en 055b9c6.

- Lógica pura con tests: `src/url-state.js` (`formatUrlState`, `readUrlState`, `resolveStartState`). `public/app.js` solo la conecta.
- Interpretaciones aceptadas por Cesar:
  - sin barrio elegido (vista de ciudad), el fragmento es `#capas=<lista>`;
  - al abrir un enlace, el barrio y las Capas de la URL se guardan en el navegador y sustituyen lo guardado antes.
- Reglas de lectura del fragmento:
  - un fragmento sin un barrio conocido ni la clave `capas` es inválido y se usa lo guardado;
  - un barrio desconocido se ignora y la vista se abre en la ciudad;
  - las Capas desconocidas se descartan;
  - si falta `capas`, se mantienen las Capas guardadas.
- Al cargar con un fragmento inválido, la URL se reescribe con el estado guardado.
- No se escucha `hashchange`: cambiar el fragmento a mano no actualiza la vista hasta recargar.
- Verificado en Chrome de escritorio: enlace con barrio y Capas (encuadrado), chips y cerrar barrio actualizan el fragmento sin crecer el historial, `#foo` usa lo guardado. Sin probar a mano: móvil, Firefox.
