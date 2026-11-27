// Le modèle de joueur animé de la vue 3D : un corps aux proportions humaines, avec un squelette et trois mouvements
// captés sur de vraies personnes (immobile, marche, course), chargé depuis `public/models/joueur.glb`.
// Le modèle n'a pas de texture : chaque sommet est peint selon l'endroit du corps où il se trouve (maillot, short,
// chaussettes, peau, cheveux, chaussures, gants du gardien), aux couleurs de l'équipe.
// La frappe, les bras écartés (fête d'un but, plongeon du gardien) s'ajoutent par-dessus le mouvement capté.
// Origine du fichier : Xbot.glb, dépôt three.js (examples/models/gltf), personnage et mouvements Mixamo (Adobe).

import {
  AnimationMixer, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial, PlaneGeometry, Quaternion,
  SRGBColorSpace, Vector3, type AnimationAction, type AnimationClip, type BufferAttribute, type Object3D, type SkinnedMesh,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

/** Les couleurs d'un joueur. `gloves` : la couleur des gants, pour un gardien (manches longues). */
export interface Look {
  shirt: string;
  /** Le liseré des manches et le haut des chaussettes. */
  trim: string;
  shorts: string;
  socks: string;
  skin: string;
  hair: string;
  gloves: string | null;
}

export interface Body {
  /** À poser dans la scène : le joueur regarde vers les z croissants, les pieds à l'origine. */
  group: Object3D;
  /** Habille le joueur. `key` nomme la tenue ; `look` n'est appelé que la première fois qu'on la voit. */
  wear: (key: string, look: () => Look) => void;
  /** Le numéro dans le dos (0 = aucun). */
  number: (n: number, ink: string) => void;
  /**
   * Fait avancer le mouvement de `step` secondes pour un joueur qui va à `speed` mètres par seconde (à sa taille réelle).
   * `kick` : la jambe droite fouette le ballon (0 à 1). `spread` : les bras s'écartent à l'horizontale (0 à 1).
   * `reach` : les bras se tendent au-dessus de la tête (0 à 1).
   */
  animate: (step: number, speed: number, pose: { kick: number; spread: number; reach: number }) => void;
}

export interface PlayerModel {
  create: () => Body;
  /** Les couleurs des équipes ont changé : les tenues déjà peintes ne valent plus. */
  forget: () => void;
  dispose: () => void;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Peint chaque sommet selon sa place sur le corps au repos : debout, bras tendus à l'horizontale, les pieds à y = 0 et le
 * sommet du crâne à 1,80 m.
 */
function paint(pos: BufferAttribute, look: Look): Float32BufferAttribute {
  const c = {
    shirt: new Color(look.shirt), trim: new Color(look.trim), shorts: new Color(look.shorts), socks: new Color(look.socks),
    skin: new Color(look.skin), hair: new Color(look.hair), boots: new Color('#14181c'), gloves: new Color(look.gloves ?? look.skin),
  };
  // Manches courtes pour les joueurs de champ, longues pour le gardien.
  const sleeve = look.gloves ? 0.66 : 0.4;
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i));
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let col: Color;
    if (x > 0.2 && y > 1.2) col = x < sleeve - 0.035 ? c.shirt : x < sleeve ? c.trim : c.gloves;
    else if (y > 1.5) col = y > 1.74 || (y > 1.6 && z < -0.03) ? c.hair : c.skin;
    else if (y > 0.97) col = c.shirt;
    else if (y > 0.7) col = c.shorts;
    else if (y > 0.5) col = c.skin;
    else if (y > 0.455) col = c.trim;
    else if (y > 0.115) col = c.socks;
    else col = c.boots;
    out[i * 3] = col.r;
    out[i * 3 + 1] = col.g;
    out[i * 3 + 2] = col.b;
  }
  return new Float32BufferAttribute(out, 3);
}

let loading: Promise<GLTF> | null = null;
/** Le fichier n'est téléchargé et lu qu'une fois, puis sert à tous les matchs. */
const fetchModel = (url: string): Promise<GLTF> => (loading ??= new GLTFLoader().loadAsync(url).catch((err: unknown) => {
  loading = null;
  throw err;
}));

const AXIS_X = new Vector3(1, 0, 0);
const AXIS_Z = new Vector3(0, 0, 1);
/** Les bras levés : au repos le bras gauche pointe vers la gauche du joueur, le droit vers sa droite ; on les redresse vers le haut. */
const ARM_UP = [new Quaternion().setFromAxisAngle(AXIS_Z, 1.38), new Quaternion(), new Quaternion().setFromAxisAngle(AXIS_Z, -1.38), new Quaternion()];

export async function loadPlayerModel(url: string): Promise<PlayerModel> {
  const gltf = await fetchModel(url);
  const clipOf = (name: string): AnimationClip => {
    const clip = gltf.animations.find((a) => a.name === name);
    if (!clip) throw new Error(`Mouvement « ${name} » absent du modèle`);
    return clip;
  };
  const clips = { idle: clipOf('idle'), walk: clipOf('walk'), run: clipOf('run') };
  const skinned = (root: Object3D): SkinnedMesh[] => {
    const out: SkinnedMesh[] = [];
    root.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
    });
    return out;
  };
  const bases = skinned(gltf.scene).map((m) => m.geometry);
  if (bases.length === 0) throw new Error('Modèle sans corps');

  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const trash: { dispose: () => void }[] = [material];
  // Une tenue = les mêmes corps, avec leurs propres couleurs : tout le reste (forme, squelette) est partagé.
  let outfits = new Map<string, BufferGeometry[]>();
  const outfit = (key: string, look: () => Look): BufferGeometry[] => {
    let geos = outfits.get(key);
    if (!geos) {
      const colors = look();
      geos = bases.map((base) => {
        const geo = new BufferGeometry();
        for (const name of Object.keys(base.attributes)) geo.setAttribute(name, base.getAttribute(name));
        geo.setIndex(base.index);
        geo.boundingSphere = base.boundingSphere;
        geo.boundingBox = base.boundingBox;
        geo.setAttribute('color', paint(base.getAttribute('position') as BufferAttribute, colors));
        return geo;
      });
      outfits.set(key, geos);
    }
    return geos;
  };
  const numberGeo = new PlaneGeometry(24, 24);
  trash.push(numberGeo);

  const create = (): Body => {
    const group = cloneSkinned(gltf.scene);
    const meshes = skinned(group);
    for (const m of meshes) {
      m.material = material;
      m.castShadow = true;
      // Le mouvement déplace le corps bien au-delà de sa forme au repos : on ne le fait jamais disparaître du champ.
      m.frustumCulled = false;
    }
    const bone = (name: string): Object3D => {
      const b = group.getObjectByName(`mixamorig${name}`);
      if (!b) throw new Error(`Os « ${name} » absent du modèle`);
      return b;
    };
    // Au repos, les bras sont tendus à l'horizontale : c'est vers cette pose qu'on les écarte.
    const arms = ['LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'].map(bone);
    const rest = arms.map((b) => b.quaternion.clone());
    const leg = bone('RightUpLeg');
    const knee = bone('RightLeg');

    // Le numéro, cousu sur le haut du dos : il suit la colonne. Les os du modèle comptent en centimètres.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const g = canvas.getContext('2d');
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    const label = new Mesh(numberGeo, new MeshStandardMaterial({ map, transparent: true, roughness: 0.78, polygonOffset: true, polygonOffsetFactor: -2 }));
    label.position.set(0, 4, -13.2);
    label.rotation.y = Math.PI;
    label.visible = false;
    bone('Spine2').add(label);
    trash.push(map, label.material);
    let shown = '';

    const mixer = new AnimationMixer(group);
    const play = (clip: AnimationClip): AnimationAction => {
      const a = mixer.clipAction(clip);
      a.play();
      // Chacun démarre à un moment différent de son mouvement : onze joueurs au garde-à-vous ne respirent pas ensemble.
      a.time = Math.random() * clip.duration;
      return a;
    };
    const idle = play(clips.idle);
    const walk = play(clips.walk);
    const run = play(clips.run);
    const q = new Quaternion();
    let dressed = '';

    return {
      group,
      wear: (key, look) => {
        if (key === dressed) return;
        dressed = key;
        const geos = outfit(key, look);
        meshes.forEach((m, i) => {
          m.geometry = geos[i];
        });
      },
      number: (n, ink) => {
        label.visible = n > 0;
        const key = `${n}${ink}`;
        if (n <= 0 || key === shown || !g) return;
        shown = key;
        g.clearRect(0, 0, 64, 64);
        g.font = '800 54px "Barlow Condensed", system-ui, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = ink;
        g.fillText(String(n), 32, 36);
        map.needsUpdate = true;
      },
      animate: (step, speed, pose) => {
        // À l'arrêt il respire, puis il marche, puis il court : les trois mouvements se fondent selon sa vitesse.
        const still = 1 - smooth(0.15, 0.9, speed);
        const fast = smooth(1.7, 3.4, speed);
        idle.setEffectiveWeight(still);
        run.setEffectiveWeight(fast);
        walk.setEffectiveWeight(Math.max(0, 1 - still - fast));
        // La foulée suit la vitesse, pour que les pieds ne glissent pas trop sur la pelouse.
        walk.setEffectiveTimeScale(Math.max(0.5, Math.min(1.8, speed / 1.5)));
        run.setEffectiveTimeScale(Math.max(0.75, Math.min(1.5, speed / 4.4)));
        mixer.update(step);
        // À l'arrêt sur image, rien ne bouge : on n'ajoute rien par-dessus la pose en cours.
        if (step <= 0) return;
        if (pose.spread > 0.01) arms.forEach((b, i) => b.quaternion.slerp(rest[i], pose.spread));
        if (pose.reach > 0.01) arms.forEach((b, i) => b.quaternion.slerp(ARM_UP[i], pose.reach));
        if (pose.kick > 0.01) {
          leg.quaternion.multiply(q.setFromAxisAngle(AXIS_X, -1.25 * pose.kick));
          knee.quaternion.slerp(q.identity(), pose.kick * 0.8);
        }
      },
    };
  };

  return {
    create,
    forget: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      outfits = new Map();
    },
    dispose: () => {
      for (const geos of outfits.values()) for (const geo of geos) geo.dispose();
      for (const x of trash) x.dispose();
    },
  };
}
