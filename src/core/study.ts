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
// Seul le club du joueur entraîne des capacités. Un joueur qui part garde ce qu'il a appris, pas son travail en cours.

import { ABILITIES, abilitiesAt, abilitiesOf, gradeOf, GRADE_LABEL, MAX_ABILITIES, type AbilityKey, type Grade } from './abilities';
import { detailOf, spotOf, type DetailKey } from './attributes';
import { freshOf } from './fresh';
import { userSquad } from './league';
import { SOLID, staffLevel } from './staff';
import { programOf, SESSIONS } from './training';
import type { Game, Player, RoleKey } from './types';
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

/** Le nombre de places d'élève : une, deux ou trois selon l'entraîneur adjoint. */
export function studyPlaces(g: Game): number {
  const level = staffLevel(g, 'adjoint');
  return 1 + PLACE_LEVELS.filter((x) => level >= x).length;
}

/** Les élèves du club. */
export const studentsOf = (g: Game): Player[] => userSquad(g).filter((p) => p.study);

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
  const helped = programOf(g).filter((k) => {
    const s = SESSIONS[k];
    const follows = s.who === 'all' || (s.who === 'keepers') === (p.pos === 'G');
    return follows && !!s.details?.some((d) => t.notes.includes(d));
  }).length;
  return {
    age: clamp(1.4 - 0.06 * (p.age - 20), 0.45, 1.5),
    talent: 0.4 + note / 80,
    coach: 1 + COACH_HELP * staffLevel(g, t.coach),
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
  let need = -(p.study?.key === key ? p.study.pts : 0);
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
  if (p.study?.key === key) return true;
  if (!p.study && studentsOf(g).length >= studyPlaces(g)) return false;
  p.study = { key, pts: 0 };
  return true;
}

/** Arrête le travail d'un élève : il garde ses niveaux, perd ses points en cours. */
export function stopStudy(g: Game, playerId: number): boolean {
  const p = userSquad(g).find((x) => x.id === playerId);
  if (!p?.study) return false;
  delete p.study;
  return true;
}

/** Après une journée de championnat : les élèves travaillent, passent peut-être un niveau. Renvoie les messages. */
export function studyAfterRound(g: Game): string[] {
  // Un joueur parti ne garde pas son travail en cours.
  for (const p of g.players) if (p.study && p.clubId !== g.userClubId) delete p.study;
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  for (const p of userSquad(g)) {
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
    const label = ABILITIES[s.key].label;
    if (next === 3) {
      delete p.study;
      notes.push(`Capacités : ${playerName(p)} maîtrise ${label} (or). Sa place d'élève se libère.`);
    } else notes.push(`Capacités : ${playerName(p)} passe au niveau ${GRADE_LABEL[next]} en ${label}.`);
  }
  return notes;
}
