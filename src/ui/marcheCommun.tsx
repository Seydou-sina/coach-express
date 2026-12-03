// Les petites pièces des pages du marché (acheter, scout, mercato, négociations) : la caisse et la marge en tête de
// page, et un joueur en une ligne.

import { fmtMoney, SQUAD_MAX } from '../core/values';
import { wageBudget, wageRoom } from '../core/finances';
import { squadOf } from '../core/league';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { PlayerRow, Potential, Stat } from './ds';

/** En tête des pages du marché : la caisse, la place dans l'effectif, la marge sous le budget de salaires. */
export function MarketFacts({ game }: { game: Game }) {
  const squad = squadOf(game, game.userClubId).length;
  const room = wageRoom(game);
  return (
    <div className="ds-stats market-facts">
      <Stat label="Caisse" value={fmtMoney(game.cash)} tone={game.cash < 0 ? 'bad' : 'warn'} />
      <Stat label="Effectif" value={`${squad}/${SQUAD_MAX}`} tone={squad >= SQUAD_MAX ? 'bad' : undefined} />
      <Stat
        label="Marge"
        value={room > 0.05 ? fmtMoney(room) : 'aucune'}
        tone={room > 0.05 ? 'good' : 'bad'}
        title={`Budget de salaires fixé par la direction : ${fmtMoney(wageBudget(game))} par journée`}
      />
    </div>
  );
}

/** La marge sous le budget de salaires, en une ligne : à côté de la caisse sur les écrans du marché. */
export function BudgetRoom({ game }: { game: Game }) {
  const room = wageRoom(game);
  return (
    <span title={`Budget de salaires fixé par la direction : ${fmtMoney(wageBudget(game))} par journée`}>
      Budget salaires : <strong className={room > 0.05 ? 'money-good' : 'money-bad'}>{room > 0.05 ? `${fmtMoney(room)} de marge` : 'aucune marge'}</strong>
    </span>
  );
}

/** Un joueur en une ligne (son visage, son nom, son âge et son potentiel, son niveau) : toute la ligne ouvre sa fiche. */
export function PlayerLine({ p }: { p: Player }) {
  const openSheet = useStore((s) => s.openSheet);
  return (
    <PlayerRow
      p={p}
      full
      onOpen={() => openSheet(p.id)}
      sub={
        <>
          <span>{p.age} ans</span>
          <Potential p={p} />
        </>
      }
    />
  );
}
