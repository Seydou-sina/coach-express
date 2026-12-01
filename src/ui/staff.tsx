// Le staff d'un service : les personnes en poste (notes, effet, stage, départ), les postes libres, et les candidats du mercato.
// La même carte sert au centre médical, à l'entraînement, au centre de formation et au recrutement (Marché › Scout).

import { useState } from 'react';
import { fmtMoney } from '../core/economy';
import { COUNTRIES } from '../core/scout';
import {
  candidatesFor, chiefRole, courseCostOf, courseRefusal, DEPT_LABEL, deptCapacity, deptOf, deptSize, dismissRefusal, fullName, hireCost,
  hireRefusal, holders, levelOfPower, maxCourses, memberEffect, membersOf, MODEL_LABEL, nextPost, onMission, powerIfHired, ROLE_LABEL,
  ROLE_SKILL, roleEffect, roleMax, severance, SKILL_MAX, tallyParts, TRAIT_LABEL, TRAIT_TEXT, type CourseRefusal, type HireRefusal,
} from '../core/staff';
import type { DeptKey, Game, StaffCandidate, StaffMember } from '../core/types';
import { useStore } from '../store';
import { Head, Icon, Info, Meter, Tag, type IconName } from './ds';

/** Le pictogramme de chaque service. */
const DEPT_ICON: Record<DeptKey, IconName> = { medical: 'medic', entrainement: 'whistle', formation: 'cap', recrutement: 'eye' };

const days = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;
const missing = (g: Game, cost: number): string => `Il te manque ${fmtMoney(Math.round((cost - g.cash) * 10) / 10)}.`;

/** Une note de 1 à 5, en petites barres. */
function Note({ label, value }: { label: string; value: number }) {
  return (
    <span className="staff-note">
      <span>{label}</span>
      <Meter value={value} max={SKILL_MAX} size="thin" tone={value >= 4 ? 'warn' : undefined} label={`${label} : ${value} sur ${SKILL_MAX}`} />
      <strong>
        {value}
        <small>/{SKILL_MAX}</small>
      </strong>
    </span>
  );
}

/** Les pays qu'un scout connaît bien (40 % ou plus), du mieux connu au moins connu. */
function knownCountries(m: StaffMember): string {
  const known = COUNTRIES.map((c) => ({ name: c.name, k: m.knowledge?.[c.id] ?? 0 }))
    .filter((x) => x.k >= 40)
    .sort((a, b) => b.k - a.k);
  return known.length ? known.map((x) => `${x.name} (${x.k} %)`).join(', ') : 'aucun pays pour le moment';
}

function Identity({ m }: { m: StaffMember }) {
  return (
    <div className="staff-who">
      <span className="staff-face" aria-hidden="true">
        <Icon name={DEPT_ICON[deptOf(m.role)]} />
      </span>
      <span className="staff-name">
        <strong>{fullName(m)}</strong>
        <span>
          {ROLE_LABEL[m.role]} · {m.age} ans · {fmtMoney(m.wage)}/j.
        </span>
      </span>
      <span className="ds-tags">
        <Tag>{MODEL_LABEL[m.model]}</Tag>
        {m.trait && <Tag tone={m.trait === 'ancien' ? 'good' : 'info'}>{TRAIT_LABEL[m.trait]}</Tag>}
      </span>
    </div>
  );
}

/** Le trait de caractère, expliqué en une ligne. */
function Trait({ m }: { m: StaffMember }) {
  if (!m.trait) return null;
  return (
    <p className="staff-small">
      {TRAIT_LABEL[m.trait]} : {TRAIT_TEXT[m.trait]}.
    </p>
  );
}

const courseWhy = (g: Game, why: CourseRefusal, cost: number): string | undefined =>
  why === 'busy'
    ? 'Déjà en stage.'
    : why === 'max'
      ? 'Il a déjà suivi tous ses stages.'
      : why === 'mission'
        ? 'Il est en mission : attends son retour.'
        : why === 'cash'
          ? missing(g, cost)
          : undefined;

function MemberRow({ game, m }: { game: Game; m: StaffMember }) {
  const train = useStore((s) => s.trainStaff);
  const dismiss = useStore((s) => s.dismissStaff);
  const [leaving, setLeaving] = useState(false);
  const away = onMission(game, m);
  const noGo = dismissRefusal(game, m.id);
  const stage = (what: 'skill' | 'lead') => {
    const now = what === 'lead' ? (m.lead ?? 0) : m.skill;
    if (now >= SKILL_MAX) return null;
    const cost = courseCostOf(m, now + 1);
    const why = courseRefusal(game, m.id, what);
    const label = what === 'lead' ? 'direction' : ROLE_SKILL[m.role].toLowerCase();
    return (
      <button
        key={what}
        type="button"
        className="btn btn-small"
        disabled={why !== null}
        title={courseWhy(game, why, cost)}
        onClick={() => train(m.id, what)}
        aria-label={`Envoyer ${fullName(m)} en stage : ${label} ${now} vers ${now + 1}, pour ${fmtMoney(cost)}`}
      >
        Stage {label} {now} → {now + 1} · {fmtMoney(cost)}
      </button>
    );
  };
  return (
    <li className="staff-row">
      <Identity m={m} />
      <div className="staff-notes">
        <Note label={ROLE_SKILL[m.role]} value={m.skill} />
        {m.lead !== undefined && <Note label="Direction" value={m.lead} />}
      </div>
      {(m.course || away) && (
        <div className="ds-tags">
          {m.course && <Tag tone="warn">en stage, retour dans {days(m.course.left)}</Tag>}
          {away && <Tag tone="info">en mission</Tag>}
        </div>
      )}
      <p className="small staff-effect">
        {memberEffect(game, m)}
        {m.course ? ' Il travaille à mi-temps pendant son stage.' : ''}
      </p>
      {m.knowledge && <p className="staff-small">Connaît bien : {knownCountries(m)}.</p>}
      <Trait m={m} />
      <div className="staff-actions">
        {m.courses >= maxCourses(m) && !m.course ? (
          <span className="staff-small">
            Stages : {maxCourses(m)} sur {maxCourses(m)} suivis.
          </span>
        ) : (
          [stage('skill'), m.lead !== undefined ? stage('lead') : null]
        )}
        {leaving ? (
          <>
            <button
              type="button"
              className="btn btn-small btn-danger"
              disabled={noGo !== null}
              onClick={() => {
                dismiss(m.id);
                setLeaving(false);
              }}
            >
              Confirmer le départ · {fmtMoney(severance(m))}
            </button>
            <button type="button" className="btn btn-quiet btn-small" onClick={() => setLeaving(false)}>
              Annuler
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-quiet btn-small"
            disabled={noGo === 'mission' || noGo === 'team'}
            title={
              noGo === 'mission'
                ? 'Il est en mission : attends son retour.'
                : noGo === 'team'
                  ? 'Le chef ne part pas tant qu’il a une équipe : remplace-le par un candidat.'
                  : `Indemnité de départ : ${fmtMoney(severance(m))}`
            }
            onClick={() => setLeaving(true)}
          >
            Se séparer
          </button>
        )}
      </div>
    </li>
  );
}

const hireWhy = (g: Game, c: StaffCandidate, why: HireRefusal, cost: number): string | null => {
  const dept = deptOf(c.member.role);
  if (why === 'chief') return `Engage d'abord un ${ROLE_LABEL[chiefRole(dept)].toLowerCase()} : c'est le chef du service.`;
  if (why === 'full') return `Tous les postes ouverts sont pris.${nextPost(g, dept) ? ` ${nextPost(g, dept)}.` : ''}`;
  if (why === 'mission') return 'Ce scout est en mission : attends son retour pour le remplacer.';
  if (why === 'cash') return missing(g, cost);
  return null;
};

function CandidateRow({ game, c }: { game: Game; c: StaffCandidate }) {
  const hire = useStore((s) => s.hireStaff);
  const m = c.member;
  const inPost = holders(game, m.role);
  const free = inPost.length < roleMax(m.role);
  // Ce qu'il donnerait chez toi : sa note, portée par la direction du chef (la sienne, s'il vient pour être chef).
  const effect = roleEffect(m.role, levelOfPower(powerIfHired(game, m)));
  const why = free ? hireRefusal(game, m.id) : null;
  return (
    <li className={c.legend ? 'staff-row is-candidate is-legend' : 'staff-row is-candidate'}>
      <Identity m={m} />
      <div className="staff-notes">
        <Note label={ROLE_SKILL[m.role]} value={m.skill} />
        {m.lead !== undefined && <Note label="Direction" value={m.lead} />}
      </div>
      <p className="small staff-effect">{effect}</p>
      {m.knowledge && <p className="staff-small">Connaît bien : {knownCountries(m)}.</p>}
      <Trait m={m} />
      <div className="staff-actions">
        {free ? (
          <>
            <button type="button" className="btn btn-primary btn-small" disabled={why !== null} onClick={() => hire(m.id)} aria-label={`Engager ${fullName(m)} pour ${fmtMoney(c.fee)}`}>
              Engager · {fmtMoney(c.fee)}
            </button>
            {why && <span className="staff-small money-bad">{hireWhy(game, c, why, c.fee)}</span>}
          </>
        ) : (
          inPost.map((old) => {
            const cost = hireCost(game, m.id, old.id);
            const no = hireRefusal(game, m.id, old.id);
            return (
              <span key={old.id} className="staff-swap">
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={no !== null}
                  onClick={() => hire(m.id, old.id)}
                  aria-label={`Remplacer ${fullName(old)} par ${fullName(m)} pour ${fmtMoney(cost)}, indemnité de départ comprise`}
                >
                  Remplacer {old.last} · {fmtMoney(cost)}
                </button>
                {no && <span className="staff-small money-bad">{hireWhy(game, c, no, cost)}</span>}
              </span>
            );
          })
        )}
      </div>
    </li>
  );
}

/** La carte d'un service : qui est en poste, combien de postes sont ouverts, et les candidats du mercato. */
export function DeptCard({ game, dept }: { game: Game; dept: DeptKey }) {
  const members = membersOf(game, dept);
  const capacity = deptCapacity(game, dept);
  const size = deptSize(dept);
  const free = Math.max(0, capacity - members.length);
  const next = nextPost(game, dept);
  // Un ancien du club passe en tête de liste.
  const candidates = candidatesFor(game, dept).sort((a, b) => Number(!!b.legend) - Number(!!a.legend));
  const boss = ROLE_LABEL[chiefRole(dept)].toLowerCase();
  const brought = tallyParts(game, dept);
  // Le service ne reste pas plié quand un ancien du club frappe à la porte.
  const knock = candidates.some((c) => c.legend);
  return (
    <section className="card ds-section staff-card">
      <Head title={DEPT_LABEL[dept]}>
        <Tag tone={free > 0 ? 'warn' : undefined} title={`${capacity} poste${capacity > 1 ? 's' : ''} ouvert${capacity > 1 ? 's' : ''} sur ${size}`}>
          {members.length}/{capacity} en poste
        </Tag>
      </Head>
      {members.length === 0 ? (
        <p className="ds-note is-warn">
          <Icon name="alert" />
          <span>Personne pour le moment. Engage d'abord un {boss} parmi les candidats.</span>
        </p>
      ) : (
        <ul className="staff-list">
          {members.map((m) => (
            <MemberRow key={m.id} game={game} m={m} />
          ))}
        </ul>
      )}
      {brought.length > 0 && (
        <p className="ds-note is-good">
          <Icon name="check" />
          <span>
            <strong>Cette saison :</strong> {brought.join(', ')}.
          </span>
        </p>
      )}
      {members.length > 0 && (
        <p className="staff-small">
          {free > 0 ? `${free} poste${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''} : choisis parmi les candidats.` : 'Tous les postes ouverts sont pris.'}
          {next ? ` ${next}.` : ''}
        </p>
      )}
      <details className="staff-candidates" open={members.length === 0 || knock}>
        <summary>
          <Icon name="users" /> Candidats du mercato <span className="ds-count">{candidates.length}</span>
          {knock ? <Tag tone="good">un ancien du club se présente</Tag> : null}
        </summary>
        <ul className="staff-list">
          {candidates.map((c) => (
            <CandidateRow key={c.member.id} game={game} c={c} />
          ))}
        </ul>
      </details>
      <Info label="Comment marche le staff">
        <p>
          Chaque personne a une spécialité, notée de 1 à 5 : un poste vide ne donne rien. La direction du chef augmente l'effet de tout le
          service. Les candidats changent au début de la saison et à la trêve ; un stagiaire est toujours disponible pour chaque métier. Un stage
          de qualification ajoute un point (deux stages au plus par personne). Certains ont un trait de caractère, écrit sous leur nom.
        </p>
      </Info>
    </section>
  );
}
