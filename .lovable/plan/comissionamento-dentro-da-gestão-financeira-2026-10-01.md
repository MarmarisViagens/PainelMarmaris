# Comissionamento dentro da Gestão Financeira

## O que será construído
Uma nova aba **"Comissões"** nas abas do topo da Gestão Financeira, que recria o sistema de comissionamento enviado, no visual do sistema (vinho/areia, não o azul-marinho do arquivo antigo). Dentro dela ficam as mesmas cinco seções do sistema antigo:

1. **Dashboard**: indicadores do mês, insights e evolução (sem o botão "Análise com IA").
2. **Lançamentos**: valores do mês por vendedora, com a rentabilidade, a meta mensal/trimestral atingida, a coletiva e outros colaboradores no rateio.
3. **Folha do mês**: o detalhamento do pagamento de cada vendedora, linha a linha, com o total.
4. **Vendedoras**: cadastro com nível (1 a 4), salário e situação ativa/inativa.
5. **Configurações**: faixas de rentabilidade, tabelas de metas mensal e trimestral por nível, demais regras, mais **Exportar backup** e **Importar backup**.

As regras de cálculo são copiadas fielmente do arquivo atual, para dar os mesmos valores.

## Acesso
Só o **super admin** vê e edita as comissões. Admin e outros perfis não veem a aba, mesmo tendo acesso à Gestão Financeira.

## Migração do histórico
- Você cola aqui no chat o texto do backup exportado do sistema antigo (Configurações → Exportar backup).
- Eu importo vendedoras, configurações e todos os meses lançados, e confiro um ou dois meses comparando com a folha antiga.
- O botão "Importar backup" também fica na tela, caso precise trazer uma versão mais nova depois.

## Detalhes técnicos
- Nova tabela `commission_data` (id "default", data jsonb no mesmo formato `{config, vendedoras, lancamentos}` do backup antigo, updated_by, updated_at), com GRANT para authenticated/service_role, RLS ligada e SELECT/INSERT/UPDATE só para `has_role(auth.uid(),'super_admin')`. Separada de `fin_data` para que a restrição de acesso valha no banco.
- Novo componente `src/components/Comissoes.tsx`, com a lógica portada do HTML (`DEFAULT_CONFIG`, `mesclarConfig`, `calcMes` etc.) e salvamento automático com atraso.
- Em `GestaoFinanceira.tsx`: a aba "comissoes" só aparece quando role === "super_admin".
- Registrar no AGENTS.md a decisão de guardar as comissões em uma tabela própria, só para super admin.
