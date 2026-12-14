# 14: Implementación de la clasificación oficial del aire

**What to build:** Las Estaciones de medición deben mostrar la categoría oficial de calidad del aire calculada según la investigación aprobada, sin inventar categorías cuando falten datos.

**Blocked by:** 03 — Capa de calidad del aire; 13 — Research: umbrales oficiales de calidad del aire

**Status:** resolved

- [x] La categoría procede de los umbrales oficiales documentados.
- [x] La categoría conserva el índice, los valores y las unidades publicados cuando existan.
- [x] La interfaz comunica la categoría mediante texto e icono además del color.
- [x] Una lectura insuficiente o incompatible se muestra sin categoría inventada.
- [x] Las pruebas cubren cada categoría, límites de umbral y datos incompletos.

## Comments

La clasificación usa la tabla ICQA `icqa-generalitat-2022-consulted-2026-11-30` en `src/air-quality.js`. `normalizeAirQualityFeed` la aplica a lecturas y a filas `tasf-thgu`. No se inventa categoría ni índice si faltan datos, la unidad no sirve o el valor cae en un hueco. PM10, PM2,5 y O₃ horarios no clasifican. La interfaz muestra el nombre oficial y un icono además del color.

Verificado el 2026-12-14. Evidencia: e0e09c9; `tests/air-quality.test.js`.
