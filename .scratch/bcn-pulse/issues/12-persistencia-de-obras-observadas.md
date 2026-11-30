# 12: Persistencia de obras observadas

**What to build:** Las obras observadas deben conservar su identidad después de reiniciar la aplicación para que una desaparición temporal no genere una Obra nueva falsa.

**Blocked by:** 05 — Capa de obras actuales; 07 — Históricos por Barrio

**Status:** ready-for-agent

- [ ] Los identificadores oficiales de obras observadas sobreviven al reinicio.
- [ ] Una obra previamente observada no se marca como Obra nueva tras reaparecer.
- [ ] Una obra con un identificador nunca observado sí se marca como Obra nueva.
- [ ] El Histórico publicado y el histórico capturado conservan la procedencia de la obra.
- [ ] Las pruebas cubren reinicio, desaparición temporal y cambio de identificador.
