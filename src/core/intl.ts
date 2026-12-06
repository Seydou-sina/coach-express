// La trêve internationale : deux fois par saison (après la 5e et la 14e journée), les sélections convoquent. Les
// meilleurs joueurs du pays vont en équipe A ; les meilleurs de 21 ans et moins en Espoirs ; les plus prometteurs de
// 19 ans et moins en U19 ; un joueur venu de l'étranger est appelé par son pays s'il en a le niveau, et un joueur du
// pays qui a une double nationalité (près d'un sur cinq) par sa petite sélection (voir DUALS). Le club doit
// libérer ses internationaux A ; il peut garder un jeune (qui le vit mal). Pendant la trêve, chaque convoqué joue deux
// matchs : il en revient fier (moral), plus ou moins fatigué, parfois blessé, avec ses sélections et ses buts.
// Rien n'oblige à ouvrir la carte : lancer le match fait jouer la trêve avec les choix du moment.

import { autoNationalSquad, nationOf, nations } from './coach';
import { countriesOf } from './countries';
import { MATCH_COST, tire } from './fresh';
import { tell } from './inbox';
import { userSquad } from './league';
import { moraleOf } from './morale';
import { ovr } from './ratings';
import { hashSeed, makeRng, rint, rnd, shuffle, type Rng } from './rng';
import type { Game, IntlBreak, IntlCall, IntlGame, Player, Pos } from './types';
import { plural } from './util';
import { DIV_BASE, DIVISIONS, ROUNDS } from './world';

const SALT = 9091;

/** Les trêves : quand ce nombre de journées a été joué. */
export const INTL_AT = [5, 14];
export const SQUAD_LABEL: Record<IntlCall['squad'], string> = { A: '', espoirs: 'Espoirs', u19: 'U19' };
/** Combien chaque sélection de jeunes convoque, par poste. */
const YOUTH_QUOTA: Record<Pos, number> = { G: 2, D: 7, M: 7, A: 6 };
const A_QUOTA: Record<Pos, number> = { G: 3, D: 8, M: 8, A: 6 };
/** Ce que rapporte la trêve au moral : avoir joué, chaque but, la première sélection ; être privé de sélection. */
export const INTL_MORALE = { played: 4, goal: 3, first: 8, kept: -8 };
/** Le voyage (en points de fraîcheur), et le risque de blessure par match joué. */
export const TRAVEL = 3;
export const INTL_INJURY = 0.025;
/** Un match de sélection fatigue moins qu'un match de championnat (une part de la charge d'un match, voir fresh.ts) : les
 * sélections font tourner, et la semaine laisse un peu de repos. Avec 0,8, un titulaire revenait à −30 : trop. */
export const INTL_LOAD = 0.35;
/** Les buts par 90 minutes, selon le poste. */
const GOAL_RATE: Record<Pos, number> = { G: 0, D: 0.05, M: 0.15, A: 0.35 };
/** D'autres adversaires possibles, en plus des pays connus. */
const RIVALS = ['Croatie', 'Maroc', 'Mexique', 'Corée du Sud', 'États-Unis', 'Uruguay', 'Colombie', 'Danemark', 'Suisse', 'Pologne', 'Nigeria', 'Cameroun', 'Écosse', 'Suède', 'Norvège', 'Ghana', 'Chili', 'Autriche'];

/**
 * Les doubles nationalités : près d'un joueur du pays sur cinq peut aussi jouer pour une sélection plus modeste, qui l'appelle
 * dès qu'il a son niveau (`bar`) — c'est ainsi que des joueurs de divisions inférieures deviennent internationaux. Le
 * pays est tiré du numéro du joueur : toujours le même.
 */
export const DUALS: { id: string; name: string; bar: number }[] = [
  { id: 'ma', name: 'Maroc', bar: 66 },
  { id: 'sn', name: 'Sénégal', bar: 64 },
  { id: 'dz', name: 'Algérie', bar: 63 },
  { id: 'ci', name: 'Côte d’Ivoire', bar: 63 },
  { id: 'tn', name: 'Tunisie', bar: 60 },
  { id: 'cm', name: 'Cameroun', bar: 60 },
  { id: 'ml', name: 'Mali', bar: 59 },
  { id: 'cd', name: 'RD Congo', bar: 58 },
  { id: 'bf', name: 'Burkina Faso', bar: 55 },
  { id: 'gn', name: 'Guinée', bar: 55 },
  { id: 'cv', name: 'Cap-Vert', bar: 53 },
  { id: 'bj', name: 'Bénin', bar: 51 },
  { id: 'ga', name: 'Gabon', bar: 51 },
  { id: 'cg', name: 'Congo', bar: 50 },
  { id: 'tg', name: 'Togo', bar: 50 },
  { id: 'ht', name: 'Haïti', bar: 49 },
  { id: 'gw', name: 'Guinée-Bissau', bar: 48 },
  { id: 'mr', name: 'Mauritanie', bar: 47 },
  { id: 'mg', name: 'Madagascar', bar: 47 },
  { id: 'km', name: 'Comores', bar: 46 },
];
export const DUAL_SHARE = 0.18;
/** La seconde sélection possible d'un joueur du pays (null s'il n'en a pas). */
export function dualOf(p: Pick<Player, 'id' | 'nation'>): (typeof DUALS)[number] | null {
  if (p.nation) return null;
  const h = hashSeed(p.id, SALT + 7) >>> 0;
  return (h % 1000) / 1000 < DUAL_SHARE ? DUALS[(h >>> 10) % DUALS.length] : null;
}

export const isIntlBreak = (g: Game): boolean => g.userClubId >= 0 && g.round < ROUNDS && INTL_AT.includes(g.round);

/** La trêve en cours (null en dehors). */
export function intlOf(g: Game): IntlBreak | null {
  const b = g.intl;
  return b && b.season === g.season && b.round === g.round ? b : null;
}

/** Le pays du championnat (celui des joueurs sans nationalité marquée). */
export const homeNation = (g: Game): string => countriesOf(g)[0];
export const nationName = (id: string): string => nations().find((n) => n.id === id)?.name ?? DUALS.find((d) => d.id === id)?.name ?? id;
/** La force d'une sélection (de −1 à 2 ; une petite sélection de double nationalité, d'après le niveau qu'elle demande). */
const strengthOf = (id: string): number => {
  const n = nations().find((x) => x.id === id);
  if (n) return n.strength;
  const d = DUALS.find((x) => x.id === id);
  return d ? (d.bar - 64) / 3 : 0;
};
/** Le nom de la sélection : « France », « France Espoirs », « Sénégal U19 ». */
export const teamName = (c: Pick<IntlCall, 'squad' | 'nation'>): string => `${nationName(c.nation)}${c.squad === 'A' ? '' : ` ${SQUAD_LABEL[c.squad]}`}`;

/** Les meilleurs d'une liste, poste par poste, selon un score. */
function best(pool: Player[], quota: Record<Pos, number>, score: (p: Player) => number): Set<number> {
  const out = new Set<number>();
  for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
    pool
      .filter((p) => p.pos === pos)
      .sort((a, b) => score(b) - score(a) || a.id - b.id)
      .slice(0, quota[pos])
      .forEach((p) => out.add(p.id));
  }
  return out;
}

/** Le niveau qu'il faut pour être appelé par un pays étranger : plus haut pour une grande nation. */
export const foreignBar = (id: string): number => DIV_BASE[0] - 8 + strengthOf(id) * 3;

/** Les joueurs du club convoqués pour cette trêve, sélection par sélection. */
export function callUps(g: Game): IntlCall[] {
  const home = homeNation(g);
  // Les joueurs du pays, dans tous les clubs du championnat : la sélection les compare tous.
  const locals = g.players.filter((p) => !p.nation && !(p.out ?? 0) && (g.clubs[p.clubId]?.division ?? DIVISIONS) < DIVISIONS);
  // En A : la sélection du sélectionneur si c'est toi, sinon les meilleurs.
  const coach = g.national && nationOf(g).id === home;
  const a = coach ? new Set(autoNationalSquad(g).map((p) => p.id)) : best(locals, A_QUOTA, ovr);
  const espoirs = best(locals.filter((p) => p.age <= 21 && !a.has(p.id)), YOUTH_QUOTA, (p) => ovr(p) + 0.3 * (p.pot - ovr(p)));
  const u19 = best(locals.filter((p) => p.age <= 19 && !a.has(p.id) && !espoirs.has(p.id)), YOUTH_QUOTA, (p) => p.pot);
  const calls: IntlCall[] = [];
  for (const p of userSquad(g)) {
    if (p.out || p.loanIn) continue;
    if (p.nation) {
      if (ovr(p) >= foreignBar(p.nation)) calls.push({ id: p.id, squad: 'A', nation: p.nation });
      continue;
    }
    const dual = dualOf(p);
    if (a.has(p.id)) calls.push({ id: p.id, squad: 'A', nation: home });
    else if (dual && ovr(p) >= dual.bar) calls.push({ id: p.id, squad: 'A', nation: dual.id });
    else if (espoirs.has(p.id)) calls.push({ id: p.id, squad: 'espoirs', nation: home });
    else if (u19.has(p.id)) calls.push({ id: p.id, squad: 'u19', nation: home });
  }
  const rank = { A: 0, espoirs: 1, u19: 2 };
  return calls.sort((x, y) => rank[x.squad] - rank[y.squad] || x.id - y.id);
}

/** La trêve commence : les convocations tombent (après la journée qui la précède). */
export function openIntl(g: Game): IntlBreak | null {
  if (!isIntlBreak(g) || intlOf(g)) return intlOf(g);
  const calls = callUps(g);
  g.intl = { season: g.season, round: g.round, calls };
  if (calls.length === 0) {
    g.intl.done = true;
    return g.intl;
  }
  const byId = new Map(g.players.map((p) => [p.id, p]));
  const names = calls.map((c) => `${byId.get(c.id)?.last} (${teamName(c)})`);
  tell(g, `Trêve internationale : ${plural(calls.length, 'joueur convoqué', 'joueurs convoqués')} — ${names.join(', ')}.`);
  return g.intl;
}

/** Garder ou libérer un jeune convoqué (un international A part toujours). */
export function setKeep(g: Game, id: number, keep: boolean): boolean {
  const b = intlOf(g);
  const c = b?.calls.find((x) => x.id === id);
  if (!b || b.done || !c || c.squad === 'A') return false;
  if (keep) c.keep = true;
  else delete c.keep;
  return true;
}

/** Un tirage de Poisson (des buts). */
function poisson(rng: Rng, mean: number): number {
  const limit = Math.exp(-mean);
  let k = 0;
  let p = rnd(rng);
  while (p > limit && k < 9) {
    k++;
    p *= rnd(rng);
  }
  return k;
}

/** Les deux matchs d'un convoqué : le score de sa sélection, ses minutes, ses buts. */
function playGames(p: Player, c: IntlCall, rng: Rng): IntlGame[] {
  const own = nationName(c.nation);
  const pool = shuffle(rng, [...nations().map((n) => n.name), ...RIVALS].filter((n) => n !== own));
  const strength = strengthOf(c.nation) - (c.squad === 'A' ? 0 : 0.5);
  // Titulaire plus souvent chez les jeunes ; en A, d'autant plus qu'il dépasse le niveau demandé.
  const start = c.squad === 'A' ? Math.min(0.85, 0.45 + Math.max(0, ovr(p) - (DUALS.find((d) => d.id === c.nation)?.bar ?? foreignBar(c.nation))) * 0.03) : 0.75;
  return [0, 1].map((i) => {
    const opp = pool[i];
    const gap = strength - rint(rng, -1, 2);
    const gf = poisson(rng, 1.3 * Math.exp(0.25 * gap));
    const ga = poisson(rng, 1.1 * Math.exp(-0.25 * gap));
    const min = rnd(rng) < start ? rint(rng, 70, 90) : rnd(rng) < 0.5 ? rint(rng, 10, 30) : 0;
    const goals = Math.min(gf, poisson(rng, (GOAL_RATE[p.pos] * min) / 90 * (1 + (ovr(p) - DIV_BASE[1]) / 40)));
    return { opp, gf, ga, min, goals };
  });
}

/** La trêve a lieu : chaque convoqué libéré joue ses deux matchs et revient ; ceux qu'on a gardés font la tête. */
export function playIntl(g: Game): boolean {
  const b = intlOf(g);
  if (!b || b.done) return false;
  const byId = new Map(g.players.map((p) => [p.id, p]));
  const lines: string[] = [];
  for (const c of b.calls) {
    const p = byId.get(c.id);
    if (!p || p.clubId !== g.userClubId) continue;
    if (c.keep) {
      p.morale = Math.max(0, Math.round(moraleOf(p) + INTL_MORALE.kept));
      continue;
    }
    const rng = makeRng(hashSeed(g.seed, g.season, g.round, p.id, SALT));
    c.games = playGames(p, c, rng);
    const before = p.fresh ?? 100;
    tire(p, TRAVEL / MATCH_COST);
    let mood = 0;
    for (const m of c.games) {
      if (m.min === 0) continue;
      tire(p, (m.min / 90) * INTL_LOAD);
      mood += INTL_MORALE.played + m.goals * INTL_MORALE.goal;
      if (!c.hurt && rnd(rng) < INTL_INJURY) c.hurt = rint(rng, 1, 3);
    }
    if (c.squad === 'A' && c.games.some((m) => m.min > 0)) {
      if (!p.caps) {
        c.first = true;
        mood += INTL_MORALE.first;
      }
      p.caps = (p.caps ?? 0) + c.games.filter((m) => m.min > 0).length;
    }
    if (c.hurt) p.out = Math.max(p.out ?? 0, c.hurt);
    p.morale = Math.min(100, Math.round(moraleOf(p) + mood));
    c.dfresh = Math.round((p.fresh ?? 100) - before);
    const goals = c.games.reduce((s, m) => s + m.goals, 0);
    if (goals > 0) lines.push(`${p.last} marque${goals > 1 ? ` ${goals} fois` : ''} avec ${teamName(c)}`);
    if (c.hurt) lines.push(`${p.last} revient blessé (${plural(c.hurt, 'journée')})`);
  }
  b.done = true;
  if (b.calls.length > 0) tell(g, `Retour de trêve internationale${lines.length ? ` : ${lines.join(' ; ')}` : ' : tout le monde est rentré.'}.`);
  return true;
}
