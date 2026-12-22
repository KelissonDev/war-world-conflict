import { DIFFICULTIES, DUEL_PLAYERS, MAX_PLAYERS, PERSONALITIES, type BotProfile, type Speed } from '@war/shared';
import { useState } from 'react';
import { DIFFICULTY_LABELS, PERSONALITY_LABELS, SPEED_LABELS } from '../labels';
import { perform } from '../net/store';
import { Button, Field, LinkButton, Screen, Select } from '../ui';
import { useIdentity } from './identity';

const DEFAULT_BOT: BotProfile = { difficulty: 'normal', personality: 'equilibrada' };

export function Solo({ online }: { online: boolean }) {
  const { identity, ready, submit, fields } = useIdentity(online);
  const [actionId] = useState(() => crypto.randomUUID());
  const [bots, setBots] = useState<BotProfile[]>([DEFAULT_BOT, DEFAULT_BOT]);
  const [speed, setSpeed] = useState<Speed>('normal');
  const setBot = (index: number, change: Partial<BotProfile>) => setBots(bots.map((bot, i) => (i === index ? { ...bot, ...change } : bot)));

  return (
    <Screen title="Single Player">
      <form
        className="space-y-8"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(() => perform('solo:create', { actionId, ...identity, opponents: bots, speed }));
        }}
      >
        {fields}
        <section>
          <h2 className="text-3xl">Adversários ({bots.length})</h2>
          <ol className="mt-3 space-y-2">
            {bots.map((bot, i) => (
              <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <Select label={`Dificuldade do bot ${i + 1}`} value={bot.difficulty} options={DIFFICULTY_LABELS} onChange={(difficulty) => setBot(i, { difficulty })} />
                <Select label={`Personalidade do bot ${i + 1}`} value={bot.personality} options={PERSONALITY_LABELS} onChange={(personality) => setBot(i, { personality })} />
                <Button aria-label={`Retirar bot ${i + 1}`} disabled={bots.length < DUEL_PLAYERS} onClick={() => setBots(bots.filter((_, j) => j !== i))}>
                  Retirar
                </Button>
              </li>
            ))}
          </ol>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button disabled={bots.length >= MAX_PLAYERS - 1} onClick={() => setBots([...bots, bots.at(-1) ?? DEFAULT_BOT])}>
              Adicionar bot
            </Button>
            <Button onClick={() => setBots(bots.map(() => ({ difficulty: pick(DIFFICULTIES), personality: pick(PERSONALITIES) })))}>Sortear perfis</Button>
          </div>
          {bots.length === 1 && <p className="mt-3 text-sm text-caqui">Duelo: variante com objetivos só de continentes.</p>}
        </section>
        <div className="w-48">
          <Field label="Velocidade dos bots">
            <Select value={speed} options={SPEED_LABELS} onChange={setSpeed} />
          </Field>
        </div>
        <div className="flex gap-3">
          <Button type="submit" variant="primary" disabled={!ready}>
            Começar partida
          </Button>
          <LinkButton href="#">Voltar</LinkButton>
        </div>
      </form>
    </Screen>
  );
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}
