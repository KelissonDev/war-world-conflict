import { TERRITORIES, type GameEvent, type PlayerId, type TerritoryId } from '@war/shared';

export const shortName = (id: TerritoryId) => TERRITORIES[id].name.replaceAll('/', ' / ');
const rolls = (dice: readonly number[]) => dice.toSorted((a, b) => b - a).join('-');
const armies = (n: number) => (n === 1 ? '1 exército' : `${n} exércitos`);

export function describeEvent(event: GameEvent, name: (id: PlayerId) => string): string {
  switch (event.type) {
    case 'turnStarted':
      return `Rodada ${event.round}: vez de ${name(event.playerId)}.`;
    case 'armiesPlaced':
      return `${name(event.playerId)} colocou ${event.placements.map((p) => `${p.armies} em ${shortName(p.territory)}`).join(', ')}.`;
    case 'cardsTraded':
      return `${name(event.playerId)} trocou cartas por ${armies(event.armies)}.`;
    case 'battle':
      return `${shortName(event.from)} atacou ${shortName(event.to)}: ${rolls(event.attackRolls)} contra ${rolls(event.defenseRolls)}. Baixas: ${event.losses.attacker} do ataque, ${event.losses.defender} da defesa.`;
    case 'territoryConquered':
      return `${name(event.playerId)} conquistou ${shortName(event.to)}.`;
    case 'playerEliminated':
      return `${name(event.eliminatedBy)} eliminou ${name(event.playerId)}.`;
    case 'armiesMoved':
      return `${name(event.playerId)} deslocou ${event.moves.map((m) => `${m.armies} de ${shortName(m.from)} para ${shortName(m.to)}`).join(', ')}.`;
    case 'cardDrawn':
      return `${name(event.playerId)} recebeu uma carta.`;
    case 'gameWon':
      return `${name(event.victory.playerId)} venceu a partida!`;
  }
}
