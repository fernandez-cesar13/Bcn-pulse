import { createHash, randomUUID } from "node:crypto";
import { airReadingActivatesBadAlert } from "./air-quality.js";
import { barrios } from "./fixtures/barrios.js";

export const ALERT_CONDITIONS = Object.freeze({
  AIR_BAD: "air-bad",
  WORKS_NEW: "works-new"
});

const CONDITION_LABELS = Object.freeze({
  [ALERT_CONDITIONS.AIR_BAD]: "Calidad del aire mala",
  [ALERT_CONDITIONS.WORKS_NEW]: "Obra nueva"
});

const DEFAULT_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const MADRID_TIME_ZONE = "Europe/Madrid";

export function madridDay(value) {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MADRID_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  return `${parts.find((part) => part.type === "year").value}-${parts.find((part) => part.type === "month").value}-${parts.find((part) => part.type === "day").value}`;
}

function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase();
}

function emailKey(email) {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

function isBadAir(observation) {
  return airReadingActivatesBadAlert(observation);
}

function validateEmail(email) {
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizeEmail(email))) throw new Error("Invalid email");
}

function validateRequest({ email, barrioId, condition }) {
  validateEmail(email);
  if (!barrios.some((barrio) => barrio.id === barrioId)) throw new Error("Unknown barrio");
  if (!Object.values(ALERT_CONDITIONS).includes(condition)) throw new Error("Unknown condition");
}

export function createAlertService({
  now = () => new Date(),
  sendEmail = async () => {},
  appUrl = "http://localhost:4173",
  verificationTtlMs = DEFAULT_VERIFICATION_TTL_MS,
  persistence = null
} = {}) {
  const subscribers = new Map();
  const alerts = new Map();
  const verificationTokens = new Map();
  const reactivationTokens = new Map();
  const suppressions = new Set();
  const workIdsByAlert = new Map();

  const save = () => persistence?.save({
    subscribers: [...subscribers.values()],
    alerts: [...alerts.values()],
    verificationTokens: [...verificationTokens.entries()],
    reactivationTokens: [...reactivationTokens.entries()],
    suppressions: [...suppressions],
    workIdsByAlert: [...workIdsByAlert.entries()].map(([id, ids]) => [id, [...ids]])
  });
  const stored = persistence?.load();
  if (stored) {
    stored.subscribers?.forEach((item) => subscribers.set(item.key, item));
    stored.alerts?.forEach((item) => alerts.set(item.id, item));
    stored.verificationTokens?.forEach(([token, item]) => verificationTokens.set(token, item));
    stored.reactivationTokens?.forEach(([token, item]) => reactivationTokens.set(token, item));
    stored.suppressions?.forEach((key) => suppressions.add(key));
    stored.workIdsByAlert?.forEach(([id, ids]) => workIdsByAlert.set(id, new Set(ids)));
  }

  const verificationUrl = (token) => `${appUrl}/api/alerts/verify?token=${encodeURIComponent(token)}`;
  const reactivationUrl = (token) => `${appUrl}/reactivate?token=${encodeURIComponent(token)}`;
  const unsubscribeUrl = (token) => `${appUrl}/unsubscribe?token=${encodeURIComponent(token)}`;
  const allUnsubscribeUrl = (token) => `${appUrl}/unsubscribe-all?token=${encodeURIComponent(token)}`;

  function forgetPendingLinks(subscriberKey) {
    for (const tokens of [verificationTokens, reactivationTokens]) {
      for (const [token, entry] of tokens) {
        if (entry.subscriberKey === subscriberKey) tokens.delete(token);
      }
    }
  }

  function alertFor(id) {
    const alert = alerts.get(id);
    if (!alert) throw new Error("Unknown alert");
    return alert;
  }

  async function requestAlert(input) {
    validateRequest(input);
    const email = normalizeEmail(input.email);
    const key = emailKey(email);
    if (suppressions.has(key)) return { accepted: true };
    const subscriber = subscribers.get(key) ?? { key, email, verified: false, allUnsubscribeToken: randomUUID() };
    subscribers.set(key, subscriber);
    const alreadyExists = [...alerts.values()].some((alert) =>
      alert.subscriberKey === key && alert.barrioId === input.barrioId && alert.condition === input.condition
    );
    const currentTime = new Date(now()).getTime();
    const pending = [...verificationTokens.values()].some((entry) =>
      entry.subscriberKey === key && entry.barrioId === input.barrioId && entry.condition === input.condition
      && currentTime < entry.expiresAt
    );
    if (!alreadyExists && !pending) {
      const token = randomUUID();
      verificationTokens.set(token, {
        subscriberKey: key, barrioId: input.barrioId, condition: input.condition,
        expiresAt: currentTime + verificationTtlMs
      });
      save();
      try {
        await sendEmail({
          kind: "verification",
          to: email,
          verificationToken: token,
          unsubscribeToken: null,
          text: `Enlace para verificar tu Alerta: ${verificationUrl(token)}. Este enlace caduca.`
        });
      } catch (error) {
        verificationTokens.delete(token);
        save();
        throw error;
      }
    }
    return { accepted: true };
  }

  function verifyEmail(token) {
    const entry = verificationTokens.get(token);
    verificationTokens.delete(token);
    if (!entry || new Date(now()).getTime() >= entry.expiresAt) return { verified: false, reason: "invalid-token" };
    const alert = {
      id: randomUUID(),
      subscriberKey: entry.subscriberKey,
      barrioId: entry.barrioId,
      condition: entry.condition,
      status: "active",
      lastSentDay: null,
      airActive: false,
      unsubscribeToken: randomUUID()
    };
    const duplicate = [...alerts.values()].find((candidate) =>
      candidate.subscriberKey === alert.subscriberKey && candidate.barrioId === alert.barrioId && candidate.condition === alert.condition
    );
    if (!duplicate) alerts.set(alert.id, alert);
    const subscriber = subscribers.get(entry.subscriberKey);
    subscriber.verified = true;
    save();
    return { verified: true, alertCount: duplicate ? 0 : 1 };
  }

  function activeAlerts() {
    return [...alerts.values()].filter((alert) => alert.status !== "deleted").map((alert) => ({ ...alert }));
  }

  async function evaluateAndNotify({ alertId, observations = [], barrio, publishedAt = null, source = null } = {}) {
    const alert = alertFor(alertId);
    if (alert.status !== "active") return false;
    const currentDay = madridDay(now());
    let detected = null;
    let detectedAt = publishedAt;
    if (alert.condition === ALERT_CONDITIONS.AIR_BAD) {
      const badReading = observations.find(isBadAir);
      const active = Boolean(badReading);
      detectedAt = badReading?.publishedAt ?? publishedAt;
      if (active && (!alert.airActive || alert.lastSentDay !== currentDay)) detected = "Calidad del aire mala";
      alert.airActive = active;
    } else {
      const seen = workIdsByAlert.get(alert.id) ?? new Set();
      workIdsByAlert.set(alert.id, seen);
      const newWork = observations.find((observation) =>
        observation.isNew === true && observation.officialId && !seen.has(String(observation.officialId))
      );
      observations.forEach((observation) => {
        if (observation.officialId) seen.add(String(observation.officialId));
      });
      if (newWork) detected = `Obra nueva: ${newWork.description ?? newWork.location ?? newWork.officialId}`;
    }
    if (!detected || alert.lastSentDay === currentDay) return false;
    const subscriber = subscribers.get(alert.subscriberKey);
    if (!subscriber) return false;
    const unsubscribeToken = alert.unsubscribeToken;
    const allToken = subscriber.allUnsubscribeToken;
    const text = [
      `Barrio: ${barrio.name}`,
      `Hecho detectado: ${detected}`,
      `Hora publicada: ${detectedAt ?? "no publicada"}`,
      `BCN Pulse: ${appUrl}`,
      `Fuente canónica: ${source ?? "no publicada"}`,
      `Baja de esta Alerta: ${unsubscribeUrl(unsubscribeToken)}`,
      `Cancelar todas las Alertas: ${allUnsubscribeUrl(allToken)}`
    ].join("\n");
    // Reserve the daily slot before awaiting an external transport. This
    // prevents concurrent feed refreshes from sending duplicate messages.
    alert.lastSentDay = currentDay;
    save();
    await sendEmail({
      kind: "alert", to: subscriber.email, alertId: alert.id, text, detected,
      unsubscribeToken, allUnsubscribeToken: allToken
    });
    return true;
  }

  function unsubscribe(token) {
    const subscriber = [...subscribers.values()].find((candidate) =>
      candidate.allUnsubscribeToken === token
    );
    if (!subscriber) return false;
    for (const [id, alert] of alerts) {
      if (alert.subscriberKey === subscriber.key) alerts.delete(id);
    }
    forgetPendingLinks(subscriber.key);
    subscribers.delete(subscriber.key);
    suppressions.add(subscriber.key);
    save();
    return true;
  }

  function unsubscribeAlert(token) {
    const alert = [...alerts.values()].find((candidate) => candidate.unsubscribeToken === token);
    if (!alert) return false;
    alerts.delete(alert.id);
    for (const [token, entry] of reactivationTokens) {
      if (entry.alertId === alert.id) reactivationTokens.delete(token);
    }
    if (![...alerts.values()].some((candidate) => candidate.subscriberKey === alert.subscriberKey)) {
      const subscriber = subscribers.get(alert.subscriberKey);
      subscribers.delete(alert.subscriberKey);
      forgetPendingLinks(alert.subscriberKey);
      if (subscriber) subscriber.allUnsubscribeToken = null;
    }
    save();
    return true;
  }

  function recordPermanentBounce(alertId) {
    const alert = alertFor(alertId);
    alert.status = "paused";
    save();
    return true;
  }

  async function requestReactivation({ email } = {}) {
    validateEmail(email);
    const key = emailKey(email);
    const subscriber = subscribers.get(key);
    const currentTime = new Date(now()).getTime();
    const withLiveLink = new Set([...reactivationTokens.values()]
      .filter((entry) => currentTime < entry.expiresAt)
      .map((entry) => entry.alertId));
    const needingLink = [...alerts.values()].filter((alert) =>
      alert.subscriberKey === key && alert.status === "paused" && !withLiveLink.has(alert.id)
    );
    // Same answer, status and timing whether or not the address is known or has
    // paused Alertas, and at most one live link per Alerta so the form cannot
    // flood a mailbox. The email is therefore sent without awaiting the transport.
    if (!subscriber || needingLink.length === 0) return { accepted: true };
    const links = needingLink.map((alert) => {
      const token = randomUUID();
      reactivationTokens.set(token, { subscriberKey: key, alertId: alert.id, expiresAt: currentTime + verificationTtlMs });
      return { alertId: alert.id, token };
    });
    save();
    const lines = links.map(({ alertId, token }) => {
      const alert = alerts.get(alertId);
      const barrioName = barrios.find((barrio) => barrio.id === alert.barrioId)?.name ?? alert.barrioId;
      return `- ${CONDITION_LABELS[alert.condition]} en ${barrioName}: ${reactivationUrl(token)}`;
    });
    const text = [
      "Confirma tu correo para reactivar cada Alerta pausada con su propio enlace:",
      ...lines,
      "Cada enlace caduca y solo puede usarse una vez."
    ].join("\n");
    (async () => sendEmail({ kind: "reactivation", to: subscriber.email, links, unsubscribeToken: null, text }))()
      .catch((error) => console.error("[BCN Pulse] no se pudo enviar el correo de reactivación", error.message));
    return { accepted: true };
  }

  function confirmReactivation(token) {
    const entry = reactivationTokens.get(token);
    reactivationTokens.delete(token);
    const alert = entry && alerts.get(entry.alertId);
    const valid = alert && alert.status === "paused" && new Date(now()).getTime() < entry.expiresAt;
    if (valid) {
      alert.status = "active";
      alert.airActive = false;
    }
    save();
    return valid ? { reactivated: true } : { reactivated: false, reason: "invalid-token" };
  }

  return {
    requestAlert, verifyEmail, evaluateAndNotify, activeAlerts, unsubscribe, unsubscribeAlert,
    recordPermanentBounce, requestReactivation, confirmReactivation,
    pendingVerificationTokens: () => [...verificationTokens.keys()],
    unsubscribeToken: (alertId) => {
      const alert = alertFor(alertId);
      return alert.unsubscribeToken;
    },
    allUnsubscribeToken: (alertId) => {
      const alert = alertFor(alertId);
      return subscribers.get(alert.subscriberKey)?.allUnsubscribeToken ?? null;
    },
    suppressionCount: () => suppressions.size
  };
}
