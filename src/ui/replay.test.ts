// Tests du match rejouable : le même match donne le même fichier, et le fichier raconte bien le match.

import { describe, expect, it } from 'vitest';
import { createUserMatch, startCareer } from '../core/game';
import { controlShare, stepMinute } from '../core/match';
import { createWorld } from '../core/world';
import { createSim, H, W } from './pitchSim';
import { createReplayPlayer } from './replayPlayer';
import { MATCH_FILE, MATCH_FILE_VERSION, matchFileName, parseMatchFile, recordMatch, type LineupStep, type MatchSource } from './replay';

/** Joue un match entier comme le fait l'écran de match, en notant les compositions à chaque minute. */
function played(seed: number): MatchSource {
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
  return { m, pm, clubs: [g.clubs[m.teams[0].clubId], g.clubs[m.teams[1].clubId]], title: 'Journée 1', weather: 'clear', steps };
}

describe('match rejouable', () => {
  it('donne deux fois le même fichier pour le même match', () => {
    const src = played(2024);
    const before = JSON.stringify(src.m.events);
    const a = recordMatch(src);
    const b = recordMatch(src);
    expect(b).toEqual(a);
    // Fabriquer le fichier ne touche pas au match.
    expect(JSON.stringify(src.m.events)).toBe(before);
  });

  it('se relit tel quel, et refuse un fichier qui ne lui ressemble pas', () => {
    const file = recordMatch(played(2024));
    expect(parseMatchFile(JSON.stringify(file))).toEqual(file);
    expect(file.format).toBe(MATCH_FILE);
    expect(file.version).toBe(MATCH_FILE_VERSION);
    expect(matchFileName(file)).toMatch(/^coach-express-match-[a-z0-9-]+\.json$/);
    expect(() => parseMatchFile('pas du json')).toThrow();
    expect(() => parseMatchFile('{"format":"autre"}')).toThrow();
    expect(() => parseMatchFile(JSON.stringify({ ...file, version: 99 }))).toThrow();
  });

  it('raconte le match : score, événements, images régulières, joueurs sur le terrain', () => {
    for (const seed of [2024, 7, 91]) {
      const src = played(seed);
      const file = recordMatch(src);
      const goals = (side: number): number => file.events.filter((e) => e.type === 'goal' && e.side === side).length;
      expect(file.match.score).toEqual([goals(0), goals(1)]);
      expect(file.match.score).toEqual([src.m.teams[0].goals, src.m.teams[1].goals]);
      // Tous les événements du match y sont, dans l'ordre, à des instants qui ne reculent jamais.
      expect(file.events.map((e) => e.text)).toEqual(src.m.events.map((e) => e.text));
      for (let i = 1; i < file.events.length; i++) expect(file.events[i].t).toBeGreaterThanOrEqual(file.events[i - 1].t);
      // Dix images par seconde, sans trou.
      expect(file.frames.length).toBe(Math.floor(file.match.duration * file.rate + 1e-6));
      file.frames.forEach((f, i) => expect(f.t).toBeCloseTo((i + 1) / file.rate, 5));
      for (const f of file.frames) {
        expect(f.home.length).toBe(11);
        expect(f.away.length).toBe(11);
        expect(f.ball[0]).toBeGreaterThan(-8);
        expect(f.ball[0]).toBeLessThan(W + 8);
        expect(f.ball[1]).toBeGreaterThan(-4);
        expect(f.ball[1]).toBeLessThan(H + 4);
        expect(f.ball[2]).toBeGreaterThanOrEqual(0);
        for (const p of [...f.home, ...f.away]) {
          if (!p) continue;
          expect(p[0]).toBeGreaterThan(-4);
          expect(p[0]).toBeLessThan(W + 4);
        }
      }
      // Chaque composition ne cite que des joueurs de la feuille de match.
      for (const l of file.lineups) {
        const known = file.teams[l.side].players.map((p) => p.id);
        for (const id of l.players) expect(known).toContain(id);
      }
      expect(JSON.stringify(file).length).toBeLessThan(3_000_000);
    }
  });

  it('se relit à l’écran : le lecteur remet le terrain exactement là où le fichier le dit', () => {
    const file = parseMatchFile(JSON.stringify(recordMatch(played(2024))));
    const player = createReplayPlayer(file);
    const start = player.viewAt(0);
    const sim = createSim({
      m: start.match, pm: new Map(), colors: [file.teams[0].colors, file.teams[1].colors], scene: null, active: false, speed: 1, share: 0.5,
      me: 0, off: start.off, events: [], weather: file.match.weather, fx: false,
    }, Math.random, 0);
    // À l'instant de chaque image, le terrain est celui de l'image, au centimètre.
    file.frames.forEach((f, i) => {
      if (i % 7 !== 0) return;
      player.fill(sim, f.t);
      expect([sim.ball.x, sim.ball.y, sim.z]).toEqual(f.ball);
      [f.home, f.away].forEach((spots, s) =>
        spots.forEach((p, j) => {
          if (p) expect([sim.pos[s][j].x, sim.pos[s][j].y]).toEqual(p);
        }),
      );
    });
    // Le score monte au fil de la relecture et finit sur celui du match.
    expect(player.viewAt(0).score).toEqual([0, 0]);
    expect(player.viewAt(player.duration).score).toEqual(file.match.score);
    expect(player.viewAt(player.duration).match.finished).toBe(true);
    for (const side of [0, 1]) expect(player.viewAt(player.duration / 2).match.teams[side].on.length).toBe(11);
    // Pendant chaque occasion, la vue sait qui frappe ; un but fait trembler les filets juste après.
    for (const sc of file.scenes) {
      const u = player.fill(sim, sc.shot);
      expect(sim.script?.side).toBe(sc.side);
      expect(u).toBeGreaterThan(0.5);
      expect(u).toBeLessThan(0.8);
      player.fill(sim, sc.result + 0.2);
      expect(sim.net !== null).toBe(sc.outcome === 'goal');
    }
    // Aller d'une occasion à l'autre, dans les deux sens.
    const first = player.jump(0, 1);
    expect(first).toBe(file.scenes[0].t0);
    expect(player.jump(player.duration, -1)).toBe(file.scenes[file.scenes.length - 1].t0);
    expect(player.jump(player.duration, 1)).toBeNull();
  });

  it('met le ballon au fond des filets à l’instant de chaque but', () => {
    let seenGoals = 0;
    for (const seed of [2024, 7, 91, 314]) {
      const file = recordMatch(played(seed));
      for (const sc of file.scenes.filter((s) => s.outcome === 'goal')) {
        const frame = file.frames.find((f) => f.t >= sc.result + 0.1)!;
        // L'équipe à domicile marque dans le but de droite (x > 105), l'autre dans celui de gauche (x < 0).
        if (sc.side === 0) expect(frame.ball[0]).toBeGreaterThan(W);
        else expect(frame.ball[0]).toBeLessThan(0);
        // Entre les poteaux, et sous la barre.
        expect(Math.abs(frame.ball[1] - H / 2)).toBeLessThan(3.66);
        expect(frame.ball[2]).toBeLessThan(2.44);
        seenGoals++;
      }
    }
    expect(seenGoals).toBeGreaterThan(0);
  });
});
