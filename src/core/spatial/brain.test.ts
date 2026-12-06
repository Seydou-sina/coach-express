// Scénarios types des décisions (étape 3 du noyau spatial) : on pose les joueurs à la main dans une situation précise,
// et on vérifie que le porteur, ou la défense, fait ce qu'un joueur sensé ferait.

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from '../league';
import { autoLineup } from '../ratings';
import { createWorld } from '../world';
import { act, aims, choose, options, shotChance, threat } from './brain';
import { stepBall } from './ball';
import { crossBall, setRestart, throughPass } from './kicks';
import { stepSpatial } from './step';
import { H, MID, W } from './pitch';
import { createSpatial, type Option, type Spatial } from './world';

/**
 * Un match où tout le monde est rangé le long de la touche du fond, par paires : chaque joueur collé à un adversaire,
 * pour qu'aucun ne soit une solution de passe. On place ensuite qui on veut.
 */
function blank(seed = 1): Spatial {
  const g = createWorld(2024);
  const side = (clubId: number) => ({ on: autoLineup(squadOf(g, clubId), '4-4-2'), formation: '4-4-2' as const });
  const w = createSpatial(seed, [side(30), side(31)], playerMap(g));
  w.restart = null;
  w.teams.forEach((team, s) =>
    team.forEach((p, i) => {
      p.x = 8 + i * 8.5 + s * 0.6;
      p.y = H - 0.5;
      p.vx = p.vy = 0;
    }),
  );
  return w;
}

/** Pose un joueur à un endroit, immobile. */
function put(w: Spatial, s: 0 | 1, i: number, x: number, y: number): void {
  const p = w.teams[s][i];
  p.x = x;
  p.y = y;
  p.vx = p.vy = 0;
}

/** Donne le ballon à un joueur, qui l'a déjà bien en main. */
function give(w: Spatial, s: 0 | 1, i: number, x: number, y: number): void {
  put(w, s, i, x, y);
  w.owner = { s, i };
  w.held = 2;
  w.mustPass = false;
  w.plan = null;
  const b = w.ball;
  b.x = x + (s === 0 ? 0.7 : -0.7);
  b.y = y;
  b.z = b.vx = b.vy = b.vz = 0;
}

/** L'option qui vaut le plus, sans hésitation. */
const best = (opts: Option[]): Option => opts.reduce((a, b) => (b.u > a.u ? b : a));
/** La meilleure passe vers un coéquipier donné. */
const passTo = (opts: Option[], i: number): Option | undefined =>
  opts.filter((o) => o.kind === 'pass' && o.to === i).reduce<Option | undefined>((a, b) => (!a || b.u > a.u ? b : a), undefined);

describe('valeur du terrain', () => {
  it('monte en approchant du but adverse, et la chance de tirer aussi', () => {
    // L'équipe à domicile attaque vers x = 105.
    const along = [20, 40, 60, 80, 90, 97].map((x) => threat(x, MID, 0));
    for (let k = 1; k < along.length; k++) expect(along[k]).toBeGreaterThan(along[k - 1]);
    expect(shotChance(W - 30, MID, 0)).toBeLessThan(0.03);
    expect(shotChance(W - 11, MID, 0)).toBeGreaterThan(0.1);
    // Le même point vaut autant pour une équipe que son symétrique pour l'autre.
    expect(threat(30, 20, 1)).toBeCloseTo(threat(W - 30, H - 20, 0), 12);
    // Sur le côté, près de la ligne de but, l'angle se ferme : on tire moins bien qu'en face.
    expect(shotChance(W - 3, 6, 0)).toBeLessThan(shotChance(W - 9, MID, 0) / 3);
  });
});

describe('le porteur du ballon', () => {
  it('seul face au gardien, il tire', () => {
    const w = blank();
    give(w, 0, 10, W - 9, MID + 1);
    put(w, 1, 0, W - 1, MID);
    expect(best(options(w, { s: 0, i: 10 })).kind).toBe('shoot');
    // Et il le fait vraiment, quelle que soit sa part d'hésitation.
    let shots = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const v = blank(seed);
      give(v, 0, 10, W - 9, MID + 1);
      put(v, 1, 0, W - 1, MID);
      act(v);
      if (v.kick?.shot) shots++;
    }
    // Presque toujours : un tireur moins sûr de lui avance parfois encore d'un pas avant de frapper.
    expect(shots).toBeGreaterThanOrEqual(15);
  });

  it('au milieu du terrain, il ne tire pas : il est trop loin', () => {
    const w = blank();
    give(w, 0, 6, 55, MID);
    expect(options(w, { s: 0, i: 6 }).some((o) => o.kind === 'shoot')).toBe(false);
  });

  it('entre un coéquipier démarqué et un coéquipier serré de près, il sert le démarqué', () => {
    const w = blank();
    give(w, 0, 6, 50, MID);
    put(w, 0, 9, 64, MID - 12);
    put(w, 0, 10, 64, MID + 12);
    // Un adversaire colle le second, à moins d'un mètre.
    put(w, 1, 5, 64.6, MID + 12.6);
    const opts = options(w, { s: 0, i: 6 });
    const free = passTo(opts, 9)!;
    const marked = passTo(opts, 10)!;
    expect(free.u).toBeGreaterThan(marked.u);
    expect(free.p).toBeGreaterThan(marked.p);
  });

  it('une passe qui traverse un adversaire posé sur sa ligne a peu de chances d’arriver', () => {
    const w = blank();
    give(w, 0, 6, 40, MID);
    put(w, 0, 9, 62, MID);
    put(w, 0, 10, 60, MID + 16);
    // Un adversaire en plein sur la ligne de passe vers le premier.
    put(w, 1, 6, 51, MID);
    const opts = options(w, { s: 0, i: 6 });
    const blocked = passTo(opts.filter((o) => !o.high), 9)!;
    const open = passTo(opts.filter((o) => !o.high), 10)!;
    expect(blocked.p).toBeLessThan(open.p / 2);
  });

  it('pressé dans sa surface, sans solution sûre, il se débarrasse du ballon au lieu de le garder', () => {
    const w = blank();
    give(w, 0, 2, 9, MID + 6);
    put(w, 0, 0, 1.5, MID);
    // Un attaquant sur lui, et chaque coéquipier proche est marqué de près.
    put(w, 1, 10, 10, MID + 6.4);
    put(w, 0, 3, 14, MID - 8);
    put(w, 1, 9, 14.5, MID - 8.5);
    put(w, 0, 6, 24, MID + 2);
    put(w, 1, 8, 24.6, MID + 2.4);
    const pick = best(options(w, { s: 0, i: 2 }));
    expect(pick.kind === 'clear' || (pick.kind === 'pass' && pick.p > 0.85)).toBe(true);
    expect(pick.kind).not.toBe('hold');
    expect(pick.kind).not.toBe('carry');
  });

  it('sans personne autour de lui, il avance ballon au pied plutôt que de rester sur place', () => {
    const w = blank();
    give(w, 0, 6, 45, MID);
    const opts = options(w, { s: 0, i: 6 }).filter((o) => o.kind === 'carry' || o.kind === 'hold');
    expect(best(opts).kind).toBe('carry');
  });

  it('un joueur nerveux hésite davantage qu’un joueur calme', () => {
    const option = (u: number, to: number): Option => ({ kind: 'pass', to, high: false, x: 0, y: 0, p: 0.8, u });
    /** Combien de fois, sur 2 000, il ne prend pas la meilleure des deux options. */
    const wrong = (calm: number, worse: number): number => {
      const w = blank(5);
      w.teams[0][6].calm = calm;
      // Une bonne vision du jeu, pour ne mesurer que le sang-froid.
      w.teams[0][6].vision = 0.9;
      const pair = [option(0.1, 9), option(worse, 10)];
      let n = 0;
      for (let k = 0; k < 2000; k++) if (choose(w, { s: 0, i: 6 }, pair) !== pair[0]) n++;
      return n / 2000;
    };
    // Deux options presque égales (7 % d'écart) : tous deux hésitent, le nerveux bien plus souvent.
    expect(wrong(1, 0.093)).toBeLessThan(0.3);
    expect(wrong(0, 0.093)).toBeGreaterThan(wrong(1, 0.093) + 0.08);
    // Une option nettement moins bonne (25 % d'écart) : le calme ne la prend jamais, le nerveux parfois.
    expect(wrong(1, 0.075)).toBe(0);
    expect(wrong(0, 0.075)).toBeGreaterThan(0.1);
  });

  it('garde la trace de ses décisions quand on la demande', () => {
    const w = blank();
    give(w, 0, 10, W - 9, MID);
    put(w, 1, 0, W - 1, MID);
    act(w);
    expect(w.trace).toBeNull();
    const v = blank();
    v.trace = [];
    give(v, 0, 10, W - 9, MID);
    put(v, 1, 0, W - 1, MID);
    act(v);
    expect(v.trace).toHaveLength(1);
    const t = v.trace[0];
    expect(t.id).toBe(v.teams[0][10].id);
    expect(t.options.length).toBeGreaterThan(1);
    // Les options gardées sont rangées de la meilleure à la moins bonne.
    for (let k = 1; k < t.options.length; k++) expect(t.options[k].u).toBeLessThanOrEqual(t.options[k - 1].u);
  });
});

describe('la défense', () => {
  it('se répartit les rôles : un qui presse, un qui couvre, chaque attaquant marqué au plus une fois', () => {
    const w = blank();
    give(w, 1, 9, 30, MID);
    // Trois attaquants autour du porteur, cinq défenseurs.
    put(w, 1, 10, 22, MID - 8);
    put(w, 1, 8, 20, MID + 9);
    put(w, 1, 7, 34, MID + 14);
    put(w, 0, 0, 2, MID);
    put(w, 0, 2, 26, MID + 2);
    put(w, 0, 3, 18, MID - 6);
    put(w, 0, 4, 17, MID + 7);
    put(w, 0, 5, 24, MID - 12);
    put(w, 0, 6, 33, MID + 10);
    w.tick = 0;
    aims(w);
    const roles = w.roles[0];
    expect(roles.presser).toBe(2);
    expect(roles.cover).toBeGreaterThan(0);
    expect(roles.cover).not.toBe(roles.presser);
    const marked = roles.marks.filter((m) => m >= 0);
    expect(new Set(marked).size).toBe(marked.length);
    // Les deux attaquants les plus dangereux, devant le but, sont pris en charge.
    expect(marked).toContain(10);
    expect(marked).toContain(8);
  });

  it('le défenseur qui marque se place entre son attaquant et le but', () => {
    const w = blank();
    give(w, 1, 9, 40, MID);
    put(w, 1, 10, 20, MID - 6);
    put(w, 0, 3, 22, MID - 4);
    put(w, 0, 2, 38, MID + 1);
    put(w, 0, 4, 36, MID + 6);
    w.tick = 0;
    const want = aims(w)[0];
    const marker = w.roles[0].marks.indexOf(10);
    expect(marker).toBeGreaterThan(0);
    // Côté but : plus près de son but (x = 0) que l'attaquant, à moins de deux mètres de lui.
    expect(want[marker].x).toBeLessThan(20);
    expect(Math.hypot(want[marker].x - 20, want[marker].y - (MID - 6))).toBeLessThan(2);
  });
});

describe('la passe en profondeur', () => {
  /** Un passeur libre au milieu, deux défenseurs alignés à 75 m, un gardien, et l'avant-centre à la limite. */
  function behindTheLine(strikerX: number): Spatial {
    const w = blank();
    // L'équipe à l'extérieur est rangée au fond de l'autre camp : elle ne compte pas pour le hors-jeu.
    w.teams[1].forEach((p, i) => [p.x, p.y] = [12 + i, H - 0.5]);
    give(w, 0, 6, 45, MID);
    put(w, 1, 0, W - 3, MID);
    put(w, 1, 2, 75, MID - 6);
    put(w, 1, 3, 75, MID + 6);
    put(w, 0, 10, strikerX, MID);
    return w;
  }

  it('existe pour un attaquant à la limite, au sol ou lobée, et vise l’espace derrière la défense', () => {
    const w = behindTheLine(74.5);
    const through = options(w, { s: 0, i: 6 }).filter((o) => o.kind === 'through' && o.to === 10);
    expect(through.map((o) => o.high).sort()).toEqual([false, true]);
    for (const o of through) {
      // Derrière la ligne des défenseurs, sans aller jusqu'au gardien.
      expect(o.x).toBeGreaterThan(75);
      expect(o.x).toBeLessThan(W - 6);
    }
    // Lobée, elle passe au-dessus des deux défenseurs : bien plus de chances qu'au sol, qui doit se faufiler entre eux.
    const [ground, lob] = [through.find((o) => !o.high)!, through.find((o) => o.high)!];
    expect(lob.p).toBeGreaterThan(ground.p);
  });

  it('n’existe pas pour un attaquant resté loin de la ligne', () => {
    const w = behindTheLine(55);
    expect(options(w, { s: 0, i: 6 }).some((o) => o.kind === 'through')).toBe(false);
  });

  it('fait se retourner les défenseurs dépassés, pas le gardien ; le hors-jeu se juge au départ du ballon', () => {
    const w = behindTheLine(74.5);
    throughPass(w, { s: 0, i: 6 }, { s: 0, i: 10 }, 84, MID, true);
    expect(w.kick?.through).toBe(true);
    expect(w.kick?.offside).toBeFalsy();
    expect(w.teams[1][2].react).toBeGreaterThan(0);
    expect(w.teams[1][3].react).toBeGreaterThan(0);
    expect(w.teams[1][0].react).toBe(0);
    expect(w.stats.throughs[0]).toBe(1);
    const late = behindTheLine(77);
    throughPass(late, { s: 0, i: 6 }, { s: 0, i: 10 }, 86, MID, true);
    expect(late.kick?.offside).toBe(true);
  });
});

describe('le centre', () => {
  /** Un ailier sur le côté, près de la surface ; l'avant-centre au point de penalty, un défenseur près de lui. */
  function wing(): Spatial {
    const w = blank();
    give(w, 0, 7, W - 16, 6);
    put(w, 0, 10, W - 12, MID);
    put(w, 1, 0, W - 2, MID);
    put(w, 1, 2, W - 8, MID + 4);
    put(w, 1, 3, W - 7, MID - 6);
    return w;
  }

  it('existe pour un joueur sur un côté près de la surface, pas pour un joueur dans l’axe ou loin du but', () => {
    const opts = options(wing(), { s: 0, i: 7 });
    const crosses = opts.filter((o) => o.kind === 'cross');
    // Trois points visés : premier poteau, point de penalty, second poteau ; tous dans la surface.
    expect(crosses.length).toBe(3);
    for (const o of crosses) {
      expect(o.high).toBe(true);
      expect(o.x).toBeGreaterThan(W - 16.5);
      expect(Math.abs(o.y - MID)).toBeLessThan(6);
    }
    const centre = blank();
    give(centre, 0, 7, W - 20, MID);
    expect(options(centre, { s: 0, i: 7 }).some((o) => o.kind === 'cross')).toBe(false);
    const far = blank();
    give(far, 0, 7, 50, 6);
    expect(options(far, { s: 0, i: 7 }).some((o) => o.kind === 'cross')).toBe(false);
  });

  it('vaut plus quand un attaquant se présente seul que quand la défense est là avant lui', () => {
    const alone = blank();
    give(alone, 0, 7, W - 16, 6);
    put(alone, 0, 10, W - 12, MID);
    put(alone, 1, 0, W - 2, MID);
    const crowded = wing();
    put(crowded, 1, 4, W - 11, MID + 0.8);
    put(crowded, 1, 5, W - 10, MID - 1);
    const top = (w: Spatial) => Math.max(...options(w, { s: 0, i: 7 }).filter((o) => o.kind === 'cross').map((o) => o.p));
    expect(top(alone)).toBeGreaterThan(top(crowded));
  });

  it('part en cloche, au-dessus des têtes, et redescend à hauteur de tête sur le point visé', () => {
    const w = wing();
    crossBall(w, { s: 0, i: 7 }, { s: 0, i: 10 }, W - 11, MID);
    expect(w.kick?.cross).toBe(true);
    expect(w.stats.crosses[0]).toBe(1);
    expect(w.stats.passes[0]).toBe(1);
    const b = { ...w.ball };
    let top = 0;
    for (let n = 0; n < 200 && !(b.vz < 0 && b.z < 1.8); n++) {
      stepBall(b);
      top = Math.max(top, b.z);
    }
    expect(top).toBeGreaterThan(2.4);
    // L'imprécision de la frappe l'écarte un peu du point visé.
    expect(Math.hypot(b.x - (W - 11), b.y - MID)).toBeLessThan(4);
  });

  it('se joue de la tête : un attaquant seul tire de la tête, un défenseur au contact la lui dispute', () => {
    let headers = 0;
    let cleared = 0;
    for (let seed = 1; seed <= 12; seed++) {
      for (const marked of [false, true]) {
        const w = blank(seed);
        give(w, 0, 7, W - 16, 6);
        put(w, 0, 10, W - 8, MID);
        put(w, 1, 0, W - 1, MID);
        // Un défenseur resté près de son poteau, loin du jeu : l'attaquant n'est pas hors jeu.
        put(w, 1, 9, W - 3, H - 4);
        if (marked) put(w, 1, 2, W - 7.2, MID + 0.4);
        crossBall(w, { s: 0, i: 7 }, { s: 0, i: 10 }, W - 8, MID);
        for (let n = 0; n < 150 && w.kick?.cross; n++) stepSpatial(w);
        if (!marked && w.stats.headers[0] > 0) headers++;
        if (marked && w.kick && !w.kick.shot && w.kick.from.s === 1) cleared++;
      }
    }
    // Seul, il reprend presque toujours de la tête ; marqué, le défenseur gagne une partie des duels.
    expect(headers).toBeGreaterThanOrEqual(8);
    expect(cleared).toBeGreaterThanOrEqual(2);
  });

  it("s'amortit plutôt que de tenter une tête sans danger, trop loin du but", () => {
    let headers = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = blank(seed);
      give(w, 0, 7, W - 22, 6);
      put(w, 0, 10, W - 17, MID);
      put(w, 1, 0, W - 1, MID);
      put(w, 1, 9, W - 3, H - 4);
      crossBall(w, { s: 0, i: 7 }, { s: 0, i: 10 }, W - 17, MID);
      for (let n = 0; n < 150 && w.kick?.cross; n++) stepSpatial(w);
      headers += w.stats.headers[0];
    }
    expect(headers).toBe(0);
  });

  it('sur un corner, l’équipe qui le tire monte dans la surface et l’autre défend en zone devant son but', () => {
    const w = blank();
    w.teams.forEach((team, s) => team.forEach((p, i) => [p.x, p.y] = [s === 0 ? 60 + i : 40 + i, 10 + i * 4]));
    setRestart(w, 'corner', 0, W - 0.5, 0.5);
    const want = aims(w);
    const inBox = (s: 0 | 1) => want[s].filter((a) => a.x > W - 16.5 && Math.abs(a.y - MID) < 20.15).length;
    expect(inBox(0)).toBeGreaterThanOrEqual(3);
    expect(inBox(1)).toBeGreaterThanOrEqual(8);
  });
});
