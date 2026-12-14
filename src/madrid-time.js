const madridClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Madrid", hourCycle: "h23",
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"
});

// Lo que marca el reloj de Barcelona en `instant`, expresado como si fuera UTC.
function madridClockAt(instant) {
  const parts = Object.fromEntries(madridClock.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

const HOUR_MS = 60 * 60 * 1000;

/*
 * Instantes (ms) en que el reloj de Barcelona marca esa hora, del más antiguo al más reciente.
 * Normalmente es uno. No hay ninguno para la hora que se salta al adelantar el reloj, y hay dos
 * para la que se repite al atrasarlo: quien llama decide cuál vale para su fuente.
 */
export function madridInstants(year, month, day, hour, minute = 0, second = 0) {
  const clock = Date.UTC(year, month - 1, day, hour, minute, second);
  return [clock - 2 * HOUR_MS, clock - HOUR_MS].filter((instant) => madridClockAt(instant) === clock);
}
