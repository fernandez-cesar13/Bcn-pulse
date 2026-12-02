# 03: Buscador de barrios accesible

**What to build:** Sustituir el `<select>` de 73 barrios por un buscador con autocompletado, implementado como combobox ARIA propio. La lógica de normalización y ordenación va en `src/barrio-search.js` con tests.

**Blocked by:** 01 — Esqueleto de app de mapa

**Status:** ready-for-agent

**Spec:** historias 9–11; decisión "Buscador"; testing "barrio-search".

- [ ] Filtra por nombre y por distrito sin tener en cuenta acentos ni mayúsculas ("gracia" encuentra "la Vila de Gràcia").
- [ ] Ordena primero los nombres que empiezan por el texto escrito y muestra como máximo 8 resultados, con el distrito como subtítulo.
- [ ] Combobox ARIA: `role="combobox"`, `aria-expanded`, `aria-controls` y `aria-activedescendant`; ↑/↓ mueven, Enter elige, Esc cierra.
- [ ] Si no hay resultados, lo dice explícitamente.
- [ ] Elegir un resultado selecciona el barrio por la misma vía que el clic en el mapa o la ubicación.
- [ ] En móvil, al enfocar el buscador la hoja sube a `half` si estaba en `peek`.
- [ ] `src/barrio-search.js` con tests: los 73 barrios se pueden encontrar; sin acentos ni mayúsculas; ordenación por prefijo; resultado vacío.
- [ ] `npm test` y `npm run typecheck` en verde.

## Notes

- No uses `<datalist>`, por su comportamiento irregular entre navegadores.
- Puede hacerse en paralelo al 02. Si los dos tocan la función de selección de barrio, el segundo en llegar reutiliza la del primero.
