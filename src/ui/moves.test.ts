// Les mouvements du joueur : le fichier converti se relit en mouvements jouables, sur les os du modèle.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clipsOf, type MoveName, type MovesFile } from './moves';

const file = JSON.parse(readFileSync('public/models/mouvements.json', 'utf8')) as MovesFile;

describe('les gestes captés', () => {
  it('se relisent tous, sur des os qui existent dans le modèle du joueur', () => {
    const moves = clipsOf(file);
    expect(moves.size).toBe(Object.keys(file.moves).length);
    const glb = readFileSync('public/models/athlete.glb');
    const nodes = (JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()) as { nodes: { name?: string }[] }).nodes.map((n) => n.name);
    for (const bone of file.bones) expect(nodes).toContain(bone);
    for (const name of ['passe', 'frappe', 'tete', 'plongeon', 'joie', 'poings', 'poing', 'deception', 'blesse', 'attente', 'gardien', 'touche', 'relance', 'degagement', 'controle', 'amorti', 'feinte', 'corner', 'repos', 'marche', 'course'] as MoveName[]) {
      expect(moves.has(name)).toBe(true);
    }
  });

  it('a des rotations valides, et cale chaque frappe et chaque tête sur un contact pendant le geste', () => {
    const moves = clipsOf(file);
    for (const [name, m] of moves) {
      // Une piste par os, plus la place du bassin.
      expect(m.clip.tracks.length).toBe(file.bones.length + 1);
      for (const t of m.clip.tracks.filter((x) => x.name.endsWith('.quaternion'))) {
        for (let i = 0; i < t.values.length; i += 4) {
          const n = Math.hypot(t.values[i], t.values[i + 1], t.values[i + 2], t.values[i + 3]);
          expect(Math.abs(n - 1), `${name} ${t.name}`).toBeLessThan(0.01);
        }
      }
    }
    for (const name of ['passe', 'frappe', 'penalty', 'tete', 'tacle', 'chute', 'touche', 'relance', 'degagement', 'controle', 'amorti', 'feinte', 'corner'] as MoveName[]) {
      const m = moves.get(name)!;
      expect(m.hit).toBeGreaterThan(0.1);
      expect(m.hit).toBeLessThan(m.clip.duration - 0.1);
    }
  });

  it('ignore un mouvement abîmé au lieu de planter', () => {
    const broken: MovesFile = { ...file, moves: { passe: { ...file.moves.passe, q: file.moves.passe.q.slice(0, 10) } } };
    expect(clipsOf(broken).size).toBe(0);
  });
});
