# Painel lateral em Tarefas: Agenda, Convites e Notas

Adicionar uma coluna fixa à esquerda da tela de Tarefas, com três blocos empilhados, que não rola junto com o quadro de tarefas e pode ser recolhida por inteiro.

## Os três blocos

**1. Calendário de reuniões**
- Calendário mensal compacto, com marcação nos dias que têm reunião.
- Ao clicar num dia, aparecem as reuniões daquele dia (título, horário, quem participa).
- Botão "+" para criar uma reunião: título, descrição, data, hora de início e fim, local/link e seleção de colaboradores para convidar.
- Cada convidado recebe um convite; a reunião só entra na agenda dele depois do aceite.
- Quem criou pode editar ou cancelar a reunião.

**2. Minhas reuniões e convites pendentes**
- Lista das próximas reuniões confirmadas, em ordem de data.
- Convites aguardando resposta aparecem no topo com botões Aceitar e Recusar.
- O convite também gera uma notificação no sininho, como já acontece nos convites de listas de tarefas.

**3. Notas (estilo Notas do iPhone)**
- Notas pessoais: cada colaborador vê apenas as suas.
- Lista de notas com título (primeira linha) e prévia do texto; clicar abre para editar no mesmo bloco.
- Criar nova nota, editar com salvamento automático e excluir.
- Ordenadas pela última edição.

## Comportamento da coluna

- Largura fixa (aprox. 320 px), altura da tela, com rolagem interna própria por bloco.
- Um botão único recolhe e expande os três blocos ao mesmo tempo; recolhida, sobra apenas uma faixa estreita com o botão para reabrir, e a área de tarefas ocupa todo o espaço.
- A preferência de recolhido/expandido fica lembrada no navegador.
- No celular, a coluna aparece acima do quadro de tarefas (ou como painel deslizante), já recolhida por padrão.

## Detalhes técnicos

Banco de dados (novas tabelas com RLS e GRANTs):
- `meetings`: título, descrição, início, fim, local, `created_by`.
- `meeting_participants`: `meeting_id`, `user_id`, `status` (pendente/aceito/recusado), `invited_by`.
- `notes`: `user_id`, `title`, `content`, `updated_at`.

Regras de acesso:
- Reuniões visíveis para o criador e para quem foi convidado; só o criador edita/exclui.
- Participante só altera o próprio status do convite.
- Notas: leitura e escrita restritas ao próprio dono (`auth.uid()`).

Interface:
- Novos componentes `AgendaPanel`, `MeetingsPanel` e `NotesPanel` em `src/components/`, montados numa coluna `TarefasSidePanel` dentro da view de Tarefas em `src/components/GestaoComercialMarmaris.jsx`.
- Convites criam registros em `notifications` (mesmo padrão dos convites de quadros), com ações Aceitar/Recusar.
- O cálculo de altura do Kanban (`kanbanRef`) é ajustado para considerar a coluna lateral e manter o Kanban sem rolagem vertical da página.
