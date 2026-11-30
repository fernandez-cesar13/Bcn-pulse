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

Los identificadores oficiales observados, incluidos los del histórico publicado, se guardan en el mismo SQLite que las alertas y el histórico. La ingesta que usa el servidor, al reiniciarse, no marca como Obra nueva una obra ya vista ni envía otra alerta; un identificador nuevo sí. El histórico publicado y el capturado conservan identificador, fuente canónica, hora publicada de la observación cuando existe, y limitaciones: las que publica la fuente y las ausencias explícitas (hora o fechas no publicadas). La hora del feed no se copia a una observación que no trae la suya.
