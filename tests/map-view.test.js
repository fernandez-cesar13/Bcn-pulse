import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection, fitBounds, mapToScreen, screenToMap, zoomAt, zoomLimits, interpolateView, isTap } from "../src/map-view.js";

test("la proyección conserva la relación de aspecto real de Barcelona", () => {
  const projection = createMapProjection(barrios);
  // Dos puntos separados 0,01° en longitud y 0,01° en latitud a 41,4° N:
  // en el terreno, el tramo este-oeste mide cos(41,4°) ≈ 0,75 veces el norte-sur.
  const origin = projection.project([2.17, 41.4]);
  const east = projection.project([2.18, 41.4]);
  const north = projection.project([2.17, 41.41]);

  const ratio = (east.x - origin.x) / (origin.y - north.y);
  assert.ok(Math.abs(ratio - 0.7501) < 0.002, `ratio ${ratio}`);
  assert.equal(east.y, origin.y);
  assert.equal(north.x, origin.x);
});

test("la envolvente proyectada mide lo que mide en el terreno y no se estira a un cuadrado", () => {
  const { width, height } = createMapProjection(barrios);

  // La envolvente de los 73 barrios mide unos 14,7 km de oeste a este y 16,8 km de sur a norte,
  // aunque abarque más grados de longitud (0,176°) que de latitud (0,151°).
  assert.ok(Math.abs(width - 14660) < 100, `width ${width}`);
  assert.ok(Math.abs(height - 16820) < 100, `height ${height}`);
});

function screenBox(view, bbox) {
  const topLeft = mapToScreen(view, { x: bbox.minX, y: bbox.minY });
  const bottomRight = mapToScreen(view, { x: bbox.maxX, y: bbox.maxY });
  return { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y };
}

test("encuadrar un barrio lo deja dentro de la parte del mapa que no tapa la interfaz", () => {
  const bbox = { minX: 6000, minY: 7000, maxX: 7200, maxY: 7800 };
  const viewport = { width: 390, height: 700 };
  // Móvil: chips arriba y hoja inferior a media altura.
  const insets = { top: 64, right: 0, bottom: 360, left: 0 };

  const view = fitBounds(bbox, viewport, { insets, padding: 24 });
  const box = screenBox(view, bbox);

  assert.ok(box.left >= 24 - 1e-9, `left ${box.left}`);
  assert.ok(box.right <= 390 - 24 + 1e-9, `right ${box.right}`);
  assert.ok(box.top >= 64 + 24 - 1e-9, `top ${box.top}`);
  assert.ok(box.bottom <= 700 - 360 - 24 + 1e-9, `bottom ${box.bottom}`);
  // Y lo aprovecha: el barrio de 1.200 m de ancho ocupa todo el ancho libre de 342 px.
  assert.ok(Math.abs(box.right - box.left - 342) < 1e-6, `width ${box.right - box.left}`);
});

test("un barrio alto en un escritorio ancho se ajusta por su altura y queda centrado en el hueco libre", () => {
  const bbox = { minX: 0, minY: 0, maxX: 500, maxY: 2000 };
  const view = fitBounds(bbox, { width: 1200, height: 800 }, { insets: { top: 80, right: 60, bottom: 0, left: 0 }, padding: 40 });
  const box = screenBox(view, bbox);

  assert.ok(Math.abs(box.top - 120) < 1e-6, `top ${box.top}`);
  assert.ok(Math.abs(box.bottom - 760) < 1e-6, `bottom ${box.bottom}`);
  // Centro horizontal del hueco libre: (0 + 1200 - 60) / 2 = 570 px.
  assert.ok(Math.abs((box.left + box.right) / 2 - 570) < 1e-6);
});

test("hacer zoom en un punto de la pantalla deja fijo el punto del mapa que había debajo", () => {
  const view = { x: 1000, y: 2000, scale: 10 };
  const cursor = { x: 300, y: 120 };
  // Bajo el cursor está el punto (1000 + 300·10, 2000 + 120·10) = (4000, 3200) del mapa.

  for (const factor of [2, 0.5, 1.37]) {
    const zoomed = zoomAt(view, factor, cursor);
    assert.ok(Math.abs(zoomed.scale - 10 / factor) < 1e-9, `scale ${zoomed.scale}`);
    const under = screenToMap(zoomed, cursor);
    assert.ok(Math.abs(under.x - 4000) < 1e-9 && Math.abs(under.y - 3200) < 1e-9, `${under.x},${under.y}`);
  }
});

test("el zoom no pasa de 32 aumentos sobre la vista de la ciudad ni se aleja más de 1,5 veces", () => {
  const city = { x: 0, y: 0, scale: 20 };
  const limits = zoomLimits(city);
  const center = { x: 400, y: 300 };

  let view = city;
  for (let step = 0; step < 50; step += 1) view = zoomAt(view, 2, center, limits);
  assert.equal(view.scale, 20 / 32);

  view = city;
  for (let step = 0; step < 50; step += 1) view = zoomAt(view, 0.5, center, limits);
  assert.equal(view.scale, 30);
});

test("encuadrar un elemento minúsculo no acerca más allá del límite", () => {
  const limits = zoomLimits({ x: 0, y: 0, scale: 20 });
  const view = fitBounds({ minX: 5000, minY: 5000, maxX: 5001, maxY: 5001 }, { width: 800, height: 600 }, { limits });

  assert.equal(view.scale, 20 / 32);
  const center = mapToScreen(view, { x: 5000.5, y: 5000.5 });
  assert.ok(Math.abs(center.x - 400) < 1e-9 && Math.abs(center.y - 300) < 1e-9);
});

test("la animación entre dos vistas recorre la escala en progresión logarítmica", () => {
  const viewport = { width: 800, height: 600 };
  const from = { x: 0, y: 0, scale: 32 };
  const to = { x: 6000, y: 5000, scale: 2 };

  const middle = interpolateView(from, to, 0.5, viewport);
  // A mitad de camino, la escala es la media geométrica (8), no la aritmética (17).
  assert.ok(Math.abs(middle.scale - 8) < 1e-9, `scale ${middle.scale}`);
  assert.deepEqual(interpolateView(from, to, 0, viewport), from);
  const end = interpolateView(from, to, 1, viewport);
  assert.ok(Math.abs(end.x - 6000) < 1e-9 && Math.abs(end.y - 5000) < 1e-9 && Math.abs(end.scale - 2) < 1e-9);
});

test("un pulso que apenas se mueve selecciona; uno que se desplaza es un arrastre", () => {
  assert.equal(isTap({ x: 100, y: 100 }, { x: 103, y: 102 }), true);
  assert.equal(isTap({ x: 100, y: 100 }, { x: 112, y: 100 }), false);
});
