// Vibrations du téléphone pendant le match : un but, un poteau, un carton rouge se sentent dans la main.
// Là où l'appareil ne sait pas vibrer (ordinateur, iPhone), il ne se passe rien.

let enabled = true;

function buzz(pattern: number | number[]): void {
  if (!enabled) return;
  // Le navigateur ne laisse vibrer qu'après un geste du joueur : avant, inutile de demander.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Le navigateur refuse (pas de geste du joueur, réglage du téléphone) : tant pis.
  }
}

export const haptics = {
  setEnabled(on: boolean): void {
    if (!on) buzz(0);
    enabled = on;
  },
  /** Un joueur soulevé du terrain de composition : un coup bref. */
  tick(): void {
    buzz(12);
  },
  /** But pour le joueur : trois coups, le dernier qui dure. */
  goal(): void {
    buzz([70, 50, 70, 50, 260]);
  },
  /** But encaissé : un seul coup sourd. */
  conceded(): void {
    buzz(190);
  },
  /** Le ballon claque sur le poteau. */
  post(): void {
    buzz([30, 40, 90]);
  },
  /** Arrêt du gardien ou tir manqué : un frisson. */
  close(): void {
    buzz(35);
  },
  /** Carton rouge. */
  red(): void {
    buzz([120, 60, 120]);
  },
};
