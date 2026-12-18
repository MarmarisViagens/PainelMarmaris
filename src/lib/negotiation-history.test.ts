import { describe, expect, it } from "vitest";
import { dailySellerHistory, saoPauloDay } from "./negotiation-history";

const stages = [{ id: 11, name: "Entrada", sort: 1 }, { id: 12, name: "Proposta", sort: 2 }];
describe("Histórico diário de negociações", () => {
  const snapshots = [{ day: "2026-11-04", checked_at: "2026-11-04T18:00:00Z", stages: [...stages].reverse(), rows: [{ id: 2, name: "Andressa", total: 8, counts: [5, 3] }, { id: 3, name: "Bianca", total: 1, counts: [1, 0] }] }];
  it("mostra cada dia do mês e não inventa zeros para dias sem registro", () => {
    const rows = dailySellerHistory("2026-11", 2, stages, snapshots, "2026-11-04");
    expect(rows).toHaveLength(30);
    expect(rows[0]?.total).toBeNull();
    expect(rows[4]?.future).toBe(true);
  });
  it("separa vendedoras e alinha as quantidades por ID da etapa", () => {
    expect(dailySellerHistory("2026-11", 2, stages, snapshots, "2026-11-04")[3]).toMatchObject({ total: 8, counts: [3, 5] });
    expect(dailySellerHistory("2026-11", 3, stages, snapshots, "2026-11-04")[3]).toMatchObject({ total: 1, counts: [0, 1] });
  });
  it("usa o dia de Brasília mesmo após meia-noite UTC", () => {
    expect(saoPauloDay(new Date("2026-11-05T01:30:00Z"))).toBe("2026-11-04");
  });
});