// L'installation du jeu comme une application : le navigateur la propose (Chrome, Edge, Android),
// on garde sa proposition pour l'afficher au bon moment avec un bouton « Installer le jeu ».

import { useSyncExternalStore } from 'react';
import { CAPTURE } from '../captureMode';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((l) => l());

/** Le jeu tourne déjà comme une application installée. */
export const isInstalled = (): boolean =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** iPhone ou iPad : Safari n'a pas de bouton d'installation, il faut passer par le menu Partager. */
export const isIos = (): boolean => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

/** À appeler une fois au démarrage : écoute la proposition d'installation et enregistre le service worker. */
export function setupInstall(): void {
  // En mode capture, le bouton « Installer le jeu » n'apparaît pas : il dépend du moment où le navigateur le propose,
  // et l'image doit être la même d'une prise à l'autre.
  if (CAPTURE !== null) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pending = e as InstallPrompt;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    pending = null;
    notify();
  });
  // Le service worker ne sert qu'à la version publiée : en développement, il gênerait le rechargement à chaud.
  // (Ni en mode capture, quitté plus haut : il servirait une version gardée en cache au lieu de celle qu'on photographie.)
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }
}

/** Ouvre la fenêtre d'installation du navigateur. */
export async function install(): Promise<boolean> {
  if (!pending) return false;
  const p = pending;
  pending = null;
  notify();
  await p.prompt();
  return (await p.userChoice).outcome === 'accepted';
}

/** Vrai quand le navigateur propose d'installer le jeu. */
export function useCanInstall(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pending !== null,
    () => false,
  );
}
