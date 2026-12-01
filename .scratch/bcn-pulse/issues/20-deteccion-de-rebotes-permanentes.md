# 20: Detección de rebotes permanentes

**What to build:** Conectar los rebotes permanentes que informa el transporte de correo con la pausa de la Alerta correspondiente, para que ninguna Alerta siga enviando a un correo que ya no existe. Hoy `recordPermanentBounce` existe en el servicio de Alertas, pero nada en producción lo llama.

**Blocked by:** 18 — Reactivación de Alertas pausadas

**Status:** needs-info

**Pendiente de Cesar:** elegir cómo llega el rebote (webhook del proveedor SMTP, buzón de rebotes o DSN), porque decide el adaptador y si hace falta un secreto en `.env`.

- [ ] Un rebote permanente informado por el transporte pausa solo la Alerta cuyo aviso rebotó.
- [ ] Un rebote temporal no pausa ninguna Alerta.
- [ ] El aviso de rebote se autentica; una petición falsa no pausa Alertas.
- [ ] El contacto técnico recibe aviso del rebote, sin datos personales más allá de lo necesario.
- [ ] Las pruebas usan notificaciones de rebote reales grabadas del proveedor elegido.
