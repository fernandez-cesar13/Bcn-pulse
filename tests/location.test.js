import test from "node:test";
import assert from "node:assert/strict";
import { findBarrioAt } from "../src/domain.js";
import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection } from "../src/map.js";
import { centerMapViewport, requestApproximateLocation } from "../src/location.js";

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

test("una ubicación concedida centra el mapa en la posición recibida", () => {
  const projection = createMapProjection(barrios);
  const [x, y, width, height] = centerMapViewport({ longitude: 2.17, latitude: 41.385 }, projection).split(" ").map(Number);

  assert.equal(width, 25);
  assert.equal(height, 25);
  assert.equal(x + width / 2, 66.96575913373204);
  assert.equal(y + height / 2, 55.06948607413913);
});

test("otra posición recibida queda en el centro de su propia ventana", () => {
  const projection = createMapProjection(barrios);
  const [x, y, width, height] = centerMapViewport({ longitude: 2.174356, latitude: 41.403629 }, projection).split(" ").map(Number);

  assert.equal(width, 25);
  assert.equal(height, 25);
  assert.equal(x + width / 2, 69.44482129872499);
  assert.equal(y + height / 2, 42.75353025526236);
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
