import { healthResponseSchema } from '@war/shared';
import type { Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { startLocalDatabase, type Database } from '../src/persistence/database.js';
import { CLIENT_ORIGIN, TestClient, startServer } from './client.js';

describe('servidor', () => {
  let database: Database;
  let server: Awaited<ReturnType<typeof startServer>>;
  beforeAll(async () => {
    database = await startLocalDatabase(null);
    server = await startServer(database);
  }, 30_000);
  afterAll(async () => {
    await server.app.close();
    await database.close();
  });

  it('GET /health confirma a base de dados, com CORS só para as origens autorizadas', async () => {
    const allowed = async (origin: string) => {
      const response = await fetch(`${server.url}/health`, { headers: { origin } });
      expect(response.status).toBe(200);
      healthResponseSchema.parse(await response.json());
      return response.headers.get('access-control-allow-origin');
    };
    expect(await allowed(CLIENT_ORIGIN)).toBe(CLIENT_ORIGIN);
    expect(await allowed('http://outra-origem.example')).toBeNull();
  });

  it('responde ao ping e ignora pedidos sem confirmação', async () => {
    const client = await TestClient.connect(server.url);
    const raw = client.socket as unknown as Socket;
    raw.emit('system:ping');
    raw.emit('room:create', { lixo: true });
    raw.emit('room:start');
    expect(await client.socket.timeout(3000).emitWithAck('system:ping')).toBeTypeOf('number');
    client.close();
  });

  it('dá uma identidade nova a quem não traz um token válido', async () => {
    const [a, b] = await Promise.all([TestClient.connect(server.url), TestClient.connect(server.url, 'token-inventado')]);
    expect(a.token).toMatch(/^[\w-]{43}$/);
    expect(b.token).not.toBe('token-inventado');
    expect(b.token).not.toBe(a.token);
    a.close();
    b.close();
  });

  it('fecha mesmo com sockets ligados', async () => {
    const other = await startServer(database);
    const client = await TestClient.connect(other.url);
    const disconnected = new Promise((resolve) => client.socket.once('disconnect', resolve));
    await other.app.close();
    await disconnected;
  });
});

describe('configuração', () => {
  it('aplica valores por omissão e rejeita valores inválidos', () => {
    expect(loadConfig({ DATABASE_URL: '' })).toMatchObject({ PORT: 3001, CLIENT_ORIGIN: [CLIENT_ORIGIN], RECONNECT_GRACE_SECONDS: 120, TRUST_PROXY: false });
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/);
  });

  it('aceita várias origens e ignora a barra final', () => {
    const env = { CLIENT_ORIGIN: 'https://war.vercel.app/, https://war.pages.dev' };
    expect(loadConfig(env).CLIENT_ORIGIN).toEqual(['https://war.vercel.app', 'https://war.pages.dev']);
    expect(() => loadConfig({ CLIENT_ORIGIN: '*' })).toThrow(/CLIENT_ORIGIN/);
  });

  it('exige base de dados externa em produção', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@h:5432/d' }).NODE_ENV).toBe('production');
  });
});
