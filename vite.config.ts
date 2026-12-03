import { readdirSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * La liste de tout ce que le jeu peut charger (scripts, styles, polices, et dans public/ le modèle des joueurs, leurs
 * mouvements et la pelouse) : le service hors connexion (public/sw.js) la lit à l'installation et met tout en cache,
 * pour que le match en 3D marche sans connexion même avant d'avoir été vu une fois : les joueurs MakeHuman et leurs
 * mouvements (makehuman-<n>.glb, mouvements-makehuman.json, 4,6 Mo). Le mannequin de secours (joueur.glb, 3 Mo) n'y est
 * pas : il ne sert que si les joueurs ne se chargent pas ; le joueur d'avant et ses mouvements (athlete.glb,
 * mouvements.json, 3,7 Mo) non plus : il ne sert qu'à comparer (« ?joueurs=athlete », voir src/ui/playerChoice.ts).
 */
function precache(): Plugin {
  const extra = (dir: string, keep: (f: string) => boolean): string[] =>
    readdirSync(`public/${dir}`).filter(keep).map((f) => `./${dir}/${f}`);
  return {
    name: 'coach-express-precache',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [
        ...Object.keys(bundle).map((f) => `./${f}`),
        ...extra('models', (f) => !['joueur.glb', 'athlete.glb', 'mouvements.json'].includes(f)),
        ...extra('textures', () => true),
      ];
      this.emitFile({ type: 'asset', fileName: 'precache.json', source: JSON.stringify(files.sort()) });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), precache()],
  server: { port: 5173, strictPort: true },
  build: {
    // three.js et ses modules (chargeur de modèles, effets d'image) pèsent près de 670 Ko : leur bloc, chargé avec la vue 3D
    // seulement, dépasse le seuil d'alerte par défaut.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // React et three.js changent rarement : dans leur propre bloc, une mise à jour du jeu ne les retélécharge pas.
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
  },
});
