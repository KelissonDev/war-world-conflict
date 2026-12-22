# Arquitetura

## Pacotes

| Pasta | Pacote | Responsabilidade |
| --- | --- | --- |
| `/shared` | `@war/shared` | Mapa, constantes, objetivos, tipos, schemas Zod e contrato Socket.IO |
| `/server` | `@war/server` | Fastify, Socket.IO, salas, bots, persistência e motor de regras |
| `/client` | `@war/client` | Interface em Vite, React e Tailwind CSS |
| `/docs` | | Regras e arquitetura |

O monorepo usa npm workspaces. As dependências seguem um só sentido: `client → shared ← server`. O cliente nunca importa código do servidor.

`shared` é compilado antes dos outros dois, que consomem `shared/dist`. Os testes leem diretamente `shared/src`, logo não dependem de um build.

## Motor de regras

`server/src/game-engine` não importa Fastify, Socket.IO nem React. As regras em `rules/` são funções puras: recebem o estado, devolvem um novo e não alteram o original.

| Módulo | Conteúdo |
| --- | --- |
| `setup` | Distribuidor, distribuição de territórios, primeiro a jogar |
| `reinforcements` | Cálculo e colocação de reforços |
| `combat` | Dados, baixas, ataque e ocupação |
| `movement` | Remanejamento |
| `cards` | Combinações, valor das trocas, monte |
| `objectives` | Sorteio, conversão e verificação |
| `board` | Consultas e validações comuns |

Em `match/` está a partida completa:

| Módulo | Conteúdo |
| --- | --- |
| `state` | `createGame`, início de jogada e verificação de vitória |
| `actions` | `applyAction`: único ponto de entrada para alterar uma partida |
| `view` | `viewFor`: o que cada cliente pode receber |

As fases são `reforco → ataque → remanejamento`, seguidas de `troca_final` quando se aplica (D11).

- **Aleatoriedade injetada:** as funções que lançam dados ou baralham recebem um `RandomInt`. Em produção é `secureRandomInt` (`node:crypto`); nos testes indica-se a sequência.
- **Jogadas ilegais:** lançam `RuleViolation` com um `code` estável.
- **Conquista em dois passos:** `attack` devolve `conquest` quando a defesa cai, e `occupy` conclui o avanço. Entre os dois, o destino tem 0 exércitos.

### Segredos

`GameState` contém os objetivos e as mãos de todos, por isso **nunca sai do servidor**. A camada de rede envia a cada cliente apenas `viewFor(state, playerId)` e os `GameEvent`, que são públicos. Os testes confirmam, em cada ação de 40 partidas completas, que a parte partilhada não contém objetivos nem cartas alheias.

## Mapa

`shared/src/map/world-map.ts` é a fonte única: continentes (`reinforcementBonus`), territórios e ligações com o respetivo tipo. O estado variável (`ownerId`, `armyCount`) fica separado, em `MapState`; `EMPTY_MAP_STATE` é o ponto de partida. `validateWorldMap` deteta IDs repetidos, referências inválidas, ligações duplicadas e territórios isolados.

Os contornos em `client/src/map/geometry.ts` são gerados por `client/scripts/build-map-geometry.mjs` a partir do Natural Earth (domínio público). Cada território agrupa províncias reais. Esse agrupamento é decisão do projeto e foi escolhido para respeitar as fronteiras do RULEBOOK. Um teste garante que dois contornos encostam se, e só se, houver ligação terrestre.

O zoom e o arrasto são funções puras em `viewport.ts`; `useViewport.ts` liga-as ao rato, toque e teclado.

## Autoridade do servidor

1. O cliente envia intenções; o servidor valida, lança os dados e difunde o resultado.
2. Os schemas Zod (`shared/src/schemas/rooms.ts`) validam a forma da mensagem e o motor valida a legalidade.
3. A identidade vem do token da ligação, nunca do conteúdo da mensagem.
4. Objetivos e cartas só são enviados ao próprio jogador.

`rooms/room-service.ts` é a autoridade única. Os pedidos de cada sala são tratados um a um e cada alteração é gravada antes de ser anunciada: se a gravação falhar, nada mudou para ninguém.

As salas ativas vivem na memória do processo, por isso o servidor corre numa **única instância**. Se dois processos mexerem na mesma partida, o controlo de versão impede que se corrompa, mas os jogadores de um não recebem os avisos do outro.

## Salas e sessões

- **Sessão:** o servidor emite um token de 256 bits, que o browser guarda em `localStorage`. Na base de dados fica só o SHA-256. Quem limpar os dados do browser perde o acesso às suas partidas: não há contas.
- **Código da sala:** 10 caracteres de um alfabeto de 32 (50 bits), gerados com `node:crypto`. No link vai depois de `#`, pelo que não chega a registos de servidores.
- **Limites:** por endereço e por minuto, 10 códigos errados e 20 salas novas; por ligação, 100 pedidos em 10 segundos e mensagens até 32 KiB.
- **Lobby:** o anfitrião começa e expulsa; quem é expulso não volta com a mesma sessão. Se o anfitrião sair, a função passa ao seguinte. Lobbies com mais de 24 horas são apagados no arranque.

### Reconexão

Quem perde a ligação tem `RECONNECT_GRACE_SECONDS` para voltar ao mesmo lugar. Esgotado o prazo, no lobby o lugar fica livre; na partida joga um bot até a pessoa voltar (D14). Se ninguém estiver ligado, a partida fica parada e pode ser retomada, mesmo depois de reiniciar o servidor.

### Ações repetidas

Cada ação leva um `actionId` e a versão do tabuleiro em que foi decidida. O cliente reenvia com o mesmo `actionId` quando não recebe confirmação; o servidor reconhece-o e devolve o estado atual sem repetir a jogada. Uma versão desatualizada é recusada com `STALE_STATE`. Criar uma sala também é idempotente.

## Eventos Socket.IO

Os pedidos são confirmados com `{ ok: true, data }` ou `{ ok: false, error: { code, message } }`, exceto `system:ping`. O contrato está em `shared/src/socket-events.ts`.

| Cliente → servidor | Função |
| --- | --- |
| `system:ping` | Medir a latência |
| `room:create`, `room:join`, `room:resume`, `room:leave` | Criar, entrar por código, voltar e sair |
| `room:profile`, `room:ready` | Apelido e cor; pronto |
| `room:kick`, `room:start` | Só para o anfitrião |
| `solo:create`, `solo:speed`, `solo:pause` | Single Player |
| `game:action` | Qualquer jogada |
| `chat:send` | Mensagem de chat, só em salas entre pessoas |
| `saves:list`, `saves:delete` | Partidas guardadas |

| Servidor → cliente | Conteúdo |
| --- | --- |
| `session:ready` | Token e prazo de reconexão |
| `room:state` | Sala, membros e presença |
| `game:state` | Versão, vista do próprio jogador e acontecimentos |
| `room:history` | Ao entrar ou voltar: últimas 200 ações e 100 mensagens |
| `chat:message` | Nova mensagem |
| `room:closed` | Expulsão ou sala apagada |

`GET /health` devolve `{ status, uptimeSeconds, timestamp, database }`, ou 503 se a base de dados não responder.

## Chat e histórico

O servidor limpa cada mensagem (`shared/src/chat.ts`): retira caracteres invisíveis, de controlo e de inversão de escrita, junta espaços e limita acentos empilhados. O máximo são 300 caracteres. O HTML não é alterado, porque o cliente mostra sempre as mensagens como texto.

Contra o spam, cada pessoa pode enviar 5 mensagens em 10 segundos, mesmo com vários separadores, e não pode repetir a mesma mensagem em 30 segundos. Não há filtro de palavras nem denúncias; o anfitrião pode expulsar no lobby.

O histórico é gravado na mesma transação que a jogada. Por isso quem entra ou volta vê exatamente o mesmo que os outros.

## Interface

A paleta 1939–1945 está em `client/src/index.css` e em `PALETTE` (`map/theme.ts`); um teste confirma os nove valores e o contraste AA dos pares usados. Só ficam fora da paleta as seis cores dos exércitos, que têm de se distinguir dos continentes, e o modo de contraste alto.

O tabuleiro tem quatro zonas: situação (topo), mapa, comando (direita) e informação (em baixo: jogadores, relatório e chat). Abaixo de 1024 px, o comando e a informação alternam por separadores.

As configurações ficam no browser. As animações podem ser completas, reduzidas ou desligadas e, sem escolha, seguem a preferência do sistema. Os sons são sintetizados com Web Audio, sem ficheiros. As fontes (League Gothic e Libre Franklin, licença OFL) são servidas pelo próprio site.

## Testes

| Nível | Onde | O que cobre |
| --- | --- | --- |
| Unitários | `shared/test`, `client/test`, `server/test` | Regras, mapa, bots, contraste, configurações |
| Integração | `server/test/{rooms,multiplayer}.test.ts` | Clientes Socket.IO e PostgreSQL reais, incluindo uma partida completa a três |
| E2E | `e2e/` | Vários browsers em simultâneo, queda de rede, substituição por bot, telemóvel e partida até ao resultado |

Os testes E2E correm com a versão compilada, os cabeçalhos de segurança de produção e uma base de dados temporária.

## Bots

Correm no próprio servidor (`server/src/ai`), sem serviços externos. `decide` recebe a mesma vista que uma pessoa teria nesse lugar: não conhece objetivos nem cartas alheias, e a jogada passa por `applyAction` como qualquer outra.

| Nível | O que sabe fazer |
| --- | --- |
| Fácil | Compara exércitos por alto, distrai-se muito e só procura o objetivo a partir da rodada 16 |
| Normal | Persegue o objetivo |
| Difícil | Calcula probabilidades exatas e valoriza continentes |
| Muito Difícil | Planeia ataques em série, trava quem está perto de vencer e não se distrai |

Em mesas de quatro, dois bots de cada nível, cada um venceu o nível abaixo em cerca de 70% das partidas (Normal–Fácil 72% de 200; Difícil–Normal 71% e Muito Difícil–Difícil 67% de 400). A personalidade muda o que o bot valoriza, não a sua força. A velocidade é só a pausa antes de cada ação.

## Persistência

PostgreSQL com Prisma. O schema está em `server/prisma/schema.prisma`.

| Tabela | Conteúdo |
| --- | --- |
| `Room` | Código, modo, estado, anfitrião, velocidade, pausa e sessões expulsas |
| `RoomMember` | Pessoas e bots, pela ordem da mesa |
| `Game` | Estado atual da partida, com versão |
| `GameAction` | Histórico de ações e acontecimentos; garante que um `actionId` só conta uma vez |
| `ChatMessage` | Mensagens, com o apelido e a cor do autor nesse momento |

Sem `DATABASE_URL`, em desenvolvimento e nos testes, usa-se um PostgreSQL embutido (PGlite) com as mesmas migrações e o mesmo driver. As tabelas têm RLS ativo sem políticas, para que a API REST pública do Supabase não lhes dê acesso; o servidor liga-se diretamente como dono das tabelas.

## Configuração

As variáveis estão em `.env.example`; o `.env` fica na raiz e é lido pelo servidor, pelo Vite e pelo Prisma. O servidor valida-as no arranque e recusa iniciar se alguma for inválida.

A publicação está descrita em [DEPLOYMENT.md](DEPLOYMENT.md) e o estado do projeto em [RELATORIO_FINAL.md](RELATORIO_FINAL.md).
