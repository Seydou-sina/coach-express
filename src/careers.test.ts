import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CAREERS_MAX, isStarted, listCareers, removeCareer, storeCareer, takeCareer } from './careers';
import { completeRound, startCareer } from './core/game';
import { createWorld } from './core/world';

/** Un faux stockage du navigateur, comme localStorage. */
class MemoryStorage {
  private m = new Map<string, string>();
  get length(): number {
    return this.m.size;
  }
  clear(): void {
    this.m.clear();
  }
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  key(i: number): string | null {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  setItem(k: string, v: string): void {
    this.m.set(k, String(v));
  }
}

describe('Mes carrières', () => {
  beforeEach(() => {
    (globalThis as { localStorage?: Storage }).localStorage = new MemoryStorage() as unknown as Storage;
  });
  afterEach(() => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
  });

  const career = (seed: number, club: number) => {
    const g = createWorld(seed);
    startCareer(g, club);
    completeRound(g);
    return g;
  };

  it('range une carrière, la liste, puis la reprend telle quelle', async () => {
    const g = career(11, 33);
    expect(isStarted(g)).toBe(true);
    expect(isStarted(createWorld(1))).toBe(false);
    await storeCareer('a', g, true);
    const list = listCareers();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'a', club: g.clubs[33].name, season: 1, round: 1, difficulty: 'normal' });
    const back = await takeCareer('a');
    expect(back.clubs[33].name).toBe(g.clubs[33].name);
    expect(back.round).toBe(1);
    expect(back.cash).toBe(g.cash);
    // Reprise : elle quitte la liste (c'est la carrière en cours).
    expect(listCareers()).toHaveLength(0);
    await expect(takeCareer('a')).rejects.toThrow(/introuvable/);
  });

  it('remplace une carrière déjà rangée, supprime, et refuse au-delà de la limite', async () => {
    const g = career(12, 34);
    await storeCareer('x', g, true);
    completeRound(g);
    await storeCareer('x', g, true);
    expect(listCareers()).toHaveLength(1);
    expect(listCareers()[0].round).toBe(2);
    await removeCareer('x');
    expect(listCareers()).toHaveLength(0);
    for (let i = 0; i < CAREERS_MAX; i++) await storeCareer(`c${i}`, g, true);
    await expect(storeCareer('trop', g, true)).rejects.toThrow(/supprimes-en une/);
    // Ranger à nouveau une carrière déjà présente reste possible.
    await expect(storeCareer('c0', g, true)).resolves.toBeUndefined();
  });
});
