// Les briques du système de design (leur style : src/design.css). Tout écran se compose avec elles : la carte de
// joueur (sur le terrain, en ligne, en grand), la ligne de liste, la décision à prendre, le chiffre clé, la jauge, le
// duel, les graphiques (courbe, barres, anneau), l'étiquette, l'aide à la demande, l'affiche de match.
// La planche « ?capture=design » (src/ui/dsBoard.tsx) les montre toutes : c'est leur documentation.

import { Children, useState, useSyncExternalStore, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { ABILITIES, abilitiesOf, GRADE_LABEL } from '../core/abilities';
import { DETAIL_LABEL, DETAIL_TEXT, detailsOf, familiesOf, familyOrder, secondSpotOf, SPOT_LABEL, spotOf, strengthsOf, type DetailKey } from '../core/attributes';
import { REVEAL_APPS } from '../core/values';
import { FRESH_LABEL, freshOf, freshState } from '../core/fresh';
import { ovr, POS_LABEL, stars } from '../core/ratings';
import type { Club, Player, Pos } from '../core/types';
import { Crest, shortName, Stars } from './bits';
import { FormMark } from './formMark';
import { Portrait } from './Portrait';

type Tone = 'good' | 'warn' | 'bad' | 'info' | 'fire' | 'accent' | 'muted';
const toneClass = (tone?: Tone): string => (tone ? ` is-${tone}` : '');

// ---------- Pictogrammes ----------

const ICONS = {
  chevron: 'M9 5l7 7-7 7',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  play: 'M7 4.5v15l12-7.5z',
  ball: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8l3.5 2.5-1.3 4h-4.4l-1.3-4zM12 3v5M20.5 9.5l-5 1M17.5 19l-3.3-4.5M6.5 19l3.3-4.5M3.5 9.5l5 1',
  shirt: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-2.5 3-4 3S9 6 8 4z',
  euro: 'M17.5 6.5a6.5 6.5 0 1 0 0 11M4 10h9M4 14h8',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  calendar: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  bolt: 'M13 3L5 13h6l-1 8 8-10h-6z',
  medic: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  doc: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8L3.5 9.7l5.9-.9z',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1.500-4-6-3-4.500 0M12 7c1.500-4 6-3 4.500 0',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7zM2.5 20c0-3.5 3-5.500 6.500-5.500s6.500 2 6.500 5.500M16 4.500a3.500 3.500 0 0 1 0 6.500M17.500 14.800c2.400.600 4 2.300 4 5.200',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8',
  swap: 'M4 8h13l-3-3M20 16H7l3 3',
  // Une boucle : ce qui se refait tout seul (la mission permanente d'un scout).
  loop: 'M4 12a8 8 0 0 1 14-5.300L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-14 5.300L4 15.500M4 20v-4.500h4.500',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  away: 'M3 12l18-8-6 16-3-6.500z',
  clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3.500 2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 4l9 16H3zM12 10v4.500M12 17.500v.500',
  target: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z',
  cap: 'M3 9l9-4 9 4-9 4zM7 11.500V16c2.500 2 7.500 2 10 0v-4.500M21 9v5',
  fans: 'M4 10v4h3l7 4V6l-7 4zM17 9.500a3.500 3.500 0 0 1 0 5',
  stadium: 'M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20',
  whistle: 'M3 10h11a5 5 0 1 1-4.500 7L3 14zM14 10V7h4',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 11v6M12 7.500v.500',
  // Les pages des sections (voir sections.tsx) : le terrain, le tableau des consignes, le drapeau de corner, l'haltère,
  // le chariot du marché, le globe.
  pitch: 'M3 5h18v14H3zM12 5v14M12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5zM3 9h3v6H3M21 9h-3v6h3',
  board: 'M8 4h8v3H8zM8 5.500H5v15h14v-15h-3M9 11h6M9 15h6',
  flag: 'M6 21V4M6 5h11l-2.500 3.500L17 12H6',
  dumbbell: 'M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12',
  cart: 'M3 4h3l2.500 11h9.500l2-8H7.500M9.500 20h.010M17.500 20h.010',
  globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM3 12h18M12 3c-3 3-3 15 0 18M12 3c3 3 3 15 0 18',
  // Les choix en image (voir choiceArt.tsx) : la flamme, l'étiquette de prix, la tente du stage.
  flame: 'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.500 2-4.500C9.500 11 11 9.500 12 3z',
  tag: 'M3 12l9-9h8v8l-9 9zM16 8h.010',
  tent: 'M3 20l9-15 9 15zM12 5v15M9 20l3-5 3 5',
} as const;
export type IconName = keyof typeof ICONS;

/** Un pictogramme tracé au trait, à la taille du texte qui l'entoure. Il ne dit rien aux lecteurs d'écran : le texte à côté le fait. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className ? `ds-icon ${className}` : 'ds-icon'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

// ---------- Étiquettes ----------

/** Un état en un mot : « blessé », « en feu », « fin de contrat »… */
export function Tag({ tone, solid, title, children }: { tone?: Tone; solid?: boolean; title?: string; children: ReactNode }) {
  return (
    <span className={`ds-tag${toneClass(tone)}${solid ? ' is-solid' : ''}`} title={title}>
      {children}
    </span>
  );
}

/** La pastille de poste : G, D, M ou A, à sa couleur. */
export function PosBadge({ pos, small }: { pos: Pos; small?: boolean }) {
  return (
    <span className={`ds-pos pos-${pos}${small ? ' is-small' : ''}`} title={POS_LABEL[pos]}>
      {pos}
    </span>
  );
}

/** Le niveau d'un joueur, dans sa case ; doré à partir de 80. */
export function Level({ value, small }: { value: number; small?: boolean }) {
  return (
    <span className={`ds-lvl${value >= 80 ? ' is-top' : ''}${small ? ' is-small' : ''}`} title="Niveau général">
      {value}
    </span>
  );
}

/** Potentiel d'un joueur : des étoiles sûres, ou une fourchette tant qu'il n'a pas assez joué. */
export function Potential({ p }: { p: Player }) {
  if (p.hidden === undefined) return <Stars n={stars(p.pot)} />;
  const lo = stars(p.pot + p.hidden - 6);
  const hi = stars(p.pot + p.hidden + 6);
  return (
    <span className="stars" role="img" aria-label={`Potentiel estimé : entre ${lo} et ${hi} étoiles sur 5`} title={`Potentiel précis après ${REVEAL_APPS} matchs joués`}>
      <span aria-hidden="true">
        {'★'.repeat(lo)}
        <span className="stars-maybe">{'★'.repeat(hi - lo)}</span>
        <span className="stars-off">{'★'.repeat(5 - hi)}</span> ?
      </span>
    </span>
  );
}

// ---------- Jauges ----------

/** Une part d'un tout, en barre. `label` la décrit aux lecteurs d'écran. */
export function Meter({ value, max = 100, tone, size, label, className }: { value: number; max?: number; tone?: Tone; size?: 'thin' | 'thick'; label?: string; className?: string }) {
  const part = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return (
    <span className={`ds-meter${toneClass(tone)}${size ? ` is-${size}` : ''}${className ? ` ${className}` : ''}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span style={{ width: `${part * 100}%` }} />
    </span>
  );
}

/** Une jauge avec son nom à gauche et sa valeur à droite. */
export function Gauge({ label, text, value, max = 100, tone, size }: { label: ReactNode; text: ReactNode; value: number; max?: number; tone?: Tone; size?: 'thin' | 'thick' }) {
  return (
    <div className="ds-gauge">
      <div className="ds-gauge-head">
        <span>{label}</span>
        <strong>{text}</strong>
      </div>
      <Meter value={value} max={max} tone={tone} size={size} />
    </div>
  );
}

/** La même mesure pour les deux équipes, face à face : la possession, les tirs… `colors` : la couleur de chaque camp. */
export function Duel({ label, left, right, format = String, colors, best = 'high' }: {
  label: string; left: number; right: number; format?: (n: number) => string; colors?: [string, string]; best?: 'high' | 'low' | 'none';
}) {
  const total = left + right;
  const lead = best === 'none' || left === right ? 0 : (left > right) === (best === 'high') ? -1 : 1;
  return (
    <div className="ds-duel" role="group" aria-label={`${label} : ${format(left)} contre ${format(right)}`}>
      <div className="ds-duel-head">
        <strong className={lead < 0 ? 'is-best' : undefined}>{format(left)}</strong>
        <span>{label}</span>
        <strong className={lead > 0 ? 'is-best' : undefined}>{format(right)}</strong>
      </div>
      <div className="ds-duel-bar" aria-hidden="true">
        <span style={{ flexGrow: total > 0 ? left : 1, '--side': colors?.[0] } as CSSProperties} />
        <span style={{ flexGrow: total > 0 ? right : 1, '--side': colors?.[1] } as CSSProperties} />
      </div>
    </div>
  );
}

// ---------- Chiffre clé ----------

/**
 * Une valeur, son nom, et ce qu'il faut en penser (une tendance, un rang). Avec `onClick`, c'est aussi la porte vers
 * l'écran qui la détaille. `children` : un petit visuel (courbe, jauge) sous la valeur.
 */
export function Stat({ label, value, note, tone, icon, onClick, children, title }: {
  label: string; value: ReactNode; note?: ReactNode; tone?: Tone; icon?: IconName; onClick?: () => void; children?: ReactNode; title?: string;
}) {
  const body = (
    <>
      <span className="ds-stat-label">
        {icon && <Icon name={icon} />}
        {label}
      </span>
      <span className="ds-stat-value">{value}</span>
      {note && <span className="ds-stat-note">{note}</span>}
      {children}
    </>
  );
  return onClick ? (
    <button type="button" className={`ds-stat${toneClass(tone)}`} onClick={onClick} title={title}>
      {body}
    </button>
  ) : (
    <div className={`ds-stat${toneClass(tone)}`} title={title}>
      {body}
    </div>
  );
}

// ---------- Graphiques ----------

/**
 * Une courbe sur quelques points : la caisse au fil des journées, le classement, les notes d'un joueur. `label` la
 * décrit aux lecteurs d'écran. `zero` : trace la ligne du zéro (pour une valeur qui peut être négative).
 */
export function Spark({ values, tone, label, zero }: { values: number[]; tone?: Tone; label: string; zero?: boolean }) {
  if (values.length < 2) return null;
  const lo = Math.min(...values, zero ? 0 : Infinity);
  const hi = Math.max(...values, zero ? 0 : -Infinity);
  const span = hi - lo || 1;
  const x = (i: number): number => (i / (values.length - 1)) * 100;
  const y = (v: number): number => 30 - ((v - lo) / span) * 26;
  const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(' ');
  return (
    <svg className={`ds-spark${toneClass(tone)}`} viewBox="0 0 100 34" preserveAspectRatio="none" role="img" aria-label={label}>
      <path className="ds-spark-area" d={`${line} L100 34 L0 34 Z`} />
      {zero && lo < 0 && hi > 0 && <line className="ds-spark-zero" x1="0" x2="100" y1={y(0)} y2={y(0)} />}
      <path className="ds-spark-line" d={line} />
    </svg>
  );
}

/** Des barres côte à côte : une par journée, par poste… `now` met la barre du jour en avant. */
export function Bars({ items, label }: { items: { label: string; value: number; tone?: 'bad' | 'muted' | 'now'; title?: string }[]; label: string }) {
  const top = Math.max(1e-9, ...items.map((b) => Math.abs(b.value)));
  return (
    <div className="ds-bars" role="img" aria-label={label}>
      {items.map((b, i) => (
        <div key={i} className={`ds-bars-col${b.tone ? ` is-${b.tone}` : ''}`} title={b.title}>
          <span className="ds-bars-fill" style={{ height: `${(Math.abs(b.value) / top) * 100}%` }} />
          <small>{b.label}</small>
        </div>
      ))}
    </div>
  );
}

/** Un anneau qui se remplit : une note sur cent, une part. La valeur s'écrit au milieu. */
export function Ring({ value, max = 100, size = 56, tone, label, children }: { value: number; max?: number; size?: number; tone?: Tone; label: string; children?: ReactNode }) {
  const stroke = Math.max(4, Math.round(size / 9));
  const r = (size - stroke) / 2;
  const around = 2 * Math.PI * r;
  const part = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return (
    <span className={`ds-ring${toneClass(tone)}`} role="img" aria-label={label} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ds-ring-track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle className="ds-ring-fill" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} strokeDasharray={around} strokeDashoffset={around * (1 - part)} />
      </svg>
      <span style={{ fontSize: Math.round(size * 0.34) }} aria-hidden="true">
        {children ?? Math.round(value)}
      </span>
    </span>
  );
}

// ---------- Lignes ----------

/** Une ligne de liste : un visuel, un titre et sa précision, une valeur ou une flèche. Avec `onClick`, toute la ligne se touche. */
export function Row({ lead, title, sub, end, onClick, className, label, wrap }: {
  lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void; className?: string; label?: string; wrap?: boolean;
}) {
  const body = (
    <>
      <span className="ds-row-lead">{lead}</span>
      <span className="ds-row-body">
        <span className="ds-row-title">{title}</span>
        {sub && <span className={wrap ? 'ds-row-sub is-wrap' : 'ds-row-sub'}>{sub}</span>}
      </span>
      <span className="ds-row-end">
        {end}
        {onClick && <Icon name="chevron" className="ds-chevron" />}
      </span>
    </>
  );
  const cls = `ds-row${className ? ` ${className}` : ''}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-label={label}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Une décision qui attend l'entraîneur : son pictogramme, ce qu'il y a à faire, combien, et la porte vers l'écran où le faire. */
export function Todo({ icon, title, sub, count, tone, onClick }: { icon: IconName; title: ReactNode; sub?: ReactNode; count?: number; tone?: 'urgent' | 'warn' | 'good'; onClick: () => void }) {
  return (
    <Row
      className={`ds-todo${tone ? ` is-${tone}` : ''}`}
      lead={<Icon name={icon} />}
      title={title}
      sub={sub}
      end={count !== undefined && count > 0 ? <span className="ds-count">{count}</span> : undefined}
      onClick={onClick}
    />
  );
}

/** Une explication qui ne s'affiche que si on la demande : un titre court, et le détail au toucher. */
export function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="ds-info">
      <summary>{label}</summary>
      <div className="ds-info-body">{children}</div>
    </details>
  );
}

// ---------- Le volet du téléphone ----------

/** La largeur d'un téléphone : la même que la règle du confort sur téléphone, en fin de design.css. */
const NARROW = '(max-width: 700px)';
let narrowList: MediaQueryList | null | undefined;
const narrowQuery = (): MediaQueryList | null =>
  narrowList === undefined ? (narrowList = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW) : null) : narrowList;
const onNarrowChange = (fire: () => void): (() => void) => {
  const q = narrowQuery();
  q?.addEventListener('change', fire);
  return () => q?.removeEventListener('change', fire);
};

/** Vrai sur un écran de téléphone, et suit la rotation de l'appareil. */
export function useNarrow(): boolean {
  return useSyncExternalStore(onNarrowChange, () => narrowQuery()?.matches ?? false, () => false);
}

/**
 * Un volet : sur téléphone, le détail d'une carte se replie derrière une ligne à toucher (ce qu'elle ouvre, et une
 * étiquette quand quelque chose mérite l'attention) ; sur un écran plus large, il s'affiche tel quel. `always` le
 * replie partout (la planche du système de design).
 */
export function Fold({ label, extra, always, skip, children }: { label: string; extra?: ReactNode; always?: boolean; /** Ne rien replier (une liste sur plusieurs dont une seule attend dans un volet). */ skip?: boolean; children: ReactNode }) {
  const narrow = useNarrow();
  if (skip || (!narrow && !always)) return <>{children}</>;
  return (
    <details className="ds-fold">
      <summary>
        <span>{label}</span>
        {extra}
      </summary>
      <div className="ds-fold-body">{children}</div>
    </details>
  );
}

/** Un bandeau d'état : une phrase, sa couleur, son pictogramme. */
export function Note({ tone, icon = 'info', children }: { tone?: 'good' | 'warn' | 'bad'; icon?: IconName; children: ReactNode }) {
  return (
    <p className={`ds-note${tone ? ` is-${tone}` : ''}`}>
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}

/** L'en-tête d'une carte : son titre à gauche, une action ou une valeur à droite. */
export function Head({ title, level = 2, children }: { title: ReactNode; level?: 2 | 3; children?: ReactNode }) {
  return (
    <div className="ds-head">
      {level === 2 ? <h2>{title}</h2> : <h3>{title}</h3>}
      {children}
    </div>
  );
}

// ---------- Affiche de match ----------

/** Deux clubs face à face : leurs blasons, leurs noms, une précision sous chacun, et au milieu le score ou « contre ». */
export function Versus({ home, away, homeNote, awayNote, score, size = 52 }: { home: Club; away: Club; homeNote?: ReactNode; awayNote?: ReactNode; score?: ReactNode; size?: number }) {
  return (
    <div className="ds-versus">
      <div className="ds-versus-team">
        <Crest club={home} size={size} />
        <strong>{home.name}</strong>
        {homeNote && <span>{homeNote}</span>}
      </div>
      <div className="ds-versus-mid">{score !== undefined ? <span className="ds-versus-score">{score}</span> : <span className="ds-versus-vs">contre</span>}</div>
      <div className="ds-versus-team">
        <Crest club={away} size={size} />
        <strong>{away.name}</strong>
        {awayNote && <span>{awayNote}</span>}
      </div>
    </div>
  );
}

// ---------- Carte de joueur ----------

/** Le visage d'un joueur, avec la pastille de son poste. */
function Face({ p, size, badge = true }: { p: Player; size: number; badge?: boolean }) {
  return (
    <span className="ds-pc-face">
      <Portrait p={p} size={size} />
      {badge && <PosBadge pos={p.pos} small={size < 48} />}
    </span>
  );
}

/** L'état de fraîcheur d'un joueur, en couleur de jauge. */
const freshTone = (fresh: number): Tone | undefined => {
  const s = freshState(fresh);
  return s === 'fatigue' || s === 'epuise' ? 'bad' : s === 'entame' ? 'warn' : undefined;
};

/** Ce qui empêche un joueur de jouer, ou ce qu'il faut savoir de lui d'un coup d'œil : la mention la plus importante. */
export function playerAlert(p: Player): { text: string; tone: 'bad' | 'warn' | 'fire' } | null {
  if ((p.out ?? 0) > 0) return { text: `blessé ${p.out} m.`, tone: 'bad' };
  if ((p.banned ?? 0) > 0) return { text: 'suspendu', tone: 'bad' };
  const fresh = freshOf(p);
  const s = freshState(fresh);
  if (s === 'fatigue' || s === 'epuise') return { text: FRESH_LABEL[s], tone: 'warn' };
  if (p.fire) return { text: 'en feu', tone: 'fire' };
  return null;
}

/**
 * La carte de joueur, en ligne : son visage, son nom, une précision (son âge, par défaut), et à droite son niveau.
 * Avec `onOpen`, toute la ligne ouvre sa fiche. `level` : son niveau à un poste donné (son niveau général sinon).
 */
export function PlayerRow({ p, level, sub, end, onOpen, dim, full, size = 40, label }: {
  p: Player; level?: number; sub?: ReactNode; end?: ReactNode; onOpen?: () => void; dim?: boolean; full?: boolean; size?: number;
  /** Ce que fait le clic, pour les lecteurs d'écran (par défaut : ouvrir sa fiche). */
  label?: string;
}) {
  const body = (
    <>
      <Face p={p} size={size} />
      <span className="ds-pc-body">
        <span className="ds-pc-name">
          {full ? `${p.first} ${p.last}` : shortName(p)}
          <FormMark p={p} />
        </span>
        <span className="ds-pc-sub">{sub ?? <span>{p.age} ans</span>}</span>
      </span>
      <span className="ds-pc-end">{end ?? <Level value={level ?? ovr(p)} small />}</span>
    </>
  );
  const cls = `ds-pc ds-pc-row pos-${p.pos}${dim ? ' is-dim' : ''}`;
  return onOpen ? (
    <button type="button" className={cls} onClick={onOpen} aria-label={label ?? `${p.first} ${p.last} : voir sa fiche`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * La carte de joueur, sur le terrain : son visage, son niveau en coin, son nom, et sa jauge (fraîcheur avant le match,
 * énergie pendant). `note` : la mention à dire de lui (« hors poste », « blessé »…). Les autres propriétés sont
 * celles d'un bouton : la composition s'en sert pour le choisir et le glisser.
 */
export function PlayerChip({ p, level, bar, barTone, barLabel, note, noteTone, selected, off, still, spot, name, className, ...rest }: {
  p: Player; level: number; bar?: number; barTone?: Tone; barLabel?: string; note?: string; noteTone?: 'bad' | 'warn';
  selected?: boolean; off?: boolean; still?: boolean; className?: string;
  /** Le sigle d'un poste précis, devant le nom : celui de la place sur le terrain, ou celui du joueur sur le banc. */
  spot?: string;
  /** Son nom tel qu'on l'écrit ici, quand la place manque (son nom de famille seul) ; sinon l'initiale et le nom. */
  name?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  return (
    <button
      type="button"
      className={`ds-pc ds-pc-chip pos-${p.pos}${selected ? ' is-sel' : ''}${off ? ' is-off' : ''}${p.fire ? ' is-fire' : ''}${still ? ' is-still' : ''}${spot ? ' has-spot' : ''}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      <Face p={p} size={38} badge={false} />
      <span className="ds-pc-lvl">{level}</span>
      {spot && <b className="ds-pc-spot">{spot}</b>}
      <span className="ds-pc-mark">
        <FormMark p={p} />
      </span>
      <span className="ds-pc-name">{name ?? shortName(p)}</span>
      {note && <span className={`ds-pc-note${noteTone ? ` is-${noteTone}` : ''}`}>{note}</span>}
      {bar !== undefined && <Meter value={bar} tone={barTone} size="thin" label={barLabel} className="is-on-photo" />}
    </button>
  );
}

/** La jauge de fraîcheur d'un joueur hors match : sa valeur et sa couleur. */
export const freshBar = (p: Player): { bar: number; barTone: Tone | undefined; barLabel: string } => {
  const fresh = freshOf(p);
  return { bar: fresh, barTone: freshTone(fresh), barLabel: `Fraîcheur ${Math.round(fresh)} %` };
};

const NOTES = [
  ['att', 'ATT', 'Attaque'],
  ['def', 'DÉF', 'Défense'],
  ['phy', 'PHY', 'Physique'],
  ['men', 'MEN', 'Mental'],
] as const;

/** Arrondi au plus proche, les moitiés loin de zéro dans les deux sens (+1,5 → +2, −1,5 → −2, quand Math.round donne −1). */
const roundAway = (x: number): number => Math.sign(x) * Math.round(Math.abs(x));

/**
 * Les notes détaillées d'un joueur, famille par famille : la note de la famille en tête, puis chacune de ses notes
 * détaillées (dorées à partir de 80, grises sous 50) ; ses deux points forts sont marqués d'une étoile. À côté, ce que
 * l'entraînement y a ajouté ou retiré (voir core/training.ts), dès qu'une note a bougé d'un point.
 */
export function DetailNotes({ p }: { p: Player }) {
  const d = detailsOf(p);
  const fams = familiesOf(p);
  const best = new Set(strengthsOf(p));
  // Ce que les séances d'entraînement ont changé à chaque note (voir training.ts), arrondi au point.
  const drilled = (dk: DetailKey): number => roundAway(p.drill?.[dk] ?? 0);
  const hasDrill = Object.values(p.drill ?? {}).some((v) => Math.abs(roundAway(v ?? 0)) >= 1);
  return (
    <div className="ds-details">
      {familyOrder(p).map((k) => NOTES.find(([n]) => n === k)!).map(([k, , label]) => (
        <section key={k} aria-label={`${label} : ${p[k]}`}>
          <h4>
            <span>{label}</span>
            <strong>{p[k]}</strong>
          </h4>
          <dl className={hasDrill ? 'ds-notes is-detail has-drill' : 'ds-notes is-detail'}>
            {fams[k].map((dk) => (
              <div key={dk} className={best.has(dk) ? 'is-best' : undefined} title={DETAIL_TEXT[dk]}>
                <dt>
                  {DETAIL_LABEL[dk]}
                  {best.has(dk) && <span className="ds-details-star" aria-label="point fort"> ★</span>}
                </dt>
                <dd>
                  <Meter value={d[dk]} tone={d[dk] >= 80 ? 'warn' : d[dk] < 50 ? 'muted' : undefined} />
                  <strong>{d[dk]}</strong>
                  {hasDrill && (
                    <span className={drilled(dk) > 0 ? 'ds-drill is-up' : 'ds-drill'} title={drilled(dk) ? `À l'entraînement : ${drilled(dk) > 0 ? '+' : ''}${drilled(dk)}` : undefined}>
                      {drilled(dk) > 0 ? `+${drilled(dk)}` : drilled(dk) < 0 ? `−${-drilled(dk)}` : ''}
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

/** Le poste précis d'un joueur, en toutes lettres, et son second poste s'il en a un. */
export const spotText = (p: Player): string => {
  const second = secondSpotOf(p);
  return `${SPOT_LABEL[spotOf(p)]}${second ? ` (ou ${SPOT_LABEL[second].toLowerCase()})` : ''}`;
};

/** Les quatre notes d'un joueur, en deux colonnes : dorées à partir de 80, grises sous 50. */
export function Notes({ p }: { p: Player }) {
  return (
    <dl className="ds-notes">
      {NOTES.map(([k, abbr, label]) => (
        <div key={k}>
          <dt title={label}>{abbr}</dt>
          <dd>
            <Meter value={p[k]} tone={p[k] >= 80 ? 'warn' : p[k] < 50 ? 'muted' : undefined} />
            <strong>{p[k]}</strong>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * La carte de joueur, en grand : pour un joueur qu'on étudie avant de l'acheter, de le signer ou de le vendre. Son
 * visage, son nom (qui ouvre sa fiche), son poste, son âge, son potentiel, son niveau, ses quatre notes ; puis des
 * étiquettes (`tags`), une ligne d'explication (`why`), et les boutons (`children`).
 */
export function PlayerFull({ p, onOpen, meta, tags, why, children }: { p: Player; onOpen?: () => void; meta?: ReactNode; tags?: ReactNode; why?: ReactNode; children?: ReactNode }) {
  const gifts = abilitiesOf(p);
  // Sur téléphone, un seul bouton en vue : le premier (l'action principale). Les autres façons de faire (en plusieurs
  // fois, négocier, prêt…) attendent derrière « ⋯ », dès qu'il y en a deux.
  const narrow = useNarrow();
  const [more, setMore] = useState(false);
  const kids = Children.toArray(children);
  const folded = narrow && kids.length > 2;
  return (
    <div className={`ds-pc ds-pc-full pos-${p.pos}`}>
      <div className="ds-pc-top">
        <Face p={p} size={56} />
        <div className="ds-pc-body">
          {onOpen ? (
            <button type="button" className="ds-pc-name" onClick={onOpen}>
              {p.first} {p.last}
            </button>
          ) : (
            <span className="ds-pc-name">
              {p.first} {p.last}
            </span>
          )}
          <span className="ds-pc-sub">
            <span title={SPOT_LABEL[spotOf(p)]}>
              {spotOf(p)} · {p.age} ans
            </span>
            <Potential p={p} />
            {meta}
          </span>
        </div>
        <Level value={ovr(p)} />
      </div>
      <Notes p={p} />
      {(tags || gifts.length > 0) && (
        <div className="ds-tags">
          {/* Ses capacités spéciales, s'il en a : ce qu'il fait mieux que les autres (le niveau, si elle n'est pas en or). */}
          {gifts.map(({ key, grade }) => (
            <Tag key={key} tone="warn" title={ABILITIES[key].text}>
              ★ {ABILITIES[key].label}
              {grade < 3 ? ` (${GRADE_LABEL[grade]})` : ''}
            </Tag>
          ))}
          {tags}
        </div>
      )}
      {kids.length > 0 &&
        (folded ? (
          <div className="ds-pc-actions is-folded">
            {kids[0]}
            <button type="button" className="btn ds-pc-more" aria-expanded={more} aria-label={more ? 'Cacher les autres façons de faire' : 'Voir les autres façons de faire'} onClick={() => setMore(!more)}>
              ⋯
            </button>
            {more && <div className="ds-pc-others">{kids.slice(1)}</div>}
          </div>
        ) : (
          <div className="ds-pc-actions">{children}</div>
        ))}
      {why && <p className="ds-pc-why">{why}</p>}
    </div>
  );
}
