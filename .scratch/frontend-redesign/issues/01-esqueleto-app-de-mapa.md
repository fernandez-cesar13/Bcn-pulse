# 01: Esqueleto de app de mapa

**What to build:** Sustituir la página larga por el layout de app de mapa: barra superior compacta, mapa a pantalla completa con panel lateral de unos 400 px en escritorio y hoja inferior con tres alturas en móvil. Se elimina la portada. `public/styles.css` se reescribe legible y por secciones, con el sistema visual A ("cartográfica clara", acento `#1f5fbf`) y fuentes del sistema. Toda la funcionalidad actual sigue funcionando dentro del nuevo layout aunque todavía conserve sus controles actuales (desplegable de barrio, casillas de capas, secciones de resumen, histórico, exportación y alertas apiladas en el panel). Los tickets siguientes los sustituyen.

**Blocked by:** —

**Status:** ready-for-agent

**Spec:** `.scratch/frontend-redesign/spec.md`: historias 1–6, 12, 40–41, 43–44; decisiones "Stack sin cambios", "Sistema visual", "CSS" y "Layout".

- [ ] Barra superior compacta con marca, selector de idioma y enlace a Metodología; no queda portada.
- [ ] Escritorio: rejilla de panel (unos 400 px) y mapa, que ocupan todo el alto disponible sin scroll de página.
- [ ] Móvil (< 768 px): panel como hoja inferior con estados `peek`, `half` y `full`, que se cambian con dos botones accesibles y arrastrando el asa.
- [ ] Panel sin barrio: mensaje de bienvenida con los tres pasos (pulsar o buscar un barrio, activar capas, consultar).
- [ ] "Usar mi ubicación" pasa a ser un botón flotante sobre el mapa y mantiene su comportamiento y textos actuales.
- [ ] `styles.css` reescrito sin minificar, con variables CSS y secciones; sin `@import` de Google Fonts ni otros recursos externos.
- [ ] Texto base de 16 px, ningún texto por debajo de 12 px; controles principales de al menos 44 px; foco visible con el acento.
- [ ] Las animaciones respetan `prefers-reduced-motion`.
- [ ] Selección de barrio, capas, resumen, histórico, exportación, alertas y reactivación siguen funcionando igual (comprobación manual en escritorio y a 390 px).
- [ ] `npm test` y `npm run typecheck` en verde.

## Notes

- Referencia visual: rama `prototype/frontend-redesign`, `.scratch/frontend-redesign/prototype/proto.css`. Es un modelo, no código para copiar: se reescribe.
- Este ticket no toca la proyección ni las interacciones del mapa (eso es el ticket 02).
