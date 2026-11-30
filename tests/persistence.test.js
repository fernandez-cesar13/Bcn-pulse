import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSQLiteStateStore } from "../src/storage.js";
import { createAlertService, ALERT_CONDITIONS } from "../src/alerts.js";
import { createHistoricalStore, createWorksTracker, normalizeWorksFeed, queryHistorical, DATA_STATUS } from "../src/domain.js";
import { barrios } from "../src/fixtures/barrios.js";

async function databasePath() {
  return join(await mkdtemp(join(tmpdir(), "bcn-pulse-")), "pulse.sqlite");
}

test("las Alertas verificadas sobreviven a una nueva instancia del servicio", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "alerts");
    const first = createAlertService({
      persistence: firstStore,
      sendEmail: () => {}
    });
    await first.requestAlert({ email: "ana@example.com", barrioId: barrios[0].id, condition: ALERT_CONDITIONS.AIR_BAD });
    first.verifyEmail(first.pendingVerificationTokens()[0]);

    secondStore = createSQLiteStateStore(filename, "alerts");
    const second = createAlertService({
      persistence: secondStore,
      sendEmail: () => {}
    });
    assert.equal(second.activeAlerts().length, 1);
    assert.equal(second.activeAlerts()[0].condition, ALERT_CONDITIONS.AIR_BAD);
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});

test("una obra observada no se marca como Obra nueva si reaparece tras reiniciar", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "works");
    const first = createWorksTracker(new Set(), { persistence: firstStore });
    const seen = normalizeWorksFeed({
      publishedAt: "2026-01-02T10:00:00Z",
      source: "fuente oficial de obras",
      data: [{ id: "obra-1", descripcion: "Pavimento" }]
    }, Date.parse("2026-01-02T10:00:00Z"), first);
    assert.equal(seen.observations[0].isNew, true);
    assert.equal(seen.observations[0].officialId, "obra-1");

    secondStore = createSQLiteStateStore(filename, "works");
    const second = createWorksTracker(new Set(), { persistence: secondStore });
    const absent = normalizeWorksFeed({
      publishedAt: "2026-01-03T10:00:00Z",
      source: "fuente oficial de obras",
      data: []
    }, Date.parse("2026-01-03T10:00:00Z"), second);
    const again = normalizeWorksFeed({
      publishedAt: "2026-01-04T10:00:00Z",
      source: "fuente oficial de obras",
      data: [{ id: "obra-1", descripcion: "Pavimento" }]
    }, Date.parse("2026-01-04T10:00:00Z"), second);

    assert.equal(absent.observations.length, 0);
    assert.equal(again.observations[0].isNew, false);
    assert.equal(again.observations[0].officialId, "obra-1");
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});

test("un identificador oficial nunca observado sigue siendo una Obra nueva tras reiniciar", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "works");
    const first = createWorksTracker(new Set(), { persistence: firstStore });
    normalizeWorksFeed({
      publishedAt: "2026-01-02T10:00:00Z",
      source: "fuente oficial de obras",
      data: [{ id: "obra-1", descripcion: "Pavimento", direccion: "Carrer de Mallorca, 100" }]
    }, Date.parse("2026-01-02T10:00:00Z"), first);

    secondStore = createSQLiteStateStore(filename, "works");
    const second = createWorksTracker(new Set(), { persistence: secondStore });
    const changed = normalizeWorksFeed({
      publishedAt: "2026-01-05T10:00:00Z",
      source: "fuente oficial de obras",
      data: [{ id: "obra-2", descripcion: "Pavimento", direccion: "Carrer de Mallorca, 100" }]
    }, Date.parse("2026-01-05T10:00:00Z"), second);
    const known = normalizeWorksFeed({
      publishedAt: "2026-01-05T11:00:00Z",
      source: "fuente oficial de obras",
      data: [{ id: "obra-1", descripcion: "Pavimento", direccion: "Carrer de Mallorca, 100" }]
    }, Date.parse("2026-01-05T11:00:00Z"), second);

    assert.equal(changed.observations[0].officialId, "obra-2");
    assert.equal(changed.observations[0].isNew, true);
    assert.equal(known.observations[0].isNew, false);
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});

test("una obra vista en el histórico publicado no es Obra nueva si reaparece tras reiniciar", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "works");
    const first = createWorksTracker(new Set(), { persistence: firstStore });
    const seen = normalizeWorksFeed({
      publishedAt: "2026-01-02T10:00:00Z",
      source: "fuente oficial de obras",
      history: [
        { codi: "obra-hist", descripcion: "Pavimento anterior" },
        { codi: "obra-actual", descripcion: "Pavimento" }
      ],
      data: [{ id: "obra-actual", descripcion: "Pavimento" }]
    }, Date.parse("2026-01-02T10:00:00Z"), first);
    assert.equal(seen.observations[0].isNew, true);

    secondStore = createSQLiteStateStore(filename, "works");
    const second = createWorksTracker(new Set(), { persistence: secondStore });
    const again = normalizeWorksFeed({
      publishedAt: "2026-01-04T10:00:00Z",
      source: "fuente oficial de obras",
      data: [{ codi: "obra-hist", descripcion: "Pavimento anterior" }]
    }, Date.parse("2026-01-04T10:00:00Z"), second);

    assert.equal(again.observations[0].officialId, "obra-hist");
    assert.equal(again.observations[0].isNew, false);
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});

test("el histórico publicado y el capturado de una obra conservan su procedencia tras reiniciar", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "history");
    const first = createHistoricalStore({ persistence: firstStore });
    const ingested = normalizeWorksFeed({
      source: "fuente oficial de obras",
      publishedAt: "2026-01-02T10:00:00Z",
      history: [{
        codi: "obra-1",
        descripcion: "Pavimento anterior",
        publishedAt: "2026-01-01T10:00:00Z",
        observed_at: "2026-01-01T09:00:00Z"
      }],
      data: [{
        codi: "obra-1",
        descripcion: "Pavimento",
        publishedAt: "2026-01-02T10:00:00Z",
        fecha_inicio: "2026-01-03"
      }]
    }, Date.parse("2026-01-02T10:00:00Z"));
    first.record("works", ingested, { capturedAt: "2026-01-02T10:01:00Z" });

    secondStore = createSQLiteStateStore(filename, "history");
    const second = createHistoricalStore({ persistence: secondStore });
    const result = queryHistorical(second, { layer: "works" });
    const published = result.observations.find((item) => item.origin === "published");
    const captured = result.observations.find((item) => item.origin === "captured");

    assert.equal(result.source, "fuente oficial de obras");
    assert.equal(published.officialId, "obra-1");
    assert.equal(published.origin, "published");
    assert.equal(published.source, "fuente oficial de obras");
    assert.equal(published.publishedAt, "2026-01-01T10:00:00Z");
    assert.equal(published.description, "Pavimento anterior");
    assert.equal(captured.officialId, "obra-1");
    assert.equal(captured.origin, "captured");
    assert.equal(captured.source, "fuente oficial de obras");
    assert.equal(captured.publishedAt, "2026-01-02T10:00:00Z");
    assert.equal(captured.startDate, "2026-01-03");
    assert.equal(captured.endDate, null);
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});

test("el histórico capturado sobrevive a una nueva instancia y conserva su procedencia", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    firstStore = createSQLiteStateStore(filename, "history");
    const first = createHistoricalStore({ persistence: firstStore });
    first.record("air", {
      status: DATA_STATUS.AVAILABLE,
      source: "fuente oficial",
      publishedAt: "2026-01-02T10:00:00Z",
      observations: [{ stationId: "A1", category: "mala", latitude: 41.3, longitude: 2.1 }]
    });

    secondStore = createSQLiteStateStore(filename, "history");
    const second = createHistoricalStore({ persistence: secondStore });
    const result = queryHistorical(second, { layer: "air" });
    assert.equal(result.observations[0].stationId, "A1");
    assert.equal(result.observations[0].origin, "captured");
    assert.equal(result.source, "fuente oficial");
  } finally {
    firstStore?.close();
    secondStore?.close();
    await rm(filename, { force: true });
  }
});
