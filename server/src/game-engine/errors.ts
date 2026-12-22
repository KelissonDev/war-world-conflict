export type RuleViolationCode =
  | 'GAME_OVER'
  | 'NOT_YOUR_TURN'
  | 'WRONG_PHASE'
  | 'MUST_TRADE'
  | 'ARMIES_TO_PLACE'
  | 'INVALID_PLAYERS'
  | 'INVALID_AMOUNT'
  | 'NOT_OWNER'
  | 'OWN_TERRITORY'
  | 'NOT_ADJACENT'
  | 'NOT_ENOUGH_ARMIES'
  | 'CONQUEST_PENDING'
  | 'NO_CONQUEST'
  | 'WRONG_PLACEMENT'
  | 'INVALID_CARD_SET'
  | 'NO_CARDS_LEFT';

/** Jogada ilegal. `code` é estável para a camada de rede; `message` é para leitura humana. */
export class RuleViolation extends Error {
  override readonly name = 'RuleViolation';

  constructor(
    readonly code: RuleViolationCode,
    message: string,
  ) {
    super(message);
  }
}
