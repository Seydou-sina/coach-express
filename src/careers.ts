// Mes carrières : les carrières mises de côté, chacune dans son propre emplacement du navigateur.
// La carrière en cours reste dans la sauvegarde habituelle ; les autres attendent ici qu'on les reprenne.
// Chaque emplacement contient un fichier de sauvegarde complet : une vieille carrière se met à jour à la reprise.

import { readSaveFile, toSaveFile } from './core/saveFile';
import type { Difficulty, Game } from './core/types';

/** Au plus 8 carrières de côté (en plus de celle en cours). */
export const CAREERS_MAX = 8;
const INDEX_KEY = 'coach-express-carrieres';
const slotKey = (id: string): string => `coach-express-carriere-${id}`;

export interface CareerMeta {
  id: string;
  club: string;
  short: string;
  colors: [string, string];
  division: number;
  season: number;
  round: number;
  difficulty: Difficulty;
  /** Titres de champion et coupes gagnées. */
  titles: number;
  savedAt: string;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** La liste des carrières mises de côté, de la plus récente à la plus ancienne. */
export function listCareers(): CareerMeta[] {
  try {
    const raw = storage()?.getItem(INDEX_KEY);
    const list = raw ? (JSON.parse(raw) as CareerMeta[]) : [];
    return Array.isArray(list) ? list.sort((a, b) => b.savedAt.localeCompare(a.savedAt)) : [];
  } catch {
    return [];
  }
}

function writeIndex(list: CareerMeta[]): void {
  storage()?.setItem(INDEX_KEY, JSON.stringify(list));
}

export const newCareerId = (): string => `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

/** Une carrière vaut la peine d'être gardée dès que le joueur a choisi son club. */
export const isStarted = (g: Game | null): g is Game => !!g && g.userClubId >= 0;

function metaOf(id: string, g: Game): CareerMeta {
  const club = g.clubs[g.userClubId];
  return {
    id,
    club: club.name,
    short: club.short,
    colors: club.colors,
    division: club.division,
    season: g.season,
    round: g.round,
    difficulty: g.difficulty ?? 'normal',
    titles: g.history.filter((h) => h.outcome === 'champion').length + g.cupWins.length + g.euroWins.length,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Met une carrière de côté. Lève une erreur lisible si la place manque (trop de carrières, ou navigateur plein).
 */
export function storeCareer(id: string, g: Game, sound: boolean): void {
  const list = listCareers().filter((c) => c.id !== id);
  if (list.length >= CAREERS_MAX) {
    throw new Error(`Tu as déjà ${CAREERS_MAX} carrières de côté : supprimes-en une avant d'en ranger une autre.`);
  }
  const s = storage();
  if (!s) throw new Error('Ce navigateur ne permet pas de garder plusieurs carrières.');
  try {
    s.setItem(slotKey(id), JSON.stringify(toSaveFile({ game: g, sound })));
  } catch {
    throw new Error("Le navigateur n'a plus de place : supprime une ancienne carrière, ou exporte-la dans un fichier.");
  }
  writeIndex([metaOf(id, g), ...list]);
}

/** Reprend une carrière mise de côté (et la retire de la liste : elle devient la carrière en cours). */
export function takeCareer(id: string): Game {
  const raw = storage()?.getItem(slotKey(id));
  if (!raw) throw new Error('Cette carrière est introuvable.');
  const { game } = readSaveFile(raw);
  removeCareer(id);
  return game;
}

export function removeCareer(id: string): void {
  storage()?.removeItem(slotKey(id));
  writeIndex(listCareers().filter((c) => c.id !== id));
}
