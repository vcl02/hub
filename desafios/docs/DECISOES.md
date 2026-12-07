# Decisões dos Desafios (`desafios`)

O porquê das escolhas. A regra vigente fica em `REGRAS.md`; o jeito de trabalhar, em `../AGENTS.md`; o que vale para todos os apps, em `../../docs/DIRETRIZES.md`.

## Season de 30 + 30 dias (07/12/2026)

- Pedido do Victor: cada desafio é uma season de 2 meses: 30 dias estritos e 30 de manutenção. A base é Lally et al. (2009): a mediana para um hábito ficar automático foi de 66 dias (de 18 a 254); 30 estritos são pouco menos da metade de 70, e a manutenção completa os 2 meses com folga (3 por semana) para o hábito sobreviver a um dia ruim.
- Os três números ficam editáveis por desafio, com os padrões preenchidos; a nota "Padrão: 30 dias (Lally et al. 2009…)" fica no formulário para lembrar de onde vêm.

## A marca é o que aconteceu (07/12/2026)

- No fazer, marca-se "Fiz"; no parar, "Cedi". Um só significado para a linha de `desafios_dia` (o que aconteceu de fato), sem depender do tipo para ler o histórico. Marcar o sucesso no parar ("aguentei") obrigaria a marcar todo dia bom e transformaria o esquecimento em quebra; com "cedi", o dia sem marca é o dia bom.

## Blocos de 7 dias desde o começo da manutenção (07/12/2026)

- A manutenção conta em blocos de 7 dias a partir do 1º dia dela, não na semana do calendário: com a semana de segunda a domingo, o 1º e o último bloco teriam tamanhos que dependem do dia em que se começou. O último bloco, se mais curto, tem o limite proporcional, para cima (`ceil(limite × dias / 7)`).
- A faixa na tela segue a semana de segunda a domingo, como a dos hábitos da página inicial (mesma leitura nos dois lugares); a conta "X/3" é a do bloco de 7 dias.

## O dia da escolha (`desfecho_em`) e o recomeço de "parar" (07/12/2026)

- O hábito fixo conta os blocos de 7 dias a partir do dia em que se escolheu, não do fim da manutenção: quem escolhe dias depois (ou semanas) não pode ser punido pelos dias em que o app esperava a escolha. Sem a data, esses dias entrariam nos blocos e quebrariam o desafio. Por isso `desafios_desafio.desfecho_em` (date, nula sem desfecho) é gravada no momento de decidir e zerada ao recomeçar ou desfazer o desfecho; os dias entre o fim e a escolha ficam fora do mapa. Sem `desfecho_em` (linha sem o dado), vale o dia seguinte ao fim.
- Recomeçar um "parar" com "Cedi" marcado hoje põe o início em amanhã: com início hoje, a própria marca quebraria o desafio de novo no mesmo toque (o botão Recomeçar não faria nada). A marca fica (nunca se apaga dado) e vale como a tentativa anterior.
- A base guardada no aparelho (`desafios.base.<conta>`) passa pela mesma limpeza do db antes de comparar com ele (`baseNormal`), como nos outros apps: mudança só de formato (coluna nova, texto com espaços) nunca vira envio pendente.

## Sem chave estrangeira entre as tabelas (07/12/2026)

- `desafios_dia` não referencia `desafios_desafio`. Com chave estrangeira, a ordem dos envios passaria a importar entre aparelhos (marca enviada antes do desafio criado em outro aparelho falharia, e apagar o desafio em um aparelho derrubaria o envio das marcas do outro). Sem ela, cada linha sobe sozinha; a marca de um desafio que não existe é ignorada pela tela e não some da nuvem por este aparelho não conhecê-lo (`limparDadosDesafios`).

## Tela (07/12/2026)

- Textos mínimos, cor no lugar de frase (preferência do Victor): o botão do dia marcado fica verde (Fiz) ou vermelho (Cedi), a semana usa as cores da faixa dos hábitos e a conta da semana fica verde ou laranja.
- A ofensiva com a chama e a faixa da semana, que eram só da página inicial, foram para a base comum (`../base/componentes.css`, `--fogo` em `../base/tokens.css`): duas telas usam a mesma peça (regra da base, `../../docs/DIRETRIZES.md`, seção 8).
- Dias passados da semana se tocam para marcar ou desmarcar: no fazer estrito, esquecer de marcar ontem quebraria o desafio sem volta.
- Sem `?dia` e sem navegação entre dias: o app é uma lista de desafios, não o registro de um dia; o estado de um dia passado já está na faixa da semana e na página inicial num dia anterior.
- Salvar sem o `repetido`: depois de um erro (título vazio), corrigir e salvar logo seria ignorado; o formulário fecha no 1º salvar que dá certo, então o 2º toque não cria outro.

## Troca de tipo bloqueada e releitura ao abrir (07/12/2026)

- **Trocar fazer ↔ parar** com marca desde o início é recusado: a mesma linha de `desafios_dia` significa "fiz" num e "cedi" no outro, então a troca quebraria o desafio por um dia que o usuário cumpriu. Sem marca desde o início, troca. Quem quer o outro tipo cria outro desafio (opção recomendada; a alternativa, inverter as marcas, reescreveria o histórico).
- **Abrir lê a nuvem de novo se um envio terminou durante a leitura** (`envios` em `banco.js`, até 5 vezes): o "Fiz" tocado enquanto a nuvem respondia sobe, e a leitura que começou antes dele não o tem; aplicá-la faria a marca, igual à base e ausente da leitura, parecer apagada em outro aparelho e sumir daqui. Esgotadas as 5, vira erro de sincronização ("Abra de novo") em vez de aplicar a leitura velha.
- **Linhas da página inicial reaproveitadas:** o `hub.js` mantém o `<a>` de cada desafio (por `data-desafio`) e só reescreve o que mudou; recriar a cada desenho repetia a animação de entrada e perdia o toque entre o pointerdown e o click.
