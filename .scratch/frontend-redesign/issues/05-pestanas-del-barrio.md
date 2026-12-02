# 05: Pestañas del barrio: Ahora, Histórico, Exportar y Alertas

**What to build:** Con un barrio elegido, el panel muestra su cabecera (nombre, distrito y botón para cerrar) y cuatro pestañas ARIA. **Ahora** presenta el Resumen de barrio como una tarjeta por capa. **Histórico**, **Exportar** y **Alertas** reorganizan la interfaz existente sin cambiar sus contratos con el servidor. La reactivación de alertas pausadas va plegada dentro de Alertas.

**Blocked by:** 01 — Esqueleto de app de mapa; 04 — Capas como chips (la acción "Mostrar en el mapa" activa un chip)

**Status:** ready-for-agent

**Spec:** historias 29–32, 35 y 36; decisiones "Contenido del panel", "Pestaña Ahora", "Pestaña Histórico" (vista del barrio) y "Pestañas Exportar y Alertas".

- [ ] Cabecera del barrio con un botón para cerrar que vuelve a la vista de toda la ciudad.
- [ ] Pestañas con `role="tablist"`, `tab` y `tabpanel`, `aria-selected` y navegación con ←/→.
- [ ] Ahora: una tarjeta por capa a partir de `createNeighborhoodSummary`, con el estado (actualizado, desactualizado o no disponible, con icono y texto), el valor principal, la lista de elementos y la Procedencia con la hora publicada por la fuente. Sin agregados nuevos; los existentes, rotulados como agregados.
- [ ] Aire sin estación en el barrio: estación de referencia con su distancia exacta, etiquetada como zona de referencia y nunca como medición; el texto no pide "activar la capa" si ya está activa.
- [ ] Las tarjetas de capas inactivas ofrecen "Mostrar en el mapa", que activa el chip.
- [ ] Histórico: los gráficos del barrio con `buildNeighborhoodHistory`, con huecos visibles y sin interpolar.
- [ ] Exportar: las mismas opciones y el mismo resultado que hoy (capa, elemento, periodo, CSV e imagen).
- [ ] Alertas: formulario ligado al barrio elegido (sigue enviando `barrioId`); la reactivación va dentro de un `<details>` plegado.
- [ ] Desaparecen las secciones sueltas de alertas, resumen e histórico que hoy están fuera del panel.
- [ ] `npm test` y `npm run typecheck` en verde; comprobación manual de las cuatro pestañas en escritorio y a 390 px.

## Notes

- Usa el vocabulario del glosario: el contenido de Ahora es el "Resumen de barrio" (no "dashboard" ni "panel").
