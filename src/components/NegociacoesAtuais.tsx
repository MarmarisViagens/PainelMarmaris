import { Fragment, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, RefreshCw } from "lucide-react";
import { getNegotiationHistory, getOpenNegotiations } from "@/lib/open-negotiations.functions";
import { Button } from "@/components/ui/button";
import { dailySellerHistory, saoPauloDay } from "@/lib/negotiation-history";

export default function NegociacoesAtuais({ sellerId }: { sellerId?: number | string | null }) {
  const fetchCurrent = useServerFn(getOpenNegotiations);
  const fetchHistory = useServerFn(getNegotiationHistory);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [selectedMonth, setSelectedMonth] = useState("");
  const query = useQuery({ queryKey: ["kommo-open-negotiations"], queryFn: () => fetchCurrent(), refetchInterval: 60000, refetchOnWindowFocus: true, retry: 1 });
  const data = query.data;
  const today = data ? saoPauloDay(new Date(data.checkedAt)) : "";
  const month = selectedMonth || today.slice(0, 7);
  const history = useQuery({ queryKey: ["kommo-negotiation-history", data?.pipelineId, month], queryFn: () => fetchHistory({ data: { month, pipelineId: data?.pipelineId ?? 0 } }), enabled: Boolean(data && month && expanded.size), refetchInterval: 60000, retry: 1 });
  const snapshots = useMemo(() => {
    if (!data) return history.data ?? [];
    // Today's row is live; saved previous days retain the last complete scheduled reading.
    return [...(history.data ?? []).filter(snapshot => snapshot.day !== today), { day: today, checked_at: data.checkedAt, stages: data.stages, rows: data.rows }];
  }, [data, history.data, today]);
  const rows = useMemo(() => (data?.rows ?? []).filter(r => !sellerId || sellerId === "all" || r.id === Number(sellerId)), [data, sellerId]);
  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const totals = data?.stages.map((_, i) => rows.reduce((sum, r) => sum + (r.counts[i] ?? 0), 0)) ?? [];
  return (
    <section aria-label="Negociações em aberto por vendedora" className="mb-5 min-w-0 max-w-full border-b border-border pb-6 text-foreground">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-bold">Negociações em aberto por vendedora</h2>
          <p className="mt-1 text-xs text-muted-foreground">Funil de Vendas · posição atual, sem recorte por mês · atualização a cada 1 minuto</p>
        </div>
        <div className="flex items-center gap-3">
          {data && <span className="text-xs text-muted-foreground">Atualizado às {new Date(data.checkedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}</span>}
          <Button variant="outline" size="sm" disabled={query.isFetching} onClick={() => { void query.refetch(); if (expanded.size) void history.refetch(); }}><RefreshCw className={`size-3.5 ${query.isFetching ? "motion-safe:animate-spin" : ""}`} />Atualizar</Button>
        </div>
      </div>
      {query.isPending && <p role="status" className="py-6 text-sm text-muted-foreground">Consultando negociações no Kommo…</p>}
      {query.isError && <p role="alert" className="mb-3 text-sm text-destructive">Não foi possível atualizar os dados.{data ? " Os últimos totais consultados permanecem abaixo." : " Tente novamente."}</p>}
      {data && <>
        <div className="mb-4 flex items-baseline gap-2"><strong className="text-3xl text-primary">{total.toLocaleString("pt-BR")}</strong><span className="text-sm text-muted-foreground">negociações / contatos em aberto</span></div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">Histórico diário <input aria-label="Mês do histórico diário" type="month" value={month} onChange={event => { if (event.target.value) setSelectedMonth(event.target.value); }} className="h-8 rounded-md border border-input bg-background px-2 text-sm text-foreground" /></label>
          <span className="text-xs text-muted-foreground">Última posição registrada do dia · hoje em tempo real</span>
        </div>
        <div className="max-w-full overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-muted text-muted-foreground"><tr><th className="sticky left-0 z-10 min-w-40 bg-muted px-3 py-3 text-left font-medium">Vendedora</th><th className="px-3 py-3 text-right font-semibold">Total</th>{data.stages.map(s => <th key={s.id} className="min-w-24 max-w-36 whitespace-normal px-3 py-3 text-center text-xs font-medium">{s.name}</th>)}</tr></thead>
            <tbody>{rows.map(r => {
              const open = expanded.has(r.id);
              const days = dailySellerHistory(month, r.id, data.stages, snapshots, today);
              return <Fragment key={r.id}>
                <tr className="border-t border-border"><th scope="row" className="sticky left-0 z-10 bg-card px-2 py-2 text-left font-medium"><Button variant="ghost" size="sm" aria-expanded={open} aria-controls={`daily-negotiations-${r.id}`} onClick={() => setExpanded(previous => { const next = new Set(previous); if (next.has(r.id)) next.delete(r.id); else next.add(r.id); return next; })} className="h-auto min-h-8 max-w-full justify-start whitespace-normal text-left"><ChevronDown className={`size-3.5 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />{r.name}</Button></th><td className="px-3 py-3 text-right font-bold text-primary">{r.total.toLocaleString("pt-BR")}</td>{r.counts.map((count, i) => <td key={data.stages[i]?.id ?? i} className={`px-3 py-3 text-center tabular-nums ${count ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{count.toLocaleString("pt-BR")}</td>)}</tr>
                <tr><td colSpan={data.stages.length + 2} className="p-0">
                  <div id={`daily-negotiations-${r.id}`} aria-hidden={!open} inert={!open} className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                    <div className="min-h-0 overflow-hidden"><div className="border-t border-border bg-muted/30 px-3 py-4">
                      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs"><strong>{r.name} · {new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</strong>{history.isFetching && <span role="status" className="text-muted-foreground">Consultando registros…</span>}</div>
                      {history.isError && <p role="alert" className="mb-3 text-xs text-destructive">Não foi possível carregar os dias anteriores. <Button variant="link" size="sm" onClick={() => void history.refetch()}>Tentar novamente</Button></p>}
                      <table aria-label={`Histórico diário de ${r.name}`} className="w-full border-collapse text-xs tabular-nums">
                        <thead className="text-muted-foreground"><tr><th className="sticky left-0 bg-muted px-2 py-2 text-left font-medium">Dia</th><th className="px-2 py-2 text-right font-medium">Total</th>{data.stages.map(stage => <th key={stage.id} className="px-2 py-2 text-center font-medium">{stage.name}</th>)}</tr></thead>
                        <tbody>{days.map(day => <tr key={day.day} className={`border-t border-border/60 ${day.day === today ? "bg-accent font-semibold" : day.total === null ? "text-muted-foreground" : ""}`}><th scope="row" title={day.checkedAt ? `Registrado em ${new Date(day.checkedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : undefined} className="sticky left-0 bg-muted px-2 py-2 text-left font-medium"><span className="whitespace-nowrap">{day.day.slice(8)}/{day.day.slice(5, 7)}</span><span className="ml-2 text-[10px] text-muted-foreground">{day.day === today ? "Hoje" : day.future ? "—" : day.total === null ? "Sem registro" : ""}</span></th><td className="px-2 py-2 text-right font-semibold">{day.total?.toLocaleString("pt-BR") ?? "—"}</td>{day.counts.map((count, i) => <td key={data.stages[i]?.id ?? i} className="px-2 py-2 text-center">{count?.toLocaleString("pt-BR") ?? "—"}</td>)}</tr>)}</tbody>
                      </table>
                    </div></div>
                  </div>
                </td></tr>
              </Fragment>;
            })}</tbody>
            <tfoot className="border-t border-border bg-accent"><tr><th scope="row" className="sticky left-0 z-10 bg-accent px-3 py-3 text-left font-bold">Total</th><td className="px-3 py-3 text-right font-bold text-primary">{total.toLocaleString("pt-BR")}</td>{totals.map((count, i) => <td key={i} className="px-3 py-3 text-center font-bold">{count.toLocaleString("pt-BR")}</td>)}</tr></tfoot>
          </table>
        </div>
        {!total && <p className="mt-3 text-sm text-muted-foreground">Nenhuma negociação em aberto para esta seleção.</p>}
      </>}
    </section>
  );
}