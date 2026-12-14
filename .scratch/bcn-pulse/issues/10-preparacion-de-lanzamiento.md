# 10: Preparación de lanzamiento

**What to build:** Preparar el producto para uso público con Catalán y Castellano, accesibilidad, rendimiento, documentación de fuentes, observabilidad, costes y verificación contra datos oficiales.

**Blocked by:** 06 — Resumen de Barrio; 07 — Históricos por Barrio; 08 — Alertas por correo; 09 — Exportaciones

**Status:** ready-for-agent

- [ ] Toda la interfaz está disponible en Catalán y Castellano.
- [ ] El idioma inicial sigue el navegador para Catalán o Castellano y usa Castellano como fallback.
- [ ] La elección manual de idioma se conserva entre visitas.
- [ ] La interfaz cumple los criterios acordados de WCAG 2.2 AA: teclado, foco, contraste, etiquetas semánticas y comunicación sin depender del color.
- [ ] La aplicación funciona en Safari móvil, Chrome móvil y las dos últimas versiones de Chrome, Safari, Firefox y Edge.
- [ ] La interacción inicial es usable en menos de tres segundos en un móvil de gama media sobre 4G representativo.
- [ ] Una capa lenta no bloquea el uso del resto de la aplicación.
- [ ] La metodología pública documenta fuentes, cobertura, frecuencia, limitaciones, fallos y versiones de Barrios.
- [ ] Las atribuciones del mapa y de las fuentes son visibles y compatibles con sus licencias.
- [ ] Existe un contacto técnico para fallos de ingesta y entrega de correo.
- [ ] Los fallos tienen reintentos limitados y no generan envíos infinitos.
- [ ] Hay alertas de coste antes de superar el objetivo de 30 €/mes.
- [ ] Las cuentas de hosting, correo y proveedores pertenecen a la fundación.
- [ ] Se ejecutan al menos tres comparaciones manuales en momentos distintos contra fuentes oficiales.
- [ ] Se verifica la entrega de una Alerta y la baja con un clic.
- [ ] Se documenta una estimación de infraestructura inferior a 30 €/mes.

## Comments

Revisado el 2026-12-14: no se cierra. Idiomas, metodología, reintentos y estimación de costes están hechos (b00a3c3, d48c3ca; `tests/launch.test.js` y `tests/i18n.test.js`). Navegadores, rendimiento en 4G, comparaciones con las fuentes, entrega real de una Alerta y titularidad de cuentas son comprobaciones manuales del ticket 19.
