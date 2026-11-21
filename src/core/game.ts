// La saison : préparer les équipes, jouer une journée, tenir le classement, passer à la saison suivante.

import { advanceCup, cupDue, drawCup, tieWinner, userCupTie } from './cup';
import { adjointBoost, afterRound, initCareer, kineDrain, seasonIntake, seasonMoney } from './economy';
import { advanceEuro, drawEuro, emptyEuro, EURO_BASE, EURO_SPOTS, euroDue, euroTieWinner, foreignize, FOREIGN, userEuroTie } from './euro';
import { hooksAfterRound, hooksSeasonEnd, initHooks } from './hooks';
import { makeObjectives, settleObjectives } from './objectives';
import { createMatch, simulate, type MatchResult, type MatchState, type PlayerMap, type TeamInit } from './match';
import { gauss, hashSeed, makeRng, pick, rint, rnd, type Rng } from './rng';
import { autoLineup, levelAt, ovr, slotsOf, STYLES } from './ratings';
import type { Club, Fixture, Game, Player, SeasonSummary, Tactic } from './types';
import { DIV_BASE, DIVISIONS, makeFixtures, makePlayer, MOVES, ROUNDS } from './world';

export const playerMap = (g: Game): PlayerMap => new Map(g.players.map((p) => [p.id, p]));
export const squadOf = (g: Game, clubId: number): Player[] => g.players.filter((p) => p.clubId === clubId);

/** Niveau moyen du meilleur onze d'un club, à son poste : la vraie force d'une équipe. */
export function clubLevel(g: Game, clubId: number): number {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const slots = slotsOf(club.tactic.formation);
  const l = autoLineup(squad, club.tactic.formation);
  return l.reduce((s, id, i) => s + levelAt(byId.get(id)!, slots[i]), 0) / Math.max(1, l.length);
}

/** Les 11 titulaires choisis par le joueur, ou une composition automatique s'ils ne sont plus valables. */
export function validLineup(g: Game, club: Club): number[] {
  const squad = squadOf(g, club.id);
  const ids = new Set(squad.map((p) => p.id));
  const l = club.lineup;
  if (l.length === 11 && new Set(l).size === 11 && l.every((id) => ids.has(id))) return [...l];
  return autoLineup(squad, club.tactic.formation);
}

export function teamInit(g: Game, clubId: number, ai: boolean, rng?: Rng): TeamInit {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const tactic: Tactic = { ...club.tactic };
  let on: number[];
  if (ai) {
    tactic.mentality = 'equilibre';
    // Un club joue son style habituel trois fois sur quatre : il peut surprendre.
    if (rng && rnd(rng) < 0.25) tactic.style = pick(rng, STYLES);
    on = autoLineup(squad, tactic.formation);
  } else {
    on = validLineup(g, club);
  }
  const onSet = new Set(on);
  return {
    clubId,
    name: club.name,
    ai,
    tactic,
    on,
    bench: squad.filter((p) => !onSet.has(p.id)).map((p) => p.id),
  };
}

/** Lance la carrière du joueur à la tête d'un club : caisse, marché, jeunes, rival. */
export function startCareer(g: Game, clubId: number): void {
  initCareer(g, clubId);
  initHooks(g);
  drawCup(g);
  g.euro = emptyEuro();
  g.euroWins = [];
  g.objectives = makeObjectives(g);
}

const matchSeed = (g: Game, div: number, idx: number): number => hashSeed(g.seed, g.season, div, idx, 13);

function buildMatch(g: Game, div: number, idx: number): MatchState {
  const f = g.fixtures[div][idx];
  const seed = matchSeed(g, div, idx);
  const rng = makeRng(hashSeed(seed, 5));
  const m = createMatch(
    seed,
    teamInit(g, f.home, f.home !== g.userClubId, rng),
    teamInit(g, f.away, f.away !== g.userClubId, rng),
  );
  userMods(g, m, f);
  return m;
}

/** Ce qui ne vaut que pour l'équipe du joueur : l'effet d'une petite histoire, l'adjoint et le kiné. */
function userMods(g: Game, m: MatchState, f: { home: number; away: number }): void {
  const side: 0 | 1 | -1 = f.home === g.userClubId ? 0 : f.away === g.userClubId ? 1 : -1;
  if (side === -1) return;
  const t = m.teams[side];
  if (g.nextBoost) {
    const { att, def, ctl } = g.nextBoost;
    t.boosts.push({ att, def, ctl, until: 90 });
  }
  if (g.staff.adjoint > 0) t.boosts.push({ att: 1, def: 1, ctl: adjointBoost(g), until: 90 });
  if (g.staff.kine > 0) t.drain = kineDrain(g);
}

function buildCupMatch(g: Game, round: number, idx: number): MatchState {
  const tie = g.cup.rounds[round][idx];
  const seed = hashSeed(g.seed, g.season, 500 + round, idx, 13);
  const rng = makeRng(hashSeed(seed, 5));
  const m = createMatch(
    seed,
    teamInit(g, tie.home, tie.home !== g.userClubId, rng),
    teamInit(g, tie.away, tie.away !== g.userClubId, rng),
    { cup: true },
  );
  userMods(g, m, tie);
  return m;
}

function buildEuroMatch(g: Game, round: number, idx: number): MatchState {
  const tie = g.euro.rounds[round][idx];
  const seed = hashSeed(g.seed, g.season, 600 + round, idx, 13);
  const rng = makeRng(hashSeed(seed, 5));
  const m = createMatch(
    seed,
    teamInit(g, tie.home, tie.home !== g.userClubId, rng),
    teamInit(g, tie.away, tie.away !== g.userClubId, rng),
    { cup: true },
  );
  userMods(g, m, tie);
  return m;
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

export function createUserMatch(g: Game): { match: MatchState; pm: PlayerMap; uf: UserFixture } | null {
  const uf = nextUserMatch(g);
  if (!uf) return null;
  const match =
    uf.kind === 'cup' ? buildCupMatch(g, g.cup.round, uf.idx) : uf.kind === 'euro' ? buildEuroMatch(g, g.euro.round, uf.idx) : buildMatch(g, uf.div, uf.idx);
  return { match, pm: playerMap(g), uf };
}

/**
 * Joue le tour de coupe en cours : le match du joueur (s'il en a un) et tous les autres,
 * puis tire au sort le tour suivant.
 */
export function completeCupRound(g: Game, user?: { idx: number; result: MatchResult }): void {
  if (!cupDue(g)) return;
  const k = g.cup.round;
  const pm = playerMap(g);
  let mine: { tie: Game['cup']['rounds'][number][number]; result: MatchResult } | null = null;
  g.cup.rounds[k].forEach((tie, idx) => {
    const r = user && user.idx === idx ? user.result : simulate(buildCupMatch(g, k, idx), pm);
    tie.hg = r.hg;
    tie.ag = r.ag;
    tie.pens = r.pens;
    for (const s of r.scorers) {
      const p = pm.get(s.playerId);
      if (p) p.goals++;
    }
    for (const id of r.played) {
      const p = pm.get(id);
      if (p) p.apps++;
    }
    if (tie.home === g.userClubId || tie.away === g.userClubId) mine = { tie, result: r };
  });
  advanceCup(g);
  if (mine) {
    const { tie, result } = mine as { tie: Game['cup']['rounds'][number][number]; result: MatchResult };
    hooksAfterRound(g, tie, result, { kind: 'cup', round: k, qualified: tieWinner(tie) === g.userClubId });
  }
}

/** Joue le tour de Coupe d'Europe en cours : le match du joueur (s'il en a un) et tous les autres. */
export function completeEuroRound(g: Game, user?: { idx: number; result: MatchResult }): void {
  if (!euroDue(g)) return;
  const k = g.euro.round;
  const pm = playerMap(g);
  let mine: { tie: Game['euro']['rounds'][number][number]; result: MatchResult } | null = null;
  g.euro.rounds[k].forEach((tie, idx) => {
    const r = user && user.idx === idx ? user.result : simulate(buildEuroMatch(g, k, idx), pm);
    tie.hg = r.hg;
    tie.ag = r.ag;
    tie.pens = r.pens;
    for (const s of r.scorers) {
      const p = pm.get(s.playerId);
      if (p) p.goals++;
    }
    for (const id of r.played) {
      const p = pm.get(id);
      if (p) p.apps++;
    }
    if (tie.home === g.userClubId || tie.away === g.userClubId) mine = { tie, result: r };
  });
  advanceEuro(g);
  if (mine) {
    const { tie, result } = mine as { tie: Game['euro']['rounds'][number][number]; result: MatchResult };
    hooksAfterRound(g, tie, result, { kind: 'euro', round: k, qualified: euroTieWinner(tie) === g.userClubId });
  }
}

function applyResult(f: Fixture, r: MatchResult, pm: PlayerMap, played: Set<number>): void {
  f.hg = r.hg;
  f.ag = r.ag;
  for (const id of r.played) played.add(id);
  for (const s of r.scorers) {
    const p = pm.get(s.playerId);
    if (p) p.goals++;
  }
  for (const id of r.played) {
    const p = pm.get(id);
    if (p) p.apps++;
  }
}

/**
 * Termine la journée en cours : enregistre le match du joueur (s'il y en a un)
 * et simule tous les autres matchs de toutes les divisions.
 */
export function completeRound(g: Game, user?: { div: number; idx: number; result: MatchResult }): void {
  if (g.round >= ROUNDS) return;
  // Un tour de coupe en attente se joue avant la journée de championnat.
  // Les tours de coupe en attente se jouent avant la journée de championnat.
  while (cupDue(g) || euroDue(g)) {
    if (cupDue(g)) completeCupRound(g);
    else completeEuroRound(g);
  }
  const pm = playerMap(g);
  const mine = userFixture(g)?.fixture ?? null;
  let mineResult: MatchResult | null = null;
  const played = new Set<number>();
  for (let d = 0; d < DIVISIONS; d++) {
    g.fixtures[d].forEach((f, idx) => {
      if (f.round !== g.round || f.hg !== null) return;
      const r = user && user.div === d && user.idx === idx ? user.result : simulate(buildMatch(g, d, idx), pm);
      if (f === mine) mineResult = r;
      applyResult(f, r, pm, played);
    });
  }
  afterRound(g, played, mine);
  if (mine && mineResult) hooksAfterRound(g, mine, mineResult);
  g.round++;
  // Si le joueur n'est plus en lice, le tour de coupe suivant se joue sans lui.
  while (cupDue(g) && !userCupTie(g)) completeCupRound(g);
  while (euroDue(g) && !userEuroTie(g)) completeEuroRound(g);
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
  for (const f of g.fixtures[div]) {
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
  // Un club étranger ne joue pas notre championnat : il n'a pas de forme à afficher.
  if (div < 0 || div >= DIVISIONS) return [];
  return g.fixtures[div]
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
  return { season: g.season, division: div, position, points: table[position - 1]?.pts ?? 0, outcome };
}

const clampStat = (x: number): number => Math.max(5, Math.min(99, Math.round(x)));

/**
 * Un an de plus : les anciens déclinent puis prennent leur retraite.
 * Les jeunes, eux, progressent journée après journée (voir economy.ts).
 */
function agePlayers(g: Game, rng: Rng): void {
  const clubLevel = new Map<number, number>();
  for (const c of g.clubs) {
    const squad = squadOf(g, c.id);
    clubLevel.set(c.id, squad.reduce((s, p) => s + ovr(p), 0) / Math.max(1, squad.length));
  }

  g.players = g.players.map((p) => {
    const age = p.age + 1;
    if (age >= 35 || (age >= 33 && rnd(rng) < 0.35)) {
      // Départ à la retraite : un jeune du centre de formation prend sa place.
      const club = g.clubs[p.clubId];
      const base = club.division === FOREIGN ? EURO_BASE : DIV_BASE[club.division];
      const level = 0.5 * base + 0.5 * (clubLevel.get(club.id) ?? base);
      const young = makePlayer(rng, g.nextPlayerId++, p.clubId, p.pos, level + gauss(rng) * 3, rint(rng, 17, 19));
      if (club.division === FOREIGN) foreignize(rng, young);
      return young;
    }
    const delta = age >= 31 ? -rint(rng, 0, 2) : 0;
    return {
      ...p,
      age,
      att: clampStat(p.att + delta),
      def: clampStat(p.def + delta),
      phy: clampStat(p.phy + delta - (age >= 30 ? rint(rng, 1, 2) : 0)),
      men: clampStat(p.men + delta),
      goals: 0,
      apps: 0,
    };
  });
}

/** Clôt la saison : montées, descentes, vieillissement des joueurs, nouveau calendrier. */
/**
 * Quand le joueur domine la Division 1, les 3 meilleurs clubs adverses recrutent chacun 2 stars de son niveau,
 * à la place de leurs 2 titulaires les plus faibles. Renvoie leurs noms.
 */
export function topClubsRecruit(g: Game): string[] {
  if (g.userClubId < 0 || g.clubs[g.userClubId].division !== 0) return [];
  const mine = clubLevel(g, g.userClubId);
  const others = g.clubs
    .filter((c) => c.division === 0 && c.id !== g.userClubId)
    .map((c) => ({ c, level: clubLevel(g, c.id) }))
    .sort((a, b) => b.level - a.level);
  if (others.length === 0 || others[0].level >= mine) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, 2727));
  return others.slice(0, 3).map(({ c }) => {
    const slots = slotsOf(c.tactic.formation);
    const squad = squadOf(g, c.id);
    const byId = new Map(squad.map((p) => [p.id, p]));
    const weakest = autoLineup(squad, c.tactic.formation)
      .map((id, i) => ({ id, pos: slots[i], level: levelAt(byId.get(id)!, slots[i]) }))
      .filter((x) => x.pos !== 'G')
      .sort((a, b) => a.level - b.level)
      .slice(0, 2);
    for (const w of weakest) {
      g.players = g.players.filter((p) => p.id !== w.id);
      g.players.push(makePlayer(rng, g.nextPlayerId++, c.id, w.pos, mine - 2 + gauss(rng) * 1.5, rint(rng, 24, 29)));
    }
    return c.name;
  });
}

export function endSeason(g: Game): void {
  const tables = Array.from({ length: DIVISIONS }, (_, d) => standings(g, d));
  const outcome = g.userClubId >= 0 ? seasonOutcome(g) : null;
  const qualified = !!outcome && outcome.division === 0 && outcome.position <= EURO_SPOTS;
  let objectives = { met: 0, total: 0, text: '' };
  if (outcome) {
    g.history.push(outcome);
    // Les primes d'objectifs comptent avant la vérification de la caisse en fin de saison.
    objectives = settleObjectives(g);
    seasonMoney(g, outcome.position);
    g.notice = [objectives.text, g.notice].filter(Boolean).join(' ');
  }

  tables.forEach((table, d) => {
    if (d > 0) table.slice(0, MOVES).forEach((r) => (g.clubs[r.clubId].division = d - 1));
    if (d < DIVISIONS - 1) table.slice(-MOVES).forEach((r) => (g.clubs[r.clubId].division = d + 1));
  });

  agePlayers(g, makeRng(hashSeed(g.seed, g.season, 991)));
  if (outcome) hooksSeasonEnd(g, outcome, { qualified, objectivesMet: objectives.met, objectivesTotal: objectives.total });

  g.season++;
  g.round = 0;
  g.fixtures = makeFixtures(g.clubs, g.seed, g.season);
  if (g.userClubId >= 0) {
    drawCup(g);
    if (qualified) {
      drawEuro(g);
      g.notice = `${g.notice ?? ''} Tu es qualifié pour la Coupe d'Europe : 15 grands clubs étrangers t'attendent !`.trim();
    } else g.euro = emptyEuro();
    const recruits = topClubsRecruit(g);
    if (recruits.length > 0) {
      g.notice = `${g.notice ?? ''} Pour te détrôner, ${recruits.join(', ')} ont recruté des stars.`.trim();
    }
  }
  seasonIntake(g);
  if (g.userClubId >= 0) g.objectives = makeObjectives(g);
}
