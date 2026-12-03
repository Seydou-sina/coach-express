import { spotFit, type Spot } from './attributes';
import { FORMATION_DEFS, FORMATION_IDS, placesOf } from './formations';
import { restNeed } from './fresh';
import { formBonus } from './form';
import type { FormationId, Mentality, Player, Pos, Style } from './types';

// Les formations elles-mêmes (leurs rangées de postes, leur forme sur le terrain) sont décrites dans formations.ts.
export const FORMATIONS = FORMATION_DEFS;
export { FORMATION_IDS };
/** Les lignes, des gardiens aux attaquants : l'ordre des effectifs à l'écran. */
export const POS_ORDER: Pos[] = ['G', 'D', 'M', 'A'];

export const STYLES: Style[] = ['possession', 'contre', 'pressing'];
export const MENTALITIES: Mentality[] = ['defensif', 'equilibre', 'offensif'];

export const STYLE_LABEL: Record<Style, string> = {
  possession: 'Possession',
  contre: 'Contre-attaque',
  pressing: 'Pressing',
};
export const MENTALITY_LABEL: Record<Mentality, string> = {
  defensif: 'Défensif',
  equilibre: 'Équilibré',
  offensif: 'Offensif',
};
export const POS_LABEL: Record<Pos, string> = { G: 'Gardien', D: 'Défenseur', M: 'Milieu', A: 'Attaquant' };

/** Pierre-feuille-ciseaux : chaque style en bat un autre. */
export const BEATS: Record<Style, Style> = {
  pressing: 'possession',
  possession: 'contre',
  contre: 'pressing',
};

/** La ligne de chacune des 11 places d'une formation, dans leur ordre : gardien, puis les rangées de la défense vers l'attaque. */
export function slotsOf(f: FormationId): readonly Pos[] {
  return (SLOTS[f] ??= placesOf(f).map((p) => p.line));
}
const SLOTS: Partial<Record<FormationId, readonly Pos[]>> = {};

/** Le poste précis de chaque place d'une formation, dans le même ordre que `slotsOf`. */
export function spotsOf(f: FormationId): readonly Spot[] {
  return (SPOT_PLAN[f] ??= placesOf(f).map((p) => p.spot));
}
const SPOT_PLAN: Partial<Record<FormationId, readonly Spot[]>> = {};

/** À quel point un joueur est à l'aise loin de sa ligne. */
const FIT: Record<Pos, Record<Pos, number>> = {
  G: { G: 1, D: 0.5, M: 0.5, A: 0.5 },
  D: { G: 0.4, D: 1, M: 0.88, A: 0.75 },
  M: { G: 0.4, D: 0.88, M: 1, A: 0.88 },
  A: { G: 0.4, D: 0.75, M: 0.88, A: 1 },
};

/** Bonus de niveau d'un joueur « en feu ». */
export const FIRE_BONUS = 4;

/**
 * Niveau d'un joueur à un poste donné, tel qu'il compte en match : ses 4 notes, plus sa forme du moment. `spot` : le
 * poste précis de la place qu'il occupe ; sans lui, seule la ligne compte (le niveau d'un joueur en général).
 */
export const levelAt = (p: Player, pos: Pos, spot?: Spot): number => trueLevel(p, pos, spot) + (p.fire ? FIRE_BONUS * FIT[p.pos][pos] : 0);

/** Le niveau d'un joueur à une place d'une formation (son rang dans `slotsOf`), poste précis compris. */
export const levelIn = (p: Player, f: FormationId, i: number): number => levelAt(p, slotsOf(f)[i], spotsOf(f)[i]);

/** Niveau d'un joueur à un poste donné, calculé à partir de ses 4 notes seulement. */
export function trueLevel(p: Player, pos: Pos, spot?: Spot): number {
  let base: number;
  switch (pos) {
    case 'G':
      base = 0.75 * p.def + 0.25 * p.men;
      break;
    case 'D':
      base = 0.6 * p.def + 0.25 * p.phy + 0.15 * p.men;
      break;
    case 'M':
      base = 0.3 * p.att + 0.3 * p.def + 0.2 * p.phy + 0.2 * p.men;
      break;
    default:
      base = 0.6 * p.att + 0.25 * p.phy + 0.15 * p.men;
  }
  return base * FIT[p.pos][pos] * (spot ? spotFit(p, spot) : 1);
}

/** Niveau général : son niveau à son poste naturel. */
export const ovr = (p: Player): number => Math.round(trueLevel(p, p.pos));

/** Potentiel affiché en étoiles (1 à 5). */
export const stars = (pot: number): number => Math.max(1, Math.min(5, Math.round((pot - 38) / 10)));

/** Remplaçants sur la feuille de match : les autres joueurs restent en réserve. */
export const BENCH_SIZE = 7;

/** Le meilleur banc possible : un gardien, puis les meilleurs joueurs de champ, hors titulaires. */
export function autoBench(squad: Player[], on: number[], keep: number[] = []): number[] {
  const taken = new Set([...on, ...keep]);
  const free = squad.filter((p) => !taken.has(p.id)).sort((a, b) => ovr(b) - ovr(a));
  const out = [...keep];
  if (!keep.some((id) => squad.find((p) => p.id === id)?.pos === 'G')) {
    const keeper = free.find((p) => p.pos === 'G');
    if (keeper && out.length < BENCH_SIZE) out.push(keeper.id);
  }
  for (const p of free) {
    if (out.length >= BENCH_SIZE) break;
    if (!out.includes(p.id)) out.push(p.id);
  }
  return out;
}

/** Un joueur ni blessé ni suspendu. */
export const available = (p: Player): boolean => !(p.out ?? 0) && !(p.banned ?? 0);

/**
 * Garde la composition choisie, mais remplace chaque titulaire indisponible par le meilleur joueur disponible à son poste.
 * S'il ne reste pas assez de joueurs disponibles, des joueurs indisponibles complètent l'équipe.
 */
export function repairLineup(squad: Player[], formation: FormationId, lineup: number[]): number[] {
  const slots = slotsOf(formation);
  const byId = new Map(squad.map((p) => [p.id, p]));
  const out = lineup.map((id) => (byId.has(id) && available(byId.get(id)!) ? id : -1));
  const used = new Set(out.filter((id) => id >= 0));
  for (const allowUnavailable of [false, true]) {
    slots.forEach((s, i) => {
      if (out[i] !== -1) return;
      let best: Player | undefined;
      for (const p of squad) {
        if (used.has(p.id) || (!allowUnavailable && !available(p))) continue;
        if (!best || levelAt(p, s) > levelAt(best, s)) best = p;
      }
      if (best) {
        out[i] = best.id;
        used.add(best.id);
      }
    });
  }
  return out;
}

/** Toutes les façons de ranger `n` éléments (n ≤ 5 : 120 au plus), une fois pour toutes. */
const PERMS: number[][][] = [];
function permsOf(n: number): number[][] {
  if (PERMS[n]) return PERMS[n];
  const out: number[][] = [];
  const walk = (cur: number[], rest: number[]): void => {
    if (rest.length === 0) out.push(cur);
    for (let k = 0; k < rest.length; k++) walk([...cur, rest[k]], [...rest.slice(0, k), ...rest.slice(k + 1)]);
  };
  walk([], Array.from({ length: n }, (_, k) => k));
  return (PERMS[n] = out);
}

/**
 * Range chaque ligne d'un onze au mieux de ses postes précis : le latéral gauche à gauche, le milieu défensif devant la
 * défense. D'abord, un joueur de la ligne laissé de côté prend la place d'un titulaire s'il y vaut mieux que lui (un vrai
 * latéral plutôt qu'un troisième défenseur central un peu meilleur) ; puis les joueurs de la ligne s'échangent leurs
 * places pour le meilleur total. `level` : ce que vaut un joueur à une place (son rang dans la formation).
 */
function arrangeSpots(squad: Player[], formation: FormationId, lineup: number[], used: Set<number>, level: (p: Player, i: number) => number): void {
  const slots = slotsOf(formation);
  const byId = new Map(squad.map((p) => [p.id, p]));
  for (const pos of ['D', 'M', 'A'] as Pos[]) {
    const idx = slots.map((s, i) => (s === pos ? i : -1)).filter((i) => i >= 0 && byId.get(lineup[i])?.pos === pos);
    if (idx.length === 0) continue;
    const spare = squad.filter((p) => p.pos === pos && !used.has(p.id));
    for (const i of idx) {
      let cur = byId.get(lineup[i])!;
      for (const p of spare) {
        if (used.has(p.id) || level(p, i) <= level(cur, i)) continue;
        // Le titulaire ne sort que s'il n'est mieux nulle part ailleurs sur sa ligne : sinon l'échange des places suffit.
        if (idx.some((j) => j !== i && level(cur, j) > level(byId.get(lineup[j])!, j))) continue;
        used.delete(cur.id);
        used.add(p.id);
        lineup[i] = p.id;
        cur = p;
      }
    }
    const players = idx.map((i) => byId.get(lineup[i])!);
    // Ce que vaut chaque joueur à chaque place de la ligne, calculé une fois : les essais ne font plus qu'additionner.
    const worth = players.map((q) => idx.map((i) => level(q, i)));
    let best = permsOf(idx.length)[0];
    let top = -Infinity;
    for (const perm of permsOf(idx.length)) {
      let sum = 0;
      for (let k = 0; k < idx.length; k++) sum += worth[perm[k]][k];
      if (sum > top + 1e-9) {
        top = sum;
        best = perm;
      }
    }
    idx.forEach((i, k) => (lineup[i] = players[best[k]].id));
  }
}

/**
 * Choisit le meilleur onze pour une formation.
 * On place d'abord les joueurs à leur poste naturel, puis on complète avec les meilleurs restants.
 */
export function autoLineup(squad: Player[], formation: FormationId, exclude?: Iterable<number>, rotate = false): number[] {
  const slots = slotsOf(formation);
  // Avec rotation, la fatigue et la forme du jour comptent : un titulaire entamé ou en doute passe derrière un
  // remplaçant frais ou en confiance de niveau proche.
  const fitLevel = rotate ? restedLevel : levelAt;
  const used = new Set<number>(exclude);
  const out: number[] = new Array(slots.length).fill(-1);

  for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
    const cands = squad
      .filter((p) => p.pos === pos && !used.has(p.id))
      .sort((a, b) => fitLevel(b, pos) - fitLevel(a, pos));
    let k = 0;
    slots.forEach((s, i) => {
      if (s === pos && k < cands.length) {
        out[i] = cands[k].id;
        used.add(cands[k].id);
        k++;
      }
    });
  }

  slots.forEach((s, i) => {
    if (out[i] !== -1) return;
    let best: Player | undefined;
    for (const p of squad) {
      if (used.has(p.id)) continue;
      if (!best || fitLevel(p, s) > fitLevel(best, s)) best = p;
    }
    if (best) {
      out[i] = best.id;
      used.add(best.id);
    }
  });

  const spots = spotsOf(formation);
  arrangeSpots(squad, formation, out, used, (p, i) => fitLevel(p, slots[i], spots[i]));
  return out;
}

/** Le niveau d'un joueur à un poste ce jour-là : fatigue et forme du moment comprises. */
export function restedLevel(p: Player, pos: Pos, spot?: Spot): number {
  return levelAt(p, pos, spot) - restNeed(p) + formBonus(p);
}
