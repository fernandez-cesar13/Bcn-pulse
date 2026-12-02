import test from "node:test";
import assert from "node:assert/strict";
import { dragSheetHeight, lowerSheet, raiseSheet, settleSheet } from "../src/bottom-sheet.js";

test("subir la hoja pasa de peek a half y de half a full", () => {
  assert.equal(raiseSheet("peek"), "half");
  assert.equal(raiseSheet("half"), "full");
});

test("subir la hoja cuando ya está en full la deja en full", () => {
  assert.equal(raiseSheet("full"), "full");
});

test("bajar la hoja pasa de full a half y de half a peek, y en peek se queda", () => {
  assert.equal(lowerSheet("full"), "half");
  assert.equal(lowerSheet("half"), "peek");
  assert.equal(lowerSheet("peek"), "peek");
});

test("al soltar el asa la hoja se ajusta al estado de altura más cercana", () => {
  const heights = { peek: 148, half: 440, full: 780 };
  assert.equal(settleSheet(200, heights), "peek");
  assert.equal(settleSheet(300, heights), "half");
  assert.equal(settleSheet(700, heights), "full");
});

test("arrastrar más allá de los extremos deja la hoja en peek o en full", () => {
  const heights = { peek: 148, half: 440, full: 780 };
  assert.equal(settleSheet(20, heights), "peek");
  assert.equal(settleSheet(1200, heights), "full");
});

test("arrastrar el asa sigue al dedo sin pasar de las alturas de peek y full", () => {
  const heights = { peek: 148, half: 440, full: 780 };
  assert.equal(dragSheetHeight({ startHeight: 440, startY: 600, currentY: 500 }, heights), 540);
  assert.equal(dragSheetHeight({ startHeight: 440, startY: 600, currentY: 0 }, heights), 780);
  assert.equal(dragSheetHeight({ startHeight: 440, startY: 600, currentY: 900 }, heights), 148);
});
