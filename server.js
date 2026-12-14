import { createServer } from "node:http";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { AIR_CANONICAL_SOURCE, AIR_REFRESH_INTERVAL_MS, BICING_CANONICAL_SOURCE, TRAFFIC_CANONICAL_SOURCE, WORKS_CANONICAL_SOURCE, DATA_STATUS, createAirQualityLayerResult, createBicingLayerResult, createTrafficLayerResult, normalizeAirQualityFeed, normalizeBicingFeeds, normalizeTrafficFeed, createWorksTracker, createWorksLayerResult, createHistoricalStore, queryHistorical, filterAirObservationsByBarrio, filterWorksObservationsByBarrio } from "./src/domain.js";
import { AIR_OPEN_DATA_BCN_URL, airFeedFromOpenDataBcn } from "./src/air-open-data-bcn.js";
import { ingestObservedWorks } from "./src/observed-works.js";
import { barrios } from "./src/fixtures/barrios.js";
import { ALERT_CONDITIONS, createAlertService } from "./src/alerts.js";
import { createRetryPolicy } from "./src/operations.js";
import { createSQLiteStateStore } from "./src/storage.js";
import { createSmtpTransport } from "./src/email.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
// Lo único del proyecto que se sirve: la raíz también contiene .env, .git y la base de datos.
const publicDirectories = ["public", "src"].map((name) => join(root, name) + sep);
const publicFiles = new Set([join(root, "docs", "metodologia.md")]);
const bicingFeeds = {
  information: `${BICING_CANONICAL_SOURCE}station_information`,
  status: `${BICING_CANONICAL_SOURCE}station_status`
};
let lastBicingResult = null;
let lastAirResult = null;
let lastAirFetchAt = -Infinity;
let lastTrafficResult = null;
let lastWorksResult = null;
const databaseFile = process.env.SQLITE_PATH ?? join(root, "data", "bcn-pulse.sqlite");
mkdirSync(dirname(databaseFile), { recursive: true });
const alertPersistence = createSQLiteStateStore(databaseFile, "alerts");
const historyPersistence = createSQLiteStateStore(databaseFile, "history");
const worksPersistence = createSQLiteStateStore(databaseFile, "works");
const worksTracker = createWorksTracker(new Set(), { persistence: worksPersistence });
const historicalStore = createHistoricalStore({ persistence: historyPersistence });
const emailTransport = process.env.SMTP_HOST
  ? createSmtpTransport()
  : async () => { throw new Error("SMTP no configurado"); };
const alertService = createAlertService({
  appUrl: process.env.APP_URL ?? "http://localhost:4173",
  sendEmail: emailTransport,
  persistence: alertPersistence
});
const sourceRetryPolicy = createRetryPolicy({
  retries: Number(process.env.SOURCE_RETRIES ?? 2),
  delayMs: Number(process.env.SOURCE_RETRY_DELAY_MS ?? 250)
});

async function fetchWithLimitedRetries(url) {
  const result = await sourceRetryPolicy.run(async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Source responded ${response.status}`);
    return response;
  });
  if (!result.ok) {
    const contact = process.env.TECHNICAL_CONTACT_EMAIL ?? "contacto técnico no configurado";
    console.error(`[BCN Pulse] fallo de ingesta tras ${result.attempts} intentos; contactar: ${contact}`, result.error);
    if (process.env.TECHNICAL_CONTACT_WEBHOOK_URL) {
      try {
        await fetch(process.env.TECHNICAL_CONTACT_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind: "ingestion-failure", source: url, attempts: result.attempts, contact })
        });
      } catch (notificationError) {
        console.error("[BCN Pulse] no se pudo notificar al contacto técnico", notificationError);
      }
    }
    throw result.error;
  }
  return result.value;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => { body += chunk; });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error("Invalid JSON")); }
    });
    request.on("error", reject);
  });
}

function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(value));
}

async function notifyAlerts(condition, result) {
  if (result.status !== DATA_STATUS.AVAILABLE) return;
  await Promise.all(alertService.activeAlerts()
    .filter((alert) => alert.condition === condition)
    .map(async (alert) => {
      const barrio = barrios.find((item) => item.id === alert.barrioId);
      if (!barrio) return;
      const selected = condition === ALERT_CONDITIONS.AIR_BAD
        ? filterAirObservationsByBarrio(result, barrio)
        : filterWorksObservationsByBarrio(result, barrio);
      await alertService.evaluateAndNotify({
        alertId: alert.id, observations: selected.observations,
        barrio, publishedAt: result.publishedAt, source: result.source
      });
    }));
}

async function alertRequest(request, response) {
  try {
    const body = await readJson(request);
    const result = await alertService.requestAlert(body);
    return json(response, 202, result);
  } catch {
    return json(response, 400, { error: "Solicitud de Alerta no válida" });
  }
}

async function reactivationRequest(request, response) {
  try {
    const body = await readJson(request);
    const result = await alertService.requestReactivation(body);
    return json(response, 202, result);
  } catch {
    return json(response, 400, { error: "Solicitud de reactivación no válida" });
  }
}

async function reactivationConfirm(request, response) {
  try {
    const { token } = await readJson(request);
    const result = alertService.confirmReactivation(token);
    return json(response, result.reactivated ? 200 : 400, result);
  } catch {
    return json(response, 400, { error: "Confirmación de reactivación no válida" });
  }
}

async function reactivatePage(response) {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(await readFile(join(root, "public", "reactivate.html")));
}

function alertAction(request, response, action) {
  const url = new URL(request.url, "http://localhost");
  try {
    if (action === "verify") {
      const result = alertService.verifyEmail(url.searchParams.get("token"));
      return json(response, result.verified ? 200 : 400, result);
    }
    if (action === "unsubscribe") {
      const token = url.searchParams.get("token");
      const removed = alertService.unsubscribeAlert(token);
      return json(response, removed ? 200 : 404, { removed });
    }
    const removed = alertService.unsubscribe(url.searchParams.get("token"));
    return json(response, removed ? 200 : 404, { removed });
  } catch {
    return json(response, 400, { error: "Acción de Alerta no válida" });
  }
}

async function unsubscribePage(response) {
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(await readFile(join(root, "public", "unsubscribe.html")));
}

async function bicingResponse(response) {
  try {
    const [informationResponse, statusResponse] = await Promise.all([
      fetchWithLimitedRetries(bicingFeeds.information),
      fetchWithLimitedRetries(bicingFeeds.status)
    ]);
    const result = normalizeBicingFeeds(await informationResponse.json(), await statusResponse.json());
    lastBicingResult = result;
    historicalStore.record("bicing", result);
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    const result = lastBicingResult
      ? createBicingLayerResult(lastBicingResult)
      : { status: "unavailable", observations: [], publishedAt: null, source: BICING_CANONICAL_SOURCE };
    response.end(JSON.stringify(result));
  }
}

// Open Data BCN publica CSV; una fuente propia en AIR_QUALITY_API_URL puede dar ese CSV o JSON.
function airFeedFrom(body, url) {
  if (!/^\s*[[{]/.test(body)) {
    return airFeedFromOpenDataBcn(body, url === AIR_OPEN_DATA_BCN_URL ? {} : { source: url });
  }
  const payload = JSON.parse(body);
  return Array.isArray(payload) ? { source: url, data: payload } : { ...payload, source: payload.source ?? url };
}

async function airResponse(response) {
  try {
    if (Date.now() - lastAirFetchAt < AIR_REFRESH_INTERVAL_MS) return json(response, 200, createAirQualityLayerResult(lastAirResult));
    const url = process.env.AIR_QUALITY_API_URL || AIR_OPEN_DATA_BCN_URL;
    const sourceResponse = await fetchWithLimitedRetries(url);
    const result = normalizeAirQualityFeed(airFeedFrom(await sourceResponse.text(), url));
    lastAirResult = result;
    if (result.status !== DATA_STATUS.UNAVAILABLE) lastAirFetchAt = Date.now();
    historicalStore.record("air", result);
    await notifyAlerts(ALERT_CONDITIONS.AIR_BAD, result);
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    const result = lastAirResult
      ? createAirQualityLayerResult(lastAirResult)
      : { status: "unavailable", observations: [], publishedAt: null, source: AIR_CANONICAL_SOURCE };
    response.end(JSON.stringify(result));
  }
}

async function trafficResponse(response) {
  try {
    if (!process.env.TRAFFIC_API_URL) throw new Error("Traffic source not configured");
    const sourceResponse = await fetchWithLimitedRetries(process.env.TRAFFIC_API_URL);
    const result = normalizeTrafficFeed(await sourceResponse.json());
    if (result.status !== "unavailable") lastTrafficResult = result;
    if (result.status !== "unavailable") historicalStore.record("traffic", result);
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    const result = lastTrafficResult
      ? createTrafficLayerResult(lastTrafficResult)
      : { status: "unavailable", observations: [], publishedAt: null, source: TRAFFIC_CANONICAL_SOURCE };
    response.end(JSON.stringify(result));
  }
}

async function worksResponse(response) {
  try {
    if (!process.env.WORKS_API_URL) throw new Error("Works source not configured");
    const sourceResponse = await fetchWithLimitedRetries(process.env.WORKS_API_URL);
    const result = await ingestObservedWorks({
      feed: await sourceResponse.json(),
      now: Date.now(),
      tracker: worksTracker,
      historicalStore,
      alertService
    });
    if (result.status !== "unavailable") lastWorksResult = result;
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    const result = lastWorksResult
      ? createWorksLayerResult(lastWorksResult)
      : { status: "unavailable", observations: [], publishedAt: null, source: WORKS_CANONICAL_SOURCE };
    response.end(JSON.stringify(result));
  }
}

async function historyResponse(request, response) {
  const url = new URL(request.url, "http://localhost");
  try {
    const result = queryHistorical(historicalStore, {
      layer: url.searchParams.get("layer"),
      barrioId: url.searchParams.get("barrio"),
      barrio: barrios.find((item) => item.id === url.searchParams.get("barrio"))
    });
    response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(result));
  } catch {
    response.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ error: "Consulta histórica no válida" }));
  }
}

createServer(async (request, response) => {
  if (!URL.canParse(request.url, "http://localhost")) return response.writeHead(400).end("Bad request");
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/api/alerts/request" && request.method === "POST") return alertRequest(request, response);
  if (pathname === "/api/alerts/verify" && request.method === "GET") return alertAction(request, response, "verify");
  if (pathname === "/api/alerts/reactivation" && request.method === "POST") return reactivationRequest(request, response);
  if (pathname === "/api/alerts/reactivate" && request.method === "POST") return reactivationConfirm(request, response);
  if (pathname === "/reactivate" && request.method === "GET") return reactivatePage(response);
  if (pathname === "/api/alerts/unsubscribe" && request.method === "GET") return alertAction(request, response, "unsubscribe");
  if (pathname === "/api/alerts/unsubscribe-all" && request.method === "GET") return alertAction(request, response, "unsubscribe-all");
  if ((pathname === "/unsubscribe" || pathname === "/unsubscribe-all") && request.method === "GET") return unsubscribePage(response);
  if (pathname === "/api/bicing") return bicingResponse(response);
  if (pathname === "/api/air") return airResponse(response);
  if (pathname === "/api/traffic") return trafficResponse(response);
  if (pathname === "/api/works") return worksResponse(response);
  if (pathname === "/api/history") return historyResponse(request, response);
  const requested = pathname === "/" ? "/public/index.html" : pathname;
  const file = normalize(join(root, requested));
  if (!publicFiles.has(file) && !publicDirectories.some((directory) => file.startsWith(directory))) {
    return response.writeHead(404).end("Not found");
  }
  let content;
  try {
    content = await readFile(file);
  } catch {
    return response.writeHead(404).end("Not found");
  }
  response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
  response.end(content);
}).listen(process.env.PORT ?? 4173, () => console.log("BCN Pulse: http://localhost:4173"));
