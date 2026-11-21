// Classements › Statistiques : les chiffres de ton équipe sur la saison (avec les buts attendus),
// ceux de tes joueurs, et les meilleurs passeurs de la division.

import { useState } from 'react';
import { squadOf } from '../core/game';
import { POS_LABEL } from '../core/ratings';
import { finishingWord } from '../core/stats';
import type { Game, Player } from '../core/types';
import { DIV_NAMES } from '../core/world';
import { useStore } from '../store';
import { Crest, SeasonRating } from './bits';

const n1 = (x: number): string => x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
type Sort = 'goals' | 'assists' | 'xg' | 'shots' | 'rating';
const SORTS: [Sort, string][] = [
  ['goals', 'Buts'],
  ['assists', 'Passes déc.'],
  ['xg', 'xG'],
  ['shots', 'Tirs'],
  ['rating', 'Note'],
];
const value = (p: Player, s: Sort): number =>
  s === 'goals' ? p.goals : s === 'assists' ? (p.assists ?? 0) : s === 'xg' ? (p.xg ?? 0) : s === 'shots' ? (p.shots ?? 0) : p.rn ? (p.rsum ?? 0) / p.rn : 0;

export function StatsPage({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const [sort, setSort] = useState<Sort>('goals');
  const t = game.teamStats && game.teamStats.season === game.season ? game.teamStats : null;
  const me = game.userClubId;
  const div = game.clubs[me].division;
  const players = squadOf(game, me)
    .filter((p) => p.apps > 0)
    .sort((a, b) => value(b, sort) - value(a, sort) || b.apps - a.apps);
  const passers = game.players
    .filter((p) => game.clubs[p.clubId]?.division === div && (p.assists ?? 0) > 0)
    .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0))
    .slice(0, 8);

  return (
    <div className="screen screen-stats">
      <div className="col">
        <section className="card">
          <h2>Ton équipe cette saison</h2>
          {!t ? (
            <p className="muted">Les chiffres apparaîtront après ton premier match.</p>
          ) : (
            <>
              <dl className="ledger">
                <div>
                  <dt>Matchs (championnat et coupes)</dt>
                  <dd>{t.played}</dd>
                </div>
                <div>
                  <dt>Buts marqués · buts attendus (xG)</dt>
                  <dd>
                    {t.gf} · {n1(t.xgf)}
                  </dd>
                </div>
                <div>
                  <dt>Buts encaissés · xG contre</dt>
                  <dd>
                    {t.ga} · {n1(t.xga)}
                  </dd>
                </div>
                <div>
                  <dt>Tirs par match (pour · contre)</dt>
                  <dd>
                    {n1(t.shots / t.played)} · {n1(t.shotsAgainst / t.played)}
                  </dd>
                </div>
                <div>
                  <dt>Possession moyenne</dt>
                  <dd>{Math.round((100 * t.possession) / t.played)} %</dd>
                </div>
              </dl>
              <p className="muted small">{finishingWord(t.gf, t.xgf)}</p>
              <p className="muted small">
                {t.ga - t.xga <= -3
                  ? 'En défense, tu encaisses moins que les occasions adverses ne le laissaient craindre : bravo au gardien.'
                  : t.ga - t.xga >= 3
                    ? 'En défense, tu encaisses plus que les occasions adverses ne le promettaient : le gardien est-il au niveau ?'
                    : 'En défense, tu encaisses à peu près ce que les occasions adverses promettaient.'}
              </p>
            </>
          )}
          <details className="more">
            <summary>Les buts attendus (xG), c'est quoi ?</summary>
            <p>
              Chaque tir a une chance de finir au fond, selon l'occasion : environ 3 % pour une frappe lointaine, 10 % pour une occasion,
              30 % pour une grosse occasion, 80 % pour un penalty. Les buts attendus additionnent ces chances : ils disent combien de buts
              une équipe « aurait dû » marquer, sans compter le talent du tireur ni celui du gardien.
            </p>
          </details>
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <div className="card-head">
            <h2>Tes joueurs</h2>
            <div className="tabs" role="group" aria-label="Trier par">
              {SORTS.map(([id, label]) => (
                <button key={id} type="button" className={id === sort ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={id === sort} onClick={() => setSort(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          {players.length === 0 ? (
            <p className="muted">Aucun match joué cette saison.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Joueur</th>
                    <th scope="col" className="num" title="Matchs joués">MJ</th>
                    <th scope="col" className="num">Buts</th>
                    <th scope="col" className="num" title="Passes décisives">PD</th>
                    <th scope="col" className="num">Tirs</th>
                    <th scope="col" className="num" title="Buts attendus">xG</th>
                    <th scope="col" className="num" title="Arrêts (gardiens)">Arr.</th>
                    <th scope="col" className="num">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr key={p.id}>
                      <td className="name-td">
                        <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                          {p.pos}
                        </span>{' '}
                        <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                          {p.first[0]}. {p.last}
                        </button>
                      </td>
                      <td className="num">{p.apps}</td>
                      <td className="num pts">{p.goals}</td>
                      <td className="num">{p.assists ?? 0}</td>
                      <td className="num">{p.shots ?? 0}</td>
                      <td className="num">{n1(p.xg ?? 0)}</td>
                      <td className="num">{p.pos === 'G' ? (p.saves ?? 0) : <span className="muted">–</span>}</td>
                      <td className="num">
                        <SeasonRating p={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <h2>Meilleurs passeurs · {DIV_NAMES[div]}</h2>
          {passers.length === 0 ? (
            <p className="muted">Les passeurs apparaîtront après la première journée.</p>
          ) : (
            <ol className="scorers scorers-rank">
              {passers.map((p) => (
                <li key={p.id} className={p.clubId === me ? 'is-me' : ''}>
                  <span className="scorer-name">
                    <Crest club={game.clubs[p.clubId]} size={18} /> {p.first[0]}. {p.last} <span className="muted">· {game.clubs[p.clubId].short}</span>
                  </span>
                  <strong>{p.assists}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
