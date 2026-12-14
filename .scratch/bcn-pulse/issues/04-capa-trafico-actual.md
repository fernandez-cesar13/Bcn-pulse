# 04: Capa de tráfico actual

**What to build:** La Capa de tráfico para los Tramos principales publicados, mostrando sus estados categóricos y su procedencia.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio

**Status:** resolved

- [x] La Capa se puede activar y desactivar independientemente.
- [x] Cada Tramo publicado muestra uno de los estados fluido, denso, congestionado o cortado.
- [x] Los estados se mantienen categóricos y no se convierten en una puntuación numérica artificial.
- [x] Cada Tramo muestra su Fuente canónica y la hora publicada por la fuente cuando exista.
- [x] Los datos de más de 15 minutos se mantienen visibles con advertencia de dato desactualizado.
- [x] Un fallo sin observación previa muestra datos no disponibles.
- [x] Los Tramos se pueden consultar sin que los marcadores o paneles oculten información en móvil.

## Comments

Verificado el 2026-12-14. Evidencia: 557ec48; tests «tráfico conserva estados categóricos…» y «normaliza tráfico sin inventar estados y filtra tramos por barrio». El adaptador de la fuente oficial queda para un ticket propio.
