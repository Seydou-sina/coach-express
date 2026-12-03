// La saison : préparer les équipes, jouer une journée, tenir le classement, passer à la saison suivante.

import { advanceCup, CUP_ROUND_NAMES, cupDue, drawCup, tieWinner, userCupTie } from './cup';
import { adjointBoost, afterRound, careInMatch, DIFFICULTY, difficultyOf, fmtMoney, valueOf, initCareer, kineDrain, medicalInMatch, recoveryBoost, seasonIntake, seasonMoney } from './economy';
import { credit, holders, legendCandidate, staffAfterRound, staffReview } from './staff';
import { freshOf, MIDWEEK_REST, rest, tire, tiredOnes, WEEK_REST } from './fresh';
import { recordForm, resetForm } from './form';
import { restFactor, watch } from './character';
import { budgetNote, fixWageBudget, onShowcase, reportNet } from './finances';
import { awardsNote, playerOfSeason, settleDivisionAwards } from './awards';
import { refreshSponsors, settleSponsors } from './sponsors';
import { markValue } from './owner';
import { advanceEuro, drawEuro, emptyEuro, EURO_BASE, EURO_ROUND_NAMES, EURO_SPOTS, euroDue, euroTieWinner, foreignize, FOREIGN, userEuroTie } from './euro';
import { hooksAfterRound, hooksSeasonEnd, initHooks, WINTER_ROUND } from './hooks';
import { firedOffer, jobOffers, switchClub } from './jobs';
import { makeObjectives, settleObjectives } from './objectives';
import { createMatch, simulate, type MatchResult, type MatchState, type PlayerMap, type TeamInit } from './match';
import { gauss, hashSeed, makeRng, pick, rint, rnd, type Rng } from './rng';
import { autoBench, autoLineup, available, BENCH_SIZE, levelIn, ovr, repairLineup, slotsOf, STYLES } from './ratings';
import type { Club, Difficulty, Fixture, Game, Player, SeasonSummary, Tactic } from './types';
import { DIV_BASE, DIVISIONS, leagueFixtures, makeFixtures, makePlayer, MOVES, nameFor, ROUNDS } from './world';
import { COUNTRY, countriesOf, divisionCode, isAbroadDivision, moveHome, slotOf, tierOf, leagueName } from './countries';
import { scoutAfterRound } from './scout';
import { endContracts, fillContracts, contractsReminder } from './contracts';
import { ABROAD, logMove, mercatoAfterRound, mercatoSeasonEnd } from './mercato';
import { developmentAfterRound } from './development';
import { note, tell, summarize } from './inbox';
import { boardAfterMatch, boardVerdict, nextSeasonTrust, winterWarning } from './board';
import { checkPromises, moraleAfterMatch, playingTimeAfterMatch } from './morale';
import { dressingAfterMatch, dressingSeasonEnd, spiritOf } from './dressing';
import { endLoans } from './transfers';
import { recordPlayerStats, recordTeamStats } from './stats';
import { payBonuses } from './perks';

export const playerMap = (g: Game): PlayerMap => new Map(g.players.map((p) => [p.id, p]));
export const squadOf = (g: Game, clubId: number): Player[] => g.players.filter((p) => p.clubId === clubId);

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

export function teamInit(g: Game, clubId: number, ai: boolean, rng?: Rng): TeamInit {
  const club = g.clubs[clubId];
  const squad = squadOf(g, clubId);
  const tactic: Tactic = { ...club.tactic };
  let on: number[];
  if (ai) {
    tactic.mentality = 'equilibre';
    // Un club joue son style habituel trois fois sur quatre : il peut surprendre.
    if (rng && rnd(rng) < 0.25) tactic.style = pick(rng, STYLES);
    // L'ordinateur fait tourner : il aligne le onze le plus fort du jour, fatigue comprise.
    on = autoLineup(availableSquad(g, clubId), tactic.formation, undefined, true);
  } else {
    on = validLineup(g, club);
  }
  const onSet = new Set(on);
  // 7 remplaçants au plus, jamais blessés ni suspendus ; les autres restent en réserve.
  const bench = ai ? autoBench(squad.filter((p) => available(p) && !onSet.has(p.id)), on) : validBench(g, club, on);
  // La fraîcheur du jour de ceux qui sont sur la feuille de match : leur énergie en entrant en jeu.
  const sheet = new Set([...on, ...bench]);
  const fresh: Record<number, number> = {};
  for (const p of squad) if (sheet.has(p.id) && freshOf(p) < 100) fresh[p.id] = freshOf(p);
  // La cohésion du vestiaire (voir dressing.ts) : l'équipe du joueur seulement.
  const spirit = !ai && clubId === g.userClubId ? spiritOf(g) : 0;
  return { clubId, name: club.name, ai, tactic, on, bench, ...(Object.keys(fresh).length > 0 ? { fresh } : {}), ...(spirit !== 0 ? { spirit } : {}) };
}

/** Le match a entamé la fraîcheur de ceux qui l'ont joué. */
function applyLoads(r: MatchResult, pm: PlayerMap): void {
  for (const l of r.load ?? []) {
    const p = pm.get(l.playerId);
    if (p) tire(p, l.load);
  }
}

/**
 * Le repos qui suit un match. Après une journée de championnat, une semaine pour tout le monde ; après un match de
 * coupe en semaine, quelques jours pour ceux qui l'ont joué (only). Dans le club du joueur, l'ostéopathe et
 * l'intensité de l'entraînement comptent.
 */
/** Ce que le joueur doit savoir avant son prochain match : ses titulaires fatigués (rien si l'adjoint compose l'équipe). */
export function fatigueNote(g: Game): string | null {
  if (g.userClubId < 0 || g.delegate?.lineup) return null;
  const club = g.clubs[g.userClubId];
  const pm = playerMap(g);
  const tired = tiredOnes(validLineup(g, club).map((id) => pm.get(id)).filter((p): p is Player => !!p));
  if (tired.length === 0) return null;
  const names = tired.slice(0, 3).map((p) => `${p.last} (${Math.round(freshOf(p))} %)`).join(', ');
  const more = tired.length > 3 ? ` et ${tired.length - 3} autre${tired.length > 4 ? 's' : ''}` : '';
  return `Fatigue : ${tired.length > 1 ? `${tired.length} titulaires sont fatigués` : 'un titulaire est fatigué'} — ${names}${more}. Fais-les souffler (Équipe › Composition).`;
}

function recover(g: Game, share: number, only?: Set<number>): void {
  const boost = g.userClubId >= 0 ? recoveryBoost(g) : 1;
  for (const p of g.players) {
    if (p.fresh === undefined || (only && !only.has(p.id))) continue;
    rest(p, share, (p.clubId === g.userClubId ? boost : 1) * restFactor(p));
  }
}

/** Lance la carrière du joueur à la tête d'un club : caisse, marché, jeunes, rival. */
export function startCareer(g: Game, clubId: number, difficulty: Difficulty = 'normal'): void {
  g.difficulty = difficulty;
  initCareer(g, clubId);
  initHooks(g);
  drawCup(g);
  g.euro = emptyEuro();
  g.euroWins = [];
  g.objectives = makeObjectives(g);
  // Les sponsors : le sponsor local pour commencer, et les premières offres.
  refreshSponsors(g);
  markValue(g);
  fixWageBudget(g);
  note(g, `Bienvenue à ${g.clubs[clubId].name} ! Tu peux personnaliser ton club (nom, couleurs, blason) dans Gestion › Identité.`);
}

const matchSeed = (g: Game, div: number, idx: number): number => hashSeed(g.seed, g.season, div, idx, 13);

/** Les matchs d'une division : celle du pays du joueur (0 à 3), ou celle d'un autre pays (voir countries.ts). */
export function fixturesOf(g: Game, div: number): Fixture[] {
  if (!isAbroadDivision(div)) return g.fixtures[div] ?? [];
  return g.abroad?.[slotOf(div) - 1]?.fixtures[tierOf(div)] ?? [];
}

function buildMatch(g: Game, div: number, idx: number): MatchState {
  const f = fixturesOf(g, div)[idx];
  const seed = matchSeed(g, div, idx);
  const rng = makeRng(hashSeed(seed, 5));
  const m = createMatch(
    seed,
    teamInit(g, f.home, f.home !== g.userClubId, rng),
    teamInit(g, f.away, f.away !== g.userClubId, rng),
  );
  // Un grand soir en championnat : contre son rival, ou contre un des trois premiers.
  const top3 = new Set(standings(g, div).slice(0, 3).map((r) => r.clubId));
  const derby = (f.home === g.userClubId && f.away === g.rivalId) || (f.away === g.userClubId && f.home === g.rivalId);
  m.teams[0].big = derby || top3.has(f.away);
  m.teams[1].big = derby || top3.has(f.home);
  userMods(g, m, f, true);
  return m;
}

/** Ce qui ne vaut que pour l'équipe du joueur : l'effet d'une petite histoire, l'adjoint et le kiné. */
/**
 * En Division 1, tout le monde veut battre le champion en titre : +4 %, puis +2 % par titre de plus d'affilée
 * (jusqu'à +8 %), et +2 % contre le leader du championnat. L'adversaire joue au-dessus de son niveau.
 * Renvoie le bonus (1 = aucun).
 */
export function targetBoost(g: Game): number {
  if (g.userClubId < 0 || g.clubs[g.userClubId].division !== 0) return 1;
  const name = g.clubs[g.userClubId].name;
  let titles = 0;
  for (let i = g.history.length - 1; i >= 0; i--) {
    const h = g.history[i];
    if (h.outcome !== 'champion' || h.division !== 0 || (h.club ?? name) !== name) break;
    titles++;
  }
  const champion = titles > 0 ? Math.min(0.08, 0.04 + 0.02 * (titles - 1)) : 0;
  const leader = g.round >= 5 && standings(g, 0)[0]?.clubId === g.userClubId;
  return Math.round((1 + champion + (leader ? 0.02 : 0)) * 100) / 100;
}

function userMods(g: Game, m: MatchState, f: { home: number; away: number }, league = false): void {
  const side: 0 | 1 | -1 = f.home === g.userClubId ? 0 : f.away === g.userClubId ? 1 : -1;
  if (side === -1) return;
  const t = m.teams[side];
  const target = Math.round((league ? targetBoost(g) : 1) * DIFFICULTY[difficultyOf(g)].opponents * 1000) / 1000;
  if (target !== 1) m.teams[side === 0 ? 1 : 0].boosts.push({ att: target, def: target, ctl: target, until: 120 });
  if (g.nextBoost) {
    const { att, def, ctl } = g.nextBoost;
    t.boosts.push({ att, def, ctl, until: 90 });
  }
  const adjoint = holders(g, 'adjoint').length > 0;
  if (adjoint) t.boosts.push({ att: 1, def: 1, ctl: adjointBoost(g), until: 90 });
  if (adjoint && g.delegate?.subs) t.autoSubs = true;
  if (kineDrain(g) !== 1) t.drain = kineDrain(g);
  t.medical = medicalInMatch(g);
  t.care = careInMatch(g);
}

// ---------- Cartons, blessures, suspensions ----------

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Un match de plus est passé pour ces clubs : les absences raccourcissent d'autant. */
function serveAbsences(g: Game, clubIds: Set<number>): void {
  // Le centre médical retrouve ses créneaux de soins après chaque match du club.
  if (clubIds.has(g.userClubId)) g.careUsed = 0;
  for (const p of g.players) {
    if (!clubIds.has(p.clubId)) continue;
    if (p.out) p.out = p.out > 1 ? p.out - 1 : undefined;
    if (p.banned) p.banned = p.banned > 1 ? p.banned - 1 : undefined;
  }
}

/**
 * Enregistre cartons et blessures d'un match. Trois jaunes valent un match de suspension,
 * un second jaune un match, un rouge direct deux. Renvoie ce qui concerne le club du joueur.
 */
function applyIncidents(g: Game, r: MatchResult, pm: PlayerMap): string[] {
  const notes: string[] = [];
  const mine = (p: Player): boolean => p.clubId === g.userClubId;
  const full = (p: Player): string => `${p.first} ${p.last}`;
  for (const id of r.yellows ?? []) {
    const p = pm.get(id);
    if (!p) continue;
    p.yellows = (p.yellows ?? 0) + 1;
    if (p.yellows >= 3) {
      p.yellows = 0;
      p.banned = (p.banned ?? 0) + 1;
      if (mine(p)) notes.push(`${full(p)} est suspendu pour le prochain match (3 cartons jaunes).`);
    }
  }
  for (const red of r.reds ?? []) {
    const p = pm.get(red.playerId);
    if (!p) continue;
    const n = red.straight ? 2 : 1;
    p.banned = (p.banned ?? 0) + n;
    if (mine(p)) notes.push(`${full(p)} est suspendu ${plural(n, 'match')} (carton rouge).`);
  }
  for (const inj of r.injuries ?? []) {
    const p = pm.get(inj.playerId);
    if (!p) continue;
    p.out = Math.max(p.out ?? 0, inj.out);
    if (mine(p)) notes.push(`${full(p)} est blessé : ${plural(inj.out, 'match')} d'absence.`);
    if (mine(p) && inj.cut) {
      credit(g, 'shortened');
      notes.push(`Staff : ton médecin chef raccourcit d'un match l'absence de ${full(p)}.`);
    }
  }
  // Ce que le kiné a évité : sans lui, ces joueurs se blessaient.
  for (const id of r.spared ?? []) {
    const p = pm.get(id);
    if (!p || !mine(p)) continue;
    credit(g, 'spared');
    notes.push(`Staff : ton kiné évite une blessure à ${full(p)}.`);
  }
  return notes;
}

function addNotes(g: Game, notes: string[]): void {
  tell(g, ...notes);
}

const resultWord = (gf: number, ga: number): string => (gf > ga ? 'victoire' : gf < ga ? 'défaite' : 'match nul');

/** L'argent de la journée (billets, sponsor, primes, moins salaires, entretien, emprunt et primes de contrat). */
function roundMoney(g: Game): string {
  const r = g.report;
  if (!r || r.season !== g.season || r.round !== g.round) return '';
  const net = Math.round(reportNet(r));
  return ` · caisse ${net >= 0 ? '+' : '−'}${fmtMoney(Math.abs(net))}`;
}

/** Le résumé d'un match de coupe : score (prolongation, tirs au but) et qualification. */
function cupSummary(g: Game, label: string, tie: { home: number; away: number; hg?: number | null; ag?: number | null; pens?: [number, number] | null; aet?: boolean }, qualified: boolean): string {
  const home = tie.home === g.userClubId;
  const [gf, ga] = home ? [tie.hg ?? 0, tie.ag ?? 0] : [tie.ag ?? 0, tie.hg ?? 0];
  const pens = tie.pens ? (home ? tie.pens : [tie.pens[1], tie.pens[0]]) : null;
  const opp = g.clubs[home ? tie.away : tie.home];
  const extra = pens ? ` (t.a.b. ${pens[0]}-${pens[1]})` : tie.aet ? ' a.p.' : '';
  return `${label} : ${gf}-${ga}${extra} ${home ? 'contre' : 'chez'} ${opp?.name ?? '?'} · ${qualified ? 'qualifié pour le tour suivant' : 'éliminé'}.`;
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
  // La coupe : un grand soir pour tout le monde.
  m.teams[0].big = m.teams[1].big = true;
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
  m.teams[0].big = m.teams[1].big = true;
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
  const results: MatchResult[] = [];
  const clubs = new Set<number>();
  let mine: { tie: Game['cup']['rounds'][number][number]; result: MatchResult } | null = null;
  g.cup.rounds[k].forEach((tie, idx) => {
    const r = user && user.idx === idx ? user.result : simulate(buildCupMatch(g, k, idx), pm);
    tie.hg = r.hg;
    tie.ag = r.ag;
    tie.pens = r.pens;
    if (r.aet) tie.aet = true;
    for (const s of r.scorers) {
      const p = pm.get(s.playerId);
      if (p) p.goals++;
    }
    for (const id of r.played) {
      const p = pm.get(id);
      if (p) p.apps++;
    }
    observe(g, r, pm, tie.home === g.userClubId ? 0 : tie.away === g.userClubId ? 1 : null);
    recordRatings(r, pm);
    recordPlayerStats(r, pm);
    results.push(r);
    clubs.add(tie.home);
    clubs.add(tie.away);
    if (tie.home === g.userClubId || tie.away === g.userClubId) {
      mine = { tie, result: r };
      recordTeamStats(g, r, tie.home === g.userClubId ? 0 : 1);
    }
  });
  serveAbsences(g, clubs);
  const notes = results.flatMap((r) => applyIncidents(g, r, pm));
  for (const r of results) applyLoads(r, pm);
  recover(g, MIDWEEK_REST, new Set(results.flatMap((r) => r.played)));
  advanceCup(g);
  if (mine) {
    const { tie, result } = mine as { tie: Game['cup']['rounds'][number][number]; result: MatchResult };
    hooksAfterRound(g, tie, result, { kind: 'cup', round: k, qualified: tieWinner(tie) === g.userClubId });
  }
  addNotes(g, notes);
  if (mine) {
    const { tie } = mine as { tie: Game['cup']['rounds'][number][number] };
    summarize(g, cupSummary(g, `Coupe, ${CUP_ROUND_NAMES[k].toLowerCase()}`, tie, tieWinner(tie) === g.userClubId));
  }
}

/** Joue le tour de Coupe d'Europe en cours : le match du joueur (s'il en a un) et tous les autres. */
export function completeEuroRound(g: Game, user?: { idx: number; result: MatchResult }): void {
  if (!euroDue(g)) return;
  const k = g.euro.round;
  const pm = playerMap(g);
  const results: MatchResult[] = [];
  const clubs = new Set<number>();
  let mine: { tie: Game['euro']['rounds'][number][number]; result: MatchResult } | null = null;
  g.euro.rounds[k].forEach((tie, idx) => {
    const r = user && user.idx === idx ? user.result : simulate(buildEuroMatch(g, k, idx), pm);
    tie.hg = r.hg;
    tie.ag = r.ag;
    tie.pens = r.pens;
    if (r.aet) tie.aet = true;
    for (const s of r.scorers) {
      const p = pm.get(s.playerId);
      if (p) p.goals++;
    }
    for (const id of r.played) {
      const p = pm.get(id);
      if (p) p.apps++;
    }
    observe(g, r, pm, tie.home === g.userClubId ? 0 : tie.away === g.userClubId ? 1 : null);
    recordRatings(r, pm);
    recordPlayerStats(r, pm);
    results.push(r);
    clubs.add(tie.home);
    clubs.add(tie.away);
    if (tie.home === g.userClubId || tie.away === g.userClubId) {
      mine = { tie, result: r };
      recordTeamStats(g, r, tie.home === g.userClubId ? 0 : 1);
    }
  });
  serveAbsences(g, clubs);
  const notes = results.flatMap((r) => applyIncidents(g, r, pm));
  for (const r of results) applyLoads(r, pm);
  recover(g, MIDWEEK_REST, new Set(results.flatMap((r) => r.played)));
  advanceEuro(g);
  if (mine) {
    const { tie, result } = mine as { tie: Game['euro']['rounds'][number][number]; result: MatchResult };
    hooksAfterRound(g, tie, result, { kind: 'euro', round: k, qualified: euroTieWinner(tie) === g.userClubId });
  }
  addNotes(g, notes);
  if (mine) {
    const { tie } = mine as { tie: Game['euro']['rounds'][number][number] };
    summarize(g, cupSummary(g, `Coupe d'Europe, ${EURO_ROUND_NAMES[k].toLowerCase()}`, tie, euroTieWinner(tie) === g.userClubId));
  }
}

/**
 * Le club a vu jouer ses joueurs une fois de plus : à force, il découvre leurs notes cachées (voir character.ts).
 * `side` : le camp du club du joueur dans ce match, ou null s'il n'y jouait pas.
 */
function observe(g: Game, r: MatchResult, pm: PlayerMap, side: 0 | 1 | null): void {
  if (side === null) return;
  for (const id of r.played) {
    const p = pm.get(id);
    if (p && p.clubId === g.userClubId) watch(p, !!r.big?.[side]);
  }
}

function applyResult(g: Game, f: Fixture, r: MatchResult, pm: PlayerMap, played: Set<number>): void {
  observe(g, r, pm, f.home === g.userClubId ? 0 : f.away === g.userClubId ? 1 : null);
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
  recordRatings(r, pm);
    recordPlayerStats(r, pm);
}

/** Les journées des autres pays déjà passées (des pays ajoutés en cours de saison) : jouées d'un résultat calculé. */
export function playAbroadUpTo(g: Game): void {
  const pm = playerMap(g);
  const played = new Set<number>();
  const xis = new Map<number, Player[]>();
  for (let slot = 1; slot < countriesOf(g).length && g.abroad; slot++) {
    for (let tier = 0; tier < DIVISIONS; tier++) {
      const code = divisionCode(slot, tier);
      fixturesOf(g, code).forEach((f, idx) => {
        if (f.round >= g.round || f.hg !== null) return;
        applyResult(g, f, quickResult(g, f, makeRng(hashSeed(matchSeed(g, code, idx), 41)), xis), pm, played);
      });
    }
  }
}

/** Le onze d'un club pour un résultat calculé : ses onze meilleurs joueurs disponibles. */
function quickXI(g: Game, clubId: number, cache: Map<number, Player[]>): Player[] {
  let xi = cache.get(clubId);
  if (!xi) {
    xi = squadOf(g, clubId).filter((p) => !(p.out ?? 0) && !(p.banned ?? 0)).sort((a, b) => ovr(b) - ovr(a) || a.id - b.id).slice(0, 11);
    cache.set(clubId, xi);
  }
  return xi;
}

/** Un nombre de buts, tiré selon la loi de Poisson (en moyenne `mean`). */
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

/**
 * Le résultat d'un match qu'on ne regarde pas (les championnats étrangers) : calculé d'un coup plutôt que minute par
 * minute (sinon la journée prenait cinq fois plus de temps, deux à trois secondes d'écran figé sur un téléphone).
 * Chaque équipe marque selon l'écart de niveau moyen des deux onze (dix points d'écart : 2,4 buts contre 0,7), un peu plus
 * à domicile ; les buteurs sont tirés parmi les titulaires, les attaquants d'abord.
 */
export function quickResult(g: Game, f: Fixture, rng: Rng, cache: Map<number, Player[]> = new Map()): MatchResult {
  const home = quickXI(g, f.home, cache);
  const away = quickXI(g, f.away, cache);
  const level = (xi: Player[]): number => xi.reduce((s, p) => s + ovr(p), 0) / Math.max(1, xi.length);
  const gap = level(home) - level(away);
  const hg = poisson(rng, 1.2 * Math.exp(0.06 * gap + 0.08));
  const ag = poisson(rng, 1.0 * Math.exp(-0.06 * gap));
  const weight = (p: Player): number => (p.pos === 'A' ? 3 : p.pos === 'M' ? 1.5 : p.pos === 'D' ? 0.4 : 0) * Math.max(1, p.att);
  const scorer = (xi: Player[]): number => {
    const total = xi.reduce((s, p) => s + weight(p), 0);
    let x = rnd(rng) * total;
    for (const p of xi) if ((x -= weight(p)) <= 0) return p.id;
    return xi[xi.length - 1].id;
  };
  const scorers = [
    ...Array.from({ length: hg }, () => ({ playerId: scorer(home), minute: rint(rng, 1, 90), side: 0 as const })),
    ...Array.from({ length: ag }, () => ({ playerId: scorer(away), minute: rint(rng, 1, 90), side: 1 as const })),
  ].sort((a, b) => a.minute - b.minute);
  return { hg, ag, scorers, played: [...home, ...away].map((p) => p.id), shots: [hg * 3 + 6, ag * 3 + 5], onTarget: [hg + 3, ag + 2], possession: 50, pens: null };
}

/** Ajoute les notes du match à la moyenne de la saison de chaque joueur, et compte l'homme du match. */
function recordRatings(r: MatchResult, pm: PlayerMap): void {
  for (const x of r.ratings ?? []) {
    const p = pm.get(x.playerId);
    if (!p) continue;
    p.rsum = Math.round(((p.rsum ?? 0) + x.rating) * 10) / 10;
    p.rn = (p.rn ?? 0) + 1;
  }
  const best = r.motm != null ? pm.get(r.motm) : undefined;
  if (best) best.motm = (best.motm ?? 0) + 1;
  recordForm(r, pm);
}

/**
 * Termine la journée en cours : enregistre le match du joueur (s'il y en a un)
 * et simule tous les autres matchs de toutes les divisions.
 */
export function completeRound(g: Game, user?: { div: number; idx: number; result: MatchResult }): void {
  if (g.round >= ROUNDS) return;
  // Les tours de coupe en attente se jouent avant la journée de championnat.
  while (cupDue(g) || euroDue(g)) {
    if (cupDue(g)) completeCupRound(g);
    else completeEuroRound(g);
  }
  const pm = playerMap(g);
  const mine = userFixture(g)?.fixture ?? null;
  const top3Before = new Set(g.userClubId >= 0 ? standings(g, g.clubs[g.userClubId].division).slice(0, 3).map((r) => r.clubId) : []);
  let mineResult: MatchResult | null = null;
  const played = new Set<number>();
  const results: MatchResult[] = [];
  for (let d = 0; d < DIVISIONS; d++) {
    g.fixtures[d].forEach((f, idx) => {
      if (f.round !== g.round || f.hg !== null) return;
      const r = user && user.div === d && user.idx === idx ? user.result : simulate(buildMatch(g, d, idx), pm);
      if (f === mine) mineResult = r;
      applyResult(g, f, r, pm, played);
      results.push(r);
    });
  }
  // Les autres pays (voir countries.ts) jouent leur journée en même temps, d'un résultat calculé (voir `quickResult`).
  const xis = new Map<number, Player[]>();
  for (let slot = 1; slot < countriesOf(g).length && g.abroad; slot++) {
    for (let tier = 0; tier < DIVISIONS; tier++) {
      const code = divisionCode(slot, tier);
      fixturesOf(g, code).forEach((f, idx) => {
        if (f.round !== g.round || f.hg !== null) return;
        applyResult(g, f, quickResult(g, f, makeRng(hashSeed(matchSeed(g, code, idx), 41)), xis), pm, played);
      });
    }
  }
  // Les absences en cours raccourcissent, puis les cartons et blessures du jour sont enregistrés.
  serveAbsences(g, new Set(g.clubs.filter((c) => c.division < DIVISIONS || isAbroadDivision(c.division)).map((c) => c.id)));
  const notes = results.flatMap((r) => applyIncidents(g, r, pm));
  // Le match entame la fraîcheur de ceux qui l'ont joué, puis une semaine de repos passe pour tout le monde.
  for (const r of results) applyLoads(r, pm);
  recover(g, WEEK_REST);
  // Le match du club était-il à l'affiche (droits télé) ? D'après le classement d'avant la journée.
  const showcase = !!mine && g.userClubId >= 0 && onShowcase(g, mine, top3Before);
  afterRound(g, played, mine, (mineResult as MatchResult | null)?.ratings, showcase);
  notes.push(...scoutAfterRound(g));
  notes.push(...staffAfterRound(g));
  notes.push(...mercatoAfterRound(g));
  notes.push(...developmentAfterRound(g));
  // Un emplacement qui s'ouvre en cours de saison (stade agrandi) attire aussitôt des offres.
  if (refreshSponsors(g)) notes.push('Sponsors : de nouvelles offres t\'attendent (Gestion › Sponsors).');
  // Ce que le staff a fait aujourd'hui figure aussi dans le bilan de la journée.
  const staffNotes = notes.filter((n) => n.startsWith('Staff : ')).map((n) => n.slice('Staff : '.length));
  if (g.report && staffNotes.length > 0) g.report.staff = staffNotes;
  // mineResult est rempli dans la boucle : TypeScript ne le voit pas.
  const mr = mineResult as MatchResult | null;
  if (mine && mr) {
    recordTeamStats(g, mr, mine.home === g.userClubId ? 0 : 1);
    hooksAfterRound(g, mine, mr);
    const home = mine.home === g.userClubId;
    const [gf, ga] = home ? [mr.hg, mr.ag] : [mr.ag, mr.hg];
    const res = gf > ga ? 'win' : gf < ga ? 'loss' : 'draw';
    const div = g.clubs[g.userClubId].division;
    const position = standings(g, div).findIndex((r) => r.clubId === g.userClubId) + 1;
    notes.push(...boardAfterMatch(g, res, mine.home === g.rivalId || mine.away === g.rivalId, position));
    moraleAfterMatch(g, res, new Set(mr.played), mr.motm ?? null);
    // Le vestiaire : le temps passé ensemble, le résultat, les arrivées et les départs, l'humeur des cadres.
    notes.push(...dressingAfterMatch(g, res));
    notes.push(...playingTimeAfterMatch(g, new Set(mr.played)));
    const primes = payBonuses(g, mr, mine.home === g.userClubId ? 0 : 1);
    if (primes > 0 && g.report) g.report.primes = primes;
  }
  addNotes(g, notes);
  if (mine && mr) {
    const home = mine.home === g.userClubId;
    const [gf, ga] = home ? [mr.hg, mr.ag] : [mr.ag, mr.hg];
    const opp = g.clubs[home ? mine.away : mine.home];
    const position = standings(g, g.clubs[g.userClubId].division).findIndex((r) => r.clubId === g.userClubId) + 1;
    summarize(g, `Journée ${g.round + 1} : ${resultWord(gf, ga)} ${gf}-${ga} ${home ? 'contre' : 'chez'} ${opp.name} · ${position}${position === 1 ? 'er' : 'e'} du classement${roundMoney(g)}.`);
  }
  g.round++;
  // Avant le prochain match : les titulaires qui ont besoin de souffler.
  if (g.round < ROUNDS) {
    const fatigue = fatigueNote(g);
    if (fatigue) addNotes(g, [fatigue]);
  }
  if (g.round === WINTER_ROUND && g.userClubId >= 0) addNotes(g, [winterWarning(g), contractsReminder(g)].filter((x): x is string => !!x));
  if (g.round === WINTER_ROUND && g.userClubId >= 0 && g.clubs[g.userClubId].division === 0 && standings(g, 0)[0].clubId === g.userClubId) {
    const winter = topClubsRecruit(g, true);
    if (winter.length > 0) addNotes(g, [`Mercato d'hiver : pour te rattraper, ${winter.join(' et ')} recrutent une star.`]);
  }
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

const clampStat = (x: number): number => Math.max(5, Math.min(99, Math.round(x)));

/**
 * Un an de plus : les anciens déclinent puis prennent leur retraite.
 * Les jeunes, eux, progressent journée après journée (voir economy.ts).
 */
function agePlayers(g: Game, rng: Rng): Player[] {
  /** Les joueurs du club du joueur qui prennent leur retraite. */
  const retired: Player[] = [];
  const clubLevel = new Map<number, number>();
  for (const c of g.clubs) {
    const squad = squadOf(g, c.id);
    clubLevel.set(c.id, squad.reduce((s, p) => s + ovr(p), 0) / Math.max(1, squad.length));
  }

  g.players = g.players.map((p) => {
    const age = p.age + 1;
    if (age >= 35 || (age >= 33 && rnd(rng) < 0.35)) {
      // Départ à la retraite : un jeune du centre de formation prend sa place.
      if (p.clubId === g.userClubId) retired.push({ ...p, age });
      const club = g.clubs[p.clubId];
      const abroad = isAbroadDivision(club.division);
      const country = abroad ? COUNTRY[countriesOf(g)[slotOf(club.division)]] : null;
      const base = club.division === FOREIGN ? EURO_BASE : DIV_BASE[tierOf(club.division)] + (country?.strength ?? 0);
      const level = 0.5 * base + 0.5 * (clubLevel.get(club.id) ?? base);
      // Un étranger : un identifiant de la série des autres pays (voir world.ts), un nom de son pays.
      const id = abroad ? (g.nextAbroadId = (g.nextAbroadId ?? 0) + 1) - 1 : g.nextPlayerId++;
      const young = makePlayer(rng, id, p.clubId, p.pos, level + gauss(rng) * 3, rint(rng, 17, 19));
      if (club.division === FOREIGN) foreignize(rng, young);
      if (country) nameFor(rng, young, country);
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
      rsum: undefined,
      rn: undefined,
      motm: undefined,
      shots: undefined,
      xg: undefined,
      assists: undefined,
      saves: undefined,
      yellows: undefined,
      banned: undefined,
    };
  });
  return retired;
}

/** Clôt la saison : montées, descentes, vieillissement des joueurs, nouveau calendrier. */
/**
 * Quand le joueur domine la Division 1, les 3 meilleurs clubs adverses recrutent chacun 2 stars de son niveau,
 * à la place de leurs 2 titulaires les plus faibles. Renvoie leurs noms.
 */
/**
 * La riposte des grands clubs : quand tu es au niveau du meilleur rival de Division 1 (ou au-dessus), les meilleurs
 * clubs recrutent des stars de ton niveau à la place de leurs titulaires les plus faibles.
 * Entre deux saisons : 3 stars pour le premier, 2 pour les deux suivants. À la trêve, si tu mènes : 1 pour les deux premiers.
 */
export function topClubsRecruit(g: Game, winter = false): string[] {
  if (g.userClubId < 0 || g.clubs[g.userClubId].division !== 0) return [];
  const mine = clubLevel(g, g.userClubId);
  const others = g.clubs
    .filter((c) => c.division === 0 && c.id !== g.userClubId)
    .map((c) => ({ c, level: clubLevel(g, c.id) }))
    .sort((a, b) => b.level - a.level);
  if (others.length === 0 || others[0].level >= mine + 1) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, winter ? 2828 : 2727));
  const counts = winter ? [1, 1] : [3, 2, 2];
  return others.slice(0, counts.length).map(({ c }, rank) => {
    const slots = slotsOf(c.tactic.formation);
    const squad = squadOf(g, c.id).filter((p) => !p.loanOut);
    const byId = new Map(squad.map((p) => [p.id, p]));
    const weakest = autoLineup(squad, c.tactic.formation)
      .map((id, i) => ({ id, pos: slots[i], level: levelIn(byId.get(id)!, c.tactic.formation, i) }))
      .filter((x) => x.pos !== 'G')
      .sort((a, b) => a.level - b.level)
      .slice(0, counts[rank]);
    for (const w of weakest) {
      g.players = g.players.filter((p) => p.id !== w.id);
      const star = makePlayer(rng, g.nextPlayerId++, c.id, w.pos, mine - 1 + gauss(rng) * 1.5, rint(rng, 24, 29));
      star.investor = true;
      g.players.push(star);
      // Les stars sont payées par de nouveaux investisseurs, salaire compris : la caisse du club ne bouge pas (sinon il devrait les revendre aussitôt).
      logMove(g, star, ABROAD, c.id, valueOf(star));
    }
    return c.name;
  });
}

/**
 * Fin de saison. `newClubId` : le joueur accepte une des offres d'emploi (voir jobs.ts) et change de club.
 */
export function endSeason(g: Game, opts: { newClubId?: number } = {}): void {
  const tables = Array.from({ length: DIVISIONS }, (_, d) => standings(g, d));
  // Les cinq premiers de la Division 1 de chaque pays : ceux des autres pays que celui du joueur seront ses adversaires
  // en Coupe d'Europe (voir drawEuro) ; s'il change de pays, son ancien pays en fait partie.
  const topByCountry = new Map(g.abroad ? countriesOf(g).map((c, slot) => [c, standings(g, divisionCode(slot, 0)).slice(0, 5).map((r) => r.clubId)] as const) : []);
  const outcome = g.userClubId >= 0 ? seasonOutcome(g) : null;
  // Les 2 premiers de Division 1 jouent la Coupe d'Europe : y compris le nouveau club du joueur s'il en change.
  const euroClubs = new Set(tables[0].slice(0, EURO_SPOTS).map((r) => r.clubId));
  let qualified = !!outcome && euroClubs.has(g.userClubId);
  if (g.userClubId >= 0) tell(g, ...endLoans(g));
  let accepted = outcome && opts.newClubId !== undefined ? [...jobOffers(g), firedOffer(g)].find((o) => o?.clubId === opts.newClubId) : undefined;
  const verdict = outcome ? boardVerdict(g, outcome.outcome) : null;
  if (outcome) tell(g, ...checkPromises(g));
  if (verdict?.fired) {
    // Licencié : impossible de rester, ni de partir vers un club plus ambitieux.
    if (!accepted || accepted.kind === 'ambition') accepted = firedOffer(g);
    tell(g, `La direction te remercie (confiance ${verdict.trust}/100).${accepted ? ` Tu rebondis à ${g.clubs[accepted.clubId].name}.` : ''}`);
  } else if (verdict) g.board = { ...(g.board ?? {}), trust: nextSeasonTrust(verdict.trust) };
  let objectives = { met: 0, total: 0, text: '' };
  if (outcome) {
    if (verdict?.fired) outcome.fired = true;
    // La cérémonie de fin de saison : le joueur de la saison entre dans l'histoire du club.
    const best = playerOfSeason(g);
    if (best) outcome.best = best;
    const prizes = awardsNote(g);
    if (prizes) tell(g, prizes);
    // Les prix de la division : tes joueurs face à ceux des autres clubs.
    const honours = settleDivisionAwards(g);
    if (honours.note) tell(g, honours.note);
    if (honours.divisionBest) outcome.divisionBest = honours.divisionBest;
    if (honours.inEleven > 0) outcome.inEleven = honours.inEleven;
    g.history.push(outcome);
    // Les actualités : les champions des autres divisions et le vainqueur de la coupe.
    tables.forEach((table, d) => {
      if (table[0] && table[0].clubId !== g.userClubId) note(g, `Actualité : ${g.clubs[table[0].clubId].name} est champion de ${leagueName(g, d)}.`);
    });
    if (g.cup.winner !== null && g.cup.winner !== g.userClubId) note(g, `Actualité : ${g.clubs[g.cup.winner].name} remporte la Coupe.`);
    // Les primes d'objectifs comptent avant la vérification de la caisse en fin de saison.
    objectives = settleObjectives(g);
    // Les primes des sponsors comptent, elles aussi, avant la vérification de la caisse.
    tell(g, ...settleSponsors(g));
    seasonMoney(g, outcome.position);
    tell(g, objectives.text);
    // Fin des contrats du club que le joueur quitte : sans objet s'il change de club.
    if (!accepted) tell(g, ...endContracts(g));
  }

  tables.forEach((table, d) => {
    if (d > 0) table.slice(0, MOVES).forEach((r) => (g.clubs[r.clubId].division = d - 1));
    if (d < DIVISIONS - 1) table.slice(-MOVES).forEach((r) => (g.clubs[r.clubId].division = d + 1));
  });
  // Les autres pays (voir countries.ts) ont leurs montées et leurs descentes.
  for (let slot = 1; slot < countriesOf(g).length && g.abroad; slot++) {
    const abroadTables = Array.from({ length: DIVISIONS }, (_, tier) => standings(g, divisionCode(slot, tier)));
    abroadTables.forEach((table, tier) => {
      if (tier > 0) table.slice(0, MOVES).forEach((r) => (g.clubs[r.clubId].division = divisionCode(slot, tier - 1)));
      if (tier < DIVISIONS - 1) table.slice(-MOVES).forEach((r) => (g.clubs[r.clubId].division = divisionCode(slot, tier + 1)));
    });
  }

  const retired = agePlayers(g, makeRng(hashSeed(g.seed, g.season, 991)));
  // L'intersaison remet tout le monde sur pied, et la forme repart de zéro.
  for (const p of g.players) {
    delete p.fresh;
    resetForm(p);
    // Les demandes de temps de jeu ou de départ ne survivent pas à l'intersaison.
    delete p.benched;
    delete p.wantsTime;
    delete p.wantsOut;
  }
  if (accepted) {
    // Un club d'un autre pays : ce pays devient celui du joueur (voir countries.ts), avant de prendre les rênes.
    const abroad = isAbroadDivision(g.clubs[accepted.clubId].division);
    if (abroad) moveHome(g, slotOf(g.clubs[accepted.clubId].division));
    tell(g, switchClub(g, accepted.clubId));
    qualified = abroad ? (topByCountry.get(countriesOf(g)[0]) ?? []).slice(0, 2).includes(g.userClubId) : euroClubs.has(g.userClubId);
  }
  // Un jeune qui remplace un retraité signe son premier contrat.
  if (g.userClubId >= 0) fillContracts(g);
  // Recettes des clubs de l'ordinateur selon leur place de la saison qui se termine.
  const places = new Map<number, { division: number; position: number }>();
  tables.forEach((table, d) => table.forEach((r, i) => places.set(r.clubId, { division: d, position: i + 1 })));
  mercatoSeasonEnd(g, places);
  if (outcome) {
    hooksSeasonEnd(g, outcome, { qualified, objectivesMet: objectives.met, objectivesTotal: objectives.total, switched: !!accepted });
  }

  // Le bilan du staff de la saison qui se termine.
  const review = staffReview(g);
  if (review) tell(g, review);
  g.season++;
  g.round = 0;
  g.fixtures = makeFixtures(g.clubs, g.seed, g.season);
  // Les calendriers des autres pays pour la nouvelle saison (une partie d'avant eux les reçoit dans le jeu, voir store.ts).
  if (g.abroad) g.abroad = g.abroad.map((_, k) => ({ fixtures: leagueFixtures(g.clubs, g.seed, g.season, k + 1) }));
  if (g.userClubId >= 0) {
    drawCup(g);
    if (qualified) {
      drawEuro(g, [...topByCountry.entries()].filter(([c]) => c !== countriesOf(g)[0]).flatMap(([, ids]) => ids));
      tell(g, "Tu es qualifié pour la Coupe d'Europe : 15 grands clubs étrangers t'attendent !");
    } else g.euro = emptyEuro();
    const recruits = topClubsRecruit(g);
    if (recruits.length > 0) {
      tell(g, `Pour te détrôner, ${recruits.join(', ')} ont recruté des stars.`);
    }
  }
  seasonIntake(g);
  // Un ancien du club qui raccroche se propose pour le staff (les légendes ne suivent pas l'entraîneur qui change de club).
  for (const p of retired) {
    const note = legendCandidate(g, p, g.legends.find((l) => l.id === p.id)?.apps ?? 0);
    if (note) tell(g, note);
  }
  if (g.userClubId >= 0) g.objectives = makeObjectives(g);
  // Nouvelle saison : des offres pour les emplacements sans contrat (une fois les objectifs connus : les primes en dépendent).
  if (refreshSponsors(g)) tell(g, 'Sponsors : de nouvelles offres t\'attendent (Gestion › Sponsors).');
  // La valeur du club au départ de la saison : le repère de ce que tu vas construire.
  markValue(g);
  // La direction fixe le budget de salaires de la nouvelle saison.
  if (g.userClubId >= 0) tell(g, budgetNote(g));
  // Le vestiaire : un nouveau club repart de zéro ; sinon, la cohésion se garde en partie.
  if (accepted) g.dressing = undefined;
  else dressingSeasonEnd(g);
}
