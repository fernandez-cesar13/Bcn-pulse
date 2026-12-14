import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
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

async function startServer(t) {
  const port = await freePort();
  const directory = mkdtempSync(join(tmpdir(), "bcn-pulse-"));
  const child = spawn(process.execPath, [serverFile], {
    env: { ...process.env, PORT: String(port), SQLITE_PATH: join(directory, "test.sqlite") },
    stdio: ["ignore", "pipe", "ignore"]
  });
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
