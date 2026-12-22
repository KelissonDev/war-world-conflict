// Arranca o servidor compilado com uma base de dados nova, apagada no fim.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directory = mkdtempSync(path.join(tmpdir(), 'war-e2e-'));
process.env.LOCAL_DB_DIR = directory;
process.on('exit', () => {
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch {
    // Em Windows os ficheiros podem ainda estar abertos: ficam na pasta temporária do sistema.
  }
});
await import('../server/dist/index.js');
