import { TERRITORY_IDS, type SavedGame } from '@war/shared';
import { useCallback, useEffect, useState } from 'react';
import { GEOMETRY, MAP_HEIGHT, MAP_WIDTH } from '../map/geometry';
import { perform, request } from '../net/store';
import { Button, ColorDot, LinkButton } from '../ui';

export function Home({ online }: { online: boolean }) {
  return (
    <main className="flex-1 overflow-y-auto">
      <div className="relative overflow-hidden bg-oliva-escuro">
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 h-full w-full fill-oliva stroke-oliva-escuro">
          {TERRITORY_IDS.map((id) => (
            <path key={id} d={GEOMETRY[id].path} fillRule="evenodd" strokeWidth={1.5} />
          ))}
        </svg>
        <div className="relative mx-auto flex min-h-[42dvh] max-w-5xl flex-col justify-end px-4 pt-16 pb-8">
          <h1 className="text-[clamp(4rem,15vw,10rem)] leading-[0.85] text-pergaminho [text-shadow:0_0_24px_var(--color-carvao)]">
            WAR
            <span className="block text-[0.5em]">World Conflict</span>
          </h1>
        </div>
      </div>
      <div className="mx-auto grid max-w-5xl gap-x-12 gap-y-10 px-4 py-10 md:grid-cols-2">
        <section>
          <h2 className="text-4xl">Multiplayer</h2>
          <p className="mt-2 text-caqui">Sala privada para 3 a 6 pessoas. Convida por link ou código.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <LinkButton href="#/criar" variant="primary">
              Criar sala
            </LinkButton>
            <LinkButton href="#/entrar">Entrar com código</LinkButton>
          </div>
        </section>
        <section>
          <h2 className="text-4xl">Single Player</h2>
          <p className="mt-2 text-caqui">Contra 1 a 5 bots, com quatro dificuldades. A partida fica guardada a cada jogada.</p>
          <div className="mt-4">
            <LinkButton href="#/solo" variant="primary">
              Nova partida
            </LinkButton>
          </div>
        </section>
        <Saves online={online} />
      </div>
    </main>
  );
}

function Saves({ online }: { online: boolean }) {
  const [saves, setSaves] = useState<SavedGame[]>([]);
  const refresh = useCallback(async () => {
    const result = await request('saves:list');
    if (result.ok) setSaves(result.data);
  }, []);
  useEffect(() => {
    if (online) void refresh();
  }, [online, refresh]);
  if (saves.length === 0) return null;

  return (
    <section className="md:col-span-2">
      <h2 className="text-4xl">Partidas guardadas</h2>
      <ul className="mt-3">
        {saves.map((save) => (
          <li key={save.roomId} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-oliva py-3">
            <span className="flex gap-1">
              {save.players.map((p) => (
                <ColorDot key={p.color} color={p.color} />
              ))}
            </span>
            <span className="flex-1">
              {save.mode === 'single' ? 'Single Player' : 'Sala privada'}
              {save.round === null ? ', no lobby' : `, rodada ${save.round}`}
              <span className="block text-sm text-caqui">{new Date(save.updatedAt).toLocaleString('pt')}</span>
            </span>
            <Button disabled={!online} onClick={() => perform('room:resume', { roomId: save.roomId })}>
              Retomar
            </Button>
            {save.mode === 'single' && (
              <Button
                disabled={!online}
                onClick={async () => {
                  if (confirm('Apagar esta partida? Não é possível recuperá-la.') && (await perform('saves:delete', { roomId: save.roomId }))) void refresh();
                }}
              >
                Apagar
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
