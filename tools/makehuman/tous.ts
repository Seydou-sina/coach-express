// Fabrique, prépare et anime tous les joueurs MakeHuman du jeu (la liste : src/ui/makehumanVariants.ts) :
//
//   npx tsx tools/makehuman/tous.ts
//
// Pour chacun : Blender et MPFB le fabriquent (tools/makehuman/fabriquer.py, dans modeles-bruts/makehuman, hors du
// dépôt, avec ses aperçus), puis tools/makehuman/preparer.ts le range dans public/models/makehuman-<n>.glb. Les mouvements
// sont transposés une seule fois, sur le premier (public/models/mouvements-makehuman.json) : tous ont la même carrure
// et la même stature dans leur fichier, et leurs squelettes ne diffèrent que de quelques centimètres (le bilan en fin de
// course le dit).
// Il faut Blender et MPFB dans outils-3d/ (voir le README, « Les joueurs MakeHuman »).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Vector3 } from 'three';
import { MAKEHUMAN_VARIANTS, variantFile } from '../../src/ui/makehumanVariants';
import { footballer } from '../squelette';

const BLENDER = 'outils-3d/blender-5.2.5-windows-x64/blender.exe';
if (!existsSync(BLENDER)) {
  console.error(`Blender absent : ${BLENDER} (voir le README, « Les joueurs MakeHuman »)`);
  process.exit(1);
}
const run = (cmd: string, args: string[], quiet = false): string => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: cmd === 'npx', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    throw new Error(`Échec : ${cmd} ${args.join(' ')}`);
  }
  if (!quiet) for (const line of r.stdout.split('\n')) if (/FABRIQUER : (stature|total|écrit)|Parties|Ko →|mouvements, /.test(line)) console.log(`  ${line.trim()}`);
  return r.stdout;
};

MAKEHUMAN_VARIANTS.forEach((v, k) => {
  const raw = `modeles-bruts/makehuman/joueur-${k + 1}.glb`;
  console.log(`Joueur ${k + 1} : ${v.origine}, ${v.peau}, ${v.cheveux} (graine ${v.graine})`);
  run(BLENDER, ['-b', '--python', 'tools/makehuman/fabriquer.py', '--', '--graine', String(v.graine), '--peau', v.peau, '--cheveux', v.cheveux,
    '--origine', v.origine, '--sortie', raw, '--apercu', resolve(`modeles-bruts/makehuman/joueur-${k + 1}.png`)]);
  run('npx', ['tsx', 'tools/makehuman/preparer.ts', raw, `public/models/${variantFile(k)}`]);
});

console.log('Les mouvements, transposés sur le premier joueur :');
run('npx', ['tsx', 'tools/mouvements.ts', '--cible', `public/models/${variantFile(0)}`, '--sortie', 'public/models/mouvements-makehuman.json']);

// Le bilan : la place de chaque os au repos, comparée à celle du premier joueur (les mouvements partagés supposent les
// mêmes squelettes, à quelques millimètres près).
const placeOf = (file: string): Map<string, Vector3> => {
  const root = footballer(file);
  const out = new Map<string, Vector3>();
  root.traverse((o) => {
    if ((o as { isBone?: boolean }).isBone) out.set(o.name, o.getWorldPosition(new Vector3()));
  });
  return out;
};
const first = placeOf(`public/models/${variantFile(0)}`);
const footOf = (m: Map<string, Vector3>): number => Math.min(m.get('Foot_L')!.y, m.get('Foot_R')!.y);
const tallOf = (m: Map<string, Vector3>): number => m.get('Head')!.y - footOf(m);
console.log('Les squelettes, comparés au premier (ramenés à la même taille) :');
MAKEHUMAN_VARIANTS.forEach((_, k) => {
  const other = placeOf(`public/models/${variantFile(k)}`);
  const s = tallOf(first) / tallOf(other);
  let worst = 0;
  let where = '';
  for (const [name, p] of first) {
    const q = other.get(name);
    if (!q) continue;
    const gap = p.clone().setY(p.y - footOf(first)).distanceTo(q.clone().setY(q.y - footOf(other)).multiplyScalar(s));
    if (gap > worst) {
      worst = gap;
      where = name;
    }
  }
  console.log(`  joueur ${k + 1} : écart le plus grand ${(worst * 100).toFixed(1)} cm (${where})`);
});
