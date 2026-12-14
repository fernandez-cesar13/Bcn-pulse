# 06: Resumen de Barrio

**What to build:** Una vista de Resumen de barrio que reúna las cuatro Capas y permita entender el estado disponible de un Barrio sin inspeccionar cada elemento del mapa.

**Blocked by:** 02 — Capa Bicing actual; 03 — Capa de calidad del aire; 04 — Capa de tráfico actual; 05 — Capa de obras actuales

**Status:** resolved

- [ ] Al seleccionar cualquiera de los 73 Barrios se muestra su Resumen de barrio.
- [ ] El resumen identifica claramente el Barrio seleccionado.
- [ ] El resumen muestra el estado disponible de cada Capa.
- [ ] El resumen muestra totales de Bicing agregados por estaciones y los identifica como agregados.
- [ ] El resumen muestra la distribución de Tramos por estado de tráfico.
- [ ] El resumen muestra estaciones de calidad del aire relevantes y su distancia cuando están fuera del Barrio.
- [ ] El resumen muestra obras activas y sus campos publicados.
- [ ] Cada Capa muestra su hora publicada por la fuente cuando exista.
- [ ] Se distingue entre “no hay elementos activos” y “datos no disponibles”.
- [ ] El resumen funciona de forma legible y usable en móvil.

## Comments

Verificado el 2026-12-14. Evidencia: 28c88cc y 19efa87; tests «el resumen agrega Bicing y distribuye los tramos de tráfico del barrio» y «el resumen diferencia datos no disponibles de una capa disponible sin elementos».
