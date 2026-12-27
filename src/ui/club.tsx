// L'écran Club : le tableau de bord du club. Et le onze de départ sur un terrain, que reprend la composition.

import { useMemo, type CSSProperties } from 'react';
import { playerMap, validLineup } from '../core/league';
import { rowsOf } from '../core/formations';
import { levelIn, STYLE_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { leagueName } from '../core/countries';
import { useStore } from '../store';
import { Fold, PlayerChip, useNarrow } from './ds';
import { ClubNumbers, MatchAction, NextMatchHero } from './today';
import { ObjectivesCard } from './hooksUi';
import { StepsCard } from './milestones';
import { OpeningCard } from './unlocks';
import { PeriodCard } from './period';
import { CampCard } from './camp';
import { IntlCard } from './intl';
import { PromisesCard } from './promises';
import { FeedCard } from './feed';
import { Legend, Standings } from './classements';
import { formationName } from '../core/formations';
import { ClubMap } from './clubMap';

/**
 * Un onze de départ, sur un terrain : le tien (écran Club), ou celui du prochain adversaire (écran Composition).
 * Un clic sur un joueur ouvre sa fiche.
 */
export function StartingEleven({ game, clubId, title, toLineup, compact }: { game: Game; clubId: number; title: string; toLineup?: boolean; compact?: boolean }) {
  const goSub = useStore((s) => s.goSub);
  const openSheet = useStore((s) => s.openSheet);
  const club = game.clubs[clubId];
  const pm = useMemo(() => playerMap(game), [game]);
  const on = validLineup(game, club);
  // Un club étranger n'a pas d'effectif en dehors de ses matchs : rien à montrer.
  if (on.length < 11) return null;
  const level = Math.round(on.reduce((s, id, i) => s + (pm.get(id) ? levelIn(pm.get(id)!, club.tactic.formation, i) : 0), 0) / Math.max(1, on.length));
  return (
    <section className={compact ? "card eleven eleven-compact" : "card eleven"} aria-label={title} style={{ "--club-1": club.colors[0], "--club-2": club.colors[1] } as CSSProperties}>
      <div className="card-head">
        <h2>{title}</h2>
        {toLineup && (
          <button type="button" className="btn btn-small" onClick={() => goSub('squad', 'compo')}>
            Composition →
          </button>
        )}
      </div>
      <p className="muted small eleven-line">
        {toLineup ? "" : `${club.name} · `}{formationName(club.tactic.formation)} · {STYLE_LABEL[club.tactic.style]} · niveau moyen <strong>{level}</strong>
      </p>
      {/* Sur téléphone, le terrain attend dans un volet : la ligne du dessus en dit l'essentiel. */}
      <Fold label={toLineup ? 'Voir ton onze' : 'Voir leur onze'}>
        <div className="pitch pitch-view">
          {rowsOf(club.tactic.formation).map((row) => (
            <div className="pitch-row" key={row[0]}>
              {row.map((i) => {
                const p = pm.get(on[i]);
                if (!p) return null;
                return (
                  <PlayerChip key={p.id} p={p} level={Math.round(levelIn(p, club.tactic.formation, i))} onClick={() => openSheet(p.id)} title={`${p.first} ${p.last} : voir sa fiche`} />
                );
              })}
            </div>
          ))}
        </div>
      </Fold>
    </section>
  );
}

export function ClubScreen() {
  const game = useStore((s) => s.game)!;
  const me = game.clubs[game.userClubId];
  const div = me.division;
  const last = game.fixtures[div].filter((f) => f.round === game.round - 1);
  // Sur téléphone, le plan du club mène au classement, aux résultats et à la composition : leurs cartes n'y sont plus.
  const narrow = useNarrow();
  // Pendant le stage, sur téléphone : le stage, les chiffres et le plan du club. Le reste (défis, supporters, objectifs,
  // étapes) revient avec la saison ; le plan y mène toujours.
  const busy = narrow && !!game.camp;

  return (
    <div className="screen screen-club ds-enter">
      {/* Sur téléphone, l'action de l'écran reste en bas, sous le pouce : jouer le match (le stage a ses propres boutons). */}
      {!game.camp && (
        <div className="club-action">
          <MatchAction game={game} />
        </div>
      )}
      {/* Colonne 1 : ce qu'il faut faire maintenant */}
      <div className="col">
        {/* Toujours la même carte en tête : le prochain match, ou le stage qui le précède. Les moments (récompense,
            histoire, réunion, presse) s'ouvrent par-dessus (ui/moment.tsx) ; les décisions vivent dans la cloche. */}
        {game.camp ? <CampCard game={game} /> : <NextMatchHero game={game} />}
        {!game.camp && <IntlCard game={game} />}
        {!game.camp && <PromisesCard game={game} />}
        <OpeningCard game={game} />
        {!busy && <PeriodCard game={game} />}
      </div>

      {/* Colonne 2 : les chiffres du club, et sa division */}
      <div className="col">
        <ClubNumbers game={game} />
        {/* Le plan du club : chaque bâtiment est une porte vers sa page (voir clubMap.tsx). */}
        <ClubMap game={game} />
        {!busy && <FeedCard game={game} />}
        {/* Sur téléphone, le classement et les résultats attendent dans un volet : le chiffre clé « Classement » dit
            déjà la place. */}
        {!narrow && (
        <section className="card">
          <h2>{leagueName(game, div)}</h2>
          <Fold label="Voir le classement">
            <Standings game={game} div={div} compact />
            <Legend div={div} />
          </Fold>
        </section>
        )}
        {!narrow && last.length > 0 && (
          <section className="card">
            <h2>Résultats de la journée {game.round}</h2>
            <Fold label="Voir les résultats">
              <ul className="results">
                {last.map((f) => (
                  <li key={`${f.home}-${f.away}`} className={f.home === me.id || f.away === me.id ? 'is-me' : ''}>
                    <span className="res-home">{game.clubs[f.home].name}</span>
                    <span className="res-score">
                      {f.hg} – {f.ag}
                    </span>
                    <span className="res-away">{game.clubs[f.away].name}</span>
                  </li>
                ))}
              </ul>
            </Fold>
          </section>
        )}
      </div>

      {/* Colonne 3 : l'équipe, ce que la direction attend, et les étapes à portée de main */}
      <div className="col">
        {!narrow && <StartingEleven game={game} clubId={me.id} title="Ton onze" toLineup />}
        {!busy && <ObjectivesCard trust fold />}
        {!busy && <StepsCard game={game} />}
      </div>
    </div>
  );
}
