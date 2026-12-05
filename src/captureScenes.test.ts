// Les scènes du mode capture : elles doivent rester fabricables quand le jeu change, et toujours donner la même partie.

import { describe, expect, it } from 'vitest';
import { BASES, sceneById, SCENES, type BaseName } from './captureScenes';
import type { Game } from './core/types';
import { ROUNDS } from './core/world';

const LONG = 120_000;

describe('les scènes de capture', () => {
  const games = new Map<BaseName, Game>();
  const game = (name: BaseName): Game => {
    if (!games.has(name)) games.set(name, BASES[name]());
    return games.get(name)!;
  };

  it('ont chacune un nom unique, sans caractère gênant pour un nom de fichier', () => {
    const ids = SCENES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9.-]+$/);
    expect(sceneById('club')?.base).toBe('petit');
    expect(sceneById('inconnue')).toBeUndefined();
  });

  it('partent de parties qui se fabriquent, toujours les mêmes, et que le navigateur peut relire', () => {
    const petit = game('petit');
    expect(petit.round).toBe(9);
    expect(petit.unlockAll).toBe(true);
    // La même graine, les mêmes journées : la même partie, au caractère près.
    expect(JSON.stringify(BASES.petit())).toBe(JSON.stringify(petit));
    const grand = game('grand');
    expect(grand.clubs[grand.userClubId].division).toBe(0);
    expect(grand.staff.members.length).toBeGreaterThan(5);
    expect(game('fin').round).toBe(ROUNDS);
    expect(game('reprise').season).toBe(2);
    // L'outil les range en JSON à côté du jeu : rien ne doit se perdre en route.
    for (const name of Object.keys(BASES) as BaseName[]) {
      const g = game(name);
      expect(JSON.parse(JSON.stringify(g))).toEqual(g);
      expect(Array.isArray(g.players)).toBe(true);
    }
  }, LONG);

  it('règlent chacune un écran qui existe, à partir de leur partie', () => {
    const screens = ['club', 'squad', 'market', 'staff', 'manage', 'table', 'trophy', 'partie', 'match'];
    for (const scene of SCENES) {
      if (!scene.base) continue;
      const g = game(scene.base);
      const state = scene.state(g);
      expect(screens, scene.id).toContain(state.screen);
      // Une fiche, une vente : le joueur désigné est bien dans l'effectif.
      for (const id of [state.sheet, state.saleTarget]) {
        if (id === undefined || id === null) continue;
        expect(g.players.find((p) => p.id === id)?.clubId, scene.id).toBe(g.userClubId);
      }
      if (state.buyHaggle) expect(g.market[state.buyHaggle.index], scene.id).toBeDefined();
    }
  }, LONG);
});
