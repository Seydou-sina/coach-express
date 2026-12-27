// Le club dessiné : le plan du club, sur son écran d'accueil. Chaque bâtiment est une porte vers la page où l'on s'en
// occupe — le stade, les bureaux de la direction, la boutique des supporters, le terrain d'entraînement, le vestiaire,
// l'infirmerie, le centre de formation, la salle des trophées, la banque, la gare du mercato, le tableau du classement.
// Une pastille dit ce qui y attend l'entraîneur, et des points le niveau du bâtiment. Tout est dessiné en code : aucune
// image à télécharger.

import type { KeyboardEvent, ReactNode } from 'react';
import { MAX_LEVEL } from '../core/values';
import { standings } from '../core/league';
import type { Game } from '../core/types';
import { useStore, type Screen } from '../store';
import { ordinal } from './bits';
import { sectionItems, type SectionScreen } from './sections';

const WALL = '#d7dde3';
const SHADE = '#aab4be';
const LIT = '#ffd76a';
const DOOR = '#22303a';
const CLUB = 'var(--club, #c0392b)';
const INK = 'var(--club-ink, #fff)';

/** Une rangée de fenêtres allumées. */
const windows = (x: number, y: number, cols: number, rows: number, dx = 11, dy = 11): ReactNode =>
  Array.from({ length: cols * rows }, (_, k) => <rect key={k} x={x + (k % cols) * dx} y={y + Math.floor(k / cols) * dy} width="6" height="7" rx="1" fill={(k * 7) % 5 === 0 ? '#3b4a55' : LIT} />);

/** Les dessins des bâtiments, autour de leur centre. */
const ART: Record<string, ReactNode> = {
  stade: (
    <>
      {[[-70, -30], [70, -30], [-70, 30], [70, 30]].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <path d={`M${x} ${y + 14}V${y - 4}`} stroke={SHADE} strokeWidth="2" />
          <rect x={x - 5} y={y - 9} width="10" height="6" rx="1" fill={LIT} />
        </g>
      ))}
      <ellipse cx="0" cy="0" rx="72" ry="37" fill="#8e9aa6" />
      <ellipse cx="0" cy="0" rx="72" ry="37" fill="none" stroke={CLUB} strokeWidth="6" />
      <ellipse cx="0" cy="2" rx="56" ry="26" fill="#5c6873" />
      <ellipse cx="0" cy="3" rx="44" ry="18" fill="#2c9d57" />
      <path d="M-44 3h88M0 -15v36" stroke="#ffffff66" strokeWidth="1.2" />
      <circle cx="0" cy="3" r="5" fill="none" stroke="#ffffff66" strokeWidth="1.2" />
    </>
  ),
  direction: (
    <>
      <path d="M0 -30v-14" stroke={SHADE} strokeWidth="2" />
      <path d="M0 -44h14l-4 4 4 4H0z" fill={CLUB} />
      <rect x="-21" y="-30" width="42" height="56" rx="2" fill={WALL} />
      {windows(-15, -24, 3, 3)}
      <rect x="-5" y="12" width="10" height="14" fill={DOOR} />
    </>
  ),
  supporters: (
    <>
      <rect x="-26" y="-12" width="52" height="38" rx="2" fill={WALL} />
      {[0, 1, 2, 3, 4, 5].map((k) => (
        <path key={k} d={`M${-28 + k * 9.4} -14h9.4l-2 10h-9.4z`} fill={k % 2 ? INK : CLUB} />
      ))}
      <rect x="-20" y="2" width="22" height="14" rx="1" fill={LIT} />
      <path d="M-17 6h16M-17 11h16" stroke={CLUB} strokeWidth="2.4" />
      <rect x="9" y="4" width="10" height="22" fill={DOOR} />
    </>
  ),
  entrainement: (
    <>
      <rect x="-34" y="-22" width="68" height="44" rx="3" fill="#2c9d57" />
      <path d="M-34 0h68M0 -22v44M-34 -10h9v20h-9M34 -10h-9v20h9" stroke="#ffffff66" strokeWidth="1.2" fill="none" />
      <circle cx="0" cy="0" r="6" fill="none" stroke="#ffffff66" strokeWidth="1.2" />
      {[[-18, -8], [-8, 10], [12, -6], [20, 12]].map(([x, y]) => (
        <path key={`${x}${y}`} d={`M${x} ${y}l4 8h-8z`} fill="#ff9b4a" />
      ))}
    </>
  ),
  vestiaire: (
    <>
      <rect x="-22" y="-14" width="44" height="40" rx="2" fill={WALL} />
      <path d="M-26 -14l26 -14 26 14z" fill={SHADE} />
      <path d="M-7 -6l-7 4 3 5 3-1.5v15h16v-15l3 1.5 3-5-7-4c-1.5 2.500-3.500 3.500-7 3.500s-5.500-1-7-3.500z" fill={CLUB} stroke={INK} strokeWidth="1" />
    </>
  ),
  medical: (
    <>
      <rect x="-22" y="-16" width="44" height="42" rx="2" fill="#eef2f4" />
      <circle cx="0" cy="-22" r="11" fill="#fff" stroke={SHADE} />
      <path d="M-6 -22h12M0 -28v12" stroke="#e63946" strokeWidth="4" strokeLinecap="round" />
      {windows(-16, -6, 3, 1)}
      <rect x="-5" y="10" width="10" height="16" fill={DOOR} />
    </>
  ),
  formation: (
    <>
      <rect x="-24" y="-10" width="48" height="36" rx="2" fill={WALL} />
      <path d="M-29 -10l29 -16 29 16z" fill={CLUB} />
      <path d="M0 -22l2.300 4.700 5.200.700-3.800 3.600.900 5.100L0 -10.300l-4.600 2.400.900-5.100-3.800-3.600 5.200-.700z" fill={LIT} />
      {windows(-18, -3, 2, 2, 28, 12)}
      <rect x="-5" y="8" width="10" height="18" fill={DOOR} />
    </>
  ),
  trophees: (
    <>
      <path d="M-28 -8l28 -16 28 16z" fill={WALL} />
      <rect x="-26" y="-8" width="52" height="5" fill={SHADE} />
      {[-20, -8, 4, 16].map((x) => (
        <rect key={x} x={x} y="-3" width="5" height="24" fill={WALL} />
      ))}
      <rect x="-28" y="21" width="56" height="5" fill={SHADE} />
      <path d="M-6 -36h12v6a6 6 0 0 1-12 0zM-6 -34h-4a4 4 0 0 0 4 5M6 -34h4a4 4 0 0 1-4 5M0 -24v4M-4 -19h8" fill="none" stroke={LIT} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  finances: (
    <>
      <rect x="-24" y="-20" width="48" height="46" rx="3" fill={SHADE} />
      <circle cx="0" cy="2" r="16" fill="#7d8894" stroke="#56616c" strokeWidth="3" />
      <path d="M0 -10v24M-12 2h24M-8.500 -6.500l17 17M8.500 -6.500l-17 17" stroke="#56616c" strokeWidth="1.600" />
      <circle cx="0" cy="2" r="5" fill={LIT} />
      <path d="M2.500 -0.300a3 3 0 1 0 0 4.600M-3.200 1h4M-3.200 3h3.500" stroke="#56400a" strokeWidth="1" fill="none" />
    </>
  ),
  marche: (
    <>
      <rect x="-28" y="-6" width="56" height="32" rx="2" fill={WALL} />
      <path d="M-32 -6h64l-6 -9h-52z" fill={CLUB} />
      {windows(-22, 2, 4, 1, 12)}
      <rect x="-5" y="12" width="10" height="14" fill={DOOR} />
      <rect x="-13" y="-34" width="26" height="15" rx="2" fill="#16242c" stroke={SHADE} />
      <path d="M-8 -29h13l-3 -3M8 -24h-13l3 3" fill="none" stroke={LIT} strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M0 -19v4" stroke={SHADE} strokeWidth="2" />
    </>
  ),
  classement: (
    <>
      <path d="M-16 4v22M16 4v22" stroke={SHADE} strokeWidth="3" />
      <rect x="-27" y="-24" width="54" height="30" rx="3" fill="#0b1310" stroke={SHADE} strokeWidth="1.500" />
    </>
  ),
};

interface Door {
  key: keyof typeof ART;
  label: string;
  x: number;
  y: number;
  screen: SectionScreen;
  sub: string;
  /** Le bâtiment dont on montre le niveau, s'il en a un. */
  building?: keyof Game['buildings'];
}

const DOORS: Door[] = [
  { key: 'direction', label: 'Direction', x: 46, y: 60, screen: 'manage', sub: 'direction' },
  { key: 'stade', label: 'Stade', x: 180, y: 52, screen: 'manage', sub: 'stade', building: 'stade' },
  { key: 'supporters', label: 'Supporters', x: 314, y: 62, screen: 'manage', sub: 'supporters' },
  { key: 'entrainement', label: 'Entraînement', x: 56, y: 182, screen: 'squad', sub: 'entrainement', building: 'entrainement' },
  { key: 'vestiaire', label: 'Composition', x: 140, y: 178, screen: 'squad', sub: 'compo' },
  { key: 'medical', label: 'Infirmerie', x: 222, y: 178, screen: 'staff', sub: 'medical', building: 'medical' },
  { key: 'formation', label: 'Formation', x: 306, y: 178, screen: 'staff', sub: 'formation', building: 'formation' },
  { key: 'trophees', label: 'Palmarès', x: 56, y: 290, screen: 'trophy', sub: 'vitrine' },
  { key: 'finances', label: 'Finances', x: 140, y: 288, screen: 'manage', sub: 'finances' },
  { key: 'marche', label: 'Marché', x: 222, y: 290, screen: 'market', sub: 'acheter' },
  { key: 'classement', label: 'Classement', x: 306, y: 290, screen: 'table', sub: 'classement' },
];

/** Ce qui attend l'entraîneur derrière une porte : un nombre quand il se compte, sinon un simple point. */
function waiting(game: Game, d: Door): number | true | null {
  const me = game.userClubId;
  if (d.key === 'formation') return game.youth.length || null;
  if (d.key === 'medical') return game.players.filter((p) => p.clubId === me && (p.out ?? 0) > 0).length || null;
  if (d.key === 'marche') return game.scouting.finds.length + (game.offer ? 1 : 0) || null;
  // Les autres portes : le point de leur page, tel que la carte du jeu le dit (voir sections.tsx).
  return sectionItems(game, d.screen, d.sub).find((x) => x.id === d.sub)?.dot ? true : null;
}

export function ClubMap({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const club = game.clubs[game.userClubId];
  const place = standings(game, club.division).findIndex((r) => r.clubId === club.id) + 1;
  const open = (d: Door): void => goSub(d.screen as Screen, d.sub);
  const onKey = (e: KeyboardEvent, d: Door): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    open(d);
  };
  return (
    <section className="card club-map" aria-label="Le plan du club">
      <svg viewBox="0 0 360 346" role="group" aria-label="Le plan du club : chaque bâtiment ouvre sa page">
        <rect className="map-ground" x="0" y="0" width="360" height="346" rx="12" />
        {/* Les allées : deux rues et leurs traverses. */}
        <path className="map-road" d="M14 124h332M14 236h332M98 124v112M264 124v112" />
        <path className="map-road-line" d="M14 124h332M14 236h332" />
        {DOORS.map((d) => {
          const w = waiting(game, d);
          const level = d.building ? game.buildings[d.building] : 0;
          const big = d.key === 'stade';
          const note = `${d.label}${level ? `, niveau ${level} sur ${MAX_LEVEL}` : ''}${w ? `, ${w === true ? 'à voir' : `${w} à voir`}` : ''}`;
          return (
            <g key={d.key} className="map-door" transform={`translate(${d.x} ${d.y})`} role="button" tabIndex={0} aria-label={note} onClick={() => open(d)} onKeyDown={(e) => onKey(e, d)}>
              <title>{note}</title>
              <rect className="map-hit" x={big ? -82 : -40} y="-48" width={big ? 164 : 80} height={big ? 114 : 100} rx="10" />
              {ART[d.key]}
              {d.key === 'classement' && (
                <text className="map-score" x="0" y="-3" textAnchor="middle">
                  {ordinal(place)}
                </text>
              )}
              <text className="map-label" x="0" y={big ? 54 : 40} textAnchor="middle">
                {d.label}
              </text>
              {level > 0 && (
                <g aria-hidden="true">
                  {Array.from({ length: MAX_LEVEL }, (_, k) => (
                    <rect key={k} className={k < level ? 'map-pip is-on' : 'map-pip'} x={-17 + k * 7} y={big ? 59 : 45} width="5" height="3" rx="1" />
                  ))}
                </g>
              )}
              {w && (
                <g className="map-badge" aria-hidden="true">
                  <circle cx={big ? 62 : 26} cy="-34" r="10" />
                  {w !== true && (
                    <text x={big ? 62 : 26} y="-30" textAnchor="middle">
                      {w > 9 ? '9+' : w}
                    </text>
                  )}
                </g>
              )}
            </g>
          );
        })}
      </svg>
    </section>
  );
}
