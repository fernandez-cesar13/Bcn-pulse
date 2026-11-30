# 13: Research: umbrales oficiales de calidad del aire

**What to build:** Investigar y dejar documentada la definición oficial del índice de calidad del aire que BCN Pulse utilizará para clasificar las lecturas de las Estaciones de medición.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] La investigación identifica la Fuente canónica y la documentación oficial vigente.
- [x] Se documentan las categorías, umbrales, unidades y contaminantes aplicables.
- [x] Se documentan los casos en que la fuente no permite calcular una categoría.
- [x] Se registran las limitaciones, fecha de consulta y enlaces de la fuente.
- [x] La decisión resultante queda lista para convertirla en criterios de implementación y pruebas.

## Answer

La clasificación es el ICQA vigente de la Generalitat (revisión de 2022), con seis categorías y la tabla de umbrales consultada el 30-11-2026. No se usa la escala numérica antigua ni el índice europeo posterior. `tasf-thgu` no publica el índice: los contaminantes horarios se calculan con esa tabla versionada; PM10, PM2,5 y O₃ no se clasifican desde horas sueltas porque la fuente no define la ventana de la media. No hay categoría si falta la unidad o el valor. El semáforo buena/regular/mala agrupa categorías oficiales sin cambiar umbrales; la alerta de aire mala empieza en `desfavorable`. Criterios de prueba y fuentes: [research/umbrales-oficiales-aire.md](../research/umbrales-oficiales-aire.md).
