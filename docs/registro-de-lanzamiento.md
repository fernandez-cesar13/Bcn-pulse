# Registro de verificación de lanzamiento

Registro manual de la verificación final de BCN Pulse antes del uso público. Lo rellena la persona que verifica; el código no lo genera. Criterios de origen: spec (“Launch verification…”), `docs/metodologia.md` (Verificación manual) y la lista de salida de `docs/operaciones-y-costes.md`.

**Versión verificada (commit):** —
**Entorno (URL):** —
**Responsable:** —
**Resultado global:** pendiente  <!-- apto / apto con incidencias / no apto -->

## Cómo rellenarlo

- Una fila por Observación comparada. Copia el valor tal como lo publica la Fuente canónica y tal como lo muestra BCN Pulse, sin redondear ni convertir.
- “Hora publicada” es la de la Fuente canónica, no la de consulta. Si la fuente no publica hora, BCN Pulse debe mostrar “hora no disponible”: anótalo así.
- Resultado:
  - **coincide**: BCN Pulse muestra el valor y la hora publicados por la fuente.
  - **no disponible**: la fuente no publica esa Observación en ese momento (caída, sin datos) y BCN Pulse la muestra como desactualizada o no disponible. Es el comportamiento esperado; no abre incidencia.
  - **difiere**: cualquier otro caso, incluido que la fuente publique y BCN Pulse muestre otro valor, otra hora o “no disponible”.
- Toda fila **difiere** abre una incidencia en la sección Incidencias, con su identificador (I-1, I-2…).
- Fechas en formato `AAAA-MM-DD HH:MM` (hora de Barcelona).

## 1. Comparaciones contra las Fuentes canónicas

Tres sesiones en momentos distintos: mañana, tarde y otro día. En cada sesión, al menos una Observación por Capa.

| Capa | Fuente canónica |
|---|---|
| Bicing | [GBFS Bicing](https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/) |
| Calidad del aire | [Generalitat de Catalunya](https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/) |
| Tráfico | [Open Data Barcelona — itineraris](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris) |
| Obras | [Open Data Barcelona — obres](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres) |

### Sesión 1 — mañana

**Fecha y hora de inicio:** —
**Barrio(s) consultado(s):** —

| Capa | Identificador consultado | Valor publicado (fuente) | Hora publicada (fuente) | Valor mostrado (BCN Pulse) | Hora mostrada (BCN Pulse) | Enlace de la fuente | Resultado | Incidencia |
|---|---|---|---|---|---|---|---|---|
| Bicing | | | | | | | | |
| Calidad del aire | | | | | | | | |
| Tráfico | | | | | | | | |
| Obras | | | | | | | | |

### Sesión 2 — tarde

**Fecha y hora de inicio:** —
**Barrio(s) consultado(s):** —

| Capa | Identificador consultado | Valor publicado (fuente) | Hora publicada (fuente) | Valor mostrado (BCN Pulse) | Hora mostrada (BCN Pulse) | Enlace de la fuente | Resultado | Incidencia |
|---|---|---|---|---|---|---|---|---|
| Bicing | | | | | | | | |
| Calidad del aire | | | | | | | | |
| Tráfico | | | | | | | | |
| Obras | | | | | | | | |

### Sesión 3 — otro día

**Fecha y hora de inicio:** —
**Barrio(s) consultado(s):** —

| Capa | Identificador consultado | Valor publicado (fuente) | Hora publicada (fuente) | Valor mostrado (BCN Pulse) | Hora mostrada (BCN Pulse) | Enlace de la fuente | Resultado | Incidencia |
|---|---|---|---|---|---|---|---|---|
| Bicing | | | | | | | | |
| Calidad del aire | | | | | | | | |
| Tráfico | | | | | | | | |
| Obras | | | | | | | | |

Comprobaciones transversales (marca en cualquiera de las sesiones):

- [ ] Cada Observación y gráfico muestra su Procedencia (Fuente canónica y hora publicada).
- [ ] La categoría de calidad del aire coincide con la tabla ICQA documentada y no aparece categoría cuando falta valor, la unidad no coincide o el valor cae en un hueco.
- [ ] Ninguna Capa muestra valores interpolados ni una lista vacía en lugar de “no disponible”.

## 2. Alertas: entrega y baja

Requiere `SMTP_*` y `APP_URL` configurados en el entorno verificado. Usa un buzón de prueba propio; no anotes la dirección aquí.

**Fecha:** —
**Proveedor de correo usado:** —

Orden obligatorio, por cómo funciona la baja:

- El enlace “Cancelar todas las Alertas” solo llega dentro de un aviso, no en el correo de verificación.
- Al dar de baja la última Alerta de un correo, ese enlace deja de valer. Por eso hay que crear dos Alertas antes de la baja individual.
- La baja global deja el correo suprimido: ese buzón no podrá crear más Alertas. Hazla la última.

Para no depender de que el aire empeore durante la ventana de verificación, usa la Condición **Obra nueva** en Barrios con obras frecuentes. Solo se envía un aviso al día por Alerta.

| Paso | Esperado | Fecha y hora | Resultado | Incidencia |
|---|---|---|---|---|
| Crear Alerta A (Barrio y Condición) | Se envía un correo de verificación; sin SMTP la solicitud se rechaza | | | |
| Crear Alerta B con el mismo correo (otro Barrio o Condición) | Se envía su correo de verificación | | | |
| Abrir los enlaces de verificación de A y B | Las dos Alertas quedan activas | | | |
| Esperar a que se cumpla la Condición de A | Llega el aviso con enlaces “Baja de esta Alerta” y “Cancelar todas las Alertas” | | | |
| Revisar el aviso recibido | No está en spam; muestra Barrio, hecho detectado, hora publicada y Fuente canónica | | | |
| Baja individual (`/unsubscribe`) con el enlace del aviso de A | A deja de enviarse; B sigue activa | | | |
| Baja global (`/unsubscribe-all`) con el enlace “Cancelar todas las Alertas” del mismo aviso | B deja de estar activa; ninguna Alerta del correo sigue activa | | | |
| Repetir un enlace de baja ya usado | Respuesta sin error de servidor y sin mostrar el token | | | |

- [ ] Entrega de una Alerta verificada.
- [ ] Baja individual con un clic verificada.
- [ ] Baja global verificada.

## 3. Uso en móvil representativo

Objetivo: interacción inicial usable en menos de 3 s en un móvil de gama media sobre 4G.

| Dispositivo y SO | Navegador y versión | Red | Fecha | Tiempo hasta interacción | Resultado | Incidencia |
|---|---|---|---|---|---|---|
| | Safari móvil | 4G | | | | |
| | Chrome móvil | 4G | | | | |

En cada móvil:

- [ ] Seleccionar un Barrio y ver su Resumen de barrio.
- [ ] Activar y desactivar Capas; la selección se conserva al recargar.
- [ ] Centrar el mapa con la ubicación y ver el Barrio identificado.
- [ ] Ver un histórico y exportar el gráfico filtrado como imagen y CSV.
- [ ] Cambiar entre Catalán y Castellano; la elección se conserva.
- [ ] Texto legible y controles pulsables sin zoom.

Escritorio (obligatorio según la lista de salida; dos últimas versiones de cada navegador):

| Navegador | Versiones probadas | Fecha | Resultado | Incidencia |
|---|---|---|---|---|
| Chrome | | | | |
| Safari | | | | |
| Firefox | | | | |
| Edge | | | | |

## 4. Incidencias

> **Nota previa (no es resultado de esta verificación):** los rebotes permanentes no pausan la Alerta en producción: `recordPermanentBounce` existe en `src/alerts.js`, pero nada lo llama. Esto contradice el **ADR 0003** (“Los rebotes permanentes pausan la alerta hasta una confirmación explícita”) y `docs/operaciones-y-costes.md`. Está pendiente en el ticket 20 (needs-info). Decide si lo registras como incidencia y con qué gravedad.

| ID | Fecha | Sección | Descripción | Gravedad | Decisión | Ticket |
|---|---|---|---|---|---|---|
| | | | | | | |

Gravedad: **bloqueante** (impide lanzar), **mayor** (se lanza con mitigación documentada), **menor**.

## 5. Estimación de infraestructura (< 30 €/mes)

Rellenar con los proveedores elegidos y sus precios del día de la verificación. Referencia: `docs/operaciones-y-costes.md`.

**Fecha de consulta de precios:** —

| Servicio | Proveedor y plan | Coste mensual estimado | Enlace a la página de precios |
|---|---|---:|---|
| Hosting de aplicación | | | |
| Almacenamiento y copias de seguridad (SQLite) | | | |
| Correo transaccional | | | |
| Monitorización | | | |
| Dominio (prorrateado mensual) | | | |
| **Total** | | **—** | |

- [ ] Total inferior a 30 €/mes.
- [ ] Alertas de facturación al 80 % (24 €) y al 100 % (30 €) configuradas.
- [ ] Cuentas de hosting, correo y proveedores a nombre de la fundación.
- [ ] Contacto técnico (`TECHNICAL_CONTACT_EMAIL`, `TECHNICAL_CONTACT_WEBHOOK_URL`) confirmado.

## Firma

**Verificado por:** —
**Fecha de cierre:** —
**Decisión de lanzamiento:** —
