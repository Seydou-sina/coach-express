// L'écran Classements (classement, buteurs et notes, statistiques), et ce qu'il prête aux autres écrans : le classement
// d'une division avec sa légende, et les choix de la division et du pays.

import { useState } from 'react';
import { form, squadOf, standings, topScorers, type Row as TableRow } from '../core/league';
import { POS_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { DIV_NAMES, DIVISIONS, MOVES } from '../core/world';
import { COUNTRY, countriesOf, divisionCode, slotOf, tierOf, leagueName } from '../core/countries';
import { useStore } from '../store';
import { Crest, FormDots, ordinal, SeasonRating, SubTabs } from './bits';
import { Head, Info, Note, PlayerRow, Stat } from './ds';
import { StatsPage } from './stats';

function zoneOf(division: number, pos: number, size: number): string {
  // La division (de 1 à 4), quel que soit le pays (voir countries.ts).
  const div = tierOf(division);
  if (pos === 1) return 'zone-champ';
  if (div > 0 && pos <= MOVES) return 'zone-up';
  if (div < DIVISIONS - 1 && pos > size - MOVES) return 'zone-down';
  return '';
}

export function Standings({ game, div, compact }: { game: Game; div: number; compact?: boolean }) {
  const table = standings(game, div);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" className="num">#</th>
            <th scope="col">Club</th>
            <th scope="col" className="num" title="Matchs joués">J</th>
            {!compact && <th scope="col" className="num wide" title="Victoires">V</th>}
            {!compact && <th scope="col" className="num wide" title="Nuls">N</th>}
            {!compact && <th scope="col" className="num wide" title="Défaites">D</th>}
            {!compact && <th scope="col" className="num wide" title="Buts marqués">BP</th>}
            {!compact && <th scope="col" className="num wide" title="Buts encaissés">BC</th>}
            <th scope="col" className="num" title="Différence de buts">Diff</th>
            <th scope="col" className="num">Pts</th>
            {!compact && <th scope="col" className="wide form-th" title="Les 5 derniers matchs, du plus ancien au plus récent">Forme</th>}
          </tr>
        </thead>
        <tbody>
          {table.map((r: TableRow, i) => {
            const club = game.clubs[r.clubId];
            const diff = r.gf - r.ga;
            return (
              <tr key={r.clubId} className={`${zoneOf(div, i + 1, table.length)}${r.clubId === game.userClubId ? ' is-me' : ''}`}>
                <td className="num rank">{i + 1}</td>
                <td className="club-td">
                  <span className="club-cell">
                    <Crest club={club} size={20} />
                    <span className="club-name">{club.name}</span>
                  </span>
                </td>
                <td className="num">{r.p}</td>
                {!compact && <td className="num wide">{r.w}</td>}
                {!compact && <td className="num wide">{r.d}</td>}
                {!compact && <td className="num wide">{r.l}</td>}
                {!compact && <td className="num wide">{r.gf}</td>}
                {!compact && <td className="num wide">{r.ga}</td>}
                <td className="num">{diff > 0 ? `+${diff}` : diff}</td>
                <td className="num pts">{r.pts}</td>
                {!compact && (
                  <td className="wide form-td">
                    <FormDots letters={form(game, r.clubId)} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Legend({ div: division }: { div: number }) {
  const div = tierOf(division);
  return (
    <p className="legend">
      <span className="key key-champ" /> Champion
      {div > 0 && (
        <>
          <span className="key key-up" /> Montée
        </>
      )}
      {div < DIVISIONS - 1 && (
        <>
          <span className="key key-down" /> Descente
        </>
      )}
    </p>
  );
}

export function TableScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.table) as 'classement' | 'buteurs' | 'stats' | undefined) ?? 'classement';
  const goSub = useStore((s) => s.goSub);
  const openSheet = useStore((s) => s.openSheet);
  const [div, setDiv] = useState(game.clubs[game.userClubId].division);
  const me = game.userClubId;
  const scorers = topScorers(game, div, 10);
  const best = game.players
    .filter((p) => game.clubs[p.clubId]?.division === div && (p.rn ?? 0) >= Math.max(1, Math.floor(game.round / 3)))
    .sort((a, b) => (b.rsum ?? 0) / (b.rn ?? 1) - (a.rsum ?? 0) / (a.rn ?? 1))
    .slice(0, 10);
  const mine = squadOf(game, me)
    .filter((p) => p.goals > 0)
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 10);
  const divTabs = <DivPicker div={div} onChange={setDiv} />;
  const table = standings(game, game.clubs[me].division);
  const myRow = table.findIndex((r) => r.clubId === me);
  const mineRow = table[myRow];
  return (
    <div className="subpage">
      <SubTabs
        items={[
          { id: 'classement', label: 'Classement' },
          { id: 'buteurs', label: 'Buteurs et notes' },
          { id: 'stats', label: 'Statistiques' },
        ]}
        value={tab}
        onChange={(id) => goSub('table', id)}
        label="Classements"
      />
      {tab === 'classement' && (
        <div className="screen screen-table">
          <section className="card ds-section">
            <Head title="Classement">{divTabs}</Head>
            <CountryPicker game={game} div={div} onChange={setDiv} />
            {div === game.clubs[me].division && mineRow && (
              <div className="ds-stats table-me">
                <Stat label="Ta place" icon="chart" value={ordinal(myRow + 1)} tone={zoneTone(div, myRow + 1, table.length)} note={zoneWord(div, myRow + 1, table.length)} />
                <Stat label="Points" icon="star" value={mineRow.pts} note={`${mineRow.w} V · ${mineRow.d} N · ${mineRow.l} D`} />
                <Stat label="Buts" icon="ball" value={`${mineRow.gf - mineRow.ga > 0 ? '+' : ''}${mineRow.gf - mineRow.ga}`} note={`${mineRow.gf} pour, ${mineRow.ga} contre`} />
                <Stat label="Forme" icon="bolt" value={<FormDots letters={form(game, me).slice(-5)} />} note="les 5 derniers matchs" />
              </div>
            )}
            <Standings game={game} div={div} />
            <Legend div={div} />
          </section>
        </div>
      )}
      {tab === 'stats' && <StatsPage game={game} />}
      {tab === 'buteurs' && (
        <div className="screen screen-three">
          <div className="col">
            <section className="card fill">
              <Head title="Buteurs">{divTabs}</Head>
              <CountryPicker game={game} div={div} onChange={setDiv} />
              {scorers.length === 0 ? (
                <Note icon="ball">Les buteurs apparaîtront après la première journée.</Note>
              ) : (
                <ol className="ds-list rank-list">
                  {scorers.map((p, i) => (
                    <li key={p.id} className={p.clubId === me ? 'is-me' : undefined}>
                      <span className="rank-num">{i + 1}</span>
                      <PlayerRow
                        p={p}
                        full
                        onOpen={() => openSheet(p.id)}
                        sub={
                          <>
                            <Crest club={game.clubs[p.clubId]} size={16} /> <span>{game.clubs[p.clubId].name}</span>
                          </>
                        }
                        end={
                          <span className="rank-value">
                            <strong>{p.goals}</strong>
                            <small>but{p.goals > 1 ? 's' : ''}</small>
                          </span>
                        }
                      />
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          <div className="col">
            <section className="card fill">
              <Head title={`Meilleures notes · ${leagueName(game, div)}`} />
              {best.length === 0 ? (
                <Note icon="star">Les notes apparaîtront après la première journée.</Note>
              ) : (
                <ol className="ds-list rank-list">
                  {best.map((p, i) => (
                    <li key={p.id} className={p.clubId === me ? 'is-me' : undefined}>
                      <span className="rank-num">{i + 1}</span>
                      <PlayerRow
                        p={p}
                        onOpen={() => openSheet(p.id)}
                        sub={
                          <>
                            <Crest club={game.clubs[p.clubId]} size={16} /> <span>{POS_LABEL[p.pos]}</span>
                          </>
                        }
                        end={
                          <span className="rank-value">
                            <SeasonRating p={p} />
                            <small>{p.rn} match{(p.rn ?? 0) > 1 ? 's' : ''}</small>
                          </span>
                        }
                      />
                    </li>
                  ))}
                </ol>
              )}
              <Info label="Comment lire les notes">
                <p>La note moyenne de la saison, sur 10 ; l'étoile dit combien de fois le joueur a été homme du match. Il faut avoir joué assez de matchs pour y figurer.</p>
              </Info>
            </section>
          </div>
          <div className="col">
            <section className="card fill">
              <Head title="Tes buteurs cette saison" />
              {mine.length === 0 ? (
                <Note icon="ball">Personne n'a encore marqué pour ton club cette saison.</Note>
              ) : (
                <ol className="ds-list rank-list">
                  {mine.map((p, i) => (
                    <li key={p.id}>
                      <span className="rank-num">{i + 1}</span>
                      <PlayerRow
                        p={p}
                        full
                        onOpen={() => openSheet(p.id)}
                        sub={<span>{POS_LABEL[p.pos]}</span>}
                        end={
                          <span className="rank-value">
                            <strong>{p.goals}</strong>
                            <small>but{p.goals > 1 ? 's' : ''}</small>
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
      )}
    </div>
  );
}

/** Le choix de la division : quatre boutons courts, le nom entier pour les lecteurs d'écran. */
export function DivPicker({ div, onChange }: { div: number; onChange: (d: number) => void }) {
  // La division (de 1 à 4) du pays déjà choisi (voir CountryPicker).
  const slot = Math.max(0, slotOf(div));
  const tier = tierOf(div);
  return (
    <div className="div-picker" role="group" aria-label="Division">
      {DIV_NAMES.map((n, d) => (
        <button key={n} type="button" className={d === tier ? 'is-on' : undefined} aria-pressed={d === tier} aria-label={n} title={n} onClick={() => onChange(divisionCode(slot, d))}>
          D{d + 1}
        </button>
      ))}
    </div>
  );
}

/** Le pays dont on regarde le championnat (voir countries.ts), quand le monde en compte plusieurs. */
export function CountryPicker({ game, div, onChange }: { game: Game; div: number; onChange: (d: number) => void }) {
  if (!game.abroad) return null;
  const slot = Math.max(0, slotOf(div));
  return (
    <div className="div-picker country-picker" role="group" aria-label="Pays">
      {countriesOf(game).map((c, s) => (
        <button key={c} type="button" className={s === slot ? 'is-on' : undefined} aria-pressed={s === slot} onClick={() => onChange(divisionCode(s, tierOf(div)))}>
          {COUNTRY[c].name}
        </button>
      ))}
    </div>
  );
}

/** Ce que vaut une place : titre, montée, descente, ou ventre mou. */
function zoneWord(division: number, pos: number, size: number): string {
  const div = tierOf(division);
  if (pos === 1) return 'en tête';
  if (div > 0 && pos <= MOVES) return 'place de montée';
  if (div < DIVISIONS - 1 && pos > size - MOVES) return 'place de descente';
  return 'milieu de tableau';
}
const zoneTone = (division: number, pos: number, size: number): 'good' | 'bad' | undefined => {
  const div = tierOf(division);
  return pos === 1 || (div > 0 && pos <= MOVES) ? 'good' : div < DIVISIONS - 1 && pos > size - MOVES ? 'bad' : undefined;
};
