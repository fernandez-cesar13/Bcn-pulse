# 08: Textos completos en catalán y castellano y páginas secundarias

**What to build:** Todos los textos visibles y las etiquetas accesibles pasan por `src/i18n.js` en `ca` y `es`, incluidos los que hoy están escritos a mano solo en castellano en `public/app.js` y los nuevos del rediseño. Las páginas de metodología, baja de alertas y reactivación adoptan el nuevo sistema visual.

**Blocked by:** 05 — Pestañas del barrio; 06 — Ficha de elemento; 07 — Estado en la URL

**Status:** resolved

**Spec:** historias 39 y 42; decisiones "i18n" y "Accesibilidad"; testing "i18n".

- [x] No quedan textos visibles escritos a mano en `public/app.js` ni en el HTML: todo usa claves de `i18n.js` (incluidos los `aria-label`, los mensajes de formularios, las opciones de exportación y los estados).
- [x] Cada clave existe en `ca` y `es`; se eliminan las que dejan de usarse (portada, etc.).
- [x] Un test recorre las claves que usa la interfaz y comprueba que existen en los dos idiomas.
- [x] `metodologia.html`, `unsubscribe.html` y `reactivate.html` usan el mismo `styles.css` y la misma barra superior, y cumplen los mínimos de tamaño y contraste.
- [x] Revisión del contraste AA de textos y controles en el sistema visual final.
- [x] `npm test` y `npm run typecheck` en verde; comprobación manual en catalán y en castellano.

## Notes

- Hoy, por ejemplo, `public/app.js` escribe "Selecciona un Barrio antes de crear la Alerta.", "Todos" o "No hemos podido procesar la solicitud." sin pasar por `i18n`.
- Si las páginas secundarias tienen su propio mecanismo de idioma, respétalo.

## Comments

Revisado el 2026-12-14: el código está hecho (d48c3ca y ca1099d; `tests/i18n.test.js` y `tests/app-shell.test.js`). No se cierra porque no consta la comprobación manual en catalán y en castellano.

Comprobación manual del 2026-12-14: la hizo Claude en Chrome y Cesar la aceptó como la comprobación manual de este ticket.

- En catalán y en castellano: las cuatro pestañas del barrio, la ficha de una estación de aire, la leyenda y los controles del mapa, Metodología, baja y reactivación (con un enlace no válido). Escritorio y, salvo la página de baja, ancho de móvil (372 px, iframe).
- Encontró textos propios en castellano dentro de la versión catalana (limitaciones de los datos, estados del histórico, nombres que faltan); corregidos en 8cf2293. La afectación de las obras se corrigió en e3e7f3e.
- Contraste: los marcadores y los Tramos de fuera del barrio elegido ya no usan transparencia (e3e7f3e y el commit siguiente).
- Sin probar: Firefox, un móvil real, un lector de pantalla, y la baja o la reactivación con un enlace válido.
- El texto de los gráficos SVG queda para el ticket 09.

## Resolución

Implementado en d48c3ca y ca1099d, y completado en 8cf2293, e3e7f3e, 5cca104 y c2d8b81. Verificación independiente: PASA sobre c2d8b81, en la cuarta ronda.

- Los textos que BCN Pulse añade a los datos (claves `data.*` de `src/i18n.js`) se guardan y se exportan al CSV en castellano, y se traducen al mostrarlos. El texto en castellano es la clave: si se reescribe, lo ya guardado deja de traducirse.
- Lo de fuera del barrio elegido se atenúa sin transparencia: marcadores blancos con borde del color de la Capa y Tramos con la línea más fina. Sustituye al 40 % de opacidad del ticket 04.
- Los nombres de las categorías ICQA siguen en `src/air-quality.js`, en los dos idiomas.
