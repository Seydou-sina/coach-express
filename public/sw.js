// Service worker de Coach Express : le jeu se lance et se joue sans connexion.
// À l'installation, il garde la page, tous les fichiers qu'elle charge et ceux du match (precache.json) ; ensuite, la page est
// d'abord demandée au réseau (pour recevoir les mises à jour), puis prise dans le cache si le réseau manque.
// La partie elle-même est enregistrée dans le navigateur (localStorage) : elle ne passe jamais par ici.

// Changer ce nom renouvelle tout le cache : à faire quand un fichier au nom fixe change (modèle, mouvements, textures).
const CACHE = 'coach-express-v4';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      // Les fichiers du jeu (scripts, styles) ont un nom qui change à chaque version : on les lit dans la page.
      const html = await (await fetch('./index.html', { cache: 'no-store' })).text();
      const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
        .map((m) => m[1])
        .filter((url) => !/^(https?:)?\/\//.test(url) && !url.startsWith('data:'));
      await cache.addAll(assets);
      // Tout le reste du jeu (le match, la 3D, le modèle des joueurs, leurs mouvements, la pelouse) : la liste est
      // fabriquée à la construction. Un fichier qui manque ne bloque pas l'installation : il sera pris à son premier usage.
      try {
        const list = await (await fetch('./precache.json', { cache: 'no-store' })).json();
        await Promise.allSettled(list.map((url) => cache.add(url)));
      } catch {
        // Pas de liste (version de développement) : chaque fichier sera gardé à son premier usage.
      }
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
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          const cache = await caches.open(CACHE);
          await cache.put('./index.html', res.clone());
          return res;
        } catch {
          return (await caches.match('./index.html', { ignoreVary: true })) ?? Response.error();
        }
      })(),
    );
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
