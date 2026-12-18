import { buildLossStageFunnel } from "@/lib/loss-stage-funnel";

export default function LossStageFunnel({ stages, counts, loading, error }) {
  const funnel = buildLossStageFunnel(stages, counts ?? []);
  const currentStages = funnel.stages.filter((stage) => !String(stage.id).startsWith("unknown-"));
  const otherStages = funnel.stages.filter((stage) => String(stage.id).startsWith("unknown-"));
  return (
    <section className="loss-stage-funnel" aria-label="Perdas por etapa do funil" aria-busy={loading}>
      <div className="loss-stage-funnel-heading">
        <h2>Perdas por etapa do funil</h2>
        {!loading && !error && <span>{funnel.total.toLocaleString("pt-BR")} perdas no período</span>}
      </div>
      {loading ? <p className="text-sm text-muted-foreground">Carregando perdas por etapa…</p>
        : error ? <p className="text-sm text-destructive">Não foi possível carregar as perdas por etapa.</p>
        : <>
          <ol className="loss-stage-funnel-grid">
            {currentStages.map((stage, index) => (
              <li key={stage.id} className={stage.highest ? "loss-stage-funnel-stage is-highest" : "loss-stage-funnel-stage"}>
                <div className="loss-stage-funnel-shape">
                  <span className="loss-stage-funnel-order">{String(index + 1).padStart(2, "0")}</span>
                  <strong>{stage.name}</strong>
                </div>
                <div className="loss-stage-funnel-count"><strong>{stage.count.toLocaleString("pt-BR")}</strong><span> perdidos</span></div>
                <span className="loss-stage-funnel-percent"><strong>{stage.percent.toFixed(1).replace(".", ",")}%</strong><span>das perdas</span></span>
                <span className="loss-stage-funnel-peak">{stage.highest ? "Maior volume de perdas" : "\u00a0"}</span>
              </li>
            ))}
          </ol>
          {otherStages.length > 0 && <div className="loss-stage-funnel-other">Fora das etapas atuais / sem identificação: {otherStages.map((stage) => `${stage.name}: ${stage.count.toLocaleString("pt-BR")}`).join(" · ")}</div>}
          {funnel.total === 0 && <p className="text-sm text-muted-foreground">Nenhuma perda no período selecionado.</p>}
        </>}
    </section>
  );
}