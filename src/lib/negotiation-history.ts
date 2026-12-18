import type { OpenStage } from "./open-negotiations";

export type DailyNegotiationSnapshot = {
  day: string;
  checked_at: string;
  stages: OpenStage[];
  rows: Array<{ id: number; name: string; total: number; counts: number[] }>;
};

export function saoPauloDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function dailySellerHistory(month: string, sellerId: number, stages: OpenStage[], snapshots: DailyNegotiationSnapshot[], today: string) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const byDay = new Map(snapshots.map(snapshot => [snapshot.day, snapshot]));
  return Array.from({ length: days }, (_, index) => {
    const day = `${month}-${String(index + 1).padStart(2, "0")}`;
    const snapshot = byDay.get(day);
    const seller = snapshot?.rows.find(row => row.id === sellerId);
    return {
      day, future: day > today, checkedAt: snapshot?.checked_at,
      total: snapshot ? seller?.total ?? 0 : null,
      counts: stages.map(stage => {
        if (!snapshot) return null;
        const stageIndex = snapshot.stages.findIndex(item => item.id === stage.id);
        return stageIndex < 0 ? null : seller?.counts[stageIndex] ?? 0;
      }),
    };
  });
}