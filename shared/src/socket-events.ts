import type { z } from 'zod';
import type { Ack, ChatMessage, GameUpdate, RoomClosedReason, RoomHistory, RoomView, SavedGame, roomSchemas } from './schemas/rooms.js';

type Payload<K extends keyof typeof roomSchemas> = z.input<(typeof roomSchemas)[K]>;

/**
 * Contrato Socket.IO. Todos os pedidos têm confirmação com sucesso ou erro. Nenhum leva a
 * identidade de quem pede: o servidor obtém-na do token enviado ao ligar (`auth.token`).
 */
export interface ClientToServerEvents {
  /** Mede a latência real: o servidor confirma com a sua hora (epoch em ms). */
  'system:ping': (ack: (serverTime: number) => void) => void;

  'room:create': (payload: Payload<'create'>, ack: Ack<{ roomId: string }>) => void;
  'room:join': (payload: Payload<'join'>, ack: Ack<{ roomId: string }>) => void;
  /** Volta a uma sala ou partida de que já se faz parte (reconexão e partidas guardadas). */
  'room:resume': (payload: Payload<'resume'>, ack: Ack<{ roomId: string }>) => void;
  /** No lobby abandona a sala; numa partida sai do ecrã, e pode retomar mais tarde. */
  'room:leave': (ack: Ack<null>) => void;
  'room:profile': (payload: Payload<'profile'>, ack: Ack<null>) => void;
  'room:ready': (payload: Payload<'ready'>, ack: Ack<null>) => void;
  /** Só o anfitrião, no lobby. */
  'room:kick': (payload: Payload<'kick'>, ack: Ack<null>) => void;
  /** Só o anfitrião, com 3 a 6 jogadores prontos. */
  'room:start': (ack: Ack<null>) => void;

  'solo:create': (payload: Payload<'createSolo'>, ack: Ack<{ roomId: string }>) => void;
  'solo:speed': (payload: Payload<'speed'>, ack: Ack<null>) => void;
  'solo:pause': (payload: Payload<'pause'>, ack: Ack<null>) => void;

  'game:action': (payload: Payload<'action'>, ack: Ack<{ version: number; duplicate: boolean }>) => void;

  /** Só em salas entre pessoas. */
  'chat:send': (payload: Payload<'chat'>, ack: Ack<null>) => void;

  'saves:list': (ack: Ack<SavedGame[]>) => void;
  /** Só partidas Single Player. */
  'saves:delete': (payload: Payload<'resume'>, ack: Ack<null>) => void;
}

export interface ServerToClientEvents {
  /** Primeiro evento de cada ligação. O cliente guarda o token para voltar com a mesma identidade. */
  'session:ready': (session: { token: string; reconnectGraceSeconds: number }) => void;
  'room:state': (room: RoomView) => void;
  /** Vista filtrada para o destinatário: nunca contém segredos de outros. */
  'game:state': (update: GameUpdate) => void;
  /** Ao entrar ou voltar: chat e acontecimentos recentes, para todos verem o mesmo passado. */
  'room:history': (history: RoomHistory) => void;
  'chat:message': (message: ChatMessage) => void;
  'room:closed': (payload: { roomId: string; reason: RoomClosedReason }) => void;
}
