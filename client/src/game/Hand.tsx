import { CARDS_PER_TRADE, MAX_CARDS_IN_HAND, type CardId } from '@war/shared';
import { useState } from 'react';
import { Button } from '../ui';
import type { PanelProps } from './panel-props';
import { shortName } from './describe-event';

const SYMBOLS = { circulo: '●', quadrado: '■', triangulo: '▲' };
const SYMBOL_NAMES = { circulo: 'círculo', quadrado: 'quadrado', triangulo: 'triângulo' };

export function Hand({ room, view, myTurn, sending, onAct }: PanelProps) {
  const { hand } = view.me!;
  const { phase } = view.turn;
  const [chosen, setChosen] = useState<readonly CardId[]>([]);
  // Uma carta trocada desaparece da mão e, com isso, da escolha.
  const valid = chosen.filter((id) => hand.some((c) => c.id === id));
  const canTrade = myTurn && !room.paused && (phase === 'reforco' || phase === 'troca_final');

  return (
    <section>
      <h3 className="font-semibold">As tuas cartas ({hand.length})</h3>
      {hand.length === 0 && <p className="mt-1 text-sm text-caqui">Conquista um território para receberes uma carta no fim da jogada.</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        {hand.map((card) => {
          const selected = valid.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              aria-pressed={selected}
              disabled={!canTrade}
              onClick={() => setChosen(selected ? valid.filter((id) => id !== card.id) : [...valid, card.id].slice(-CARDS_PER_TRADE))}
              className={`papel min-h-14 border-4 px-2 py-1 text-sm ${selected ? 'border-tijolo font-semibold' : 'border-pergaminho'}`}
            >
              {card.kind === 'joker' ? (
                'Coringa'
              ) : (
                <>
                  <span role="img" aria-label={SYMBOL_NAMES[card.symbol]}>
                    {SYMBOLS[card.symbol]}
                  </span>{' '}
                  {shortName(card.id)}
                </>
              )}
            </button>
          );
        })}
      </div>
      {canTrade && hand.length >= CARDS_PER_TRADE && (
        <>
          <p className="mt-2 text-sm text-caqui">
            {hand.length >= MAX_CARDS_IN_HAND && phase === 'reforco' ? 'Tens de trocar antes de colocar exércitos. ' : ''}
            Três símbolos iguais ou três diferentes. O coringa vale por qualquer um.
          </p>
          <Button className="mt-2" disabled={valid.length !== CARDS_PER_TRADE || sending} onClick={() => onAct({ type: 'tradeCards', cards: [...valid] })}>
            Trocar por {view.nextTradeValue} exércitos
          </Button>
        </>
      )}
    </section>
  );
}
