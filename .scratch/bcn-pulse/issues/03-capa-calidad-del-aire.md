# 03: Capa de calidad del aire

**What to build:** La Capa de calidad del aire basada en Estaciones de medición oficiales, con clasificación oficial buena/regular/mala y referencia honesta a estaciones cercanas.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio

**Status:** ready-for-agent

- [x] La Capa se puede activar y desactivar independientemente.
- [x] Cada Estación de medición aparece como un punto identificable.
- [x] Cada lectura muestra valores y unidades oficiales cuando estén disponibles.
- [x] La categoría buena, regular o mala procede del índice y umbrales oficiales, no de umbrales inventados.
- [x] La categoría se comunica mediante texto e icono además de color.
- [x] Si un Barrio no contiene una estación, se puede mostrar la estación cercana con distancia explícita.
- [x] Una zona de referencia nunca se presenta como superficie medida ni como interpolación.
- [x] Cada lectura muestra su Fuente canónica y la hora publicada por la fuente cuando exista.
- [x] Los datos de más de una hora se mantienen visibles con advertencia de dato desactualizado.
- [x] Un fallo sin observación previa muestra datos no disponibles.
