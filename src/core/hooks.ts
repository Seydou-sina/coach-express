// Ce qui donne envie de rejouer : le rival, l'humeur des supporters, la carte de récompense après chaque match,
// les petites histoires à deux choix, les records, les légendes du club et les trophées.

import { CUP_PRIZE, CUP_ROUND_NAMES, CUP_ROUNDS } from './cup';
import { EURO_PRIZE, EURO_ROUND_NAMES, EURO_ROUNDS } from './euro';
import { makeOneYouth, removePlayer } from './economy';
import { fanFactor, fmtMoney, scale, SQUAD_MAX, SQUAD_MIN, ticketIncome, valueOf, wageOf } from './values';
import { addBoost, round1 } from './util';
import type { MatchResult } from './match';
import { hashSeed, makeRng, pick, rint, rnd, shuffle, type Rng } from './rng';
import { ovr, stars } from './ratings';
import type { Club, Game, Player, Pos, Reward, SeasonSummary, StatKey, Story } from './types';
import { suitorFor, transferTo, type Suitor } from './proposals';
import { DIVISIONS } from './world';
import { makePlayer, ROUNDS } from './world';
import { signOn } from './contracts';
import { ABROAD, buyerNear, logMove, sellToAi } from './mercato';
import { tell } from './inbox';
import { gateFactor } from './stadium';
import { featsSince, snapshot } from './milestones';
import { progressAfterCup } from './progress';
import { openingNote } from './unlocks';
import { settleTakeover, TAKEOVER_ROUND, takeoverStory } from './owner';
import { hasTrait } from './character';
import { makePromise } from './morale';
import { settlePress } from './press';
import { shiftCohesion } from './dressing';
import { DIV_BASE } from './world';
import { agentOf, agentText } from './agents';
import { isWindowOpen } from './transfers';
import { budgetRefusal } from './finances';
import { POS_LABEL } from './ratings';
import { marketWage } from './values';
import { leagueName } from './countries';
import { playerName } from './util';
import { userSquad } from './league';
import { effect, fact, money, type Effect } from './effects';
import { STAT_LABEL } from './development';
import { isDerby, recordDerby } from './derby';
import { feedAfterMatch } from './feed';
import { pledgeAfterMatch } from './president';

const MAIN_STAT: Record<Pos, StatKey> = { G: 'def', D: 'def', M: 'att', A: 'att' };
const clampFans = (x: number): number => Math.max(0, Math.min(100, Math.round(x)));

// ---------- Trophées ----------

export interface Badge {
  id: string;
  title: string;
  text: string;
}

export const BADGES: Badge[] = [
  { id: 'first_win', title: 'Première victoire', text: 'Gagner un match.' },
  { id: 'streak3', title: 'Sur la lancée', text: 'Gagner 3 matchs de suite.' },
  { id: 'streak5', title: 'Rouleau compresseur', text: 'Gagner 5 matchs de suite.' },
  { id: 'unbeaten10', title: 'Invincibles', text: 'Rester 10 matchs sans défaite.' },
  { id: 'thrash', title: 'Carton', text: "Gagner avec 4 buts d'écart ou plus." },
  { id: 'derby', title: 'Maître du derby', text: 'Battre ton rival.' },
  { id: 'scorer', title: 'Buteur en série', text: 'Avoir un joueur à 12 buts dans une saison.' },
  { id: 'gem', title: 'Pépite', text: 'Avoir un joueur de 21 ans ou moins au potentiel connu de 4 étoiles ou plus.' },
  { id: 'fans', title: 'Idole du public', text: 'Faire monter les supporters à 90.' },
  { id: 'rich', title: 'Trésor de guerre', text: 'Avoir 300 k€ en caisse.' },
  { id: 'builder', title: 'Bâtisseur', text: 'Amener un bâtiment au niveau 5.' },
  { id: 'giant', title: 'Coupeur de têtes', text: "Éliminer en coupe un club d'une division supérieure." },
  { id: 'cup', title: 'Vainqueur de la Coupe', text: 'Remporter la Coupe.' },
  { id: 'euro_in', title: 'Sur la scène européenne', text: "Te qualifier pour la Coupe d'Europe." },
  { id: 'euro', title: "Champion d'Europe", text: "Remporter la Coupe d'Europe." },
  { id: 'promo', title: 'Montée', text: 'Monter en division supérieure.' },
  { id: 'champion', title: 'Champion', text: 'Finir premier de ta division.' },
  { id: 'elite', title: "Parmi l'élite", text: 'Atteindre la Division 1.' },
  { id: 'top', title: 'Sur le toit du pays', text: 'Être champion de Division 1.' },
  { id: 'dynasty', title: 'Dynastie', text: 'Être champion de Division 1 trois saisons de suite.' },
  { id: 'board', title: 'Élève modèle', text: 'Atteindre tous les objectifs de la direction en une saison.' },
  { id: 'move', title: 'Nouveau départ', text: "Prendre les rênes d'un autre club." },
  { id: 'mvp', title: 'Élu par ses pairs', text: 'Avoir le joueur de la saison de ta division.' },
  { id: 'eleven3', title: 'Trois dans le onze', text: 'Placer 3 joueurs dans le onze type de ta division.' },
  { id: 'period_perfect', title: 'Sans faute', text: "Réussir les trois défis d'une période." },
  { id: 'period_25', title: 'Toujours partant', text: 'Réussir 25 défis de période.' },
];

function unlock(g: Game, id: string, fresh: string[]): void {
  if (g.badges.includes(id)) return;
  g.badges.push(id);
  const b = BADGES.find((x) => x.id === id);
  if (b) fresh.push(b.title);
}

function announce(g: Game, fresh: string[]): void {
  if (fresh.length === 0) return;
  tell(g, `Trophée débloqué : ${fresh.join(', ')} !`);
}

/** Débloque des trophées gagnés ailleurs que dans un match (les prix de la division, en fin de saison). */
export function grantBadges(g: Game, ids: string[]): void {
  const fresh: string[] = [];
  for (const id of ids) unlock(g, id, fresh);
  announce(g, fresh);
}

// ---------- Rival ----------

/** Le rival : le club de ta division dont le niveau est le plus proche du tien. */
export function pickRival(g: Game): number {
  const me = g.clubs[g.userClubId];
  const level = (clubId: number): number => {
    const ps = g.players.filter((p) => p.clubId === clubId);
    return ps.reduce((s, p) => s + ovr(p), 0) / Math.max(1, ps.length);
  };
  const mine = level(me.id);
  const others = g.clubs.filter((c) => c.division === me.division && c.id !== me.id);
  others.sort((a, b) => Math.abs(level(a.id) - mine) - Math.abs(level(b.id) - mine) || a.id - b.id);
  return others[0]?.id ?? -1;
}

/** À appeler au début d'une carrière, après le choix du club. */
export function initHooks(g: Game): void {
  g.rivalId = g.userClubId >= 0 ? pickRival(g) : -1;
  g.fans = 50;
  g.rewards = null;
  g.story = null;
  g.nextBoost = null;
  g.legends = [];
  g.records = { bigWin: null, streak: 0, bestStreak: 0, unbeaten: 0, bestUnbeaten: 0, wins: 0, played: 0 };
  g.badges = [];
}

// ---------- Cartes de récompense ----------

/** Mémoire des dernières cartes et histoires, pour qu'elles ne reviennent pas trop vite. */
const RECENT_SIZE = 8;
function remember(g: Game, ...keys: string[]): void {
  g.recent = [...(g.recent ?? []), ...keys].slice(-RECENT_SIZE);
}
const isRecent = (g: Game, key: string): boolean => (g.recent ?? []).includes(key);


type Maker = { kind: Reward['kind']; make: () => Reward | null };

function makeRewards(g: Game, rng: Rng, won: boolean): Reward[] {
  const S = scale(g);
  const mine = userSquad(g);
  const makers: Maker[] = [
    {
      kind: 'cash',
      make: () => {
        const amount = Math.round((won ? 5 : 3.5) * S + rnd(rng) * 2 * S);
        return { kind: 'cash', title: 'Sponsor local', text: `Un commerçant du coin signe un chèque : +${fmtMoney(amount)}.`, amount };
      },
    },
    {
      kind: 'fire',
      make: () => {
        const cands = mine.filter((p) => !p.fire && p.pos !== 'G' && !p.out);
        if (cands.length === 0) return null;
        const p = pick(rng, cands);
        return { kind: 'fire', title: 'Joueur en feu', text: `${playerName(p)} marche sur l'eau : niveau +4 pendant 3 matchs.`, playerIds: [p.id] };
      },
    },
    {
      kind: 'camp',
      make: () => {
        const cands = shuffle(rng, mine.filter((p) => ovr(p) < p.pot)).slice(0, 3);
        if (cands.length === 0) return null;
        return {
          kind: 'camp', title: 'Stage de préparation',
          text: `${cands.map((p) => p.last).join(', ')} : +1 dans leur note principale, pour toujours.`,
          playerIds: cands.map((p) => p.id),
        };
      },
    },
    {
      kind: 'fans',
      make: () => ({ kind: 'fans', title: 'Portes ouvertes', text: 'Les supporters viennent voir un entraînement : humeur +8, donc plus de recettes au stade.', amount: 8 }),
    },
    {
      kind: 'scout',
      make: () => {
        const cands = [...mine, ...g.youth].filter((p) => p.hidden !== undefined);
        if (cands.length === 0) return null;
        const p = pick(rng, cands);
        return { kind: 'scout', title: 'Rapport du recruteur', text: `Le vrai potentiel de ${playerName(p)} t'est révélé tout de suite.`, playerIds: [p.id] };
      },
    },
    {
      kind: 'discount',
      make: () =>
        g.market.length === 0 ? null : { kind: 'discount', title: 'Recruteur malin', text: "−25 % sur tous les joueurs du marché, jusqu'au prochain match." },
    },
    {
      kind: 'drill',
      make: () => {
        const cands = mine.filter((p) => p.age <= 28);
        if (cands.length === 0) return null;
        const p = pick(rng, cands);
        const stat = pick(rng, ['att', 'def', 'phy', 'men'] as StatKey[]);
        return { kind: 'drill', title: 'Travail spécifique', text: `${playerName(p)} gagne +2 en ${STAT_LABEL[stat]}, pour toujours.`, playerIds: [p.id], stat };
      },
    },
    {
      kind: 'heal',
      make: () => {
        const cands = mine.filter((p) => (p.out ?? 0) > 0);
        if (cands.length === 0) return null;
        const p = [...cands].sort((a, b) => ovr(b) - ovr(a))[0];
        return { kind: 'heal', title: 'Soins express', text: `${playerName(p)} (blessé pour ${p.out} match${(p.out ?? 0) > 1 ? 's' : ''}) revient tout de suite.`, playerIds: [p.id] };
      },
    },
    {
      kind: 'video',
      make: () => ({ kind: 'video', title: 'Analyse vidéo', text: "Ton adjoint a décortiqué le prochain adversaire : contrôle du jeu +6 % au prochain match." }),
    },
    {
      kind: 'amnesty',
      make: () =>
        mine.some((p) => (p.yellows ?? 0) > 0 || (p.banned ?? 0) > 0)
          ? { kind: 'amnesty', title: 'Commission clémente', text: 'Tous les cartons jaunes de tes joueurs sont effacés et les suspensions levées.' }
          : null,
    },
    // Plus de carte « Pépite repérée » (un jeune offert) ni « Prêt d'un club ami » (un joueur offert) : un joueur ne
    // tombe pas du ciel, il se forme, se repère ou s'achète. Une carte déjà tirée dans une vieille partie se joue encore
    // (voir applyReward).
    {
      kind: 'mental',
      make: () => {
        const cands = shuffle(rng, mine.filter((p) => p.men < 95)).slice(0, 2);
        if (cands.length < 2) return null;
        return { kind: 'mental', title: 'Préparateur mental', text: `${cands.map((p) => p.last).join(' et ')} : +3 en mental, pour toujours.`, playerIds: cands.map((p) => p.id) };
      },
    },
  ];
  // Trois passes : d'abord les cartes qui ne sont pas sorties récemment, puis celles qui n'étaient pas au dernier match,
  // puis les autres si besoin. (Avec deux passes, quand les cartes neuves manquaient, une carte du dernier match pouvait
  // revenir aussitôt.)
  const order = shuffle(rng, makers);
  const last = (g.recent ?? []).filter((k) => k.startsWith('r:')).slice(-3);
  const out: Reward[] = [];
  for (const pass of [0, 1, 2]) {
    for (const m of order) {
      if (out.length === 3) break;
      const key = `r:${m.kind}`;
      if (out.some((r) => r.kind === m.kind) || (pass === 0 && isRecent(g, key)) || (pass === 1 && last.includes(key))) continue;
      const r = m.make();
      if (r) out.push(r);
    }
  }
  remember(g, ...out.map((r) => `r:${r.kind}`));
  return out;
}

/**
 * Ce qu'une carte de récompense donne, en chiffres (voir effects.ts) : tiré de ce que la carte porte (sa nature, sa
 * somme, ses joueurs), pas de sa phrase. `note` dit ce que les chiffres ne disent pas : pour combien de temps.
 */
export function rewardEffects(g: Game, r: Reward): { effects: Effect[]; note: string } {
  const names = [...g.players, ...g.youth].filter((p) => r.playerIds?.includes(p.id)).map((p) => p.last);
  const who = names.join(names.length === 2 ? ' et ' : ', ') || 'ton joueur';
  switch (r.kind) {
    case 'cash':
      return { effects: [money('caisse', r.amount ?? 0)], note: '' };
    case 'fire':
      return { effects: [effect(`niveau de ${who}`, 4)], note: 'En feu pendant 3 matchs.' };
    case 'camp':
      return { effects: names.map((n) => effect(`note principale de ${n}`, 1)), note: 'Pour toujours.' };
    case 'fans':
      return { effects: [effect('supporters', r.amount ?? 0)], note: 'Donc plus de recettes au stade.' };
    case 'scout':
      return { effects: [fact(`potentiel de ${who} révélé`, true)], note: 'Tout de suite.' };
    case 'discount':
      return { effects: [effect('prix du marché', -25, '%', true)], note: 'Jusqu’au prochain match.' };
    case 'drill':
      return { effects: [effect(`${r.stat ? STAT_LABEL[r.stat] : 'note'} de ${who}`, 2)], note: 'Pour toujours.' };
    case 'heal':
      return { effects: [fact(`${who} guéri`, true)], note: 'Il revient tout de suite.' };
    case 'video':
      return { effects: [effect('contrôle du jeu', 6, '%')], note: 'Au prochain match.' };
    case 'amnesty':
      return { effects: [fact('cartons jaunes effacés', true), fact('suspensions levées', true)], note: '' };
    case 'youthfind':
      return { effects: [fact('un jeune de plus au centre', true)], note: '' };
    case 'loan':
      return { effects: r.player ? [fact(`${r.player.last} prêté, niveau ${ovr(r.player)}`, true)] : [], note: 'Jusqu’à la fin de la saison.' };
    case 'mental':
      return { effects: [effect(`mental de ${who}`, 3)], note: 'Pour toujours.' };
  }
}

export function applyReward(g: Game, index: number): boolean {
  const r = g.rewards?.[index];
  if (!r) return false;
  const players = [...g.players, ...g.youth].filter((p) => r.playerIds?.includes(p.id));
  switch (r.kind) {
    case 'cash':
      g.cash = round1(g.cash + (r.amount ?? 0));
      break;
    case 'fire':
      for (const p of players) p.fire = 3;
      break;
    case 'camp':
      for (const p of players) p[MAIN_STAT[p.pos]] = Math.min(99, p[MAIN_STAT[p.pos]] + 1);
      break;
    case 'fans':
      g.fans = clampFans(g.fans + (r.amount ?? 0));
      break;
    case 'scout':
      for (const p of players) delete p.hidden;
      break;
    case 'discount':
      for (const l of g.market) l.price = Math.max(1, Math.round(l.price * 0.75));
      break;
    case 'drill':
      for (const p of players) if (r.stat) p[r.stat] = Math.min(99, p[r.stat] + 2);
      break;
    case 'heal':
      for (const p of players) delete p.out;
      break;
    case 'video':
      addBoost(g, { att: 1, def: 1, ctl: 1.06, label: 'Analyse vidéo : contrôle du jeu +6 %' });
      break;
    case 'amnesty':
      for (const p of userSquad(g)) {
        delete p.yellows;
        delete p.banned;
      }
      break;
    case 'youthfind':
      g.youth.push(makeOneYouth(g, makeRng(hashSeed(g.seed, g.season, g.round, 1212))));
      break;
    case 'loan':
      if (r.player && userSquad(g).length < SQUAD_MAX) g.players.push(signOn({ ...r.player, clubId: g.userClubId }, 1));
      break;
    case 'mental':
      for (const p of players) p.men = Math.min(99, p.men + 3);
      break;
  }
  g.rewards = null;
  return true;
}

// ---------- Petites histoires ----------

/** La trêve hivernale, après la 9e journée : un choix qui marque la seconde moitié de saison. */
export const WINTER_ROUND = 8;

/** La trêve hivernale : un tournoi qui rapporte, ou le repos (il n'y a plus de stage au soleil : un seul stage, la présaison). */
export function winterStory(g: Game): Story {
  const amount = Math.round(15 * scale(g));
  return {
    id: 'winter', amount,
    title: 'Trêve hivernale',
    text: 'La moitié de la saison est passée. Deux semaines sans match : comment les utiliser ?',
    a: { label: 'Tournoi lucratif', detail: `+${fmtMoney(amount)} et supporters +3. Mais tes joueurs reprendront fatigués : attaque −4 % au premier match.`, effects: [money('caisse', amount), effect('supporters', 3), effect('attaque', -4, '%')], note: 'Au premier match de la reprise.' },
    b: { label: 'Repos complet', detail: "Tous tes blessés sont guéris, et l'équipe reprend fraîche : contrôle du jeu +5 % au premier match.", effects: [fact('blessés guéris', true), effect('contrôle du jeu', 5, '%')], note: 'Au premier match de la reprise.' },
  };
}

/** Un ambitieux parmi les cinq joueurs les plus chers du club, qui n'a encore rien obtenu ; le plus cher d'entre eux. */
export function ambitiousStar(g: Game): Player | undefined {
  return [...userSquad(g)]
    .sort((a, b) => valueOf(b) - valueOf(a))
    .slice(0, 5)
    .find((p) => hasTrait(p, 'ambitieux') && !p.promise && !p.wantsOut);
}

/**
 * Ce qu'un club met au plus sur un joueur qu'il vient chercher : 15 % de plus que sa valeur pour la star, 25 % pour un
 * ambitieux, 30 % pour le meilleur jeune que veut un grand club étranger. Dans la limite de sa caisse (voir `suitorFor`).
 */
const STAR_CALL = 1.15;
const AMBITION_CALL = 1.25;
const GIANT_CALL = 1.3;

/** Le club qui appelle, tel qu'on l'écrit : avec son pays s'il est étranger, sa division sinon. */
const callerName = (g: Game, c: Club): string => (c.division >= DIVISIONS ? `${c.name} (${c.country ?? 'étranger'})` : `${c.name} (${leagueName(g, c.division)})`);
/** « , 25 % de plus que sa valeur » : ce que l'offre ajoute à la valeur du joueur, s'il y a lieu. */
const overValue = (amount: number, p: Player): string => {
  const pct = Math.round((100 * amount) / valueOf(p)) - 100;
  return pct > 0 ? `, ${pct} % de plus que sa valeur` : '';
};

/** La même chose, pour la note d'un choix : « 12 % de plus que sa valeur. » (rien s'il part à sa valeur ou moins). */
const overNote = (amount: number, p: Player): string => {
  const over = overValue(amount, p).replace(/^, /, '');
  return over ? `${over.charAt(0).toUpperCase()}${over.slice(1)}.` : '';
};

export function makeStory(g: Game, rng: Rng): Story | null {
  const S = scale(g);
  const mine = userSquad(g);
  const kinds: Story['id'][] = ['press', 'friendly', 'bonus', 'patron', 'tv', 'charity', 'dressing', 'agent'];
  // Les histoires de départ n'ont lieu que si un vrai club peut payer le joueur, de sa vraie caisse (voir proposals.ts) :
  // plus d'argent venu de nulle part. Leur tirage est à part, pour ne pas bousculer celui des autres histoires.
  const call = (p: Player | undefined, premium: number, where: 'etranger' | 'plus-haut'): Suitor | null =>
    p && mine.length > SQUAD_MIN ? suitorFor(g, p, premium, makeRng(hashSeed(g.seed, g.season, g.round, p.id, 6565)), where) : null;
  const star = [...mine].sort((a, b) => valueOf(b) - valueOf(a))[0];
  const starCall = call(star, STAR_CALL, 'plus-haut');
  if (starCall) kinds.push('star');
  if (g.rivalId >= 0) kinds.push('provoc');
  if (mine.some((p) => (p.out ?? 0) >= 2)) kinds.push('rush');
  // Un grand club étranger veut ton meilleur jeune (21 ans ou moins).
  const kid = [...mine].filter((x) => x.age <= 21).sort((a, b) => valueOf(b) - valueOf(a))[0];
  const giant = call(kid, GIANT_CALL, 'etranger');
  if (giant) kinds.push('rumor');
  // Un ambitieux parmi les cinq joueurs les plus chers : un club plus huppé l'appelle (deux fois plus souvent que le reste).
  const ambitious = ambitiousStar(g);
  const ambitionCall = call(ambitious, AMBITION_CALL, 'plus-haut');
  if (ambitionCall) kinds.push('ambition', 'ambition');
  // Un agent propose un client : pendant le mercato, s'il y a de la place dans l'effectif.
  if (isWindowOpen(g) && mine.length < SQUAD_MAX) kinds.push('client');
  const fresh = kinds.filter((k) => !isRecent(g, `s:${k}`));
  const id = pick(rng, fresh.length > 0 ? fresh : kinds);
  remember(g, `s:${id}`);
  switch (id) {
    case 'ambition': {
      const p = ambitious!;
      const { club, amount } = ambitionCall!;
      const cost = round1(wageOf(p) * 6);
      return {
        id, playerId: p.id, amount, cost, clubId: club.id,
        title: 'Un ambitieux veut partir',
        text: `${playerName(p)}, un ambitieux, a reçu un appel de ${callerName(g, club)}. Il veut tenter sa chance plus haut, et te le dit en face.`,
        a: { label: 'Le laisser partir', detail: `Il part tout de suite pour ${fmtMoney(amount)}${overValue(amount, p)}.`, effects: [money('caisse', amount), fact('il part tout de suite', false)], note: overNote(amount, p) },
        b: {
          label: 'Lui promettre un grand rôle',
          detail: `Prime de ${fmtMoney(cost)} et promesse de temps de jeu (la moitié des matchs restants). Il reste, moral +10.`,
          effects: [money('caisse', -cost), effect(`moral de ${p.last}`, 10), fact('il reste', true)],
          note: 'Promesse : le faire jouer la moitié des matchs restants.',
        },
        c: { label: 'Refuser net', detail: 'Il reste, mais il a la tête ailleurs : moral −25, sa forme chute, et il demande son transfert.', effects: [effect(`moral de ${p.last}`, -25), fact('il reste', true), fact('il demande son transfert', false)], note: 'Sa forme chute.' },
      };
    }
    case 'star': {
      const p = star;
      const { club, amount } = starCall!;
      const cost = round1(wageOf(p) * 8);
      return {
        id, playerId: p.id, amount, cost, clubId: club.id,
        title: 'La star veut partir',
        text: `${playerName(p)} a reçu un appel de ${callerName(g, club)}. Il vient te voir dans ton bureau.`,
        a: { label: 'Le retenir', detail: `Tu lui verses une prime de ${fmtMoney(cost)}. Il reste, et joue en feu (niveau +4) pendant 3 matchs.`, effects: [money('caisse', -cost), effect(`niveau de ${p.last}`, 4), fact('il reste', true)], note: 'En feu pendant 3 matchs.' },
        b: { label: 'Le laisser partir', detail: `Il part tout de suite pour ${fmtMoney(amount)}${overValue(amount, p)}.`, effects: [money('caisse', amount), fact('il part tout de suite', false)], note: overNote(amount, p) },
      };
    }
    case 'press':
      return {
        id,
        title: 'Un journaliste provoque',
        text: "« Votre équipe a-t-elle vraiment le niveau ? » La question fuse en conférence de presse.",
        a: { label: 'Répondre du tac au tac', detail: "Supporters +6. Mais l'adversaire sera remonté : ta défense −5 % au prochain match.", effects: [effect('supporters', 6), effect('défense', -5, '%')], note: 'Au prochain match.' },
        b: { label: 'Botter en touche', detail: 'Supporters −2. Aucun autre effet.', effects: [effect('supporters', -2)] },
      };
    case 'friendly': {
      const amount = Math.round(5 * S);
      return {
        id, amount,
        title: 'Un match amical bien payé',
        text: 'Un sponsor propose un match de gala en milieu de semaine.',
        a: { label: "Accepter l'invitation", detail: `+${fmtMoney(amount)}. Mais tes joueurs seront fatigués : attaque −5 % au prochain match.`, effects: [money('caisse', amount), effect('attaque', -5, '%')], note: 'Au prochain match.' },
        b: { label: 'Refuser poliment', detail: 'Tes joueurs restent frais : contrôle du jeu +4 % au prochain match.', effects: [effect('contrôle du jeu', 4, '%')], note: 'Au prochain match.' },
      };
    }
    case 'bonus': {
      const cost = Math.round(3 * S);
      return {
        id, cost,
        title: 'Le capitaine réclame une prime',
        text: 'Avant le prochain match, le vestiaire demande une prime de victoire.',
        a: { label: 'Payer la prime', detail: `−${fmtMoney(cost)}. Équipe motivée : attaque +6 % au prochain match.`, effects: [money('caisse', -cost), effect('attaque', 6, '%')], note: 'Au prochain match.' },
        b: { label: 'Refuser', detail: 'Vestiaire déçu : défense −3 % au prochain match.', effects: [effect('défense', -3, '%')], note: 'Au prochain match.' },
      };
    }
    case 'tv': {
      const amount = Math.round(6 * S);
      return {
        id, amount,
        title: 'Les caméras au centre',
        text: "Une chaîne de télé veut filmer une semaine d'entraînement pour un documentaire.",
        a: { label: 'Ouvrir les portes', detail: `+${fmtMoney(amount)} et supporters +3. Mais tes joueurs sont distraits : attaque −4 % au prochain match.`, effects: [money('caisse', amount), effect('supporters', 3), effect('attaque', -4, '%')], note: 'Au prochain match.' },
        b: { label: 'Travailler à huis clos', detail: 'Semaine studieuse : contrôle du jeu +3 % au prochain match.', effects: [effect('contrôle du jeu', 3, '%')], note: 'Au prochain match.' },
      };
    }
    case 'charity':
      return {
        id,
        title: 'Match de bienfaisance',
        text: "Une association locale demande à ton équipe de jouer un match caritatif en milieu de semaine.",
        a: { label: 'Accepter avec plaisir', detail: 'Supporters +7. Mais un match de plus dans les jambes : attaque −3 % au prochain match.', effects: [effect('supporters', 7), effect('attaque', -3, '%')], note: 'Au prochain match.' },
        b: { label: 'Décliner', detail: 'Supporters −3 : la presse locale te reproche ton manque de cœur.', effects: [effect('supporters', -3)] },
      };
    case 'dressing': {
      // Une tête brûlée est souvent dans le coup.
      const field = shuffle(rng, mine.filter((x) => x.pos !== 'G'));
      const hothead = field.find((x) => hasTrait(x, 'tete'));
      const [p, q] = hothead ? [hothead, field.find((x) => x.id !== hothead.id)] : field.slice(0, 2);
      return {
        id, playerId: p.id,
        title: 'Clash dans le vestiaire',
        text: `${playerName(p)} et ${q ? playerName(q) : 'un coéquipier'} en sont venus aux mains à l'entraînement.`,
        a: { label: `Sanctionner ${p.last}`, detail: `${p.last} perd 2 points de mental, mais le groupe apprécie la fermeté : cohésion +3, contrôle du jeu +3 % au prochain match.`, effects: [effect(`mental de ${p.last}`, -2), effect('cohésion', 3), effect('contrôle du jeu', 3, '%')], note: 'Au prochain match.' },
        b: { label: 'Laisser couler', detail: "L'ambiance reste lourde : cohésion −5, contrôle du jeu −4 % au prochain match.", effects: [effect('cohésion', -5), effect('contrôle du jeu', -4, '%')], note: 'Au prochain match.' },
      };
    }
    case 'agent': {
      // Un des meilleurs joueurs, de préférence avec un agent requin ou carriériste (voir agents.ts).
      const best = [...mine].filter((x) => agentOf(x).style !== 'famille').sort((a, b) => valueOf(b) - valueOf(a)).slice(0, 5);
      if (best.length === 0) return null;
      const p = best.find((x) => ['requin', 'carrieriste'].includes(agentOf(x).style)) ?? best[Math.min(1, best.length - 1)];
      const agent = agentOf(p);
      const cost = round1(wageOf(p) * 6);
      return {
        id, playerId: p.id, cost,
        title: agent.style === 'requin' ? 'Un agent gourmand' : agent.style === 'carrieriste' ? 'Un agent qui fait monter les enchères' : 'Un agent réclame',
        text:
          agent.style === 'carrieriste'
            ? `${agent.name}, agent de ${playerName(p)}, laisse entendre que de grands clubs s'intéressent à son client, et demande une revalorisation.`
            : `${agentText(agent)[0].toUpperCase()}${agentText(agent).slice(1)}, agent de ${playerName(p)}, réclame une revalorisation, sinon son joueur « réfléchira à son avenir ».`,
        a: { label: 'Payer', detail: `−${fmtMoney(cost)}. ${p.last} est rassuré : +2 en mental.`, effects: [money('caisse', -cost), effect(`mental de ${p.last}`, 2)] },
        b: { label: 'Refuser net', detail: `${p.last} boude : défense −3 % au prochain match.`, effects: [effect('défense', -3, '%')], note: 'Au prochain match.' },
      };
    }
    case 'client': {
      // Un joueur au poste où l'équipe est la plus faible, un peu au-dessus du niveau de la division.
      const div = g.clubs[g.userClubId].division;
      const posts: Pos[] = ['D', 'M', 'A'];
      const bestAt = (pos: Pos): number => Math.max(0, ...mine.filter((x) => x.pos === pos).map(ovr));
      const pos = [...posts].sort((a, b) => bestAt(a) - bestAt(b))[0];
      const p = makePlayer(rng, g.nextPlayerId++, -1, pos, DIV_BASE[div] + 4 + rnd(rng) * 4, rint(rng, 22, 29));
      const agent = agentOf(p);
      const amount = Math.max(1, Math.round(valueOf(p) * 0.92));
      const cost = round1(amount * (agent.style === 'requin' ? 0.1 : agent.style === 'conciliant' ? 0.03 : 0.05));
      if (g.cash < amount + cost || budgetRefusal(g, marketWage(p))) return null;
      return {
        id, client: p, amount, cost,
        title: 'Un agent propose son client',
        text: `${agentText(agent)[0].toUpperCase()}${agentText(agent).slice(1)} te propose ${playerName(p)}, ${POS_LABEL[p.pos].toLowerCase()} de ${p.age} ans (niveau ${ovr(p)}) : libre de signer chez toi pour ${fmtMoney(amount)}, un peu moins que sa valeur.`,
        a: { label: 'Le faire signer', detail: `−${fmtMoney(amount + cost)}, dont ${fmtMoney(cost)} de commission pour l'agent. Salaire : ${fmtMoney(marketWage(p))} par journée.`, effects: [money('caisse', -(amount + cost)), money('salaires', marketWage(p), true)], note: `Dont ${fmtMoney(cost)} de commission pour l'agent.` },
        b: { label: 'Décliner', detail: 'Aucun effet.', effects: [], note: 'Aucun effet.' },
      };
    }
    case 'provoc':
      return {
        id,
        title: 'Le rival provoque',
        text: `Le président de ${g.clubs[g.rivalId].name} se moque de ton club dans la presse.`,
        a: { label: 'Répondre publiquement', detail: 'Supporters +4, équipe galvanisée : attaque +5 % au prochain match.', effects: [effect('supporters', 4), effect('attaque', 5, '%')], note: 'Au prochain match.' },
        b: { label: 'Rester au-dessus de ça', detail: 'Supporters +1. Aucun autre effet.', effects: [effect('supporters', 1)] },
      };
    case 'rush': {
      const p = [...mine].filter((x) => (x.out ?? 0) >= 2).sort((a, b) => ovr(b) - ovr(a))[0];
      return {
        id, playerId: p.id,
        title: 'Retour précipité ?',
        text: `${playerName(p)} (encore ${p.out} matchs d'absence prévus) assure qu'il est prêt à rejouer.`,
        a: { label: 'Le laisser revenir', detail: 'Il est disponible tout de suite. Risque : 1 fois sur 3, rechute plus longue.', effects: [fact('disponible tout de suite', true)], note: 'Risque : 1 fois sur 3, rechute plus longue.' },
        b: { label: 'Respecter le protocole', detail: 'Il reste à l’infirmerie le temps prévu.', effects: [], note: 'Il reste à l’infirmerie le temps prévu.' },
      };
    }
    case 'rumor': {
      const p = kid;
      const { club, amount } = giant!;
      return {
        id, playerId: p.id, amount, clubId: club.id,
        title: 'Un grand club étranger',
        text: `${callerName(g, club)} veut ${playerName(p)}, ${p.age} ans. Son offre : ${fmtMoney(amount)}${overValue(amount, p)}.`,
        a: { label: 'Vendre', detail: `+${fmtMoney(amount)}. Il part tout de suite.`, effects: [money('caisse', amount), fact('il part tout de suite', false)] },
        b: { label: 'Le garder', detail: 'Il veut prouver que tu as eu raison : il joue en feu (niveau +4) pendant 2 matchs.', effects: [effect(`niveau de ${p.last}`, 4), fact('il reste', true)], note: 'En feu pendant 2 matchs.' },
      };
    }
    default: {
      const amount = Math.round(12 * S);
      return {
        id: 'patron', amount,
        title: 'Un mécène encombrant',
        text: 'Un riche homme d’affaires veut mettre de l’argent dans le club… à condition de rebaptiser le stade à son nom.',
        a: { label: 'Accepter son argent', detail: `+${fmtMoney(amount)}. Les supporters détestent l'idée : humeur −10.`, effects: [money('caisse', amount), effect('supporters', -10)] },
        b: { label: "Refuser l'offre", detail: 'Les supporters applaudissent : humeur +5.', effects: [effect('supporters', 5)] },
      };
    }
  }
}

/** Le joueur part dans le club qui l'appelait, qui le paie de sa caisse (sans club connu : à l'étranger, comme avant). */
function leave(g: Game, p: Player, s: Story): void {
  const club = s.clubId !== undefined && s.clubId >= 0 ? g.clubs[s.clubId] : undefined;
  if (club) transferTo(g, p, club, s.amount ?? 0);
  else {
    removePlayer(g, p.id);
    sellToAi(g, p, ABROAD, s.amount ?? 0);
  }
}

export function answerStory(g: Game, choice: 'a' | 'b' | 'c'): boolean {
  const s = g.story;
  if (!s) return false;
  const yes = choice === 'a';
  const p = s.playerId !== undefined ? g.players.find((x) => x.id === s.playerId && x.clubId === g.userClubId) : undefined;
  switch (s.id) {
    case 'ambition':
      if (!p) break;
      if (choice === 'a') {
        g.cash = round1(g.cash + (s.amount ?? 0));
        tell(g, `${playerName(p)} quitte le club pour ${fmtMoney(s.amount ?? 0)}.`);
        leave(g, p, s);
      } else if (choice === 'b') {
        g.cash = round1(g.cash - (s.cost ?? 0));
        if (!p.promise) makePromise(g, p);
        p.morale = Math.min(100, (p.morale ?? 60) + 10);
        delete p.wantsTime;
        delete p.wantsOut;
        delete p.benched;
      } else {
        p.morale = Math.max(0, (p.morale ?? 60) - 25);
        p.form = [-1.5, ...(p.form ?? [])].slice(0, 5);
        p.wantsOut = true;
      }
      break;
    case 'star':
      if (!p) break;
      if (yes) {
        g.cash = round1(g.cash - (s.cost ?? 0));
        p.fire = 3;
      } else {
        g.cash = round1(g.cash + (s.amount ?? 0));
        tell(g, `${playerName(p)} quitte le club pour ${fmtMoney(s.amount ?? 0)}.`);
        if (s.clubId !== undefined) leave(g, p, s);
        else {
          // Une histoire tirée avant que le club qui appelle soit connu (une vieille partie).
          removePlayer(g, p.id);
          sellToAi(g, p, buyerNear(g, Math.max(0, g.clubs[g.userClubId].division - 1), makeRng(hashSeed(g.seed, g.season, g.round, p.id, 6565)), s.amount ?? 0), s.amount ?? 0);
        }
      }
      break;
    case 'press':
      if (yes) {
        g.fans = clampFans(g.fans + 6);
        addBoost(g, { att: 1, def: 0.95, ctl: 1, label: 'Adversaire remonté : défense −5 %' });
      } else g.fans = clampFans(g.fans - 2);
      break;
    case 'friendly':
      if (yes) {
        g.cash = round1(g.cash + (s.amount ?? 0));
        addBoost(g, { att: 0.95, def: 1, ctl: 1, label: 'Joueurs fatigués : attaque −5 %' });
      } else addBoost(g, { att: 1, def: 1, ctl: 1.04, label: 'Joueurs frais : contrôle du jeu +4 %' });
      break;
    case 'bonus':
      if (yes) {
        g.cash = round1(g.cash - (s.cost ?? 0));
        addBoost(g, { att: 1.06, def: 1, ctl: 1, label: 'Équipe motivée : attaque +6 %' });
      } else addBoost(g, { att: 1, def: 0.97, ctl: 1, label: 'Vestiaire déçu : défense −3 %' });
      break;
    case 'patron':
      if (yes) {
        g.cash = round1(g.cash + (s.amount ?? 0));
        g.fans = clampFans(g.fans - 10);
      } else g.fans = clampFans(g.fans + 5);
      break;
    case 'tv':
      if (yes) {
        g.cash = round1(g.cash + (s.amount ?? 0));
        g.fans = clampFans(g.fans + 3);
        addBoost(g, { att: 0.96, def: 1, ctl: 1, label: 'Joueurs distraits : attaque −4 %' });
      } else addBoost(g, { att: 1, def: 1, ctl: 1.03, label: 'Semaine studieuse : contrôle du jeu +3 %' });
      break;
    case 'charity':
      if (yes) {
        g.fans = clampFans(g.fans + 7);
        addBoost(g, { att: 0.97, def: 1, ctl: 1, label: 'Un match de plus dans les jambes : attaque −3 %' });
      } else g.fans = clampFans(g.fans - 3);
      break;
    case 'dressing':
      if (yes) {
        if (p) p.men = Math.max(1, p.men - 2);
        addBoost(g, { att: 1, def: 1, ctl: 1.03, label: 'Groupe ressoudé : contrôle du jeu +3 %' });
        shiftCohesion(g, 3, 'Bagarre sanctionnée');
      } else {
        addBoost(g, { att: 1, def: 1, ctl: 0.96, label: 'Ambiance lourde : contrôle du jeu −4 %' });
        shiftCohesion(g, -5, 'Bagarre impunie');
      }
      break;
    case 'client':
      if (yes && s.client) {
        const total = round1((s.amount ?? 0) + (s.cost ?? 0));
        const refusal = !isWindowOpen(g) ? 'le mercato est fermé' : userSquad(g).length >= SQUAD_MAX ? 'ton effectif est complet' : g.cash < total ? 'ta caisse ne suffit plus' : budgetRefusal(g, marketWage(s.client));
        if (refusal) {
          tell(g, `Le transfert de ${playerName(s.client)} ne se fait pas : ${refusal}.`);
          break;
        }
        g.cash = round1(g.cash - total);
        g.players.push(signOn({ ...s.client, clubId: g.userClubId }));
        tell(g, `${playerName(s.client)} signe au club pour ${fmtMoney(s.amount ?? 0)}, plus ${fmtMoney(s.cost ?? 0)} de commission pour son agent.`);
      }
      break;
    case 'agent':
      if (yes) {
        g.cash = round1(g.cash - (s.cost ?? 0));
        if (p) p.men = Math.min(99, p.men + 2);
      } else addBoost(g, { att: 1, def: 0.97, ctl: 1, label: 'Un cadre boude : défense −3 %' });
      break;
    case 'provoc':
      if (yes) {
        g.fans = clampFans(g.fans + 4);
        addBoost(g, { att: 1.05, def: 1, ctl: 1, label: 'Équipe galvanisée : attaque +5 %' });
      } else g.fans = clampFans(g.fans + 1);
      break;
    case 'rush':
      if (yes && p) {
        const relapse = rnd(makeRng(hashSeed(g.seed, g.season, g.round, 7777))) < 1 / 3;
        if (relapse) {
          p.out = (p.out ?? 0) + 2;
          tell(g, `${playerName(p)} rechute à l'entraînement : ${p.out} matchs d'absence.`);
        } else {
          delete p.out;
          tell(g, `${playerName(p)} est de retour, et il a l'air en forme !`);
        }
      }
      break;
    case 'rumor':
      if (!p) break;
      if (yes) {
        g.cash = round1(g.cash + (s.amount ?? 0));
        const giant = s.clubId !== undefined && s.clubId >= 0 ? g.clubs[s.clubId] : undefined;
        tell(g, `${playerName(p)} rejoint ${giant ? callerName(g, giant) : 'un grand club étranger'} pour ${fmtMoney(s.amount ?? 0)}.`);
        if (giant) transferTo(g, p, giant, s.amount ?? 0);
        else {
          // Une histoire tirée avant que le club acheteur soit connu (une vieille partie).
          logMove(g, p, g.userClubId, ABROAD, s.amount ?? 0, { ex: true });
          removePlayer(g, p.id);
        }
      } else p.fire = 2;
      break;
    case 'takeover': {
      const verdict = settleTakeover(g, choice);
      if (verdict) tell(g, verdict);
      break;
    }
    case 'winter':
      if (choice === 'a') {
        g.cash = round1(g.cash + (s.amount ?? 0));
        g.fans = clampFans(g.fans + 3);
        addBoost(g, { att: 0.96, def: 1, ctl: 1, label: 'Reprise fatiguée : attaque −4 %' });
      } else {
        for (const x of userSquad(g)) delete x.out;
        addBoost(g, { att: 1, def: 1, ctl: 1.05, label: 'Équipe reposée : contrôle du jeu +5 %' });
      }
      break;
  }
  g.story = null;
  return true;
}

// ---------- Après chaque journée ----------

const NEXT_ROUND = ['', 'les seizièmes de finale', 'les huitièmes de finale', 'les quarts de finale', 'les demi-finales', 'la finale'];
const NEXT_EURO = ['', 'les quarts de finale', 'les demi-finales', 'la finale'];

/**
 * Après un match du joueur, en championnat ou en coupe : met à jour supporters, records, légendes et trophées,
 * puis prépare les cartes de récompense et, en championnat, une éventuelle histoire.
 */
export function hooksAfterRound(
  g: Game,
  f: { home: number; away: number; hg: number | null; ag: number | null },
  result: MatchResult,
  cup?: { kind: 'cup' | 'euro'; round: number; qualified: boolean },
): void {
  if (g.userClubId < 0 || f.hg === null || f.ag === null) return;
  const rng = makeRng(hashSeed(g.seed, g.season, g.round, cup ? 6161 + cup.round : 5151));
  const side = f.home === g.userClubId ? 0 : 1;
  const mine = side === 0 ? f.hg : f.ag;
  const theirs = side === 0 ? f.ag : f.hg;
  const oppId = side === 0 ? f.away : f.home;
  const derby = isDerby(g, oppId);
  // Le derby reste dans le palmarès (voir derby.ts).
  recordDerby(g, oppId, mine, theirs, side === 0, !!cup);
  const fresh: string[] = [];
  // Le pari fait en conférence de presse avant ce match (voir press.ts).
  settlePress(g, oppId, cup ? cup.qualified : mine > theirs);

  // Supporters : un derby compte double.
  const mood = mine > theirs ? 3 : mine < theirs ? -3 : 0;
  g.fans = clampFans(g.fans + mood * (derby ? 2 : 1));

  // Records
  const before = snapshot(g);
  const rec = g.records;
  rec.played++;
  if (mine > theirs) {
    rec.wins++;
    rec.streak++;
    rec.bestStreak = Math.max(rec.bestStreak, rec.streak);
  } else rec.streak = 0;
  if (mine >= theirs) {
    rec.unbeaten++;
    rec.bestUnbeaten = Math.max(rec.bestUnbeaten, rec.unbeaten);
  } else rec.unbeaten = 0;
  const margin = mine - theirs;
  if (margin > (rec.bigWin?.margin ?? 0)) {
    rec.bigWin = { margin, text: `${mine} à ${theirs} contre ${g.clubs[oppId].name} (saison ${g.season})` };
  }

  // Légendes : chaque match et chaque but restent dans l'histoire du club.
  const byId = new Map(g.players.map((p) => [p.id, p]));
  const legend = (p: Player) => {
    let l = g.legends.find((x) => x.id === p.id);
    if (!l) {
      l = { id: p.id, name: playerName(p), goals: 0, apps: 0 };
      g.legends.push(l);
    }
    return l;
  };
  for (const id of result.played) {
    const p = byId.get(id);
    if (p && p.clubId === g.userClubId) legend(p).apps++;
  }
  for (const s of result.scorers) {
    const p = byId.get(s.playerId);
    if (p && s.side === side && p.clubId === g.userClubId) legend(p).goals++;
  }

  // Un match de coupe fait aussi progresser ceux qui l'ont joué (le championnat, lui, passe par le bilan de la journée).
  if (cup) {
    const gains = progressAfterCup(g, result.played, new Map((result.ratings ?? []).map((x) => [x.playerId, x.rating])), rng);
    if (gains.length > 0 && g.report && g.report.season === g.season) g.report.gains.push(...gains);
  }

  // Les étapes franchies ce soir (un record battu, le 50e but d'un joueur…) : on les fête, et les supporters aussi.
  const feats = featsSince(g, before);
  if (feats.length > 0) {
    g.feats = { at: rec.played, lines: feats };
    g.fans = clampFans(g.fans + Math.min(2, feats.length));
    tell(g, ...feats.map((x) => `Étape franchie : ${x}`));
  }
  // Une nouvelle partie du club s'ouvre (pendant la première saison) : annoncée dans la boîte de réception.
  const opening = openingNote(g);
  if (opening) tell(g, opening);

  // Joueurs en feu : un match de moins.
  for (const p of userSquad(g)) {
    if (!p.fire) continue;
    p.fire--;
    if (p.fire <= 0) delete p.fire;
  }

  // Trophées
  if (mine > theirs) unlock(g, 'first_win', fresh);
  if (rec.streak >= 3) unlock(g, 'streak3', fresh);
  if (rec.streak >= 5) unlock(g, 'streak5', fresh);
  if (rec.unbeaten >= 10) unlock(g, 'unbeaten10', fresh);
  if (margin >= 4) unlock(g, 'thrash', fresh);
  if (oppId === g.rivalId && mine > theirs) unlock(g, 'derby', fresh);
  if (userSquad(g).some((p) => p.goals >= 12)) unlock(g, 'scorer', fresh);

  // Coupe d'Europe : grosses primes, et chaque qualification enflamme les supporters.
  if (cup?.kind === 'euro') {
    const opp = g.clubs[oppId];
    const tickets = side === 0 ? Math.round(ticketIncome(g, g.buildings.stade) * fanFactor(g) * gateFactor(g) * 1.5) : 0;
    if (cup.qualified) {
      const prize = EURO_PRIZE[cup.round];
      g.cash = round1(g.cash + prize + tickets);
      g.fans = clampFans(g.fans + 4);
      if (cup.round === EURO_ROUNDS - 1) {
        g.euroWins.push(g.season);
        unlock(g, 'euro', fresh);
        tell(g, `Tu remportes la Coupe d'Europe ! Prime : ${fmtMoney(prize)}.`);
      } else {
        tell(g, `Coupe d'Europe : tu élimines ${opp.name} et te qualifies pour ${NEXT_EURO[cup.round + 1]}. Prime : ${fmtMoney(prize)}.`);
      }
    } else {
      g.cash = round1(g.cash + tickets);
      tell(g, `Coupe d'Europe : tu es éliminé en ${EURO_ROUND_NAMES[cup.round].toLowerCase()} par ${opp.name} (${opp.country ?? 'étranger'}).`);
    }
  }

  // Coupe : recette du match, prime de qualification, et un exploit qui enflamme les supporters.
  if (cup?.kind === 'cup') {
    const opp = g.clubs[oppId];
    const tickets = side === 0 ? Math.round(ticketIncome(g, g.buildings.stade) * fanFactor(g) * gateFactor(g)) : 0;
    if (cup.qualified) {
      const prize = CUP_PRIZE[cup.round];
      const giant = opp.division < g.clubs[g.userClubId].division;
      g.cash = round1(g.cash + prize + tickets);
      g.fans = clampFans(g.fans + 2 + (giant ? 4 : 0));
      if (giant) unlock(g, 'giant', fresh);
      if (cup.round === CUP_ROUNDS - 1) {
        g.cupWins.push(g.season);
        unlock(g, 'cup', fresh);
        tell(g, `Tu remportes la Coupe ! Prime : ${fmtMoney(prize)}.`);
      } else {
        tell(g, `Coupe : tu es qualifié pour ${NEXT_ROUND[cup.round + 1]}${giant ? ", en éliminant un club d'une division supérieure" : ''}. Prime : ${fmtMoney(prize)}.`);
      }
    } else {
      g.cash = round1(g.cash + tickets);
      g.fans = clampFans(g.fans - 2);
      tell(g, `Coupe : tu es éliminé en ${CUP_ROUND_NAMES[cup.round].toLowerCase()} par ${opp.name}.`);
    }
  }
  checkBadges(g, fresh);
  announce(g, fresh);
  // Le fil des supporters réagit (voir feed.ts) ; le président attendait peut-être cette victoire (voir president.ts).
  feedAfterMatch(g, f, result, cup);
  pledgeAfterMatch(g, cup ? cup.qualified : mine > theirs);

  // La suite : 3 cartes à choisir, et parfois une histoire. Rien après la dernière journée.
  const last = !cup && g.round >= ROUNDS - 1;
  g.nextBoost = null;
  g.rewards = last ? null : makeRewards(g, rng, cup ? cup.qualified : mine > theirs);
  // La trêve hivernale après la 9e journée ; sinon, une histoire environ une journée sur trois.
  // (Après la 13e journée, un repreneur peut se présenter : l'entraîneur donne son avis.)
  if (!cup) {
    const bid = !last && g.round === TAKEOVER_ROUND ? takeoverStory(g) : null;
    g.story = last ? null : g.round === WINTER_ROUND ? winterStory(g) : (bid ?? (rnd(rng) < 0.33 ? makeStory(g, rng) : null));
  }
}

/** Les trophées qui dépendent de l'état du club, pas d'un match. */
function checkBadges(g: Game, fresh: string[]): void {
  if (g.fans >= 90) unlock(g, 'fans', fresh);
  if (g.cash >= 300) unlock(g, 'rich', fresh);
  if (Object.values(g.buildings).some((l) => l >= 5)) unlock(g, 'builder', fresh);
  // Le potentiel peut être connu de trois façons : 5 matchs joués, un recruteur, ou la carte « Rapport du recruteur ».
  if (userSquad(g).some((p) => p.age <= 21 && p.hidden === undefined && stars(p.pot) >= 4)) unlock(g, 'gem', fresh);
}

/** À appeler après une action du joueur (achat, vente, amélioration) : un trophée a pu se débloquer. */
export function refreshBadges(g: Game): void {
  const fresh: string[] = [];
  checkBadges(g, fresh);
  announce(g, fresh);
}

/** Fin de saison, une fois les montées et descentes faites : trophées de saison et, si besoin, nouveau rival. */
export function hooksSeasonEnd(
  g: Game,
  summary: SeasonSummary,
  extra: { qualified: boolean; objectivesMet: number; objectivesTotal: number; switched?: boolean } = { qualified: false, objectivesMet: 0, objectivesTotal: 0 },
): void {
  if (g.userClubId < 0) return;
  const fresh: string[] = [];
  if (extra.qualified) unlock(g, 'euro_in', fresh);
  if (extra.objectivesTotal > 0 && extra.objectivesMet === extra.objectivesTotal) unlock(g, 'board', fresh);
  const last3 = g.history.slice(-3);
  if (last3.length === 3 && last3.every((h, i) => h.outcome === 'champion' && h.division === 0 && (i === 0 || h.season === last3[i - 1].season + 1))) {
    unlock(g, 'dynasty', fresh);
  }
  const division = g.clubs[g.userClubId].division;
  // Changer de club n'est pas une montée : le trophée « Montée » se gagne sur le terrain.
  if (!extra.switched && division < summary.division) unlock(g, 'promo', fresh);
  if (extra.switched) unlock(g, 'move', fresh);
  if (summary.outcome === 'champion') unlock(g, 'champion', fresh);
  if (division === 0) unlock(g, 'elite', fresh);
  if (summary.outcome === 'champion' && summary.division === 0) unlock(g, 'top', fresh);
  announce(g, fresh);

  g.rewards = null;
  g.story = null;
  g.nextBoost = null;
  for (const p of userSquad(g)) delete p.fire;
  if (g.rivalId < 0 || g.clubs[g.rivalId].division !== division) {
    g.rivalId = pickRival(g);
    if (g.rivalId >= 0) tell(g, `Nouveau rival cette saison : ${g.clubs[g.rivalId].name}.`);
  }
}
