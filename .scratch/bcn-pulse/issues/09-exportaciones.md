# 09: Exportaciones

**What to build:** Exportaciones de la vista o gráfico actualmente filtrado, como imagen y CSV UTF-8, con Procedencia y sin datos personales.

**Blocked by:** 06 — Resumen de Barrio; 07 — Históricos por Barrio

**Status:** resolved

- [ ] Se puede descargar el gráfico actualmente filtrado como imagen.
- [ ] Se pueden descargar los datos actualmente filtrados como CSV UTF-8.
- [ ] La Exportación respeta Barrio, Capa, elemento y periodo seleccionados.
- [ ] El CSV contiene cabeceras descriptivas y unidades cuando corresponda.
- [ ] La Exportación incluye Fuente canónica y hora publicada cuando exista.
- [ ] La Exportación no contiene correos, suscripciones ni datos personales.
- [ ] La descarga funciona sin registro.
- [ ] La imagen y el CSV son utilizables en móvil y escritorio.

## Comments

Verificado el 2026-12-14. Evidencia: 58c0d37 y 3530e7b; test «la exportación CSV describe la consulta, conserva unidades y procedencia, y excluye datos personales» y `tests/chart-image.test.js`.
