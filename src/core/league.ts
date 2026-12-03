// La lecture de la partie : les effectifs et les compositions valables, les calendriers, les classements, la forme, les
// buteurs, le bilan de la saison et le prochain match du joueur. Rien ici ne fait avancer la partie (c'est game.ts) :
// les autres modules du jeu le lisent sans passer par game.ts, ce qui les garde hors de sa boucle d'imports.

import { userCupTie } from './cup';
import { userEuroTie } from './euro';
import type { PlayerMap } from './match';
import { autoBench, autoLineup, available, BENCH_SIZE, levelIn, repairLineup } from './ratings';
import type { Club, Fixture, Game, Player, SeasonSummary } from './types';
import { DIVISIONS, MOVES, ROUNDS } from './world';
import { isAbroadDivision, slotOf, tierOf } from './countries';

export const playerMap = (g: Game): PlayerMap => new Map(g.players.map((p) => [p.id, p]));

export const squadOf = (g: Game, clubId: number): Player[] => g.players.filter((p) => p.clubId === clubId);
/** Les joueurs du club du joueur. */
export const userSquad = (g: Game): Player[] => squadOf(g, g.userClubId);

/** Niveau moyen du meilleur onze d'un club, à son poste : la vraie force d'une équipe. */
export function clubLevel(g: Game, clubId: number): number {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const l = autoLineup(squad, club.tactic.formation);
  return l.reduce((s, id, i) => s + levelIn(byId.get(id)!, club.tactic.formation, i), 0) / Math.max(1, l.length);
}

/** Les joueurs qu'un club peut aligner (ni blessés ni suspendus), ou tout l'effectif s'il n'en reste pas 11. */
export function availableSquad(g: Game, clubId: number): Player[] {
  const squad = squadOf(g, clubId);
  const ok = squad.filter(available);
  return ok.length >= 11 ? ok : squad;
}

/**
 * Les 11 titulaires choisis par le joueur. Un titulaire blessé ou suspendu est remplacé par le meilleur disponible
 * à son poste ; sans composition valable, c'est le meilleur onze disponible.
 */
export function validLineup(g: Game, club: Club): number[] {
  const squad = squadOf(g, club.id);
  const ids = new Set(squad.map((p) => p.id));
  const l = club.lineup;
  if (l.length === 11 && new Set(l).size === 11 && l.every((id) => ids.has(id))) return repairLineup(squad, club.tactic.formation, l);
  return autoLineup(availableSquad(g, club.id), club.tactic.formation);
}

/**
 * Les 7 remplaçants du club du joueur : ceux qu'il a choisis s'ils sont disponibles,
 * complétés par les meilleurs joueurs disponibles hors titulaires.
 */
export function validBench(g: Game, club: Club, on: number[]): number[] {
  const ok = squadOf(g, club.id).filter(available);
  const ids = new Set(ok.map((p) => p.id));
  const chosen = (club.subs ?? []).filter((id) => ids.has(id) && !on.includes(id)).slice(0, BENCH_SIZE);
  return autoBench(ok, on, chosen);
}

/** Les matchs d'une division : celle du pays du joueur (0 à 3), ou celle d'un autre pays (voir countries.ts). */
export function fixturesOf(g: Game, div: number): Fixture[] {
  if (!isAbroadDivision(div)) return g.fixtures[div] ?? [];
  return g.abroad?.[slotOf(div) - 1]?.fixtures[tierOf(div)] ?? [];
}

export interface UserFixture {
  kind: 'league' | 'cup' | 'euro';
  /** Division (championnat) ou -1 (coupes). */
  div: number;
  /** Rang du match dans sa division ou dans son tour de coupe. */
  idx: number;
  fixture: { home: number; away: number };
  /** 0 si le joueur reçoit, 1 s'il se déplace. */
  side: 0 | 1;
}

/** Le prochain match de championnat du joueur, ou null si la saison est finie. */
export function userFixture(g: Game): (UserFixture & { fixture: Fixture }) | null {
  if (g.userClubId < 0 || g.round >= ROUNDS) return null;
  const div = g.clubs[g.userClubId].division;
  const idx = g.fixtures[div].findIndex(
    (f) => f.round === g.round && (f.home === g.userClubId || f.away === g.userClubId),
  );
  if (idx < 0) return null;
  const fixture = g.fixtures[div][idx];
  return { kind: 'league', div, idx, fixture, side: fixture.home === g.userClubId ? 0 : 1 };
}

/** Le prochain match du joueur : un tour de coupe s'il est dû, sinon la journée de championnat. */
export function nextUserMatch(g: Game): UserFixture | null {
  const c = userCupTie(g);
  if (c) return { kind: 'cup', div: -1, idx: c.idx, fixture: c.tie, side: c.side };
  const e = userEuroTie(g);
  if (e) return { kind: 'euro', div: -1, idx: e.idx, fixture: e.tie, side: e.side };
  return userFixture(g);
}

export interface Row {
  clubId: number;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

/** Classement d'une division : points, puis différence de buts, puis buts marqués. */
export function standings(g: Game, div: number): Row[] {
  const rows = new Map<number, Row>();
  for (const c of g.clubs) {
    if (c.division === div) rows.set(c.id, { clubId: c.id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
  }
  for (const f of fixturesOf(g, div)) {
    if (f.hg === null || f.ag === null) continue;
    const h = rows.get(f.home);
    const a = rows.get(f.away);
    if (!h || !a) continue;
    h.p++; a.p++;
    h.gf += f.hg; h.ga += f.ag;
    a.gf += f.ag; a.ga += f.hg;
    if (f.hg > f.ag) { h.w++; a.l++; h.pts += 3; }
    else if (f.hg < f.ag) { a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  return [...rows.values()].sort(
    (x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.clubId - y.clubId,
  );
}

export type FormLetter = 'V' | 'N' | 'D';

/** Les derniers résultats d'un club, du plus ancien au plus récent. */
export function form(g: Game, clubId: number, n = 5): FormLetter[] {
  const div = g.clubs[clubId].division;
  // Un club étranger inventé pour la Coupe d'Europe ne joue aucun championnat : il n'a pas de forme à afficher. Un club
  // d'un autre pays (voir countries.ts) a la sienne.
  if (div < 0 || (div >= DIVISIONS && !isAbroadDivision(div))) return [];
  return fixturesOf(g, div)
    .filter((f) => f.hg !== null && (f.home === clubId || f.away === clubId))
    .sort((a, b) => a.round - b.round)
    .slice(-n)
    .map((f) => {
      const mine = f.home === clubId ? f.hg! : f.ag!;
      const theirs = f.home === clubId ? f.ag! : f.hg!;
      return mine > theirs ? 'V' : mine < theirs ? 'D' : 'N';
    });
}

export function topScorers(g: Game, div: number, n = 5): Player[] {
  return g.players
    .filter((p) => p.goals > 0 && g.clubs[p.clubId].division === div)
    .sort((a, b) => b.goals - a.goals || a.apps - b.apps || a.id - b.id)
    .slice(0, n);
}

/** Bilan de la saison du joueur d'après le classement actuel. */
export function seasonOutcome(g: Game): SeasonSummary {
  const div = g.clubs[g.userClubId].division;
  const table = standings(g, div);
  const position = table.findIndex((r) => r.clubId === g.userClubId) + 1;
  let outcome: SeasonSummary['outcome'] = 'maintenu';
  if (position === 1) outcome = 'champion';
  else if (div > 0 && position <= MOVES) outcome = 'promu';
  else if (div < DIVISIONS - 1 && position > table.length - MOVES) outcome = 'relegue';
  return { season: g.season, club: g.clubs[g.userClubId].name, division: div, position, points: table[position - 1]?.pts ?? 0, outcome };
}
