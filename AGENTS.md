<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Gestão Financeira stores all its data (accounts, entries, budget, stock) as one JSON document in `fin_data` (id "default"), gated by the `financeiro` module permission — mirrors the original single-file model and keeps sub-screens consistent.
- Comissionamento keeps the original HTML engine (src/components/comissoes.html) inside an iframe, persisting via postMessage to `commission_data` (id "default", super_admin-only RLS) — preserves the exact calculation rules of the legacy tool.
- Reportei (Meta Ads) metrics are fetched live per request via src/lib/reportei.functions.ts (token REPORTEI_API_TOKEN, no DB copy) and crossed client-side with Kommo leads whose Origem = Anúncios — keeps ad spend always matching Reportei without another sync job.
- Daily sales heatmap event bucketing lives in a browser-safe helper with interval-based tests, so monthly and multi-month selections share the same counting logic.
- The loss-stage funnel consumes the full-period stage aggregates from the lost-conversation response and maps them to current pipeline order in a browser-safe helper, so display limits never change stage totals.
- Programa de Pontos embeds the supplied HTML calculator in an iframe and adapts its storage API to browser storage scoped by profile ID — preserves the original formulas without mixing users' local adjustments.
- The unanswered-conversation queue reads fully paginated Kommo message events grouped by talk ID, checks live conversation/lead state and open Kommo tasks behind the funnel permission; its pure eligibility helper is tested so separate conversations and replies never get conflated.
- Current negotiations read all open Funil de Vendas leads directly from Kommo behind the funnel permission, polling once per minute and aggregating in a tested browser-safe helper, so historical date filters never truncate the current workload.
- Daily negotiation history stores the latest complete live snapshot per São Paulo day during the authorized Kommo sync; reads require funnel permission, stage counts map by ID, and missing dates stay unknown because stage-change authors do not establish historical lead ownership.
