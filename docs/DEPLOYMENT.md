# Publicação

| Parte | Onde | Porquê |
| --- | --- | --- |
| Cliente | Vercel **ou** Cloudflare Pages | São ficheiros estáticos |
| Servidor | Render **ou** Railway | Precisa de um processo sempre ligado, com WebSockets |
| Base de dados | Supabase (PostgreSQL) | Guarda salas, partidas e chat |

O servidor não funciona em plataformas de funções (Vercel Functions, Cloudflare Workers) e tem de correr numa **única instância**: as salas ativas ficam na memória do processo.

O cliente precisa do endereço do servidor e o servidor precisa do endereço do cliente. Por isso a ordem é: base de dados, servidor, cliente e, no fim, voltar ao servidor para indicar `CLIENT_ORIGIN`.

Antes de começar, o código tem de estar num repositório Git (GitHub, por exemplo). O `.env` está no `.gitignore` e não deve ser enviado.

## 1. Supabase

1. Cria um projeto e guarda a palavra-passe da base de dados.
2. Em **Connect**, copia o endereço do **Session pooler** (porta 5432). Não uses o Transaction pooler (porta 6543).
3. Prepara os dois valores, trocando `[YOUR-PASSWORD]`. Se a palavra-passe tiver símbolos, codifica-os (`@` passa a `%40`).

| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | endereço + `?sslmode=require&uselibpqcompat=true` |
| `DIRECT_URL` | endereço + `?sslmode=require` |

O `uselibpqcompat=true` é preciso porque, sem ele, o driver do Node trata `sslmode=require` como verificação completa do certificado e recusa o do Supabase. Com estes valores a ligação é cifrada, mas o certificado não é verificado. Para o verificar também, descarrega o certificado nas definições da base de dados e usa `?sslmode=verify-full&sslrootcert=<caminho>` em `DATABASE_URL`.

O Session pooler serve para as duas variáveis porque aceita IPv4. A ligação direta do plano gratuito só funciona em IPv6.

## 2. Servidor

### Opção A: Render

O ficheiro `render.yaml` já contém a configuração.

1. **New > Blueprint** e escolhe o repositório.
2. Preenche `DATABASE_URL`, `DIRECT_URL` e, por agora, `CLIENT_ORIGIN` com `http://localhost:5173`.
3. No fim, abre `https://<serviço>.onrender.com/health`. Deve responder `"status":"ok"` e `"database":"ok"`.

As tabelas são criadas durante a compilação, por `npm run db:deploy`.

No plano gratuito o serviço adormece após 15 minutos sem tráfego e demora cerca de um minuto a acordar. As partidas não se perdem, porque estão na base de dados. Para o evitar, muda `plan` para um plano pago.

### Opção B: Railway

Configura no painel do serviço. Não incluímos `railway.json` porque o Railway está a descontinuar esse formato.

| Definição | Valor |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build:server` |
| Pre-deploy Command | `npm run db:deploy` |
| Start Command | `npm start` |
| Healthcheck Path | `/health` |
| Réplicas | 1 |

Variáveis: `NODE_ENV=production`, `HOST=0.0.0.0`, `TRUST_PROXY=true`, `DATABASE_URL`, `DIRECT_URL` e `CLIENT_ORIGIN`. A `PORT` é definida pela plataforma. Em **Networking**, gera um domínio público.

## 3. Cliente

### Opção A: Vercel

1. **Add New > Project** e escolhe o repositório. Mantém a raiz do repositório como pasta: o `vercel.json` trata do resto.
2. Define `VITE_SERVER_URL` com o endereço do servidor, por exemplo `https://<serviço>.onrender.com`.
3. Publica.

### Opção B: Cloudflare Pages

1. Cria um projeto Pages ligado ao repositório, com estas definições:

| Definição | Valor |
| --- | --- |
| Build command | `npm run build:client` |
| Build output directory | `client/dist` |
| Root directory | (vazio) |
| `VITE_SERVER_URL` | endereço do servidor |
| `NODE_VERSION` | `24` |

2. Publica. Os cabeçalhos de segurança vêm de `client/public/_headers`.

`VITE_SERVER_URL` fica gravado na compilação: se o mudares, publica de novo.

## 4. Ligar os dois

No servidor, muda `CLIENT_ORIGIN` para o endereço do cliente. Podes indicar vários, separados por vírgulas:

```
CLIENT_ORIGIN=https://war.vercel.app,https://war.pages.dev
```

Os endereços de pré-visualização da Vercel e do Cloudflare mudam a cada publicação e não ficam autorizados, a não ser que os acrescentes.

## 5. Verificar

1. O ecrã inicial mostra **Ligado**.
2. Cria uma sala e abre o link noutro browser ou telemóvel.
3. Começa uma partida Single Player, reinicia o servidor e confirma que retoma no mesmo ponto.

## Problemas comuns

| Sintoma | Causa provável |
| --- | --- |
| "Servidor indisponível" no cliente | `VITE_SERVER_URL` errado, `CLIENT_ORIGIN` diferente do endereço do browser, ou o Render a acordar |
| `self-signed certificate in certificate chain` | Falta `uselibpqcompat=true` em `DATABASE_URL` |
| `Can't reach database server` ao criar as tabelas | `DIRECT_URL` usa a ligação direta, só IPv6: usa o Session pooler |
| `Configuração inválida` no arranque | Falta uma variável; a mensagem indica qual |
| "Demasiadas tentativas" para toda a gente | Falta `TRUST_PROXY=true`: todos parecem ter o mesmo endereço |

## Atualizações e cópias de segurança

- Uma nova versão reinicia o servidor. Os clientes voltam a ligar-se sozinhos e a partida continua.
- Durante a troca de versão podem existir dois processos por instantes. O controlo de versões impede que uma partida se corrompa.
- Não há limpeza automática de partidas terminadas. Para apagar as que terminaram há mais de 90 dias: `DELETE FROM "Room" WHERE "status" = 'FINISHED' AND "updatedAt" < now() - interval '90 days';`
