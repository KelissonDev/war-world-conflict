import { useState } from 'react';
import { perform } from '../net/store';
import { Button, LinkButton, Screen } from '../ui';
import { useIdentity } from './identity';

export function Create({ online }: { online: boolean }) {
  const { identity, ready, submit, fields } = useIdentity(online);
  // O mesmo identificador em cada tentativa: carregar duas vezes não cria duas salas.
  const [actionId] = useState(() => crypto.randomUUID());
  return (
    <Screen title="Criar sala">
      <form
        className="space-y-8"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(() => perform('room:create', { actionId, ...identity }));
        }}
      >
        {fields}
        <p className="text-caqui">Recebes um código e um link para enviar aos outros. A partida começa quando houver 3 a 6 pessoas prontas.</p>
        <div className="flex gap-3">
          <Button type="submit" variant="primary" disabled={!ready}>
            Criar sala
          </Button>
          <LinkButton href="#">Voltar</LinkButton>
        </div>
      </form>
    </Screen>
  );
}
