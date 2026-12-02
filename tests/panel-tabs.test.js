import test from "node:test";
import assert from "node:assert/strict";
import { PANEL_TABS, moveTab } from "../src/panel-tabs.js";

test("las pestañas del barrio son Ahora, Histórico, Exportar y Alertas, en ese orden", () => {
  assert.deepEqual(PANEL_TABS, ["now", "history", "export", "alerts"]);
});

test("→ pasa a la pestaña siguiente y desde la última vuelve a la primera", () => {
  assert.equal(moveTab("now", "ArrowRight"), "history");
  assert.equal(moveTab("alerts", "ArrowRight"), "now");
});

test("← pasa a la pestaña anterior y desde la primera va a la última", () => {
  assert.equal(moveTab("export", "ArrowLeft"), "history");
  assert.equal(moveTab("now", "ArrowLeft"), "alerts");
});

test("Inicio y Fin van a la primera y a la última pestaña", () => {
  assert.equal(moveTab("export", "Home"), "now");
  assert.equal(moveTab("history", "End"), "alerts");
});

test("las demás teclas no mueven entre pestañas", () => {
  assert.equal(moveTab("now", "ArrowDown"), null);
  assert.equal(moveTab("now", "Enter"), null);
});
