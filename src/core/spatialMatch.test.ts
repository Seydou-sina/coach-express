// Le match du joueur joué par le noyau spatial : le pont garde l'état du match cohérent avec ce qui se passe sur le terrain.

import { describe, expect, it } from 'vitest';
import { initCareer } from './economy';
import { createUserMatch } from './game';
import { resultOf, setTactic, substitute } from './match';
import { freeKick, nextMoment } from './moments';
import { setRestart } from './spatial/kicks';
import { injure } from './spatial/rules';
import { applyChoiceSpatial, attachSpatial, ballAt, BALL_STRIDE, framesAround, minuteDone, RATE, simulateSpatial, stepMinuteSpatial, STRIDE } from './spatialMatch';
import { hashSpatial } from './spatial/world';
import { isShotEvent } from './stats';
import { createWorld } from './world';

const LONG = 120_000;

describe('le match du joueur sur le noyau spatial', () => {
  it('se calcule par tranches sans changer : le même match, au pas près, que calculé d’un coup', () => {
    const play = (budget: number): { m: ReturnType<typeof createUserMatch>; hash: string; calls: number; events: string } => {
      const g = createWorld(77);
      initCareer(g, 35);
      const um = createUserMatch(g)!;
      const live = attachSpatial(um.match, um.pm);
      let calls = 0;
      // Comme l'écran : on rappelle tant que le match n'est pas fini ; une minute commencée reprend où elle s'était arrêtée.
      while (!um.match.finished && calls < 200_000) {
        stepMinuteSpatial(um.match, um.pm, live, budget);
        calls++;
      }
      return { m: um, hash: hashSpatial(live.w), calls, events: JSON.stringify(um.match.events.map((e) => [e.minute, e.type, e.side, e.playerId, e.text])) };
    };
    const whole = play(Infinity);
    const sliced = play(0.001);
    // Découpé en tranches minuscules, il a fallu bien plus d'appels…
    expect(sliced.calls).toBeGreaterThan(whole.calls * 5);
    // … pour exactement le même match : même terrain, mêmes événements, même score.
    expect(sliced.hash).toBe(whole.hash);
    expect(sliced.events).toBe(whole.events);
    expect([sliced.m!.match.teams[0].goals, sliced.m!.match.teams[1].goals]).toEqual([whole.m!.match.teams[0].goals, whole.m!.match.teams[1].goals]);
  }, LONG);

  it('dit si la minute en cours est finie, ou si elle s’est arrêtée en route', () => {
    const g = createWorld(78);
    initCareer(g, 35);
    const { match: m, pm } = createUserMatch(g)!;
    const live = attachSpatial(m, pm);
    expect(minuteDone(live)).toBe(true);
    stepMinuteSpatial(m, pm, live, 0.001);
    expect(m.minute).toBe(1);
    expect(minuteDone(live)).toBe(false);
    // La reprise ne recommence pas la minute : elle la finit.
    while (!minuteDone(live)) stepMinuteSpatial(m, pm, live, 0.001);
    expect(m.minute).toBe(1);
    stepMinuteSpatial(m, pm, live);
    expect(m.minute).toBe(2);
    expect(minuteDone(live)).toBe(true);
  }, LONG);

  it('se joue jusqu’au bout, et le résultat reprend fidèlement ce qui s’est passé sur le terrain', () => {
    const g = createWorld(2024);
    initCareer(g, 35);
    const { match: m, pm } = createUserMatch(g)!;
    const live = simulateSpatial(m, pm);
    expect(m.finished).toBe(true);
    expect(m.minute).toBeGreaterThanOrEqual(90);
    // Le score du match est celui du terrain, et chaque but a son événement.
    expect([m.teams[0].goals, m.teams[1].goals]).toEqual(live.w.score);
    for (const s of [0, 1] as const) {
      const goals = m.events.filter((e) => e.type === 'goal' && e.side === s).length;
      expect(goals).toBe(m.teams[s].goals);
      const shots = m.events.filter((e) => e.side === s && isShotEvent(e)).length;
      expect(m.teams[s].shots).toBeGreaterThanOrEqual(shots - 1);
      expect(m.teams[s].onTarget).toBeLessThanOrEqual(m.teams[s].shots);
      // La feuille de match et le terrain ont les mêmes joueurs, au même poste.
      expect(m.teams[s].on).toEqual(live.w.teams[s].map((p) => p.id));
      expect(m.teams[s].sentOff.length).toBe(live.w.stats.reds[s]);
    }
    // Chaque tir dit quand il est parti et quand son issue est tombée, pour que les vues le rejouent.
    for (const e of m.events.filter(isShotEvent)) {
      expect(e.t).toBeGreaterThan(0);
      expect(e.shotT).toBeLessThanOrEqual(e.t!);
      expect(e.xg).toBeGreaterThanOrEqual(0);
    }
    // Dix images par seconde de jeu.
    expect(live.count).toBeGreaterThanOrEqual(90 * 60 * RATE);
    const { a, b, k } = framesAround(live, 600.05);
    expect(live.frames[a]).toBeCloseTo(600, 1);
    expect(b).toBe(a + STRIDE);
    expect(k).toBeCloseTo(0.5, 1);
    // Le ballon, lui, est gardé à chaque pas du noyau : depuis le coup d'envoi jusqu'au dernier pas joué.
    expect(live.ballCount).toBe(live.w.tick + 1);
    const at = ballAt(live, live.frames[a])!;
    expect([at.x, at.y, at.z]).toEqual([live.frames[a + 1], live.frames[a + 2], live.frames[a + 3]]);
    // Entre deux pas, il glisse de l'un à l'autre.
    const tick = Math.round(live.frames[a] / 0.02);
    const mid = ballAt(live, (tick + 0.5) * 0.02)!;
    const [p, q] = [tick * BALL_STRIDE, (tick + 1) * BALL_STRIDE];
    expect(mid.x).toBeCloseTo((live.balls[p] + live.balls[q]) / 2, 5);
    expect(mid.z).toBeCloseTo((live.balls[p + 2] + live.balls[q + 2]) / 2, 5);
    // Le résultat se calcule comme avec le moteur par temps forts : notes, lignes des joueurs, buts attendus.
    const r = resultOf(m, pm);
    expect([r.hg, r.ag]).toEqual(live.w.score);
    expect(r.ratings!.length).toBeGreaterThanOrEqual(22);
    expect(r.possession).toBeGreaterThan(0.2);
    expect(r.possession).toBeLessThan(0.8);
  }, LONG);

  it('reporte sur le terrain un changement et une nouvelle formation décidés pendant une pause', () => {
    const g = createWorld(2024);
    initCareer(g, 35);
    const { match: m, pm } = createUserMatch(g)!;
    const me = m.teams[0].ai ? 1 : 0;
    const live = attachSpatial(m, pm);
    for (let i = 0; i < 30; i++) stepMinuteSpatial(m, pm, live);
    const t = m.teams[me];
    const outId = t.on[5];
    const inId = t.bench.find((id) => pm.get(id)?.pos !== 'G')!;
    expect(substitute(m, me, outId, inId, pm)).toBe(true);
    const formation = t.tactic.formation === '4-4-2' ? '4-3-3' : '4-4-2';
    setTactic(m, me, { ...t.tactic, formation, mentality: 'offensif' }, pm);
    stepMinuteSpatial(m, pm, live);
    const team = live.w.teams[me];
    expect(team.map((p) => p.id)).toEqual(t.on);
    expect(team.some((p) => p.id === inId)).toBe(true);
    expect(team.some((p) => p.id === outId)).toBe(false);
    expect(live.w.formations[me]).toBe(formation);
    expect(live.w.plans[me].attack).toBeGreaterThan(0);
    // Le changement n'est compté qu'une fois, des deux côtés.
    expect(live.w.subs[me]).toBe(t.subs);
    expect(m.events.filter((e) => e.type === 'sub' && e.playerId === inId).length).toBe(1);
  }, LONG);

  it('en coupe, une égalité au bout des 90 minutes mène à la prolongation, puis aux tirs au but', () => {
    const g = createWorld(2024);
    initCareer(g, 35);
    const { match: m, pm } = createUserMatch(g)!;
    m.cup = true;
    const live = attachSpatial(m, pm);
    while (m.minute < 89) stepMinuteSpatial(m, pm, live);
    // On force l'égalité juste avant la fin.
    m.teams[1].goals = m.teams[0].goals;
    live.w.score[1] = live.w.score[0];
    stepMinuteSpatial(m, pm, live);
    if (m.teams[0].goals === m.teams[1].goals) {
      expect(m.aet).toBe(true);
      expect(m.finished).toBe(false);
      expect(live.w.maxSubs).toBe(5);
      while (!m.finished && m.minute < 119) stepMinuteSpatial(m, pm, live);
      m.teams[1].goals = m.teams[0].goals;
      live.w.score[1] = live.w.score[0];
      stepMinuteSpatial(m, pm, live);
      expect(m.finished).toBe(true);
      if (m.teams[0].goals === m.teams[1].goals) expect(m.pens).not.toBeNull();
    }
  }, LONG);
});

describe('les décisions du match sur le noyau spatial', () => {
  /** Un match du joueur, déjà lancé depuis `minutes` minutes. */
  function started(minutes: number) {
    const g = createWorld(2024);
    initCareer(g, 35);
    const { match: m, pm } = createUserMatch(g)!;
    const me: 0 | 1 = m.teams[0].ai ? 1 : 0;
    const live = attachSpatial(m, pm);
    for (let i = 0; i < minutes; i++) stepMinuteSpatial(m, pm, live);
    // Un éventuel penalty du début de match : on le laisse au tireur du noyau.
    while (live.until !== null) stepMinuteSpatial(m, pm, live);
    return { m, pm, me, live };
  }

  it('un penalty pour l’équipe du joueur interrompt la minute, et c’est son tireur qui le tire', () => {
    const { m, pm, me, live } = started(20);
    const w = live.w;
    const gx = me === 0 ? 105 : 0;
    setRestart(w, 'penalty', me, gx - (me === 0 ? 11 : -11), 34);
    stepMinuteSpatial(m, pm, live);
    expect(m.pendingPenalty).toBe(me);
    expect(live.until).not.toBeNull();
    const moment = nextMoment(m, me, pm)!;
    expect(moment.id).toBe('penalty');
    const choice = moment.choices[moment.choices.length - 1];
    const id = Number(choice.id.split(':')[1]);
    applyChoiceSpatial(m, me, 'penalty', choice.id, pm, live);
    expect(m.pendingPenalty).toBeNull();
    const minute = m.minute;
    stepMinuteSpatial(m, pm, live);
    // La minute interrompue a repris là où elle s'était arrêtée.
    expect(m.minute).toBe(minute);
    // Le temps de placer le ballon et les joueurs (le temps mort d'un penalty) : il est tiré dans une minute suivante.
    const kickOf = () => m.events.find((e) => e.play === 'penalty' && e.side === me);
    for (let k = 0; k < 4 && !kickOf(); k++) stepMinuteSpatial(m, pm, live);
    expect(kickOf()?.playerId).toBe(id);
  }, LONG);

  it('un coup franc direct se joue sur le terrain, frappé par le tireur choisi', () => {
    const { m, pm, me, live } = started(20);
    const striker = freeKick(m, me, pm).striker.id;
    // Seulement ce qui suit la décision : un autre coup franc a pu être frappé plus tôt dans le match.
    const from = m.events.length;
    applyChoiceSpatial(m, me, 'freekick', 'direct', pm, live);
    expect(live.w.restart?.kind).toBe('freekick');
    expect(live.w.order?.kind).toBe('shoot');
    stepMinuteSpatial(m, pm, live);
    const shot = m.events.slice(from).find((e) => e.play === 'freekick' && e.side === me);
    expect(shot?.playerId).toBe(striker);
    expect(m.asked).toContain('freekick');
  }, LONG);

  it('sur le dernier corner, le gardien monte dans la surface adverse et le ballon est centré', () => {
    const { m, pm, me, live } = started(85);
    const crosses = live.w.stats.crosses[me];
    const from = live.count;
    applyChoiceSpatial(m, me, 'lastcorner', 'lc_keeper', pm, live);
    expect(live.w.order?.keeperUp).toBe(true);
    stepMinuteSpatial(m, pm, live);
    expect(live.w.stats.crosses[me]).toBeGreaterThan(crosses);
    // Le gardien est allé à moins de 20 mètres du but adverse.
    let deepest = 0;
    for (let f = from; f < live.count; f++) {
      const x = live.frames[f * STRIDE + 4 + me * 22];
      deepest = Math.max(deepest, me === 0 ? x : 105 - x);
    }
    expect(deepest).toBeGreaterThan(85);
  }, LONG);

  it('une consigne de fin de match change le comportement de l’équipe sur le terrain', () => {
    const { m, pm, me, live } = started(68);
    const before = live.w.plans[me].attack;
    applyChoiceSpatial(m, me, 'late', 'allin', pm, live);
    stepMinuteSpatial(m, pm, live);
    expect(live.w.plans[me].attack).toBeGreaterThan(before + 4);
    expect(live.w.plans[me].risk).toBeGreaterThan(1);
  }, LONG);

  it('un blessé de l’équipe du joueur reste sur le terrain jusqu’à sa décision', () => {
    const { m, pm, me, live } = started(30);
    const w = live.w;
    expect(w.askInjury[me]).toBe(true);
    const hurt = w.teams[me][5].id;
    injure(w, { s: me, i: 5 });
    stepMinuteSpatial(m, pm, live);
    expect(m.flags.injured).toBe(hurt);
    expect(m.teams[me].on).toContain(hurt);
    const moment = nextMoment(m, me, pm);
    if (moment?.id === 'injury') {
      applyChoiceSpatial(m, me, 'injury', 'inj_sub', pm, live);
      stepMinuteSpatial(m, pm, live);
      expect(w.teams[me].some((p) => p.id === hurt)).toBe(false);
    }
  }, LONG);
});
