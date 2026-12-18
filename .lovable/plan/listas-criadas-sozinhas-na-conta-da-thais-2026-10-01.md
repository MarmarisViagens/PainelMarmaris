# Listas criadas sozinhas na conta da Thais

## O que foi encontrado
- As 5 listas (Comercial, Direção, Financeiro, Marketing & Conteúdo, Operacional & Emissão) foram criadas pela conta da Thais em 30/09 às 14:45 (horário de Brasília), todas no mesmo segundo.
- A correção que impede a criação automática entrou no sistema às 14:36 do mesmo dia, 9 minutos antes.
- Ou seja, a Thais abriu uma versão antiga do sistema: o site publicado (admin.marmarisviagens.com) ainda não tinha a correção publicada e/ou o celular/navegador dela manteve a versão antiga guardada (o sistema funciona como aplicativo instalado e guarda cópia local).
- Na versão antiga, quem entrava sem ter acesso a nenhuma lista ganhava automaticamente as 5 listas padrão. Isso pode acontecer com qualquer usuário sem lista enquanto a versão antiga continuar rodando.

## O que fazer
1. Apagar as 5 listas da Thais (ficando só a Grow360).
2. Publicar o sistema para que o site oficial receba a correção.
3. Fazer o aplicativo instalado buscar sempre a versão nova ao abrir (atualizar a cópia local automaticamente), para ninguém ficar preso numa versão antiga.
4. Trava extra no banco de dados: bloquear a criação de listas com os nomes/códigos padrão antigos (comercial, direcao, financeiro, marketing, operacional), assim mesmo uma versão antiga não consegue recriá-las.

## Detalhes técnicos
- Remoção via SQL em `task_boards` onde owner = Thais e slug nos 5 padrões.
- `public/sw.js`: trocar a versão do cache, `skipWaiting` + `clients.claim`, estratégia network-first para HTML/JS.
- Migration: trigger BEFORE INSERT em `task_boards` que rejeita slugs `comercial|direcao|financeiro|marketing|operacional`.
- Remover `seedBoards()` e o preenchimento automático restante em `carregarBoards`.
