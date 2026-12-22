import { CONTINENTS, CONTINENT_IDS, TERRITORIES, TERRITORY_IDS, neighboursOf, territoriesOf, type BotProfile, type Card, type CardId, type ContinentId, type GameAction, type GameView, type PlayerId, type TerritoryId } from '@war/shared';
import { isValidSet, maxAttackDice, mustTradeAtTurnEnd, mustTradeAtTurnStart, type RandomInt } from '../game-engine/index.js';
import { conquestOdds } from './odds.js';
import { SKILLS, STYLES, type Skill, type Style } from './profiles.js';

/** Territórios a partir dos quais se considera que um adversário está perto de vencer. */
const LEADER_TERRITORIES = 18;
const WEAK_TERRITORIES = 4;

/**
 * Escolhe a próxima ação de um bot. Recebe apenas a `GameView` desse jogador, a mesma que uma
 * pessoa receberia: não tem acesso a objetivos, cartas ou dados futuros dos outros.
 */
export function decide(view: GameView, profile: BotProfile, random: RandomInt): GameAction {
  return new Mind(view, SKILLS[profile.difficulty], STYLES[profile.personality], random).act();
}

/** A partir daqui até o nível Fácil persegue o objetivo; sem isto, uma mesa só de Fáceis não acabava. */
const LATE_GAME_ROUND = 15;
/** Acima deste número de exércitos no ataque, a probabilidade de se distrair diminui. */
const STEADY_ARMIES = 8;

class Mind {
  private readonly me: PlayerId;
  private readonly hand: readonly Card[];
  private readonly mine: TerritoryId[];
  private readonly pursuesObjective: boolean;
  private readonly counts = new Map<PlayerId, number>();
  /** Territórios que faltam para o objetivo; vazio se servir qualquer um. */
  private readonly goals: ReadonlySet<TerritoryId>;
  /** Passos até ao alvo mais próximo. */
  private readonly distance: ReadonlyMap<TerritoryId, number>;

  constructor(
    private readonly view: GameView,
    private readonly skill: Skill,
    private readonly style: Style,
    private readonly random: RandomInt,
  ) {
    this.pursuesObjective = skill.pursuesObjective || view.turn.round > LATE_GAME_ROUND;
    if (!view.me) throw new Error('Um bot precisa da vista de um jogador.');
    this.me = view.me.playerId;
    this.hand = view.me.hand;
    this.mine = TERRITORY_IDS.filter((id) => this.isMine(id));
    for (const id of TERRITORY_IDS) {
      const { ownerId } = view.board[id];
      this.counts.set(ownerId, (this.counts.get(ownerId) ?? 0) + 1);
    }
    this.goals = this.pursuesObjective ? this.objectiveTerritories() : new Set();
    this.distance = this.distances();
  }

  act(): GameAction {
    const { phase, pendingConquest } = this.view.turn;
    switch (phase) {
      case 'reforco':
        return this.trade(mustTradeAtTurnStart(this.hand.length)) ?? this.place();
      case 'ataque':
        return pendingConquest ? this.occupy() : this.attack();
      case 'remanejamento':
        return this.move();
      case 'troca_final':
        return this.finish();
    }
  }

  private isMine(id: TerritoryId): boolean {
    return this.view.board[id].ownerId === this.me;
  }
  private armies(id: TerritoryId): number {
    return this.view.board[id].armyCount;
  }
  private enemies(id: TerritoryId): TerritoryId[] {
    return neighboursOf(id).filter((n) => !this.isMine(n));
  }
  private noise(): number {
    return this.skill.noise ? (this.skill.noise * this.random(1000)) / 1000 : 0;
  }
  private owned(continent: ContinentId): number {
    return territoriesOf(continent).filter((id) => this.isMine(id)).length;
  }

  private objectiveTerritories(): Set<TerritoryId> {
    const objective = this.view.me!.effectiveObjective;
    if (objective.kind === 'territories') return new Set();
    if (objective.kind === 'destroy') {
      const target = this.view.players.find((p) => p.color === objective.color)!.id;
      return new Set(TERRITORY_IDS.filter((id) => this.view.board[id].ownerId === target));
    }
    // Para o continente à escolha, o que estiver mais perto de ficar completo.
    const extra = CONTINENT_IDS.filter((c) => !objective.continents.includes(c))
      .toSorted((a, b) => this.missing(a) - this.missing(b))
      .slice(0, objective.extraContinents);
    return new Set([...objective.continents, ...extra].flatMap(territoriesOf).filter((id) => !this.isMine(id)));
  }
  private missing(continent: ContinentId): number {
    return territoriesOf(continent).length - this.owned(continent);
  }

  private distances(): Map<TerritoryId, number> {
    const enemies = TERRITORY_IDS.filter((id) => !this.isMine(id));
    const result = new Map<TerritoryId, number>((this.goals.size ? [...this.goals] : enemies).map((id) => [id, 0]));
    for (const [id, steps] of result) {
      for (const n of neighboursOf(id)) if (!result.has(n)) result.set(n, steps + 1);
    }
    return result;
  }

  /** Interesse em conquistar um território, sem contar o risco. */
  private value(to: TerritoryId, from: TerritoryId): number {
    const { ownerId } = this.view.board[to];
    const continent = TERRITORIES[to].continentId;
    let value = 1;
    if (!this.view.turn.earnedCard) value += 3;
    if (this.pursuesObjective) {
      if (this.goals.has(to)) value += 6;
      else if (this.distance.get(to)! < this.distance.get(from)!) value += 3;
    }

    const size = territoriesOf(continent).length;
    const { reinforcementBonus } = CONTINENTS[continent];
    value += this.style.continents * reinforcementBonus * ((this.owned(continent) + 1) / size) ** 3;
    if (this.skill.valuesContinents) {
      if (territoriesOf(continent).every((id) => this.view.board[id].ownerId === ownerId)) value += reinforcementBonus;
      value -= 0.3 * this.enemies(to).length;
    }

    if (this.skill.readsOpponents) {
      const territories = this.counts.get(ownerId)!;
      if (territories >= LEADER_TERRITORIES) value += 3;
      if (territories <= WEAK_TERRITORIES) {
        const { cardCount } = this.view.players.find((p) => p.id === ownerId)!;
        value += this.style.elimination * (WEAK_TERRITORIES + 1 - territories + 1.5 * cardCount);
      }
    }
    return value;
  }

  private odds(armies: number, to: TerritoryId): number {
    const defenders = this.armies(to);
    if (this.skill.knowsOdds) return conquestOdds(armies - 1, defenders);
    // Regra de bolso: em pé de igualdade é meio por meio.
    return Math.min(1, Math.max(0, 0.5 + (armies - 1 - defenders) / 8));
  }

  /**
   * Valor esperado de atacar em série os vizinhos de um território. Como só avançam até 3 exércitos
   * por conquista, a força principal fica na origem e o que conta é o que ela alcança dali.
   */
  private campaign(from: TerritoryId, armies: number): number {
    let total = 0;
    let left = armies;
    let reached = 1;
    const targets = this.enemies(from).map((to) => ({ to, value: this.value(to, from) })).toSorted((a, b) => b.value - a.value);
    for (const { to, value } of targets) {
      const odds = this.odds(left, to);
      if (value <= 0 || odds < this.style.minOdds) continue;
      reached *= odds;
      total += value * reached;
      left -= this.armies(to) + 1;
    }
    return total;
  }

  private bestAttackFrom(from: TerritoryId, armies: number): number {
    if (this.skill.plansAhead) return this.campaign(from, armies);
    return Math.max(0, ...this.enemies(from).map((to) => this.value(to, from) * this.odds(armies, to)));
  }

  private attack(): GameAction {
    let best: { from: TerritoryId; to: TerritoryId; score: number } | null = null;
    for (const from of this.mine) {
      const armies = this.armies(from);
      if (armies < 2) continue;
      for (const to of this.enemies(from)) {
        const odds = this.odds(armies, to);
        if (odds < this.style.minOdds) continue;
        const score = this.value(to, from) * odds + this.noise();
        if (score > 0 && (!best || score > best.score)) best = { from, to, score };
      }
    }
    if (!best) return { type: 'endAttacks' };
    const { from, to } = best;
    // Uma batalha grande exige muitos lançamentos: sem este desconto, seria sempre abandonada a meio.
    const distraction = this.skill.distraction * Math.min(1, STEADY_ARMIES / this.armies(from));
    if (this.random(1000) < distraction * 1000) return { type: 'endAttacks' };
    return { type: 'attack', from, to, dice: maxAttackDice(this.armies(from)) };
  }

  private occupy(): GameAction {
    const { from, to, maxArmies } = this.view.turn.pendingConquest!;
    if (!this.skill.movesReserves) return { type: 'occupy', armies: maxArmies };
    // Avança em força, exceto se o que fica para trás estiver mais ameaçado do que o conquistado.
    const threat = (id: TerritoryId) => this.enemies(id).reduce((sum, n) => sum + this.armies(n), 0);
    if (this.skill.plansAhead) {
      const interest = (id: TerritoryId) => Math.max(0, ...this.enemies(id).filter((n) => n !== to).map((n) => this.value(n, id)));
      if (interest(from) >= interest(to)) return { type: 'occupy', armies: 1 };
    }
    const holdBack = threat(from) > 2 * threat(to) && this.armies(from) - maxArmies < 3;
    return { type: 'occupy', armies: holdBack ? 1 : maxArmies };
  }

  /** Valor de pôr mais `extra` exércitos num território: abrir um ataque ou proteger um continente. */
  private placementScore(id: TerritoryId, extra: number): number {
    if (this.enemies(id).length === 0) return -this.distance.get(id)!;
    const armies = this.armies(id) + extra;
    let score = this.bestAttackFrom(id, armies);
    if (this.skill.valuesContinents) {
      const continent = TERRITORIES[id].continentId;
      if (this.missing(continent) === 0) {
        const strongest = Math.max(...this.enemies(id).map((n) => this.armies(n)));
        const risk = conquestOdds(strongest - 1, this.armies(id)) - conquestOdds(strongest - 1, armies);
        score += this.style.defense * CONTINENTS[continent].reinforcementBonus * 2 * risk;
      }
    }
    return score + this.noise();
  }

  private best(ids: readonly TerritoryId[], extra: number): TerritoryId {
    const scored = ids.map((id) => ({ id, score: this.placementScore(id, extra) }));
    return scored.reduce((a, b) => (b.score > a.score ? b : a)).id;
  }

  private place(): GameAction {
    const { free, byContinent } = this.view.turn.reinforcements;
    const placements = (Object.entries(byContinent) as [ContinentId, number][]).map(([continent, armies]) => ({
      territory: this.best(territoriesOf(continent), armies),
      armies,
    }));

    let remaining = free;
    const objective = this.view.me!.effectiveObjective;
    if (this.pursuesObjective && objective.kind === 'territories' && objective.minArmies > 1) {
      // Objetivo dos 18 territórios com 2 exércitos: completar os que só têm um, se chegar para vencer.
      const needed = objective.count - this.mine.filter((id) => this.armies(id) >= objective.minArmies).length;
      const thin = this.mine.filter((id) => this.armies(id) < objective.minArmies);
      if (thin.length >= needed && needed <= remaining) {
        for (const territory of thin.slice(0, Math.max(0, needed))) placements.push({ territory, armies: 1 });
        remaining -= Math.max(0, needed);
      }
    }
    if (remaining > 0) placements.push({ territory: this.best(this.mine, remaining), armies: remaining });
    return { type: 'placeArmies', placements };
  }

  private move(): GameAction {
    if (!this.skill.movesReserves) return { type: 'moveArmies', moves: [] };
    const front = new Map(this.mine.filter((id) => this.enemies(id).length > 0).map((id) => [id, 0]));
    for (const [id, steps] of front) {
      for (const n of neighboursOf(id)) if (this.isMine(n) && !front.has(n)) front.set(n, steps + 1);
    }
    const moves = this.mine.flatMap((from) => {
      const spare = this.armies(from) - 1;
      if (spare < 1 || this.enemies(from).length > 0) return [];
      const [to] = neighboursOf(from)
        .filter((n) => this.isMine(n) && (front.get(n) ?? Infinity) < (front.get(from) ?? Infinity))
        .toSorted((a, b) => this.distance.get(a)! - this.distance.get(b)!);
      return to ? [{ from, to, armies: spare }] : [];
    });
    return { type: 'moveArmies', moves };
  }

  private finish(): GameAction {
    if (this.view.turn.reinforcements.free > 0) return this.place();
    return this.trade(mustTradeAtTurnEnd(this.hand.length, this.view.turn.earnedCard)) ?? { type: 'endTurn' };
  }

  /** O nível fácil só troca quando é obrigado; os outros escolhem o conjunto mais valioso. */
  private trade(mandatory: boolean): GameAction | null {
    if (!mandatory && !this.pursuesObjective) return null;
    let best: { cards: CardId[]; score: number } | null = null;
    const { hand } = this;
    for (let i = 0; i < hand.length; i++) {
      for (let j = i + 1; j < hand.length; j++) {
        for (let k = j + 1; k < hand.length; k++) {
          const set = [hand[i]!, hand[j]!, hand[k]!];
          if (!isValidSet(set)) continue;
          // Prefere cartas de territórios próprios (+2 cada) e guarda os coringas.
          const score = set.reduce((s, c) => s + (c.kind === 'joker' ? -3 : this.isMine(c.id) ? 2 : 0), 0);
          if (!best || score > best.score) best = { cards: set.map((c) => c.id), score };
        }
      }
    }
    return best && { type: 'tradeCards', cards: best.cards };
  }
}
