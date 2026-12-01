// La comparaison de deux images, point par point : combien de points ont changé, et une image qui les montre.
// Rien ici ne lit de fichier : les images arrivent déjà décodées (4 octets par point : rouge, vert, bleu, opacité).

export interface Raw {
  data: Uint8Array;
  width: number;
  height: number;
}

export interface Diff {
  /** Points qui diffèrent (au-delà de la tolérance), y compris ceux qui n'existent que dans une des deux images. */
  changed: number;
  /** Points de l'image qui les contient toutes les deux. */
  total: number;
  /** Les deux images n'ont pas la même taille. */
  resized: boolean;
  /** L'image des écarts : la nouvelle image, pâlie, et les points changés en rose vif. */
  overlay: Raw;
}

/** L'écart toléré sur une couleur (0 à 255) avant de compter un point comme changé : le grain de l'anticrénelage. */
export const TOLERANCE = 24;

const at = (img: Raw, x: number, y: number): number => (y * img.width + x) * 4;

export function diffImages(before: Raw, after: Raw, tolerance = TOLERANCE): Diff {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const out = new Uint8Array(width * height * 4);
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const inA = x < before.width && y < before.height;
      const inB = x < after.width && y < after.height;
      let differs = !inA || !inB;
      if (!differs) {
        const a = at(before, x, y);
        const b = at(after, x, y);
        for (let c = 0; c < 4 && !differs; c++) differs = Math.abs(before.data[a + c] - after.data[b + c]) > tolerance;
      }
      if (differs) {
        changed++;
        out[o] = 255;
        out[o + 1] = 0;
        out[o + 2] = 170;
        out[o + 3] = 255;
      } else {
        // La nouvelle image, en gris pâle : on voit où l'on est sans que rien ne dispute l'œil aux points roses.
        const b = at(after, x, y);
        const grey = Math.round(0.3 * after.data[b] + 0.59 * after.data[b + 1] + 0.11 * after.data[b + 2]);
        const pale = Math.round(40 + grey * 0.35);
        out[o] = pale;
        out[o + 1] = pale;
        out[o + 2] = pale;
        out[o + 3] = 255;
      }
    }
  }
  return { changed, total: width * height, resized: before.width !== after.width || before.height !== after.height, overlay: { data: out, width, height } };
}
