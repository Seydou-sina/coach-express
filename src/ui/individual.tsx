// L'entraînement individuel (Équipe › Entraînement, voir core/individual.ts) : on choisit un joueur qui progresse
// encore, puis un exercice ; la jauge montre d'avance ce que la séance va remplir, et ce qu'elle coûtera en fraîcheur.
// Après la séance, ses gains s'affichent sous la jauge. En bas, l'entraîneur particulier : l'engager pour ce joueur, ou
// voir les journées qui restent à son contrat.

import { useState } from 'react';
import { DETAIL_LABEL, familiesOf, FAMILY_OF } from '../core/attributes';
import { STAT_LABEL } from '../core/development';
import { freshOf } from '../core/fresh';
import {
  SOLO_BASE,
  SOLO_CENTRE,
  soloCandidates,
  soloDone,
  soloFresh,
  soloGauge,
  soloKeys,
  soloLeft,
  soloRefusal,
  soloRisk,
  soloSlots,
  TUTOR_ROUNDS,
  tutorCost,
  tutorOf,
  tutorRefusal,
  type SoloReport,
} from '../core/individual';
import { GAUGE, TUTOR_BOOST } from '../core/progress';
import { ovr } from '../core/ratings';
import { SESSIONS, type SessionKey } from '../core/training';
import type { Game, Player, Pos } from '../core/types';
import { plural } from '../core/util';
import { fmtMoney } from '../core/values';
import { useStore } from '../store';
import { shortName } from './bits';
import { SoloArt, soloColor } from './campArt';
import { Head, Icon, Info, Meter } from './ds';
import { Portrait } from './Portrait';

/** L'exercice proposé d'abord : le cœur de son métier. */
const FIRST: Record<Pos, SessionKey> = { G: 'gardiens', D: 'defense', M: 'passes', A: 'finition' };
/** Les noms courts des exercices, pour les tuiles. */
const SHORT: Partial<Record<SessionKey, string>> = {
  finition: 'Finition',
  passes: 'Passes',
  technique: 'Dribble',
  defense: 'Tacle',
  physique: 'Vitesse',
  puissance: 'Force',
  mental: 'Mental',
  gardiens: 'Gardien',
};

const num = (x: number): string => x.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const short = (s: string): string => s.slice(0, 3).toUpperCase();

export function SoloCard({ game }: { game: Game }) {
  const play = useStore((s) => s.playSolo);
  const hire = useStore((s) => s.hireTutor);
  const openSheet = useStore((s) => s.openSheet);
  const [pickedId, setPicked] = useState<number | null>(null);
  const [drill, setDrill] = useState<SessionKey | null>(null);
  const candidates = soloCandidates(game);
  const tutor = tutorOf(game);
  const done = soloDone(game);
  const slots = soloSlots(game);
  const left = soloLeft(game);
  const p = candidates.find((x) => x.id === pickedId) ?? candidates.find((x) => x.id === tutor?.p.id) ?? candidates[0];
  return (
    <section className="card solo-card">
      <Head title="Entraînement individuel">
        <span className="solo-week" role="img" aria-label={`${plural(left, 'séance')} sur ${slots} cette semaine`}>
          {Array.from({ length: slots }, (_, i) => (
            <i key={i} className={i < left ? 'is-on' : undefined} />
          ))}
          <span>{left}</span>
        </span>
      </Head>
      {!p ? (
        <p className="muted">
          Personne ne progresse plus dans l'effectif : les séances particulières sont pour les joueurs de 28 ans ou moins, sous leur potentiel.
        </p>
      ) : (
        <>
          <ul className="solo-picks" aria-label="Le joueur à faire travailler">
            {candidates.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className={x.id === p.id ? 'solo-pick is-picked' : 'solo-pick'}
                  aria-pressed={x.id === p.id}
                  onClick={() => setPicked(x.id)}
                  title={`${x.first} ${x.last}, ${x.age} ans, niveau ${ovr(x)}`}
                >
                  <Portrait p={x} size={36} />
                  <span className="solo-pick-name">{x.last}</span>
                  <span className="solo-pick-bar" style={{ ['--v' as string]: (x.prog ?? 0) / GAUGE }} />
                  {tutor?.p.id === x.id && (
                    <span className="solo-pick-coach" title="Son entraîneur particulier">
                      <Icon name="whistle" />
                    </span>
                  )}
                  {done.some((r) => r.id === x.id) && <span className="solo-pick-count">{done.filter((r) => r.id === x.id).length}</span>}
                </button>
              </li>
            ))}
          </ul>
          <SoloPlayer
            game={game}
            p={p}
            drill={drill}
            onDrill={setDrill}
            last={[...done].reverse().find((r) => r.id === p.id)}
            onPlay={(k) => play(p.id, k)}
            onOpen={() => openSheet(p.id)}
          />
          <TutorRow game={game} p={p} onHire={() => hire(p.id)} />
        </>
      )}
      <Info label="Comment ça marche">
        <p>
          Chaque semaine, le club a {SOLO_BASE} séances particulières à donner : une de plus avec un centre d'entraînement de niveau {SOLO_CENTRE},
          une autre avec un bon adjoint. Elles reviennent après chaque journée. Une séance remplit tout de suite la jauge du joueur, d'autant plus que
          l'exercice est chargé, et fait monter les notes détaillées de l'exercice. Elle coûte de la fraîcheur, à proportion de sa charge ; sous 70 de
          fraîcheur, le joueur risque la blessure.
        </p>
        <p>
          L'entraîneur particulier suit un joueur pendant {TUTOR_ROUNDS} journées de championnat : tous ses progrès vont {num(TUTOR_BOOST)} fois plus
          vite (entraînement, matchs, stage, séances particulières). Il se paie d'avance, selon la division. Les autres clubs font travailler leurs
          meilleurs jeunes de la même façon.
        </p>
      </Info>
    </section>
  );
}

/** Le joueur choisi : sa jauge (et ce que la séance va y mettre), les exercices, le bouton, et sa dernière séance. */
function SoloPlayer({
  game,
  p,
  drill,
  onDrill,
  last,
  onPlay,
  onOpen,
}: {
  game: Game;
  p: Player;
  drill: SessionKey | null;
  onDrill: (k: SessionKey) => void;
  last?: SoloReport;
  onPlay: (k: SessionKey) => void;
  onOpen: () => void;
}) {
  const keys = soloKeys(p);
  const key = drill && keys.includes(drill) ? drill : FIRST[p.pos];
  const prog = Math.round(p.prog ?? 0);
  const gauge = soloGauge(game, p, key);
  const fresh = freshOf(p);
  const cost = soloFresh(p, key);
  const risk = soloRisk(game, p, key);
  const refusal = soloRefusal(game, p);
  const fams = familiesOf(p);
  const dk = SESSIONS[key].details?.find((k) => fams[FAMILY_OF[k]].includes(k));
  const point = prog + gauge >= GAUGE;
  return (
    <div className="solo-player" style={{ ['--drill' as string]: soloColor(key) }}>
      <div className="solo-head">
        <button type="button" className="solo-face" onClick={onOpen} aria-label={`${p.first} ${p.last} : voir sa fiche`}>
          <Portrait p={p} size={56} />
        </button>
        <div className="solo-head-body">
          <p className="solo-name">
            <strong>{shortName(p)}</strong>
            <span className="muted">
              {p.age} ans · niveau {ovr(p)}
            </span>
          </p>
          <span
            className="solo-gauge"
            role="img"
            aria-label={`Jauge de progression : ${prog} sur ${GAUGE} ; la séance y ajoutera ${Math.round(gauge)}`}
            style={{ ['--v' as string]: Math.min(1, prog / GAUGE), ['--add' as string]: Math.min(1, (prog + gauge) / GAUGE) }}
          />
          <p className="solo-numbers">
            <span>
              Jauge {prog}
              <span className="solo-plus">+{Math.round(gauge)}</span>
              {point && <strong className="solo-point">+1 point</strong>}
            </span>
            <span className={fresh < 70 ? 'solo-fresh is-low' : 'solo-fresh'} title="Fraîcheur">
              <Icon name="bolt" />
              {Math.round(fresh)}
              <span className="solo-minus">−{Math.round(cost)}</span>
            </span>
          </p>
        </div>
      </div>
      <div className="camp-tiles solo-tiles" role="radiogroup" aria-label="L'exercice de la séance">
        {keys.map((k) => {
          const bolts = Math.round(SESSIONS[k].load * 2);
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === key}
              className={`camp-tile${k === key ? ' is-picked' : ''}`}
              style={{ ['--drill' as string]: soloColor(k) }}
              onClick={() => onDrill(k)}
              aria-label={`${SESSIONS[k].label}, charge ${num(SESSIONS[k].load)}`}
            >
              <SoloArt k={k} size={40} />
              <span className="camp-tile-name">{SHORT[k] ?? SESSIONS[k].label}</span>
              <span className="camp-tile-load" aria-hidden="true">
                {Array.from({ length: 4 }, (_, i) => (
                  <i key={i} className={i < bolts ? (risk > 0 ? 'is-risk' : 'is-on') : undefined} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="solo-go">
        <p className="solo-drill-text">
          <strong>{SESSIONS[key].label}</strong>
          {dk && <span className="camp-gain is-info">{DETAIL_LABEL[dk]} ↑</span>}
          {risk > 0 && <span className="camp-gain is-bad">Blessure {Math.max(1, Math.round(risk * 100))} %</span>}
        </p>
        <button type="button" className="btn btn-primary" disabled={!!refusal} onClick={() => onPlay(key)}>
          Lancer la séance
        </button>
      </div>
      {refusal && <p className="muted small solo-refusal">{refusal}</p>}
      {last && <SoloResult r={last} />}
    </div>
  );
}

/** Ce qu'a donné sa dernière séance de la semaine. */
function SoloResult({ r }: { r: SoloReport }) {
  return (
    <p className="solo-result" aria-live="polite">
      <span className="solo-result-head">
        <Icon name="check" /> {SHORT[r.key] ?? SESSIONS[r.key].label}
      </span>
      {(r.points ?? []).map((s, i) => (
        <span key={i} className="camp-gain is-good">
          +1 {short(STAT_LABEL[s])}
        </span>
      ))}
      <span className="camp-gain is-muted">Jauge +{Math.round(r.gauge)}</span>
      {r.dk && r.dv !== undefined && r.dv > 0 && (
        <span className="camp-gain is-info">
          {DETAIL_LABEL[r.dk]} +{num(r.dv)}
        </span>
      )}
      <span className="camp-gain is-bad">
        <Icon name="bolt" /> {Math.round(r.dfresh)}
      </span>
      {r.hurt !== undefined && (
        <span className="camp-gain is-bad">
          <Icon name="medic" /> Blessé · {plural(r.hurt, 'journée')}
        </span>
      )}
    </p>
  );
}

/** L'entraîneur particulier : celui qui travaille déjà, ou l'engager pour le joueur choisi. */
function TutorRow({ game, p, onHire }: { game: Game; p: Player; onHire: () => void }) {
  const tutor = tutorOf(game);
  if (tutor) {
    return (
      <div className="solo-tutor is-on">
        <span className="solo-tutor-icon">
          <Icon name="whistle" />
        </span>
        <span className="solo-tutor-body">
          <strong>Entraîneur particulier · {shortName(tutor.p)}</strong>
          <Meter value={tutor.total - tutor.left} max={tutor.total} size="thin" />
          <span className="muted small">
            Progrès ×{num(TUTOR_BOOST)} · encore {plural(tutor.left, 'journée')}
          </span>
        </span>
      </div>
    );
  }
  const refusal = tutorRefusal(game, p);
  return (
    <div className="solo-tutor">
      <span className="solo-tutor-icon">
        <Icon name="whistle" />
      </span>
      <span className="solo-tutor-body">
        <strong>Entraîneur particulier</strong>
        <span className="muted small">
          Progrès ×{num(TUTOR_BOOST)} pendant {TUTOR_ROUNDS} journées
        </span>
        {refusal && <span className="muted small">{refusal}</span>}
      </span>
      <button type="button" className="btn btn-small" disabled={!!refusal} onClick={onHire}>
        Engager · {fmtMoney(tutorCost(game))}
      </button>
    </div>
  );
}
