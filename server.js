import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
createServer(async (request, response) => {
  const requested = request.url === "/" ? "/public/index.html" : request.url;
  const file = normalize(join(root, requested));
  if (!file.startsWith(root)) return response.writeHead(403).end();
  try {
    response.writeHead(200, { "Content-Type": types[extname(file)] ?? "application/octet-stream" });
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(process.env.PORT ?? 4173, () => console.log("BCN Pulse: http://localhost:4173"));
