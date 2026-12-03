// Marché › Prêts : les joueurs que tu as prêtés, ceux que tu as empruntés (avec l'option d'achat), et les achats
// payés en plusieurs fois. Chaque joueur avec son visage ; les explications à la demande.

import { fmtMoney } from '../core/economy';
import { loanedIn, loanedOut } from '../core/transfers';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { Crest, SeasonRating } from './bits';
import { Gauge, Head, Info, Note, PlayerRow, Tag } from './ds';
import { leagueName } from '../core/countries';

export function LoansPage({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const exercise = useStore((s) => s.exerciseOption);
  const out = loanedOut(game);
  const inn = loanedIn(game);
  const debts = game.debts ?? [];
  return (
    <div className="screen screen-two">
      <div className="col">
        <section className="card fill ds-section">
          <Head title="Tes joueurs prêtés">{out.length > 0 && <Tag tone="info">{out.length}</Tag>}</Head>
          {out.length === 0 ? (
            <Note icon="away">Aucun joueur prêté. Pour en prêter un : Marché › Vendre, pendant le mercato.</Note>
          ) : (
            <ul className="ds-list">
              {out.map((p) => (
                <li key={p.id}>
                  <PlayerRow
                    p={p}
                    full
                    onOpen={() => openSheet(p.id)}
                    sub={
                      <>
                        <Crest club={game.clubs[p.clubId]} size={16} />
                        <span>
                          {game.clubs[p.clubId].name} ({leagueName(game, game.clubs[p.clubId].division)})
                        </span>
                      </>
                    }
                    end={
                      <span className="rank-value">
                        <SeasonRating p={p} />
                        <small>
                          {p.apps} m. · {p.goals} b.
                        </small>
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <Info label="Comment marche un prêt">
            <p>
              Ils jouent ailleurs jusqu'à la fin de la saison (et y progressent plus vite qu'en tribune). L'autre club paie leur salaire. Ils reviennent en fin de
              saison.
            </p>
          </Info>
        </section>
      </div>
      <div className="col">
        <section className="card ds-section">
          <Head title="Joueurs empruntés">{inn.length > 0 && <Tag tone="info">{inn.length}</Tag>}</Head>
          {inn.length === 0 ? (
            <Note icon="home">Aucun joueur emprunté. Pour emprunter : Marché › Acheter, les joueurs marqués « prêt possible ».</Note>
          ) : (
            <ul className="ds-list">
              {inn.map((p) => (
                <li key={p.id} className="lastcall">
                  <PlayerRow p={p} full onOpen={() => openSheet(p.id)} sub={<span>{p.apps} matchs · {p.goals} buts</span>} />
                  <button type="button" className="btn btn-small btn-primary" disabled={game.cash < p.loanIn!.option} onClick={() => exercise(p.id)}>
                    Lever l'option · {fmtMoney(p.loanIn!.option)}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Info label="L'option d'achat">
            <p>Ils jouent pour toi jusqu'à la fin de la saison. Lève l'option d'achat quand tu veux pour les garder ; sinon ils repartent.</p>
          </Info>
        </section>
        {debts.length > 0 && (
          <section className="card ds-section">
            <Head title="Achats en plusieurs fois" />
            {debts.map((d, i) => (
              <Gauge
                key={i}
                label={d.label}
                text={`${fmtMoney(d.perRound)}/j. · reste ${fmtMoney(d.due)} (${d.left} j.)`}
                value={d.left}
                max={Math.max(d.left, Math.round(d.due / Math.max(0.1, d.perRound)))}
                tone="warn"
              />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
