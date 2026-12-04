// Les portraits des joueurs : le visage de chacun, dessiné avec le même modèle 3D que sur le terrain (même teint, mêmes
// cheveux, mêmes traits, le maillot de son club). Le joueur qu'on voit sur sa fiche est celui qu'on verra courir.
//
// Un portrait coûte cher la première fois (il faut le modèle 3D et three.js, soit quelques mégaoctets : voir
// portraitStudio.ts, chargé à part) et rien ensuite :
// - les portraits demandés attendent un court instant, pour être dessinés ensemble, quand le navigateur est au repos ;
// - chacun est gardé dans le navigateur (IndexedDB) : à la visite suivante, il s'affiche sans rien recharger ;
// - le modèle n'est chargé que s'il manque un portrait, et jamais si l'appareil demande d'économiser ses données ;
// - en attendant (ou sans 3D), le joueur a une silhouette à ses couleurs (voir Portrait.tsx).
// Rien ici ne touche au jeu : ce n'est que de l'affichage.

import { FACE_TRAITS, type Appearance } from '../core/looks';
import { MAKEHUMAN, modelIndexOf, PLAYER_MODEL_NAME, PLAYER_MODEL_URLS } from './playerChoice';

/** Ce qu'il faut pour dessiner un portrait : l'apparence du joueur et son maillot. */
export interface PortraitAsk {
  look: Appearance;
  shirt: string;
  trim: string;
  /** Le motif du maillot (voir playerModel.ts) ; un gardien porte son maillot uni et ses gants. */
  pattern: number;
  keeper: boolean;
  /** Le joueur en pied, et non en buste (la planche de contrôle) ; avec le brassard de capitaine de cette couleur. */
  full?: boolean;
  armband?: string | null;
}

/** Le côté d'un portrait, en points d'image : deux fois sa plus grande taille à l'écran. Un joueur en pied en a le double. */
const SIZE = 192;
const FULL_SIZE = 384;
/** À changer quand le dessin des portraits change : les anciens, gardés dans le navigateur, ne servent plus. */
const VERSION = 'v9';

export const portraitKey = (a: PortraitAsk): string =>
  [
    // Le joueur à l'essai (voir playerChoice.ts) a ses propres portraits ; ceux du joueur du jeu gardent leur clé.
    MAKEHUMAN ? `${VERSION}-${PLAYER_MODEL_NAME}-${modelIndexOf(a.look)}` : VERSION, a.keeper ? 'g' : 'j', a.shirt, a.trim, a.pattern, a.look.tone, a.look.hair, a.look.style, a.look.beard, ...FACE_TRAITS.map((t) => a.look.face[t]),
    a.look.height, a.look.wide, a.look.bulk, a.look.band ?? '', a.look.sleeves ? 'm' : '', a.full ? 'pied' : '', a.armband ?? '',
  ].join('|');

/** Les portraits prêts (leur image, en adresse « data: »), ceux qu'on attend, et ceux qu'on sait impossibles. */
const ready = new Map<string, string>();
const waiting = new Map<string, PortraitAsk>();
const listeners = new Set<() => void>();
let version = 0;
let busy = false;
let timer: ReturnType<typeof setTimeout> | null = null;
/** La 3D ne marche pas ici (ou l'appareil économise ses données) : on s'en tient aux silhouettes. */
let off = false;

const notify = (): void => {
  version++;
  for (const l of listeners) l();
};

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
/** Change à chaque portrait prêt : de quoi redessiner ceux qui l'attendaient. */
export const portraitVersion = (): number => version;
/** Des portraits sont encore en cours (le mode capture attend qu'il n'y en ait plus). */
export const portraitsBusy = (): boolean => busy || waiting.size > 0;

/** Le portrait, s'il est prêt ; sinon il est mis en attente, et on renvoie null. */
export function portraitOf(ask: PortraitAsk): string | null {
  const key = portraitKey(ask);
  const known = ready.get(key);
  if (known) return known;
  if (off || typeof document === 'undefined') return null;
  if (!waiting.has(key)) {
    waiting.set(key, ask);
    // Un court instant : tous les portraits d'un écran arrivent d'un coup, on les traite ensemble.
    if (!timer && !busy) timer = setTimeout(pump, 120);
  }
  return null;
}

// ---------- Les portraits gardés dans le navigateur ----------

const DB = 'coach-express-portraits';
const STORE = 'images';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readAll(db: IDBDatabase, keys: string[]): Promise<(string | undefined)[]> {
  return new Promise((resolve) => {
    const out: (string | undefined)[] = new Array(keys.length).fill(undefined);
    try {
      const tx = db.transaction(STORE, 'readonly');
      keys.forEach((k, i) => {
        const req = tx.objectStore(STORE).get(k);
        req.onsuccess = () => {
          if (typeof req.result === 'string') out[i] = req.result;
        };
      });
      tx.oncomplete = () => resolve(out);
      tx.onerror = () => resolve(out);
      tx.onabort = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

/** Au-delà, on repart de zéro : les portraits d'anciens joueurs, ou d'un club qui a changé de couleurs, ne servent plus. */
const KEEP = 900;

function write(db: IDBDatabase, key: string, value: string): void {
  try {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
    const count = store.count();
    count.onsuccess = () => {
      if (count.result > KEEP) store.clear();
      store.put(value, key);
    };
  } catch {
    // Plus de place, navigation privée : le portrait sera redessiné la prochaine fois.
  }
}

// ---------- Le dessin ----------

const idle = (): Promise<void> =>
  new Promise((resolve) => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) w.requestIdleCallback(() => resolve(), { timeout: 400 });
    else setTimeout(resolve, 30);
  });

async function pump(): Promise<void> {
  timer = null;
  if (busy) return;
  busy = true;
  try {
    const db = await openDb();
    // D'abord ceux qu'on a déjà dessinés lors d'une visite passée.
    if (db) {
      const keys = [...waiting.keys()];
      const found = await readAll(db, keys);
      let some = false;
      keys.forEach((k, i) => {
        const url = found[i];
        if (!url) return;
        ready.set(k, url);
        waiting.delete(k);
        some = true;
      });
      if (some) notify();
    }
    if (waiting.size > 0) await draw(db);
    db?.close();
  } catch {
    // La 3D a échoué (pas de carte graphique, modèle introuvable hors connexion) : les silhouettes restent.
    off = true;
    waiting.clear();
  } finally {
    busy = false;
    notify();
    if (waiting.size > 0 && !off && !timer) timer = setTimeout(pump, 120);
  }
}

async function draw(db: IDBDatabase | null): Promise<void> {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) throw new Error('économie de données');
  await idle();
  const { openStudio } = await import('./portraitStudio');
  const studio = await openStudio(PLAYER_MODEL_URLS, modelIndexOf);
  try {
    while (waiting.size > 0) {
      const [k, ask] = waiting.entries().next().value as [string, PortraitAsk];
      await studio.prepare(ask);
      const url = studio.shoot(k, ask, ask.full ? FULL_SIZE : SIZE);
      ready.set(k, url);
      waiting.delete(k);
      if (db) write(db, k, url);
      notify();
      // On rend la main entre deux portraits : l'écran reste fluide.
      await idle();
    }
  } finally {
    studio.close();
  }
}
