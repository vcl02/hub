# Biblioteca de Conhecimento

## Organização

Consulte o guia da raiz, `docs/REGRAS.md` e `docs/DECISOES.md`. Scripts clássicos na ordem de `index.html`. O cliente em `js/banco.js` só consulta e exclui. O processamento roda no worker privado fora deste repositório. Nunca publique os segredos do worker.

## Infraestrutura

Resolução de `../docs/DIRETRIZES.md`.

- **Migrations:** crie o login dedicado conforme o cabeçalho de `migrations/00-biblioteca.sql`, atribua a senha em privado e aplique as migrations 00 e 01 nessa ordem no projeto do Hub (PostgreSQL 17 ou superior).
- **Testes:** nesta pasta rode `node scripts/check.mjs`. A raiz também cobre login, busca, detalhe e exclusão em `tests/navegacao.test.mjs` e a estrutura em `tests/hub.test.mjs`.
- **Pacotes:** cliente Supabase e ferramentas da raiz.
- **Backups:** código no GitHub. Conteúdos só no banco, sem cópia local ou gatilhos de histórico.
- **Domínio:** `/hub/biblioteca/`, sessão do Hub e cache prefixado por `biblioteca-`.
