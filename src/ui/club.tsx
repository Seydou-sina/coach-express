// L'écran Club : le tableau de bord du club. Et le onze de départ sur un terrain, que reprend la composition.

import { useMemo, type CSSProperties } from 'react';
import { playerMap, validLineup } from '../core/league';
import { rowsOf } from '../core/formations';
import { levelIn, STYLE_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { leagueName } from '../core/countries';
import { useStore } from '../store';
import { Fold, PlayerChip } from './ds';
import { ClubNumbers, NextMatchHero, TodoCard } from './today';
import { ObjectivesCard, PressCard, RewardCard, StoryCard } from './hooksUi';
import { StepsCard } from './milestones';
import { OpeningCard } from './unlocks';
import { PeriodCard } from './period';
import { CampCard } from './camp';
import { DeadlineCard } from './deadline';
import { IntlCard } from './intl';
import { PromisesCard } from './promises';
import { MeetingCard } from './president';
import { FeedCard } from './feed';
import { Legend, Standings } from './classements';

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
        {toLineup ? "" : `${club.name} · `}{club.tactic.formation} · {STYLE_LABEL[club.tactic.style]} · niveau moyen <strong>{level}</strong>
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

  return (
    <div className="screen screen-club ds-enter">
      {/* Colonne 1 : ce qu'il faut faire maintenant */}
      <div className="col">
        {game.rewards ? (
          <RewardCard />
        ) : game.story ? (
          <StoryCard />
        ) : game.meeting && game.meeting.picked === undefined ? (
          <MeetingCard game={game} />
        ) : game.camp ? (
          <CampCard game={game} />
        ) : (
          <NextMatchHero game={game} />
        )}
        {!game.rewards && !game.story && game.meeting?.picked !== undefined && <MeetingCard game={game} />}
        {!game.rewards && !game.story && !game.camp && <IntlCard game={game} />}
        {!game.rewards && !game.story && !game.camp && <DeadlineCard game={game} />}
        {!game.rewards && !game.story && !game.camp && <PromisesCard game={game} />}
        {!game.rewards && !game.story && !game.camp && game.press && <PressCard />}
        <OpeningCard game={game} />
        <TodoCard game={game} />
        <PeriodCard game={game} />
      </div>

      {/* Colonne 2 : les chiffres du club, et sa division */}
      <div className="col">
        <ClubNumbers game={game} />
        <FeedCard game={game} />
        {/* Sur téléphone, le classement et les résultats attendent dans un volet : le chiffre clé « Classement » dit
            déjà la place. */}
        <section className="card">
          <h2>{leagueName(game, div)}</h2>
          <Fold label="Voir le classement">
            <Standings game={game} div={div} compact />
            <Legend div={div} />
          </Fold>
        </section>
        {last.length > 0 && (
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
        <StartingEleven game={game} clubId={me.id} title="Ton onze" toLineup />
        <ObjectivesCard trust fold />
        <StepsCard game={game} />
      </div>
    </div>
  );
}
