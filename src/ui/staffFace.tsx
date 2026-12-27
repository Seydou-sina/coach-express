// Le visage d'un membre du staff, dessiné en code : chacun a le sien (tiré de son numéro et de son nom, toujours le
// même), et la tenue de son métier — le survêtement du club pour l'entraînement, la blouse pour le médical, la
// casquette pour les éducateurs, la veste pour les recruteurs. Il ne dit rien aux lecteurs d'écran : le nom, à côté, le fait.

import { deptOf } from '../core/staff';
import type { DeptKey, StaffMember } from '../core/types';

const SKIN = ['#f3cfb1', '#e6b891', '#c98f66', '#a8714d', '#6e452b'];
const HAIR = ['#2a1d16', '#3b2a20', '#6b4a2f', '#9a6b3d', '#c9c9c9', '#e8d9a8', '#1c1c1c'];
/** Le haut de chaque métier : sa couleur, quand ce n'est pas celle du club. */
const TOP: Record<DeptKey, string | null> = { entrainement: null, medical: '#f1f4f6', formation: '#1fa3b8', recrutement: '#2b2f3a' };

/** Un nombre stable tiré de la personne : mêmes traits à chaque affichage. */
function seedOf(m: Pick<StaffMember, 'id' | 'first' | 'last'>): number {
  let h = 2166136261 ^ m.id;
  for (const c of m.first + m.last) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function StaffFace({ m, size = 44 }: { m: Pick<StaffMember, 'id' | 'first' | 'last' | 'age' | 'role'>; size?: number }) {
  const seed = seedOf(m);
  const pick = (shift: number, n: number): number => ((seed >>> shift) % n + n) % n;
  const dept = deptOf(m.role);
  const skin = SKIN[pick(0, SKIN.length)];
  // Passé cinquante ans, les cheveux grisonnent.
  const hair = m.age >= 52 ? '#c9c9c9' : HAIR[pick(3, HAIR.length)];
  const style = pick(7, 4); // 0 : court, 1 : dégarni, 2 : mi-long, 3 : long
  const beard = style < 2 && pick(11, 3) === 0;
  const glasses = pick(13, 4) === 0;
  const top = TOP[dept] ?? 'var(--club, #c0392b)';
  const id = `sf-${m.id}-${size}`;
  return (
    <svg className={`staff-face-art is-${dept}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <clipPath id={id}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="64" fill="var(--c-well, #06100b)" />
        {style === 3 && <path d="M15 31q0-20 17-20t17 20v17H15z" fill={hair} />}
        {/* Le haut : survêtement, blouse, polo ou veste. */}
        <path d="M6 64q2-15 26-15t26 15z" fill={top} />
        {dept === 'entrainement' && <path d="M32 49v15" stroke="var(--club-ink, #fff)" strokeWidth="2" />}
        {dept === 'medical' && <path d="M43 56h8M47 52v8" stroke="#e63946" strokeWidth="2.6" strokeLinecap="round" />}
        {dept === 'recrutement' && <path d="M25 50l7 9 7-9z" fill="#fff" />}
        <rect x="27" y="40" width="10" height="11" rx="4" fill={skin} />
        <ellipse cx="32" cy="31" rx="13" ry="15" fill={skin} />
        {style === 0 && <path d="M19 29q-1-14 13-14t13 14q-2-7-6-8-6 3-14 1-5 1-6 7z" fill={hair} />}
        {style === 1 && <path d="M19 30q0-6 3-9v7zM45 30q0-6-3-9v7z" fill={hair} />}
        {style === 2 && <path d="M18 34q-3-20 14-20t14 20q-3-10-8-12-6 3-12 1-5 2-8 11z" fill={hair} />}
        {style === 3 && <path d="M19 30q-1-16 13-16t13 16q-4-9-13-10-9 1-13 10z" fill={hair} />}
        {/* La casquette des éducateurs. */}
        {dept === 'formation' && (
          <>
            <path d="M18 25q1-12 14-12t14 12z" fill="#16818f" />
            <path d="M18 25h32q4 0 6 3H18z" fill="#0f5d68" />
          </>
        )}
        {beard && <path d="M20 36q2 12 12 12t12-12q-3 5-12 5t-12-5z" fill={hair} opacity="0.9" />}
        <path d="M23 26h6M35 26h6" stroke="#3a2a22" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="27" cy="30" r="1.6" fill="#1d1d1d" />
        <circle cx="37" cy="30" r="1.6" fill="#1d1d1d" />
        {glasses && (
          <g fill="none" stroke="#1d1d1d" strokeWidth="1.2">
            <circle cx="27" cy="30" r="4.2" />
            <circle cx="37" cy="30" r="4.2" />
            <path d="M31.2 30h1.6" />
          </g>
        )}
        <path d="M26 42q6 4 12 0" fill="none" stroke="#5b2b22" strokeWidth="1.8" strokeLinecap="round" />
        {/* Le sifflet de l'entraîneur, autour du cou. */}
        {dept === 'entrainement' && <path d="M28 50q4 5 8 0" fill="none" stroke="#f2c14e" strokeWidth="1.4" />}
      </g>
    </svg>
  );
}
