# 09: Texto legible en los gráficos del histórico y la exportación

**What to build:** Los textos dentro de los gráficos SVG se leen en el panel y en el móvil: ninguno baja de 12 px en pantalla, ni en la pestaña Histórico ni en la vista previa de Exportar.

**Blocked by:** nada

**Status:** resolved

**Spec:** historia 40; decisión "Accesibilidad" ("Texto base de 16 px; mínimo absoluto de 12 px").

- [x] Los nombres de los estados en el gráfico de tráfico del histórico miden al menos 12 px en pantalla, con el panel de escritorio (400 px) y a 390 px de ancho.
- [x] Los textos de la vista previa de Exportar miden al menos 12 px en pantalla en los mismos anchos, en las cuatro Capas. Si no caben, la vista previa se desplaza dentro de su caja y la página no gana desplazamiento horizontal.
- [x] Ningún texto se corta ni se solapa en catalán ni en castellano ("Congestionado" / "Congestionat" es el estado más largo).
- [x] La imagen descargada conserva la información que tiene hoy: Barrio, Capa, elemento, periodo, unidades, Procedencia, limitaciones y huecos.
- [x] Los gráficos siguen sin interpolar y con los huecos visibles (ADR 0001).
- [x] Tests con `node:test` para lo que se pueda comprobar sin navegador; el tamaño en pantalla se mide en el navegador y se anota el resultado.
- [x] `npm test` y `npm run typecheck` en verde.

## Notes

- Detectado al revisar el ticket 08. Es anterior a ese ticket.
- Medido el 2026-12-14 en Chrome con un iframe de 372 px de ancho: 5,1 px en los estados del gráfico de tráfico y 5,1 px en el texto general de la vista previa (con la Capa Bicing). En escritorio (1440 px) la verificación del ticket 08 midió entre 5,4 y 5,5 px.
- Causa: el SVG se escala al ancho del panel y el texto se encoge con él. `renderCategoricalChart` usa `font-size="9"` en un `viewBox` de 520; `buildChartImage` usa 14 en uno de 900, y los rótulos de obras (`renderWorksTimeline`) usan 11. Todo está en `src/domain.js`; los estilos `.history-chart` y `.export-preview svg`, en `public/styles.css`.
- El test "ningún texto baja de 12 px" de `tests/app-shell.test.js` solo mira `styles.css`, así que no ve los `font-size` del SVG.
- `renderHistoryChart` se usa en el histórico y también dentro de la imagen exportada: un cambio de tamaño afecta a los dos.

## Comments

Medido el 2026-12-14 en Chrome headless (Windows, barras de desplazamiento visibles), con la app servida en local y un histórico sintético de dos elementos por Capa, uno de ellos con un nombre de 180 caracteres. En catalán y en castellano dan lo mismo:

| Ancho de pantalla | Estados del tráfico en Histórico | Vista previa: Bicing y aire | Vista previa: tráfico y obras |
| --- | --- | --- | --- |
| 1440 px (panel de 400 px) | 16 px | 14 px | 12 px |
| 390 px | 15,5 px | 14 px | 12 px |
| 320 px | 12 px | 14 px | 12 px |

- En cada caso: ningún texto fuera de la imagen ni solapado con otro, y ni la página ni el panel ganan desplazamiento horizontal. La vista previa (900 px) se desplaza dentro de su caja.
- Las líneas largas de la imagen se parten. Como en Node no se puede medir el texto, el ancho se estima con las medidas de Arial, redondeadas al alza.
- De paso: el gráfico de dentro de la imagen no declaraba su tamaño y se estiraba al ancho de la imagen. Ahora se dibuja a tamaño natural.
- Sin probar: Firefox, Safari y un móvil real.

## Resolución

Implementado en 5d1e75e. Verificación independiente: PASA sobre 4084165, en la primera ronda.

- El gráfico de tráfico tiene dos medidas: un lienzo estrecho para el panel y otro para la imagen exportada (`PANEL_TRAFFIC_LAYOUT` e `IMAGE_TRAFFIC_LAYOUT` en `src/domain.js`).
- En el panel los puntos son más pequeños para que los huecos se vean. Un hueco de dos horas se distingue en tres días de datos; con una semana o más puede no verse en el dibujo, pero el aviso de huecos sigue debajo.
