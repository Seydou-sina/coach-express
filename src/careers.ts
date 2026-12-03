// Mes carrières : les carrières mises de côté, chacune dans son propre emplacement du navigateur.
// La carrière en cours reste dans la sauvegarde habituelle ; les autres attendent ici qu'on les reprenne.
// Chaque emplacement contient un fichier de sauvegarde complet : une vieille carrière se met à jour à la reprise.
//
// Les emplacements sont dans IndexedDB, le grand stockage du navigateur (des centaines de Mo) : avec un monde plus grand
// (plusieurs pays), une partie pèse près de 1 Mo, et huit carrières de côté ne tiendraient plus dans le stockage local
// (environ 5 Mo pour tout le site). La liste des carrières, elle, reste dans le stockage local : petite, elle se lit
// tout de suite. Sans IndexedDB (un navigateur ancien, des tests), les emplacements vont dans le stockage local. Une
// carrière rangée avant ce changement est relue à son ancienne place, puis déplacée à la prochaine sauvegarde.

import { leagueName } from './core/countries';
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
  /** Le nom de sa division (celui que lui a peut-être donné l'éditeur). Absent dans une carrière rangée avant l'éditeur. */
  league?: string;
  /** Retouchée dans le bac à sable de l'éditeur : « monde modifié » (voir editor.ts). */
  edited?: boolean;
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

/** Un emplacement de carrière : lire, écrire, effacer (le texte d'un fichier de sauvegarde). */
interface Slots {
  get(id: string): Promise<string | null>;
  set(id: string, text: string): Promise<void>;
  del(id: string): Promise<void>;
}

const DB = 'coach-express';
const TABLE = 'carrieres';
let opening: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(TABLE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = null;
      reject(req.error ?? new Error('IndexedDB indisponible'));
    };
  }));
}

function run<T>(mode: IDBTransactionMode, act: (t: IDBObjectStore) => IDBRequest): Promise<T> {
  return database().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(TABLE, mode);
        const req = act(tx.objectStore(TABLE));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
      }),
  );
}

const idbSlots: Slots = {
  get: async (id) => ((await run<string | undefined>('readonly', (t) => t.get(id))) ?? null),
  set: async (id, text) => void (await run('readwrite', (t) => t.put(text, id))),
  del: async (id) => void (await run('readwrite', (t) => t.delete(id))),
};

const localSlots: Slots = {
  get: async (id) => storage()?.getItem(slotKey(id)) ?? null,
  set: async (id, text) => {
    const s = storage();
    if (!s) throw new Error('Ce navigateur ne permet pas de garder plusieurs carrières.');
    s.setItem(slotKey(id), text);
  },
  del: async (id) => storage()?.removeItem(slotKey(id)),
};

const slots = (): Slots => (typeof indexedDB === 'undefined' ? localSlots : idbSlots);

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
    league: leagueName(g, club.division),
    ...(g.edited ? { edited: true } : {}),
  };
}

/**
 * Met une carrière de côté. Lève une erreur lisible si la place manque (trop de carrières, ou navigateur plein).
 */
export async function storeCareer(id: string, g: Game, sound: boolean): Promise<void> {
  const list = listCareers().filter((c) => c.id !== id);
  if (list.length >= CAREERS_MAX) {
    throw new Error(`Tu as déjà ${CAREERS_MAX} carrières de côté : supprimes-en une avant d'en ranger une autre.`);
  }
  if (!storage()) throw new Error('Ce navigateur ne permet pas de garder plusieurs carrières.');
  const text = JSON.stringify(toSaveFile({ game: g, sound }));
  try {
    await slots().set(id, text);
  } catch {
    throw new Error("Le navigateur n'a plus de place : supprime une ancienne carrière, ou exporte-la dans un fichier.");
  }
  // Une ancienne copie dans le stockage local (rangée avant IndexedDB) n'a plus lieu d'être.
  if (slots() !== localSlots) storage()?.removeItem(slotKey(id));
  writeIndex([metaOf(id, g), ...list]);
}

/** Reprend une carrière mise de côté (et la retire de la liste : elle devient la carrière en cours). */
export async function takeCareer(id: string): Promise<Game> {
  // Une carrière rangée avant IndexedDB est encore dans le stockage local.
  const raw = (await slots().get(id).catch(() => null)) ?? storage()?.getItem(slotKey(id)) ?? null;
  if (!raw) throw new Error('Cette carrière est introuvable.');
  const { game } = readSaveFile(raw);
  await removeCareer(id);
  return game;
}

export async function removeCareer(id: string): Promise<void> {
  writeIndex(listCareers().filter((c) => c.id !== id));
  storage()?.removeItem(slotKey(id));
  await slots().del(id).catch(() => undefined);
}
