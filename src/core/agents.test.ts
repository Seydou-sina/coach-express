// Les agents : qui ils sont, ce qu'ils changent aux prolongations, et le client qu'ils proposent.

import { describe, expect, it } from 'vitest';
import { agentFee, agentOf, AGENT_STYLE, type AgentStyle } from './agents';
import { askOf, demandOf, renew } from './contracts';
import { startCareer } from './game';
import { squadOf } from './league';
import { answerStory } from './hooks';
import { GUEST_BASE, setOrigin } from './origin';
import type { Game, Player } from './types';
import { createWorld, makePlayer } from './world';
import { makeRng } from './rng';

const career = (): Game => {
  const g = createWorld(2468);
  startCareer(g, 35);
  return g;
};

describe('qui sont les agents', () => {
  it('chaque joueur garde le même agent ; jusqu’à 19 ans, c’est sa famille', () => {
    const p = { id: 1234, age: 25 };
    expect(agentOf(p)).toEqual(agentOf({ ...p }));
    expect(agentOf({ id: 1234, age: 19 }).style).toBe('famille');
    // Un joueur invité chez un ami (voir origin.ts) garde son agent.
    setOrigin(GUEST_BASE + 7, 1234);
    expect(agentOf({ id: GUEST_BASE + 7, age: 25 })).toEqual(agentOf(p));
  });

  it('les caractères se répartissent : un quart de requins, deux sur cinq de classiques', () => {
    const count: Partial<Record<AgentStyle, number>> = {};
    for (let id = 1; id <= 4000; id++) {
      const s = agentOf({ id, age: 25 }).style;
      count[s] = (count[s] ?? 0) + 1;
    }
    expect((count.requin ?? 0) / 4000).toBeCloseTo(0.25, 1);
    expect((count.classique ?? 0) / 4000).toBeCloseTo(0.4, 1);
    expect(count.famille).toBeUndefined();
  });
});

describe('les agents dans les prolongations', () => {
  /** Un joueur du club dont l'agent a ce caractère (en changeant au besoin d'identifiant). */
  const withAgent = (g: Game, style: AgentStyle): Player => {
    const p = squadOf(g, g.userClubId).find((x) => x.age >= 20)!;
    for (let id = 900000; ; id++) {
      if (agentOf({ id, age: p.age }).style === style) {
        p.id = id;
        return p;
      }
    }
  };

  it('un requin pousse la demande et discute peu ; un conciliant discute volontiers', () => {
    const g = career();
    const p = withAgent(g, 'classique');
    const plain = demandOf(g, p);
    p.id = withAgent(g, 'requin').id;
    const shark = demandOf(g, p);
    expect(shark.wage).toBeGreaterThan(plain.wage);
    expect(shark.haggle).toBeLessThan(plain.haggle);
    expect(shark.reasons.some((r) => r.text.includes('requin'))).toBe(true);
    p.id = withAgent(g, 'conciliant').id;
    expect(demandOf(g, p).haggle).toBeGreaterThan(plain.haggle);
  });

  it('un carriériste veut une clause libératoire : sans elle, la demande monte de 10 %', () => {
    const g = career();
    const p = withAgent(g, 'carrieriste');
    const d = demandOf(g, p);
    expect(d.clauseWanted).toBe(true);
    expect(askOf(d)).toBeCloseTo(d.wage * 1.1, 1);
    // Avec une clause, plus de supplément (et la remise de la clause).
    expect(askOf(d, { clause: 0 })).toBeLessThan(d.wage);
  });

  it('la commission de l’agent se paie à la signature', () => {
    const g = career();
    const p = withAgent(g, 'requin');
    p.contract = 1;
    const cash = g.cash;
    expect(renew(g, p.id, 1, 'accept')).toBe('signed');
    expect(agentFee(p, p.wage!)).toBeCloseTo(p.wage! * AGENT_STYLE.requin.fee, 1);
    expect(g.cash).toBeCloseTo(cash - agentFee(p, p.wage!), 1);
  });
});

describe('le client qu’un agent propose', () => {
  const client = (g: Game): Player => makePlayer(makeRng(5), g.nextPlayerId++, -1, 'M', 55, 25);

  it('signé pendant le mercato : il rejoint le club, prix et commission payés', () => {
    const g = career();
    g.round = 1;
    const p = client(g);
    g.cash = 1000;
    g.story = { id: 'client', client: p, amount: 100, cost: 5, title: '', text: '', a: { label: '', detail: '' }, b: { label: '', detail: '' } };
    answerStory(g, 'a');
    expect(squadOf(g, g.userClubId).some((x) => x.id === p.id)).toBe(true);
    expect(g.cash).toBe(895);
  });

  it('mercato fermé : rien ne se fait', () => {
    const g = career();
    g.round = 5;
    const p = client(g);
    const cash = g.cash;
    g.story = { id: 'client', client: p, amount: 100, cost: 5, title: '', text: '', a: { label: '', detail: '' }, b: { label: '', detail: '' } };
    answerStory(g, 'a');
    expect(squadOf(g, g.userClubId).some((x) => x.id === p.id)).toBe(false);
    expect(g.cash).toBe(cash);
  });
});
