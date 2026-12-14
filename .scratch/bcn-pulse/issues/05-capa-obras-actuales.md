# 05: Capa de obras actuales

**What to build:** La Capa de obras actuales, con información publicada, campos ausentes explícitos y detección estable de Obras nuevas.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio

**Status:** resolved

- [ ] La Capa se puede activar y desactivar independientemente.
- [ ] Cada obra muestra ubicación y descripción cuando estén publicadas.
- [ ] Las fechas de inicio y fin se muestran cuando existan.
- [ ] La afectación de calzada, acera o ambas se muestra cuando exista.
- [ ] Cada campo ausente se identifica como no publicado y nunca se adivina.
- [ ] Una Obra nueva se identifica mediante un identificador oficial que BCN Pulse no había observado antes.
- [ ] La desaparición temporal y reaparición de una obra con el mismo identificador no crea una Obra nueva.
- [ ] Cada obra muestra su Fuente canónica y la hora publicada por la fuente cuando exista.
- [ ] Los datos de más de 24 horas se mantienen visibles con advertencia de dato desactualizado.
- [ ] Un fallo sin observación previa muestra datos no disponibles.

## Comments

Verificado el 2026-12-14. Evidencia: b0cdaf2; tests «normaliza obras sin adivinar campos ausentes…» y «una obra nueva depende del ID oficial…». El adaptador de la fuente oficial queda para un ticket propio.
