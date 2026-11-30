import { ALERT_CONDITIONS } from "./alerts.js";
import { DATA_STATUS, filterWorksObservationsByBarrio, normalizeWorksFeed } from "./domain.js";
import { barrios } from "./fixtures/barrios.js";

export async function ingestObservedWorks({
  feed,
  now = Date.now(),
  tracker,
  historicalStore,
  alertService = null,
  capturedAt
} = {}) {
  const result = normalizeWorksFeed(feed, now, tracker);
  if (result.status !== DATA_STATUS.UNAVAILABLE) {
    historicalStore?.record("works", result, capturedAt ? { capturedAt } : {});
  }
  if (alertService && result.status === DATA_STATUS.AVAILABLE) {
    await Promise.all(alertService.activeAlerts()
      .filter((alert) => alert.condition === ALERT_CONDITIONS.WORKS_NEW)
      .map(async (alert) => {
        const barrio = barrios.find((item) => item.id === alert.barrioId);
        if (!barrio) return;
        const selected = filterWorksObservationsByBarrio(result, barrio);
        await alertService.evaluateAndNotify({
          alertId: alert.id,
          observations: selected.observations,
          barrio,
          publishedAt: result.publishedAt,
          source: result.source
        });
      }));
  }
  return result;
}
