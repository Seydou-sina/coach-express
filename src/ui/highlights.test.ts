// Tests du résumé d'un match : tous les buts, les plus grosses occasions, dans l'ordre, sans chevauchement.

import { describe, expect, it } from 'vitest';
import { createUserMatch, startCareer } from '../core/game';
import { controlShare, stepMinute } from '../core/match';
import { createWorld } from '../core/world';
import { CHANCE_XG, highlightsOf, MAX_CLIPS, MIN_CLIPS, reelLength } from './highlights';
import { recordMatch, type LineupStep, type MatchFile } from './replay';

/** Un match entier joué comme à l'écran, puis enregistré en fichier rejouable. */
function fileOf(seed: number): MatchFile {
  const g = createWorld(seed);
  startCareer(g, 33);
  const { match: m, pm } = createUserMatch(g)!;
  const steps: LineupStep[] = [];
  const note = (): void => {
    steps.push({
      minute: m.minute,
      on: [[...m.teams[0].on], [...m.teams[1].on]],
      formation: [m.teams[0].tactic.formation, m.teams[1].tactic.formation],
      share: m.minute > 0 ? controlShare(m, pm) : 0.5,
    });
  };
  note();
  while (!m.finished) {
    stepMinute(m, pm);
    note();
  }
  return recordMatch({ m, pm, clubs: [g.clubs[m.teams[0].clubId], g.clubs[m.teams[1].clubId]], title: 'Journée 1', weather: 'clear', steps });
}

describe('le résumé du match', () => {
  it('garde tous les buts, complète avec les grosses occasions, dans l’ordre du temps et sans chevauchement', () => {
    for (const seed of [2024, 7, 91, 5]) {
      const file = fileOf(seed);
      const clips = highlightsOf(file);
      const goals = file.events.filter((e) => e.type === 'goal');
      // Chaque but est dans un extrait.
      for (const g of goals.slice(0, MAX_CLIPS)) expect(clips.some((c) => g.t >= c.start && g.t <= c.end)).toBe(true);
      expect(clips.length).toBeLessThanOrEqual(MAX_CLIPS);
      const chances = file.events.filter((e) => ['save', 'post', 'miss'].includes(e.type) && (e.xg ?? 0) >= CHANCE_XG);
      if (goals.length + chances.length >= MIN_CLIPS + 2) expect(clips.length).toBeGreaterThanOrEqual(Math.min(MIN_CLIPS, 3));
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        expect(c.end).toBeGreaterThan(c.start);
        expect(c.start).toBeGreaterThanOrEqual(0);
        expect(c.end).toBeLessThanOrEqual(file.match.duration);
        if (i > 0) expect(c.start).toBeGreaterThan(clips[i - 1].end);
      }
      // Un résumé reste court : moins d'une minute et demie à vitesse normale.
      expect(reelLength(clips)).toBeLessThan(90);
    }
  });

  it('met les buts de ton équipe en premier quand il y en a plus que le résumé n’en contient', () => {
    const file = fileOf(2024);
    const base = file.events.find((e) => e.type === 'goal') ?? file.events[0];
    // Un match fictif à 12 buts : 6 pour chaque camp, bien espacés.
    const goals = Array.from({ length: 12 }, (_, i) => ({ ...base, type: 'goal' as const, t: 30 + i * 40, minute: 5 + i * 7, side: (i % 2) as 0 | 1, text: `But ${i}` }));
    const many: MatchFile = { ...file, match: { ...file.match, duration: 600 }, events: goals, scenes: [] };
    const clips = highlightsOf(many, 1);
    expect(clips).toHaveLength(MAX_CLIPS);
    expect(clips.filter((c) => c.side === 1)).toHaveLength(6);
    expect(clips.map((c) => c.start)).toEqual([...clips.map((c) => c.start)].sort((a, b) => a - b));
  });

  it('fond en un seul extrait deux actions qui se suivent, en annonçant le but', () => {
    const file = fileOf(2024);
    const base = file.events[0];
    const events = [
      { ...base, type: 'save' as const, t: 100, minute: 20, side: 0 as const, xg: 0.4, text: 'Arrêt !' },
      { ...base, type: 'goal' as const, t: 104, minute: 20, side: 0 as const, xg: 0.3, text: 'BUT !' },
    ];
    // (Un match fictif de dix minutes : les deux actions tombent bien dedans.)
    const clips = highlightsOf({ ...file, match: { ...file.match, duration: 600 }, events, scenes: [] });
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ type: 'goal', text: 'BUT !' });
    expect(clips[0].start).toBeLessThan(100);
    expect(clips[0].end).toBeGreaterThan(104);
  });

  it('ne retient pas une petite occasion', () => {
    const file = fileOf(2024);
    const base = file.events[0];
    const events = [{ ...base, type: 'miss' as const, t: 200, minute: 40, side: 1 as const, xg: CHANCE_XG / 2, text: 'À côté.' }];
    expect(highlightsOf({ ...file, match: { ...file.match, duration: 600 }, events, scenes: [] })).toEqual([]);
  });
});

describe('le match de démonstration de l’accueil', () => {
  it('est le même pour la même graine, oppose deux clubs différents, et a de quoi faire un résumé', async () => {
    const { demoMatchFile } = await import('./demoMatch');
    const a = demoMatchFile(20000);
    expect(demoMatchFile(20000)).toEqual(a);
    expect(a.teams[0].name).not.toBe(a.teams[1].name);
    expect(a.match.duration).toBeGreaterThan(20);
    expect(a.frames.length).toBeGreaterThan(100);
    // Sur une semaine de matchs du jour : presque toujours des buts, et toujours un résumé à montrer.
    let goals = 0;
    for (let day = 20000; day < 20007; day++) {
      const file = demoMatchFile(day);
      goals += file.match.score[0] + file.match.score[1];
      const clips = highlightsOf(file);
      expect(clips.length).toBeGreaterThanOrEqual(1);
      expect(reelLength(clips)).toBeGreaterThan(5);
    }
    expect(goals).toBeGreaterThanOrEqual(10);
  });
});
