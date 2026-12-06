// Tests du noyau spatial : le ballon obéit à sa physique, les joueurs se déplacent sans à-coup, le jeu s'enchaîne
// (passes, contrôles, tacles, tirs, arrêts, remises en jeu) sans jamais se bloquer, et la même graine redonne le même match.

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from '../league';
import { dayNoise, traitLift } from '../character';
import { detailsOf, spotFit, SPOT_LINE, type Spot } from '../attributes';
import type { Player } from '../types';
import { autoLineup, spotsOf, trueLevel } from '../ratings';
import { createWorld } from '../world';
import { DT, newBall, stepBall } from './ball';
import { H, W } from './pitch';
import { headAway, shoot } from './kicks';
import { runSpatial, stepSpatial } from './step';
import { TUNE } from './tune';
import { createSpatial, hashSpatial, makeBody, timeOf, type Spatial } from './world';

function kickOff(seed: number): Spatial {
  const g = createWorld(2024);
  const side = (clubId: number) => ({ on: autoLineup(squadOf(g, clubId), '4-4-2'), formation: '4-4-2' as const });
  return createSpatial(seed, [side(30), side(31)], playerMap(g));
}

describe('ballon', () => {
  it('roule en ralentissant, puis s’arrête : une passe à 15 m/s fait une trentaine de mètres', () => {
    const b = newBall(10, 34);
    b.vx = 15;
    let speed = 15;
    for (let i = 0; i < 2000; i++) {
      stepBall(b);
      expect(b.vx).toBeLessThanOrEqual(speed);
      speed = b.vx;
    }
    expect(b.vx).toBe(0);
    expect(b.x - 10).toBeGreaterThan(26);
    expect(b.x - 10).toBeLessThan(33);
    expect(b.y).toBe(34);
    expect(b.z).toBe(0);
  });

  it('vole, retombe, rebondit de moins en moins haut et finit par rouler', () => {
    const b = newBall(20, 34);
    b.vx = 14;
    b.vz = 9;
    const tops: number[] = [];
    let top = 0;
    let rising = true;
    for (let i = 0; i < 3000; i++) {
      stepBall(b);
      expect(b.z).toBeGreaterThanOrEqual(0);
      if (b.vz > 0) {
        rising = true;
        top = Math.max(top, b.z);
      } else if (rising && b.vz < 0) {
        rising = false;
        tops.push(Math.max(top, b.z));
        top = 0;
      }
    }
    // Premier sommet vers 4 mètres (9 m/s vers le haut, moins le freinage de l'air), puis des rebonds décroissants.
    expect(tops[0]).toBeGreaterThan(3.5);
    expect(tops[0]).toBeLessThan(4.2);
    expect(tops.length).toBeGreaterThan(2);
    for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeLessThan(tops[i - 1]);
    expect(b.z).toBe(0);
    expect(b.vz).toBe(0);
    expect(b.vx).toBe(0);
  });
});

// Ces tests jouent de longues séquences (jusqu'à 45 minutes de match) : on leur laisse deux minutes, pour qu'ils passent
// aussi sur une machine chargée.
const LONG = 120_000;

describe('noyau spatial', () => {
  it('redonne exactement le même match pour la même graine, et un autre pour une autre graine', () => {
    const a = kickOff(7);
    const b = kickOff(7);
    const c = kickOff(8);
    for (const w of [a, b, c]) runSpatial(w, 300);
    // Au moins cinq minutes : un temps mort peut faire avancer l'horloge un peu au-delà.
    expect(timeOf(a)).toBeGreaterThanOrEqual(300);
    expect(timeOf(b)).toBe(timeOf(a));
    expect(hashSpatial(b)).toBe(hashSpatial(a));
    expect(b.events).toEqual(a.events);
    expect(hashSpatial(c)).not.toBe(hashSpatial(a));
    // L'empreinte suit bien l'état : un pas de plus la change.
    const before = hashSpatial(a);
    stepSpatial(a);
    expect(hashSpatial(a)).not.toBe(before);
  }, LONG);

  it('reste stable pendant vingt minutes : personne ne s’envole, ne se téléporte ni ne dépasse sa vitesse de pointe', () => {
    const w = kickOff(42);
    const last = w.teams.map((team) => team.map((p) => ({ x: p.x, y: p.y })));
    // Chaque anomalie est notée avec l'instant où elle arrive : à la fin, il ne doit y en avoir aucune.
    const wrong: string[] = [];
    const check = (ok: boolean, what: string): void => {
      if (!ok && wrong.length < 10) wrong.push(`${what} à ${timeOf(w).toFixed(2)} s`);
    };
    for (let i = 0; i < 1200 / DT; i++) {
      stepSpatial(w);
      const b = w.ball;
      check([b.x, b.y, b.z, b.vx, b.vy, b.vz].every(Number.isFinite), 'ballon indéfini');
      check(b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H && b.z >= 0, 'ballon hors du terrain');
      // Jamais deux maîtres : un ballon posé pour une remise en jeu n'a pas de porteur.
      check(!(w.owner && w.restart), 'porteur pendant une remise en jeu');
      w.teams.forEach((team, s) =>
        team.forEach((p, j) => {
          check(Math.sqrt(p.vx * p.vx + p.vy * p.vy) <= p.top + 1e-9, 'joueur plus rapide que sa pointe');
          // D'un pas à l'autre, un joueur ne bouge que de sa vitesse, plus le petit écart quand il en évite un autre.
          const moved = Math.sqrt((p.x - last[s][j].x) ** 2 + (p.y - last[s][j].y) ** 2);
          check(moved < p.top * DT + 0.5, 'joueur téléporté');
          last[s][j] = { x: p.x, y: p.y };
          check(p.x >= -3.5 && p.x <= W + 3.5 && p.y >= -3.5 && p.y <= H + 3.5, 'joueur loin du terrain');
          // Il regarde toujours quelque part : son regard est un vecteur de longueur 1.
          check(Math.abs(Math.sqrt(p.fx * p.fx + p.fy * p.fy) - 1) < 1e-6, 'regard sans direction');
        }),
      );
    }
    expect(wrong).toEqual([]);
    expect(w.stats.topSpeed).toBeGreaterThan(5);
    expect(w.stats.topSpeed).toBeLessThan(8.7);
    expect(w.stats.closest).toBeGreaterThan(0.6);
  }, LONG);

  it('enchaîne le jeu sans se bloquer : passes, contrôles, duels, tirs, arrêts et remises en jeu', () => {
    const w = kickOff(3);
    runSpatial(w, 45 * 60);
    const s = w.stats;
    const both = (p: [number, number]): number => p[0] + p[1];
    // Le match commence par un engagement, et chaque camp a le ballon une bonne part du temps.
    expect(w.events[0].type).toBe('kickoff');
    const share = s.possession[0] / both(s.possession);
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.75);
    // Des passes, dont une bonne part arrive ; des ballons coupés, des duels gagnés.
    expect(both(s.passes)).toBeGreaterThan(150);
    const done = both(s.passesOk) / both(s.passes);
    expect(done).toBeGreaterThan(0.4);
    expect(done).toBeLessThan(0.97);
    expect(both(s.interceptions)).toBeGreaterThan(5);
    expect(both(s.tackles)).toBeGreaterThan(5);
    // Des tirs, dont une partie cadrée : un tir cadré finit en arrêt ou en but.
    expect(both(s.shots)).toBeGreaterThan(2);
    expect(both(s.onTarget)).toBeLessThanOrEqual(both(s.shots));
    expect(both(s.onTarget)).toBeGreaterThanOrEqual(both(s.saves));
    // Le ballon sort et revient en jeu.
    expect(s.throws + s.corners + s.goalKicks).toBeGreaterThan(5);
    // Aucun blocage : pas de remise en jeu forcée, pas de ballon abandonné plus de quelques secondes.
    expect(s.stalls).toBe(0);
    expect(s.idle).toBeLessThan(6);
    // Le score est celui des buts annoncés, et chaque but est suivi d'un engagement.
    const goals = w.events.filter((e) => e.type === 'goal');
    expect(goals.length).toBe(w.score[0] + w.score[1]);
    expect(w.events.filter((e) => e.type === 'kickoff').length).toBeGreaterThanOrEqual(goals.length);
  }, LONG);

  it('donne des corners : une tête défensive à peine effleurée près de sa ligne file derrière, hors du cadre', () => {
    const keep = TUNE.glance;
    TUNE.glance = 1;
    try {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const w = kickOff(seed);
        w.restart = null;
        // Un défenseur de l'équipe à l'extérieur, qui défend le but x = W, à 6 m de sa ligne, le ballon à hauteur de tête.
        const d = w.teams[1][2];
        d.x = W - 6;
        d.y = H / 2 + 5;
        w.ball.x = d.x;
        w.ball.y = d.y;
        w.ball.z = 1.8;
        headAway(w, { s: 1, i: 2 });
        const restartOf = (x: Spatial) => x.restart;
        for (let n = 0; n < 400 && !restartOf(w); n++) stepSpatial(w);
        expect(restartOf(w)?.kind).toBe('corner');
        expect(restartOf(w)?.s).toBe(0);
        expect(w.score).toEqual([0, 0]);
      }
    } finally {
      TUNE.glance = keep;
    }
  });

  it('donne aux joueurs des qualités qui suivent leurs notes, comparées à celles des titulaires du match', () => {
    const g = createWorld(2024);
    const pm = playerMap(g);
    const w = kickOff(1);
    // La vitesse d'un joueur vient de ses notes détaillées : sa vitesse compte double, avec son endurance et sa force.
    // C'est autour de la moyenne des joueurs de champ titulaires que se règlent les vitesses.
    const pace = (id: number): number => {
      const d = detailsOf(pm.get(id)!);
      return (2 * d.vit + d.end + d.for) / 4 / 99;
    };
    const field = [...w.teams[0].slice(1), ...w.teams[1].slice(1)];
    const centre = field.reduce((t, p) => t + pace(p.id), 0) / field.length;
    expect(w.centres.quick).toBeCloseTo(centre, 9);
    for (const p of field) {
      const src = pm.get(p.id)!;
      // Ses notes du jour : un meneur sur le terrain élève toute son équipe (voir character.ts).
      const team = w.teams[0].includes(p) ? w.teams[0] : w.teams[1];
      // … et chacun a son jour, selon sa régularité (la graine du match est 1).
      const lift = (traitLift(src, { on: team.map((b) => b.id) }) + dayNoise(src.id, 1)) / 99;
      // Loin de son poste précis sur sa ligne, il perd une part de son niveau (voir attributes.ts).
      const astray = ((spotFit(src, spotsOf('4-4-2')[team.indexOf(p)]) - 1) * trueLevel(src, p.slot)) / 99;
      const quick = Math.min(0.97, Math.max(0.05, 0.5 + (pace(p.id) + lift + astray - centre) * TUNE.pace + (w.teams[0].includes(p) ? TUNE.home : 0)));
      expect(p.top).toBeCloseTo(6 + 2.6 * quick, 9);
      expect(p.acc).toBeGreaterThan(3.2);
      for (const q of [p.tech, p.tackle, p.calm, p.keep]) {
        expect(q).toBeGreaterThanOrEqual(0.05);
        expect(q).toBeLessThanOrEqual(0.97);
      }
    }
    // Un joueur plus adroit que la moyenne du match a plus de toucher de balle qu'un joueur qui l'est moins.
    const byTech = [...field].sort((a, b) => (pm.get(a.id)!.att + pm.get(a.id)!.men) - (pm.get(b.id)!.att + pm.get(b.id)!.men));
    expect(byTech[byTech.length - 1].tech).toBeGreaterThan(byTech[0].tech);
  });
});

describe('les qualités du noyau suivent les notes détaillées', () => {
  const mk = (id: number, pos: Player['pos'], spot: Spot, over: Partial<Player> = {}): Player =>
    ({ id, clubId: 0, first: 'A', last: `J${id}`, age: 25, pos, spot, att: 60, def: 60, phy: 60, men: 60, pot: 80, goals: 0, apps: 0, ...over }) as Player;
  const bodyOf = (p: Player, i: number) => makeBody(1, '4-4-2', i, p.id, new Map([[p.id, p]]));

  it('à notes de famille égales, le poste précis fait le joueur : l’avant-centre frappe mieux, l’ailier court plus vite', () => {
    // Mille joueurs de chaque poste : ce que chacun a de propre s'efface, le relief du poste reste.
    const avg = (spot: Spot, k: 'finish' | 'top' | 'crossing' | 'heading'): number => {
      let sum = 0;
      for (let id = 1; id <= 400; id++) sum += bodyOf(mk(id, SPOT_LINE[spot], spot), SPOT_LINE[spot] === 'A' ? 9 : 2)[k];
      return sum / 400;
    };
    expect(avg('BU', 'finish')).toBeGreaterThan(avg('AG', 'finish') + 0.02);
    expect(avg('AG', 'top')).toBeGreaterThan(avg('BU', 'top') + 0.04);
    expect(avg('DG', 'crossing')).toBeGreaterThan(avg('DC', 'crossing') + 0.04);
    expect(avg('DC', 'heading')).toBeGreaterThan(avg('DG', 'heading') + 0.04);
  });

  it('une qualité monte avec sa famille de notes : plus d’attaque, une meilleure passe ; plus de défense, un meilleur tacle', () => {
    // Des notes moyennes, loin des bornes des qualités (0,05 et 0,97).
    const mid = (over: Partial<Player> = {}) => bodyOf(mk(7, 'M', 'MC', { att: 48, def: 48, phy: 48, men: 48, ...over }), 6);
    const base = mid();
    expect(mid({ att: 56 }).pass).toBeGreaterThan(base.pass);
    expect(mid({ def: 56 }).tackle).toBeGreaterThan(base.tackle);
    expect(mid({ phy: 56 }).stamina).toBeGreaterThan(base.stamina);
    expect(mid({ men: 56 }).vision).toBeGreaterThan(base.vision);
    // La passe doit aussi à la vision, le dribble au sang-froid : le mental les relève.
    expect(mid({ men: 56 }).pass).toBeGreaterThan(base.pass);
    expect(mid({ men: 56 }).touch).toBeGreaterThan(base.touch);
  });

  it('un gardien relance avec son jeu au pied, pas avec ses notes d’attaque', () => {
    const keeper = bodyOf(mk(3, 'G', 'GB', { att: 15, def: 65 }), 0);
    expect(keeper.pass).toBeGreaterThan(0.3);
    expect(keeper.keep).toBeGreaterThan(bodyOf(mk(3, 'G', 'GB', { att: 15, def: 50 }), 0).keep);
  });

  it('un meilleur gardien encaisse moins : sa qualité compte vraiment', () => {
    // Cent vingt tirs pris seul à 14 mètres, face au gardien, les mêmes pour les deux gardiens : seule sa qualité change.
    const g = createWorld(2024);
    const pm = playerMap(g);
    const side = (clubId: number) => ({ on: autoLineup(squadOf(g, clubId), '4-4-2'), formation: '4-4-2' as const });
    const conceded = (keep: number): number => {
      let goals = 0;
      for (let n = 0; n < 120; n++) {
        const w = createSpatial(900 + n, [side(30), side(31)], pm);
        w.restart = null;
        // Tout le monde le long de la touche, loin de l'action.
        for (const team of w.teams) team.forEach((q, i) => ([q.x, q.y, q.vx, q.vy] = [20 + i * 6, H - 1, 0, 0]));
        const keeper = w.teams[0][0];
        [keeper.x, keeper.y] = [1.2, H / 2];
        keeper.keep = keep;
        const shooter = w.teams[1][10];
        [shooter.x, shooter.y] = [14, H / 2];
        [w.ball.x, w.ball.y] = [13.3, H / 2];
        w.owner = { s: 1, i: 10 };
        shoot(w, { s: 1, i: 10 });
        for (let k = 0; k < 120 && w.score[1] === 0 && !w.restart; k++) stepSpatial(w);
        goals += w.score[1];
      }
      return goals;
    };
    const weak = conceded(0.05);
    const strong = conceded(0.95);
    expect(weak).toBeGreaterThan(strong + 5);
    expect(strong).toBeGreaterThan(0);
  });
});
