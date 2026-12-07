// Tests du match rejouable : le même match donne le même fichier, et le fichier raconte bien le match.

import { describe, expect, it } from 'vitest';
import { createUserMatch, startCareer } from '../core/game';
import { controlShare, stepMinute } from '../core/match';
import { createWorld } from '../core/world';
import { createSim, H, W } from './pitchSim';
import { createReplayPlayer } from './replayPlayer';
import { MATCH_FILE, MATCH_FILE_VERSION, matchFileName, parseMatchFile, recordMatch, recordSpatialMatch, type LineupStep, type MatchSource } from './replay';
import { simulateSpatial } from '../core/spatialMatch';
import { isStaged } from './pitchSim';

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

describe('le match rejouable d’un match joué par le noyau spatial', () => {
  it('garde les vraies positions de tout le match, ses occasions et son score, et se relit comme un autre', () => {
    // Un monde dont le premier match contient tous les gestes vérifiés plus bas (touche, penalty, relance, corner).
    const g = createWorld(33);
    startCareer(g, 33);
    const { match: m, pm } = createUserMatch(g)!;
    const live = simulateSpatial(m, pm);
    const clubs = [g.clubs[m.teams[0].clubId], g.clubs[m.teams[1].clubId]] as const;
    const file = recordSpatialMatch({ m, pm, clubs, title: 'Journée 1', weather: 'rain', live });
    // Tout le match, cinq images par seconde, régulièrement espacées.
    expect(file.rate).toBe(5);
    expect(file.match.duration).toBeGreaterThanOrEqual(90 * 60 - 1);
    expect(file.frames.length).toBeGreaterThanOrEqual(90 * 60 * 5 - 5);
    file.frames.slice(0, 50).forEach((f, j) => expect(f.t).toBeCloseTo((j + 1) / 5, 3));
    for (const f of file.frames.slice(0, 200)) {
      expect(f.home.length).toBe(11);
      expect(f.away.length).toBe(11);
    }
    // Les événements sont dans l'ordre du temps, et chaque occasion jouée sur le terrain a sa scène.
    for (let i = 1; i < file.events.length; i++) expect(file.events[i].t).toBeGreaterThanOrEqual(file.events[i - 1].t);
    const staged = m.events.filter((e) => isStaged(e)).length;
    expect(file.scenes.length).toBe(staged);
    for (const sc of file.scenes) {
      expect(sc.t0).toBeLessThanOrEqual(sc.shot);
      expect(sc.shot).toBeLessThanOrEqual(sc.result);
      expect(sc.result).toBeLessThanOrEqual(sc.t1);
    }
    // Relu, il donne le score du match, et la composition de départ.
    const player = createReplayPlayer(file);
    expect(player.viewAt(file.match.duration).score).toEqual([m.teams[0].goals, m.teams[1].goals]);
    expect(player.viewAt(1).match.teams[0].on).toEqual(file.lineups.find((l) => l.side === 0)!.players);
    // Le terrain se remplit à n'importe quel instant, et le fichier se relit tel quel après un aller-retour en texte.
    const sim = createSim({ m: player.viewAt(0).match, pm: new Map(), colors: [['#000000', '#ffffff'], ['#ffffff', '#000000']], scene: null, active: true, speed: 1, share: 0.5, me: 0, off: [[], []], events: [], weather: 'clear', fx: false });
    player.fill(sim, 1234.5);
    expect(sim.ball.x).toBeGreaterThanOrEqual(-3);
    expect(sim.ball.x).toBeLessThanOrEqual(W + 3);
    // Les frappes sont gardées, dans l'ordre du temps : à l'instant de l'une, le joueur qui frappe fait son geste.
    const kicks = file.kicks ?? [];
    expect(kicks.length).toBeGreaterThan(500);
    for (let i = 1; i < kicks.length; i++) expect(kicks[i].t).toBeGreaterThanOrEqual(kicks[i - 1].t);
    const kick = kicks.find((k) => k.t > 600 && k.long)!;
    player.fill(sim, kick.t);
    expect(sim.touch?.side).toBe(kick.side);
    expect(player.viewAt(kick.t).match.teams[kick.side].on[sim.touch!.idx]).toBe(kick.playerId);
    expect(sim.touch?.long).toBe(true);
    // Les frappes ont leur geste propre : la touche, un coup de pied arrêté avec sa course d'élan, la relance du gardien.
    const moves = new Set(kicks.map((k) => k.move).filter(Boolean));
    for (const m of ['touche', 'penalty', 'relance', 'corner']) expect(moves.has(m as 'touche')).toBe(true);
    // Le tireur d'un corner a le temps de poser le ballon et de prendre son élan : le geste capté du corner.
    for (const k of kicks.filter((x) => x.move === 'corner')) expect(k.lead).toBeCloseTo(4.9, 1);
    const throwIn = kicks.find((k) => k.move === 'touche')!;
    player.fill(sim, throwIn.t - 0.5);
    expect(sim.touch?.move).toBe('touche');
    expect(sim.touch?.from).toBeCloseTo(-0.5, 3);
    // Les duels sont gardés : à l'instant d'une faute, le fautif tacle et le joueur fauché tombe.
    const gestures = file.gestures ?? [];
    for (let i = 1; i < gestures.length; i++) expect(gestures[i].t).toBeGreaterThanOrEqual(gestures[i - 1].t);
    expect(gestures.some((g) => g.move === 'tacle')).toBe(true);
    const fall = gestures.find((g) => g.move === 'chute');
    expect(fall).toBeDefined();
    player.fill(sim, fall!.t + 0.3);
    const down = sim.acts.find((x) => x.name === 'chute' && x.side === fall!.side);
    expect(down).toBeDefined();
    expect(player.viewAt(fall!.t).match.teams[fall!.side].on[down!.idx]).toBe(fall!.playerId);
    expect(down!.from).toBeCloseTo(0.3, 3);
    // Les autres gestes sans frappe : le contrôle du pied d'un joueur presque arrêté, la feinte d'un porteur qui garde le
    // ballon face à son défenseur.
    const names = new Set(gestures.map((g) => g.move));
    expect(names.has('controle')).toBe(true);
    expect(names.has('feinte')).toBe(true);
    // Les duels debout : le tacle sans se jeter. Et le gardien face à un tir : le fichier garde où le ballon lui
    // arrive (de côté, en hauteur), pour que la relecture le fasse plonger du bon côté, au bon moment.
    expect(names.has('contre')).toBe(true);
    const stops = gestures.filter((g) => g.move === 'prise' || g.move === 'parade' || g.move === 'battu');
    expect(stops.length).toBeGreaterThan(2);
    for (const g of stops) {
      expect(player.viewAt(g.t).match.teams[g.side].on[0]).toBe(g.playerId);
      expect(Math.hypot(g.x!, g.y!)).toBeLessThan(4.6);
      expect(g.z!).toBeGreaterThanOrEqual(0);
      expect(g.z!).toBeLessThan(3.1);
    }
    // Un arrêt est à portée de bras ; un gardien battu n'a qu'un geste par tir.
    for (const g of stops.filter((x) => x.move !== 'battu')) expect(Math.hypot(g.x!, g.y!)).toBeLessThan(2.25);
    for (let i = 1; i < stops.length; i++) if (stops[i].playerId === stops[i - 1].playerId) expect(stops[i].t - stops[i - 1].t).toBeGreaterThan(0.2);
    const stop = stops[0];
    player.fill(sim, stop.t - 0.2);
    const dive = sim.acts.find((x) => x.side === stop.side && x.idx === 0 && x.name === stop.move);
    expect(dive).toBeDefined();
    expect(dive!.x).toBeCloseTo(stop.x!, 6);
    expect(dive!.y).toBeCloseTo(stop.y!, 6);
    expect(dive!.z).toBeCloseTo(stop.z!, 6);
    expect(dive!.at).toBeCloseTo(stop.t, 6);
    expect(dive!.from).toBeCloseTo(-0.2, 3);
    // La conduite de balle sait quand tombe la prochaine frappe.
    player.fill(sim, kicks[5].t - 0.3);
    expect(sim.nextKick).toBeCloseTo(0.3, 3);
    // Le fautif est de l'autre camp, au même instant.
    expect(gestures.some((g) => g.move === 'tacle' && g.t === fall!.t && g.side !== fall!.side)).toBe(true);
    // Loin de toute frappe (pendant une remise en jeu, par exemple), personne ne frappe : le geste s'éteint.
    player.fill(sim, file.match.duration + 5);
    expect(sim.touch).toBeNull();
    // Le ballon fin : 25 positions par seconde, au centimètre, et c'est lui que le terrain montre.
    const fine = file.ball!;
    expect(fine.rate).toBe(25);
    expect(fine.xyz.length % 3).toBe(0);
    expect(fine.xyz.length / 3).toBeGreaterThanOrEqual(Math.floor(file.match.duration * 25));
    const i = 25 * 700;
    player.fill(sim, i / 25);
    expect([sim.ball.x, sim.ball.y, sim.z]).toEqual(fine.xyz.slice(i * 3, i * 3 + 3));
    const text = JSON.stringify(file);
    expect(parseMatchFile(text).frames.length).toBe(file.frames.length);
    expect(parseMatchFile(text).ball?.xyz.length).toBe(fine.xyz.length);
    // Une piste du ballon abîmée est laissée de côté : le match se rejoue avec ses images.
    expect(parseMatchFile(JSON.stringify({ ...file, ball: { rate: 25, xyz: ['x'] } })).ball).toBeUndefined();
    // Une quinzaine de mégaoctets au plus.
    expect(text.length).toBeLessThan(15_000_000);
  }, 120_000);
});
