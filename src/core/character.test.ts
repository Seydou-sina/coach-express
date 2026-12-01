// Le caractère des joueurs : sa répartition, ses effets en match et entre les matchs, et les situations qu'il fait naître.

import { describe, expect, it } from 'vitest';
import { BIG_NIGHT, cardFactor, growthFactor, LEADER_LIFT, PATIENCE_MORE, patienceOf, traitLift, traitOf, TRAIT_KEYS, TRAITS, type TraitKey } from './character';
import { valueOf } from './economy';
import { formBonus } from './form';
import { completeCupRound, completeRound, createUserMatch, playerMap, squadOf, startCareer } from './game';
import { answerStory, ambitiousStar } from './hooks';
import { powers } from './match';
import { playingTimeAfterMatch, promiseTime } from './morale';
import { gaugeGain } from './progress';
import { attachSpatial } from './spatialMatch';
import type { Game, Player } from './types';
import { createWorld } from './world';

/** Le premier identifiant (à partir de `from`) dont le trait est celui demandé. */
function idWith(t: TraitKey | null, from = 1): number {
  for (let id = from; ; id++) if (traitOf({ id }) === t) return id;
}

describe('le caractère des joueurs', () => {
  it('un joueur sur deux environ a un trait marqué, toujours le même, réparti selon les poids', () => {
    const N = 20000;
    const count: Record<string, number> = {};
    for (let id = 1; id <= N; id++) {
      const t = traitOf({ id }) ?? 'aucun';
      count[t] = (count[t] ?? 0) + 1;
    }
    expect(count.aucun / N).toBeGreaterThan(0.42);
    expect(count.aucun / N).toBeLessThan(0.5);
    for (const k of TRAIT_KEYS) expect(Math.abs(count[k] / N - TRAITS[k].weight / 100)).toBeLessThan(0.015);
    expect(traitOf({ id: 1234 })).toBe(traitOf({ id: 1234 }));
  });

  it('un meneur sur le terrain élève toute son équipe ; un joueur des grands soirs se sublime les grands soirs', () => {
    const leader = idWith('meneur');
    const big = idWith('grandsoir');
    const plain = idWith(null);
    expect(traitLift({ id: plain }, { on: [plain, leader] })).toBe(LEADER_LIFT);
    expect(traitLift({ id: plain }, { on: [plain, leader], sentOff: [leader] })).toBe(0);
    expect(traitLift({ id: big }, { on: [big, plain], big: true })).toBe(BIG_NIGHT);
    expect(traitLift({ id: big }, { on: [big, plain], big: false })).toBe(0);
    expect(traitLift({ id: plain }, { on: [plain], big: true })).toBe(0);
  });

  it('une tête brûlée prend plus de cartons, un professionnel moins ; il progresse plus vite ; un irrégulier a une forme plus marquée', () => {
    expect(cardFactor({ id: idWith('tete') })).toBeGreaterThan(1.5);
    expect(cardFactor({ id: idWith('pro') })).toBeLessThan(1);
    expect(cardFactor({ id: idWith(null) })).toBe(1);
    expect(growthFactor({ id: idWith('pro') })).toBeGreaterThan(growthFactor({ id: idWith('ambitieux') }));
    expect(growthFactor({ id: idWith('ambitieux') })).toBeGreaterThan(1);
    const form = [1, 1, 1, 1, 1];
    expect(formBonus({ id: idWith('irregulier'), form })).toBeGreaterThan(formBonus({ id: idWith(null), form }) * 1.4);
    expect(formBonus({ id: idWith('irregulier'), form: form.map((x) => -x) })).toBeLessThan(-2.5);
  });

  it('la progression du club du joueur tient compte du caractère', () => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const young = squadOf(g, 33).find((p) => p.age <= 22 && p.pot > p.att)!;
    const as = (id: number): Player => ({ ...young, id });
    expect(gaugeGain(g, as(idWith('pro')), true, 3).own).toBeGreaterThan(gaugeGain(g, as(idWith(null)), true, 3).own * 1.1);
  });

  it('les grands soirs : la coupe pour tous, le championnat contre un des trois premiers', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    for (let i = 0; i < 4; i++) completeRound(g);
    const um = createUserMatch(g)!;
    if (um.uf.kind !== 'league') {
      expect(um.match.teams[0].big && um.match.teams[1].big).toBe(true);
      completeCupRound(g, { idx: um.uf.idx, result: { hg: 1, ag: 0, scorers: [], played: [], shots: [0, 0], onTarget: [0, 0], possession: 0.5, pens: null } });
    }
    const m = createUserMatch(g)!;
    expect(typeof m.match.teams[0].big).toBe('boolean');
    // Un grand soir donne +2 au joueur des grands soirs, dans les deux moteurs.
    const side = m.uf.side;
    const t = m.match.teams[side];
    const id = t.on[9];
    const p = m.pm.get(id)!;
    const asBig = { ...p, id: idWith('grandsoir', 300000) };
    m.pm.set(asBig.id, asBig);
    t.on[9] = asBig.id;
    t.big = false;
    const flat = powers(m.match, side, m.pm);
    t.big = true;
    const up = powers(m.match, side, m.pm);
    expect(up.att).toBeGreaterThan(flat.att);
    const body = (big: boolean) => {
      t.big = big;
      return attachSpatial(m.match, m.pm).w.teams[side].find((b) => b.id === asBig.id)!;
    };
    expect(body(true).tech).toBeGreaterThan(body(false).tech);
  });

  it('le noyau spatial donne à chacun son risque de carton', () => {
    const g = createWorld(77);
    startCareer(g, 35);
    const um = createUserMatch(g)!;
    const live = attachSpatial(um.match, um.pm);
    for (const team of live.w.teams) for (const b of team) expect(b.rash).toBe(cardFactor({ id: b.id }));
  });
});

describe('les situations : le temps de jeu et l’ambitieux', () => {
  const setup = (): { g: Game; p: Player } => {
    const g = createWorld(2024);
    startCareer(g, 33);
    const squad = squadOf(g, 33).sort((a, b) => b.att + b.def + b.phy + b.men - (a.att + a.def + a.phy + a.men));
    const p = squad.find((x) => patienceOf(x) === 5 && x.pos !== 'G')!;
    return { g, p };
  };

  it('un bon joueur laissé en tribune réclame du temps de jeu, puis son transfert ; le faire jouer arrange tout', () => {
    const { g, p } = setup();
    p.morale = 60;
    const notes: string[] = [];
    for (let i = 0; i < 4; i++) notes.push(...playingTimeAfterMatch(g, new Set()));
    expect(p.wantsTime).toBeUndefined();
    notes.push(...playingTimeAfterMatch(g, new Set()));
    expect(p.wantsTime).toBe(true);
    expect(notes.some((n) => n.includes(p.last) && n.includes('temps de jeu'))).toBe(true);
    for (let i = 0; i < PATIENCE_MORE; i++) playingTimeAfterMatch(g, new Set());
    expect(p.wantsOut).toBe(true);
    expect(p.morale!).toBeLessThan(50);
    const back = playingTimeAfterMatch(g, new Set([p.id]));
    expect(back.some((n) => n.includes(p.last))).toBe(true);
    expect(p.wantsTime || p.wantsOut || p.benched).toBeFalsy();
  });

  it('la doublure du gardien ne réclame pas sa place', () => {
    const { g } = setup();
    const keepers = squadOf(g, 33).filter((p) => p.pos === 'G').sort((a, b) => b.def + b.men - (a.def + a.men));
    expect(keepers.length).toBeGreaterThan(1);
    const second = keepers[1];
    for (let i = 0; i < 12; i++) playingTimeAfterMatch(g, new Set([keepers[0].id]));
    expect(second.wantsTime).toBeUndefined();
  });

  it('un fidèle ne réclame jamais ; un ambitieux réclame plus tôt ; un blessé ou un remplaçant ordinaire non plus', () => {
    const { g } = setup();
    const squad = squadOf(g, 33).filter((x) => x.pos !== 'G').sort((a, b) => b.att + b.def + b.phy + b.men - (a.att + a.def + a.phy + a.men));
    const fid = { ...squad[0], id: idWith('fidele', 400000) };
    const amb = { ...squad[1], id: idWith('ambitieux', 400000) };
    g.players.push(fid, amb);
    for (let i = 0; i < 3; i++) playingTimeAfterMatch(g, new Set());
    expect(amb.wantsTime).toBe(true);
    for (let i = 0; i < 12; i++) playingTimeAfterMatch(g, new Set());
    expect(fid.wantsTime).toBeUndefined();
    const hurt = squad.find((x) => patienceOf(x) === 5 && x.pos !== 'G' && x.id !== squad[0].id && x.id !== squad[1].id)!;
    delete hurt.wantsTime;
    delete hurt.benched;
    hurt.out = 20;
    for (let i = 0; i < 8; i++) playingTimeAfterMatch(g, new Set());
    expect(hurt.wantsTime).toBeUndefined();
  });

  it('une promesse de temps de jeu le fait patienter', () => {
    const { g, p } = setup();
    for (let i = 0; i < 9; i++) playingTimeAfterMatch(g, new Set());
    expect(p.wantsOut).toBe(true);
    const before = p.morale!;
    expect(promiseTime(g, p.id)).toBe(true);
    expect(p.promise).toBeDefined();
    expect(p.morale!).toBeGreaterThan(before);
    expect(p.wantsOut || p.wantsTime).toBeFalsy();
    // Promis : il ne réclame plus d'ici la fin de la saison.
    for (let i = 0; i < 8; i++) playingTimeAfterMatch(g, new Set());
    expect(p.wantsTime).toBeUndefined();
    expect(promiseTime(g, p.id)).toBe(false);
  });

  it('l’ambitieux appelé par un club plus huppé : le vendre, le retenir avec une promesse, ou refuser net', () => {
    const answer = (choice: 'a' | 'b' | 'c'): { g: Game; p: Player; cash: number } => {
      const g = createWorld(2024);
      startCareer(g, 33);
      const top = squadOf(g, 33).sort((a, b) => valueOf(b) - valueOf(a))[0];
      const p = { ...top, id: idWith('ambitieux', 500000) };
      g.players = g.players.filter((x) => x.id !== top.id);
      g.players.push(p);
      expect(ambitiousStar(g)?.id).toBe(p.id);
      const buyer = g.clubs.find((c) => c.division < g.clubs[33].division)!;
      g.story = {
        id: 'ambition', playerId: p.id, amount: 100, cost: 5, clubId: buyer.id, title: '', text: '',
        a: { label: '', detail: '' }, b: { label: '', detail: '' }, c: { label: '', detail: '' },
      };
      const cash = g.cash;
      expect(answerStory(g, choice)).toBe(true);
      return { g, p, cash };
    };
    const sold = answer('a');
    expect(sold.g.cash).toBeCloseTo(sold.cash + 100, 5);
    expect(playerMap(sold.g).get(sold.p.id)?.clubId).not.toBe(33);
    const kept = answer('b');
    expect(kept.p.promise).toBeDefined();
    expect(kept.g.cash).toBeCloseTo(kept.cash - 5, 5);
    const refused = answer('c');
    expect(refused.p.wantsOut).toBe(true);
    // Il joue toujours : sa demande ne s'efface pas pour autant (seule une promesse, ou l'intersaison, l'efface).
    playingTimeAfterMatch(refused.g, new Set([refused.p.id]));
    expect(refused.p.wantsOut).toBe(true);
    expect(promiseTime(refused.g, refused.p.id)).toBe(true);
    expect(refused.p.wantsOut).toBeUndefined();
    expect(refused.p.form![0]).toBeLessThan(0);
    expect(ambitiousStar(refused.g)?.id).not.toBe(refused.p.id);
  });
});
