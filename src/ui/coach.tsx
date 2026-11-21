// La carrière de l'entraîneur : sa réputation (Palmarès), et l'équipe nationale (fin de saison).

import { NATION_ROUNDS, NATIONAL_REP, nationalOffer, nationalSquad, reputation, reputationWord, squadLevel } from '../core/coach';
import type { Game } from '../core/types';
import { useStore } from '../store';

export function CareerCard({ game }: { game: Game }) {
  const r = reputation(game);
  const nat = game.national;
  return (
    <section className="card">
      <h2>Ta carrière</h2>
      <div className="trust-bar" role="img" aria-label={`Réputation : ${r} sur 100`}>
        <span className="trust-fill rep-fill" style={{ width: `${r}%` }} />
      </div>
      <p>
        Réputation <strong>{r}/100</strong> · entraîneur {reputationWord(r)}
      </p>
      <p className="muted small">
        {nat
          ? `Sélectionneur de l'équipe de France depuis la saison ${nat.since}${nat.wins.length ? ` · ${nat.wins.length} Coupe${nat.wins.length > 1 ? 's' : ''} des nations` : ''}.`
          : r >= NATIONAL_REP
            ? 'La fédération te proposera la sélection nationale en fin de saison.'
            : `À ${NATIONAL_REP}, la fédération te proposera la sélection nationale.`}
      </p>
      <details className="more">
        <summary>Ce qui construit la réputation</summary>
        <p>
          Les titres (Division 1 : +20, Division 4 : +5), les montées (+6), les Coupes (+8), la Coupe d'Europe (+15) et la Coupe des nations
          (+12) ; une descente (−8) et un licenciement (−10) la font baisser. Une belle réputation attire les grands clubs et fait baisser
          les demandes de salaire.
        </p>
      </details>
    </section>
  );
}

/** Fin de saison : la proposition de la fédération, puis la Coupe des nations. */
export function NationsCard({ game }: { game: Game }) {
  const accept = useStore((s) => s.acceptNational);
  const play = useStore((s) => s.playNations);
  const openSheet = useStore((s) => s.openSheet);
  const nat = game.national;
  if (!nat && !nationalOffer(game)) return null;
  if (!nat) {
    return (
      <section className="card offer">
        <p className="kicker">La fédération t'appelle</p>
        <h2>Deviens sélectionneur de l'équipe de France</h2>
        <p className="muted small">
          Ta réputation ({reputation(game)}/100) a convaincu la fédération. Tu gardes ton club ; à chaque fin de saison, tu mènes la France à la
          Coupe des nations.
        </p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={accept}>
            Accepter la sélection
          </button>
        </div>
      </section>
    );
  }
  const squad = nationalSquad(game);
  const last = nat.last?.season === game.season ? nat.last : null;
  return (
    <section className="card euro">
      <h2>Coupe des nations</h2>
      {!last ? (
        <>
          <p className="muted small">
            Ta sélection : les 18 meilleurs joueurs du pays (niveau {squadLevel(squad)}). Elle joue avec la tactique de ton club, à élimination
            directe : quarts, demies, finale.
          </p>
          <p className="small selection">
            {squad.slice(0, 11).map((p, i) => (
              <span key={p.id}>
                {i > 0 ? ', ' : ''}
                <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                  {p.last}
                </button>
              </span>
            ))}
            …
          </p>
          <div className="actions">
            <button type="button" className="btn btn-primary" onClick={play}>
              Jouer la Coupe des nations
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="hype-line">{last.champion ? 'La France est championne !' : `Éliminée en ${NATION_ROUNDS[last.games.length - 1].toLowerCase()}.`}</p>
          <ul className="results">
            {last.games.map((m, i) => (
              <li key={i} className={m.hg > m.ag || (m.pens && m.pens[0] > m.pens[1]) ? 'is-me' : ''}>
                <span className="res-home">{NATION_ROUNDS[i]} · France</span>
                <span className="res-score">
                  {m.hg} – {m.ag}
                  {m.aet ? ' a.p.' : ''}
                  {m.pens ? ` (t.a.b. ${m.pens[0]}-${m.pens[1]})` : ''}
                </span>
                <span className="res-away">{m.opp}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
