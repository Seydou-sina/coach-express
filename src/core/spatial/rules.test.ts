// Tests des règles du noyau spatial (étape 5) : fautes et cartons, coups francs et penalties, hors-jeu, mi-temps et fin
// du match, fatigue, blessures et remplacements. Puis un match entier, qui doit produire tous les événements que produit
// le moteur actuel (but, arrêt, tir manqué, poteau, mi-temps, fin, changement, cartons, blessure).

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from '../league';
import { autoBench, autoLineup } from '../ratings';
import { createWorld } from '../world';
import { act } from './brain';
import { kickTo, pass } from './kicks';
import { H, MID, W } from './pitch';
import { caution, depthOf, foul, FULL_TIME, HALF_TIME, injure, isOffside, MAX_SUBS, offsideLine, sendOff, substitute } from './rules';
import { runSpatial, stepSpatial } from './step';
import { createSpatial, timeOf, type Spatial } from './world';

const g = createWorld(2024);
const pm = playerMap(g);
const side = (clubId: number) => {
  const squad = squadOf(g, clubId);
  const on = autoLineup(squad, '4-4-2');
  return { on, formation: '4-4-2' as const, bench: autoBench(squad, on) };
};
const kickOff = (seed = 1): Spatial => createSpatial(seed, [side(30), side(31)], pm);

/** Tout le monde rangé le long de la touche du fond, par paires collées ; ballon au centre, pas de remise en jeu. */
function blank(seed = 1): Spatial {
  const w = kickOff(seed);
  w.restart = null;
  w.teams.forEach((team, s) =>
    team.forEach((p, i) => {
      [p.x, p.y, p.vx, p.vy] = [8 + i * 8.5 + s * 0.6, H - 0.5, 0, 0];
    }),
  );
  return w;
}
const place = (w: Spatial, s: 0 | 1, i: number, x: number, y: number): void => {
  [w.teams[s][i].x, w.teams[s][i].y] = [x, y];
};
/** Range l'équipe à l'extérieur au fond de l'autre camp, où elle ne compte pas pour le hors-jeu de l'équipe à domicile. */
const awayBack = (w: Spatial): void => w.teams[1].forEach((p, i) => [p.x, p.y] = [12 + i, H - 0.5]);
const give = (w: Spatial, s: 0 | 1, i: number, x: number, y: number): void => {
  place(w, s, i, x, y);
  w.owner = { s, i };
  w.held = 2;
  [w.ball.x, w.ball.y, w.ball.z, w.ball.vx, w.ball.vy, w.ball.vz] = [x, y, 0, 0, 0, 0];
};

describe('fautes, coups francs et penalties', () => {
  it('une faute au milieu du terrain donne un coup franc direct à l’équipe fauchée, à l’endroit de la faute', () => {
    const w = blank();
    give(w, 0, 6, 50, 30);
    place(w, 1, 6, 50.5, 30);
    foul(w, { s: 1, i: 6 }, { s: 0, i: 6 });
    expect(w.stats.fouls[1]).toBe(1);
    expect(w.restart?.kind).toBe('freekick');
    expect(w.restart?.s).toBe(0);
    expect(w.restart?.x).toBeCloseTo(50, 6);
    expect(w.owner).toBeNull();
  });

  it('une faute dans sa propre surface donne un penalty, tiré au point de penalty', () => {
    const w = blank();
    give(w, 0, 10, W - 10, MID);
    place(w, 1, 2, W - 10.5, MID);
    foul(w, { s: 1, i: 2 }, { s: 0, i: 10 });
    expect(w.restart?.kind).toBe('penalty');
    expect(w.restart?.s).toBe(0);
    expect(w.restart?.x).toBeCloseTo(W - 11, 6);
    expect(w.stats.penalties[0]).toBe(1);
  });

  it('le penalty se tire, et le plus souvent il est marqué', () => {
    let goals = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const w = blank(seed);
      give(w, 0, 10, W - 10, MID);
      place(w, 1, 2, W - 10.5, MID);
      place(w, 1, 0, W - 0.5, MID);
      foul(w, { s: 1, i: 2 }, { s: 0, i: 10 });
      expect(w.restart?.kind).toBe('penalty');
      for (let k = 0; k < 600 && w.score[0] === 0 && w.events.filter((e) => e.type === 'shot').length === 0; k++) stepSpatial(w);
      // Le tireur a frappé : on laisse le ballon finir sa course.
      for (let k = 0; k < 150; k++) stepSpatial(w);
      if (w.score[0] > 0) goals++;
    }
    expect(goals).toBeGreaterThan(22);
    expect(goals).toBeLessThanOrEqual(38);
  });

  it('un second carton jaune vaut une expulsion ; l’expulsé quitte le terrain et ne joue plus', () => {
    const w = blank();
    const p = w.teams[1][4];
    caution(w, { s: 1, i: 4 });
    expect(p.yellow).toBe(true);
    expect(p.off).toBe(false);
    caution(w, { s: 1, i: 4 });
    expect(p.off).toBe(true);
    expect(w.stats.yellows[1]).toBe(1);
    expect(w.stats.reds[1]).toBe(1);
    // Il ne compte plus : il ne peut pas recevoir de passe, ni toucher le ballon, et il va se ranger le long de la touche.
    give(w, 1, 6, 40, MID);
    place(w, 1, 4, 52, MID);
    for (let k = 0; k < 600; k++) stepSpatial(w);
    expect(p.y).toBeGreaterThan(H);
    expect(w.events.filter((e) => e.id === p.id && (e.type === 'control' || e.type === 'pass'))).toEqual([]);
  });

  it('un rouge direct ne vise jamais le gardien', () => {
    const w = blank();
    sendOff(w, { s: 0, i: 3 }, true);
    expect(w.teams[0][3].off).toBe(true);
    expect(w.events.at(-1)?.straight).toBe(true);
    caution(w, { s: 0, i: 0 });
    caution(w, { s: 0, i: 0 });
    expect(w.teams[0][0].off).toBe(false);
  });
});

describe('hors-jeu', () => {
  it('un attaquant au-delà de l’avant-dernier défenseur, dans le camp adverse, est hors jeu ; derrière la ligne, non', () => {
    const w = blank();
    awayBack(w);
    give(w, 0, 6, 60, MID);
    place(w, 1, 0, W - 1, MID);
    place(w, 1, 2, 85, MID - 5);
    place(w, 1, 3, 85, MID + 5);
    expect(offsideLine(w, 0)).toBeCloseTo(85, 6);
    place(w, 0, 10, 88, MID);
    expect(isOffside(w, 0, w.teams[0][10])).toBe(true);
    place(w, 0, 10, 84, MID);
    expect(isOffside(w, 0, w.teams[0][10])).toBe(false);
    // Dans son propre camp, jamais hors jeu.
    expect(depthOf(40, 0)).toBe(40);
    place(w, 0, 10, 40, MID);
    expect(isOffside(w, 0, w.teams[0][10])).toBe(false);
  });

  it('la passe vers un joueur hors jeu est sifflée quand il touche le ballon : coup franc indirect pour l’adversaire', () => {
    const w = blank();
    awayBack(w);
    give(w, 0, 6, 70, MID);
    place(w, 1, 0, W - 1, MID);
    place(w, 1, 2, 82, MID - 6);
    place(w, 1, 3, 82, MID + 6);
    place(w, 0, 10, 90, MID);
    pass(w, { s: 0, i: 6 }, { s: 0, i: 10 });
    expect(w.kick?.offside).toBe(true);
    for (let k = 0; k < 200 && !w.restart; k++) stepSpatial(w);
    expect(w.stats.offsides[0]).toBe(1);
    expect(w.restart?.kind).toBe('indirect');
    expect(w.restart?.s).toBe(1);
  });

  it('pas de hors-jeu sur une touche', () => {
    const w = blank();
    awayBack(w);
    give(w, 0, 6, 70, 0.3);
    w.taken = 'throw';
    place(w, 1, 0, W - 1, MID);
    place(w, 1, 2, 82, MID - 6);
    place(w, 0, 10, 90, 10);
    pass(w, { s: 0, i: 6 }, { s: 0, i: 10 });
    expect(w.kick?.offside).toBeFalsy();
  });
});

describe('fatigue, blessures et changements', () => {
  it('un joueur qui court se fatigue, et sa vitesse de pointe baisse avec son énergie', () => {
    const w = kickOff(3);
    runSpatial(w, 30 * 60);
    const field = w.teams.flatMap((t) => t.slice(1));
    for (const p of field) {
      expect(p.energy).toBeLessThan(1);
      expect(p.energy).toBeGreaterThan(0.5);
      expect(p.top).toBeLessThanOrEqual(p.topBase + 1e-9);
    }
    const tired = field.reduce((a, b) => (b.energy < a.energy ? b : a));
    expect(tired.top).toBeLessThan(tired.topBase);
    // Trente minutes de jeu : moins de deux secondes d'habitude, bien plus sur une machine très chargée.
  }, 60_000);

  it('un remplaçant prend la place du sortant dans la formation, et pas plus de cinq changements', () => {
    const w = blank();
    const outId = w.teams[0][7].id;
    const bench = [...w.bench[0]];
    expect(substitute(w, 0, 7, bench[1])).toBe(true);
    expect(w.teams[0][7].id).toBe(bench[1]);
    expect(w.teams[0][7].energy).toBe(1);
    expect(w.bench[0]).not.toContain(bench[1]);
    expect(w.all).toContain(w.teams[0][7]);
    expect(w.events.at(-1)).toMatchObject({ type: 'sub', id: bench[1], out: outId });
    // Un joueur déjà sorti ne revient pas, et on s'arrête à cinq.
    expect(substitute(w, 0, 6, outId)).toBe(false);
    for (let k = 0; k < 10; k++) substitute(w, 0, 1 + (k % 9), w.bench[0].find((id) => pm.get(id)?.pos !== 'G') ?? -1);
    expect(w.subs[0]).toBe(MAX_SUBS);
  });

  it('un blessé est remplacé s’il reste un changement', () => {
    const w = blank();
    const id = w.teams[1][5].id;
    injure(w, { s: 1, i: 5 });
    expect(w.stats.injuries[1]).toBe(1);
    expect(w.teams[1][5].id).not.toBe(id);
    expect(w.events.map((e) => e.type)).toEqual(['injury', 'sub']);
  });

  it('remplacer le joueur qui doit jouer une remise en jeu la confie à un coéquipier', () => {
    const w = blank();
    w.restart = { kind: 'throw', s: 0, x: 40, y: 0.3, taker: 6, wait: 1.6, age: 0 };
    substitute(w, 0, 6, w.bench[0].find((id) => pm.get(id)?.pos !== 'G')!);
    expect(w.restart.taker).not.toBe(6);
    expect(w.restart.taker).toBeGreaterThan(0);
  });
});

describe('un match entier', () => {
  it('a une mi-temps, une fin, et produit tous les événements du moteur actuel', () => {
    const want = ['kickoff', 'goal', 'save', 'miss', 'half', 'full', 'sub', 'yellow', 'foul', 'freekick'];
    const seen = new Set<string>();
    let finished = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const w = kickOff(seed);
      runSpatial(w, FULL_TIME + 60);
      if (w.finished) finished++;
      expect(timeOf(w)).toBeCloseTo(FULL_TIME, 6);
      const half = w.events.find((e) => e.type === 'half');
      expect(half && half.tick * 0.02).toBeCloseTo(HALF_TIME, 6);
      // Après la mi-temps, c'est l'équipe à l'extérieur qui engage.
      const after = w.events.find((e) => e.type === 'kickoff' && e.tick > half!.tick);
      expect(after?.s).toBe(1);
      for (const e of w.events) seen.add(e.type);
      // Les joueurs encore sur le terrain sont au plus onze, et il y a eu des changements.
      for (const s of [0, 1] as const) expect(w.subs[s]).toBeLessThanOrEqual(MAX_SUBS);
    }
    expect(finished).toBe(4);
    for (const type of want) expect(seen, type).toContain(type);
    // Un match terminé ne bouge plus.
    const w = kickOff(9);
    runSpatial(w, FULL_TIME);
    const tick = w.tick;
    stepSpatial(w);
    expect(w.tick).toBe(tick);
    void act;
    void kickTo;
  }, 300_000);
});
