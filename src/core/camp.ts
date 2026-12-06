// Les stages : la présaison (6 séances avant la première journée) et, si le club part au soleil pendant la trêve
// hivernale, un stage de 4 séances. À la différence du programme de la semaine (training.ts), qui tourne tout seul, les
// séances d'un stage se jouent une à une, à la Top Eleven : on choisit l'exercice, puis on voit ce que chacun y a gagné
// (jauge de progression, note détaillée travaillée) et ce qu'il y a laissé (fraîcheur), le joueur qui s'est distingué et,
// parfois, un blessé.
//
// Une séance :
// - remplit la jauge de progression de ceux qui la suivent, d'une part de journée selon l'exercice (le travail de fond
//   le plus, la récupération rien) ; un joueur tiré au sort, « le joueur de la séance », en prend deux fois plus ;
// - spécialise leurs notes détaillées, comme une séance de la semaine en plus fort (une fois et demie), à somme nulle ;
//   les gardiens, pendant un exercice de joueurs de champ, travaillent réflexes et sorties ;
// - entame leur fraîcheur selon sa charge (la récupération en rend un tiers de ce qui manque) ;
// - fait courir un petit risque de blessure aux séances chargées (physique, puissance, match amical), plus grand pour un
//   joueur déjà entamé, réduit par le centre médical et le kiné.
// Les matchs amicaux préparent le premier match après le stage (+2 % au collectif chacun, jusqu'à +4 %).
//
// À la fin du stage, une semaine de repos (comme entre deux journées) rend une partie de la fraîcheur perdue, et le
// bilan part dans les messages. L'adjoint peut finir le stage à ta place ; il le fait de lui-même si le match commence.

import { detailsOf, familiesOf, FAMILY_OF, type DetailKey } from './attributes';
import { growthFactor, hiddenOf, knows, tell as learnHidden } from './character';
import { careInMatch, medicalInMatch, recoveryBoost } from './economy';
import { freshOf, MATCH_COST, matchLoad, rest, tire, WEEK_REST } from './fresh';
import { shiftCohesion } from './dressing';
import { adjointEvent, drawCampEvent, eventsNote, type CampEvent } from './campEvents';
import { tell } from './inbox';
import { trainingBonus } from './staff';
import { clubLevel, userSquad } from './league';
import { baseRate, coachShare, progressInCamp } from './progress';
import { hashSeed, makeRng, pick, rnd, weighted, type Rng } from './rng';
import { learn, learnRate, SESSIONS, type SessionKey } from './training';
import type { Game, Player, StatKey } from './types';
import { addBoost, plural, round1 } from './util';
import { fanFactor, fmtMoney, scale, trainingBoost } from './values';

export type CampKind = 'presaison' | 'treve';
export type CampDrill = 'collectif' | 'finition' | 'passes' | 'technique' | 'defense' | 'physique' | 'puissance' | 'mental' | 'amical' | 'repos';

export interface CampDrillInfo {
  label: string;
  /** Ce qu'il fait, en une phrase. */
  text: string;
  /** Sa charge : ce qu'il coûte en fraîcheur (0 à 2) ; au-delà de 1, un petit risque de blessure. */
  load: number;
  /** Ce qu'il remplit de la jauge de progression, en journées pleines (une journée : 33 points pour un jeune). */
  days: number;
  /** Les notes détaillées travaillées. */
  details?: DetailKey[];
  /** Qui le suit : les joueurs de champ (les gardiens font alors leur travail à part), ou tout le monde. */
  who: 'field' | 'all';
  /** Son rangement à l'écran. */
  group: 'fond' | 'specialite' | 'repos';
}

/** Un exercice repris du programme de la semaine : mêmes notes, même charge. */
const fromSession = (k: SessionKey, days: number): CampDrillInfo => {
  const s = SESSIONS[k];
  return { label: s.label, text: s.text, load: s.load, days, details: s.details, who: s.who === 'all' ? 'all' : 'field', group: 'specialite' };
};

export const CAMP_DRILLS: Record<CampDrill, CampDrillInfo> = {
  collectif: { label: 'Travail de fond', text: 'Un peu de tout, en grand groupe : la plus grosse part de progression, sans spécialiser personne.', load: 1, days: 0.8, who: 'all', group: 'fond' },
  amical: {
    label: 'Match amical',
    text: 'Choisis l’affiche : une recette, des supporters, et la mise en place du premier match (+2 % au collectif, jusqu’à +4 %).',
    load: 1.5, days: 0.5, who: 'all', group: 'fond',
  },
  finition: fromSession('finition', 0.5),
  passes: fromSession('passes', 0.5),
  technique: fromSession('technique', 0.5),
  defense: fromSession('defense', 0.5),
  physique: fromSession('physique', 0.6),
  puissance: fromSession('puissance', 0.6),
  mental: fromSession('mental', 0.4),
  repos: { label: 'Récupération', text: 'Piscine et soins : chacun regagne un tiers de la fraîcheur qui lui manque. Pas de progrès.', load: 0, days: 0, who: 'all', group: 'repos' },
};
export const CAMP_DRILL_KEYS = Object.keys(CAMP_DRILLS) as CampDrill[];

/** Le nombre de séances de chaque stage. */
export const CAMP_TOTAL: Record<CampKind, number> = { presaison: 6, treve: 4 };
export const CAMP_TITLE: Record<CampKind, string> = { presaison: 'Stage de présaison', treve: 'Stage de la trêve' };
/**
 * Le stage de présaison fait beaucoup progresser : chaque séance y vaut trois fois une séance de la trêve (jauge de
 * progression et notes détaillées). Six séances de présaison valent ainsi à peu près une demi-saison d'entraînement.
 */
export const CAMP_GROWTH: Record<CampKind, number> = { presaison: 3, treve: 1 };
/** Points de fraîcheur qu'une séance de charge 1 coûte à un joueur de champ au physique moyen. */
export const CAMP_FRESH = 6;
/** La récupération : la part de la fraîcheur manquante qu'elle rend. */
export const CAMP_REST = 0.35;
/** Les notes détaillées : une séance de stage vaut une fois et demie une séance de la semaine. */
export const CAMP_DRILL = 1.5;
/** Le risque de blessure par point de charge au-delà de 1, pour un joueur frais. */
export const CAMP_INJURY = 0.006;
/** Un match amical : +2 % au collectif du premier match ; deux au plus comptent. */
export const AMICAL_BOOST = 0.02;
export const AMICAL_MAX = 2;
/** Le travail des gardiens pendant un exercice de joueurs de champ. */
const KEEPER_WORK: DetailKey[] = ['ref', 'sor'];
/** Les absences d'une blessure de stage, en journées : courtes, le plus souvent. */
const HURT_LENGTH = [1, 2, 3];
const HURT_ODDS = [60, 30, 10];
const SALT = 7717;

/** Ce que l'adjoint fait faire quand on lui laisse le stage : du fond, du physique, un amical, et du repos si besoin. */
const ADJOINT_PLAN: Record<CampKind, CampDrill[]> = {
  presaison: ['physique', 'collectif', 'technique', 'defense', 'collectif', 'amical'],
  treve: ['collectif', 'finition', 'amical', 'collectif'],
};
/** Sous cette fraîcheur moyenne, l'adjoint fait souffler l'équipe. */
const ADJOINT_REST = 72;

/** Une ligne du compte rendu d'une séance : un joueur, ce qu'il a gagné et laissé. */
export interface CampRow {
  id: number;
  /** Points de jauge gagnés. */
  gauge: number;
  /** La jauge après la séance (0 à 100), pour la remplir à l'écran. */
  prog?: number;
  /** Les points de note gagnés (jauge pleine). */
  points?: StatKey[];
  /** La note détaillée travaillée, et ce qu'elle a pris. */
  dk?: DetailKey;
  dv?: number;
  /** Fraîcheur après la séance, et ce qu'elle a bougé. */
  fresh: number;
  dfresh: number;
}

export interface CampReport {
  drill: CampDrill;
  rows: CampRow[];
  /** Le match amical joué pendant la séance. */
  friendly?: CampFriendly;
  /** Le joueur de la séance : deux fois plus de progrès. */
  star?: number;
  hurt?: { id: number; out: number }[];
}

export interface Camp {
  kind: CampKind;
  total: number;
  /** Les séances jouées, dans l'ordre. */
  done: CampDrill[];
  /** Le compte rendu de la dernière séance, pour l'écran. */
  last?: CampReport;
  /** Les points de note gagnés et les blessés, depuis le début du stage. */
  points: number;
  hurt: number;
  /** Ce que chacun a gagné depuis le début du stage (jauge et points de note), pour le podium. */
  gains?: Record<number, CampGain>;
  /** Combien de fois chacun a été le joueur de la séance. */
  stars?: Record<number, number>;
  /** La jauge qu'autant de séances de fond auraient rapportée (voir campYield), comptée avant chaque séance. */
  room?: number;
  /** Où se passe le stage (présaison) : à choisir avant la première séance ; « au club » pour un stage d'avant ce choix. */
  dest?: CampDest;
  /** Les matchs amicaux joués, dans l'ordre. */
  friendlies?: CampFriendly[];
  /** Les tests physiques du premier jour, une fois passés. */
  tests?: CampTests;
  /** Les joueurs invités à l'essai (présaison) : on découvre leur niveau au fil des séances, et on peut les signer. */
  trials?: Trial[];
  /** L'imprévu à trancher avant la séance suivante (voir campEvents.ts). */
  event?: CampEvent;
  /** Le dernier imprévu tranché, montré jusqu'à la séance suivante. */
  lastEvent?: CampEvent;
  /** Les imprévus tranchés, dans l'ordre. */
  events?: CampEvent[];
}

// ---------- Les tests physiques du premier jour ----------

export interface CampTestRow {
  id: number;
  /** Le 30 mètres, en secondes ; la VMA, en km/h ; le développé couché, en kg. */
  sprint: number;
  vma: number;
  force: number;
}
export interface CampTests {
  rows: CampTestRow[];
  /** Les joueurs dont le club vient d'apprendre la robustesse. */
  learned: number[];
}
export type CampTestKey = 'sprint' | 'vma' | 'force';
/** Les mesures, tirées des notes détaillées (vitesse, endurance, force) : 3,70 à 4,60 s, 14 à 21 km/h, 50 à 130 kg. */
export const testOf = (p: Player): Omit<CampTestRow, 'id'> => {
  const d = detailsOf(p);
  return {
    sprint: Math.round((4.6 - ((d.vit - 1) / 98) * 0.9) * 100) / 100,
    vma: Math.round((14 + (d.end / 99) * 7) * 10) / 10,
    force: Math.round((50 + d.for * 0.8) / 2.5) * 2.5,
  };
};
/** Le meilleur de chaque test : le plus rapide au sprint, le plus haut ailleurs. */
export const TEST_BEST: Record<CampTestKey, 'low' | 'high'> = { sprint: 'low', vma: 'high', force: 'high' };

/** Peut-on passer les tests ? Une fois par stage de présaison, avant la première séance (la destination choisie). */
export const canTest = (camp: Camp): boolean => camp.kind === 'presaison' && !camp.tests && camp.done.length === 0 && camp.dest !== undefined;

/**
 * Les tests physiques du premier jour : chacun court, saute, soulève ; le bilan médical qui va avec apprend au club la
 * robustesse de chacun (« fragile », « jamais blessé »). Les joueurs à l'essai les passent aussi : on en sait un peu
 * plus sur eux (une séance de plus, voir trialEstimate).
 */
export function runCampTests(g: Game): CampTests | null {
  const camp = g.camp;
  if (!camp || !canTest(camp)) return null;
  const squad = userSquad(g);
  const learned: number[] = [];
  for (const p of squad) {
    if (!knows(p, 'rob')) {
      learnHidden(p, 'rob');
      learned.push(p.id);
    }
  }
  const rows = [...squad, ...(camp.trials ?? []).map((t) => t.player)].map((p) => ({ id: p.id, ...testOf(p) }));
  for (const t of camp.trials ?? []) t.seen++;
  camp.tests = { rows, learned };
  return camp.tests;
}

/** Les plus fragiles de l'effectif, révélés par les tests (robustesse 1 ou 2). */
export const fragileOf = (g: Game, tests: CampTests): Player[] =>
  userSquad(g).filter((p) => tests.learned.includes(p.id) && hiddenOf(p).rob <= 2);

// ---------- Les joueurs à l'essai ----------

export interface Trial {
  player: Player;
  /** Les séances (et tests) suivies : plus on l'a vu, mieux on connaît son niveau. */
  seen: number;
  /** Signé ou renvoyé. */
  signed?: boolean;
  gone?: boolean;
}
/** Ce qu'on croit de son niveau et de son potentiel : une fourchette qui se resserre à chaque séance. */
export interface TrialGuess {
  lo: number;
  hi: number;
  potLo: number;
  potHi: number;
  /** De 0 (rien vu) à 1 (on sait tout). */
  known: number;
}
/** Il faut le voir quatre fois (séances ou tests) pour connaître son niveau, six pour son potentiel. */
export const TRIAL_SEEN_LEVEL = 4;
export const TRIAL_SEEN_POT = 6;

export function trialEstimate(t: Trial, level: number): TrialGuess {
  const p = t.player;
  // Un biais tiré de son identifiant : la fourchette n'est pas centrée sur la vérité.
  const bias = (rnd(makeRng(hashSeed(p.id, SALT + 5))) * 2 - 1) * 0.8;
  const range = (truth: number, width: number, seen: number, need: number): [number, number] => {
    const half = width * Math.max(0, 1 - seen / need);
    const mid = truth + bias * half;
    return [Math.min(truth, Math.round(mid - half)), Math.max(truth, Math.round(mid + half))];
  };
  const [lo, hi] = range(level, 8, t.seen, TRIAL_SEEN_LEVEL);
  const [potLo, potHi] = range(p.pot, 12, t.seen, TRIAL_SEEN_POT);
  return { lo, hi, potLo: Math.max(potLo, lo), potHi: Math.max(potHi, hi), known: Math.min(1, t.seen / TRIAL_SEEN_POT) };
}

// ---------- La destination ----------

export type CampDest = 'club' | 'montagne' | 'mer';
export interface CampDestInfo {
  label: string;
  /** Ce qu'elle change, en une phrase. */
  text: string;
  /** Son prix, en k€ à l'échelle de la Division 4 (×6 en Division 1, comme le stage au soleil). */
  cost: number;
  /** Ce qu'elle fait aux séances : progrès, fatigue, et ce que rend la récupération. */
  growth: number;
  fatigue: number;
  rest: number;
  /** La cohésion du vestiaire gagnée en arrivant. */
  cohesion: number;
}
export const CAMP_DESTS: Record<CampDest, CampDestInfo> = {
  club: { label: 'Au centre du club', text: 'À la maison, sans frais.', cost: 0, growth: 1, fatigue: 1, rest: 1, cohesion: 0 },
  montagne: { label: 'En altitude', text: 'Progrès +20 % à chaque séance ; l’air rare fatigue un peu plus (+10 %).', cost: 12, growth: 1.2, fatigue: 1.1, rest: 1, cohesion: 0 },
  mer: { label: 'Au bord de la mer', text: 'Séances moins fatigantes (−15 %), récupération bien meilleure, et le groupe se soude.', cost: 8, growth: 1, fatigue: 0.85, rest: 1.6, cohesion: 4 },
};
export const CAMP_DEST_KEYS = Object.keys(CAMP_DESTS) as CampDest[];
export const destCost = (g: Game, d: CampDest): number => Math.round(CAMP_DESTS[d].cost * scale(g));
/** Où se passe le stage : la trêve est au soleil (son prix est déjà payé), un vieux stage au club. */
export const destOf = (camp: Camp): CampDest => camp.dest ?? 'club';
/** Le stage attend-il qu'on choisisse sa destination ? (présaison, avant la première séance) */
export const needsDest = (camp: Camp): boolean => camp.kind === 'presaison' && camp.dest === undefined && camp.done.length === 0;

/** Pourquoi on ne peut pas partir là (null si on peut). */
export function destRefusal(g: Game, d: CampDest): string | null {
  const camp = g.camp;
  if (!camp || !needsDest(camp)) return 'la destination est déjà choisie';
  if (!CAMP_DESTS[d]) return 'destination inconnue';
  if (g.cash < destCost(g, d)) return 'ta caisse ne suffit pas';
  return null;
}

/** Part pour cette destination : on paie, et le groupe se soude au bord de la mer. */
export function chooseDest(g: Game, d: CampDest): boolean {
  if (destRefusal(g, d)) return false;
  const camp = g.camp!;
  const info = CAMP_DESTS[d];
  g.cash = round1(g.cash - destCost(g, d));
  camp.dest = d;
  if (info.cohesion) shiftCohesion(g, info.cohesion, `Stage ${info.label.toLowerCase()}`);
  return true;
}

// ---------- Les matchs amicaux ----------

/** Trois affiches pour chaque match amical : le club du coin, un club de ton niveau, un grand club. */
export type FriendlyTier = 'local' | 'egal' | 'grand';
export const FRIENDLY_TIERS: FriendlyTier[] = ['local', 'egal', 'grand'];
export const FRIENDLY_LABEL: Record<FriendlyTier, string> = { local: 'Le club du coin', egal: 'Un club de ton niveau', grand: 'Le grand match' };
/** La recette (k€ à l'échelle de la Division 4, selon les supporters) et les supporters gagnés, selon l'affiche. */
const FRIENDLY_GATE: Record<FriendlyTier, number> = { local: 2, egal: 4, grand: 10 };
const FRIENDLY_FANS: Record<FriendlyTier, number> = { local: 0, egal: 1, grand: 3 };
/** Battre un grand club enflamme les supporters ; une victoire soude le groupe, une lourde défaite le secoue. */
const BIG_WIN_FANS = 3;
const WIN_COHESION = 1.5;
const ROUT_COHESION = -1.5;

export interface FriendlyOffer {
  tier: FriendlyTier;
  opp: number;
  /** Le niveau de son onze, et la recette et les supporters promis. */
  level: number;
  gate: number;
  fans: number;
}

export interface CampFriendly {
  tier: FriendlyTier;
  opp: number;
  gf: number;
  ga: number;
  gate: number;
  fans: number;
}

/** Les clubs d'une division (sans le sien). */
const clubsIn = (g: Game, div: number): number[] => g.clubs.filter((c) => c.division === div && c.id !== g.userClubId).map((c) => c.id);

/**
 * Les trois affiches du prochain match amical, toujours les mêmes pour cette séance : le club du coin (la division du
 * dessous, ou l'un des quatre plus faibles de la tienne en dernière division), un club de ta division, et un grand club (un club de première division d'un autre
 * pays, sinon de la tienne). Un club déjà affronté pendant le stage n'est pas repris.
 */
export function friendlyOffers(g: Game): FriendlyOffer[] {
  const camp = g.camp;
  if (!camp || g.userClubId < 0) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, camp.done.length, SALT + 2));
  const div = g.clubs[g.userClubId].division;
  const played = new Set((camp.friendlies ?? []).map((f) => f.opp));
  const foreignTop = g.clubs.filter((c) => c.division >= 10 && c.division % 10 === 0).map((c) => c.id);
  // En dernière division, le club du coin est l'un des quatre plus faibles de la division.
  const weakest = (ids: number[]): number[] =>
    ids
      .map((id) => ({ id, l: clubLevel(g, id) }))
      .sort((a, b) => a.l - b.l || a.id - b.id)
      .slice(0, 4)
      .map((x) => x.id);
  const pools: Record<FriendlyTier, number[]> = {
    local: div % 10 < 3 ? clubsIn(g, div + 1) : weakest(clubsIn(g, div)),
    egal: clubsIn(g, div),
    grand: foreignTop.length > 0 ? foreignTop : clubsIn(g, div - (div % 10)),
  };
  const used = new Set<number>();
  const S = scale(g);
  const fans = fanFactor(g);
  return FRIENDLY_TIERS.flatMap((tier) => {
    const pool = pools[tier].filter((id) => !played.has(id) && !used.has(id));
    if (pool.length === 0) return [];
    const opp = pick(rng, pool);
    used.add(opp);
    return [{ tier, opp, level: Math.round(clubLevel(g, opp)), gate: Math.round(FRIENDLY_GATE[tier] * S * fans), fans: FRIENDLY_FANS[tier] }];
  });
}

/** Un tirage de Poisson (le nombre de buts d'une équipe). */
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
 * Joue le match amical contre l'affiche choisie, d'un coup (comme les matchs étrangers) : les buts suivent l'écart de
 * niveau des deux onze, à domicile. La recette et les supporters tombent ; une victoire soude le groupe, battre un grand
 * club enflamme les supporters, une défaite de trois buts ou plus secoue le vestiaire.
 */
function playFriendly(g: Game, offer: FriendlyOffer): CampFriendly {
  const camp = g.camp!;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, camp.done.length, SALT + 3));
  const gap = clubLevel(g, g.userClubId) - offer.level;
  const gf = poisson(rng, 1.2 * Math.exp(0.06 * gap + 0.08));
  const ga = poisson(rng, 1.0 * Math.exp(-0.06 * gap));
  let fans = offer.fans;
  if (gf > ga && offer.tier === 'grand') fans += BIG_WIN_FANS;
  g.cash = round1(g.cash + offer.gate);
  g.fans = Math.max(0, Math.min(100, Math.round(g.fans + fans)));
  const name = g.clubs[offer.opp].name;
  if (gf > ga) shiftCohesion(g, WIN_COHESION, `Victoire en amical contre ${name}`);
  else if (ga - gf >= 3) shiftCohesion(g, ROUT_COHESION, `Lourde défaite en amical contre ${name}`);
  const f: CampFriendly = { tier: offer.tier, opp: offer.opp, gf, ga, gate: offer.gate, fans };
  (camp.friendlies ??= []).push(f);
  return f;
}

export interface CampGain {
  gauge: number;
  points: number;
}

export const newCamp = (kind: CampKind): Camp => ({ kind, total: CAMP_TOTAL[kind], done: [], points: 0, hurt: 0 });
export const campLeft = (c: Camp): number => Math.max(0, c.total - c.done.length);

/** Les joueurs qui suivent le stage : tout l'effectif, sauf les blessés. */
const trainees = (g: Game): Player[] => userSquad(g).filter((p) => !p.out);

/** La fraîcheur moyenne de ceux qui suivent le stage. */
export function campFreshness(g: Game): number {
  const squad = trainees(g);
  return squad.length === 0 ? 100 : Math.round(squad.reduce((s, p) => s + freshOf(p), 0) / squad.length);
}

/** Le risque de blessure d'un joueur dans cet exercice (0 pour les séances légères). */
export function campRisk(g: Game, p: Player, drill: CampDrill): number {
  const load = CAMP_DRILLS[drill].load;
  if (load <= 1) return 0;
  return CAMP_INJURY * (load - 1) * careInMatch(g).risk * medicalInMatch(g).risk * (1 + (100 - freshOf(p)) / 60);
}

/** Joue la séance suivante du stage avec cet exercice, et en rend le compte rendu (null s'il n'y a pas de séance à jouer). */
export function playCampSession(g: Game, drill: CampDrill, tier: FriendlyTier = 'egal'): CampReport | null {
  const camp = g.camp;
  const d = CAMP_DRILLS[drill];
  if (!camp || !d || campLeft(camp) === 0 || g.userClubId < 0) return null;
  // Un stage de présaison sans destination choisie se passe au club (l'adjoint, ou une vieille partie).
  if (needsDest(camp)) camp.dest = 'club';
  // Un imprévu pas encore tranché : l'adjoint s'en charge.
  adjointEvent(g);
  delete camp.lastEvent;
  const dest = CAMP_DESTS[destOf(camp)];
  // Le match amical, d'abord : l'affiche choisie, ou la plus proche si elle manque.
  let friendly: CampFriendly | undefined;
  if (drill === 'amical') {
    const offers = friendlyOffers(g);
    const offer = offers.find((o) => o.tier === tier) ?? offers.find((o) => o.tier === 'egal') ?? offers[0];
    if (offer) friendly = playFriendly(g, offer);
  }
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, camp.done.length, SALT));
  const squad = trainees(g);
  const boost = trainingBoost(g);
  const recovery = recoveryBoost(g);
  // Le joueur de la séance, parmi ceux qui progressent encore.
  const keen = d.days > 0 ? squad.filter((p) => baseRate(p) > 0) : [];
  const star = keen.length > 0 ? pick(rng, keen).id : undefined;
  const rows: CampRow[] = [];
  const hurt: { id: number; out: number }[] = [];
  const bonus = trainingBonus(g);
  camp.room = round1(
    (camp.room ?? 0) +
      squad.reduce((s, p) => s + baseRate(p) * boost * growthFactor(p) * (1 + coachShare(g, p, bonus)), 0) * CAMP_DRILLS.collectif.days * CAMP_GROWTH[camp.kind],
  );
  for (const p of squad) {
    const before = freshOf(p);
    const row: CampRow = { id: p.id, gauge: 0, fresh: before, dfresh: 0 };
    if (drill === 'repos') {
      rest(p, Math.min(0.9, CAMP_REST * dest.rest), recovery);
    } else {
      // Les notes détaillées : l'exercice, ou le travail des gardiens pendant un exercice de joueurs de champ.
      const keys = p.pos === 'G' && d.who === 'field' ? KEEPER_WORK : d.details;
      if (keys) {
        const fams = familiesOf(p);
        const dk = keys.find((k) => fams[FAMILY_OF[k]].includes(k));
        const was = dk ? (p.drill?.[dk] ?? 0) : 0;
        learn(p, keys, learnRate(p) * boost * growthFactor(p) * CAMP_DRILL * CAMP_GROWTH[camp.kind] * dest.growth);
        if (dk) {
          row.dk = dk;
          row.dv = Math.round(((p.drill?.[dk] ?? 0) - was) * 100) / 100;
        }
      }
      // La jauge de progression.
      const res = progressInCamp(g, p, d.days * (p.id === star ? 2 : 1) * CAMP_GROWTH[camp.kind] * dest.growth, rng);
      row.gauge = res.gauge;
      if (res.gains.length > 0) row.points = res.gains.map((x) => x.stat);
      // La fraîcheur : la charge, pesée comme un match (un bon physique encaisse mieux, un gardien court peu).
      tire(p, (CAMP_FRESH * d.load * dest.fatigue * matchLoad(90, p.phy, p.pos === 'G')) / MATCH_COST);
      // Le risque, pour les séances chargées.
      const risk = campRisk(g, p, drill);
      if (risk > 0 && rnd(rng) < risk) {
        const out = HURT_LENGTH[weighted(rng, HURT_ODDS)];
        p.out = Math.max(p.out ?? 0, out);
        hurt.push({ id: p.id, out });
      }
    }
    row.fresh = freshOf(p);
    row.dfresh = round1(row.fresh - before);
    if (drill !== 'repos') row.prog = Math.round(p.prog ?? 0);
    rows.push(row);
    if (row.gauge > 0) {
      const sum = ((camp.gains ??= {})[p.id] ??= { gauge: 0, points: 0 });
      sum.gauge = round1(sum.gauge + row.gauge);
      sum.points += row.points?.length ?? 0;
    }
  }
  if (star !== undefined) (camp.stars ??= {})[star] = (camp.stars?.[star] ?? 0) + 1;
  // Les joueurs à l'essai suivent la séance : on les connaît un peu mieux (sauf pendant la récupération).
  if (drill !== 'repos') for (const t of camp.trials ?? []) if (!t.signed && !t.gone) t.seen++;
  const report: CampReport = { drill, rows };
  if (friendly) report.friendly = friendly;
  if (star !== undefined) report.star = star;
  if (hurt.length > 0) report.hurt = hurt;
  camp.done.push(drill);
  camp.last = report;
  camp.points += rows.reduce((s, r) => s + (r.points?.length ?? 0), 0);
  camp.hurt += hurt.length;
  drawCampEvent(g, camp);
  return report;
}

/** Le podium du stage : les trois qui ont le plus progressé (points de note, puis jauge), avec ce qu'ils ont gagné. */
export function campPodium(g: Game, camp: Camp): { p: Player; gain: CampGain }[] {
  const byId = new Map(userSquad(g).map((p) => [p.id, p]));
  return Object.entries(camp.gains ?? {})
    .map(([id, gain]) => ({ p: byId.get(Number(id)), gain }))
    .filter((x): x is { p: Player; gain: CampGain } => x.p !== undefined)
    .sort((a, b) => b.gain.points - a.gain.points || b.gain.gauge - a.gain.gauge || a.p.id - b.p.id)
    .slice(0, 3);
}

/**
 * Ce que le stage a rapporté, rapporté à ce que l'effectif pouvait en tirer : la jauge gagnée par tous, divisée par
 * celle d'autant de séances de travail de fond (préparateurs compris, sans le joueur de la séance). Une récupération
 * compte comme une séance qui ne rapporte rien : c'est son prix. Un stage tout en fond dépasse 1.
 */
export function campYield(camp: Camp): number {
  const room = camp.room ?? 0;
  if (room <= 0) return 0;
  return Object.values(camp.gains ?? {}).reduce((s, x) => s + x.gauge, 0) / room;
}

export type CampGoalKey = 'progres' | 'forme' | 'variete';
export interface CampGoal {
  key: CampGoalKey;
  /** Où il en est, de 0 à 1 (1 : atteint). */
  value: number;
  done: boolean;
}
/** Les trois objectifs du stage, une étoile chacun : beaucoup de progrès, une équipe fraîche et sans blessé, de la variété. */
export const CAMP_GOAL = { progres: 0.76, forme: 70, variete: 4 };
/** Le nombre d'exercices différents demandé : quatre, ou un de moins que de séances (la trêve en a quatre). */
export const campVariety = (camp: Camp): number => Math.min(CAMP_GOAL.variete, camp.total - 1);

/**
 * Les trois objectifs du stage, suivis séance après séance : le progrès (campYield à 0,76), la forme (fraîcheur
 * moyenne d'au moins 70 et aucun blessé), la variété (quatre exercices différents, dont un match amical). Mesuré sur
 * 12 stages (4 graines × 3 clubs) : six séances de fond n'en tiennent qu'un (l'équipe s'épuise, rien de varié), six de
 * physique aucun ; l'adjoint un ou deux ; trois séances de fond, une technique, une récupération et un amical, trois.
 */
export function campGoals(g: Game, camp: Camp): CampGoal[] {
  const y = campYield(camp) / CAMP_GOAL.progres;
  const need = campVariety(camp);
  const fresh = campFreshness(g);
  const kinds = new Set(camp.done.filter((d) => d !== 'amical')).size;
  const amical = camp.done.includes('amical');
  const variety = (Math.min(need - 1, kinds) + (amical ? 1 : 0)) / need;
  return [
    { key: 'progres', value: Math.min(1, y), done: y >= 1 },
    { key: 'forme', value: camp.hurt > 0 ? 0 : Math.min(1, fresh / CAMP_GOAL.forme), done: camp.hurt === 0 && fresh >= CAMP_GOAL.forme },
    { key: 'variete', value: variety, done: variety >= 1 },
  ];
}

/** La note du stage : une étoile par objectif atteint (0 à 3). */
export const campStars = (g: Game, camp: Camp): number => campGoals(g, camp).filter((x) => x.done).length;

/** L'exercice que l'adjoint choisirait pour la séance suivante. */
export function adjointDrill(g: Game): CampDrill {
  const camp = g.camp;
  if (!camp) return 'collectif';
  if (campFreshness(g) < ADJOINT_REST) return 'repos';
  return ADJOINT_PLAN[camp.kind][camp.done.length] ?? 'collectif';
}

/** L'adjoint joue les séances qui restent (et fait passer les tests physiques, s'ils n'ont pas eu lieu). */
export function autoCamp(g: Game): void {
  if (g.camp && needsDest(g.camp)) g.camp.dest = 'club';
  if (g.camp && canTest(g.camp)) runCampTests(g);
  while (g.camp && campLeft(g.camp) > 0) {
    if (!playCampSession(g, adjointDrill(g))) break;
  }
  adjointEvent(g);
}

/** Le stage se termine (l'adjoint joue d'abord ce qui reste) : la semaine de repos, la mise en place, le bilan. */
export function finishCamp(g: Game): void {
  const camp = g.camp;
  if (!camp) return;
  autoCamp(g);
  const recovery = recoveryBoost(g);
  for (const p of userSquad(g)) rest(p, WEEK_REST, recovery);
  const amical = Math.min(AMICAL_MAX, camp.done.filter((d) => d === 'amical').length);
  if (amical > 0) {
    const pct = Math.round(AMICAL_BOOST * amical * 100);
    addBoost(g, { att: 1, def: 1, ctl: 1 + AMICAL_BOOST * amical, label: `Matchs amicaux du stage : contrôle du jeu +${pct} %` });
  }
  const hurt = camp.hurt > 0 ? plural(camp.hurt, 'blessé') : 'aucun blessé';
  const games = camp.friendlies ?? [];
  const wins = games.filter((f) => f.gf > f.ga).length;
  const gate = round1(games.reduce((s, f) => s + f.gate, 0));
  const friendlies = games.length > 0 ? ` ${plural(games.length, 'match amical', 'matchs amicaux')} : ${plural(wins, 'victoire')}, ${fmtMoney(gate)} de recettes.` : '';
  tell(
    g,
    `${CAMP_TITLE[camp.kind]} terminé : ${plural(camp.done.length, 'séance')}, ${plural(camp.points, 'point')} de progression, ${hurt}. ` +
      `Fraîcheur moyenne à la reprise : ${campFreshness(g)}.${friendlies}${eventsNote(camp)}`,
  );
  g.camp = null;
}

