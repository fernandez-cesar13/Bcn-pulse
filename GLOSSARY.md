# BCN Pulse

Vocabulario compartido para consultar y explicar datos abiertos de Barcelona de forma verificable, por barrio y sin presentar estimaciones como mediciones.

## Territorio y consulta

**Barrio**:
Una de las 73 unidades territoriales oficiales de Barcelona que BCN Pulse utiliza como unidad principal de consulta.
_Evitar_: distrito, zona (cuando se refiere a un barrio oficial)

**Capa**:
Una vista independiente del mapa que representa una familia de datos oficiales: Bicing, calidad del aire, tráfico u obras.
_Evitar_: módulo, fuente (una fuente es el origen de los datos)

**Estación de medición**:
Punto oficial que registra una observación de calidad del aire. Su lectura describe la estación, no todo el **Barrio** cercano.
_Evitar_: sensor del barrio, valor del barrio

**Tramo**:
Segmento de vía principal para el que la fuente oficial publica un estado de tráfico.
_Evitar_: calle, carretera (cuando se refiere a la unidad publicada)

## Datos y observaciones

**Fuente canónica**:
Origen oficial elegido para una **Capa** cuando existen varias fuentes posibles. Sus datos tienen prioridad y no se combinan silenciosamente con otras fuentes.
_Evitar_: fuente principal (en documentación formal)

**Observación**:
Dato publicado por una **Fuente canónica** en un momento determinado, junto con su procedencia y, cuando existe, la hora publicada.
_Evitar_: estimación, medición (si el dato no fue medido directamente)

**Histórico publicado**:
Conjunto de observaciones anteriores que una **Fuente canónica** ya ofrece, frente al histórico capturado por BCN Pulse desde su lanzamiento.
_Evitar_: histórico completo, datos antiguos

**Dato desactualizado**:
Última **Observación** válida cuya antigüedad supera el umbral definido para su **Capa**. Se puede mostrar, pero nunca como dato actual sin advertencia.
_Evitar_: dato actual (cuando ha superado el umbral)

**Zona de referencia**:
Indicación visual aproximada asociada a una **Estación de medición** cercana; no representa una superficie medida ni interpolada.
_Evitar_: área contaminada, mapa de calor, cobertura medida

## Alertas

**Alerta**:
Configuración de una persona registrada que vincula una condición concreta con un **Barrio** y un tipo de **Capa** para recibir avisos por correo.
_Evitar_: notificación, suscripción (cuando se refiere a la condición configurada)

**Condición**:
Regla que determina cuándo una **Alerta** se activa, como calidad del aire mala en un barrio o aparición de una obra nueva.
_Evitar_: umbral (solo es una clase de condición)

**Obra nueva**:
Obra que aparece por primera vez con un identificador oficial que BCN Pulse no había visto antes. Las de la primera carga de cada fuente ya existían y no lo son.
_Evitar_: obra actualizada, obra reabierta (si conserva su identificador)

## Transparencia y exportación

**Procedencia**:
Información que identifica la **Fuente canónica**, la hora publicada y las limitaciones de una **Observación** o un gráfico.
_Evitar_: metadata, trazabilidad (en la interfaz pública)

**Resumen de barrio**:
Vista que reúne el estado disponible de las **Capas** para un **Barrio**, sus elementos relevantes y sus horas publicadas.
_Evitar_: dashboard, panel

**Exportación**:
Representación descargable de la vista o gráfico filtrado por la persona usuaria, en imagen o CSV y sin datos personales.
_Evitar_: informe (salvo que incluya contenido editorial adicional)
