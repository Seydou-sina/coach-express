// Les formations libres : l'entraîneur pose ses dix joueurs de champ où il veut sur un terrain de vingt et une places.
// Leur identifiant, leurs places, le déplacement d'un joueur, les garde-fous, et les deux moteurs qui les jouent.

import { describe, expect, it } from 'vitest';
import type { Spot } from './attributes';
import {
  BANDS, FORMATION_IDS, formationDef, formationName, formationOf, gridOf, isFormation, isFree, LINE_MIN, linesOf, moveProblem, moveTo,
  placesOf, rowsOf, shapeNotes, shapeOf, shapeProblem, type Shape,
} from './formations';
import { playerMap, squadOf } from './league';
import { createMatch, FULL_TIME, moveOnPitch, simulate, stepMinute } from './match';
import { autoLineup, levelIn, slotsOf, spotsOf } from './ratings';
import { moveInTactic, roleAt, withRole } from './roles';
import { attachSpatial, stepMinuteSpatial } from './spatialMatch';
import type { FormationId, Tactic } from './types';
import { createWorld } from './world';

const BASE: Tactic = { formation: '4-4-2', style: 'possession', mentality: 'equilibre' };

/** Toutes les formes que le terrain permet : un joueur au plus par couloir, trois au plus dans l'axe, dix en tout. */
function allShapes(): Shape[] {
  const spots = BANDS.flatMap((b) => [b.left, b.mid, b.right].filter((s): s is Spot => s !== null));
  const max = (s: Spot): number => (BANDS.some((b) => b.mid === s) ? 3 : 1);
  const out: Shape[] = [];
  const walk = (k: number, left: number, cur: Record<string, number>): void => {
    if (k === spots.length) {
      if (left === 0) out.push({ GB: 1, ...cur } as Shape);
      return;
    }
    for (let n = 0; n <= Math.min(max(spots[k]), left); n++) walk(k + 1, left - n, { ...cur, [spots[k]]: n });
  };
  walk(0, 10, {});
  return out;
}

describe('une formation libre', () => {
  it('une forme qui est celle d’une formation toute faite porte son nom, et lui seul', () => {
    const codes = new Set<string>();
    for (const f of FORMATION_IDS) {
      expect(formationOf(shapeOf(f))).toBe(f);
      expect(isFormation(f)).toBe(true);
      expect(isFree(f)).toBe(false);
      codes.add(JSON.stringify(shapeOf(f)));
    }
    // Dix formes différentes : aucune formation toute faite ne passe pour une autre.
    expect(codes.size).toBe(10);
  });

  it('son identifiant dit combien de joueurs elle met à chaque poste, et se relit', () => {
    // Un 4-4-2 dont un milieu central est monté d'un cran.
    const f: FormationId = 'L:121-0-111-1-020';
    expect(isFormation(f)).toBe(true);
    expect([...spotsOf(f)]).toEqual(['GB', 'DG', 'DC', 'DC', 'DD', 'MG', 'MC', 'MD', 'MOC', 'BU', 'BU']);
    expect([...slotsOf(f)]).toEqual(['G', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'A', 'A']);
    expect(formationOf(shapeOf(f))).toBe(f);
    expect(formationName(f)).toBe('4-3-1-2');
    expect(formationDef(f).label).toBe('Sur mesure');
    expect(formationDef(f).rows).toEqual([['DG', 'DC', 'DC', 'DD'], ['MG', 'MC', 'MD'], ['MOC'], ['BU', 'BU']]);
    // Les rangées à dessiner : toutes les places, une fois chacune, le gardien en dernier.
    expect(rowsOf(f)).toEqual([[9, 10], [8], [5, 6, 7], [1, 2, 3, 4], [0]]);
  });

  it('un identifiant illisible, ou une forme qui ne tient pas debout, n’est pas une formation', () => {
    for (const bad of ['4-4-3', 'L:', 'L:121-0-121-1-01', 'L:221-0-121-0-010', 'L:141-0-020-0-020', 'L:121-0-121-1-020', 'L:020-2-121-0-020', 'L:131-0-010-0-130', 'L:131-3-020-0-000', 'L:030-2-000-0-131', 42, null]) {
      expect(isFormation(bad)).toBe(false);
    }
    // L'identifiant libre d'une forme toute faite se lit comme elle : mêmes places, mêmes coefficients.
    expect(placesOf('L:121-1-020-0-111')).toBe(placesOf('4-3-3'));
    expect(formationDef('L:121-1-020-0-111')).toBe(formationDef('4-3-3'));
    expect(formationName('L:121-1-020-0-111')).toBe('4-3-3');
    // Lue quand même (une sauvegarde retouchée à la main) : le jeu continue, en 4-4-2.
    expect([...spotsOf('L:nimporte-quoi' as FormationId)]).toEqual([...spotsOf('4-4-2')]);
  });

  it('chaque forme que le terrain permet a onze places sur le terrain, jamais deux au même endroit', () => {
    const shapes = allShapes().filter((s) => shapeProblem(s) === null);
    // Des milliers de formes : les dix toutes faites en font partie.
    expect(shapes.length).toBe(3449);
    let presets = 0;
    for (const shape of shapes) {
      const f = formationOf(shape);
      if (!isFree(f)) presets++;
      const places = placesOf(f);
      expect(places).toHaveLength(11);
      expect(places[0].spot).toBe('GB');
      expect(new Set(places.map((p) => `${p.x}:${p.y.toFixed(3)}`)).size).toBe(11);
      for (const p of places) {
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(68);
      }
      // De la défense vers l'attaque, et dans chaque rangée de la gauche vers la droite.
      for (let k = 2; k < 11; k++) {
        expect(places[k].row).toBeGreaterThanOrEqual(places[k - 1].row);
        if (places[k].row === places[k - 1].row) expect(places[k].y).toBeGreaterThan(places[k - 1].y);
      }
      expect(rowsOf(f).flat().sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      const n = linesOf(shape);
      for (const line of ['D', 'M', 'A'] as const) expect(n[line]).toBeGreaterThanOrEqual(LINE_MIN[line]);
      expect(n.A).toBeLessThanOrEqual(n.D);
      // Ses coefficients restent ceux d'une formation : ni une forteresse, ni une passoire.
      const def = formationDef(f);
      for (const c of [def.att, def.def, def.ctl]) {
        expect(c).toBeGreaterThan(0.75);
        expect(c).toBeLessThan(1.6);
      }
      // Plus d'attaquants que le 4-4-2 : plus d'attaque que de défense ; plus de défenseurs : l'inverse.
      if (isFree(f) && n.A > 2 && n.D <= 4) expect(def.att).toBeGreaterThan(def.def);
      if (isFree(f) && n.D > 4 && n.A <= 2) expect(def.def).toBeGreaterThan(def.att);
    }
    expect(presets).toBe(10);
  });

  it('un joueur de couloir garde son couloir, même seul dans sa bande ; les joueurs de l’axe se répartissent', () => {
    const y = (f: FormationId, spot: Spot): number[] => placesOf(f).filter((p) => p.spot === spot).map((p) => Math.round(p.y * 10) / 10);
    // Un milieu gauche sans milieu droit ni milieu central : il reste à gauche, à la place qu'il aurait dans une rangée de trois.
    expect(y('L:121-2-100-1-020', 'MG')).toEqual([17]);
    // Posé en 4-2-3-1 de la main de l'entraîneur : c'est le 4-2-3-1, aux mêmes places.
    expect(formationOf(shapeOf('L:121-2-101-1-010'))).toBe('4-2-3-1');
    // Deux joueurs dans l'axe : à égale distance des bords et l'un de l'autre.
    expect(y('L:121-2-000-2-020', 'MOC')).toEqual([22.7, 45.3]);
    // Une forme symétrique donne un terrain symétrique.
    for (const p of placesOf('L:121-1-020-2-010')) {
      expect(placesOf('L:121-1-020-2-010').some((q) => q.spot !== 'GB' && Math.abs(q.y + p.y - 68) < 1e-9 && q.x === p.x) || p.spot === 'GB').toBe(true);
    }
  });
});

describe('l’avis de l’adjoint sur une forme', () => {
  it('dit le couloir vide et le milieu trop mince ; rien à dire d’une forme équilibrée', () => {
    expect(shapeNotes('4-4-2')).toEqual([]);
    expect(shapeNotes('4-3-3')).toEqual([]);
    // Trois défenseurs centraux, trois milieux centraux, des milieux offensifs et des avant-centres : personne sur les côtés.
    expect(shapeNotes('L:030-0-030-2-020')).toEqual(['Couloirs vides']);
    // Un latéral gauche et un milieu gauche, rien à droite.
    expect(shapeNotes('L:120-1-120-1-020')).toEqual(['Couloir droit vide']);
    // Le losange à quatre défenseurs : des latéraux, mais personne devant eux (ils joueront comme des pistons à cinq derrière seulement).
    expect(shapeNotes('4-3-1-2')).toEqual(['Personne devant tes latéraux']);
    expect(shapeNotes('L:121-0-020-0-121')).toEqual(['Deux milieux seulement']);
  });
});

describe('poser un joueur sur une place libre', () => {
  const on = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110];

  it('change la forme de la formation, sans replacer les autres', () => {
    // Le 4-4-2 : gardien, DG DC DC DD, MG MC MC MD, BU BU. Le premier milieu central monte en milieu offensif.
    const mv = moveTo('4-4-2', on, 6, 'MOC');
    if (typeof mv === 'string') throw new Error(mv);
    expect(mv.formation).toBe('L:121-0-111-1-020');
    expect([...spotsOf(mv.formation)]).toEqual(['GB', 'DG', 'DC', 'DC', 'DD', 'MG', 'MC', 'MD', 'MOC', 'BU', 'BU']);
    expect(mv.on).toEqual([100, 101, 102, 103, 104, 105, 107, 108, 106, 109, 110]);
    expect(mv.from).toEqual([0, 1, 2, 3, 4, 5, 7, 8, 6, 9, 10]);
    // Chacun des dix autres garde son poste.
    const before = spotsOf('4-4-2');
    const after = spotsOf(mv.formation);
    mv.from.forEach((k, place) => k !== 6 && expect(after[place]).toBe(before[k]));
    // Le chemin du retour rend le 4-4-2.
    const back = moveTo(mv.formation, mv.on, 8, 'MC', 0);
    if (typeof back === 'string') throw new Error(back);
    expect(back.formation).toBe('4-4-2');
    expect(back.on).toEqual(on);
  });

  it('le rang choisi dit de quel côté il se place parmi les joueurs de son nouveau poste', () => {
    // Le milieu gauche vient dans l'axe : à gauche des deux milieux centraux, entre eux, ou à leur droite.
    const at = (rank: number): number[] => {
      const mv = moveTo('4-4-2', on, 5, 'MC', rank);
      if (typeof mv === 'string') throw new Error(mv);
      expect(mv.formation).toBe('L:121-0-031-0-020');
      return mv.on.slice(5, 8);
    };
    expect(at(0)).toEqual([105, 106, 107]);
    expect(at(1)).toEqual([106, 105, 107]);
    expect(at(2)).toEqual([106, 107, 105]);
  });

  it('refuse ce qui ne tient pas debout, et dit pourquoi', () => {
    expect(moveTo('4-4-2', on, 0, 'MC')).toBe('Le gardien garde sa place');
    expect(moveTo('4-4-2', on, 5, 'GB')).toBe('Le gardien garde sa place');
    // Trois défenseurs : aucun ne peut quitter sa ligne, mais ils peuvent y changer de poste.
    expect(moveProblem('3-5-2', 1, 'MDC')).toBe('Il faut au moins 3 défenseurs');
    expect(moveProblem('3-5-2', 1, 'DG')).toBeNull();
    // Un seul attaquant : il reste devant.
    expect(moveProblem('4-5-1', 10, 'MOC')).toBe('Il faut au moins 1 attaquant');
    expect(moveProblem('4-5-1', 10, 'AG')).toBeNull();
    // Un couloir ne prend qu'un joueur, l'axe trois.
    expect(moveProblem('4-4-2', 6, 'MG')).toBe('Un seul joueur par couloir');
    expect(moveProblem('5-3-2', 6, 'DC')).toBe('Trois joueurs au plus dans l’axe');
    // Deux milieux au moins.
    expect(moveProblem('L:131-0-020-0-111', 6, 'BU')).toBe('Il faut au moins 2 milieux');
    // Pas de surnombre devant : un quatrième attaquant demande un quatrième défenseur.
    expect(moveProblem('3-4-3', 4, 'BU')).toBe('Pas plus d’attaquants que de défenseurs');
    expect(moveProblem('4-3-3', 5, 'BU')).toBeNull();
  });

  it('le terrain de l’entraîneur range les joueurs de l’axe comme ils jouent, et compte le rang de chaque place libre', () => {
    const cells = (f: FormationId) => gridOf(f).map((band) => band.map((c) => (c === null ? '·' : c.place === null ? `${c.spot}?${c.rank}` : `${c.spot}=${c.place}`)).join(' '));
    expect(cells('4-4-2')).toEqual([
      'DG=1 DC=2 DC?1 DC=3 DD=4',
      '· MDC?0 MDC?0 MDC?0 ·',
      'MG=5 MC=6 MC?1 MC=7 MD=8',
      '· MOC?0 MOC?0 MOC?0 ·',
      'AG?0 BU=9 BU?1 BU=10 AD?0',
    ]);
    // Un seul joueur dans l'axe : au milieu ; trois : partout ; un 4-3-3 a son milieu défensif dans sa propre bande.
    expect(cells('4-3-3')).toEqual([
      'DG=1 DC=2 DC?1 DC=3 DD=4',
      '· MDC?0 MDC=6 MDC?1 ·',
      'MG?0 MC=5 MC?1 MC=7 MD?0',
      '· MOC?0 MOC?0 MOC?0 ·',
      'AG=8 BU?0 BU=9 BU?1 AD=10',
    ]);
    expect(cells('5-3-2')[0]).toBe('DG=1 DC=2 DC=3 DC=4 DD=5');
    // Vingt et une places de champ en tout.
    expect(gridOf('4-4-2').flat().filter((c) => c !== null)).toHaveLength(21);
  });

  it('les rôles suivent les places ; le joueur déplacé perd le sien en changeant de poste', () => {
    // Un latéral gauche offensif, un premier milieu central relayeur, un second avant-centre en pivot.
    let t = withRole(withRole(withRole(BASE, 1, 'lat_off'), 6, 'relayeur'), 10, 'pivot');
    const r = moveInTactic(t, on, 6, 'MOC');
    if (typeof r === 'string') throw new Error(r);
    t = r.tactic;
    expect(t.formation).toBe('L:121-0-111-1-020');
    expect(roleAt(t, 1)).toBe('lat_off');
    expect(roleAt(t, 10)).toBe('pivot');
    // Le milieu monté d'un cran (maintenant la place 8) n'est plus relayeur : ce n'est pas un rôle de milieu offensif.
    expect(t.roles?.[t.formation]).toEqual([null, 'lat_off', null, null, null, null, null, null, null, null, 'pivot']);
    // Les rôles du 4-4-2 restent rangés : y revenir par son bouton les rend.
    expect(t.roles?.['4-4-2']?.[6]).toBe('relayeur');
    // Une forme libre qu'on quitte ne laisse rien derrière elle.
    const back = moveInTactic(t, r.on, 8, 'MC', 0);
    if (typeof back === 'string') throw new Error(back);
    expect(Object.keys(back.tactic.roles ?? {})).toEqual(['4-4-2']);
    expect(roleAt(back.tactic, 1)).toBe('lat_off');
    expect(roleAt(back.tactic, 6)).toBeNull();
  });
});

describe('une formation libre dans un match', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const FREE: FormationId = 'L:121-1-020-1-110';
  const team = (clubId: number, tactic: Tactic) => {
    const squad = squadOf(g, clubId);
    const on = autoLineup(squad, tactic.formation);
    return { clubId, name: g.clubs[clubId].name, ai: true, tactic, on, bench: squad.map((p) => p.id).filter((id) => !on.includes(id)) };
  };

  it('la composition automatique la remplit, chacun à un poste de sa ligne quand l’effectif le permet', () => {
    const squad = squadOf(g, 30);
    const on = autoLineup(squad, FREE);
    expect(new Set(on).size).toBe(11);
    expect(on).not.toContain(-1);
    const byId = new Map(squad.map((p) => [p.id, p]));
    expect(byId.get(on[0])!.pos).toBe('G');
    for (let i = 0; i < 11; i++) expect(levelIn(byId.get(on[i])!, FREE, i)).toBeGreaterThan(20);
  });

  it('le moteur par temps forts la joue jusqu’au bout', () => {
    const r = simulate(createMatch(7, team(30, { ...BASE, formation: FREE }), team(31, BASE)), pm);
    expect(r.hg + r.ag).toBeGreaterThanOrEqual(0);
    expect(FULL_TIME).toBe(90);
  });

  it('en plein match, un joueur change de poste : la forme change, le match continue, dans les deux moteurs', () => {
    for (const core of [false, true]) {
      const m = createMatch(11, { ...team(30, BASE), ai: false }, team(31, BASE));
      const live = core ? attachSpatial(m, pm) : null;
      const step = (): void => void (live ? stepMinuteSpatial(m, pm, live) : stepMinute(m, pm));
      for (let k = 0; k < 20; k++) step();
      const mover = m.teams[0].on[6];
      expect(moveOnPitch(m, 0, 6, 'MOC')).toBeNull();
      expect(m.teams[0].tactic.formation).toBe('L:121-0-111-1-020');
      expect(m.teams[0].on[8]).toBe(mover);
      // Trois défenseurs au moins : le refus ne change rien.
      expect(moveOnPitch(m, 0, 1, 'AG')).toBeNull();
      expect(moveOnPitch(m, 0, 1, 'MDC')).toBe('Il faut au moins 3 défenseurs');
      for (let k = 0; k < 30; k++) step();
      expect(m.minute).toBeGreaterThanOrEqual(50);
      if (live) {
        // Le noyau a suivi : même formation, mêmes joueurs aux mêmes places.
        expect(live.w.formations[0]).toBe(m.teams[0].tactic.formation);
        expect(live.w.teams[0].filter((b) => !b.off).map((b) => b.id)).toEqual(m.teams[0].on.filter((id) => !m.teams[0].sentOff.includes(id)));
      }
    }
  });
});
