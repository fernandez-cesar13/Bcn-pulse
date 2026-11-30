# 12: Persistencia de obras observadas

**What to build:** Las obras observadas deben conservar su identidad después de reiniciar la aplicación para que una desaparición temporal no genere una Obra nueva falsa.

**Blocked by:** 05 — Capa de obras actuales; 07 — Históricos por Barrio

**Status:** resolved

- [x] Los identificadores oficiales de obras observadas sobreviven al reinicio.
- [x] Una obra previamente observada no se marca como Obra nueva tras reaparecer.
- [x] Una obra con un identificador nunca observado sí se marca como Obra nueva.
- [x] El Histórico publicado y el histórico capturado conservan la procedencia de la obra.
- [x] Las pruebas cubren reinicio, desaparición temporal y cambio de identificador.

## Answer

Los identificadores oficiales observados, incluidos los del histórico publicado, se guardan en el mismo SQLite que las alertas y el histórico. Tras reiniciar, una obra con el mismo identificador no es Obra nueva; un identificador nunca visto sí lo es. El histórico publicado y el capturado conservan identificador, fuente canónica y hora publicada de la obra cuando la fuente la proporciona. No se inventa una hora publicada ni un campo de limitaciones que la fuente no haya dado.
