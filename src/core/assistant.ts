// Le staff peut prendre une partie du travail de l'entraîneur (Staff › Délégations). L'adjoint, match après match :
// régler la tactique face au prochain adversaire, composer l'équipe, gérer les changements pendant le match, répondre
// aux journalistes, donner les séances individuelles de la semaine. Le médecin chef : soigner les blessés. Le
// négociateur : vendre les joueurs marqués « À vendre ». Le chef scout : signer les pépites utiles (voir cellule.ts).
// Chaque tâche demande la personne qui la fait ; elle se confie et se reprend à tout moment. (Les scouts, eux,
// repartent tout seuls en mission permanente : voir scout.ts.)

import { availableSquad, clubLevel, nextUserMatch, squadOf, validLineup } from './league';
import { adviceAgainst, FAST_GAP, ordersOf, speedGap, styleOrders } from './orders';
import { autoLineup, slotsOf } from './ratings';
import type { Club, DelegateKey, Game, Instructions, Mentality, Player, RoleKey, Tactic } from './types';
import { holders } from './staff';
import { careCost, careLeft, treatPlayer } from './economy';
import { freshOf } from './fresh';
import { playSolo, soloCandidates, soloDone, soloKeys, soloLeft, soloRefusal } from './individual';
import { tell } from './inbox';
import { userSquad } from './league';
import { skipPress } from './press';
import { ovr } from './ratings';
import type { SessionKey } from './training';
import { wageBill } from './values';

/** L'adjoint ne fait travailler seul qu'un joueur frais : il le reste après la séance, et ne risque rien. */
export const SOLO_FRESH_MIN = 85;

/** Les tâches de l'adjoint, puis toutes (avec celles de la cellule de recrutement et du médecin). */
export const ADJOINT_TASKS: DelegateKey[] = ['tactic', 'lineup', 'subs', 'press', 'solo'];
export const DELEGATE_KEYS: DelegateKey[] = [...ADJOINT_TASKS, 'sales', 'youth', 'care'];
/** Qui fait chaque tâche. */
export const DELEGATE_ROLE: Record<DelegateKey, RoleKey> = {
  tactic: 'adjoint',
  lineup: 'adjoint',
  subs: 'adjoint',
  press: 'adjoint',
  solo: 'adjoint',
  sales: 'negociateur',
  youth: 'chefscout',
  care: 'medecin',
};

export const DELEGATE_LABEL: Record<DelegateKey, string> = {
  tactic: 'La tactique, match après match',
  lineup: "La composition d'équipe",
  subs: 'Les changements pendant le match',
  press: 'Les conférences de presse',
  solo: 'Les séances individuelles',
  sales: 'Vendre les joueurs « À vendre »',
  youth: 'Signer les pépites utiles',
  care: 'Soigner les blessés',
};

/** Ce que fait chaque personne pour chaque tâche, dit en clair. */
export const DELEGATE_HELP: Record<DelegateKey, string> = {
  tactic:
    "Avant chaque match, il choisit le style qui contre celui de l'adversaire, l'état d'esprit selon le rapport de force, et les consignes adaptées. Tu gardes la formation, le capitaine et le tireur.",
  lineup: 'Avant chaque match, il aligne le meilleur onze disponible et le meilleur banc, sans les blessés ni les suspendus.',
  subs: 'Pendant le match, il remplace les joueurs épuisés (vers la 60e, la 68e et la 76e minute) quand un remplaçant ferait mieux. Tu peux toujours faire tes propres changements.',
  press: 'Il répond aux journalistes à ta place, sans faire de vagues : aucun effet, aucun pari. Tu ne vois plus la conférence.',
  solo: `Chaque semaine, il donne les séances individuelles aux joueurs qui progressent encore, les plus jeunes et les plus prometteurs d’abord : une chacun, sur l’exercice de leur axe de travail ou de leur poste. Seulement à ceux qui sont frais (${SOLO_FRESH_MIN} de fraîcheur au moins) : aucun risque de blessure. Pas pendant un stage.`,
  care: 'Entre deux matchs, il soigne les blessés, le plus fort d’abord, tant qu’il reste des soins et que la caisse garde de quoi payer une journée de salaires.',
  sales:
    'Après chaque journée de mercato, il cherche un acheteur pour chaque joueur marqué « À vendre », et le vend jamais sous sa valeur : un peu au-dessus selon sa note de négociation, si l’acheteur peut payer. Il répond aussi aux offres reçues pour eux.',
  youth:
    'Après chaque journée de mercato, il signe parmi les pépites ramenées par les scouts celles qui comblent un manque : une ligne trop courte, ou sans jeune de 21 ans ou moins. Seulement si leur potentiel atteint le niveau de l’effectif, et dans la caisse, le budget de salaires et la place de l’effectif.',
};

/** Peut-on confier cette tâche ? Il faut la personne qui la fait (un adjoint, par défaut). */
export const canDelegate = (g: Game, key: DelegateKey = 'tactic'): boolean => g.userClubId >= 0 && holders(g, DELEGATE_ROLE[key]).length > 0;

/** Cette tâche est-elle confiée (et y a-t-il quelqu'un pour la faire) ? */
export const delegated = (g: Game, key: DelegateKey): boolean => canDelegate(g, key) && !!g.delegate?.[key];

/** À partir de cet écart de niveau (avantage du terrain compris), l'adjoint attaque ou se replie. */
const MENTALITY_GAP = 3;

/** Le prochain adversaire du club, ou null s'il n'y a pas de match à venir. */
function nextOpponent(g: Game): { opp: Club; home: boolean } | null {
  const uf = nextUserMatch(g);
  if (!uf) return null;
  const opp = g.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home];
  return opp ? { opp, home: uf.side === 0 } : null;
}

/**
 * La tactique que l'adjoint choisirait pour le prochain match : le style du club (aucun style n'en bat un autre), un
 * état d'esprit selon le rapport de force, et les consignes du style corrigées par ses conseils. La formation, le
 * capitaine et le tireur restent ceux de l'entraîneur. Null s'il n'y a pas de match à venir.
 */
export function assistantTactic(g: Game): Tactic | null {
  const next = nextOpponent(g);
  if (!next) return null;
  const club = g.clubs[g.userClubId];
  const { opp, home } = next;
  const style = club.tactic.style;
  const gap = clubLevel(g, club.id) - clubLevel(g, opp.id) + (home ? 1 : -1);
  const mentality: Mentality = gap >= MENTALITY_GAP ? 'offensif' : gap <= -MENTALITY_GAP ? 'defensif' : 'equilibre';

  // La vitesse de ses attaquants face à tes défenseurs, et l'inverse.
  const mine = new Map(squadOf(g, club.id).map((p) => [p.id, p]));
  const mySlots = slotsOf(club.tactic.formation);
  const ours = validLineup(g, club).map((id, i) => ({ phy: mine.get(id)?.phy ?? 50, slot: mySlots[i] }));
  const oppSquad = squadOf(g, opp.id);
  const oppById = new Map(oppSquad.map((p) => [p.id, p]));
  const oppSlots = slotsOf(opp.tactic.formation);
  const theirs = autoLineup(oppSquad, opp.tactic.formation).map((id, i) => ({ phy: oppById.get(id)?.phy ?? 50, slot: oppSlots[i] }));
  const advice = adviceAgainst(ordersOf(opp.tactic), speedGap(theirs, ours) >= FAST_GAP, speedGap(ours, theirs) >= FAST_GAP);
  const orders = advice.reduce<Instructions>((acc, a) => ({ ...acc, ...a.set }), styleOrders(style));
  return { ...club.tactic, style, mentality, orders };
}

/**
 * L'adjoint prépare le prochain match : il règle ce qu'on lui a confié (tactique, composition).
 * Appelé après chaque action du joueur : ce qu'il gère est toujours à jour, même après un achat ou une blessure.
 */
/** L'exercice que l'adjoint donne à un joueur : celui de son axe de travail, sinon celui de son poste. */
export function soloDrillFor(p: Player): SessionKey {
  const byFocus: Record<string, SessionKey> = { att: 'finition', def: 'defense', phy: 'physique', men: 'mental' };
  const byPos: Record<Player['pos'], SessionKey> = { G: 'gardiens', D: 'defense', M: 'passes', A: 'finition' };
  const keys = soloKeys(p);
  const wanted = (p.focus && byFocus[p.focus]) || byPos[p.pos];
  return keys.includes(wanted) ? wanted : keys.includes(byPos[p.pos]) ? byPos[p.pos] : keys[0];
}

/**
 * Le travail de la semaine que le staff fait seul, si on le lui a confié : répondre aux journalistes, donner les séances
 * individuelles, soigner les blessés. Sans effet s'il n'y a rien à faire : on peut l'appeler après chaque action.
 */
export function staffRoutine(g: Game): void {
  if (g.userClubId < 0) return;
  // La conférence de presse : l'adjoint répond, sans faire de vagues (skipPress le dit dans les messages).
  if (g.press && delegated(g, 'press')) skipPress(g);
  // Les séances individuelles : une par joueur, aux plus prometteurs qui sont frais. Pas pendant un stage.
  if (!g.camp && delegated(g, 'solo') && soloLeft(g) > 0) {
    const had = new Set(soloDone(g).map((r) => r.id));
    const given: string[] = [];
    for (const p of soloCandidates(g)) {
      if (soloLeft(g) <= 0) break;
      if (had.has(p.id) || freshOf(p) < SOLO_FRESH_MIN || soloRefusal(g, p)) continue;
      if (playSolo(g, p.id, soloDrillFor(p))) given.push(p.last);
    }
    if (given.length > 0) tell(g, `Séances individuelles données par ton adjoint : ${given.join(', ')}.`);
  }
  // Les soins : le plus fort d'abord, tant qu'il reste des soins et de quoi payer une journée de salaires.
  if (delegated(g, 'care')) {
    const treated = new Map<string, number>();
    for (;;) {
      const hurt = userSquad(g).filter((p) => (p.out ?? 0) > 0).sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      if (!hurt || careLeft(g) <= 0 || g.cash - careCost(g) < wageBill(g) || !treatPlayer(g, hurt.id)) break;
      treated.set(hurt.last, (treated.get(hurt.last) ?? 0) + 1);
    }
    if (treated.size > 0) tell(g, `Soins donnés par ton médecin : ${[...treated].map(([n, k]) => (k > 1 ? `${n} (${k})` : n)).join(', ')}.`);
  }
}

export function assistantPrepare(g: Game): void {
  staffRoutine(g);
  if (!canDelegate(g, 'tactic')) return;
  const club = g.clubs[g.userClubId];
  if (g.delegate?.tactic) {
    const t = assistantTactic(g);
    if (t) club.tactic = t;
  }
  if (g.delegate?.lineup) {
    // Le meilleur onze disponible du jour, à chaque poste de la formation : l'adjoint fait souffler les joueurs
    // fatigués quand un remplaçant frais les vaut. Le banc se complète tout seul avec les meilleurs.
    club.lineup = autoLineup(availableSquad(g, club.id), club.tactic.formation, undefined, true);
    club.subs = [];
  }
}

/** Confie une tâche, ou la reprend. Renvoie false s'il n'y a personne pour la faire. */
export function setDelegate(g: Game, key: DelegateKey, on: boolean): boolean {
  if (!canDelegate(g, key)) return false;
  g.delegate = { ...g.delegate, [key]: on };
  assistantPrepare(g);
  return true;
}
