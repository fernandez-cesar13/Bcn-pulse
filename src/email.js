import { connect as connectNet } from "node:net";
import { connect as connectTls } from "node:tls";

function response(socket) {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\r\n");
      const complete = lines.filter(Boolean);
      const last = complete.at(-1);
      if (last && /^\d{3} /.test(last)) {
        socket.off("data", onData);
        resolve(last);
      }
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}

async function command(socket, value, expected = /^2|^3/) {
  socket.write(`${value}\r\n`);
  const result = await response(socket);
  if (!expected.test(result)) throw new Error(`SMTP error: ${result}`);
  return result;
}

export function createSmtpTransport({
  host = process.env.SMTP_HOST,
  port = Number(process.env.SMTP_PORT ?? 587),
  secure = process.env.SMTP_SECURE === "true",
  startTls = process.env.SMTP_STARTTLS === "true" || (!secure && port === 587),
  user = process.env.SMTP_USER,
  password = process.env.SMTP_PASSWORD,
  from = process.env.SMTP_FROM ?? user,
  timeoutMs = 10_000
} = {}) {
  if (!host || !from) throw new Error("SMTP_HOST and SMTP_FROM are required");
  return async ({ to, text, kind }) => {
    let socket = await new Promise((resolve, reject) => {
      const connection = (secure ? connectTls : connectNet)({ host, port, ...(secure ? {} : {}) }, () => resolve(connection));
      connection.setTimeout(timeoutMs, () => connection.destroy(new Error("SMTP timeout")));
      connection.once("error", reject);
    });
    try {
      await response(socket);
      await command(socket, "EHLO localhost");
      if (startTls && !secure) {
        await command(socket, "STARTTLS", /^2/);
        socket = await new Promise((resolve, reject) => {
          const upgraded = connectTls({ socket, servername: host }, () => resolve(upgraded));
          upgraded.once("error", reject);
        });
        await command(socket, "EHLO localhost");
      }
      if (user && password) {
        await command(socket, `AUTH PLAIN ${Buffer.from(`\0${user}\0${password}`).toString("base64")}`);
      }
      await command(socket, `MAIL FROM:<${from}>`);
      await command(socket, `RCPT TO:<${to}>`);
      await command(socket, "DATA");
      const subjects = {
        verification: "Verifica tu Alerta de BCN Pulse",
        reactivation: "Confirma tu correo para reactivar tus Alertas de BCN Pulse"
      };
      const subject = subjects[kind] ?? "Aviso de BCN Pulse";
      const body = [
        `From: BCN Pulse <${from}>`,
        `To: ${to}`,
        `Subject: ${subject}`,
        "Content-Type: text/plain; charset=utf-8",
        "",
        String(text ?? "").replace(/^\./gm, ".."),
        "."
      ].join("\r\n");
      socket.write(`${body}\r\n`);
      await response(socket);
      socket.write("QUIT\r\n");
    } finally {
      socket.end();
    }
  };
}
