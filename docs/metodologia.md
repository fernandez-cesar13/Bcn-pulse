# Metodología pública

BCN Pulse consulta datos oficiales de Barcelona y los muestra por **Barrio** sin interpolar observaciones ni presentar agregados como mediciones.

## Fuentes, cobertura y frecuencia

| Capa | Fuente canónica | Cobertura | Frecuencia objetivo |
|---|---|---|---|
| Bicing | [GBFS Bicing](https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/) | estaciones publicadas por Bicing | 5 minutos |
| Calidad del aire | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn) | estaciones oficiales; estación cercana como zona de referencia | cada hora, con algo más de una hora de retraso |
| Tráfico | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams) | Tramos publicados con estado y geometría | 5 minutos |
| Obras | [Open Data Barcelona](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres) | obras no finalizadas, según la fuente | una vez al día |

Cada observación conserva la fuente y la hora publicada. Si la fuente no publica hora, se muestra “hora no disponible”; nunca se sustituye por la hora de recepción.

Del aire solo se usan las horas que la fuente marca como validadas. Como hora publicada se muestra la de la lectura, la única que da la fuente. Un dato pasa a desactualizado a las tres horas; si solo le ocurre a una estación, esa estación aparece sin datos (ADR 0006).

`AIR_QUALITY_API_URL` permite usar otra fuente de aire. Debe devolver el mismo CSV que Open Data BCN o un JSON: una lista de filas, o un objeto con las filas en `observations` o `data`. Se admiten las filas de `tasf-thgu`, de la Generalitat.

El estado de cada Tramo sale del campo `estatActual` de `TRAMS_TRAMS.dat`, en Open Data BCN. La fuente publica seis estados y BCN Pulse los agrupa en cuatro:

| Código | Estado publicado | Estado en BCN Pulse |
|---|---|---|
| 0 | sin datos | no se muestra |
| 1 | muy fluido | fluido |
| 2 | fluido | fluido |
| 3 | denso | denso |
| 4 | muy denso | denso |
| 5 | congestión | congestionado |
| 6 | cortado | cortado |

Un Tramo con código 0 o con un código desconocido no aparece en la Capa ni en los recuentos: nunca se da por fluido. La previsión a 15 minutos que trae el fichero (`estatPrevist`) no se usa.

El nombre y el trazado de cada Tramo vienen de [`transit_relacio_trams.csv`](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/transit-relacio-trams). La versión del 23-07-2026 está guardada en `src/fixtures/`, y un Tramo nuevo no aparece hasta actualizarla. Un Tramo sin geometría no se muestra y el servidor registra su identificador; el 14-12-2026 eran los 535 a 539.

La hora publicada del tráfico es la que trae el propio fichero, interpretada como hora de Barcelona. La hora que se repite al atrasar el reloj es ambigua: se toma la segunda, salvo que al descargar el fichero todavía no haya llegado. Un dato pasa a desactualizado a los quince minutos. Un fichero con una hora futura se descarta. El servidor consulta la fuente como mucho una vez cada cinco minutos, aunque haya más visitas o la consulta falle; si falla, esa consulta incluye los reintentos descritos abajo.

`TRAFFIC_API_URL` permite usar otra fuente de tráfico. Debe devolver uno de estos formatos:

- El mismo texto que Open Data BCN, una línea por Tramo: `idTram#AAAAMMDDHHMMSS#estatActual#estatPrevist`. Los identificadores deben ser los de Open Data BCN. Si una sola línea no encaja, se descarta el fichero entero.
- Un JSON con una lista de filas, o un objeto con las filas en `observations` o `data`. Cada fila lleva `id`, `name`, `state` (`fluido`, `denso`, `congestionado` o `cortado`) y el trazado, en `geometry` (GeoJSON `LineString` o `MultiLineString`) o en `coordinates` (lista de pares longitud y latitud). La hora va en `publishedAt`, en ISO 8601, en el objeto y en cada fila; sin ella en el objeto ni en `observedAt` de las filas, la Capa se marca como desactualizada.

Las obras salen de `obres_espai_public.json`, en Open Data BCN, con el esquema vigente desde 2025. Se muestran todas las que la fuente no da por finalizadas, es decir, las que están en ejecución y las paradas, aunque haya pasado su fecha de fin. El 14-12-2026 eran 320 filas de 2.030, que corresponden a 275 obras.

- **Código repetido.** La fuente repite una obra en varias filas, una por cada Barrio o Distrito al que afecta; el 14-12-2026 sobraban 185 filas por esto. Las filas con el mismo `codi` son una sola obra, que conserva todos los Barrios publicados.
- **Posición.** Es un punto de dentro de la geometría publicada (`geometria_wgs84`). Si la obra tiene varias partes, está en la mayor. No se usa el centro, porque puede caer donde no hay obra.
- **Barrio.** Una obra aparece en los Barrios que publica la fuente y en el que contiene su posición, que a veces no coinciden. «Zona Franca» y «Parc de Montjuïc» no son Barrios oficiales: en esas obras solo cuenta la posición.
- **Sin geometría.** No recibe posición y solo aparece en el Barrio que publique la fuente. Si tampoco hay Barrio, no se muestra y el servidor registra su código; el 14-12-2026 eran dos, 11-2026G0001 y 11-2026G0002.
- **Afectación.** La fuente no dice si la obra ocupa calzada o acera, y se muestra como no publicada.
- **Hora publicada.** El fichero no la incluye. Se usa la que da la fuente al servirlo, en la cabecera `Last-Modified`. Un dato pasa a desactualizado a las 24 horas.
- **Obra nueva.** La primera carga de cada fuente es el punto de partida: esas obras ya existían y no activan ninguna Alerta. Después, es nueva la que llega con un código no visto antes.

El servidor no vuelve a pedir las obras hasta que su hora publicada cumple 24 horas. A partir de ahí pregunta como mucho una vez cada quince minutos, y solo descarga el fichero (8 MB) si ha cambiado.

`WORKS_API_URL` permite usar otra fuente de obras. Debe devolver uno de estos formatos:

- El mismo JSON que Open Data BCN: una lista de filas con `codi`, `estat`, `nom_barri` y `geometria_wgs84`, entre otros campos. Si a una fila le falta alguno de esos cuatro, se descarta el fichero entero. La hora publicada sale de la cabecera `Last-Modified`.
- Un JSON con una lista de obras, o un objeto con las obras en `observations` o `data`. Cada una lleva `id` y, si se conocen, `location`, `title`, `description`, `startDate`, `endDate`, `impacts` (`calzada` o `acera`), `url`, `lat`, `lon` y `barrioIds` (identificadores de `src/fixtures/barrios.js`). Una obra sin posición ni `barrioIds` no aparece en ningún Barrio. La hora va en `publishedAt`, en ISO 8601, en el objeto; sin ella en el objeto ni en las obras, la Capa se marca como desactualizada.

La categoría de una estación de medición se calcula con la tabla ICQA de la Generalitat consultada el 30-11-2026 (`icqa-generalitat-2022-consulted-2026-11-30`), solo para contaminantes cuya base temporal está definida. No es una categoría publicada por la Generalitat. PM10, PM2,5 y O₃ no se clasifican a partir de horas sueltas. Si falta el valor, la unidad no coincide o el número cae en un hueco de la tabla, no se inventa categoría ni índice. El índice numérico solo se muestra cuando la fuente lo publica.

## Limitaciones y fallos

Una capa que falla conserva su última observación válida y la marca como desactualizada. Si nunca hubo una observación válida, se muestra como no disponible. Los huecos históricos se conservan y no se rellenan. Las geometrías de los 73 Barrios tienen una versión identificable en `src/fixtures/barrios.js`.

La ingesta reintenta como máximo dos veces (tres intentos totales), con espera entre intentos y diez segundos de límite por intento (`SOURCE_TIMEOUT_MS`). Tras agotar los intentos se registra el fallo y, si se configura `TECHNICAL_CONTACT_WEBHOOK_URL`, se envía un aviso al contacto técnico indicado en `TECHNICAL_CONTACT_EMAIL`; no se generan reintentos infinitos.

## Licencias y atribución

Las fuentes oficiales se enlazan arriba y sus condiciones deben revisarse antes de cambiar de proveedor. La interfaz atribuye “Datos oficiales” y enlaza esta metodología. La aplicación no incorpora un mapa de terceros: las geometrías versionadas se sirven desde el propio proyecto.

## Privacidad y analítica

No se usan cookies no esenciales ni se guarda la ubicación del dispositivo. La selección de Barrio y el idioma se guardan únicamente en el almacenamiento local del navegador. Las Alertas solo conservan el mínimo necesario para entregar y cancelar correo.

## Verificación manual

Antes de cada lanzamiento se comparan tres capturas de BCN Pulse con la fuente oficial en momentos distintos (mañana, tarde y otro día). Se anotan fecha, Capa, identificador consultado, valor publicado, valor mostrado y enlace de la fuente en el [registro de lanzamiento](registro-de-lanzamiento.md).
