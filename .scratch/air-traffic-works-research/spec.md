# Especificación: fuentes oficiales de aire, tráfico y obras

Triage: `ready-for-agent`

## Problem Statement

BCN Pulse todavía identifica las capas de calidad del aire, tráfico y obras
principalmente mediante páginas de catálogo. Eso no basta para una ingesta
reproducible: cada fuente tiene un formato, una frecuencia, una semántica de
ausencia y unas reglas de descubrimiento distintas. La aplicación necesita
direcciones de recurso concretas sin acoplar la interfaz a esos formatos.

## Solution

Usar una fuente canónica oficial por capa y un adaptador independiente por
fuente. Cada adaptador descargará o consultará el recurso oficial, validará su
esquema, normalizará sus observaciones al contrato existente del dominio y
entregará el resultado a la seam de ingesta pública.

La interfaz solo recibirá observaciones normalizadas, estado de frescura,
hora publicada, procedencia, limitaciones y ausencia explícita de datos.

## User Stories

1. Como persona usuaria, quiero consultar observaciones de calidad del aire de estaciones oficiales, para distinguir datos medidos de referencias territoriales.
2. Como persona usuaria, quiero ver la estación, contaminante, unidad y hora de cada observación, para interpretar correctamente el valor.
3. Como persona usuaria, quiero que la calidad del aire indique que el conjunto puede tener datos hasta el día anterior, para no confundirlo con un feed instantáneo.
4. Como persona usuaria, quiero que un dato ausente no aparezca como cero, para evitar conclusiones falsas.
5. Como persona usuaria, quiero que una estación fuera del Barrio siga mostrándose como zona de referencia claramente marcada, para no interpretar proximidad como cobertura medida.
6. Como persona usuaria, quiero consultar el estado cualitativo de un Tramo de tráfico, para conocer su situación publicada.
7. Como persona usuaria, quiero distinguir tráfico sin datos de tráfico fluido, para no recibir una lectura engañosa.
8. Como persona usuaria, quiero ver la hora publicada del estado de tráfico, para conocer su antigüedad.
9. Como persona usuaria, quiero que la previsión de tráfico a 15 minutos se presente como previsión, no como garantía.
10. Como persona usuaria, quiero consultar obras georreferenciadas del espacio público, para conocer su ubicación y estado.
11. Como persona usuaria, quiero ver fechas de inicio y fin cuando estén publicadas, para valorar la vigencia de una Obra.
12. Como persona usuaria, quiero que las obras antiguas y las actuales estén identificadas por versión de esquema, para no mezclar estructuras incompatibles.
13. Como persona usuaria, quiero ver la procedencia oficial de cada Capa, para verificar el dato.
14. Como persona usuaria, quiero que una fuente temporalmente caída conserve el último dato válido marcado como desactualizado, para no perder contexto sin confundirlo con actualidad.
15. Como persona usuaria, quiero que los huecos históricos se conserven, para no ver series artificialmente completas.
16. Como persona usuaria, quiero que un cambio de formato de la fuente produzca una ausencia visible y registrable, para evitar mostrar datos mal interpretados.
17. Como persona operadora, quiero configurar las URLs mediante variables de entorno, para cambiar un recurso sin modificar la interfaz.
18. Como persona operadora, quiero que el portal se consulte para descubrir el recurso publicado cuando cambie el UUID, para reducir mantenimiento manual.
19. Como persona operadora, quiero limitar la frecuencia de consulta a la frecuencia declarada, para respetar los portales y reducir costes.
20. Como persona operadora, quiero conservar `resourceId`, versión de esquema, hora de recuperación y timestamp de origen, para auditar cada snapshot.
21. Como persona operadora, quiero reintentos limitados, timeout, caché y fallback, para que una incidencia externa no interrumpa toda la aplicación.
22. Como persona operadora, quiero atribuir a la Generalitat y al Ajuntament de Barcelona, para cumplir las condiciones de reutilización.

## Implementation Decisions

- **Seam:** un adaptador por capa/proveedor transforma la respuesta externa y
  entrega el payload canónico a `createPublicDataSeam().ingest()`. La UI no
  conoce Socrata, CKAN, `.dat`, CSV ni XML.
- **Calidad del aire:** usar el conjunto Socrata oficial `tasf-thgu`:
  `https://analisi.transparenciacatalunya.cat/resource/tasf-thgu.json`.
  Consultar con SoQL (`$select`, `$where`, `$order`, `$limit`, `$offset`) y
  descubrir primero los nombres actuales mediante
  `https://analisi.transparenciacatalunya.cat/api/views/tasf-thgu`.
  Filtrar por estación y rango temporal; no descargar repetidamente todo el
  histórico.
- **Semántica del aire:** conservar estación, coordenadas, fecha/hora,
  contaminante, valor y unidad. Conservar nulos como ausencia. No recalcular
  categorías propias a partir de concentraciones; si se muestra ICQA, usar la
  definición oficial enlazada por la Generalitat.
- **Frecuencia del aire:** tratar el conjunto como actualización diaria con
  observaciones horarias y disponibilidad declarada hasta el día anterior.
  Mantener el umbral de frescura de la capa alineado con esa realidad, no con
  una promesa sub-horaria.
- **Tráfico canónico:** usar `TRAMS_TRAMS` para la capa de estado por Tramo:
  `https://opendata-ajuntament.barcelona.cat/data/dataset/8319c2b1-4c21-4962-9acd-6db4c5ff1148/resource/2d456eb5-4ea6-4f68-9794-2f3f1a58a933/download`.
  El recurso es texto delimitado por `#`, con
  `idTram#AAAAMMDDHHMMSS#estatActual#estatPrevist`.
- **Catálogo de tráfico:** resolver `idTram` mediante el dataset oficial
  `transit-relacio-trams`, conservando la versión del catálogo y la geometría
  publicada. `estatActual=0` significa sin datos. Mapear 1–6 a la semántica
  oficial; no inventar estados a partir de valores desconocidos.
- **Itinerarios:** conservar como fuente opcional separada para tiempos y
  tendencia:
  `https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris/resource/b253025f-e1ea-454d-83ae-b960dace1617`.
  Sus tiempos están en segundos y la previsión es a 15 minutos. No mezclar
  esos campos con el estado cualitativo sin etiquetarlos.
- **Frecuencia del tráfico:** consultar como máximo cada cinco minutos,
  validar el timestamp embebido y conservar la última instantánea válida.
- **Obras:** usar el recurso JSON actual:
  `https://opendata-ajuntament.barcelona.cat/data/dataset/fd9f355f-2160-4f89-96a1-6ece3924e3bd/resource/089bcf9e-140e-4ea3-bf93-03c6260ba0f5/download`.
  Normalizar `geometria_wgs84` a la geometría interna y conservar código,
  ubicación, Barrio/Distrito publicados, tipo, título, descripción, fechas,
  estado, promotor, constructor y URL oficial cuando existan.
- **Versionado de obras:** el esquema 2025+ JSON/CSV no se mezclará
  silenciosamente con el XML histórico anterior. Si el producto necesita
  histórico anterior a 2025, habrá parsers separados y un `schemaVersion`
  explícito.
- **Descubrimiento:** usar las fichas estables y CKAN
  `https://opendata-ajuntament.barcelona.cat/data/api/action/package_show?id=obres`
  (y los paquetes correspondientes) para confirmar el recurso vigente. No
  fabricar UUIDs ni asumir que un recurso es DataStore; solo usar
  `datastore_search` tras comprobarlo en `package_show`.
- **Metadatos de procedencia:** cada resultado conservará `source`,
  `sourceTimestamp`/`publishedAt`, `retrievedAt`, `resourceId` y
  `schemaVersion` cuando la fuente los permita.
- **Resiliencia:** aplicar timeout, los reintentos ya definidos, caché y
  fallback al último snapshot válido. Si el timestamp no avanza o falla la
  validación del esquema, marcar la capa como desactualizada/no disponible y
  registrar el fallo.
- **Configuración propuesta:** el contenido de `.scratch/air-traffic-works-research/.env.example`
  es una plantilla documental. No contiene secretos ni sustituye la
  configuración de producción.

## Testing Decisions

- Probar cada adaptador con snapshots representativos de la fuente oficial:
  JSON Socrata, `.dat` delimitado por `#`, JSON de obras y errores de esquema.
- Probar comportamiento externo: tipos normalizados, ausencia, timestamps,
  procedencia, geometrías, estados de frescura y fallback; no probar detalles
  internos del parser.
- Cubrir explícitamente `estatActual=0`, `infoDisponible=0`, valores `null`,
  timestamps inválidos, columnas Socrata cambiantes y geometrías ausentes.
- Reutilizar las pruebas de normalización y frescura existentes en
  `tests/domain.test.js`, y añadir pruebas de adaptadores sin realizar
  peticiones reales durante la suite.
- Verificar que la consulta configurada no supera la frecuencia declarada de
  cada catálogo y que los registros conservan el origen publicado frente a la
  hora de recuperación.

## Out of Scope

- No implementar todavía los adaptadores ni cambiar `server.js`, `src/domain.js`
  o la interfaz.
- No crear un mapa de terceros ni interpolar observaciones de estaciones o
  Tramos.
- No convertir el dataset diario de aire en un sistema de alarmas en tiempo
  real.
- No combinar silenciosamente tráfico cualitativo con tiempos de itinerario.
- No reconstruir el histórico XML de obras dentro del primer adaptador JSON.
- No añadir autenticación, tokens ni credenciales: las fuentes descritas no los
  requieren para esta consulta.

## Further Notes

La documentación de la fuente y el catálogo son los puntos de descubrimiento
canónicos porque la Generalitat ha migrado sistemas de difusión y Open Data
BCN puede cambiar UUID, archivo o disponibilidad de DataStore. Las direcciones,
formatos y limitaciones anteriores proceden de la investigación primaria
guardada en `research.md`.

Fuentes principales:

- Generalitat: XVPCA, ICQA, descarga de datos y conjunto Socrata `tasf-thgu`.
- Open Data BCN: `trams`, `itineraris`, `transit-relacio-trams`, `obres` y API
  de catálogo.
