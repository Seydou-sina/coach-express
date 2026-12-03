// Le flou d'arrière-plan des plans serrés : ce qui est loin du point visé devient flou, comme avec un téléobjectif.
//
// C'est le filtre « bokeh » de three.js (BokehShader), allégé pour les téléphones, où il limitait le nombre d'images :
// - les distances viennent de la profondeur que l'image vient d'écrire (une texture de profondeur jointe à l'image
//   intermédiaire), au lieu d'un second dessin de toute la scène ;
// - un point déjà net (son flou ferait moins d'un demi-pixel) garde sa couleur, sans rien lire d'autre : les joueurs et
//   le terrain près du point visé ne coûtent presque rien ;
// - un point flou lit l'image 19 fois (un point au centre, douze sur un cercle, six sur un cercle plus petit), au lieu
//   de 41 : le rayon du flou ne dépasse pas quelques pixels, et l'œil n'y voit pas la différence.
// Ce qu'on voit au travers ne compte pas dans la profondeur : les trous des filets et des cheveux ne sont pas dessinés
// (`alphaTest`), et la pluie, la neige et la traînée du ballon n'écrivent pas leur profondeur (`depthWrite: false`).
//
// Deux autres versions servent au test de l'image (Pitch3D.tsx), pour comparer sur un appareil donné, dans les mêmes
// conditions : la même sans le tri des points nets (sur certaines cartes de téléphone, un embranchement dans le
// programme de dessin coûte plus qu'il ne fait gagner), et le filtre d'origine de three.js, à 41 lectures.

import { ShaderMaterial, type PerspectiveCamera, type Texture, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { BokehShader } from 'three/addons/shaders/BokehShader.js';

/** Les versions du filtre : `tri` (celle du jeu), `leger` (la même sans le tri des points nets), `origine` (three.js). */
export type FocusFilter = 'tri' | 'leger' | 'origine';

/** Le rayon du cercle extérieur, en part du flou (comme le filtre de three.js). */
const OUTER = 0.4;

/** Les lectures autour du point : `n` directions régulières sur un cercle de rayon `r` (part du flou), tournées de `turn`. */
const ring = (n: number, r: number, turn: number): [number, number][] =>
  Array.from({ length: n }, (_, k) => {
    const a = (2 * Math.PI * k) / n + turn;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
const TAPS = [...ring(12, OUTER, 0), ...ring(6, OUTER * 0.55, Math.PI / 6)];

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`;

/**
 * Le programme du filtre allégé. `skipSharp` : un point net garde sa couleur sans autre lecture. Les lectures se font
 * alors à niveau de détail fixe (`textureLod`) : après un embranchement, une lecture ordinaire demande à la carte
 * graphique des calculs entre points voisins qui peuvent la ralentir.
 */
const fragment = (skipSharp: boolean): string => {
  const read = (uv: string): string => (skipSharp ? `textureLod( tColor, ${uv}, 0.0 )` : `texture2D( tColor, ${uv} )`);
  const depth = skipSharp ? 'textureLod( tDepth, vUv, 0.0 )' : 'texture2D( tDepth, vUv )';
  const taps = TAPS.map(([x, y]) => `col += ${read(`vUv + vec2( ${x.toFixed(4)}, ${y.toFixed(4)} ) * spread`)};`);
  return /* glsl */ `
#include <common>
#include <packing>
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform float focus;
uniform float aperture;
uniform float maxblur;
uniform float aspect;
uniform float nearClip;
uniform float farClip;
uniform float sharp;
void main() {
  vec4 center = ${read('vUv')};
  float viewZ = perspectiveDepthToViewZ( ${depth}.x, nearClip, farClip );
  // viewZ est négatif devant la caméra : c'est l'écart au point visé.
  float blur = clamp( ( focus + viewZ ) * aperture, -maxblur, maxblur );
  ${skipSharp ? 'if ( abs( blur ) < sharp ) { gl_FragColor = vec4( center.rgb, 1.0 ); return; }' : ''}
  vec2 spread = vec2( 1.0, aspect ) * blur;
  vec4 col = center;
  ${taps.join('\n  ')}
  gl_FragColor = vec4( col.rgb / ${(TAPS.length + 1).toFixed(1)}, 1.0 );
}`;
};

export class FocusPass extends Pass {
  readonly uniforms: {
    tColor: { value: Texture | null };
    tDepth: { value: Texture | null };
    focus: { value: number };
    aperture: { value: number };
    maxblur: { value: number };
    aspect: { value: number };
    nearClip: { value: number };
    farClip: { value: number };
    /** Sous ce flou (part de la largeur de l'image), un point est net : un demi-pixel sur le cercle extérieur. */
    sharp: { value: number };
  };
  /** La version du filtre qui dessine (le test de l'image en essaie d'autres). */
  filter: FocusFilter = 'tri';
  private readonly materials: Record<FocusFilter, ShaderMaterial>;
  private readonly quad: FullScreenQuad;

  constructor(
    private readonly camera: PerspectiveCamera,
    params: { focus: number; aperture: number; maxblur: number },
  ) {
    super();
    this.uniforms = {
      tColor: { value: null },
      tDepth: { value: null },
      focus: { value: params.focus },
      aperture: { value: params.aperture },
      maxblur: { value: params.maxblur },
      aspect: { value: 1 },
      nearClip: { value: camera.near },
      farClip: { value: camera.far },
      sharp: { value: 0 },
    };
    // Chaque version n'est compilée qu'à sa première image.
    this.materials = {
      tri: new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: fragment(true) }),
      leger: new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: fragment(false) }),
      // Le filtre de three.js, lisant la même texture de profondeur (et non une profondeur tassée dans une couleur).
      origine: new ShaderMaterial({
        defines: { ...BokehShader.defines, DEPTH_PACKING: 0 },
        uniforms: this.uniforms,
        vertexShader: BokehShader.vertexShader,
        fragmentShader: BokehShader.fragmentShader,
      }),
    };
    this.quad = new FullScreenQuad(this.materials.tri);
  }

  override render(renderer: WebGLRenderer, writeBuffer: WebGLRenderTarget, readBuffer: WebGLRenderTarget): void {
    this.uniforms.tColor.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.nearClip.value = this.camera.near;
    this.uniforms.farClip.value = this.camera.far;
    this.quad.material = this.materials[this.filter];
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (!this.renderToScreen) renderer.clear();
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
  }

  override setSize(width: number, height: number): void {
    this.uniforms.aspect.value = width / height;
    this.uniforms.sharp.value = 0.5 / (OUTER * Math.max(1, width));
  }

  override dispose(): void {
    for (const m of Object.values(this.materials)) m.dispose();
    this.quad.dispose();
  }
}
