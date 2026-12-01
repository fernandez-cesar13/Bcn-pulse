# 17: Persistencia de Capas activas

**What to build:** La aplicación debe iniciar sin ninguna Capa activa y recordar la selección de Capas de la persona usuaria en visitas posteriores.

**Blocked by:** 01 — Plataforma pública y navegación por Barrio

**Status:** resolved

- [x] La primera visita no activa ninguna Capa de datos.
- [x] Cada Capa se puede activar y desactivar independientemente.
- [x] La selección de Capas se conserva entre visitas en el navegador.
- [x] Una selección inválida o corrupta vuelve a un estado seguro sin Capas activas.
- [x] Las pruebas cubren primera visita, persistencia y recuperación.

## Answer

La selección de Capas vive en el navegador, no en el servidor. La primera visita no activa ninguna Capa. Cada control activa o desactiva solo la suya, y una visita posterior recupera esa selección. Una selección inválida o corrupta se sustituye por ninguna Capa activa. Las pruebas cubren esos tres casos en el control que usa la página.
