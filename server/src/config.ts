import { z } from 'zod';

/** Trata `VARIAVEL=` (vazia no .env) como ausente. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

/** Lista separada por vírgulas. Reduz cada endereço à origem: uma barra no fim faria falhar o CORS. */
const origins = z
  .string()
  .transform((list) => list.split(',').map((item) => item.trim()).filter(Boolean))
  .pipe(z.array(z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin)).min(1));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('localhost'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3001),
  CLIENT_ORIGIN: origins.prefault('http://localhost:5173'),
  /** PostgreSQL. Em desenvolvimento, se faltar, usa-se a base embutida em LOCAL_DB_DIR. */
  DATABASE_URL: optional(z.url({ protocol: /^postgres(ql)?$/ })),
  LOCAL_DB_DIR: optional(z.string()),
  RECONNECT_GRACE_SECONDS: z.coerce.number().int().min(5).max(3600).default(120),
  /** Ligar só atrás de um proxy de confiança: usa X-Forwarded-For para limitar tentativas por IP. */
  TRUST_PROXY: z.stringbool().default(false),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
}).refine((env) => env.NODE_ENV !== 'production' || env.DATABASE_URL, {
  path: ['DATABASE_URL'],
  message: 'É obrigatório em produção.',
});
export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) throw new Error(`Configuração inválida:\n${z.prettifyError(result.error)}`);
  return result.data;
}
