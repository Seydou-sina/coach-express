import { useMemo, useState, type CSSProperties } from 'react';
import { fmtMoney, seasonPrize } from '../core/economy';
import { availableSquad, form, nextUserMatch, playerMap, seasonOutcome, squadOf, standings, topScorers, validBench, validLineup, type Row as TableRow } from '../core/game';
import { rowsOf } from '../core/formations';
import { RolesPanel } from './roles';
import { autoLineup, BENCH_SIZE, levelIn, ovr, POS_LABEL, STYLE_LABEL } from '../core/ratings';
import { FRESH_LABEL, freshOf, freshState, tiredOnes, TIRED } from '../core/fresh';
import type { Game, Player, Pos } from '../core/types';
import { DIV_NAMES, DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { COUNTRY, countriesOf, divisionCode, slotOf, tierOf, leagueName } from '../core/countries';
import { useStore } from '../store';
import { Crest, FormDots, ordinal, SeasonRating, shortName, StyleDuel, SubTabs, TacticControls } from './bits';
import { Head, Icon, Info, Level, Meter, Note, PlayerChip, PlayerRow, Row, Spark, Stat, Tag } from './ds';
import { ClubNumbers, NextMatchHero, pointsSeries, TodoCard } from './today';
import { EURO_SPOTS, inEuro } from '../core/euro';
import { jobOffers } from '../core/jobs';
import { CupCard, EuroCard, ObjectivesCard, PressCard, RewardCard, StoryCard } from './hooksUi';
import { LineupBoard } from './LineupBoard';
import { ContractsPage, LastCallCard } from './contracts';
import { boardMood, boardVerdict } from '../core/board';
import { moraleOf, moraleWord } from '../core/morale';
import { firedOffer } from '../core/jobs';
import { DevelopmentPage } from './progression';
import { OrdersPage } from './orders';
import { DressingPage } from './dressing';
import { StatsPage } from './stats';
import { NationsCard } from './coach';
import { delegated } from '../core/assistant';
import { DelegateToggle } from './assistant';
import { expiring } from '../core/contracts';
import { WINTER_ROUND } from '../core/hooks';
import { Potential } from './manage';
import { AwardsCard, DivisionAwardsCard, StepsCard } from './milestones';
import { OpeningCard } from './unlocks';
import { SeasonShareCard } from './seasonCard';
import { subOpen } from '../core/unlocks';

// ---------- Classement ----------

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

function Legend({ div: division }: { div: number }) {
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


/**
 * Un onze de départ, sur un terrain : le tien (écran Club), ou celui du prochain adversaire (écran Composition).
 * Un clic sur un joueur ouvre sa fiche.
 */
function StartingEleven({ game, clubId, title, toLineup, compact }: { game: Game; clubId: number; title: string; toLineup?: boolean; compact?: boolean }) {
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
    </section>
  );
}

// ---------- Tableau de bord du club ----------

export function ClubScreen() {
  const game = useStore((s) => s.game)!;
  const me = game.clubs[game.userClubId];
  const div = me.division;
  const last = game.fixtures[div].filter((f) => f.round === game.round - 1);

  return (
    <div className="screen screen-club ds-enter">
      {/* Colonne 1 : ce qu'il faut faire maintenant */}
      <div className="col">
        {game.rewards ? <RewardCard /> : game.story ? <StoryCard /> : <NextMatchHero game={game} />}
        {!game.rewards && !game.story && game.press && <PressCard />}
        <OpeningCard game={game} />
        <TodoCard game={game} />
      </div>

      {/* Colonne 2 : les chiffres du club, et sa division */}
      <div className="col">
        <ClubNumbers game={game} />
        <section className="card">
          <h2>{leagueName(game, div)}</h2>
          <Standings game={game} div={div} compact />
          <Legend div={div} />
        </section>
        {last.length > 0 && (
          <section className="card">
            <h2>Résultats de la journée {game.round}</h2>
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
          </section>
        )}
      </div>

      {/* Colonne 3 : l'équipe, ce que la direction attend, et les étapes à portée de main */}
      <div className="col">
        <StartingEleven game={game} clubId={me.id} title="Ton onze" toLineup />
        <ObjectivesCard trust />
        <StepsCard game={game} />
      </div>
    </div>
  );
}

// ---------- Effectif et composition ----------

/** Ce qu'il faut savoir d'un joueur de l'effectif d'un coup d'œil : la mention la plus importante, ou rien. */
function squadAlert(p: Player): { text: string; tone: 'bad' | 'warn' | 'info' | 'fire'; title?: string } | null {
  if ((p.out ?? 0) > 0) return { text: `blessé · ${p.out} m.`, tone: 'bad' };
  if ((p.banned ?? 0) > 0) return { text: 'suspendu', tone: 'bad' };
  if (p.wantsOut) return { text: 'veut partir', tone: 'bad', title: 'Il demande son transfert : fais-le jouer ou promets-lui du temps de jeu (fiche)' };
  if (freshOf(p) < TIRED) return { text: `${FRESH_LABEL[freshState(freshOf(p))]} · ${Math.round(freshOf(p))} %`, tone: 'warn' };
  if (p.wantsTime) return { text: 'veut jouer', tone: 'warn', title: 'Il réclame du temps de jeu : fais-le jouer ou promets-lui du temps de jeu (fiche)' };
  if ((p.yellows ?? 0) === 2 && !p.banned) return { text: '2 jaunes', tone: 'warn', title: 'Au prochain carton jaune, un match de suspension' };
  if (p.contract === 1) return { text: 'fin de contrat', tone: 'warn', title: 'Dernière année de contrat : à prolonger dans Équipe › Contrats' };
  if (p.retrain) return { text: `→ ${POS_LABEL[p.retrain.to]}`, tone: 'info', title: `Reconversion : encore ${p.retrain.left} journée(s)` };
  if (p.fire) return { text: 'en feu', tone: 'fire' };
  return null;
}

/**
 * Un joueur de l'effectif : son visage, son nom et sa forme ; dessous, la mention qui compte (ou son âge), son
 * potentiel, sa note de la saison ; à droite, sa fraîcheur et son moral en jauges, et son niveau.
 */
function SquadRow({ p, dim, onOpen }: { p: Player; dim?: boolean; onOpen: () => void }) {
  const alert = squadAlert(p);
  const fresh = freshOf(p);
  const morale = moraleOf(p);
  return (
    <PlayerRow
      p={p}
      dim={dim}
      onOpen={onOpen}
      sub={
        <>
          {alert ? (
            <Tag tone={alert.tone} title={alert.title}>
              {alert.text}
            </Tag>
          ) : (
            <>
              <span>{p.age} ans</span>
              <Potential p={p} />
            </>
          )}
          <SeasonRating p={p} />
        </>
      }
      end={
        <>
          <span className="sq-vitals">
            <span title={`Fraîcheur ${Math.round(fresh)}/100 : ${FRESH_LABEL[freshState(fresh)]}`}>
              <Icon name="bolt" />
              <Meter value={fresh} size="thin" tone={freshState(fresh) === 'frais' ? undefined : freshState(fresh) === 'entame' ? 'warn' : 'bad'} label={`Fraîcheur ${Math.round(fresh)} sur 100`} />
            </span>
            <span title={`Moral ${morale}/100 : ${moraleWord(morale).word}`}>
              <Icon name="heart" />
              <Meter value={morale} size="thin" tone={morale >= 60 ? undefined : morale >= 40 ? 'warn' : 'bad'} label={`Moral ${morale} sur 100`} />
            </span>
          </span>
          <Level value={ovr(p)} small />
        </>
      }
    />
  );
}

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];

export function SquadScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.squad) as 'compo' | 'consignes' | 'vestiaire' | 'contrats' | 'progression' | undefined) ?? 'compo';
  const goSub = useStore((s) => s.goSub);
  const ending = expiring(game).length;
  return (
    <div className="subpage">
      <SubTabs
        items={(
          [
            { id: 'compo', label: 'Composition' },
            { id: 'consignes', label: 'Consignes' },
            { id: 'vestiaire', label: 'Vestiaire' },
            { id: 'contrats', label: ending ? `Contrats (${ending} en fin)` : 'Contrats', dot: ending > 0 && game.round >= WINTER_ROUND },
            { id: 'progression', label: 'Progression' },
          ] as { id: typeof tab; label: string; dot?: boolean }[]
        ).filter((x) => subOpen(game, 'squad', x.id) || x.id === tab)}
        value={tab}
        onChange={(id) => goSub('squad', id)}
        label="Équipe"
      />
      {tab === 'compo' && <LineupPage />}
      {tab === 'consignes' && <OrdersPage game={game} />}
      {tab === 'vestiaire' && <DressingPage game={game} />}
      {tab === 'contrats' && <ContractsPage game={game} />}
      {tab === 'progression' && <DevelopmentPage game={game} />}
    </div>
  );
}

function LineupPage() {
  const game = useStore((s) => s.game)!;
  const setTactic = useStore((s) => s.setTactic);
  const setMatchSquad = useStore((s) => s.setMatchSquad);
  const openSheet = useStore((s) => s.openSheet);
  const club = game.clubs[game.userClubId];
  const pm = useMemo(() => playerMap(game), [game]);
  const squad = squadOf(game, club.id);
  const on = validLineup(game, club);
  const bench = validBench(game, club, on);
  const role = (id: number): 'on' | 'bench' | 'reserve' => (on.includes(id) ? 'on' : bench.includes(id) ? 'bench' : 'reserve');
  const reserve = squad.filter((p) => role(p.id) === 'reserve').map((p) => p.id);
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;

  /** Échange deux joueurs entre titulaires, remplaçants et réserve. */
  const swap = (a: number, b: number): void => {
    const nextOn = [...on];
    const nextBench = [...bench];
    const ra = role(a);
    const rb = role(b);
    if (ra === 'on' && rb === 'on') {
      const ia = nextOn.indexOf(a);
      const ib = nextOn.indexOf(b);
      [nextOn[ia], nextOn[ib]] = [nextOn[ib], nextOn[ia]];
    } else if (ra === 'on' || rb === 'on') {
      const [starter, other] = ra === 'on' ? [a, b] : [b, a];
      nextOn[nextOn.indexOf(starter)] = other;
      // Le titulaire prend la place de son remplaçant sur le banc, ou part en réserve.
      if (role(other) === 'bench') nextBench[nextBench.indexOf(other)] = starter;
    } else {
      const [sub, res] = ra === 'bench' ? [a, b] : [b, a];
      nextBench[nextBench.indexOf(sub)] = res;
    }
    setMatchSquad(nextOn, nextBench);
  };

  // Les titulaires fatigués, et le onze qui les ferait souffler (un clic).
  const worn = tiredOnes(on.map((id) => pm.get(id)).filter((p): p is NonNullable<typeof p> => !!p));
  const rotate = (): void => setMatchSquad(autoLineup(availableSquad(game, club.id), club.tactic.formation, undefined, true), []);

  const ROLE_TITLE = { on: 'Titulaires', bench: 'Remplaçants', reserve: 'Réserve' } as const;

  return (
    <div className="screen screen-squad">
      <div className="col">
      <section className="card">
        <h2>Tactique</h2>
        <TacticControls value={club.tactic} onChange={setTactic} assistant={delegated(game, 'tactic')} />
        {opp && <StyleDuel mine={club.tactic.style} theirs={opp.tactic.style} />}
        <DelegateToggle game={game} task="tactic" label="Laisser l'adjoint régler la tactique avant chaque match" />
        <Info label="Le duel des styles">
          <p>Le pressing étouffe la possession, la possession use la contre-attaque, la contre-attaque punit le pressing.</p>
          <p>Pressing, défense, largeur, jeu de passes, capitaine et tireur : onglet Consignes.</p>
        </Info>
      </section>
      {opp && <StartingEleven game={game} clubId={opp.id} title="Leur onze probable" compact />}
      </div>

      <div className="col">
      <section className="card">
        <div className="card-head">
          <h2>Composition</h2>
          {!delegated(game, 'lineup') && (
            <button type="button" className="btn btn-small" onClick={() => setMatchSquad([], [])}>
              Meilleur onze et meilleur banc
            </button>
          )}
        </div>
        <DelegateToggle game={game} task="lineup" label="Laisser l'adjoint composer l'équipe avant chaque match" />
        {worn.length > 0 && !delegated(game, 'lineup') && (
          <div className="sq-alert" role="status">
            <Note tone="warn" icon="bolt">
              <strong>{worn.length > 1 ? `${worn.length} titulaires fatigués` : 'Un titulaire fatigué'}</strong> :{' '}
              {worn.map((p) => `${shortName(p)} (${Math.round(freshOf(p))} %)`).join(', ')}. Moins d'énergie, plus de risque de blessure.
            </Note>
            <button type="button" className="btn btn-small" onClick={rotate}>
              Faire tourner : le onze le plus en forme
            </button>
          </div>
        )}
        <Info label="La barre, la flèche">
          <p>
            La barre sous chaque joueur est sa <strong>fraîcheur</strong> : un match l'entame (environ 20 points pour 90 minutes), une semaine de repos en
            rend la moitié. Les joueurs de plus de 28 ans récupèrent moins vite.
          </p>
          <p>
            La flèche à côté du niveau est sa <strong>forme du moment</strong>, tirée de ses cinq derniers matchs : ▲ en confiance, ▼ en doute, jusqu'à 2
            points de niveau en plus ou en moins.
          </p>
        </Info>
        <LineupBoard
          formation={club.tactic.formation}
          on={on}
          bench={bench}
          reserve={reserve}
          pm={pm}
          onSwap={swap}
          benchTitle={`Remplaçants (${bench.length} sur ${BENCH_SIZE})`}
          readOnly={delegated(game, 'lineup')}
        />
      </section>
      <RolesPanel tactic={club.tactic} on={on} pm={pm} onChange={setTactic} />
      </div>

      <div className="col">
      <section className="card fill">
        <div className="card-head">
          <h2>Effectif ({squad.length} joueurs)</h2>
        </div>
        {(['on', 'bench', 'reserve'] as const).map((r) => {
          const list = squad.filter((p) => role(p.id) === r).sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
          if (list.length === 0) return null;
          return (
            <div key={r} className="sq-group">
              <h3>
                {ROLE_TITLE[r]} <span>{list.length}</span>
              </h3>
              <ul className="ds-list">
                {list.map((p) => (
                  <li key={p.id}>
                    <SquadRow p={p} dim={r === 'reserve'} onOpen={() => openSheet(p.id)} />
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
      </div>
    </div>
  );
}

// ---------- Calendrier ----------

export function FixturesScreen() {
  const game = useStore((s) => s.game)!;
  const me = game.userClubId;
  const div = game.clubs[me].division;
  const mine = game.fixtures[div].filter((f) => f.home === me || f.away === me).sort((a, b) => a.round - b.round);
  const tab = (useStore((s) => s.sub.fixtures) as 'championnat' | 'coupe' | 'europe' | undefined) ?? 'championnat';
  const goSub = useStore((s) => s.goSub);
  const items: { id: 'championnat' | 'coupe' | 'europe'; label: string; dot?: boolean }[] = [
    { id: 'championnat', label: 'Championnat' },
    { id: 'coupe', label: 'Coupe' },
    { id: 'europe', label: "Coupe d'Europe", dot: inEuro(game) },
  ];
  const table = standings(game, div);
  const pos = table.findIndex((r) => r.clubId === me) + 1;
  const row = table[pos - 1];
  const points = pointsSeries(game, me);

  return (
    <div className="subpage">
    <SubTabs items={items} value={tab} onChange={(id) => goSub('fixtures', id)} label="Calendrier" />
    {tab === 'coupe' && (
      <div className="screen screen-one">
        <CupCard />
      </div>
    )}
    {tab === 'europe' && (
      <div className="screen screen-one">
        <EuroCard />
      </div>
    )}
    {tab === 'championnat' && (
    <div className="screen screen-fixtures">
    <div className="col">
    <section className="card fill">
      <Head title={`Championnat · saison ${game.season}`}>
        <Tag>{ROUNDS - row.p} à jouer</Tag>
      </Head>
      <ol className="ds-list fixture-list">
        {mine.map((f) => {
          const home = f.home === me;
          const opp = game.clubs[home ? f.away : f.home];
          const played = f.hg !== null && f.ag !== null;
          const gf = home ? f.hg : f.ag;
          const ga = home ? f.ag : f.hg;
          const res = !played ? '' : gf! > ga! ? 'V' : gf! < ga! ? 'D' : 'N';
          const next = f.round === game.round;
          return (
            <li key={f.round} className={next ? 'is-next' : played ? 'is-played' : undefined}>
              <Row
                lead={<Crest club={opp} size={30} />}
                title={opp.name}
                sub={
                  <>
                    Journée {f.round + 1} · {home ? 'à domicile' : "à l'extérieur"}
                    {opp.id === game.rivalId ? ' · derby' : ''}
                  </>
                }
                end={
                  played ? (
                    <span className="fx-result">
                      <strong>
                        {gf} – {ga}
                      </strong>
                      <span className={`form-dot form-${res}`}>{res}</span>
                    </span>
                  ) : next ? (
                    <Tag tone="warn" solid>
                      prochain match
                    </Tag>
                  ) : (
                    <Icon name={home ? 'home' : 'away'} className="fx-where-icon" />
                  )
                }
              />
            </li>
          );
        })}
      </ol>
    </section>
    </div>
    <div className="col">
      <section className="card ds-section">
        <Head title="Ta saison" />
        <div className="ds-stats">
          <Stat label="Place" icon="chart" value={ordinal(pos)} note={leagueName(game, div)}>
            {points.length > 2 && <Spark values={points} label={`Les points du club, journée après journée : ${row.pts} aujourd'hui`} />}
          </Stat>
          <Stat label="Points" icon="star" value={row.pts} note={`en ${row.p} match${row.p > 1 ? 's' : ''}`} />
          <Stat label="Bilan" icon="whistle" value={`${row.w}-${row.d}-${row.l}`} note="victoires, nuls, défaites" />
          <Stat label="Buts" icon="ball" value={`${row.gf}-${row.ga}`} note="marqués, encaissés" />
        </div>
      </section>
      <section className="card">
        <Head title={leagueName(game, div)} />
        <Standings game={game} div={div} compact />
        <Legend div={div} />
      </section>
    </div>
    </div>
    )}
    </div>
  );
}

// ---------- Fin de saison ----------

const OUTCOME_TEXT = {
  champion: { title: 'Champion !', text: 'Tu termines à la première place. Le trophée est à toi.', cls: 'banner-good' },
  promu: { title: 'Montée !', text: 'Tu accèdes à la division supérieure.', cls: 'banner-good' },
  maintenu: { title: 'Saison terminée', text: 'Tu restes dans la même division. La montée sera pour la prochaine.', cls: '' },
  relegue: { title: 'Descente', text: 'Tu descends d’une division. À toi de remonter tout de suite.', cls: 'banner-bad' },
} as const;

export function SeasonEnd() {
  const game = useStore((s) => s.game)!;
  const nextSeason = useStore((s) => s.nextSeason);
  const out = seasonOutcome(game);
  const o = OUTCOME_TEXT[out.outcome];
  const div = game.clubs[game.userClubId].division;
  const best = squadOf(game, game.userClubId).sort((a, b) => b.goals - a.goals)[0];
  const goesUp = out.outcome === 'promu' || (out.outcome === 'champion' && div > 0);
  const verdict = boardVerdict(game, out.outcome);
  const fired = verdict.fired ? firedOffer(game) : undefined;
  const offers = verdict.fired ? (fired ? [fired] : []) : jobOffers(game);
  const accept = (clubId: number): void => {
    const club = game.clubs[clubId];
    if (window.confirm(`Quitter ${game.clubs[game.userClubId].name} pour prendre les rênes de ${club.name} ? Ta caisse, tes installations, ton staff et ton effectif resteront ici ; tes trophées te suivent.`)) {
      nextSeason(clubId);
    }
  };

  return (
    <div className="shell">
    <main className="main">
    <div className="screen screen-season">
      <div className="col">
      <section className={`card ds-hero season-hero is-${out.outcome}`}>
        <p className="ds-hero-kicker">
          <span>Fin de la saison {game.season}</span>
          <span>{leagueName(game, div)}</span>
        </p>
        <div className="season-verdict">
          <Crest club={game.clubs[game.userClubId]} size={64} />
          <h1>{o.title}</h1>
          <p>
            {o.text}
            {out.outcome === 'champion' && goesUp ? ' Tu montes aussi en division supérieure.' : ''}
          </p>
        </div>
        <div className="ds-stats season-stats">
          <Stat label="Place" icon="chart" value={ordinal(out.position)} note={leagueName(game, div)} />
          <Stat label="Points" icon="star" value={out.points} />
          <Stat label="Prime" icon="euro" value={`+${fmtMoney(seasonPrize(game, out.position))}`} tone="good" note="de classement" />
          <Stat
            label="Direction"
            icon="users"
            value={`${verdict.trust}/100`}
            tone={verdict.fired ? 'bad' : verdict.trust >= 60 ? 'good' : 'warn'}
            note={verdict.fired ? 'tu es remercié' : boardMood(verdict.trust).word}
          />
        </div>
        {out.division === 0 && out.position <= EURO_SPOTS && (
          <Note tone="good" icon="star">
            Qualifié pour la Coupe d'Europe la saison prochaine !
          </Note>
        )}
        {verdict.fired && (
          <Note tone="bad" icon="alert">
            La direction te remercie : sa confiance tombe à {verdict.trust}/100.
            {fired ? ` Tu rebondis à ${game.clubs[fired.clubId].name}, qui cherche un entraîneur.` : ''}
          </Note>
        )}
        {best && best.goals > 0 && (
          <PlayerRow
            p={best}
            full
            sub={<span>meilleur buteur du club</span>}
            end={
              <span className="rank-value">
                <strong>{best.goals}</strong>
                <small>buts</small>
              </span>
            }
          />
        )}
        <div className="ds-cta">
        <button
          type="button"
          className="btn btn-primary btn-big"
          onClick={() => (verdict.fired && fired ? nextSeason(fired.clubId) : nextSeason())}
        >
          {verdict.fired
            ? fired
              ? `Rejoindre ${game.clubs[fired.clubId].name} pour la saison ${game.season + 1}`
              : `Lancer la saison ${game.season + 1}`
            : offers.length > 0
              ? `Rester et lancer la saison ${game.season + 1}`
              : `Lancer la saison ${game.season + 1}`}
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => document.getElementById('partage')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          Partager ta saison en une image ↓
        </button>
        </div>
      </section>
      {/* Sur téléphone, la cérémonie vient juste sous le bandeau (sur grand écran : colonne du milieu). */}
      <div className="only-phone">
        <AwardsCard game={game} />
      </div>
      <LastCallCard game={game} />
      <SeasonShareCard game={game} />
      </div>
      <div className="col">
      <div className="only-wide">
        <AwardsCard game={game} />
      </div>
      <section className="card">
        <Head title="Classement final">
          <Tag tone={out.outcome === 'relegue' ? 'bad' : out.outcome === 'maintenu' ? undefined : 'good'}>{ordinal(out.position)}</Tag>
        </Head>
        <Standings game={game} div={div} />
        <Legend div={div} />
      </section>
      <ObjectivesCard title="Bilan des objectifs" />
      </div>
      <div className="col">
      <DivisionAwardsCard game={game} />
      <NationsCard game={game} />
      {offers.length > 0 && (
        <section className="card ds-section offers">
          <Head title="Propositions d'emploi">
            <Tag tone="warn">{offers.length}</Tag>
          </Head>
          <ul className="ds-list jobs">
            {offers.map((o) => (
              <li key={o.clubId} className="job">
                <Row
                  className="career-row"
                  lead={<Crest club={game.clubs[o.clubId]} size={40} />}
                  title={game.clubs[o.clubId].name}
                  wrap
                  sub={`${o.title} · ${leagueName(game, o.nextDivision)}${o.country ? ` · ${o.country}` : ''} la saison prochaine · onze de niveau ${Math.round(o.level)}`}
                />
                <p className="job-text">{o.text}</p>
                <button type="button" className="btn btn-small" onClick={() => accept(o.clubId)}>
                  Accepter l'offre de {game.clubs[o.clubId].short}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </div>
    </main>
    </div>
  );
}
