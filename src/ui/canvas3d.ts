// Deux petites aides de dessin pour la 3D : un canevas à peindre (une texture faite par le code), et une surface dont la
// texture se répète.

import type { BufferGeometry } from 'three';

/** Un canevas de la taille voulue, et de quoi y peindre. */
export function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('Canevas indisponible');
  return [c, g];
}

/** Répète la texture d'une surface : `ru` fois en large, `rv` fois en haut. */
export function tile<T extends BufferGeometry>(geo: T, ru: number, rv: number): T {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ru, uv.getY(i) * rv);
  return geo;
}
