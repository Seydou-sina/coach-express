// Défier un ami, sans serveur : un défi en aller-retour qui voyage dans des liens (par message, par exemple).
//
//   1. Celui qui lance le défi envoie un lien avec son équipe (son onze, son banc, toute sa tactique).
//   2. Son ami l'ouvre et joue l'aller, chez lui, en direct, contre cette équipe menée par l'ordinateur avec sa tactique
//      figée ; puis il lui renvoie un lien avec sa propre équipe et le score de l'aller.
//   3. Le premier joue le retour, chez lui, contre l'équipe de son ami ; les deux scores s'additionnent. Il renvoie un
//      dernier lien avec le score du retour, pour que son ami connaisse le résultat.
//
// Chaque match se joue sur un seul appareil, et seul son résultat voyage : le même match, rejoué sur un autre
// navigateur, pourrait finir autrement (le calcul n'y est pas identique au bit près). Un défi ne compte pas pour la
// carrière : ni fatigue, ni blessure, ni carton, ni argent ; il reste dans l'historique des défis. Les deux équipes y
// jouent à leurs notes : la fraîcheur, la forme, le moral et le « en feu » ne comptent pas, d'un côté comme de l'autre.
//
// Celui qui lance le défi choisit le niveau : les équipes telles qu'elles sont, ou à niveau égal (l'équipe invitée est
// ramenée au niveau moyen du onze de celui qui la reçoit : seuls les choix des entraîneurs les départagent).
//
// Le lien porte ses données après le `#` (le navigateur ne les envoie à aucun serveur), compressées. Une empreinte
// permet de reconnaître un lien abîmé ou retouché : ce n'est pas une protection, seulement une vérification.

import { validBench, validLineup, squadOf } from './league';
import { identityOf, type Identity } from './identity';
import { createMatch, type MatchResult, type MatchState, type PlayerMap, type TeamInit } from './match';
import { GUEST_BASE, setOrigin } from './origin';
import { ovr } from './ratings';
import { hashSeed } from './rng';
import type { Spot } from './attributes';
import type { Club, Game, Player, Pos, Tactic } from './types';

/** La version des liens : un lien d'une version plus récente que le jeu demande de mettre le jeu à jour. */
export const CHALLENGE_VERSION = 1;

export type LevelRule = 'tel' | 'egal';
export const LEVEL_RULE_LABEL: Record<LevelRule, { label: string; text: string; /** La règle en quelques mots, sous le choix. */ short: string }> = {
  tel: { label: 'Telles quelles', text: 'Chacun joue avec son équipe telle qu’elle est : le club le plus fort a l’avantage.', short: 'Le club le plus fort a l’avantage.' },
  egal: {
    label: 'À niveau égal',
    text: 'Dans chaque match, l’équipe invitée est ramenée au niveau moyen du onze qui la reçoit : seuls les choix des entraîneurs départagent.',
    short: 'Seuls les choix des entraîneurs départagent.',
  },
};

/** Un joueur tel qu'il voyage dans un lien : de quoi le refaire à l'identique chez un ami (0 : absent). */
export type SharedPlayer = [id: number, first: string, last: string, age: number, pos: Pos, att: number, def: number, phy: number, men: number, spot: Spot | 0, seed: number, nation: string | 0];

/** Une équipe telle qu'elle voyage : son club, son onze et son banc (identifiants d'origine), sa tactique, ses joueurs. */
export interface SharedTeam {
  club: Identity;
  division: number;
  tactic: Tactic;
  on: number[];
  bench: number[];
  players: SharedPlayer[];
  /** L'équipe d'une carrière retouchée dans le bac à sable de l'éditeur (voir editor.ts) : son ami le saura. */
  edited?: boolean;
}

/** Un match du défi, en peu de mots : les buts de celui qui a lancé le défi (`c`) et de celui qui l'a reçu (`r`), et les buteurs. */
export interface Leg {
  c: number;
  r: number;
  /** Minute, camp, nom du buteur. */
  goals: [number, 'c' | 'r', string][];
}

/** Ce que porte un lien : le défi, la réponse (après l'aller), ou la fin (après le retour). */
export type ChallengeMessage =
  | { kind: 'defi'; v: number; id: string; rule: LevelRule; c: SharedTeam }
  | { kind: 'reponse'; v: number; id: string; rule: LevelRule; r: SharedTeam; leg1: Leg }
  | { kind: 'fin'; v: number; id: string; leg2: Leg };

/** Un défi dans l'historique de la partie. */
export interface ChallengeRecord {
  id: string;
  /** C'est moi qui l'ai lancé. */
  mine: boolean;
  rule: LevelRule;
  /** Le club de l'ami (inconnu tant qu'il n'a pas répondu à un défi que j'ai lancé). */
  friend?: Identity & { division: number; edited?: boolean };
  /** Son équipe, le temps de jouer mon match contre elle. */
  team?: SharedTeam;
  /** L'aller (chez celui qui a reçu le défi) et le retour (chez celui qui l'a lancé). */
  leg1?: Leg;
  leg2?: Leg;
  /** Le dernier lien à envoyer à l'ami (le code seulement), pour pouvoir le renvoyer. */
  code?: string;
  season: number;
  round: number;
}

/** Où en est un défi, vu de chez moi. */
export type ChallengeStatus = 'attente-reponse' | 'jouer-aller' | 'attente-retour' | 'jouer-retour' | 'termine';
export function statusOf(r: ChallengeRecord): ChallengeStatus {
  if (r.leg2) return 'termine';
  if (r.mine) return r.leg1 ? 'jouer-retour' : 'attente-reponse';
  return r.leg1 ? 'attente-retour' : 'jouer-aller';
}

/** Les défis gardés dans la partie : les plus anciens terminés partent au-delà. */
const KEEP = 30;

// ---------- L'équipe qui voyage ----------

/** Les états du moment qui ne comptent pas dans un défi : la fraîcheur, la forme, le moral, le « en feu ». */
function atRest(p: Player): Player {
  const q = { ...p };
  delete q.fresh;
  delete q.form;
  delete q.recent;
  delete q.morale;
  delete q.fire;
  return q;
}

/** Mon équipe telle qu'elle part dans un lien : mon onze et mon banc du moment, toute ma tactique. */
export function shareTeam(g: Game): SharedTeam {
  const club = g.clubs[g.userClubId];
  const on = validLineup(g, club);
  const bench = validBench(g, club, on);
  const byId = new Map(squadOf(g, club.id).map((p) => [p.id, p]));
  const players = [...on, ...bench].map((id) => byId.get(id)!).filter(Boolean);
  const sheet = new Set(players.map((p) => p.id));
  const tactic: Tactic = structuredClone(club.tactic);
  // Les consignes individuelles des seuls joueurs de la feuille de match.
  if (tactic.playerOrders) for (const id of Object.keys(tactic.playerOrders)) if (!sheet.has(Number(id))) delete tactic.playerOrders[Number(id)];
  return {
    club: identityOf(club),
    division: club.division,
    tactic,
    on,
    bench,
    players: players.map((p): SharedPlayer => [p.id, p.first, p.last, p.age, p.pos, p.att, p.def, p.phy, p.men, p.spot ?? 0, p.detailSeed ?? p.id, p.nation ?? 0]),
    ...(g.edited ? { edited: true } : {}),
  };
}

/**
 * L'équipe d'un ami, prête à jouer chez moi : ses joueurs reçoivent un identifiant d'invité (voir origin.ts), leur
 * tactique suit (capitaine, tireurs, consignes). Avec `level`, ses notes sont décalées pour que son onze ait ce niveau moyen.
 */
export function guestTeam(t: SharedTeam, level?: number): { init: TeamInit; players: Player[] } {
  const idOf = new Map<number, number>();
  const players = t.players.map(([id, first, last, age, pos, att, def, phy, men, spot, seed, nation], k): Player => {
    const guest = GUEST_BASE + k;
    idOf.set(id, guest);
    setOrigin(guest, id);
    const p: Player = { id: guest, clubId: -2, first, last, age, pos, att, def, phy, men, pot: Math.max(att, def, phy, men), goals: 0, apps: 0, detailSeed: seed };
    if (spot) p.spot = spot;
    if (nation) p.nation = nation;
    return p;
  });
  const map = (id: number | undefined): number | undefined => (id === undefined ? undefined : idOf.get(id));
  const on = t.on.map((id) => idOf.get(id)!).filter((id) => id !== undefined);
  if (level !== undefined) {
    const xi = players.filter((p) => on.includes(p.id));
    const shift = Math.round(level - xi.reduce((s, p) => s + ovr(p), 0) / Math.max(1, xi.length));
    for (const p of players) for (const k of ['att', 'def', 'phy', 'men'] as const) p[k] = Math.max(1, Math.min(99, p[k] + shift));
  }
  const tactic: Tactic = structuredClone(t.tactic);
  tactic.captain = map(tactic.captain);
  tactic.taker = map(tactic.taker);
  if (tactic.setPieces) {
    for (const k of ['penalty', 'freekick', 'corner'] as const) {
      const id = map(tactic.setPieces[k]);
      if (id === undefined) delete tactic.setPieces[k];
      else tactic.setPieces[k] = id;
    }
  }
  if (tactic.playerOrders) {
    const orders: Tactic['playerOrders'] = {};
    for (const [id, o] of Object.entries(tactic.playerOrders)) {
      const g = map(Number(id));
      if (g !== undefined) orders[g] = o;
    }
    tactic.playerOrders = orders;
  }
  for (const k of ['captain', 'taker'] as const) if (tactic[k] === undefined) delete tactic[k];
  const init: TeamInit = { clubId: -2, name: t.club.name, ai: true, tactic, on, bench: t.bench.map((id) => idOf.get(id)!).filter((id) => id !== undefined) };
  return { init, players };
}

/** Le niveau moyen d'un onze. */
export const levelOfXI = (on: number[], pm: PlayerMap): number => on.reduce((s, id) => s + ovr(pm.get(id)!), 0) / Math.max(1, on.length);

/** Le club d'un ami, tel que l'écran du match le montre. */
export function guestClub(t: SharedTeam, tactic: Tactic): Club {
  return { id: -2, name: t.club.name, short: t.club.short, colors: [...t.club.colors], pattern: t.club.pattern, division: t.division, tactic, lineup: [] };
}

// ---------- Le match ----------

export interface Friendly {
  match: MatchState;
  pm: PlayerMap;
  /** L'aller (je l'ai reçu) ou le retour (je l'ai lancé). */
  leg: 1 | 2;
  guest: Club;
  /** De combien de points l'équipe de l'ami a été décalée (à niveau égal). */
  shift: number;
}

/** Mon match du défi : chez moi, contre l'équipe de mon ami. Rien ne touche à mes joueurs : ils jouent ici des copies. */
export function createFriendly(g: Game, rec: ChallengeRecord): Friendly | null {
  if (!rec.team || statusOf(rec) !== (rec.mine ? 'jouer-retour' : 'jouer-aller')) return null;
  const club = g.clubs[g.userClubId];
  const on = validLineup(g, club);
  const bench = validBench(g, club, on);
  const pm: PlayerMap = new Map();
  for (const p of squadOf(g, club.id)) pm.set(p.id, atRest(p));
  const mine: TeamInit = { clubId: club.id, name: club.name, ai: false, tactic: structuredClone(club.tactic), on, bench };
  const level = rec.rule === 'egal' ? levelOfXI(on, pm) : undefined;
  const before = rec.rule === 'egal' ? levelOfXI(rec.team.on, new Map(rec.team.players.map((s) => [s[0], { att: s[5], def: s[6], phy: s[7], men: s[8], pos: s[4] } as Player]))) : 0;
  const guest = guestTeam(rec.team, level);
  for (const p of guest.players) pm.set(p.id, p);
  const leg = rec.mine ? 2 : 1;
  const match = createMatch(hashSeed(seedOf(rec.id), leg, 4242), mine, guest.init);
  return { match, pm, leg, guest: guestClub(rec.team, guest.init.tactic), shift: level === undefined ? 0 : Math.round(level - before) };
}

/** Le score de mon match, en peu de mots (je jouais à domicile). */
export function legOf(rec: ChallengeRecord, result: MatchResult, pm: PlayerMap): Leg {
  const me: 'c' | 'r' = rec.mine ? 'c' : 'r';
  const them: 'c' | 'r' = rec.mine ? 'r' : 'c';
  const goals = result.scorers.map((s): [number, 'c' | 'r', string] => [s.minute, s.side === 0 ? me : them, pm.get(s.playerId)?.last ?? '?']);
  return rec.mine ? { c: result.hg, r: result.ag, goals } : { c: result.ag, r: result.hg, goals };
}

/** Mes buts et les siens dans un match du défi. */
export const legFor = (rec: ChallengeRecord, l: Leg): { mine: number; theirs: number } => (rec.mine ? { mine: l.c, theirs: l.r } : { mine: l.r, theirs: l.c });

/** Un score dit de mon côté, mes buts d'abord : « victoire 4-1 », « défaite 1-4 », « nul 2-2 ». */
export function outcomeText(s: { mine: number; theirs: number }): string {
  const score = `${s.mine}-${s.theirs}`;
  return s.mine > s.theirs ? `victoire ${score}` : s.mine < s.theirs ? `défaite ${score}` : `nul ${score}`;
}

/** Le score cumulé, vu de chez moi : mes buts, les siens. */
export function aggregate(rec: ChallengeRecord): { mine: number; theirs: number } {
  const legs = [rec.leg1, rec.leg2].filter((l): l is Leg => !!l);
  const c = legs.reduce((s, l) => s + l.c, 0);
  const r = legs.reduce((s, l) => s + l.r, 0);
  return rec.mine ? { mine: c, theirs: r } : { mine: r, theirs: c };
}

/** Le verdict d'un défi terminé, vu de chez moi. */
export function verdictOf(rec: ChallengeRecord): 'gagne' | 'nul' | 'perdu' | null {
  if (!rec.leg2) return null;
  const { mine, theirs } = aggregate(rec);
  return mine > theirs ? 'gagne' : mine < theirs ? 'perdu' : 'nul';
}

// ---------- Les étapes du défi, dans la partie ----------

const recordsOf = (g: Game): ChallengeRecord[] => (g.challenges ??= []);

function keep(g: Game, rec: ChallengeRecord): void {
  const list = recordsOf(g).filter((r) => r.id !== rec.id);
  list.unshift(rec);
  // Au-delà de `KEEP`, les défis terminés les plus anciens partent.
  while (list.length > KEEP) {
    const k = list.map((r) => statusOf(r) === 'termine').lastIndexOf(true);
    list.splice(k >= 0 ? k : list.length - 1, 1);
  }
  g.challenges = list;
}

/** Un identifiant de défi : assez long pour ne jamais en croiser un autre. */
function newId(g: Game): string {
  const r = hashSeed(g.seed, g.season, g.round, Date.now() % 1e9, Math.floor(Math.random() * 1e9));
  return (r >>> 0).toString(36) + Date.now().toString(36);
}
const seedOf = (id: string): number => [...id].reduce((h, ch) => hashSeed(h, ch.charCodeAt(0)), 7);

/** Lance un défi : le message à envoyer (dans un lien), et le défi gardé dans la partie. */
export function startChallenge(g: Game, rule: LevelRule): ChallengeMessage {
  const id = newId(g);
  const msg: ChallengeMessage = { kind: 'defi', v: CHALLENGE_VERSION, id, rule, c: shareTeam(g) };
  keep(g, { id, mine: true, rule, season: g.season, round: g.round });
  return msg;
}

/** Ce qu'un lien reçu a changé : un nouveau défi, l'aller joué par mon ami, le défi terminé ; ou rien. */
export type Received = { what: 'defi' | 'reponse' | 'fin'; rec: ChallengeRecord } | { what: 'deja' | 'inconnu' | 'mien'; rec?: ChallengeRecord };

/** Range dans la partie ce qu'apporte un lien. */
export function receive(g: Game, msg: ChallengeMessage): Received {
  const old = recordsOf(g).find((r) => r.id === msg.id);
  if (msg.kind === 'defi') {
    if (old?.mine) return { what: 'mien', rec: old };
    if (old) return { what: 'deja', rec: old };
    const rec: ChallengeRecord = { id: msg.id, mine: false, rule: msg.rule, friend: { ...msg.c.club, division: msg.c.division, ...(msg.c.edited ? { edited: true } : {}) }, team: msg.c, season: g.season, round: g.round };
    keep(g, rec);
    return { what: 'defi', rec };
  }
  if (msg.kind === 'reponse') {
    if (old && !old.mine) return { what: 'mien', rec: old };
    if (old?.leg1) return { what: 'deja', rec: old };
    // Un défi lancé depuis une autre partie (ou un autre appareil) : on le reprend ici.
    const rec: ChallengeRecord = { ...(old ?? { id: msg.id, mine: true, rule: msg.rule, season: g.season, round: g.round }), friend: { ...msg.r.club, division: msg.r.division, ...(msg.r.edited ? { edited: true } : {}) }, team: msg.r, leg1: msg.leg1 };
    delete rec.code;
    keep(g, rec);
    return { what: 'reponse', rec };
  }
  if (!old) return { what: 'inconnu' };
  if (old.mine) return { what: 'mien', rec: old };
  if (old.leg2) return { what: 'deja', rec: old };
  const rec: ChallengeRecord = { ...old, leg2: msg.leg2 };
  delete rec.team;
  delete rec.code;
  keep(g, rec);
  return { what: 'fin', rec };
}

/** Mon match du défi est joué : le score est gardé, et le message à renvoyer à mon ami. */
export function completeFriendly(g: Game, id: string, result: MatchResult, pm: PlayerMap): ChallengeMessage | null {
  const rec = recordsOf(g).find((r) => r.id === id);
  if (!rec || !rec.team) return null;
  const leg = legOf(rec, result, pm);
  if (rec.mine) {
    const done: ChallengeRecord = { ...rec, leg2: leg };
    delete done.team;
    keep(g, done);
    return { kind: 'fin', v: CHALLENGE_VERSION, id, leg2: leg };
  }
  keep(g, { ...rec, leg1: leg });
  return { kind: 'reponse', v: CHALLENGE_VERSION, id, rule: rec.rule, r: shareTeam(g), leg1: leg };
}

/** Garde le code du lien à envoyer, pour pouvoir le renvoyer plus tard. */
export function rememberCode(g: Game, id: string, code: string): void {
  const rec = recordsOf(g).find((r) => r.id === id);
  if (rec) rec.code = code;
}

// ---------- Le lien ----------

/** Une empreinte du texte (FNV-1a sur 32 bits), pour reconnaître un lien abîmé ou retouché. */
function print(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const toBase64Url = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (text: string): Uint8Array => {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}

/**
 * Le code d'un message, à mettre dans un lien : compressé quand le navigateur sait le faire (« z »), sinon tel quel
 * (« j »), avec son empreinte.
 */
export async function encode(msg: ChallengeMessage): Promise<string> {
  const json = JSON.stringify(msg);
  const body = `${print(json)}.${json}`;
  const bytes = new TextEncoder().encode(body);
  if (typeof CompressionStream === 'function') return `z${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
  return `j${toBase64Url(bytes)}`;
}

/** Pourquoi un lien n'a pas pu être lu. */
export class LinkError extends Error {}

/** Le message d'un code ; une `LinkError` s'il est abîmé, retouché, ou d'une version plus récente du jeu. */
export async function decode(code: string): Promise<ChallengeMessage> {
  let body: string;
  try {
    const bytes = fromBase64Url(code.slice(1));
    if (code[0] === 'z') body = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('deflate-raw')));
    else if (code[0] === 'j') body = new TextDecoder().decode(bytes);
    else throw new Error();
  } catch {
    throw new LinkError('Ce lien est incomplet ou abîmé : demande à ton ami de te le renvoyer.');
  }
  const dot = body.indexOf('.');
  const json = body.slice(dot + 1);
  if (dot < 0 || print(json) !== body.slice(0, dot)) throw new LinkError('Ce lien a été abîmé ou retouché : demande à ton ami de te le renvoyer.');
  let msg: ChallengeMessage;
  try {
    msg = JSON.parse(json) as ChallengeMessage;
  } catch {
    throw new LinkError('Ce lien est illisible : demande à ton ami de te le renvoyer.');
  }
  if (typeof msg.v !== 'number' || msg.v > CHALLENGE_VERSION) throw new LinkError('Ce défi vient d’une version plus récente du jeu : mets le jeu à jour (recharge la page), puis rouvre le lien.');
  if (!['defi', 'reponse', 'fin'].includes(msg.kind) || typeof msg.id !== 'string') throw new LinkError('Ce lien n’est pas un défi.');
  return msg;
}

/** Le paramètre du lien qui porte le code. */
const PARAM = 'defi';

/** Le lien complet à envoyer, vers la page du jeu (`base` : son adresse, sans le `#`). */
export const linkOf = (base: string, code: string): string => `${base}#${PARAM}=${code}`;

/** Le code que porte la partie d'une adresse après le `#`, s'il y en a un. */
export function codeIn(hash: string): string | null {
  const m = /[#&]defi=([A-Za-z0-9_-]+)/.exec(hash);
  return m ? m[1] : null;
}
