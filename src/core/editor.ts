// L'éditeur du monde : renommer tout (les clubs, voir identity.ts ; les joueurs ; les divisions de chaque pays) et le bac
// à sable (l'âge, le poste, les notes et le potentiel d'un joueur).
//
// Renommer ne change rien au jeu. Le bac à sable, si : pendant une carrière, la première retouche la marque « monde
// modifié » (Game.edited), une mention qu'on retrouve dans Mes carrières, au Palmarès et sur les défis entre amis. Avant
// la carrière (le monde de l'écran « Choisis ton club », ou celui d'un fichier monde : voir worldFile.ts), rien n'est
// marqué : c'est le monde de départ, comme une base de données qu'on se serait faite.

import { SPOT_LINE, spotOf, type Spot } from './attributes';
import { BUILDING_KEYS, BUILDING_LABEL } from './economy';
import { SEAT_MAX, seatsOf } from './stadium';
import { DEPT_BUILDING, deptCapacity, DEPT_KEYS, isChief, memberById, membersOf, ROLE_LABEL, SKILL_MAX } from './staff';
import { COUNTRY, defaultLeagueName, type CountryId } from './countries';
import { wageBudget } from './finances';
import { tell } from './inbox';
import { ovr } from './ratings';
import type { BuildingKey, Game, Player } from './types';
import { round1 } from './util';
import { MAX_LEVEL, wageBill } from './values';
import { DIVISIONS } from './world';

export const FIRST_MAX = 20;
export const LAST_MAX = 24;
export const AGE_MIN = 15;
export const AGE_MAX = 45;
/** Les notes vont de 5 à 99, comme celles que tire la création du monde. */
export const NOTE_MIN = 5;
export const NOTE_MAX = 99;
export const LEAGUE_MIN = 3;
export const LEAGUE_MAX = 24;

/** Ce qu'on peut changer d'un joueur : son nom, et dans le bac à sable, le reste. */
export interface PlayerEdit {
  first: string;
  last: string;
  age: number;
  spot: Spot;
  att: number;
  def: number;
  phy: number;
  men: number;
  pot: number;
}

export const playerEditOf = (p: Player): PlayerEdit => ({
  first: p.first, last: p.last, age: p.age, spot: spotOf(p), att: p.att, def: p.def, phy: p.phy, men: p.men, pot: p.pot,
});

const cleanText = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** Des lettres, des espaces, des tirets, des apostrophes et des points (« J.-P. », « D'Angelo ») ; une lettre d'abord. */
const PERSON = /^\p{L}[\p{L} '’.-]*$/u;

/** La modification telle qu'elle sera gardée : espaces superflus retirés. */
export const cleanEdit = (e: PlayerEdit): PlayerEdit => ({ ...e, first: cleanText(e.first), last: cleanText(e.last) });

/** Le joueur tel qu'il serait après la modification (pour montrer son niveau avant d'enregistrer). */
export const editedPlayer = (p: Player, raw: PlayerEdit): Player => {
  const e = cleanEdit(raw);
  return { ...p, ...e, pos: SPOT_LINE[e.spot] ?? p.pos };
};

/** La modification change-t-elle le jeu (tout, sauf le nom) ? Pendant une carrière, elle la marque. */
export function changesPlay(p: Player, raw: PlayerEdit): boolean {
  const e = cleanEdit(raw);
  return e.age !== p.age || e.spot !== spotOf(p) || e.att !== p.att || e.def !== p.def || e.phy !== p.phy || e.men !== p.men || e.pot !== p.pot;
}

const isInt = (x: number, lo: number, hi: number): boolean => Number.isInteger(x) && x >= lo && x <= hi;

/** Pourquoi cette modification n'est pas possible (null si elle l'est). */
export function playerEditRefusal(g: Game, playerId: number, raw: PlayerEdit): string | null {
  const p = g.players.find((x) => x.id === playerId);
  if (!p) return 'Ce joueur n’est plus là.';
  const e = cleanEdit(raw);
  if (e.first.length < 1 || e.first.length > FIRST_MAX || !PERSON.test(e.first)) return `Le prénom doit faire de 1 à ${FIRST_MAX} lettres (espaces, tirets et apostrophes permis).`;
  if (e.last.length < 1 || e.last.length > LAST_MAX || !PERSON.test(e.last)) return `Le nom doit faire de 1 à ${LAST_MAX} lettres (espaces, tirets et apostrophes permis).`;
  if (!(e.spot in SPOT_LINE)) return 'Choisis un poste.';
  if (!isInt(e.age, AGE_MIN, AGE_MAX)) return `L’âge va de ${AGE_MIN} à ${AGE_MAX} ans.`;
  for (const k of ['att', 'def', 'phy', 'men'] as const) if (!isInt(e[k], NOTE_MIN, NOTE_MAX)) return `Les notes vont de ${NOTE_MIN} à ${NOTE_MAX}.`;
  if (!isInt(e.pot, NOTE_MIN, NOTE_MAX)) return `Le potentiel va de ${NOTE_MIN} à ${NOTE_MAX}.`;
  const level = ovr(editedPlayer(p, e));
  if (e.pot < level) return `Le potentiel ne peut pas être sous son niveau à ce poste (${level}).`;
  return null;
}

/** Pendant une carrière, la première retouche qui change le jeu la marque « monde modifié », une fois pour toutes. */
function markEdited(g: Game, what: string): void {
  if (g.userClubId < 0 || g.edited) return;
  g.edited = { season: g.season, round: g.round };
  tell(g, `Tu as retouché ${what} dans l’éditeur : ta carrière porte désormais la mention « monde modifié ».`);
}

/** Modifie un joueur. Renvoie false si la modification n'est pas possible. */
export function editPlayer(g: Game, playerId: number, raw: PlayerEdit): boolean {
  if (playerEditRefusal(g, playerId, raw)) return false;
  const p = g.players.find((x) => x.id === playerId)!;
  const e = cleanEdit(raw);
  if (changesPlay(p, e)) {
    markEdited(g, 'un joueur');
    if (e.spot !== spotOf(p)) {
      p.pos = SPOT_LINE[e.spot];
      p.spot = e.spot;
      delete p.retrain;
      // Sa place dans la composition ne lui va peut-être plus : la composition est refaite.
      const club = g.clubs[p.clubId];
      if (club?.lineup.includes(p.id)) club.lineup = [];
    }
    p.age = e.age;
    p.att = e.att;
    p.def = e.def;
    p.phy = e.phy;
    p.men = e.men;
    p.pot = e.pot;
    // Son potentiel est désormais connu exactement.
    delete p.hidden;
  }
  p.first = e.first;
  p.last = e.last;
  return true;
}

/** Les noms des divisions d'un pays, de la première à la quatrième ('' : le nom d'origine). */
export const leagueNamesOf = (g: Game, country: CountryId): string[] =>
  Array.from({ length: DIVISIONS }, (_, tier) => g.leagueNames?.[country]?.[tier] ?? '');

/** Pourquoi ces noms de divisions ne sont pas possibles (null s'ils le sont). Un nom vide rend le nom d'origine. */
export function leagueNamesRefusal(raw: string[]): string | null {
  const names = raw.map(cleanText);
  for (const n of names) {
    if (n === '') continue;
    if (n.length < LEAGUE_MIN || n.length > LEAGUE_MAX) return `Un nom de division fait de ${LEAGUE_MIN} à ${LEAGUE_MAX} caractères.`;
    if (!/^[\p{L}\p{N}][\p{L}\p{N} '’.-]*$/u.test(n)) return 'Un nom de division ne peut contenir que des lettres, des chiffres, des espaces, des tirets et des apostrophes.';
  }
  const shown = names.map((n, tier) => (n || defaultLeagueName(tier)).toLowerCase());
  if (new Set(shown).size < shown.length) return 'Deux divisions du pays porteraient le même nom.';
  return null;
}

/** Renomme les divisions d'un pays. Renvoie false si ces noms ne sont pas possibles. */
export function renameLeagues(g: Game, country: CountryId, raw: string[]): boolean {
  if (raw.length !== DIVISIONS || !(country in COUNTRY) || leagueNamesRefusal(raw)) return false;
  const names = raw.map(cleanText);
  const all = { ...(g.leagueNames ?? {}) };
  if (names.every((n) => n === '')) delete all[country];
  else all[country] = names;
  if (Object.keys(all).length > 0) g.leagueNames = all;
  else delete g.leagueNames;
  return true;
}

// ---------- Les budgets d'un club ----------
//
// Pendant une carrière seulement (les caisses des clubs se fixent au début de la carrière) : la caisse de chaque club
// (pour le sien, c'est aussi son budget de transferts) et, pour le sien, le budget de salaires de la saison. Il tient
// jusqu'à la fin de la saison ; la direction en fixe un nouveau à la suivante. Comme le bac à sable, une retouche marque
// la carrière « monde modifié ».

/** La caisse va de 0 à 999 999 k€ ; le budget de salaires, de 0,1 à 9 999 k€ par journée. */
export const CASH_MAX = 999_999;
export const WAGES_MIN = 0.1;
export const WAGES_MAX = 9_999;

/** Les budgets d'un club : sa caisse, et pour le club du joueur, son budget de salaires par journée. */
export interface BudgetEdit {
  cash: number;
  wages?: number;
}

/** Les budgets d'un club tels qu'ils sont, ou null s'il n'en a pas (avant la carrière, club sans caisse connue). */
export function budgetsOf(g: Game, clubId: number): BudgetEdit | null {
  if (g.userClubId < 0) return null;
  if (clubId === g.userClubId) return { cash: g.cash, wages: wageBudget(g) };
  const c = g.clubs[clubId];
  return c && c.cash !== undefined ? { cash: c.cash } : null;
}

/** Pourquoi ces budgets ne sont pas possibles (null s'ils le sont). */
export function budgetEditRefusal(g: Game, clubId: number, b: BudgetEdit): string | null {
  const now = budgetsOf(g, clubId);
  if (!now) return 'Ce club n’a pas de budget à retoucher.';
  if (!Number.isFinite(b.cash) || b.cash < 0 || b.cash > CASH_MAX) return `La caisse va de 0 à ${CASH_MAX.toLocaleString('fr-FR')} k€.`;
  if (clubId === g.userClubId) {
    if (b.wages === undefined || !Number.isFinite(b.wages) || b.wages < WAGES_MIN || b.wages > WAGES_MAX) {
      return `Le budget de salaires va de ${WAGES_MIN.toLocaleString('fr-FR')} à ${WAGES_MAX.toLocaleString('fr-FR')} k€ par journée.`;
    }
  }
  return null;
}

/** Retouche les budgets d'un club. Renvoie false si ce n'est pas possible. */
export function editBudgets(g: Game, clubId: number, raw: BudgetEdit): boolean {
  if (budgetEditRefusal(g, clubId, raw)) return false;
  const now = budgetsOf(g, clubId)!;
  const cash = round1(raw.cash);
  const wages = raw.wages === undefined ? undefined : round1(raw.wages);
  if (cash === round1(now.cash) && (wages === undefined || wages === round1(now.wages ?? 0))) return true;
  markEdited(g, clubId === g.userClubId ? 'les budgets de ton club' : `la caisse de ${g.clubs[clubId].name}`);
  if (clubId !== g.userClubId) {
    g.clubs[clubId].cash = cash;
    return true;
  }
  g.cash = cash;
  if (wages !== undefined) {
    // Le budget tient jusqu'à la fin de la saison ; sous la masse salariale, aucune arrivée sans départ (« gelé »).
    g.wageBudget = { season: g.season, clubId: g.userClubId, owner: g.owner?.kind ?? null, amount: wages, frozen: wages < wageBill(g) };
  }
  return true;
}

// ---------- Les installations et le staff du club du joueur ----------
// Pendant une carrière seulement : le niveau de chaque bâtiment (le stade donne sa capacité), les places VIP et les loges,
// et chaque membre du staff (son nom, sa note, sa direction pour un chef de service). Changer un nom ne change rien au
// jeu ; le reste marque la carrière « monde modifié ».

/** Les installations : le niveau de chaque bâtiment (1 à 5), les places VIP et les loges (0 à 3). */
export interface InfraEdit {
  buildings: Record<BuildingKey, number>;
  vip: number;
  loges: number;
}

/** Les installations du club du joueur telles qu'elles sont, ou null avant la carrière. */
export function infraOf(g: Game): InfraEdit | null {
  if (g.userClubId < 0) return null;
  const s = seatsOf(g);
  return { buildings: { ...g.buildings }, vip: s.vip, loges: s.loges };
}


/** Pourquoi ces installations ne sont pas possibles (null si elles le sont). */
export function infraEditRefusal(g: Game, raw: InfraEdit): string | null {
  if (!infraOf(g)) return 'Les installations se retouchent pendant une carrière.';
  if (BUILDING_KEYS.some((k) => !isInt(raw.buildings[k], 1, MAX_LEVEL))) return `Chaque bâtiment va du niveau 1 au niveau ${MAX_LEVEL}.`;
  if (!isInt(raw.vip, 0, SEAT_MAX) || !isInt(raw.loges, 0, SEAT_MAX)) return `Places VIP et loges vont de 0 à ${SEAT_MAX}.`;
  // Un service ne perd pas de poste occupé : il faut d'abord libérer quelqu'un.
  const then = { ...g, buildings: raw.buildings } as Game;
  for (const dept of DEPT_KEYS) {
    const n = membersOf(g, dept).length;
    if (deptCapacity(then, dept) < n) return `${BUILDING_LABEL[DEPT_BUILDING[dept]]} : ${n} personnes y travaillent, il ne peut pas descendre si bas.`;
  }
  return null;
}

/** Retouche les installations du club du joueur. Renvoie false si ce n'est pas possible. */
export function editInfra(g: Game, raw: InfraEdit): boolean {
  if (infraEditRefusal(g, raw)) return false;
  const now = infraOf(g)!;
  const changed = BUILDING_KEYS.filter((k) => raw.buildings[k] !== now.buildings[k]);
  const seats = raw.vip !== now.vip || raw.loges !== now.loges;
  if (changed.length === 0 && !seats) return true;
  markEdited(g, 'les installations de ton club');
  // Un chantier en cours sur ce qu'on vient de fixer n'a plus lieu d'être.
  const w = g.works;
  if (w && ((w.kind === 'stade' && changed.includes('stade')) || (w.kind === 'vip' && raw.vip !== now.vip) || (w.kind === 'loges' && raw.loges !== now.loges))) delete g.works;
  g.buildings = { ...raw.buildings };
  g.seats = { vip: raw.vip, loges: raw.loges };
  return true;
}

/** Ce qu'on peut changer d'un membre du staff : son nom, sa note (1 à 5) et, pour un chef de service, sa direction. */
export interface StaffEdit {
  first: string;
  last: string;
  skill: number;
  lead?: number;
}

export const staffEditOf = (g: Game, id: number): StaffEdit | null => {
  const m = memberById(g, id);
  return m ? { first: m.first, last: m.last, skill: m.skill, ...(m.lead !== undefined ? { lead: m.lead } : {}) } : null;
};

/** Pourquoi cette retouche n'est pas possible (null si elle l'est). */
export function staffEditRefusal(g: Game, id: number, raw: StaffEdit): string | null {
  const m = memberById(g, id);
  if (g.userClubId < 0 || !m) return 'Choisis un membre du staff.';
  const first = cleanText(raw.first);
  const last = cleanText(raw.last);
  if (first.length < 1 || first.length > FIRST_MAX) return `Le prénom fait 1 à ${FIRST_MAX} caractères.`;
  if (last.length < 1 || last.length > LAST_MAX) return `Le nom fait 1 à ${LAST_MAX} caractères.`;
  if (!isInt(raw.skill, 1, SKILL_MAX)) return `Sa note va de 1 à ${SKILL_MAX}.`;
  if (isChief(m.role) && !isInt(raw.lead ?? 0, 1, SKILL_MAX)) return `Sa direction va de 1 à ${SKILL_MAX}.`;
  return null;
}

/** Retouche un membre du staff. Renvoie false si ce n'est pas possible. */
export function editStaff(g: Game, id: number, raw: StaffEdit): boolean {
  if (staffEditRefusal(g, id, raw)) return false;
  const m = memberById(g, id)!;
  const lead = isChief(m.role) ? raw.lead : undefined;
  if (raw.skill !== m.skill || (lead !== undefined && lead !== m.lead)) markEdited(g, `${ROLE_LABEL[m.role].toLowerCase()} ${m.last}`);
  m.first = cleanText(raw.first);
  m.last = cleanText(raw.last);
  m.skill = raw.skill;
  if (lead !== undefined) m.lead = lead;
  return true;
}
