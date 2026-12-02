import test from "node:test";
import assert from "node:assert/strict";
import { CLUSTER_CELL_PX, clusterMarkers, worstAirCategory } from "../src/marker-clusters.js";

// Elementos sintéticos en metros del mapa, repartidos por una zona de 4 × 3 km.
const items = Array.from({ length: 120 }, (_, index) => ({
  id: `e${index}`,
  x: 1000 + (index * 733) % 4000,
  y: 2000 + (index * 389) % 3000
}));

const viewport = { width: 800, height: 600 };
// Una vista que muestra toda la zona: 10 m por píxel desde (0, 0).
const wholeArea = { x: 0, y: 0, scale: 10 };

const ids = (groups) => groups.flatMap((group) => group.items.map((item) => item.id));
const partition = (groups) => groups.map((group) => group.items.map((item) => item.id).sort().join(",")).sort();

test("ningún elemento se pierde ni se duplica al agruparlos", () => {
  const groups = clusterMarkers(items, { view: wholeArea, viewport });

  assert.ok(groups.some((group) => group.items.length > 1), "a esta escala hay grupos");
  assert.deepEqual(ids(groups).sort(), items.map((item) => item.id).sort());
});

test("acercar o alejar sin salir del escalón de zoom no cambia los grupos", () => {
  // 10 y 10,8 m/px están en el mismo medio nivel: 2·log2 vale 6,64 y 6,87, los dos redondean a 7.
  const before = clusterMarkers(items, { view: wholeArea, viewport });
  const after = clusterMarkers(items, { view: { x: 0, y: 0, scale: 10.8 }, viewport });

  assert.deepEqual(partition(after), partition(before));
});

test("cruzar un escalón de zoom sí cambia los grupos", () => {
  // 10 m/px redondea al nivel 3,5 y 7 m/px (2·log2 = 5,61) al nivel 3: la celda pasa de 46·2^3,5 a 46·2^3 m.
  const before = clusterMarkers(items, { view: wholeArea, viewport });
  const after = clusterMarkers(items, { view: { x: 0, y: 0, scale: 7 }, viewport });

  assert.notDeepEqual(partition(after), partition(before));
  assert.ok(after.length > before.length, "al acercar hay más grupos, más pequeños");
});

test("desplazar la vista no cambia los grupos: solo se descartan los que quedan fuera de pantalla", () => {
  const all = new Map(clusterMarkers(items, { view: wholeArea, viewport }).map((group) => [group.key, group]));
  // Media pantalla a la derecha y un poco hacia abajo, con un desplazamiento que no es múltiplo de la celda.
  const panned = { x: 2137, y: 3311, scale: 10 };
  const visible = clusterMarkers(items, { view: panned, viewport });

  assert.ok(visible.length > 0 && visible.length < all.size, "parte de los grupos queda fuera");
  for (const group of visible) {
    assert.deepEqual(group.items.map((item) => item.id), all.get(group.key).items.map((item) => item.id), `grupo ${group.key}`);
    const left = (group.x - panned.x) / panned.scale;
    const top = (group.y - panned.y) / panned.scale;
    assert.ok(left >= -CLUSTER_CELL_PX && left <= viewport.width + CLUSTER_CELL_PX, `left ${left}`);
    assert.ok(top >= -CLUSTER_CELL_PX && top <= viewport.height + CLUSTER_CELL_PX, `top ${top}`);
  }
});

test("un grupo cuyo centro está en pantalla conserva los elementos que caen fuera de ella", () => {
  // Tres elementos de una misma celda; el borde izquierdo de la pantalla pasa entre ellos.
  const cell = [{ id: "a", x: 9640, y: 100 }, { id: "b", x: 9700, y: 120 }, { id: "c", x: 9720, y: 110 }];
  const view = { x: 9660, y: 0, scale: 1 };
  const groups = clusterMarkers(cell, { view, viewport, cellPx: 512 });

  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].items.map((item) => item.id), ["a", "b", "c"]);
  assert.ok(Math.abs(groups[0].x - 9686.67) < 0.01 && Math.abs(groups[0].y - 110) < 1e-9);
});

test("el grupo de aire informa de la peor categoría publicada, nunca de una media", () => {
  // Rangos 1, 1, 1 y 5: la media sería 2 («raonablement-bona»), una categoría que ninguna estación tiene.
  assert.equal(worstAirCategory(["bona", "bona", "bona", "molt-desfavorable"]), "molt-desfavorable");
  // Rangos 1, 4 y 3: la media redondeada sería «regular».
  assert.equal(worstAirCategory(["bona", "desfavorable", "regular"]), "desfavorable");
});

test("las estaciones sin categoría no cuentan para la peor y un grupo sin ninguna no tiene peor categoría", () => {
  assert.equal(worstAirCategory(["sense-dades", "raonablement-bona", null, "no-es-mesura"]), "raonablement-bona");
  assert.equal(worstAirCategory(["sense-dades", null, "inventada"]), null);
});

test("la peor categoría se da con su identificador oficial aunque la fuente la escriba distinto", () => {
  assert.equal(worstAirCategory(["bona", " Desfavorable "]), "desfavorable");
});
