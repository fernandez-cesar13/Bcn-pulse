import test from "node:test";
import assert from "node:assert/strict";
import { findBarrioAt } from "../src/domain.js";
import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection, fitBounds, mapToScreen } from "../src/map-view.js";
import { deviceLocationBounds, requestApproximateLocation } from "../src/location.js";

test("una posición en la Sagrada Família identifica ese Barrio", () => {
  const barrio = findBarrioAt({ longitude: 2.174356, latitude: 41.403629 });

  assert.equal(barrio?.id, "bcn-02-02");
  assert.equal(barrio?.name, "la Sagrada Família");
});

test("una posición fuera de Barcelona no identifica ningún Barrio", () => {
  assert.equal(findBarrioAt({ longitude: 2.25, latitude: 41.38 }), null);
});

test("una posición en el Raval identifica ese Barrio y no otro", () => {
  const barrio = findBarrioAt({ longitude: 2.166817, latitude: 41.383184 });

  assert.equal(barrio?.id, "bcn-01-01");
  assert.equal(barrio?.name, "el Raval");
});

function frameDevice(position) {
  const projection = createMapProjection(barrios);
  const bounds = deviceLocationBounds(position, projection);
  const viewport = { width: 800, height: 600 };
  const view = fitBounds(bounds, viewport);
  return { bounds, view, center: mapToScreen(view, projection.project([position.longitude, position.latitude])) };
}

test("una ubicación concedida centra el mapa en la posición recibida", () => {
  const { bounds, center } = frameDevice({ longitude: 2.17, latitude: 41.385 });

  assert.equal(bounds.maxX - bounds.minX, 1500);
  assert.equal(bounds.maxY - bounds.minY, 1500);
  assert.ok(Math.abs(center.x - 400) < 1e-9 && Math.abs(center.y - 300) < 1e-9, `${center.x},${center.y}`);
});

test("otra posición recibida queda en el centro de su propia ventana", () => {
  const first = frameDevice({ longitude: 2.17, latitude: 41.385 });
  const second = frameDevice({ longitude: 2.174356, latitude: 41.403629 });

  assert.notDeepEqual(second.view, first.view);
  assert.ok(Math.abs(second.center.x - 400) < 1e-9 && Math.abs(second.center.y - 300) < 1e-9);
});

test("la solicitud de ubicación solo ocurre al pedirla y devuelve la posición concedida", async () => {
  let calls = 0;
  const geolocation = {
    getCurrentPosition(success) {
      calls += 1;
      success({ coords: { longitude: 2.174356, latitude: 41.403629 } });
    }
  };

  assert.equal(calls, 0);
  const result = await requestApproximateLocation(geolocation);

  assert.equal(calls, 1);
  assert.deepEqual(result, { status: "granted", longitude: 2.174356, latitude: 41.403629 });
});

test("una ubicación denegada no devuelve posición", async () => {
  const geolocation = {
    getCurrentPosition(_success, error) {
      error({ code: 1 });
    }
  };

  assert.deepEqual(await requestApproximateLocation(geolocation), { status: "denied" });
});

test("un dispositivo sin ubicación no devuelve posición", async () => {
  assert.deepEqual(await requestApproximateLocation(undefined), { status: "unavailable" });
});

test("una posición no disponible no se presenta como concedida ni como denegada", async () => {
  const geolocation = {
    getCurrentPosition(_success, error) {
      error({ code: 2 });
    }
  };

  assert.deepEqual(await requestApproximateLocation(geolocation), { status: "unavailable" });
});

test("una lectura concedida no queda guardada para la siguiente solicitud", async () => {
  await requestApproximateLocation({
    getCurrentPosition(success) { success({ coords: { longitude: 2.174356, latitude: 41.403629 } }); }
  });

  assert.deepEqual(await requestApproximateLocation({
    getCurrentPosition(_success, error) { error({ code: 1 }); }
  }), { status: "denied" });
});

test("la solicitud pide una ubicación aproximada y no reutiliza una lectura guardada", async () => {
  let options;
  await requestApproximateLocation({
    getCurrentPosition(success, _error, received) {
      options = received;
      success({ coords: { longitude: 2.17, latitude: 41.385 } });
    }
  });

  assert.equal(options.enableHighAccuracy, false);
  assert.equal(options.maximumAge, 0);
});

test("un fallo al solicitar la ubicación no devuelve posición", async () => {
  const result = await requestApproximateLocation({
    getCurrentPosition() { throw new Error("insecure origin"); }
  });

  assert.deepEqual(result, { status: "unavailable" });
});
