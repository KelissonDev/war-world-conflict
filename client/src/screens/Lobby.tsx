import { MAX_PLAYERS, MIN_PLAYERS, type RoomView } from '@war/shared';
import { useState } from 'react';
import { Chat } from '../game/Chat';
import { inviteLink } from '../navigation';
import { leaveRoom, perform, type AppState } from '../net/store';
import { Button, ColorDot, ColorPicker, FIELD, Field, Screen } from '../ui';
import { PresenceNote } from './PresenceNote';

export function Lobby({ room, chat }: { room: RoomView; chat: AppState['chat'] }) {
  const me = room.members.find((m) => m.playerId === room.me)!;
  const isHost = room.hostPlayerId === room.me;
  const [nickname, setNickname] = useState(me.nickname);
  const [copied, setCopied] = useState(false);
  const link = inviteLink(room.code!);
  const missing = MIN_PLAYERS - room.members.length;
  const waiting = room.members.filter((m) => !m.ready && m.playerId !== room.hostPlayerId).length;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Sem permissão para a área de transferência: o link está visível para copiar à mão.
    }
  };

  return (
    <Screen title="Lobby">
      <section className="papel p-5">
        <h2 className="text-2xl">Convida os teus amigos</h2>
        <p data-testid="codigo" className="mt-1 font-mono text-3xl font-bold tracking-wider">
          {room.code!.slice(0, 5)}-{room.code!.slice(5)}
        </p>
        <div className="mt-3 flex gap-2">
          <input className="min-h-10 w-full border border-couro bg-transparent px-3" readOnly value={link} aria-label="Link de convite" onFocus={(e) => e.target.select()} />
          <Button variant="ink" onClick={copy}>
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
        </div>
      </section>

      <section>
        <h2 className="text-3xl">
          Jogadores ({room.members.length} de {MAX_PLAYERS})
        </h2>
        <ul className="mt-2">
          {room.members.map((m) => (
            <li key={m.playerId} className="flex min-h-14 items-center gap-3 border-b border-oliva py-2">
              <ColorDot color={m.color} />
              <span className="flex-1">
                {m.nickname}
                {m.playerId === room.me && ' (tu)'}
                <PresenceNote member={m} />
              </span>
              <span className={m.ready ? 'font-semibold text-latao' : 'text-caqui'}>
                {m.playerId === room.hostPlayerId ? 'Anfitrião' : m.ready ? 'Pronto' : 'A preparar-se'}
              </span>
              {isHost && m.playerId !== room.me && (
                <Button aria-label={`Expulsar ${m.nickname}`} onClick={() => perform('room:kick', { playerId: m.playerId })}>
                  Expulsar
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {isHost ? (
            <Button variant="primary" disabled={missing > 0 || waiting > 0} onClick={() => perform('room:start')}>
              Começar partida
            </Button>
          ) : (
            <Button variant="primary" onClick={() => perform('room:ready', { ready: !me.ready })}>
              {me.ready ? 'Afinal não estou pronto' : 'Estou pronto'}
            </Button>
          )}
          <Button onClick={leaveRoom}>Sair da sala</Button>
          {isHost && (missing > 0 || waiting > 0) && (
            <p className="text-caqui">
              {missing > 0 ? `Falta${missing > 1 ? 'm' : ''} ${missing} jogador${missing > 1 ? 'es' : ''}.` : 'À espera que todos estejam prontos.'}
            </p>
          )}
        </div>
      </section>

      <section className="grid gap-5 sm:grid-cols-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void perform('room:profile', { nickname, color: me.color });
          }}
        >
          <Field label="O teu apelido">
            <span className="flex gap-2">
              <input className={FIELD} value={nickname} maxLength={20} onChange={(e) => setNickname(e.target.value)} />
              <Button type="submit" disabled={nickname.trim() === me.nickname || nickname.trim().length < 2}>
                Mudar
              </Button>
            </span>
          </Field>
        </form>
        <ColorPicker
          value={me.color}
          taken={room.members.filter((m) => m !== me).map((m) => m.color)}
          onChange={(color) => perform('room:profile', { nickname: me.nickname, color })}
        />
      </section>

      <section className="flex h-72 flex-col">
        <h2 className="text-3xl">Chat</h2>
        <Chat messages={chat} me={room.me} />
      </section>
    </Screen>
  );
}
