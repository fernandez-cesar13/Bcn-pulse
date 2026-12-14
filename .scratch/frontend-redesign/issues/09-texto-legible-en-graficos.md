# 09: Texto legible en los gráficos del histórico y la exportación

**What to build:** Los textos dentro de los gráficos SVG se leen en el panel y en el móvil: ninguno baja de 12 px en pantalla, ni en la pestaña Histórico ni en la vista previa de Exportar.

**Blocked by:** nada

**Status:** ready-for-agent

**Spec:** historia 40; decisión "Accesibilidad" ("Texto base de 16 px; mínimo absoluto de 12 px").

- [ ] Los nombres de los estados en el gráfico de tráfico del histórico miden al menos 12 px en pantalla, con el panel de escritorio (400 px) y a 390 px de ancho.
- [ ] Los textos de la vista previa de Exportar miden al menos 12 px en pantalla en los mismos anchos, en las cuatro Capas. Si no caben, la vista previa se desplaza dentro de su caja y la página no gana desplazamiento horizontal.
- [ ] Ningún texto se corta ni se solapa en catalán ni en castellano ("Congestionado" / "Congestionat" es el estado más largo).
- [ ] La imagen descargada conserva la información que tiene hoy: Barrio, Capa, elemento, periodo, unidades, Procedencia, limitaciones y huecos.
- [ ] Los gráficos siguen sin interpolar y con los huecos visibles (ADR 0001).
- [ ] Tests con `node:test` para lo que se pueda comprobar sin navegador; el tamaño en pantalla se mide en el navegador y se anota el resultado.
- [ ] `npm test` y `npm run typecheck` en verde.

## Notes

- Detectado al revisar el ticket 08. Es anterior a ese ticket.
- Medido el 2026-12-14 en Chrome con un iframe de 372 px de ancho: 5,1 px en los estados del gráfico de tráfico y 5,1 px en el texto general de la vista previa (con la Capa Bicing). En escritorio (1440 px) la verificación del ticket 08 midió entre 5,4 y 5,5 px.
- Causa: el SVG se escala al ancho del panel y el texto se encoge con él. `renderCategoricalChart` usa `font-size="9"` en un `viewBox` de 520; `buildChartImage` usa 14 en uno de 900, y los rótulos de obras (`renderWorksTimeline`) usan 11. Todo está en `src/domain.js`; los estilos `.history-chart` y `.export-preview svg`, en `public/styles.css`.
- El test "ningún texto baja de 12 px" de `tests/app-shell.test.js` solo mira `styles.css`, así que no ve los `font-size` del SVG.
- `renderHistoryChart` se usa en el histórico y también dentro de la imagen exportada: un cambio de tamaño afecta a los dos.
