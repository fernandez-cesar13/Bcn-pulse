# Investigación: calidad del aire, tráfico y obras en Barcelona

**Fecha de consulta:** 30-11-2026
**Alcance:** fuentes primarias oficiales de la Generalitat de Catalunya (calidad del aire) y Open Data BCN (tráfico y obras). No se ha programado ninguna integración.

## Resumen ejecutivo para una app

- **Calidad del aire:** la fuente reutilizable más clara es el conjunto Socrata de la Generalitat, con datos horarios de estaciones automáticas y disponibilidad hasta el día anterior; el catálogo declara actualización diaria. Para una app conviene consultar el API Socrata, cachear resultados y mostrar siempre la hora de la observación, la estación, la unidad y si el dato está pendiente o ausente.
- **Tráfico:** Open Data BCN publica dos recursos en tiempo real como ficheros delimitados `.dat`: `TRAMS_TRAMS` (estado cualitativo por tramo y previsión a 15 minutos) e `ITINERARIS_ITINERARIS` (tiempos actual/previsto y tendencia). La página de catálogo indica frecuencia de cinco minutos. No son respuestas JSON documentadas: hay que descargar y parsear el formato publicado.
- **Obras:** el recurso actual es JSON y CSV (`obres_espai_public`), georreferenciado, con actualización diaria desde el 11-03-2025. El esquema actual (2025+) no es compatible con el XML histórico anterior: la app debe versionar el parser y consumir el recurso enlazado desde la ficha del dataset, no construir URLs por nombre.
- **Arquitectura recomendada:** usar un adaptador por proveedor/dataset, conservar `sourceTimestamp`, `retrievedAt`, versión de esquema y URL de recurso; aplicar backoff, caché y fallback al último dato válido. Los identificadores UUID de recursos y los formatos pueden cambiar aunque la URL de la ficha sea estable.

## 1. Generalitat: calidad del aire (XVPCA)

### Fuente, dirección y cobertura

La Generalitat describe la XVPCA como la red de vigilancia y previsión de la contaminación atmosférica y explica que el ICQA se calcula a partir de las estaciones automáticas. Los contaminantes que pueden intervenir incluyen NO₂, PM10, PM2,5, O₃, SO₂, CO, benceno y H₂S, según disponibilidad en cada estación.

- [XVPCA — Generalitat](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/xarxa_de_vigilancia_i_previsio_de_la_contaminacio_atmosferica_xvpca)
- [ICQA — Generalitat](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/icqa)
- [Descarga de datos — Generalitat](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/vols-saber-que-respires/descarrega-de-dades/index.html)
- [Conjunto oficial: calidad del aire en puntos automáticos (Portal de datos abiertos de Catalunya)](https://analisi.transparenciacatalunya.cat/Medi-Ambient/Qualitat-de-l-aire-als-punts-de-mesurament-autom-t/tasf-thgu)

El catálogo oficial indica que el conjunto contiene datos **horarios**, desde 1991 hasta el día anterior a la fecha de consulta, junto con concentración, coordenadas de la estación, nombre y tipo de estación, unidades y fecha. También declara que el dataset se actualiza **diariamente**. La descarga filtrada y la presentación divulgativa de “datos actualizados hora a hora” no deben confundirse: para una app hay que respetar el `data`/timestamp real de cada registro y no prometer latencia sub-horaria.

### API, formato y parámetros

El identificador Socrata del conjunto es `tasf-thgu`. La dirección de consulta de datos es:

```text
https://analisi.transparenciacatalunya.cat/resource/tasf-thgu.json
```

La API del portal Socrata admite respuestas JSON/CSV y consultas SoQL mediante parámetros URL. Parámetros útiles (la sintaxis es la del API del portal):

- `$select`: seleccionar columnas o expresiones.
- `$where`: filtrar por estación, contaminante o rango temporal.
- `$order`: ordenar; usarlo junto con `$limit`/`$offset`.
- `$limit` y `$offset`: paginar.
- `$q`: búsqueda textual cuando sea adecuada.

Ejemplo de forma (los nombres exactos de columnas deben descubrirse en los metadatos actuales del dataset antes de fijar la consulta):

```text
https://analisi.transparenciacatalunya.cat/resource/tasf-thgu.json?$limit=5000&$order=data
```

Los metadatos/columnas pueden inspeccionarse en:

```text
https://analisi.transparenciacatalunya.cat/api/views/tasf-thgu
```

### Frecuencia, limitaciones y adaptación

- **Frecuencia declarada:** diaria para el conjunto; cada observación es horaria.
- **Retardo esperado:** el catálogo dice “hasta el día anterior”; no usarlo como feed de alarma instantánea.
- **Mediciones heterogéneas:** no todas las estaciones miden todos los contaminantes. La unidad y el contaminante deben viajar con el valor.
- **Calidad semántica:** distinguir `null`/sin dato de cero; guardar estación y coordenadas del registro, no inferir cercanía solo por nombre.
- **Consultas:** no se encontró en la ficha una cuota pública específica para este dataset. Evitar descargar el histórico completo repetidamente: filtrar por tiempo/estación, paginar y cachear.
- **ICQA:** si se muestra una categoría agregada, preferir la definición/categoría oficial de la Generalitat o enlazar al ICQA; no recalcular una escala propia a partir de concentraciones sin documentar el método.

### Advertencia de estabilidad

La Generalitat ha migrado sistemas de difusión (la antigua dirección `dtes.gencat.cat/icqa` informa que ya no está disponible). Por tanto, tratar la ficha oficial y el catálogo Socrata como puntos de descubrimiento. No fijar una URL interna de descarga de la web ni asumir que los nombres de columnas permanecerán idénticos: validar metadatos y detectar cambios de esquema.

## 2. Open Data BCN: tráfico

### 2.1 Estado cualitativo por tramos (`TRAMS_TRAMS`)

- [Ficha oficial del dataset](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams)
- [Recurso en tiempo real (ficha/recurso)](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams/resource/2d456eb5-4ea6-4f68-9794-2f3f1a58a933)
- [Descarga del recurso actual](https://opendata-ajuntament.barcelona.cat/data/dataset/8319c2b1-4c21-4962-9acd-6db4c5ff1148/resource/2d456eb5-4ea6-4f68-9794-2f3f1a58a933/download)

La ficha define el recurso en tiempo real como texto delimitado por `#`, con estructura:

```text
idTram#AAAAMMDDHHMMSS#estatActual#estatPrevist
```

`estatActual` y `estatPrevist` usan: `0` sin datos, `1` muy fluido, `2` fluido, `3` denso, `4` muy denso, `5` congestión y `6` cortado. El tramo debe resolverse contra [Relació de trams de la via pública](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/transit-relacio-trams), que aporta código, descripción y coordenadas.

La ficha explica que los niveles son cualitativos, sin unidades, derivados de sensores y umbrales específicos de cada estación. Publica históricos mensuales en CSV desde octubre de 2017; la previsualización histórica no se habilita hasta terminar el mes. La frecuencia de actualización del catálogo es **cinco minutos**.

**Adaptación:** descargar el recurso completo como snapshot cada cinco minutos (o con margen), verificar el timestamp embebido y conservar la última instantánea válida. No interpretar `estatActual=0` como tráfico fluido: significa dato no disponible.

### 2.2 Tiempos de itinerario (`ITINERARIS_ITINERARIS`)

- [Ficha oficial del dataset](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris)
- [Recurso en tiempo real](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris/resource/b253025f-e1ea-454d-83ae-b960dace1617)
- [Recurso CSV histórico de ejemplo](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris/resource/72282f9b-7466-4475-9564-3a4ea3e4d404)

El recurso en tiempo real también es texto delimitado por `#`:

```text
idTram#infoDisponible#AAAAMMDDHHMMSS#tempsActual#tempsPrevist#tempsRecorregutFutur#factorReferenciaActual#tendencia
```

Los tiempos actual y previsto se expresan en segundos. `infoDisponible` vale `0`/`1`; los tres indicadores finales usan valores `-1/0/1/2` según la definición de la ficha. La previsión a 15 minutos se calcula con la situación actual y el comportamiento histórico del mismo periodo; por ello debe presentarse como previsión, no como garantía.

También aquí la frecuencia declarada es **cinco minutos**, con históricos mensuales CSV desde noviembre de 2017. La ficha documenta huecos por incidencias (por ejemplo, marzo–noviembre de 2023) y meses interrumpidos por COVID.

**Adaptación:** normalizar los campos a tipos numéricos, conservar `infoDisponible`, no convertir `-1` en cero, y mostrar “sin datos” cuando corresponda. Para rutas, combinar el identificador de tramo con el catálogo de tramos y guardar la versión de ese catálogo.

### API, formatos y límites de Open Data BCN

Open Data BCN documenta una API CKAN para descubrir datasets y recursos:

- [API de catálogo](https://opendata-ajuntament.barcelona.cat/en/api-cataleg)
- [Guía de desarrolladores](https://opendata-ajuntament.barcelona.cat/en/desenvolupadors)
- Base declarada: `https://opendata-ajuntament.barcelona.cat/data/api/`

Para descubrir recursos de forma estable, consultar el catálogo y tomar el `resource_id`/URL que esté publicado en ese momento; no fabricar UUIDs. La API CKAN de consulta DataStore (`datastore_search`) solo es aplicable cuando la ficha marca el recurso como DataStore; los recursos de tráfico descritos arriba son descargas `.dat`/CSV y deben tratarse como archivos, no suponerse JSON/DataStore.

No se identifica en las fichas una cuota o límite de peticiones público específico. Aplicar límite propio, caché, reintentos con backoff y no hacer polling más frecuente que la actualización declarada.

## 3. Open Data BCN: obras en el espacio público

- [Ficha oficial del dataset](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres)
- [Recurso JSON actual](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres/resource/089bcf9e-140e-4ea3-bf93-03c6260ba0f5)
- [Descarga JSON actual](https://opendata-ajuntament.barcelona.cat/data/dataset/fd9f355f-2160-4f89-96a1-6ece3924e3bd/resource/089bcf9e-140e-4ea3-bf93-03c6260ba0f5/download)
- [Recurso CSV actual](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres/resource/4e6b3bfe-2f47-4d35-aa7d-3e4bcc930cea)

La ficha describe obras con impacto en el espacio público, cada una georreferenciada y con ficha propia. Desde el **11-03-2025** la publicación vuelve a tener actualización **diaria** tras la pausa provocada por el sistema GIAT. La ficha marca frecuencia diaria, licencia CC BY 4.0, geolocalización y API CKAN disponible sin token.

### Esquema actual y formatos

En los datos 2025+ aparecen, entre otros:

`codi`, `ubicacio`, códigos/nombres de distrito y barrio, `tipusobra`, presupuestos de licitación/adjudicación, `data_inici`, `data_fi`, `promotor`, `constructor`, `estat`, `titol`, `descripcio`, `url_web_obres`, `geometria_etrs89` y `geometria_wgs84`.

Para una app, preferir JSON o CSV actual y normalizar geometría a WGS84/GeoJSON internamente. La dirección (`ubicacio`) es texto; la geometría es la fuente apropiada para mapa y proximidad.

### Históricos y limitaciones

Los históricos anteriores a 2025 son XML y usan otra estructura (`OBRES`, idiomas, `card`, `address`, `geo`, fases y afectaciones). Los históricos 2025+ se publican como copias trimestrales, mientras que el recurso principal se actualiza diariamente. La ficha advierte que hubo interrupción entre 14-03-2022 y la reanudación del nuevo sistema.

**Adaptación:** mantener dos parsers/versiones de esquema si se necesita histórico; no mezclar sin etiquetar datos de XML antiguo con el modelo 2025+. Para el mapa, comprobar que la geometría exista y mostrar la fecha de recuperación, el estado y `data_fi` cuando estén disponibles.

### API, parámetros y descubrimiento

La ficha marca **API CKAN disponible** y **token no requerido**. El patrón documentado por el portal es:

```text
https://opendata-ajuntament.barcelona.cat/data/api/action/package_show?id=obres
https://opendata-ajuntament.barcelona.cat/data/api/action/datastore_search?resource_id=<UUID>&limit=100
```

El segundo endpoint solo debe usarse después de comprobar en `package_show` que el recurso concreto tiene DataStore activo. Para descarga directa, usar la URL `download` publicada por la ficha.

No hay un límite de tasa específico declarado en la ficha. Aplicar paginación (`limit`/`offset` cuando sea DataStore), caché local, backoff y validación de `Content-Type`/esquema. El portal puede cambiar el recurso principal, el UUID, los nombres de archivo o la disponibilidad de DataStore.

## 4. Riesgos y checklist de integración

1. **Descubrimiento en cada despliegue:** resolver `package_show`/ficha y guardar la URL de recurso; no depender de URLs internas o de nombres mensuales.
2. **Versionado:** registrar `schemaVersion`, `resourceId`, `retrievedAt` y hash/timestamp del snapshot.
3. **Datos obsoletos:** mostrar “actualizado a…” y un estado de frescura; nunca rellenar silenciosamente un hueco con cero.
4. **Resiliencia:** timeout, reintentos con backoff, caché y fallback al último snapshot válido; alertar si el timestamp no avanza.
5. **Cambios de formato:** validar delimitador `#`, columnas, JSON/CSV/XML y geometrías; fallar de forma visible ante un esquema desconocido.
6. **Semántica:** distinguir ausencia (`0`/`infoDisponible=0`/`null`) de un valor físico; conservar unidades y escala.
7. **Licencia:** atribuir Generalitat/Ajuntament y respetar CC BY 4.0 según las fichas.

## Fuentes primarias consultadas

- Generalitat, [ICQA](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/icqa)
- Generalitat, [XVPCA](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/avaluacio/xarxa_de_vigilancia_i_previsio_de_la_contaminacio_atmosferica_xvpca)
- Generalitat, [descarga de datos de calidad del aire](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/vols-saber-que-respires/descarrega-de-dades/index.html)
- Portal de datos abiertos Catalunya, [dataset automático XVPCA `tasf-thgu`](https://analisi.transparenciacatalunya.cat/Medi-Ambient/Qualitat-de-l-aire-als-punts-de-mesurament-autom-t/tasf-thgu)
- Open Data BCN, [desarrolladores/API](https://opendata-ajuntament.barcelona.cat/en/desenvolupadors)
- Open Data BCN, [tráfico por tramos](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams)
- Open Data BCN, [itinerarios y tiempos](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris)
- Open Data BCN, [relación de tramos](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/transit-relacio-trams)
- Open Data BCN, [obras en espacio público](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres)
