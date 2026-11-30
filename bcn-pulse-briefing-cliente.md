# BCN Pulse · Reunión de briefing con cliente

> **Transcripción simulada** de una videollamada (documento ficticio para portfolio).
> **Fecha:** martes, 1 de diciembre de 2026 · **Duración:** 47 min
> **Asistentes:**
> - **César Fernández**, desarrollador
> - **Laura Vidal**, responsable de proyectos de innovación de *Fundació Ciutat Oberta* (cliente ficticio)

---

## Transcripción

**Laura:** Hola, César, ¿me oyes bien? Perdona los dos minutos, venía de otra reunión.

**César:** Te oigo perfecto, sin problema. ¿Qué tal? Antes de empezar: ¿te importa que grabe la llamada para luego sacar los requisitos? No la comparto con nadie.

**Laura:** Claro, adelante. Bueno, te cuento un poco de contexto. Somos una fundación pequeña que trabaja en participación ciudadana. Muchas veces los vecinos se quejan de cosas como "en mi barrio el aire está fatal" o "nunca hay bicis en mi estación", pero no tienen datos para respaldarlo. El Ayuntamiento publica muchísimos datos abiertos, pero están dispersos y no los entiende nadie.

**César:** Vale. O sea, la idea es juntar todo eso en un sitio que entienda cualquiera.

**Laura:** Exacto. Lo que tengo en la cabeza es un mapa de Barcelona donde puedas activar y desactivar capas: el Bicing, la calidad del aire, el tráfico y las obras. Y que puedas mirar tu barrio y ver cómo está ahora y cómo ha estado en el pasado.

**César:** Perfecto. Vamos por partes, que cada capa tiene sus cosas. Empezando por el Bicing: ¿qué te interesa ver? ¿Bicis disponibles por estación, anclajes libres, las dos cosas?

**Laura:** Las dos. Y si se puede distinguir entre bici mecánica y eléctrica, mejor, porque la gente pregunta mucho por las eléctricas.

**César:** Eso viene en los datos públicos del Bicing, así que sí. Los datos se actualizan cada pocos minutos. ¿Necesitas que el mapa sea en tiempo real, al segundo, o te vale con refrescar cada cinco minutos, por ejemplo?

**Laura:** Uy, con cinco minutos de sobra. No es una app para coger la bici, es más para ver tendencias.

**César:** Genial, eso simplifica bastante. ¿Y calidad del aire?

**Laura:** Ahí lo importante es que se entienda. Si pones "NO2: 43 µg/m³", la gente no sabe si eso es bueno o malo. Quiero algo tipo semáforo: buena, regular, mala.

**César:** Entendido. Hay unos umbrales oficiales del índice de calidad del aire que podemos usar para que no nos lo inventemos. Una duda: las estaciones de medición son pocas, unas diez o doce en toda la ciudad. ¿Te parece bien mostrarlas como puntos, o esperas que todo el mapa salga coloreado?

**Laura:** Hmm... yo había imaginado el mapa coloreado, pero si solo hay doce estaciones...

**César:** Se puede interpolar, pero entonces estaríamos mostrando valores que nadie ha medido, y si alguien lo usa para quejarse al Ayuntamiento, puede ser un problema.

**Laura:** No, no, tienes razón. Prefiero que sea honesto. Puntos, y como mucho una zona alrededor que indique que esa estación es la más cercana.

**César:** Perfecto, lo apunto. Que nada parezca un dato medido si no lo es.

**Laura:** Eso, eso es importante para nosotros. Somos una fundación, la credibilidad es lo que tenemos.

**César:** Tráfico. ¿Qué tienes en mente?

**Laura:** Pues el estado de las vías principales: fluido, denso, congestionado, cortado. Lo típico de los mapas de tráfico, pero sin necesidad de que sea Google Maps, ¿eh?

**César:** Ya. El Ayuntamiento publica el estado de los tramos principales, no de todas las calles. ¿Te vale con eso?

**Laura:** Sí, sí, con las vías principales está bien.

**César:** Y obras. ¿Qué quieres saber de cada obra?

**Laura:** Dónde está, qué es, cuándo empieza y cuándo acaba. Y si afecta a la calzada, a la acera o a las dos cosas, si viene ese dato.

**César:** Vale. Eso depende mucho de lo que publiquen; puede que algunas obras no tengan fecha de fin, por ejemplo. ¿Cómo prefieres que lo mostremos cuando falte un dato?

**Laura:** Pues que ponga "sin fecha de fin publicada" o algo así. Que no se invente nada.

**César:** Perfecto. Siguiente punto, los históricos, que es lo que más trabajo da. ¿Cuánto tiempo hacia atrás quieres poder consultar?

**Laura:** Uf... ¿qué es razonable? Mi sueño sería años.

**César:** Te soy sincero: algunas fuentes no ofrecen histórico, solo el dato actual. Para esas, el histórico empezaría el día que pongamos el sistema en marcha y lo iríamos guardando nosotros. Para calidad del aire sí hay histórico publicado de años anteriores.

**Laura:** Vale, entonces: lo que haya histórico publicado, cargarlo, y lo demás, a partir del lanzamiento.

**César:** Eso es. ¿Y cómo te imaginas consultar el histórico? ¿Un gráfico por barrio, una barra de tiempo en el mapa...?

**Laura:** Las dos cosas, si puede ser. Un gráfico cuando pinchas un barrio, con la evolución, y lo de la barra de tiempo me encanta, para ver el mapa "como estaba" un día concreto.

**César:** La barra de tiempo es más compleja. Te propongo que el gráfico por barrio entre en la primera versión y la barra de tiempo en una segunda fase. ¿Te parece?

**Laura:** Me parece bien. Mientras quede en el plan, sin problema.

**César:** Has dicho "barrio" varias veces. Barcelona tiene 10 distritos y 73 barrios oficiales. ¿Trabajamos a nivel de barrio?

**Laura:** Sí, barrio. Distrito es demasiado grande; en el Eixample, por ejemplo, la Dreta y Sant Antoni no tienen nada que ver.

**César:** Perfecto, 73 barrios. Ahora las alertas. ¿Qué es una alerta para ti?

**Laura:** Que yo pueda decir: "avísame cuando la calidad del aire en Gràcia sea mala" o "avísame si abren una obra nueva en mi barrio".

**César:** ¿Por qué canal? ¿Correo, notificación en el navegador, Telegram...?

**Laura:** Correo, para empezar. Telegram estaría guay, pero no es prioritario.

**César:** Vale, correo en la primera versión. Eso implica que el usuario tiene que registrarse de alguna forma, al menos con su correo. ¿Te parece bien?

**Laura:** Sí, pero lo mínimo. Nada de pedir nombre, teléfono ni nada. Solo correo, y que pueda darse de baja con un clic.

**César:** Perfecto, y eso además encaja con la protección de datos. Otra cosa: ¿cuántas alertas como máximo? Si la calidad del aire sube y baja diez veces en un día, no queremos mandar diez correos.

**Laura:** No, por favor. Como mucho uno al día por alerta, o algo así.

**César:** Lo apunto: un máximo de un aviso al día por cada alerta configurada.

**Laura:** Una pregunta: ¿esto se verá bien en el móvil? Porque la mayoría de la gente lo va a abrir desde el móvil.

**César:** Sí, lo diseñaríamos pensando primero en el móvil. ¿En qué idiomas?

**Laura:** Catalán y castellano, sí o sí. Inglés sería un plus.

**César:** Catalán y castellano en la primera versión, y dejamos preparado el inglés para añadirlo fácilmente. ¿Accesibilidad? Por ejemplo, que el semáforo de colores también se entienda si alguien no distingue bien los colores.

**Laura:** Ah, mira, eso no lo había pensado, pero sí, totalmente. Que no dependa solo del color.

**César:** Perfecto, iconos y texto además del color. Una cosa más técnica: ¿tenéis servidor o algo donde alojarlo, o lo gestiono yo?

**Laura:** No tenemos nada. Y el presupuesto de mantenimiento es bajo, eso que quede claro. No podemos pagar 200 euros al mes de servidores.

**César:** Entendido. Buscaré una solución con coste de mantenimiento bajo; te paso una estimación antes de decidir nada. ¿Sería aceptable algo por debajo de unos 30 euros al mes?

**Laura:** Sí, eso sí.

**César:** Y una pregunta importante: ¿necesitáis que los datos se puedan descargar? Por ejemplo, un vecino que quiere llevar un gráfico a una reunión con el distrito.

**Laura:** ¡Sí! Muy buena idea. Descargar el gráfico como imagen y los datos en CSV o Excel.

**César:** Vale. ¿Hay alguna fecha límite?

**Laura:** Nos gustaría presentarlo en una jornada que hacemos en marzo. No hace falta que esté todo, pero sí que se pueda enseñar algo que funcione: el mapa con las capas y los gráficos por barrio.

**César:** Bien. Entonces para marzo: mapa con las cuatro capas, gráfico por barrio y alertas por correo. La barra de tiempo, Telegram e inglés, para después. ¿Lo ves así?

**Laura:** Perfecto, así lo veo.

**César:** Último tema: ¿cómo sabremos que funciona bien? Para cerrar la entrega, me gustaría que acordáramos cómo lo vais a probar.

**Laura:** Pues... ¿que lo usemos unos días y no falle?

**César:** Te propongo algo más concreto: que comparemos lo que muestra el mapa con las fuentes oficiales en varios momentos y que coincida, que la página cargue rápido en el móvil y que las alertas lleguen. Te mando la lista y la revisamos.

**Laura:** Me parece genial. Eso me ayuda también a explicárselo al patronato.

**César:** Pues ya está. Te mando en un par de días un documento con los requisitos y una primera propuesta de cómo lo dividiríamos. Si ves algo que no cuadra, me lo dices.

**Laura:** Genial, César. Muchas gracias, ha sido muy útil.

**César:** A ti. ¡Hablamos!

---

## Requisitos extraídos

### Funcionalidades (primera versión, para la jornada de marzo)

1. **Mapa interactivo de Barcelona** con capas que se activan y desactivan de forma independiente.
2. **Capa de Bicing:** bicis mecánicas, bicis eléctricas y anclajes libres por estación, refrescado como mínimo cada 5 minutos.
3. **Capa de calidad del aire:** estaciones oficiales como puntos, con estado tipo semáforo (buena / regular / mala) basado en umbrales oficiales del índice de calidad del aire.
4. **Capa de tráfico:** estado de los tramos principales publicados (fluido, denso, congestionado, cortado).
5. **Capa de obras:** ubicación, descripción, fecha de inicio y de fin, y afectación (calzada, acera o ambas) cuando el dato exista.
6. **Vista por barrio:** al seleccionar uno de los 73 barrios oficiales, se muestra un resumen y un gráfico con la evolución histórica.
7. **Histórico:** carga del histórico publicado donde exista (por ejemplo, calidad del aire) y almacenamiento propio desde el lanzamiento para las fuentes sin histórico.
8. **Alertas por correo** configurables por barrio y tipo (por ejemplo, "calidad del aire mala en Gràcia", "nueva obra en mi barrio").
9. **Exportación:** descarga de gráficos como imagen y de datos en CSV/Excel.
10. **Idiomas:** catalán y castellano.

### Segunda fase (fuera del alcance de marzo)

- Barra de tiempo para ver el mapa tal como estaba en una fecha pasada.
- Alertas por Telegram.
- Versión en inglés (la estructura de traducciones queda preparada desde la primera versión).

### Restricciones

- **Solo datos abiertos oficiales.** No se inventa ni se interpola ningún valor que parezca medido; los datos que falten se indican explícitamente (por ejemplo, "sin fecha de fin publicada").
- **Calidad del aire sin interpolación:** solo puntos de estación y, como mucho, la zona de la estación más cercana, identificada como tal.
- **Registro mínimo:** solo el correo electrónico; baja con un clic; cumplimiento de protección de datos (RGPD).
- **Máximo un aviso al día** por cada alerta configurada.
- **Diseño pensado primero para el móvil.**
- **Accesibilidad:** la información no depende solo del color (iconos y texto además del semáforo).
- **Coste de mantenimiento bajo:** objetivo inferior a 30 €/mes de infraestructura, con estimación previa aprobada por el cliente.
- **Granularidad:** barrio (73 barrios oficiales), no distrito.

### Criterios de aceptación

- [ ] Las cuatro capas se pueden activar y desactivar, y muestran datos actuales.
- [ ] En al menos tres comprobaciones en momentos distintos, los valores del mapa coinciden con las fuentes oficiales.
- [ ] Los datos de Bicing no tienen más de 5 minutos de antigüedad en condiciones normales.
- [ ] Al seleccionar cualquiera de los 73 barrios se muestra su resumen y su gráfico histórico.
- [ ] Ningún valor mostrado es inventado o interpolado; los datos ausentes aparecen indicados como tales.
- [ ] Una alerta configurada envía el correo cuando se cumple la condición y nunca más de una vez al día.
- [ ] Darse de baja de las alertas funciona con un solo clic.
- [ ] Los gráficos se descargan como imagen y los datos en CSV.
- [ ] Toda la interfaz está disponible en catalán y castellano.
- [ ] La página carga y se usa con fluidez en un móvil de gama media.
- [ ] El semáforo de calidad del aire se entiende sin depender del color.
- [ ] El coste mensual estimado de infraestructura es inferior a 30 €.
