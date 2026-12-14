# Open Data BCN es la fuente canónica de la calidad del aire

La Capa de calidad del aire toma sus datos del conjunto horario `qualitat-aire-detall-bcn` de Open Data BCN, y no del conjunto `tasf-thgu` de la Generalitat que fijaba la especificación de fuentes. Las estaciones son las mismas, pero el conjunto de la Generalitat se actualiza una vez al día: el 14-12-2026 su última lectura tenía tres días, mientras que la de Open Data BCN tenía algo más de una hora. Con la primera, la Capa estaría siempre desactualizada y la **Alerta** de aire malo, que solo se evalúa con datos recientes, no saltaría nunca.

## Consequences

- La categoría se sigue calculando con la tabla ICQA de la Generalitat. Open Data BCN no publica ninguna.
- Solo cuentan las horas que la fuente marca como validadas (`V`).
- Un dato del aire pasa a desactualizado a las tres horas, no a la hora: la fuente publica cada lectura con algo más de una hora de retraso.
- Ese límite se aplica también a cada estación: si la Capa está al día pero la lectura de una estación supera las tres horas, la estación aparece sin datos y no activa Alertas.
- El servidor descarga el conjunto como mucho cada diez minutos, aunque haya más visitas.
- La fuente no publica cuándo difunde cada lectura. Como hora publicada se muestra la hora de la propia lectura.
- Las horas del conjunto no indican zona. Se interpretan como hora de Barcelona, que es lo que encaja con su momento de publicación en invierno; falta confirmarlo en horario de verano. La hora repetida al atrasar el reloj es ambigua en la fuente y se toma la segunda.
- Los nombres y posiciones de las estaciones están versionados en `src/fixtures/air-stations.js`. Una estación nueva no aparece hasta añadirla ahí.
- `AIR_QUALITY_API_URL` permite usar otra fuente: ese mismo CSV, o JSON como el de la Generalitat.
