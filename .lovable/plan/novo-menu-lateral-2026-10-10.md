# Novo menu lateral

## Conferência
Todos os itens atuais estão na sua lista. Nada fica de fora. A única mudança de conteúdo: "Ajustes Kommo" e "Automações" passam a ser um item só, "Kommo".

## Nova ordem
```text
Visão Geral                       (no topo, sem grupo)
COMERCIAL
  Funil de Vendas
  Tempo por Etapa                 (deixa de ficar dentro de Visão Geral)
  Vendas & Vendedoras             (antes "Vendas")
  Leads & Origens
  Motivos de Perda
  Marketing & Anúncios
OPERAÇÃO
  Tarefas
  Conteúdo
  Viagens em Grupo
  Chat Interno                    (antes "Chat")
GESTÃO
  Metas
  Financeiro                      (antes "Gestão Financeira", mantém as abas de cima)
  OKRs & KPIs
  Maturidade                      (deixa de ficar dentro de Metas)
  Organograma
  Kommo                           (abas: Ajustes | Automações)
  Configurações                   (Permissões, Usuários, Sincronização Kommo)
```

## Comportamento
- Os títulos de grupo aparecem em letras pequenas e discretas. Não são clicáveis.
- Um grupo some quando a pessoa não tem acesso a nenhum item dele.
- Kommo aparece se a pessoa tem acesso a Ajustes ou a Automações. Dentro dele, cada aba só aparece se ela tiver permissão para aquela parte.
- As permissões continuam as mesmas. Ninguém ganha nem perde acesso.
- Os ícones atuais são mantidos. Kommo usa uma engrenagem e Configurações usa o ícone de ajustes.
- Funciona igual no celular, dentro do menu que abre.

## Detalhes técnicos
- Em `GestaoComercialMarmaris.jsx`, a lista de módulos ganha um campo `group` e a nova ordem. O campo `parent` sai de tempo_etapas, maturidade e kommo_automacoes.
- O menu é desenhado por grupo, com um título para cada um.
- Novo módulo `kommo`, que mostra abas com KommoAjustes e KommoAutomacoes conforme `can()`. Quem abrir o atalho antigo de kommo_automacoes vai para a aba Automações.
