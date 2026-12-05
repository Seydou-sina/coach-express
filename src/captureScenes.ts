// Les scènes du mode capture : chaque écran du jeu, dans un état fixe. Une scène dit de quelle partie elle part
// (toujours la même : même graine, mêmes journées jouées), quel écran et quel sous-onglet ouvrir, et, s'il le faut,
// quels boutons presser une fois l'écran affiché. « npm run captures » les photographie toutes ; on peut aussi en ouvrir
// une à la main en ajoutant « ?capture=<scène> » à l'adresse du jeu (« ?capture= » en donne la liste).
//
// Rien ici ne touche au navigateur à la lecture du fichier : l'outil de captures et les tests le lisent sous Node.

import { addMember, hire, hireRefusal, holders } from './core/staff';
import { setDelegate } from './core/assistant';
import { setForSale } from './core/cellule';
import { completeRound, endSeason, playAbroadUpTo, startCareer } from './core/game';
import { nextUserMatch, squadOf } from './core/league';
import { ovr } from './core/ratings';
import { withOrder, withRole } from './core/roles';
import { withCornerAim, withTaker } from './core/setPieces';
import { answerPress, makePress } from './core/press';
import { cadresOf, shiftCohesion } from './core/dressing';
import { shareTeam } from './core/challenge';
import { identityOf } from './core/identity';
import { offersFor, refreshSponsors, signSponsor, SLOTS } from './core/sponsors';
import { setSession } from './core/training';
import { playCampSession } from './core/camp';
import { answerStory } from './core/hooks';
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
  return g;
}

/** Le début de la saison suivante : les prix, la cérémonie, le nouveau budget. */
export function nextSeason(): Game {
  const g = smallClub(ROUNDS);
  endSeason(g);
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
      return { screen: 'club' };
    },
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
  on('Club', 'club.grand', 'Club : club de Division 1', 'grand', 'club'),
  on('Club', 'club.reprise', 'Club : début de la saison 2', 'reprise', 'club'),
  // Le stage de présaison, deux séances jouées : le compte rendu de la dernière.
  {
    id: 'club.stage', group: 'Club', title: 'Club : le stage de présaison, deux séances jouées', base: 'reprise',
    state: (g) => {
      playCampSession(g, 'collectif');
      playCampSession(g, 'physique');
      return { screen: 'club' };
    },
  },
  // La trêve hivernale : le club part au soleil, le stage commence.
  {
    id: 'club.stage.treve', group: 'Club', title: 'Club : le stage de la trêve, au soleil', base: 'petit',
    state: (g) => {
      g.rewards = null;
      answerStory(g, 'a');
      return { screen: 'club' };
    },
  },
  on('Club', 'fin-de-saison', 'Bilan de fin de saison', 'fin', 'club'),
  { id: 'messages', group: 'Club', title: 'Messages', base: 'petit', view: 'ecran', state: () => ({ screen: 'club', inboxOpen: true }) },

  on('Équipe', 'equipe.compo', 'Équipe › Composition', 'petit', 'squad', 'compo'),
  // Une formation à quatre rangées : le terrain de composition prend sa forme (deux milieux défensifs, trois offensifs).
  { ...on('Équipe', 'equipe.compo.4231', 'Équipe › Composition en 4-2-3-1', 'petit', 'squad', 'compo'), act: (t) => t.click('4-2-3-1') },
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
  // Des coups de pied arrêtés réglés : le meilleur joueur aux penalties, un milieu aux corners, une combinaison au
  // premier poteau.
  {
    id: 'equipe.coups-de-pied', group: 'Équipe', title: 'Équipe › Consignes, des coups de pied arrêtés réglés', base: 'petit',
    state: (g) => {
      const club = g.clubs[g.userClubId];
      const squad = [...squadOf(g, g.userClubId)].filter((p) => p.pos !== 'G').sort((a, b) => ovr(b) - ovr(a) || a.id - b.id);
      const mid = squad.find((p) => p.pos === 'M') ?? squad[1];
      club.tactic = withCornerAim(withTaker(withTaker(club.tactic, 'penalty', squad[0].id), 'corner', mid.id), 'near');
      return { screen: 'squad', sub: { squad: 'consignes' } };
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
  on('Gestion', 'gestion.finances.petit', 'Gestion › Finances, petit club', 'petit', 'manage', 'finances'),

  on('Staff', 'staff.staff', 'Staff › Le staff', 'grand', 'staff', 'staff'),
  // Les délégations à l'œuvre : l'adjoint, le négociateur (deux joueurs à vendre) et le chef scout (les besoins de l'effectif).
  {
    id: 'staff.delegations', group: 'Staff', title: 'Staff › Délégations', base: 'grand',
    state: (g) => {
      for (const role of ['adjoint', 'negociateur', 'chefscout'] as const) if (!holders(g, role).length) addMember(g, role, 3, 2);
      for (const k of ['tactic', 'sales', 'youth'] as const) setDelegate(g, k, true);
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
