// Le stade en 3D : sa taille selon le nombre de places, et une foule vivante (sièges vides, supporters qui se lèvent
// sur une occasion et sautent sur un but). Tout est dessiné par la carte graphique, sans modèle à charger.

import type { Color, MeshBasicMaterial } from 'three';

export type StadiumSize = 'petit' | 'moyen' | 'grand';

/** Une tribune : la pente de chacun de ses étages (en mètres, le long des gradins), et si elle a un toit. */
export interface StandPlan {
  tiers: number[];
  roof: boolean;
}

export interface StadiumPlan {
  size: StadiumSize;
  /** La tribune principale, en face de la caméra. */
  main: StandPlan;
  /** Les tribunes derrière les buts. */
  ends: StandPlan;
  /** Les projecteurs sont sur des pylônes aux coins (pas de toit partout pour les porter). */
  masts: boolean;
  /** Longueur de la tribune principale, par rapport à celle d'un grand stade. */
  span: number;
}

/** Au-dessous : un petit stade de quartier ; au-dessous de la seconde limite, un stade moyen ; au-delà, un grand stade. */
export const SMALL_UNDER = 6000;
export const MEDIUM_UNDER = 16000;

/** La forme du stade selon son nombre de places : un étage sans toit derrière les buts, ou deux étages couverts partout. */
export function stadiumPlan(capacity: number): StadiumPlan {
  if (capacity < SMALL_UNDER) return { size: 'petit', main: { tiers: [11], roof: true }, ends: { tiers: [6], roof: false }, masts: true, span: 0.72 };
  if (capacity < MEDIUM_UNDER) return { size: 'moyen', main: { tiers: [18], roof: true }, ends: { tiers: [13], roof: true }, masts: false, span: 1 };
  return { size: 'grand', main: { tiers: [18, 16], roof: true }, ends: { tiers: [18, 16], roof: true }, masts: false, span: 1 };
}

/** Un étage de gradins : sa pente, sa hauteur et son recul au départ, sa hauteur et son recul en haut. */
export interface Tier {
  slope: number;
  y0: number;
  z0: number;
  top: number;
  back: number;
}

/**
 * Les étages d'une tribune, du bas vers le haut. Les gradins montent à 30° en s'éloignant du terrain ; un étage
 * commence 2,6 m au-dessus et 0,9 m derrière le précédent (la place du bandeau entre les deux).
 */
export function tierLayout(slopes: number[]): Tier[] {
  const out: Tier[] = [];
  let y0 = 1.3;
  let z0 = 0;
  for (const slope of slopes) {
    const top = y0 + slope / 2;
    const back = z0 - slope * 0.866;
    out.push({ slope, y0, z0, top, back });
    y0 = top + 2.6;
    z0 = back - 0.9;
  }
  return out;
}

/** La texture de la foule : 32 spectateurs par rangée, 8 rangées (voir `paintCrowd`). */
export const CROWD_COLS = 32;
export const CROWD_ROWS = 8;

/** Ce que la foule montre à chaque image : l'heure, son excitation (0 calme, 1 but), et la part des sièges occupés. */
export interface CrowdUniforms {
  crowdTime: { value: number };
  crowdExcite: { value: number };
  crowdFill: { value: number };
  /** La couleur des sièges vides. */
  crowdSeat: { value: Color };
}

/**
 * Rend la foule vivante. Chaque case de la texture est un spectateur : selon un tirage propre à la case, sa place est
 * vide (on voit le siège) ou occupée ; un spectateur se balance un peu, se lève quand la foule s'excite et saute sur un
 * but, chacun à son rythme. Le siège reste en place quand il se lève.
 */
export function liveCrowd(mat: MeshBasicMaterial, u: CrowdUniforms): void {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float crowdTime;',
          'uniform float crowdExcite;',
          'uniform float crowdFill;',
          'uniform vec3 crowdSeat;',
          'float crowdHash( vec2 p, vec2 k, float m ) { return fract( sin( dot( p, k ) ) * m ); }',
        ].join('\n'),
      )
      .replace(
        '#include <map_fragment>',
        [
          '#ifdef USE_MAP',
          `  vec2 grid = vec2( ${CROWD_COLS}.0, ${CROWD_ROWS}.0 );`,
          '  vec2 cellUv = vMapUv * grid;',
          '  vec2 cell = floor( cellUv );',
          '  vec2 local = fract( cellUv );',
          // Les dérivées se prennent hors des branches (elles n'y sont pas définies) : elles gardent le bon niveau de
          // détail de la texture, sans liseré aux bords des cases.
          '  vec2 dx = dFdx( vMapUv );',
          '  vec2 dy = dFdy( vMapUv );',
          '  float h1 = crowdHash( cell, vec2( 12.9898, 78.233 ), 43758.5453 );',
          '  float h2 = crowdHash( cell, vec2( 39.3468, 11.135 ), 24634.6345 );',
          '  float h3 = crowdHash( cell, vec2( 73.156, 52.235 ), 15731.743 );',
          // Le fond de la tribune (#17231d) et le dossier du siège (le bas de la case), en couleurs linéaires.
          '  vec3 back = vec3( 0.0086, 0.0168, 0.0123 );',
          '  float seatTop = 0.19;',
          '  vec4 crowdTexel;',
          // Les places vides vont par blocs (des groupes d'amis, des abonnés), et les rangs du fond se vident d'abord.
          '  float block = crowdHash( floor( cell / vec2( 6.0, 3.0 ) ), vec2( 5.17, 91.3 ), 31457.12 );',
          '  float occ = mix( h2, block, 0.55 ) + 0.08 * clamp( cell.y / 14.0 - 0.5, -0.5, 0.5 );',
          '  if ( occ > crowdFill ) {',
          // Une place vide : le siège, assise et dossier, à la couleur du club.
          '    crowdTexel = vec4( local.y < seatTop ? crowdSeat * 0.62 : local.y < 0.42 ? crowdSeat : back, 1.0 );',
          '  } else {',
          '    float up = 0.012 * sin( crowdTime * 1.7 + h1 * 6.2832 );',
          '    if ( h3 < crowdExcite * 1.15 ) up += crowdExcite * 0.15 * max( 0.0, sin( crowdTime * ( 8.0 + 3.0 * h3 ) + h1 * 6.2832 ) ) + crowdExcite * 0.04;',
          '    float ly = local.y - up;',
          '    if ( local.y < seatTop ) crowdTexel = textureGrad( map, ( cell + local ) / grid, dx, dy );',
          '    else if ( ly < seatTop ) crowdTexel = vec4( back, 1.0 );',
          '    else crowdTexel = textureGrad( map, ( cell + vec2( local.x, ly ) ) / grid, dx, dy );',
          '  }',
          '  diffuseColor *= crowdTexel;',
          '#endif',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'foule-vivante';
}

/**
 * L'excitation de chaque tribune : les supporters d'une équipe sautent quand elle marque (pendant `GOAL_S` secondes,
 * de moins en moins), tout le monde se lève sur une occasion.
 */
export const GOAL_S = 9;
export function crowdExcite(cheer: number, chance: boolean): number {
  return Math.max(Math.min(1, cheer), chance ? 0.35 : 0);
}
