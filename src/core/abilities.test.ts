// Les capacités spéciales : qui en a une, et ce que chacune change dans les deux moteurs de match.

import { describe, expect, it } from 'vitest';
import { ABILITIES, ABILITY_KEYS, ABILITY_SHARE, abilityOf, giftsOf, keeperBoost, playBoost, type AbilityKey, type Gifts } from './abilities';
import { SPOT_LINE, spotOf, type Spot } from './attributes';
import { playerMap, squadOf } from './league';
import { autoLineup } from './ratings';
import { options } from './spatial/brain';
import { penaltyKick, shoot } from './spatial/kicks';
import { H, MID, W } from './spatial/pitch';
import { aerial, stepSpatial } from './spatial/step';
import { createSpatial, type Spatial } from './spatial/world';
import type { Player, Pos } from './types';
import { createWorld } from './world';

type Who = Pick<Player, 'id' | 'pos' | 'spot'>;
const who = (id: number, pos: Pos, spot?: Spot): Who => ({ id, pos, spot });
/** Le premier identifiant qui a cette capacité à ce poste. */
function idWith(a: AbilityKey | null, spot: Spot, from = 1): number {
  for (let id = from; ; id++) if (abilityOf(who(id, SPOT_LINE[spot], spot)) === a) return id;
}

describe('les capacités spéciales', () => {
  it('trois joueurs sur dix en ont une, toujours la même, et toujours une de leur poste', () => {
    const N = 6000;
    for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) {
      const all = Array.from({ length: N }, (_, i) => who(i + 1, pos));
      const gifted = all.filter((p) => abilityOf(p));
      expect(Math.abs(gifted.length / N - ABILITY_SHARE)).toBeLessThan(0.03);
      for (const p of gifted.slice(0, 300)) expect(abilityOf(p)).toBe(abilityOf({ ...p }));
    }
    // Un gardien arrête les penalties ou joue libéro : il ne tire pas les coups francs.
    const keepers = new Set(Array.from({ length: 2000 }, (_, i) => abilityOf(who(i + 1, 'G'))));
    expect([...keepers].filter(Boolean).sort()).toEqual(['libero', 'parepenalty']);
    const strikers = new Set(Array.from({ length: 4000 }, (_, i) => abilityOf(who(i + 1, 'A', 'BU'))));
    expect(strikers.has('renard')).toBe(true);
    expect(strikers.has('parepenalty')).toBe(false);
    expect(strikers.has('tacleur')).toBe(false);
    // Chaque capacité existe quelque part, avec son nom et son explication.
    const seen = new Set<AbilityKey>();
    for (const pos of ['G', 'D', 'M', 'A'] as Pos[]) for (let id = 1; id <= 6000; id++) {
      const a = abilityOf(who(id, pos));
      if (a) seen.add(a);
    }
    expect([...seen].sort()).toEqual([...ABILITY_KEYS].sort());
    for (const k of ABILITY_KEYS) expect(ABILITIES[k].label.length).toBeGreaterThan(3);
  });

  it('une copie d’un joueur garde sa capacité ; reconverti, il prend celles de son nouveau poste', () => {
    const id = idWith('renard', 'BU');
    expect(abilityOf({ ...who(id, 'A', 'BU'), id: id + 700000, detailSeed: id })).toBe('renard');
    // Qui a une capacité ne change pas avec le poste : il en garde une, de son nouveau poste.
    const moved = who(id, 'D');
    expect(abilityOf(moved)).not.toBeNull();
    expect(['centreur', 'infatigable', 'tacleur', 'aerien', 'passeur']).toContain(abilityOf(moved));
    expect(SPOT_LINE[spotOf(moved)]).toBe('D');
  });
});

describe('les capacités dans le moteur par temps forts', () => {
  it('le tireur est meilleur dans son geste, et seulement là', () => {
    const fk = who(idWith('coupfranc', 'MOC'), 'M', 'MOC');
    expect(playBoost(fk, 'freekick')).toBeGreaterThan(1.3);
    expect(playBoost(fk, 'long')).toBe(1);
    const air = who(idWith('aerien', 'BU'), 'A', 'BU');
    for (const play of ['cross', 'corner', 'farpost', 'fkcross']) expect(playBoost(air, play)).toBeGreaterThan(1);
    expect(playBoost(air, 'solo')).toBe(1);
    expect(playBoost(who(idWith(null, 'BU'), 'A', 'BU'), 'long')).toBe(1);
    // Un récupérateur n'y gagne rien : ce moteur ne connaît pas les duels.
    expect(['combo', 'solo', 'cross', 'long', 'freekick', 'penalty'].every((play) => playBoost(who(idWith('tacleur', 'DC'), 'D', 'DC'), play) === 1)).toBe(true);
  });

  it('face à un pare-penalties, on marque moins souvent son penalty', () => {
    const keeper = who(idWith('parepenalty', 'GB'), 'G', 'GB');
    expect(keeperBoost(keeper, 'penalty')).toBeLessThan(1);
    expect(keeperBoost(keeper, 'long')).toBe(1);
    expect(keeperBoost(who(idWith('libero', 'GB'), 'G', 'GB'), 'penalty')).toBe(1);
  });
});

describe('les capacités dans le noyau spatial', () => {
  const g = createWorld(2024);
  const pm = playerMap(g);
  const side = (clubId: number) => ({ on: autoLineup(squadOf(g, clubId), '4-4-2'), formation: '4-4-2' as const });
  /** Un match à l'arrêt, tout le monde le long de la touche : le tireur (l'avant-centre de l'équipe à l'extérieur) est seul. */
  const one = (a: AbilityKey | null): Gifts => (a ? { [a]: 1 } : {});
  function alone(seed: number, d: number, ability: AbilityKey | null, keeperGift: AbilityKey | null = null): Spatial {
    const w = createSpatial(seed, [side(30), side(31)], pm);
    w.restart = null;
    for (const team of w.teams) team.forEach((q, i) => ([q.x, q.y, q.vx, q.vy, q.gifts] = [20 + i * 6, H - 1, 0, 0, {}]));
    const keeper = w.teams[0][0];
    [keeper.x, keeper.y, keeper.gifts] = [1.2, MID, one(keeperGift)];
    const shooter = w.teams[1][10];
    [shooter.x, shooter.y, shooter.gifts] = [d, MID, one(ability)];
    [w.ball.x, w.ball.y] = [d - 0.7, MID];
    w.owner = { s: 1, i: 10 };
    return w;
  }
  /** Les buts, ou les tirs cadrés, de `n` tirs pris seul à `d` mètres. */
  const shots = (what: 'goals' | 'onTarget', n: number, d: number, ability: AbilityKey | null, freekick = false): number => {
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const w = alone(4000 + k, d, ability);
      if (freekick) w.taken = 'freekick';
      shoot(w, { s: 1, i: 10 });
      for (let t = 0; t < 140 && w.score[1] === 0 && !w.restart; t++) stepSpatial(w);
      sum += what === 'goals' ? w.score[1] : w.stats.onTarget[1];
    }
    return sum;
  };
  const goals = (n: number, d: number, ability: AbilityKey | null, freekick = false): number => shots('goals', n, d, ability, freekick);

  it('le tireur de coups francs marque plus souvent sur coup franc direct, pas dans le jeu', () => {
    expect(goals(300, 21, 'coupfranc', true)).toBeGreaterThan(goals(300, 21, null, true) + 3);
    expect(shots('onTarget', 300, 21, 'coupfranc', true)).toBeGreaterThan(shots('onTarget', 300, 21, null, true) * 1.5);
    expect(goals(150, 21, 'coupfranc')).toBe(goals(150, 21, null));
  });

  it('le renard des surfaces marque plus souvent de près ; la frappe de loin, de loin', () => {
    expect(goals(300, 9, 'renard')).toBeGreaterThan(goals(300, 9, null) + 5);
    expect(goals(150, 22, 'renard')).toBe(goals(150, 22, null));
    expect(shots('onTarget', 400, 18, 'loin')).toBeGreaterThan(shots('onTarget', 400, 18, null) * 1.2);
    // De près, la frappe de loin ne change rien.
    expect(goals(150, 9, 'loin')).toBe(goals(150, 9, null));
  });

  it('la frappe de loin tente sa chance là où un autre renonce', () => {
    const shoots = (d: number, ability: AbilityKey | null): boolean => {
      const w = alone(1, d, ability);
      w.held = 2;
      return options(w, { s: 1, i: 10 }).some((o) => o.kind === 'shoot');
    };
    const only = Array.from({ length: 20 }, (_, k) => 9 + k).filter((d) => shoots(d, 'loin') && !shoots(d, null));
    expect(only.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...only)).toBeGreaterThanOrEqual(14);
    expect(Math.max(...only)).toBeLessThan(26);
  });

  it('le tireur de penalties marque plus souvent ; face à un pare-penalties, moins', () => {
    const scored = (ability: AbilityKey | null, keeperGift: AbilityKey | null): number => {
      let sum = 0;
      for (let k = 0; k < 500; k++) {
        const w = alone(6000 + k, 11, ability, keeperGift);
        penaltyKick(w, { s: 1, i: 10 });
        if (w.kick?.penalty === 'goal') sum++;
      }
      return sum;
    };
    const plain = scored(null, null);
    expect(scored('penalty', null)).toBeGreaterThan(plain + 15);
    expect(scored(null, 'parepenalty')).toBeLessThan(plain - 20);
    expect(plain / 500).toBeGreaterThan(0.65);
    expect(plain / 500).toBeLessThan(0.9);
  });

  it('le roi des airs gagne plus de duels aériens, en attaque comme en défense', () => {
    // Quatre cents centres qui arrivent à hauteur de tête sur l'attaquant, un défenseur au contact.
    const won = (attacker: AbilityKey | null, defender: AbilityKey | null): number => {
      let sum = 0;
      for (let k = 0; k < 400; k++) {
        const w = alone(8000 + k, 9, attacker);
        const marker = w.teams[0][2];
        [marker.x, marker.y, marker.gifts] = [9.9, MID + 0.4, one(defender)];
        [w.ball.x, w.ball.y, w.ball.z] = [9, MID, 2];
        w.owner = null;
        aerial(w, { s: 1, i: 10 }, 1);
        sum += w.stats.crossesOk[1];
      }
      return sum;
    };
    const plain = won(null, null);
    expect(won('aerien', null)).toBeGreaterThan(plain + 25);
    expect(won(null, 'aerien')).toBeLessThan(plain - 25);
  });

  it('chaque joueur entre sur le terrain avec sa capacité', () => {
    const w = createSpatial(1, [side(30), side(31)], pm);
    for (const team of w.teams) for (const b of team) expect(b.gifts).toEqual(giftsOf(pm.get(b.id)!));
    expect(W).toBe(105);
  });
});
