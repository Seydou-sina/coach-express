// La cérémonie de fin de saison : les prix du club (joueur de la saison, buteur, révélation, onze type, plus beau match,
// meilleur service du staff) et les chiffres de la saison. Tout se calcule avant le passage à la saison suivante,
// tant que les statistiques des joueurs sont celles de la saison qui se termine.
// Et les prix de toute la division, où les joueurs du club sont en concurrence avec ceux des autres clubs.

import { seasonRating } from './contracts';
import { grantBadges } from './hooks';
import { clubValue, valueGain } from './owner';
import { slotsOf } from './ratings';
import { DEPT_KEYS, DEPT_LABEL, fullName, membersOf, powerOf, ROLE_LABEL, seasonTally, tallyParts } from './staff';
import type { DeptKey, FormationId, Game, Player, Pos } from './types';
import { leagueName } from './countries';

export type AwardId = 'best' | 'scorer' | 'assists' | 'young' | 'motm' | 'keeper' | 'match' | 'staff';

export interface Award {
  id: AwardId;
  title: string;
  /** Le lauréat (un joueur, un membre du staff, ou le match). */
  name: string;
  detail: string;
  playerId?: number;
}

export interface SeasonAwards {
  awards: Award[];
  /** Le onze type de la saison, dans l'ordre des postes de la formation. */
  eleven: { playerId: number; name: string; pos: Pos; rating: number | null }[];
  formation: FormationId;
  /** Les chiffres de la saison. */
  figures: { label: string; value: string }[];
}

const full = (p: Player): string => `${p.first} ${p.last}`;
const short = (p: Player): string => `${p.first[0]}. ${p.last}`;
const fr = (x: number, digits = 1): string => x.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n > 1 ? many : one}`;
/** La note moyenne exacte (pour départager) ; l'affichage, lui, l'arrondit au dixième. */
const ratingOf = (p: Player): number => (p.rn ? (p.rsum ?? 0) / p.rn : 0);

/** Les matchs de championnat du club cette saison, vus de son côté. */
function leagueGames(g: Game): { round: number; opp: number; gf: number; ga: number; home: boolean }[] {
  const me = g.userClubId;
  const out: { round: number; opp: number; gf: number; ga: number; home: boolean }[] = [];
  for (const f of g.fixtures.flat()) {
    if (f.hg === null || f.ag === null || (f.home !== me && f.away !== me)) continue;
    const home = f.home === me;
    out.push({ round: f.round, opp: home ? f.away : f.home, gf: home ? f.hg : f.ag, ga: home ? f.ag : f.hg, home });
  }
  return out.sort((a, b) => a.round - b.round);
}

/** Ce que vaut le travail d'un service sur la saison, pour désigner le meilleur. */
function deptScore(g: Game, dept: DeptKey): number {
  const t = seasonTally(g);
  if (!t) return 0;
  if (dept === 'medical') return t.spared * 3 + t.shortened * 2 + t.care / 2;
  if (dept === 'entrainement') return t.coached;
  if (dept === 'recrutement') return t.signed * 2 + t.saved / 10;
  return 0;
}

/** Les prix et les chiffres de la saison du club du joueur. */
export function seasonAwards(g: Game): SeasonAwards {
  const club = g.clubs[g.userClubId];
  const squad = g.players.filter((p) => p.clubId === g.userClubId);
  const most = Math.max(0, ...squad.map((p) => p.rn ?? 0));
  // Il faut avoir assez joué pour prétendre à un prix : 40 % des matchs du joueur le plus utilisé, 3 au moins.
  const enough = Math.max(3, Math.round(most * 0.4));
  const regular = squad.filter((p) => (p.rn ?? 0) >= enough);
  // Le même ordre que pour les prix de la division : le joueur de la saison du club est le même dans les deux.
  const byRating = (a: Player, b: Player): number => ratingOf(b) - ratingOf(a) || (b.motm ?? 0) - (a.motm ?? 0) || b.goals - a.goals || a.id - b.id;
  const awards: Award[] = [];

  const best = [...regular].sort(byRating)[0];
  if (best) {
    awards.push({
      id: 'best', title: 'Joueur de la saison', name: full(best), playerId: best.id,
      detail: `note moyenne ${fr(ratingOf(best))} sur ${plural(best.rn ?? 0, 'match')}${best.motm ? `, ${best.motm} fois homme du match` : ''}`,
    });
  }
  const scorer = [...squad].sort((a, b) => b.goals - a.goals || (a.apps || 1) - (b.apps || 1) || a.id - b.id)[0];
  if (scorer && scorer.goals > 0) {
    awards.push({ id: 'scorer', title: 'Meilleur buteur', name: full(scorer), playerId: scorer.id, detail: `${plural(scorer.goals, 'but')} en ${plural(scorer.apps, 'match')}` });
  }
  const passer = [...squad].sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || a.id - b.id)[0];
  if (passer && (passer.assists ?? 0) > 0) {
    awards.push({ id: 'assists', title: 'Meilleur passeur', name: full(passer), playerId: passer.id, detail: plural(passer.assists ?? 0, 'passe décisive', 'passes décisives') });
  }
  // La révélation : le meilleur des 21 ans et moins (un autre que le joueur de la saison, s'il y en a un).
  const kids = squad.filter((p) => p.age <= 21 && (p.rn ?? 0) >= Math.max(3, Math.round(enough / 2))).sort(byRating);
  const young = kids.find((p) => p.id !== best?.id) ?? kids[0];
  if (young) {
    awards.push({ id: 'young', title: 'Révélation', name: full(young), playerId: young.id, detail: `${young.age} ans, note moyenne ${fr(ratingOf(young))} sur ${plural(young.rn ?? 0, 'match')}` });
  }
  const star = [...squad].sort((a, b) => (b.motm ?? 0) - (a.motm ?? 0) || a.id - b.id)[0];
  if (star && (star.motm ?? 0) >= 2 && star.id !== best?.id) {
    awards.push({ id: 'motm', title: 'Homme des grands soirs', name: full(star), playerId: star.id, detail: `${star.motm} fois homme du match` });
  }
  const keeper = squad.filter((p) => p.pos === 'G').sort((a, b) => (b.saves ?? 0) - (a.saves ?? 0) || a.id - b.id)[0];
  if (keeper && (keeper.saves ?? 0) > 0) {
    awards.push({ id: 'keeper', title: 'Dernier rempart', name: full(keeper), playerId: keeper.id, detail: plural(keeper.saves ?? 0, 'arrêt') });
  }

  const games = leagueGames(g);
  const win = [...games].filter((x) => x.gf > x.ga).sort((a, b) => b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf || a.round - b.round)[0];
  if (win) {
    awards.push({
      id: 'match', title: 'Plus beau match', name: `${win.gf}-${win.ga} ${win.home ? 'contre' : 'chez'} ${g.clubs[win.opp].name}`,
      detail: `journée ${win.round + 1}`,
    });
  }

  // Le meilleur service du staff : celui qui a le plus apporté, représenté par sa personne la plus forte.
  const dept = [...DEPT_KEYS].sort((a, b) => deptScore(g, b) - deptScore(g, a))[0];
  if (dept && deptScore(g, dept) > 0) {
    const lead = membersOf(g, dept).sort((a, b) => powerOf(g, b) - powerOf(g, a))[0];
    if (lead) {
      awards.push({
        id: 'staff', title: 'Staff de la saison', name: `${fullName(lead)}, ${ROLE_LABEL[lead.role].toLowerCase()}`,
        detail: `${DEPT_LABEL[dept].toLowerCase()} : ${tallyParts(g, dept).join(', ')}`,
      });
    }
  }

  // Le onze type : à chaque poste de la formation, le mieux noté de ceux qui ont assez joué (sinon, le mieux noté tout court).
  const formation = club.tactic.formation;
  const used = new Set<number>();
  const eleven = slotsOf(formation).map((pos) => {
    const free = squad.filter((p) => !used.has(p.id));
    const pick =
      free.filter((p) => p.pos === pos && (p.rn ?? 0) >= enough).sort(byRating)[0] ??
      free.filter((p) => p.pos === pos).sort((a, b) => (b.rn ?? 0) - (a.rn ?? 0) || byRating(a, b))[0] ??
      free.sort((a, b) => (b.rn ?? 0) - (a.rn ?? 0) || byRating(a, b))[0];
    if (pick) used.add(pick.id);
    return pick ? { playerId: pick.id, name: short(pick), pos, rating: seasonRating(pick) } : null;
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  const w = games.filter((x) => x.gf > x.ga).length;
  const d = games.filter((x) => x.gf === x.ga).length;
  const l = games.length - w - d;
  const figures: { label: string; value: string }[] = [];
  if (games.length > 0) {
    figures.push({ label: 'Championnat', value: `${plural(w, 'victoire')}, ${plural(d, 'nul')}, ${plural(l, 'défaite')}` });
    figures.push({ label: 'Buts', value: `${games.reduce((s, x) => s + x.gf, 0)} marqués, ${games.reduce((s, x) => s + x.ga, 0)} encaissés` });
    figures.push({ label: 'Matchs sans encaisser', value: `${games.filter((x) => x.ga === 0).length}` });
  }
  const t = g.teamStats?.season === g.season ? g.teamStats : null;
  if (t && t.played > 0) {
    figures.push({ label: 'Possession moyenne', value: `${Math.round((100 * t.possession) / t.played)} %` });
    figures.push({ label: 'Buts attendus (xG)', value: `${fr(t.xgf)} pour, ${fr(t.xga)} contre` });
    figures.push({ label: 'Tirs par match', value: `${fr(t.shots / t.played)} pour, ${fr(t.shotsAgainst / t.played)} contre` });
  }
  const value = clubValue(g).total;
  const gain = valueGain(g);
  figures.push({ label: 'Valeur du club', value: `${value.toLocaleString('fr-FR')} k€${gain !== null ? ` (${gain >= 0 ? '+' : '−'}${Math.abs(gain).toLocaleString('fr-FR')} cette saison)` : ''}` });
  return { awards, eleven, formation, figures };
}

/** Le palmarès de la saison en une phrase, pour la boîte de réception ; null si personne n'a assez joué. */
export function awardsNote(g: Game): string | null {
  if (g.userClubId < 0) return null;
  const { awards } = seasonAwards(g);
  const say = (id: AwardId, label: string): string | null => {
    const a = awards.find((x) => x.id === id);
    return a ? `${label} ${a.name} (${a.detail})` : null;
  };
  const parts = [say('best', 'joueur de la saison'), say('scorer', 'meilleur buteur'), say('young', 'révélation')].filter((x): x is string => !!x);
  return parts.length > 0 ? `Trophées de la saison ${g.season} : ${parts.join(' ; ')}.` : null;
}

// ---------- Les prix de la division ----------

export interface DivisionAward {
  id: 'best' | 'scorer' | 'young';
  title: string;
  playerId: number;
  name: string;
  clubId: number;
  detail: string;
  /** Un joueur de ton club. */
  mine: boolean;
}

export interface DivisionAwards {
  division: number;
  awards: DivisionAward[];
  /** Le onze type de la division (en 4-4-2), le gardien d'abord. */
  eleven: { playerId: number; name: string; clubId: number; pos: Pos; rating: number | null; mine: boolean }[];
}

/** Le onze type d'une division se compose en 4-4-2. */
export const DIVISION_FORMATION: FormationId = '4-4-2';

/** Les prix de la division du joueur : tous ses clubs concourent, le tien compris. */
export function divisionAwards(g: Game): DivisionAwards {
  const division = g.clubs[g.userClubId].division;
  const all = g.players.filter((p) => g.clubs[p.clubId]?.division === division);
  const most = Math.max(0, ...all.map((p) => p.rn ?? 0));
  // Pour un prix de la division, il faut avoir assez joué : 40 % des matchs du joueur le plus utilisé, comme pour les
  // prix du club (5 matchs au moins), pour que le joueur de la saison du club puisse aussi être celui de la division.
  const enough = Math.max(5, Math.round(most * 0.4));
  const regular = all.filter((p) => (p.rn ?? 0) >= enough);
  const byRating = (a: Player, b: Player): number => ratingOf(b) - ratingOf(a) || (b.motm ?? 0) - (a.motm ?? 0) || b.goals - a.goals || a.id - b.id;
  const mine = (p: Player): boolean => p.clubId === g.userClubId;
  const awards: DivisionAward[] = [];
  const add = (id: DivisionAward['id'], title: string, p: Player | undefined, detail: (p: Player) => string): void => {
    if (p) awards.push({ id, title, playerId: p.id, name: full(p), clubId: p.clubId, detail: detail(p), mine: mine(p) });
  };
  const best = [...regular].sort(byRating)[0];
  add('best', 'Joueur de la saison', best, (p) => `note moyenne ${fr(ratingOf(p))} sur ${plural(p.rn ?? 0, 'match')}`);
  const scorer = [...all].sort((a, b) => b.goals - a.goals || a.apps - b.apps || a.id - b.id)[0];
  add('scorer', 'Meilleur buteur', scorer && scorer.goals > 0 ? scorer : undefined, (p) => `${plural(p.goals, 'but')} en ${plural(p.apps, 'match')}`);
  const young = regular.filter((p) => p.age <= 21).sort(byRating)[0];
  add('young', 'Meilleur jeune', young, (p) => `${p.age} ans, note moyenne ${fr(ratingOf(p))}`);

  const used = new Set<number>();
  const eleven = slotsOf(DIVISION_FORMATION).map((pos) => {
    const pick = regular.filter((p) => p.pos === pos && !used.has(p.id)).sort(byRating)[0];
    if (!pick) return null;
    used.add(pick.id);
    return { playerId: pick.id, name: short(pick), clubId: pick.clubId, pos, rating: seasonRating(pick), mine: mine(pick) };
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  return { division, awards, eleven };
}

/** Moral gagné par un joueur élu joueur de la saison de sa division, ou retenu dans son onze type. */
export const BEST_MORALE = 15;
export const ELEVEN_MORALE = 8;

/**
 * Remet les prix de la division en fin de saison : les joueurs du club qui sont récompensés gagnent du moral, les
 * supporters s'enflamment (+3 pour le joueur de la saison, +1 par joueur dans le onze type, +3 au plus), et deux trophées
 * peuvent se débloquer. Renvoie le message pour la boîte de réception et ce qui entre dans l'histoire du club.
 */
export function settleDivisionAwards(g: Game): { note: string | null; divisionBest?: string; inEleven: number } {
  if (g.userClubId < 0) return { note: null, inEleven: 0 };
  const { division, awards, eleven } = divisionAwards(g);
  if (awards.length === 0) return { note: null, inEleven: 0 };
  const byId = new Map(g.players.map((p) => [p.id, p]));
  const cheer = (id: number, n: number): void => {
    const p = byId.get(id);
    if (p) p.morale = Math.min(100, (p.morale ?? 60) + n);
  };
  const best = awards.find((a) => a.id === 'best');
  const ours = eleven.filter((x) => x.mine);
  const badges: string[] = [];
  let fans = 0;
  if (best?.mine) {
    cheer(best.playerId, BEST_MORALE);
    fans += 3;
    badges.push('mvp');
  }
  for (const x of ours) cheer(x.playerId, ELEVEN_MORALE);
  fans += Math.min(3, ours.length);
  if (ours.length >= 3) badges.push('eleven3');
  g.fans = Math.max(0, Math.min(100, g.fans + fans));
  grantBadges(g, badges);

  const club = (id: number): string => (id === g.userClubId ? 'ton club' : g.clubs[id].name);
  const parts = awards.map((a) => `${a.title.toLowerCase()} ${a.name} (${club(a.clubId)})`);
  parts.push(
    ours.length === 0
      ? 'aucun de tes joueurs dans le onze type'
      : `${plural(ours.length, 'de tes joueurs', 'de tes joueurs')} dans le onze type (${ours.map((x) => x.name).join(', ')})`,
  );
  return { note: `Prix de la ${leagueName(g, division)} : ${parts.join(' ; ')}.`, divisionBest: best?.mine ? best.name : undefined, inEleven: ours.length };
}

/** Le joueur de la saison, pour l'historique des saisons. */
export const playerOfSeason = (g: Game): string | undefined => (g.userClubId < 0 ? undefined : seasonAwards(g).awards.find((a) => a.id === 'best')?.name);
