// Service worker de Coach Express : le jeu se lance et se joue sans connexion.
// À l'installation, il garde la page, tous les fichiers qu'elle charge et ceux du match (precache.json) ; ensuite, la page est
// d'abord demandée au réseau (pour recevoir les mises à jour), puis prise dans le cache si le réseau manque. À chaque
// ouverture en ligne, il relit la liste des fichiers : ceux d'une nouvelle version sont gardés aussitôt (le match se joue
// hors connexion même si on ne l'a pas encore ouvert depuis la mise à jour), ceux des anciennes versions sont retirés.
// La partie elle-même est enregistrée dans le navigateur (localStorage) : elle ne passe jamais par ici.

// Changer ce nom renouvelle tout le cache : à faire quand un fichier au nom fixe change (modèle, mouvements, textures).
const CACHE = 'coach-express-v11';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

/**
 * Met en cache tout ce qui manque de la version en ligne (la liste est fabriquée à la construction), et retire les
 * scripts et les styles des anciennes versions, dont le nom change à chaque version. Un fichier qui ne se charge pas ne
 * bloque rien : il sera pris à son premier usage. Sans liste (version de développement), rien ne change.
 */
async function fill() {
  let list;
  try {
    list = await (await fetch('./precache.json', { cache: 'no-store' })).json();
  } catch {
    return;
  }
  const cache = await caches.open(CACHE);
  const want = new Set(list.map((url) => new URL(url, self.registration.scope).href));
  const have = await cache.keys();
  const known = new Set(have.map((r) => r.url));
  await Promise.allSettled([...want].filter((url) => !known.has(url)).map((url) => cache.add(url)));
  await Promise.allSettled(have.filter((r) => new URL(r.url).pathname.includes('/assets/') && !want.has(r.url)).map((r) => cache.delete(r)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // Les fichiers que la page charge d'emblée : on les lit dans la page, au cas où la liste manquerait.
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((url) => !/^(https?:)?\/\//.test(url) && !url.startsWith('data:'));
      await cache.addAll(assets);
      // Tout le reste du jeu : le match, la 3D, le modèle des joueurs, leurs mouvements, la pelouse.
      await fill();
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // La page : le réseau d'abord, le cache sans connexion.
  if (req.mode === 'navigate') {
    const page = (async () => {
      const res = await fetch(req);
      const cache = await caches.open(CACHE);
      await cache.put('./index.html', res.clone());
      return res;
    })();
    event.respondWith(page.catch(async () => (await caches.match('./index.html', { ignoreVary: true })) ?? Response.error()));
    // La page est arrivée par le réseau : en arrière-plan, on garde tout ce dont la version en ligne a besoin.
    event.waitUntil(page.then(fill, () => undefined));
    return;
  }

  // Les fichiers du jeu : le cache d'abord (leur nom change à chaque nouvelle version).
  event.respondWith(
    (async () => {
      // ignoreVary : le serveur peut répondre « Vary: Origin », et un script de module est demandé avec une origine.
      const hit = await caches.match(req, { ignoreVary: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })(),
  );
});
