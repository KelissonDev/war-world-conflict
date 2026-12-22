import { CONTINENTS, TERRITORIES, connectionBetween, neighboursOf, type MapState, type TerritoryId } from '@war/shared';

interface Props {
  territories: MapState;
  selected: TerritoryId;
  ownerName: string;
  onSelect: (id: TerritoryId) => void;
}

export function TerritoryPanel({ territories, selected, ownerName, onSelect }: Props) {
  const { name, continentId } = TERRITORIES[selected];
  const { armyCount } = territories[selected];
  const continent = CONTINENTS[continentId];
  return (
    <>
      <h3 className="font-semibold">{name.replaceAll('/', ' / ')}</h3>
      <p className="mt-1 text-caqui">
        {continent.name}, bónus de {continent.reinforcementBonus} exércitos
      </p>
      <p className="mt-3">{ownerName}: {armyCount === 1 ? '1 exército' : `${armyCount} exércitos`}</p>
      <h4 className="mt-3 text-sm text-caqui">Pode atacar ou ser atacado por</h4>
      <ul className="mt-2">
        {neighboursOf(selected).map((id) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onSelect(id)}
              className="flex min-h-10 w-full items-center justify-between gap-3 border-b border-oliva py-1.5 text-left hover:underline"
            >
              {TERRITORIES[id].name.replaceAll('/', ' / ')}
              <span className="text-sm text-caqui">
                {connectionBetween(selected, id) === 'maritima' ? 'por mar' : 'por terra'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
