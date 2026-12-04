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
/** Les escaliers qui coupent les gradins en blocs : un tous les `AISLE_EVERY` mètres, larges de deux fois `AISLE_HALF`. */
export const AISLE_EVERY = 15;
export const AISLE_HALF = 0.55;
/**
 * Une case de la texture de foule couvre une rangée de gradins : sa part `TREAD` sur le plat de la marche, le reste sur
 * la contremarche. Le plat porte la teinte `TREAD_SHADE` (la contremarche, 1) : les marches se lisent sur le béton.
 * `STEP_RISE` : la hauteur d'une marche pour un mètre de profondeur (les gradins montent à 30°).
 */
export const TREAD = 0.4;
export const TREAD_SHADE = 0.8;
export const STEP_RISE = Math.tan(Math.PI / 6);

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
 *
 * Les gradins sont de vraies marches (voir `stadiumMesh.ts`) : chaque sommet porte la teinte de sa marche (le plat plus
 * sombre que la contremarche), son abscisse d'escalier et ce que vaut en mètres une unité de cette abscisse (attribut
 * `crowdAisle`), et la direction du terrain (attribut `crowdFacing`). Un spectateur est peint à cheval sur le plat et
 * la contremarche : la part de lui que porte chacun suit
 * ce que la caméra en voit (d'en haut, surtout le plat ; de face, surtout la contremarche), et il paraît entier d'où
 * qu'on le regarde. Là où passe un escalier, du béton à la place des spectateurs ; ses marches se lisent grâce à leur
 * teinte, que les spectateurs, eux, ne prennent pas.
 */
export function liveCrowd(mat: MeshBasicMaterial, u: CrowdUniforms): void {
  mat.vertexColors = true;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 crowdAisle;\nattribute vec2 crowdFacing;\nvarying vec2 vCrowdAisle;\nvarying vec2 vCrowdFacing;\nvarying vec3 vCrowdWorld;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvCrowdAisle = crowdAisle;\nvCrowdFacing = crowdFacing;\nvCrowdWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float crowdTime;',
          'uniform float crowdExcite;',
          'uniform float crowdFill;',
          'uniform vec3 crowdSeat;',
          'varying vec2 vCrowdAisle;',
          'varying vec2 vCrowdFacing;',
          'varying vec3 vCrowdWorld;',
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
          // Sur le plat ou sur la contremarche, et où sur la face (0 devant ou en bas, 1 derrière ou en haut).
          '  bool onTread = vColor.r < 0.9;',
          `  float face = onTread ? local.y / ${TREAD.toFixed(3)} : ( local.y - ${TREAD.toFixed(3)} ) / ${(1 - TREAD).toFixed(3)};`,
          // La part du plat à l'image, vue d'ici : il se voit d'autant plus que la caméra est haute ; la contremarche,
          // d'autant plus que la caméra lui fait face.
          '  vec3 toEye = normalize( cameraPosition - vCrowdWorld );',
          '  float seeTread = max( toEye.y, 0.0 );',
          `  float seeRiser = max( dot( toEye.xz, vCrowdFacing ), 0.0 ) * ${STEP_RISE.toFixed(4)};`,
          '  float split = clamp( seeTread / max( seeTread + seeRiser, 1e-4 ), 0.04, 0.96 );',
          '  local.y = onTread ? face * split : split + face * ( 1.0 - split );',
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
          // La teinte de la marche est pour le béton et les sièges : pas pour les spectateurs.
          '    crowdTexel.rgb /= vColor.rgb;',
          '  }',
          // L'escalier le plus proche, aux bords adoucis (de loin, il ne scintille pas) : du béton éclairé. Sa distance se
          // mesure en vrais mètres (dans un virage, une unité d'abscisse vaut plus au fond qu'au bord).
          `  float aisleD = abs( mod( vCrowdAisle.x + ${(AISLE_EVERY / 2).toFixed(2)}, ${AISLE_EVERY.toFixed(1)} ) - ${(AISLE_EVERY / 2).toFixed(2)} ) * vCrowdAisle.y;`,
          '  float aisleW = fwidth( vCrowdAisle.x ) * vCrowdAisle.y;',
          `  float onAisle = 1.0 - smoothstep( ${AISLE_HALF.toFixed(2)} - aisleW, ${AISLE_HALF.toFixed(2)} + aisleW, aisleD );`,
          '  crowdTexel.rgb = mix( crowdTexel.rgb, vec3( 0.1, 0.104, 0.1 ), onAisle );',
          '  diffuseColor *= crowdTexel;',
          '#endif',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'foule-vivante-marches-2';
}

/**
 * L'excitation de chaque tribune : les supporters d'une équipe sautent quand elle marque (pendant `GOAL_S` secondes,
 * de moins en moins), tout le monde se lève sur une occasion.
 */
export const GOAL_S = 9;
export function crowdExcite(cheer: number, chance: boolean): number {
  return Math.max(Math.min(1, cheer), chance ? 0.35 : 0);
}
