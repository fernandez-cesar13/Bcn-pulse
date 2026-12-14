# 01: Plataforma pública y navegación por Barrio

**What to build:** Una aplicación pública responsive que muestre Barcelona, permita seleccionar cualquiera de los 73 Barrios oficiales y establezca el seam de ingesta y consulta que usarán las Capas posteriores.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [ ] La aplicación puede consultarse sin registro y muestra un mapa centrado en Barcelona.
- [ ] La primera visita no activa ninguna Capa de datos y las visitas posteriores recuerdan la selección local del usuario.
- [ ] Se pueden seleccionar y mostrar los 73 Barrios oficiales con sus nombres y geometrías versionadas.
- [ ] Existe una alternativa manual para seleccionar un Barrio sin conceder acceso a la ubicación.
- [ ] La ubicación del dispositivo solo se solicita tras una acción explícita y no se almacena.
- [ ] El seam público de ingesta/consulta funciona con fixtures y tiene pruebas de comportamiento.
- [ ] La aplicación distingue estados de datos disponibles, no disponibles y desactualizados sin inventar observaciones.

## Comments

Verificado el 2026-12-14. Evidencia: 6bce844 y d9eacd7; tests «expone exactamente los 73 barrios con geometría oficial versionada», «la primera visita no activa ninguna Capa» y «la solicitud de ubicación solo ocurre al pedirla…».
