# Decisões da Biblioteca

## Consulta online

A fila e o conteúdo ficam no PostgreSQL. A busca textual em português usa índice GIN. Carregar a transcrição e o texto extraído apenas no detalhe reduz tráfego. O cache da interface não guarda vídeos, fotos nem uma segunda cópia dos textos.

## Acesso

A sessão do Hub permite consultar e excluir conteúdo da conta proprietária sob RLS. Só o worker recebe as credenciais de processamento. Ele insere e atualiza registros sem poder apagá-los. Não há gatilho de histórico para evitar reter transcrições após a exclusão.

## Fotos e carrosséis

A migration 01 inclui o texto visual na busca em português e preserva as transcrições. Antes da atualização do banco, a consulta de detalhe de vídeos tenta novamente sem a coluna nova apenas se o PostgreSQL indicar coluna ausente.
