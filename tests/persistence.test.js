import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSQLiteStateStore } from "../src/storage.js";
import { createAlertService, ALERT_CONDITIONS } from "../src/alerts.js";
import { createHistoricalStore, createWorksTracker, normalizeWorksFeed, queryHistorical, buildNeighborhoodHistory, buildLayerCsv, DATA_STATUS } from "../src/domain.js";
import { barrios } from "../src/fixtures/barrios.js";
import { ingestObservedWorks } from "../src/observed-works.js";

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

test("una Alerta pausada y su enlace de reactivación pendiente sobreviven a un reinicio", async () => {
  const filename = await databasePath();
  let firstStore;
  let secondStore;
  try {
    const sent = [];
    firstStore = createSQLiteStateStore(filename, "alerts");
    const first = createAlertService({ persistence: firstStore, sendEmail: (message) => sent.push(message) });
    await first.requestAlert({ email: "ana@example.com", barrioId: barrios[0].id, condition: ALERT_CONDITIONS.AIR_BAD });
    first.verifyEmail(first.pendingVerificationTokens()[0]);
    first.recordPermanentBounce(first.activeAlerts()[0].id);
    await first.requestReactivation({ email: "ana@example.com" });
    const [{ token }] = sent.at(-1).links;

    secondStore = createSQLiteStateStore(filename, "alerts");
    const second = createAlertService({ persistence: secondStore, sendEmail: (message) => sent.push(message) });
    assert.equal(second.activeAlerts()[0].status, "paused");
    assert.deepEqual(second.confirmReactivation(token), { reactivated: true });
    assert.equal(second.activeAlerts()[0].status, "active");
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
    normalizeWorksFeed({
      publishedAt: "2026-01-02T10:00:00Z",
      source: "fuente oficial de obras",
      history: [
        { codi: "obra-hist", descripcion: "Pavimento anterior" },
        { codi: "obra-actual", descripcion: "Pavimento" }
      ],
      data: [{ id: "obra-actual", descripcion: "Pavimento" }]
    }, Date.parse("2026-01-02T10:00:00Z"), first);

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

test("tras reiniciar, la ingesta no crea una Obra nueva falsa ni otra alerta, y el histórico conserva la procedencia", async () => {
  const filename = await databasePath();
  const sent = [];
  let now = new Date("2026-01-02T10:00:00Z");
  const open = () => {
    const worksStore = createSQLiteStateStore(filename, "works");
    const historyStore = createSQLiteStateStore(filename, "history");
    const alertStore = createSQLiteStateStore(filename, "alerts");
    return {
      worksStore,
      historyStore,
      alertStore,
      tracker: createWorksTracker(new Set(), { persistence: worksStore }),
      historicalStore: createHistoricalStore({ persistence: historyStore }),
      alertService: createAlertService({
        now: () => now,
        persistence: alertStore,
        sendEmail: (message) => sent.push(message)
      })
    };
  };
  const close = (instance) => {
    instance?.worksStore.close();
    instance?.historyStore.close();
    instance?.alertStore.close();
  };
  let first;
  let second;
  try {
    first = open();
    await first.alertService.requestAlert({
      email: "ana@example.com",
      barrioId: barrios[0].id,
      condition: ALERT_CONDITIONS.WORKS_NEW
    });
    first.alertService.verifyEmail(first.alertService.pendingVerificationTokens()[0]);
    const initial = await ingestObservedWorks({
      feed: {
        source: "fuente oficial de obras",
        publishedAt: "2026-01-02T09:00:00Z",
        data: [{ id: "obra-0", barrioIds: [barrios[0].id] }, { id: "obra-00", barrioIds: [barrios[0].id] }]
      },
      now: now.getTime(),
      tracker: first.tracker,
      historicalStore: first.historicalStore,
      alertService: first.alertService,
      capturedAt: "2026-01-02T09:01:00Z"
    });
    assert.equal(initial.observations.some(({ isNew }) => isNew), false);
    assert.equal(sent.filter((message) => message.kind === "alert").length, 0);

    const seen = await ingestObservedWorks({
      feed: {
        source: "fuente oficial de obras",
        publishedAt: "2026-01-02T10:00:00Z",
        history: [{
          codi: "obra-1",
          barrioIds: [barrios[0].id],
          descripcion: "Pavimento anterior",
          publishedAt: "2026-01-01T10:00:00Z",
          limitaciones: "sin geometría publicada"
        }],
        data: [{ id: "obra-1", barrioIds: [barrios[0].id], descripcion: "Pavimento", fecha_inicio: "2026-01-03" }]
      },
      now: now.getTime(),
      tracker: first.tracker,
      historicalStore: first.historicalStore,
      alertService: first.alertService,
      capturedAt: "2026-01-02T10:01:00Z"
    });
    assert.equal(seen.observations[0].isNew, true);
    assert.equal(sent.filter((message) => message.kind === "alert").length, 1);

    close(first);
    first = null;
    second = open();
    now = new Date("2026-01-03T10:00:00Z");
    const absent = await ingestObservedWorks({
      feed: { source: "fuente oficial de obras", publishedAt: "2026-01-03T10:00:00Z", data: [] },
      now: now.getTime(),
      tracker: second.tracker,
      historicalStore: second.historicalStore,
      alertService: second.alertService,
      capturedAt: "2026-01-03T10:01:00Z"
    });
    const again = await ingestObservedWorks({
      feed: {
        source: "fuente oficial de obras",
        publishedAt: "2026-01-03T11:00:00Z",
        data: [{ id: "obra-1", descripcion: "Pavimento", fecha_inicio: "2026-01-03" }]
      },
      now: now.getTime(),
      tracker: second.tracker,
      historicalStore: second.historicalStore,
      alertService: second.alertService,
      capturedAt: "2026-01-03T11:01:00Z"
    });
    const changed = await ingestObservedWorks({
      feed: {
        source: "fuente oficial de obras",
        publishedAt: "2026-01-03T12:00:00Z",
        data: [{ id: "obra-2", barrioIds: [barrios[0].id], descripcion: "Pavimento", direccion: "Carrer de Mallorca, 100" }]
      },
      now: now.getTime(),
      tracker: second.tracker,
      historicalStore: second.historicalStore,
      alertService: second.alertService,
      capturedAt: "2026-01-03T12:01:00Z"
    });

    assert.equal(absent.observations.length, 0);
    assert.equal(again.observations[0].isNew, false);
    assert.equal(changed.observations[0].isNew, true);
    assert.equal(changed.observations[0].officialId, "obra-2");
    assert.equal(sent.filter((message) => message.kind === "alert").length, 2);
    assert.match(sent.at(-1).text, /obra-2|Pavimento/);

    const history = queryHistorical(second.historicalStore, { layer: "works" });
    const published = history.observations.find((item) => item.origin === "published");
    const captured = history.observations.find((item) => item.origin === "captured" && item.officialId === "obra-1");
    assert.equal(history.source, "fuente oficial de obras");
    assert.equal(history.publishedAt, "2026-01-03T12:00:00Z");
    assert.equal(published.officialId, "obra-1");
    assert.equal(published.source, "fuente oficial de obras");
    assert.equal(published.publishedAt, "2026-01-01T10:00:00Z");
    assert.ok(published.limitations.includes("sin geometría publicada"));
    assert.equal(captured.officialId, "obra-1");
    assert.equal(captured.origin, "captured");
    assert.equal(captured.source, "fuente oficial de obras");
    assert.equal(captured.publishedAt, null);
    assert.ok(captured.limitations.includes("hora publicada no disponible"));
    assert.ok(captured.limitations.includes("fecha de fin no publicada"));
    assert.equal(captured.startDate, "2026-01-03");

    const neighborhood = buildNeighborhoodHistory({ barrio: barrios[0], layer: "works", store: second.historicalStore });
    assert.equal(neighborhood.provenance.source, "fuente oficial de obras");
    assert.equal(neighborhood.provenance.publishedAt, "2026-01-03T12:00:00Z");
    assert.ok(neighborhood.provenance.limitations.includes("hora publicada no disponible"));
    const csv = buildLayerCsv({ barrio: barrios[0], layer: "works", result: history });
    assert.match(csv, /Fuente canónica;fuente oficial de obras/);
    assert.match(csv, /Limitaciones;[\s\S]*hora publicada no disponible/);
    assert.match(csv, /sin geometría publicada/);
  } finally {
    close(first);
    close(second);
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

test("un correo que no sale no impide mostrar las obras", async (t) => {
  t.mock.method(console, "error", () => {});
  const alertService = createAlertService({ sendEmail: ({ kind }) => { if (kind === "alert") throw new Error("SMTP caído"); } });
  await alertService.requestAlert({ email: "ana@example.com", barrioId: barrios[0].id, condition: ALERT_CONDITIONS.WORKS_NEW });
  alertService.verifyEmail(alertService.pendingVerificationTokens()[0]);
  const tracker = createWorksTracker();
  const load = (...ids) => ingestObservedWorks({
    feed: { publishedAt: "2026-01-02T10:00:00Z", data: ids.map((id) => ({ id, barrioIds: [barrios[0].id] })) },
    now: Date.parse("2026-01-02T10:00:00Z"), tracker, alertService
  });
  await load("obra-1");

  const result = await load("obra-1", "obra-2");

  assert.deepEqual(result.observations.map(({ officialId, isNew }) => [officialId, isNew]), [["obra-1", false], ["obra-2", true]]);
  assert.equal(console.error.mock.callCount(), 1);
});
