# 03: Buscador de barrios accesible

**What to build:** Sustituir el `<select>` de 73 barrios por un buscador con autocompletado, implementado como combobox ARIA propio. La lógica de normalización y ordenación va en `src/barrio-search.js` con tests.

**Blocked by:** 01 — Esqueleto de app de mapa

**Status:** resolved

**Spec:** historias 9–11; decisión "Buscador"; testing "barrio-search".

- [x] Filtra por nombre y por distrito sin tener en cuenta acentos ni mayúsculas ("gracia" encuentra "la Vila de Gràcia").
- [x] Ordena primero los nombres que empiezan por el texto escrito y muestra como máximo 8 resultados, con el distrito como subtítulo.
- [x] Combobox ARIA: `role="combobox"`, `aria-expanded`, `aria-controls` y `aria-activedescendant`; ↑/↓ mueven, Enter elige, Esc cierra.
- [x] Si no hay resultados, lo dice explícitamente.
- [x] Elegir un resultado selecciona el barrio por la misma vía que el clic en el mapa o la ubicación.
- [x] En móvil, al enfocar el buscador la hoja sube a `half` si estaba en `peek`.
- [x] `src/barrio-search.js` con tests: los 73 barrios se pueden encontrar; sin acentos ni mayúsculas; ordenación por prefijo; resultado vacío.
- [x] `npm test` y `npm run typecheck` en verde.

## Notes

- No uses `<datalist>`, por su comportamiento irregular entre navegadores.
- Puede hacerse en paralelo al 02. Si los dos tocan la función de selección de barrio, el segundo en llegar reutiliza la del primero.
- Implementado en 3b566f4. Queda pendiente la verificación manual: teclado, lector de pantalla, Chrome y Firefox, y 390 px.
- Además de lo pedido, con el visto bueno de Cesar: el orden por prefijo ignora el artículo inicial («poble» encuentra primero «el Poble-sec»); al salir sin elegir, el buscador recupera el nombre del barrio seleccionado; Enter sin opción activa elige la primera; el recuento de resultados se anuncia al lector de pantalla.
