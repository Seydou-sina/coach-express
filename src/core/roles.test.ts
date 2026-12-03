// Les rôles : où ils se rangent dans la tactique, et ce qu'ils changent sur le terrain du noyau.

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from './game';
import { autoLineup, spotsOf } from './ratings';
import { roleAt, ROLES, ROLE_KEYS, ROLES_BY_SPOT, withRole } from './roles';
import { aims } from './spatial/brain';
import { MID } from './spatial/pitch';
import { substitute } from './spatial/rules';
import { createSpatial, type Spatial } from './spatial/world';
import type { Tactic } from './types';
import { createWorld } from './world';

const BASE: Tactic = { formation: '4-4-2', style: 'possession', mentality: 'equilibre' };

describe('les rôles dans la tactique', () => {
  it('chaque poste a ses rôles, sauf le gardien ; chaque rôle a son nom et son explication', () => {
    expect(ROLES_BY_SPOT.GB).toEqual([]);
    for (const k of ROLE_KEYS) {
      expect(ROLES[k].label.length).toBeGreaterThan(3);
      expect(Object.values(ROLES_BY_SPOT).some((list) => list.includes(k))).toBe(true);
    }
  });

  it('un rôle se range à sa place, pour sa formation ; les autres formations gardent les leurs', () => {
    let t = withRole(BASE, 1, 'lat_off');
    expect(roleAt(t, 1)).toBe('lat_off');
    expect(roleAt(t, 4)).toBeNull();
    t = withRole({ ...t, formation: '4-3-3' }, 8, 'interieur');
    expect(roleAt(t, 8)).toBe('interieur');
    // Revenir au 4-4-2 rend ses rôles.
    expect(roleAt({ ...t, formation: '4-4-2' }, 1)).toBe('lat_off');
    // Sans rôle choisi, rien.
    expect(roleAt(withRole(t, 8, null), 8)).toBeNull();
  });

  it('un rôle qui ne convient pas au poste de la place ne compte pas', () => {
    // La place 1 du 4-4-2 est un latéral gauche : pas d'ailier intérieur.
    expect(spotsOf('4-4-2')[1]).toBe('DG');
    expect(roleAt(withRole(BASE, 1, 'interieur'), 1)).toBeNull();
  });
});

describe('les rôles sur le terrain du noyau', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const match = (home: Tactic): Spatial => {
    const side = (clubId: number, tactic: Tactic) => ({ on: autoLineup(squadOf(g, clubId), tactic.formation), formation: tactic.formation, tactic, bench: squadOf(g, clubId).slice(11).map((p) => p.id) });
    return createSpatial(1, [side(30, home), side(31, BASE)], pm);
  };
  /** L'équipe à domicile a le ballon au milieu du terrain : où chacun veut-il aller ? */
  const attacking = (w: Spatial) => {
    w.restart = null;
    for (const team of w.teams) for (const p of team) [p.x, p.y] = [p.ax, p.ay];
    const o = w.teams[0][6];
    [o.x, o.y] = [50, MID];
    w.owner = { s: 0, i: 6 };
    w.held = 2;
    [w.ball.x, w.ball.y] = [50.7, MID];
    // Une réflexion complète : chacun cherche sa place.
    w.tick = 1000;
    // Une copie : aims réutilise ses tableaux d'un appel à l'autre.
    return aims(w)[0].map((a) => ({ ...a }));
  };

  it('chaque joueur entre sur le terrain avec le rôle de sa place ; un remplaçant reprend celui de la place', () => {
    const w = match(withRole(BASE, 9, 'profondeur'));
    expect(w.teams[0][9].role).toBe('profondeur');
    expect(w.teams[0][10].role).toBeNull();
    expect(w.teams[1][9].role).toBeNull();
    const inId = w.bench[0].find((id) => pm.get(id)?.pos === 'A')!;
    expect(substitute(w, 0, 9, inId)).toBe(true);
    expect(w.teams[0][9].id).toBe(inId);
    expect(w.teams[0][9].role).toBe('profondeur');
  });

  it('un latéral offensif monte quand l’équipe a le ballon, un défensif reste derrière', () => {
    const off = attacking(match(withRole(withRole(BASE, 1, 'lat_off'), 4, 'lat_off')));
    const def = attacking(match(withRole(withRole(BASE, 1, 'lat_def'), 4, 'lat_def')));
    expect(off[1].x).toBeGreaterThan(def[1].x + 10);
    expect(off[4].x).toBeGreaterThan(def[4].x + 10);
  });

  it('un ailier débordant reste dans son couloir, un intérieur repique dans l’axe', () => {
    const t = { ...BASE, formation: '4-3-3' as const };
    const wide = attacking(match(withRole(withRole(t, 8, 'debordant'), 10, 'debordant')));
    const inside = attacking(match(withRole(withRole(t, 8, 'interieur'), 10, 'interieur')));
    expect(Math.abs(wide[8].y - MID)).toBeGreaterThan(Math.abs(inside[8].y - MID) + 5);
    expect(Math.abs(wide[10].y - MID)).toBeGreaterThan(Math.abs(inside[10].y - MID) + 5);
  });
});
