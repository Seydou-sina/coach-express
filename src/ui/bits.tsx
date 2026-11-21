import type React from 'react';
import type { FormLetter } from '../core/game';
import { BEATS, FORMATION_IDS, FORMATIONS, MENTALITIES, MENTALITY_LABEL, STYLE_LABEL, STYLES } from '../core/ratings';
import type { Club, FormationId, Player, Style, Tactic } from '../core/types';

export const shortName = (p: Player): string => `${p.first[0]}. ${p.last}`;
export const ordinal = (n: number): string => (n === 1 ? '1er' : `${n}e`);

export function Crest({ club, size = 36 }: { club: Club; size?: number }) {
  const [c1, c2] = club.colors;
  return (
    <svg className="crest" viewBox="0 0 40 44" width={size} height={size * 1.1} aria-hidden="true">
      <path d="M4 3h32v20c0 10-7 15-16 19C11 38 4 33 4 23z" fill={c1} stroke={c2} strokeWidth="3" />
      <text x="20" y="25" textAnchor="middle" fontSize="11" fontWeight="800" fill={c2}>
        {club.short}
      </text>
    </svg>
  );
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" role="img" aria-label={`Potentiel : ${n} sur 5`}>
      <span aria-hidden="true">
        {'★'.repeat(n)}
        <span className="stars-off">{'★'.repeat(5 - n)}</span>
      </span>
    </span>
  );
}

const FORM_WORD: Record<FormLetter, string> = { V: 'victoire', N: 'nul', D: 'défaite' };

export function FormDots({ letters }: { letters: FormLetter[] }) {
  if (letters.length === 0) return <span className="muted">Aucun match joué</span>;
  return (
    <span className="form" role="img" aria-label={`Derniers matchs : ${letters.map((l) => FORM_WORD[l]).join(', ')}`}>
      {letters.map((l, i) => (
        <span key={i} className={`form-dot form-${l}`} aria-hidden="true">
          {l}
        </span>
      ))}
    </span>
  );
}

/** Dit si mon style prend le dessus sur celui de l'adversaire. */
export function StyleDuel({ mine, theirs }: { mine: Style; theirs: Style }) {
  if (BEATS[mine] === theirs) {
    return (
      <p className="duel duel-good">
        ▲ Ton style ({STYLE_LABEL[mine]}) prend le dessus sur le sien ({STYLE_LABEL[theirs]}).
      </p>
    );
  }
  if (BEATS[theirs] === mine) {
    const counter = STYLES.find((s) => BEATS[s] === theirs)!;
    return (
      <p className="duel duel-bad">
        ▼ Son style ({STYLE_LABEL[theirs]}) domine le tien. Passe en {STYLE_LABEL[counter]} pour le contrer.
      </p>
    );
  }
  const counter = STYLES.find((s) => BEATS[s] === theirs)!;
  return (
    <p className="duel">
      ● Styles identiques : aucun avantage. {STYLE_LABEL[counter]} battrait {STYLE_LABEL[theirs]}.
    </p>
  );
}

function Segmented<T extends string>(props: {
  legend: string;
  options: readonly T[];
  label: (o: T) => string;
  value: T;
  onChange: (o: T) => void;
}) {
  return (
    <fieldset className="seg">
      <legend>{props.legend}</legend>
      <div className="seg-row">
        {props.options.map((o) => (
          <button
            key={o}
            type="button"
            className={o === props.value ? 'seg-btn is-on' : 'seg-btn'}
            aria-pressed={o === props.value}
            onClick={() => props.onChange(o)}
          >
            {props.label(o)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function TacticControls({ value, onChange, row }: { value: Tactic; onChange: (t: Tactic) => void; row?: boolean }) {
  return (
    <div className={row ? 'tactic tactic-row' : 'tactic'}>
      <Segmented<FormationId>
        legend={`Formation — ${FORMATIONS[value.formation].label}`}
        options={FORMATION_IDS}
        label={(f) => f}
        value={value.formation}
        onChange={(formation) => onChange({ ...value, formation })}
      />
      <Segmented
        legend="Style de jeu"
        options={STYLES}
        label={(s) => STYLE_LABEL[s]}
        value={value.style}
        onChange={(style) => onChange({ ...value, style })}
      />
      <Segmented
        legend="État d'esprit"
        options={MENTALITIES}
        label={(m) => MENTALITY_LABEL[m]}
        value={value.mentality}
        onChange={(mentality) => onChange({ ...value, mentality })}
      />
    </div>
  );
}

/** Sigle d'un club, à ses couleurs : sert à dire à quelle équipe revient une action du match. */
export function TeamTag({ club, mine }: { club: Club; mine?: boolean }) {
  const [c1, c2] = club.colors;
  return (
    <span
      className={mine ? 'team-tag is-mine' : 'team-tag'}
      style={{ background: c1, color: c2, borderColor: c2 }}
      title={mine ? `${club.name} (ton équipe)` : club.name}
      aria-label={mine ? `${club.name}, ton équipe :` : `${club.name} :`}
    >
      {club.short}
    </span>
  );
}

/** Petit pictogramme pour les cartons et les blessures. */
export function EventIcon({ type }: { type: string }) {
  if (type === 'yellow') return <span className="ev-icon card-yellow" role="img" aria-label="Carton jaune" />;
  if (type === 'red') return <span className="ev-icon card-red" role="img" aria-label="Carton rouge" />;
  if (type === 'injury') return <span className="ev-icon ev-injury" role="img" aria-label="Blessure">✚</span>;
  return null;
}

/** Sous-onglets d'un écran : un sujet par page. Un point signale ce qui attend une action. */
export function SubTabs<T extends string>({
  items,
  value,
  onChange,
  label,
  extra,
}: {
  items: { id: T; label: string; dot?: boolean }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** Un élément affiché au bout de la barre (un état, une info). */
  extra?: React.ReactNode;
}) {
  return (
    <nav className="subtabs" aria-label={label}>
      {items.map((t) => (
        <button
          key={t.id}
          type="button"
          className={t.id === value ? 'subtab is-on' : 'subtab'}
          aria-current={t.id === value ? 'page' : undefined}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.dot && <span className="nav-dot" role="img" aria-label="à voir" />}
        </button>
      ))}
      {extra && <span className="subtabs-extra">{extra}</span>}
    </nav>
  );
}

/** Une note de match, à la française : 6,5. */
export const fmtRating = (r: number): string => r.toLocaleString('fr-FR', { minimumFractionDigits: r % 1 ? 1 : 0, maximumFractionDigits: 1 });
/** Couleur d'une note : bonne à partir de 7, mauvaise sous 5,5. */
export const ratingClass = (r: number): string => (r >= 7 ? 'rating rating-good' : r < 5.5 ? 'rating rating-bad' : 'rating');

/** Note moyenne de la saison d'un joueur, avec le nombre de matchs, ou un tiret. */
export function SeasonRating({ p }: { p: Player }) {
  if (!p.rn) return <span className="muted">–</span>;
  const avg = Math.round(((p.rsum ?? 0) / p.rn) * 10) / 10;
  return (
    <span className={ratingClass(avg)} title={`Note moyenne sur ${p.rn} match${p.rn > 1 ? 's' : ''}${p.motm ? `, ${p.motm} fois homme du match` : ''}`}>
      {avg.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
      {p.motm ? <span className="motm-star" aria-label={`${p.motm} fois homme du match`}> ★</span> : null}
    </span>
  );
}
