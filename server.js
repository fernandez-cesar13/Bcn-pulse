import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { AIR_CANONICAL_SOURCE, BICING_CANONICAL_SOURCE, TRAFFIC_CANONICAL_SOURCE, WORKS_CANONICAL_SOURCE, createAirQualityLayerResult, createBicingLayerResult, createTrafficLayerResult, normalizeAirQualityFeed, normalizeBicingFeeds, normalizeTrafficFeed, normalizeWorksFeed, createWorksTracker, createWorksLayerResult, createHistoricalStore, queryHistorical } from "./src/domain.js";
import { barrios } from "./src/fixtures/barrios.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const bicingFeeds = {
  information: `${BICING_CANONICAL_SOURCE}station_information`,
  status: `${BICING_CANONICAL_SOURCE}station_status`
};
let lastBicingResult = null;
let lastAirResult = null;
let lastTrafficResult = null;
let lastWorksResult = null;
const worksTracker = createWorksTracker();
const historicalStore = createHistoricalStore();

async function bicingResponse(response) {
  try {
    const [informationResponse, statusResponse] = await Promise.all([
      fetch(bicingFeeds.information),
      fetch(bicingFeeds.status)
    ]);
    if (!informationResponse.ok || !statusResponse.ok) throw new Error("Bicing feed unavailable");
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

async function airResponse(response) {
  try {
    if (!process.env.AIR_QUALITY_API_URL) throw new Error("Air source not configured");
    const sourceResponse = await fetch(process.env.AIR_QUALITY_API_URL);
    if (!sourceResponse.ok) throw new Error("Air feed unavailable");
    const result = normalizeAirQualityFeed(await sourceResponse.json());
    lastAirResult = result;
    historicalStore.record("air", result);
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
    const sourceResponse = await fetch(process.env.TRAFFIC_API_URL);
    if (!sourceResponse.ok) throw new Error("Traffic feed unavailable");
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
    const sourceResponse = await fetch(process.env.WORKS_API_URL);
    if (!sourceResponse.ok) throw new Error("Works feed unavailable");
    const result = normalizeWorksFeed(await sourceResponse.json(), Date.now(), worksTracker);
    if (result.status !== "unavailable") lastWorksResult = result;
    if (result.status !== "unavailable") historicalStore.record("works", result);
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
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/api/bicing") return bicingResponse(response);
  if (pathname === "/api/air") return airResponse(response);
  if (pathname === "/api/traffic") return trafficResponse(response);
  if (pathname === "/api/works") return worksResponse(response);
  if (pathname === "/api/history") return historyResponse(request, response);
  const requested = pathname === "/" ? "/public/index.html" : pathname;
  const file = normalize(join(root, requested));
  if (!file.startsWith(root)) return response.writeHead(403).end();
  try {
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(process.env.PORT ?? 4173, () => console.log("BCN Pulse: http://localhost:4173"));
