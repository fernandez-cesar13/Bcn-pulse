import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSQLiteStateStore } from "../src/storage.js";
import { createAlertService, ALERT_CONDITIONS } from "../src/alerts.js";
import { createHistoricalStore, queryHistorical, DATA_STATUS } from "../src/domain.js";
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
