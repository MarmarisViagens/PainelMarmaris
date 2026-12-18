import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLossStageFunnel } from "./loss-stage-funnel.js";

const stages = [{ id: 1, name: "Abordados" }, { id: 2, name: "1ª Proposta" }, { id: 3, name: "Negociação" }, { id: 142, name: "Venda ganha" }];

test("loss funnel preserves current pipeline order and includes zero-loss stages", () => {
  const result = buildLossStageFunnel(stages, [["1ª Proposta", 30], ["Abordados", 70]]);
  assert.deepEqual(result.stages.map((s) => [s.name, s.count]), [["Abordados", 70], ["1ª Proposta", 30], ["Negociação", 0]]);
  assert.equal(result.total, 100);
  assert.equal(result.stages[0].percent, 70);
  assert.equal(result.stages[0].highest, true);
});

test("full-period counts are retained even when only ten conversations are displayed", () => {
  const result = buildLossStageFunnel(stages, [["Abordados", 412], ["1ª Proposta", 188]]);
  assert.equal(result.total, 600);
  assert.equal(result.stages[0].count, 412);
});

test("unidentified loss stages remain visible rather than assigned to a pipeline stage", () => {
  const result = buildLossStageFunnel(stages, [["Não identificada", 8]]);
  assert.equal(result.total, 8);
  assert.equal(result.stages.at(-1).name, "Não identificada");
  assert.equal(result.stages.at(-1).count, 8);
  assert.equal(buildLossStageFunnel(stages, []).stages[0].percent, 0);
});