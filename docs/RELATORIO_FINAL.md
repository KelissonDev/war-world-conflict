# Relatório final

Data: 21 de dezembro de 2026. A especificação da "Parte 16" não estava disponível quando este relatório foi escrito; a estrutura é nossa.

## Resumo

O jogo está completo e corre localmente: salas privadas para 3 a 6 pessoas, Single Player contra 1 a 5 bots, chat, histórico, reconexão e partidas guardadas. A publicação está preparada e documentada, mas ainda não foi feita.

## O que foi entregue

| Área | Estado |
| --- | --- |
| Regras do WAR clássico e mapa com 42 territórios | Feito |
| Salas com código e link, lobby, expulsão | Feito |
| Reconexão com prazo, substituição por bot, ações sem duplicação | Feito |
| Single Player com 4 dificuldades, 4 personalidades e 3 velocidades | Feito |
| Ecrãs: Inicial, Criar, Entrar, Single Player, Lobby, Tabuleiro, Painel de Batalha, Resultado | Feito |
| Identidade 1939–1945, animações, áudio e acessibilidade | Feito |
| Chat limpo e com anti-spam; histórico igual para todos | Feito |
| Testes unitários, de integração e E2E | Feito |
| Configuração para Vercel, Cloudflare Pages, Render e Railway | Feito, por experimentar nas plataformas |

## Testes

| Conjunto | Resultado |
| --- | --- |
| Unitários e de integração (`npm test`) | 230 passam |
| E2E no Microsoft Edge (`npm run test:e2e`) | 8 passam |
| Instalação de raiz e compilação, com os comandos do Render | Passa, em Windows |
| Arranque em modo de produção com base de dados externa | Passa, com PostgreSQL simulado |

Os testes de integração incluem uma partida inteira entre três clientes de rede, que terminam com o mesmo tabuleiro e o mesmo histórico. Os E2E usam três browsers em simultâneo, cortam a rede a um jogador e confirmam que ele volta ao mesmo lugar.

### Não testado

- Publicação real no Supabase, Render, Railway, Vercel e Cloudflare.
- Firefox, Safari e telemóveis físicos (o telemóvel foi simulado no Edge).
- Qualidade dos sons, que só foi verificada por código, sem audição.
- Carga com muitas salas em simultâneo.
- Leitores de ecrã reais.

## Segurança

- O servidor decide tudo: dados, regras e vez. O cliente só envia intenções.
- Objetivos e cartas só chegam ao próprio jogador; há testes que procuram fugas na rede.
- Os códigos têm 50 bits e as tentativas são limitadas por endereço.
- As tabelas ficam fechadas à API pública do Supabase.
- `npm audit` indica 4 alertas graves, em `effect` e `mysql2`. Vêm da ferramenta de linha de comandos do Prisma, usada para gerar código e criar tabelas; o servidor em execução não as carrega. A correção proposta obrigaria a recuar para o Prisma 6. Convém rever quando sair uma versão nova.

## Limites conhecidos

- **Uma só instância do servidor:** as salas ativas estão em memória. Para crescer seria preciso partilhar esse estado, por exemplo com Redis.
- **Sem contas:** a identidade está no browser. Quem limpar os dados perde o acesso às suas partidas.
- **Moderação:** não há filtro de palavras, silenciamento nem denúncias no chat.
- **Limpeza:** partidas terminadas e respetivo chat ficam guardados até serem apagados à mão (ver [DEPLOYMENT.md](DEPLOYMENT.md)).
- **Bots Fáceis:** uma mesa só com seis bots Fáceis pode arrastar-se. Com uma pessoa a jogar, isso não a impede de vencer.

## O que falta fazer

1. Criar as contas e publicar, seguindo [DEPLOYMENT.md](DEPLOYMENT.md).
2. Conferir as fronteiras e os símbolos das cartas com um tabuleiro físico (ver as decisões em [RULEBOOK.md](RULEBOOK.md)).
3. Confirmar os direitos sobre o nome antes de publicar abertamente: "WAR" é uma marca da Grow no Brasil.
4. Mover o projeto para fora do OneDrive, ou excluir `node_modules` da sincronização, para evitar lentidão.
