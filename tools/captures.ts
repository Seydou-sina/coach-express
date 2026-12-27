// Les captures automatiques : chaque écran du jeu, photographié dans un état fixe, et comparé à sa dernière image de
// référence. C'est le filet de sécurité de l'interface : après un changement, on voit tout de suite quels écrans ont
// bougé, et où.
//
//   npm run captures                     photographie tout, compare à la référence, écrit la planche et la page
//   npm run captures -- --accepter       … et prend ces images comme nouvelle référence
//   npm run captures -- --seulement=marche,gestion.finances     seulement les scènes dont le nom commence ainsi
//   npm run captures -- --tailles=telephone                     telephone, tablette, ordinateur (défaut : telephone,ordinateur)
//   npm run captures -- --sans-construire                       reprend le jeu déjà construit dans captures/site
//   npm run captures -- --mots                                  … et classe les écrans du téléphone du plus bavard au moins bavard
//
// Ce qu'il fait : il construit le jeu (comme pour le publier) dans captures/site, le sert sur cette machine, lance un
// navigateur sans fenêtre (Edge ou Chrome, déjà installés : rien à télécharger), et ouvre chaque scène de
// src/captureScenes.ts par son adresse « ?capture=<scène> ». Le résultat va dans le dossier captures/ (hors du dépôt) :
//   captures/actuel/<taille>/<scène>.png      les images de cette passe
//   captures/reference/<taille>/<scène>.png   les images de référence
//   captures/ecarts/<taille>/<scène>.png      pour une scène qui a changé : les points changés, en rose
//   captures/planche-<taille>.png             tous les écrans sur une seule image
//   captures/index.html                       la page qui montre tout (à ouvrir dans un navigateur)
// Il se termine en erreur si un écran a changé (ou n'a pas pu s'afficher) : on peut s'en servir comme d'un contrôle.

import { execSync, spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { build, preview } from 'vite';
import { BASES, SCENES, type Scene } from '../src/captureScenes';
import { diffImages, same, type Raw } from './pixels';

const OUT = 'captures';
const SITE = join(OUT, 'site');

interface Size {
  width: number;
  height: number;
  /** Points de l'image par point de l'écran (un téléphone en a 2 ou 3). */
  scale: number;
  mobile: boolean;
  /** Toute la page (elle défile sur téléphone) ; sinon ce que montre l'écran (sur ordinateur, le jeu tient dans la fenêtre). */
  full: boolean;
  label: string;
}

const SIZES: Record<string, Size> = {
  telephone: { width: 390, height: 844, scale: 2, mobile: true, full: true, label: 'Téléphone (390 × 844)' },
  tablette: { width: 820, height: 1180, scale: 1, mobile: true, full: true, label: 'Tablette (820 × 1180)' },
  ordinateur: { width: 1366, height: 768, scale: 1, mobile: false, full: false, label: 'Ordinateur (1366 × 768)' },
};

// ---------- Les options ----------

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(`--${name}`);
const option = (name: string): string | undefined => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);

const ACCEPT = flag('accepter');
const ONLY = option('seulement')?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
const SIZE_NAMES = (option('tailles') ?? 'telephone,ordinateur').split(',').map((s) => s.trim()).filter(Boolean);
for (const s of SIZE_NAMES) if (!SIZES[s]) throw new Error(`Taille inconnue : ${s} (telephone, tablette, ordinateur)`);
const scenes = SCENES.filter((s) => ONLY.length === 0 || ONLY.some((p) => s.id.startsWith(p)));
if (scenes.length === 0) throw new Error(`Aucune scène ne commence par : ${ONLY.join(', ')}`);

// ---------- Le navigateur, piloté par son protocole de mise au point (aucune bibliothèque à installer) ----------

function findBrowser(): string {
  const given = option('navigateur') ?? process.env.NAVIGATEUR;
  if (given) return given;
  const candidates = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Ni Edge ni Chrome trouvé : donne son chemin avec --navigateur=<chemin> (ou la variable NAVIGATEUR).');
  return found;
}

class Browser {
  private next = 1;
  private readonly pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  private constructor(private readonly ws: WebSocket, private readonly child: ChildProcess, private readonly profile: string) {
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data)) as { id?: number; result?: unknown; error?: { message: string } };
      if (msg.id === undefined) return;
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result);
    });
  }

  static async launch(): Promise<Browser> {
    const exe = findBrowser();
    const profile = mkdtempSync(join(tmpdir(), 'coach-express-captures-'));
    const child = spawn(
      exe,
      [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--hide-scrollbars', '--mute-audio', '--force-color-profile=srgb', '--disable-gpu',
        // Les polices et l'anticrénelage dessinés de la même façon d'une passe à l'autre.
        '--font-render-hinting=none', '--disable-lcd-text', 'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    const url = await new Promise<string>((resolve, reject) => {
      let text = '';
      const timer = setTimeout(() => reject(new Error(`Le navigateur ne répond pas (${exe}).`)), 20_000);
      child.stderr!.on('data', (chunk: Buffer) => {
        text += chunk.toString();
        const m = /DevTools listening on (ws:\/\/\S+)/.exec(text);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      child.on('exit', () => reject(new Error(`Le navigateur s'est fermé tout de suite (${exe}).`)));
    });
    const ws = await new Promise<WebSocket>((resolve, reject) => {
      const s = new WebSocket(url);
      s.addEventListener('open', () => resolve(s));
      s.addEventListener('error', () => reject(new Error('Connexion au navigateur impossible.')));
    });
    return new Browser(ws, child, profile);
  }

  /**
   * Envoie une commande et attend sa réponse, deux minutes au plus : un onglet figé ou tombé (faute de mémoire, par
   * exemple, quand deux matchs du noyau se jouent à la fois) ne répond plus jamais, et l'outil restait bloqué des heures.
   * Sa scène finit alors en erreur, et les autres continuent.
   */
  send<T>(method: string, params: object = {}, sessionId?: string, limit = 120_000): Promise<T> {
    const id = this.next++;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`le navigateur ne répond plus (${method}, ${limit / 1000} s)`));
      }, limit);
      this.pending.set(id, {
        resolve: (v) => {
          clearTimeout(timer);
          resolve(v as T);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }

  async close(): Promise<void> {
    await this.send('Browser.close').catch(() => undefined);
    this.ws.close();
    await new Promise((r) => setTimeout(r, 300));
    this.child.kill();
    // Le dossier du profil : le navigateur peut le tenir encore un instant.
    for (let i = 0; i < 5; i++) {
      try {
        rmSync(this.profile, { recursive: true, force: true });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 300));
      }
    }
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Ce qu'un écran donne à lire et à regarder : ses mots visibles (ceux des boutons à part : on les lit d'un coup d'œil),
 * ses phrases (plus de douze mots d'affilée dans un même élément : de la prose, pas une ligne de chiffres), ses images (dessins, portraits, écussons d'au moins 20 points de côté),
 * et sa hauteur en écrans. De quoi tenir le cap « plus d'images que de texte ».
 */
export interface Reading { words: number; sentences: number; pictures: number; screens: number; /** Le début de chaque phrase, pour la retrouver. */ texts: string[] }
const READ = `(() => {
  const seen = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const root = document.querySelector('dialog[open]') ?? document.body;
  let words = 0, sentences = 0;
  const own = new Map();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!el || !seen(el) || el.closest('button, nav, script, style, .sr-only, [aria-hidden="true"]')) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    const k = (n.textContent ?? '').trim().split(/\\s+/).filter((w) => /[\\p{L}\\p{N}]/u.test(w)).length;
    words += k;
    own.set(el, (own.get(el) ?? 0) + k);
  }
  const texts = [];
  for (const [el, k] of own) if (k > 12) { sentences++; texts.push((el.textContent ?? '').trim().replace(/\\s+/g, ' ').slice(0, 110)); }
  let pictures = 0;
  for (const el of root.querySelectorAll('svg, canvas, img')) {
    const r = el.getBoundingClientRect();
    if (seen(el) && r.width >= 20 && r.height >= 20 && !el.parentElement?.closest('svg')) pictures++;
  }
  return JSON.stringify({ words, sentences, pictures, texts, height: root === document.body ? document.documentElement.scrollHeight : root.getBoundingClientRect().height });
})()`;
const readings = new Map<string, Reading>();

/** Photographie une scène à une taille d'écran. */
async function shoot(browser: Browser, base: string, scene: Scene, size: Size): Promise<Buffer> {
  const { targetId } = await browser.send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
  try {
    const { sessionId } = await browser.send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
    const page = <T>(method: string, params: object = {}): Promise<T> => browser.send<T>(method, params, sessionId);
    await page('Page.enable');
    await page('Runtime.enable');
    await page('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.scale, mobile: size.mobile });
    if (size.mobile) await page('Emulation.setTouchEmulationEnabled', { enabled: true });
    // Le jeu coupe de lui-même ses animations quand le système le demande : c'est ce qu'on lui dit ici.
    await page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page('Page.navigate', { url: `${base}?capture=${encodeURIComponent(scene.id)}` });
    const t0 = Date.now();
    for (;;) {
      const r = await page<{ result: { value?: string } }>('Runtime.evaluate', {
        expression: 'JSON.stringify({ ready: window.__captureReady === true, error: window.__captureError ?? null })',
        returnByValue: true,
      });
      const state = JSON.parse(r.result.value ?? '{}') as { ready?: boolean; error?: string | null };
      if (state.error) throw new Error(state.error);
      if (state.ready) break;
      // Deux minutes : sans carte graphique (--disable-gpu), la 3D des portraits est dessinée par le processeur, et quatre
      // écrans se prennent à la fois ; avec les huit joueurs MakeHuman, un écran plein de portraits dépassait parfois
      // une minute (une trentaine de secondes quand il est pris seul).
      if (Date.now() - t0 > 120_000) throw new Error("l'écran n'a jamais été prêt (120 s)");
      await sleep(100);
    }
    if (size.mobile && flag('mots')) {
      const r = await page<{ result: { value?: string } }>('Runtime.evaluate', { expression: READ, returnByValue: true });
      const m = JSON.parse(r.result.value ?? '{}') as { words: number; sentences: number; pictures: number; height: number; texts: string[] };
      readings.set(scene.id, { words: m.words, sentences: m.sentences, pictures: m.pictures, screens: Math.round((m.height / size.height) * 10) / 10, texts: m.texts });
    }
    // Une fenêtre ouverte par-dessus l'écran (fiche, messages, négociation) se regarde telle qu'à l'écran.
    // Une planche (vue « page ») se photographie en entier, à toutes les tailles.
    const whole = scene.view === 'page' || (size.full && scene.view !== 'ecran');
    let clip: { x: number; y: number; width: number; height: number; scale: number } | undefined;
    if (whole) {
      const m = await page<{ cssContentSize: { width: number; height: number } }>('Page.getLayoutMetrics');
      const width = scene.view === 'page' ? Math.max(size.width, Math.ceil(m.cssContentSize.width)) : size.width;
      clip = { x: 0, y: 0, width, height: Math.max(size.height, Math.ceil(m.cssContentSize.height)), scale: 1 };
    }
    const shot = await page<{ data: string }>('Page.captureScreenshot', { format: 'png', captureBeyondViewport: whole, ...(clip ? { clip } : {}) });
    return Buffer.from(shot.data, 'base64');
  } finally {
    await browser.send('Target.closeTarget', { targetId }).catch(() => undefined);
  }
}

// ---------- La comparaison ----------

type Status = 'identique' | 'changee' | 'nouvelle' | 'erreur';
interface Result {
  scene: Scene;
  size: string;
  status: Status;
  /** Pour une scène changée : la part de l'image qui a changé (0 à 1), et si sa taille a changé. */
  share?: number;
  resized?: string;
  error?: string;
}

const file = (kind: 'actuel' | 'reference' | 'ecarts', size: string, id: string): string => join(OUT, kind, size, `${id}.png`);

async function decode(path: string): Promise<Raw> {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

async function compare(scene: Scene, size: string): Promise<Result> {
  const now = file('actuel', size, scene.id);
  const ref = file('reference', size, scene.id);
  const gap = file('ecarts', size, scene.id);
  rmSync(gap, { force: true });
  if (!existsSync(ref)) return { scene, size, status: 'nouvelle' };
  const [before, after] = await Promise.all([decode(ref), decode(now)]);
  const d = diffImages(before, after);
  if (same(d)) return { scene, size, status: 'identique' };
  mkdirSync(dirname(gap), { recursive: true });
  await sharp(Buffer.from(d.overlay.data), { raw: { width: d.overlay.width, height: d.overlay.height, channels: 4 } }).png().toFile(gap);
  return {
    scene, size, status: 'changee', share: d.changed / d.total,
    resized: d.resized ? `${before.width} × ${before.height} → ${after.width} × ${after.height}` : undefined,
  };
}

// ---------- La planche : tous les écrans sur une seule image ----------

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function sheet(sizeName: string, results: Result[]): Promise<string | null> {
  const size = SIZES[sizeName];
  const shown = results.filter((r) => r.size === sizeName && r.status !== 'erreur');
  if (shown.length === 0) return null;
  const thumbW = size.full ? 250 : 430;
  // Une page de téléphone peut être très longue : on en garde le haut (un peu plus de deux écrans).
  const maxH = Math.round(thumbW * (size.height / size.width) * (size.full ? 2.2 : 1));
  const cols = size.full ? 8 : 4;
  const pad = 18;
  const labelH = 34;
  const cellW = thumbW + pad;
  const width = pad + cols * cellW;
  const composites: OverlayOptions[] = [];
  let svg = '';
  let y = pad;
  // Les scènes à la suite, dans l'ordre des groupes (Accueil, Club, Équipe…) : une planche compacte.
  for (let i = 0; i < shown.length; i += cols) {
    const row = shown.slice(i, i + cols);
    let rowH = 0;
    for (let k = 0; k < row.length; k++) {
      const r = row[k];
      const small = await sharp(file('actuel', sizeName, r.scene.id)).resize({ width: thumbW }).toBuffer({ resolveWithObject: true });
      const h = Math.min(maxH, small.info.height);
      const buf = await sharp(small.data).extract({ left: 0, top: 0, width: thumbW, height: h }).png().toBuffer();
      const x = pad + k * cellW;
      composites.push({ input: buf, left: x, top: y + labelH });
      const mark = r.status === 'changee' ? '#ff5fa2' : r.status === 'nouvelle' ? '#ffc857' : '#ecf4ef';
      const note = r.status === 'changee' ? ' · changée' : r.status === 'nouvelle' ? ' · nouvelle' : '';
      svg += `<text x="${x}" y="${y + 22}" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="600" fill="${mark}">${esc(r.scene.id + note)}</text>`;
      if (r.status === 'changee') svg += `<rect x="${x - 3}" y="${y + labelH - 3}" width="${thumbW + 6}" height="${h + 6}" fill="none" stroke="#ff5fa2" stroke-width="4"/>`;
      rowH = Math.max(rowH, h);
    }
    y += labelH + rowH + pad;
  }
  const height = y + pad;
  const out = join(OUT, `planche-${sizeName}.png`);
  await sharp({ create: { width, height, channels: 4, background: '#0c1411' } })
    .composite([...composites, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${svg}</svg>`), left: 0, top: 0 }])
    .png()
    .toFile(out);
  return out;
}

// ---------- La page qui montre tout ----------

function page(results: Result[], sizeNames: string[], reference: string): string {
  const pct = (x: number): string => (x * 100 < 0.01 ? '< 0,01' : (x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })) + ' %';
  const card = (r: Result): string => {
    const now = `actuel/${r.size}/${r.scene.id}.png`;
    const head = `<h3>${esc(r.scene.title)} <code>${esc(r.scene.id)}</code></h3>`;
    if (r.status === 'erreur') return `<article class="erreur">${head}<p>N'a pas pu s'afficher : ${esc(r.error ?? '')}</p></article>`;
    if (r.status === 'changee') {
      return `<article class="changee">${head}<p>Changée : ${pct(r.share ?? 0)} de l'image${r.resized ? `, taille ${esc(r.resized)}` : ''}.</p><div class="trio">
        <figure><a href="reference/${r.size}/${r.scene.id}.png"><img loading="lazy" src="reference/${r.size}/${r.scene.id}.png" alt=""></a><figcaption>Référence</figcaption></figure>
        <figure><a href="${now}"><img loading="lazy" src="${now}" alt=""></a><figcaption>Maintenant</figcaption></figure>
        <figure><a href="ecarts/${r.size}/${r.scene.id}.png"><img loading="lazy" src="ecarts/${r.size}/${r.scene.id}.png" alt=""></a><figcaption>Écarts (en rose)</figcaption></figure>
      </div></article>`;
    }
    return `<article class="${r.status}">${head}${r.status === 'nouvelle' ? '<p>Nouvelle : pas encore d’image de référence.</p>' : ''}<figure><a href="${now}"><img loading="lazy" src="${now}" alt=""></a></figure></article>`;
  };
  const sections = sizeNames.map((sizeName) => {
    const mine = results.filter((r) => r.size === sizeName);
    const troubled = mine.filter((r) => r.status === 'changee' || r.status === 'erreur');
    const groups = [...new Set(mine.map((r) => r.scene.group))];
    return `<section><h2>${esc(SIZES[sizeName].label)}</h2>
      ${troubled.length > 0 ? `<h3 class="alerte">À regarder (${troubled.length})</h3><div class="grille large">${troubled.map(card).join('')}</div>` : ''}
      ${groups.map((g) => `<h3 class="groupe">${esc(g)}</h3><div class="grille">${mine.filter((r) => r.scene.group === g && r.status !== 'changee' && r.status !== 'erreur').map(card).join('')}</div>`).join('')}
    </section>`;
  }).join('');
  const count = (s: Status): number => results.filter((r) => r.status === s).length;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Coach Express : les écrans</title><style>
    body { margin: 0; padding: 20px; background: #0c1411; color: #ecf4ef; font: 15px/1.45 system-ui, 'Segoe UI', sans-serif; }
    h1 { margin: 0 0 4px; } h2 { margin: 34px 0 6px; border-bottom: 1px solid #2a4136; padding-bottom: 6px; }
    h3 { margin: 0 0 6px; font-size: 14px; } h3.groupe, h3.alerte { margin: 22px 0 10px; font-size: 18px; } h3.alerte { color: #ff5fa2; }
    code { color: #9bb0a5; font-weight: 400; } p { margin: 0 0 8px; color: #9bb0a5; }
    .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 16px; align-items: start; }
    .grille.large { grid-template-columns: 1fr; }
    article { background: #14201b; border: 1px solid #2a4136; border-radius: 10px; padding: 10px; }
    article.changee, article.erreur { border-color: #ff5fa2; } article.nouvelle { border-color: #ffc857; }
    figure { margin: 0; } figcaption { color: #9bb0a5; font-size: 13px; margin-top: 4px; }
    img { display: block; width: 100%; height: auto; max-height: 560px; object-fit: cover; object-position: top; border-radius: 6px; }
    .trio { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; } .trio img { max-height: 900px; }
  </style></head><body>
  <h1>Coach Express : les écrans</h1>
  <p>${results.length} images : ${count('identique')} identiques à la référence, ${count('changee')} changées, ${count('nouvelle')} nouvelles, ${count('erreur')} en erreur. ${esc(reference)}</p>
  <p>Planches : ${sizeNames.map((s) => `<a style="color:#3ddc84" href="planche-${s}.png">${esc(SIZES[s].label)}</a>`).join(' · ')}</p>
  ${sections}</body></html>`;
}

// ---------- Le déroulement ----------

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;

const commit = (): string => {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'inconnue';
  }
};

async function main(): Promise<void> {
  const t0 = Date.now();
  if (!flag('sans-construire') || !existsSync(join(SITE, 'index.html'))) {
    console.log('Construction du jeu…');
    await build({ logLevel: 'error', build: { outDir: SITE, emptyOutDir: true } });
  }
  // Les parties de départ, fabriquées une fois pour toutes les scènes : chaque écran les relit au lieu de rejouer sa
  // demi-saison (c'est ce qui prenait le plus de temps).
  for (const [name, make] of Object.entries(BASES)) writeFileSync(join(SITE, `capture-${name}.json`), JSON.stringify(make()));
  const server = await preview({ logLevel: 'error', build: { outDir: SITE }, preview: { port: 4199, strictPort: false, host: '127.0.0.1' } });
  const base = server.resolvedUrls?.local[0];
  if (!base) throw new Error('Le jeu construit ne se laisse pas servir.');
  const browser = await Browser.launch();
  const results: Result[] = [];
  try {
    // Une scène qui ne se regarde qu'à une taille (une planche de mouvements) n'est prise qu'à celle-là.
    const jobs = SIZE_NAMES.flatMap((size) => scenes.filter((scene) => !scene.only || scene.only === size).map((scene) => ({ scene, size })));
    console.log(`${plural(jobs.length, 'image')} à prendre (${plural(scenes.length, 'scène')}, ${plural(SIZE_NAMES.length, 'taille')})…`);
    let done = 0;
    // Quatre écrans à la fois : au-delà, la machine peine et les images n'arrivent pas plus vite.
    const worker = async (list: typeof jobs): Promise<void> => {
      for (;;) {
        const job = list.shift();
        if (!job) return;
        const path = file('actuel', job.size, job.scene.id);
        mkdirSync(dirname(path), { recursive: true });
        try {
          writeFileSync(path, await shoot(browser, base, job.scene, SIZES[job.size]));
          results.push(await compare(job.scene, job.size));
        } catch (e) {
          rmSync(path, { force: true });
          results.push({ scene: job.scene, size: job.size, status: 'erreur', error: e instanceof Error ? e.message : String(e) });
        }
        done++;
        if (done % 10 === 0) console.log(`  ${done} prises…`);
      }
    };
    // Les planches de mouvements dessinent des dizaines d'images en 3D : elles passent après les écrans du jeu, deux à la
    // fois, pour ne pas les déranger (un écran pris pendant qu'une planche se dessine peut arriver en retard). Les scènes
    // lourdes, qui jouent tout un match, passent en dernier et une seule à la fois : deux à la fois ont déjà fait tomber
    // un onglet.
    const heavy = jobs.filter((j) => j.scene.heavy);
    const sheets = jobs.filter((j) => j.scene.sheet && !j.scene.heavy);
    const screens = jobs.filter((j) => !j.scene.sheet && !j.scene.heavy);
    await Promise.all(Array.from({ length: 4 }, () => worker(screens)));
    await Promise.all(Array.from({ length: 2 }, () => worker(sheets)));
    await worker(heavy);
  } finally {
    await browser.close();
    await new Promise<void>((r) => server.httpServer.close(() => r()));
  }
  const count = (s: Status): number => results.filter((r) => r.status === s).length;
  const pct = (x: number): string => `${(x * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`;
  const rank = new Map(SCENES.map((s, i) => [s.id, i]));
  const inOrder = (a: Result, b: Result): number => a.size.localeCompare(b.size) || rank.get(a.scene.id)! - rank.get(b.scene.id)!;
  results.sort(inOrder);
  const changed = count('changee');
  const failed = count('erreur');
  console.log(`\n${plural(results.length, 'image')} en ${Math.round((Date.now() - t0) / 1000)} s : ${count('identique')} identiques, ${changed} changées, ${count('nouvelle')} nouvelles, ${failed} en erreur.`);
  for (const r of results) {
    if (r.status === 'changee') console.log(`  changée  ${r.size}/${r.scene.id} : ${pct(r.share ?? 0)} de l'image${r.resized ? ` (taille ${r.resized})` : ''}`);
    if (r.status === 'erreur') console.log(`  erreur   ${r.size}/${r.scene.id} : ${r.error}`);
  }

  // Le classement des écrans du téléphone, du plus bavard au moins bavard (les planches du banc d'essai à part).
  if (readings.size > 0) {
    const rows = [...readings].filter(([id]) => !SCENES.find((s) => s.id === id)?.sheet).sort((a, b) => b[1].words - a[1].words);
    writeFileSync(join(OUT, 'mots.json'), JSON.stringify(Object.fromEntries(rows), null, 1));
    console.log('\nLes écrans du téléphone, du plus bavard au moins bavard (mots à lire, phrases, images, hauteur en écrans) :');
    for (const [id, r] of rows.slice(0, 25)) console.log(`  ${String(r.words).padStart(4)} mots  ${String(r.sentences).padStart(2)} phrases  ${String(r.pictures).padStart(3)} images  ${r.screens.toLocaleString('fr-FR').padStart(4)} écr.  ${id}`);
    console.log(`  (${rows.length} écrans ; tout est dans ${join(OUT, 'mots.json')})`);
  }

  // Les images de cette passe deviennent la référence : à la demande, ou d'office pour une scène qui n'en avait pas.
  const infoPath = join(OUT, 'reference', 'info.json');
  const first = !existsSync(infoPath);
  for (const r of results) {
    if (r.status === 'erreur' || r.status === 'identique' || (r.status === 'changee' && !ACCEPT)) continue;
    const ref = file('reference', r.size, r.scene.id);
    mkdirSync(dirname(ref), { recursive: true });
    copyFileSync(file('actuel', r.size, r.scene.id), ref);
    rmSync(file('ecarts', r.size, r.scene.id), { force: true });
    r.status = 'identique';
    delete r.share;
    delete r.resized;
  }
  if (first || (ACCEPT && ONLY.length === 0)) {
    mkdirSync(dirname(infoPath), { recursive: true });
    writeFileSync(infoPath, JSON.stringify({ commit: commit(), date: new Date().toLocaleDateString('fr-FR') }));
  }
  if (first) console.log('Première prise : ces images servent de référence.');
  else if (ACCEPT) console.log('Ces images sont la nouvelle référence.');
  else if (changed > 0) console.log('Si ces changements sont voulus : npm run captures -- --accepter');

  // L'état de toutes les scènes, y compris celles que cette passe n'a pas reprises : la planche et la page restent complètes.
  const statePath = join(OUT, 'etat.json');
  type Saved = Record<string, { status: Status; share?: number; resized?: string; error?: string }>;
  const saved: Saved = existsSync(statePath) ? (JSON.parse(readFileSync(statePath, 'utf8')) as Saved) : {};
  for (const r of results) saved[`${r.size}/${r.scene.id}`] = { status: r.status, share: r.share, resized: r.resized, error: r.error };
  const all: Result[] = [];
  for (const [key, v] of Object.entries(saved)) {
    const [size, id] = key.split('/');
    const scene = SCENES.find((s) => s.id === id);
    if (!scene || !SIZES[size] || (v.status !== 'erreur' && !existsSync(file('actuel', size, id)))) {
      delete saved[key];
      continue;
    }
    all.push({ scene, size, ...v });
  }
  writeFileSync(statePath, JSON.stringify(saved, null, 1));
  all.sort(inOrder);
  const sizeNames = Object.keys(SIZES).filter((s) => all.some((r) => r.size === s));
  for (const sizeName of sizeNames) await sheet(sizeName, all);
  const info = JSON.parse(readFileSync(infoPath, 'utf8')) as { commit: string; date: string };
  writeFileSync(join(OUT, 'index.html'), page(all, sizeNames, `Référence : version ${info.commit}, prise le ${info.date}.`));
  console.log(`${plural(sizeNames.length, 'planche')} : ${sizeNames.map((s) => join(OUT, `planche-${s}.png`)).join(', ')} · page : ${join(OUT, 'index.html')}`);

  if (failed > 0 || (changed > 0 && !ACCEPT)) process.exitCode = 1;
}

await main();
