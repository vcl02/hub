# Regras dos Desafios

## Acesso

- Só a conta do Victor. Dentro do hub, sem sessão vai para o login do hub (`../?volta=desafios/`) e volta depois de entrar; login próprio só fora do hub (testes). Outra conta sai na hora ("Esta conta não tem acesso."). Sem botão de sair.
- Abre pela seção **Desafios** da página inicial (abaixo dos hábitos). Volta pelo ícone do hub; ao lado, o botão do app anterior (`../base/ultimo.js`).
- Abre na hora com a cópia do aparelho, inclusive sem internet; depois envia o pendente e traz a nuvem. Pendente aparece numa linha ("Sem internet: salvo no aparelho, envia quando conectar." ou "Erro ao enviar para a nuvem: …").
- É uma lista, não um dia: sem barra ‹ dia ›, sem arrastar de lado e sem `?dia` (a página inicial, num dia anterior, abre o app em hoje).

## O desafio

- Cada desafio é uma season de duas fases:
  1. **Estrita** (`dias`, padrão 30): sem intervalo. Fazer: todo dia marcado. Parar: nenhum dia marcado. Um dia fora quebra.
  2. **Manutenção** (`manutencao`, padrão 30), em blocos de 7 dias contados do começo dela: fazer, no mínimo `limite` (padrão 3) marcas por bloco; parar, no máximo `limite`. Último bloco mais curto: limite proporcional, para cima.
- **A marca é o que aconteceu no dia:** "Fiz" (fazer) ou "Cedi" (parar). Dia sem marca: não fiz (fazer) ou aguentei (parar).
- **Quebrado:** a ofensiva zera e aparece **Recomeçar** (o início vira hoje; as marcas antigas ficam, mas não contam).
- **Fim:** aparecem **Virar hábito fixo** (a regra da manutenção segue, em blocos de 7 dias, sem fim) e **Encerrar**. Encerrado fica na lista, apagado, com Recomeçar; sai da página inicial.
- **Ofensiva:** dias bons seguidos desde o início (fazer: marcado; parar: sem cedi; na manutenção, os dias dentro do limite também), mais hoje se já está bom.

## Lista

- Um cartão por desafio, na ordem de criação: título; embaixo, "dia N/60 · Estrita", "dia N/60 · Manutenção X/3" ou "Hábito fixo X/3" (X = marcas do bloco de 7 dias; verde quando o mínimo do fazer foi batido, laranja quando o máximo do parar chegou); "Começa dd/mm" antes do início. À direita, a chama com a ofensiva (acesa quando hoje já está bom).
- **A semana** (segunda a domingo), com as mesmas cores da faixa dos hábitos da página inicial: verde feito, vermelho falhou, contorno hoje pendente, fina folga, só o contorno o que ainda não chegou, apagada antes do início, depois da quebra e depois do fim. Tocar num dia da semana que é do desafio, até hoje, marca ou desmarca aquele dia (esqueceu de marcar ontem).
- **O botão do dia**, na largura toda: "Fiz" (fazer) ou "Cedi" (parar). Tocar marca hoje (verde no Fiz, vermelho no Cedi); tocar de novo desmarca. O toque repetido sem querer em menos de 0,5 s é ignorado. "Cedi" que quebra hoje deixa o botão junto do Recomeçar, para desfazer.
- **+** abre o formulário de um desafio novo. Tocar no título abre o de editar.
- Sem desafios: "Nenhum desafio. Toque em + para criar." Arquivados ficam fora da lista, num botão "Arquivados · N" embaixo, que abre e fecha a lista deles.

## Formulário

- Título (até 80 letras), tipo (Fazer ou Parar), dias estritos (30), manutenção (30), mínimo por semana (fazer) ou máximo por semana (parar) (3) e início (hoje), com os padrões preenchidos e editáveis. Embaixo: "Padrão: 30 dias (Lally et al. 2009: mediana de 66 dias para formar hábito)".
- Erro (título vazio, número fora do intervalo, data inválida): a mensagem embaixo, o campo com foco, nada muda.
- Editando, também: **Arquivar**/**Desarquivar**, **Encerrar** (só no hábito fixo) e **Apagar** (lixeira; toque duplo: o 1º deixa vermelho por 3 s, o 2º apaga o desafio e as marcas dele).
- Fecha no X, tocando fora ou no Esc.

## Esc

- Com o formulário aberto, fecha só ele (mesmo com o foco num campo). Num campo fora dele, o 1º Esc só tira o foco. Com os arquivados abertos, fecha eles. Sem nada disso, sai para a página inicial (`../`).
