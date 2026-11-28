// Le filet d'un but : une toile de mailles reliées par des ressorts, tendue entre la barre, les tubes du fond et le sol.
// Le ballon qui entre la creuse là où il arrive ; elle ondule, puis revient en place. Rien ici ne change le match : c'est
// seulement ce que montre la vue 3D.
//
// La toile suit le profil du filet : le toit, de la barre transversale au tube du haut du fond (à `DEPTH` mètres derrière
// la ligne), puis le fond, de ce tube jusqu'au sol. Les bords sont tenus : la barre, le tube du fond, le sol et les deux
// côtés. Entre deux buts, la toile ne bouge plus : on ne la calcule que lorsqu'elle vient d'être touchée.

import { BufferAttribute, BufferGeometry, Mesh, type Material } from 'three';

/** Profondeur du but (m), hauteur et demi-largeur intérieures. */
export const DEPTH = 2;
const HEIGHT = 2.44;
const HALF = 3.66;
/** Mailles : en largeur, sur le toit, et sur le fond. */
const NX = 25;
const ROOF = 6;
const BACK = 9;
const NY = ROOF + BACK + 1;
/** Pas de calcul (s), passes de rappel des ressorts, et amortissement par pas (fort : un filet ne rebondit pas). */
const STEP = 1 / 60;
const PASSES = 2;
/** Le mou du filet : une maille peut s'écarter de sa voisine de 15 % de plus qu'au repos avant de tirer dessus. */
const SLACK = 1.15;
/** La raideur des mailles : la part de l'étirement corrigée à chaque passe. */
const STIFF = 0.5;
const DAMP = 0.88;
/** Le rappel de chaque maille vers sa place au repos, par pas : faible, pour que le filet retombe sans rebondir. */
const BACK_PULL = 0.005;
const GRAVITY = -3;

export interface GoalNet {
  mesh: Mesh;
  /** Le ballon entre : `z` sa position en largeur (m, 0 au milieu du but), `y` sa hauteur, `power` de 0 à 1. */
  hit: (z: number, y: number, power: number) => void;
  /** Fait vivre la toile pendant `dt` secondes (temps du match : nul à l'arrêt sur image). */
  update: (dt: number) => void;
  dispose: () => void;
}

/**
 * Le filet d'un but dont la ligne est en `gx` (coordonnée de la vue 3D) et qui s'ouvre vers `d` (−1 ou +1 : le côté
 * opposé au terrain).
 */
export function createGoalNet(gx: number, d: 1 | -1, material: Material): GoalNet {
  const count = NX * NY;
  const rest = new Float32Array(count * 3);
  // La forme au repos : le toit à plat, puis le fond à la verticale.
  for (let j = 0; j < NY; j++) {
    const roof = j <= ROOF;
    const x = roof ? gx + d * (DEPTH * j) / ROOF : gx + d * DEPTH;
    const y = roof ? HEIGHT : HEIGHT * (1 - (j - ROOF) / BACK);
    for (let i = 0; i < NX; i++) {
      const k = (j * NX + i) * 3;
      rest[k] = x;
      rest[k + 1] = y;
      rest[k + 2] = -HALF + (2 * HALF * i) / (NX - 1);
    }
  }
  const pos = rest.slice();
  const prev = rest.slice();
  // Les points tenus : la barre (première rangée), le tube du haut du fond, le sol (dernière rangée), et les deux côtés.
  const pinned = new Uint8Array(count);
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      if (j === 0 || j === ROOF || j === NY - 1 || i === 0 || i === NX - 1) pinned[j * NX + i] = 1;
    }
  }
  // Les ressorts : chaque maille à sa voisine de droite et à celle du dessous, à leur distance au repos.
  const links: number[] = [];
  const lengths: number[] = [];
  const link = (a: number, b: number): void => {
    links.push(a, b);
    lengths.push(SLACK * Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2]));
  };
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      const a = j * NX + i;
      if (i + 1 < NX) link(a, a + 1);
      if (j + 1 < NY) link(a, a + NX);
    }
  }

  const geo = new BufferGeometry();
  const attr = new BufferAttribute(pos, 3);
  geo.setAttribute('position', attr);
  // Les mailles de la texture : une tous les trente centimètres environ, en largeur comme le long du profil.
  const uv = new Float32Array(count * 2);
  const along = (j: number): number => (j <= ROOF ? (DEPTH * j) / ROOF : DEPTH + (HEIGHT * (j - ROOF)) / BACK);
  for (let j = 0; j < NY; j++) {
    for (let i = 0; i < NX; i++) {
      uv[(j * NX + i) * 2] = ((2 * HALF * i) / (NX - 1)) / 0.305;
      uv[(j * NX + i) * 2 + 1] = along(j) / 0.305;
    }
  }
  geo.setAttribute('uv', new BufferAttribute(uv, 2));
  const index: number[] = [];
  for (let j = 0; j + 1 < NY; j++) {
    for (let i = 0; i + 1 < NX; i++) {
      const a = j * NX + i;
      index.push(a, a + NX, a + 1, a + 1, a + NX, a + NX + 1);
    }
  }
  geo.setIndex(index);
  geo.computeBoundingSphere();
  const mesh = new Mesh(geo, material);
  // La toile bouge au-delà de sa forme au repos : on ne la retire jamais du champ de la caméra.
  mesh.frustumCulled = false;

  let awake = 0;
  let spare = 0;

  const tick = (): void => {
    // Chaque maille libre garde son élan (amorti) et subit un peu de pesanteur…
    for (let n = 0; n < count; n++) {
      if (pinned[n]) continue;
      const k = n * 3;
      for (let c = 0; c < 3; c++) {
        const now = pos[k + c];
        pos[k + c] += (now - prev[k + c]) * DAMP + (c === 1 ? GRAVITY * STEP * STEP : 0);
        prev[k + c] = now;
      }
    }
    // … puis les ressorts la ramènent vers ses voisines, et une légère tension vers sa place au repos.
    for (let p = 0; p < PASSES; p++) {
      for (let l = 0; l < lengths.length; l++) {
        const a = links[2 * l] * 3;
        const b = links[2 * l + 1] * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const dist = Math.hypot(dx, dy, dz) || 1e-6;
        // Les mailles se tendent mais ne s'allongent pas : seul l'étirement est corrigé.
        if (dist <= lengths[l]) continue;
        const pa = pinned[links[2 * l]] ? 0 : 1;
        const pb = pinned[links[2 * l + 1]] ? 0 : 1;
        if (pa + pb === 0) continue;
        const f = (STIFF * (dist - lengths[l])) / dist / (pa + pb);
        pos[a] += dx * f * pa;
        pos[a + 1] += dy * f * pa;
        pos[a + 2] += dz * f * pa;
        pos[b] -= dx * f * pb;
        pos[b + 1] -= dy * f * pb;
        pos[b + 2] -= dz * f * pb;
      }
    }
    for (let n = 0; n < count * 3; n++) pos[n] += (rest[n] - pos[n]) * BACK_PULL;
  };

  return {
    mesh,
    hit: (z, y, power) => {
      const pz = Math.max(-HALF + 0.3, Math.min(HALF - 0.3, z));
      const py = Math.max(0.2, Math.min(HEIGHT - 0.1, y));
      // Le ballon creuse le fond autour du point d'impact, d'autant plus qu'il arrive fort ; s'il arrive haut, le toit
      // se soulève aussi.
      for (let j = ROOF; j < NY; j++) {
        for (let i = 0; i < NX; i++) {
          const n = j * NX + i;
          if (pinned[n]) continue;
          const k = n * 3;
          const r = Math.hypot(rest[k + 2] - pz, rest[k + 1] - py);
          const push = Math.exp(-(r * r) / 0.9) * power;
          pos[k] += d * 0.55 * push;
          prev[k] = pos[k] - d * 0.11 * push;
        }
      }
      if (py > HEIGHT - 0.7) {
        for (let j = 1; j < ROOF; j++) {
          for (let i = 1; i < NX - 1; i++) {
            const k = (j * NX + i) * 3;
            const r = Math.abs(rest[k + 2] - pz);
            const lift = Math.exp(-(r * r) / 1.2) * power * ((j / ROOF) * 0.35);
            pos[k + 1] += lift;
            prev[k + 1] = pos[k + 1] - lift * 0.2;
          }
        }
      }
      awake = 4;
    },
    update: (dt) => {
      if (awake <= 0 || dt <= 0) return;
      awake -= dt;
      spare = Math.min(spare + dt, STEP * 6);
      while (spare >= STEP) {
        tick();
        spare -= STEP;
      }
      if (awake <= 0) {
        // Revenue au calme : elle reprend exactement sa forme au repos, et on ne la calcule plus.
        pos.set(rest);
        prev.set(rest);
      }
      attr.needsUpdate = true;
    },
    dispose: () => geo.dispose(),
  };
}
