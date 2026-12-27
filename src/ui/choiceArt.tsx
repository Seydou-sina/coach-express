// Un choix en image : la carte d'une récompense, la réponse d'une causerie, d'une conférence de presse, d'une réunion
// ou d'une histoire des coulisses. Chaque choix porte un pictogramme dans sa couleur, son nom, et ce qu'il change en
// pastilles (vert ce qu'il donne, rouge ce qu'il coûte) plutôt qu'en phrase ; ce que la phrase dit de plus (jusqu'à
// quand, à quel risque) reste écrit dessous, en petit.

import type { ReactNode } from 'react';
import type { Effect } from '../core/effects';
import type { Reward } from '../core/types';
import { Icon, Tag, type IconName } from './ds';

/** Le pictogramme et la couleur de chaque carte de récompense. */
const REWARD: Record<Reward['kind'], { icon: IconName; color: string }> = {
  cash: { icon: 'euro', color: '#d9a521' },
  fire: { icon: 'flame', color: '#e8822e' },
  camp: { icon: 'tent', color: '#2f9e62' },
  fans: { icon: 'fans', color: '#c2412d' },
  scout: { icon: 'eye', color: '#2f7fd1' },
  discount: { icon: 'tag', color: '#8a5cd6' },
  drill: { icon: 'dumbbell', color: '#4a6b8c' },
  heal: { icon: 'medic', color: '#d64545' },
  video: { icon: 'board', color: '#3d5a80' },
  amnesty: { icon: 'check', color: '#7a9e2f' },
  youthfind: { icon: 'cap', color: '#1fa3b8' },
  loan: { icon: 'swap', color: '#4a6b8c' },
  mental: { icon: 'target', color: '#b0489c' },
};
export const rewardArt = (kind: Reward['kind']): { icon: IconName; color: string } => REWARD[kind];

/** Le pictogramme d'une réponse, d'après ce qu'elle dit : on se calme, on exige, on promet, on refuse, on paie… */
const HINTS: [RegExp, IconName, string][] = [
  [/calme|patien|temps|attend|prud|sage|rien dire|plus tard/i, 'clock', '#4a6b8c'],
  [/exig|press|attaqu|offens|tout donner|victoire|gagn|promets/i, 'bolt', '#e8822e'],
  [/libér|confian|plaisir|jou(e|ez)|fier|bravo|félicit/i, 'star', '#d9a521'],
  [/vend|prix|argent|prime|pay|chèque|budget|k€/i, 'euro', '#2f9e62'],
  [/refus|non|pas à vendre|rest(e|er)|garde/i, 'check', '#3d5a80'],
  [/support|public|stade|fans/i, 'fans', '#c2412d'],
  [/joueur|groupe|vestiaire|équipe|entendre/i, 'users', '#8a5cd6'],
  [/jeune|formation|avenir/i, 'cap', '#1fa3b8'],
];
export function choiceArt(label: string): { icon: IconName; color: string } {
  for (const [re, icon, color] of HINTS) if (re.test(label)) return { icon, color };
  return { icon: 'target', color: '#4a6b8c' };
}

export type { Effect };
/** Ce qui vaut mieux bas que haut : monter coûte, baisser rapporte. */
const COSTLY = /fatigue|blessure|carton|faute|risque|coût|salaire|dette/i;

/**
 * Ce qu'une phrase d'effet annonce de chiffré (« Contrôle du jeu +6 % jusqu'à la 30e » → « Contrôle du jeu +6 % »), et
 * ce qu'elle dit de plus. Une phrase sans chiffre reste entière.
 */
export function effectsOf(text: string): { effects: Effect[]; rest: string } {
  const effects: Effect[] = [];
  const rest = text
    .replace(/([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ’' ]{1,38}?)\s([+−-])\s?(\d+(?:[.,]\d+)?)(\s?%|\s?k€|\s?M€)?/g, (_, label: string, sign: string, n: string, unit: string | undefined) => {
      const up = sign === '+';
      const name = label.trim().replace(/^(et|donc|mais|sinon|puis)\s+/i, (w) => (/^sinon/i.test(w) ? 'Sinon ' : ''));
      effects.push({ label: name.charAt(0).toUpperCase() + name.slice(1), value: `${up ? '+' : '−'}${n}${(unit ?? '').replace(/^\s?/, ' ').trimEnd()}`, good: COSTLY.test(name) ? !up : up });
      return '';
    })
    // Ce qui reste de la phrase, sans la ponctuation que les chiffres laissent derrière eux.
    // D'abord le signe resté seul devant un autre (« match : , . »), puis l'espace devant une virgule ou un point
    // (devant un deux-points ou un point-virgule, l'espace du français reste).
    .replace(/([:,;])\s*(?=[,.;:])/g, '')
    .replace(/\s+([,.])/g, '$1')
    .replace(/^[\s,.;:]+|[\s,;:]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { effects, rest: rest.replace(/^\.+$/, '').length < 4 ? '' : rest.charAt(0).toUpperCase() + rest.slice(1) };
}

/**
 * Le contenu d'un choix : son pictogramme, son nom, ses effets en pastilles, et le reste en petit. Les effets viennent
 * du jeu quand il les donne (`given` : presse, réunion, causerie, avec `note` pour ce que les chiffres ne disent pas) ;
 * sinon l'écran les lit dans la phrase.
 */
export function ChoiceBody({ label, detail, art, extra, given, note, picture }: { label: ReactNode; detail: string; art: { icon: IconName; color: string }; extra?: ReactNode; given?: Effect[]; note?: string; /** Une image à la place du pictogramme : le portrait du joueur dont on parle. */ picture?: ReactNode }) {
  const { effects, rest } = given ? { effects: given, rest: note ?? '' } : effectsOf(detail);
  return (
    <>
      {picture ? (
        <span className="choice-art is-picture" style={{ ['--kind' as string]: art.color }} aria-hidden="true">
          {picture}
        </span>
      ) : (
        <span className="choice-art" style={{ background: `radial-gradient(circle at 30% 20%, color-mix(in srgb, ${art.color} 70%, #fff), ${art.color} 70%)` }} aria-hidden="true">
          <Icon name={art.icon} />
        </span>
      )}
      <span className="choice-text">
        <strong>
          {label}
          {extra}
        </strong>
        {effects.length > 0 && (
          <span className="choice-effects">
            {effects.map((e, i) => (
              <Tag key={i} tone={e.good ? 'good' : 'bad'}>
                {e.value ? `${e.label} ${e.value}` : e.label}
              </Tag>
            ))}
          </span>
        )}
        {rest && <span className="choice-rest">{rest}</span>}
      </span>
    </>
  );
}
