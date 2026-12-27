// Les scènes du mode capture : chaque écran du jeu, dans un état fixe. Une scène dit de quelle partie elle part
// (toujours la même : même graine, mêmes journées jouées), quel écran et quel sous-onglet ouvrir, et, s'il le faut,
// quels boutons presser une fois l'écran affiché. « npm run captures » les photographie toutes ; on peut aussi en ouvrir
// une à la main en ajoutant « ?capture=<scène> » à l'adresse du jeu (« ?capture= » en donne la liste).
//
// Rien ici ne touche au navigateur à la lecture du fichier : l'outil de captures et les tests le lisent sous Node.

import { addMember, hire, hireRefusal, holders } from './core/staff';
import { startMission } from './core/scout';
import { setDelegate } from './core/assistant';
import { setForSale } from './core/cellule';
import { completeRound, endSeason, playAbroadUpTo, startCareer } from './core/game';
import { nextUserMatch, squadOf, userSquad } from './core/league';
import { ovr } from './core/ratings';
import { withOrder, withRole } from './core/roles';
import { withCornerAim, withPlan, withTaker } from './core/setPieces';
import { answerPress, makePress } from './core/press';
import { cadresOf, shiftCohesion } from './core/dressing';
import { shareTeam } from './core/challenge';
import { identityOf } from './core/identity';
import { offersFor, refreshSponsors, signSponsor, SLOTS } from './core/sponsors';
import { setSession } from './core/training';
import { hireTutor, playSolo, soloCandidates, tutorCost } from './core/individual';
import { learnable } from './core/study';
import { abilityOf } from './core/abilities';
import { chooseDest, playCampSession, runCampTests } from './core/camp';
import { resolveCampEvent } from './core/campEvents';
import { advanceDeadline } from './core/deadline';
import { INTL_AT, playIntl } from './core/intl';
import { neighbours } from './core/derby';
import { promiseStarter } from './core/promises';
import { promiseTime } from './core/morale';
import { answerMeeting, openBudgetMeeting, presidentAfterRound, renewMeeting } from './core/president';
import { syncFeed } from './core/feed';
import type { Game } from './core/types';
import { addAbroad, createWorld, ROUNDS } from './core/world';
import type { ChallengeNews, Screen } from './store';

/** Ce qu'une scène règle dans le jeu, en plus de la partie (le reste garde sa valeur de départ). */
export interface SceneState {
  screen?: Screen;
  sub?: Partial<Record<Screen, string>>;
  /** La fiche d'un joueur, ouverte. */
  sheet?: number | null;
  inboxOpen?: boolean;
  /** Le moment remis à plus tard (sa clé, voir ui/moment.tsx) : l'écran du club se voit sans lui. */
  momentLater?: string | null;
  buyHaggle?: { source: 'market' | 'scout'; index: number } | null;
  saleTarget?: number | null;
  swapTarget?: number | null;
  pitchView?: '2d' | '3d' | '3d-wide';
  engine?: 'classic' | 'spatial';
  /** Ce qu'a apporté le dernier lien de défi ouvert (voir core/challenge.ts). */
  challengeNews?: ChallengeNews | null;
}

/** Ce qu'une scène peut faire une fois l'écran affiché : attendre un élément, presser un bouton. */
export interface SceneTools {
  /** Attend qu'un élément existe (sélecteur CSS). */
  until: (selector: string) => Promise<void>;
  /** Attend qu'un bouton porte exactement ce texte (au plus `limit` millisecondes, 20 s si rien n'est dit). */
  see: (label: string, limit?: number) => Promise<void>;
  /** Presse le bouton qui porte exactement ce texte, et attend que l'écran se redessine. */
  click: (label: string) => Promise<void>;
}

// ---------- Les parties de départ ----------

const SEED = 2024;
/** Le petit club : FC Nérondal, Division 4. */
const SMALL = 33;

/** Un petit club de Division 4, après quelques journées (9 : en plein mercato d'hiver). Tout le jeu est dévoilé. */
export function smallClub(rounds = 9): Game {
  const g = createWorld(SEED);
  startCareer(g, SMALL);
  g.unlockAll = true;
  for (let i = 0; i < rounds; i++) completeRound(g);
  // Sans réunion en attente avec le président : elle prendrait la place du prochain match (les scènes du président
  // ouvrent la leur).
  g.meeting = null;
  return g;
}

/**
 * Un club de Division 1, au staff complet et aux sponsors signés, après quelques journées : les écrans de gestion y sont
 * bien remplis.
 */
export function bigClub(rounds = 9): Game {
  const g = createWorld(SEED);
  const club = g.clubs.filter((c) => c.division === 0).sort((a, b) => a.id - b.id)[0];
  startCareer(g, club.id);
  g.unlockAll = true;
  g.cash += 2000;
  // Tout le staff qu'on peut embaucher, et le premier sponsor proposé pour chaque emplacement.
  for (const c of [...g.staff.candidates]) if (hireRefusal(g, c.member.id) === null) hire(g, c.member.id);
  for (const slot of SLOTS) {
    const offer = offersFor(g, slot)[0];
    if (offer) signSponsor(g, offer.id);
  }
  for (let i = 0; i < rounds; i++) completeRound(g);
  g.meeting = null;
  return g;
}

/** Le début de la saison suivante : les prix, la cérémonie, le nouveau budget. */
export function nextSeason(): Game {
  const g = smallClub(ROUNDS);
  endSeason(g);
  // La réunion du budget de la reprise prendrait la place du stage (voir la scène club.president.budget).
  g.meeting = null;
  return g;
}

/**
 * Les parties de départ. L'outil de captures les fabrique une fois et les range à côté du jeu (capture-<nom>.json) ;
 * une scène ouverte à la main, sans ces fichiers, fabrique la sienne sur place.
 */
export const BASES = {
  /** Petit club de Division 4, mi-saison. */
  petit: (): Game => smallClub(),
  /** Club de Division 1, staff complet. */
  grand: (): Game => bigClub(),
  /** La dernière journée jouée : l'écran de fin de saison. */
  fin: (): Game => smallClub(ROUNDS),
  /** Le début de la saison 2. */
  reprise: nextSeason,
  /** Un monde neuf, sans club choisi : l'écran du choix du club. */
  monde: (): Game => createWorld(SEED),
} satisfies Record<string, () => Game>;
export type BaseName = keyof typeof BASES;

export interface Scene {
  id: string;
  /** Le groupe de la scène dans la planche (Club, Équipe, Marché…). */
  group: string;
  title: string;
  /** La partie de départ ; null : aucune partie en cours (l'accueil). */
  base: BaseName | null;
  state: (g: Game) => SceneState;
  act?: (t: SceneTools) => Promise<void>;
  /**
   * « ecran » : photographier ce que montre l'écran (une fenêtre ouverte par-dessus), et non toute la page ;
   * « page » : toute la page, quelle que soit la taille de l'écran (une planche plus haute que lui).
   */
  view?: 'ecran' | 'page';
  /** À la place de l'écran du jeu : la planche des portraits de ces clubs (le contrôle de la variété des visages). */
  wall?: (g: Game) => number[];
  /**
   * Une scène lourde (un match entier joué par le noyau) : l'outil la prend après les écrans ordinaires, comme les
   * planches, pour ne pas les retarder au point qu'ils manquent leur délai.
   */
  heavy?: boolean;
  /** À la place de l'écran du jeu : une planche du banc d'essai des mouvements (voir ui/moveBench.ts). */
  sheet?: string;
  /** À la place de l'écran du jeu : la planche du système de design (voir ui/dsBoard.tsx). */
  board?: 'design';
  /** La seule taille d'écran où la scène se photographie (une planche se regarde en grand). */
  only?: 'telephone' | 'tablette' | 'ordinateur';
}

const best = (g: Game): number => [...squadOf(g, g.userClubId)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0].id;
const weakest = (g: Game): number => [...squadOf(g, g.userClubId)].sort((a, b) => ovr(a) - ovr(b) || a.id - b.id)[0].id;

// ---------- Les scènes ----------

/** Un écran et son sous-onglet. */
const on = (group: string, id: string, title: string, base: BaseName, screen: Screen, sub?: string): Scene => ({
  id, group, title, base, state: () => ({ screen, sub: sub ? { [screen]: sub } : {} }),
});

/** Le meilleur joueur n'a plus qu'un an de contrat : le président convoque l'entraîneur (voir core/president.ts). */
function presidentContract(g: Game): void {
  const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
  star.contract = 1;
  delete star.wantsOut;
  g.meetingLog = [];
  g.meeting = renewMeeting(g);
  g.rewards = null;
  g.story = null;
  g.press = null;
}

const MATCH: SceneState = { screen: 'match', pitchView: '2d', engine: 'classic' };

/**
 * Des défis entre amis dans la partie (voir core/challenge.ts) : un défi reçu d'un club de Division 1, à jouer ; un
 * défi envoyé, sans réponse encore ; un défi gagné contre un autre club. Les équipes des amis sont celle du joueur,
 * sous d'autres couleurs : seule la liste se photographie.
 */
function withChallenges(g: Game, news: ChallengeNews | null): SceneState {
  const friend = (clubId: number) => ({ ...identityOf(g.clubs[clubId]), division: g.clubs[clubId].division });
  const top = g.clubs.find((c) => c.division === 0)!;
  const other = g.clubs.find((c) => c.division === 1)!;
  const team = { ...shareTeam(g), club: identityOf(top), division: top.division };
  g.challenges = [
    { id: 'recu', mine: false, rule: 'egal', friend: friend(top.id), team, season: g.season, round: g.round },
    { id: 'envoye', mine: true, rule: 'tel', code: 'zCAPTURE', season: g.season, round: g.round },
    { id: 'gagne', mine: true, rule: 'tel', friend: friend(other.id), leg1: { c: 1, r: 2, goals: [] }, leg2: { c: 3, r: 0, goals: [] }, season: g.season, round: g.round },
  ];
  return { screen: 'trophy', sub: { trophy: 'defis' }, challengeNews: news };
}

/** Une planche du banc d'essai des mouvements : le joueur en 3D, photographié à intervalles réguliers. */
const sheet = (id: string, title: string): Scene => ({
  id: `mouvement.${id}`, group: 'Mouvement', title, base: null, state: () => ({}), sheet: id, view: 'page', only: 'ordinateur',
});

export const SCENES: Scene[] = [
  { id: 'accueil', group: 'Accueil', title: 'Accueil, sans partie en cours', base: null, state: () => ({}) },
  { id: 'accueil.clubs', group: 'Accueil', title: 'Choisir son club', base: 'monde', state: () => ({ screen: 'club' }) },
  // Un monde de quatre pays (voir core/countries.ts) : le choix du pays au-dessus des clubs.
  { id: 'accueil.clubs.pays', group: 'Accueil', title: 'Choisir son club, dans un monde de quatre pays', base: 'monde', state: (g) => (addAbroad(g), { screen: 'club' }) },
  {
    id: 'accueil.editeur', group: 'Accueil', title: 'Modifier le monde avant de choisir son club', base: 'monde',
    state: (g) => (addAbroad(g), { screen: 'club' }),
    act: async (t) => t.click('Modifier ce monde'),
  },
  { id: 'design', group: 'Accueil', title: 'Le système de design : toutes les briques', base: 'petit', state: () => ({ screen: 'club' }), board: 'design', view: 'page' },

  on('Club', 'club', 'Club : petit club, mi-saison', 'petit', 'club'),
  // Le moment d'après-match : la carte de récompense s'ouvre en grand par-dessus l'écran du club.
  { id: 'club.recompense', group: 'Club', title: 'Club : la récompense d’après-match, en grand', base: 'petit', view: 'ecran', state: () => ({ screen: 'club', momentLater: null }) },
  // Une conférence de presse avant le derby (voir core/press.ts) : la première question répondue, la seconde en attente.
  {
    id: 'club.presse', group: 'Club', title: 'Club : une conférence de presse avant le derby', base: 'petit',
    state: (g) => {
      const uf = nextUserMatch(g)!;
      g.rivalId = uf.side === 0 ? uf.fixture.away : uf.fixture.home;
      g.rewards = null;
      g.story = null;
      const slump = [...squadOf(g, g.userClubId)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      slump.form = [-1.5, -1.2, -1];
      g.press = makePress(g);
      answerPress(g, 0, 1);
      return { screen: 'club', momentLater: null };
    },
    view: 'ecran',
  },
  {
    // La récompense d'après-match choisie : l'accueil montre le prochain match.
    id: 'club.aujourdhui', group: 'Club', title: "Club : aujourd'hui, le prochain match", base: 'petit',
    state: (g) => {
      g.rewards = null;
      g.story = null;
      return { screen: 'club' };
    },
  },
  // Le dernier jour du mercato d'hiver, à 17 h : l'offre panique, la bonne affaire, le fil « Officiel ».
  {
    id: 'club.mercato.dernier-jour', group: 'Club', title: 'Club : le dernier jour du mercato, à 17 h', base: 'petit',
    state: (g) => {
      completeRound(g);
      g.rewards = null;
      g.story = null;
      g.press = null;
      advanceDeadline(g);
      advanceDeadline(g);
      return { screen: 'club', momentLater: null };
    },
    view: 'ecran',
  },
  // La trêve internationale d'un club de Division 1 : les convocations, puis le retour.
  {
    id: 'club.treve-internationale', group: 'Club', title: 'Club : la trêve internationale, les convoqués', base: 'grand',
    state: (g) => {
      while (g.round < INTL_AT[1]) completeRound(g);
      g.rewards = null;
      g.story = null;
      g.press = null;
      return { screen: 'club' };
    },
  },
  {
    id: 'club.treve-internationale.retour', group: 'Club', title: 'Club : le retour de trêve internationale', base: 'grand',
    state: (g) => {
      while (g.round < INTL_AT[1]) completeRound(g);
      g.rewards = null;
      g.story = null;
      g.press = null;
      playIntl(g);
      return { screen: 'club' };
    },
  },
  // Le prochain match est un derby régional (voir core/derby.ts) : le bandeau, aux couleurs des deux clubs, et le bilan.
  {
    id: 'club.derby', group: 'Club', title: 'Club : le prochain match est un derby régional', base: 'petit',
    state: (g) => {
      const next = (): number => {
        const uf = nextUserMatch(g)!;
        return uf.side === 0 ? uf.fixture.away : uf.fixture.home;
      };
      while (!neighbours(g, g.userClubId, next())) completeRound(g);
      g.rewards = null;
      g.story = null;
      g.press = null;
      return { screen: 'club' };
    },
  },
  // Les promesses (voir core/promises.ts) : une place de titulaire en bonne voie, une autre en danger, du temps de jeu,
  // et un joueur trahi qui veut partir.
  {
    id: 'club.promesses', group: 'Club', title: 'Club : les promesses faites aux joueurs', base: 'petit',
    state: (g) => {
      const cadres = new Set(cadresOf(g).map((c) => c.p.id));
      const [a, b, c, d] = [...userSquad(g)].filter((p) => !cadres.has(p.id) && p.pos !== 'G').sort((x, y) => ovr(y) - ovr(x) || x.id - y.id);
      for (const p of [a, b, c, d]) delete p.out;
      promiseStarter(g, a.id);
      a.promiseXi!.log = [true, false, true];
      promiseStarter(g, b.id);
      b.promiseXi!.log = [false, true, false];
      promiseTime(g, c.id);
      c.apps = c.promise!.from! + 1;
      Object.assign(d, { wantsOut: true, betrayed: g.season * 100 + g.round - 1, morale: 22 });
      g.rewards = null;
      g.story = null;
      g.press = null;
      return { screen: 'club' };
    },
  },
  // Le président (voir core/president.ts) convoque l'entraîneur après trois défaites de suite : son visage fâché, la
  // forme du club, trois réponses.
  {
    id: 'club.president.crise', group: 'Club', title: 'Club : le président convoque l’entraîneur après trois défaites', base: 'petit',
    state: (g) => {
      const me = g.userClubId;
      for (let r = g.round - 3; r < g.round; r++) {
        const f = g.fixtures[g.clubs[me].division].find((x) => x.round === r && (x.home === me || x.away === me))!;
        [f.hg, f.ag] = f.home === me ? [0, 2] : [2, 0];
      }
      g.board = { ...(g.board ?? {}), trust: 38 };
      g.meeting = null;
      g.meetingLog = [];
      presidentAfterRound(g);
      g.rewards = null;
      g.story = null;
      g.press = null;
      return { screen: 'club', momentLater: null };
    },
    view: 'ecran',
  },
  // Un des trois meilleurs joueurs n'a plus qu'un an de contrat : le président veut qu'on le prolonge.
  {
    id: 'club.president.contrat', group: 'Club', title: 'Club : le président s’inquiète d’un contrat qui finit', base: 'petit',
    state: (g) => {
      presidentContract(g);
      return { screen: 'club', momentLater: null };
    },
    view: 'ecran',
  },
  // Les comptes dans le rouge à la reprise : le président veut baisser le budget de salaires.
  {
    id: 'club.president.budget', group: 'Club', title: 'Club : à la reprise, le président veut baisser le budget', base: 'reprise',
    state: (g) => {
      g.meeting = null;
      openBudgetMeeting(g, true);
      return { screen: 'club', momentLater: null };
    },
    view: 'ecran',
  },
  on('Club', 'club.grand', 'Club : club de Division 1', 'grand', 'club'),
  on('Club', 'club.reprise', 'Club : début de la saison 2', 'reprise', 'club'),
  // Le stage de présaison, au bord de la mer, deux séances jouées dont un amical contre un grand club : le score.
  {
    id: 'club.stage', group: 'Club', title: 'Club : le stage de présaison, deux séances jouées', base: 'reprise',
    state: (g) => {
      chooseDest(g, 'mer');
      playCampSession(g, 'collectif');
      playCampSession(g, 'amical', 'grand');
      // L'imprévu tombé après la 2e séance, tranché : son rappel au-dessus des tuiles.
      resolveCampEvent(g, 0);
      return { screen: 'club' };
    },
  },
  // L'imprévu après la 2e séance : la carte et ses deux choix (la chanson du nouveau, pour une image stable).
  {
    id: 'club.stage.imprevu', group: 'Club', title: 'Club : un imprévu pendant le stage', base: 'reprise',
    state: (g) => {
      chooseDest(g, 'mer');
      playCampSession(g, 'collectif');
      playCampSession(g, 'technique');
      const ev = g.camp!.event!;
      ev.key = 'chanson';
      ev.who = [...userSquad(g)].sort((a, b) => a.age - b.age || a.id - b.id)[0].id;
      return { screen: 'club' };
    },
  },
  // Le premier jour, au club : les tests physiques et le bilan médical.
  {
    id: 'club.stage.tests', group: 'Club', title: 'Club : le stage de présaison, les tests du premier jour', base: 'reprise',
    state: (g) => {
      chooseDest(g, 'club');
      runCampTests(g);
      return { screen: 'club' };
    },
  },
  // Cinq séances en altitude : l'adjoint conseille le match amical, ses trois affiches s'affichent.
  {
    id: 'club.stage.amical', group: 'Club', title: 'Club : le stage en altitude, les affiches du match amical', base: 'reprise',
    state: (g) => {
      chooseDest(g, 'montagne');
      for (const d of ['collectif', 'repos', 'technique', 'repos', 'defense'] as const) playCampSession(g, d);
      return { screen: 'club' };
    },
  },
  // Le stage de présaison joué jusqu'au bout : les étoiles et le podium.
  {
    id: 'club.stage.fin', group: 'Club', title: 'Club : la fin du stage de présaison, le podium', base: 'reprise',
    state: (g) => {
      for (const d of ['collectif', 'technique', 'collectif', 'repos', 'collectif', 'amical'] as const) playCampSession(g, d);
      return { screen: 'club' };
    },
  },
  on('Club', 'fin-de-saison', 'Bilan de fin de saison', 'fin', 'club'),
  { id: 'messages', group: 'Club', title: 'Messages', base: 'petit', view: 'ecran', state: () => ({ screen: 'club', inboxOpen: true }) },

  // Sur téléphone, une section s'ouvre sur ses tuiles : une par page, avec ce qu'il y a à y voir (voir ui/sections.tsx).
  ...(['squad', 'market', 'staff', 'manage', 'table', 'trophy'] as const).map((screen): Scene => ({
    ...on('Sections', `tuiles.${screen}`, `Les tuiles d’une section : ${screen}`, 'petit', screen),
    only: 'telephone',
  })),
  on('Équipe', 'equipe.compo', 'Équipe › Composition', 'petit', 'squad', 'compo'),
  // Une formation à quatre rangées : le terrain de composition prend sa forme (deux milieux défensifs, trois offensifs).
  { ...on('Équipe', 'equipe.compo.4231', 'Équipe › Composition en 4-2-3-1', 'petit', 'squad', 'compo'), act: (t) => t.click('4-2-3-1') },
  // Une composition sur mesure : un milieu central monté d'un cran (la formation n'est plus une des dix), puis le milieu
  // droit en main : les places libres s'allument, avec le niveau qu'il aurait à chacune.
  {
    ...on('Équipe', 'equipe.compo.libre', 'Équipe › Composition sur mesure, un joueur en main', 'petit', 'squad', 'compo'),
    act: async (t) => {
      await t.until('.pitch-free .slot');
      const starter = (spot: string): HTMLButtonElement | undefined =>
        [...document.querySelectorAll<HTMLButtonElement>('.pitch-band .ds-pc-chip')].find((c) => c.querySelector('.ds-pc-spot')?.textContent === spot);
      starter('MC')?.click();
      await t.until('.slot.is-open');
      document.querySelector<HTMLButtonElement>('.slot[data-slot^="MOC:"]')?.click();
      await t.until('.pitch-band .ds-pc-chip[title="Milieu offensif"], .pitch-band .ds-pc-chip[title*="milieu offensif"]');
      starter('MD')?.click();
      await t.until('.slot.is-open');
    },
  },
  // Un 5-3-2 sans rôle choisi : ses latéraux jouent en pistons, et la carte des rôles le dit (sur téléphone, on ouvre son
  // volet ; sur ordinateur, on la fait venir à l'écran).
  {
    ...on('Équipe', 'equipe.compo.532', 'Équipe › Composition en 5-3-2, ses pistons', 'petit', 'squad', 'compo'),
    act: async (t) => {
      await t.click('5-3-2');
      const card = document.querySelector<HTMLElement>('.roles-card');
      const fold = card?.querySelector<HTMLDetailsElement>('details.ds-fold');
      if (fold) fold.open = true;
      else card?.scrollIntoView({ block: 'end' });
    },
  },
  // Des rôles choisis (le latéral gauche monte, un avant-centre prend la profondeur) et la fiche d'un joueur avec ses
  // consignes (tirer plus souvent, passes risquées).
  {
    id: 'equipe.roles', group: 'Équipe', title: 'Équipe › Composition, des rôles choisis', base: 'petit',
    state: (g) => {
      const club = g.clubs[g.userClubId];
      club.tactic = withRole(withRole(club.tactic, 1, 'lat_off'), 9, 'profondeur');
      return { screen: 'squad', sub: { squad: 'compo' } };
    },
  },
  {
    id: 'fiche-joueur.consignes', group: 'Équipe', title: 'Fiche d’un joueur, avec ses consignes', base: 'petit', view: 'ecran',
    state: (g) => {
      const club = g.clubs[g.userClubId];
      // Le meilleur attaquant de l'effectif (la composition enregistrée peut être vide : elle est alors automatique).
      const forward = [...squadOf(g, g.userClubId)].filter((p) => p.pos === 'A').sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      club.tactic = withOrder(withOrder(club.tactic, forward.id, 'shoot', 1), forward.id, 'pass', 1);
      return { screen: 'squad', sub: { squad: 'compo' }, sheet: forward.id };
    },
  },
  on('Équipe', 'equipe.consignes', 'Équipe › Consignes', 'petit', 'squad', 'consignes'),
  // Le vestiaire après quelques semaines : une arrivée, une bagarre sanctionnée, un cadre mécontent.
  {
    id: 'equipe.vestiaire', group: 'Équipe', title: 'Équipe › Vestiaire', base: 'petit',
    state: (g) => {
      shiftCohesion(g, 6, 'Les résultats et l’humeur des cadres');
      shiftCohesion(g, -2, 'Arrivée d’un renfort');
      shiftCohesion(g, 3, 'Bagarre sanctionnée');
      cadresOf(g)[2].p.morale = 30;
      return { screen: 'squad', sub: { squad: 'vestiaire' } };
    },
  },
  // L'onglet des coups de pied arrêtés, réglages par défaut : six dans la surface, défense en zone, deux devant.
  on('Équipe', 'equipe.arretes', 'Équipe › Coups de pied arrêtés', 'petit', 'squad', 'arretes'),
  // Des coups de pied arrêtés réglés : le meilleur joueur aux penalties, un milieu aux corners, une combinaison au
  // premier poteau ; montée massive, défense individuelle, un seul devant, coups francs centrés.
  {
    id: 'equipe.coups-de-pied', group: 'Équipe', title: 'Équipe › Coups de pied arrêtés réglés', base: 'petit',
    state: (g) => {
      const club = g.clubs[g.userClubId];
      const squad = [...squadOf(g, g.userClubId)].filter((p) => p.pos !== 'G').sort((a, b) => ovr(b) - ovr(a) || a.id - b.id);
      const mid = squad.find((p) => p.pos === 'M') ?? squad[1];
      let t = withCornerAim(withTaker(withTaker(club.tactic, 'penalty', squad[0].id), 'corner', mid.id), 'near');
      t = withPlan(withPlan(withPlan(withPlan(t, 'up', 'massif'), 'defend', 'homme'), 'stay', 1), 'wide', 'centre');
      club.tactic = t;
      return { screen: 'squad', sub: { squad: 'arretes' } };
    },
  },
  on('Équipe', 'equipe.contrats', 'Équipe › Contrats', 'petit', 'squad', 'contrats'),
  on('Équipe', 'equipe.progression', 'Équipe › Progression', 'petit', 'squad', 'progression'),
  on('Équipe', 'equipe.entrainement', 'Équipe › Entraînement', 'grand', 'squad', 'entrainement'),
  // Un programme chargé : de la finition, l'adversaire étudié, du physique (charge 4, intense).
  {
    id: 'equipe.entrainement.programme', group: 'Équipe', title: 'Équipe › Entraînement, un programme de la semaine', base: 'petit',
    state: (g) => {
      setSession(g, 0, 'finition');
      setSession(g, 1, 'adversaire');
      setSession(g, 2, 'physique');
      return { screen: 'squad', sub: { squad: 'entrainement' } };
    },
  },
  // L'entraînement individuel : l'entraîneur particulier engagé pour le plus jeune, et deux séances particulières.
  {
    id: 'equipe.entrainement.individuel', group: 'Équipe', title: 'Équipe › Entraînement, deux séances particulières et un entraîneur particulier', base: 'petit',
    state: (g) => {
      const p = soloCandidates(g)[0];
      g.cash = Math.max(g.cash, tutorCost(g) + 100);
      hireTutor(g, p.id);
      playSolo(g, p.id, 'finition');
      playSolo(g, p.id, 'physique');
      return { screen: 'squad', sub: { squad: 'entrainement' } };
    },
  },
  on('Équipe', 'equipe.capacites', 'Équipe › Capacités', 'petit', 'squad', 'capacites'),
  // Trois élèves au travail (un adjoint solide ouvre les trois places) : un débutant, un en bronze, un en argent ; et un
  // joueur qui maîtrise déjà une capacité apprise.
  {
    id: 'equipe.capacites.eleves', group: 'Équipe', title: 'Équipe › Capacités, trois élèves', base: 'petit',
    state: (g) => {
      g.staff.members = g.staff.members.filter((m) => m.role !== 'adjoint');
      addMember(g, 'adjoint', 5, 3);
      const free = [...squadOf(g, g.userClubId)].filter((p) => p.pos !== 'G' && !abilityOf(p)).sort((a, b) => a.id - b.id);
      const keys = free.slice(0, 4).map((p) => learnable(p)[0]);
      free[0].study = { key: keys[0], pts: 30 };
      free[1].learned = { [keys[1]]: 1 };
      free[1].study = { key: keys[1], pts: 90 };
      free[2].learned = { [keys[2]]: 2 };
      free[2].study = { key: keys[2], pts: 120 };
      free[3].learned = { [keys[3]]: 3 };
      return { screen: 'squad', sub: { squad: 'capacites' } };
    },
  },
  {
    id: 'fiche-joueur', group: 'Équipe', title: 'Fiche du meilleur joueur', base: 'petit', view: 'ecran',
    state: (g) => ({ screen: 'squad', sub: { squad: 'compo' }, sheet: best(g) }),
  },
  // Un attaquant qui a fait de la finition pendant des semaines : ses notes détaillées gardent la trace de l'entraînement.
  {
    id: 'fiche-joueur.entrainement', group: 'Équipe', title: 'Fiche d’un joueur spécialisé à l’entraînement', base: 'petit', view: 'ecran',
    state: (g) => {
      const forward = [...squadOf(g, g.userClubId)].filter((p) => p.pos === 'A').sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      forward.drill = { fin: 3, tet: 1, pas: -2, dri: -1, cen: -1, vit: 1, end: -1 };
      return { screen: 'squad', sub: { squad: 'compo' }, sheet: forward.id };
    },
  },

  {
    id: 'portraits', group: 'Équipe', title: 'Les portraits de trois clubs', base: 'petit',
    state: () => ({ screen: 'squad' }),
    // Le club du joueur, et les deux premiers clubs de la Division 1.
    wall: (g) => [g.userClubId, ...g.clubs.filter((c) => c.division === 0).slice(0, 2).map((c) => c.id)],
  },

  on('Marché', 'marche.acheter', 'Marché › Acheter', 'petit', 'market', 'acheter'),
  on('Marché', 'marche.libres', 'Marché › Joueurs libres', 'petit', 'market', 'libres'),
  on('Marché', 'marche.vendre', 'Marché › Vendre', 'petit', 'market', 'vendre'),
  on('Marché', 'marche.echanges', 'Marché › Échanges', 'petit', 'market', 'echanges'),
  on('Marché', 'marche.prets', 'Marché › Prêts', 'petit', 'market', 'prets'),
  on('Marché', 'marche.scout', 'Marché › Scout', 'grand', 'market', 'scout'),
  on('Marché', 'marche.mercato', 'Marché › Mercato', 'petit', 'market', 'mercato'),
  {
    id: 'negociation', group: 'Marché', title: "Négociation d'un achat", base: 'petit', view: 'ecran',
    state: () => ({ screen: 'market', sub: { market: 'acheter' }, buyHaggle: { source: 'market', index: 0 } }),
  },
  {
    id: 'proposer-vente', group: 'Marché', title: 'Proposer un joueur à un club', base: 'petit', view: 'ecran',
    state: (g) => ({ screen: 'market', sub: { market: 'vendre' }, saleTarget: weakest(g) }),
  },

  on('Gestion', 'gestion.direction', 'Gestion › Direction', 'grand', 'manage', 'direction'),
  on('Gestion', 'gestion.finances', 'Gestion › Finances', 'grand', 'manage', 'finances'),
  on('Gestion', 'gestion.sponsors', 'Gestion › Sponsors', 'grand', 'manage', 'sponsors'),
  {
    // Le contrat maillot est arrivé à son terme : trois offres attendent.
    id: 'gestion.sponsors.offres', group: 'Gestion', title: 'Gestion › Sponsors, des offres à étudier', base: 'petit',
    state: (g) => {
      if (g.sponsors) delete g.sponsors.deals.maillot;
      refreshSponsors(g);
      return { screen: 'manage', sub: { manage: 'sponsors' } };
    },
  },
  on('Gestion', 'gestion.stade', 'Gestion › Stade', 'grand', 'manage', 'stade'),
  // Le fil des supporters après un départ et une arrivée (voir core/feed.ts) : l'annonce « officiel », les réactions.
  {
    id: 'gestion.supporters', group: 'Gestion', title: 'Gestion › Supporters : le fil après un transfert', base: 'petit',
    state: (g) => {
      syncFeed(g);
      const star = [...userSquad(g)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      const buyer = g.clubs.find((c) => c.division === 0)!;
      star.clubId = buyer.id;
      const recruit = [...squadOf(g, g.clubs.find((c) => c.division === 1)!.id)].sort((a, b) => ovr(b) - ovr(a) || a.id - b.id)[0];
      recruit.clubId = g.userClubId;
      syncFeed(g);
      return { screen: 'manage', sub: { manage: 'supporters' } };
    },
  },
  // Gestion › Direction : le président, la réunion à laquelle on vient de répondre, et la prolongation promise.
  {
    id: 'gestion.direction.president', group: 'Gestion', title: 'Gestion › Direction : le président et la promesse faite', base: 'petit',
    state: (g) => {
      presidentContract(g);
      answerMeeting(g, 0);
      return { screen: 'manage', sub: { manage: 'direction' } };
    },
  },
  on('Gestion', 'gestion.finances.petit', 'Gestion › Finances, petit club', 'petit', 'manage', 'finances'),

  on('Staff', 'staff.staff', 'Staff › Le staff', 'grand', 'staff', 'staff'),
  // Les délégations à l'œuvre : l'adjoint, le négociateur (deux joueurs à vendre) et le chef scout (les besoins de l'effectif).
  {
    id: 'staff.delegations', group: 'Staff', title: 'Staff › Délégations', base: 'grand',
    state: (g) => {
      for (const role of ['adjoint', 'negociateur', 'chefscout', 'medecin', 'scout'] as const) if (!holders(g, role).length) addMember(g, role, 3, 2);
      for (const k of ['tactic', 'sales', 'youth', 'press', 'care'] as const) setDelegate(g, k, true);
      // Un scout en mission permanente : il repart tout seul.
      startMission(g, 'es', null, 'pepites', undefined, undefined, true);
      const squad = squadOf(g, g.userClubId).sort((a, b) => ovr(a) - ovr(b));
      for (const p of squad.slice(0, 2)) setForSale(g, p.id, true);
      return { screen: 'staff', sub: { staff: 'delegations' } };
    },
  },
  on('Staff', 'staff.medical', 'Staff › Centre médical', 'grand', 'staff', 'medical'),
  on('Staff', 'staff.formation', 'Staff › Centre de formation', 'grand', 'staff', 'formation'),

  on('Partie', 'partie.sauvegarde', 'Partie › Sauvegarde', 'grand', 'partie', 'sauvegarde'),
  on('Partie', 'partie.identite', 'Partie › Identité', 'grand', 'partie', 'identite'),
  // L'éditeur du monde (voir core/editor.ts) : la liste des clubs, puis un club (ses budgets) et un joueur dans le bac à sable.
  on('Partie', 'partie.editeur', 'Partie › Éditeur', 'petit', 'partie', 'editeur'),
  {
    id: 'partie.editeur.joueur', group: 'Partie', title: 'Partie › Éditeur : un joueur dans le bac à sable', base: 'petit',
    state: () => ({ screen: 'partie', sub: { partie: 'editeur' } }),
    act: async (t) => {
      document.querySelector<HTMLButtonElement>('.editor-clubs button')?.click();
      await t.until('.identity-form');
      document.querySelector<HTMLButtonElement>('button.ds-pc-row[aria-label^="Modifier"]')?.click();
      await t.until('.editor-player');
    },
  },

  on('Compétitions', 'classement.classement', 'Compétitions › Classement', 'petit', 'table', 'classement'),
  on('Compétitions', 'classement.buteurs', 'Compétitions › Buteurs et notes', 'petit', 'table', 'buteurs'),
  // Le classement d'une division d'un autre pays, à mi-saison (ses journées rattrapées d'un résultat calculé).
  {
    id: 'classement.etranger', group: 'Compétitions', title: 'Compétitions › Classement d’une division étrangère', base: 'petit',
    state: (g) => {
      addAbroad(g);
      playAbroadUpTo(g);
      return { screen: 'table', sub: { table: 'classement' } };
    },
    act: async (t) => t.click('Espagne'),
  },
  on('Compétitions', 'classement.stats', 'Compétitions › Statistiques', 'petit', 'table', 'stats'),
  on('Compétitions', 'calendrier.championnat', 'Compétitions › Calendrier', 'petit', 'table', 'calendrier'),
  on('Compétitions', 'calendrier.coupe', 'Compétitions › Coupe', 'petit', 'table', 'coupe'),
  on('Compétitions', 'calendrier.europe', "Compétitions › Coupe d'Europe", 'grand', 'table', 'europe'),

  on('Palmarès', 'palmares.vitrine', 'Palmarès › Vitrine et saisons', 'reprise', 'trophy', 'vitrine'),
  on('Palmarès', 'palmares.trophees', 'Palmarès › Trophées', 'reprise', 'trophy', 'trophees'),
  on('Palmarès', 'palmares.records', 'Palmarès › Records et légendes', 'reprise', 'trophy', 'records'),
  // Les défis entre amis : un défi reçu à jouer, un défi envoyé en attente de réponse, un défi gagné.
  { id: 'palmares.defis', group: 'Palmarès', title: 'Palmarès › Défis entre amis', base: 'petit', state: (g) => withChallenges(g, null) },
  { id: 'palmares.defis.recu', group: 'Palmarès', title: 'Palmarès › Défis entre amis, un défi reçu', base: 'petit', state: (g) => withChallenges(g, { kind: 'defi', id: 'recu' }) },

  {
    id: 'match.avant', group: 'Match', title: 'Match : les deux onze, avant le coup d’envoi', base: 'petit',
    state: () => MATCH,
    act: async (t) => t.until('.tunnel'),
  },
  {
    id: 'match.terrain', group: 'Match', title: 'Match : sur le terrain, avant le coup d’envoi', base: 'petit',
    state: () => MATCH,
    act: async (t) => {
      await t.until('.tunnel');
      await t.click('Entrer sur le terrain');
    },
  },
  {
    // Le même instant dans un grand stade (deux étages, coins fermés) : un banc d'essai figé pour la 3D, sur un
    // téléphone surtout (« 3D large » puis « Tester l'image », avec « &ips » dans l'adresse).
    id: 'match.terrain.grand', group: 'Match', title: 'Match : sur le terrain d’un grand stade, avant le coup d’envoi', base: 'grand',
    state: () => MATCH,
    act: async (t) => {
      await t.until('.tunnel');
      await t.click('Entrer sur le terrain');
    },
  },
  {
    id: 'match.fin', group: 'Match', title: 'Match : au coup de sifflet final', base: 'petit',
    state: () => MATCH,
    act: async (t) => {
      await t.until('.tunnel');
      await t.click('Entrer sur le terrain');
      // La causerie d'avant-match : ne rien dire, pour aller vite.
      await t.click('Ne rien dire');
      await t.click('Aller au coup de sifflet final');
      await t.see('Voir le résumé');
    },
  },
  // L'analyse d'un match joué par le noyau (lui seul dit les passes, la chaleur et les distances) : ses chiffres, puis
  // son réseau de passes.
  ...(['Chiffres', 'Passes'] as const).map((tab): Scene => ({
    id: tab === 'Chiffres' ? 'match.analyse' : 'match.analyse.passes',
    group: 'Match',
    title: `Match : l'analyse, ${tab === 'Chiffres' ? 'les chiffres des deux équipes' : 'le réseau de passes'}`,
    base: 'petit',
    heavy: true,
    state: () => ({ ...MATCH, engine: 'spatial' }),
    act: async (t) => {
      await t.until('.tunnel');
      await t.click('Entrer sur le terrain');
      await t.click('Ne rien dire');
      await t.click('Aller au coup de sifflet final');
      // Le noyau joue tout le match d'un coup : sans carte graphique, cela peut prendre plus que l'attente habituelle.
      await t.see('Analyse du match', 90_000);
      await t.click('Analyse du match');
      if (tab !== 'Chiffres') await t.click(tab);
      await t.until('.screen-analysis');
    },
  })),

  sheet('allures', 'Mouvement : les allures, de la marche au sprint'),
  sheet('appuis', 'Mouvement : pas chassés et recul, face au jeu'),
  sheet('balle', 'Mouvement : la conduite de balle'),
  sheet('duels', 'Mouvement : les duels'),
  sheet('virages', 'Mouvement : les changements de direction'),
  sheet('placements', 'Mouvement : les déplacements face au jeu'),
  sheet('gestes', 'Mouvement : les gestes captés du joueur de champ'),
  sheet('gardien', 'Mouvement : les gestes captés du gardien'),
  sheet('arrets', 'Mouvement : le gardien face à un tir'),
];

export const sceneById = (id: string): Scene | undefined => SCENES.find((s) => s.id === id);
