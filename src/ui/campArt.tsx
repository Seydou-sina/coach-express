// Les images du stage, dessinées en code (aucun fichier à télécharger) : une vignette par exercice, sur un fond de sa
// couleur, et les étoiles du stage. Elles ne disent rien aux lecteurs d'écran : le nom de l'exercice, à côté, le fait.

import type { ReactNode } from 'react';
import type { CampDest, CampDrill } from '../core/camp';
import type { SessionKey } from '../core/training';
import type { CampEventKey } from '../core/campEvents';

/** La couleur de chaque exercice : le fond de sa vignette, et sa marque dans le fil du stage. */
export const DRILL_COLOR: Record<CampDrill, string> = {
  collectif: '#2f9e62',
  amical: '#d64545',
  finition: '#e8822e',
  passes: '#2f7fd1',
  technique: '#8a5cd6',
  defense: '#4a6b8c',
  physique: '#d9a521',
  puissance: '#c2412d',
  mental: '#b0489c',
  repos: '#1fa3b8',
};

const W = '#fff';
const S = {
  fill: 'none',
  stroke: W,
  strokeWidth: 3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Un ballon : le cercle et son pentagone. */
const Ball = ({ x, y, r = 5 }: { x: number; y: number; r?: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill={W} />
    <path d={`M${x} ${y - r * 0.45}l${r * 0.43} ${r * 0.31}-${r * 0.16} ${r * 0.5}h-${r * 0.54}l-${r * 0.16}-${r * 0.5}z`} fill="#1b2a22" />
  </g>
);

/** Un joueur en silhouette : la tête et les épaules. */
const Body = ({ x, y, s = 1, o = 1 }: { x: number; y: number; s?: number; o?: number }) => (
  <g fill={W} opacity={o}>
    <circle cx={x} cy={y} r={5 * s} />
    <path d={`M${x - 9 * s} ${y + 17 * s}c0-7 4-10.500 ${9 * s}-10.500s${9 * s} 3.500 ${9 * s} 10.500z`} />
  </g>
);

const ART: Record<CampDrill, ReactNode> = {
  collectif: (
    <>
      <Body x={18} y={22} s={0.85} o={0.75} />
      <Body x={46} y={22} s={0.85} o={0.75} />
      <Body x={32} y={18} />
      <Ball x={32} y={50} r={6} />
    </>
  ),
  amical: (
    <>
      <path d="M8 18l7-4c1 3 3 4 5 4s4-1 5-4l7 4-2 6-3-1v15H13V23l-3 1z" fill={W} opacity={0.9} transform="translate(-2 8)" />
      <path d="M8 18l7-4c1 3 3 4 5 4s4-1 5-4l7 4-2 6-3-1v15H13V23l-3 1z" fill="#1b2a22" opacity={0.55} transform="translate(26 8)" />
      <path d="M33 12l-6 13h5l-3 11 8-15h-5l3-9z" fill="#ffd34d" />
    </>
  ),
  finition: (
    <>
      <path d="M8 46V16h48v30" {...S} />
      <path d="M8 26h48M8 36h48M20 16v30M32 16v30M44 16v30" stroke={W} strokeWidth={1} opacity={0.45} />
      <Ball x={42} y={28} r={6} />
      <path d="M20 54l12-14M12 50l10-10" {...S} strokeWidth={2} opacity={0.7} />
    </>
  ),
  passes: (
    <>
      <circle cx={13} cy={46} r={6} fill={W} />
      <circle cx={51} cy={20} r={6} fill={W} />
      <path d="M17 40C24 18 36 12 45 18" {...S} strokeDasharray="4 5" />
      <path d="M40 14l6 4-3 6" {...S} />
      <Ball x={29} y={24} r={4.5} />
    </>
  ),
  technique: (
    <>
      <path d="M12 50l4-10 4 10zM28 50l4-10 4 10zM44 50l4-10 4 10z" fill="#ffd34d" />
      <path d="M8 34c6-10 10 10 16 0s10 10 16 0 10 10 16 0" {...S} strokeDasharray="3 4" />
      <Ball x={14} y={22} r={6} />
    </>
  ),
  defense: (
    <>
      <path d="M32 9l19 7v13c0 13-8 21-19 26-11-5-19-13-19-26V16z" fill={W} opacity={0.92} />
      <path d="M32 15l13 5v9c0 9-5 15-13 19z" fill="#1b2a22" opacity={0.35} />
      <path d="M24 32l6 6 11-12" fill="none" stroke="#1b2a22" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  physique: (
    <>
      <circle cx={36} cy={36} r={17} {...S} />
      <path d="M31 13h10M36 13v6M36 36l8-8" {...S} />
      <path d="M6 30h10M4 38h12M8 46h9" {...S} strokeWidth={2.5} opacity={0.75} />
    </>
  ),
  puissance: (
    <>
      <path d="M14 32h36" {...S} strokeWidth={4} />
      <rect x={8} y={20} width={8} height={24} rx={2.5} fill={W} />
      <rect x={48} y={20} width={8} height={24} rx={2.5} fill={W} />
      <rect x={3} y={25} width={5} height={14} rx={2} fill={W} opacity={0.75} />
      <rect x={56} y={25} width={5} height={14} rx={2} fill={W} opacity={0.75} />
    </>
  ),
  mental: (
    <>
      <circle cx={32} cy={32} r={21} {...S} opacity={0.55} />
      <circle cx={32} cy={32} r={13} {...S} opacity={0.8} />
      <circle cx={32} cy={32} r={5} fill={W} />
      <path d="M53 11L35 29M53 11v8M53 11h-8" {...S} />
    </>
  ),
  repos: (
    <>
      <path d="M32 9c7 9 11 15 11 21a11 11 0 0 1-22 0c0-6 4-12 11-21z" fill={W} opacity={0.92} />
      <path d="M6 48c5-4 9-4 13 0s9 4 13 0 9-4 13 0 8 4 13 0M6 57c5-4 9-4 13 0s9 4 13 0 9-4 13 0 8 4 13 0" {...S} strokeWidth={2.5} />
    </>
  ),
};

/** La vignette d'un exercice. */
export function DrillArt({ drill, size = 56, className }: { drill: CampDrill; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `drill-art ${className}` : 'drill-art'}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      style={{
        background: `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${DRILL_COLOR[drill]} 70%, #fff), ${DRILL_COLOR[drill]} 70%)`,
      }}
    >
      {ART[drill]}
    </svg>
  );
}

/** Les gardiens, pour les séances particulières : un gant devant le cadre. */
const KEEPER_ART = (
  <>
    <path d="M8 48V14h48v34" {...S} opacity={0.45} />
    <rect x={22} y={15} width={6} height={17} rx={3} fill={W} />
    <rect x={29} y={11} width={6} height={21} rx={3} fill={W} />
    <rect x={36} y={12} width={6} height={20} rx={3} fill={W} />
    <rect x={43} y={16} width={6} height={16} rx={3} fill={W} />
    <path d="M14 33c-1-3 2-6 5-4l3 2v-1h27v11c0 6-4 10-10 10h-6c-5 0-8-3-10-7z" fill={W} />
    <rect x={25} y={50} width={20} height={6} rx={2} fill="#1b2a22" opacity={0.4} />
  </>
);
const KEEPER_COLOR = '#5e9e2f';
/** Préparer l'adversaire : le tableau, ses croix, ses ronds et la flèche du plan. */
const BOARD_ART = (
  <>
    <rect x={9} y={12} width={46} height={34} rx={3} {...S} />
    <path d="M18 21l6 6m0-6l-6 6M40 35l6 6m0-6l-6 6" {...S} strokeWidth={2.5} />
    <circle cx={21} cy={38} r={4} {...S} strokeWidth={2.5} />
    <path d="M27 36c6-2 9-8 12-13m-5 1l5-1 1 5" {...S} strokeWidth={2.5} />
    <path d="M24 46l-4 9M40 46l4 9" {...S} />
  </>
);
/** Les coups de pied arrêtés : le drapeau de corner, le ballon et sa courbe. */
const CORNER_ART = (
  <>
    <path d="M14 54V10" {...S} />
    <path d="M14 11h17l-5 6 5 6H14z" fill={W} />
    <path d="M14 54h40M14 42a12 12 0 0 1 12 12" {...S} opacity={0.6} />
    <circle cx={24} cy={46} r={5} fill={W} />
    <path d="M30 40c8-12 16-16 24-17" {...S} strokeWidth={2.5} strokeDasharray="1 6" />
  </>
);
const EXTRA_ART: Partial<Record<SessionKey, { art: ReactNode; color: string }>> = {
  gardiens: { art: KEEPER_ART, color: KEEPER_COLOR },
  adversaire: { art: BOARD_ART, color: '#3d5a80' },
  arretes: { art: CORNER_ART, color: '#7a9e2f' },
};

/** La couleur d'un exercice de séance particulière : celle du stage, ou le vert des gardiens. */
export const soloColor = (k: SessionKey): string => EXTRA_ART[k]?.color ?? DRILL_COLOR[k as CampDrill] ?? '#6b7a8c';

/** La vignette d'un exercice de séance particulière : celle du stage, ou le gant des gardiens. */
export function SoloArt({ k, size = 44 }: { k: SessionKey; size?: number }) {
  const color = soloColor(k);
  return (
    <svg
      className="drill-art"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      style={{ background: `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${color} 70%, #fff), ${color} 70%)` }}
    >
      {EXTRA_ART[k]?.art ?? ART[k as CampDrill]}
    </svg>
  );
}

/** Les étoiles du stage : `value` pleines sur `max`. */
export function CampStarsView({ value, max = 3, size = 22 }: { value: number; max?: number; size?: number }) {
  return (
    <span className="camp-stars" role="img" aria-label={`${value} étoile${value > 1 ? 's' : ''} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          width={size}
          height={size}
          className={i < value ? 'is-on' : undefined}
          aria-hidden="true"
          style={{ ['--i' as string]: i }}
        >
          <path d="M12 2.500l2.900 5.900 6.500.950-4.700 4.600 1.100 6.450L12 17.350l-5.800 3.050 1.100-6.450-4.700-4.600 6.500-.950z" />
        </svg>
      ))}
    </span>
  );
}

/** Les paysages des destinations du stage, en largeur (16:9). */
const LANDSCAPE: Record<CampDest, ReactNode> = {
  club: (
    <>
      <rect width={160} height={90} fill="url(#sky-club)" />
      <rect x={18} y={22} width={34} height={24} fill="#d9dfe3" />
      <rect x={18} y={22} width={34} height={5} fill="#c0392b" />
      <rect x={24} y={32} width={6} height={6} fill="#6d8fa6" />
      <rect x={34} y={32} width={6} height={6} fill="#6d8fa6" />
      <rect x={44} y={32} width={4} height={14} fill="#8a6b4a" />
      <path d="M60 46V14" stroke="#e6e6e6" strokeWidth={1.5} />
      <path d="M60 14l14 4-14 4z" fill="#c0392b" />
      <path d="M0 46h160v44H0z" fill="#2f8f4e" />
      <path d="M0 46h20v44H0zM40 46h20v44H40zM80 46h20v44H80zM120 46h20v44h-20z" fill="#3aa05b" />
      <path d="M110 46v-14h34v14" fill="none" stroke="#fff" strokeWidth={2} />
      <path d="M110 32l6 4h22l6-4M116 36v10M138 36v10" fill="none" stroke="#fff" strokeWidth={0.8} opacity={0.6} />
      <path d="M8 76h144" stroke="#fff" strokeWidth={1.2} opacity={0.7} />
      <circle cx={80} cy={76} r={12} fill="none" stroke="#fff" strokeWidth={1.2} opacity={0.7} />
      <path d="M30 64l5-8 5 8zM52 66l5-8 5 8zM74 64l5-8 5 8z" fill="#ffb02e" />
    </>
  ),
  montagne: (
    <>
      <rect width={160} height={90} fill="url(#sky-montagne)" />
      <path d="M-5 62L32 16l22 26 18-20 30 40 20-28 45 30v20H-5z" fill="#5a6b85" />
      <path d="M32 16l9 11-5-1-4 5-4-5-6 2zM72 22l8 10-5-1-3 3-4-3-4 1zM122 34l7 10-5-1-3 3-3-3-4 1z" fill="#f4f7fb" />
      <path d="M-5 70c30-10 60-12 90-6s55 2 80-6v32H-5z" fill="#3e8f4f" />
      <path d="M0 78h160v12H0z" fill="#2f7d40" />
      <path d="M12 72l6-16 6 16zM20 74l5-13 5 13zM136 70l6-16 6 16zM146 72l5-12 5 12z" fill="#1f5a30" />
      <circle cx={130} cy={14} r={7} fill="#fff6c9" />
    </>
  ),
  mer: (
    <>
      <rect width={160} height={90} fill="url(#sky-mer)" />
      <circle cx={112} cy={40} r={15} fill="#ffd36b" />
      <path d="M0 48h160v20H0z" fill="#1f86b8" />
      <path
        d="M0 54c10-3 20 3 30 0s20 3 30 0 20 3 30 0 20 3 30 0 20 3 30 0M0 61c10-3 20 3 30 0s20 3 30 0 20 3 30 0 20 3 30 0 20 3 30 0"
        fill="none"
        stroke="#bfe8ff"
        strokeWidth={1.2}
        opacity={0.75}
      />
      <path d="M0 66c40-6 80-6 160 0v24H0z" fill="#f0d29a" />
      <path d="M30 86c2-14 1-26-4-38" fill="none" stroke="#8a5a33" strokeWidth={3} strokeLinecap="round" />
      <path
        d="M26 48c-8-4-16-2-20 4 7-3 13-3 20-4zM26 48c-2-8-9-12-16-11 7 2 12 6 16 11zM26 48c5-7 13-8 19-5-7 0-13 2-19 5zM26 48c7-1 13 3 15 9-5-4-10-7-15-9z"
        fill="#2f8f4e"
      />
      <circle cx={70} cy={78} r={5} fill="#fff" />
      <path d="M70 73.5l2.2 1.6-.8 2.5h-2.8l-.8-2.5z" fill="#1b2a22" />
    </>
  ),
};

/** Le paysage d'une destination du stage. */
export function DestArt({ dest, className }: { dest: CampDest; className?: string }) {
  return (
    <svg className={className ? `dest-art ${className}` : 'dest-art'} viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky-club" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6fb6e8" />
          <stop offset="1" stopColor="#bfe2f5" />
        </linearGradient>
        <linearGradient id="sky-montagne" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3d7cc9" />
          <stop offset="1" stopColor="#a9d2f2" />
        </linearGradient>
        <linearGradient id="sky-mer" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f08a5d" />
          <stop offset="0.6" stopColor="#ffc985" />
          <stop offset="1" stopColor="#ffe3b0" />
        </linearGradient>
      </defs>
      {LANDSCAPE[dest]}
    </svg>
  );
}

/** La couleur de chaque imprévu : le fond de sa carte. */
export const EVENT_COLOR: Record<CampEventKey, string> = {
  retard: '#c2412d',
  chanson: '#b0489c',
  chaleur: '#e8822e',
  soiree: '#4a3f8c',
  sponsor: '#2f7fd1',
  supporters: '#2f9e62',
  accrochage: '#d64545',
  pepite: '#d9a521',
};

const EVENT_ART: Record<CampEventKey, ReactNode> = {
  retard: (
    <>
      <circle cx={32} cy={34} r={20} {...S} />
      <path d="M32 22v12l8 6" {...S} />
      <path d="M22 9l-8 6M42 9l8 6" {...S} />
    </>
  ),
  chanson: (
    <>
      <path d="M22 54h20M26 54v-8h12v8" {...S} />
      <Body x={32} y={18} />
      <path d="M46 10v14a4 4 0 1 1-3-3.900V10l8-2v4" fill={W} />
      <path d="M14 14c2 2 2 6 0 8M10 11c4 4 4 10 0 14" {...S} strokeWidth={2} opacity={0.7} />
    </>
  ),
  chaleur: (
    <>
      <circle cx={32} cy={28} r={11} fill="#ffd34d" />
      <path d="M32 8v5M32 43v5M12 28h5M47 28h5M18 14l3.500 3.500M42.500 38.500 46 42M18 42l3.500-3.500M42.500 17.500 46 14" {...S} />
      <path d="M14 56c4-3 8 3 12 0s8 3 12 0 8 3 12 0" {...S} strokeWidth={2} opacity={0.75} />
    </>
  ),
  soiree: (
    <>
      <path d="M44 12a14 14 0 1 0 8 24 12 12 0 0 1-8-24z" fill="#ffd34d" />
      <path d="M14 50l6-14h-12zM14 50v8M10 58h8" fill={W} stroke={W} strokeWidth={2} strokeLinejoin="round" />
      <circle cx={26} cy={16} r={1.6} fill={W} />
      <circle cx={34} cy={8} r={1.2} fill={W} />
      <circle cx={18} cy={26} r={1.2} fill={W} />
    </>
  ),
  sponsor: (
    <>
      <rect x={10} y={20} width={44} height={30} rx={5} fill={W} />
      <path d="M24 20l4-7h8l4 7" fill={W} />
      <circle cx={32} cy={35} r={9} fill="#2f7fd1" />
      <circle cx={32} cy={35} r={5} fill={W} opacity={0.6} />
      <circle cx={47} cy={26} r={2} fill="#ffd34d" />
    </>
  ),
  supporters: (
    <>
      <Body x={14} y={30} s={0.75} o={0.7} />
      <Body x={50} y={30} s={0.75} o={0.7} />
      <Body x={32} y={24} />
      <path d="M22 18l-6-10M42 18l6-10" {...S} />
      <path d="M48 8l10 3-8 5z" fill="#ffd34d" />
    </>
  ),
  accrochage: (
    <>
      <path d="M32 10l4 12 12-6-6 12 12 4-12 4 6 12-12-6-4 12-4-12-12 6 6-12-12-4 12-4-6-12 12 6z" fill="#ffd34d" />
      <path d="M26 30l12 4M28 38l8-8" stroke="#1b2a22" strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  pepite: (
    <>
      <path d="M32 8l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#ffd34d" stroke={W} strokeWidth={2} strokeLinejoin="round" />
      <Ball x={32} y={52} r={6} />
    </>
  ),
};

export function EventArt({ k, size = 72 }: { k: CampEventKey; size?: number }) {
  return (
    <svg
      className="drill-art event-art"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      style={{
        background: `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${EVENT_COLOR[k]} 65%, #fff), ${EVENT_COLOR[k]} 70%)`,
      }}
    >
      {EVENT_ART[k]}
    </svg>
  );
}
