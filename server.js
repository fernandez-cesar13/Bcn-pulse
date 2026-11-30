import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { BICING_CANONICAL_SOURCE, createBicingLayerResult, normalizeBicingFeeds } from "./src/domain.js";

const root = fileURLToPath(new URL(".", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const bicingFeeds = {
  information: `${BICING_CANONICAL_SOURCE}station_information`,
  status: `${BICING_CANONICAL_SOURCE}station_status`
};
let lastBicingResult = null;

async function bicingResponse(response) {
  try {
    const [informationResponse, statusResponse] = await Promise.all([
      fetch(bicingFeeds.information),
      fetch(bicingFeeds.status)
    ]);
    if (!informationResponse.ok || !statusResponse.ok) throw new Error("Bicing feed unavailable");
    const result = normalizeBicingFeeds(await informationResponse.json(), await statusResponse.json());
    lastBicingResult = result;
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

createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/api/bicing") return bicingResponse(response);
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
