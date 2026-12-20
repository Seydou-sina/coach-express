// Fichier de sauvegarde : le format partagé par le jeu (export, import) et par tools/save-report.ts.
// Aucun accès au navigateur ici : on ne fait que fabriquer et relire le contenu du fichier.

import { emptyCup } from './cup';
import { emptyEuro } from './euro';
import { makeObjectives } from './objectives';
import { initCareer } from './economy';
import { initHooks, winterStory } from './hooks';
import { CAMP_EVENTS } from './campEvents';
import { tell } from './inbox';
import { round1 } from './util';
import { scale } from './values';
import type { Game, Scouting, Staff } from './types';
import { COUNTRIES } from './scout';
import { LEGACY_RECRUIT_LEVEL, staffFromLevels } from './staff';
import { emptyScouting, emptyStaff } from './world';
import { refreshSponsors } from './sponsors';
import { initContracts } from './contracts';
import { initClubCash, initFreeAgents } from './mercato';
import { initStatures, refitStatures } from './rivals';
import { hashSeed, makeRng, rint } from './rng';

/** Version actuelle de la sauvegarde. À augmenter, avec une étape dans migrate(), dès que Game change. */
export const SAVE_VERSION = 19;
export const SAVE_APP = 'coach-express';

export interface SaveState {
  game: Game | null;
  sound?: boolean;
}

export interface SaveFile {
  app: typeof SAVE_APP;
  version: number;
  exportedAt: string;
  state: SaveState;
}

/** Un fichier qui n'est pas une sauvegarde lisible. Le message s'adresse au joueur. */
export class SaveError extends Error {}

/** Le staff d'avant la version 14 : un niveau de 0 (poste vacant) à 3 par poste. */
type OldStaff = Partial<Record<'adjoint' | 'recruteur' | 'kine' | 'scout', number>>;
/** Les scouts d'avant la version 14 : la connaissance des pays appartenait au club. */
type OldScouting = Scouting & { knowledge?: Record<string, number> };

/** Complète une sauvegarde faite avec une ancienne version du jeu. */
export function migrate(state: unknown, version: number): unknown {
  const s = state as { game?: Game | null };
  if (version < 2 && s?.game) {
    // Sauvegarde d'avant la caisse, le marché et les bâtiments.
    const g = s.game;
    g.market = [];
    g.youth = [];
    g.offer = null;
    g.report = null;
    g.notice = null;
    g.cash = 0;
    g.buildings = { stade: 1, entrainement: 1, formation: 1, medical: 1, recrutement: 1 };
    if (g.userClubId >= 0) initCareer(g, g.userClubId);
  }
  if (version < 3 && s?.game) {
    // Sauvegarde d'avant le rival, les supporters, les récompenses et les trophées.
    initHooks(s.game);
  }
  if (version < 4 && s?.game) {
    // Sauvegarde d'avant la coupe et le staff : la coupe commencera à la saison suivante.
    const g = s.game;
    g.cup = emptyCup();
    g.cupWins = [];
    (g as unknown as { staff: OldStaff }).staff = { adjoint: 0, recruteur: 0, kine: 0, scout: 0 };
  }
  if (version < 5 && s?.game) {
    // Sauvegarde d'avant la Coupe d'Europe et les objectifs : la direction fixe tout de suite ceux de la saison en cours.
    // La Coupe d'Europe commencera à la saison suivante, si le club finit dans les 2 premiers de Division 1.
    const g = s.game;
    g.euro = emptyEuro();
    g.euroWins = [];
    g.objectives = g.userClubId >= 0 ? makeObjectives(g) : [];
  }
  if (version < 6 && s?.game) {
    // Sauvegarde d'avant les changements de club : toutes les saisons passées l'ont été avec le club actuel.
    const g = s.game;
    const name = g.userClubId >= 0 ? g.clubs[g.userClubId].name : undefined;
    for (const h of g.history) h.club ??= name;
    g.recent ??= [];
  }
  if (version < 7 && s?.game) {
    // Sauvegarde d'avant le centre médical : il part du niveau 1.
    const g = s.game;
    g.buildings.medical ??= 1;
    g.careUsed ??= 0;
  }
  if (version < 8 && s?.game) {
    // Sauvegarde d'avant le scout : le poste est vacant, sans mission ni rapport.
    const g = s.game;
    if (g.staff && !Array.isArray(g.staff.members)) (g.staff as unknown as OldStaff).scout ??= 0;
    g.scouting ??= emptyScouting();
  }
  if (version < 9 && s?.game) {
    // Sauvegarde d'avant les contrats : chaque joueur du club reçoit un contrat de 1 à 4 saisons, à son salaire actuel.
    const g = s.game;
    if (g.userClubId >= 0 && g.players.some((p) => p.clubId === g.userClubId && p.contract === undefined)) initContracts(g);
  }
  if (version < 10 && s?.game) {
    // Sauvegarde d'avant le marché vivant : quelques joueurs libres, un journal vide.
    const g = s.game;
    g.mercato ??= [];
    if (!g.free) {
      if (g.userClubId >= 0) initFreeAgents(g);
      else g.free = [];
    }
  }
  if (version < 11 && s?.game) {
    // Sauvegarde d'avant les caisses des clubs de l'ordinateur : chacun reçoit la sienne.
    const g = s.game;
    if (g.userClubId >= 0 && g.clubs.every((c) => c.cash === undefined)) initClubCash(g);
  }
  if (version < 12 && s?.game) {
    // Sauvegarde d'avant les salaires des clubs rivaux : contrats de leurs joueurs, et taille de chaque club.
    const g = s.game;
    if (g.userClubId >= 0) initStatures(g, makeRng(hashSeed(g.seed, g.season, 7171)));
  }
  if (version < 13 && s?.game) {
    // Sauvegarde d'avant le Mali (et tout pays ajouté au scout) : le scout le connaît à peine.
    const g = s.game;
    const known = (g.scouting as OldScouting | undefined)?.knowledge;
    if (known) {
      const rng = makeRng(hashSeed(g.seed, g.season, 6262));
      for (const c of COUNTRIES) if (known[c.id] === undefined) known[c.id] = rint(rng, 5, 20);
    }
  }
  if (version < 14 && s?.game) {
    // Sauvegarde d'avant le staff en personnes : chaque ancien niveau (0 à 3) devient les personnes équivalentes, et la
    // connaissance des pays, jusque-là celle du club, passe au chef scout.
    const g = s.game;
    const old = g.staff as unknown as OldStaff | Staff | undefined;
    if (!old || !Array.isArray((old as Staff).members)) {
      const scouting = (g.scouting ??= emptyScouting()) as OldScouting;
      if (g.userClubId >= 0) staffFromLevels(g, (old ?? {}) as OldStaff, scouting.knowledge);
      else g.staff = emptyStaff();
      delete scouting.knowledge;
    }
  }
  if (version < 15 && s?.game) {
    // Sauvegarde d'avant les contrats de sponsoring : le sponsor de toujours devient un contrat sans engagement, au même
    // montant, et les premières offres arrivent.
    const g = s.game;
    if (g.userClubId >= 0 && !g.sponsors) refreshSponsors(g);
  }
  if (version < 16 && s?.game) {
    // Sauvegarde d'avant le dévoilement progressif : une partie déjà commencée garde tous ses écrans ouverts.
    const g = s.game;
    if (g.userClubId >= 0) g.unlockAll = true;
  }
  if (version < 17 && s?.game) {
    // Sauvegarde d'avant le centre de recrutement : il prend le niveau qui ouvre autant de postes que la division
    // en ouvrait (5 en Division 1, 3 en D2, 2 en D3, 1 en D4).
    const g = s.game;
    const div = g.userClubId >= 0 ? g.clubs[g.userClubId]?.division ?? 3 : 3;
    g.buildings.recrutement ??= LEGACY_RECRUIT_LEVEL[div] ?? 1;
  }
  if (version < 18 && s?.game) {
    // Sauvegarde d'avant les vrais comptes des clubs de l'ordinateur (voir rivals.ts) : la taille de chaque club est
    // recalculée pour que son budget paie son effectif d'aujourd'hui (sinon, la moitié des clubs devraient vendre dès la
    // reprise), et sa caisse du jour devient celle du début de sa saison.
    const g = s.game;
    if (g.userClubId >= 0) refitStatures(g);
  }
  if (version < 19 && s?.game) {
    // Sauvegarde d'avant le stage unique : plus de joueurs à l'essai (ceux qui l'étaient repartent, et l'imprévu qui les
    // concernait disparaît), plus de stage de la trêve (celui en cours s'arrête, et son prix est remboursé) ; la trêve
    // hivernale qui attend une réponse ne propose plus que le tournoi ou le repos.
    const g = s.game;
    const camp = g.camp as (NonNullable<Game['camp']> & { kind: string; trials?: unknown }) | null | undefined;
    if (camp) {
      delete camp.trials;
      const known = (e: { key: string }): boolean => e.key in CAMP_EVENTS;
      if (camp.event && !known(camp.event)) delete camp.event;
      if (camp.lastEvent && !known(camp.lastEvent)) delete camp.lastEvent;
      if (camp.events) camp.events = camp.events.filter(known);
      if (camp.kind !== 'presaison') {
        g.camp = null;
        g.cash = round1(g.cash + Math.round(8 * scale(g)));
        tell(g, 'Le stage de la trêve n’existe plus : le tien s’arrête là, et son prix t’est remboursé.');
      }
    }
    if (g.story?.id === 'winter') g.story = winterStory(g);
    g.version = 19;
  }
  return s;
}

export function toSaveFile(state: SaveState, now = new Date()): SaveFile {
  return { app: SAVE_APP, version: SAVE_VERSION, exportedAt: now.toISOString(), state };
}

/** Nom de fichier lisible : club, saison et journée. */
export function saveFileName(game: Game | null): string {
  if (!game || game.userClubId < 0) return `${SAVE_APP}.json`;
  const club = game.clubs[game.userClubId].name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `${SAVE_APP}-${club}-saison${game.season}-journee${Math.min(game.round + 1, 18)}.json`;
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function looksLikeGame(g: unknown): g is Game {
  return (
    isObject(g) &&
    Array.isArray(g.clubs) &&
    g.clubs.length > 0 &&
    Array.isArray(g.players) &&
    Array.isArray(g.fixtures) &&
    typeof g.season === 'number' &&
    typeof g.round === 'number' &&
    typeof g.userClubId === 'number'
  );
}

/**
 * Relit un fichier de sauvegarde et le met à niveau.
 * Accepte aussi le contenu brut du stockage du navigateur ({ state, version }), au même format.
 */
export function readSaveFile(text: string): { game: Game; sound: boolean; version: number } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError("Ce fichier n'est pas une sauvegarde de Coach Express. Choisis le fichier .json créé par le bouton « Exporter la sauvegarde ».");
  }
  if (!isObject(data) || !isObject(data.state) || (data.app !== undefined && data.app !== SAVE_APP)) {
    throw new SaveError("Ce fichier n'est pas une sauvegarde de Coach Express. Choisis le fichier .json créé par le bouton « Exporter la sauvegarde ».");
  }
  const version = typeof data.version === 'number' ? data.version : 1;
  if (version > SAVE_VERSION) {
    throw new SaveError('Cette sauvegarde vient d’une version plus récente du jeu. Mets le jeu à jour, puis réessaie.');
  }
  if (data.state.game === null || data.state.game === undefined) {
    throw new SaveError('Cette sauvegarde ne contient pas de carrière en cours. Exporte-la après avoir choisi ton club.');
  }
  if (!looksLikeGame(data.state.game)) {
    throw new SaveError('Cette sauvegarde est incomplète ou abîmée : elle ne peut pas être reprise.');
  }
  const state = migrate(structuredClone(data.state), version) as SaveState;
  if (!looksLikeGame(state.game)) {
    throw new SaveError('Cette sauvegarde est incomplète ou abîmée : elle ne peut pas être reprise.');
  }
  return { game: state.game, sound: state.sound !== false, version };
}
