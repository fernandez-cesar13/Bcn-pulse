# 02: Capa Bicing actual

**What to build:** La Capa Bicing actual, visible por estación, con bicicletas mecánicas, bicicletas eléctricas y anclajes libres, incluyendo frescura y procedencia.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio

**Status:** resolved

- [x] La Capa se puede activar y desactivar independientemente.
- [x] Cada estación muestra bicicletas mecánicas disponibles, bicicletas eléctricas disponibles y anclajes libres.
- [x] Los datos se actualizan al menos cada cinco minutos en condiciones normales.
- [x] Cada observación muestra su Fuente canónica y la hora publicada por la fuente cuando exista.
- [x] Los datos de más de 10 minutos se mantienen visibles con advertencia de dato desactualizado.
- [x] Un fallo sin observación previa muestra datos no disponibles y no crea valores de sustitución.
- [x] La Capa funciona en móvil y escritorio con marcadores agrupados cuando se solapan.

## Comments

Verificado el 2026-12-14. Evidencia: 7d6e590 y d882383; tests «normaliza el estado GBFS oficial…» y «la capa Bicing conserva las tres disponibilidades y marca datos de más de diez minutos».
