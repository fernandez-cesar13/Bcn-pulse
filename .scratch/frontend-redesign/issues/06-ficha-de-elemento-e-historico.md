# 06: Ficha de elemento en el panel e histórico por elemento

**What to build:** Pulsar una estación, un tramo o una obra, en el mapa o en la lista de una tarjeta de Ahora, abre su ficha en el panel con "← Volver a {Barrio}". La ficha ofrece "Ver histórico de este elemento", que abre la pestaña Histórico mostrando solo la serie de ese elemento, con un enlace de vuelta al histórico del barrio.

**Blocked by:** 04 — Capas como chips; 05 — Pestañas del barrio

**Status:** ready-for-agent

**Spec:** historias 27, 28, 33 y 34; decisiones "Contenido del panel" (ficha) y "Pestaña Histórico" (por elemento).

- [ ] La ficha sustituye la vista del barrio en el panel; en móvil, la hoja sube a `half` si estaba en `peek`.
- [ ] La ficha muestra los valores del elemento, su barrio, la fuente y la hora publicada por la fuente, con el estado de frescura.
- [ ] "← Volver" y Esc cierran la ficha; al abrirla, el foco va al botón de volver.
- [ ] El marcador o tramo del elemento abierto queda destacado en el mapa.
- [ ] "Ver histórico de este elemento" filtra la serie por identidad a partir de `buildNeighborhoodHistory`, sin cambios en el backend.
- [ ] Bicing muestra las bicis y los anclajes libres de la estación; aire, su categoría ICQA; tráfico, el estado del tramo; las obras, como eventos con fecha y no como línea.
- [ ] Si el elemento es de otro barrio, el histórico se muestra en el barrio del elemento.
- [ ] Cambiar de barrio o de pestaña vuelve al histórico del barrio entero.
- [ ] Tests para el filtrado de la serie de un elemento, incluidos un elemento sin datos y uno con huecos.
- [ ] `npm test` y `npm run typecheck` en verde.

## Notes

- Al revisar el prototipo, este botón llevaba al histórico de todo el barrio en lugar del elemento. Este ticket existe para que no vuelva a pasar.
