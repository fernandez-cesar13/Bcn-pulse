import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import {
  ALERT_CONDITIONS,
  createAlertService,
  madridDay
} from "../src/alerts.js";

const barrio = barrios[0];
const clock = (value) => () => new Date(value);

test("solicitar una alerta solo necesita correo y siempre responde de forma genérica", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });

  const first = await service.requestAlert({ email: "  Ana@Example.COM ", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });
  const repeated = await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });

  assert.deepEqual(first, { accepted: true });
  assert.deepEqual(repeated, { accepted: true });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /verificar/i);
  assert.equal(service.activeAlerts().length, 0);
});

test("el enlace de verificación caduca y solo puede usarse una vez", async () => {
  let now = new Date("2026-01-02T10:00:00Z");
  const service = createAlertService({ now: () => now, verificationTtlMs: 60_000 });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.WORKS_NEW });
  const token = service.pendingVerificationTokens()[0];

  assert.deepEqual(service.verifyEmail(token), { verified: true, alertCount: 1 });
  assert.deepEqual(service.verifyEmail(token), { verified: false, reason: "invalid-token" });
  now = new Date("2026-01-02T10:01:01Z");
  assert.deepEqual(service.verifyEmail(token), { verified: false, reason: "invalid-token" });
});

test("una alerta identifica una condición y un Barrio, limita el aviso al día local y vuelve a activarse tras recuperarse", async () => {
  const sent = [];
  let now = new Date("2026-01-02T22:30:00Z"); // 23:30 en Europe/Madrid
  const service = createAlertService({ now: () => now, sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const alert = service.activeAlerts()[0];
  const observation = { category: "mala", stationId: "station-1" };

  await service.evaluateAndNotify({ alertId: alert.id, observations: [observation], barrio, publishedAt: "2026-01-02T22:00:00Z", source: "https://source.example/air" });
  await service.evaluateAndNotify({ alertId: alert.id, observations: [observation], barrio, publishedAt: "2026-01-02T23:00:00Z", source: "https://source.example/air" });
  assert.equal(sent.filter((message) => message.kind === "alert").length, 1);
  assert.equal(madridDay("2026-01-02T22:30:00Z"), "2026-01-02");

  now = new Date("2026-01-03T08:00:00Z");
  await service.evaluateAndNotify({ alertId: alert.id, observations: [], barrio, publishedAt: "2026-01-03T08:00:00Z", source: "https://source.example/air" });
  await service.evaluateAndNotify({ alertId: alert.id, observations: [observation], barrio, publishedAt: "2026-01-03T08:00:00Z", source: "https://source.example/air" });
  assert.equal(sent.filter((message) => message.kind === "alert").length, 2);
  assert.match(sent.at(-1).text, new RegExp(barrio.name));
  assert.match(sent.at(-1).text, /https:\/\/source\.example\/air/);
  assert.match(sent.at(-1).text, /unsubscribe/);
});

test("las obras se deduplican por identificador estable aunque desaparezcan temporalmente", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.WORKS_NEW });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const alert = service.activeAlerts()[0];
  const work = { officialId: "obra-1", description: "Pavimento", isNew: true };

  await service.evaluateAndNotify({ alertId: alert.id, observations: [work], barrio, publishedAt: "2026-01-02T10:00:00Z", source: "https://source.example/works" });
  await service.evaluateAndNotify({ alertId: alert.id, observations: [], barrio, publishedAt: "2026-01-02T11:00:00Z", source: "https://source.example/works" });
  await service.evaluateAndNotify({ alertId: alert.id, observations: [{ ...work, isNew: false }], barrio, publishedAt: "2026-01-02T12:00:00Z", source: "https://source.example/works" });
  assert.equal(sent.filter((message) => message.kind === "alert").length, 1);
});

test("la baja individual y global eliminan alertas, y un rebote permanente exige confirmación", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const alert = service.activeAlerts()[0];
  service.recordPermanentBounce(alert.id);
  assert.equal(service.activeAlerts()[0].status, "paused");
  const reactivation = service.requestBounceReactivation(alert.id);
  assert.equal(service.confirmBounceReactivation(reactivation).status, "active");

  await service.evaluateAndNotify({ alertId: alert.id, observations: [{ category: "mala" }], barrio, publishedAt: "2026-01-02T10:00:00Z", source: "https://source.example/air" });
  const unsubscribeToken = service.unsubscribeToken(alert.id);
  assert.equal(service.unsubscribeAlert(unsubscribeToken), true);
  assert.equal(service.activeAlerts().length, 0);
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const secondAlert = service.activeAlerts()[0];
  await service.evaluateAndNotify({ alertId: secondAlert.id, observations: [{ category: "mala" }], barrio, publishedAt: "2026-01-02T10:00:00Z", source: "https://source.example/air" });
  assert.equal(service.unsubscribe(service.allUnsubscribeToken(secondAlert.id)), true);
  assert.equal(service.suppressionCount(), 1);
});
