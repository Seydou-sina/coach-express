// Défier un ami : le lien, l'équipe invitée, le niveau égal, et un défi complet entre deux parties.

import { describe, expect, it } from 'vitest';
import { detailOf } from './attributes';
import { hiddenOf, traitOf } from './character';
import {
  aggregate, CHALLENGE_VERSION, codeIn, completeFriendly, createFriendly, decode, encode, guestTeam, legFor, levelOfXI, linkOf, LinkError, outcomeText, receive, shareTeam,
  startChallenge, statusOf, verdictOf, type ChallengeMessage,
} from './challenge';
import { startCareer } from './game';
import { playerMap, squadOf } from './league';
import { appearanceOf } from './looks';
import { simulate } from './match';
import { GUEST_BASE } from './origin';
import { withOrder } from './roles';
import { withTaker } from './setPieces';
import type { Game } from './types';
import { createWorld } from './world';

const career = (seed: number, club: number): Game => {
  const g = createWorld(seed);
  startCareer(g, club);
  return g;
};

describe('le lien d’un défi', () => {
  it('un message fait l’aller-retour par son code, et le code se retrouve dans l’adresse', async () => {
    const g = career(11, 30);
    const msg = startChallenge(g, 'egal');
    const code = await encode(msg);
    expect(code).toMatch(/^[zj][A-Za-z0-9_-]+$/);
    expect(await decode(code)).toEqual(msg);
    const link = linkOf('https://exemple.fr/jeu/', code);
    expect(codeIn(new URL(link).hash)).toBe(code);
    expect(codeIn('#autre=1')).toBeNull();
    // Compressé, il tient dans un message : quelques kilo-octets au plus.
    expect(code.length).toBeLessThan(4000);
  });

  it('un lien abîmé, retouché ou d’une version plus récente est refusé, avec une explication', async () => {
    const g = career(11, 30);
    const msg = startChallenge(g, 'tel');
    const code = await encode(msg);
    await expect(decode(code.slice(0, code.length - 12))).rejects.toBeInstanceOf(LinkError);
    await expect(decode(`x${code.slice(1)}`)).rejects.toBeInstanceOf(LinkError);
    // Retouché : le texte change, l'empreinte non.
    const forged = JSON.stringify({ ...msg, rule: 'egal' } as ChallengeMessage);
    const tampered = `j${btoa(`${'0'}.${forged}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    await expect(decode(tampered)).rejects.toThrow(/retouché/);
    const future = await encode({ ...msg, v: CHALLENGE_VERSION + 1 } as ChallengeMessage);
    await expect(decode(future)).rejects.toThrow(/plus récente/);
  });
});

describe('l’équipe qui voyage', () => {
  it('part avec son onze, son banc, et les consignes de ses seuls joueurs de la feuille de match', () => {
    const g = career(12, 31);
    const club = g.clubs[g.userClubId];
    const squad = squadOf(g, club.id);
    const outsider = squad.find((p) => !shareTeam(g).players.some((s) => s[0] === p.id));
    let t = withOrder(club.tactic, squad[3].id, 'shoot', 1);
    if (outsider) t = withOrder(t, outsider.id, 'press', 1);
    club.tactic = t;
    const team = shareTeam(g);
    expect(team.on).toHaveLength(11);
    expect(team.bench.length).toBeLessThanOrEqual(7);
    expect(team.players).toHaveLength(team.on.length + team.bench.length);
    expect(team.club.name).toBe(club.name);
    if (outsider) expect(team.tactic.playerOrders?.[outsider.id]).toBeUndefined();
  });

  it('chez un ami, ses joueurs ont un identifiant d’invité, mais les mêmes notes, le même caractère et le même visage', () => {
    const g = career(12, 31);
    const team = shareTeam(g);
    const { init, players } = guestTeam(team);
    const pm = playerMap(g);
    for (const [k, p] of players.entries()) {
      const src = pm.get(team.players[k][0])!;
      expect(p.id).toBeGreaterThanOrEqual(GUEST_BASE);
      expect(detailOf(p, 'fin')).toBe(detailOf(src, 'fin'));
      expect(detailOf(p, 'tet')).toBe(detailOf(src, 'tet'));
      expect(traitOf(p)).toBe(traitOf(src));
      expect(hiddenOf(p)).toEqual(hiddenOf(src));
      expect(appearanceOf(p)).toEqual(appearanceOf(src));
    }
    expect(init.on.every((id) => id >= GUEST_BASE)).toBe(true);
    expect(init.ai).toBe(true);
  });

  it('sa tactique suit ses joueurs : capitaine, tireurs et consignes', () => {
    const g = career(12, 31);
    const club = g.clubs[g.userClubId];
    const on = shareTeam(g).on;
    club.tactic = withOrder(withTaker({ ...club.tactic, captain: on[4] }, 'penalty', on[9]), on[10], 'dribble', 1);
    const team = shareTeam(g);
    const { init, players } = guestTeam(team);
    const guestOf = (id: number): number => players[team.players.findIndex((s) => s[0] === id)].id;
    expect(init.tactic.captain).toBe(guestOf(on[4]));
    expect(init.tactic.setPieces?.penalty).toBe(guestOf(on[9]));
    expect(init.tactic.playerOrders?.[guestOf(on[10])]).toEqual({ dribble: 1 });
  });

  it('à niveau égal, son onze est ramené au niveau demandé', () => {
    const g = career(12, 31);
    const team = shareTeam(g);
    const plain = guestTeam(team);
    const before = levelOfXI(plain.init.on, new Map(plain.players.map((p) => [p.id, p])));
    const lifted = guestTeam(team, before + 12);
    expect(levelOfXI(lifted.init.on, new Map(lifted.players.map((p) => [p.id, p])))).toBeCloseTo(before + 12, 0);
  });
});

describe('un défi complet entre deux parties', () => {
  it('aller chez l’ami, retour chez moi : les deux voient le même score cumulé, et rien ne touche à la carrière', async () => {
    const a = career(21, 30);
    const b = career(22, 33);
    // 1. A lance le défi.
    const defi = await decode(await encode(startChallenge(a, 'tel')));
    expect(statusOf(a.challenges![0])).toBe('attente-reponse');
    // 2. B le reçoit et joue l'aller chez lui.
    const got = receive(b, defi);
    expect(got.what).toBe('defi');
    expect(receive(b, defi).what).toBe('deja');
    expect(statusOf(b.challenges![0])).toBe('jouer-aller');
    const bBefore = JSON.stringify(b.players);
    const aller = createFriendly(b, b.challenges![0])!;
    expect(aller.leg).toBe(1);
    expect(aller.match.teams[0].clubId).toBe(b.userClubId);
    const r1 = simulate(aller.match, aller.pm);
    const reponse = await decode(await encode(completeFriendly(b, defi.id, r1, aller.pm)!));
    expect(reponse.kind).toBe('reponse');
    expect(statusOf(b.challenges![0])).toBe('attente-retour');
    // Le match n'a rien changé aux joueurs de B.
    expect(JSON.stringify(b.players)).toBe(bBefore);
    // 3. A reçoit la réponse, joue le retour chez lui.
    expect(receive(a, reponse).what).toBe('reponse');
    expect(statusOf(a.challenges![0])).toBe('jouer-retour');
    expect(a.challenges![0].friend?.name).toBe(b.clubs[b.userClubId].name);
    const retour = createFriendly(a, a.challenges![0])!;
    expect(retour.leg).toBe(2);
    const r2 = simulate(retour.match, retour.pm);
    const fin = await decode(await encode(completeFriendly(a, defi.id, r2, retour.pm)!));
    expect(fin.kind).toBe('fin');
    // 4. B reçoit la fin.
    expect(receive(b, fin).what).toBe('fin');
    const [ra, rb] = [a.challenges![0], b.challenges![0]];
    expect(statusOf(ra)).toBe('termine');
    expect(statusOf(rb)).toBe('termine');
    expect(aggregate(ra)).toEqual({ mine: aggregate(rb).theirs, theirs: aggregate(rb).mine });
    expect(aggregate(ra).mine).toBe(r1.ag + r2.hg);
    const verdicts = [verdictOf(ra), verdictOf(rb)].sort();
    expect(verdicts).toEqual(verdictOf(ra) === 'nul' ? ['nul', 'nul'] : ['gagne', 'perdu']);
    // Les équipes de l'ami ne restent pas dans la partie, une fois le défi terminé.
    expect(ra.team).toBeUndefined();
    expect(rb.team).toBeUndefined();
  });

  it('chaque score se dit de mon côté, mes buts d’abord', () => {
    const mine = { id: 'x', mine: true, rule: 'tel' as const, season: 1, round: 0 };
    const leg = { c: 4, r: 1, goals: [] };
    expect(outcomeText(legFor(mine, leg))).toBe('victoire 4-1');
    expect(outcomeText(legFor({ ...mine, mine: false }, leg))).toBe('défaite 1-4');
    expect(outcomeText({ mine: 2, theirs: 2 })).toBe('nul 2-2');
  });

  it('un lien de son propre défi, ou une fin sans défi connu, ne change rien', async () => {
    const a = career(21, 30);
    const defi = startChallenge(a, 'tel');
    expect(receive(a, defi).what).toBe('mien');
    expect(receive(career(23, 31), { kind: 'fin', v: 1, id: 'inconnu', leg2: { c: 1, r: 0, goals: [] } }).what).toBe('inconnu');
  });
});
