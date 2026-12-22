import { CHAT_MAX_LENGTH, type ChatMessage, type PlayerId } from '@war/shared';
import { useLayoutEffect, useRef, useState } from 'react';
import { request } from '../net/store';
import { Button, ColorDot, FIELD } from '../ui';

export function Chat({ messages, me }: { messages: readonly ChatMessage[]; me: PlayerId }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);
  useLayoutEffect(() => {
    // Só acompanha as novas mensagens se a pessoa não estiver a ler as antigas.
    if (atBottom.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  const send = async () => {
    setSending(true);
    const result = await request('chat:send', { messageId: crypto.randomUUID(), text });
    setSending(false);
    setError(result.ok ? null : result.error.message);
    if (result.ok) setText('');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol
        ref={list}
        role="log"
        aria-label="Mensagens"
        tabIndex={0}
        className="min-h-0 flex-1 space-y-1 overflow-y-auto py-2 text-sm"
        onScroll={({ currentTarget: el }) => {
          atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
      >
        {messages.map((m) => (
          <li key={m.id} className="wrap-anywhere">
            <ColorDot color={m.color} /> <strong>{m.playerId === me ? 'Tu' : m.nickname}:</strong> {m.text}
          </li>
        ))}
        {messages.length === 0 && <li className="text-caqui">Ainda não há mensagens.</li>}
      </ol>
      {error && (
        <p role="alert" className="bg-tijolo px-2 py-1 text-sm">
          {error}
        </p>
      )}
      <form
        className="mt-1 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sending && text.trim()) void send();
        }}
      >
        <input className={FIELD} value={text} maxLength={CHAT_MAX_LENGTH} aria-label="Escrever mensagem" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" disabled={sending || !text.trim()}>
          Enviar
        </Button>
      </form>
    </div>
  );
}
