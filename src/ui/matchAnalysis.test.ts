// Tests de l'analyse d'un match : ses chiffres racontent bien le match du fichier, et restent vraisemblables.

import { describe, expect, it } from 'vitest';
import { createUserMatch, startCareer } from '../core/game';
import { stepMinute } from '../core/match';
import { simulateSpatial } from '../core/spatialMatch';
import { createWorld } from '../core/world';
import { analyzeMatch, HEAT, heatOf } from './matchAnalysis';
import { recordMatch, recordSpatialMatch, type MatchFile } from './replay';

/** Un match joué par le noyau, et son fichier. */
function spatialFile(seed: number): MatchFile {
  const g = createWorld(seed);
  startCareer(g, 33);
  const { match: m, pm } = createUserMatch(g)!;
  const live = simulateSpatial(m, pm);
  const clubs = [g.clubs[m.teams[0].clubId], g.clubs[m.teams[1].clubId]] as const;
  return recordSpatialMatch({ m, pm, clubs, title: 'Journée 1', weather: 'clear', live });
}

describe('l’analyse d’un match joué par le noyau', () => {
  const file = spatialFile(31);
  const a = analyzeMatch(file);

  it('reprend le score, les tirs, les buts attendus et la possession du match', () => {
    expect(a.detailed).toBe(true);
    expect(a.teams[0].goals).toBe(file.match.score[0]);
    expect(a.teams[1].goals).toBe(file.match.score[1]);
    const shotEvents = file.events.filter((e) => ['goal', 'save', 'miss', 'post'].includes(e.type) && e.xg !== undefined);
    expect(a.shots.length).toBe(shotEvents.length);
    expect(a.teams[0].possession + a.teams[1].possession).toBe(100);
    expect(a.teams[0].possession).toBe(file.match.possession);
    for (const s of [0, 1] as const) {
      const curve = a.xgByMinute[s];
      expect(curve.length).toBe(a.minutes + 1);
      for (let m = 1; m < curve.length; m++) expect(curve[m]).toBeGreaterThanOrEqual(curve[m - 1]);
      expect(curve[a.minutes]).toBeCloseTo(a.teams[s].xg, 1);
      // Chaque tir part du terrain, et du bon côté : vers le but que l'équipe attaque.
      for (const sh of a.shots.filter((x) => x.side === s)) {
        expect(sh.x).toBeGreaterThanOrEqual(0);
        expect(sh.x).toBeLessThanOrEqual(105);
        if (s === 0) expect(sh.x).toBeGreaterThan(52.5);
        else expect(sh.x).toBeLessThan(52.5);
      }
    }
  });

  it('compte des passes, des distances et des temps de jeu vraisemblables', () => {
    for (const s of [0, 1] as const) {
      const t = a.teams[s];
      expect(t.passes!).toBeGreaterThan(150);
      expect(t.passesOk! / t.passes!).toBeGreaterThan(0.45);
      // Une équipe court une centaine de kilomètres.
      expect(t.distance!).toBeGreaterThan(80000);
      expect(t.distance!).toBeLessThan(140000);
      expect(t.passesOk! / t.passes!).toBeLessThan(0.97);
    }
    // Les joueurs de champ restés tout le match (un gardien court bien moins).
    const full = a.players.filter((p) => p.minutes >= 88 && p.pos !== 'G');
    expect(full.length).toBeGreaterThanOrEqual(12);
    for (const p of full) {
      expect(p.distance).toBeGreaterThan(3000);
      expect(p.distance).toBeLessThan(16000);
      expect(p.at).not.toBeNull();
    }
    // Les liens du réseau de passes relient des joueurs de la même équipe.
    for (const s of [0, 1] as const) {
      for (const l of a.links[s]) {
        expect(a.players.find((p) => p.id === l.a)?.side).toBe(s);
        expect(a.players.find((p) => p.id === l.b)?.side).toBe(s);
      }
      expect(a.links[s].reduce((n, l) => n + l.count, 0)).toBe(a.teams[s].passesOk);
    }
  });

  it('dessine des cartes de chaleur qui couvrent le temps de jeu', () => {
    const p = a.players.find((x) => x.minutes >= 88)!;
    const grid = a.heat.get(p.id)!;
    expect(grid.length).toBe(HEAT.cols * HEAT.rows);
    const seconds = grid.reduce((n, v) => n + v, 0);
    expect(seconds / 60).toBeCloseTo(p.minutes, -1);
    const team = heatOf(a, a.players.filter((x) => x.side === 0).map((x) => x.id));
    expect(Math.max(...team)).toBeCloseTo(1, 5);
    expect(Math.min(...team)).toBeGreaterThanOrEqual(0);
  });
});

describe('l’analyse d’un match du moteur par temps forts', () => {
  it('s’en tient aux chiffres et aux tirs', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const { match: m, pm } = createUserMatch(g)!;
    while (!m.finished) stepMinute(m, pm);
    const file = recordMatch({ m, pm, clubs: [g.clubs[m.teams[0].clubId], g.clubs[m.teams[1].clubId]], title: 'Journée 1', weather: 'clear', steps: [] });
    const a = analyzeMatch(file);
    expect(a.detailed).toBe(false);
    expect(a.teams[0].passes).toBeNull();
    expect(a.teams[0].goals).toBe(file.match.score[0]);
    expect(a.links[0]).toEqual([]);
  });
});
