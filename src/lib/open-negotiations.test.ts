import { describe, expect, it } from "vitest";
import { summarizeOpenNegotiations } from "./open-negotiations";

const stages = [{ id: 11, name: "Entrada", sort: 1 }, { id: 12, name: "Proposta", sort: 2 }, { id: 142, name: "Ganha", sort: 10000 }, { id: 143, name: "Perdida", sort: 10001 }];
const lead = (id: number, status_id: number, responsible_user_id = 1, pipeline_id = 10446327) => ({ id, status_id, responsible_user_id, pipeline_id });
describe("Negociações atuais por vendedora", () => {
  for (const name of ["Alane", "Ana Vitória", "Danieli Garcia"]) {
    it(`exclui ${name} das linhas e dos totais do quadro`, () => {
      const result = summarizeOpenNegotiations([lead(1, 11, 1), lead(2, 12, 2)], 10446327, stages, [{ id: 1, name }, { id: 2, name: "Andressa" }], { 1: { setor: "vendas" } });
      expect(result.rows.map(r => r.id)).toEqual([2]);
      expect(result.total).toBe(1);
      expect(result.totals).toEqual([0, 1]);
    });
  }
  it("conta o total em aberto e a etapa atual por vendedora, sem acumular passagens", () => {
    const result = summarizeOpenNegotiations([lead(1, 11), lead(2, 12), lead(3, 12, 2)], 10446327, stages, [{ id: 1, name: "Ana" }, { id: 2, name: "Bianca" }], {});
    expect(result.total).toBe(3);
    expect(result.totals).toEqual([1, 2]);
    expect(result.rows.map(r => [r.name, r.total, r.counts])).toEqual([["Ana", 2, [1, 1]], ["Bianca", 1, [0, 1]]]);
  });
  it("exclui vendas encerradas e outros funis", () => {
    const result = summarizeOpenNegotiations([lead(1, 142), lead(2, 143), lead(3, 11, 1, 999), lead(4, 11)], 10446327, stages, [], {});
    expect(result.total).toBe(1);
    expect(result.stages.map(s => s.id)).toEqual([11, 12]);
  });
  it("respeita visibilidade e mantém vendedoras configuradas mesmo com zero contatos", () => {
    const result = summarizeOpenNegotiations([lead(1, 11, 1)], 10446327, stages, [{ id: 1, name: "Ana" }, { id: 2, name: "Bianca" }], { 1: { visivel: false }, 2: { setor: "vendas" } });
    expect(result.total).toBe(0);
    expect(result.rows).toEqual([{ id: 2, name: "Bianca", total: 0, counts: [0, 0] }]);
  });
  it("não conta duas vezes o mesmo lead entre páginas", () => {
    expect(summarizeOpenNegotiations([lead(1, 11), lead(1, 11)], 10446327, stages, [], {}).total).toBe(1);
  });
});