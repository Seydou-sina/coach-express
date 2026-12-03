// Le match de démonstration de l'écran d'accueil : deux clubs de Division 1 tirés au sort, un match joué en entier par
// le moteur par temps forts (rapide), puis enregistré en fichier rejouable. L'accueil en montre les temps forts en boucle.
// Rien ici ne touche au navigateur : on peut le lancer dans les tests.

import { teamInit } from '../core/game';
import { playerMap, squadOf } from '../core/league';
import { controlShare, createMatch, stepMinute } from '../core/match';
import { hashSeed, makeRng, shuffle } from '../core/rng';
import { createWorld } from '../core/world';
import { recordMatch, type LineupStep, type MatchFile } from './replay';

/** Un match de démonstration (le même pour la même graine), avec au moins deux buts si possible. */
export function demoMatchFile(seed: number): MatchFile {
  let best: MatchFile | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const s = hashSeed(seed, attempt, 4040);
    const g = createWorld(s);
    const rng = makeRng(hashSeed(s, 1));
    const [home, away] = shuffle(rng, g.clubs.filter((c) => c.division === 0 && squadOf(g, c.id).length >= 14).map((c) => c.id));
    const pm = playerMap(g);
    const m = createMatch(s, teamInit(g, home, true, makeRng(hashSeed(s, 2))), teamInit(g, away, true, makeRng(hashSeed(s, 3))));
    const steps: LineupStep[] = [];
    const note = (): void => {
      steps.push({
        minute: m.minute,
        on: [[...m.teams[0].on], [...m.teams[1].on]],
        formation: [m.teams[0].tactic.formation, m.teams[1].tactic.formation],
        share: m.minute > 0 ? controlShare(m, pm) : 0.5,
      });
    };
    note();
    while (!m.finished) {
      stepMinute(m, pm);
      note();
    }
    const file = recordMatch({ m, pm, clubs: [g.clubs[home], g.clubs[away]], title: 'Match de démonstration', weather: 'clear', steps });
    const goals = file.match.score[0] + file.match.score[1];
    if (!best || goals > best.match.score[0] + best.match.score[1]) best = file;
    if (goals >= 2) break;
  }
  return best!;
}
