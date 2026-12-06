// Le stage, sur l'écran du club (voir core/camp.ts) : la présaison, ou la trêve au soleil. Tout passe par l'image :
// le fil des séances en vignettes, les trois objectifs (une étoile chacun), les exercices en tuiles illustrées, puis,
// après chaque séance, les cartes des joueurs qui se retournent et le joueur de la séance sous les projecteurs ; à la
// fin, le podium des trois qui ont le plus progressé. « Laisser l'adjoint finir » mène tout de suite au podium.

import { useState } from 'react';
import { DETAIL_LABEL } from '../core/attributes';
import {
  adjointDrill,
  CAMP_DEST_KEYS,
  CAMP_DESTS,
  CAMP_DRILLS,
  CAMP_GOAL,
  CAMP_GROWTH,
  CAMP_TITLE,
  campFreshness,
  campGoals,
  campLeft,
  campPodium,
  campRisk,
  campStars,
  campVariety,
  canTest,
  destCost,
  destOf,
  destRefusal,
  fragileOf,
  FRIENDLY_LABEL,
  friendlyOffers,
  needsDest,
  TEST_BEST,
  type Camp,
  type CampTestKey,
  type CampTests,
  type Trial,
  type CampDest,
  type CampDrill,
  type CampFriendly,
  type CampGoal,
  type CampGoalKey,
  type CampReport,
  type CampRow,
  type FriendlyOffer,
  type FriendlyTier,
} from '../core/camp';
import { clubLevel } from '../core/league';
import { fmtMoney } from '../core/values';
import { hiddenOf, HIDDEN_WORDS } from '../core/character';
import { freeWage } from '../core/mercato';
import { trialGuess, trialRefusal } from '../core/trials';
import { CAMP_EVENTS, effectCash, eventPlayer, eventText, type CampEffect, type CampEvent } from '../core/campEvents';
import { STAT_LABEL } from '../core/development';
import { userSquad } from '../core/league';
import type { Game, Player } from '../core/types';
import { plural } from '../core/util';
import { useStore } from '../store';
import { Crest, shortName } from './bits';
import { CampStarsView, DestArt, DRILL_COLOR, DrillArt, EVENT_COLOR, EventArt } from './campArt';
import { Icon, Info, PosBadge, Tag, type IconName } from './ds';
import { Portrait } from './Portrait';

/** Les exercices, dans l'ordre des tuiles : le groupe, les spécialités, la récupération. */
const ORDER: CampDrill[] = ['collectif', 'amical', 'finition', 'passes', 'technique', 'defense', 'physique', 'puissance', 'mental', 'repos'];

const GOALS: Record<CampGoalKey, { icon: IconName; label: string; tip: (c: Camp) => string }> = {
  progres: {
    icon: 'chart',
    label: 'Progrès',
    tip: () => 'Beaucoup de progrès : du travail de fond, peu de récupération',
  },
  forme: {
    icon: 'heart',
    label: 'Forme',
    tip: () => `Finir avec une fraîcheur moyenne d’au moins ${CAMP_GOAL.forme}, sans blessé`,
  },
  variete: {
    icon: 'target',
    label: 'Variété',
    tip: (c) => `${campVariety(c)} exercices différents, dont un match amical`,
  },
};

const num = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const signed = (x: number): string => (x > 0 ? `+${num(x)}` : x < 0 ? `−${num(-x)}` : '0');
const short = (s: string): string => s.slice(0, 3).toUpperCase();

export function CampCard({ game }: { game: Game }) {
  const camp = game.camp;
  const play = useStore((s) => s.playCamp);
  const auto = useStore((s) => s.autoCamp);
  const finish = useStore((s) => s.finishCamp);
  const runTests = useStore((s) => s.campTests);
  const advice = adjointDrill(game);
  const [picked, setPicked] = useState<CampDrill | null>(null);
  const [tier, setTier] = useState<FriendlyTier>('egal');
  if (!camp) return null;
  const left = campLeft(camp);
  const n = camp.done.length;
  const drill = picked ?? advice;
  const d = CAMP_DRILLS[drill];
  // Le risque de blessure de l'exercice choisi, pour l'effectif entier : combien de blessés en moyenne.
  const risk = userSquad(game)
    .filter((p) => !p.out)
    .reduce((s, p) => s + campRisk(game, p, drill), 0);
  const goals = campGoals(game, camp);
  const choosing = needsDest(camp);
  const dest = destOf(camp);
  return (
    <section className="card moment camp" aria-labelledby="camp-title">
      {!choosing && camp.kind === 'presaison' && (
        <div className="camp-banner">
          <DestArt dest={dest} />
          <span>{CAMP_DESTS[dest].label}</span>
        </div>
      )}
      <div className="camp-top">
        <div>
          <p className="kicker">{left > 0 ? `Séance ${n + 1} sur ${camp.total}` : 'Stage terminé'}</p>
          <h2 id="camp-title">
            {CAMP_TITLE[camp.kind]}
            {CAMP_GROWTH[camp.kind] > 1 && (
              <Tag tone="good" title="Chaque séance de présaison fait progresser trois fois plus qu'une séance de la trêve">
                progrès ×{CAMP_GROWTH[camp.kind]}
              </Tag>
            )}
          </h2>
        </div>
        <CampStarsView value={campStars(game, camp)} size={26} />
      </div>
      <ol className="camp-track" aria-label="Les séances du stage">
        {Array.from({ length: camp.total }, (_, i) => {
          const done = camp.done[i];
          return (
            <li key={i} className={done ? 'is-done' : i === n ? 'is-now' : undefined} title={done ? CAMP_DRILLS[done].label : `Séance ${i + 1}`}>
              {done ? <DrillArt drill={done} size={36} /> : <span>{i + 1}</span>}
              <span className="sr-only">{done ? `Séance ${i + 1} : ${CAMP_DRILLS[done].label}` : `Séance ${i + 1} à venir`}</span>
            </li>
          );
        })}
      </ol>
      <ul className="camp-goals" aria-label="Les objectifs du stage : une étoile chacun">
        {goals.map((goal) => (
          <GoalChip key={goal.key} goal={goal} camp={camp} fresh={goal.key === 'forme' ? campFreshness(game) : undefined} />
        ))}
      </ul>
      {choosing ? (
        <DestPicker game={game} onAuto={auto} />
      ) : left > 0 ? (
        <>
          {canTest(camp) && <TestsInvite onRun={runTests} />}
          {camp.tests && n === 0 && <TestsView game={game} camp={camp} tests={camp.tests} />}
          {/* L'imprévu d'abord : c'est la décision qui attend. */}
          {camp.event && <EventCard game={game} camp={camp} ev={camp.event} />}
          {camp.last && <CampReportView key={n} game={game} report={camp.last} index={n} />}
          {camp.lastEvent && <EventDone game={game} ev={camp.lastEvent} />}
          {camp.trials && <TrialsStrip game={game} camp={camp} />}
          {!camp.event && (
            <div className="camp-next">
              <h3>Séance {n + 1} : choisis l’exercice</h3>
              <div className="camp-tiles" role="radiogroup" aria-label="L'exercice de la séance">
                {ORDER.map((k) => (
                  <DrillTile key={k} k={k} picked={k === drill} advice={k === advice} risky={risk >= 0.05 && k === drill} onPick={() => setPicked(k)} />
                ))}
              </div>
              <p className="camp-drill-text" style={{ ['--drill' as string]: DRILL_COLOR[drill] }}>
                <strong>{d.label}</strong> · {d.text}
                {risk >= 0.05 && <span className="camp-risk"> Risque : un blessé toutes les {Math.max(2, Math.round(1 / risk))} séances comme celle-ci.</span>}
              </p>
              {drill === 'amical' && <FriendlyPicker game={game} tier={tier} onPick={setTier} />}
              <div className="camp-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-big"
                  onClick={() => {
                    play(drill, tier);
                    setPicked(null);
                    setTier('egal');
                  }}
                >
                  <Icon name="whistle" /> Lancer la séance
                </button>
                <button type="button" className="btn" onClick={() => auto()}>
                  Laisser l’adjoint finir
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {camp.lastEvent && <EventDone game={game} ev={camp.lastEvent} />}
          {camp.trials && <TrialsStrip game={game} camp={camp} end />}
          <CampEnd game={game} camp={camp} onFinish={finish} />
        </>
      )}
      <Info label="Comment marche le stage">
        <p>
          Une séance remplit la jauge de progression de chacun : le travail de fond le plus, les exercices de spécialité un peu moins, mais ils font aussi
          monter leurs notes détaillées (les autres notes de la même famille se tassent d’autant). Pendant un exercice de joueurs de champ, les gardiens
          travaillent réflexes et sorties. À chaque séance, un joueur se distingue : sa séance compte double.
        </p>
        <p>
          Chaque séance entame la fraîcheur selon sa charge (les éclairs de la tuile) ; la récupération en rend un tiers de ce qui manque. Les séances chargées
          (physique, puissance, match amical) font courir un petit risque de blessure. Les matchs amicaux donnent +2 % au collectif du premier match (deux au
          plus). Si le match commence avant la fin, l’adjoint finit le stage.
        </p>
        <p>
          Trois objectifs, une étoile chacun : le progrès (assez de travail de fond), la forme (fraîcheur d’au moins {CAMP_GOAL.forme} à la fin, sans blessé) et
          la variété ({campVariety(camp)} exercices différents, dont un match amical).
        </p>
      </Info>
    </section>
  );
}

/** Un objectif du stage : son pictogramme, sa jauge, et l'étoile allumée quand il est atteint. */
function GoalChip({ goal, camp, fresh }: { goal: CampGoal; camp: Camp; fresh?: number }) {
  const g = GOALS[goal.key];
  return (
    <li className={goal.done ? 'camp-goal is-done' : 'camp-goal'} title={g.tip(camp)}>
      <span className="camp-goal-icon">
        <Icon name={goal.done ? 'star' : g.icon} />
      </span>
      <span className="camp-goal-body">
        <span className="camp-goal-label">
          {g.label}
          {fresh !== undefined && <b>{fresh}</b>}
        </span>
        <span className="camp-goal-bar" style={{ ['--v' as string]: goal.value }} />
      </span>
      <span className="sr-only">
        {g.tip(camp)} : {goal.done ? 'atteint' : 'pas encore'}
      </span>
    </li>
  );
}

/** Une tuile d'exercice : sa vignette, son nom, sa charge en éclairs, le conseil de l'adjoint. */
function DrillTile({ k, picked, advice, risky, onPick }: { k: CampDrill; picked: boolean; advice: boolean; risky: boolean; onPick: () => void }) {
  const d = CAMP_DRILLS[k];
  const bolts = Math.round(d.load * 2);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      className={`camp-tile${picked ? ' is-picked' : ''}`}
      style={{ ['--drill' as string]: DRILL_COLOR[k] }}
      onClick={onPick}
      aria-label={`${d.label}${advice ? ', conseil de l’adjoint' : ''}, charge ${num(d.load)}`}
    >
      <DrillArt drill={k} size={52} />
      <span className="camp-tile-name">{d.label}</span>
      <span className="camp-tile-load" aria-hidden="true">
        {bolts === 0 ? (
          <span className="camp-tile-zero">sans charge</span>
        ) : (
          Array.from({ length: 4 }, (_, i) => <i key={i} className={i < bolts ? (risky ? 'is-risk' : 'is-on') : undefined} />)
        )}
      </span>
      {advice && (
        <span className="camp-tile-advice" title="Le conseil de l’adjoint">
          <Icon name="whistle" />
        </span>
      )}
    </button>
  );
}

/** Le compte rendu de la dernière séance : le joueur de la séance sous les projecteurs, les blessés, puis les cartes. */
function CampReportView({ game, report, index }: { game: Game; report: CampReport; index: number }) {
  const openSheet = useStore((s) => s.openSheet);
  const byId = new Map(game.players.map((p) => [p.id, p]));
  const d = CAMP_DRILLS[report.drill];
  const rest = report.drill === 'repos';
  const rows = [...report.rows]
    .filter((r) => r.id !== report.star)
    .sort(
      (a, b) =>
        (rest ? b.dfresh - a.dfresh : (b.points?.length ?? 0) - (a.points?.length ?? 0) || b.gauge - a.gauge || (b.dv ?? 0) - (a.dv ?? 0)) || a.id - b.id,
    );
  const star = report.star !== undefined ? byId.get(report.star) : undefined;
  const starRow = report.rows.find((r) => r.id === report.star);
  const lost = report.rows.length > 0 ? report.rows.reduce((s, r) => s + r.dfresh, 0) / report.rows.length : 0;
  const shown = rows.slice(0, 6);
  return (
    <div className="camp-report" aria-live="polite">
      <p className="camp-report-head">
        <DrillArt drill={report.drill} size={28} />
        <strong>
          Séance {index} · {d.label}
        </strong>
        <span className="camp-fresh-avg" title="Fraîcheur moyenne gagnée ou perdue">
          <Icon name="bolt" /> {signed(Math.round(lost))}
        </span>
      </p>
      {star && starRow && (
        <button
          type="button"
          className="camp-spot"
          onClick={() => openSheet(star.id)}
          aria-label={`${star.first} ${star.last}, joueur de la séance : voir sa fiche`}
        >
          <span className="camp-confetti" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <i key={i} style={{ ['--i' as string]: i }} />
            ))}
          </span>
          <Portrait p={star} size={72} />
          <span className="camp-spot-body">
            <span className="camp-spot-kicker">
              <Icon name="star" /> Joueur de la séance · ×2
            </span>
            <strong>{shortName(star)}</strong>
            <Gains r={starRow} />
          </span>
        </button>
      )}
      {report.friendly && <FriendlyScore game={game} f={report.friendly} />}
      {report.hurt?.map((h) => {
        const p = byId.get(h.id);
        return p ? (
          <p key={h.id} className="camp-hurt">
            <Icon name="medic" /> {shortName(p)} blessé · {plural(h.out, 'journée')}
          </p>
        ) : null;
      })}
      <ul className="camp-cards">
        {shown.map((r, i) => {
          const p = byId.get(r.id);
          return p ? <CampCardPlayer key={r.id} p={p} r={r} i={i} onOpen={() => openSheet(p.id)} /> : null;
        })}
      </ul>
      {rows.length > shown.length && (
        <details className="camp-more">
          <summary>{rows.length - shown.length > 1 ? `Les ${rows.length - shown.length} autres` : 'Un autre'}</summary>
          <ul className="camp-cards is-small">
            {rows.slice(shown.length).map((r, i) => {
              const p = byId.get(r.id);
              return p ? <CampCardPlayer key={r.id} p={p} r={r} i={i} onOpen={() => openSheet(p.id)} /> : null;
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Ce qu'un joueur a gagné : ses points de note, sa note travaillée, ou sa fraîcheur retrouvée. */
function Gains({ r }: { r: CampRow }) {
  const items: { text: string; tone: 'good' | 'info' | 'muted' }[] = [];
  for (const s of r.points ?? []) items.push({ text: `+1 ${short(STAT_LABEL[s])}`, tone: 'good' });
  if (r.dk && r.dv && r.dv > 0) items.push({ text: `${DETAIL_LABEL[r.dk]} ${signed(r.dv)}`, tone: 'info' });
  if (items.length === 0)
    items.push({
      text: r.dfresh > 0 ? `Fraîcheur ${signed(Math.round(r.dfresh))}` : r.gauge > 0 ? `Jauge +${Math.round(r.gauge)}` : 'Au sommet',
      tone: 'muted',
    });
  return (
    <span className="camp-gains">
      {items.map((x, i) => (
        <span key={i} className={`camp-gain is-${x.tone}`}>
          {x.text}
        </span>
      ))}
    </span>
  );
}

/** La carte d'un joueur après la séance : elle se retourne, sa jauge se remplit, ses gains apparaissent. */
function CampCardPlayer({ p, r, i, onOpen }: { p: Player; r: CampRow; i: number; onOpen: () => void }) {
  const to = r.prog ?? 0;
  const from = r.points?.length ? 0 : Math.max(0, to - r.gauge);
  return (
    <li className={r.points?.length ? 'camp-pcard is-up' : 'camp-pcard'} style={{ ['--i' as string]: i }}>
      <button type="button" onClick={onOpen} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
        <Portrait p={p} size={44} />
        <span className="camp-pcard-name">{shortName(p)}</span>
        <span
          className="camp-pcard-bar"
          style={{
            ['--from' as string]: from / 100,
            ['--to' as string]: to / 100,
          }}
          title={`Jauge de progression : ${to} sur 100`}
        />
        <Gains r={r} />
        <span className={r.dfresh >= 0 ? 'camp-pcard-fresh is-up' : 'camp-pcard-fresh'} title="Fraîcheur après la séance">
          <Icon name="bolt" />
          {Math.round(r.fresh)}
        </span>
      </button>
    </li>
  );
}

/** La fin du stage : les étoiles, le podium des trois qui ont le plus progressé, et le bouton pour reprendre. */
function CampEnd({ game, camp, onFinish }: { game: Game; camp: Camp; onFinish: () => void }) {
  const openSheet = useStore((s) => s.openSheet);
  const podium = campPodium(game, camp);
  const stars = campStars(game, camp);
  // Le premier au milieu, le deuxième à gauche, le troisième à droite.
  const order = [1, 0, 2].filter((i) => podium[i]);
  return (
    <div className="camp-end">
      <div className="camp-verdict">
        <CampStarsView value={stars} size={44} />
        <strong>{stars === 3 ? 'Stage parfait' : stars === 2 ? 'Beau stage' : stars === 1 ? 'Stage correct' : 'Stage manqué'}</strong>
        <span className="muted small">
          {plural(camp.points, 'point')} de progression · {camp.hurt > 0 ? plural(camp.hurt, 'blessé') : 'aucun blessé'}
        </span>
      </div>
      {podium.length > 0 && (
        <ol className="camp-podium" aria-label="Les trois qui ont le plus progressé">
          {order.map((i) => {
            const { p, gain } = podium[i];
            return (
              <li key={p.id} className={`camp-step is-${i + 1}`} style={{ ['--i' as string]: i }}>
                <button type="button" onClick={() => openSheet(p.id)} aria-label={`${i + 1}e : ${p.first} ${p.last}, voir sa fiche`}>
                  <Portrait p={p} size={i === 0 ? 64 : 52} />
                  <span className="camp-step-name">{shortName(p)}</span>
                  <span className="camp-step-gain">
                    {gain.points > 0 ? `+${gain.points} pt${gain.points > 1 ? 's' : ''}` : `jauge +${Math.round(gain.gauge)}`}
                  </span>
                  <span className="camp-step-block">{i + 1}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <button type="button" className="btn btn-primary btn-big" onClick={onFinish}>
        Terminer le stage
      </button>
    </div>
  );
}

/** Ce qu'une destination change, en pastilles. */
function destChips(d: CampDest): { text: string; tone: 'good' | 'bad' | 'info' }[] {
  const x = CAMP_DESTS[d];
  const out: { text: string; tone: 'good' | 'bad' | 'info' }[] = [];
  if (x.growth > 1)
    out.push({
      text: `Progrès +${Math.round((x.growth - 1) * 100)} %`,
      tone: 'good',
    });
  if (x.fatigue !== 1)
    out.push({
      text: `Fatigue ${x.fatigue > 1 ? '+' : '−'}${Math.round(Math.abs(x.fatigue - 1) * 100)} %`,
      tone: x.fatigue > 1 ? 'bad' : 'good',
    });
  if (x.rest > 1) out.push({ text: `Récupération ×${num(x.rest)}`, tone: 'good' });
  if (x.cohesion) out.push({ text: `Cohésion +${x.cohesion}`, tone: 'info' });
  if (out.length === 0) out.push({ text: 'Rien de spécial', tone: 'info' });
  return out;
}

/** Avant la première séance de présaison : où partir ? Trois grandes images, leur prix et ce qu'elles changent. */
function DestPicker({ game, onAuto }: { game: Game; onAuto: () => void }) {
  const go = useStore((s) => s.campDest);
  const [picked, setPicked] = useState<CampDest>('club');
  const refusal = destRefusal(game, picked);
  const cost = destCost(game, picked);
  return (
    <div className="camp-dests-wrap">
      <h3>Où part le groupe ?</h3>
      <div className="camp-dests" role="radiogroup" aria-label="La destination du stage">
        {CAMP_DEST_KEYS.map((k) => {
          const c = destCost(game, k);
          const broke = game.cash < c;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === picked}
              className={`camp-dest${k === picked ? ' is-picked' : ''}${broke ? ' is-broke' : ''}`}
              onClick={() => setPicked(k)}
            >
              <DestArt dest={k} />
              <span className="camp-dest-body">
                <strong>{CAMP_DESTS[k].label}</strong>
                <span className={c === 0 ? 'camp-dest-cost is-free' : 'camp-dest-cost'}>{c === 0 ? 'Gratuit' : `−${fmtMoney(c)}`}</span>
                <span className="camp-dest-chips">
                  {destChips(k).map((x) => (
                    <span key={x.text} className={`camp-gain is-${x.tone === 'bad' ? 'bad' : x.tone === 'good' ? 'good' : 'info'}`}>
                      {x.text}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="camp-actions">
        <button type="button" className="btn btn-primary btn-big" disabled={refusal !== null} onClick={() => go(picked)}>
          <Icon name="away" /> {refusal ? 'Caisse insuffisante' : cost > 0 ? `Partir · ${fmtMoney(cost)}` : 'Rester au club'}
        </button>
        <button type="button" className="btn" onClick={onAuto}>
          Laisser l’adjoint finir
        </button>
      </div>
    </div>
  );
}

const TIER_COLOR: Record<FriendlyTier, string> = {
  local: '#2f9e62',
  egal: '#2f7fd1',
  grand: '#d9a521',
};

/** Les trois affiches du match amical. */
function FriendlyPicker({ game, tier, onPick }: { game: Game; tier: FriendlyTier; onPick: (t: FriendlyTier) => void }) {
  const offers = friendlyOffers(game);
  const mine = game.clubs[game.userClubId];
  const level = Math.round(clubLevel(game, game.userClubId));
  const chosen = offers.some((o) => o.tier === tier) ? tier : (offers.find((o) => o.tier === 'egal') ?? offers[0])?.tier;
  return (
    <div className="camp-posters" role="radiogroup" aria-label="L'adversaire du match amical">
      {offers.map((o) => (
        <Poster key={o.tier} game={game} o={o} mine={mine.id} level={level} picked={o.tier === chosen} onPick={() => onPick(o.tier)} />
      ))}
    </div>
  );
}

function Poster({ game, o, mine, level, picked, onPick }: { game: Game; o: FriendlyOffer; mine: number; level: number; picked: boolean; onPick: () => void }) {
  const opp = game.clubs[o.opp];
  const gap = o.level - level;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={picked}
      className={picked ? 'camp-poster is-picked' : 'camp-poster'}
      style={{ ['--tier' as string]: TIER_COLOR[o.tier] }}
      onClick={onPick}
      aria-label={`${FRIENDLY_LABEL[o.tier]} : ${opp.name}, niveau ${o.level} contre ${level}, recette ${fmtMoney(o.gate)}`}
    >
      <span className="camp-poster-tier">{FRIENDLY_LABEL[o.tier]}</span>
      <span className="camp-poster-vs">
        <Crest club={game.clubs[mine]} size={34} />
        <b>VS</b>
        <Crest club={opp} size={34} />
      </span>
      <span className="camp-poster-name">{opp.name}</span>
      <span className={gap > 4 ? 'camp-poster-lvl is-hard' : gap < -4 ? 'camp-poster-lvl is-easy' : 'camp-poster-lvl'}>
        niv. {o.level}{' '}
        <small>
          ({gap > 0 ? '+' : gap < 0 ? '−' : ''}
          {Math.abs(gap)})
        </small>
      </span>
      <span className="camp-poster-gain">
        <span>
          <Icon name="euro" /> +{fmtMoney(o.gate)}
        </span>
        {o.fans > 0 && (
          <span>
            <Icon name="fans" /> +{o.fans}
          </span>
        )}
      </span>
    </button>
  );
}

/** Le score du match amical, dans le compte rendu de la séance. */
function FriendlyScore({ game, f }: { game: Game; f: CampFriendly }) {
  const win = f.gf > f.ga;
  const draw = f.gf === f.ga;
  return (
    <div className={`camp-score ${win ? 'is-win' : draw ? 'is-draw' : 'is-loss'}`} style={{ ['--tier' as string]: TIER_COLOR[f.tier] }}>
      <Crest club={game.clubs[game.userClubId]} size={40} />
      <span className="camp-score-mid">
        <span className="camp-score-num">
          {f.gf} – {f.ga}
        </span>
        <span className="camp-score-opp">{game.clubs[f.opp].name}</span>
      </span>
      <Crest club={game.clubs[f.opp]} size={40} />
      <span className="camp-score-gain">
        <span>
          <Icon name="euro" /> +{fmtMoney(f.gate)}
        </span>
        {f.fans > 0 && (
          <span>
            <Icon name="fans" /> +{f.fans}
          </span>
        )}
      </span>
    </div>
  );
}

// ---------- Les tests physiques ----------

const TESTS: {
  key: CampTestKey;
  label: string;
  unit: string;
  art: CampDrill;
  digits: number;
}[] = [
  { key: 'sprint', label: '30 mètres', unit: 's', art: 'physique', digits: 2 },
  {
    key: 'vma',
    label: 'Endurance (VMA)',
    unit: 'km/h',
    art: 'collectif',
    digits: 1,
  },
  { key: 'force', label: 'Force', unit: 'kg', art: 'puissance', digits: 1 },
];

/** Le premier jour : l'invitation à passer les tests physiques. */
function TestsInvite({ onRun }: { onRun: () => void }) {
  return (
    <div className="camp-tests-invite">
      <span className="camp-tests-arts" aria-hidden="true">
        {TESTS.map((t) => (
          <DrillArt key={t.key} drill={t.art} size={40} />
        ))}
      </span>
      <span className="camp-tests-text">
        <strong>Jour 1 : tests physiques</strong>
        <span>Sprint, endurance, force et bilan médical. Gratuit, sans fatigue.</span>
      </span>
      <button type="button" className="btn btn-primary" onClick={onRun}>
        <Icon name="clock" /> Passer les tests
      </button>
    </div>
  );
}

/** Les résultats des tests : le podium de chaque épreuve, puis ce que le bilan médical a appris. */
function TestsView({ game, camp, tests }: { game: Game; camp: Camp; tests: CampTests }) {
  const byId = new Map([...userSquad(game), ...(camp.trials ?? []).map((t) => t.player)].map((p) => [p.id, p]));
  const trialIds = new Set((camp.trials ?? []).map((t) => t.player.id));
  const fragile = fragileOf(game, tests);
  const solid = userSquad(game).filter((p) => tests.learned.includes(p.id) && hiddenOf(p).rob >= 4);
  return (
    <div className="camp-tests">
      <div className="camp-tests-grid">
        {TESTS.map((t) => {
          const sorted = [...tests.rows].sort((a, b) => (TEST_BEST[t.key] === 'low' ? a[t.key] - b[t.key] : b[t.key] - a[t.key]));
          const avg = tests.rows.reduce((s, r) => s + r[t.key], 0) / Math.max(1, tests.rows.length);
          return (
            <div key={t.key} className="camp-test">
              <p className="camp-test-head">
                <DrillArt drill={t.art} size={28} />
                <strong>{t.label}</strong>
              </p>
              <ol>
                {sorted.slice(0, 3).map((r, i) => {
                  const p = byId.get(r.id);
                  return p ? (
                    <li key={r.id} className={`is-${i + 1}`}>
                      <Portrait p={p} size={28} />
                      <span className="camp-test-name">
                        {shortName(p)}
                        {trialIds.has(p.id) && <small> essai</small>}
                      </span>
                      <b>
                        {r[t.key].toLocaleString('fr-FR', {
                          minimumFractionDigits: t.digits,
                          maximumFractionDigits: t.digits,
                        })}{' '}
                        <small>{t.unit}</small>
                      </b>
                    </li>
                  ) : null;
                })}
              </ol>
              <p className="camp-test-avg">
                moyenne{' '}
                {avg.toLocaleString('fr-FR', {
                  maximumFractionDigits: t.digits,
                })}{' '}
                {t.unit}
              </p>
            </div>
          );
        })}
      </div>
      {tests.learned.length > 0 && (
        <div className="camp-medical">
          <span className="camp-medical-head">
            <Icon name="medic" /> Bilan médical : robustesse connue
          </span>
          <span className="camp-gains">
            {fragile.map((p) => (
              <span key={p.id} className="camp-gain is-bad" title={HIDDEN_WORDS.rob[hiddenOf(p).rob - 1]}>
                {shortName(p)} · {HIDDEN_WORDS.rob[hiddenOf(p).rob - 1].toLowerCase()}
              </span>
            ))}
            {solid.slice(0, 4).map((p) => (
              <span key={p.id} className="camp-gain is-good" title={HIDDEN_WORDS.rob[hiddenOf(p).rob - 1]}>
                {shortName(p)} · {HIDDEN_WORDS.rob[hiddenOf(p).rob - 1].toLowerCase()}
              </span>
            ))}
            {fragile.length === 0 && solid.length === 0 && <span className="camp-gain is-muted">personne de fragile</span>}
          </span>
        </div>
      )}
    </div>
  );
}

// ---------- Les joueurs à l'essai ----------

/** Les joueurs à l'essai : leur niveau en fourchette, qui se resserre ; on peut les signer ou les renvoyer. */
function TrialsStrip({ game, camp, end }: { game: Game; camp: Camp; end?: boolean }) {
  const sign = useStore((s) => s.signTrial);
  const release = useStore((s) => s.releaseTrial);
  const trials = (camp.trials ?? []).filter((t) => !t.gone);
  if (trials.length === 0) return null;
  return (
    <div className="camp-trials">
      <p className="camp-trials-head">
        <Icon name="eye" /> À l’essai
        <span className="muted small">{end ? 'ceux que tu ne signes pas repartent' : 'chaque séance en dit plus'}</span>
      </p>
      <ul>
        {trials.map((t) => (
          <TrialCard key={t.player.id} game={game} t={t} onSign={() => sign(t.player.id)} onRelease={() => release(t.player.id)} />
        ))}
      </ul>
    </div>
  );
}

function TrialCard({ game, t, onSign, onRelease }: { game: Game; t: Trial; onSign: () => void; onRelease: () => void }) {
  const p = t.player;
  const guess = trialGuess(t);
  const refusal = t.signed ? null : trialRefusal(game, p.id);
  const exact = guess.lo === guess.hi;
  return (
    <li className={t.signed ? 'camp-trial is-signed' : 'camp-trial'}>
      <Portrait p={p} size={48} />
      <span className="camp-trial-body">
        <span className="camp-trial-name">
          <PosBadge pos={p.pos} small /> {shortName(p)} <small>{p.age} ans</small>
        </span>
        <span className="camp-trial-guess">
          <b className={exact ? 'is-known' : undefined}>niv. {exact ? guess.lo : `${guess.lo}–${guess.hi}`}</b>
          <span>pot. {guess.potLo === guess.potHi ? guess.potLo : `${guess.potLo}–${guess.potHi}`}</span>
        </span>
        <span className="camp-trial-fog" style={{ ['--v' as string]: guess.known }} title={`Connu à ${Math.round(guess.known * 100)} %`} />
      </span>
      {t.signed ? (
        <Tag tone="good">signé</Tag>
      ) : (
        <span className="camp-trial-actions">
          <button type="button" className="btn btn-small btn-primary" disabled={refusal !== null} title={refusal ?? undefined} onClick={onSign}>
            Signer · {num(freeWage(p))} k€
          </button>
          <button type="button" className="btn btn-small" onClick={onRelease} aria-label={`Renvoyer ${p.first} ${p.last}`}>
            ✕
          </button>
        </span>
      )}
    </li>
  );
}

// ---------- Les imprévus ----------

/** Ce qu'un choix coûte ou rapporte, en pastilles. */
function effectChips(game: Game, e: CampEffect): { icon: IconName; text: string; tone: 'good' | 'bad' }[] {
  const out: { icon: IconName; text: string; tone: 'good' | 'bad' }[] = [];
  const add = (icon: IconName, label: string, v: number | undefined) => {
    if (v)
      out.push({
        icon,
        text: `${label} ${signed(v)}`,
        tone: v > 0 ? 'good' : 'bad',
      });
  };
  add('users', 'Groupe', e.cohesion);
  add('bolt', 'Fraîcheur', e.fresh);
  const cash = effectCash(game, e);
  if (cash)
    out.push({
      icon: 'euro',
      text: `${cash > 0 ? '+' : '−'}${fmtMoney(Math.abs(cash))}`,
      tone: cash > 0 ? 'good' : 'bad',
    });
  add('fans', 'Supporters', e.fans);
  add('heart', 'Moral', e.morale);
  if (e.days) out.push({ icon: 'chart', text: 'Progrès', tone: 'good' });
  add('bolt', 'Sa fraîcheur', e.pfresh);
  if (e.seen) out.push({ icon: 'eye', text: 'Mieux connu', tone: 'good' });
  return out;
}

/** L'imprévu à trancher : sa carte illustrée, le joueur concerné, et deux choix. */
function EventCard({ game, camp, ev }: { game: Game; camp: Camp; ev: CampEvent }) {
  const choose = useStore((s) => s.campEvent);
  const info = CAMP_EVENTS[ev.key];
  const p = eventPlayer(game, camp, ev);
  return (
    <div className="camp-event" style={{ ['--event' as string]: EVENT_COLOR[ev.key] }} aria-live="polite">
      <div className="camp-event-head">
        <EventArt k={ev.key} size={64} />
        <span className="camp-event-title">
          <span className="camp-event-kicker">
            <Icon name="alert" /> Imprévu
          </span>
          <strong>{info.title}</strong>
          <span className="camp-event-text">{eventText(game, camp, ev)}</span>
        </span>
        {p && <Portrait p={p} size={56} />}
      </div>
      <div className="camp-event-choices">
        {info.choices.map((c, i) => (
          <button key={c.label} type="button" className="camp-choice" onClick={() => choose(i as 0 | 1)}>
            <strong>
              {c.label}
              {i === info.adjoint && (
                <span className="camp-tile-advice" title="Le conseil de l’adjoint">
                  <Icon name="whistle" />
                </span>
              )}
            </strong>
            <span className="camp-gains">
              {effectChips(game, c.effect).map((x) => (
                <span key={x.text} className={`camp-gain is-${x.tone}`}>
                  <Icon name={x.icon} /> {x.text}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** L'imprévu qu'on vient de trancher, en rappel jusqu'à la séance suivante. */
function EventDone({ game, ev }: { game: Game; ev: CampEvent }) {
  const info = CAMP_EVENTS[ev.key];
  const c = info.choices[ev.choice ?? info.adjoint];
  return (
    <p className="camp-event-done" style={{ ['--event' as string]: EVENT_COLOR[ev.key] }}>
      <EventArt k={ev.key} size={32} />
      <span>
        <strong>{info.title}</strong> · {c.label}
      </span>
      <span className="camp-gains">
        {effectChips(game, c.effect).map((x) => (
          <span key={x.text} className={`camp-gain is-${x.tone}`}>
            <Icon name={x.icon} /> {x.text}
          </span>
        ))}
      </span>
    </p>
  );
}
