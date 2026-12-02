Status: ready-for-agent

# BCN Pulse — Rediseño del frontend como app de mapa

## Problem Statement

El frontend actual de BCN Pulse se lee como una página de presentación con un mapa dentro, no como una herramienta. El mapa mide 340 px de alto, es esquemático, no tiene zoom y los marcadores de las **Capas** se amontonan. Para llegar al **Resumen de barrio** hay que bajar por una portada grande, un panel de capas y la sección de **Alertas**, que además aparece antes que el resumen. En el móvil, donde está la mayoría de vecinos, el recorrido es todavía más largo.

Además, mucho texto está a 10–11 px, en la práctica por debajo del objetivo WCAG 2.2 AA de la spec principal. Varios mensajes de `public/app.js` están escritos a mano solo en castellano, sin pasar por `i18n.js`. El CSS está minificado a mano y cuesta mantenerlo. La tipografía se carga desde Google Fonts, una dependencia externa no declarada.

## Solution

Reestructurar la interfaz pública como una **app de mapa**:

- **Escritorio:** el mapa ocupa toda la pantalla salvo un panel lateral fijo a la izquierda (unos 400 px).
- **Móvil:** el mapa ocupa toda la pantalla y el panel pasa a ser una hoja inferior con tres alturas.
- **Panel:** contiene el buscador de **Barrios**. Con un barrio elegido muestra su cabecera y cuatro pestañas: **Ahora** (el Resumen de barrio), **Histórico**, **Exportar** y **Alertas**.
- **Capas:** se activan con chips sobre el mapa.
- **Mapa:** sigue siendo un SVG propio con las geometrías oficiales versionadas. Gana zoom y desplazamiento, barrios que se pueden pulsar, encuadre automático del barrio elegido y agrupación estable de marcadores.

No cambian el backend, el normalizador (`src/domain.js`), el esquema canónico ni los adaptadores. La lógica pura nueva (vista del mapa, agrupación, estado en la URL, filtrado del buscador) vive en módulos de `src/` con tests `node:test`. `public/app.js` solo conecta el DOM.

El prototipo validado está guardado en la rama desechable `prototype/frontend-redesign` (`.scratch/frontend-redesign/prototype/index.html`; ver Further Notes). Se aprobó con el acento **A1 "Azul mar"** (`#1f5fbf`). La decisión de fondo está en `docs/adr/0005-frontend-como-app-de-mapa.md`.

## User Stories

1. As a vecino, I want the map to fill the screen, so that Barcelona and its Barrios are the first thing I see.
2. As a vecino on desktop, I want the Barrio information in a fixed side panel next to the map, so that I can read it without losing the map.
3. As a vecino on mobile, I want the Barrio information in a bottom sheet over the map, so that the map stays visible while I read.
4. As a vecino on mobile, I want to raise and lower the bottom sheet with buttons as well as by dragging, so that I can use it without precise gestures.
5. As a vecino, I want to land directly on the map without a hero section, so that I reach useful content without scrolling.
6. As a vecino, I want a short first-visit hint in the empty panel, so that I know I can tap a Barrio, search for it or use my location.
7. As a vecino, I want to choose a Barrio by tapping it on the map, so that selection works the way maps usually do.
8. As a vecino, I want a Barrio to highlight on hover and stay highlighted when selected, so that I know which one I am looking at.
9. As a vecino, I want to search Barrios by name or district with autocomplete, so that I can find one without scanning 73 options.
10. As a vecino, I want the search to ignore accents and capital letters, so that "gracia" finds "la Vila de Gràcia".
11. As a keyboard or screen-reader user, I want the search to behave as an accessible combobox, so that I can choose any Barrio without a pointer.
12. As a vecino, I want "use my location" as a floating map button, so that it is available without taking space in the panel.
13. As a vecino, I want the map to frame the selected Barrio automatically, so that I do not have to zoom and pan to find it.
14. As a vecino, I want to zoom with buttons, mouse wheel and pinch, and to pan by dragging, so that I can inspect any area at the detail I need.
15. As a vecino, I want a button to return to the whole-city view, so that I can reorient myself quickly.
16. As a vecino, I want Barrio polygons to stay neutral rather than coloured by a layer value, so that I am never shown a value attributed to a whole Barrio that no source measured.
17. As a vecino, I want district names at city zoom and Barrio names when zoomed in, so that I can orient myself on the map.
18. As a vecino, I want to turn each Capa on and off with labelled chips on the map, so that the controls sit next to what they affect.
19. As a vecino, I want nearby markers grouped into a counted cluster at city zoom, so that hundreds of Bicing stations do not cover the map.
20. As a vecino, I want clusters to stay the same while I pan, and to change only when I cross a zoom step, so that the map does not flicker under my finger.
21. As a vecino, I want clusters to look clearly different from single markers, so that I do not confuse "12 stations" with "12 bikes".
22. As a vecino, I want tapping a cluster to zoom into it, so that I can reach the individual elements.
23. As a vecino, I want an air-quality cluster to show the worst ICQA category among its stations, with its label, so that a bad reading is not hidden inside a count.
24. As a vecino, I want markers outside the selected Barrio dimmed, so that the selected Barrio stands out without hiding its surroundings.
25. As a vecino, I want each Capa to use a distinct marker shape and text, not only colour, so that I can tell layers and states apart without colour vision.
26. As a vecino, I want a legend for the active air-quality, traffic and works layers, so that I can interpret categories and line styles.
27. As a vecino, I want tapping a station, Tramo or work to open its detail in the panel with a back action, so that the map stays uncovered and the Procedencia is readable.
28. As a vecino, I want Escape to close an element's detail, so that keyboard navigation is quick.
29. As a vecino, I want the "Ahora" tab to show the Resumen de barrio as one card per Capa with its status, value, Procedencia and source-published time, so that I see the current state at a glance.
30. As a vecino, I want each Capa card to list its elements and open their detail, so that I can go from the summary to a specific station or Tramo.
31. As a vecino, I want a "show on map" action on cards whose Capa is inactive, so that I can activate it from the summary.
32. As a vecino, I want the "Histórico" tab to show the Barrio's historical charts with visible gaps, so that I can see trends without invented values.
33. As a vecino, I want "view history of this element" to show the history of that single station, Tramo or work, with a way back to the whole-Barrio history, so that I can study one element.
34. As a vecino, I want the history of a work shown as dated events rather than a line chart, so that it matches what a work record is.
35. As a vecino, I want the "Exportar" tab to keep the current export options, so that downloads keep working in the new layout.
36. As a vecino, I want the "Alertas" tab tied to the selected Barrio, with paused-alert reactivation folded inside it, so that alert actions sit with the Barrio they apply to.
37. As a vecino, I want the URL to reflect the selected Barrio and active Capas, so that I can share or bookmark a view.
38. As a vecino, I want a shared URL to take precedence over my stored layer selection, so that a link opens what the sender saw.
39. As a vecino, I want every interface text available in Catalan and Spanish, including messages that are Spanish-only today, so that the language choice is complete.
40. As a vecino, I want body text of at least 15–16 px and nothing below 12 px, so that I can read the app on a phone.
41. As a vecino, I want touch targets of at least 24×24 px and 44 px for primary controls, so that I can use the app with my thumb.
42. As a vecino, I want the methodology, unsubscribe and reactivation pages to share the new visual system, so that the product feels coherent.
43. As a vecino, I want animations reduced when my system asks for reduced motion, so that map transitions do not cause discomfort.
44. As a miembro de la fundación, I want the app to load no external fonts or scripts, so that it stays dependency-free and privacy-respecting.

## Implementation Decisions

- **Stack sin cambios:** Node 22.5+, sin dependencias npm, sin framework y sin build step. Se elimina el `@import` de Google Fonts y se usan fuentes del sistema (`system-ui, -apple-system, "Segoe UI", Roboto, …`).
- **Sistema visual:** dirección A, "cartográfica clara". Fondo blanco, mar `#dbe5ea`, tierra `#ebe8e1` con bordes blancos y un único acento `#1f5fbf` (A1, Azul mar) para la selección, el foco y las acciones principales. Las Capas conservan sus colores semánticos actuales: categorías ICQA y estados de tráfico. El modo oscuro no forma parte de este trabajo.
- **CSS:** un único `public/styles.css` legible, sin minificar, organizado por secciones (tokens, layout, panel, mapa, controles, formularios, páginas secundarias, móvil), con variables CSS para colores, radios y tamaños.
- **Layout:**
  - **Escritorio:** rejilla de dos columnas, panel de unos 400 px y mapa.
  - **Móvil:** por debajo de 768 px el panel es una hoja inferior fija con tres estados (`peek`, `half`, `full`). Se cambia con dos botones accesibles y también arrastrando el asa (WCAG 2.5.7).
  - **Barra superior:** compacta, con marca, selector de idioma y enlace a Metodología. Desaparece la portada.
- **Mapa:**
  - SVG propio con las geometrías oficiales versionadas.
  - La proyección conserva la relación de aspecto real (equirectangular con corrección `cos(lat)`); hoy se estira a un cuadrado de 100×100.
  - Zoom y desplazamiento se hacen cambiando el `viewBox`, con límites mínimo y máximo de zoom.
  - El encuadre de un barrio tiene en cuenta lo que tapa la interfaz: los chips arriba y, en móvil, la hoja inferior.
  - Las transiciones animan el `viewBox` en escala logarítmica y se desactivan con `prefers-reduced-motion`.
- **Selección de barrio:**
  - Hay tres vías equivalentes: pulsar el polígono, el buscador y la ubicación (comportamiento actual de `src/location.js`).
  - Un pulso cuenta como selección solo si el puntero no se ha desplazado más de unos píxeles; si se ha desplazado, es un arrastre.
  - El acceso con teclado a los barrios se hace por el buscador; los 73 polígonos no reciben foco.
- **Buscador:** combobox ARIA propio, no `<datalist>`.
  - Filtra por nombre y distrito sin tener en cuenta acentos ni mayúsculas.
  - Ordena primero los nombres que empiezan por el texto escrito y muestra 8 resultados como máximo.
  - Se maneja con ↑/↓/Enter/Esc y avisa explícitamente cuando no hay resultados.
- **Polígonos neutros:** no hay coropletas. Pintar un barrio según el valor de una Capa atribuiría al barrio una medida que la fuente no publica (ADR 0001).
- **Agrupación de marcadores:**
  - Rejilla **fijada a las coordenadas del mapa**, no a la pantalla.
  - El tamaño de celda depende de un nivel de zoom cuantizado en medios niveles. Por eso desplazar el mapa nunca cambia los grupos y el zoom solo los cambia al cruzar un escalón (validado en el prototipo).
  - Se agrupan todos los elementos de la Capa y después se descartan los grupos que quedan fuera de pantalla.
  - Cada Capa se agrupa por separado.
  - Un grupo es un círculo blanco con un anillo del color de la Capa y el número de elementos, para distinguirlo de un marcador individual.
  - El grupo de calidad del aire muestra además la peor categoría ICQA de sus estaciones, con número y texto en su etiqueta accesible. Nunca muestra una media ni un color intermedio.
- **Marcadores individuales:** cada Capa tiene una forma distinta (Bicing: círculo con número de bicis; aire: cuadrado redondeado con el número de la categoría ICQA publicada, del 1 al 6; obras: rombo con "N" si es Obra nueva). Los Tramos se dibujan como líneas con un trazo distinto por estado (continuo, guion largo, guion corto, punteado). Los marcadores fuera del barrio elegido se atenúan. Todos los marcadores y Tramos se pueden enfocar y tienen `aria-label`.
- **Contenido del panel:**
  - Sin barrio: un mensaje de bienvenida con tres pasos.
  - Con barrio: cabecera (nombre, distrito y botón para cerrar) y pestañas ARIA (`tablist`, navegación con flechas).
  - Ficha de elemento: sustituye la vista del barrio, con "← Volver a {Barrio}".
- **Pestaña Ahora:** muestra el Resumen de barrio que ya produce `createNeighborhoodSummary` en forma de tarjetas por Capa, sin inventar agregados nuevos.
  - Cada tarjeta muestra el estado (actualizado, desactualizado o no disponible, con icono y texto), su valor principal, su lista de elementos y la Procedencia con la hora publicada.
  - Los agregados que ya permite la spec principal (sumas de Bicing, recuento de Tramos por estado) se rotulan como tales.
  - La estación de aire de referencia cercana se muestra como hoy: con su distancia exacta y como zona de referencia, nunca como medición del barrio.
- **Pestaña Histórico:** la vista del barrio usa `buildNeighborhoodHistory` como hoy.
  - "Ver histórico de este elemento" filtra la serie de ese elemento, que ya existe agrupada por identidad en `buildNeighborhoodHistory`, y muestra un enlace de vuelta al histórico del barrio.
  - Las obras se muestran como eventos con fecha.
  - Si el elemento pertenece a otro barrio, el histórico se muestra en el barrio del elemento.
  - Cambiar de barrio o de pestaña devuelve a la vista del barrio.
- **Pestañas Exportar y Alertas:** reorganizan la interfaz existente sin cambiar sus contratos con el servidor. Las alertas siguen enviando el `barrioId` seleccionado. La reactivación va dentro de un `<details>` plegado.
- **Estado en la URL:** el fragmento `#barrio=<id>&capas=<lista>` refleja la selección. Al cargar, la URL tiene prioridad sobre la selección guardada (`src/layer-selection.js`), que se sigue escribiendo. Con una URL inválida o ausente se usa lo guardado.
- **i18n:** todos los textos visibles pasan por `src/i18n.js` en `ca` y `es`, incluidos los que hoy están escritos a mano en `public/app.js` y las etiquetas `aria-label`.
- **Accesibilidad:**
  - Texto base de 16 px; mínimo absoluto de 12 px.
  - Contraste AA comprobado para texto y controles.
  - Objetivos de 24×24 px como mínimo y 44 px en los controles principales.
  - Foco visible con el color de acento.
  - Ningún estado transmitido solo por color.
- **Módulos nuevos en `src/`** (nombres orientativos):
  - `map-view.js`: proyección con aspecto real, encuadre de bbox con márgenes, zoom en un punto con límites, conversión entre pantalla y mapa.
  - `marker-clusters.js`: agrupación por rejilla fijada al mapa con zoom cuantizado y peor categoría ICQA.
  - `url-state.js`: lectura y escritura del fragmento, con prioridad sobre lo guardado.
  - `barrio-search.js`: normalización y ordenación.
- **Atribución visible:** se mantiene la atribución de las geometrías ("Ajuntament de Barcelona / CartoBCN · versión") y la de las fuentes en cada tarjeta y ficha.

## Testing Decisions

- Los tests comprueban comportamiento observable en los módulos puros nuevos y en las fronteras ya existentes, no la estructura del DOM.
- `map-view`:
  - el encuadre de un bbox lo deja dentro del área visible descontando los márgenes;
  - hacer zoom en un punto deja fijo ese punto del mapa;
  - el zoom respeta los límites;
  - la proyección conserva la relación de aspecto.
- `marker-clusters`:
  - desplazar la vista no cambia los grupos;
  - cambios de zoom dentro del mismo escalón no los cambian;
  - cruzar un escalón sí los cambia;
  - ningún elemento se pierde ni se duplica;
  - el grupo de aire informa de la peor categoría y nunca de una media.
- `url-state`: ida y vuelta del fragmento; la URL tiene prioridad sobre lo guardado; los barrios o Capas inválidos se ignoran.
- `barrio-search`: sin acentos ni mayúsculas, los 73 barrios se pueden encontrar, ordenación por prefijo, resultado vacío explícito.
- `i18n`: cada clave usada por la interfaz existe en `ca` y `es`. Un test recorre las claves del HTML y de `app.js` y comprueba que no queda texto visible fuera de `i18n`.
- La suite actual (`npm test`) y `npm run typecheck` siguen en verde en cada ticket.
- Verificación manual por ticket en Chrome y Firefox de escritorio y en un móvil real o en la emulación de las herramientas de desarrollo a 390 px: teclado, foco, lector de pantalla en el buscador y las pestañas, y `prefers-reduced-motion`.

## Out of Scope

- Mapa base con calles o teselas externas (Leaflet, OpenStreetMap). Necesitaría un ADR propio por introducir una dependencia y un proveedor.
- Coropletas o cualquier color de barrio derivado de una Capa.
- Modo oscuro.
- Foco de teclado en los 73 polígonos (el buscador cubre la selección con teclado).
- Cambios en el backend, el esquema canónico, los adaptadores o los contratos de `/api/*`.
- Nuevos agregados en el Resumen de barrio más allá de los que permite la spec principal.
- Línea temporal del mapa entero en fechas pasadas (ya fuera de alcance en la spec principal).

## Further Notes

- El ticket 19 queda pospuesto por decisión de Cesar (2026-12-02). Este trabajo va **antes** del ticket 19 de `.scratch/bcn-pulse/` (registro manual de verificación de lanzamiento), para no verificar una interfaz que va a cambiar. El ticket 20 (rebotes permanentes) es backend y es independiente.
- Las capturas del prototipo se hicieron en Chrome sin interfaz, que no baja de unos 500 px de ancho: la hoja inferior a 390 px está sin verificar visualmente.
- **Prototipo:** guardado como fuente primaria en la rama desechable `prototype/frontend-redesign`, fuera de `master`. Para verlo: `git switch prototype/frontend-redesign` y abrir `.scratch/frontend-redesign/prototype/index.html`. Respondió a la pregunta "¿se siente como una app de mapa y qué acento usamos?": sí, con el layout de esta spec y el acento A1 Azul mar. Sus datos de capas son sintéticos y su código no se promociona a producción: se reescribe con tests.
- Detalle encontrado en el prototipo: con la Capa de aire activa, la tarjeta no debe seguir pidiendo "activa la capa".
