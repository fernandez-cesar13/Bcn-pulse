# 08: Textos completos en catalán y castellano y páginas secundarias

**What to build:** Todos los textos visibles y las etiquetas accesibles pasan por `src/i18n.js` en `ca` y `es`, incluidos los que hoy están escritos a mano solo en castellano en `public/app.js` y los nuevos del rediseño. Las páginas de metodología, baja de alertas y reactivación adoptan el nuevo sistema visual.

**Blocked by:** 05 — Pestañas del barrio; 06 — Ficha de elemento; 07 — Estado en la URL

**Status:** ready-for-agent

**Spec:** historias 39 y 42; decisiones "i18n" y "Accesibilidad"; testing "i18n".

- [ ] No quedan textos visibles escritos a mano en `public/app.js` ni en el HTML: todo usa claves de `i18n.js` (incluidos los `aria-label`, los mensajes de formularios, las opciones de exportación y los estados).
- [ ] Cada clave existe en `ca` y `es`; se eliminan las que dejan de usarse (portada, etc.).
- [ ] Un test recorre las claves que usa la interfaz y comprueba que existen en los dos idiomas.
- [ ] `metodologia.html`, `unsubscribe.html` y `reactivate.html` usan el mismo `styles.css` y la misma barra superior, y cumplen los mínimos de tamaño y contraste.
- [ ] Revisión del contraste AA de textos y controles en el sistema visual final.
- [ ] `npm test` y `npm run typecheck` en verde; comprobación manual en catalán y en castellano.

## Notes

- Hoy, por ejemplo, `public/app.js` escribe "Selecciona un Barrio antes de crear la Alerta.", "Todos" o "No hemos podido procesar la solicitud." sin pasar por `i18n`.
- Si las páginas secundarias tienen su propio mecanismo de idioma, respétalo.

## Comments

Revisado el 2026-12-14: el código está hecho (d48c3ca y ca1099d; `tests/i18n.test.js` y `tests/app-shell.test.js`). No se cierra porque no consta la comprobación manual en catalán y en castellano.
