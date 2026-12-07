// Les capacités à entraîner. Jusqu'à trois joueurs du club, les « élèves », travaillent chacun une capacité spéciale
// (voir abilities.ts), sans toucher au programme de la semaine. Chaque journée de championnat leur donne des points ;
// assez de points, et ils passent un niveau : bronze, puis argent, puis or. En or, la capacité est maîtrisée et la place
// d'élève se libère.
//
// Le nombre de places dépend de l'entraîneur adjoint. Un élève apprend d'autant plus vite qu'il est jeune, que ses notes
// détaillées liées au geste sont bonnes, que le préparateur qui l'enseigne est fort, et que les séances de la semaine
// travaillent les mêmes notes. Le prix : un peu de fraîcheur chaque semaine. Un blessé ne travaille pas (il garde ses
// points).
//
// Les clubs de l'ordinateur entraînent aussi des capacités : trois élèves en première division, deux dans les deux
// suivantes, un en quatrième, choisis d'office (ceux qui apprendront le plus vite), au rythme d'un staff moyen et sans
// séance qui les aide. Et au début d'une carrière, des joueurs adverses en ont déjà appris une (`seedLearned`).
// Un joueur qui change de club garde ce qu'il a appris, pas son travail en cours.

import { ABILITIES, abilitiesAt, abilitiesOf, gradeOf, GRADE_LABEL, MAX_ABILITIES, type AbilityKey, type Grade } from './abilities';
import { detailOf, spotOf, type DetailKey } from './attributes';
import { isAbroadDivision } from './countries';
import { freshOf } from './fresh';
import { squadOf, userSquad } from './league';
import { hashSeed, makeRng, rnd } from './rng';
import { SOLID, staffLevel } from './staff';
import { programOf, SESSIONS } from './training';
import type { Club, Game, Player, RoleKey } from './types';
import { DIVISIONS } from './world';
import { clamp, playerName, round1 } from './util';

/** Ce que chaque capacité demande : les notes détaillées qui la portent, et le préparateur qui l'enseigne. */
export const ABILITY_TRAINING: Record<AbilityKey, { notes: DetailKey[]; coach: RoleKey }> = {
  coupfranc: { notes: ['fin', 'cen'], coach: 'offensif' },
  penalty: { notes: ['fin', 'sfr'], coach: 'offensif' },
  centreur: { notes: ['cen'], coach: 'offensif' },
  renard: { notes: ['fin'], coach: 'offensif' },
  loin: { notes: ['fin', 'for'], coach: 'offensif' },
  dribbleur: { notes: ['dri'], coach: 'offensif' },
  passeur: { notes: ['pas', 'vis'], coach: 'offensif' },
  tacleur: { notes: ['tac'], coach: 'defensif' },
  aerien: { notes: ['tet', 'for'], coach: 'physique' },
  infatigable: { notes: ['end'], coach: 'physique' },
  parepenalty: { notes: ['ref', 'sfr'], coach: 'mental' },
  libero: { notes: ['sor', 'vit'], coach: 'defensif' },
};

/** Les points qu'il faut pour passer chaque niveau. */
export const GRADE_COST: Record<Grade, number> = { 1: 100, 2: 150, 3: 200 };
/** Les points d'une journée pour un élève « neutre » (tous les facteurs à 1). */
export const STUDY_BASE = 30;
/** Ce que coûte une semaine de travail à la fraîcheur de l'élève (après le repos de la semaine). */
export const STUDY_FRESH = 3;
/** Les niveaux de l'entraîneur adjoint qui ouvrent la deuxième et la troisième place (une note de 2, puis de 3 environ). */
export const PLACE_LEVELS = [1.4, SOLID] as const;
/** Chaque séance de la semaine qui travaille les notes du geste : +15 %. */
export const SESSION_HELP = 0.15;
/** Chaque niveau du préparateur qui l'enseigne : +15 %. */
export const COACH_HELP = 0.15;

/** Les clubs de l'ordinateur : leurs places d'élève selon le rang de leur division (de la première à la quatrième). */
export const AI_PLACES = [3, 2, 2, 1] as const;
/**
 * La part de leur effectif qui a déjà appris une capacité au-delà de laquelle ils ne prennent plus de nouvel élève (ceux
 * qui travaillent finissent leur travail) : sans elle, les capacités deviendraient banales en quelques saisons.
 */
export const AI_TARGET = [0.35, 0.28, 0.22, 0.16] as const;
/** Le niveau du staff qui leur enseigne (un préparateur moyen : une note de 2 environ). */
export const AI_COACH_LEVEL = 1.4;

/** Le rang d'une division, de 0 (la première) à 3, pour le pays du joueur comme pour les autres ; -1 hors championnat. */
export function tierOf(c: Pick<Club, 'division'>): number {
  if (c.division >= 0 && c.division < DIVISIONS) return c.division;
  return isAbroadDivision(c.division) ? c.division % 10 : -1;
}

/** Le travail en cours d'un joueur, s'il le mène dans son club d'aujourd'hui (pas celui commencé dans un autre club). */
export function studyOf(g: Game, p: Player): Player['study'] {
  const s = p.study;
  if (!s) return undefined;
  return (s.club ?? g.userClubId) === p.clubId ? s : undefined;
}

/** Le nombre de places d'élève : une, deux ou trois selon l'entraîneur adjoint. */
export function studyPlaces(g: Game): number {
  const level = staffLevel(g, 'adjoint');
  return 1 + PLACE_LEVELS.filter((x) => level >= x).length;
}

/** Les élèves du club. */
export const studentsOf = (g: Game): Player[] => userSquad(g).filter((p) => studyOf(g, p));

/**
 * Ce qu'un joueur peut travailler : les capacités de son poste qu'il n'a pas encore en or. Une nouvelle seulement s'il
 * en a moins de deux.
 */
export function learnable(p: Player): AbilityKey[] {
  const full = abilitiesOf(p).length >= MAX_ABILITIES;
  return abilitiesAt(spotOf(p)).filter((k) => {
    const grade = gradeOf(p, k);
    return grade < 3 && (grade > 0 || !full);
  });
}

/** Ce qui le fait apprendre plus ou moins vite, facteur par facteur (1 = neutre). */
export function studyFactors(g: Game, p: Player, key: AbilityKey): { age: number; talent: number; coach: number; sessions: number } {
  const t = ABILITY_TRAINING[key];
  const note = t.notes.reduce((sum, k) => sum + detailOf(p, k), 0) / t.notes.length;
  // Un club de l'ordinateur : un staff moyen, et pas de séance de la semaine qui l'aide.
  const mine = p.clubId === g.userClubId;
  const helped = !mine
    ? 0
    : programOf(g).filter((k) => {
        const s = SESSIONS[k];
        const follows = s.who === 'all' || (s.who === 'keepers') === (p.pos === 'G');
        return follows && !!s.details?.some((d) => t.notes.includes(d));
      }).length;
  return {
    age: clamp(1.4 - 0.06 * (p.age - 20), 0.45, 1.5),
    talent: 0.4 + note / 80,
    coach: 1 + COACH_HELP * (mine ? staffLevel(g, t.coach) : AI_COACH_LEVEL),
    sessions: 1 + SESSION_HELP * helped,
  };
}

/** Ses points par journée de championnat sur cette capacité. */
export function studyRate(g: Game, p: Player, key: AbilityKey): number {
  const f = studyFactors(g, p, key);
  return round1(STUDY_BASE * f.age * f.talent * f.coach * f.sessions);
}

/** Les journées qu'il lui faut encore pour atteindre un niveau (l'or par défaut), à son rythme d'aujourd'hui. */
export function roundsTo(g: Game, p: Player, key: AbilityKey, target: Grade = 3): number {
  const from = gradeOf(p, key);
  if (from >= target) return 0;
  const s = studyOf(g, p);
  let need = -(s?.key === key ? s.pts : 0);
  for (let grade = from + 1; grade <= target; grade++) need += GRADE_COST[grade as Grade];
  return Math.max(1, Math.ceil(need / Math.max(0.1, studyRate(g, p, key))));
}

/** Où il en est vers le niveau suivant, de 0 à 1. */
export function studyShare(p: Player): number {
  if (!p.study) return 0;
  const next = gradeOf(p, p.study.key) + 1;
  return next > 3 ? 1 : clamp(p.study.pts / GRADE_COST[next as Grade], 0, 1);
}

/**
 * Met un joueur au travail sur une capacité. Il faut une place libre (ou qu'il soit déjà élève : il change alors de
 * capacité, et perd les points de la précédente, pas ses niveaux).
 */
export function startStudy(g: Game, playerId: number, key: AbilityKey): boolean {
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p || !learnable(p).includes(key)) return false;
  const s = studyOf(g, p);
  if (s?.key === key) return true;
  if (!s && studentsOf(g).length >= studyPlaces(g)) return false;
  p.study = { key, pts: 0, club: g.userClubId };
  return true;
}

/** Arrête le travail d'un élève : il garde ses niveaux, perd ses points en cours. */
export function stopStudy(g: Game, playerId: number): boolean {
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p || !studyOf(g, p)) return false;
  delete p.study;
  return true;
}

/** Après une journée de championnat : les élèves travaillent, passent peut-être un niveau. Renvoie les messages. */
export function studyAfterRound(g: Game): string[] {
  // Un joueur qui a changé de club ne garde pas son travail en cours.
  for (const p of g.players) if (p.study && !studyOf(g, p)) delete p.study;
  // Les clubs de l'ordinateur choisissent leurs élèves.
  for (const c of g.clubs) if (c.id !== g.userClubId && tierOf(c) >= 0) pickStudents(g, c);
  const notes: string[] = [];
  for (const p of g.players) {
    const s = p.study;
    if (!s) continue;
    // Il ne peut plus la travailler (il a changé de poste) : sa place se libère.
    if (!learnable(p).includes(s.key)) {
      delete p.study;
      continue;
    }
    if ((p.out ?? 0) > 0) continue;
    s.pts = round1(s.pts + studyRate(g, p, s.key));
    p.fresh = round1(Math.max(0, freshOf(p) - STUDY_FRESH));
    const next = (gradeOf(p, s.key) + 1) as Grade;
    if (s.pts < GRADE_COST[next]) continue;
    (p.learned ??= {})[s.key] = next;
    s.pts = round1(s.pts - GRADE_COST[next]);
    if (next === 3) delete p.study;
    // Les messages ne parlent que du club du joueur.
    if (p.clubId !== g.userClubId) continue;
    const label = ABILITIES[s.key].label;
    if (next === 3) notes.push(`Capacités : ${playerName(p)} maîtrise ${label} (or). Sa place d'élève se libère.`);
    else notes.push(`Capacités : ${playerName(p)} passe au niveau ${GRADE_LABEL[next]} en ${label}.`);
  }
  return notes;
}

/** La capacité qu'un joueur apprendrait le plus vite, et en combien de journées jusqu'à l'or (null : aucune). */
function fastest(g: Game, p: Player): { key: AbilityKey; rounds: number } | null {
  let best: { key: AbilityKey; rounds: number } | null = null;
  for (const key of learnable(p)) {
    const rounds = roundsTo(g, p, key);
    if (!best || rounds < best.rounds) best = { key, rounds };
  }
  return best;
}

/**
 * Un club de l'ordinateur remplit ses places d'élève, tant que trop peu de ses joueurs ont appris une capacité (`AI_TARGET`) :
 * avec les joueurs de 29 ans au plus qui apprendraient le plus vite
 * (les meilleurs d'abord, à rythme égal), chacun sur sa capacité la plus rapide.
 */
function pickStudents(g: Game, c: Club): void {
  const squad = squadOf(g, c.id);
  const tier = tierOf(c);
  let free = AI_PLACES[tier] - squad.filter((p) => studyOf(g, p)).length;
  if (free <= 0) return;
  // Assez de joueurs ont déjà appris une capacité : pas de nouvel élève.
  const learned = squad.filter((p) => p.learned && Object.keys(p.learned).length > 0).length;
  if (learned >= AI_TARGET[tier] * squad.length) return;
  const pool = squad
    .filter((p) => !p.study && !p.loanOut && p.age <= 29 && (p.out ?? 0) === 0)
    .map((p) => ({ p, f: fastest(g, p) }))
    .filter((x): x is { p: Player; f: { key: AbilityKey; rounds: number } } => x.f !== null)
    .sort((a, b) => a.f.rounds - b.f.rounds || b.p.pot - a.p.pot || a.p.id - b.p.id);
  for (const { p, f } of pool) {
    if (free <= 0) break;
    p.study = { key: f.key, pts: 0, club: c.id };
    free--;
  }
}

/**
 * Au début d'une carrière : comme s'ils s'étaient entraînés avant, des joueurs des clubs de l'ordinateur ont déjà appris
 * une capacité de leur poste, en bronze ou en argent. Plus souvent dans les grandes divisions et chez les joueurs
 * expérimentés. Tiré de l'identifiant de chaque joueur : le même monde donne les mêmes capacités.
 */
export const SEED_SHARE = [0.4, 0.32, 0.24, 0.18] as const;
export function seedLearned(g: Game): void {
  for (const p of g.players) {
    if (p.clubId === g.userClubId || p.learned) continue;
    const club = g.clubs[p.clubId];
    const tier = club ? tierOf(club) : -1;
    if (tier < 0 || p.age < 22) continue;
    const rng = makeRng(hashSeed(p.detailSeed ?? p.id, 31415));
    // Un joueur de 22 ans a eu peu de temps pour apprendre ; à 28 ans et plus, la pleine part.
    const share = SEED_SHARE[tier] * Math.min(1, (p.age - 20) / 8);
    const draw = rnd(rng);
    const pick = rnd(rng);
    const silver = rnd(rng);
    if (draw >= share) continue;
    const keys = learnable(p).filter((k) => gradeOf(p, k) === 0);
    if (keys.length === 0) continue;
    p.learned = { [keys[Math.floor(pick * keys.length)]]: silver < 0.3 + 0.1 * (3 - tier) ? 2 : 1 };
  }
}
