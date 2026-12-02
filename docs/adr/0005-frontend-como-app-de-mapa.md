# El frontend es una app de mapa con SVG propio y sin coropletas

La interfaz pública de BCN Pulse se organiza como una app de mapa: el mapa ocupa la pantalla y la información del **Barrio** vive en un panel lateral en escritorio y en una hoja inferior en móvil. El mapa sigue siendo un SVG propio dibujado con las geometrías oficiales versionadas, con zoom y desplazamiento hechos a mano, en lugar de un mapa base con teselas (Leaflet u OpenStreetMap). Así se respeta el stack sin dependencias ni build step y no se añade un proveedor externo. Los polígonos de los barrios son neutros: ninguna **Capa** colorea un barrio, porque eso atribuiría al barrio una medida que la fuente no publica (ADR 0001).

## Consequences

- No se muestran calles ni teselas. Incorporarlas exigiría un ADR nuevo que trate dependencia, licencia, atribución y coste.
- La agrupación de marcadores se fija a las coordenadas del mapa y cambia solo por escalones de zoom. Un grupo de calidad del aire puede mostrar la peor categoría ICQA de sus estaciones, nunca una media ni un color intermedio.
- La selección de barrio con teclado se hace mediante un buscador accesible; los polígonos no reciben foco.
- El estado compartible (barrio y Capas activas) va en el fragmento de la URL, que tiene prioridad sobre la preferencia guardada en el navegador.
