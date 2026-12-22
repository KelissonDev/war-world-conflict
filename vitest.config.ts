import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // Os testes usam o código-fonte de shared, sem exigir build prévio.
    alias: { '@war/shared': fileURLToPath(new URL('./shared/src/index.ts', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['{shared,server,client}/test/**/*.test.{ts,tsx}'],
  },
});
