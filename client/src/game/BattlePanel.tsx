import { MAX_ATTACK_DICE, type GameEvent, type TerritoryId } from '@war/shared';
import { Button, ColorDot } from '../ui';
import { compareDice, type DieResult } from './dice';
import { shortName } from './describe-event';
import type { PanelProps } from './panel-props';

type Battle = Extract<GameEvent, { type: 'battle' }>;

interface Props extends PanelProps {
  from: TerritoryId;
  to: TerritoryId;
  /** Último combate entre estes dois territórios. */
  battle: { version: number; event: Battle } | null;
}

/** Mostra um combate de qualquer jogador e, na nossa vez, permite atacar e ocupar. */
export function BattlePanel({ room, view, from, to, battle, myTurn, sending, onAct }: Props) {
  const { board, turn } = view;
  const conquest = turn.pendingConquest;
  const side = (id: TerritoryId) => {
    const owner = conquest?.to === id ? conquest.previousOwnerId : board[id].ownerId;
    return room.members.find((m) => m.playerId === owner)!;
  };
  const max = Math.min(MAX_ATTACK_DICE, board[from].armyCount - 1);
  const canAct = myTurn && !room.paused;
  const canAttack = canAct && !conquest && turn.phase === 'ataque' && board[from].ownerId === room.me && board[to].ownerId !== room.me;

  return (
    <section aria-label="Painel de Batalha" className="anim-enter w-full border-t-2 border-latao bg-oliva-escuro p-3 shadow-2xl lg:w-[26rem] lg:border-2 lg:p-4">
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
        <Side title="Ataque" name={shortName(from)} armies={board[from].armyCount} member={side(from)} />
        <span aria-hidden="true" className="pt-4 font-display text-3xl text-latao">
          ×
        </span>
        <Side title="Defesa" name={shortName(to)} armies={board[to].armyCount} member={side(to)} />
      </div>
      {battle && (
        <div key={battle.version} className="mt-3" role="status">
          <Dice event={battle.event} />
          <p className="mt-2 text-center">
            Baixas: {battle.event.losses.attacker} no ataque, {battle.event.losses.defender} na defesa.
          </p>
        </div>
      )}
      {canAct && conquest && (
        <div className="mt-3">
          <p className="text-center font-semibold">Conquistado! Quantos avançam?</p>
          <Choices count={conquest.maxArmies} disabled={sending} label={String} onChoose={(armies) => onAct({ type: 'occupy', armies })} max={conquest.maxArmies} />
        </div>
      )}
      {canAttack && max > 0 && (
        <Choices
          count={MAX_ATTACK_DICE}
          max={max}
          disabled={sending}
          label={(n) => (n === 1 ? 'Atacar com 1 dado' : `Com ${n} dados`)}
          onChoose={(dice) => onAct({ type: 'attack', from, to, dice })}
        />
      )}
      {canAttack && max < 1 && <p className="mt-3 text-center text-caqui">São precisos pelo menos 2 exércitos para atacar.</p>}
    </section>
  );
}

function Side({ title, name, armies, member }: { title: string; name: string; armies: number; member: PanelProps['room']['members'][number] }) {
  return (
    <div className="min-w-0 text-center">
      <p className="text-sm text-caqui">{title}</p>
      <p className="font-display text-2xl leading-tight">{name}</p>
      <p className="flex items-center justify-center gap-2 text-sm">
        <ColorDot color={member.color} />
        <span className="truncate">{member.nickname}</span>
        <strong>{armies}</strong>
      </p>
    </div>
  );
}

function Choices({ count, max, disabled, label, onChoose }: { count: number; max: number; disabled: boolean; label: (n: number) => string; onChoose: (n: number) => void }) {
  return (
    <div className="mt-3 grid grid-cols-3 gap-2">
      {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
        <Button key={n} variant={n === max ? 'danger' : 'secondary'} disabled={n > max || disabled} className="px-1 text-sm" onClick={() => onChoose(n)}>
          {label(n)}
        </Button>
      ))}
    </div>
  );
}

function Dice({ event }: { event: Battle }) {
  const { attack, defense } = compareDice(event.attackRolls, event.defenseRolls);
  const values = (dice: typeof attack) => dice.map((d) => d.value).join(', ');
  return (
    <div className="grid grid-cols-2 gap-6">
      <div className="flex justify-end gap-2" role="img" aria-label={`Dados do ataque: ${values(attack)}`}>
        {attack.map((die, i) => (
          <Die key={i} index={i} {...die} attack />
        ))}
      </div>
      <div className="flex gap-2" role="img" aria-label={`Dados da defesa: ${values(defense)}`}>
        {defense.map((die, i) => (
          <Die key={i} index={i} {...die} />
        ))}
      </div>
    </div>
  );
}

/** Pontos de cada face, numa grelha de 3×3 numerada da esquerda para a direita. */
const PIPS: Record<number, readonly number[]> = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Die({ value, won, index, attack = false }: DieResult & { index: number; attack?: boolean }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`anim-roll size-11 ${attack ? 'fill-tijolo text-pergaminho' : 'fill-latao text-carvao'} ${won ? '' : 'opacity-55'}`}
      style={{ animationDelay: `${index * 80}ms` }}
    >
      <rect x="1" y="1" width="38" height="38" rx="6" stroke="currentColor" strokeWidth={won ? 2 : 0} />
      {PIPS[value]!.map((p) => (
        <circle key={p} cx={10 + (p % 3) * 10} cy={10 + Math.floor(p / 3) * 10} r="3.6" fill="currentColor" />
      ))}
    </svg>
  );
}
