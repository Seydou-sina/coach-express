// Les conférences de presse : avant les matchs qui comptent (le derby, une coupe, le haut ou le bas du tableau, une
// série), les journalistes posent deux questions au plus. Chaque réponse a ses effets, annoncés en clair : le moral du
// groupe ou d'un joueur, les supporters, la confiance de la direction, l'équipe au prochain match ; et parfois un pari
// (« On va les battre »), réglé après le match. La conférence est facultative : on peut laisser l'adjoint répondre
// (sans faire de vagues : aucun effet), ou jouer le match sans y répondre.

import { hasTrait } from './character';
import { cadresOf } from './dressing';
import { form, nextUserMatch, squadOf, standings, userSquad } from './league';
import { formBonus, formState } from './form';
import { tell } from './inbox';
import { moraleOf } from './morale';
import { ovr } from './ratings';
import type { Game, NextBoost, Player } from './types';
import { ROUNDS } from './world';
import { toGauge, playerName } from './util';
import { derbyName, derbyPhrase } from './derby';
import { effect, under, type Effect } from './effects';

/** Ce que fait une réponse. Les écarts de moral, de supporters et de confiance sont en points (sur 100). */
export interface PressEffect {
  /** Le moral de tout le groupe, et celui du joueur dont parle la question. */
  team?: number;
  player?: number;
  fans?: number;
  trust?: number;
  /** L'équipe au prochain match (multiplicateurs de l'attaque, de la défense et du contrôle du jeu). */
  boost?: Omit<NextBoost, 'label'>;
  /** Le joueur dont parle la question joue « en feu » (niveau +4) le prochain match. */
  fire?: boolean;
  /** Un pari sur le prochain match : ce qu'il rapporte si l'équipe gagne, ce qu'il coûte sinon. */
  bet?: { win: PressEffect; other: PressEffect };
}

export interface PressAnswer {
  label: string;
  detail: string;
  effect: PressEffect;
}

export interface PressQuestion {
  text: string;
  /** Le joueur dont parle la question. */
  playerId?: number;
  answers: PressAnswer[];
  /** La réponse choisie. */
  picked?: number;
}

export interface Press {
  opponentId: number;
  /** Pourquoi les journalistes sont là. */
  why: string;
  questions: PressQuestion[];
}

/** Un pari fait en conférence de presse, en attente du prochain match. */
export interface PressBet {
  opponentId: number;
  win: PressEffect;
  other: PressEffect;
}

/** Le niveau d'un club : la moyenne de ses onze meilleurs joueurs. */
const levelOf = (g: Game, clubId: number): number => {
  const best = squadOf(g, clubId).map(ovr).sort((a, b) => b - a).slice(0, 11);
  return best.reduce((s, x) => s + x, 0) / Math.max(1, best.length);
};
const sign = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const pct = (m: number): string => `${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)} %`;

/** Les effets d'une réponse, dits en une phrase (ceux du pari compris). */
export function effectText(e: PressEffect, who?: string): string {
  const text = effectWords(e, who);
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}
/** La même phrase, sans majuscule ni point : celle d'un pari se glisse dans celle de la réponse. */
function effectWords(e: PressEffect, who?: string): string {
  const parts: string[] = [];
  if (e.team) parts.push(`moral du groupe ${sign(e.team)}`);
  if (e.player && who) parts.push(`moral de ${who} ${sign(e.player)}`);
  if (e.fire && who) parts.push(`${who} en feu au prochain match (niveau +4)`);
  if (e.fans) parts.push(`supporters ${sign(e.fans)}`);
  if (e.trust) parts.push(`direction ${sign(e.trust)}`);
  if (e.boost) {
    const b = e.boost;
    if (b.att !== 1) parts.push(`attaque ${pct(b.att)} au prochain match`);
    if (b.def !== 1) parts.push(`défense ${pct(b.def)} au prochain match`);
    if (b.ctl !== 1) parts.push(`contrôle du jeu ${pct(b.ctl)} au prochain match`);
  }
  let text = parts.length > 0 ? parts.join(', ') : 'aucun effet';
  if (e.bet) text += `. Victoire : ${effectWords(e.bet.win, who)} ; sinon : ${effectWords(e.bet.other, who)}`;
  return text;
}

/** Les mêmes effets, un par ligne et en chiffres : de quoi en faire des pastilles (voir effects.ts). */
export function effectChips(e: PressEffect, who?: string): Effect[] {
  const out: Effect[] = [];
  if (e.team) out.push(effect('moral du groupe', e.team));
  if (e.player && who) out.push(effect(`moral de ${who}`, e.player));
  if (e.fire && who) out.push(effect(`niveau de ${who}`, 4));
  if (e.fans) out.push(effect('supporters', e.fans));
  if (e.trust) out.push(effect('direction', e.trust));
  if (e.boost) {
    const part = (label: string, m: number): void => void (m !== 1 && out.push(effect(label, Math.round((m - 1) * 100), '%')));
    part('attaque', e.boost.att);
    part('défense', e.boost.def);
    part('contrôle du jeu', e.boost.ctl);
  }
  if (e.bet) out.push(...under('Victoire', effectChips(e.bet.win, who)), ...under('Sinon', effectChips(e.bet.other, who)));
  return out;
}

/** Ce que les chiffres d'une réponse ne disent pas : quand elle joue sur le terrain. */
export const effectNote = (e: PressEffect): string => (e.boost || e.fire ? 'Sur le terrain : au prochain match.' : '');

/** Une réponse, avec son détail tiré de ses effets. */
const answer = (label: string, effect: PressEffect, who?: string): PressAnswer => ({ label, effect, detail: effectText(effect, who) });

/** Les défaites (ou les victoires) de suite, du match le plus récent en remontant. */
function run(g: Game, letter: 'V' | 'D'): number {
  const last = form(g, g.userClubId, 10);
  let n = 0;
  for (let i = last.length - 1; i >= 0 && last[i] === letter; i--) n++;
  return n;
}

/**
 * Les journées d'écart au moins entre deux conférences de presse ; seul un derby passe outre. Avec un écart d'une
 * journée, un match sur 2,4 avait la sienne (8,6 par saison) ; avec trois, un sur 3,6 (5,8 par saison).
 */
export const PRESS_GAP = 3;

/**
 * La conférence de presse avant le prochain match, s'il compte : le derby, une coupe, un choc entre équipes de tête, le
 * leader face à un outsider, la zone de descente (à partir de la 6e journée), une série de trois victoires ou de trois
 * défaites. Au plus une toutes les trois journées, sauf pour un derby : la presse reste un moment, pas une corvée (voir
 * PRESS_GAP). Sinon null.
 */
export function makePress(g: Game): Press | null {
  if (g.userClubId < 0 || g.round >= ROUNDS) return null;
  const uf = nextUserMatch(g);
  if (!uf) return null;
  const oppId = uf.side === 0 ? uf.fixture.away : uf.fixture.home;
  const opp = g.clubs[oppId];
  const me = g.clubs[g.userClubId];
  const table = uf.kind === 'league' ? standings(g, me.division) : [];
  const myPos = table.findIndex((r) => r.clubId === me.id) + 1;
  const theirPos = table.findIndex((r) => r.clubId === oppId) + 1;
  const settled = g.round >= 3;
  const derby = derbyName(g, oppId);
  const cup = uf.kind !== 'league';
  const wins = run(g, 'V');
  const losses = run(g, 'D');
  const bottom = g.round >= 5 && uf.kind === 'league' && myPos > table.length - 3;
  // Un choc entre deux équipes de tête, ou le leader face à un outsider.
  const clash = settled && uf.kind === 'league' && myPos <= 3 && theirPos <= 4;
  const giant = settled && uf.kind === 'league' && theirPos > 0 && theirPos <= 2 && myPos > 4;
  if (!derby && !cup && !clash && !giant && !bottom && wins < 3 && losses < 3) return null;
  if (!derby && g.pressRound !== undefined && g.round - g.pressRound < PRESS_GAP) return null;
  g.pressRound = g.round;

  const gap = levelOf(g, oppId) - levelOf(g, me.id);
  const questions: PressQuestion[] = [];
  let why: string;

  // La première question : l'enjeu du match.
  if (derby) {
    const the = derbyPhrase(derby).replace(/^le/, 'Le');
    why = `${the} contre ${opp.name} attire les journalistes.`;
    questions.push({
      text: `« ${the} contre ${opp.name} : un match comme les autres ? »`,
      answers: [
        answer('« On va les battre. »', { fans: 3, boost: { att: 1, def: 0.97, ctl: 1 }, bet: { win: { fans: 4, team: 3 }, other: { fans: -5, trust: -3 } } }),
        answer('« Un match à part, pour nos supporters. »', { fans: 2, boost: { att: 1, def: 1, ctl: 1.02 } }),
        answer('« Trois points comme les autres. »', {}),
      ],
    });
  } else if (losses >= 3 || bottom) {
    why = losses >= 3 ? `${losses} défaites de suite : la presse parle de crise.` : 'Ton club est en zone de descente : la presse s’inquiète.';
    questions.push({
      text: '« On parle de crise. Votre place est-elle menacée ? »',
      answers: [
        answer('« Je suis le premier responsable. »', { team: 3, fans: 2, trust: -2 }),
        answer('« Les joueurs doivent se regarder dans la glace. »', { team: -5, boost: { att: 1.04, def: 1, ctl: 1 } }),
        answer('« J’ai la confiance du président. »', g.board && g.board.trust >= 50 ? { trust: 2 } : { trust: -3 }),
      ],
    });
  } else if (wins >= 3) {
    why = `${wins} victoires de suite : les journalistes veulent savoir jusqu'où ira ton équipe.`;
    const goal = me.division === 0 ? 'Le titre' : 'La montée';
    questions.push({
      text: `« ${wins} victoires de suite : jusqu'où ira votre équipe ? »`,
      answers: [
        answer(`« ${goal} est l'objectif. »`, { team: 2, fans: 4, bet: { win: { fans: 2 }, other: { fans: -4, team: -2 } } }),
        answer('« Un match après l’autre. »', { boost: { att: 1, def: 1, ctl: 1.02 } }),
      ],
    });
  } else if (gap >= 3 || giant) {
    why = cup ? `${opp.name}, un adversaire plus fort, en coupe : la presse se déplace.` : `${opp.name}, ${theirPos}e, est favori : la presse se déplace.`;
    questions.push({
      text: `« Face à ${opp.name}, avez-vous vraiment une chance ? »`,
      answers: [
        answer('« Nous allons les surprendre. »', { team: 4, boost: { att: 1.03, def: 1, ctl: 1 }, bet: { win: { fans: 5 }, other: { team: -3 } } }),
        answer('« Nous n’avons rien à perdre. »', { team: 2 }),
        answer('« Nous respectons leur talent. »', {}),
      ],
    });
  } else {
    why = cup ? `Un match de coupe : les journalistes sont là.` : `Ton club joue le haut de tableau : les journalistes sont là.`;
    questions.push({
      text: `« Vous êtes favoris face à ${opp.name}. Le moindre faux pas serait un échec ? »`,
      answers: [
        answer('« Nous assumons ce statut. »', { team: 3, bet: { win: { trust: 2 }, other: { team: -5, trust: -2 } } }),
        answer('« Aucun match n’est gagné d’avance. »', { boost: { att: 1, def: 1, ctl: 1.02 } }),
      ],
    });
  }

  // La seconde question : un joueur. D'abord celui qu'on dit sur le départ, puis une star en méforme, puis une star en feu.
  const mine = userSquad(g).filter((p) => !p.loanIn);
  const stars = [...mine].sort((a, b) => ovr(b) - ovr(a)).slice(0, 6);
  const leaving = mine.find((p) => p.wantsOut) ?? stars.find((p) => hasTrait(p, 'ambitieux') && moraleOf(p) < 70);
  const slump = stars.find((p) => p.form && p.form.length >= 3 && ['doute', 'crise'].includes(formState(formBonus(p))));
  const hot = stars.find((p) => p.form && p.form.length >= 3 && formState(formBonus(p)) === 'sommet');
  if (leaving) {
    const loyal = hasTrait(leaving, 'fidele');
    const keen = hasTrait(leaving, 'ambitieux') || leaving.wantsOut;
    const who = leaving.last;
    questions.push({
      text: `« On annonce le départ de ${playerName(leaving)}. Est-il à vendre ? »`,
      playerId: leaving.id,
      answers: [
        answer('« Il n’est pas à vendre. »', { player: keen ? -4 : loyal ? 10 : 6, fans: 2 }, who),
        answer('« Tout joueur a un prix. »', { player: keen ? 4 : loyal ? -12 : -8, fans: -3 }, who),
      ],
    });
  } else if (slump) {
    const who = slump.last;
    const cadre = cadresOf(g).some((c) => c.p.id === slump.id);
    questions.push({
      text: `« ${playerName(slump)} traverse une période difficile. Garde-t-il votre confiance ? »`,
      playerId: slump.id,
      answers: [
        answer('« Toute ma confiance. »', { player: 8 }, who),
        // Un professionnel répond sur le terrain ; un autre boude.
        // Critiquer un cadre en public froisse tout le vestiaire.
        answer('« Il doit faire mieux. »', { ...(hasTrait(slump, 'pro') ? { player: -6, fire: true } : { player: -10 }), ...(cadre ? { team: -2 } : {}) }, who),
      ],
    });
  } else if (hot) {
    const who = hot.last;
    questions.push({
      text: `« ${playerName(hot)} est en feu. Est-il le meilleur joueur de la division ? »`,
      playerId: hot.id,
      answers: [
        answer('« Il peut aller encore plus loin. »', { player: 8, team: -1 }, who),
        answer('« C’est le collectif qui le fait briller. »', { team: 2, player: -2 }, who),
      ],
    });
  }
  return { opponentId: oppId, why, questions };
}

/** Applique un effet de la presse (sauf le pari, gardé pour après le match). */
function apply(g: Game, e: PressEffect, p: Player | undefined, label: string): void {
  if (e.team) for (const q of userSquad(g)) q.morale = toGauge(moraleOf(q) + e.team);
  if (e.player && p) p.morale = toGauge(moraleOf(p) + e.player);
  if (e.fire && p) p.fire = Math.max(p.fire ?? 0, 1);
  if (e.fans) g.fans = toGauge(g.fans + e.fans);
  if (e.trust) {
    g.board ??= { trust: 60 };
    g.board.trust = toGauge(g.board.trust + e.trust);
  }
  if (e.boost) {
    const cur = g.nextBoost;
    const b = e.boost;
    g.nextBoost = cur ? { att: cur.att * b.att, def: cur.def * b.def, ctl: cur.ctl * b.ctl, label: `${cur.label} ; ${label}` } : { ...b, label };
  }
}

/** Répond à une question de la conférence de presse en cours. Faux si la question n'existe pas ou a déjà sa réponse. */
export function answerPress(g: Game, q: number, a: number): boolean {
  const press = g.press;
  const question = press?.questions[q];
  const ans = question?.answers[a];
  if (!press || !question || !ans || question.picked !== undefined) return false;
  question.picked = a;
  const p = question.playerId !== undefined ? userSquad(g).find((x) => x.id === question.playerId) : undefined;
  // Sur la carte du match, l'effet de la réponse, comme pour une histoire (« Presse : contrôle du jeu +2 % »).
  const boost = ans.effect.boost ? effectText({ boost: ans.effect.boost }).replace(/\.$/, '').replace(/ au prochain match/g, '') : '';
  apply(g, ans.effect, p, `Presse : ${boost.charAt(0).toLowerCase()}${boost.slice(1)}`);
  if (ans.effect.bet) g.pressBet = { opponentId: press.opponentId, ...ans.effect.bet };
  return true;
}

/** Laisse l'adjoint répondre : des réponses neutres, sans effet. La conférence est close. */
export function skipPress(g: Game): void {
  if (!g.press) return;
  if (g.press.questions.some((q) => q.picked === undefined)) tell(g, 'Ton adjoint a répondu aux journalistes, sans faire de vagues.');
  g.press = null;
}

/** Après le match : le pari fait en conférence de presse est réglé, et la conférence est close. */
export function settlePress(g: Game, opponentId: number, won: boolean): void {
  g.press = null;
  const bet = g.pressBet;
  if (!bet || bet.opponentId !== opponentId) return;
  g.pressBet = null;
  const e = won ? bet.win : bet.other;
  apply(g, e, undefined, 'Presse');
  tell(g, won ? `Tu avais promis la victoire en conférence de presse : pari tenu. ${effectText(e)}` : `Tu avais promis la victoire en conférence de presse : la presse te le rappelle. ${effectText(e)}`);
}
