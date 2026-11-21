// La carrière de l'entraîneur : une réputation (0 à 100) tirée de son palmarès, qui ouvre les portes des grands clubs
// et de l'équipe nationale ; et la Coupe des nations, jouée chaque fin de saison par le sélectionneur.

import { tell } from './inbox';
import { createMatch, simulate, type PlayerMap, type TeamInit } from './match';
import { autoBench, autoLineup, ovr } from './ratings';
import { gauss, hashSeed, makeRng, rint, shuffle, type Rng } from './rng';
import { COUNTRIES } from './scout';
import type { Game, Player, Pos } from './types';
import { DIVISIONS, makePlayer } from './world';

// ---------- Réputation ----------

/** Ce que chaque saison apporte à la réputation. */
const TITLE_REP = [20, 12, 8, 5];

/** La réputation, calculée à partir du palmarès : titres, montées, coupes, Europe, sélection, licenciements. */
export function reputation(g: Game): number {
  let r = 5;
  for (const h of g.history) {
    if (h.outcome === 'champion') r += TITLE_REP[h.division] ?? 5;
    else if (h.outcome === 'promu') r += 6;
    else if (h.outcome === 'relegue') r -= 8;
    else if (h.division === 0) r += 2;
    if (h.fired) r -= 10;
  }
  r += 8 * g.cupWins.length + 15 * g.euroWins.length + 12 * (g.national?.wins.length ?? 0);
  return Math.max(0, Math.min(100, r));
}

export function reputationWord(r: number): string {
  if (r >= 80) return 'une légende';
  if (r >= 60) return 'réputé';
  if (r >= 40) return 'reconnu';
  if (r >= 20) return 'prometteur';
  return 'inconnu';
}

/** À partir de ce niveau, la fédération propose la sélection nationale, et les joueurs rêvent de jouer pour toi. */
export const NATIONAL_REP = 60;
export const FAMOUS_REP = 70;

// ---------- Équipe nationale ----------

/** Les sélections adverses : les pays des clubs étrangers de la Coupe d'Europe. */
export function nationsOf(g: Game): string[] {
  return [...new Set(g.clubs.filter((c) => c.country).map((c) => c.country!))];
}

/** Les 18 meilleurs joueurs du pays (clubs nationaux, sans les joueurs venus de l'étranger) : 2 gardiens, puis les meilleurs. */
export function nationalSquad(g: Game): Player[] {
  const pool = g.players.filter((p) => {
    const c = g.clubs[p.clubId];
    return c && c.division < DIVISIONS && !p.nation && !(p.out ?? 0);
  });
  const byLevel = (a: Player, b: Player): number => ovr(b) - ovr(a);
  const keepers = pool.filter((p) => p.pos === 'G').sort(byLevel).slice(0, 2);
  const field = pool.filter((p) => p.pos !== 'G').sort(byLevel).slice(0, 16);
  return [...keepers, ...field];
}

/** Une sélection étrangère : les joueurs de ses clubs de Coupe d'Europe, ou une sélection inventée pour l'occasion. */
function foreignSquad(g: Game, country: string, rng: Rng, pm: Map<number, Player>, level: number, k: number): Player[] {
  const ids = new Set(g.clubs.filter((c) => c.country === country).map((c) => c.id));
  const real = g.players.filter((p) => ids.has(p.clubId)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 18);
  if (real.length >= 14) return real;
  const posts: Pos[] = ['G', 'G', 'D', 'D', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'M', 'M', 'A', 'A', 'A', 'A'];
  return posts.map((pos, i) => {
    // Une sélection inventée, à peu près du niveau de la France : un vrai match à chaque tour.
    const p = makePlayer(rng, 2_000_000_000 + k * 100 + i, -1, pos, level + gauss(rng) * 3, rint(rng, 22, 31));
    pm.set(p.id, p);
    return p;
  });
}

function teamOf(name: string, squad: Player[], tactic: Game['clubs'][number]['tactic']): TeamInit {
  const on = autoLineup(squad, tactic.formation);
  const onSet = new Set(on);
  return { clubId: -1, name, ai: true, tactic: { ...tactic, mentality: 'equilibre' }, on, bench: autoBench(squad.filter((p) => !onSet.has(p.id)), on) };
}

export const NATION_ROUNDS = ['Quarts de finale', 'Demi-finales', 'Finale'];

/**
 * La Coupe des nations de fin de saison : 8 sélections, à élimination directe. La sélection du joueur, avec la tactique
 * de son club, affronte des sélections étrangères tirées au sort. Joué une fois par saison.
 */
export function playNations(g: Game, pm: PlayerMap): boolean {
  const nat = g.national;
  if (!nat || nat.last?.season === g.season) return false;
  const rng = makeRng(hashSeed(g.seed, g.season, 9393));
  // Les pays des clubs étrangers de Coupe d'Europe, ou à défaut ceux que connaît le scout.
  const known = nationsOf(g);
  const rivals = shuffle(rng, known.length >= NATION_ROUNDS.length ? known : COUNTRIES.map((c) => c.name)).slice(0, NATION_ROUNDS.length);
  const map = new Map(pm);
  const STYLE_OF = ['possession', 'contre', 'pressing'] as const;
  const mine = teamOf('France', nationalSquad(g), g.clubs[g.userClubId].tactic);
  const games: { opp: string; hg: number; ag: number; pens: [number, number] | null; aet: boolean }[] = [];
  let won = true;
  for (let k = 0; k < rivals.length && won; k++) {
    const opp = rivals[k];
    const theirs = foreignSquad(g, opp, rng, map, squadLevel(nationalSquad(g)) - 3 + k, k);
    const tactic = g.clubs.find((c) => c.country === opp)?.tactic ?? { formation: '4-3-3' as const, style: STYLE_OF[k % 3], mentality: 'equilibre' as const };
    const ourSide = k % 2 === 0;
    const home = ourSide ? mine : teamOf(opp, theirs, tactic);
    const away = ourSide ? teamOf(opp, theirs, tactic) : mine;
    const r = simulate(createMatch(hashSeed(g.seed, g.season, 9400 + k), home, away, { cup: true }), map);
    const [us, them] = ourSide ? [r.hg, r.ag] : [r.ag, r.hg];
    const pens = r.pens ? ((ourSide ? r.pens : [r.pens[1], r.pens[0]]) as [number, number]) : null;
    games.push({ opp, hg: us, ag: them, pens, aet: !!r.aet });
    won = us > them || (us === them && !!pens && pens[0] > pens[1]);
  }
  const champion = won && games.length === NATION_ROUNDS.length;
  nat.last = { season: g.season, games, champion };
  if (champion) nat.wins.push(g.season);
  tell(
    g,
    champion
      ? 'La France remporte la Coupe des nations ! Ta réputation grimpe.'
      : `Coupe des nations : la France s'arrête en ${NATION_ROUNDS[games.length - 1].toLowerCase()} contre ${games[games.length - 1]?.opp ?? '?'}.`,
  );
  return true;
}

/** La fédération propose la sélection à un entraîneur réputé (en plus de son club). */
export const nationalOffer = (g: Game): boolean => g.userClubId >= 0 && !g.national && reputation(g) >= NATIONAL_REP;

export function acceptNational(g: Game): boolean {
  if (!nationalOffer(g)) return false;
  g.national = { since: g.season, wins: [] };
  tell(g, 'Tu deviens aussi sélectionneur de l’équipe de France : rendez-vous à la Coupe des nations, en fin de saison.');
  return true;
}

/** Le niveau moyen des 11 meilleurs d'une liste (pour comparer les sélections). */
export const squadLevel = (squad: Player[]): number => {
  const best = squad.map(ovr).sort((a, b) => b - a).slice(0, 11);
  return best.length ? Math.round(best.reduce((s, x) => s + x, 0) / best.length) : 0;
};
