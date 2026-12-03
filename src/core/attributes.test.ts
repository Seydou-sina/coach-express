// Le joueur en détail : douze postes, quinze notes détaillées qui s'écartent des quatre notes de famille.

import { describe, expect, it } from 'vitest';
import { DETAILS, detailOf, detailsOf, familiesOf, secondSpotOf, SPOT_FIT, spotFit, SPOT_LINE, SPOTS, spotOf, strengthsOf, type DetailKey, type Spot } from './attributes';
import { FORMATION_DEFS, placesOf, rowsOf } from './formations';
import { squadOf } from './league';
import { autoLineup, FORMATION_IDS, levelAt, levelIn, slotsOf, spotsOf } from './ratings';
import { anchorOf } from './spatial/pitch';
import { createWorld } from './world';
import type { FormationId, Player, Pos } from './types';

type Who = Pick<Player, 'id' | 'pos' | 'spot' | 'att' | 'def' | 'phy' | 'men'>;
const who = (id: number, pos: Pos, over: Partial<Who> = {}): Who => ({ id, pos, att: 60, def: 60, phy: 60, men: 60, ...over });
const squad = (n: number, pos: Pos) => Array.from({ length: n }, (_, i) => who(i + 1, pos));
const mean = (xs: number[]): number => xs.reduce((t, x) => t + x, 0) / xs.length;

describe('les postes précis', () => {
  it('sont toujours sur la ligne du joueur, et les mêmes à chaque fois', () => {
    for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
      for (const p of squad(300, pos)) {
        expect(SPOT_LINE[spotOf(p)]).toBe(pos);
        expect(spotOf(p)).toBe(spotOf({ ...p }));
      }
    }
  });

  it('se répartissent comme sur un vrai terrain : plus de défenseurs centraux que de latéraux, plus d’avant-centres que d’ailiers', () => {
    const count = (pos: Pos, spot: Spot) => squad(2000, pos).filter((p) => spotOf(p) === spot).length / 2000;
    expect(count('D', 'DC')).toBeGreaterThan(0.42);
    expect(count('D', 'DG')).toBeGreaterThan(0.18);
    expect(count('D', 'DD')).toBeGreaterThan(0.18);
    expect(count('A', 'BU')).toBeGreaterThan(0.45);
    for (const s of ['MC', 'MDC', 'MOC', 'MG', 'MD'] as Spot[]) expect(count('M', s)).toBeGreaterThan(0.1);
    expect(squad(50, 'G').every((p) => spotOf(p) === 'GB')).toBe(true);
  });

  it('un tiers des joueurs de champ a un second poste, voisin du premier ; un gardien n’en a pas', () => {
    const field = squad(3000, 'M');
    const share = field.filter((p) => secondSpotOf(p)).length / field.length;
    expect(share).toBeGreaterThan(0.28);
    expect(share).toBeLessThan(0.42);
    for (const p of field) expect(secondSpotOf(p)).not.toBe(spotOf(p));
    expect(squad(50, 'G').some((p) => secondSpotOf(p))).toBe(false);
  });

  it('un poste donné l’emporte s’il est sur la ligne du joueur ; sinon le tirage reprend', () => {
    const p = who(7, 'D');
    expect(spotOf({ ...p, spot: 'DG' })).toBe('DG');
    expect(spotOf({ ...p, spot: 'BU' })).toBe(spotOf(p));
    // Reconverti en milieu, il prend un poste de milieu.
    expect(SPOT_LINE[spotOf({ ...p, spot: 'DG', pos: 'M' })]).toBe('M');
  });
});

describe('les notes détaillées', () => {
  it('ont pour moyenne la note de leur famille (à l’arrondi près), loin des bornes', () => {
    for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
      for (const p of squad(200, pos).map((q, i) => ({ ...q, att: 40 + (i % 30), def: 55, phy: 50 + (i % 20), men: 62 }))) {
        const d = detailsOf(p);
        for (const [fam, keys] of Object.entries(familiesOf(p))) {
          expect(Math.abs(mean(keys.map((k) => d[k])) - p[fam as 'att']), `${pos} ${fam}`).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });

  it('suivent leur famille : un joueur qui gagne un point d’attaque gagne un point dans chaque note d’attaque', () => {
    const p = who(42, 'A', { att: 55 });
    const up = { ...p, att: 56 };
    for (const k of familiesOf(p).att) expect(detailOf(up, k)).toBe(detailOf(p, k) + 1);
    expect(detailOf(up, 'vit')).toBe(detailOf(p, 'vit'));
  });

  it('restent entre 1 et 99', () => {
    for (const p of [who(1, 'A', { att: 99, phy: 99 }), who(2, 'D', { att: 1, def: 1, phy: 1, men: 1 })]) {
      for (const k of DETAILS) {
        expect(detailOf(p, k)).toBeGreaterThanOrEqual(1);
        expect(detailOf(p, k)).toBeLessThanOrEqual(99);
      }
    }
  });

  it('dessinent le poste : un avant-centre finit mieux qu’il ne centre, un latéral court plus vite qu’il ne pèse, un central gagne les têtes', () => {
    const avg = (pos: Pos, spot: Spot, k: DetailKey) => mean(squad(3000, pos).filter((p) => spotOf(p) === spot).map((p) => detailOf(p, k)));
    expect(avg('A', 'BU', 'fin')).toBeGreaterThan(avg('A', 'BU', 'cen') + 10);
    expect(avg('D', 'DD', 'vit')).toBeGreaterThan(avg('D', 'DD', 'for') + 8);
    expect(avg('D', 'DC', 'tet')).toBeGreaterThan(avg('D', 'DG', 'tet') + 8);
    expect(avg('M', 'MOC', 'vis')).toBeGreaterThan(avg('M', 'MDC', 'vis') + 5);
    expect(avg('A', 'AG', 'dri')).toBeGreaterThan(avg('A', 'BU', 'dri') + 5);
  });

  it('chaque joueur a aussi son relief à lui : deux avant-centres de même niveau ne se ressemblent pas', () => {
    const bu = squad(400, 'A').filter((p) => spotOf(p) === 'BU');
    const keys = new Set(bu.map((p) => DETAILS.map((k) => detailOf(p, k)).join()));
    expect(keys.size).toBe(bu.length);
    expect(new Set(bu.map((p) => strengthsOf(p).join())).size).toBeGreaterThan(5);
  });

  it('un gardien a des réflexes, des sorties et un jeu au pied ; un joueur de champ, pas', () => {
    const g = who(3, 'G', { def: 70 });
    const d = who(3, 'D', { def: 70 });
    expect(familiesOf(g).def).toEqual(['ref', 'sor', 'pie']);
    expect(detailOf(g, 'ref')).toBeGreaterThan(55);
    expect(detailOf(d, 'ref')).toBeLessThan(50);
    expect(SPOTS).toHaveLength(12);
  });
});

describe('les postes précis dans une formation', () => {
  const lines = (f: FormationId) => spotsOf(f).map((s) => SPOT_LINE[s]);

  it('chaque place a son poste, sur la ligne que le jeu lui connaît', () => {
    for (const f of FORMATION_IDS) {
      expect(spotsOf(f)).toHaveLength(11);
      expect(lines(f)).toEqual([...slotsOf(f)]);
      expect(spotsOf(f)[0]).toBe('GB');
    }
    expect(spotsOf('4-4-2').slice(1, 5)).toEqual(['DG', 'DC', 'DC', 'DD']);
    expect(spotsOf('4-3-3').slice(8)).toEqual(['AG', 'BU', 'AD']);
  });

  it('un joueur vaut tout son niveau à son poste, un peu moins à côté, moins encore ailleurs sur sa ligne', () => {
    const dc = { ...who(1, 'D'), spot: 'DC' as Spot };
    expect(spotFit(dc, 'DC')).toBe(1);
    expect(spotFit(dc, 'DG')).toBeLessThan(1);
    const dg = { ...who(1, 'D'), spot: 'DG' as Spot };
    expect(spotFit(dg, 'DD')).toBe(SPOT_FIT.near);
    expect(spotFit({ ...who(9, 'M'), spot: 'MDC' as Spot }, 'MG')).toBe(SPOT_FIT.far);
    // Hors de sa ligne, c'est l'aisance entre lignes qui joue, pas celle-ci.
    expect(spotFit(dc, 'BU')).toBe(1);
    const p = { ...who(5, 'D', { def: 70, phy: 60, men: 60 }), spot: 'DC' as Spot } as Player;
    expect(levelAt(p, 'D', 'DC')).toBeCloseTo(levelAt(p, 'D'), 9);
    expect(levelAt(p, 'D', 'DG')).toBeLessThan(levelAt(p, 'D'));
  });

  it('la composition automatique met chacun à son poste : les latéraux dans leur couloir, les centraux dans l’axe', () => {
    const mk = (id: number, pos: Pos, spot: Spot, lvl: number): Player =>
      ({ id, clubId: 0, first: 'A', last: `J${id}`, age: 25, pos, spot, att: lvl, def: lvl, phy: lvl, men: lvl, pot: 80, goals: 0, apps: 0 }) as Player;
    const squad = [
      mk(1, 'G', 'GB', 60),
      mk(2, 'D', 'DD', 62), mk(3, 'D', 'DC', 61), mk(4, 'D', 'DG', 60), mk(5, 'D', 'DC', 59),
      // Un troisième central un peu meilleur que le latéral gauche : c'est pourtant le latéral qui joue à gauche.
      mk(6, 'D', 'DC', 58.5), mk(7, 'D', 'DG', 58),
      mk(8, 'M', 'MD', 60), mk(9, 'M', 'MC', 60), mk(10, 'M', 'MG', 60), mk(11, 'M', 'MC', 60),
      mk(12, 'A', 'BU', 60), mk(13, 'A', 'BU', 60),
    ];
    const on = autoLineup(squad, '4-4-2');
    const spots = spotsOf('4-4-2');
    const byId = new Map(squad.map((p) => [p.id, p]));
    on.forEach((id, i) => expect(byId.get(id)!.spot, `place ${i}`).toBe(spots[i]));
    expect(new Set(on).size).toBe(11);
    // Sans latéral gauche de métier, le meilleur défenseur restant prend le couloir, et y perd un peu.
    const noLeft = squad.filter((p) => p.spot !== 'DG');
    const on2 = autoLineup(noLeft, '4-4-2');
    expect(on2).not.toContain(-1);
    expect(levelIn(byId.get(on2[1])!, '4-4-2', 1)).toBeLessThan(levelAt(byId.get(on2[1])!, 'D'));
  });
});

describe('les copies d’un joueur', () => {
  it('gardent son poste précis et ses notes détaillées : deux équipes jumelles se valent vraiment', () => {
    for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
      for (const p of squad(40, pos)) {
        const copy = { ...p, id: p.id + 500000, detailSeed: p.id };
        expect(spotOf(copy)).toBe(spotOf(p));
        expect(secondSpotOf(copy)).toBe(secondSpotOf(p));
        expect(detailsOf(copy)).toEqual(detailsOf(p));
      }
    }
    // Sans lui, une copie a d'autres identifiants, donc un autre relief.
    const p = who(77, 'A');
    expect(DETAILS.map((k) => detailOf({ ...p, id: 500077 }, k)).join()).not.toBe(DETAILS.map((k) => detailOf(p, k)).join());
  });
});

describe('les formations', () => {
  it('ont onze places, un gardien d’abord, et les lignes qu’annonce leur nom', () => {
    for (const f of FORMATION_IDS) {
      const places = placesOf(f);
      expect(places).toHaveLength(11);
      expect(places[0].spot).toBe('GB');
      // « 4-2-3-1 » : quatre défenseurs, puis des rangées de deux, trois et un.
      expect(FORMATION_DEFS[f].rows.map((r) => r.length).join('-')).toBe(f);
      // Chaque rangée va de gauche à droite, et tient sur le terrain.
      for (const row of FORMATION_DEFS[f].rows) expect(row.length).toBeLessThanOrEqual(5);
      for (const p of places) {
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(68);
      }
      // Les rangées à dessiner : toutes les places, une fois chacune, le gardien en dernier.
      const drawn = rowsOf(f);
      expect(drawn.flat().sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(drawn[drawn.length - 1]).toEqual([0]);
    }
    expect(FORMATION_IDS).toHaveLength(10);
  });

  it('les cinq formations d’origine gardent l’ordre de leurs places : les compositions enregistrées restent justes', () => {
    expect([...spotsOf('4-4-2')]).toEqual(['GB', 'DG', 'DC', 'DC', 'DD', 'MG', 'MC', 'MC', 'MD', 'BU', 'BU']);
    expect([...spotsOf('4-3-3')]).toEqual(['GB', 'DG', 'DC', 'DC', 'DD', 'MC', 'MDC', 'MC', 'AG', 'BU', 'AD']);
    expect([...spotsOf('3-5-2')]).toEqual(['GB', 'DC', 'DC', 'DC', 'MG', 'MC', 'MDC', 'MC', 'MD', 'BU', 'BU']);
    expect([...spotsOf('5-3-2')]).toEqual(['GB', 'DG', 'DC', 'DC', 'DC', 'DD', 'MC', 'MDC', 'MC', 'BU', 'BU']);
    expect([...spotsOf('4-5-1')]).toEqual(['GB', 'DG', 'DC', 'DC', 'DD', 'MG', 'MC', 'MOC', 'MC', 'MD', 'BU']);
  });

  it('ont leur vraie forme : le milieu défensif devant la défense, le milieu offensif derrière l’attaquant, les ailiers sous l’avant-centre', () => {
    const depth = (f: FormationId, spot: Spot): number => placesOf(f).find((p) => p.spot === spot)!.x;
    expect(depth('4-2-3-1', 'MDC')).toBeGreaterThan(depth('4-2-3-1', 'DC') + 8);
    expect(depth('4-2-3-1', 'MOC')).toBeGreaterThan(depth('4-2-3-1', 'MDC') + 8);
    expect(depth('4-2-3-1', 'BU')).toBeGreaterThan(depth('4-2-3-1', 'MOC') + 8);
    expect(depth('4-3-3', 'BU')).toBeGreaterThan(depth('4-3-3', 'AG'));
    // Sur le terrain du noyau : l'équipe à l'extérieur est retournée.
    const home = anchorOf(0, '4-3-1-2', 8);
    const away = anchorOf(1, '4-3-1-2', 8);
    expect(spotsOf('4-3-1-2')[8]).toBe('MOC');
    expect(home.x + away.x).toBeCloseTo(105, 9);
    expect(home.y + away.y).toBeCloseTo(68, 9);
    // En 4-4-2, rien n'a bougé : deux lignes de quatre, les couloirs trois mètres plus haut.
    expect(placesOf('4-4-2').map((p) => p.x)).toEqual([5, 25, 22, 22, 25, 46, 43, 43, 46, 63, 63]);
  });

  it('la composition automatique remplit chaque nouvelle formation', () => {
    const g = createWorld(2024);
    for (const f of FORMATION_IDS) {
      const on = autoLineup(squadOf(g, 30), f);
      expect(on).toHaveLength(11);
      expect(new Set(on).size).toBe(11);
      expect(on).not.toContain(-1);
    }
  });
});
