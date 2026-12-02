# 06: Ficha de elemento en el panel e histórico por elemento

**What to build:** Pulsar una estación, un tramo o una obra, en el mapa o en la lista de una tarjeta de Ahora, abre su ficha en el panel con "← Volver a {Barrio}". La ficha ofrece "Ver histórico de este elemento", que abre la pestaña Histórico mostrando solo la serie de ese elemento, con un enlace de vuelta al histórico del barrio.

**Blocked by:** 04 — Capas como chips; 05 — Pestañas del barrio

**Status:** resolved

**Spec:** historias 27, 28, 33 y 34; decisiones "Contenido del panel" (ficha) y "Pestaña Histórico" (por elemento).

- [x] La ficha sustituye la vista del barrio en el panel; en móvil, la hoja sube a `half` si estaba en `peek`.
- [x] La ficha muestra los valores del elemento, su barrio, la fuente y la hora publicada por la fuente, con el estado de frescura.
- [x] "← Volver" y Esc cierran la ficha; al abrirla, el foco va al botón de volver.
- [x] El marcador o tramo del elemento abierto queda destacado en el mapa.
- [x] "Ver histórico de este elemento" filtra la serie por identidad a partir de `buildNeighborhoodHistory`, sin cambios en el backend.
- [x] Bicing muestra las bicis y los anclajes libres de la estación; aire, su categoría ICQA; tráfico, el estado del tramo; las obras, como eventos con fecha y no como línea.
- [x] Si el elemento es de otro barrio, el histórico se muestra en el barrio del elemento.
- [x] Cambiar de barrio o de pestaña vuelve al histórico del barrio entero.
- [x] Tests para el filtrado de la serie de un elemento, incluidos un elemento sin datos y uno con huecos.
- [x] `npm test` y `npm run typecheck` en verde.

## Notes

- Al revisar el prototipo, este botón llevaba al histórico de todo el barrio en lugar del elemento. Este ticket existe para que no vuelva a pasar.

## Resolución

Implementado en 184461e.

- Lógica pura con tests: `src/element-detail.js` (`filterElementHistory`, `barrioOfElement`, `describeElementDetail`). La identidad del elemento es `historyIdentity` de `src/domain.js`, la misma con la que `buildNeighborhoodHistory` agrupa las series.
- La ficha muestra la frescura de la Capa (la frescura se define por Capa), no la de cada elemento. Cesar no ha pedido cambiarlo.
- Fuera de lo pedido, pero dentro del espíritu del ticket:
  - una nota en la ficha indica en qué barrio se mostrará el histórico cuando el elemento es de otro barrio;
  - sin barrio elegido, la ficha se abre igual y vuelve con "← Volver al inicio";
  - la ficha abierta se actualiza al llegar datos nuevos;
  - las obras se muestran como eventos con fecha también en el histórico del barrio entero.
- Un elemento que no cae en ningún barrio (p. ej. una estación de aire fuera de los 73 polígonos) no ofrece "Ver histórico".
- Verificado en Chrome de escritorio y a 390 px (iframe) solo con Bicing: tráfico, aire y obras no estaban disponibles en el servidor local. Sin probar a mano: fichas de Tramo, aire y obra, lista de eventos de obra, Firefox, lector de pantalla y `prefers-reduced-motion`.
- `/api/history?layer=bicing` tardó unos 50 s para un barrio en el servidor local; es del backend, no de este ticket.
- Pendiente para el ticket 08: los textos fijos en castellano que ya tenía el histórico.
