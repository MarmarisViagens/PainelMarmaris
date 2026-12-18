import { test } from "node:test";
import assert from "node:assert/strict";
import { addHeatmapEvent } from "./sales-heatmap.js";

const grid = () => Array.from({ length: 3 }, () => Array(31).fill(0));

test("Todos os meses sums the same day across all months of the selected year", () => {
  const values = grid();
  const start = new Date(2026, 0, 1);
  const end = new Date(2026, 9, 20, 23, 59, 59);
  for (const month of [0, 1, 8, 9]) {
    const date = new Date(2026, month, 10, 9);
    addHeatmapEvent(values, date, date, start, end);
  }
  for (const date of [new Date(2025, 9, 10, 9), new Date(2026, 10, 10, 9)]) {
    addHeatmapEvent(values, date, date, start, end);
  }
  assert.equal(values[0][9], 4);
  assert.equal(values.flat().reduce((a, b) => a + b, 0), 4);
});

test("single-month selection does not include another month", () => {
  const values = grid();
  const start = new Date(2026, 9, 1);
  const end = new Date(2026, 9, 20, 23, 59, 59);
  for (const month of [8, 9]) {
    const date = new Date(2026, month, 10, 15);
    addHeatmapEvent(values, date, date, start, end);
  }
  assert.equal(values[1][9], 1);
});

test("sales use the sale date for the day and closing time for the shift", () => {
  const values = grid();
  addHeatmapEvent(values, new Date(2026, 8, 30), new Date(2026, 9, 2, 20), new Date(2026, 8, 1), new Date(2026, 8, 30, 23, 59, 59));
  assert.equal(values[2][29], 1);
  assert.equal(values[2][1], 0);
});