// L'analyse : buts attendus (xG), statistiques des joueurs et de l'équipe sur la saison.
// Le xG d'un tir est la chance de but d'une telle occasion pour un tireur moyen face à un gardien moyen :
// il ne dit pas si le tireur était bon, seulement si l'occasion l'était.

import type { MatchEvent, MatchResult, PlayerMap } from './match';
import type { Game } from './types';

/** Les événements qui sont des tirs. */
export const isShotEvent = (e: MatchEvent): boolean => e.type === 'goal' || e.type === 'save' || e.type === 'miss' || e.type === 'post';

/** xG d'un camp à partir des événements (les tirs qui ont une valeur xG). */
export const xgOf = (events: MatchEvent[], side: 0 | 1): number =>
  Math.round(events.filter((e) => e.side === side && isShotEvent(e)).reduce((s, e) => s + (e.xg ?? 0), 0) * 100) / 100;

export interface PlayerLine {
  playerId: number;
  shots: number;
  xg: number;
  assists: number;
  saves: number;
}

/** Les chiffres de chaque joueur dans un match : tirs, xG, passes décisives, arrêts du gardien. */
export function playerLines(events: MatchEvent[], keepers: [number, number]): PlayerLine[] {
  const by = new Map<number, PlayerLine>();
  const line = (id: number): PlayerLine => {
    let l = by.get(id);
    if (!l) by.set(id, (l = { playerId: id, shots: 0, xg: 0, assists: 0, saves: 0 }));
    return l;
  };
  for (const e of events) {
    if (e.side === -1 || e.playerId === undefined) continue;
    if (isShotEvent(e)) {
      const l = line(e.playerId);
      l.shots++;
      l.xg = Math.round((l.xg + (e.xg ?? 0)) * 100) / 100;
    }
    if (e.type === 'goal' && e.assistId !== undefined) line(e.assistId).assists++;
    if (e.type === 'save') line(keepers[e.side === 0 ? 1 : 0]).saves++;
  }
  return [...by.values()];
}

/** Ajoute les chiffres d'un match à la saison de chaque joueur. */
export function recordPlayerStats(r: MatchResult, pm: PlayerMap): void {
  for (const l of r.lines ?? []) {
    const p = pm.get(l.playerId);
    if (!p) continue;
    p.shots = (p.shots ?? 0) + l.shots;
    p.xg = Math.round(((p.xg ?? 0) + l.xg) * 100) / 100;
    p.assists = (p.assists ?? 0) + l.assists;
    p.saves = (p.saves ?? 0) + l.saves;
  }
}

/** Ajoute un match du club du joueur aux chiffres de l'équipe pour la saison (championnat et coupes). */
export function recordTeamStats(g: Game, r: MatchResult, side: 0 | 1): void {
  if (!g.teamStats || g.teamStats.season !== g.season) {
    g.teamStats = { season: g.season, played: 0, gf: 0, ga: 0, xgf: 0, xga: 0, shots: 0, shotsAgainst: 0, possession: 0 };
  }
  const t = g.teamStats;
  const other = side === 0 ? 1 : 0;
  const goals = [r.hg, r.ag];
  t.played++;
  t.gf += goals[side];
  t.ga += goals[other];
  t.xgf = Math.round((t.xgf + (r.xg?.[side] ?? 0)) * 100) / 100;
  t.xga = Math.round((t.xga + (r.xg?.[other] ?? 0)) * 100) / 100;
  t.shots += r.shots[side];
  t.shotsAgainst += r.shots[other];
  t.possession += side === 0 ? r.possession : 1 - r.possession;
}

/** Ce que dit l'écart entre buts et xG, en clair. */
export function finishingWord(goals: number, xg: number): string {
  const d = goals - xg;
  if (d >= 3) return 'Ton équipe marque bien plus que ses occasions ne le promettent : réalisme… ou chance.';
  if (d <= -3) return 'Ton équipe marque moins que ses occasions ne le promettent : un problème de finition.';
  return 'Ton équipe marque à peu près ce que ses occasions promettent.';
}
