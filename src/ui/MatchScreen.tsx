import { useEffect, useRef, useState } from 'react';
import { CUP_ROUND_NAMES } from '../core/cup';
import { EURO_ROUND_NAMES } from '../core/euro';
import { createUserMatch, type UserFixture } from '../core/game';
import {
  controlShare, FULL_TIME, maxSubs, rateMatch, resultOf, setTactic, stepMinute, substitute, swapSlots,
  type MatchEvent, type MatchState, type PlayerMap,
} from '../core/match';
import { applyChoice, nextMoment } from '../core/moments';
import { STYLE_LABEL } from '../core/ratings';
import type { Game, Tactic } from '../core/types';
import { useStore } from '../store';
import { Crest, EventIcon, fmtRating, ratingClass, StyleDuel, TacticControls, TeamTag } from './bits';
import { LineupBoard } from './LineupBoard';
import { OrdersControls } from './orders';
import { xgOf } from '../core/stats';
import { ordersOf } from '../core/orders';
import { Pitch2D, type Scene } from './Pitch2D';
import { sfx } from './sfx';

/** Durée d'une occasion mise en scène, à vitesse ×1. */
const SCENE_MS = 2100;
const SHOT_TYPES = ['goal', 'save', 'miss', 'post'];
const isShot = (e: MatchEvent): boolean => SHOT_TYPES.includes(e.type);
/** Les occasions importantes sont jouées sur le terrain ; les tirs lointains ratés ne le sont pas. */
const isStaged = (e: MatchEvent): boolean => isShot(e) && e.weight >= 1 && e.side !== -1;

export function MatchScreen() {
  const game = useStore((s) => s.game)!;
  const go = useStore((s) => s.go);
  // Le match est créé une seule fois : il vit ensuite en dehors de la sauvegarde jusqu'au coup de sifflet final.
  const [init] = useState(() => createUserMatch(game));
  if (!init) {
    return (
      <main className="page">
        <section className="card">
          <p>Aucun match à jouer pour le moment.</p>
          <button type="button" className="btn btn-primary" onClick={() => go('club')}>
            Revenir au club
          </button>
        </section>
      </main>
    );
  }
  return <LiveMatch game={game} match={init.match} pm={init.pm} uf={init.uf} />;
}

function LiveMatch({ game, match: m, pm, uf }: { game: Game; match: MatchState; pm: PlayerMap; uf: UserFixture }) {
  const commitRound = useStore((s) => s.commitRound);
  const go = useStore((s) => s.go);
  const sound = useStore((s) => s.sound);
  const toggleSound = useStore((s) => s.toggleSound);
  const me = uf.side;
  const them: 0 | 1 = me === 0 ? 1 : 0;

  const [, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [panel, setPanel] = useState(false);
  /** Dans le panneau tactique : les joueurs (changements) ou les consignes d'équipe. */
  const [ordersView, setOrdersView] = useState(false);
  /** Nombre d'événements déjà montrés au joueur : le score ne change qu'une fois l'action jouée. */
  const [revealed, setRevealed] = useState(0);
  const [scene, setScene] = useState<Scene | null>(null);
  const sceneCount = useRef(0);
  const momentRef = useRef<HTMLElement>(null);
  const bump = (): void => setTick((t) => t + 1);

  useEffect(() => sfx.setEnabled(sound), [sound]);

  const next: MatchEvent | undefined = m.events[revealed];
  const caughtUp = !next && !scene;
  // La décision à prendre, s'il y en a une : elle attend que l'action en cours soit terminée.
  const moment = caughtUp ? nextMoment(m, me, pm) : null;
  const momentKey = moment ? `${moment.id}-${m.minute}` : '';

  useEffect(() => {
    if (!momentKey) return;
    sfx.ping();
    momentRef.current?.focus();
  }, [momentKey]);

  // Le coup de pied du tireur, aux deux tiers de la scène.
  useEffect(() => {
    if (!scene) return;
    const id = setTimeout(() => sfx.kick(), scene.ms * 0.65);
    return () => clearTimeout(id);
  }, [scene]);

  // La boucle du match : jouer la scène en cours, montrer l'événement suivant, ou avancer d'une minute.
  useEffect(() => {
    if (panel || moment) return;

    if (scene) {
      if (next === scene.ev) {
        // L'issue du tir tombe aux 85 % de la scène : c'est là que le score change.
        const id = setTimeout(() => {
          if (next.type === 'goal') (next.side === me ? sfx.cheer : sfx.groan)();
          else sfx.ooh();
          setRevealed((r) => r + 1);
        }, scene.ms * 0.85);
        return () => clearTimeout(id);
      }
      const celebrate = scene.ev.type === 'goal' ? 1100 / Math.sqrt(speed) : 0;
      const id = setTimeout(() => setScene(null), scene.ms * 0.15 + celebrate);
      return () => clearTimeout(id);
    }

    if (next) {
      const id = setTimeout(() => {
        if (isStaged(next)) {
          setScene({ id: ++sceneCount.current, ev: next, ms: SCENE_MS / Math.sqrt(speed) });
          return;
        }
        if (next.type === 'half') sfx.whistle();
        if (next.type === 'full') sfx.whistleEnd();
        setRevealed((r) => r + 1);
      }, 0);
      return () => clearTimeout(id);
    }

    if (!running || m.finished) return;
    const id = setTimeout(() => {
      stepMinute(m, pm);
      // Pauses : la mi-temps, et l'avant-prolongation en coupe.
      if (m.minute === 45 || (m.aet && m.minute === FULL_TIME) || m.finished) setRunning(false);
      bump();
    }, 520 / speed);
    return () => clearTimeout(id);
  });

  const [home, away] = m.teams;
  const clubs = [game.clubs[home.clubId], game.clubs[away.clubId]] as const;
  const mine = m.teams[me];
  const theirs = m.teams[them];
  const seen = m.events.slice(0, revealed);
  const goals = seen.filter((e) => e.type === 'goal');
  const score: [number, number] = [goals.filter((e) => e.side === 0).length, goals.filter((e) => e.side === 1).length];
  const shots = (side: 0 | 1, onTarget = false): number =>
    seen.filter((e) => e.side === side && (onTarget ? e.type === 'goal' || e.type === 'save' : isShot(e))).length;
  const shown = seen.filter((e) => e.weight >= 1).reverse();
  const over = m.finished && caughtUp;
  const halftime = m.minute === 45 && !running && caughtUp;
  const beforeExtra = m.aet && m.minute === FULL_TIME && !running && caughtUp;
  const poss = m.minute > 0 ? Math.round((100 * m.poss) / m.minute) : 50;
  const goalFlash = scene && scene.ev.type === 'goal' && next !== scene.ev ? scene.ev : null;

  const status = over
    ? m.aet
      ? 'Terminé après prolongation'
      : 'Terminé'
    : m.minute === 0
      ? 'Avant-match'
      : halftime
        ? 'Mi-temps'
        : beforeExtra
          ? 'Avant la prolongation'
          : m.minute > FULL_TIME
            ? `Prolongation · ${m.minute}'`
            : `${m.minute}'`;
  const mainLabel = running
    ? 'Mettre en pause'
    : m.minute === 0
      ? "Donner le coup d'envoi"
      : halftime
        ? 'Lancer la seconde période'
        : beforeExtra
          ? 'Lancer la prolongation'
          : 'Reprendre le match';

  const toggleRun = (): void => {
    sfx.unlock();
    if (!running && (m.minute === 0 || halftime || beforeExtra)) sfx.whistle();
    setPanel(false);
    setRunning(!running);
  };

  const skipToEnd = (): void => {
    while (!m.finished) stepMinute(m, pm);
    setScene(null);
    setRevealed(m.events.length);
    setRunning(false);
    setPanel(false);
  };

  const choose = (choiceId: string): void => {
    if (!moment) return;
    sfx.unlock();
    applyChoice(m, me, moment.id, choiceId, pm);
    bump();
  };

  const changeTactic = (t: Tactic): void => {
    setTactic(m, me, t, pm);
    bump();
  };

  const swap = (a: number, b: number): void => {
    const ia = mine.on.indexOf(a);
    const ib = mine.on.indexOf(b);
    if (ia >= 0 && ib >= 0) swapSlots(m, me, ia, ib);
    else if (ia >= 0) substitute(m, me, a, b, pm);
    else if (ib >= 0) substitute(m, me, b, a, pm);
    bump();
  };

  const scorersOf = (side: 0 | 1): string =>
    goals
      .filter((e) => e.side === side)
      .map((e) => `${pm.get(e.playerId!)?.last ?? ''} ${e.minute}'`)
      .join(', ');

  // En coupe, un match nul se règle aux tirs au but.
  const pens = over ? m.pens : null;
  // Les notes ne se calculent qu'une fois le match fini.
  const rated = over ? rateMatch(m, pm) : null;
  const outcome = score[me] !== score[them] ? score[me] - score[them] : pens ? pens[me] - pens[them] : 0;
  const verdict = pens
    ? outcome > 0
      ? 'Qualifié aux tirs au but !'
      : 'Éliminé aux tirs au but'
    : outcome > 0
      ? uf.kind !== 'league' ? (m.aet ? 'Qualifié en prolongation !' : 'Qualifié !') : 'Victoire !'
      : outcome < 0
        ? uf.kind !== 'league' ? (m.aet ? 'Éliminé en prolongation' : 'Éliminé') : 'Défaite'
        : 'Match nul';

  const tacticOpen = panel && !over && !moment;

  return (
    <div className="shell shell-match">
    <main className="main">
    <div className="screen screen-match">
      <div className="col">
      <section className="card score fill" aria-label="Score">
        <p className="kicker center">
          {clubs[them].id === game.rivalId ? 'Derby · ' : ''}
          {uf.kind === 'euro'
            ? `Coupe d'Europe · ${EURO_ROUND_NAMES[game.euro.round]}`
            : uf.kind === 'cup'
              ? `Coupe · ${CUP_ROUND_NAMES[game.cup.round]}`
              : `Journée ${game.round + 1}`}{' '}
          · <span aria-live="polite">{status}</span>
        </p>
        <div className="score-row">
          <div className="score-team">
            <Crest club={clubs[0]} size={44} />
            <strong>{clubs[0].name}</strong>
            <span className="muted small">{scorersOf(0)}</span>
          </div>
          <div className="score-num" aria-label={`${score[0]} à ${score[1]}`}>
            <span key={`h${score[0]}`} className={score[0] > 0 ? 'score-pop' : ''}>{score[0]}</span>
            <span className="score-sep">–</span>
            <span key={`a${score[1]}`} className={score[1] > 0 ? 'score-pop' : ''}>{score[1]}</span>
          </div>
          <div className="score-team">
            <Crest club={clubs[1]} size={44} />
            <strong>{clubs[1].name}</strong>
            <span className="muted small">{scorersOf(1)}</span>
          </div>
        </div>
        <div className="timeline" aria-hidden="true">
          <span className="timeline-fill" style={{ width: `${(m.minute / m.end) * 100}%` }} />
          <span className="timeline-half" style={{ left: `${(45 / m.end) * 100}%` }} />
          {m.aet && <span className="timeline-half timeline-extra" style={{ left: `${(FULL_TIME / m.end) * 100}%` }} />}
          {goals.map((e, i) => (
            <span key={i} className={`timeline-goal side-${e.side}`} style={{ left: `${(e.minute / m.end) * 100}%` }} />
          ))}
        </div>

        {/* Le terrain reste monté pendant la pause tactique : il reprend là où il en était. */}
        <div className={`stage${goalFlash ? (goalFlash.side === me ? ' stage-good' : ' stage-bad') : ''}`} hidden={tacticOpen}>
          <Pitch2D
            m={m}
            pm={pm}
            colors={[clubs[0].colors, clubs[1].colors]}
            scene={scene}
            active={running && !panel && !moment}
            speed={speed}
            share={m.minute > 0 ? controlShare(m, pm) : 0.5}
            me={me}
          />
          {goalFlash && (
            <p key={scene!.id} className={`goal-banner ${goalFlash.side === me ? 'goal-good' : 'goal-bad'}`}>
              {goalFlash.side === me ? 'BUT !' : 'But encaissé'}
            </p>
          )}
        </div>
        {!tacticOpen && (
          <p className="live-line" aria-live="polite">
            {shown[0] ? (
              <>
                {shown[0].minute}' —{' '}
                {shown[0].side !== -1 && <TeamTag club={clubs[shown[0].side]} mine={shown[0].side === me} />} <EventIcon type={shown[0].type} />
                {shown[0].text}
              </>
            ) : (
              "Les deux équipes sont prêtes. Donne le coup d'envoi."
            )}
          </p>
        )}
        {tacticOpen && (
          <div className="match-tactic">
            <div className="card-head">
              <h2>Tactique et changements</h2>
              <div className="tabs" role="group" aria-label="Panneau tactique">
                <button type="button" className={ordersView ? 'seg-btn' : 'seg-btn is-on'} aria-pressed={!ordersView} onClick={() => setOrdersView(false)}>
                  Joueurs
                </button>
                <button type="button" className={ordersView ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={ordersView} onClick={() => setOrdersView(true)}>
                  Consignes
                </button>
              </div>
            </div>
            <p className="muted small">
              Le match est en pause. En face : {theirs.tactic.formation} · {STYLE_LABEL[theirs.tactic.style]}.
            </p>
            <StyleDuel mine={mine.tactic.style} theirs={theirs.tactic.style} />
            <TacticControls value={mine.tactic} onChange={changeTactic} row />
            {ordersView ? (
              <OrdersControls value={ordersOf(mine.tactic)} onChange={(o) => changeTactic({ ...mine.tactic, orders: o })} compact />
            ) : (
            <LineupBoard
              formation={mine.tactic.formation}
              on={mine.on}
              bench={mine.bench}
              pm={pm}
              onSwap={swap}
              energy={mine.energy}
              benchTitle={`Remplaçants · ${mine.subs} changement${mine.subs > 1 ? 's' : ''} sur ${maxSubs(m)}`}
              benchLocked={mine.subs >= maxSubs(m)}
              sentOff={mine.sentOff}
              hurt={mine.hurt}
            />
            )}
          </div>
        )}
      </section>
      </div>

      <div className="col">
      {over ? (
        <section className={`card banner ${outcome > 0 ? 'banner-good' : outcome < 0 ? 'banner-bad' : ''}`}>
          <h2 className="verdict">{verdict}</h2>
          <p className="lead">
            {clubs[0].name} {score[0]} – {score[1]} {clubs[1].name}
            {m.aet ? ' après prolongation' : ''}
            {pens ? ` · tirs au but ${pens[0]} à ${pens[1]}` : ''}
          </p>
          {rated?.motm != null && pm.get(rated.motm) && (
            <p className="motm">
              <span className="motm-star" aria-hidden="true">★</span> Homme du match : <strong>{pm.get(rated.motm)!.first} {pm.get(rated.motm)!.last}</strong>{' '}
              <span className="muted">
                ({m.teams[0].on.includes(rated.motm) || m.teams[0].off.includes(rated.motm) ? clubs[0].short : clubs[1].short},{' '}
                {fmtRating(rated.ratings.find((x) => x.playerId === rated.motm)!.rating)})
              </span>
            </p>
          )}
          {rated && (
            <ul className="match-ratings" aria-label="Notes de ton équipe">
              {[...mine.on, ...mine.off]
                .map((id) => ({ p: pm.get(id), r: rated.ratings.find((x) => x.playerId === id)?.rating }))
                .filter((x): x is { p: NonNullable<typeof x.p>; r: number } => !!x.p && x.r !== undefined)
                .sort((a, b) => b.r - a.r)
                .map(({ p, r }) => (
                  <li key={p.id} className={ratingClass(r)}>
                    <span className="rating-name">{p.last}</span>
                    <strong>{fmtRating(r)}</strong>
                  </li>
                ))}
            </ul>
          )}
          <button type="button" className="btn btn-primary btn-big" onClick={() => commitRound(uf, resultOf(m, pm))}>
            Voir les autres résultats
          </button>
        </section>
      ) : moment ? (
        <section className="card moment" ref={momentRef} tabIndex={-1} aria-labelledby="moment-title">
          <p className="kicker">À toi de décider</p>
          <h2 id="moment-title">{moment.title}</h2>
          <p className="lead">{moment.text}</p>
          <div className="choices">
            {moment.choices.map((c) => (
              <button key={c.id} type="button" className="choice" onClick={() => choose(c.id)}>
                <strong>{c.label}</strong>
                <span>{c.detail}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="card controls">
          <div className="actions">
            <button type="button" className="btn btn-primary btn-big" onClick={toggleRun}>
              {mainLabel}
            </button>
            <button type="button" className="btn" aria-expanded={panel} disabled={!caughtUp} onClick={() => setPanel(!panel)}>
              {panel ? 'Fermer la tactique' : 'Tactique et changements'}
            </button>
          </div>
          <div className="actions">
            <div className="seg-row" role="group" aria-label="Vitesse du match">
              {[1, 2, 4].map((s) => (
                <button key={s} type="button" className={s === speed ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={s === speed} onClick={() => setSpeed(s)}>
                  ×{s}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-quiet" aria-pressed={sound} onClick={() => { sfx.unlock(); toggleSound(); }}>
              {sound ? 'Couper le son' : 'Activer le son'}
            </button>
            <button type="button" className="btn btn-quiet" onClick={skipToEnd}>
              Aller au coup de sifflet final
            </button>
            {m.minute === 0 && (
              <button type="button" className="btn btn-quiet" onClick={() => go('club')}>
                Revenir au club
              </button>
            )}
          </div>
        </section>
      )}

        <section className="card">
          <h2>Statistiques</h2>
          <Stat label="Possession" a={`${poss} %`} b={`${100 - poss} %`} ratio={poss / 100} />
          <Stat label="Tirs" a={shots(0)} b={shots(1)} ratio={shots(0) / Math.max(1, shots(0) + shots(1))} />
          <Stat label="Tirs cadrés" a={shots(0, true)} b={shots(1, true)} ratio={shots(0, true) / Math.max(1, shots(0, true) + shots(1, true))} />
          <Stat
            label="Buts attendus (xG)"
            a={xgOf(seen, 0).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            b={xgOf(seen, 1).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
            ratio={xgOf(seen, 0) / Math.max(0.01, xgOf(seen, 0) + xgOf(seen, 1))}
          />
          <p className="muted small">
            {clubs[0].short} : {home.tactic.formation} · {STYLE_LABEL[home.tactic.style]} — {clubs[1].short} : {away.tactic.formation} ·{' '}
            {STYLE_LABEL[away.tactic.style]}
          </p>
        </section>

        <section className="card fill">
          <h2>Le fil du match</h2>
          {shown.length === 0 ? (
            <p className="muted">Les temps forts s'afficheront ici dès le coup d'envoi.</p>
          ) : (
            <ol className="feed" reversed>
              {shown.map((e, i) => (
                <li key={shown.length - i} className={`feed-item type-${e.type}${e.side === me ? ' is-mine' : ''}${e.weight === 2 ? ' is-big' : ''}`}>
                  <span className="feed-min">{e.minute}'</span>
                  {/* Le sigle du club dit à qui revient l'action : la couleur seule ne suffit pas. */}
                  {e.side === -1 ? <span aria-hidden="true" /> : <TeamTag club={clubs[e.side]} mine={e.side === me} />}
                  <span>
                    <EventIcon type={e.type} />
                    {e.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
    </main>
    </div>
  );
}

function Stat({ label, a, b, ratio }: { label: string; a: number | string; b: number | string; ratio: number }) {
  return (
    <div className="stat">
      <div className="stat-row">
        <strong>{a}</strong>
        <span className="muted">{label}</span>
        <strong>{b}</strong>
      </div>
      <div className="stat-bar" aria-hidden="true">
        <span style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
    </div>
  );
}
