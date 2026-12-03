// Classements › Statistiques : les chiffres de ton équipe sur la saison (avec les buts attendus), en chiffres clés et en
// duels ; ceux de tes joueurs, dans un tableau qu'on trie ; et les meilleurs passeurs de la division, avec leur visage.

import { useState } from 'react';
import { squadOf } from '../core/league';
import { POS_LABEL } from '../core/ratings';
import { finishingWord } from '../core/stats';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { Crest, SeasonRating } from './bits';
import { Duel, Head, Info, Note, PlayerRow, Stat } from './ds';
import { leagueName } from '../core/countries';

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
  const club = game.clubs[me];
  const div = club.division;
  const players = squadOf(game, me)
    .filter((p) => p.apps > 0)
    .sort((a, b) => value(b, sort) - value(a, sort) || b.apps - a.apps);
  const passers = game.players
    .filter((p) => game.clubs[p.clubId]?.division === div && (p.assists ?? 0) > 0)
    .sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0))
    .slice(0, 8);
  // Les duels : ton équipe à ses couleurs, ses adversaires en gris.
  const colors: [string, string] = [club.colors[0], 'var(--c-text-3)'];
  const defense = t ? t.ga - t.xga : 0;

  return (
    <div className="screen screen-stats">
      <div className="col">
        <section className="card ds-section">
          <Head title="Ton équipe cette saison" />
          {!t ? (
            <Note icon="chart">Les chiffres apparaîtront après ton premier match.</Note>
          ) : (
            <>
              <div className="ds-stats">
                <Stat label="Matchs" icon="calendar" value={t.played} note="championnat et coupes" />
                <Stat label="Buts" icon="ball" value={t.gf} note={`${n1(t.xgf)} attendus (xG)`} tone={t.gf - t.xgf >= 3 ? 'good' : t.gf - t.xgf <= -3 ? 'bad' : undefined} />
                <Stat label="Encaissés" icon="alert" value={t.ga} note={`${n1(t.xga)} attendus (xG)`} tone={defense <= -3 ? 'good' : defense >= 3 ? 'bad' : undefined} />
                <Stat label="Possession" icon="target" value={`${Math.round((100 * t.possession) / t.played)} %`} note="en moyenne" />
              </div>
              <div className="stats-duels">
                <Duel label="Tirs par match" left={t.shots / t.played} right={t.shotsAgainst / t.played} format={n1} colors={colors} />
                <Duel label="Buts attendus (xG)" left={t.xgf} right={t.xga} format={n1} colors={colors} />
                <Duel label="Buts" left={t.gf} right={t.ga} colors={colors} />
                <p className="stats-duels-key">
                  <span>{club.name}</span>
                  <span>Adversaires</span>
                </p>
              </div>
              <Note tone={t.gf - t.xgf >= 3 ? 'good' : t.gf - t.xgf <= -3 ? 'warn' : undefined} icon="ball">
                {finishingWord(t.gf, t.xgf)}
              </Note>
              <Note tone={defense <= -3 ? 'good' : defense >= 3 ? 'warn' : undefined} icon="medic">
                {defense <= -3
                  ? 'En défense, tu encaisses moins que les occasions adverses ne le laissaient craindre : bravo au gardien.'
                  : defense >= 3
                    ? 'En défense, tu encaisses plus que les occasions adverses ne le promettaient : le gardien est-il au niveau ?'
                    : 'En défense, tu encaisses à peu près ce que les occasions adverses promettaient.'}
              </Note>
            </>
          )}
          <Info label="Les buts attendus (xG), c'est quoi ?">
            <p>
              Chaque tir a une chance de finir au fond, selon l'occasion : environ 3 % pour une frappe lointaine, 10 % pour une occasion, 30 % pour une grosse
              occasion, 80 % pour un penalty. Les buts attendus additionnent ces chances : ils disent combien de buts une équipe « aurait dû » marquer, sans
              compter le talent du tireur ni celui du gardien.
            </p>
          </Info>
        </section>
      </div>

      <div className="col">
        <section className="card fill">
          <Head title="Tes joueurs">
            <div className="sort-picker" role="group" aria-label="Trier par">
              {SORTS.map(([id, label]) => (
                <button key={id} type="button" className={id === sort ? 'is-on' : undefined} aria-pressed={id === sort} onClick={() => setSort(id)}>
                  {label}
                </button>
              ))}
            </div>
          </Head>
          {players.length === 0 ? (
            <Note icon="chart">Aucun match joué cette saison.</Note>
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
          <Head title={`Meilleurs passeurs · ${leagueName(game, div)}`} />
          {passers.length === 0 ? (
            <Note icon="users">Les passeurs apparaîtront après la première journée.</Note>
          ) : (
            <ol className="ds-list rank-list">
              {passers.map((p, i) => (
                <li key={p.id} className={p.clubId === me ? 'is-me' : undefined}>
                  <span className="rank-num">{i + 1}</span>
                  <PlayerRow
                    p={p}
                    onOpen={() => openSheet(p.id)}
                    sub={
                      <>
                        <Crest club={game.clubs[p.clubId]} size={16} /> <span>{game.clubs[p.clubId].name}</span>
                      </>
                    }
                    end={
                      <span className="rank-value">
                        <strong>{p.assists}</strong>
                        <small>passe{(p.assists ?? 0) > 1 ? 's' : ''}</small>
                      </span>
                    }
                  />
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
