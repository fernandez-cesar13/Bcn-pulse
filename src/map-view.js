// Vista del mapa: proyección con aspecto real y cálculo del viewBox (encuadre, zoom, desplazamiento).
// Unidades del mapa: metros aproximados desde la esquina noroeste de la envolvente de los barrios.
// Una vista es { x, y, scale }: el punto del mapa en la esquina superior izquierda y los metros por píxel.

const METERS_PER_DEGREE = 6371008.8 * Math.PI / 180;

export function ringsFor(geometry) {
  if (geometry?.type === "Polygon") return geometry.coordinates;
  if (geometry?.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

// Equirectangular con corrección cos(lat) en la latitud media: a la escala de una ciudad conserva
// la relación de aspecto del terreno en lugar de estirarla a un cuadrado.
export function createMapProjection(areas) {
  const points = areas.flatMap(({ geometry }) => ringsFor(geometry)).flat();
  const xs = points.map(([longitude]) => longitude);
  const ys = points.map(([, latitude]) => latitude);
  const bounds = Object.freeze({
    minLongitude: Math.min(...xs),
    maxLongitude: Math.max(...xs),
    minLatitude: Math.min(...ys),
    maxLatitude: Math.max(...ys)
  });
  const xFactor = METERS_PER_DEGREE * Math.cos((bounds.minLatitude + bounds.maxLatitude) / 2 * Math.PI / 180);
  const project = ([longitude, latitude]) => ({
    x: (longitude - bounds.minLongitude) * xFactor,
    y: (bounds.maxLatitude - latitude) * METERS_PER_DEGREE
  });

  return Object.freeze({
    bounds,
    width: (bounds.maxLongitude - bounds.minLongitude) * xFactor,
    height: (bounds.maxLatitude - bounds.minLatitude) * METERS_PER_DEGREE,
    project
  });
}

const NO_INSETS = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });

export function mapToScreen(view, point) {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale };
}

export function screenToMap(view, point) {
  return { x: view.x + point.x * view.scale, y: view.y + point.y * view.scale };
}

function clampScale(scale, limits) {
  if (!limits) return scale;
  return Math.min(Math.max(scale, limits.minScale), limits.maxScale);
}

// Encuadra un bbox en la parte del mapa que no tapan los controles (insets, en píxeles), con un margen.
export function fitBounds(bbox, viewport, { insets = NO_INSETS, padding = 0, limits } = {}) {
  const free = {
    left: insets.left + padding,
    top: insets.top + padding,
    width: Math.max(viewport.width - insets.left - insets.right - padding * 2, 1),
    height: Math.max(viewport.height - insets.top - insets.bottom - padding * 2, 1)
  };
  const width = Math.max(bbox.maxX - bbox.minX, Number.EPSILON);
  const height = Math.max(bbox.maxY - bbox.minY, Number.EPSILON);
  const scale = clampScale(Math.max(width / free.width, height / free.height), limits);
  const center = { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 };
  return {
    x: center.x - (free.left + free.width / 2) * scale,
    y: center.y - (free.top + free.height / 2) * scale,
    scale
  };
}

// Acerca (factor > 1) o aleja (factor < 1) dejando fijo el punto del mapa bajo `screenPoint`.
export function zoomAt(view, factor, screenPoint, limits) {
  const anchor = screenToMap(view, screenPoint);
  const scale = clampScale(view.scale / factor, limits);
  return { x: anchor.x - screenPoint.x * scale, y: anchor.y - screenPoint.y * scale, scale };
}

const MAX_ZOOM_IN = 32;
const MAX_ZOOM_OUT = 1.5;

// Los límites se definen respecto a la vista de toda la ciudad, que depende del tamaño de la pantalla.
export function zoomLimits(cityView) {
  return Object.freeze({ minScale: cityView.scale / MAX_ZOOM_IN, maxScale: cityView.scale * MAX_ZOOM_OUT });
}

// Paso t (0–1) de la transición: el centro avanza en línea recta y la escala en progresión
// logarítmica, para que acercar y alejar se perciban a velocidad uniforme.
export function interpolateView(from, to, t, viewport) {
  const half = { x: viewport.width / 2, y: viewport.height / 2 };
  const fromCenter = screenToMap(from, half);
  const toCenter = screenToMap(to, half);
  const scale = Math.exp(Math.log(from.scale) + (Math.log(to.scale) - Math.log(from.scale)) * t);
  const center = {
    x: fromCenter.x + (toCenter.x - fromCenter.x) * t,
    y: fromCenter.y + (toCenter.y - fromCenter.y) * t
  };
  return { x: center.x - half.x * scale, y: center.y - half.y * scale, scale };
}

// Un pulso cuenta como selección solo si el puntero no se ha desplazado más de unos píxeles.
export const TAP_TOLERANCE_PX = 5;

export function isTap(start, end) {
  return Math.hypot(end.x - start.x, end.y - start.y) <= TAP_TOLERANCE_PX;
}

export function panBy(view, dx, dy) {
  return { x: view.x - dx * view.scale, y: view.y - dy * view.scale, scale: view.scale };
}

export function viewBoxFor(view, viewport) {
  return `${view.x} ${view.y} ${viewport.width * view.scale} ${viewport.height * view.scale}`;
}

export function geometryBounds(geometry, projection) {
  const points = ringsFor(geometry).flat().map((coordinate) => projection.project(coordinate));
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

// Centroide del anillo exterior más grande: donde va el nombre del barrio.
export function labelAnchor(geometry, projection) {
  const outerRings = geometry?.type === "MultiPolygon" ? geometry.coordinates.map((polygon) => polygon[0]) : [ringsFor(geometry)[0]];
  let best = { area: -1, x: 0, y: 0 };
  for (const ring of outerRings.filter(Boolean)) {
    const points = ring.map((coordinate) => projection.project(coordinate));
    let area = 0;
    let cx = 0;
    let cy = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      const cross = a.x * b.y - b.x * a.y;
      area += cross;
      cx += (a.x + b.x) * cross;
      cy += (a.y + b.y) * cross;
    }
    if (Math.abs(area) > best.area) best = { area: Math.abs(area), x: cx / (3 * area), y: cy / (3 * area) };
  }
  return { x: best.x, y: best.y };
}

// A escala de ciudad se rotulan los distritos; al acercarse, los barrios.
const BARRIO_LABELS_FROM_ZOOM = 2.2;

export function labelLevel(view, cityView) {
  return cityView.scale / view.scale < BARRIO_LABELS_FROM_ZOOM ? "districts" : "barrios";
}
