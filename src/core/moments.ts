// Les décisions en plein match. Un éventail d'une dizaine de situations : certaines sont tirées au sort avant
// le match (causerie, coup franc, consigne de fin de match, adversaire qui change de plan), d'autres naissent
// de ce qui arrive sur le terrain (penalty, blessure, carton, expulsion adverse, dernier corner).
// Jamais plus de 3 décisions par match, pour que chaque match soit un peu différent.
// Chaque choix change vraiment le match : effet temporaire sur les forces, énergie, changement, ou tir immédiat.

import {
  EXTRA_END, forceShot, FULL_TIME, info, maxSubs, penaltyTakers, playThroughInjury, powers, replacementFor, setPiece, substitute, takePenalty,
  type MatchState, type PlayerMap,
} from './match';
import { giftsOf, mix, playBoost } from './abilities';
import { takerOf } from './setPieces';
import { rnd } from './rng';
import { ovr, slotsOf } from './ratings';
import type { Player } from './types';
import { hasTrait } from './character';
import { effect, fact, odds, under, type Effect } from './effects';
import { clamp } from './util';

export type MomentId =
  | 'talk' | 'half' | 'freekick' | 'late' | 'momentum' | 'oppswitch' | 'lastcorner'
  | 'penalty' | 'injury' | 'hot' | 'oppred' | 'extratime';

/** Au plus 3 décisions par match (la prolongation en ajoute une, toujours proposée). */
export const MAX_MOMENTS = 3;

export interface Choice {
  id: string;
  label: string;
  /** Ce que le choix change, dit clairement au joueur. */
  detail: string;
  /** Les mêmes effets en chiffres, quand le jeu sait les donner (la causerie) : l'écran en fait des pastilles. */
  effects?: Effect[];
  /** Ce que les chiffres ne disent pas : jusqu'à quand, à quel risque. */
  note?: string;
}

export interface Moment {
  id: MomentId;
  title: string;
  text: string;
  choices: Choice[];
  /** Une réponse rapide, sans effet (la causerie : « Ne rien dire ») : pour qui veut aller vite. */
  skip?: { id: string; label: string };
}

/** Minute de la décision de fin de match. */
export const LATE_MINUTE = 68;

const pctText = (p: number): string => `environ ${Math.round(p * 100)} %`;

export interface FreeKick {
  striker: Player;
  strikeChance: number;
  target: Player;
  crosser: Player;
  crossChance: number;
}

/** Qui tire, qui reprend de la tête, et avec quelles chances de but. */
export function freeKick(m: MatchState, side: 0 | 1, pm: PlayerMap): FreeKick {
  const t = m.teams[side];
  const slots = slotsOf(t.tactic.formation);
  const field = t.on.map((id, i) => ({ p: pm.get(id)!, slot: slots[i] })).filter((x) => x.p && x.slot !== 'G');
  const keeper = powers(m, side === 0 ? 1 : 0, pm).gk;

  const chosen = field.find((x) => x.p.id === takerOf(t.tactic, 'freekick'));
  // Sans tireur désigné : le tireur de coups francs s'il y en a un sur le terrain, sinon le meilleur attaquant.
  const kicker = (p: Player): number => p.att + mix(0, 30, giftsOf(p).coupfranc);
  const striker = chosen ? chosen.p : [...field].sort((a, b) => kicker(b.p) - kicker(a.p))[0].p;
  const others = field.filter((x) => x.p.id !== striker.id);
  const target = [...others].sort((a, b) => b.p.phy - a.p.phy)[0].p;
  // Le centre : le tireur de corners désigné s'il est sur le terrain (et n'est pas celui qu'on cherche), sinon le plus lucide.
  const named = others.find((x) => x.p.id === takerOf(t.tactic, 'corner') && x.p.id !== target.id);
  const crosser =
    named?.p ?? [...others].filter((x) => x.p.id !== target.id).sort((a, b) => b.p.men - a.p.men)[0]?.p ?? striker;

  return {
    striker,
    strikeChance: clamp((0.07 + (striker.att - keeper) * 0.003) * playBoost(striker, 'freekick'), 0.03, 0.24),
    target,
    crosser,
    // Un centreur au départ du ballon, un roi des airs à l'arrivée.
    crossChance: clamp((0.1 + (target.phy - keeper) * 0.003) * playBoost(target, 'fkcross') * mix(1, 1.2, giftsOf(crosser).centreur), 0.05, 0.26),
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
  const t = m.teams[side];
  const other = m.teams[side === 0 ? 1 : 0];
  const asked = (id: MomentId): boolean => m.asked.includes(id);
  // La causerie d'avant-match ne compte pas parmi les trois décisions du match.
  const full = m.asked.filter((x) => x !== 'talk').length >= MAX_MOMENTS;

  // --- Avant le coup d'envoi : la causerie, toujours proposée ---
  if (m.minute === 0 && !asked('talk')) {
    const ctx = talkContext(m, side, pm);
    return {
      id: 'talk',
      title: 'Causerie d’avant-match',
      text: `${ctx.text} Que dis-tu à tes joueurs ?`,
      choices: TALKS.map((k) => {
        const e = talkEffect(k, ctx);
        return { id: `talk_${k}`, label: TALK_LABEL[k], detail: talkDetail(e, ctx.leader), ...talkChips(e, ctx.leader) };
      }),
      skip: { id: 'talk_none', label: 'Ne rien dire' },
    };
  }
  const name = (id: number): string => pm.get(id)?.last ?? '?';

  // --- Ce qui vient d'arriver sur le terrain ---
  if (m.pendingPenalty === side) {
    const takers = penaltyTakers(m, side, pm);
    return {
      id: 'penalty',
      title: 'Penalty !',
      text: `${m.minute}e minute : l'arbitre désigne le point de penalty. Qui le tire ? Face à lui, ${name(other.on[0])}.`,
      choices: takers.map((x) => ({
        id: `pen:${x.player.id}`,
        label: `${x.player.first} ${x.player.last}`,
        detail: `But : ${pctText(x.chance)} (attaque ${x.player.att}, mental ${x.player.men}).`,
        effects: [odds('but', x.chance)],
        note: `Attaque ${x.player.att}, mental ${x.player.men}.`,
      })),
    };
  }
  // La prolongation : toujours proposée, même après 3 décisions.
  if (m.aet && m.minute === FULL_TIME && !asked('extratime')) {
    const tiredest = Math.round(Math.min(...t.on.slice(1).filter((id) => !t.sentOff.includes(id)).map((id) => t.energy[id] ?? 100)));
    return {
      id: 'extratime',
      title: 'Prolongation',
      text: `${text} après 90 minutes : 30 minutes de plus, puis les tirs au but. Ton joueur le plus fatigué est à ${tiredest} % d'énergie. Tu as droit à un 6e changement.`,
      choices: [
        { id: 'et_attack', label: 'Aller chercher la victoire', detail: `Attaque +12 %, défense −6 % jusqu'à la ${EXTRA_END}e. Éviter la loterie des tirs au but.`, effects: [effect('attaque', 12, '%'), effect('défense', -6, '%')], note: `Jusqu’à la ${EXTRA_END}e : éviter la loterie des tirs au but.` },
        { id: 'et_hold', label: 'Tenir et viser les tirs au but', detail: 'Défense +10 % pendant la prolongation, et tes tireurs gagnent en sang-froid (+5 % de réussite).', effects: [effect('défense', 10, '%'), effect('réussite aux tirs au but', 5, '%')], note: 'Pendant la prolongation.' },
        { id: 'et_legs', label: 'Remobiliser les jambes', detail: 'Tous tes joueurs récupèrent 15 points d\'énergie.', effects: [effect('énergie de tous', 15)] },
      ],
    };
  }
  if (full) return null;

  const hurt = m.flags.injured;
  if (hurt !== undefined && t.hurt.includes(hurt) && !asked('injury')) {
    const sub = replacementFor(m, side, hurt, pm);
    const choices: Choice[] = [];
    if (sub) choices.push({ id: 'inj_sub', label: `Faire entrer ${sub.last}`, detail: `${name(hurt)} sort, ${sub.last} (niveau ${ovr(sub)}) prend sa place. Utilise un changement.`, effects: [fact(`${sub.last} entre, niveau ${ovr(sub)}`, true), fact('un changement de moins', false)] });
    choices.push({ id: 'inj_keep', label: `Le laisser jouer`, detail: `Il reste sur le terrain mais ne joue qu'à 65 % de son niveau, et son absence s'allonge de 2 matchs.`, effects: [effect('son niveau', -35, '%'), effect('matchs d’absence', 2, '', true)] });
    if (!sub) choices.push({ id: 'inj_def', label: 'Le laisser et resserrer les lignes', detail: `Plus de changement possible : défense +8 % jusqu'à la fin pour compenser.`, effects: [effect('défense', 8, '%')], note: 'Plus de changement possible. Jusqu’à la fin du match.' });
    return { id: 'injury', title: 'Blessure', text: `${name(hurt)} se tient la cuisse et grimace. Tu as utilisé ${t.subs} changement${t.subs > 1 ? 's' : ''} sur ${maxSubs(m)}.`, choices };
  }

  if (m.flags.oppRed && !asked('oppred')) {
    return {
      id: 'oppred',
      title: 'Expulsion adverse',
      text: `${other.name} est réduit à 10. ${text}. Comment en profiter ?`,
      choices: [
        { id: 'red_attack', label: 'Attaquer en nombre', detail: "Attaque +12 % jusqu'à la fin du match.", effects: [effect('attaque', 12, '%')], note: 'Jusqu’à la fin du match.' },
        { id: 'red_ball', label: 'Faire courir le ballon', detail: "Contrôle du jeu +8 % jusqu'à la fin. Leurs jambes vont lâcher.", effects: [effect('contrôle du jeu', 8, '%')], note: 'Jusqu’à la fin du match.' },
        { id: 'red_safe', label: 'Rester prudent', detail: "Défense +8 % jusqu'à la fin. Pas de contre-attaque à 10 contre 11.", effects: [effect('défense', 8, '%')], note: 'Jusqu’à la fin du match.' },
      ],
    };
  }

  const hot = m.flags.hot;
  if (hot !== undefined && t.on.includes(hot) && !t.sentOff.includes(hot) && !asked('hot')) {
    const sub = replacementFor(m, side, hot, pm);
    const choices: Choice[] = [];
    if (sub) choices.push({ id: 'hot_sub', label: `Le remplacer par ${sub.last}`, detail: 'Plus aucun risque de second carton. Utilise un changement.', effects: [fact('plus de risque de second carton', true), fact('un changement de moins', false)] });
    choices.push({ id: 'hot_talk', label: 'Lui parler depuis le banc', detail: `Son mental (${pm.get(hot)?.men ?? 50}) décide : s'il ne se calme pas, gros risque de second jaune.`, effects: [fact(`son mental décide : ${pm.get(hot)?.men ?? 50}`, (pm.get(hot)?.men ?? 50) >= 60)], note: 'S’il ne se calme pas, gros risque de second jaune.' });
    choices.push({ id: 'hot_keep', label: 'Le laisser faire', detail: "Il garde son agressivité, mais le risque d'expulsion est très élevé.", effects: [fact('risque d’expulsion très élevé', false)], note: 'Il garde son agressivité.' });
    return { id: 'hot', title: 'Joueur sur les nerfs', text: `${name(hot)}, déjà averti, conteste chaque décision de l'arbitre.`, choices };
  }

  // --- Les décisions prévues avant le match ---
  if (m.plan.half && m.minute === 45 && !asked('half')) {
    return {
      id: 'half',
      title: 'Causerie de mi-temps',
      text: `${text}. Que dis-tu à tes joueurs dans le vestiaire ?`,
      choices: [
        { id: 'shout', label: 'Hausser le ton', detail: "Attaque +10 % jusqu'à la 70e. Risque : 1 fois sur 4, l'équipe se crispe (défense −8 %).", effects: [effect('attaque', 10, '%'), ...under('Risque', [effect('défense', -8, '%')])], note: 'Jusqu’à la 70e. Risque : 1 fois sur 4.' },
        { id: 'cheer', label: 'Encourager', detail: "Contrôle du jeu +6 % jusqu'à la fin du match. Aucun risque.", effects: [effect('contrôle du jeu', 6, '%')], note: 'Jusqu’à la fin du match. Aucun risque.' },
        { id: 'rest', label: 'Faire souffler', detail: "Tous tes joueurs récupèrent 12 points d'énergie.", effects: [effect('énergie de tous', 12)] },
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
        { id: 'direct', label: `Frappe directe de ${fk.striker.last}`, detail: `But : ${pctText(fk.strikeChance)} (attaque ${fk.striker.att}). Aucun risque.`, effects: [odds('but', fk.strikeChance)], note: `Attaque ${fk.striker.att}. Aucun risque.` },
        { id: 'cross', label: `Centre pour la tête de ${fk.target.last}`, detail: `But : ${pctText(fk.crossChance)} (physique ${fk.target.phy}). Risque : contre-attaque 1 fois sur 4 si ça rate.`, effects: [odds('but', fk.crossChance)], note: `Physique ${fk.target.phy}. Risque : contre-attaque 1 fois sur 4 si ça rate.` },
        { id: 'short', label: 'Jouer court', detail: 'Pas de tir, mais attaque et contrôle +10 % pendant 15 minutes.', effects: [effect('attaque', 10, '%'), effect('contrôle du jeu', 10, '%')], note: 'Pas de tir. Pendant 15 minutes.' },
      ],
    };
  }

  if (m.plan.oppswitch && m.minute === m.plan.oppswitch && !asked('oppswitch')) {
    // Il a changé de style selon le score (voir `switchStyleOf` dans match.ts) : devant, il recule ; sinon, il presse.
    return {
      id: 'oppswitch',
      title: "L'adversaire change de plan",
      text:
        other.tactic.style === 'contre'
          ? `${other.name} mène et recule pour jouer la contre-attaque. Tu réagis ?`
          : `${other.name} passe au pressing pour aller chercher le match. Tu réagis ?`,
      choices: [
        { id: 'sw_keep', label: 'Garder ton plan', detail: "Tes joueurs restent concentrés : contrôle du jeu +4 % jusqu'à la fin.", effects: [effect('contrôle du jeu', 4, '%')], note: 'Jusqu’à la fin du match.' },
        { id: 'sw_close', label: 'Fermer le jeu', detail: "Défense +10 %, attaque −8 % jusqu'à la fin.", effects: [effect('défense', 10, '%'), effect('attaque', -8, '%')], note: 'Jusqu’à la fin du match.' },
      ],
    };
  }

  if (m.plan.late && m.minute === LATE_MINUTE && diff >= 2 && !asked('momentum')) {
    return {
      id: 'momentum',
      title: 'Le match est en main',
      text: `${LATE_MINUTE}e minute. ${text}. Comment gérer la fin ?`,
      choices: [
        { id: 'mo_rest', label: 'Ménager les cadres', detail: "Tes joueurs récupèrent 15 points d'énergie : moins de fatigue, moins de blessures.", effects: [effect('énergie de tous', 15)], note: 'Moins de fatigue, moins de blessures.' },
        { id: 'mo_more', label: 'Enfoncer le clou', detail: "Attaque +10 %, défense −5 % jusqu'à la fin. Pour la différence de buts.", effects: [effect('attaque', 10, '%'), effect('défense', -5, '%')], note: 'Jusqu’à la fin du match.' },
        { id: 'mo_manage', label: 'Gérer le score', detail: "Défense +10 %, contrôle du jeu +3 % jusqu'à la fin.", effects: [effect('défense', 10, '%'), effect('contrôle du jeu', 3, '%')], note: 'Jusqu’à la fin du match.' },
      ],
    };
  }

  if (m.plan.lastcorner && m.minute === m.plan.lastcorner && diff === -1 && !asked('lastcorner')) {
    return {
      id: 'lastcorner',
      title: 'Dernier corner',
      text: `${m.minute}e minute, tu es mené d'un but. Corner pour toi : c'est peut-être la dernière occasion.`,
      choices: [
        { id: 'lc_keeper', label: 'Faire monter le gardien', detail: "But : environ 16 %. Risque : 1 fois sur 2, contre-attaque sur un but vide si ça rate.", effects: [odds('but', 0.16)], note: 'Risque : 1 fois sur 2, contre-attaque sur un but vide si ça rate.' },
        { id: 'lc_cross', label: 'Centre au second poteau', detail: 'But : environ 10 %. Aucun risque.', effects: [odds('but', 0.1)], note: 'Aucun risque.' },
        { id: 'lc_short', label: 'Jouer court et garder le ballon', detail: "But : environ 6 %, mais la pression continue : attaque +10 % jusqu'à la fin.", effects: [odds('but', 0.06), effect('attaque', 10, '%')], note: 'Jusqu’à la fin du match.' },
      ],
    };
  }

  if (m.plan.late && m.minute === LATE_MINUTE && diff < 2 && !asked('late')) {
    const choices: Choice[] =
      diff < 0
        ? [
            { id: 'allin', label: "Tout pour l'attaque", detail: "Attaque +18 %, défense −15 % jusqu'à la fin.", effects: [effect('attaque', 18, '%'), effect('défense', -15, '%')], note: 'Jusqu’à la fin du match.' },
            { id: 'patient', label: 'Rester patient', detail: "Contrôle du jeu +6 % jusqu'à la fin. Aucun risque.", effects: [effect('contrôle du jeu', 6, '%')], note: 'Jusqu’à la fin du match. Aucun risque.' },
            { id: 'long', label: "Jouer long vers l'avant", detail: "Attaque +10 %, contrôle du jeu −8 % jusqu'à la fin.", effects: [effect('attaque', 10, '%'), effect('contrôle du jeu', -8, '%')], note: 'Jusqu’à la fin du match.' },
          ]
        : diff === 0
          ? [
              { id: 'win', label: 'Jouer la gagne', detail: "Attaque +12 %, défense −10 % jusqu'à la fin.", effects: [effect('attaque', 12, '%'), effect('défense', -10, '%')], note: 'Jusqu’à la fin du match.' },
              { id: 'point', label: 'Assurer le point', detail: "Défense +12 %, attaque −12 % jusqu'à la fin.", effects: [effect('défense', 12, '%'), effect('attaque', -12, '%')], note: 'Jusqu’à la fin du match.' },
              { id: 'steady', label: 'Garder le cap', detail: "Aucun changement tactique. Tes joueurs récupèrent 8 points d'énergie.", effects: [effect('énergie de tous', 8)], note: 'Aucun changement tactique.' },
            ]
          : [
              { id: 'lock', label: 'Fermer la boutique', detail: "Défense +15 %, attaque −20 % jusqu'à la fin.", effects: [effect('défense', 15, '%'), effect('attaque', -20, '%')], note: 'Jusqu’à la fin du match.' },
              { id: 'keep', label: 'Garder le ballon', detail: "Contrôle du jeu +8 % jusqu'à la fin.", effects: [effect('contrôle du jeu', 8, '%')], note: 'Jusqu’à la fin du match.' },
              { id: 'kill', label: 'Chercher un but de plus', detail: "Attaque +10 %, défense −8 % jusqu'à la fin.", effects: [effect('attaque', 10, '%'), effect('défense', -8, '%')], note: 'Jusqu’à la fin du match.' },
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
  if (momentId === 'talk') {
    m.asked.push('talk');
    const k = choiceId.replace('talk_', '') as TalkKind;
    if (!TALKS.includes(k)) return;
    const ctx = talkContext(m, side, pm);
    const e = talkEffect(k, ctx);
    const bad = e.risk && rnd(m.rng) < e.risk.chance;
    const b = bad ? e.risk!.boost : e.boost;
    const lift = !bad && ctx.leader ? LEADER_TALK : 0;
    m.teams[side].boosts.push({ att: b.att + (b.att > 1 ? lift : 0), def: b.def + (b.def > 1 ? lift : 0), ctl: b.ctl + (b.ctl > 1 ? lift : 0), until: b.until });
    info(m, side, `Causerie : ${bad ? e.risk!.said : e.said}`);
    return;
  }
  if (momentId === 'penalty') {
    m.asked.push('penalty');
    takePenalty(m, pm, Number(choiceId.split(':')[1]));
    return;
  }
  // Le coup franc se calcule avant de marquer la décision comme prise, avec les mêmes chiffres que ceux affichés.
  const fk = momentId === 'freekick' ? freeKick(m, side, pm) : null;
  m.asked.push(momentId);
  const t = m.teams[side];
  const other = side === 0 ? 1 : 0;
  const boost = (att: number, def: number, ctl: number, until: number): void => {
    t.boosts.push({ att, def, ctl, until });
  };
  const replace = (outId: number | undefined): boolean => {
    if (outId === undefined) return false;
    const sub = replacementFor(m, side, outId, pm);
    return !!sub && substitute(m, side, outId, sub.id, pm);
  };
  const lastName = (id: number | undefined): string => (id === undefined ? '?' : (pm.get(id)?.last ?? '?'));
  const best = (key: 'att' | 'phy'): number => {
    const ids = t.on.slice(1).filter((id) => !t.sentOff.includes(id));
    return ids.reduce((a, b) => ((pm.get(b)?.[key] ?? 0) > (pm.get(a)?.[key] ?? 0) ? b : a), ids[0]);
  };

  switch (choiceId) {
    // --- Prolongation ---
    case 'et_attack':
      boost(1.12, 0.94, 1, EXTRA_END);
      info(m, side, 'Prolongation : tu lances tout le monde vers l\'avant. Il faut en finir avant les tirs au but !');
      break;
    case 'et_hold':
      boost(1, 1.1, 1, EXTRA_END);
      m.calm[side] += 0.05;
      info(m, side, 'Prolongation : bloc bas, et tes tireurs se préparent déjà aux tirs au but.');
      break;
    case 'et_legs':
      restAll(m, side, 15);
      info(m, side, 'Prolongation : étirements, eau, encouragements. Tes joueurs retrouvent des jambes.');
      break;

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
          play: 'freekick',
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
          play: 'fkcross',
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

    // --- Blessure ---
    case 'inj_sub': {
      const id = m.flags.injured;
      delete m.flags.injured;
      if (!replace(id)) info(m, side, `Impossible de remplacer ${lastName(id)} : il reste sur le terrain.`);
      break;
    }
    case 'inj_keep':
    case 'inj_def': {
      const id = m.flags.injured;
      delete m.flags.injured;
      if (id !== undefined) playThroughInjury(m, id);
      if (choiceId === 'inj_def') boost(1, 1.08, 1, 90);
      info(m, side, `${lastName(id)} serre les dents et reste sur le terrain.`);
      break;
    }

    // --- Expulsion adverse ---
    case 'red_attack':
      boost(1.12, 1, 1, 90);
      info(m, side, 'Consigne : on attaque en nombre, ils sont à 10 !');
      break;
    case 'red_ball':
      boost(1, 1, 1.08, 90);
      info(m, side, 'Consigne : on fait courir le ballon.');
      break;
    case 'red_safe':
      boost(1, 1.08, 1, 90);
      info(m, side, 'Consigne : on reste prudent, pas de contre-attaque.');
      break;

    // --- Joueur sur les nerfs ---
    case 'hot_sub': {
      const id = m.flags.hot;
      delete m.flags.hot;
      replace(id);
      break;
    }
    case 'hot_talk': {
      const id = m.flags.hot;
      delete m.flags.hot;
      const calm = (pm.get(id ?? -1)?.men ?? 50) / 100;
      if (id !== undefined && rnd(m.rng) > calm) {
        t.hot.push(id);
        info(m, side, `${lastName(id)} n'écoute rien et continue de s'emporter…`);
      } else {
        info(m, side, `${lastName(id)} lève la main en signe d'excuse : il s'est calmé.`);
      }
      break;
    }
    case 'hot_keep': {
      const id = m.flags.hot;
      delete m.flags.hot;
      if (id !== undefined) t.hot.push(id);
      boost(1.04, 1, 1, 90);
      info(m, side, `${lastName(id)} reste sur le terrain, toujours aussi remonté.`);
      break;
    }

    // --- L'adversaire change de plan ---
    case 'sw_keep':
      boost(1, 1, 1.04, 90);
      info(m, side, 'Consigne : on garde notre plan, sans paniquer.');
      break;
    case 'sw_close':
      boost(0.92, 1.1, 1, 90);
      info(m, side, 'Consigne : on ferme le jeu.');
      break;

    // --- Match en main ---
    case 'mo_rest':
      restAll(m, side, 15);
      info(m, side, 'Consigne : on ménage les cadres.');
      break;
    case 'mo_more':
      boost(1.1, 0.95, 1, 90);
      info(m, side, 'Consigne : on enfonce le clou !');
      break;
    case 'mo_manage':
      boost(1, 1.1, 1.03, 90);
      info(m, side, 'Consigne : on gère le score.');
      break;

    // --- Dernier corner ---
    case 'lc_keeper': {
      const target = best('phy');
      const ev = setPiece(m, side, target, 0.16, {
        kind: 2,
        play: 'corner',
        goal: `BUT ! Sur le corner, avec le gardien monté, ${lastName(target)} égalise dans la cohue !`,
        saved: `Le gardien adverse capte le corner devant ${lastName(target)}…`,
        missed: `Le corner est dégagé : tout le monde redescend en courant !`,
      });
      if (ev.type !== 'goal' && rnd(m.rng) < 0.5) {
        info(m, other, `Contre-attaque sur un but vide pour ${m.teams[other].name} !`);
        forceShot(m, other, 2, pm);
      }
      break;
    }
    case 'lc_cross': {
      const target = best('phy');
      setPiece(m, side, target, 0.1, {
        kind: 2,
        play: 'corner',
        goal: `BUT ! ${lastName(target)} reprend le corner au second poteau et égalise !`,
        saved: `La tête de ${lastName(target)} est captée.`,
        missed: `La tête de ${lastName(target)} frôle le poteau.`,
      });
      break;
    }
    case 'lc_short': {
      const shooter = best('att');
      setPiece(m, side, shooter, 0.06, {
        kind: 1,
        play: 'long',
        goal: `BUT ! Corner joué court, et ${lastName(shooter)} trouve la lucarne !`,
        saved: `Corner joué court, la frappe de ${lastName(shooter)} est arrêtée.`,
        missed: `Corner joué court, la frappe de ${lastName(shooter)} passe au-dessus.`,
      });
      boost(1.1, 1, 1, 90);
      break;
    }
  }
}

// ---------- La causerie d'avant-match ----------
//
// Avant le coup d'envoi, un mot au groupe : rester calmes, exiger beaucoup, ou libérer les joueurs. L'effet dépend du
// contexte (favori, outsider, ou à peu près à égalité : l'écart de niveau moyen des deux onze), et des caractères : un
// meneur titulaire ajoute 2 points à ce que la causerie apporte. Exiger d'un outsider, c'est risquer de le crisper ;
// libérer un favori, de le relâcher. Toujours proposée, elle ne compte pas parmi les trois décisions du match.

export type TalkKind = 'calm' | 'demand' | 'free';
const TALKS: TalkKind[] = ['calm', 'demand', 'free'];
const TALK_LABEL: Record<TalkKind, string> = { calm: 'Rester calmes', demand: 'Exiger beaucoup', free: 'Les libérer' };
/** Ce qu'un meneur titulaire ajoute à ce que la causerie apporte (multiplicateur : 0,02 = 2 points). */
const LEADER_TALK = 0.02;

interface TalkContext {
  /** Écart de niveau moyen des deux onze (le mien moins le sien). */
  gap: number;
  role: 'favori' | 'outsider' | 'egal';
  leader: boolean;
  text: string;
}

interface TalkBoost { att: number; def: number; ctl: number; until: number }
interface TalkEffect {
  boost: TalkBoost;
  said: string;
  /** Le risque : sa chance, et ce qu'il donne à la place. */
  risk?: { chance: number; boost: TalkBoost; said: string };
}

function talkContext(m: MatchState, side: 0 | 1, pm: PlayerMap): TalkContext {
  const level = (s: 0 | 1): number => {
    const on = m.teams[s].on.map((id) => pm.get(id)).filter((p): p is Player => !!p);
    return on.reduce((t, p) => t + ovr(p), 0) / Math.max(1, on.length);
  };
  const gap = Math.round(level(side) - level(side === 0 ? 1 : 0));
  const role = gap >= 3 ? 'favori' : gap <= -3 ? 'outsider' : 'egal';
  const leader = m.teams[side].on.some((id) => hasTrait({ id }, 'meneur'));
  const text =
    role === 'favori' ? `Ton équipe est favorite (${gap} points de niveau de plus).` : role === 'outsider' ? `Ton équipe part outsider (${-gap} points de niveau de moins).` : 'Les deux équipes se valent.';
  return { gap, role, leader, text: leader ? `${text} Ton meneur est titulaire : il relaiera ton message.` : text };
}

function talkEffect(k: TalkKind, c: TalkContext): TalkEffect {
  if (k === 'calm') return { boost: { att: 1, def: 1, ctl: 1.06, until: 30 }, said: 'tu demandes du calme. L’équipe entre dans le match posément.' };
  if (k === 'demand') {
    const boost = { att: c.role === 'favori' ? 1.1 : 1.07, def: 1, ctl: 1, until: 45 };
    const said = 'tu exiges beaucoup de tes joueurs. Ils entrent le couteau entre les dents !';
    if (c.role === 'favori') return { boost, said };
    return { boost, said, risk: { chance: c.role === 'outsider' ? 1 / 3 : 1 / 5, boost: { att: 1, def: 0.94, ctl: 1, until: 45 }, said: 'tu exiges beaucoup… et l’équipe entre crispée sur le terrain.' } };
  }
  if (c.role === 'outsider') return { boost: { att: 1.05, def: 1.05, ctl: 1, until: 45 }, said: 'tu libères tes joueurs : rien à perdre. Ils jouent sans pression.' };
  const boost = { att: 1, def: 1, ctl: 1.03, until: 90 };
  const said = 'tu libères tes joueurs. Ils prennent du plaisir.';
  if (c.role === 'egal') return { boost, said };
  return { boost, said, risk: { chance: 1 / 4, boost: { att: 1, def: 0.95, ctl: 1, until: 30 }, said: 'tu libères tes joueurs… qui se relâchent un peu trop.' } };
}

/** Ce que fait une causerie, en clair. */
/** La chance du risque d'une causerie, dite en mots. */
const talkOdds = (chance: number): string => (chance >= 0.33 ? '1 fois sur 3' : chance >= 0.25 ? '1 fois sur 4' : '1 fois sur 5');
const untilText = (until: number): string => (until >= 90 ? 'jusqu’à la fin du match' : `jusqu’à la ${until}e`);

/** Les effets d'une causerie en chiffres (voir effects.ts), et ce que les chiffres ne disent pas. */
function talkChips(e: TalkEffect, leader: boolean): { effects: Effect[]; note: string } {
  // Un meneur sur le terrain ajoute sa part à ce qui monte, comme dans la phrase.
  const chips = (b: TalkBoost, lead: boolean): Effect[] => {
    const one = (label: string, x: number): Effect[] => (x === 1 ? [] : [effect(label, Math.round((x - 1) * 100 + (lead && x > 1 ? LEADER_TALK * 100 : 0)), '%')]);
    return [...one('attaque', b.att), ...one('défense', b.def), ...one('contrôle du jeu', b.ctl)];
  };
  const until = untilText(e.boost.until);
  const note = `${until[0].toUpperCase()}${until.slice(1)}.`;
  if (!e.risk) return { effects: chips(e.boost, leader), note: `${note} Aucun risque.` };
  return { effects: [...chips(e.boost, leader), ...under('Risque', chips(e.risk.boost, false))], note: `${note} Risque : ${talkOdds(e.risk.chance)}.` };
}

function talkDetail(e: TalkEffect, leader: boolean): string {
  const pct = (x: number): string => `${x > 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100 + (leader && x > 1 ? LEADER_TALK * 100 : 0))} %`;
  const parts = (b: TalkBoost): string => {
    const out: string[] = [];
    if (b.att !== 1) out.push(`attaque ${pct(b.att)}`);
    if (b.def !== 1) out.push(`défense ${pct(b.def)}`);
    if (b.ctl !== 1) out.push(`contrôle du jeu ${pct(b.ctl)}`);
    return `${out.join(', ')} ${untilText(b.until)}`;
  };
  const main = parts(e.boost);
  const text = `${main[0].toUpperCase()}${main.slice(1)}.`;
  if (!e.risk) return `${text} Aucun risque.`;
  const r = e.risk;
  const odds = talkOdds(r.chance);
  const neg = (b: TalkBoost): string => {
    const out: string[] = [];
    if (b.def !== 1) out.push(`défense −${Math.round((1 - b.def) * 100)} %`);
    if (b.att !== 1) out.push(`attaque −${Math.round((1 - b.att) * 100)} %`);
    return `${out.join(', ')} jusqu’à la ${b.until}e`;
  };
  return `${text} Risque : ${odds}, l’équipe ${r.said.includes('crispée') ? 'se crispe' : 'se relâche'} (${neg(r.boost)}).`;
}
