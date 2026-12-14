# 11: Horas publicadas honestas en históricos

**What to build:** Los históricos deben distinguir la hora publicada por la Fuente canónica de la hora interna de captura, sin presentar la descarga como hora de la fuente.

**Blocked by:** 07 — Históricos por Barrio

**Status:** resolved

- [ ] Una Observación conserva la hora publicada cuando la Fuente canónica la proporciona.
- [ ] Una Observación sin hora publicada se muestra explícitamente como sin hora publicada.
- [ ] La hora interna de captura no se presenta como hora publicada.
- [ ] Los gráficos y las Exportaciones conservan esta distinción.
- [ ] Las pruebas cubren fuentes con hora publicada, sin hora y con huecos.

## Comments

Verificado el 2026-12-14. Evidencia: 39182e2 y c00c53e; tests «el histórico separa hora publicada, hora observada y captura interna» y «el histórico no usa la captura como hora publicada…».
