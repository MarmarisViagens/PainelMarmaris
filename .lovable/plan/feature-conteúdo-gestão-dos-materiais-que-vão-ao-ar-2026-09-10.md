# Feature "Conteúdo" — gestão dos materiais que vão ao ar

Nova área no menu lateral (entre "Chat" e "Viagens em Grupo") para organizar tudo que é publicado mês a mês.

## Faixa de números no topo (BI)

Uma linha de indicadores do mês selecionado:
- Total de vídeos
- Total de carrosséis
- Total de imagens únicas
- Total de stories
- Publicados no mês (conta quando o status vira "Publicado")
- Aguardando aprovação

## Cadastro de material

Cada material tem:
- Arquivo de imagem ou vídeo (upload; miniatura visível na listagem)
- Título e objetivo do material
- Formato: vídeo, carrossel, imagem única, story
- Etapa do funil: topo, meio, fundo
- Canal: Instagram, YouTube, TikTok (múltipla escolha)
- Data de publicação
- Status: rascunho, em revisão, aprovado, reprovado, publicado
- Responsável (quem criou)

## Comentários e reações

- Campo de comentários por material, com nome e horário, editável/excluível pelo autor.
- Reações rápidas com emoji (curtir, aplaudir, etc.), mostrando quem reagiu.

## Filtros e visualização

- Filtros por mês, formato, etapa do funil, canal, status e responsável, com botão de limpar.
- Grade de cards com miniatura + selos coloridos (status, funil, canal); alternância para lista.
- Clicar no card abre o painel de detalhes com prévia do arquivo, campos editáveis, comentários e reações.

## Regras de acesso

- Todos os usuários com acesso ao módulo veem todos os materiais.
- Qualquer usuário com acesso pode alterar o status de aprovação.
- Só o autor edita ou exclui o próprio comentário; só o criador exclui o material (admin e super admin também).

## Detalhes técnicos

Banco (migração com GRANTs + RLS):
- `content_items`: título, objetivo, formato, funil, canais (text[]), data de publicação, status, `media_url`, `media_type`, `thumb_url`, `created_by`, `published_at`, timestamps + trigger `set_updated_at`.
- `content_comments`: `item_id`, `author_id`, `content`, timestamps.
- `content_reactions`: `item_id`, `user_id`, `emoji` (único por trio).
- RLS: SELECT/INSERT/UPDATE para `authenticated`; DELETE restrito ao autor (ou `has_role` admin). `published_at` preenchido por trigger quando o status muda para `publicado`.

Storage:
- Novo bucket privado `content-files` com política em `storage.objects` para usuários autenticados; URLs assinadas para exibir imagem/vídeo.

Front-end:
- Novo componente `src/components/Conteudo.tsx`, seguindo o padrão visual de `KommoAjustes.tsx`.
- Registrar `{ key: "conteudo", label: "Conteúdo", icon: Clapperboard }` em `MODULES` e renderizar em `GestaoComercialMarmaris.jsx`.
- Permissão `content` adicionada em `role_permissions` para aparecer na aba de permissões em Configurações.
- Notificações (`notifications`, `module_key: "conteudo"`) quando alguém comenta ou muda o status de um material criado por outro usuário.
