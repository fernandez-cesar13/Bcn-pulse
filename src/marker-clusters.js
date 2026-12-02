// Agrupación de marcadores por rejilla fijada a las coordenadas del mapa.
// Los elementos llevan { x, y } en metros del mapa (ver map-view.js); una vista es { x, y, scale }.
import { officialAirCategory } from "./domain.js";

// Peor categoría ICQA de un grupo de estaciones: una de las categorías publicadas, nunca una media
// (ADR 0001 y ADR 0005). Las ausencias («sense-dades», «no-es-mesura») no cuentan. Devuelve el identificador
// oficial de la categoría, o null si no hay ninguna.
export function worstAirCategory(categories) {
  let worst = null;
  for (const category of categories) {
    const official = officialAirCategory(category);
    if (official && (worst === null || official.rank > worst.rank)) worst = official;
  }
  return worst?.id ?? null;
}

// Lado de la celda en píxeles de pantalla cuando el zoom está justo en un escalón.
export const CLUSTER_CELL_PX = 46;

// La escala (metros por píxel) se redondea a medios niveles de zoom (potencias de √2): la celda
// solo cambia al cruzar un escalón y no tiembla durante un zoom continuo.
export function clusterCellSize(scale, cellPx = CLUSTER_CELL_PX) {
  return cellPx * 2 ** (Math.round(Math.log2(scale) * 2) / 2);
}

// Agrupa todos los elementos de una Capa y después descarta los grupos cuyo centro queda fuera
// de la pantalla (con un margen de una celda, para que no aparezcan de golpe en el borde).
// Agrupar antes de descartar evita partir un grupo que cruza el borde de la pantalla.
// Devuelve [{ key, x, y, items }]: `key` identifica la celda dentro del escalón de zoom.
export function clusterMarkers(items, { view, viewport, cellPx = CLUSTER_CELL_PX }) {
  const cellSize = clusterCellSize(view.scale, cellPx);
  const cells = new Map();
  for (const item of items) {
    const key = `${Math.floor(item.x / cellSize)},${Math.floor(item.y / cellSize)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  const groups = [...cells].map(([key, members]) => ({
    key,
    x: members.reduce((sum, item) => sum + item.x, 0) / members.length,
    y: members.reduce((sum, item) => sum + item.y, 0) / members.length,
    items: members
  }));
  const onScreen = ({ x, y }) => {
    const left = (x - view.x) / view.scale;
    const top = (y - view.y) / view.scale;
    return left >= -cellPx && left <= viewport.width + cellPx && top >= -cellPx && top <= viewport.height + cellPx;
  };
  return groups.filter(onScreen);
}
