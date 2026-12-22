import { useState } from 'react';
import { perform } from '../net/store';
import { Button, FIELD, Field, LinkButton, Screen } from '../ui';
import { useIdentity } from './identity';

export function Join({ online, invite }: { online: boolean; invite: string }) {
  const { identity, ready, submit, fields } = useIdentity(online);
  const [code, setCode] = useState(invite);
  return (
    <Screen title={invite ? 'Foste convidado para uma sala' : 'Entrar numa sala'}>
      <form
        className="space-y-8"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(() => perform('room:join', { code, ...identity }));
        }}
      >
        <Field label="Código da sala">
          <input className={`${FIELD} font-mono text-xl uppercase`} value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} />
        </Field>
        {fields}
        <p className="text-caqui">Se a cor já estiver ocupada, recebes outra e podes mudá-la no lobby.</p>
        <div className="flex gap-3">
          <Button type="submit" variant="primary" disabled={!ready || !code.trim()}>
            Entrar
          </Button>
          <LinkButton href="#">Voltar</LinkButton>
        </div>
      </form>
    </Screen>
  );
}
