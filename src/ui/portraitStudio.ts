// Le studio des portraits : une petite scène 3D, éclairée comme un studio photo, où l'on pose le modèle du match pour
// photographier chaque joueur. Ce module n'est chargé (avec three.js et le modèle) que s'il manque un portrait : voir
// portraits.ts. Il n'importe de three.js que ce qu'il utilise, pour ne pas grossir le bloc de la 3D.

import { DirectionalLight, HemisphereLight, NoToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, WebGLRenderer } from 'three';
import { BEARDS, HAIR_STYLES, type Appearance } from '../core/looks';
import { loadPlayerModel, type Body, type PlayerModel } from './playerModel';
import type { PortraitAsk } from './portraits';

export interface Studio {
  /** Charge le modèle d'un joueur, s'il ne l'est pas : à attendre avant de le photographier. */
  prepare: (ask: PortraitAsk) => Promise<void>;
  /** Photographie un joueur (son modèle préparé) : son image (adresse « data: »), de `side` points de côté. */
  shoot: (key: string, ask: PortraitAsk, side: number) => string;
  close: () => void;
}

/**
 * Ouvre le studio. `pick` : le modèle d'un joueur (son rang dans `modelUrls`), quand il y en a plusieurs (voir
 * playerChoice.ts). Chaque modèle n'est chargé, et n'a son corps, qu'au premier joueur qui le demande : un écran qui ne
 * montre qu'un portrait n'attend qu'un modèle, et non les huit.
 */
export async function openStudio(modelUrls: string[], pick: (a: Appearance) => number = () => 0): Promise<Studio> {
  const indexOf = (a: Appearance): number => Math.min(modelUrls.length - 1, Math.max(0, pick(a)));
  const loading = new Map<number, Promise<PlayerModel>>();
  const models = new Map<number, PlayerModel>();
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  // Pas de traitement d'image : les teints et les maillots gardent leur vraie couleur.
  renderer.toneMapping = NoToneMapping;
  const scene = new Scene();
  // Une lumière de studio : douce de partout (aucun côté du visage dans le noir), un peu plus vive de face et d'en haut à
  // gauche, un liseré par-derrière qui détache la tête du fond.
  scene.add(new HemisphereLight(0xffffff, 0x8a9690, 2.1));
  const key = new DirectionalLight(0xffffff, 1.5);
  key.position.set(-1.2, 2.2, 2.6);
  scene.add(key);
  const fill = new DirectionalLight(0xffffff, 0.7);
  fill.position.set(2, 1.4, 2);
  scene.add(fill);
  const rim = new DirectionalLight(0xcfe2ff, 1.2);
  rim.position.set(1.6, 2.4, -2.2);
  scene.add(rim);
  const bodies = new Map<number, Body>();
  let shown: Body | null = null;
  const bodyOf = (k: number): Body => {
    let b = bodies.get(k);
    if (!b) {
      const model = models.get(k);
      if (!model) throw new Error(`Modèle ${k} non préparé`);
      b = model.create();
      // De trois quarts : on voit le visage et la coupe.
      b.group.rotation.y = 0.42;
      bodies.set(k, b);
    }
    if (shown !== b) {
      if (shown) scene.remove(shown.group);
      scene.add(b.group);
      shown = b;
    }
    return b;
  };
  const camera = new PerspectiveCamera(22, 1, 0.1, 20);

  return {
    prepare: async (ask) => {
      const k = indexOf(ask.look);
      if (models.has(k)) return;
      let load = loading.get(k);
      if (!load) {
        load = loadPlayerModel(modelUrls[k]);
        loading.set(k, load);
      }
      models.set(k, await load);
    },
    shoot: (k, ask, side) => {
      const a = ask.look;
      const body = bodyOf(indexOf(a));
      const tall = a.height / 180;
      body.build(tall, a.wide);
      body.wear(k, () => ({
        shirt: ask.shirt,
        trim: ask.keeper ? '#1f2937' : ask.trim,
        shorts: ask.trim,
        socks: ask.shirt,
        skin: a.skin,
        hair: a.hair,
        cut: HAIR_STYLES.indexOf(a.style),
        beard: BEARDS.indexOf(a.beard),
        gloves: ask.keeper ? '#f4f6f5' : null,
        pattern: ask.keeper ? 0 : ask.pattern,
        boots: a.boots,
        face: a.face,
        bulk: a.bulk,
        band: a.band,
        sleeves: a.sleeves && !ask.keeper,
        armband: ask.armband,
      }));
      body.number(0, '#000000');
      body.detail(true);
      body.freeze();
      body.animate(0, 0, { kick: 0, spread: 0, reach: 0, plain: true });
      if (canvas.width !== side) renderer.setSize(side, side, false);
      // Le cadre : des épaules au-dessus du crâne (et un peu de marge pour une coiffure en volume), ou le joueur en pied,
      // quelle que soit sa taille.
      const y = ask.full ? 0.93 * tall : 1.665 * tall;
      camera.position.set(0, y + 0.02, (ask.full ? 5.05 : 1.08) * tall);
      camera.lookAt(0, y, 0);
      renderer.render(scene, camera);
      return canvas.toDataURL('image/webp', 0.92);
    },
    close: () => {
      renderer.dispose();
      renderer.forceContextLoss();
      for (const model of models.values()) model.dispose();
    },
  };
}
