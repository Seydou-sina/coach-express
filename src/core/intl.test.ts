import { describe, expect, it } from 'vitest';
import { callUps, DUAL_SHARE, DUALS, dualOf, INTL_AT, INTL_MORALE, intlOf, isIntlBreak, openIntl, playIntl, setKeep, teamName } from './intl';
import { completeRound, startCareer } from './game';
import { userSquad } from './league';
import type { Game, Player } from './types';
import { createWorld } from './world';

const ME = 36;
/** Un club à la veille d'une trêve, avec un crack du pays, un jeune prodige et un international sénégalais. */
const setup = (): { g: Game; star: Player; kid: Player; sn: Player } => {
  const g = createWorld(909);
  startCareer(g, ME);
  g.round = INTL_AT[0];
  const [star, kid, sn] = userSquad(g).filter((p) => p.pos !== 'G');
  Object.assign(star, { att: 99, def: 99, phy: 99, men: 99, age: 27 });
  Object.assign(kid, { age: 18, pot: 99 });
  Object.assign(sn, { att: 90, def: 90, phy: 90, men: 90, nation: 'sn', age: 26 });
  for (const p of [star, kid, sn]) {
    delete p.out;
    p.morale = 60;
  }
  return { g, star, kid, sn };
};

describe('la trêve internationale', () => {
  it('deux trêves par saison, après la 5e et la 14e journée', () => {
    const g = setup().g;
    expect(Array.from({ length: 18 }, (_, r) => r).filter((r) => isIntlBreak({ ...g, round: r }))).toEqual(INTL_AT);
  });

  it('le crack part en A, le jeune prodige chez les jeunes, l’étranger dans son pays', () => {
    const { g, star, kid, sn } = setup();
    const calls = new Map(callUps(g).map((c) => [c.id, c]));
    expect(calls.get(star.id)).toMatchObject({ squad: 'A', nation: 'fr' });
    expect(['espoirs', 'u19']).toContain(calls.get(kid.id)?.squad);
    expect(calls.get(sn.id)).toMatchObject({ squad: 'A', nation: 'sn' });
    expect(teamName(calls.get(sn.id)!)).toBe('Sénégal');
    expect(teamName({ squad: 'u19', nation: 'fr' })).toBe('France U19');
  });

  it('on peut garder un jeune, jamais un international A ; le jeune gardé le vit mal', () => {
    const { g, star, kid } = setup();
    openIntl(g);
    expect(setKeep(g, star.id, true)).toBe(false);
    expect(setKeep(g, kid.id, true)).toBe(true);
    const fresh = kid.fresh;
    playIntl(g);
    expect(kid.morale).toBe(60 + INTL_MORALE.kept);
    expect(kid.fresh).toBe(fresh);
    expect(intlOf(g)!.calls.find((c) => c.id === kid.id)!.games).toBeUndefined();
  });

  it('chaque convoqué joue deux matchs : il revient fatigué, compte ses sélections, et le message le raconte', () => {
    const { g, star } = setup();
    openIntl(g);
    expect(g.inbox!.at(-1)!.text).toMatch(/^Trêve internationale : /);
    playIntl(g);
    const c = intlOf(g)!.calls.find((x) => x.id === star.id)!;
    expect(c.games).toHaveLength(2);
    expect(c.dfresh!).toBeLessThan(0);
    const played = c.games!.filter((m) => m.min > 0).length;
    expect(star.caps ?? 0).toBe(played);
    if (played > 0) expect(c.first).toBe(true);
    for (const m of c.games!) expect(m.goals).toBeLessThanOrEqual(m.gf);
    expect(g.inbox!.at(-1)!.text).toMatch(/^Retour de trêve internationale/);
    expect(playIntl(g)).toBe(false);
  });

  it('pas de trêve en dehors des dates ; sans convoqué, rien à faire', () => {
    const { g } = setup();
    g.round = 6;
    expect(openIntl(g)).toBeNull();
    const g2 = createWorld(909);
    startCareer(g2, ME);
    g2.round = INTL_AT[1];
    for (const p of g2.players) if (p.clubId === g2.userClubId) Object.assign(p, { att: 1, def: 1, phy: 1, men: 1, pot: 1 });
    const b = openIntl(g2)!;
    expect(b.calls).toEqual([]);
    expect(b.done).toBe(true);
  });

  it('la journée ouvre la trêve, et ne la joue qu’avant le match suivant du club (pas avant un tour de coupe sans lui)', () => {
    // Le club de Division 1 qui a le plus d'internationaux.
    const count = (id: number): number => {
      const w = createWorld(909);
      startCareer(w, id);
      return callUps(w).length;
    };
    const ids = createWorld(909).clubs.filter((c) => c.division === 0).map((c) => c.id);
    const big = ids.sort((a, b) => count(b) - count(a) || a - b)[0];
    const g = createWorld(909);
    startCareer(g, big);
    while (g.round < INTL_AT[0]) completeRound(g);
    const b = intlOf(g)!;
    expect(b.calls.length).toBeGreaterThan(0);
    expect(b.done).toBeUndefined();
    completeRound(g);
    expect(g.intl!.done).toBe(true);
    expect(g.intl!.calls.some((c) => c.games)).toBe(true);
  }, 120000);

  it('près d’un joueur du pays sur cinq a une double nationalité, toujours la même ; sa petite sélection l’appelle à son niveau', () => {
    const g = createWorld(909);
    const locals = g.players.filter((p) => !p.nation);
    const share = locals.filter((p) => dualOf(p)).length / locals.length;
    expect(share).toBeGreaterThan(DUAL_SHARE - 0.03);
    expect(share).toBeLessThan(DUAL_SHARE + 0.03);
    const p = locals.find((x) => dualOf(x))!;
    expect(dualOf({ ...p })).toEqual(dualOf(p));
    expect(dualOf({ ...p, nation: 'es' })).toBeNull();
    startCareer(g, ME);
    const mine = userSquad(g).find((x) => dualOf(x) && x.pos !== 'G') ?? userSquad(g)[0];
    if (!dualOf(mine)) return;
    const bar = DUALS.find((d) => d.id === dualOf(mine)!.id)!.bar;
    Object.assign(mine, { att: bar + 5, def: bar + 5, phy: bar + 5, men: bar + 5, age: 27 });
    delete mine.out;
    g.round = INTL_AT[0];
    expect(callUps(g).find((c) => c.id === mine.id)?.nation).toBe(dualOf(mine)!.id);
  });
});
