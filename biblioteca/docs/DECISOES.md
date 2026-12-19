# Decisões da Biblioteca

## Consulta online

A fila e o conteúdo ficam no PostgreSQL. A busca textual em português usa índice GIN. Carregar a transcrição apenas no detalhe reduz tráfego. O cache da interface não guarda os vídeos nem uma segunda cópia dos textos.

## Acesso

A sessão do Hub permite consultar e excluir conteúdo da conta proprietária sob RLS. Só o worker recebe as credenciais de processamento. Ele insere e atualiza registros sem poder apagá-los. Não há gatilho de histórico para evitar reter transcrições após a exclusão.
