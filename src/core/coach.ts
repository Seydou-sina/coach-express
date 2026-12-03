// La carrière de l'entraîneur : une réputation (0 à 100) tirée de son palmarès, qui ouvre les portes des grands clubs
// et de l'équipe nationale ; et la Coupe des nations, jouée chaque fin de saison par le sélectionneur.

import { note, tell } from './inbox';
import { moraleOf } from './morale';
import { createMatch, simulate, type MatchResult, type MatchState, type PlayerMap, type TeamInit } from './match';
import { autoBench, autoLineup, levelIn, ovr, slotsOf } from './ratings';
import { gauss, hashSeed, makeRng, rint, rnd, shuffle, type Rng } from './rng';
import { COUNTRIES } from './scout';
import type { Game, Player, Pos } from './types';
import { DIV_BASE, DIVISIONS, makePlayer } from './world';
import { foreignize } from './euro';
import { seasonRating } from './contracts';

// ---------- Réputation ----------

/** Ce que chaque saison apporte à la réputation. */
const TITLE_REP = [20, 12, 8, 5];

/** La réputation, calculée à partir du palmarès : titres, montées, coupes, Europe, sélection, licenciements. */
export function reputation(g: Game): number {
  let r = 5;
  for (const h of g.history) {
    if (h.outcome === 'champion') r += TITLE_REP[h.division] ?? 5;
    else if (h.outcome === 'promu') r += 6;
    else if (h.outcome === 'relegue') r -= 8;
    else if (h.division === 0) r += 2;
    if (h.fired) r -= 10;
  }
  r += 8 * g.cupWins.length + 15 * g.euroWins.length + 12 * (g.national?.wins.length ?? 0);
  return Math.max(0, Math.min(100, r));
}

export function reputationWord(r: number): string {
  if (r >= 80) return 'une légende';
  if (r >= 60) return 'réputé';
  if (r >= 40) return 'reconnu';
  if (r >= 20) return 'prometteur';
  return 'inconnu';
}

/** À partir de ce niveau, la fédération propose la sélection nationale, et les joueurs rêvent de jouer pour toi. */
export const NATIONAL_REP = 60;
export const FAMOUS_REP = 70;

// ---------- Équipe nationale ----------

/** Un pays qui peut te confier sa sélection : la France, ou l'un de ceux que connaît le scout. */
export interface Nation {
  id: string;
  name: string;
  /** De −1 (sélection modeste) à 2 (grande nation). */
  strength: number;
}
export const FRANCE: Nation = { id: 'fr', name: 'France', strength: 2 };
let nationsCache: Nation[] | null = null;
/** Les pays (calculés au premier usage : la liste du scout n'est pas encore chargée quand ce module s'initialise). */
export const nations = (): Nation[] => (nationsCache ??= [FRANCE, ...COUNTRIES.map((c) => ({ id: c.id, name: c.name, strength: c.strength }))]);

/** « la France », « le Brésil », « les Pays-Bas »… puis « de France », « du Brésil », « des Pays-Bas »… */
const ARTICLES: Record<string, [string, string]> = {
  fr: ['la France', 'de France'], es: ["l'Espagne", "d'Espagne"], it: ["l'Italie", "d'Italie"], de: ["l'Allemagne", "d'Allemagne"],
  en: ["l'Angleterre", "d'Angleterre"], pt: ['le Portugal', 'du Portugal'], nl: ['les Pays-Bas', 'des Pays-Bas'], be: ['la Belgique', 'de Belgique'],
  tr: ['la Turquie', 'de Turquie'], br: ['le Brésil', 'du Brésil'], ar: ["l'Argentine", "d'Argentine"], sn: ['le Sénégal', 'du Sénégal'],
  ml: ['le Mali', 'du Mali'], jp: ['le Japon', 'du Japon'],
};
export const theNation = (n: Nation): string => ARTICLES[n.id]?.[0] ?? n.name;
export const ofNation = (n: Nation): string => ARTICLES[n.id]?.[1] ?? `de ${n.name}`;
/** « l'équipe de France », « la sélection du Brésil » */
export const nationalTeamName = (n: Nation): string => (n.id === 'fr' ? "l'équipe de France" : `la sélection ${ofNation(n)}`);
/** « sélectionneur de l'équipe de France », « sélectionneur du Brésil », « de l'Allemagne », « des Pays-Bas » */
export function coachOf(n: Nation): string {
  if (n.id === 'fr') return "de l'équipe de France";
  const the = theNation(n);
  if (the.startsWith('le ')) return `du ${the.slice(3)}`;
  if (the.startsWith('les ')) return `des ${the.slice(4)}`;
  return `de ${the}`;
}
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** D'autres adversaires possibles en Coupe des nations, en plus des pays du scout et des clubs étrangers. */
const EXTRA_RIVALS = ['Croatie', 'Maroc', 'Mexique', 'Corée du Sud', 'États-Unis', 'Uruguay', 'Colombie', 'Danemark', 'Suisse', 'Pologne', 'Nigeria', 'Cameroun', 'Écosse', 'Suède'];

/** Le pays dont tu es le sélectionneur (la France pour une ancienne partie). */
export const nationOf = (g: Game): Nation => nations().find((n) => n.id === (g.national?.country ?? 'fr')) ?? FRANCE;

/** Les pays des clubs étrangers de la Coupe d'Europe. */
export function nationsOf(g: Game): string[] {
  return [...new Set(g.clubs.filter((c) => c.country).map((c) => c.country!))];
}

/** Une sélection : 18 joueurs, dont au moins 2 gardiens. */
export const NATIONAL_SIZE = 18;
export const NATIONAL_KEEPERS = 2;

const codeOf = (id: string): number => id.charCodeAt(0) * 256 + (id.charCodeAt(1) || 0);

/**
 * Les joueurs d'un pays étranger qui n'apparaissent pas dans le jeu (ils jouent dans des championnats qu'on ne simule
 * pas) : 36 joueurs au niveau du pays, les mêmes toute la saison.
 */
function hiddenNationals(g: Game, n: Nation): Player[] {
  const rng = makeRng(hashSeed(g.seed, g.season, 7300, codeOf(n.id)));
  const posts: [Pos, number][] = [['G', 5], ['D', 11], ['M', 11], ['A', 9]];
  const level = DIV_BASE[0] + 3 + n.strength * 2;
  let i = 0;
  return posts.flatMap(([pos, count]) =>
    Array.from({ length: count }, () => {
      const p = makePlayer(rng, 2_050_000_000 + codeOf(n.id) * 100 + i++, -1, pos, level + gauss(rng) * 3.5, rint(rng, 20, 32));
      foreignize(rng, p);
      p.nation = n.id;
      return p;
    }),
  );
}

/**
 * Les joueurs sélectionnables. Pour la France : ceux des clubs du pays, sans les joueurs venus de l'étranger. Pour un
 * autre pays : ses joueurs des clubs étrangers et du championnat (recrutés par un scout), et ceux des championnats lointains.
 * Jamais les blessés.
 */
export function eligible(g: Game): Player[] {
  const n = nationOf(g);
  if (n.id === 'fr') {
    return g.players.filter((p) => {
      const c = g.clubs[p.clubId];
      return c && c.division < DIVISIONS && !p.nation && !(p.out ?? 0);
    });
  }
  const real = g.players.filter((p) => {
    const c = g.clubs[p.clubId];
    return c && !(p.out ?? 0) && (p.nation === n.id || c.country === n.name);
  });
  return [...real, ...hiddenNationals(g, n)];
}

const byLevel = (a: Player, b: Player): number => ovr(b) - ovr(a);

/** Le regard de la fédération sur un joueur : son niveau, sa forme de la saison (±3), et un peu d'appréciation (±1,5). */
function federationScore(g: Game, p: Player): number {
  const rating = seasonRating(p);
  const form = rating === null ? 0 : Math.max(-3, Math.min(3, (rating - 6.5) * 2));
  const taste = (rnd(makeRng(hashSeed(g.seed, g.season, p.id, 7400))) - 0.5) * 3;
  return ovr(p) + form + taste;
}

/**
 * La sélection proposée par la fédération : 2 gardiens, puis des défenseurs, milieux et attaquants selon la formation
 * de ton club (1,6 joueur par poste de titulaire), les meilleurs d'après leur niveau, leur forme et l'avis de la
 * fédération. Elle change d'une saison à l'autre.
 */
export function autoNationalSquad(g: Game): Player[] {
  const pool = eligible(g);
  const score = new Map(pool.map((p) => [p.id, federationScore(g, p)]));
  const best = (a: Player, b: Player): number => score.get(b.id)! - score.get(a.id)!;
  const keepers = pool.filter((p) => p.pos === 'G').sort(best).slice(0, NATIONAL_KEEPERS);
  const formation = g.clubs[g.userClubId]?.tactic.formation ?? '4-4-2';
  const slots = slotsOf(formation).filter((x) => x !== 'G');
  const field: Player[] = [];
  for (const pos of ['D', 'M', 'A'] as Pos[]) {
    const quota = Math.floor((slots.filter((x) => x === pos).length * (NATIONAL_SIZE - NATIONAL_KEEPERS)) / slots.length);
    field.push(...pool.filter((p) => p.pos === pos).sort(best).slice(0, quota));
  }
  const taken = new Set(field.map((p) => p.id));
  field.push(...pool.filter((p) => p.pos !== 'G' && !taken.has(p.id)).sort(best).slice(0, NATIONAL_SIZE - NATIONAL_KEEPERS - field.length));
  return [...keepers, ...field];
}

/** Les joueurs proposés au sélectionneur : les meilleurs de chaque poste, et ceux de la sélection proposée. */
export function nationalPool(g: Game): Player[] {
  const pool = eligible(g);
  const per: Record<Pos, number> = { G: 6, D: 14, M: 14, A: 12 };
  const keep = new Set([...(g.national?.picks ?? []), ...autoNationalSquad(g).map((p) => p.id)]);
  const best = (['G', 'D', 'M', 'A'] as Pos[]).flatMap((pos) => pool.filter((p) => p.pos === pos).sort(byLevel).slice(0, per[pos]));
  // Un joueur déjà choisi (ou proposé) reste dans la liste, même s'il n'est plus parmi les meilleurs.
  const ids = new Set(best.map((p) => p.id));
  return [...best, ...pool.filter((p) => keep.has(p.id) && !ids.has(p.id))];
}

/**
 * La sélection qui jouera : celle du sélectionneur s'il l'a choisie. Un joueur choisi qui n'est plus sélectionnable
 * (blessé, parti, retraité) est remplacé par le meilleur joueur disponible à son poste.
 */
export function nationalSquad(g: Game): Player[] {
  const picks = g.national?.picks;
  if (!picks?.length) return autoNationalSquad(g);
  const pool = eligible(g);
  const byId = new Map(pool.map((p) => [p.id, p]));
  const squad = picks.map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const taken = new Set(squad.map((p) => p.id));
  /** Ajoute le meilleur joueur disponible qui convient ; false s'il n'y en a plus. */
  const add = (fits: (p: Player) => boolean): boolean => {
    const next = pool.filter((p) => !taken.has(p.id) && fits(p)).sort(byLevel)[0];
    if (!next) return false;
    squad.push(next);
    taken.add(next.id);
    return true;
  };
  const all = new Map(g.players.map((p) => [p.id, p]));
  for (const id of picks) {
    const pos = all.get(id)?.pos;
    if (!byId.has(id) && squad.length < NATIONAL_SIZE) add((p) => !pos || p.pos === pos);
  }
  // Toujours 2 gardiens et 18 joueurs.
  while (squad.filter((p) => p.pos === 'G').length < NATIONAL_KEEPERS && add((p) => p.pos === 'G'));
  while (squad.length < NATIONAL_SIZE && add(() => true));
  return squad;
}

/** Pourquoi une sélection n'est pas valable (null si elle l'est). */
export function picksRefusal(g: Game, ids: number[]): string | null {
  const pool = new Map(eligible(g).map((p) => [p.id, p]));
  const set = new Set(ids);
  if (set.size !== NATIONAL_SIZE) return `Il faut choisir ${NATIONAL_SIZE} joueurs (${set.size} pour l'instant).`;
  if ([...set].some((id) => !pool.has(id))) return "Un des joueurs choisis n'est pas sélectionnable.";
  const keepers = [...set].filter((id) => pool.get(id)!.pos === 'G').length;
  if (keepers < NATIONAL_KEEPERS) return `Il faut au moins ${NATIONAL_KEEPERS} gardiens.`;
  return null;
}

/** Le sélectionneur choisit ses 18 joueurs ; une liste vide revient à la sélection proposée. */
export function setNationalPicks(g: Game, ids: number[]): boolean {
  const nat = g.national;
  // Ni après la Coupe des nations de la saison, ni pendant : on ne change pas de joueurs entre deux tours.
  if (!nat || nat.last?.season === g.season || nationsRunning(g)) return false;
  if (ids.length === 0) {
    delete nat.picks;
    return true;
  }
  if (picksRefusal(g, ids)) return false;
  nat.picks = [...new Set(ids)];
  return true;
}

/** Le niveau du onze de départ qu'alignerait la sélection avec la formation du club (chaque joueur à son poste). */
export function lineupLevel(squad: Player[], formation: Game['clubs'][number]['tactic']['formation']): number {
  const byId = new Map(squad.map((p) => [p.id, p]));
  const on = autoLineup(squad, formation);
  if (on.length === 0) return 0;
  return Math.round(on.reduce((s, id, i) => s + levelIn(byId.get(id)!, formation, i), 0) / on.length);
}

/** Une sélection adverse : les joueurs de ses clubs de Coupe d'Europe, ou une sélection inventée pour l'occasion. */
function foreignSquad(g: Game, country: string, rng: Rng, pm: Map<number, Player>, level: number, k: number): Player[] {
  const ids = new Set(g.clubs.filter((c) => c.country === country).map((c) => c.id));
  const real = g.players.filter((p) => ids.has(p.clubId)).sort((a, b) => ovr(b) - ovr(a)).slice(0, 18);
  if (real.length >= 14) return real;
  const posts: Pos[] = ['G', 'G', 'D', 'D', 'D', 'D', 'D', 'D', 'M', 'M', 'M', 'M', 'M', 'M', 'A', 'A', 'A', 'A'];
  return posts.map((pos, i) => {
    // Une sélection inventée, à peu près du niveau de la tienne : un vrai match à chaque tour.
    const p = makePlayer(rng, 2_000_000_000 + k * 100 + i, -1, pos, level + gauss(rng) * 3, rint(rng, 22, 31));
    pm.set(p.id, p);
    return p;
  });
}

function teamOf(name: string, squad: Player[], tactic: Game['clubs'][number]['tactic']): TeamInit {
  const on = autoLineup(squad, tactic.formation);
  const onSet = new Set(on);
  return { clubId: -1, name, ai: true, tactic: { ...tactic, mentality: 'equilibre' }, on, bench: autoBench(squad.filter((p) => !onSet.has(p.id)), on) };
}

export const NATION_ROUNDS = ['Quarts de finale', 'Demi-finales', 'Finale'];
export const NATION_ROUND_NAME = ['Quart de finale', 'Demi-finale', 'Finale'];
/** « le quart de finale », « la demi-finale », « la finale » */
export const NATION_ROUND_ONE = ['le quart de finale', 'la demi-finale', 'la finale'];

/** Les adversaires possibles : une trentaine de pays (sans le tien). */
export function rivalNations(g: Game): string[] {
  const mine = nationOf(g).name;
  return [...new Set([...nationsOf(g), ...nations().map((n) => n.name), ...EXTRA_RIVALS])].filter((x) => x !== mine);
}

/** La Coupe des nations de la saison est commencée, mais pas finie. */
export const nationsRunning = (g: Game): boolean => g.national?.run?.season === g.season;

/** Les trois adversaires de la saison, un par tour : tirés au sort, puis gardés tant que la compétition est en cours. */
function nationsRivals(g: Game): string[] {
  if (nationsRunning(g)) return g.national!.run!.rivals;
  return shuffle(makeRng(hashSeed(g.seed, g.season, 9393)), rivalNations(g)).slice(0, NATION_ROUNDS.length);
}

export interface NationsFixture {
  /** 0 = quart de finale, 1 = demi-finale, 2 = finale. */
  round: number;
  opp: string;
  /** 0 si ta sélection reçoit, 1 sinon. */
  side: 0 | 1;
}

/** Le prochain match de ta sélection en Coupe des nations ; null si tu n'es pas sélectionneur, ou si elle est finie pour toi. */
export function nationsFixture(g: Game): NationsFixture | null {
  const nat = g.national;
  if (!nat || g.userClubId < 0 || nat.last?.season === g.season) return null;
  const round = nationsRunning(g) ? nat.run!.games.length : 0;
  const opp = nationsRivals(g)[round];
  if (round >= NATION_ROUNDS.length || !opp) return null;
  return { round, opp, side: round % 2 === 0 ? 0 : 1 };
}

export interface NationsMatch extends NationsFixture {
  match: MatchState;
  /** Les joueurs du jeu, plus ceux des sélections qui n'existent que le temps de la compétition. */
  pm: PlayerMap;
}

const STYLE_OF = ['possession', 'contre', 'pressing'] as const;

/**
 * Prépare le prochain match de la Coupe des nations : ta sélection, avec la tactique de ton club, contre une sélection
 * tirée au sort. Par défaut c'est toi qui la diriges ; avec `ai`, l'ordinateur la dirige (match simulé).
 */
export function createNationsMatch(g: Game, pm: PlayerMap, opts: { ai?: boolean } = {}): NationsMatch | null {
  const fx = nationsFixture(g);
  if (!fx) return null;
  const k = fx.round;
  const map = new Map(pm);
  const nation = nationOf(g);
  const squad = nationalSquad(g);
  // Les joueurs des championnats lointains n'existent que le temps de la compétition.
  for (const p of squad) if (!map.has(p.id)) map.set(p.id, p);
  // Le capitaine et le tireur du club ne sont pas forcément sélectionnés : la sélection désigne les siens.
  const tactic = { ...g.clubs[g.userClubId].tactic };
  delete tactic.captain;
  delete tactic.taker;
  // Ses tireurs non plus ; la combinaison sur corner, elle, reste.
  tactic.setPieces = tactic.setPieces?.aim ? { aim: tactic.setPieces.aim } : undefined;
  const auto = teamOf(nation.name, squad, tactic);
  const mine: TeamInit = opts.ai ? auto : { ...auto, ai: false, tactic: { ...tactic } };
  const level = squadLevel(autoNationalSquad(g));
  const rng = makeRng(hashSeed(g.seed, g.season, 9393, k + 1));
  const theirs = foreignSquad(g, fx.opp, rng, map, level - 3 + k, k);
  const theirTactic = g.clubs.find((c) => c.country === fx.opp)?.tactic ?? { formation: '4-3-3' as const, style: STYLE_OF[k % 3], mentality: 'equilibre' as const };
  const them = teamOf(fx.opp, theirs, theirTactic);
  const match = createMatch(hashSeed(g.seed, g.season, 9400 + k), fx.side === 0 ? mine : them, fx.side === 0 ? them : mine, { cup: true });
  return { ...fx, match, pm: map };
}

/**
 * Enregistre le résultat du match de Coupe des nations en cours (joué ou simulé). Une victoire mène au tour suivant ;
 * une élimination ou la finale clôt la compétition : palmarès, moral des sélectionnés, message.
 */
export function completeNationsMatch(g: Game, result: MatchResult): boolean {
  const nat = g.national;
  const fx = nationsFixture(g);
  if (!nat || !fx) return false;
  if (!nationsRunning(g)) nat.run = { season: g.season, rivals: nationsRivals(g), games: [] };
  const run = nat.run!;
  const home = fx.side === 0;
  const [us, them] = home ? [result.hg, result.ag] : [result.ag, result.hg];
  const pens = result.pens ? ((home ? result.pens : [result.pens[1], result.pens[0]]) as [number, number]) : null;
  run.games.push({ opp: fx.opp, hg: us, ag: them, pens, aet: !!result.aet });
  const won = us > them || (us === them && !!pens && pens[0] > pens[1]);
  const nation = nationOf(g);
  if (won && run.games.length < NATION_ROUNDS.length) {
    note(g, `Coupe des nations : ${theNation(nation)} bat ${fx.opp} et se qualifie pour ${NATION_ROUND_ONE[run.games.length]}.`);
    return true;
  }
  const games = run.games;
  nat.last = { season: g.season, games, champion: won };
  delete nat.run;
  if (won) nat.wins.push(g.season);
  // Tes joueurs sélectionnés reviennent fiers (encore plus avec le titre).
  const proud = nationalSquad(g).filter((p) => p.clubId === g.userClubId);
  for (const p of proud) p.morale = Math.min(100, moraleOf(p) + (won ? 12 : 6));
  tell(
    g,
    won
      ? `${capital(theNation(nation))} remporte la Coupe des nations ! Ta réputation grimpe.`
      : `Coupe des nations : ${theNation(nation)} s'arrête en ${NATION_ROUNDS[games.length - 1].toLowerCase()} contre ${fx.opp}.`,
    proud.length ? `${proud.length} de tes joueurs ont porté le maillot ${ofNation(nation)} : leur moral grimpe.` : null,
  );
  return true;
}

/**
 * La Coupe des nations de fin de saison : 8 sélections, à élimination directe (quart, demie, finale), une fois par saison.
 * Tu peux jouer chaque match toi-même ; cette fonction simule tous ceux qu'il te reste.
 */
export function playNations(g: Game, pm: PlayerMap): boolean {
  if (!nationsFixture(g)) return false;
  for (let nm = createNationsMatch(g, pm, { ai: true }); nm; nm = createNationsMatch(g, pm, { ai: true })) {
    completeNationsMatch(g, simulate(nm.match, nm.pm));
  }
  return true;
}

/** Les couleurs et le sigle d'une sélection, pour l'afficher comme un club pendant ses matchs. */
const NATION_KITS: Record<string, [string, string, string]> = {
  France: ['FRA', '#1d3b8b', '#ffffff'], Espagne: ['ESP', '#c8102e', '#ffd100'], Italie: ['ITA', '#1560bd', '#ffffff'],
  Allemagne: ['ALL', '#ffffff', '#111827'], Angleterre: ['ANG', '#f8fafc', '#c8102e'], Portugal: ['POR', '#a50f2d', '#0b6b3a'],
  'Pays-Bas': ['PBS', '#f36c21', '#ffffff'], Belgique: ['BEL', '#c8102e', '#111827'], Turquie: ['TUR', '#e30a17', '#ffffff'],
  Brésil: ['BRE', '#f7d417', '#0b7a3b'], Argentine: ['ARG', '#75aadb', '#ffffff'], Sénégal: ['SEN', '#ffffff', '#0b7a3b'],
  Mali: ['MLI', '#fcd116', '#0b7a3b'], Japon: ['JAP', '#1b2a6b', '#ffffff'], Croatie: ['CRO', '#ffffff', '#d91e2e'],
  Maroc: ['MAR', '#c1272d', '#0b6b3a'], Mexique: ['MEX', '#0b6b3a', '#ffffff'], 'Corée du Sud': ['COR', '#d91e2e', '#1b2a6b'],
  'États-Unis': ['USA', '#1b2a6b', '#d91e2e'], Uruguay: ['URU', '#6cb4e4', '#111827'], Colombie: ['COL', '#fcd116', '#1b2a6b'],
  Danemark: ['DAN', '#c8102e', '#ffffff'], Suisse: ['SUI', '#d52b1e', '#ffffff'], Pologne: ['POL', '#ffffff', '#d4213d'],
  Nigeria: ['NGA', '#0b8a4b', '#ffffff'], Cameroun: ['CMR', '#0b6b3a', '#fcd116'], Écosse: ['ECO', '#1b2a6b', '#ffffff'],
  Suède: ['SUE', '#fcd116', '#1b4f9c'], Serbie: ['SRB', '#c6363c', '#1b2a6b'],
};
const SPARE_KITS: [string, string][] = [['#7c3aed', '#ffffff'], ['#0f766e', '#ffffff'], ['#b45309', '#111827'], ['#be185d', '#ffffff']];

export function nationKit(name: string): { short: string; colors: [string, string] } {
  const kit = NATION_KITS[name];
  if (kit) return { short: kit[0], colors: [kit[1], kit[2]] };
  const plain = name.normalize('NFD').replace(/[^A-Za-z]/g, '');
  return { short: plain.slice(0, 3).toUpperCase(), colors: SPARE_KITS[hashSeed(...[...name].map((c) => c.charCodeAt(0))) % SPARE_KITS.length] };
}

/** La fédération propose la sélection à un entraîneur réputé (en plus de son club). */
export const nationalOffer = (g: Game): boolean => g.userClubId >= 0 && !g.national && reputation(g) >= NATIONAL_REP;

/** Une fois sélectionneur, une autre fédération t'appelle une saison sur trois. */
const SWITCH_CHANCE = 1 / 3;

/**
 * Les fédérations qui t'appellent cette saison : la France et un autre pays (qui change chaque saison) ; une fois
 * sélectionneur, parfois un autre pays qui voudrait te débaucher.
 */
export function nationalOffers(g: Game): Nation[] {
  if (g.userClubId < 0 || reputation(g) < NATIONAL_REP) return [];
  const rng = makeRng(hashSeed(g.seed, g.season, 7500));
  const others = nations().filter((n) => n.id !== 'fr');
  if (!g.national) return [FRANCE, others[rint(rng, 0, others.length - 1)]];
  // Pas la saison même où tu as pris le poste, ni pendant ou après la Coupe des nations de la saison.
  if (g.national.since >= g.season || g.national.last?.season === g.season || nationsRunning(g) || rnd(rng) >= SWITCH_CHANCE) return [];
  const current = nationOf(g).id;
  const choices = nations().filter((n) => n.id !== current);
  return [choices[rint(rng, 0, choices.length - 1)]];
}

/** Devient sélectionneur du pays choisi (ou change de sélection) : la France par défaut. */
export function acceptNational(g: Game, countryId = 'fr'): boolean {
  const n = nationalOffers(g).find((x) => x.id === countryId);
  if (!n) return false;
  if (g.national) {
    g.national.country = n.id;
    g.national.since = g.season;
    delete g.national.picks;
    tell(g, `Tu deviens sélectionneur ${coachOf(n)} : rendez-vous à la Coupe des nations.`);
  } else {
    g.national = { since: g.season, wins: [], country: n.id };
    tell(g, `Tu deviens aussi sélectionneur ${coachOf(n)} : rendez-vous à la Coupe des nations, en fin de saison.`);
  }
  return true;
}

/** Le niveau moyen des 11 meilleurs d'une liste (pour comparer les sélections). */
export const squadLevel = (squad: Player[]): number => {
  const best = squad.map(ovr).sort((a, b) => b - a).slice(0, 11);
  return best.length ? Math.round(best.reduce((s, x) => s + x, 0) / best.length) : 0;
};
