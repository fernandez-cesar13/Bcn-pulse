# 07: Históricos por Barrio

**What to build:** Gráficos históricos por Barrio que combinen histórico publicado y observaciones capturadas desde el lanzamiento, preservando estaciones, Tramos, obras y huecos reales.

**Blocked by:** 02 — Capa Bicing actual; 03 — Capa de calidad del aire; 04 — Capa de tráfico actual; 05 — Capa de obras actuales

**Status:** resolved

- [ ] Se puede consultar el histórico publicado disponible para cada Capa.
- [ ] Las fuentes sin histórico publicado empiezan a conservar observaciones desde el lanzamiento.
- [ ] Bicing se grafica por estación para bicicletas mecánicas, eléctricas y anclajes libres.
- [ ] Tráfico se grafica por Tramo y estado categórico.
- [ ] Obras se representan como línea temporal de obras y cambios publicados.
- [ ] Las series identifican la Estación de medición, Tramo u obra correspondiente.
- [ ] Los huecos de datos aparecen como huecos y nunca se interpolan.
- [ ] Los gráficos muestran Procedencia, unidades y hora publicada cuando exista.
- [ ] Un Barrio sin histórico disponible lo indica explícitamente.
- [ ] Los gráficos son legibles y usables en móvil y escritorio.

## Comments

Verificado el 2026-12-14. Evidencia: f0f4b9f; tests «el histórico combina publicado y capturado…» y «el histórico por Barrio identifica estaciones, tramos y obras y conserva huecos».
