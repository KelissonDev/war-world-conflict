# WAR: World Conflict

Adaptação digital do WAR clássico, com salas privadas para 3 a 6 pessoas e Single Player contra bots.

## Começar

Requer Node.js 22.12 ou superior.

```sh
npm install
npm run dev
```

Abre http://localhost:5173. Não é preciso instalar uma base de dados: sem `DATABASE_URL`, o servidor usa um PostgreSQL embutido em `~/.war-world-conflict/postgres`. Para mudar portas ou outras opções, copia `.env.example` para `.env`.

## Comandos

| Comando | Função |
| --- | --- |
| `npm run dev` | Desenvolvimento, com atualização automática |
| `npm run build` | Compila tudo (`build:server` e `build:client` compilam só uma parte) |
| `npm run preview` | Corre localmente a versão compilada |
| `npm start` | Arranca só o servidor compilado |
| `npm run db:deploy` | Cria ou atualiza as tabelas da base de dados externa |
| `npm test` | Testes unitários e de integração, com Socket.IO e PostgreSQL reais |
| `npm run test:e2e` | Testes no browser com Playwright |
| `npm run verify` | Compilação, tipos e todos os testes |

Os testes E2E precisam de um browser. Instala o do Playwright com `npx playwright install chromium`, ou usa o Edge ou o Chrome já instalados:

```powershell
$env:E2E_CHANNEL = 'msedge'; npm run test:e2e
```

## Documentação

- [Publicação](docs/DEPLOYMENT.md)
- [Arquitetura](docs/ARCHITECTURE.md)
- [Regras e edição de referência](docs/RULEBOOK.md)
- [Relatório final](docs/RELATORIO_FINAL.md)
