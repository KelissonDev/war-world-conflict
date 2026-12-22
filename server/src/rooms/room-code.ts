import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@war/shared';
import { secureRandomInt } from '../game-engine/index.js';

export function generateRoomCode(): string {
  return Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[secureRandomInt(ROOM_CODE_ALPHABET.length)]).join('');
}
