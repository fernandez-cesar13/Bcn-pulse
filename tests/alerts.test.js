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

test("la baja individual y global eliminan alertas", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const alert = service.activeAlerts()[0];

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

async function verifiedAlert(service, email = "ana@example.com", condition = ALERT_CONDITIONS.AIR_BAD) {
  const before = new Set(service.activeAlerts().map((alert) => alert.id));
  await service.requestAlert({ email, barrioId: barrio.id, condition });
  service.verifyEmail(service.pendingVerificationTokens().at(-1));
  return service.activeAlerts().find((alert) => !before.has(alert.id));
}

const badAir = { observations: [{ category: "mala" }], barrio, publishedAt: "2026-01-02T10:00:00Z", source: "https://source.example/air" };

test("un rebote permanente pausa la Alerta y una Alerta pausada no vuelve a avisar sola", async () => {
  const sent = [];
  let now = new Date("2026-01-02T10:00:00Z");
  const service = createAlertService({ now: () => now, sendEmail: (message) => sent.push(message) });
  const alert = await verifiedAlert(service);

  service.recordPermanentBounce(alert.id);
  assert.equal(service.activeAlerts()[0].status, "paused");

  assert.equal(await service.evaluateAndNotify({ alertId: alert.id, ...badAir }), false);
  now = new Date("2026-01-05T10:00:00Z");
  assert.equal(await service.evaluateAndNotify({ alertId: alert.id, ...badAir }), false);
  assert.equal(sent.filter((message) => message.kind === "alert").length, 0);
  assert.equal(service.activeAlerts()[0].status, "paused");
});

test("pedir una nueva confirmación responde igual exista o no la persona y solo envía correo si hay Alertas pausadas", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  const paused = await verifiedAlert(service, "ana@example.com");
  await verifiedAlert(service, "luis@example.com");
  service.recordPermanentBounce(paused.id);
  sent.length = 0;

  const answers = [
    await service.requestReactivation({ email: " ANA@example.com " }),
    await service.requestReactivation({ email: "luis@example.com" }),
    await service.requestReactivation({ email: "nadie@example.com" })
  ];

  answers.forEach((answer) => assert.deepEqual(answer, { accepted: true }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].kind, "reactivation");
  assert.equal(sent[0].to, "ana@example.com");
  assert.match(sent[0].text, /\/reactivate\?token=/);
  assert.doesNotMatch(sent[0].text, /\/api\//);
  assert.match(sent[0].text, new RegExp(barrio.name));
  assert.match(sent[0].text, /caduca/i);
  await assert.rejects(service.requestReactivation({ email: "no-es-un-correo" }), /Invalid email/);
});

const reactivationTokens = (message) => [...message.text.matchAll(/https?:\/\/\S+?(?=\.?\s|$)/g)].map(([url]) => new URL(url).searchParams.get("token"));
const reactivationToken = (message) => reactivationTokens(message)[0];

test("cada Alerta pausada recibe su propio enlace, que la reactiva solo a ella y una sola vez", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  const air = await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.AIR_BAD);
  const works = await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.WORKS_NEW);
  const other = await verifiedAlert(service, "luis@example.com", ALERT_CONDITIONS.AIR_BAD);
  service.recordPermanentBounce(air.id);
  service.recordPermanentBounce(works.id);
  service.recordPermanentBounce(other.id);
  sent.length = 0;
  await service.requestReactivation({ email: "ana@example.com" });
  assert.equal(sent.length, 1);
  assert.match(sent[0].text, /Calidad del aire mala/);
  assert.match(sent[0].text, /Obra nueva/);
  const [airToken, worksToken] = reactivationTokens(sent[0]);
  const statusOf = (id) => service.activeAlerts().find((alert) => alert.id === id).status;

  assert.deepEqual(service.confirmReactivation(airToken), { reactivated: true });
  assert.equal(statusOf(air.id), "active");
  assert.equal(statusOf(works.id), "paused");
  assert.equal(statusOf(other.id), "paused");
  assert.equal(await service.evaluateAndNotify({ alertId: air.id, ...badAir }), true);

  service.recordPermanentBounce(air.id);
  assert.deepEqual(service.confirmReactivation(airToken), { reactivated: false, reason: "invalid-token" });
  assert.equal(statusOf(air.id), "paused");
  assert.deepEqual(service.confirmReactivation(worksToken), { reactivated: true });
  assert.equal(statusOf(works.id), "active");
});

test("pedir otra confirmación solo envía enlaces para las Alertas pausadas que no tienen uno vigente", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  const air = await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.AIR_BAD);
  const works = await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.WORKS_NEW);
  service.recordPermanentBounce(air.id);
  await service.requestReactivation({ email: "ana@example.com" });
  service.recordPermanentBounce(works.id);
  await service.requestReactivation({ email: "ana@example.com" });
  await service.requestReactivation({ email: "ana@example.com" });

  const emails = sent.filter((message) => message.kind === "reactivation");
  assert.equal(emails.length, 2);
  assert.equal(reactivationTokens(emails[1]).length, 1);
  assert.match(emails[1].text, /Obra nueva/);
  assert.doesNotMatch(emails[1].text, /Calidad del aire mala/);
});

test("la baja de una Alerta pausada invalida su enlace de reactivación", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  const air = await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.AIR_BAD);
  await verifiedAlert(service, "ana@example.com", ALERT_CONDITIONS.WORKS_NEW);
  service.recordPermanentBounce(air.id);
  await service.requestReactivation({ email: "ana@example.com" });
  const token = reactivationToken(sent.at(-1));
  service.unsubscribeAlert(service.unsubscribeToken(air.id));

  assert.deepEqual(service.confirmReactivation(token), { reactivated: false, reason: "invalid-token" });
});

test("un enlace de confirmación caducado o inventado no reactiva la Alerta, y se puede pedir otro al caducar", async () => {
  const sent = [];
  let now = new Date("2026-01-02T10:00:00Z");
  const service = createAlertService({ now: () => now, verificationTtlMs: 60_000, sendEmail: (message) => sent.push(message) });
  const alert = await verifiedAlert(service);
  service.recordPermanentBounce(alert.id);
  await service.requestReactivation({ email: "ana@example.com" });
  await service.requestReactivation({ email: "ana@example.com" });
  assert.equal(sent.filter((message) => message.kind === "reactivation").length, 1);
  const expired = reactivationToken(sent.at(-1));

  now = new Date("2026-01-02T10:01:00Z");
  assert.deepEqual(service.confirmReactivation(expired), { reactivated: false, reason: "invalid-token" });
  assert.deepEqual(service.confirmReactivation("no-existe"), { reactivated: false, reason: "invalid-token" });
  assert.deepEqual(service.confirmReactivation(null), { reactivated: false, reason: "invalid-token" });
  assert.equal(service.activeAlerts()[0].status, "paused");

  await service.requestReactivation({ email: "ana@example.com" });
  assert.equal(sent.filter((message) => message.kind === "reactivation").length, 2);
  assert.deepEqual(service.confirmReactivation(reactivationToken(sent.at(-1))), { reactivated: true });
});

test("pedir una nueva confirmación no espera al transporte de correo ni falla si este falla", async () => {
  let release;
  const blocked = new Promise((resolve) => { release = resolve; });
  const failing = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => {
    if (message.kind === "reactivation") throw new Error("SMTP caído");
  } });
  const slow = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => message.kind === "reactivation" ? blocked : undefined });
  for (const service of [failing, slow]) service.recordPermanentBounce((await verifiedAlert(service)).id);

  assert.deepEqual(await failing.requestReactivation({ email: "ana@example.com" }), { accepted: true });
  const answer = await Promise.race([slow.requestReactivation({ email: "ana@example.com" }), new Promise((resolve) => setTimeout(() => resolve("esperó al correo"), 50))]);
  assert.deepEqual(answer, { accepted: true });
  release();
});

test("la baja de la última Alerta invalida los enlaces de reactivación pendientes", async () => {
  const sent = [];
  const service = createAlertService({ now: clock("2026-01-02T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  const first = await verifiedAlert(service);
  service.recordPermanentBounce(first.id);
  await service.requestReactivation({ email: "ana@example.com" });
  const staleToken = reactivationToken(sent.at(-1));
  service.unsubscribeAlert(service.unsubscribeToken(first.id));

  const second = await verifiedAlert(service);
  service.recordPermanentBounce(second.id);
  assert.deepEqual(service.confirmReactivation(staleToken), { reactivated: false, reason: "invalid-token" });
  assert.equal(service.activeAlerts()[0].status, "paused");
});

test("si el enlace de verificación caduca sin usarse, se puede pedir otro", async () => {
  const sent = [];
  let now = new Date("2026-01-02T10:00:00Z");
  const service = createAlertService({ now: () => now, verificationTtlMs: 60_000, sendEmail: (message) => sent.push(message) });
  const request = { email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD };

  await service.requestAlert(request);
  now = new Date("2026-01-02T10:01:01Z");
  await service.requestAlert(request);

  assert.equal(sent.length, 2);
  assert.deepEqual(service.verifyEmail(sent[1].verificationToken), { verified: true, alertCount: 1 });
});

test("si el correo de verificación no se puede enviar, la siguiente solicitud lo vuelve a intentar", async () => {
  const sent = [];
  let transportDown = true;
  const service = createAlertService({
    sendEmail: async (message) => {
      if (transportDown) throw new Error("SMTP caído");
      sent.push(message);
    }
  });
  const request = { email: "ana@example.com", barrioId: barrio.id, condition: ALERT_CONDITIONS.AIR_BAD };

  await assert.rejects(service.requestAlert(request));
  transportDown = false;
  await service.requestAlert(request);

  assert.equal(sent.length, 1);
});
