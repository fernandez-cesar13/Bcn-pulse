import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer, connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const serverFile = fileURLToPath(new URL("../server.js", import.meta.url));

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  probe.close();
  await once(probe, "close");
  return port;
}

// `log`, si se pasa, acumula lo que el servidor registra en stderr.
async function startServer(t, env = {}, { log = null } = {}) {
  const port = await freePort();
  const directory = mkdtempSync(join(tmpdir(), "bcn-pulse-"));
  const child = spawn(process.execPath, [serverFile], {
    env: { ...process.env, PORT: String(port), SQLITE_PATH: join(directory, "test.sqlite"), ...env },
    stdio: ["ignore", "pipe", log ? "pipe" : "ignore"]
  });
  child.stderr?.setEncoding("utf8").on("data", (text) => log.push(text));
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await once(child, "exit");
    }
    rmSync(directory, { recursive: true, force: true });
  });
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => { throw new Error("El servidor no ha arrancado"); })
  ]);
  return port;
}

// Petición sin normalizar: fetch resolvería los ".." antes de enviarla.
async function rawStatus(port, target) {
  const socket = connect(port, "127.0.0.1");
  socket.write(`GET ${target} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
  let reply = "";
  for await (const chunk of socket) reply += chunk;
  return Number(reply.split(" ")[1]);
}

test("el servidor entrega la aplicación y los ficheros que cargan sus páginas", async (t) => {
  const port = await startServer(t);
  for (const path of ["/", "/public/app.js", "/public/styles.css", "/public/metodologia.html", "/src/domain.js", "/src/fixtures/barrios.js", "/docs/metodologia.md"]) {
    assert.equal(await rawStatus(port, path), 200, path);
  }
});

test("el servidor no entrega ficheros internos del proyecto", async (t) => {
  const port = await startServer(t);
  for (const path of ["/package.json", "/server.js", "/.gitignore", "/docs/operaciones-y-costes.md", "/public/../package.json", "/public/%2e%2e/package.json", "/src/..%2fpackage.json", "/src/..\\package.json", "/publicidad"]) {
    assert.equal(await rawStatus(port, path), 404, path);
  }
});

test("una dirección mal formada se rechaza sin tumbar el servidor", async (t) => {
  const port = await startServer(t);
  assert.equal(await rawStatus(port, "//"), 400);
  assert.equal(await rawStatus(port, "/"), 200);
});

// Fuente oficial local: responde lo que devuelva `reply` y cuenta las descargas.
async function startSource(t, reply) {
  const source = { downloads: 0 };
  const server = createHttpServer((request, response) => {
    source.downloads += 1;
    const { status = 200, headers = {}, body, hang = false } = reply(source.downloads, request);
    if (hang) return;
    response.writeHead(status, headers).end(body);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  source.url = `http://127.0.0.1:${server.address().port}/`;
  return source;
}

const recordedAir = readFileSync(new URL("./fixtures/qualitat-aire-detall-2026-12-14.csv", import.meta.url), "utf8");
const getAir = async (port) => (await fetch(`http://127.0.0.1:${port}/api/air`)).json();

test("la capa de aire entiende el CSV de Open Data BCN y no lo descarga en cada visita", async (t) => {
  const source = await startSource(t, () => ({ body: recordedAir }));
  const port = await startServer(t, { AIR_QUALITY_API_URL: source.url });

  const first = await getAir(port);
  const second = await getAir(port);

  assert.equal(first.observations.length, 9);
  assert.equal(first.publishedAt, "2026-12-14T04:00:00.000Z");
  assert.equal(first.source, source.url);
  assert.deepEqual(second, first);
  assert.equal(source.downloads, 1);
});

test("la capa de aire sigue aceptando una fuente JSON propia", async (t) => {
  const rows = [{ stationId: "A1", name: "Propia", lat: 41.39, lon: 2.15, contaminant: "NO2", unit: "ug/m3", value: 10, observedAt: "2026-12-14T04:00:00Z" }];
  const source = await startSource(t, () => ({ body: JSON.stringify(rows) }));
  const port = await startServer(t, { AIR_QUALITY_API_URL: source.url });

  const layer = await getAir(port);

  assert.deepEqual(layer.observations.map(({ name }) => name), ["Propia"]);
  assert.equal(layer.source, source.url);
});

test("una respuesta ilegible de la fuente de aire deja la capa no disponible y se reintenta en la siguiente visita", async (t) => {
  const source = await startSource(t, (download) => ({ body: download === 1 ? "<html>Mantenimiento</html>" : recordedAir }));
  const port = await startServer(t, { AIR_QUALITY_API_URL: source.url });

  assert.equal((await getAir(port)).status, "unavailable");
  assert.equal((await getAir(port)).observations.length, 9);
});

const recordedTraffic = readFileSync(new URL("./fixtures/trams-2026-12-14.dat", import.meta.url), "utf8");
const getTraffic = async (port) => (await fetch(`http://127.0.0.1:${port}/api/traffic`)).json();

test("la capa de tráfico entiende el fichero de Open Data BCN y lo descarga una sola vez aunque haya muchas visitas", async (t) => {
  const source = await startSource(t, () => ({ body: recordedTraffic }));
  const port = await startServer(t, { TRAFFIC_API_URL: source.url });

  const layers = await Promise.all(Array.from({ length: 20 }, () => getTraffic(port)));
  layers.push(await getTraffic(port));

  for (const layer of layers) assert.deepEqual(layer, layers[0]);
  assert.equal(layers[0].observations.length, 336);
  assert.equal(layers[0].publishedAt, "2026-12-14T15:10:52.000Z");
  assert.equal(layers[0].source, source.url);
  assert.equal(source.downloads, 1);
});

test("la capa de tráfico sigue aceptando una fuente JSON propia", async (t) => {
  const tramo = { id: "T1", name: "Propio", state: "denso", coordinates: [[2.15, 41.39], [2.16, 41.4]] };
  for (const body of [[tramo], { publishedAt: "2026-12-14T15:10:00Z", observations: [tramo] }]) {
    const source = await startSource(t, () => ({ body: JSON.stringify(body) }));
    const layer = await getTraffic(await startServer(t, { TRAFFIC_API_URL: source.url }));

    assert.deepEqual(layer.observations.map(({ name, state }) => [name, state]), [["Propio", "denso"]]);
    assert.equal(layer.source, source.url);
  }
});

test("una respuesta de tráfico ilegible o sin ningún estado deja la capa no disponible, queda registrada y no se reintenta en cada visita", async (t) => {
  for (const body of ["<html>Manteniment</html>", "1#20261214161052#0#0\r\n2#20261214161052#0#0\r\n"]) {
    const log = [];
    const source = await startSource(t, () => ({ body }));
    const port = await startServer(t, { TRAFFIC_API_URL: source.url }, { log });

    const layer = await getTraffic(port);
    await getTraffic(port);

    assert.equal(layer.status, "unavailable");
    assert.equal(layer.source, "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams");
    assert.equal(source.downloads, 1);
    assert.equal(log.join("").match(/no se pudo procesar la respuesta de tráfico/g)?.length, 1);
  }
});

test("los Tramos que se quedan fuera de la capa de tráfico se registran", async (t) => {
  const log = [];
  const source = await startSource(t, () => ({ body: `${recordedTraffic}540#20261214161052#9#2\r\n` }));
  await getTraffic(await startServer(t, { TRAFFIC_API_URL: source.url }, { log }));

  assert.match(log.join(""), /sin geometría: 535, 536, 537, 538, 539, 540/);
  assert.match(log.join(""), /código desconocido: 540 \(9\)/);
});

test("una fuente de tráfico que no contesta no deja esperando a las visitas", { timeout: 15_000 }, async (t) => {
  const source = await startSource(t, () => ({ hang: true }));
  const port = await startServer(t, { TRAFFIC_API_URL: source.url, SOURCE_TIMEOUT_MS: "50", SOURCE_RETRY_DELAY_MS: "0" });

  const layers = await Promise.all([getTraffic(port), getTraffic(port)]);

  assert.deepEqual(layers.map(({ status }) => status), ["unavailable", "unavailable"]);
  assert.equal(source.downloads, 3);
});

const recordedWorks = readFileSync(new URL("./fixtures/obres-2026-12-14.json", import.meta.url), "utf8");
const getWorks = async (port) => (await fetch(`http://127.0.0.1:${port}/api/works`)).json();
// Para el servidor pasa una hora por cada segundo real.
const FAST_CLOCK = { NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent("const start=Date.now();Date.now=()=>start+performance.now()*3600;")}` };
const twentyMinutes = () => new Promise((resolve) => setTimeout(resolve, 350));

test("la capa de obras entiende el fichero de Open Data BCN, da su hora publicada y lo descarga una sola vez aunque haya muchas visitas", async (t) => {
  const log = [];
  const source = await startSource(t, () => ({ body: recordedWorks, headers: { "Last-Modified": "Mon, 14 Dec 2026 06:31:29 GMT" } }));
  const port = await startServer(t, { WORKS_API_URL: source.url }, { log });

  const layers = await Promise.all(Array.from({ length: 20 }, () => getWorks(port)));
  layers.push(await getWorks(port));

  for (const layer of layers) assert.deepEqual(layer, layers[0]);
  assert.equal(layers[0].observations.length, 6);
  assert.equal(layers[0].observations.some(({ isNew }) => isNew), false);
  assert.equal(layers[0].publishedAt, "2026-12-14T06:31:29.000Z");
  assert.equal(layers[0].source, source.url);
  assert.equal(source.downloads, 1);
  assert.match(log.join(""), /Obras sin posición ni Barrio publicado.*11-2026G0002/);
});

test("las obras del día no se vuelven a pedir, y pasadas 24 horas solo se descargan si el fichero ha cambiado", async (t) => {
  const start = async (publishedAt) => {
    const lastModified = new Date(publishedAt).toUTCString();
    const source = await startSource(t, (download, request) => {
      source.statuses.push(request.headers["if-modified-since"] === lastModified ? 304 : 200);
      return source.statuses.at(-1) === 304 ? { status: 304 } : { body: recordedWorks, headers: { "Last-Modified": lastModified } };
    });
    source.statuses = [];
    const port = await startServer(t, { WORKS_API_URL: source.url, ...FAST_CLOCK });
    const first = await getWorks(port);
    await twentyMinutes();
    assert.equal((await getWorks(port)).observations.length, first.observations.length);
    return source.statuses;
  };

  assert.deepEqual(await start(Date.now() - 60 * 60 * 1000), [200]);
  assert.deepEqual(await start(Date.now() - 25 * 60 * 60 * 1000), [200, 304]);
});

test("sin hora publicada por la fuente, la capa de obras no la sustituye por la de descarga", async (t) => {
  const source = await startSource(t, () => ({ body: recordedWorks }));
  const layer = await getWorks(await startServer(t, { WORKS_API_URL: source.url }));

  assert.equal(layer.publishedAt, null);
  assert.equal(layer.status, "stale");
});

test("la capa de obras sigue aceptando una fuente JSON propia", async (t) => {
  const row = { id: "P-1", location: "Carrer Major", lon: 2.1695, lat: 41.38 };
  for (const body of [[row], { publishedAt: "2026-12-14T06:00:00Z", observations: [row] }]) {
    const source = await startSource(t, () => ({ body: JSON.stringify(body) }));
    const layer = await getWorks(await startServer(t, { WORKS_API_URL: source.url }));

    assert.deepEqual(layer.observations.map(({ officialId, location, longitude }) => [officialId, location, longitude]), [["P-1", "Carrer Major", 2.1695]]);
    assert.equal(layer.source, source.url);
  }
});

test("una respuesta de obras ilegible o con otro esquema deja la capa no disponible y queda registrada", async (t) => {
  const withoutGeometry = JSON.stringify(JSON.parse(recordedWorks).map(({ geometria_wgs84, ...row }) => row));
  for (const body of ["<html>Manteniment</html>", "{\"error\":\"manteniment\"}", withoutGeometry]) {
    const log = [];
    const source = await startSource(t, () => ({ body }));
    const layer = await getWorks(await startServer(t, { WORKS_API_URL: source.url }, { log }));

    assert.equal(layer.status, "unavailable");
    assert.equal(layer.source, "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres");
    assert.match(log.join(""), /no se pudo procesar la respuesta de obras/);
  }
});
