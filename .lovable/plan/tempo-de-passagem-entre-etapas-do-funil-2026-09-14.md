# Tempo de passagem entre etapas do funil

## O que existe hoje

A base guarda apenas a **situação atual** de cada lead (etapa em que está agora, data de criação e da última atualização). Não há nenhum registro de quando o lead entrou ou saiu de cada etapa, então hoje é impossível calcular o tempo entre "Qualificado" e "1ª Proposta".

O Kommo, porém, guarda esse histórico: cada mudança de etapa fica registrada como um evento com data, etapa de origem e etapa de destino. É desse histórico que vamos puxar os dados.

## O que será feito

1. **Guardar o histórico de mudanças de etapa**
   - Nova tabela de eventos de etapa (lead, funil, etapa de origem, etapa de destino, data, responsável).
   - Uma carga inicial busca o histórico já existente no Kommo e, a partir daí, a sincronização automática passa a trazer os eventos novos junto com os leads.

2. **Nova tela "Tempo por Etapa"** (no menu, logo abaixo de Dashboard)
   - Seletor de funil (padrão: Funil de vendas) e de período.
   - **Destaque no topo:** tempo médio e mediano de "Qualificado" → "1ª Proposta", com número de leads considerados e comparação com o período anterior.
   - **Tabela etapa a etapa:** para cada passagem (Abordados → Qualificado → 1ª Proposta → Negociação → Reserva → Confirmação → Emissão), tempo médio, mediano, quantidade de leads e o passo mais lento destacado.
   - **Por vendedora:** mesma média de "Qualificado → 1ª Proposta" por responsável, para comparar desempenho.
   - **Parados agora:** lista dos leads que estão em "Qualificado" há mais tempo sem avançar, com dias parados — serve como fila de ação.
   - Gráfico de barras horizontais simples no mesmo estilo visual já usado no sistema.

3. **Critério de cálculo**
   - Considera a primeira entrada em "Qualificado" e a primeira entrada seguinte em "1ª Proposta".
   - Leads que voltaram etapas contam pela primeira passagem válida.
   - Mediana exibida junto da média, porque poucos casos muito antigos distorcem a média.

## Detalhes técnicos

- Migração: tabela `kommo_lead_stage_events` (lead_id, pipeline_id, from_status_id, to_status_id, changed_at, responsible_user_id, chave única por lead+data+destino), índices por lead e por data, RLS de leitura para autenticados e GRANTs.
- Sync: usar `GET /api/v4/events?filter[type]=lead_status_changed` no `src/routes/api/public/kommo-sync.ts`, paginando com cursor por data; carga inicial completa disparada uma vez.
- Agregação em server fn (`src/lib/kommo-tempo-etapas.functions.ts`) com `requireSupabaseAuth`, calculando média/mediana em SQL sobre os eventos.
- UI em `src/components/TempoEtapas.tsx`, registrada em `GestaoComercialMarmaris.jsx` como módulo com `parent: "dashboard"`.

## Limitação conhecida

A profundidade do histórico depende do que o Kommo mantém disponível pela integração. Se o retorno for limitado a um intervalo (por exemplo, os últimos meses), a tela mostrará a partir de qual data os dados são confiáveis, e a base vai ficando mais completa a cada sincronização.
