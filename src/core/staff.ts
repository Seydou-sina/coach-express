// Le staff : quatre services (médical, entraînement, formation, recrutement), et dans chacun des personnes.
// Une personne = un métier = une spécialité notée de 1 à 5. Un poste vide ne donne rien.
// Le chef de service s'engage en premier ; sa « direction » augmente l'effet de tout son service.
// Les candidats changent à chaque mercato ; un stage de qualification ajoute un point à une note.
// Certains ont un trait de caractère, qui distingue deux personnes de même note ; un ancien joueur du club peut se
// présenter à sa retraite. Le jeu tient le compte de ce que le staff apporte, saison après saison.

import { FIRST_NAMES, LAST_NAMES } from './data';
import { hashSeed, makeRng, pick, rint, rnd, shuffle, weighted, type Rng } from './rng';
import { COUNTRIES } from './scout';
import type {
  BuildingKey, DeptKey, Game, Pos, RoleKey, StaffCandidate, StaffMember, StaffModel, StaffTally, StatKey, TraitKey,
} from './types';
import { emptyStaff } from './world';
import { round1 } from './util';


// ---------- Les services et les métiers ----------

export const DEPT_KEYS: DeptKey[] = ['medical', 'entrainement', 'formation', 'recrutement'];
export const DEPT_LABEL: Record<DeptKey, string> = {
  medical: 'Équipe médicale',
  entrainement: "Staff d'entraînement",
  formation: 'Encadrement des jeunes',
  recrutement: 'Cellule de recrutement',
};
/** Les métiers de chaque service ; le premier est le chef. */
export const DEPT_ROLES: Record<DeptKey, RoleKey[]> = {
  medical: ['medecin', 'kine', 'osteo'],
  entrainement: ['adjoint', 'offensif', 'defensif', 'physique', 'mental'],
  formation: ['directeur', 'educateur', 'observateur'],
  recrutement: ['chefscout', 'scout', 'analyste', 'negociateur'],
};
export const ROLE_KEYS: RoleKey[] = DEPT_KEYS.flatMap((d) => DEPT_ROLES[d]);
export const ROLE_LABEL: Record<RoleKey, string> = {
  medecin: 'Médecin chef',
  kine: 'Kinésithérapeute',
  osteo: 'Ostéopathe',
  adjoint: 'Entraîneur adjoint',
  offensif: 'Entraîneur offensif',
  defensif: 'Entraîneur défensif',
  physique: 'Préparateur physique',
  mental: 'Préparateur mental',
  directeur: 'Directeur du centre',
  educateur: 'Éducateur',
  observateur: 'Observateur',
  chefscout: 'Chef scout',
  scout: 'Scout de terrain',
  analyste: 'Analyste',
  negociateur: 'Négociateur',
};
/** Le nom de la spécialité de chaque métier. */
export const ROLE_SKILL: Record<RoleKey, string> = {
  medecin: 'Soins',
  kine: 'Prévention',
  osteo: 'Récupération',
  adjoint: 'Tactique',
  offensif: 'Attaque',
  defensif: 'Défense',
  physique: 'Physique',
  mental: 'Mental',
  directeur: 'Détection',
  educateur: 'Formation',
  observateur: 'Jugement',
  chefscout: 'Flair',
  scout: 'Flair',
  analyste: 'Jugement',
  negociateur: 'Négociation',
};
/** La note du joueur que fait progresser chaque préparateur. */
export const COACH_STAT: Partial<Record<RoleKey, StatKey>> = { offensif: 'att', defensif: 'def', physique: 'phy', mental: 'men' };

export const deptOf = (role: RoleKey): DeptKey => DEPT_KEYS.find((d) => DEPT_ROLES[d].includes(role))!;
export const chiefRole = (dept: DeptKey): RoleKey => DEPT_ROLES[dept][0];
export const isChief = (role: RoleKey): boolean => chiefRole(deptOf(role)) === role;
/** Combien de personnes peuvent tenir ce métier en même temps : deux scouts de terrain, une seule pour le reste. */
export const roleMax = (role: RoleKey): number => (role === 'scout' ? 2 : 1);
export const isScout = (m: StaffMember): boolean => m.role === 'chefscout' || m.role === 'scout';
export const fullName = (m: StaffMember): string => `${m.first} ${m.last}`;

// ---------- Les postes ouverts ----------

export const DEPT_BUILDING: Record<DeptKey, BuildingKey> = { medical: 'medical', entrainement: 'entrainement', formation: 'formation', recrutement: 'recrutement' };
/** Postes ouverts selon le niveau du centre médical ou du centre de formation (1 à 5). */
const POSTS_BY_LEVEL = [1, 1, 2, 2, 3];
/** Postes ouverts au recrutement selon la division (Division 1 à 4) : le niveau du centre de recrutement d'une partie d'avant lui. */
export const LEGACY_RECRUIT_LEVEL = [5, 3, 2, 1];
/** Les services où chaque niveau du bâtiment ouvre un poste (cinq postes chacun). */
const ONE_PER_LEVEL: DeptKey[] = ['entrainement', 'recrutement'];

export const deptSize = (dept: DeptKey): number => DEPT_ROLES[dept].reduce((n, r) => n + roleMax(r), 0);

/** Nombre de postes ouverts dans un service : il grandit avec son bâtiment. */
export function deptCapacity(g: Game, dept: DeptKey): number {
  const level = g.buildings[DEPT_BUILDING[dept]] ?? 1;
  return ONE_PER_LEVEL.includes(dept) ? Math.min(5, level) : (POSTS_BY_LEVEL[level - 1] ?? 1);
}

/** Ce qu'il faut pour ouvrir le poste suivant, dit en clair ; null si tous les postes sont ouverts. */
export function nextPost(g: Game, dept: DeptKey): string | null {
  const now = deptCapacity(g, dept);
  if (now >= deptSize(dept)) return null;
  const key = DEPT_BUILDING[dept];
  for (let level = (g.buildings[key] ?? 1) + 1; level <= 5; level++) {
    const then = ONE_PER_LEVEL.includes(dept) ? level : POSTS_BY_LEVEL[level - 1];
    if (then > now) return `Un poste de plus au niveau ${level} du bâtiment`;
  }
  return null;
}

// ---------- Qui est en poste ----------

export const membersOf = (g: Game, dept: DeptKey): StaffMember[] => {
  const roles = DEPT_ROLES[dept];
  return g.staff.members.filter((m) => roles.includes(m.role)).sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role) || a.id - b.id);
};
export const holders = (g: Game, role: RoleKey): StaffMember[] => g.staff.members.filter((m) => m.role === role);
export const chiefOf = (g: Game, dept: DeptKey): StaffMember | undefined => holders(g, chiefRole(dept))[0];
export const memberById = (g: Game, id: number): StaffMember | undefined => g.staff.members.find((m) => m.id === id);
/** Les scouts du club (le chef scout d'abord), qu'ils soient au club, en mission ou en stage. */
export const scoutsOf = (g: Game): StaffMember[] => membersOf(g, 'recrutement').filter(isScout);
export const onMission = (g: Game, m: StaffMember): boolean => g.scouting.missions.some((x) => x.scoutId === m.id);

// ---------- Ce que vaut une personne ----------

/** Chaque point de direction du chef ajoute 3 % à l'effet de chaque membre de son service (lui compris). */
export const LEAD_BONUS = 0.03;
/** Pendant un stage, la personne n'est là qu'à mi-temps : son effet est divisé par deux. */
export const COURSE_SHARE = 0.5;

/** La force que donne une note sous un chef donné, traits de caractère compris (hors stage). */
const powerUnder = (m: StaffMember, boss: StaffMember | undefined): number =>
  m.skill * (1 + LEAD_BONUS * (boss?.lead ?? 0) * (boss?.trait === 'meneur' ? MENEUR_LEAD : 1)) * (m.trait === 'ancien' ? ANCIEN_POWER : 1);

/** La force d'une personne à son poste : sa note, portée par la direction de son chef, réduite pendant un stage. */
export function powerOf(g: Game, m: StaffMember): number {
  return powerUnder(m, chiefOf(g, deptOf(m.role))) * (m.course ? COURSE_SHARE : 1);
}
/** La force qu'aurait un candidat s'il était engagé : sous le chef en place, ou sous sa propre direction s'il vient pour être chef. */
export const powerIfHired = (g: Game, m: StaffMember): number => powerUnder(m, isChief(m.role) ? m : chiefOf(g, deptOf(m.role)));

/**
 * La force traduite sur l'échelle des effets, de 0 (personne) à 3 et un peu plus : une note de 1 donne environ 1,
 * une note de 3 environ 2, une note de 5 environ 3 (davantage avec un bon chef).
 */
export const levelOfPower = (power: number): number => (power <= 0 ? 0 : 0.4 + 0.52 * power);
export const memberLevel = (g: Game, m: StaffMember): number => levelOfPower(powerOf(g, m));
/** Le niveau d'un métier au club : celui de la meilleure personne en poste, 0 si le poste est vide. */
export const staffLevel = (g: Game, role: RoleKey): number => holders(g, role).reduce((best, m) => Math.max(best, memberLevel(g, m)), 0);
/** À partir de ce niveau (une note de 3 avec un chef, ou de 4), un métier donne ses effets « à seuil ». */
export const SOLID = 1.95;

/** Ce que chaque préparateur ajoute à la progression de sa note (0,2 = +20 %). */
export function trainingBonus(g: Game): Record<StatKey, number> {
  const out: Record<StatKey, number> = { att: 0, def: 0, phy: 0, men: 0 };
  for (const role of Object.keys(COACH_STAT) as RoleKey[]) out[COACH_STAT[role]!] = COACH_GAIN * staffLevel(g, role);
  return out;
}
export const COACH_GAIN = 0.065;
/**
 * Le niveau du staff d'un club de l'ordinateur : un préparateur moyen (une note de 2 environ). Il compte pour ses
 * capacités (study.ts) et pour son entraînement (`aiTraining`, economy.ts).
 */
export const AI_COACH_LEVEL = 1.4;

/** Ce qu'il reste de l'erreur sur un potentiel, selon le niveau de celui qui juge : 1 sans personne, 0 dès le niveau « solide ». */
export const doubt = (level: number): number => Math.max(0, 1 - level / SOLID);

const pct = (x: number): string => `${Math.round(x)} %`;
const pts = (n: number): string => `${n} point${n > 1 ? 's' : ''}`;

/** L'effet d'un métier à un niveau donné, dit en clair. */
export function roleEffect(role: RoleKey, level: number): string {
  if (level <= 0) return 'Poste vide.';
  switch (role) {
    case 'medecin': {
      const cut = Math.min(1, level / 2);
      const parts = [cut >= 1 ? 'Absences plus courtes d’un match' : `${pct(100 * cut)} de chances de raccourcir une absence d’un match`];
      if (level >= EXTRA_CARE) parts.push('un soin de plus entre deux matchs');
      parts.push(`prix d’un soin −${pct(100 * CARE_DISCOUNT * level)}`);
      return `${parts.join(', ')}.`;
    }
    case 'kine':
      return `Blessures en match −${pct(12 * level)}.`;
    case 'osteo':
      return `Fatigue en match −${pct(8 * level)}, récupération entre les matchs +${pct(5 * level)}.`;
    case 'adjoint':
      return `Contrôle du jeu +${(1.5 * level).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % à chaque match, tâches à lui confier${level >= SOLID ? ', reconversions plus courtes d’une journée' : ''}.`;
    case 'offensif':
    case 'defensif':
    case 'physique':
    case 'mental':
      return `Progression des joueurs en ${ROLE_SKILL[role].toLowerCase()} +${pct(100 * COACH_GAIN * level)}.`;
    case 'directeur':
      return `Potentiel des jeunes du centre +${pts(Math.round(level))}.`;
    case 'educateur':
      return `Niveau des jeunes à la sortie du centre +${pts(Math.round(level))}.`;
    case 'observateur':
      return doubt(level) <= 0 ? 'Potentiel exact des jeunes du centre.' : `Potentiel des jeunes du centre connu à ${pts(Math.max(1, Math.round(5 * doubt(level))))} près.`;
    case 'chefscout':
    case 'scout':
      return `Une mission à la fois, ${level >= SOLID ? 3 : 2} joueurs ou plus par rapport, joueurs ramenés ${level >= 2.6 ? 'nettement meilleurs' : level >= SOLID ? 'meilleurs' : 'corrects'}.`;
    case 'analyste':
      return doubt(level) <= 0
        ? 'Potentiel exact des joueurs du marché, rapports des scouts très fiables.'
        : `Potentiel des joueurs du marché connu à ${pts(Math.max(1, Math.round(5 * doubt(level))))} près, rapports des scouts plus fiables.`;
    case 'negociateur':
      return `Prix du marché −${pct(5 * level)}, recrues des scouts −${pct(3 * level)}.`;
  }
}

/** L'effet d'une personne, telle qu'elle travaille aujourd'hui dans ton club. */
export const memberEffect = (g: Game, m: StaffMember): string => roleEffect(m.role, memberLevel(g, m));

// Centre médical : ce qu'apporte le médecin chef.
/** À partir de ce niveau, le médecin chef donne un soin de plus entre deux matchs. */
export const EXTRA_CARE = 2.5;
/** Chaque niveau du médecin chef fait baisser le prix d'un soin de 8 %. */
export const CARE_DISCOUNT = 0.08;

// ---------- Les modèles, les prix ----------

// ---------- Les traits de caractère ----------

/** La direction d'un « meneur » compte une fois et demie. */
export const MENEUR_LEAD = 1.5;
/** Un ancien du club donne 20 % de plus que sa note : les joueurs l'écoutent. */
export const ANCIEN_POWER = 1.2;
/** Un « pédagogue » paie ses stages 30 % de moins et en revient une journée plus tôt. */
export const PEDAGOGUE_COST = 0.7;
/** Un « modeste » demande un quart de salaire en moins. */
export const MODESTE_WAGE = 0.75;
/** Un « gourmand » se contente d'une petite prime à l'embauche, mais demande 0,1 k€ de plus par journée à chaque saison. */
export const GOURMAND_FEE = 0.6;
export const GOURMAND_RAISE = 0.1;

export const TRAIT_LABEL: Record<TraitKey, string> = {
  pedagogue: 'Pédagogue',
  ambitieux: 'Ambitieux',
  modeste: 'Modeste',
  gourmand: 'Gourmand',
  meneur: 'Meneur',
  globetrotter: 'Globe-trotter',
  lynx: 'Œil de lynx',
  polyglotte: 'Polyglotte',
  ancien: 'Ancien du club',
};
/** Ce que change chaque trait, dit en clair. */
export const TRAIT_TEXT: Record<TraitKey, string> = {
  pedagogue: 'ses stages coûtent 30 % de moins et durent une journée de moins',
  ambitieux: 'il peut suivre trois stages au lieu de deux',
  modeste: 'il demande un quart de salaire en moins',
  gourmand: 'petite prime à l’embauche, mais son salaire monte de 0,1 k€ à chaque saison',
  meneur: 'sa direction compte une fois et demie',
  globetrotter: 'ses missions durent une journée de moins',
  lynx: 'il ne s’emballe jamais pour une fausse pépite',
  polyglotte: 'il apprend les pays deux fois plus vite',
  ancien: 'les joueurs l’écoutent, son effet vaut 20 % de plus que sa note',
};
const TRAITS_ANY: TraitKey[] = ['pedagogue', 'ambitieux', 'modeste', 'gourmand'];
const TRAITS_SCOUT: TraitKey[] = ['globetrotter', 'lynx', 'polyglotte'];

/** Un candidat sur deux a un trait de caractère (un stagiaire de base sur quatre), choisi parmi ceux de son métier. */
function drawTrait(rng: Rng, role: RoleKey, base: boolean): TraitKey | undefined {
  if (rnd(rng) >= (base ? 0.25 : 0.5)) return undefined;
  return pick(rng, [...TRAITS_ANY, ...(isChief(role) ? (['meneur'] as TraitKey[]) : []), ...(role === 'chefscout' || role === 'scout' ? TRAITS_SCOUT : [])]);
}

/** Le salaire qu'une personne demande pour ses notes, son trait compris. */
export const fairWage = (m: StaffMember): number => Math.max(0.1, round1(wageFor(m.skill, m.lead) * (m.trait === 'modeste' ? MODESTE_WAGE : 1)));

export const MODELS: StaffModel[] = ['stagiaire', 'diplome', 'confirme', 'expert'];
export const MODEL_LABEL: Record<StaffModel, string> = { stagiaire: 'Stagiaire', diplome: 'Diplômé', confirme: 'Confirmé', expert: 'Expert' };
/** La fourchette de la note (et de la direction, pour un chef) de chaque modèle. */
export const MODEL_RANGE: Record<StaffModel, [number, number]> = { stagiaire: [1, 2], diplome: [2, 3], confirme: [3, 4], expert: [4, 5] };
const MODEL_AGE: Record<StaffModel, [number, number]> = { stagiaire: [23, 32], diplome: [27, 46], confirme: [32, 58], expert: [38, 62] };
/** Les modèles qui se présentent selon la division (Division 1 à 4) : stagiaire, diplômé, confirmé, expert. */
const MODEL_ODDS = [
  [0, 1, 5, 4],
  [0, 3, 5, 2],
  [1, 5, 3, 1],
  [3, 5, 2, 0],
];
export const SKILL_MAX = 5;
/** Prime d'embauche selon la note (1 à 5), en k€. */
const FEE = [7, 13, 23, 38, 60];
/** Salaire par journée selon la note (1 à 5), en k€. */
const WAGE = [0.1, 0.2, 0.3, 0.4, 0.6];
/** Un chef coûte plus cher : 12 % de plus par point de direction. */
const chiefFactor = (lead: number | undefined): number => 1 + 0.12 * (lead ?? 0);

/** Le salaire d'une personne d'après ses notes. */
export const wageFor = (skill: number, lead?: number): number => round1(WAGE[skill - 1] * chiefFactor(lead));
/** La prime d'embauche habituelle pour ces notes (celle d'un candidat varie de 15 % autour). */
export const feeFor = (skill: number, lead?: number): number => Math.round(FEE[skill - 1] * chiefFactor(lead));
export const staffWages = (g: Game): number => round1(g.staff.members.reduce((s, m) => s + m.wage, 0));
/** Le modèle qui correspond à une note. */
const modelFor = (skill: number): StaffModel => MODELS[Math.max(0, Math.min(3, skill - 2))] ?? 'stagiaire';

/** Indemnité de départ : quatre journées de salaire. */
export const SEVERANCE_ROUNDS = 4;
export const severance = (m: StaffMember): number => round1(m.wage * SEVERANCE_ROUNDS);

// ---------- Fabriquer une personne ----------

/** Pays bien connus d'un scout, et à quel point, selon son modèle. */
const SCOUT_HOME: Record<StaffModel, { n: number; know: [number, number] }> = {
  stagiaire: { n: 1, know: [40, 55] },
  diplome: { n: 2, know: [50, 60] },
  confirme: { n: 3, know: [55, 72] },
  expert: { n: 4, know: [65, 85] },
};

function scoutKnowledge(rng: Rng, model: StaffModel): Record<string, number> {
  const { n, know } = SCOUT_HOME[model];
  const home = new Set(shuffle(rng, COUNTRIES.map((c) => c.id)).slice(0, n));
  const out: Record<string, number> = {};
  for (const c of COUNTRIES) out[c.id] = home.has(c.id) ? rint(rng, know[0], know[1]) : rint(rng, 5, 20);
  return out;
}

/** Une personne avec ces notes exactes (nom, âge et pays d'un scout tirés au sort). */
export function makeMember(g: Game, rng: Rng, role: RoleKey, skill: number, lead?: number): StaffMember {
  const s = Math.max(1, Math.min(SKILL_MAX, Math.round(skill)));
  const model = modelFor(s);
  const [lo, hi] = MODEL_AGE[model];
  const m: StaffMember = {
    id: g.staff.nextId++,
    role,
    first: pick(rng, FIRST_NAMES),
    last: pick(rng, LAST_NAMES),
    age: rint(rng, lo, hi),
    model,
    skill: s,
    wage: 0,
    courses: 0,
  };
  if (isChief(role)) m.lead = Math.max(1, Math.min(SKILL_MAX, Math.round(lead ?? s)));
  if (isScout(m)) m.knowledge = scoutKnowledge(rng, model);
  m.wage = wageFor(m.skill, m.lead);
  return m;
}

/** Met directement en poste une personne avec ces notes, sans candidat ni prime (reprise d'une sauvegarde, outils, tests). */
export function addMember(g: Game, role: RoleKey, skill: number, lead?: number): StaffMember {
  const m = makeMember(g, makeRng(hashSeed(g.seed, g.staff.nextId, 7704)), role, skill, lead);
  g.staff.members.push(m);
  return m;
}

/** Un candidat d'un modèle donné : ses notes sont tirées dans la fourchette du modèle, son prix varie de 15 %. */
function makeCandidate(g: Game, rng: Rng, role: RoleKey, model: StaffModel, base = false): StaffCandidate {
  const [lo, hi] = MODEL_RANGE[model];
  const member = makeMember(g, rng, role, rint(rng, lo, hi), rint(rng, lo, hi));
  // Le modèle affiché est celui du candidat, même si sa note est en haut de la fourchette.
  member.model = model;
  if (member.knowledge) member.knowledge = scoutKnowledge(rng, model);
  let fee = feeFor(member.skill, member.lead) * (0.85 + 0.3 * rnd(rng));
  const trait = drawTrait(rng, role, base);
  if (trait) {
    member.trait = trait;
    member.wage = fairWage(member);
    // Un trait utile se paie ; le gourmand, lui, se rattrape sur le salaire.
    fee *= trait === 'gourmand' ? GOURMAND_FEE : trait === 'modeste' ? 1 : 1.15;
  }
  fee = Math.max(1, Math.round(fee));
  return base ? { member, fee, base: true } : { member, fee };
}

// ---------- Les candidats du mercato ----------

/** Le mercato du staff : les candidats changent au début de la saison et à la trêve (journée 9). */
export const staffWindow = (g: Game, round = g.round): string => `${g.season}-${round < 8 ? 'ete' : 'hiver'}`;
/** Candidats tirés au sort par service, en plus du candidat de base de chaque métier. */
export const EXTRA_CANDIDATES = 3;

/**
 * Tire les candidats du mercato s'ils ne l'ont pas encore été : pour chaque métier un candidat du modèle de base
 * (toujours disponible), et pour chaque service trois candidats dont le modèle dépend de la division.
 * Renvoie true si la liste vient d'être renouvelée.
 */
export function ensureCandidates(g: Game, round = g.round): boolean {
  if (g.userClubId < 0) return false;
  const key = staffWindow(g, round);
  if (g.staff.window === key) return false;
  const rng = makeRng(hashSeed(g.seed, g.season, round < 8 ? 0 : 1, g.userClubId, 7700));
  const odds = MODEL_ODDS[g.clubs[g.userClubId].division] ?? MODEL_ODDS[3];
  const list: StaffCandidate[] = [];
  for (const dept of DEPT_KEYS) {
    for (const role of DEPT_ROLES[dept]) list.push(makeCandidate(g, rng, role, 'stagiaire', true));
    for (const role of shuffle(rng, [...DEPT_ROLES[dept]]).slice(0, EXTRA_CANDIDATES)) list.push(makeCandidate(g, rng, role, MODELS[weighted(rng, odds)]));
  }
  g.staff.candidates = list;
  g.staff.window = key;
  return true;
}

export const candidatesFor = (g: Game, dept: DeptKey): StaffCandidate[] => {
  const roles = DEPT_ROLES[dept];
  return g.staff.candidates
    .filter((c) => roles.includes(c.member.role))
    .sort((a, b) => roles.indexOf(a.member.role) - roles.indexOf(b.member.role) || b.member.skill - a.member.skill || a.member.id - b.member.id);
};

// ---------- Engager, remplacer, se séparer ----------

/**
 * Pourquoi on ne peut pas engager ce candidat : il n'est plus là, le service n'a pas encore de chef, le métier est déjà
 * tenu (il faut dire qui il remplace), tous les postes ouverts sont pris, le scout à remplacer est en mission, ou la
 * caisse ne suffit pas.
 */
export type HireRefusal = 'gone' | 'chief' | 'taken' | 'full' | 'mission' | 'cash' | null;

/** Ce que coûte l'embauche : la prime du candidat, plus l'indemnité de départ de celui qu'il remplace. */
export function hireCost(g: Game, candidateId: number, replaceId?: number): number {
  const c = g.staff.candidates.find((x) => x.member.id === candidateId);
  const old = replaceId !== undefined ? memberById(g, replaceId) : undefined;
  return round1((c?.fee ?? 0) + (old ? severance(old) : 0));
}

export function hireRefusal(g: Game, candidateId: number, replaceId?: number): HireRefusal {
  const c = g.staff.candidates.find((x) => x.member.id === candidateId);
  if (!c) return 'gone';
  const role = c.member.role;
  const dept = deptOf(role);
  if (replaceId !== undefined) {
    const old = memberById(g, replaceId);
    if (!old || old.role !== role) return 'gone';
    if (onMission(g, old)) return 'mission';
  } else {
    if (!isChief(role) && !chiefOf(g, dept)) return 'chief';
    if (holders(g, role).length >= roleMax(role)) return 'taken';
    if (membersOf(g, dept).length >= deptCapacity(g, dept)) return 'full';
  }
  return g.cash < hireCost(g, candidateId, replaceId) ? 'cash' : null;
}

/** Engage un candidat ; avec `replaceId`, il prend la place de cette personne (qui touche son indemnité de départ). */
export function hire(g: Game, candidateId: number, replaceId?: number): boolean {
  if (hireRefusal(g, candidateId, replaceId)) return false;
  const i = g.staff.candidates.findIndex((x) => x.member.id === candidateId);
  const c = g.staff.candidates[i];
  g.cash = round1(g.cash - hireCost(g, candidateId, replaceId));
  if (replaceId !== undefined) g.staff.members = g.staff.members.filter((m) => m.id !== replaceId);
  g.staff.members.push(c.member);
  g.staff.candidates.splice(i, 1);
  // Le modèle de base ne manque jamais : un autre stagiaire se présente aussitôt.
  if (c.base) g.staff.candidates.push(makeCandidate(g, makeRng(hashSeed(g.seed, g.staff.nextId, 7701)), c.member.role, 'stagiaire', true));
  sharpenEstimates(g, c.member.role);
  return true;
}

/** Un nouvel observateur ou un nouvel analyste précise tout de suite les potentiels déjà en vue. */
function sharpenEstimates(g: Game, role: RoleKey): void {
  if (role !== 'observateur' && role !== 'analyste') return;
  const left = doubt(staffLevel(g, role));
  const seen = role === 'observateur' ? g.youth : g.market.map((l) => l.player);
  for (const p of seen) {
    if (p.hidden === undefined) continue;
    if (left <= 0) delete p.hidden;
    else p.hidden = Math.round(p.hidden * left) || 0;
  }
}

/** Pourquoi on ne peut pas se séparer de cette personne : un scout en mission, un chef qui a encore une équipe, la caisse. */
export type DismissRefusal = 'gone' | 'mission' | 'team' | 'cash' | null;

export function dismissRefusal(g: Game, memberId: number): DismissRefusal {
  const m = memberById(g, memberId);
  if (!m) return 'gone';
  if (onMission(g, m)) return 'mission';
  if (isChief(m.role) && membersOf(g, deptOf(m.role)).length > 1) return 'team';
  return g.cash < severance(m) ? 'cash' : null;
}

/** Se sépare d'une personne : elle touche son indemnité de départ, et son poste est vide. */
export function dismiss(g: Game, memberId: number): boolean {
  if (dismissRefusal(g, memberId)) return false;
  const m = memberById(g, memberId)!;
  g.cash = round1(g.cash - severance(m));
  g.staff.members = g.staff.members.filter((x) => x.id !== memberId);
  return true;
}

// ---------- Le stage de qualification ----------

/** Stages possibles dans une carrière au club. */
export const MAX_COURSES = 2;
/** Prix du stage selon la note visée (2 à 5), en k€. */
const COURSE_COST = [0, 10, 18, 30, 48];
export const courseCost = (target: number): number => COURSE_COST[target - 1] ?? Infinity;
/** Durée du stage, en journées : plus longue pour les notes les plus hautes. */
export const courseRounds = (target: number): number => (target >= 4 ? 4 : 3);
/** Le prix, la durée et le nombre de stages d'une personne, son trait de caractère compris. */
export const courseCostOf = (m: StaffMember, target: number): number => Math.round(courseCost(target) * (m.trait === 'pedagogue' ? PEDAGOGUE_COST : 1));
export const courseRoundsOf = (m: StaffMember, target: number): number => Math.max(2, courseRounds(target) - (m.trait === 'pedagogue' ? 1 : 0));
export const maxCourses = (m: StaffMember): number => MAX_COURSES + (m.trait === 'ambitieux' ? 1 : 0);

/** Pourquoi le stage est impossible : déjà deux stages, note au maximum, déjà en stage, en mission, pas assez d'argent. */
export type CourseRefusal = 'gone' | 'max' | 'top' | 'busy' | 'mission' | 'cash' | null;

export function courseRefusal(g: Game, memberId: number, what: 'skill' | 'lead' = 'skill'): CourseRefusal {
  const m = memberById(g, memberId);
  if (!m || (what === 'lead' && m.lead === undefined)) return 'gone';
  if (m.course) return 'busy';
  if (m.courses >= maxCourses(m)) return 'max';
  const now = what === 'lead' ? m.lead! : m.skill;
  if (now >= SKILL_MAX) return 'top';
  if (onMission(g, m)) return 'mission';
  return g.cash < courseCostOf(m, now + 1) ? 'cash' : null;
}

/** Envoie quelqu'un en stage : un point de plus à son retour, sur sa spécialité ou (pour un chef) sur sa direction. */
export function startCourse(g: Game, memberId: number, what: 'skill' | 'lead' = 'skill'): boolean {
  if (courseRefusal(g, memberId, what)) return false;
  const m = memberById(g, memberId)!;
  const target = (what === 'lead' ? m.lead! : m.skill) + 1;
  g.cash = round1(g.cash - courseCostOf(m, target));
  m.courses++;
  m.course = { what, left: courseRoundsOf(m, target) };
  return true;
}

/** Fin du stage : la note monte, le salaire suit, et la qualification aussi si la note dépasse celle du modèle. */
function finishCourse(m: StaffMember): string {
  const what = m.course!.what;
  delete m.course;
  if (what === 'lead') m.lead = Math.min(SKILL_MAX, (m.lead ?? 0) + 1);
  else m.skill = Math.min(SKILL_MAX, m.skill + 1);
  m.wage = Math.max(m.wage, fairWage(m));
  let promoted = '';
  if (m.skill > MODEL_RANGE[m.model][1]) {
    m.model = modelFor(m.skill);
    promoted = ` Le voilà ${MODEL_LABEL[m.model].toLowerCase()}.`;
  }
  const label = what === 'lead' ? 'direction' : ROLE_SKILL[m.role].toLowerCase();
  const now = what === 'lead' ? m.lead! : m.skill;
  return `Staff : ${fullName(m)} (${ROLE_LABEL[m.role].toLowerCase()}) revient de stage, ${label} ${now - 1} → ${now}.${promoted}`;
}

/** Après chaque journée : les stages avancent, et au début d'un mercato de nouveaux candidats se présentent. */
export function staffAfterRound(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  for (const m of g.staff.members) {
    if (!m.course) continue;
    m.course.left--;
    if (m.course.left <= 0) notes.push(finishCourse(m));
  }
  if (ensureCandidates(g, g.round + 1)) notes.push('Staff : de nouveaux candidats se présentent pour ce mercato (Staff › Le staff).');
  return notes;
}

// ---------- Ce que le staff apporte, saison après saison ----------

/** Le compte de la saison en cours (remis à zéro quand la saison change). */
export function tallyOf(g: Game): StaffTally {
  if (!g.staff.tally || g.staff.tally.season !== g.season) {
    g.staff.tally = { season: g.season, spared: 0, shortened: 0, coached: 0, saved: 0, care: 0, found: 0, signed: 0 };
  }
  return g.staff.tally;
}
/** Le compte de la saison en cours, sans rien créer : null si le staff n'a encore rien apporté. */
export const seasonTally = (g: Game): StaffTally | null => (g.staff.tally?.season === g.season ? g.staff.tally : null);

/** Ajoute au compte de la saison (les montants sont arrondis au dixième). */
export function credit(g: Game, key: Exclude<keyof StaffTally, 'season'>, n = 1): void {
  if (g.userClubId < 0 || !(n > 0)) return;
  const t = tallyOf(g);
  t[key] = round1((t[key] ?? 0) + n);
}

const count = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;
/** « 1 k€ économisé », « 34 k€ économisés ». */
const spared = (k: number): string => `${Math.round(k).toLocaleString('fr-FR')} k€ économisé${Math.round(k) > 1 ? 's' : ''}`;

/** Ce qu'un service a apporté cette saison, en morceaux de phrase ; vide s'il n'a encore rien apporté (ou rien qui se compte). */
export function tallyParts(g: Game, dept: DeptKey): string[] {
  const t = seasonTally(g);
  if (!t) return [];
  const parts: string[] = [];
  if (dept === 'medical') {
    if (t.spared > 0) parts.push(count(t.spared, 'blessure évitée', 'blessures évitées'));
    if (t.shortened > 0) parts.push(count(t.shortened, 'absence raccourcie', 'absences raccourcies'));
    if (t.care >= 0.5) parts.push(`${spared(t.care)} sur les soins`);
  } else if (dept === 'entrainement') {
    if (t.coached > 0) parts.push(`${count(t.coached, 'point de progression gagné', 'points de progression gagnés')} grâce aux préparateurs`);
  } else if (dept === 'recrutement') {
    if (t.found > 0) parts.push(`${count(t.found, 'joueur ramené', 'joueurs ramenés')} par tes scouts${t.signed > 0 ? ` (${count(t.signed, 'signé', 'signés')})` : ''}`);
    if (t.saved >= 0.5) parts.push(`${spared(t.saved)} à l'achat`);
    if ((t.earned ?? 0) >= 0.5) parts.push(`${(t.earned ?? 0).toLocaleString('fr-FR')} k€ gagnés à la vente, au-dessus de la valeur`);
  }
  return parts;
}

/** Le bilan du staff en fin de saison, pour la boîte de réception ; null s'il n'y a rien à dire. */
export function staffReview(g: Game): string | null {
  if (g.userClubId < 0) return null;
  const parts = DEPT_KEYS.flatMap((d) => tallyParts(g, d));
  return parts.length > 0 ? `Staff : bilan de la saison. ${parts.join(', ')}.` : null;
}

// ---------- Nouvelle saison, anciens joueurs ----------

/** Au début d'une saison : les « gourmands » obtiennent leur augmentation. */
export function staffNewSeason(g: Game): string[] {
  if (g.userClubId < 0) return [];
  const notes: string[] = [];
  for (const m of g.staff.members) {
    if (m.trait !== 'gourmand') continue;
    m.wage = round1(m.wage + GOURMAND_RAISE);
    notes.push(`Staff : ${fullName(m)} (${ROLE_LABEL[m.role].toLowerCase()}) obtient son augmentation de la saison : ${m.wage.toLocaleString('fr-FR')} k€ par journée.`);
  }
  return notes;
}

/** Matchs joués sous tes couleurs à partir desquels un joueur qui prend sa retraite se propose pour ton staff. */
export const LEGEND_APPS = 30;
/** Le métier que prend un ancien joueur, selon son poste. */
const LEGEND_ROLE: Record<Pos, RoleKey> = { G: 'educateur', D: 'defensif', M: 'mental', A: 'offensif' };

/**
 * Un joueur du club prend sa retraite : s'il a assez joué pour toi, il se présente comme candidat (à moitié prix), au
 * métier qui va avec son poste. Sa note grandit avec le nombre de matchs joués au club. Renvoie le message, ou null.
 */
export function legendCandidate(g: Game, p: { first: string; last: string; age: number; pos: Pos }, apps: number): string | null {
  if (g.userClubId < 0 || apps < LEGEND_APPS) return null;
  const role = LEGEND_ROLE[p.pos];
  const skill = apps >= 120 ? 4 : apps >= 60 ? 3 : 2;
  const m = makeMember(g, makeRng(hashSeed(g.seed, g.staff.nextId, 7705)), role, skill);
  Object.assign(m, { first: p.first, last: p.last, age: p.age, trait: 'ancien' satisfies TraitKey });
  m.wage = fairWage(m);
  g.staff.candidates.push({ member: m, fee: Math.max(1, Math.round(feeFor(skill) * 0.5)), legend: true });
  return `Staff : ${fullName(m)}, ${apps} matchs sous tes couleurs, raccroche les crampons et se propose comme ${ROLE_LABEL[role].toLowerCase()} (voir les candidats du service).`;
}

// ---------- Débuts de carrière, changement de club, anciennes sauvegardes ----------

/** Le staff d'un club que l'on vient de prendre : rien dans les petites divisions, un chef par service en Division 1. */
export function initStaff(g: Game, withChiefs = false): void {
  g.staff = emptyStaff();
  if (withChiefs) {
    const rng = makeRng(hashSeed(g.seed, g.season, g.userClubId, 7702));
    for (const dept of DEPT_KEYS) g.staff.members.push(makeMember(g, rng, chiefRole(dept), 2, 2));
  }
  ensureCandidates(g);
}

/** Note (et direction du chef) données à la place d'un ancien niveau de staff, de 0 à 3 : aucun effet n'est perdu. */
const OLD_SKILL = [0, 2, 3, 5];
const OLD_LEAD = [0, 2, 3, 4];

/**
 * Convertit le staff d'une ancienne sauvegarde (un niveau de 0 à 3 par poste) en personnes : l'adjoint reste adjoint,
 * le kiné devient une équipe médicale, le recruteur un observateur, un analyste et un négociateur, et le scout un chef
 * scout qui garde la connaissance des pays acquise par le club (avec un second scout s'il menait deux missions).
 */
export function staffFromLevels(g: Game, old: Partial<Record<'adjoint' | 'recruteur' | 'kine' | 'scout', number>>, knowledge?: Record<string, number>): void {
  g.staff = emptyStaff();
  if (g.userClubId < 0) return;
  const rng = makeRng(hashSeed(g.seed, g.userClubId, 7703));
  const lvl = (n: number | undefined): number => Math.max(0, Math.min(3, Math.round(n ?? 0)));
  const add = (role: RoleKey, level: number): StaffMember | null => {
    if (level <= 0) return null;
    const m = makeMember(g, rng, role, OLD_SKILL[level], OLD_LEAD[level]);
    g.staff.members.push(m);
    return m;
  };
  add('adjoint', lvl(old.adjoint));
  for (const role of DEPT_ROLES.medical) add(role, lvl(old.kine));
  for (const role of ['observateur', 'analyste', 'negociateur'] as RoleKey[]) add(role, lvl(old.recruteur));
  const boss = add('chefscout', lvl(old.scout));
  if (boss) {
    if (knowledge && Object.keys(knowledge).length > 0) {
      for (const c of COUNTRIES) boss.knowledge![c.id] = knowledge[c.id] ?? boss.knowledge![c.id];
    }
    for (const m of g.scouting?.missions ?? []) m.scoutId = boss.id;
    if (lvl(old.scout) >= 3) add('scout', 1);
  }
  ensureCandidates(g);
}
