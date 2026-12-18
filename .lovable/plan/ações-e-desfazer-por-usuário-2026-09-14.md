# Ações e desfazer, por usuário

Nova aba **Ações** dentro de Configurações: ao abrir a ficha de um usuário, você vê a lista do que ele fez no sistema (mais recente primeiro) e, ao lado de cada item, um botão **Desfazer** que devolve o registro ao estado anterior.

## O que será registrado

Toda criação, alteração e exclusão feita nas áreas do sistema que guardam dados:

- Tarefas (quadros, colunas, cartões, etiquetas)
- Conteúdo (materiais, comentários)
- Reuniões e notas
- Kommo ajustes (chamados, comentários, ocorrências)
- Maturidade das áreas
- Configurações (usuários, áreas, permissões)

O registro guarda quem fez, quando, em que área do sistema, um resumo em português ("Excluiu a coluna X do quadro Grow360") e uma cópia do estado anterior e do novo.

## Como funciona o desfazer

- **Exclusão** → o registro é recriado como estava.
- **Alteração** → os campos voltam ao valor anterior.
- **Criação** → o registro criado é removido.

Regras:
- Cada ação só pode ser desfeita uma vez; depois fica marcada como "desfeita" com data e autor.
- Se o registro já foi alterado por outra pessoa depois, o sistema avisa antes de sobrescrever.
- Ações sem retorno possível (envio para o Google Agenda, notificações já lidas, arquivos apagados do armazenamento) aparecem na lista sem botão de desfazer.
- Só super admin e admin desfazem ações de outros usuários; cada pessoa pode desfazer as próprias.

## Tela

Na aba Usuários, cada linha ganha um botão **Ações**. Ele abre um painel com:
- filtro por período e por área do sistema;
- lista paginada (50 por vez) com data/hora, área, descrição e estado (ativa / desfeita);
- botão Desfazer com confirmação.

Histórico mantido por 90 dias.

## Detalhes técnicos

- Nova tabela `activity_log`: `id`, `actor_id`, `table_name`, `record_id`, `action` (insert/update/delete), `summary`, `before` jsonb, `after` jsonb, `undone_at`, `undone_by`, `created_at`. Índices em `(actor_id, created_at desc)` e `(table_name, record_id)`. GRANTs para `authenticated`/`service_role`; RLS: leitura do próprio log para todos, leitura total para admin/super_admin; escrita só pelo trigger (security definer).
- Função genérica `public.log_activity()` em plpgsql (security definer) usada como trigger `AFTER INSERT/UPDATE/DELETE FOR EACH ROW` nas tabelas listadas, gravando `to_jsonb(OLD)`/`to_jsonb(NEW)` e o `auth.uid()` como autor.
- Server function `undoActivity` (`src/lib/activity.functions.ts`) com `requireSupabaseAuth`: valida permissão, lê a linha do log, aplica a reversão via `supabaseAdmin` limitada a uma allowlist de tabelas, e marca `undone_at`/`undone_by` na mesma chamada.
- UI em `src/components/Configuracoes.tsx` (novo componente `AcoesUsuario.tsx`) reaproveitando o estilo atual de tabelas e o token `C` de cores.
