// La carrière de l'entraîneur : une réputation (0 à 100) tirée de son palmarès, qui ouvre les portes des grands clubs
// et de l'équipe nationale ; et la Coupe des nations, jouée chaque fin de saison par le sélectionneur.

import { tell } from './inbox';
import { moraleOf } from './morale';
import { createMatch, simulate, type PlayerMap, type TeamInit } from './match';
import { autoBench, autoLineup, levelAt, ovr, slotsOf } from './ratings';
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

/** Une sélection : 18 joueurs, dont au moins 2 gardiens. */
export const NATIONAL_SIZE = 18;
export const NATIONAL_KEEPERS = 2;

/** Les joueurs sélectionnables : ceux des clubs du pays, sans les joueurs venus de l'étranger ni les blessés. */
export function eligible(g: Game): Player[] {
  return g.players.filter((p) => {
    const c = g.clubs[p.clubId];
    return c && c.division < DIVISIONS && !p.nation && !(p.out ?? 0);
  });
}

const byLevel = (a: Player, b: Player): number => ovr(b) - ovr(a);

/** La sélection automatique de la fédération : les 2 meilleurs gardiens, puis les 16 meilleurs joueurs, sans regarder les postes. */
export function autoNationalSquad(g: Game): Player[] {
  const pool = eligible(g);
  const keepers = pool.filter((p) => p.pos === 'G').sort(byLevel).slice(0, NATIONAL_KEEPERS);
  const field = pool.filter((p) => p.pos !== 'G').sort(byLevel).slice(0, NATIONAL_SIZE - NATIONAL_KEEPERS);
  return [...keepers, ...field];
}

/** Les joueurs proposés au sélectionneur : les meilleurs de chaque poste. */
export function nationalPool(g: Game): Player[] {
  const pool = eligible(g);
  const per: Record<Pos, number> = { G: 6, D: 14, M: 14, A: 12 };
  const picks = new Set(g.national?.picks ?? []);
  const best = (['G', 'D', 'M', 'A'] as Pos[]).flatMap((pos) => pool.filter((p) => p.pos === pos).sort(byLevel).slice(0, per[pos]));
  // Un joueur déjà choisi reste proposé, même s'il n'est plus parmi les meilleurs.
  const ids = new Set(best.map((p) => p.id));
  return [...best, ...pool.filter((p) => picks.has(p.id) && !ids.has(p.id))];
}

/**
 * La sélection qui jouera : celle du sélectionneur s'il l'a choisie. Un joueur choisi qui n'est plus sélectionnable
 * (blessé, parti à l'étranger, retraité) est remplacé par le meilleur joueur disponible à son poste.
 */
export function nationalSquad(g: Game): Player[] {
  const picks = g.national?.picks;
  if (!picks?.length) return autoNationalSquad(g);
  const pool = eligible(g);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const squad = picks.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const taken = new Set(squad.map((p) => p.id));
  /** Ajoute le meilleur joueur disponible qui convient ; false s'il n'y en a plus. */
  const add = (fits: (p: Player) => boolean): boolean => {
    const next = pool.filter((p) => !taken.has(p.id) && fits(p)).sort(byLevel)[0];
    if (!next) return false;
    squad.push(next);
    taken.add(next.id);
    return true;
  };
  const all = new Map(g.players.map((p) => [p.id, p]));
  for (const id of picks) {
    const pos = all.get(id)?.pos;
    if (!byId.has(id) && squad.length < NATIONAL_SIZE) add((p) => !pos || p.pos === pos);
  }
  // Toujours 2 gardiens et 18 joueurs.
  while (squad.filter((p) => p.pos === 'G').length < NATIONAL_KEEPERS && add((p) => p.pos === 'G'));
  while (squad.length < NATIONAL_SIZE && add(() => true));
  return squad;
}

/** Pourquoi une sélection n'est pas valable (null si elle l'est). */
export function picksRefusal(g: Game, ids: number[]): string | null {
  const ok = new Set(eligible(g).map((p) => p.id));
  const set = new Set(ids);
  if (set.size !== NATIONAL_SIZE) return `Il faut choisir ${NATIONAL_SIZE} joueurs (${set.size} pour l'instant).`;
  if ([...set].some((id) => !ok.has(id))) return "Un des joueurs choisis n'est pas sélectionnable.";
  const keepers = g.players.filter((p) => set.has(p.id) && p.pos === 'G').length;
  if (keepers < NATIONAL_KEEPERS) return `Il faut au moins ${NATIONAL_KEEPERS} gardiens.`;
  return null;
}

/** Le sélectionneur choisit ses 18 joueurs ; une liste vide revient à la sélection automatique. */
export function setNationalPicks(g: Game, ids: number[]): boolean {
  const nat = g.national;
  if (!nat || nat.last?.season === g.season) return false;
  if (ids.length === 0) {
    delete nat.picks;
    return true;
  }
  if (picksRefusal(g, ids)) return false;
  nat.picks = [...new Set(ids)];
  return true;
}

/** Le niveau du onze de départ qu'alignerait la sélection avec la formation du club (chaque joueur à son poste). */
export function lineupLevel(squad: Player[], formation: Game['clubs'][number]['tactic']['formation']): number {
  const slots = slotsOf(formation);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const on = autoLineup(squad, formation);
  if (on.length === 0) return 0;
  return Math.round(on.reduce((s, id, i) => s + levelAt(byId.get(id)!, slots[i]), 0) / on.length);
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
  const squad = nationalSquad(g);
  const mine = teamOf('France', squad, g.clubs[g.userClubId].tactic);
  const level = squadLevel(autoNationalSquad(g));
  const games: { opp: string; hg: number; ag: number; pens: [number, number] | null; aet: boolean }[] = [];
  let won = true;
  for (let k = 0; k < rivals.length && won; k++) {
    const opp = rivals[k];
    const theirs = foreignSquad(g, opp, rng, map, level - 3 + k, k);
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
  // Tes joueurs sélectionnés reviennent fiers (encore plus avec le titre).
  const proud = squad.filter((p) => p.clubId === g.userClubId);
  for (const p of proud) p.morale = Math.min(100, moraleOf(p) + (champion ? 12 : 6));
  tell(
    g,
    champion
      ? 'La France remporte la Coupe des nations ! Ta réputation grimpe.'
      : `Coupe des nations : la France s'arrête en ${NATION_ROUNDS[games.length - 1].toLowerCase()} contre ${games[games.length - 1]?.opp ?? '?'}.`,
    proud.length ? `${proud.length} de tes joueurs ont porté le maillot de la France : leur moral grimpe.` : null,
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
