import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import { createPublicDataSeam, createSelectionStore, DATA_STATUS, describeDataStatus } from "../src/domain.js";

test("expone exactamente los 73 barrios con geometría oficial versionada", () => {
  assert.equal(barrios.length, 73);
  assert.ok(barrios.every((barrio) => barrio.id && barrio.name && barrio.geometryVersion && barrio.geometry && barrio.geometrySource));
});

test("la selección se conserva localmente y rechaza barrios desconocidos", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const store = createSelectionStore(storage);
  assert.equal(store.read(), null);
  store.write(barrios[0].id);
  assert.equal(store.read(), barrios[0].id);
  assert.throws(() => store.write("inventado"), /Unknown barrio/);
});

test("el seam consulta fixtures y conserva estados sin inventar observaciones", async () => {
  const seam = createPublicDataSeam({
    air: { status: DATA_STATUS.STALE, observations: [{ value: 42 }], publishedAt: "2026-01-01T10:00:00Z" }
  });
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "air" }), {
    status: DATA_STATUS.STALE, observations: [{ value: 42 }], publishedAt: "2026-01-01T10:00:00Z"
  });
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "traffic" }), {
    status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null
  });
  assert.equal(describeDataStatus({ status: DATA_STATUS.UNAVAILABLE }), "No disponible");
});

test("el seam conserva una ingesta para consultas posteriores", async () => {
  const seam = createPublicDataSeam();
  const payload = { status: DATA_STATUS.AVAILABLE, observations: [{ value: 12 }], publishedAt: "2026-01-02T10:00:00Z" };
  await seam.ingest("bicing", payload);
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "bicing" }), payload);
});
