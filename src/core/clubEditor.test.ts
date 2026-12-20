// L'éditeur retouche aussi les installations et le staff du club ; le centre de recrutement ouvre les postes de la
// cellule ; le négociateur ne reçoit que des joueurs qu'il peut vendre ; le stage de présaison fait beaucoup progresser ;
// plus de carte qui offre un joueur.

import { describe, expect, it } from 'vitest';
import { delegated } from './assistant';
import { CAMP_GROWTH, CAMP_TOTAL, newCamp, playCampSession } from './camp';
import { setForSale } from './cellule';
import { upgradeBuilding } from './economy';
import { editInfra, editStaff, infraEditRefusal, infraOf, staffEditOf } from './editor';
import { userSquad } from './league';
import { migrate } from './saveFile';
import { capacityOf } from './stadium';
import { addMember, deptCapacity, membersOf } from './staff';
import { completeRound, startCareer } from './game';
import type { Game } from './types';
import { createWorld } from './world';

const career = (seed = 3131, club = 33): Game => {
  const g = createWorld(seed);
  startCareer(g, club);
  return g;
};

describe('le centre de recrutement', () => {
  it('ouvre un poste par niveau, comme le centre d’entraînement', () => {
    const g = career();
    expect(g.buildings.recrutement).toBe(1);
    expect(deptCapacity(g, 'recrutement')).toBe(1);
    g.cash = 10_000;
    expect(upgradeBuilding(g, 'recrutement')).toBe(true);
    expect(deptCapacity(g, 'recrutement')).toBe(2);
  });

  it('une vieille partie reçoit le niveau qui garde ses postes (5 en Division 1)', () => {
    const g = career(3132, 3);
    delete (g.buildings as Partial<Game['buildings']>).recrutement;
    const s = migrate({ game: g }, 16) as { game: Game };
    expect(s.game.buildings.recrutement).toBe(5);
    expect(deptCapacity(s.game, 'recrutement')).toBe(5);
  });
});

describe('le négociateur et les joueurs « À vendre »', () => {
  it('sans négociateur, rien à marquer ; marquer un joueur lui confie les ventes', () => {
    const g = career();
    g.staff.members = g.staff.members.filter((m) => m.role !== 'negociateur');
    const p = userSquad(g)[3];
    expect(setForSale(g, p.id, true)).toBe(false);
    addMember(g, 'negociateur', 2);
    expect(delegated(g, 'sales')).toBe(false);
    expect(setForSale(g, p.id, true)).toBe(true);
    expect(delegated(g, 'sales')).toBe(true);
  });
});

describe('l’éditeur : installations et staff', () => {
  it('fixe le niveau des bâtiments, des places VIP et des loges, et marque la carrière', () => {
    const g = career();
    const before = capacityOf(g);
    const raw = { ...infraOf(g)!, buildings: { ...g.buildings, stade: 4, medical: 3 }, vip: 2 };
    expect(editInfra(g, raw)).toBe(true);
    expect(g.buildings.stade).toBe(4);
    expect(g.buildings.medical).toBe(3);
    expect(g.seats).toEqual({ vip: 2, loges: 0 });
    expect(capacityOf(g)).toBeGreaterThan(before);
    expect(g.edited).toBeTruthy();
  });

  it('refuse un niveau hors limites, ou un service qui perdrait un poste occupé', () => {
    const g = career();
    expect(infraEditRefusal(g, { ...infraOf(g)!, buildings: { ...g.buildings, stade: 6 } })).toMatch(/niveau 1 au niveau 5/);
    g.buildings.recrutement = 3;
    while (membersOf(g, 'recrutement').length < 3) addMember(g, 'scout', 1);
    expect(infraEditRefusal(g, { ...infraOf(g)!, buildings: { ...g.buildings, recrutement: 1 } })).toMatch(/personnes y travaillent/);
  });

  it('renomme un membre du staff sans marquer la carrière ; changer sa note la marque', () => {
    const g = career();
    if (!g.staff.members.length) addMember(g, 'medecin', 2);
    const m = g.staff.members[0];
    const now = staffEditOf(g, m.id)!;
    expect(editStaff(g, m.id, { ...now, first: 'Jean', last: 'Dupont' })).toBe(true);
    expect(`${m.first} ${m.last}`).toBe('Jean Dupont');
    expect(g.edited).toBeFalsy();
    expect(editStaff(g, m.id, { ...staffEditOf(g, m.id)!, skill: 5 })).toBe(true);
    expect(m.skill).toBe(5);
    expect(g.edited).toBeTruthy();
    expect(editStaff(g, m.id, { ...staffEditOf(g, m.id)!, skill: 6 })).toBe(false);
  });
});

describe('le stage de présaison', () => {
  it('fait progresser trois fois plus que les mêmes séances sans le coup de pouce de la présaison', () => {
    expect(CAMP_GROWTH.presaison).toBe(3);
    const points = (growth: number): number => {
      const before = CAMP_GROWTH.presaison;
      CAMP_GROWTH.presaison = growth;
      let total = 0;
      try {
        for (const seed of [21, 22, 23]) {
          const g = career(seed);
          g.camp = newCamp('presaison');
          for (let i = 0; i < 4; i++) playCampSession(g, 'collectif');
          total += g.camp.points;
        }
      } finally {
        CAMP_GROWTH.presaison = before;
      }
      return total;
    };
    expect(points(3)).toBeGreaterThan(2 * points(1));
    expect(CAMP_TOTAL.presaison).toBe(6);
  });
});

describe('les cartes de récompense', () => {
  it('n’offrent plus de joueur : ni prêt d’un club ami, ni pépite repérée', () => {
    let seen = 0;
    for (const seed of [41, 42, 43]) {
      const g = career(seed);
      for (let r = 0; r < 12; r++) {
        completeRound(g);
        const cards = g.rewards ?? [];
        seen += cards.length;
        expect(cards.map((c) => c.kind)).not.toContain('loan');
        expect(cards.map((c) => c.kind)).not.toContain('youthfind');
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
