// La comparaison de deux images : ce qui compte comme un changement, et ce que montre l'image des écarts.

import { describe, expect, it } from 'vitest';
import { diffImages, TOLERANCE, type Raw } from './pixels';

/** Une image unie. */
const flat = (width: number, height: number, [r, g, b]: [number, number, number]): Raw => {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([r, g, b, 255], i * 4);
  return { data, width, height };
};
const paint = (img: Raw, x: number, y: number, [r, g, b]: [number, number, number]): void => img.data.set([r, g, b, 255], (y * img.width + x) * 4);
const pixel = (img: Raw, x: number, y: number): number[] => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

describe('la comparaison de deux captures', () => {
  it('deux images identiques : aucun point changé', () => {
    const d = diffImages(flat(8, 6, [20, 40, 30]), flat(8, 6, [20, 40, 30]));
    expect(d.changed).toBe(0);
    expect(d.total).toBe(48);
    expect(d.resized).toBe(false);
  });

  it('le grain de l’anticrénelage est toléré, un vrai changement est compté et montré en rose', () => {
    const before = flat(8, 6, [100, 100, 100]);
    const after = flat(8, 6, [100, 100, 100]);
    paint(after, 1, 1, [100 + TOLERANCE, 100, 100]);
    paint(after, 5, 4, [100 + TOLERANCE + 1, 100, 100]);
    const d = diffImages(before, after);
    expect(d.changed).toBe(1);
    expect(pixel(d.overlay, 5, 4)).toEqual([255, 0, 170, 255]);
    // Le reste : la nouvelle image, en gris pâle.
    const [r, g, b] = pixel(d.overlay, 1, 1);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeLessThan(120);
  });

  it('une page qui s’allonge : tout ce qui dépasse est compté comme changé', () => {
    const d = diffImages(flat(8, 6, [0, 0, 0]), flat(8, 9, [0, 0, 0]));
    expect(d.resized).toBe(true);
    expect(d.total).toBe(72);
    expect(d.changed).toBe(24);
    expect(d.overlay.height).toBe(9);
    expect(pixel(d.overlay, 0, 8)).toEqual([255, 0, 170, 255]);
  });
});
