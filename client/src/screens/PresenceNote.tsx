import type { MemberView } from '@war/shared';
import { useEffect, useState } from 'react';

/** Mostra a contagem do prazo de reconexão, ou que um bot está a jogar pelo ausente. */
export function PresenceNote({ member }: { member: MemberView }) {
  const { presence, reconnectDeadline } = member;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (reconnectDeadline === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [reconnectDeadline]);
  if (presence === 'online') return null;
  const seconds = reconnectDeadline === null ? null : Math.max(0, Math.ceil((reconnectDeadline - now) / 1000));
  return (
    <span className="block text-sm font-semibold text-pergaminho">
      {presence === 'substituted' ? 'Ausente: joga um bot no seu lugar' : `Sem ligação${seconds === null ? '' : `, ${seconds} s para voltar`}`}
    </span>
  );
}
