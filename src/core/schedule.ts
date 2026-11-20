import { shuffle, type Rng } from './rng';
import type { Fixture } from './types';

/**
 * Calendrier aller-retour (méthode du cercle, dite « de Berger »).
 * Chaque club rencontre tous les autres deux fois : une à domicile, une à l'extérieur.
 */
export function roundRobin(teamIds: number[], rng: Rng): Fixture[] {
  const teams = shuffle(rng, [...teamIds]);
  const n = teams.length;
  const half: Fixture[] = [];
  const rot = teams.slice(1);

  for (let round = 0; round < n - 1; round++) {
    const order = [teams[0], ...rot];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      const aHome = i === 0 ? round % 2 === 0 : i % 2 === 0;
      half.push({ round, home: aHome ? a : b, away: aHome ? b : a, hg: null, ag: null });
    }
    rot.unshift(rot.pop()!);
  }

  const back = half.map<Fixture>((f) => ({
    round: f.round + n - 1,
    home: f.away,
    away: f.home,
    hg: null,
    ag: null,
  }));
  return [...half, ...back];
}
