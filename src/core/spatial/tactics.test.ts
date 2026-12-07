// Tests de la tactique dans le noyau spatial (étape 4) : chaque consigne change bien ce qu'elle doit changer sur le
// terrain. La mesure en lot, sur des matchs entiers, est faite par l'outil « npm run tactics ».

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from '../league';
import { DEFAULT_ORDERS } from '../orders';
import { autoLineup } from '../ratings';
import type { Instructions, Tactic } from '../types';
import { createWorld } from '../world';
import { aims, options, transition } from './brain';
import { H, MID, W } from './pitch';
import { NEUTRAL_PLAN, planOf } from './tactics';
import { createSpatial, setEdges, type Spatial } from './world';

const BASE: Tactic = { formation: '4-4-2', style: 'possession', mentality: 'equilibre', orders: { ...DEFAULT_ORDERS } };
const tactic = (o: Partial<Instructions>, more: Partial<Tactic> = {}): Tactic => ({ ...BASE, ...more, orders: { ...DEFAULT_ORDERS, ...o } });

/** Un match à l'arrêt : chacun à sa place de base, ballon posé où l'on veut, sans remise en jeu en attente. */
function scene(home: Tactic, bx: number, by: number): Spatial {
  const g = createWorld(2024);
  const side = (clubId: number, t: Tactic) => ({ on: autoLineup(squadOf(g, clubId), '4-4-2'), formation: '4-4-2' as const, tactic: t });
  const w = createSpatial(1, [side(30, home), side(31, BASE)], playerMap(g));
  w.restart = null;
  for (const team of w.teams) for (const p of team) [p.x, p.y] = [p.ax, p.ay];
  w.ball.x = bx;
  w.ball.y = by;
  return w;
}

/** Donne le ballon à un joueur de l'équipe à l'extérieur, posé à cet endroit. */
function awayHasBall(w: Spatial, i: number, x: number, y: number): void {
  const p = w.teams[1][i];
  [p.x, p.y] = [x, y];
  w.owner = { s: 1, i };
  w.held = 2;
  [w.ball.x, w.ball.y] = [x - 0.7, y];
}

const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const spread = (v: number[]): number => {
  const m = mean(v);
  return Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
};

describe('traduction des consignes', () => {
  it('donne à chaque consigne son réglage, dans le bon sens', () => {
    expect(planOf(undefined)).toEqual(NEUTRAL_PLAN);
    const line = (v: Instructions['line']): number => planOf(tactic({ line: v })).line;
    expect(line('basse')).toBeLessThan(line('normale'));
    expect(line('normale')).toBeLessThan(line('haute'));
    // Un bloc bas est plus compact.
    expect(planOf(tactic({ line: 'basse' })).compact).toBeLessThan(planOf(tactic({ line: 'haute' })).compact);
    const width = (v: Instructions['width']): number => planOf(tactic({ width: v })).width;
    expect(width('etroit')).toBeLessThan(width('normal'));
    expect(width('normal')).toBeLessThan(width('large'));
    // Pressing haut : partout, à deux, au contact ; bas : seulement près de son but, à distance.
    const high = planOf(tactic({ press: 'haut' }));
    const low = planOf(tactic({ press: 'bas' }));
    // Le pressing haut va chercher le porteur dans le camp adverse, jusqu'à 35 mètres du but adverse.
    expect(high.pressFrom).toBeGreaterThan(planOf(tactic({ press: 'normal' })).pressFrom);
    expect(high.pressFrom).toBeLessThan(W - 30);
    expect(high.pressers).toBe(2);
    expect(low.pressFrom).toBeLessThan(W / 2);
    expect(low.pressGap).toBeGreaterThan(high.pressGap);
    // Un pressing bas attend dans son camp : le bloc recule un peu.
    expect(low.line).toBeLessThan(planOf(tactic({ press: 'normal' })).line);
    expect(planOf(tactic({ passing: 'long' })).direct).toBe(1);
    expect(planOf(tactic({ passing: 'court' })).direct).toBe(-1);
    // L'état d'esprit règle le goût du risque ; le style, le rythme.
    expect(planOf({ ...BASE, mentality: 'offensif' }).risk).toBeGreaterThan(1);
    // (Une équipe défensive prend moins de risques que la même équipe à l'équilibre.)
    expect(planOf({ ...BASE, mentality: 'defensif' }).risk).toBeLessThan(planOf({ ...BASE, mentality: 'equilibre' }).risk);
    expect(planOf({ ...BASE, style: 'contre' }).tempo).toBeLessThan(planOf({ ...BASE, style: 'possession' }).tempo);
    // Sans consigne écrite, une équipe suit celles de son style.
    expect(planOf({ formation: '4-4-2', style: 'contre', mentality: 'equilibre' }).direct).toBe(1);
  });
});

describe('la forme de l’équipe sur le terrain', () => {
  it('défense haute : le bloc se tient plus loin de son but qu’avec une défense basse', () => {
    const depth = (line: Instructions['line']): number => {
      const w = scene(tactic({ line }), W / 2, MID);
      awayHasBall(w, 9, 60, MID);
      const want = aims(w)[0];
      // Le défenseur le plus reculé (hors gardien), mesuré depuis son but (x = 0).
      return Math.min(...want.slice(1).map((a) => a.x));
    };
    expect(depth('haute')).toBeGreaterThan(depth('normale') + 1);
    // Une défense basse recule de trois mètres (elle en reculait cinq : le bloc bas était écrasé devant son but).
    expect(depth('normale')).toBeGreaterThan(depth('basse') + 1.5);
  });

  it('en défense, le bloc se resserre : moins d’écart entre la ligne la plus haute et la plus basse', () => {
    const w = scene(BASE, W / 2, MID);
    const loose = w.teams[0].slice(1).map((p) => p.ax);
    awayHasBall(w, 9, 70, MID);
    const tight = aims(w)[0].slice(1).map((a) => a.x);
    expect(Math.max(...tight) - Math.min(...tight)).toBeLessThan(Math.max(...loose) - Math.min(...loose));
  });

  it('jeu large : l’équipe s’écarte davantage quand elle attaque', () => {
    const width = (v: Instructions['width']): number => {
      const w = scene(tactic({ width: v }), W / 2, MID);
      // Ballon libre, que l'équipe à domicile vient de jouer : chacun prend sa place d'attaque.
      w.owner = null;
      w.last = { s: 0, i: 6 };
      return spread(aims(w)[0].slice(1).map((a) => a.y));
    };
    expect(width('large')).toBeGreaterThan(width('normal') + 1);
    expect(width('normal')).toBeGreaterThan(width('etroit') + 1);
    // Personne ne sort du terrain pour autant.
    const w = scene(tactic({ width: 'large' }), W / 2, MID);
    w.owner = null;
    w.last = { s: 0, i: 6 };
    for (const a of aims(w)[0]) {
      expect(a.y).toBeGreaterThanOrEqual(1.5);
      expect(a.y).toBeLessThanOrEqual(H - 1.5);
    }
  });
});

describe('le pressing', () => {
  it('pressing bas : on laisse venir un porteur loin de son but ; pressing haut : on y va, à deux', () => {
    const roles = (press: Instructions['press'], x = 70) => {
      const w = scene(tactic({ press }), x, MID);
      awayHasBall(w, 9, x, MID);
      w.tick = 0;
      aims(w);
      return w.roles[0];
    };
    // Porteur à 55 mètres de son but : le pressing normal y va, le bas attend.
    expect(roles('bas', 55).presser).toBe(-1);
    const normal = roles('normal', 55);
    expect(normal.presser).toBeGreaterThan(0);
    expect(normal.presser2).toBe(-1);
    // À 64 mètres, dans le camp adverse : seul le pressing haut y va encore.
    expect(roles('normal', 64).presser).toBe(-1);
    expect(roles('haut', 64).presser).toBeGreaterThan(0);
    // Le second presseur ne sort que pour harceler la relance, à moins de 45 mètres du but adverse.
    expect(roles('haut', 55).presser2).toBe(-1);
    const high = roles('haut', 64);
    expect(high.presser).toBeGreaterThan(0);
    expect(high.presser2).toBeGreaterThan(0);
    expect(high.presser2).not.toBe(high.presser);
    expect(high.cover).not.toBe(high.presser2);
    // Plus haut, près du but adverse, il laisse relancer le gardien et les défenseurs.
    expect(roles('haut', 85).presser).toBe(-1);
  });

  it('pressing bas : près de son but, on presse quand même, mais à distance', () => {
    const w = scene(tactic({ press: 'bas' }), 25, MID);
    awayHasBall(w, 9, 25, MID);
    w.tick = 0;
    const want = aims(w)[0];
    const r = w.roles[0];
    expect(r.presser).toBeGreaterThan(0);
    // Il se tient à plus de deux mètres du porteur, entre lui et le but.
    expect(25 - want[r.presser].x).toBeGreaterThan(2);
  });
});

describe('le porteur et la tactique', () => {
  it('jeu long : la longue passe vaut plus ; jeu court, moins', () => {
    const value = (passing: Instructions['passing']): { long: number; short: number } => {
      const w = scene(tactic({ passing }), 30, MID);
      // Le porteur, un coéquipier tout près, un autre loin devant ; tous les autres rangés hors de portée.
      for (const [s, team] of w.teams.entries()) team.forEach((p, i) => [p.x, p.y] = [8 + i * 8.5 + s * 0.6, H - 0.5]);
      const at = (i: number, x: number, y: number): void => {
        [w.teams[0][i].x, w.teams[0][i].y] = [x, y];
      };
      at(6, 30, MID);
      at(5, 40, MID + 6);
      at(10, 70, MID - 4);
      w.owner = { s: 0, i: 6 };
      w.held = 2;
      [w.ball.x, w.ball.y] = [30.7, MID];
      const opts = options(w, { s: 0, i: 6 });
      const best = (i: number): number => Math.max(...opts.filter((o) => o.kind === 'pass' && o.to === i).map((o) => o.u));
      return { long: best(10), short: best(5) };
    };
    const long = value('long');
    const short = value('court');
    expect(long.long).toBeGreaterThan(short.long);
    expect(short.short).toBeGreaterThan(long.short);
  });

  it('état d’esprit offensif : le même tir lui plaît davantage', () => {
    const shot = (mentality: Tactic['mentality']): number => {
      const w = scene({ ...BASE, mentality }, W - 8, MID);
      for (const [s, team] of w.teams.entries()) team.forEach((p, i) => [p.x, p.y] = [8 + i * 8.5 + s * 0.6, H - 0.5]);
      [w.teams[0][10].x, w.teams[0][10].y] = [W - 8, MID];
      [w.teams[1][0].x, w.teams[1][0].y] = [W - 1, MID];
      w.owner = { s: 0, i: 10 };
      w.held = 2;
      return options(w, { s: 0, i: 10 }).find((o) => o.kind === 'shoot')!.u;
    };
    expect(shot('offensif')).toBeGreaterThan(shot('equilibre'));
    expect(shot('equilibre')).toBeGreaterThan(shot('defensif'));
  });
});

describe('les styles se battent comme pierre-feuille-ciseaux', () => {
  const styled = (style: Tactic['style']): Tactic => ({ formation: '4-4-2', style, mentality: 'equilibre' });
  const match = (home: Tactic['style'], away: Tactic['style']): Spatial => {
    const g = createWorld(2024);
    const on = autoLineup(squadOf(g, 30), '4-4-2');
    const twin = (offset: number) => on.map((id) => id + offset);
    const pm = playerMap(g);
    // Deux équipes jumelles : le même onze, copié avec d'autres identifiants mais le même relief.
    for (const id of on) pm.set(id + 900000, { ...pm.get(id)!, id: id + 900000, detailSeed: id });
    return createSpatial(1, [{ on, formation: '4-4-2', tactic: styled(home) }, { on: twin(900000), formation: '4-4-2', tactic: styled(away) }], pm);
  };

  it('l’équipe dont le style bat celui de l’adversaire gagne l’avantage de style sur ses qualités, pas l’autre', () => {
    const w = match('pressing', 'possession');
    expect(w.teams[0][5].edge).toBeGreaterThan(0);
    expect(w.teams[1][5].edge).toBe(0);
    // Mêmes joueurs, même relief : la seule différence est l'avantage (et celui du terrain, pour l'équipe à domicile).
    expect(w.teams[0][5].pass).toBeGreaterThan(w.teams[1][5].pass);
    const even = match('pressing', 'pressing');
    expect(even.teams[0][5].edge).toBe(0);
    expect(even.teams[1][5].edge).toBe(0);
  });

  it('l’avantage suit un changement de style en cours de match', () => {
    const w = match('possession', 'contre');
    const before = w.teams[0][5].pass;
    // L'adversaire passe au pressing : le pressing bat la possession, l'avantage change de camp.
    w.plans[1] = planOf(styled('pressing'));
    setEdges(w);
    expect(w.teams[0][5].edge).toBe(0);
    expect(w.teams[1][5].edge).toBeGreaterThan(0);
    expect(w.teams[0][5].pass).toBeLessThan(before);
  });

  it('la contre-attaque laisse son avant-centre devant et part vite à la récupération du ballon', () => {
    expect(planOf(styled('contre')).stayUp).toBe(true);
    expect(planOf(styled('contre')).counter).toBeGreaterThan(0);
    expect(planOf(styled('pressing')).stayUp).toBe(false);
    expect(planOf(styled('possession')).counter).toBe(0);
    const w = match('contre', 'pressing');
    w.restart = null;
    // L'équipe de contre-attaque vient de récupérer le ballon dans le jeu : c'est le moment de la contre-attaque.
    w.spellSide = 0;
    w.spellStart = w.tick;
    w.spellRestart = false;
    expect(transition(w, 0)).toBeGreaterThan(0);
    // Après une remise en jeu, ou passé le moment, il n'y a pas de contre-attaque.
    w.spellRestart = true;
    expect(transition(w, 0)).toBe(0);
    w.spellRestart = false;
    w.tick += 50 * 60;
    expect(transition(w, 0)).toBe(0);
    expect(transition(w, 1)).toBe(0);
  });

  it('quand l’adversaire a le ballon, l’avant-centre d’une équipe de contre-attaque reste devant ; celui d’une équipe de pressing défend', () => {
    const striker = (style: Tactic['style']): number => {
      const w = match(style, 'possession');
      for (const team of w.teams) for (const p of team) [p.x, p.y] = [p.ax, p.ay];
      w.restart = null;
      // L'adversaire a le ballon dans le camp de l'équipe à domicile, à 30 mètres de son but.
      const o = w.teams[1][6];
      [o.x, o.y] = [30, MID];
      w.owner = { s: 1, i: 6 };
      w.held = 2;
      [w.ball.x, w.ball.y] = [30.7, MID];
      return aims(w)[0][10].x;
    };
    expect(striker('contre')).toBeGreaterThan(W / 2);
    expect(striker('contre')).toBeGreaterThan(striker('pressing') + 10);
  });
});
