import { useEffect, useId, useRef, useState } from 'react';
import type React from 'react';
import type { FormLetter } from '../core/league';
import { FORMATION_IDS, formationDef, formationName, MENTALITIES, MENTALITY_LABEL, STYLE_LABEL, STYLES } from '../core/ratings';
import { isFree } from '../core/formations';
import type { Club, FormationId, Player, Tactic } from '../core/types';

export const shortName = (p: Player): string => `${p.first[0]}. ${p.last}`;

const STAT_ABBR = [
  ['att', 'ATT', 'Attaque'],
  ['def', 'DÉF', 'Défense'],
  ['phy', 'PHY', 'Physique'],
  ['men', 'MEN', 'Mental'],
] as const;

/** Les quatre notes d'un joueur (attaque, défense, physique, mental), chacune avec sa barre. */
export function StatBars({ p }: { p: Player }) {
  return (
    <dl className="stat-bars">
      {STAT_ABBR.map(([k, abbr, label]) => (
        <div key={k} className="stat-bar-row">
          <dt title={label}>{abbr}</dt>
          <dd>
            <span className="sbar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, p[k])}%` }} className={p[k] >= 80 ? 'sbar-top' : p[k] < 50 ? 'sbar-low' : ''} />
            </span>
            <strong>{p[k]}</strong>
          </dd>
        </div>
      ))}
    </dl>
  );
}
export const ordinal = (n: number): string => (n === 1 ? '1er' : `${n}e`);

const reducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** La dernière valeur montrée par chaque compteur : l'en-tête est recréé après un match, le décompte part de l'ancienne caisse. */
const lastShown = new Map<string, number>();

/**
 * Un nombre qui défile jusqu'à sa nouvelle valeur (la caisse après un match, une vente…), en moins d'une seconde.
 * Sans animation si le système demande de les réduire.
 */
export function CountUp({ id, value, format }: { id: string; value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(() => lastShown.get(id) ?? value);
  const from = useRef(lastShown.get(id) ?? value);
  const [dir, setDir] = useState<'up' | 'down' | null>(null);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    lastShown.set(id, value);
    if (start === value) return;
    if (reducedMotion()) {
      setShown(value);
      return;
    }
    setDir(value > start ? 'up' : 'down');
    const t0 = performance.now();
    const ms = 900;
    let raf = 0;
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / ms);
      const eased = 1 - (1 - k) ** 3;
      setShown(Math.round((start + (value - start) * eased) * 10) / 10);
      if (k < 1) raf = requestAnimationFrame(step);
      else setDir(null);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className={dir ? `count count-${dir}` : 'count'}>{format(shown)}</span>;
}

export const SHIELD = 'M4 3h32v20c0 10-7 15-16 19C11 38 4 33 4 23z';

/** Le motif du blason, dessiné dans la seconde couleur et découpé à la forme de l'écusson. */
function crestPattern(pattern: Club['pattern'], color: string) {
  switch (pattern) {
    case 'rayures':
      return [8, 16, 24, 32].map((x) => <rect key={x} x={x - 2} y="0" width="4" height="44" fill={color} />);
    case 'moities':
      return <rect x="20" y="0" width="20" height="44" fill={color} />;
    case 'echarpe':
      return <path d="M-2 9 L9 -2 L42 31 L31 42 Z" fill={color} />;
    case 'chevron':
      return <path d="M0 13 L20 25 L40 13 L40 21 L20 33 L0 21 Z" fill={color} />;
    default:
      return null;
  }
}

export function Crest({ club, size = 36 }: { club: Club; size?: number }) {
  const [c1, c2] = club.colors;
  const clip = `crest-${useId().replace(/:/g, '')}`;
  const plain = !club.pattern || club.pattern === 'uni';
  return (
    <svg className="crest" viewBox="0 0 40 44" width={size} height={size * 1.1} aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={SHIELD} />
        </clipPath>
      </defs>
      <path d={SHIELD} fill={c1} />
      {!plain && <g clipPath={`url(#${clip})`}>{crestPattern(club.pattern, c2)}</g>}
      <path d={SHIELD} fill="none" stroke={c2} strokeWidth="3" />
      {/* Sur un motif, le sigle garde un contour de la couleur principale : il reste lisible. */}
      <text x="20" y="25" textAnchor="middle" fontSize={club.short.length > 3 ? 9 : 11} fontWeight="800" fill={c2} stroke={plain ? 'none' : c1} strokeWidth={plain ? 0 : 3} paintOrder="stroke">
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

export function Segmented<T extends string>(props: {
  legend: string;
  options: readonly T[];
  label: (o: T) => string;
  value: T;
  onChange: (o: T) => void;
  /** Réglage géré par l'adjoint : on voit le choix, on ne le change pas. */
  disabled?: boolean;
}) {
  return (
    <fieldset className="seg" disabled={props.disabled}>
      <legend>
        {props.legend}
        {props.disabled && <span className="muted"> · réglé par l'adjoint</span>}
      </legend>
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

/** `assistant` : le style et l'état d'esprit sont réglés par l'adjoint (la formation reste à l'entraîneur). */
export function TacticControls({ value, onChange, row, assistant }: { value: Tactic; onChange: (t: Tactic) => void; row?: boolean; assistant?: boolean }) {
  return (
    <div className={row ? 'tactic tactic-row' : 'tactic'}>
      <Segmented<FormationId>
        legend={isFree(value.formation) ? `Formation — ${formationName(value.formation)} sur mesure` : `Formation — ${formationDef(value.formation).label}`}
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
        disabled={assistant}
      />
      <Segmented
        legend="État d'esprit"
        options={MENTALITIES}
        label={(m) => MENTALITY_LABEL[m]}
        value={value.mentality}
        onChange={(mentality) => onChange({ ...value, mentality })}
        disabled={assistant}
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
  back,
}: {
  items: { id: T; label: string; dot?: boolean; short?: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** Un élément affiché au bout de la barre (un état, une info). */
  extra?: React.ReactNode;
  /** Sur téléphone, les onglets laissent la place à un retour vers les tuiles de la section : son nom, et le geste. */
  back?: { label: string; onBack: () => void };
}) {
  // L'onglet ouvert, s'il est caché au bout de la barre (sur téléphone, la barre défile), revient en vue.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = ref.current;
    if (!nav) return;
    let live = true;
    const reveal = () => {
      const on = nav.querySelector<HTMLElement>('.subtab.is-on');
      if (!live || !on) return;
      const a = nav.getBoundingClientRect();
      const b = on.getBoundingClientRect();
      if (b.left < a.left) nav.scrollLeft += b.left - a.left - 16;
      else if (b.right > a.right) nav.scrollLeft += b.right - a.right + 16;
    };
    // La largeur des onglets dépend de leur police : on mesure une fois qu'elle est chargée. Sinon, mesurée avec la
    // police de secours, la barre défile trop ou pas assez (et les captures changent d'un lancement à l'autre).
    // La mise en page forcée ici demande les polices dont la barre a besoin : `ready` les attend.
    nav.getBoundingClientRect();
    if (document.fonts) void document.fonts.ready.then(reveal);
    else reveal();
    return () => {
      live = false;
    };
  }, [value]);
  const here = items.find((t) => t.id === value);
  return (
    <>
    {back && (
      <div className="backbar">
        <button type="button" className="backbar-btn" onClick={back.onBack} aria-label={`Retour : ${back.label}`}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {back.label}
        </button>
        <strong className="backbar-here">{here?.short ?? here?.label}</strong>
      </div>
    )}
    <nav className={back ? 'subtabs has-back' : 'subtabs'} aria-label={label} ref={ref}>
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
    </>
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
