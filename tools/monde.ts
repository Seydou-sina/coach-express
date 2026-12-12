// Outil de mesure du monde : comment vivent les clubs de l'ordinateur au fil des saisons, sans que le joueur s'en mêle
// (son club joue tout seul, il prolonge seulement ses contrats). Saison après saison et division par division : le
// niveau des clubs (moyenne, plus faible, plus fort), l'âge moyen, la caisse, les recettes, la masse salariale, les
// clubs dans le rouge. Puis le bilan : les champions, les clubs qui ont changé de division, ceux qui ont le plus monté
// ou baissé.
// Lancer avec : npm run monde          (SEASONS=20 SEED=7 npm run monde pour voir plus loin, ou un autre monde)

import { canRenew, expiring, maxYears, renew } from '../src/core/contracts';
import { completeRound, endSeason, startCareer } from '../src/core/game';
import { answerStory, applyReward } from '../src/core/hooks';
import { clubLevel, squadOf, standings } from '../src/core/league';
import { aiWageBill } from '../src/core/rivals';
import { autoSign } from '../src/core/sponsors';
import type { Game } from '../src/core/types';
import { createWorld, DIVISIONS, ROUNDS } from '../src/core/world';

const SEASONS = Number(process.env.SEASONS ?? 15);
const SEED = Number(process.env.SEED ?? 4242);
/** CLUBS=1 : le détail club par club de la Division 1, chaque saison. */
const CLUBS = !!process.env.CLUBS;

const g: Game = createWorld(SEED);
// Le club du joueur : le dernier de la dernière division, pour peser le moins possible sur le monde.
const last = standings(g, DIVISIONS - 1).map((r) => r.clubId).sort((a, b) => clubLevel(g, a) - clubLevel(g, b))[0];
startCareer(g, last);

const ai = (division: number) => g.clubs.filter((c) => c.division === division && c.id !== g.userClubId);
const avg = (xs: number[]): number => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
const pad = (x: number, n = 5): string => String(Math.round(x)).padStart(n);
const f1 = (x: number): string => x.toFixed(1).padStart(5);

const start = new Map(g.clubs.map((c) => [c.id, { division: c.division, level: clubLevel(g, c.id) }]));
const champions: number[] = [];
/** Le niveau moyen de chaque division, saison après saison. */
const trend: number[][] = [];

console.log(`Monde ${SEED}, ${SEASONS} saisons. Niveau = meilleur onze. Montants en k€ par saison.`);
console.log(' saison | div |  niveau moy  min  max | âge  | caisse moy  min   max | recettes  salaires | rouge');
for (let s = 0; s < SEASONS; s++) {
  while (g.round < ROUNDS) {
    autoSign(g);
    if (g.rewards) applyReward(g, 0);
    if (g.story) answerStory(g, 'b');
    if (g.round >= 10) for (const p of expiring(g)) if (canRenew(p)) renew(g, p.id, Math.min(2, maxYears(p)), 'accept');
    completeRound(g);
  }
  const tables = Array.from({ length: DIVISIONS }, (_, d) => standings(g, d));
  champions.push(tables[0][0].clubId);
  const row: number[] = [];
  for (let d = 0; d < DIVISIONS; d++) {
    const cs = ai(d);
    const levels = cs.map((c) => clubLevel(g, c.id));
    const ages = cs.map((c) => avg(squadOf(g, c.id).map((p) => p.age)));
    const cash = cs.map((c) => c.cash ?? 0);
    const bills = cs.map((c) => aiWageBill(g, c.id) * ROUNDS);
    const income = cs.map((c) => c.books?.income ?? 0);
    row.push(avg(levels));
    console.log(
      ` ${String(g.season).padStart(5)}  |  D${d + 1} | ${f1(avg(levels))} ${f1(Math.min(...levels))} ${f1(Math.max(...levels))} | ${avg(ages).toFixed(1)} | ${pad(avg(cash), 7)} ${pad(Math.min(...cash), 6)} ${pad(Math.max(...cash), 6)} | ${pad(avg(income), 7)}  ${pad(avg(bills), 7)} | ${cs.filter((c) => (c.cash ?? 0) < 0).length}`,
    );
  }
  trend.push(row);
  if (CLUBS) {
    for (const r of tables[0]) {
      const c = g.clubs[r.clubId];
      if (c.id === g.userClubId) continue;
      console.log(
        `          ${c.name.padEnd(26)} ${String(r.pts).padStart(3)} pts · niveau ${f1(clubLevel(g, c.id))} · taille ${(c.stature ?? 1).toFixed(2)}${c.backer ? ` (${c.backer.kind})` : ""} · caisse ${pad(c.cash ?? 0, 6)} · recettes ${pad(c.books?.income ?? 0, 6)} · salaires ${pad(aiWageBill(g, c.id) * ROUNDS, 6)}`,
      );
    }
  }
  endSeason(g);
}

console.log('\n=== Bilan ===');
for (let d = 0; d < DIVISIONS; d++) {
  console.log(`Division ${d + 1} : niveau moyen ${trend[0][d].toFixed(1)} → ${trend[trend.length - 1][d].toFixed(1)} (${(trend[trend.length - 1][d] - trend[0][d] >= 0 ? '+' : '')}${(trend[trend.length - 1][d] - trend[0][d]).toFixed(1)})`);
}
const titles = new Map<number, number>();
for (const id of champions) titles.set(id, (titles.get(id) ?? 0) + 1);
console.log(
  `Champions de Division 1 : ${titles.size} clubs différents en ${SEASONS} saisons (${[...titles.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${g.clubs[id].name} ×${n}`).join(', ')})`,
);
// Les clubs étrangers de la Coupe d'Europe arrivent en cours de partie : ils ne sont pas dans la photo de départ.
const firstD1 = g.clubs.filter((c) => start.get(c.id)?.division === 0);
console.log(`Clubs de Division 1 au départ encore en Division 1 : ${firstD1.filter((c) => c.division === 0).length} sur ${firstD1.length}`);
const moved = g.clubs.filter((c) => c.division < DIVISIONS && c.id !== g.userClubId).map((c) => ({ c, by: start.get(c.id)!.division - c.division, gain: clubLevel(g, c.id) - start.get(c.id)!.level }));
const tell = (x: (typeof moved)[number]): string => `${x.c.name} (D${start.get(x.c.id)!.division + 1} → D${x.c.division + 1}, niveau ${start.get(x.c.id)!.level.toFixed(0)} → ${clubLevel(g, x.c.id).toFixed(0)})`;
console.log(`Les plus belles ascensions : ${[...moved].sort((a, b) => b.by - a.by || b.gain - a.gain).slice(0, 3).map(tell).join(' ; ')}`);
console.log(`Les plus lourdes chutes : ${[...moved].sort((a, b) => a.by - b.by || a.gain - b.gain).slice(0, 3).map(tell).join(' ; ')}`);
console.log(`Clubs qui n'ont jamais changé de division : ${moved.filter((x) => x.by === 0).length} sur ${moved.length} (à la fin)`);
