import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, ExternalLink, RefreshCw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getWaitingConversations, type WaitingRow } from "@/lib/kommo-waiting.functions";

const formatDate = (seconds: number) => new Date(seconds * 1000).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
function waitingLabel(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${String(minutes % 60).padStart(2, "0")}min`;
}
type SortKey = "time" | "lead" | "seller" | "stage" | "tasks" | "start";
const sortLabels: Record<SortKey, string> = { time: "Tempo de espera", lead: "Lead / nome", seller: "Vendedor", stage: "Etapa do funil", tasks: "Tarefas pendentes", start: "Início da conversa" };

export default function AtendimentosSemRetorno({ sellerId = 0 }: { sellerId?: number }) {
  const [since, setSince] = useState("");
  const [draftSince, setDraftSince] = useState("");
  const [sort, setSort] = useState<SortKey>("time");
  const [ascending, setAscending] = useState(false);
  const fetchWaiting = useServerFn(getWaitingConversations);
  const query = useQuery({
    queryKey: ["kommo-waiting-conversations", since],
    queryFn: () => fetchWaiting({ data: { since } }),
    enabled: Boolean(since), staleTime: 60_000, refetchInterval: 300_000, retry: false,
  });
  const rows = useMemo(() => {
    const selected = (query.data?.rows ?? []).filter(row => !sellerId || row.sellerId === Number(sellerId));
    const value = (row: WaitingRow): string | number => ({ time: row.waitingSeconds, lead: row.name, seller: row.seller, stage: row.stage, tasks: row.tasks.length, start: row.startedAt })[sort];
    return selected.sort((a,b) => {
      const x = value(a), y = value(b);
      const result = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return (ascending ? result : -result) || a.talkId - b.talkId;
    });
  }, [query.data, sellerId, sort, ascending]);
  const sellerTotals = useMemo(() => {
    const totals = new Map<number, { id: number; name: string; total: number }>();
    for (const row of rows) {
      const seller = totals.get(row.sellerId) ?? { id: row.sellerId, name: row.seller, total: 0 };
      seller.total += 1;
      totals.set(row.sellerId, seller);
    }
    return [...totals.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "pt-BR"));
  }, [rows]);
  const error = query.data?.error ?? (query.error ? "Não foi possível consultar os atendimentos. Tente novamente." : null);
  return (
    <section aria-labelledby="waiting-title" className="mt-6 min-w-0 border-t border-border pt-6 text-foreground">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="waiting-title" className="flex items-center gap-2 text-lg font-bold"><Timer className="size-5 text-primary" />Atendimentos sem retorno há mais de 2h</h2>
          {!query.isFetching && !error && query.data && <p className="mt-1 text-sm text-muted-foreground">{rows.length} atendimentos · Atualizado em {formatDate(query.data.checkedAt)}</p>}
        </div>
        <Button variant="outline" size="icon" aria-label="Atualizar atendimentos" title="Atualizar atendimentos" disabled={query.isFetching || !since} onClick={() => void query.refetch()}><RefreshCw className={query.isFetching ? "animate-spin motion-reduce:animate-none" : ""} /></Button>
      </div>
      <form className="my-4 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); if (!draftSince) return; if (draftSince === since) void query.refetch(); else setSince(draftSince); }}>
        <label className="min-w-0 text-xs font-medium">Conversas iniciadas a partir de
          <Input aria-label="Conversas iniciadas a partir de" type="date" required value={draftSince} onChange={e => setDraftSince(e.target.value)} className="mt-1 w-44 bg-card" />
        </label>
        <Button variant="outline" type="submit" disabled={!draftSince || query.isFetching}>Aplicar</Button>
        <div className="w-48"><label id="waiting-sort-label" className="text-xs font-medium">Ordenação</label>
          <Select value={sort} onValueChange={v => { setSort(v as SortKey); setAscending(!["time", "tasks", "start"].includes(v)); }}>
            <SelectTrigger aria-labelledby="waiting-sort-label" className="mt-1 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(sortLabels).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Button type="button" variant="outline" size="icon" aria-label={ascending ? "Ordenação crescente" : "Ordenação decrescente"} title={ascending ? "Ordenação crescente" : "Ordenação decrescente"} onClick={() => setAscending(v => !v)}>{ascending ? <ArrowUp /> : <ArrowDown />}</Button>
      </form>
      {query.isFetching && <p role="status" className="py-5 text-sm text-muted-foreground">Conferindo mensagens e tarefas no Kommo…</p>}
      {error && <p role="alert" className="py-4 text-sm text-destructive">{error}</p>}
      {!query.isFetching && !error && query.data && rows.length === 0 && <p className="py-6 text-sm text-muted-foreground">Nenhum atendimento sem retorno há mais de 2h para a data e o vendedor selecionados.</p>}
      {!query.isFetching && !error && sellerTotals.length > 0 && <div aria-label="Resumo por vendedor" className="mb-4">
        <h3 className="mb-2 text-xs font-semibold text-muted-foreground">Total por vendedor</h3>
        <dl className="flex flex-wrap gap-x-6 gap-y-3 border-y border-border py-3">
          {sellerTotals.map(seller => <div key={seller.id} className="flex min-w-0 items-baseline gap-2">
            <dt className="break-words text-sm text-muted-foreground">{seller.name}</dt>
            <dd className="text-xl font-bold tabular-nums text-primary">{seller.total}</dd>
          </div>)}
        </dl>
      </div>}
      {!query.isFetching && !error && rows.length > 0 && <div className="max-w-full overflow-x-auto rounded-md border border-border bg-card">
        <table aria-label="Atendimentos sem retorno" className="w-full min-w-[780px] table-fixed text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs text-muted-foreground"><tr>
            <th className="w-[23%] p-3">Lead / nome</th><th className="w-[15%] p-3">Vendedor</th><th className="w-[12%] p-3">Tempo</th><th className="w-[16%] p-3">Etapa do funil</th><th className="w-[25%] p-3">Tarefas</th><th className="w-[9%] p-3 text-center">Conversa</th>
          </tr></thead>
          <tbody>{rows.map(row => <tr key={row.talkId} className="border-b border-border last:border-0">
            <td className="break-words p-3 align-top"><span className="font-semibold">{row.name || `Lead ${row.leadId}`}</span><span className="mt-1 block text-xs text-muted-foreground">#{row.leadId} · {row.name || `Lead ${row.leadId}`}</span><span className="mt-1 block text-xs text-muted-foreground" title="Início da conversa">Início: {formatDate(row.startedAt)}</span></td>
            <td className="break-words p-3 align-top">{row.seller}</td>
            <td className="p-3 align-top"><strong className="whitespace-nowrap text-primary" title={`Última mensagem do cliente: ${formatDate(row.lastIncoming)}`}>{waitingLabel(row.waitingSeconds)}</strong></td>
            <td className="break-words p-3 align-top">{row.stage}</td>
            <td className="break-words p-3 align-top">{row.tasks.length === 0 ? <span className="text-muted-foreground">Sem tarefas pendentes</span> : <ul className="space-y-2">{row.tasks.map(task => <li key={task.id}><span>{task.text}</span><span className={`block text-xs ${task.dueAt < (query.data?.checkedAt ?? 0) ? "text-destructive" : "text-muted-foreground"}`}>{formatDate(task.dueAt)}{task.dueAt < (query.data?.checkedAt ?? 0) ? " · Atrasada" : ""}</span></li>)}</ul>}</td>
            <td className="p-3 text-center align-top"><Button asChild variant="ghost" size="icon"><a href={row.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir conversa de ${row.name || row.leadId}`} title="Abrir no Kommo"><ExternalLink /></a></Button></td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  );
}