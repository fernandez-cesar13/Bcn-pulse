import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import { createSmtpTransport } from "../src/email.js";

test("el transporte SMTP entrega un correo de verificación a un servidor SMTP real", async () => {
  const received = [];
  const server = createServer((socket) => {
    let buffer = "";
    socket.write("220 test.smtp\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      if (buffer.includes("DATA\r\n")) {
        socket.write("354 continúa\r\n");
        buffer = "";
      }
      if (buffer.includes("\r\n.\r\n")) {
        received.push(buffer);
        socket.write("250 queued\r\n");
      } else if (buffer.endsWith("QUIT\r\n")) {
        socket.write("221 bye\r\n");
        socket.end();
      } else if (buffer.endsWith("EHLO localhost\r\n")) socket.write("250-test\r\n250 OK\r\n");
      else if (buffer.endsWith("MAIL FROM:<alerts@example.com>\r\n")) socket.write("250 OK\r\n");
      else if (buffer.endsWith("RCPT TO:<ana@example.com>\r\n")) socket.write("250 OK\r\n");
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  try {
    await createSmtpTransport({ host: "127.0.0.1", port, from: "alerts@example.com" })({
      kind: "verification",
      to: "ana@example.com",
      text: "Confirma tu Alerta: https://example.com/verify"
    });
    assert.match(received[0], /Confirma tu Alerta/);
    assert.match(received[0], /https:\/\/example\.com\/verify/);
  } finally {
    server.close();
  }
});
