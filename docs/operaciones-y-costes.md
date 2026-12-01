# Operaciones, cuentas y costes

## Contacto y fallos

Configurar `TECHNICAL_CONTACT_EMAIL` con un buzón propiedad de la fundación y `TECHNICAL_CONTACT_WEBHOOK_URL` con el canal de aviso gestionado por la fundación. Los fallos de ingesta se registran y notifican después de tres intentos totales; el transporte de correo debe enviar rebotes permanentes al mismo contacto y pausar la Alerta. Las Alertas tienen baja individual y global con un clic.

El servidor guarda Alertas e histórico en SQLite. Por defecto usa `data/bcn-pulse.sqlite`; se puede cambiar con `SQLITE_PATH`. Para activar el envío real hay que configurar `SMTP_HOST`, `SMTP_PORT` (587 por defecto, con STARTTLS automático), `SMTP_SECURE` para SMTPS (habitualmente 465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` y `APP_URL`. Sin `SMTP_HOST`, las solicitudes no se aceptan para evitar aparentar que se ha enviado un correo.

El proveedor de hosting, el proveedor de correo y cualquier cuenta de datos deben estar registrados con correo y facturación de la fundación. El acceso de desarrollo se delega con permisos mínimos, nunca compartiendo credenciales personales.

## Presupuesto mensual estimado

| Servicio | Estimación |
|---|---:|
| Hosting de aplicación (tier gratuito/pequeño) | 0–10 € |
| Almacenamiento y copias de seguridad | 0–5 € |
| Correo transaccional (volumen inicial) | 0–8 € |
| Monitorización y dominio | 5–7 € |
| **Total esperado** | **5–30 €** |

Configurar una alerta de facturación al 80% (24 €) y otra al 100% (30 €), con el contacto técnico y la tesorería. Revisar mensualmente uso, correo, almacenamiento y logs. No activar servicios de pago sin confirmar que el total proyectado permanece por debajo de 30 €/mes.

## Lista de salida

Se documenta y firma en [`registro-de-lanzamiento.md`](registro-de-lanzamiento.md).

- [ ] Tres comparaciones manuales en momentos distintos contra las fuentes oficiales.
- [ ] Entrega de una Alerta verificada y baja individual con un clic.
- [ ] Verificación de baja global.
- [ ] Prueba en Safari móvil, Chrome móvil y las dos últimas versiones de Chrome, Safari, Firefox y Edge.
- [ ] Medición de la interacción inicial en 4G representativo: objetivo menor de tres segundos.
- [ ] Contacto técnico, alertas de coste y titularidad de cuentas confirmados.
