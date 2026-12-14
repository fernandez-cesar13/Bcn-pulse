# Metodología pública

BCN Pulse consulta datos oficiales de Barcelona y los muestra por **Barrio** sin interpolar observaciones ni presentar agregados como mediciones.

## Fuentes, cobertura y frecuencia

| Capa | Fuente canónica | Cobertura | Frecuencia objetivo |
|---|---|---|---|
| Bicing | [GBFS Bicing](https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/) | estaciones publicadas por Bicing | 5 minutos |
| Calidad del aire | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn) | estaciones oficiales; estación cercana como zona de referencia | cada hora, con algo más de una hora de retraso |
| Tráfico | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris) | Tramos publicados | según publicación |
| Obras | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres) | obras publicadas | según publicación |

Cada observación conserva la fuente y la hora publicada. Si la fuente no publica hora, se muestra “hora no disponible”; nunca se sustituye por la hora de recepción.

Del aire solo se usan las horas que la fuente marca como validadas. Como hora publicada se muestra la de la lectura, la única que da la fuente. Un dato pasa a desactualizado a las tres horas; si solo le ocurre a una estación, esa estación aparece sin datos (ADR 0006).

`AIR_QUALITY_API_URL` permite usar otra fuente de aire. Debe devolver el mismo CSV que Open Data BCN o un JSON: una lista de filas, o un objeto con las filas en `observations` o `data`. Se admiten las filas de `tasf-thgu`, de la Generalitat.

La categoría de una estación de medición se calcula con la tabla ICQA de la Generalitat consultada el 30-11-2026 (`icqa-generalitat-2022-consulted-2026-11-30`), solo para contaminantes cuya base temporal está definida. No es una categoría publicada por la Generalitat. PM10, PM2,5 y O₃ no se clasifican a partir de horas sueltas. Si falta el valor, la unidad no coincide o el número cae en un hueco de la tabla, no se inventa categoría ni índice. El índice numérico solo se muestra cuando la fuente lo publica.

## Limitaciones y fallos

Una capa que falla conserva su última observación válida y la marca como desactualizada. Si nunca hubo una observación válida, se muestra como no disponible. Los huecos históricos se conservan y no se rellenan. Las geometrías de los 73 Barrios tienen una versión identificable en `src/fixtures/barrios.js`.

La ingesta reintenta como máximo dos veces (tres intentos totales), con espera entre intentos. Tras agotar los intentos se registra el fallo y, si se configura `TECHNICAL_CONTACT_WEBHOOK_URL`, se envía un aviso al contacto técnico indicado en `TECHNICAL_CONTACT_EMAIL`; no se generan reintentos infinitos.

## Licencias y atribución

Las fuentes oficiales se enlazan arriba y sus condiciones deben revisarse antes de cambiar de proveedor. La interfaz atribuye “Datos oficiales” y enlaza esta metodología. La aplicación no incorpora un mapa de terceros: las geometrías versionadas se sirven desde el propio proyecto.

## Privacidad y analítica

No se usan cookies no esenciales ni se guarda la ubicación del dispositivo. La selección de Barrio y el idioma se guardan únicamente en el almacenamiento local del navegador. Las Alertas solo conservan el mínimo necesario para entregar y cancelar correo.

## Verificación manual

Antes de cada lanzamiento se comparan tres capturas de BCN Pulse con la fuente oficial en momentos distintos (mañana, tarde y otro día). Se anotan fecha, Capa, identificador consultado, valor publicado, valor mostrado y enlace de la fuente en el [registro de lanzamiento](registro-de-lanzamiento.md).
