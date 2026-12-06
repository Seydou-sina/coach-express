// Les images des capacités spéciales : un pictogramme par capacité, et les médailles de leurs niveaux (bronze, argent,
// or). Tout est dessiné en SVG, dans un carré de 24 unités, au trait de la couleur du texte.

import type { CSSProperties, ReactElement } from 'react';
import { ABILITIES, GRADE_LABEL, type AbilityKey, type Grade } from '../core/abilities';

/** Un nom court pour un bouton ou une pastille. */
export const ABILITY_SHORT: Record<AbilityKey, string> = {
  coupfranc: 'Coups francs',
  penalty: 'Penalties',
  centreur: 'Centres',
  renard: 'Renard',
  loin: 'Frappe de loin',
  dribbleur: 'Dribble',
  passeur: 'Dernière passe',
  tacleur: 'Récupération',
  aerien: 'Jeu aérien',
  infatigable: 'Infatigable',
  parepenalty: 'Pare-penalties',
  libero: 'Libéro',
};

/** Le dessin de chaque capacité. */
const GLYPH: Record<AbilityKey, ReactElement> = {
  // Le mur, et le ballon qui passe par-dessus.
  coupfranc: (
    <>
      <circle cx="11" cy="12.2" r="1.3" />
      <circle cx="14.2" cy="12.2" r="1.3" />
      <path d="M11 14.5v6M14.2 14.5v6" />
      <circle cx="4.5" cy="19.5" r="1.8" className="abl-fill" />
      <path d="M6 17.5C8 7 15 4 20.5 7.5" strokeDasharray="2 1.6" />
    </>
  ),
  // Le but, le point de penalty et le tir dans la lucarne.
  penalty: (
    <>
      <path d="M3.5 10V4h17v6" />
      <circle cx="12" cy="18.5" r="2" className="abl-fill" />
      <path d="M13.5 16.5L18 7" strokeDasharray="2 1.6" />
    </>
  ),
  // Le drapeau de corner, et le centre qui retombe.
  centreur: (
    <>
      <path d="M4 21V11l4 1.8L4 14.6" />
      <path d="M6.5 18.5C9 7 16 5 20 11" strokeDasharray="2 1.6" />
      <circle cx="20" cy="13.5" r="1.7" className="abl-fill" />
    </>
  ),
  // La cible : tout près du but, il ne rate rien.
  renard: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="3.5" />
      <circle cx="12" cy="12" r="1" className="abl-fill" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  // Le tir de loin qui file au but.
  loin: (
    <>
      <path d="M15 3.5h6v5" />
      <path d="M3 21L17.5 6.5" />
      <path d="M12 6.5h5.5V12" />
      <circle cx="3.8" cy="20.2" r="1.6" className="abl-fill" />
    </>
  ),
  // Le crochet qui efface le défenseur.
  dribbleur: (
    <>
      <path d="M4 20c6-1 3-7 8-8s3-7 8-8" />
      <path d="M8.5 7.5l3 3M11.5 7.5l-3 3" />
      <circle cx="19.5" cy="4.5" r="1.7" className="abl-fill" />
    </>
  ),
  // La passe qui traverse la ligne de défense.
  passeur: (
    <>
      <path d="M3 20L19 5" strokeDasharray="2.2 1.6" />
      <path d="M14 5h5v5" />
      <path d="M6 7.5l2.5 2.5M8.5 7.5L6 10M14.5 14l2.5 2.5M17 14l-2.5 2.5" />
    </>
  ),
  // Le bouclier : il récupère le ballon.
  tacleur: (
    <>
      <path d="M12 3l7.5 3v5.5c0 5-3.6 8.2-7.5 10-3.9-1.8-7.5-5-7.5-10V6z" />
      <circle cx="12" cy="12" r="2.6" className="abl-fill" />
    </>
  ),
  // La tête, et le ballon au-dessus.
  aerien: (
    <>
      <circle cx="12" cy="15" r="3" />
      <path d="M5.5 22c1-3 3.6-4.2 6.5-4.2s5.5 1.2 6.5 4.2" />
      <circle cx="12" cy="6" r="2.4" className="abl-fill" />
      <path d="M7 4.5l1.5 1M17 4.5l-1.5 1" />
    </>
  ),
  // La batterie pleine.
  infatigable: (
    <>
      <rect x="3" y="7" width="16" height="10" rx="2" />
      <path d="M21 10.5v3" />
      <path d="M12 8.5l-2.5 4h3l-2 3.5" className="abl-bolt" />
    </>
  ),
  // Le gant du gardien.
  parepenalty: (
    <>
      <path d="M8 21v-5.5L5.6 11.2a1.6 1.6 0 0 1 2.7-1.6L10 12V5.2a1.5 1.5 0 0 1 3 0V11V4.2a1.5 1.5 0 0 1 3 0V11V6.2a1.5 1.5 0 0 1 3 0V15c0 3.5-2.4 6-5.5 6z" />
    </>
  ),
  // Le gardien qui sort de son but.
  libero: (
    <>
      <path d="M5 21.5V18h14v3.5" />
      <path d="M12 16V5" />
      <path d="M8 8.5L12 4.5l4 4" />
      <circle cx="12" cy="13" r="1.4" className="abl-fill" />
    </>
  ),
};

/** Le pictogramme seul. */
export function AbilityGlyph({ k, size = 24 }: { k: AbilityKey; size?: number }) {
  return (
    <svg className="abl-glyph" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {GLYPH[k]}
    </svg>
  );
}

/** La pastille d'une capacité : son pictogramme dans un rond à la couleur de son niveau (0 : pas encore acquise). */
export function AbilityBadge({ k, grade, size = 32, title }: { k: AbilityKey; grade: 0 | Grade; size?: number; title?: string }) {
  return (
    <span
      className={`abl-badge g${grade}`}
      style={{ width: size, height: size } as CSSProperties}
      title={title ?? (grade ? `${ABILITIES[k].label} (${GRADE_LABEL[grade]})` : ABILITIES[k].label)}
    >
      <AbilityGlyph k={k} size={Math.round(size * 0.62)} />
    </span>
  );
}

/** Les trois médailles d'une capacité : acquises pleines, la suivante qui se remplit (`share`, de 0 à 1). */
export function Medals({ grade, share = 0 }: { grade: 0 | Grade; share?: number }) {
  return (
    <span className="abl-medals" aria-label={grade ? `niveau ${GRADE_LABEL[grade]}` : 'pas encore de niveau'}>
      {([1, 2, 3] as Grade[]).map((n) => (
        <span
          key={n}
          className={`abl-medal m${n}${n <= grade ? ' is-on' : n === grade + 1 ? ' is-next' : ''}`}
          style={n === grade + 1 ? ({ '--p': share } as CSSProperties) : undefined}
          title={GRADE_LABEL[n]}
        />
      ))}
    </span>
  );
}
