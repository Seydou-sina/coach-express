// Les décisions en plein match : 2 ou 3 fois par match, le jeu s'arrête et propose 3 choix à l'entraîneur.
// Chaque choix change vraiment le match : effet temporaire sur les forces, énergie, ou tir immédiat.

import { forceShot, info, powers, setPiece, type MatchState, type PlayerMap } from './match';
import { rnd } from './rng';
import { slotsOf } from './ratings';
import type { Player } from './types';

export type MomentId = 'half' | 'freekick' | 'late';

export interface Choice {
  id: string;
  label: string;
  /** Ce que le choix change, dit clairement au joueur. */
  detail: string;
}

export interface Moment {
  id: MomentId;
  title: string;
  text: string;
  choices: Choice[];
}

/** Minute de la décision de fin de match. */
export const LATE_MINUTE = 68;

const pctText = (p: number): string => `environ ${Math.round(p * 100)} %`;
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

interface FreeKick {
  striker: Player;
  strikeChance: number;
  target: Player;
  crosser: Player;
  crossChance: number;
}

/** Qui tire, qui reprend de la tête, et avec quelles chances de but. */
function freeKick(m: MatchState, side: 0 | 1, pm: PlayerMap): FreeKick {
  const t = m.teams[side];
  const slots = slotsOf(t.tactic.formation);
  const field = t.on.map((id, i) => ({ p: pm.get(id)!, slot: slots[i] })).filter((x) => x.p && x.slot !== 'G');
  const keeper = powers(m, side === 0 ? 1 : 0, pm).gk;

  const striker = [...field].sort((a, b) => b.p.att - a.p.att)[0].p;
  const others = field.filter((x) => x.p.id !== striker.id);
  const target = [...others].sort((a, b) => b.p.phy - a.p.phy)[0].p;
  const crosser =
    [...others].filter((x) => x.p.id !== target.id).sort((a, b) => b.p.men - a.p.men)[0]?.p ?? striker;

  return {
    striker,
    strikeChance: clamp(0.07 + (striker.att - keeper) * 0.003, 0.03, 0.16),
    target,
    crosser,
    crossChance: clamp(0.1 + (target.phy - keeper) * 0.003, 0.05, 0.2),
  };
}

function scoreText(m: MatchState, side: 0 | 1): { diff: number; text: string } {
  const mine = m.teams[side].goals;
  const theirs = m.teams[side === 0 ? 1 : 0].goals;
  const diff = mine - theirs;
  const text = diff > 0 ? `Tu mènes ${mine} à ${theirs}` : diff < 0 ? `Tu es mené ${theirs} à ${mine}` : `Égalité, ${mine} partout`;
  return { diff, text };
}

/** La décision à proposer maintenant à l'entraîneur, s'il y en a une. */
export function nextMoment(m: MatchState, side: 0 | 1, pm: PlayerMap): Moment | null {
  if (m.finished || m.teams[side].ai) return null;
  const { diff, text } = scoreText(m, side);

  if (m.minute === 45 && !m.asked.includes('half')) {
    return {
      id: 'half',
      title: 'Causerie de mi-temps',
      text: `${text}. Que dis-tu à tes joueurs dans le vestiaire ?`,
      choices: [
        { id: 'shout', label: 'Hausser le ton', detail: "Attaque +10 % jusqu'à la 70e. Risque : 1 fois sur 4, l'équipe se crispe (défense −8 %)." },
        { id: 'cheer', label: 'Encourager', detail: "Contrôle du jeu +6 % jusqu'à la fin du match. Aucun risque." },
        { id: 'rest', label: 'Faire souffler', detail: "Tous tes joueurs récupèrent 12 points d'énergie." },
      ],
    };
  }

  if (m.fkMinute > 0 && m.minute === m.fkMinute && !m.asked.includes('freekick')) {
    const fk = freeKick(m, side, pm);
    return {
      id: 'freekick',
      title: 'Coup franc bien placé',
      text: `${m.minute}e minute, faute à 22 mètres du but adverse. Comment le joues-tu ?`,
      choices: [
        { id: 'direct', label: `Frappe directe de ${fk.striker.last}`, detail: `But : ${pctText(fk.strikeChance)} (attaque ${fk.striker.att}). Aucun risque.` },
        { id: 'cross', label: `Centre pour la tête de ${fk.target.last}`, detail: `But : ${pctText(fk.crossChance)} (physique ${fk.target.phy}). Risque : contre-attaque 1 fois sur 4 si ça rate.` },
        { id: 'short', label: 'Jouer court', detail: 'Pas de tir, mais attaque et contrôle +10 % pendant 15 minutes.' },
      ],
    };
  }

  if (m.minute === LATE_MINUTE && !m.asked.includes('late')) {
    const choices: Choice[] =
      diff < 0
        ? [
            { id: 'allin', label: "Tout pour l'attaque", detail: "Attaque +18 %, défense −15 % jusqu'à la fin." },
            { id: 'patient', label: 'Rester patient', detail: "Contrôle du jeu +6 % jusqu'à la fin. Aucun risque." },
            { id: 'long', label: "Jouer long vers l'avant", detail: "Attaque +10 %, contrôle du jeu −8 % jusqu'à la fin." },
          ]
        : diff === 0
          ? [
              { id: 'win', label: 'Jouer la gagne', detail: "Attaque +12 %, défense −10 % jusqu'à la fin." },
              { id: 'point', label: 'Assurer le point', detail: "Défense +12 %, attaque −12 % jusqu'à la fin." },
              { id: 'steady', label: 'Garder le cap', detail: "Aucun changement tactique. Tes joueurs récupèrent 8 points d'énergie." },
            ]
          : [
              { id: 'lock', label: 'Fermer la boutique', detail: "Défense +15 %, attaque −20 % jusqu'à la fin." },
              { id: 'keep', label: 'Garder le ballon', detail: "Contrôle du jeu +8 % jusqu'à la fin." },
              { id: 'kill', label: 'Chercher un but de plus', detail: "Attaque +10 %, défense −8 % jusqu'à la fin." },
            ];
    return {
      id: 'late',
      title: 'Le money time',
      text: `${LATE_MINUTE}e minute. ${text}. Quelle consigne pour la fin du match ?`,
      choices,
    };
  }

  return null;
}

function restAll(m: MatchState, side: 0 | 1, points: number): void {
  const t = m.teams[side];
  for (const id of t.on) t.energy[id] = Math.min(100, (t.energy[id] ?? 100) + points);
}

/** Applique le choix de l'entraîneur. Le match est modifié et le fil du match raconte ce qui se passe. */
export function applyChoice(m: MatchState, side: 0 | 1, momentId: MomentId, choiceId: string, pm: PlayerMap): void {
  if (m.asked.includes(momentId)) return;
  // Le coup franc se calcule avant de marquer la décision comme prise, avec les mêmes chiffres que ceux affichés.
  const fk = momentId === 'freekick' ? freeKick(m, side, pm) : null;
  m.asked.push(momentId);
  const t = m.teams[side];
  const other = side === 0 ? 1 : 0;
  const boost = (att: number, def: number, ctl: number, until: number): void => {
    t.boosts.push({ att, def, ctl, until });
  };

  switch (choiceId) {
    // --- Mi-temps ---
    case 'shout':
      if (rnd(m.rng) < 0.25) {
        boost(1, 0.92, 1, 70);
        info(m, side, "Causerie : tu hausses le ton… et l'équipe revient crispée sur le terrain.");
      } else {
        boost(1.1, 1, 1, 70);
        info(m, side, "Causerie : tu hausses le ton. L'équipe repart le couteau entre les dents !");
      }
      break;
    case 'cheer':
      boost(1, 1, 1.06, 90);
      info(m, side, 'Causerie : tu encourages tes joueurs. Ils reviennent en confiance.');
      break;
    case 'rest':
      restAll(m, side, 12);
      info(m, side, 'Causerie : tu laisses souffler tes joueurs. Ils reprennent des forces.');
      break;

    // --- Coup franc ---
    case 'direct':
      if (fk) {
        const k = pm.get(m.teams[other].on[0])?.last ?? 'le gardien';
        setPiece(m, side, fk.striker.id, fk.strikeChance, {
          kind: 4,
          goal: `BUT ! Coup franc magistral de ${fk.striker.last}, en pleine lucarne !`,
          saved: `Le coup franc de ${fk.striker.last} est repoussé par ${k}.`,
          missed: `Le coup franc de ${fk.striker.last} s'envole au-dessus de la barre.`,
        });
      }
      break;
    case 'cross':
      if (fk) {
        const k = pm.get(m.teams[other].on[0])?.last ?? 'le gardien';
        const ev = setPiece(m, side, fk.target.id, fk.crossChance, {
          kind: 2,
          assistId: fk.crosser.id,
          goal: `BUT ! ${fk.target.last} s'élève plus haut que tout le monde sur le coup franc de ${fk.crosser.last} !`,
          saved: `La tête de ${fk.target.last} est captée par ${k}.`,
          missed: `${fk.target.last} place sa tête à côté sur le coup franc de ${fk.crosser.last}.`,
        });
        if (ev.type !== 'goal' && rnd(m.rng) < 0.25) {
          info(m, other, `Contre-attaque ! ${m.teams[other].name} file vers le but…`);
          forceShot(m, other, 1, pm);
        }
      }
      break;
    case 'short':
      boost(1.1, 1, 1.1, m.minute + 15);
      info(m, side, 'Coup franc joué court : ton équipe installe le jeu dans le camp adverse.');
      break;

    // --- Fin de match ---
    case 'allin':
      boost(1.18, 0.85, 1, 90);
      info(m, side, "Consigne : tout pour l'attaque !");
      break;
    case 'patient':
      boost(1, 1, 1.06, 90);
      info(m, side, 'Consigne : rester patient et faire tourner le ballon.');
      break;
    case 'long':
      boost(1.1, 1, 0.92, 90);
      info(m, side, "Consigne : de longs ballons vers l'avant.");
      break;
    case 'win':
      boost(1.12, 0.9, 1, 90);
      info(m, side, 'Consigne : on joue la gagne !');
      break;
    case 'point':
      boost(0.88, 1.12, 1, 90);
      info(m, side, 'Consigne : on assure le point du match nul.');
      break;
    case 'steady':
      restAll(m, side, 8);
      info(m, side, 'Consigne : on garde le cap, sans rien changer.');
      break;
    case 'lock':
      boost(0.8, 1.15, 1, 90);
      info(m, side, 'Consigne : on ferme la boutique.');
      break;
    case 'keep':
      boost(1, 1, 1.08, 90);
      info(m, side, 'Consigne : on garde le ballon.');
      break;
    case 'kill':
      boost(1.1, 0.92, 1, 90);
      info(m, side, 'Consigne : on va chercher un but de plus.');
      break;
  }
}
