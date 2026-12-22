import { useRoute } from './navigation';
import { dismissNotice, useAppState, type AppState } from './net/store';
import { Create } from './screens/Create';
import { Game } from './screens/Game';
import { Home } from './screens/Home';
import { Join } from './screens/Join';
import { Lobby } from './screens/Lobby';
import { Solo } from './screens/Solo';
import { SettingsButton } from './SettingsDialog';

function Connection({ status, latencyMs, room }: AppState) {
  const label = {
    connecting: 'A ligar ao servidor…',
    connected: latencyMs === null ? 'Ligado' : `Ligado (${latencyMs} ms)`,
    offline: room ? 'Ligação perdida. A tentar voltar…' : 'Servidor indisponível',
  }[status];
  // A latência muda a cada poucos segundos: só se anuncia o estado.
  return (
    <p className={`text-sm ${status === 'offline' ? 'bg-tijolo px-2 py-1 font-semibold' : 'text-caqui'} ${status === 'connected' && room ? 'max-lg:hidden' : ''}`}>
      <span role="status" className="sr-only">
        {status === 'connected' ? 'Ligado' : label}
      </span>
      <span aria-hidden="true">{label}</span>
    </p>
  );
}

export function App() {
  const state = useAppState();
  const route = useRoute();
  const { room, game, notice } = state;
  const online = state.status === 'connected';
  const connection = <Connection {...state} />;
  const playing = room && room.status !== 'lobby' && game;

  return (
    <div className="flex h-dvh flex-col bg-carvao text-pergaminho">
      {!playing && (
        <header className="flex items-center gap-4 border-b border-oliva px-4 py-2">
          {connection}
          <div className="ml-auto">
            <SettingsButton />
          </div>
        </header>
      )}
      {notice && (
        <p role="alert" className="flex items-center justify-between gap-4 bg-tijolo px-4 py-2">
          {notice}
          <button type="button" className="min-h-8 underline" onClick={dismissNotice}>
            Fechar
          </button>
        </p>
      )}
      {!room && route.screen === 'inicio' && <Home online={online} />}
      {!room && route.screen === 'criar' && <Create online={online} />}
      {!room && route.screen === 'entrar' && <Join key={route.code} online={online} invite={route.code} />}
      {!room && route.screen === 'solo' && <Solo online={online} />}
      {room?.status === 'lobby' && <Lobby key={room.id} room={room} chat={state.chat} />}
      {playing && <Game key={room.id} room={room} game={game} log={state.log} chat={state.chat} battle={state.battle} connection={connection} />}
    </div>
  );
}
