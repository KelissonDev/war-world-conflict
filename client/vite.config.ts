import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Cabeçalhos de produção, para que `vite preview` e os testes E2E corram com a mesma CSP. */
function productionHeaders(): Record<string, string> {
  const [everywhere = ''] = readFileSync(new URL('public/_headers', import.meta.url), 'utf8').split('/assets/*');
  return Object.fromEntries([...everywhere.matchAll(/^ {2}([\w-]+): (.+)$/gm)].map(([, name, value]) => [name!, value!.trim()]));
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  // Quase metade é o contorno do mapa, usado logo no ecrã inicial: dividir o ficheiro não ajudaria.
  build: { chunkSizeWarningLimit: 600 },
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true, headers: productionHeaders() },
});
