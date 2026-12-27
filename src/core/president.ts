// Le président du club : il a un nom et un visage, et il convoque l'entraîneur dans trois cas. Après trois défaites de
// suite en championnat ; quand l'un des trois meilleurs joueurs n'a plus qu'un an de contrat ; au début de chaque
// saison, pour le budget de salaires. L'entraîneur répond une fois : sa réponse joue sur la confiance de la direction,
// le moral du groupe ou le budget, et parfois l'engage (une victoire au prochain match, une prolongation avant l'été).
//
// Une seule réunion à la fois. Elle reste ouverte jusqu'au match suivant : sans réponse, la direction le note.

import { TRUST_START, trustOf } from './board';
import { COUNTRY, countriesOf } from './countries';
import { effect, under, type Effect } from './effects';
import { budgetFixed, fixWageBudget, wageBudget } from './finances';
import { tell } from './inbox';
import { form, userSquad } from './league';
import { moraleOf } from './morale';
import { ovr } from './ratings';
import { hashSeed, makeRng, pick } from './rng';
import type { Game, Meeting, MeetingAnswer, MeetingEffect, Player, Pledge } from './types';
import { isOpen } from './unlocks';
import { round1, toGauge } from './util';
import { ROUNDS } from './world';

/** Défaites de suite qui valent une réunion de crise ; au plus une toutes les 6 journées. */
export const CRISIS_LOSSES = 3;
export const CRISIS_GAP = 6;
/** Les journées où le président s'inquiète d'un contrat qui finit (pas trop tôt, et encore le temps d'agir). */
export const RENEW_FROM = 2;
export const RENEW_TO = 13;
/** Deux réunions sont espacées d'au moins 3 journées (sauf une crise). */
export const MEETING_GAP = 3;
/** Une réunion sans réponse. */
export const MISSED = -2;
/** Les engagements : ce qu'ils rapportent tenus, ce qu'ils coûtent sinon. */
export const PLEDGE: Record<Pledge['kind'], { kept: number; broken: number }> = { win: { kept: 6, broken: -8 }, renew: { kept: 5, broken: -6 } };
/** La confiance qu'il faut pour défendre le budget dans le rouge, ou pour obtenir 10 % de plus. */
export const DEFEND_TRUST = 55;
export const RAISE_TRUST = 60;
/** De combien le budget de salaires bouge. */
export const BUDGET_STEP = 0.1;

// ---------- Qui il est ----------

const FIRST_FR = ['Jean-Pierre', 'Michel', 'Gérard', 'Alain', 'Patrick', 'Philippe', 'Jacques', 'Martine', 'Françoise', 'Sylvie', 'Nadia', 'Rachid'];
const WOMEN = new Set(['Martine', 'Françoise', 'Sylvie', 'Nadia', 'Hélène', 'Solange', 'Carmen', 'Lucia', 'Ingrid', 'Paola']);

/** Le nom du président : le propriétaire lui-même (mécène ou magnat), sinon un nom tiré pour le club. */
export function presidentName(g: Game): string {
  const o = g.owner;
  if (o && o.kind !== 'fonds') return o.name;
  const rng = makeRng(hashSeed(g.seed, g.userClubId, 8100));
  const country = COUNTRY[countriesOf(g)[0] ?? 'fr'];
  const first = country.id === 'fr' ? pick(rng, FIRST_FR) : pick(rng, country.first);
  return `${first} ${pick(rng, country.last)}`;
}

/** Sa fonction : le propriétaire, le représentant d'un fonds, ou le président élu par les sociétaires. */
export function presidentTitle(g: Game): string {
  const o = g.owner;
  if (!o) return 'Président';
  return o.kind === 'fonds' ? `Président délégué · ${o.name}` : 'Propriétaire';
}

/** De quoi dessiner son visage : toujours le même pour un même président. */
export function presidentLook(g: Game): { woman: boolean; hair: number; glasses: boolean; beard: boolean; skin: number } {
  const name = presidentName(g);
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  const n = Math.abs(hashSeed(h, 8200));
  const first = name.replace(/^le cheikh /, '').split(' ')[0];
  const woman = WOMEN.has(first);
  return {
    woman,
    hair: n % 4,
    glasses: (n >> 2) % 2 === 0,
    beard: !woman && (name.startsWith('le cheikh') || (n >> 3) % 3 === 0),
    skin: (n >> 5) % 4,
  };
}

/** Son humeur, d'après la confiance de la direction. */
export function presidentMood(g: Game): 'content' | 'neutre' | 'fache' {
  const t = trustOf(g);
  return t >= 60 ? 'content' : t >= 40 ? 'neutre' : 'fache';
}

// ---------- Les effets ----------

const sign = (n: number): string => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const pct = (x: number): string => `${x > 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)} %`;

function effectParts(e: MeetingEffect): string[] {
  const parts: string[] = [];
  if (e.budget) parts.push(`budget de salaires ${pct(e.budget)}`);
  if (e.trust) parts.push(`direction ${sign(e.trust)}`);
  if (e.team) parts.push(`moral du groupe ${sign(e.team)}`);
  if (e.pledge === 'win') parts.push(`victoire au prochain match : direction ${sign(PLEDGE.win.kept)}, sinon ${sign(PLEDGE.win.broken)}`);
  if (e.pledge === 'renew') parts.push(`prolongé avant la fin de saison : direction ${sign(PLEDGE.renew.kept)}, sinon ${sign(PLEDGE.renew.broken)}`);
  return parts;
}
/** Les mêmes effets, un par ligne et en chiffres : de quoi en faire des pastilles (voir effects.ts). */
export function meetingChips(e: MeetingEffect): Effect[] {
  if (e.ask) return [...under('Oui', meetingChips(e.ask.ok)), ...under('Non', meetingChips(e.ask.no))];
  const out: Effect[] = [];
  if (e.budget) out.push(effect('budget de salaires', Math.round(e.budget * 100), '%'));
  if (e.trust) out.push(effect('direction', e.trust));
  if (e.team) out.push(effect('moral du groupe', e.team));
  if (e.pledge) out.push(...under(e.pledge === 'win' ? 'Victoire' : 'Prolongé', [effect('direction', PLEDGE[e.pledge].kept)]), ...under('Sinon', [effect('direction', PLEDGE[e.pledge].broken)]));
  return out;
}

/** Ce que les chiffres d'une réponse ne disent pas : l'échéance d'une promesse. */
export const meetingNote = (e: MeetingEffect): string => (e.pledge === 'win' ? 'Promesse : gagner le prochain match.' : e.pledge === 'renew' ? 'Promesse : le prolonger avant la fin de saison.' : '');

const sentence = (parts: string[]): string => {
  const t = parts.length > 0 ? parts.join(', ') : 'aucun effet';
  return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
};

/** Les effets d'une réponse, en une phrase (une demande : ce qu'elle donne acceptée, et refusée). */
export function meetingEffectText(e: MeetingEffect): string {
  if (e.ask)
    return `Il faut ${e.ask.need} de confiance. Oui : ${sentence(effectParts(e.ask.ok)).toLowerCase()} Non : ${sentence(effectParts(e.ask.no)).toLowerCase()}`;
  return sentence(effectParts(e));
}

const answer = (label: string, effect: MeetingEffect): MeetingAnswer => ({ label, effect, detail: meetingEffectText(effect) });

// ---------- Les réunions ----------

/** Les défaites de championnat de suite, de la dernière en remontant. */
function lossRun(g: Game): number {
  const f = form(g, g.userClubId, 10);
  let n = 0;
  for (let i = f.length - 1; i >= 0 && f[i] === 'D'; i--) n++;
  return n;
}

const lastOf = (g: Game, kind?: Meeting['kind']) => [...(g.meetingLog ?? [])].reverse().find((m) => m.season === g.season && (!kind || m.kind === kind));

function open(g: Game, m: Meeting): void {
  g.meeting = m;
  g.meetingLog = [
    ...(g.meetingLog ?? []),
    { kind: m.kind, season: m.season, round: m.round, ...(m.playerId !== undefined ? { playerId: m.playerId } : {}) },
  ].slice(-30);
}

/** Trois défaites de suite : le président veut savoir comment l'entraîneur compte redresser la barre. */
export function crisisMeeting(g: Game): Meeting | null {
  const losses = lossRun(g);
  if (losses < CRISIS_LOSSES || !isOpen(g, 'manage')) return null;
  const last = lastOf(g, 'crise');
  if (last && g.round - last.round < CRISIS_GAP) return null;
  return {
    kind: 'crise',
    season: g.season,
    round: g.round,
    text: `${losses} défaites de suite. Les supporters grondent, les sponsors s'inquiètent. Que comptez-vous faire ?`,
    answers: [
      answer('Je vous promets une victoire', { pledge: 'win' }),
      answer("J'ai besoin de temps", { trust: -3 }),
      answer('Les joueurs vont m’entendre', { trust: 2, team: -5 }),
    ],
  };
}

/** Le joueur dont le contrat inquiète le président : l'un des trois meilleurs, dans sa dernière année. */
export function renewTarget(g: Game): Player | null {
  if (g.round < RENEW_FROM || g.round > RENEW_TO || !isOpen(g, 'contrats')) return null;
  const done = new Set((g.meetingLog ?? []).filter((m) => m.kind === 'prolongation' && m.season === g.season).map((m) => m.playerId));
  const top = [...userSquad(g)]
    .filter((p) => !p.loanIn)
    .sort((a, b) => ovr(b) - ovr(a))
    .slice(0, 3);
  return top.find((p) => p.contract === 1 && !p.wantsOut && !done.has(p.id)) ?? null;
}

export function renewMeeting(g: Game): Meeting | null {
  const p = renewTarget(g);
  if (!p) return null;
  const last = lastOf(g);
  if (last && g.round - last.round < MEETING_GAP) return null;
  return {
    kind: 'prolongation',
    season: g.season,
    round: g.round,
    playerId: p.id,
    text: `${p.first} ${p.last} n'a plus qu'un an de contrat. Je ne veux pas le voir partir libre.`,
    answers: [answer('Je m’en occupe', { pledge: 'renew' }), answer('Il partira, on a de quoi le remplacer', { trust: -3 })],
  };
}

const fmt = (x: number): string => `${x.toLocaleString('fr-FR')} k€`;

/**
 * Le budget de la nouvelle saison : dans le rouge (caisse négative ou saison perdue), le président veut le baisser de
 * 10 % ; sinon il le propose, et l'entraîneur peut demander plus, ou moins.
 */
export function budgetMeeting(g: Game, red: boolean): Meeting {
  const amount = wageBudget(g);
  const base = { kind: 'budget' as const, season: g.season, round: g.round };
  if (red) {
    return {
      ...base,
      text: `Les comptes sont dans le rouge. Je dois baisser le budget de salaires de 10 % (${fmt(amount)} par journée aujourd'hui).`,
      answers: [
        answer('Défendre le budget', { ask: { need: DEFEND_TRUST, ok: { trust: -3 }, no: { budget: -BUDGET_STEP, trust: -2 } } }),
        answer('Accepter la baisse', { budget: -BUDGET_STEP, trust: 4 }),
      ],
    };
  }
  return {
    ...base,
    text: `Nouvelle saison : le budget de salaires est de ${fmt(amount)} par journée. Il vous convient ?`,
    answers: [
      answer('Demander 10 % de plus', { ask: { need: RAISE_TRUST, ok: { budget: BUDGET_STEP, trust: -4 }, no: { trust: -2 } } }),
      answer('Ça me va', { trust: 2 }),
      answer('On fera avec moins', { budget: -BUDGET_STEP, trust: 5 }),
    ],
  };
}

/** En fin de saison : la réunion du budget de la suivante, si l'entraîneur reste au club. */
export function openBudgetMeeting(g: Game, red: boolean): void {
  if (g.userClubId < 0) return;
  open(g, budgetMeeting(g, red));
}

// ---------- Les réponses ----------

const gainTrust = (g: Game, n: number): void => {
  g.board ??= { trust: TRUST_START };
  g.board.trust = toGauge(g.board.trust + n);
};

function apply(g: Game, e: MeetingEffect, m: Meeting): void {
  if (e.trust) gainTrust(g, e.trust);
  if (e.team) for (const p of userSquad(g)) p.morale = toGauge(moraleOf(p) + e.team);
  if (e.budget) {
    if (!budgetFixed(g)) fixWageBudget(g);
    const wb = g.wageBudget!;
    wb.amount = round1(wb.amount * (1 + e.budget));
    if (e.budget > 0) wb.frozen = false;
  }
  if (e.pledge)
    g.pledges = [...(g.pledges ?? []), { kind: e.pledge, season: g.season, round: g.round, ...(m.playerId !== undefined ? { playerId: m.playerId } : {}) }];
}

/** L'entraîneur répond à la réunion en cours. Faux s'il n'y en a pas, ou s'il a déjà répondu. */
export function answerMeeting(g: Game, a: number): boolean {
  const m = g.meeting;
  const ans = m?.answers[a];
  if (!m || !ans || m.picked !== undefined) return false;
  m.picked = a;
  let e = ans.effect;
  let verdict = '';
  if (e.ask) {
    const ok = trustOf(g) >= e.ask.need;
    verdict = ok ? 'Le président accepte. ' : 'Le président refuse. ';
    e = ok ? e.ask.ok : e.ask.no;
  }
  apply(g, e, m);
  m.outcome = `${verdict}${sentence(effectParts(e))}`;
  if (m.kind === 'budget' && e.budget) m.outcome += ` Budget : ${fmt(wageBudget(g))} par journée.`;
  tell(g, `Réunion avec le président : « ${ans.label} ». ${m.outcome}`);
  return true;
}

// ---------- Les engagements ----------

/** Après chaque match du club : la victoire promise au président. */
export function pledgeAfterMatch(g: Game, won: boolean): void {
  const p = g.pledges?.find((x) => x.kind === 'win');
  if (!p) return;
  g.pledges = g.pledges!.filter((x) => x !== p);
  const d = won ? PLEDGE.win.kept : PLEDGE.win.broken;
  gainTrust(g, d);
  tell(
    g,
    won
      ? `Promesse tenue : la victoire promise au président (direction ${sign(d)}).`
      : `Promesse non tenue : pas de victoire, le président s'en souviendra (direction ${sign(d)}).`,
  );
}

/** Les prolongations promises : tenues dès que le joueur a signé ; sans objet s'il a quitté le club. */
export function settleRenewals(g: Game): string[] {
  const notes: string[] = [];
  for (const pl of (g.pledges ?? []).filter((x) => x.kind === 'renew')) {
    const p = g.players.find((x) => x.id === pl.playerId);
    if (p && p.clubId === g.userClubId && (p.contract ?? 0) < 2) continue;
    g.pledges = g.pledges!.filter((x) => x !== pl);
    if (!p || p.clubId !== g.userClubId) continue;
    gainTrust(g, PLEDGE.renew.kept);
    notes.push(`Promesse tenue : ${p.first} ${p.last} a prolongé, le président est ravi (direction ${sign(PLEDGE.renew.kept)}).`);
  }
  return notes;
}

/** En fin de saison, avant le verdict de la direction : une prolongation promise et pas faite lui coûte. */
export function pledgesSeasonEnd(g: Game): string[] {
  const notes = settleRenewals(g);
  for (const pl of g.pledges ?? []) {
    if (pl.kind !== 'renew') continue;
    const p = g.players.find((x) => x.id === pl.playerId)!;
    gainTrust(g, PLEDGE.renew.broken);
    notes.push(`Promesse non tenue : ${p.first} ${p.last} n'a pas prolongé, le président te le reproche (direction ${sign(PLEDGE.renew.broken)}).`);
  }
  g.pledges = [];
  g.meeting = null;
  return notes;
}

/**
 * À la fin de chaque journée : la réunion d'avant le match se ferme (sans réponse, la direction le note), les
 * prolongations promises se règlent, et le président convoque peut-être l'entraîneur.
 */
export function presidentAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  const m = g.meeting;
  if (m) {
    if (m.picked === undefined) {
      gainTrust(g, MISSED);
      notes.push(`Tu n'es pas venu à la réunion avec le président : il le note (direction ${sign(MISSED)}).`);
    }
    g.meeting = null;
  }
  notes.push(...settleRenewals(g));
  if (g.round >= ROUNDS) return notes;
  const next = crisisMeeting(g) ?? renewMeeting(g);
  if (next) open(g, next);
  return notes;
}

/** L'engagement en cours envers le président, en une ligne (pour l'écran de la direction). */
export function pledgeText(g: Game, pl: Pledge): string {
  if (pl.kind === 'win') return `Une victoire au prochain match (${sign(PLEDGE.win.kept)} / ${sign(PLEDGE.win.broken)})`;
  const p = g.players.find((x) => x.id === pl.playerId);
  return `Prolonger ${p ? `${p.first} ${p.last}` : 'le joueur'} avant la fin de saison (${sign(PLEDGE.renew.kept)} / ${sign(PLEDGE.renew.broken)})`;
}
