import { useMemo, useState } from 'react';
import { fmtMoney, seasonPrize } from '../core/economy';
import { CUP_ROUND_NAMES } from '../core/cup';
import { form, nextUserMatch, playerMap, seasonOutcome, squadOf, standings, topScorers, validLineup, type Row } from '../core/game';
import { ovr, POS_LABEL, STYLE_LABEL } from '../core/ratings';
import type { Game, Pos } from '../core/types';
import { DIV_NAMES, DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { useStore } from '../store';
import { Crest, FormDots, ordinal, shortName, StyleDuel, TacticControls } from './bits';
import { EURO_ROUND_NAMES, EURO_SPOTS } from '../core/euro';
import { jobOffers } from '../core/jobs';
import { CupCard, EuroCard, FansMeter, MatchHype, ObjectivesCard, RewardCard, StoryCard } from './hooksUi';
import { LineupBoard } from './LineupBoard';
import { OfferCard, Potential, ReportCard } from './manage';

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
  const [div, setDiv] = useState(game.clubs[game.userClubId].division);
  return (
    <div className="screen screen-table">
    <section className="card">
      <h2>Classements</h2>
      <div className="tabs" role="group" aria-label="Division">
        {DIV_NAMES.map((n, d) => (
          <button key={n} type="button" className={d === div ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={d === div} onClick={() => setDiv(d)}>
            {n}
          </button>
        ))}
      </div>
      <Standings game={game} div={div} />
      <Legend div={div} />
    </section>
    </div>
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
  const scorers = topScorers(game, div, 5);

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
        <ObjectivesCard />
        <OfferCard />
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

      {/* Colonne 3 : la vie du club */}
      <div className="col">
        <ReportCard />
        <section className="card">
          <h2>Supporters</h2>
          <FansMeter game={game} />
        </section>
        <section className="card">
          <h2>Meilleurs buteurs</h2>
          {scorers.length === 0 ? (
            <p className="muted">Les buteurs apparaîtront après la première journée.</p>
          ) : (
            <ol className="scorers">
              {scorers.map((p) => (
                <li key={p.id} className={p.clubId === me.id ? 'is-me' : ''}>
                  <span className="scorer-name">
                    {p.first} {p.last} <span className="muted">· {game.clubs[p.clubId].name}</span>
                  </span>
                  <strong>{p.goals}</strong>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- Effectif et composition ----------

const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];

export function SquadScreen() {
  const game = useStore((s) => s.game)!;
  const setTactic = useStore((s) => s.setTactic);
  const setLineup = useStore((s) => s.setLineup);
  const club = game.clubs[game.userClubId];
  const pm = useMemo(() => playerMap(game), [game]);
  const squad = squadOf(game, club.id);
  const on = validLineup(game, club);
  const onSet = new Set(on);
  const bench = squad.filter((p) => !onSet.has(p.id)).map((p) => p.id);
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;

  const swap = (a: number, b: number): void => {
    const next = [...on];
    const ia = next.indexOf(a);
    const ib = next.indexOf(b);
    if (ia >= 0 && ib >= 0) [next[ia], next[ib]] = [next[ib], next[ia]];
    else if (ia >= 0) next[ia] = b;
    else if (ib >= 0) next[ib] = a;
    setLineup(next);
  };

  const sorted = [...squad].sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));

  return (
    <div className="screen screen-squad">
      <div className="col">
      <section className="card">
        <h2>Tactique</h2>
        <TacticControls value={club.tactic} onChange={setTactic} />
        {opp && (
          <>
            <p className="muted">
              Prochain adversaire : {opp.name} ({opp.tactic.formation} · {STYLE_LABEL[opp.tactic.style]})
            </p>
            <StyleDuel mine={club.tactic.style} theirs={opp.tactic.style} />
          </>
        )}
        <p className="rule">
          <strong>Le duel des styles :</strong> le pressing étouffe la possession, la possession use la contre-attaque, la
          contre-attaque punit le pressing.
        </p>
      </section>
      </div>

      <div className="col">
      <section className="card">
        <div className="card-head">
          <h2>Composition</h2>
          <button type="button" className="btn" onClick={() => setLineup([])}>
            Aligner le meilleur onze
          </button>
        </div>
        <LineupBoard formation={club.tactic.formation} on={on} bench={bench} pm={pm} onSwap={swap} />
      </section>
      </div>

      <div className="col">
      <section className="card fill">
        <h2>Effectif ({squad.length} joueurs)</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Poste</th>
                <th scope="col">Joueur</th>
                <th scope="col" className="num">Âge</th>
                <th scope="col" className="num" title="Niveau général">Niv.</th>
                <th scope="col" className="num" title="Attaque">ATT</th>
                <th scope="col" className="num" title="Défense">DÉF</th>
                <th scope="col" className="num" title="Physique">PHY</th>
                <th scope="col" className="num" title="Mental">MEN</th>
                <th scope="col">Potentiel</th>
                <th scope="col" className="num" title="Matchs joués">MJ</th>
                <th scope="col" className="num">Buts</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} className={onSet.has(p.id) ? '' : 'is-sub'}>
                  <td>
                    <span className={`pos-tag pos-${p.pos}`} title={POS_LABEL[p.pos]}>
                      {p.pos}
                    </span>
                  </td>
                  <td className="name-td">
                    {shortName(p)} {p.fire ? <span className="tag tag-fire">en feu</span> : null}
                    {(p.out ?? 0) > 0 && <span className="tag tag-bad">blessé · {p.out} m.</span>}
                    {(p.banned ?? 0) > 0 && <span className="tag tag-bad">suspendu</span>}
                    {(p.yellows ?? 0) === 2 && !p.banned && <span className="tag tag-mid" title="Au prochain carton jaune, un match de suspension">2 jaunes</span>}
                    {!onSet.has(p.id) && <span className="muted"> · remp.</span>}
                  </td>
                  <td className="num">{p.age}</td>
                  <td className="num pts">{ovr(p)}</td>
                  <td className="num">{p.att}</td>
                  <td className="num">{p.def}</td>
                  <td className="num">{p.phy}</td>
                  <td className="num">{p.men}</td>
                  <td>
                    <Potential p={p} />
                  </td>
                  <td className="num">{p.apps}</td>
                  <td className="num">{p.goals}</td>
                </tr>
              ))}
            </tbody>
          </table>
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

  return (
    <div className="screen screen-fixtures">
    <div className="col">
    <section className="card">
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
      <CupCard />
      <EuroCard />
    </div>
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
  const offers = jobOffers(game);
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
        {out.division === 0 && out.position <= EURO_SPOTS && (
          <p className="hype-line">Qualifié pour la Coupe d'Europe la saison prochaine !</p>
        )}
        {best && best.goals > 0 && (
          <p>
            Meilleur buteur du club : <strong>{best.first} {best.last}</strong> ({best.goals} buts).
          </p>
        )}
        <button type="button" className="btn btn-primary btn-big" onClick={() => nextSeason()}>
          {offers.length > 0 ? `Rester et lancer la saison ${game.season + 1}` : `Lancer la saison ${game.season + 1}`}
        </button>
      </section>
      <ObjectivesCard title="Bilan des objectifs" />
      </div>
      <div className="col">
      <section className="card">
        <h2>Classement final</h2>
        <Standings game={game} div={div} />
        <Legend div={div} />
      </section>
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
