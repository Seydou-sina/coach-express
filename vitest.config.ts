import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Plusieurs tests jouent des saisons entières (une saison prend environ 2 secondes sous Node) :
    // le délai par défaut de 5 secondes ne suffit pas.
    testTimeout: 30000,
  },
});
