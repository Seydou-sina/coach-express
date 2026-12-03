// La forme du moment : elle suit les dernières notes, compte en match dans les deux moteurs, et l'ordinateur la regarde.

import { describe, expect, it } from 'vitest';
import { FORM_CAP, FORM_SIZE, formBonus, formState, formValue, recordForm } from './form';
import { completeRound, createUserMatch, endSeason, startCareer, teamInit } from './game';
import { availableSquad, playerMap } from './league';
import { powers, type MatchResult } from './match';
import { dayBonus } from './morale';
import { autoLineup, levelAt, slotsOf } from './ratings';
import { attachSpatial } from './spatialMatch';
import { createWorld, ROUNDS } from './world';

const LONG = 120_000;

describe('la forme du moment', () => {
  it('suit les cinq derniers matchs, les plus récents comptant le plus, et deux matchs ne font pas une forme', () => {
    expect(formValue({})).toBe(0);
    expect(formBonus({ form: [1] })).toBeLessThan(formBonus({ form: [1, 1, 1, 1, 1] }));
    expect(formBonus({ form: [1, 0, 0, 0, 0] })).toBeGreaterThan(formBonus({ form: [0, 0, 0, 0, 1] }));
    // Plafonnée à ±2 points de niveau.
    expect(formBonus({ form: [5, 5, 5, 5, 5] })).toBe(FORM_CAP);
    expect(formBonus({ form: [-5, -5, -5, -5, -5] })).toBe(-FORM_CAP);
    expect(formState(formBonus({ form: [1, 1, 1, 1, 1] }))).toBe('sommet');
    expect(formState(formBonus({ form: [0.4, 0.4, 0.3] }))).toBe('confiance');
    expect(formState(0)).toBe('normal');
    expect(formState(-1)).toBe('doute');
    expect(formState(-2)).toBe('crise');
  });

  it('compare la note du joueur à celle de son équipe : briller dans une équipe qui perd compte plus', () => {
    const g = createWorld(3);
    const pm = playerMap(g);
    const [a, b] = g.clubs.filter((c) => c.division === 0);
    const sa = g.players.filter((p) => p.clubId === a.id && p.pos === 'A').slice(0, 2);
    const sb = g.players.filter((p) => p.clubId === b.id && p.pos === 'A').slice(0, 2);
    // Le même 8 : chez a, ses coéquipiers ont 8 aussi ; chez b, ils ont 5.
    const r = { ratings: [
      { playerId: sa[0].id, rating: 8 }, { playerId: sa[1].id, rating: 8 },
      { playerId: sb[0].id, rating: 8 }, { playerId: sb[1].id, rating: 5 },
    ] } as MatchResult;
    recordForm(r, pm);
    expect(sb[0].form![0]).toBeGreaterThan(sa[0].form![0]);
    expect(sb[1].form![0]).toBeLessThan(0);
    expect(sa[0].recent).toEqual([8]);
    for (let i = 0; i < 8; i++) recordForm(r, pm);
    expect(sa[0].form!.length).toBe(FORM_SIZE);
    expect(sa[0].recent!.length).toBe(FORM_SIZE);
  });

  it('une saison donne des joueurs en confiance et d’autres en doute, à tous les postes, et l’intersaison efface tout', () => {
    const g = createWorld(4242);
    startCareer(g, 36);
    g.board = { trust: 90 };
    for (let i = 0; i < 10; i++) completeRound(g);
    const played = g.players.filter((p) => (p.form?.length ?? 0) >= 3);
    expect(played.length).toBeGreaterThan(300);
    const share = (f: (b: number) => boolean): number => played.filter((p) => f(formBonus(p))).length / played.length;
    expect(share((b) => b >= 0.6)).toBeGreaterThan(0.08);
    expect(share((b) => b <= -0.6)).toBeGreaterThan(0.08);
    expect(share((b) => Math.abs(b) < 0.6)).toBeGreaterThan(0.45);
    for (const pos of ['G', 'D', 'M', 'A'] as const) {
      const list = played.filter((p) => p.pos === pos);
      const mean = list.reduce((s, p) => s + formBonus(p), 0) / list.length;
      expect(Math.abs(mean)).toBeLessThan(0.3);
    }
    while (g.round < ROUNDS) completeRound(g);
    endSeason(g);
    expect(g.players.every((p) => p.form === undefined && p.recent === undefined)).toBe(true);
  }, LONG);

  it('compte en match dans le moteur par temps forts et dans le noyau spatial', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const um = createUserMatch(g)!;
    const side = um.uf.side;
    const t = um.match.teams[side];
    const before = powers(um.match, side, um.pm);
    for (const id of t.on) um.pm.get(id)!.form = [1, 1, 1, 1, 1];
    const after = powers(um.match, side, um.pm);
    expect(after.att).toBeGreaterThan(before.att);
    expect(after.def).toBeGreaterThan(before.def);
    // Le noyau spatial : mêmes notes, un cran plus haut.
    const striker = t.on[10];
    const p = um.pm.get(striker)!;
    const liveUp = attachSpatial(um.match, um.pm);
    const up = liveUp.w.teams[side].find((b) => b.id === striker)!;
    delete p.form;
    for (const id of t.on) delete um.pm.get(id)!.form;
    const liveFlat = attachSpatial(um.match, um.pm);
    const flat = liveFlat.w.teams[side].find((b) => b.id === striker)!;
    expect(up.tech).toBeGreaterThan(flat.tech);
    expect(up.top).toBeGreaterThan(flat.top);
  });

  it('le noyau spatial compte aussi le moral et « en feu », comme le moteur par temps forts', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const um = createUserMatch(g)!;
    const side = um.uf.side;
    const id = um.match.teams[side].on[9];
    const p = um.pm.get(id)!;
    const body = () => attachSpatial(um.match, um.pm).w.teams[side].find((b) => b.id === id)!;
    p.morale = 60;
    delete p.fire;
    const base = body().tech;
    p.fire = 3;
    expect(body().tech).toBeGreaterThan(base);
    delete p.fire;
    p.morale = 5;
    expect(dayBonus(p)).toBeLessThan(0);
    expect(body().tech).toBeLessThan(base);
  });

  it('l’ordinateur préfère, à niveau proche, le joueur en confiance', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const other = g.clubs.find((c) => c.division === g.clubs[33].division && c.id !== 33)!;
    const squad = availableSquad(g, other.id);
    const best = autoLineup(squad, other.tactic.formation);
    const slots = slotsOf(other.tactic.formation);
    const pm = playerMap(g);
    let found = false;
    best.forEach((id, k) => {
      if (k === 0 || found) return;
      const p = pm.get(id)!;
      const sub = squad.find((q) => !best.includes(q.id) && q.pos === p.pos && levelAt(p, slots[k]) - levelAt(q, slots[k]) < 2.5);
      if (!sub) return;
      found = true;
      p.form = [-1.5, -1.5, -1.5, -1.5, -1.5];
      sub.form = [1.5, 1.5, 1.5, 1.5, 1.5];
      const on = teamInit(g, other.id, true).on;
      expect(on).toContain(sub.id);
      expect(on).not.toContain(p.id);
    });
    expect(found).toBe(true);
  });
});
