# 08: Alertas por correo

**What to build:** Registro mínimo y sistema de Alertas por correo para mala calidad del aire y Obras nuevas, con verificación, límite diario, deduplicación y baja controlada.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio; 03 — Capa de calidad del aire; 05 — Capa de obras actuales

**Status:** resolved

- [ ] Solo se solicita el correo electrónico para crear una Alerta.
- [ ] El correo debe confirmarse mediante un enlace de un solo uso y con caducidad.
- [ ] El sistema no revela si un correo ya está registrado.
- [ ] Se puede crear una Alerta de calidad del aire mala para un Barrio.
- [ ] Se puede crear una Alerta de Obra nueva para un Barrio.
- [ ] Cada Alerta representa una única Condición y un único Barrio.
- [ ] Una Alerta envía como máximo un correo diario en Europe/Madrid.
- [ ] Una Condición puede volver a notificar después de recuperarse y activarse de nuevo.
- [ ] La detección usa identificadores estables de obra y no duplica avisos por desapariciones temporales.
- [ ] El correo incluye Barrio, hecho detectado, hora publicada, enlace a BCN Pulse y enlace a la Fuente canónica.
- [ ] El correo ofrece baja de la Alerta concreta y una acción separada para cancelar todas.
- [ ] Un rebote permanente pausa la Alerta y requiere confirmación explícita para reactivarla.
- [ ] La baja elimina los datos activos de suscripción salvo el mínimo registro de supresión necesario.

## Comments

Verificado el 2026-12-14. Evidencia: 15abf89, b9ebb9c, 5a2d732 y 657e971; `tests/alerts.test.js`. La pausa por rebote existe y tiene test, pero nada la activa en producción: eso es el ticket 20. El envío real se comprueba en el 19.
