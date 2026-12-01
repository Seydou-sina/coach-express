// La forme du moment : un buteur en confiance, un gardien qui doute. Elle suit les notes des cinq derniers matchs joués,
// les plus récents comptant le plus. Ce qui compte, c'est la note du joueur comparée à celle de son équipe ce jour-là :
// briller dans une équipe qui gagne vaut moins que briller dans une équipe qui perd. En match, elle vaut jusqu'à
// 2 points de niveau en plus, ou en moins. Elle vaut pour tous les clubs, et l'intersaison la remet à zéro.

import type { MatchResult, PlayerMap } from './match';
import { formFactor } from './character';
import type { Player } from './types';

/** Les matchs retenus. */
export const FORM_SIZE = 5;
/** Poids de chaque match, du plus récent au plus ancien. */
const WEIGHTS = [1, 0.8, 0.6, 0.45, 0.3];
/** Ce qui manque à une série courte pour peser autant qu'une longue : deux matchs ne font pas une forme. */
const DOUBT = 0.8;
/** Note moyenne d'un match : la référence, pour 30 %, avec la note moyenne de l'équipe pour 70 %. */
export const AVERAGE_RATING = 6.1;
const TEAM_SHARE = 0.7;
/** Les notes ne se distribuent pas pareil à chaque poste (un défenseur perd des points à chaque but encaissé) : on corrige. */
const POS_REF: Record<Player['pos'], number> = { G: 0.05, D: -0.07, M: 0, A: -0.03 };
/** Points de niveau par point d'écart de forme, et le plafond. */
export const FORM_GAIN = 2.9;
export const FORM_CAP = 2;

/** L'écart de forme d'un joueur : la moyenne pondérée de ses derniers écarts, ramenée vers 0 s'il a peu joué. */
export function formValue(p: Pick<Player, 'form'>): number {
  const f = p.form ?? [];
  let sum = 0;
  let w = 0;
  f.slice(0, FORM_SIZE).forEach((d, i) => {
    sum += WEIGHTS[i] * d;
    w += WEIGHTS[i];
  });
  return w > 0 ? sum / (w + DOUBT) : 0;
}

/** Points de niveau en plus (ou en moins) en match, dus à la forme. Un irrégulier y est plus sensible (plafond relevé d'autant). */
export function formBonus(p: Pick<Player, 'form'> & { id?: number }): number {
  const k = p.id === undefined ? 1 : formFactor({ id: p.id });
  return Math.max(-FORM_CAP * k, Math.min(FORM_CAP * k, FORM_GAIN * k * formValue(p)));
}

export type FormState = 'sommet' | 'confiance' | 'normal' | 'doute' | 'crise';
export function formState(b: number): FormState {
  return b >= 1.4 ? 'sommet' : b >= 0.6 ? 'confiance' : b > -0.6 ? 'normal' : b > -1.4 ? 'doute' : 'crise';
}
export const FORM_LABEL: Record<FormState, string> = {
  sommet: 'au sommet',
  confiance: 'en confiance',
  normal: 'normale',
  doute: 'en doute',
  crise: 'en plein doute',
};
export const FORM_ARROW: Record<FormState, string> = { sommet: '▲▲', confiance: '▲', normal: '', doute: '▼', crise: '▼▼' };

/** Les notes d'un match entrent dans la forme de chacun : sa note, et son écart avec son équipe. */
export function recordForm(r: MatchResult, pm: PlayerMap): void {
  const ratings = r.ratings ?? [];
  // La note moyenne de chaque équipe (un joueur joue toujours pour son club).
  const teams = new Map<number, { sum: number; n: number }>();
  for (const x of ratings) {
    const p = pm.get(x.playerId);
    if (!p) continue;
    const t = teams.get(p.clubId) ?? { sum: 0, n: 0 };
    t.sum += x.rating;
    t.n++;
    teams.set(p.clubId, t);
  }
  for (const x of ratings) {
    const p = pm.get(x.playerId);
    if (!p) continue;
    const t = teams.get(p.clubId)!;
    const ref = (1 - TEAM_SHARE) * AVERAGE_RATING + TEAM_SHARE * (t.sum / t.n) + POS_REF[p.pos];
    // (« || 0 » : jamais de −0, que la sauvegarde relirait en 0.)
    const d = Math.round((x.rating - ref) * 100) / 100 || 0;
    p.form = [d, ...(p.form ?? [])].slice(0, FORM_SIZE);
    p.recent = [x.rating, ...(p.recent ?? [])].slice(0, FORM_SIZE);
  }
}

/** L'intersaison : la forme repart de zéro. */
export function resetForm(p: Player): void {
  delete p.form;
  delete p.recent;
}
