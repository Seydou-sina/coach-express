// Le mode capture, côté navigateur : il met le jeu dans l'état de la scène demandée, presse les boutons qu'elle
// demande, puis signale que l'image est prête (`window.__captureReady`). Chargé seulement si l'adresse porte
// « ?capture=… » (voir main.tsx) : il ne pèse rien dans le jeu normal.

import { BASES, sceneById, SCENES, type BaseName, type SceneTools } from './captureScenes';
import type { Game } from './core/types';
import { useStore } from './store';
import { momentKey } from './ui/moment';
import { portraitsBusy } from './ui/portraits';
import { PLAYER_MODEL_URL } from './ui/playerChoice';

declare global {
  interface Window {
    /** L'image de la scène est prête à être photographiée. */
    __captureReady?: boolean;
    /** La scène n'a pas pu s'afficher : pourquoi. */
    __captureError?: string;
  }
}

const WAIT_MS = 20_000;

/** Attend n images (ou un court délai si le navigateur n'en dessine pas : onglet caché). */
const frames = (n: number): Promise<void> =>
  new Promise((done) => {
    const step = (left: number): void => {
      if (left <= 0) return done();
      let passed = false;
      const next = (): void => {
        if (passed) return;
        passed = true;
        step(left - 1);
      };
      requestAnimationFrame(next);
      setTimeout(next, 60);
    };
    step(n);
  });

async function waitFor<T>(what: string, find: () => T | null | undefined | false, limit = WAIT_MS): Promise<T> {
  const t0 = performance.now();
  for (;;) {
    const found = find();
    if (found) return found;
    if (performance.now() - t0 > limit) throw new Error(`${what} n'est jamais apparu`);
    await frames(1);
  }
}

const button = (label: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label && !b.disabled);

const tools: SceneTools = {
  until: async (selector) => {
    await waitFor(`« ${selector} »`, () => document.querySelector(selector));
  },
  see: async (label, limit) => {
    await waitFor(`le bouton « ${label} »`, () => button(label), limit);
  },
  click: async (label) => {
    (await waitFor(`le bouton « ${label} »`, () => button(label))).click();
    await frames(2);
  },
};

/**
 * La partie de départ d'une scène : celle que l'outil de captures a déjà fabriquée et rangée à côté du jeu, sinon on la
 * fabrique sur place (une scène ouverte à la main).
 */
async function loadBase(name: BaseName): Promise<Game> {
  try {
    const r = await fetch(`./capture-${name}.json`);
    if (r.ok) {
      const g = (await r.json()) as Game;
      if (Array.isArray(g.players)) return g;
    }
  } catch {
    // Pas de fichier (ou autre chose à sa place) : on fabrique la partie.
  }
  return BASES[name]();
}

/** La liste des scènes, quand l'adresse n'en nomme aucune (ou en nomme une inconnue). */
function showList(unknown: string): void {
  const root = document.getElementById('root');
  if (!root) return;
  const groups = [...new Set(SCENES.map((s) => s.group))];
  root.innerHTML = `<main class="page"><h1>Scènes de capture</h1>${
    unknown ? `<p class="money-bad">Scène inconnue : « ${unknown.replace(/[<>&"]/g, '')} ».</p>` : ''
  }${groups
    .map(
      (g) =>
        `<h2>${g}</h2><ul>${SCENES.filter((s) => s.group === g)
          .map((s) => `<li><a href="?capture=${encodeURIComponent(s.id)}">${s.id}</a> : ${s.title}</li>`)
          .join('')}</ul>`,
    )
    .join('')}</main>`;
}

export async function startCapture(id: string): Promise<void> {
  try {
    const scene = sceneById(id);
    if (!scene) {
      showList(id);
      if (id !== '') window.__captureError = `scène inconnue : ${id}`;
      window.__captureReady = true;
      return;
    }
    document.title = `Capture : ${scene.title}`;
    const game = scene.base ? await loadBase(scene.base) : null;
    const state = game ? scene.state(game) : {};
    useStore.setState({
      screen: 'club', sub: {}, hub: {}, sheet: null, inboxOpen: false, buyHaggle: null, saleTarget: null, swapTarget: null,
      // Ni conseil du guide, ni carrière mise de côté, ni son : rien qui dépende de la machine ou du moment.
      tipsOff: true, careers: [], careerId: null, sound: false, fx: false, replay: null,
      // Un moment en attente (récompense, histoire, réunion) est remis à plus tard, pour voir l'écran dessous : une scène
      // qui veut le montrer le rouvre (`momentLater: null`).
      momentLater: game ? momentKey(game) : null,
      game, ...state,
    });
    if (scene.wall && game) {
      // La planche des portraits remplace l'écran du jeu.
      const [{ createRoot }, { createElement }, { PortraitWall }] = await Promise.all([import('react-dom/client'), import('react'), import('./ui/Portrait')]);
      const root = document.getElementById('root');
      if (root) root.style.display = 'none';
      const wall = document.body.appendChild(document.createElement('div'));
      createRoot(wall).render(createElement(PortraitWall, { game, clubIds: scene.wall(game) }));
    }
    if (scene.board && game) {
      // La planche du système de design remplace l'écran du jeu.
      const [{ createRoot }, { createElement }, { DesignBoard }] = await Promise.all([import('react-dom/client'), import('react'), import('./ui/dsBoard')]);
      const root = document.getElementById('root');
      if (root) root.style.display = 'none';
      const board = document.body.appendChild(document.createElement('div'));
      createRoot(board).render(createElement(DesignBoard, { game }));
    }
    if (scene.sheet) {
      // Une planche du banc d'essai des mouvements remplace l'écran du jeu.
      const { drawSheet } = await import('./ui/moveBench');
      const root = document.getElementById('root');
      if (root) root.style.display = 'none';
      const canvas = await drawSheet(scene.sheet, PLAYER_MODEL_URL);
      canvas.style.display = 'block';
      document.body.style.margin = '0';
      document.body.appendChild(canvas);
    }
    await frames(2);
    if (scene.act) await scene.act(tools);
    await frames(2);
    // Les portraits des joueurs se dessinent après coup : on les attend tous (sans 3D, les silhouettes restent).
    await waitFor('la fin des portraits', () => !portraitsBusy(), 90_000);
    // Les polices : l'écran qui vient de s'afficher peut en demander une graisse de plus, qu'il faut attendre.
    await Promise.all(['600', '700', '800'].map((w) => document.fonts.load(`${w} 16px "Barlow Condensed"`)));
    await document.fonts.ready;
    await frames(3);
  } catch (e) {
    window.__captureError = e instanceof Error ? e.message : String(e);
  }
  window.__captureReady = true;
}
