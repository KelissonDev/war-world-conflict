/** Opções de sala. Sem Zod: o cliente usa-as e não deve carregar a biblioteca de validação. */
export const DIFFICULTIES = ['facil', 'normal', 'dificil', 'muito_dificil'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const PERSONALITIES = ['equilibrada', 'agressiva', 'defensiva', 'expansionista'] as const;
export type Personality = (typeof PERSONALITIES)[number];
export const SPEEDS = ['rapida', 'normal', 'lenta'] as const;
export type Speed = (typeof SPEEDS)[number];

/** 10 símbolos de um alfabeto de 32 (Crockford, sem I, L, O, U): 50 bits de entropia. */
export const ROOM_CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ROOM_CODE_LENGTH = 10;

/** Aceita minúsculas, espaços, hífenes e as confusões habituais (O→0, I/L→1). */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

/** Comprimento máximo de uma mensagem de chat. */
export const CHAT_MAX_LENGTH = 300;
