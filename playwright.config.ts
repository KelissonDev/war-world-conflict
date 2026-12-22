import { defineConfig, devices } from '@playwright/test';

const CLIENT_PORT = 5273;
const SERVER_PORT = 3101;
const CLIENT_URL = `http://localhost:${CLIENT_PORT}`;
const SERVER_URL = `http://localhost:${SERVER_PORT}`;
/** `msedge` ou `chrome` usam o browser já instalado; sem valor, o Chromium do Playwright. */
const channel = process.env.E2E_CHANNEL;

/** Portas e base de dados próprias: não interfere com `npm run dev` nem com partidas guardadas. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    ...(channel && { channel }),
    baseURL: CLIENT_URL,
    locale: 'pt-PT',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/start-server.mjs',
      url: `${SERVER_URL}/health`,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        HOST: 'localhost',
        PORT: String(SERVER_PORT),
        CLIENT_ORIGIN: CLIENT_URL,
        DATABASE_URL: '',
        LOCAL_DB_DIR: '',
        RECONNECT_GRACE_SECONDS: '6',
        TRUST_PROXY: 'false',
        LOG_LEVEL: 'warn',
      },
    },
    {
      command: `npx vite build --outDir ../.e2e/client --emptyOutDir && npx vite preview --outDir ../.e2e/client --port ${CLIENT_PORT}`,
      cwd: 'client',
      url: CLIENT_URL,
      timeout: 60_000,
      env: { VITE_SERVER_URL: SERVER_URL },
    },
  ],
});
