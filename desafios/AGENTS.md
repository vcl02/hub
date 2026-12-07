# Guia de manutenção dos Desafios (`desafios`)

## Propósito e fontes de verdade

- App estático (HTML/CSS/JavaScript clássico, sem build) de desafios de duas fases (season): uma fase estrita, sem intervalo (fazer algo novo todo dia, ou parar algo), e uma de manutenção com limite por semana; no fim, hábito fixo ou encerrar. Abre pela seção **Desafios** da página inicial, abaixo dos hábitos.
- `docs/REGRAS.md` é a fonte de verdade das regras e do comportamento visível; o porquê em `docs/DECISOES.md`. Guia geral do hub em `../AGENTS.md`.

## Arquitetura

- `index.html` é o único documento; um stylesheet próprio (`css/desafios.css`), depois de `../base/tokens.css` e `../base/componentes.css`. A ofensiva com a chama e a faixa da semana (`.hab-ofensiva`, `.hab-dias`) são peças da base, as mesmas dos hábitos da página inicial.
- Scripts clássicos nesta ordem, depois de `../supabase.js`, `../base/nucleo.js` (o `fetchComTeto`, o `enviarMesclado`, o `confirmar` do toque duplo e o `repetido`) e `../base/ultimo.js`: `config`, `util`, `regras`, `banco`, `telas`, `bootstrap`. A 1ª linha de cada um diz a responsabilidade.
  - `js/regras.js`: só funções puras: validação, limpeza do db, o estado de cada desafio num dia (`estadoDesafio`: o mapa dos dias, a quebra, a ofensiva, a fase e o bloco da semana) e, para a página inicial, `desafiosDeHoje` e `lerDesafiosParaHub` (só leitura). A página inicial carrega este arquivo: todo nome de topo começa com `desafio`, `Desafio` ou `DESAFIO`.
  - `js/banco.js`: cópia local, diferença, envio mesclado (`enviarMesclado` do núcleo, voo `desafios.vooLinhas.<conta>`) e as ações que a tela chama (`criarDesafio`, `editarDesafio`, `arquivarDesafio`, `recomecarDesafio`, `apagarDesafio`, `marcarDia`, `desmarcarDia`, `decidirDesafio`).
  - `js/telas.js`: a lista, o formulário (modal `#m-desafio`), o desfecho, os arquivados, o aviso e o Esc. Só desenha e chama o banco.
  - `js/bootstrap.js`: sessão, login (fora do hub) e o service worker.
- Arquivo novo em `css/` ou `js/` entra no `index.html` e no `ARQUIVOS_ESTATICOS` do `sw.js`. Cache `desafios-estatico`; o service worker só apaga caches `desafios-` e guarda `../supabase.js`, `../base/nucleo.js`, `../base/ultimo.js` e a base visual.
- Cor do app: `#f783ac` (`--cor` em `css/desafios.css`, a mesma na linha da página inicial e no botão do app anterior, `../base/ultimo.js`).
- Todo arquivo `.js`, `.mjs`, `.css` e `.sql` começa com um comentário curto de responsabilidade.

## Dados e segurança

- Tabelas `desafios_desafio` (1 linha por desafio) e `desafios_dia` (1 linha por desafio e dia marcado), só a conta `DONO` (RLS `somente_dono` + restritiva `somente_victor`), `anon` sem acesso. Sem chave estrangeira entre as duas (o porquê em `docs/DECISOES.md`).
- Cópia local primeiro (`desafios.db.<conta>`, base em `desafios.base.<conta>`), envio por diferença 0,8 s depois de cada mudança, mesclado com a nuvem por coluna (aba parada, `../AGENTS.md`). A marca do dia é uma linha (a chave é o desafio e o dia): marcar duas vezes, ou nos dois aparelhos, dá a mesma linha.
- A página inicial só lê (`lerDesafiosParaHub`); sem as tabelas, segue sem a seção.

## Infraestrutura

Resolução deste app para cada item de `../docs/DIRETRIZES.md` (o que vale para todos fica lá).

- **Migrations:** `migrations/00-desafios.sql` (as duas tabelas e o RLS, formato DataGrip). O histórico entra pela `migrations/03-historico-desafios.sql` da raiz (só `create trigger`, reaproveitando `registrar_historico_hub`). Ordem: `desafios/00`, depois a `03` da raiz.
- **Testes:** sem navegador, as regras (`tests/regras.test.mjs`, `js/regras.js` em `node:vm`, com números fixos: padrões, validação, limpeza, `estadoDesafio` e `desafiosDeHoje`) e o banco (`tests/banco.test.mjs`: ações, dois aparelhos, formato antigo e envio sem resposta, com a nuvem falsa da raiz; `tests/helpers/rodar.mjs`, `../tests/nuvem-falsa.mjs`). Mudança em `banco.js` ou no formato das tabelas pede mutação (quebrar, ver o teste falhar, desfazer); a estrutura do app (marca do hub, tema, service worker, núcleo e app anterior) em `../tests/hub.test.mjs`. `node scripts/check.mjs` roda a sintaxe, a higiene textual e os testes.
- **Pacotes:** sem `package.json`. `../supabase.js` da raiz e o Playwright da raiz (testes).
- **Backups:** cópia no aparelho (`desafios.db.<conta>`) e `hub_historico` com as duas tabelas (antes e depois de cada linha).
- **Domínio:** `/hub/desafios/`. Externo: só o Supabase (e as fontes do Google).

## Como concluir uma mudança

1. Atualize `docs/REGRAS.md` (e `docs/DECISOES.md`, se houve escolha entre caminhos).
2. Ajuste os testes (as regras primeiro, sem navegador).
3. Rode `node scripts/check.mjs` dentro de `desafios/` e, antes do push, na raiz do hub.
4. Commit e push conforme `../AGENTS.md`.

- **Sem prints de tela:** confira por testes e medidas no navegador (posição, tamanho, texto, classes) e diga o que não foi visto.
- **Testes: função primeiro, tela pouco, regex quase nunca** (`../docs/DIRETRIZES.md`, seção 3).
