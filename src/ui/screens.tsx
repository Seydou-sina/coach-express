import { useMemo, useState, type CSSProperties } from 'react';
import { fmtMoney, seasonPrize } from '../core/economy';
import { CUP_ROUND_NAMES } from '../core/cup';
import { availableSquad, form, nextUserMatch, playerMap, seasonOutcome, squadOf, standings, topScorers, validBench, validLineup, type Row } from '../core/game';
import { autoLineup, BENCH_SIZE, levelAt, ovr, POS_LABEL, slotsOf, STYLE_LABEL } from '../core/ratings';
import { FRESH_LABEL, freshOf, freshState, tiredOnes, TIRED } from '../core/fresh';
import { FormMark } from './formMark';
import { Portrait } from './Portrait';
import { traitOf, TRAITS } from '../core/character';
import { reportNet } from '../core/finances';
import type { Game, Pos } from '../core/types';
import { DIV_NAMES, DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest, FormDots, ordinal, SeasonRating, shortName, StyleDuel, SubTabs, TacticControls } from './bits';
import { EURO_ROUND_NAMES, EURO_SPOTS, inEuro } from '../core/euro';
import { jobOffers } from '../core/jobs';
import { CupCard, EuroCard, MatchHype, ObjectivesCard, RewardCard, StoryCard } from './hooksUi';
import { LineupBoard } from './LineupBoard';
import { ContractsPage, LastCallCard } from './contracts';
import { boardMood, boardVerdict } from '../core/board';
import { moraleOf, moraleWord } from '../core/morale';
import { firedOffer } from '../core/jobs';
import { DevelopmentPage } from './progression';
import { OrdersPage } from './orders';
import { StatsPage } from './stats';
import { NationsCard } from './coach';
import { delegated } from '../core/assistant';
import { assistantBrief, DelegateToggle } from './assistant';
import { expiring } from '../core/contracts';
import { WINTER_ROUND } from '../core/hooks';
import { OfferCard, Potential } from './manage';
import { scoutsOf } from '../core/staff';
import { AwardsCard, DivisionAwardsCard, StepsCard } from './milestones';
import { OpeningCard } from './unlocks';
import { SeasonShareCard } from './seasonCard';
import { subOpen } from '../core/unlocks';

// ---------- Classement ----------

function zoneOf(div: number, pos: number, size: number): string {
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
          {table.map((r: Row, i) => {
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

function Legend({ div }: { div: number }) {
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
  const divTabs = (
    <div className="tabs" role="group" aria-label="Division">
      {DIV_NAMES.map((n, d) => (
        <button key={n} type="button" className={d === div ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={d === div} onClick={() => setDiv(d)}>
          {n}
        </button>
      ))}
    </div>
  );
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
          <section className="card">
            <h2>Classement · {DIV_NAMES[div]}</h2>
            {divTabs}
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
              <h2>Meilleurs buteurs · {DIV_NAMES[div]}</h2>
              {divTabs}
              {scorers.length === 0 ? (
                <p className="muted">Les buteurs apparaîtront après la première journée.</p>
              ) : (
                <ol className="scorers scorers-rank">
                  {scorers.map((p) => (
                    <li key={p.id} className={p.clubId === me ? 'is-me' : ''}>
                      <span className="scorer-name">
                        <Crest club={game.clubs[p.clubId]} size={18} /> {p.first} {p.last} <span className="muted">· {game.clubs[p.clubId].name}</span>
                      </span>
                      <strong>{p.goals}</strong>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          <div className="col">
            <section className="card fill">
              <h2>Meilleures notes · {DIV_NAMES[div]}</h2>
              <p className="muted small">Note moyenne de la saison ; ★ : fois homme du match.</p>
              {best.length === 0 ? (
                <p className="muted">Les notes apparaîtront après la première journée.</p>
              ) : (
                <ol className="scorers scorers-rank">
                  {best.map((p) => (
                    <li key={p.id} className={p.clubId === me ? 'is-me' : ''}>
                      <span className="scorer-name">
                        <Crest club={game.clubs[p.clubId]} size={18} /> {p.first[0]}. {p.last} <span className="muted">· {POS_LABEL[p.pos]}</span>
                      </span>
                      <SeasonRating p={p} />
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
          <div className="col">
            <section className="card fill">
              <h2>Tes buteurs cette saison</h2>
              {mine.length === 0 ? (
                <p className="muted">Personne n'a encore marqué pour ton club cette saison.</p>
              ) : (
                <ol className="scorers scorers-rank">
                  {mine.map((p) => (
                    <li key={p.id}>
                      <span className="scorer-name">
                        <SheetLink id={p.id} text={`${p.first} ${p.last}`} /> <span className="muted">· {POS_LABEL[p.pos]}</span>
                      </span>
                      <strong>{p.goals}</strong>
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

function SheetLink({ id, text }: { id: number; text: string }) {
  const openSheet = useStore((s) => s.openSheet);
  return (
    <button type="button" className="linklike" onClick={() => openSheet(id)}>
      {text}
    </button>
  );
}

/** Le point sur le club : une ligne par sujet, et un bouton qui mène à la bonne page. */
function ClubPulse({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const mine = squadOf(game, game.userClubId);
  const absent = mine.filter((p) => (p.out ?? 0) > 0 || (p.banned ?? 0) > 0).length;
  const r = game.report && game.report.season === game.season ? game.report : null;
  const net = r ? reportNet(r) : null;
  const mood = game.fans >= 70 ? 'en feu' : game.fans >= 45 ? 'confiants' : game.fans >= 25 ? 'inquiets' : 'en colère';
  const squadMorale = Math.round(mine.reduce((s, p) => s + moraleOf(p), 0) / Math.max(1, mine.length));
  const rows: { label: string; value: string; cls?: string; go: () => void; to: string }[] = [
    {
      label: 'Vestiaire',
      value: `moral ${squadMorale}/100, ${moraleWord(squadMorale).word}`,
      cls: moraleWord(squadMorale).cls,
      go: () => goSub('squad', 'compo'),
      to: 'Équipe',
    },
    {
      label: 'Caisse',
      value: `${fmtMoney(game.cash)}${net !== null ? ` (${net >= 0 ? '+' : ''}${fmtMoney(net)})` : ''}`,
      cls: game.cash < 0 ? 'money-bad' : '',
      go: () => goSub('manage', 'finances'),
      to: 'Finances',
    },
    { label: 'Supporters', value: `${game.fans}/100, ${mood}`, go: () => goSub('manage', 'stade'), to: 'Stade' },
    {
      label: 'Infirmerie',
      value: absent === 0 ? 'personne' : `${absent} absent${absent > 1 ? 's' : ''}`,
      cls: absent > 0 ? 'money-bad' : '',
      go: () => goSub('manage', 'medical'),
      to: 'Centre médical',
    },

  ];
  const sc = game.scouting;
  if (scoutsOf(game).length > 0 || sc.finds.length > 0) {
    const back = sc.missions.length ? Math.min(...sc.missions.map((m) => m.left)) : 0;
    rows.push({
      label: 'Scout',
      value: sc.finds.length
        ? `${sc.finds.length} joueur${sc.finds.length > 1 ? 's' : ''} à voir`
        : back
          ? `retour dans ${back} j.`
          : 'au club',
      cls: sc.finds.length ? 'money-good' : '',
      go: () => goSub('market', 'scout'),
      to: 'Scout',
    });
  }
  const ending = expiring(game).length;
  if (ending > 0) {
    rows.push({
      label: 'Contrats',
      value: `${ending} en fin de contrat`,
      cls: game.round >= WINTER_ROUND ? 'money-bad' : '',
      go: () => goSub('squad', 'contrats'),
      to: 'Contrats',
    });
  }
  if (game.youth.length > 0) {
    rows.push({ label: 'Jeunes à signer', value: `${game.youth.length}`, go: () => goSub('manage', 'formation'), to: 'Formation' });
  }
  return (
    <section className="card">
      <h2>Le point sur le club</h2>
      <ul className="pulse">
        {rows.map((x) => (
          <li key={x.label}>
            <span className="muted">{x.label}</span>
            <strong className={x.cls}>{x.value}</strong>
            <button type="button" className="btn btn-small" onClick={x.go} aria-label={`Ouvrir ${x.to}`}>
              {x.to} →
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
  const slots = slotsOf(club.tactic.formation);
  const level = Math.round(on.reduce((s, id, i) => s + (pm.get(id) ? levelAt(pm.get(id)!, slots[i]) : 0), 0) / Math.max(1, on.length));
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
        {(['A', 'M', 'D', 'G'] as Pos[]).map((row) => (
          <div className="pitch-row" key={row}>
            {slots.map((s, i) => {
              if (s !== row) return null;
              const p = pm.get(on[i]);
              if (!p) return null;
              return (
                <button key={p.id} type="button" className={`chip chip-view pos-${p.pos}${p.fire ? ' is-fire' : ''}`} onClick={() => openSheet(p.id)} title={`${p.first} ${p.last} : voir sa fiche`}>
                  <span className="chip-lvl">{Math.round(levelAt(p, s))}</span>
                  <span className="chip-name">{shortName(p)}</span>
                </button>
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
  const go = useStore((s) => s.go);
  const me = game.clubs[game.userClubId];
  const div = me.division;
  const uf = nextUserMatch(game);
  const cup = uf?.kind === 'cup';
  const euro = uf?.kind === 'euro';
  const table = standings(game, div);
  const rank = (id: number): number => table.findIndex((r) => r.clubId === id) + 1;
  // En coupe, l'adversaire peut venir d'une autre division (ou d'un autre pays) : on l'indique plutôt que son rang.
  const place = (id: number): string => {
    const c = game.clubs[id];
    if (c.country) return c.country;
    return cup || euro ? DIV_NAMES[c.division] : ordinal(rank(id));
  };
  const last = game.fixtures[div].filter((f) => f.round === game.round - 1);

  const oppId = uf ? (uf.side === 0 ? uf.fixture.away : uf.fixture.home) : -1;
  const opp = oppId >= 0 ? game.clubs[oppId] : null;

  return (
    <div className="screen screen-club">
      {/* Colonne 1 : ce qu'il faut faire maintenant */}
      <div className="col">
        {game.rewards ? <RewardCard /> : game.story ? <StoryCard /> : null}
        {!game.rewards && !game.story && uf && opp && (
          <section className="card next">
            <p className="kicker">
              {euro
                ? `Coupe d'Europe · ${EURO_ROUND_NAMES[game.euro.round]}`
                : cup
                  ? `Coupe · ${CUP_ROUND_NAMES[game.cup.round]}`
                  : `Journée ${game.round + 1} sur ${ROUNDS}`}{' '}
              ·{' '}
              {uf.side === 0 ? 'À domicile' : "À l'extérieur"}
            </p>
            <MatchHype game={game} oppId={opp.id} kind={uf.kind} />
            <div className="versus">
              <div className="versus-team">
                <Crest club={game.clubs[uf.fixture.home]} size={44} />
                <strong>{game.clubs[uf.fixture.home].name}</strong>
                <span className="muted">{place(uf.fixture.home)}</span>
              </div>
              <span className="versus-vs">contre</span>
              <div className="versus-team">
                <Crest club={game.clubs[uf.fixture.away]} size={44} />
                <strong>{game.clubs[uf.fixture.away].name}</strong>
                <span className="muted">{place(uf.fixture.away)}</span>
              </div>
            </div>
            <dl className="facts">
              <div>
                <dt>{opp.country ? "Pays de l'adversaire" : "Forme de l'adversaire"}</dt>
                <dd>{opp.country ?? <FormDots letters={form(game, opp.id)} />}</dd>
              </div>
              <div>
                <dt>Sa tactique habituelle</dt>
                <dd>
                  {opp.tactic.formation} · {STYLE_LABEL[opp.tactic.style]}
                </dd>
              </div>
            </dl>
            <StyleDuel mine={me.tactic.style} theirs={opp.tactic.style} />
            {assistantBrief(game) && (
              <p className="muted small">
                Ton adjoint a préparé ce match : {assistantBrief(game)}
                {delegated(game, 'lineup') ? ', et il a composé l’équipe' : ''}.
              </p>
            )}
            <div className="actions">
              <button type="button" className="btn btn-primary btn-big" onClick={() => go('match')}>
                Jouer le match
              </button>
              <button type="button" className="btn" onClick={() => go('squad')}>
                Préparer l'équipe
              </button>
            </div>
          </section>
        )}
        <OpeningCard game={game} />
        {/* Sur téléphone, les prochaines étapes viennent juste après le prochain match (sur grand écran : colonne de droite). */}
        <div className="only-phone">
          <StepsCard game={game} />
        </div>
        <StartingEleven game={game} clubId={me.id} title="Ton onze" toLineup />
      </div>

      {/* Colonne 2 : la division */}
      <div className="col">
        <section className="card">
          <h2>{DIV_NAMES[div]}</h2>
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

      {/* Colonne 3 : la vie du club, en bref ; le détail est dans Gestion */}
      <div className="col">
        <OfferCard short />
        <ObjectivesCard trust />
        <div className="only-wide">
          <StepsCard game={game} />
        </div>
        <ClubPulse game={game} />
      </div>
    </div>
  );
}

// ---------- Effectif et composition ----------

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];

type SquadView = 'match' | 'reserve' | 'all';

export function SquadScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.squad) as 'compo' | 'consignes' | 'contrats' | 'progression' | undefined) ?? 'compo';
  const goSub = useStore((s) => s.goSub);
  const ending = expiring(game).length;
  return (
    <div className="subpage">
      <SubTabs
        items={(
          [
            { id: 'compo', label: 'Composition' },
            { id: 'consignes', label: 'Consignes' },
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
  const [view, setView] = useState<SquadView>('match');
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

  const ROLE_LABEL = { on: 'Titulaire', bench: 'Remplaçant', reserve: 'Réserve' } as const;
  const shown = squad
    .filter((p) => (view === 'all' ? true : view === 'match' ? role(p.id) !== 'reserve' : role(p.id) === 'reserve'))
    .sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
  const views: [SquadView, string][] = [
    ['match', `Feuille de match (${on.length + bench.length})`],
    ['reserve', `Réserve (${reserve.length})`],
    ['all', `Tous (${squad.length})`],
  ];

  return (
    <div className="screen screen-squad">
      <div className="col">
      <section className="card">
        <h2>Tactique</h2>
        <TacticControls value={club.tactic} onChange={setTactic} assistant={delegated(game, 'tactic')} />
        {opp && <StyleDuel mine={club.tactic.style} theirs={opp.tactic.style} />}
        <DelegateToggle game={game} task="tactic" label="Laisser l'adjoint régler la tactique avant chaque match" />
        <p className="muted small">
          Pressing, défense, largeur, jeu de passes, capitaine et tireur : onglet <strong>Consignes</strong>.
        </p>
        <details className="more">
          <summary>Le duel des styles</summary>
          <p>Le pressing étouffe la possession, la possession use la contre-attaque, la contre-attaque punit le pressing.</p>
        </details>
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
          <div className="fatigue-alert" role="status">
            <strong>
              {worn.length > 1 ? `${worn.length} titulaires fatigués` : 'Un titulaire fatigué'} :
            </strong>{' '}
            {worn.map((p) => `${shortName(p)} (${Math.round(freshOf(p))} %)`).join(', ')}. Ils commenceront le match avec moins d'énergie, le finiront à bout
            de forces et se blesseront plus facilement.
            <br />
            <button type="button" className="btn btn-small" onClick={rotate}>
              Faire tourner : le onze le plus en forme
            </button>
          </div>
        )}
        <p className="muted small">
          La barre sous chaque joueur est sa <strong>fraîcheur</strong> : un match l'entame (environ 20 points pour 90 minutes), une semaine de repos en
          rend la moitié. Les joueurs de plus de 28 ans récupèrent moins vite. La flèche à côté du niveau est sa <strong>forme du moment</strong>, tirée de
          ses cinq derniers matchs : ▲ en confiance, ▼ en doute, jusqu'à 2 points de niveau en plus ou en moins.
        </p>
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
      </div>

      <div className="col">
      <section className="card fill">
        <div className="card-head">
          <h2>Effectif ({squad.length} joueurs)</h2>
        </div>
        <div className="tabs" role="group" aria-label="Joueurs affichés">
          {views.map(([id, label]) => (
            <button key={id} type="button" className={id === view ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={id === view} onClick={() => setView(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="muted small">Clique sur un nom pour voir la fiche complète du joueur.</p>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Poste</th>
                <th scope="col">Joueur</th>
                <th scope="col" className="num">Âge</th>
                <th scope="col" className="num" title="Niveau général">Niv.</th>
                <th scope="col">Potentiel</th>
                <th scope="col" className="num" title="Note moyenne de la saison (★ : homme du match)">Note</th>
                <th scope="col" className="num" title="Moral, de 0 à 100 : il pèse jusqu'à 2 points de niveau en plus ou 3 en moins">Moral</th>
                <th scope="col" className="num hide-phone" title="Fraîcheur physique, de 0 à 100 : c'est l'énergie du joueur au coup d'envoi">Fraîch.</th>
                <th scope="col" className="role-col">Rôle</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className={role(p.id) === 'on' ? '' : 'is-sub'}>
                  <td>
                    <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                      {p.pos}
                    </span>
                  </td>
                  <td className="name-td">
                    <Portrait p={p} size={26} />
                    <button type="button" className="linklike" onClick={() => openSheet(p.id)}>
                      {shortName(p)}
                    </button>
                    <FormMark p={p} />
                    {traitOf(p) && (
                      <span className="tag tag-trait" title={TRAITS[traitOf(p)!].text}>
                        {TRAITS[traitOf(p)!].label}
                      </span>
                    )}
                    {p.wantsOut ? (
                      <span className="tag tag-bad" title="Il demande son transfert : fais-le jouer ou promets-lui du temps de jeu (fiche)">veut partir</span>
                    ) : p.wantsTime ? (
                      <span className="tag tag-mid" title="Il réclame du temps de jeu : fais-le jouer ou promets-lui du temps de jeu (fiche)">veut jouer</span>
                    ) : null}
                    {p.fire ? <span className="tag tag-fire">en feu</span> : null}
                    {(p.out ?? 0) > 0 && <span className="tag tag-bad">blessé · {p.out} m.</span>}
                    {(p.banned ?? 0) > 0 && <span className="tag tag-bad">suspendu</span>}
                    {freshOf(p) < TIRED && !(p.out ?? 0) && (
                      <span className="tag tag-mid" title="Fraîcheur physique : il commencera le match avec moins d'énergie">
                        {FRESH_LABEL[freshState(freshOf(p))]} · {Math.round(freshOf(p))} %
                      </span>
                    )}
                    {(p.yellows ?? 0) === 2 && !p.banned && <span className="tag tag-mid" title="Au prochain carton jaune, un match de suspension">2 jaunes</span>}
                    {p.contract === 1 && <span className="tag tag-mid" title="Dernière année de contrat : à prolonger dans Équipe › Contrats">fin de contrat</span>}
                    {p.retrain && <span className="tag tag-mid" title={`Reconversion : encore ${p.retrain.left} journée(s)`}>→ {p.retrain.to}</span>}
                  </td>
                  <td className="num">{p.age}</td>
                  <td className="num pts">{ovr(p)}</td>
                  <td>
                    <Potential p={p} />
                  </td>
                  <td className="num">
                    <SeasonRating p={p} />
                  </td>
                  <td className={`num ${moraleWord(moraleOf(p)).cls}`} title={moraleWord(moraleOf(p)).word}>
                    {moraleOf(p)}
                  </td>
                  <td className={`num hide-phone fresh-${freshState(freshOf(p))}`} title={FRESH_LABEL[freshState(freshOf(p))]}>
                    {Math.round(freshOf(p))}
                  </td>
                  <td className="muted role-col">{ROLE_LABEL[role(p.id)]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && <p className="muted small">Aucun joueur en réserve : toute ton équipe est sur la feuille de match.</p>}
        </div>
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
      <h2>Championnat · saison {game.season}</h2>
      <ol className="fixtures">
        {mine.map((f) => {
          const home = f.home === me;
          const opp = game.clubs[home ? f.away : f.home];
          const played = f.hg !== null && f.ag !== null;
          const gf = home ? f.hg : f.ag;
          const ga = home ? f.ag : f.hg;
          const res = !played ? '' : gf! > ga! ? 'V' : gf! < ga! ? 'D' : 'N';
          return (
            <li key={f.round} className={f.round === game.round ? 'is-next' : ''}>
              <span className="fx-round">J{f.round + 1}</span>
              <span className="fx-where">{home ? 'Dom.' : 'Ext.'}</span>
              <span className="club-cell fx-opp">
                <Crest club={opp} size={20} />
                {opp.name}
              </span>
              {played ? (
                <span className="fx-score">
                  {gf} – {ga} <span className={`form-dot form-${res}`}>{res}</span>
                </span>
              ) : (
                <span className="fx-score muted">{f.round === game.round ? 'Prochain match' : 'À venir'}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
    </div>
    <div className="col">
      <section className="card">
        <h2>Ta saison</h2>
        <dl className="ledger">
          <div>
            <dt>Place</dt>
            <dd>
              {ordinal(pos)} de {DIV_NAMES[div]}
            </dd>
          </div>
          <div>
            <dt>Points</dt>
            <dd>
              {row.pts} en {row.p} match{row.p > 1 ? 's' : ''}
            </dd>
          </div>
          <div>
            <dt>Victoires, nuls, défaites</dt>
            <dd>
              {row.w} · {row.d} · {row.l}
            </dd>
          </div>
          <div>
            <dt>Buts marqués, encaissés</dt>
            <dd>
              {row.gf} · {row.ga}
            </dd>
          </div>
          <div>
            <dt>Matchs restants</dt>
            <dd>{ROUNDS - row.p}</dd>
          </div>
        </dl>
      </section>
      <section className="card">
        <h2>{DIV_NAMES[div]}</h2>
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
      <section className={`card banner ${o.cls}`}>
        <p className="kicker">
          Fin de la saison {game.season} · {DIV_NAMES[div]}
        </p>
        <h1>{o.title}</h1>
        <p className="lead">
          {ordinal(out.position)} avec {out.points} points. {o.text}
          {out.outcome === 'champion' && goesUp ? ' Tu montes aussi en division supérieure.' : ''}
        </p>
        <p>
          Prime de classement : <strong>+{fmtMoney(seasonPrize(game, out.position))}</strong>
        </p>
        <button type="button" className="linklike small" onClick={() => document.getElementById('partage')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
          Partager ta saison en une image ↓
        </button>
        {out.division === 0 && out.position <= EURO_SPOTS && (
          <p className="hype-line">Qualifié pour la Coupe d'Europe la saison prochaine !</p>
        )}
        {best && best.goals > 0 && (
          <p>
            Meilleur buteur du club : <strong>{best.first} {best.last}</strong> ({best.goals} buts).
          </p>
        )}
        {verdict.fired ? (
          <p className="board-verdict money-bad">
            La direction te remercie : sa confiance tombe à {verdict.trust}/100.
            {fired ? ` Tu rebondis à ${game.clubs[fired.clubId].name}, qui cherche un entraîneur.` : ''}
          </p>
        ) : (
          <p className="board-verdict">
            Direction : confiance <strong className={boardMood(verdict.trust).cls}>{verdict.trust}/100</strong> après le bilan, {boardMood(verdict.trust).word}.
          </p>
        )}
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
        <h2>Classement final</h2>
        <Standings game={game} div={div} />
        <Legend div={div} />
      </section>
      <ObjectivesCard title="Bilan des objectifs" />
      </div>
      <div className="col">
      <DivisionAwardsCard game={game} />
      <NationsCard game={game} />
      {offers.length > 0 && (
        <section className="card offers">
          <h2>Propositions d'emploi</h2>
          <ul className="jobs">
            {offers.map((o) => (
              <li key={o.clubId} className="job">
                <div className="job-head">
                  <Crest club={game.clubs[o.clubId]} size={28} />
                  <div>
                    <p className="kicker">{o.title}</p>
                    <strong>{game.clubs[o.clubId].name}</strong>
                    <span className="muted small">
                      {' '}
                      · {DIV_NAMES[o.nextDivision]} la saison prochaine · onze de niveau {Math.round(o.level)}
                    </span>
                  </div>
                </div>
                <p className="muted small">{o.text}</p>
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
