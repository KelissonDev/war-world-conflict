import type { PlayerColor } from '@war/shared';
import { useState } from 'react';
import { goHome } from '../navigation';
import { ColorPicker, FIELD, Field } from '../ui';

const NICKNAME_KEY = 'war.nickname';

/** Apelido e cor, e o envio comum aos formulários de criar, entrar e Single Player. */
export function useIdentity(online: boolean) {
  const [nickname, setNickname] = useState(() => localStorage.getItem(NICKNAME_KEY) ?? '');
  const [color, setColor] = useState<PlayerColor>('azul');
  const [busy, setBusy] = useState(false);
  return {
    identity: { nickname, color },
    ready: online && !busy && nickname.trim().length >= 2,
    submit: async (task: () => Promise<boolean>) => {
      setBusy(true);
      localStorage.setItem(NICKNAME_KEY, nickname.trim());
      // O servidor já enviou a sala; ao sair dela volta-se ao início.
      if (await task()) goHome();
      setBusy(false);
    },
    fields: (
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Apelido (2 a 20 caracteres)">
          <input className={FIELD} value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} autoComplete="nickname" />
        </Field>
        <ColorPicker value={color} onChange={setColor} />
      </div>
    ),
  };
}
