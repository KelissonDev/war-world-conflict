# Regras: WAR clássico (Grow)

Referência única das regras implementadas em `server/src/game-engine/rules`. Se o código e este documento divergirem, um dos dois tem um erro.

## Edição de referência

**WAR clássico da Grow (Brasil), tabuleiro de 42 territórios, 3 a 6 jogadores, 14 objetivos secretos.**

Ficam de fora o WAR II (que acrescenta Cuba e combate aéreo), o WAR Júnior, o WAR Império Romano e as regras do Risk.

### Fontes e grau de confiança

| Fonte | Usada para |
| --- | --- |
| [R1] [Transcrição do manual, Banana Quântica (arquivo)](https://web.archive.org/web/2020/https://www.bananaquantica.com.br/regras-do-jogo-war/) | Todas as regras, salvo indicação em contrário |
| [R2] [Wikipédia: War](https://pt.wikipedia.org/wiki/War) | Territórios e bónus por continente |
| [R3] [Blog do WAR Online](https://blogdowaronline.blogspot.com/2008/10/as-regras.html) | Tabela de trocas, bónus por continente, objetivo cujo alvo já foi eliminado |
| [R4] [Gametrack](http://www.gametrack.com.br/jogos/war/instrucoes/conquista_e_trocas_de_cartas.html) | Confirmação das trocas e do coringa |

**Limitação:** o manual impresso não foi consultado diretamente. R1 afirma transcrevê-lo sem adaptações, mas não indica o ano da edição. Quem tiver a caixa do jogo deve conferir sobretudo as fronteiras e os símbolos das cartas (D8).

## Preparação [R1]

1. Cada jogador escolhe uma cor: branco, preto, vermelho, azul, amarelo ou verde.
2. Cada jogador recebe um objetivo secreto. Retiram-se antes os de destruir cores ausentes.
3. Todos lançam um dado e o maior resultado distribui os territórios.
4. As 42 cartas de território (sem coringas) são dadas uma a uma, a começar pelo distribuidor e no sentido horário. Cada território recebe 1 exército do seu dono.
5. Começa o jogador seguinte ao que recebeu a última carta.

## Jogada [R1]

A ordem é sempre a mesma, **incluindo na primeira rodada**: reforços, ataques, remanejamento, carta.

### 1. Reforços

- Número de territórios a dividir por 2, arredondado para baixo, com mínimo de 3.
- Bónus por continente completo no início da jogada, a colocar obrigatoriamente nesse continente:

| Ásia | América do Norte | Europa | África | América do Sul | Oceania |
| --- | --- | --- | --- | --- | --- |
| 7 | 5 | 5 | 3 | 2 | 2 |

### 2. Ataques

- Só contra territórios adversários com fronteira ou ligação tracejada, e a partir de um território com pelo menos 2 exércitos.
- O ataque usa 1 a 3 exércitos, sem contar o de ocupação, e lança um dado por cada um.
- A **defesa usa até 3 exércitos**, incluindo o de ocupação.
- Os dados comparam-se do maior para o menor. **O empate é da defesa.**
- Não há limite de ataques por jogada.
- Ao conquistar, avança pelo menos 1 exército e no máximo tantos quantos participaram no último ataque.

### 3. Remanejamento

- São permitidos vários deslocamentos entre territórios próprios contíguos.
- Cada exército desloca-se uma só vez por jogada.
- Fica sempre pelo menos 1 exército em cada território.

### 4. Cartas

- Quem conquistou pelo menos um território recebe **uma** carta no fim da jogada.
- São 44 cartas: 42 territórios com círculo, quadrado ou triângulo, e 2 coringas que valem por qualquer símbolo.
- Trocam-se 3 cartas com símbolos todos iguais ou todos diferentes, no início da jogada. Com 5 cartas a troca é obrigatória.
- O valor depende do número de trocas já feitas **na partida**, por qualquer jogador [R3]: 4, 6, 8, 10, 12, 15, 20, 25, e assim sucessivamente de 5 em 5.
- Cada carta trocada cujo território pertença ao jogador dá mais 2 exércitos nesse território.
- Esgotado o monte, baralham-se as cartas trocadas e forma-se um novo.

### Eliminação

Quem elimina um adversário fica com as cartas dele. Pode trocá-las no fim da jogada e não pode guardar mais de 5.

## Objetivos [R1]

1. Europa, Oceania e um terceiro continente à escolha
2. Ásia e América do Sul
3. Europa, América do Sul e um terceiro continente à escolha
4. 18 territórios com pelo menos 2 exércitos cada
5. Ásia e África
6. América do Norte e África
7. 24 territórios à escolha
8. América do Norte e Oceania
9. a 14. Destruir totalmente os exércitos azuis, amarelos, vermelhos, pretos, brancos ou verdes

Vence quem atingir o seu objetivo e o revelar.

## Fronteiras

O manual remete para o desenho do tabuleiro e não lista as fronteiras. Compararam-se quatro tabelas publicadas de forma independente:

- [A] [warzinho-2.0](https://github.com/MLeemos/warzinho-2.0)
- [B] [Trabalho Prático INF-112](https://github.com/NicolasSalvador13/Trabalho-Pratico---Jogo-War---INF-112)
- [C] [Projeto_WAR](https://github.com/henrique-cavalheiro/Projeto_WAR)
- [D] [gist de thiagolima-bm](https://gist.github.com/thiagolima-bm/2a4f00fbf26ae6b3ea61a86a49183feb), que descreve o WAR II (ignorou-se Cuba)

**Critério:** aceitar a fronteira presente em pelo menos 3 das 4. Resultado: 79 fronteiras, 73 delas unânimes.

| Aceite sem unanimidade | Fontes |
| --- | --- |
| Alemanha – Inglaterra | A, B, C |
| Dudinka – Mongólia | B, C, D |
| Dudinka – Tchita | A, C, D |
| Egito – França | B, C, D |
| França – Polônia | B, C, D |
| Mongólia – Tchita | A, C, D |

As 79 ligações dividem-se em **57 terrestres e 22 marítimas**. Os dados estão em `shared/src/map/world-map.ts`.

Todas as rejeitadas constavam de uma só fonte. As mais plausíveis, a conferir num tabuleiro físico: Alemanha – Suécia (B), Polônia – Suécia (A), Omsk – Tchita (A), Mongólia – Japão (A), Dudinka – Moscou (B), Bornéu – Sumatra (C).

## Decisões do projeto

Pontos que as fontes deixam em aberto ou que o formato digital obriga a fixar.

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | A defesa lança sempre o máximo de dados permitido | O manual diz que "pode usar" até 3; evita esperar pelo defensor a cada combate |
| D2 | O atacante escolhe quantos dados lança | O manual fala em exércitos que "poderão participar" |
| D3 | O objetivo de destruição passa a 24 territórios se o alvo for eliminado por outro ou for o próprio jogador | O primeiro caso vem de R3; o segundo é extensão nossa, porque de outro modo o objetivo seria impossível |
| D4 | O objetivo de destruição só é cumprido por quem conquista o último território do alvo | R1: "um participante destruir por completo um outro" |
| D5 | O limite de 5 cartas no fim da jogada já conta com a carta a receber | R1 fixa o máximo, mas não esclarece este caso |
| D6 | Empates na escolha do distribuidor relançam só entre os empatados | Omisso no manual |
| D7 | Os deslocamentos do remanejamento são validados em conjunto sobre a posição inicial | Forma direta de garantir que nenhum exército se move duas vezes |
| D8 | Os símbolos das cartas são atribuídos alternadamente, 14 de cada | Não encontrámos fonte fiável para o símbolo impresso em cada carta |
| D9 | O objetivo só é verificado para o jogador da vez: ao iniciar a jogada e depois de cada troca, colocação, ocupação ou remanejamento | R1 não define o momento; evita vitórias fora da vez |
| D10 | Vence também quem ficar sozinho, mesmo sem cumprir o objetivo | Só afeta o objetivo dos 18 territórios com 2 exércitos, que de qualquer modo seria inevitável |
| D11 | As cartas herdadas trocam-se numa fase própria (`troca_final`), depois do remanejamento, e os exércitos recebidos colocam-se logo | R1: "ao final da sua jogada" |
| D12 | Pode haver mais de uma troca na mesma jogada | O manual não o proíbe |
| D13 | O duelo a 2 só existe em Single Player e usa apenas objetivos de continentes. As salas entre pessoas mantêm 3 a 6 | Variante nossa: a dois, o objetivo de destruição seria sempre o mesmo e os de 18 ou 24 territórios ficariam ao alcance logo de início (21 cada) |
| D14 | Quem perde a ligação para lá do prazo, ou sai a meio, é substituído por um bot Normal equilibrado até voltar | O manual não prevê ausências; evita bloquear a mesa |

## Diferenças face ao Risk

Registadas para que nenhuma regra do Risk entre por engano. A coluna Risk refere-se às regras clássicas da Hasbro.

| Tema | WAR (implementado) | Risk (não implementado) |
| --- | --- | --- |
| Dados de defesa | Até 3 | Até 2 |
| Reforços | Territórios ÷ 2 | Territórios ÷ 3 |
| Bónus de continente | Colocado no próprio continente | Colocação livre |
| Avanço após conquista | De 1 até ao número de atacantes | No mínimo o número de dados lançados, sem máximo |
| Fim da jogada | Vários deslocamentos contíguos | Um único deslocamento |
| Exércitos iniciais | 1 por território | Quantidade fixa conforme o número de jogadores |
| Vitória | Objetivo secreto | Conquista mundial (missões em variante) |
