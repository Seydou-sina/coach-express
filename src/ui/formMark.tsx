// La flèche de forme d'un joueur, partout où il apparaît : ▲▲ au sommet, ▲ en confiance, ▼ en doute, ▼▼ en plein doute.
// Rien quand sa forme est normale.

import { FORM_ARROW, FORM_LABEL, formBonus, formState } from '../core/form';
import type { Player } from '../core/types';

const signed = (x: number): string => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}`;

/** Le texte d'aide : l'état, et ce qu'il vaut en match. */
export function formTitle(p: Player): string {
  const b = formBonus(p);
  const s = formState(b);
  return `Forme ${FORM_LABEL[s]} : ${signed(Math.round(b * 10) / 10)} de niveau en match`;
}

export function FormMark({ p }: { p: Player }) {
  const s = formState(formBonus(p));
  if (s === 'normal') return null;
  return (
    <span className={`form-mark form-${s}`} role="img" aria-label={formTitle(p)} title={formTitle(p)}>
      {FORM_ARROW[s]}
    </span>
  );
}
