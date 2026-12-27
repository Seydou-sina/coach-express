// Ce qu'un choix change, en chiffres : une ligne par effet (ce qui bouge, de combien, et si c'est bon pour le club).
// Les écrans en font des pastilles, vertes ou rouges, sans avoir à relire la phrase du choix. Les conférences de
// presse, les réunions avec le président et les cartes de récompense donnent ainsi leurs effets ; les décisions du
// match et les histoires des coulisses n'ont encore que leur phrase, que l'écran lit (voir ui/choiceArt.tsx).

export interface Effect {
  /** Ce qui bouge : « Direction », « Moral du groupe », « Sinon : direction »… */
  label: string;
  /** De combien, signe compris : « +6 », « −5 % ». */
  value: string;
  /** Vrai si c'est bon pour le club (une fatigue qui baisse est bonne). */
  good: boolean;
}

import { fmtMoney } from './values';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Un effet : `n` de plus ou de moins, dans une unité (« % », « k€ ») ; `costly` : mieux vaut que cela baisse. */
export const effect = (label: string, n: number, unit = '', costly = false): Effect => ({
  label: cap(label),
  value: `${n > 0 ? '+' : '−'}${Math.abs(n).toLocaleString('fr-FR')}${unit ? ` ${unit}` : ''}`,
  good: costly ? n < 0 : n > 0,
});

/** Une somme : ce qui entre dans la caisse ou en sort (« Caisse +12 k€ ») ; `costly` : mieux vaut que cela baisse (un salaire). */
export const money = (label: string, amount: number, costly = false): Effect => ({
  label: cap(label),
  value: `${amount > 0 ? '+' : '−'}${fmtMoney(Math.abs(amount))}`,
  good: costly ? amount < 0 : amount > 0,
});

/** Une chance, dite en pour cent (« But 38 % ») : verte à partir d'une sur trois. */
export const odds = (label: string, chance: number): Effect => ({ label: cap(label), value: `${Math.round(chance * 100)} %`, good: chance >= 1 / 3 });

/** Un fait sans chiffre qui compte autant qu'un chiffre (« Il part », « Blessés guéris ») : `label` seul, en vert ou en rouge. */
export const fact = (label: string, good: boolean): Effect => ({ label: cap(label), value: '', good });

/** Les mêmes effets, sous condition : « Victoire : direction +6 », « Sinon : direction −8 ». */
export const under = (when: string, effects: Effect[]): Effect[] => effects.map((e) => ({ ...e, label: `${when} : ${e.label.charAt(0).toLowerCase()}${e.label.slice(1)}` }));
