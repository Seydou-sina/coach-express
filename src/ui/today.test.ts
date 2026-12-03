// L'accueil « Aujourd'hui » : la courbe des points du club, et les décisions qui attendent l'entraîneur.

import { describe, expect, it } from 'vitest';
import { BASES } from '../captureScenes';
import { expiring } from '../core/contracts';
import { squadOf, standings } from '../core/league';
import { pointsSeries, tasksOf } from './today';

const game = BASES.petit();
const calls: string[] = [];
const act = { goSub: (screen: string, sub: string) => calls.push(`${screen}/${sub}`), openSheet: (id: number) => calls.push(`fiche/${id}`) };

describe('l’accueil « Aujourd’hui »', () => {
  it('trace les points du club journée après journée, jusqu’à ceux du classement', () => {
    const me = game.userClubId;
    const pts = pointsSeries(game, me);
    expect(pts.length).toBe(game.round + 1);
    expect(pts[0]).toBe(0);
    for (let i = 1; i < pts.length; i++) expect([0, 1, 3]).toContain(pts[i] - pts[i - 1]);
    const row = standings(game, game.clubs[me].division).find((r) => r.clubId === me)!;
    expect(pts[pts.length - 1]).toBe(row.pts);
  });

  it('liste les décisions qui attendent, chacune menant au bon écran', () => {
    const g = structuredClone(game);
    // Une offre, un joueur qui veut partir, des absents, un rapport du scout : tout ce qui peut attendre.
    const mine = squadOf(g, g.userClubId);
    g.offer = { clubId: g.clubs.find((c) => c.id !== g.userClubId)!.id, playerId: mine[3].id, amount: 120 } as typeof g.offer;
    mine[4].wantsOut = true;
    mine[5].out = 2;
    const tasks = tasksOf(g, act);
    const keys = tasks.map((t) => t.key);
    // L'offre et le départ d'abord : ce sont les plus pressants.
    expect(keys.slice(0, 2)).toEqual(['offre', 'depart']);
    expect(keys).toContain('absents');
    if (expiring(g).length > 0) expect(keys).toContain('contrats');
    if (g.youth.length > 0) expect(keys).toContain('jeunes');
    calls.length = 0;
    for (const t of tasks) t.go();
    expect(calls).toContain('market/offre');
    expect(calls).toContain(`fiche/${mine[4].id}`);
    expect(calls).toContain('manage/medical');
    // Chaque décision a un titre, et un nombre seulement quand il y en a plusieurs à prendre.
    for (const t of tasks) {
      expect(t.title.length).toBeGreaterThan(3);
      if (t.count !== undefined) expect(t.count).toBeGreaterThan(0);
    }
  });

  it('ne demande rien quand rien n’attend', () => {
    const g = structuredClone(game);
    g.offer = null;
    g.youth = [];
    g.scouting.finds = [];
    for (const p of squadOf(g, g.userClubId)) {
      p.wantsOut = false;
      p.out = 0;
      p.banned = 0;
      p.fresh = 100;
      p.contract = 3;
    }
    expect(tasksOf(g, act)).toEqual([]);
  });
});
