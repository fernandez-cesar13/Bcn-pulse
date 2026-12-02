import test from "node:test";
import assert from "node:assert/strict";
import { translate } from "../src/i18n.js";

test("una traducción sustituye sus huecos {nombre} por los valores dados", () => {
  assert.equal(translate("es", "query.results", { count: 3 }), "3 barrios encontrados.");
  assert.equal(translate("ca", "query.noResults", { text: "zzz" }), "Cap barri ni districte coincideix amb «zzz».");
});
