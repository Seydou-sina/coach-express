// Les rôles : où ils se rangent dans la tactique, et ce qu'ils changent sur le terrain du noyau.

import { describe, expect, it } from 'vitest';
import { playerMap, squadOf } from './league';
import { autoLineup, spotsOf } from './ratings';
import { ORDER_KEYS, ORDERS, playOf, roleAt, ROLES, ROLE_KEYS, ROLES_BY_SPOT, withOrder, withRole } from './roles';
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
    const side = (clubId: number, tactic: Tactic) => {
      const on = autoLineup(squadOf(g, clubId), tactic.formation);
      // Le banc : ceux de l'effectif qui ne sont pas dans le onze.
      return { on, formation: tactic.formation, tactic, bench: squadOf(g, clubId).map((p) => p.id).filter((id) => !on.includes(id)) };
    };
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

describe('les consignes individuelles', () => {
  it('chaque consigne a son nom, ses deux crans et son explication', () => {
    for (const k of ORDER_KEYS) {
      expect(ORDERS[k].label.length).toBeGreaterThan(3);
      expect(ORDERS[k].less).not.toBe(ORDERS[k].more);
      expect(ORDERS[k].text.length).toBeGreaterThan(20);
    }
  });

  it('une consigne s’enregistre pour le joueur, quelle que soit la formation ; « comme d’habitude » l’efface', () => {
    let t = withOrder(BASE, 77, 'shoot', 1);
    t = withOrder(t, 77, 'press', -1);
    expect(t.playerOrders?.[77]).toEqual({ shoot: 1, press: -1 });
    // Changer de formation ne touche pas aux consignes : elles suivent le joueur, pas la place.
    expect({ ...t, formation: '4-3-3' }.playerOrders?.[77]?.shoot).toBe(1);
    t = withOrder(t, 77, 'shoot', null);
    expect(t.playerOrders?.[77]).toEqual({ press: -1 });
    // Sans plus aucune consigne, le joueur disparaît de la liste.
    t = withOrder(t, 77, 'press', null);
    expect(t.playerOrders?.[77]).toBeUndefined();
    // La tactique de départ n'a pas changé.
    expect(BASE.playerOrders).toBeUndefined();
  });

  it('le rôle et les consignes se combinent : les penchants se multiplient, les écarts s’ajoutent', () => {
    // Un ailier intérieur tire déjà volontiers ; à qui l'on demande de tirer plus souvent, encore plus.
    expect(playOf('interieur', { shoot: 1 }).shot).toBeCloseTo(0.8 * 0.78);
    expect(playOf('interieur', undefined).shot).toBe(0.8);
    // Le reste de son rôle ne bouge pas.
    expect(playOf('interieur', { shoot: 1 }).width).toBe(0.55);
    // Un stoppeur à qui l'on demande de presser moins y va moins volontiers que son rôle ne le voudrait.
    expect(playOf('stoppeur', { press: -1 }).pressEager).toBeCloseTo(0.75 * 1.4);
    expect(playOf(null, { press: 1 }).pressReach).toBeGreaterThan(0);
    expect(playOf(null, { press: -1 }).pressReach).toBeLessThan(0);
    // Ni rôle ni consigne : rien.
    expect(playOf(null, {})).toEqual({});
  });
});

describe('les consignes sur le terrain du noyau', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const on = autoLineup(squadOf(g, 30), '4-4-2');
  const match = (home: Tactic): Spatial => {
    // Le banc : ceux de l'effectif qui ne sont pas dans le onze.
    const side = (clubId: number, tactic: Tactic, lineup: number[]) => ({ on: lineup, formation: tactic.formation, tactic, bench: squadOf(g, clubId).map((p) => p.id).filter((id) => !lineup.includes(id)) });
    return createSpatial(1, [side(30, home, on), side(31, BASE, autoLineup(squadOf(g, 31), '4-4-2'))], pm);
  };

  it('les consignes suivent le joueur : celui qui entre en jeu apporte les siennes, et garde le rôle de la place', () => {
    const w0 = match(BASE);
    const inId = w0.bench[0].find((id) => pm.get(id)?.pos === 'A')!;
    expect(on).not.toContain(inId);
    let t = withRole(BASE, 9, 'profondeur');
    t = withOrder(t, on[9], 'shoot', -1);
    t = withOrder(t, inId, 'dribble', 1);
    const w = match(t);
    expect(w.teams[0][9].play.shot).toBeCloseTo(1.3);
    expect(w.teams[0][9].play.runs).toBe(true);
    expect(substitute(w, 0, 9, inId)).toBe(true);
    const fresh = w.teams[0][9];
    // Le rôle de la place, ses propres consignes : il dribble plus, et ne reprend pas la retenue au tir de celui qui sort.
    expect(fresh.role).toBe('profondeur');
    expect(fresh.play.runs).toBe(true);
    expect(fresh.play.carry).toBeCloseTo(1.35);
    expect(fresh.play.shot).toBeUndefined();
  });

  it('deux avant-centres à qui l’on demande de presser plus vont chercher le porteur plus haut', () => {
    /** L'adversaire relance de loin, à 72 mètres du but de l'équipe à domicile : qui sort le presser ? */
    const presser = (t: Tactic): number => {
      const w = match(t);
      w.restart = null;
      for (const team of w.teams) for (const p of team) [p.x, p.y] = [p.ax, p.ay];
      const o = w.teams[1][2];
      [o.x, o.y] = [72, MID];
      w.owner = { s: 1, i: 2 };
      w.held = 2;
      [w.ball.x, w.ball.y] = [71.3, MID];
      w.tick = 1000;
      aims(w);
      return w.roles[0].presser;
    };
    // Sans consigne, si loin de son but, l'équipe attend (elle presse à partir de 62 mètres).
    expect(presser(BASE)).toBe(-1);
    const eager = withOrder(withOrder(BASE, on[9], 'press', 1), on[10], 'press', 1);
    expect([9, 10]).toContain(presser(eager));
    const calm = withOrder(withOrder(BASE, on[9], 'press', -1), on[10], 'press', -1);
    expect(presser(calm)).toBe(-1);
  });
});
