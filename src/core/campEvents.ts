// Les imprévus du stage (voir camp.ts) : après certaines séances, une situation de vestiaire tombe, en carte — un
// retard au rassemblement, la chanson des nouveaux, la canicule, un sponsor qui veut un shooting… Deux choix, chacun
// avec ce qu'il coûte et ce qu'il rapporte (cohésion, fraîcheur, caisse, supporters, moral ou progrès d'un joueur).
// Il faut trancher avant la séance suivante ; l'adjoint, lui, prend le choix sage.
//
// Les effets restent petits (quelques points de cohésion ou de fraîcheur) : un imprévu colore le stage, il ne le
// décide pas. Aucun choix n'est gratuit : celui qui soude le groupe fatigue, celui qui rapporte de l'argent coûte de
// la fraîcheur, celui qui ménage un joueur froisse le vestiaire.

import type { Camp, Trial } from './camp';
import { cadresOf, shiftCohesion } from './dressing';
import { freshOf, rest, tire, MATCH_COST } from './fresh';
import { userSquad } from './league';
import { moraleOf } from './morale';
import { progressInCamp } from './progress';
import { hashSeed, makeRng, pick } from './rng';
import type { Game, Player } from './types';
import { playerName, round1 } from './util';
import { scale } from './values';

const SALT = 5519;

export type CampEventKey = 'retard' | 'chanson' | 'chaleur' | 'soiree' | 'sponsor' | 'supporters' | 'accrochage' | 'pepite' | 'essai';

/** Ce que coûte ou rapporte un choix. */
export interface CampEffect {
  /** Cohésion du vestiaire. */
  cohesion?: number;
  /** Fraîcheur de tout le groupe (en points). */
  fresh?: number;
  /** Caisse, en k€ avant l'échelle de la division. */
  cash?: number;
  /** Humeur des supporters. */
  fans?: number;
  /** Moral du joueur de la carte. */
  morale?: number;
  /** Une part de journée de progrès en plus pour le joueur de la carte. */
  days?: number;
  /** Fraîcheur du joueur de la carte (en points). */
  pfresh?: number;
  /** Séances vues en plus (joueur à l'essai). */
  seen?: number;
}

export interface CampChoice {
  label: string;
  effect: CampEffect;
}

export type CampEventWho = 'any' | 'young' | 'cadre' | 'trial' | 'none';

export interface CampEventInfo {
  title: string;
  /** Une phrase, avec {p} pour le joueur de la carte. */
  text: string;
  who: CampEventWho;
  choices: [CampChoice, CampChoice];
  /** Le choix de l'adjoint. */
  adjoint: 0 | 1;
}

export const CAMP_EVENTS: Record<CampEventKey, CampEventInfo> = {
  retard: {
    title: 'Retard au rassemblement',
    text: '{p} arrive avec une heure de retard.',
    who: 'any',
    choices: [
      { label: 'Amende', effect: { cohesion: 2, morale: -8, cash: 1 } },
      { label: 'Fermer les yeux', effect: { cohesion: -2, morale: 4 } },
    ],
    adjoint: 0,
  },
  chanson: {
    title: 'La chanson du nouveau',
    text: 'La tradition : {p} doit chanter debout sur une chaise.',
    who: 'young',
    choices: [
      { label: 'Qu’il chante !', effect: { cohesion: 4, morale: -3 } },
      { label: 'L’en dispenser', effect: { cohesion: -1, morale: 4 } },
    ],
    adjoint: 0,
  },
  chaleur: {
    title: 'Coup de chaleur',
    text: 'Il fait 34° à l’heure de la séance.',
    who: 'none',
    choices: [
      { label: 'Décaler à l’aube', effect: { fresh: 5 } },
      { label: 'Serrer les dents', effect: { cohesion: 3, fresh: -4 } },
    ],
    adjoint: 0,
  },
  soiree: {
    title: 'Une soirée libre ?',
    text: '{p} demande une soirée libre pour tout le groupe.',
    who: 'cadre',
    choices: [
      { label: 'Accorder', effect: { cohesion: 4, fresh: -3, morale: 5 } },
      { label: 'Refuser', effect: { cohesion: -2, morale: -6 } },
    ],
    adjoint: 0,
  },
  sponsor: {
    title: 'Le sponsor débarque',
    text: 'Un sponsor veut un shooting photo avec {p}.',
    who: 'cadre',
    choices: [
      { label: 'Accepter', effect: { cash: 4, pfresh: -6, morale: 3 } },
      { label: 'Refuser', effect: { cohesion: 1 } },
    ],
    adjoint: 0,
  },
  supporters: {
    title: 'Les supporters sont là',
    text: 'Deux cents supporters attendent au bord du terrain.',
    who: 'none',
    choices: [
      { label: 'Séance ouverte', effect: { fans: 3, fresh: -2 } },
      { label: 'Huis clos', effect: { fans: -1, cohesion: 1 } },
    ],
    adjoint: 0,
  },
  accrochage: {
    title: 'Accrochage à l’entraînement',
    text: '{p} en vient aux mains avec un coéquipier.',
    who: 'any',
    choices: [
      { label: 'Sanctionner', effect: { cohesion: 2, morale: -8 } },
      { label: 'Laisser couler', effect: { cohesion: -3, morale: 2 } },
    ],
    adjoint: 0,
  },
  pepite: {
    title: 'Le jeune en redemande',
    text: '{p} reste après la séance pour travailler encore.',
    who: 'young',
    choices: [
      { label: 'Rester avec lui', effect: { days: 0.6, pfresh: -8 } },
      { label: 'L’envoyer se reposer', effect: { morale: 3 } },
    ],
    adjoint: 1,
  },
  essai: {
    title: 'L’essai se fait remarquer',
    text: '{p}, à l’essai, demande à jouer avec les titulaires.',
    who: 'trial',
    choices: [
      { label: 'L’y mettre', effect: { seen: 2, cohesion: -1 } },
      { label: 'Il attendra', effect: { cohesion: 1 } },
    ],
    adjoint: 1,
  },
};
export const CAMP_EVENT_KEYS = Object.keys(CAMP_EVENTS) as CampEventKey[];

/** Après quelles séances tombe un imprévu (jamais après la dernière). */
export const EVENT_AFTER: Record<Camp['kind'], number[]> = {
  presaison: [2, 4],
  treve: [2],
};

export interface CampEvent {
  key: CampEventKey;
  /** Le joueur de la carte (absent pour un imprévu de groupe). */
  who?: number;
  /** Le choix fait (absent tant qu'on n'a pas tranché). */
  choice?: 0 | 1;
  /** Après quelle séance. */
  after: number;
}

const active = (camp: Camp): Trial[] => (camp.trials ?? []).filter((t) => !t.signed && !t.gone);

/** Le joueur de la carte, selon l'imprévu : n'importe qui, le plus jeune, un cadre, un joueur à l'essai. */
function whoFor(g: Game, camp: Camp, who: CampEventWho, seed: number): number | undefined | null {
  const squad = userSquad(g).filter((p) => !p.out);
  const rng = makeRng(seed);
  if (who === 'none') return undefined;
  if (who === 'trial') return active(camp)[0]?.player.id ?? null;
  if (who === 'cadre') return cadresOf(g).find((c) => !c.p.out)?.p.id ?? null;
  if (who === 'young') {
    const young = [...squad].sort((a, b) => a.age - b.age || a.id - b.id).slice(0, 3);
    return young.length > 0 ? pick(rng, young).id : null;
  }
  return squad.length > 0 ? pick(rng, squad).id : null;
}

/** Après une séance : tire l'imprévu, s'il en tombe un à ce moment du stage (jamais deux fois le même). */
export function drawCampEvent(g: Game, camp: Camp): CampEvent | null {
  const n = camp.done.length;
  if (!EVENT_AFTER[camp.kind].includes(n) || n >= camp.total || camp.event) return null;
  const seed = hashSeed(g.seed, g.season, g.round, n, SALT);
  const used = new Set((camp.events ?? []).map((e) => e.key));
  const pool = CAMP_EVENT_KEYS.filter((k) => !used.has(k) && whoFor(g, camp, CAMP_EVENTS[k].who, seed) !== null);
  if (pool.length === 0) return null;
  const key = pick(makeRng(seed + 1), pool);
  const who = whoFor(g, camp, CAMP_EVENTS[key].who, seed);
  const ev: CampEvent = { key, after: n };
  if (who !== undefined && who !== null) ev.who = who;
  camp.event = ev;
  return ev;
}

/** Le joueur de la carte : de l'effectif, ou à l'essai. */
export function eventPlayer(g: Game, camp: Camp, ev: CampEvent): Player | undefined {
  if (ev.who === undefined) return undefined;
  return g.players.find((p) => p.id === ev.who) ?? camp.trials?.find((t) => t.player.id === ev.who)?.player;
}

/** La phrase de l'imprévu, avec le nom du joueur. */
export function eventText(g: Game, camp: Camp, ev: CampEvent): string {
  const p = eventPlayer(g, camp, ev);
  return CAMP_EVENTS[ev.key].text.replace('{p}', p ? playerName(p) : 'Un joueur');
}

/** La caisse d'un choix, à l'échelle de la division. */
export const effectCash = (g: Game, e: CampEffect): number => (e.cash ? Math.round(e.cash * scale(g)) : 0);

/** Tranche l'imprévu en cours ; rend faux s'il n'y en a pas. */
export function resolveCampEvent(g: Game, choice: 0 | 1): boolean {
  const camp = g.camp;
  const ev = camp?.event;
  if (!camp || !ev || ev.choice !== undefined) return false;
  const info = CAMP_EVENTS[ev.key];
  const e = info.choices[choice].effect;
  const p = eventPlayer(g, camp, ev);
  const why = `${info.title} : ${info.choices[choice].label.toLowerCase()}`;
  if (e.cohesion) shiftCohesion(g, e.cohesion, why);
  if (e.fresh) {
    for (const q of userSquad(g)) {
      if (q.out) continue;
      if (e.fresh > 0) rest(q, Math.min(1, e.fresh / Math.max(1, 100 - freshOf(q))));
      else tire(q, -e.fresh / MATCH_COST);
    }
  }
  const cash = effectCash(g, e);
  if (cash) g.cash = round1(g.cash + cash);
  if (e.fans) g.fans = Math.max(0, Math.min(100, Math.round(g.fans + e.fans)));
  if (p) {
    if (e.morale) p.morale = Math.max(0, Math.min(100, Math.round(moraleOf(p) + e.morale)));
    if (e.pfresh) tire(p, -e.pfresh / MATCH_COST);
    if (e.days && p.clubId === g.userClubId) {
      const res = progressInCamp(g, p, e.days, makeRng(hashSeed(g.seed, g.season, ev.after, p.id, SALT + 1)));
      if (res.gauge > 0) {
        const sum = ((camp.gains ??= {})[p.id] ??= { gauge: 0, points: 0 });
        sum.gauge = round1(sum.gauge + res.gauge);
        sum.points += res.gains.length;
        camp.points += res.gains.length;
      }
    }
    if (e.seen) {
      const t = camp.trials?.find((x) => x.player.id === p.id);
      if (t) t.seen += e.seen;
    }
  }
  ev.choice = choice;
  (camp.events ??= []).push({ ...ev });
  camp.event = undefined;
  camp.lastEvent = ev;
  return true;
}

/** L'adjoint tranche l'imprévu en cours, s'il y en a un. */
export function adjointEvent(g: Game): void {
  const ev = g.camp?.event;
  if (ev && ev.choice === undefined) resolveCampEvent(g, CAMP_EVENTS[ev.key].adjoint);
}

/** Un mot dans le bilan du stage : les imprévus tranchés. */
export function eventsNote(camp: Camp): string {
  const n = camp.events?.length ?? 0;
  return n > 0 ? ` ${n} imprévu${n > 1 ? 's' : ''} au vestiaire.` : '';
}
