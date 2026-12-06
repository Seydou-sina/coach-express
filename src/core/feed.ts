// Le fil des supporters, comme un réseau social : après chaque match et chaque arrivée ou départ, quelques messages
// courts, souvent avec une image (le score, le visage d'un joueur, une banderole, l'annonce « officiel »). Six supporters
// types écrivent ; leurs noms suivent le club. Le nombre de « j'aime » suit la division et l'humeur des supporters.
//
// Les arrivées et les départs se repèrent en comparant l'effectif à celui que le fil a vu la dernière fois (voir
// `syncFeed`) : les achats, les ventes, les fins de contrat et les retraites passent par des chemins différents, et
// tous ne sont pas inscrits au journal des transferts.

import { cityOf, derbyLower, derbyName } from './derby';
import { form, userSquad } from './league';
import type { MatchResult } from './match';
import { ovr, POS_LABEL } from './ratings';
import { hashSeed, makeRng, pick, rnd, type Rng } from './rng';
import type { FanImage, FanKey, FanPost, FanRosterEntry, Game, Player } from './types';

/** Le fil garde ses 40 derniers messages. */
export const FEED_MAX = 40;
/** Au-delà de 3 arrivées (ou départs) d'un coup, les autres tiennent dans un seul message. */
const STORIES_MAX = 3;

export interface Fan {
  key: FanKey;
  name: string;
  handle: string;
  /** Qui il est, en trois mots. */
  bio: string;
}

const slug = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

/** Un supporter du club du joueur : son nom et son pseudo suivent le club. */
export function fanOf(g: Game, key: FanKey): Fan {
  const club = g.clubs[g.userClubId];
  const city = cityOf(g, g.userClubId)?.city ?? club?.short ?? 'du club';
  const short = club?.short ?? 'club';
  switch (key) {
    case 'ultras':
      return { key, name: `Ultras ${city}`, handle: `@${slug(short)}_ultras`, bio: 'au virage depuis toujours' };
    case 'josette':
      return { key, name: 'Josette', handle: '@josette1971', bio: 'abonnée depuis 1971' };
    case 'tactique':
      return { key, name: 'Tactique du dimanche', handle: '@tactique_dimanche', bio: 'tableau noir et stylo rouge' };
    case 'gege':
      return { key, name: 'Gégé', handle: '@gege_rale', bio: 'jamais content' };
    case 'lucas':
      return { key, name: 'Lucas, 12 ans', handle: '@lucas_foot12', bio: 'le plus grand fan' };
    case 'mercato':
      return { key, name: `Le Mercato ${short}`, handle: `@mercato_${slug(short)}`, bio: 'toutes les infos du club' };
  }
}

/** Les « j'aime » d'un message : la division, l'humeur des supporters, l'importance du message, et un peu de hasard. */
function likes(g: Game, rng: Rng, weight: number): number {
  const base = [5000, 1500, 500, 150][Math.max(0, Math.min(3, g.clubs[g.userClubId]?.division ?? 3))];
  const raw = base * (0.5 + g.fans / 100) * weight * (0.6 + 0.8 * rnd(rng));
  // Deux chiffres significatifs : 1 234 devient 1 200.
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, raw))) - 1);
  return Math.max(1, Math.round(raw / step) * step);
}

/** « 1,2 k » pour 1 200 « j'aime ». */
export const likesText = (n: number): string => (n >= 1000 ? `${(Math.round(n / 100) / 10).toLocaleString('fr-FR')} k` : `${n}`);

function post(g: Game, rng: Rng, who: FanKey, text: string, opts: { img?: FanImage; mood?: 'up' | 'down'; weight?: number } = {}): void {
  const feed = (g.feed ??= []);
  const id = (feed[feed.length - 1]?.id ?? 0) + 1;
  feed.push({
    id,
    season: g.season,
    round: g.round,
    who,
    text,
    ...(opts.img ? { img: opts.img } : {}),
    likes: likes(g, rng, opts.weight ?? 1),
    ...(opts.mood ? { mood: opts.mood } : {}),
  });
  if (feed.length > FEED_MAX) feed.splice(0, feed.length - FEED_MAX);
}

/** Les messages les plus récents d'abord. */
export const feedOf = (g: Game, n = FEED_MAX): FanPost[] => [...(g.feed ?? [])].reverse().slice(0, n);

/** Les résultats de championnat de suite (victoires ou défaites), du dernier en remontant. */
function run(g: Game, letter: 'V' | 'D'): number {
  const f = form(g, g.userClubId, 10);
  let n = 0;
  for (let i = f.length - 1; i >= 0 && f[i] === letter; i--) n++;
  return n;
}

// ---------- Après un match ----------

/** Les messages après un match du club (championnat ou coupe) : le résultat, un joueur, et parfois une banderole. */
export function feedAfterMatch(
  g: Game,
  f: { home: number; away: number; hg: number | null; ag: number | null },
  result: Pick<MatchResult, 'scorers' | 'motm' | 'shots' | 'onTarget'>,
  cup?: { kind: 'cup' | 'euro'; round: number; qualified: boolean },
): void {
  if (g.userClubId < 0 || f.hg === null || f.ag === null) return;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, cup ? 7300 + cup.round + (cup.kind === 'euro' ? 50 : 0) : 7200));
  const side = f.home === g.userClubId ? 0 : 1;
  const [gf, ga] = side === 0 ? [f.hg, f.ag] : [f.ag, f.hg];
  const opp = g.clubs[side === 0 ? f.away : f.home];
  const derby = derbyName(g, opp.id);
  const won = cup ? cup.qualified : gf > ga;
  const lost = cup ? !cup.qualified : gf < ga;
  const mood = won ? 'up' : lost ? 'down' : undefined;
  const city = (cityOf(g, g.userClubId)?.city ?? g.clubs[g.userClubId].short).toUpperCase();

  // 1. Les ultras : le résultat, avec le score.
  const score: FanImage = { kind: 'score', home: f.home, away: f.away, hg: f.hg, ag: f.ag, ...(cup ? { cup: true } : {}) };
  let line: string;
  if (cup) {
    line = cup.qualified
      ? cup.kind === 'euro'
        ? pick(rng, ["L'Europe nous regarde. On vous suit partout !", 'Qualifiés ! Quelle nuit européenne !'])
        : pick(rng, ['Qualifiés ! On vous suit partout.', 'Au tour suivant ! Personne ne nous arrête.'])
      : 'Éliminés. La tête haute : place au championnat.';
  } else if (derby) {
    const d = derbyLower(derby);
    line = won ? `Le ${d} est à nous ! Chantez plus fort !` : lost ? `Perdre le ${d}… On veut des explications.` : `Un nul dans le ${d}. On voulait plus.`;
  } else if (gf - ga >= 3) line = `${gf}-${ga}. Démonstration ! Bon retour, ${opp.name}.`;
  else if (ga - gf >= 3) line = `${ga} buts encaissés. On mérite mieux que ça.`;
  else if (won) line = pick(rng, ["Trois points ! On chante jusqu'au bout de la nuit.", 'Victoire ! Merci les gars.', 'On ne lâche rien, et ça paie.']);
  else if (lost) line = pick(rng, ['Pas ce soir. On sera là au prochain, comme toujours.', 'Défaite. On veut des joueurs qui mouillent le maillot.']);
  else line = pick(rng, ['Un point. On attendait mieux, mais on reste debout.', 'Match nul. On sera là au prochain, comme toujours.']);
  post(g, rng, 'ultras', line, { img: score, mood, weight: derby || cup ? 1.5 : 1 });

  // 2. Un joueur : le buteur du soir ou l'homme du match, vu par Lucas ; sinon l'analyse du tacticien.
  const byId = new Map(g.players.map((p) => [p.id, p]));
  const goals = new Map<number, number>();
  for (const s of result.scorers) if (s.side === side) goals.set(s.playerId, (goals.get(s.playerId) ?? 0) + 1);
  const ours = (id: number | null | undefined): Player | undefined => {
    const p = id === null || id === undefined ? undefined : byId.get(id);
    return p && p.clubId === g.userClubId ? p : undefined;
  };
  const [topId, topGoals] = [...goals.entries()].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const top = ours(topId);
  const motm = ours(result.motm);
  if (top && topGoals >= 2) {
    const tag = topGoals === 2 ? 'Doublé' : topGoals === 3 ? 'Triplé' : `${topGoals} buts`;
    post(g, rng, 'lucas', `${tag.toUpperCase()} de ${top.first} ${top.last} !!! C'est mon joueur préféré.`, {
      img: { kind: 'player', playerId: top.id, tag },
      mood: 'up',
      weight: 1.3,
    });
  } else if (motm) {
    post(
      g,
      rng,
      'lucas',
      pick(rng, [`${motm.first} ${motm.last} homme du match, trop fort !!!`, `J'ai eu l'autographe de ${motm.first} ${motm.last} !!! Homme du match !`]),
      {
        img: { kind: 'player', playerId: motm.id, tag: 'Homme du match' },
        mood: 'up',
      },
    );
  } else if (top) {
    post(g, rng, 'lucas', `But de ${top.first} ${top.last} ! Je l'ai vu de tout près !`, { img: { kind: 'player', playerId: top.id, tag: 'Buteur' } });
  } else {
    const [shots, onTarget] = [result.shots[side], result.onTarget[side]];
    post(
      g,
      rng,
      'tactique',
      ga === 0
        ? 'Zéro but encaissé : le bloc a tenu. Reste à trouver la faille devant.'
        : `${shots} tirs, ${onTarget} cadrés. Il manque de la présence dans la surface.`,
    );
  }

  // 3. Parfois une banderole : un derby, une série, ou Gégé qui râle.
  const losses = cup ? 0 : run(g, 'D');
  const wins = cup ? 0 : run(g, 'V');
  if (derby && !cup) {
    const text = won ? `${city} EST À NOUS` : lost ? 'ON REVIENDRA' : 'FIERS DE NOS COULEURS';
    post(
      g,
      rng,
      'josette',
      won
        ? "Abonnée depuis 1971 : je n'ai jamais vu le stade comme ça."
        : lost
          ? 'Un derby perdu, ça fait mal au cœur.'
          : "Ni vainqueur ni vaincu. L'ambiance était magnifique.",
      { img: { kind: 'banner', text }, mood, weight: 1.2 },
    );
  } else if (losses >= 3) {
    post(g, rng, 'gege', `${losses} défaites de suite. Il est où, le plan de jeu ?`, {
      img: { kind: 'banner', text: 'RÉVEILLEZ-VOUS' },
      mood: 'down',
      weight: 1.2,
    });
  } else if (wins >= 3) {
    post(g, rng, 'josette', `${wins} victoires de suite ! Ça me rappelle les grandes années.`, {
      img: { kind: 'banner', text: `${wins} À LA SUITE` },
      mood: 'up',
      weight: 1.2,
    });
  } else if (rnd(rng) < 0.5) {
    const lines = won
      ? ["On gagne, d'accord. Mais ce milieu de terrain…", 'Trois points. Je ne m’enflamme pas.']
      : lost
        ? ["J'ai payé ma place pour ça ?", 'Le coach doit se remettre en question.']
        : ['Encore un nul. Je retourne à la pétanque.', 'Un point. Ni chaud ni froid.'];
    post(g, rng, 'gege', pick(rng, lines), { mood: lost ? 'down' : undefined, weight: 0.6 });
  }
}

// ---------- Les arrivées et les départs ----------

const entry = (p: Player): FanRosterEntry => ({ id: p.id, name: `${p.first} ${p.last}`, age: p.age, level: ovr(p) });

/** Le montant du transfert, s'il est au journal (les achats au marché n'y sont pas). */
function feeOf(g: Game, name: string, from: number, to: number): number | null {
  const m = [...g.mercato].reverse().find((x) => x.name === name && x.season === g.season && (from < 0 || x.from === from) && (to < 0 || x.to === to));
  return m && m.fee > 0 ? m.fee : null;
}
const money = (k: number): string => (k >= 1000 ? `${(Math.round(k / 100) / 10).toLocaleString('fr-FR')} M€` : `${Math.round(k)} k€`);

/**
 * Compare l'effectif du club à celui que le fil a vu la dernière fois : chaque arrivée et chaque départ a son annonce
 * « officiel », et le plus marquant sa réaction. Sans effectif connu (une vieille sauvegarde, un nouveau club), le fil le
 * retient sans rien publier ; un nouveau club a de nouveaux supporters, le fil repart de zéro.
 */
export function syncFeed(g: Game): void {
  if (g.userClubId < 0) return;
  const squad = userSquad(g);
  const snap = g.feedRoster;
  g.feedRoster = { clubId: g.userClubId, players: squad.map(entry) };
  if (!snap) return;
  if (snap.clubId !== g.userClubId) {
    g.feed = [];
    return;
  }
  const before = new Set(snap.players.map((p) => p.id));
  const now = new Set(squad.map((p) => p.id));
  const arrivals = squad.filter((p) => !before.has(p.id)).sort((a, b) => ovr(b) - ovr(a));
  const departures = snap.players.filter((p) => !now.has(p.id)).sort((a, b) => b.level - a.level);
  if (arrivals.length === 0 && departures.length === 0) return;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, 7400, (g.feed ?? []).length, arrivals[0]?.id ?? 0, departures[0]?.id ?? 0));
  // Les trois meilleurs de l'effectif d'avant : l'aune d'une recrue ou d'un départ.
  const third = [...snap.players].sort((a, b) => b.level - a.level)[2]?.level ?? 0;
  const club = g.clubs[g.userClubId];
  const byId = new Map(g.players.map((p) => [p.id, p]));

  arrivals.slice(0, STORIES_MAX).forEach((p, i) => {
    const name = `${p.first} ${p.last}`;
    const fee = feeOf(g, name, -1, g.userClubId);
    const youth = p.age <= 18 && fee === null;
    post(
      g,
      rng,
      'mercato',
      youth
        ? `OFFICIEL : ${name} (${p.age} ans) signe son premier contrat pro.`
        : `OFFICIEL : ${name} (${POS_LABEL[p.pos].toLowerCase()}, ${p.age} ans) rejoint ${club.name}${fee ? ` pour ${money(fee)}` : ''}.`,
      { img: { kind: 'official', playerId: p.id, arrival: true, club: club.id }, mood: 'up', weight: ovr(p) >= third ? 1.6 : 1.1 },
    );
    if (i > 0) return;
    if (ovr(p) >= third) post(g, rng, 'ultras', `Énorme coup ! Bienvenue ${p.last}, le virage t'attend.`, { mood: 'up', weight: 1.3 });
    else if (p.age <= 20) post(g, rng, 'lucas', `${p.first} ${p.last} a presque mon âge ! Trop bien !!!`, { mood: 'up' });
    else post(g, rng, 'gege', `${p.last} ? Connais pas. On verra sur le terrain.`, { weight: 0.7 });
  });

  departures.slice(0, STORIES_MAX).forEach((d, i) => {
    const p = byId.get(d.id);
    const free = (g.free ?? []).some((x) => x.player.id === d.id);
    const to = p && p.clubId >= 0 && p.clubId !== g.userClubId ? g.clubs[p.clubId] : undefined;
    const fee = to ? feeOf(g, d.name, g.userClubId, to.id) : null;
    const text = to
      ? `OFFICIEL : ${d.name} quitte le club pour ${to.name}${fee ? ` (${money(fee)})` : ''}.`
      : free
        ? `OFFICIEL : ${d.name} quitte le club, libre.`
        : !p && d.age >= 33
          ? `${d.name} raccroche les crampons. Merci pour tout !`
          : `OFFICIEL : ${d.name} quitte le club.`;
    post(g, rng, 'mercato', text, {
      img: p
        ? { kind: 'official', playerId: p.id, arrival: false, club: to?.id ?? -1 }
        : { kind: 'banner', text: `MERCI ${d.name.split(' ').slice(-1)[0].toUpperCase()}` },
      weight: d.level >= third ? 1.5 : 1,
    });
    if (i > 0) return;
    if (d.level >= third && to) post(g, rng, 'gege', `Vendre ${d.name.split(' ').slice(-1)[0]} ? Bravo la direction…`, { mood: 'down', weight: 1.2 });
    else post(g, rng, 'josette', `Merci pour tout, ${d.name.split(' ')[0]}. Bonne route !`, { weight: 0.8 });
  });

  const more = [
    ...arrivals.slice(STORIES_MAX).map((p) => `${p.last} arrive`),
    ...departures.slice(STORIES_MAX).map((d) => `${d.name.split(' ').slice(-1)[0]} part`),
  ];
  if (more.length > 0) post(g, rng, 'mercato', `Et aussi : ${more.join(', ')}.`, { weight: 0.6 });
}
