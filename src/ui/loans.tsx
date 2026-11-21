// Marché › Prêts : les joueurs que tu as prêtés, ceux que tu as empruntés (avec l'option d'achat), et les achats
// payés en plusieurs fois.

import { fmtMoney } from '../core/economy';
import { loanedIn, loanedOut } from '../core/transfers';
import type { Game } from '../core/types';
import { DIV_NAMES } from '../core/world';
import { useStore } from '../store';
import { Crest, SeasonRating } from './bits';

export function LoansPage({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const exercise = useStore((s) => s.exerciseOption);
  const out = loanedOut(game);
  const inn = loanedIn(game);
  const debts = game.debts ?? [];
  return (
    <div className="screen screen-two">
      <div className="col">
        <section className="card fill">
          <h2>Tes joueurs prêtés</h2>
          <p className="muted small">
            Ils jouent ailleurs jusqu'à la fin de la saison (et y progressent plus vite qu'en tribune). L'autre club paie leur salaire. Pour
            prêter un joueur : Marché › Vendre, pendant le mercato.
          </p>
          {out.length === 0 ? (
            <p className="muted">Aucun joueur prêté.</p>
          ) : (
            <ul className="loans">
              {out.map((p) => (
                <li key={p.id}>
                  <Crest club={game.clubs[p.clubId]} size={20} />
                  <span className="loan-text">
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>
                    <span className="muted small">
                      {' '}
                      à {game.clubs[p.clubId].name} ({DIV_NAMES[game.clubs[p.clubId].division]}) · {p.apps} matchs, {p.goals} buts · note <SeasonRating p={p} />
                    </span>
                  </span>
                  <span className="tag tag-mid">retour en fin de saison</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="col">
        <section className="card">
          <h2>Joueurs empruntés</h2>
          <p className="muted small">
            Ils jouent pour toi jusqu'à la fin de la saison. Lève l'option d'achat quand tu veux pour les garder ; sinon ils repartent. Pour
            emprunter : Marché › Acheter, les joueurs marqués « prêt possible ».
          </p>
          {inn.length === 0 ? (
            <p className="muted">Aucun joueur emprunté.</p>
          ) : (
            <ul className="loans">
              {inn.map((p) => (
                <li key={p.id}>
                  <span className="loan-text">
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {p.first[0]}. {p.last}
                    </button>
                    <span className="muted small"> · {p.apps} matchs, {p.goals} buts</span>
                  </span>
                  <button type="button" className="btn btn-small btn-primary" disabled={game.cash < p.loanIn!.option} onClick={() => exercise(p.id)}>
                    Lever l'option · {fmtMoney(p.loanIn!.option)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {debts.length > 0 && (
          <section className="card">
            <h2>Achats en plusieurs fois</h2>
            <ul className="loans">
              {debts.map((d, i) => (
                <li key={i}>
                  <span className="loan-text">{d.label}</span>
                  <span className="muted small">
                    {fmtMoney(d.perRound)} par journée · reste {fmtMoney(d.due)} ({d.left} j.)
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
