// Équipe › Capacités : les élèves qui travaillent une capacité spéciale (voir core/study.ts). À gauche, les places
// d'élève (une, deux ou trois selon l'entraîneur adjoint) et les capacités de l'équipe ; à droite, les joueurs qui
// apprendraient le plus vite, chacun avec ce qu'il peut travailler et le temps qu'il lui faudrait pour l'or.

import { useState } from 'react';
import {
  ABILITIES,
  abilitiesOf,
  ABILITY_KEYS,
  GRADE_LABEL,
  GRADE_SHARE,
  gradeOf,
  MAX_ABILITIES,
  type AbilityKey,
  type Grade,
} from '../core/abilities';
import { spotOf } from '../core/attributes';
import { squadOf } from '../core/league';
import { ROLE_LABEL } from '../core/staff';
import { learnable, PLACE_LEVELS, roundsTo, studentsOf, STUDY_FRESH, studyOf, studyPlaces, studyShare } from '../core/study';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { ABILITY_SHORT, AbilityBadge, Medals } from './abilityArt';
import { Head, Info, Tag } from './ds';
import { Portrait } from './Portrait';

const short = (p: Player): string => `${p.first[0]}. ${p.last}`;
const days = (n: number): string => `${n} j.`;

export function AbilitiesPage({ game }: { game: Game }) {
  const places = studyPlaces(game);
  const students = studentsOf(game);
  const free = Math.max(0, places - students.length);
  return (
    <div className="screen screen-two screen-abilities">
      <div className="col">
        <section className="card ds-section">
          <Head title="Les élèves">
            <Tag tone={free > 0 ? 'good' : undefined}>
              {students.length}/{places} place{places > 1 ? 's' : ''}
            </Tag>
          </Head>
          <div className="abl-slots">
            {students.map((p) => (
              <StudentTile key={p.id} game={game} p={p} />
            ))}
            {Array.from({ length: free }, (_, i) => (
              <div key={`free${i}`} className="abl-tile is-free">
                <span className="abl-plus">+</span>
                <span>Place libre</span>
                <small>Choisis un élève</small>
              </div>
            ))}
            {PLACE_LEVELS.slice(places - 1).map((_, i) => (
              <div key={`lock${i}`} className="abl-tile is-locked" title="Engage un entraîneur adjoint plus fort (Staff)">
                <svg className="abl-lock" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </svg>
                <span>{ROLE_LABEL.adjoint}</span>
                <small>note {places + i + 1} ou plus</small>
              </div>
            ))}
          </div>
          <Info label="Comment ça marche ?">
            <p>
              Un élève travaille une capacité de son poste. Chaque journée de championnat lui donne des points : bronze, puis argent, puis or. Le
              bronze donne {Math.round(GRADE_SHARE[1] * 100)} % de l’effet, l’argent {Math.round(GRADE_SHARE[2] * 100)} %, l’or tout l’effet, comme
              pour un joueur né avec. En or, la place se libère.
            </p>
            <p>
              Il apprend plus vite s’il est jeune, si ses notes liées au geste sont bonnes, si le préparateur qui l’enseigne est fort et si les
              séances de la semaine travaillent les mêmes notes. Chaque semaine de travail lui coûte {STUDY_FRESH} points de fraîcheur ; blessé, il
              s’arrête sans rien perdre. {MAX_ABILITIES} capacités au plus par joueur, celle de naissance comprise.
            </p>
          </Info>
        </section>
        <TeamGifts game={game} />
      </div>
      <div className="col">
        <Picker game={game} free={free} />
      </div>
    </div>
  );
}

/** Un élève au travail : sa capacité, ses médailles, le temps qu'il lui reste. */
function StudentTile({ game, p }: { game: Game; p: Player }) {
  const openSheet = useStore((s) => s.openSheet);
  const stop = useStore((s) => s.stopStudy);
  const key = p.study!.key;
  const grade = gradeOf(p, key);
  const next = Math.min(3, grade + 1) as Grade;
  return (
    <div className="abl-tile is-student">
      <button type="button" className="abl-who" onClick={() => openSheet(p.id)} aria-label={`Fiche de ${p.first} ${p.last}`}>
        <Portrait p={p} size={52} />
        <AbilityBadge k={key} grade={grade} size={30} />
      </button>
      <strong>{short(p)}</strong>
      <span className="abl-label">{ABILITY_SHORT[key]}</span>
      <Medals grade={grade} share={studyShare(p)} />
      {(p.out ?? 0) > 0 ? (
        <Tag tone="bad">blessé : en pause</Tag>
      ) : (
        <small className="abl-eta">
          {GRADE_LABEL[next]} dans {days(roundsTo(game, p, key, next))}
          {next < 3 ? ` · or dans ${days(roundsTo(game, p, key))}` : ''}
        </small>
      )}
      <button type="button" className="btn btn-small btn-quiet" onClick={() => stop(p.id)}>
        Arrêter
      </button>
    </div>
  );
}

/** Les capacités de l'équipe : chaque capacité présente, et qui l'a, à quel niveau. */
function TeamGifts({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const squad = squadOf(game, game.userClubId);
  const rows = ABILITY_KEYS.map((k) => ({
    k,
    who: squad.filter((p) => gradeOf(p, k) > 0).sort((a, b) => gradeOf(b, k) - gradeOf(a, k)),
  })).filter((r) => r.who.length > 0);
  return (
    <section className="card ds-section">
      <Head title="Les capacités de l’équipe">
        <Tag>{squad.filter((p) => abilitiesOf(p).length > 0).length} joueurs</Tag>
      </Head>
      {rows.length === 0 ? (
        <p className="muted">Personne n’a encore de capacité spéciale.</p>
      ) : (
        <ul className="abl-team">
          {rows.map(({ k, who }) => (
            <li key={k}>
              <AbilityBadge k={k} grade={3} size={30} />
              <span className="abl-team-name">{ABILITY_SHORT[k]}</span>
              <span className="abl-team-who">
                {who.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`abl-chip g${gradeOf(p, k)}`}
                    onClick={() => openSheet(p.id)}
                    title={`${p.first} ${p.last} : ${GRADE_LABEL[gradeOf(p, k) as Grade]}`}
                  >
                    <Portrait p={p} size={22} />
                    {p.last}
                  </button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Les joueurs qui peuvent apprendre, du plus rapide au plus lent, et ce que chacun peut travailler. */
function Picker({ game, free }: { game: Game; free: number }) {
  const openSheet = useStore((s) => s.openSheet);
  const start = useStore((s) => s.startStudy);
  const [all, setAll] = useState(false);
  const fastest = (p: Player): number => Math.min(...learnable(p).map((k) => roundsTo(game, p, k)));
  const list = squadOf(game, game.userClubId)
    .filter((p) => !studyOf(game, p) && learnable(p).length > 0)
    .map((p) => ({ p, best: fastest(p) }))
    .sort((a, b) => a.best - b.best || b.p.pot - a.p.pot);
  const shown = all ? list : list.slice(0, 6);
  const why = free > 0 ? undefined : 'Toutes les places sont prises : arrête d’abord un élève.';
  return (
    <section className="card ds-section fill">
      <Head title="Choisir un élève">
        <Tag tone={free > 0 ? 'good' : 'warn'}>{free > 0 ? `${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}` : 'complet'}</Tag>
      </Head>
      <ul className="abl-picks">
        {shown.map(({ p }) => (
          <li key={p.id} className="abl-pick">
            <span className="abl-pick-head">
              <button type="button" className="abl-pick-who" onClick={() => openSheet(p.id)}>
                <Portrait p={p} size={40} />
                <span>
                  <strong>{short(p)}</strong>
                  <small>
                    {spotOf(p)} · {p.age} ans
                  </small>
                </span>
              </button>
              <span className="abl-has">
                {abilitiesOf(p).map((a) => (
                  <AbilityBadge key={a.key} k={a.key} grade={a.grade} size={24} />
                ))}
              </span>
            </span>
            <span className="abl-opts">
              {learnable(p).map((k: AbilityKey) => (
                <button
                  key={k}
                  type="button"
                  className="abl-opt"
                  disabled={free <= 0}
                  title={why ?? `${ABILITIES[k].label} : ${ABILITIES[k].text}`}
                  onClick={() => start(p.id, k)}
                >
                  <AbilityBadge k={k} grade={gradeOf(p, k)} size={26} />
                  <span>{ABILITY_SHORT[k]}</span>
                  <small>or {days(roundsTo(game, p, k))}</small>
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
      {list.length > 6 && (
        <button type="button" className="btn btn-small btn-quiet" onClick={() => setAll(!all)}>
          {all ? 'Les plus rapides seulement' : `Tout l’effectif (${list.length})`}
        </button>
      )}
    </section>
  );
}
