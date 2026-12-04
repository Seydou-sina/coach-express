// Le stade en 3D, pièce par pièce : des marches qui montent comme les gradins, des virages qui prolongent exactement les
// tribunes, des escaliers là où il faut, un profil fermé pour les côtés, un ciel plus clair à l'horizon.

import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  alongRoof, band, bowlOf, CORNER_R, cornerPath, END_FRONT, lattice, latticeRise, NO_AISLE, nightSky, placeOf, rod, roofAt, rowsOf, SIDE_FRONT, sideProfile, slab,
  spanPath, splitStand, standShape, stays, straightPath, sweepSteps, tierSteps,
} from './stadiumMesh';
import { MEDIUM_UNDER, SMALL_UNDER, stadiumPlan, TREAD, tierLayout } from './stands';

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

describe('le stade en 3D, pièce par pièce', () => {
  it('pose chaque rangée en un plat puis une contremarche, jusqu’au haut de l’étage', () => {
    const [low, high] = tierLayout([18, 16]);
    const segs = tierSteps(low);
    expect(segs).toHaveLength(2 * rowsOf(18));
    // Le plat est à plat et recule ; la contremarche monte d'aplomb.
    for (let i = 0; i < segs.length; i += 2) {
      expect(segs[i].y0).toBe(segs[i].y1);
      expect(segs[i].d1).toBeGreaterThan(segs[i].d0);
      expect(segs[i + 1].d0).toBe(segs[i + 1].d1);
      expect(segs[i + 1].y1).toBeGreaterThan(segs[i + 1].y0);
    }
    const last = segs[segs.length - 1];
    expect(last.y1).toBeCloseTo(low.top, 9);
    expect(last.d1).toBeCloseTo(-low.back, 9);
    // La texture de foule continue d'un étage à l'autre : une rangée de texture par rangée de gradins.
    const up = tierSteps(high, rowsOf(18));
    expect(up[0].v0).toBeCloseTo(last.v1, 9);
    expect(up[0].v1 - up[0].v0).toBeCloseTo(TREAD / 8, 9);
  });

  it('dessine les marches tournées vers le terrain, avec leurs escaliers', () => {
    const t = tierLayout([11])[0];
    const geo = sweepSteps(tierSteps(t), straightPath(40), 1);
    const n = 2 * rowsOf(11);
    expect(geo.getAttribute('position').count).toBe(n * 4);
    for (const name of ['uv', 'color', 'crowdAisle', 'crowdFacing']) expect(geo.getAttribute(name).count).toBe(n * 4);
    // Le terrain est devant la tribune (z positif dans son repère).
    expect(geo.getAttribute('crowdFacing').getY(0)).toBeCloseTo(1, 9);
    const pos = geo.getAttribute('position');
    const idx = geo.getIndex()!;
    const normal = (tri: number): Vector3 => {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, idx.getX(tri * 3 + k)));
      return b.sub(a).cross(c.sub(a)).normalize();
    };
    // Le premier plat regarde le ciel, la première contremarche regarde le terrain (z positif).
    expect(normal(0).y).toBeCloseTo(1, 6);
    expect(normal(2).z).toBeCloseTo(1, 6);
    // Sans escaliers, aucune abscisse n'en croise un.
    const plain = sweepSteps(tierSteps(t), straightPath(40), 1, false);
    const aisle = plain.getAttribute('crowdAisle');
    for (let i = 0; i < aisle.count; i++) expect(aisle.getX(i)).toBe(NO_AISLE);
    // Un muret et un dos de tribune tournés vers le terrain.
    const wall = band(straightPath(40), 1, 0, 0, 1.3);
    expect(wall.getAttribute('normal').getZ(0)).toBeCloseTo(1, 6);
    expect(band(straightPath(40), 1, 0, 0, 1.3, true).getAttribute('normal').getZ(0)).toBeCloseTo(-1, 6);
  });

  it('un petit stade : quatre tribunes séparées, côtés fermés, une tribune basse sans toit côté caméra', () => {
    const bowl = bowlOf(stadiumPlan(SMALL_UNDER - 1));
    expect(bowl.corners).toHaveLength(0);
    expect(bowl.stands.map((s) => s.role).sort()).toEqual(['end', 'end', 'main', 'near']);
    expect(bowl.stands.every((s) => s.sides)).toBe(true);
    const nearStand = bowl.stands.find((s) => s.role === 'near')!;
    expect(nearStand.plan.roof).toBe(false);
    // Les visiteurs derrière le but de gauche.
    expect(bowl.stands.find((s) => s.away)!.x).toBeLessThan(0);
  });

  it('un stade moyen ou grand ferme ses coins : chaque virage prolonge exactement ses deux tribunes', () => {
    for (const capacity of [SMALL_UNDER, MEDIUM_UNDER]) {
      const bowl = bowlOf(stadiumPlan(capacity));
      expect(bowl.corners).toHaveLength(4);
      for (const c of bowl.corners) {
        const path = cornerPath(c);
        for (const d of [0, 5, 20]) {
          // Les deux bouts du virage tombent sur le bout d'une tribune droite, à la même profondeur.
          const ends = [path(0, d), path(1, d)].map(([x, z]) => new Vector3(x, 0, z));
          for (const end of ends) {
            const hit = bowl.stands.some((s) => {
              const sp = straightPath(s.len);
              return [0, 1].some((t) => {
                const [x, z] = sp(t, d);
                return new Vector3(x, 0, z).applyMatrix4(placeOf(s)).distanceTo(end) < 1e-6;
              });
            });
            expect(hit).toBe(true);
          }
        }
        // Le bord avant du virage reste à son rayon autour de son axe.
        const [x, z] = path(0.5, 0);
        expect(Math.hypot(x - c.ax, z - c.az)).toBeCloseTo(CORNER_R, 9);
      }
      // Les tribunes droites s'arrêtent là où commencent les virages.
      const main = bowl.stands.find((s) => s.role === 'main')!;
      expect(main.len / 2).toBeCloseTo(END_FRONT - CORNER_R, 9);
      expect(main.z).toBe(-SIDE_FRONT);
    }
    // Le stade moyen : sa tribune principale, plus haute que les virages, montre ses côtés ; le grand, non.
    expect(bowlOf(stadiumPlan(SMALL_UNDER)).stands.find((s) => s.role === 'main')!.sides).toBe(true);
    expect(bowlOf(stadiumPlan(MEDIUM_UNDER)).stands.find((s) => s.role === 'main')!.sides).toBe(false);
    // Côté caméra, pas de toit : il cacherait les bancs dans le plan large.
    const grand = bowlOf(stadiumPlan(MEDIUM_UNDER));
    expect(grand.stands.find((s) => s.role === 'near')!.plan.roof).toBe(false);
    expect(grand.corners.filter((c) => c.az > 0).every((c) => !c.plan.roof)).toBe(true);
  });

  it('un stade aux coins ouverts : quatre tribunes séparées, côtés fermés, le kop derrière le but de droite', () => {
    const plan = Array.from({ length: 40 }, (_, i) => stadiumPlan(9000, { seed: i + 1, name: '', vip: 0, loges: 0, works: null })).find((p) => p.kop)!;
    expect(plan.corners).toBe(false);
    const bowl = bowlOf(plan);
    expect(bowl.corners).toHaveLength(0);
    expect(bowl.stands.every((s) => s.sides)).toBe(true);
    const ends = bowl.stands.filter((s) => s.role === 'end');
    expect(ends.find((s) => s.x > 0)!.plan).toBe(plan.kop);
    expect(ends.find((s) => s.x < 0)!.plan).toBe(plan.ends);
    // La place des virages reste vide : les tribunes s'arrêtent là où ils commenceraient.
    const main = bowl.stands.find((s) => s.role === 'main')!;
    expect(main.len / 2).toBeCloseTo(END_FRONT - CORNER_R, 9);
    expect(ends[0].len / 2).toBeCloseTo(SIDE_FRONT - CORNER_R, 9);
  });

  it("coupe une tribune en morceaux qui se suivent, sans décaler ses escaliers", () => {
    expect(splitStand(100, 0)).toEqual([[-50, 50, false]]);
    expect(splitStand(100, 60)).toEqual([[-50, 50, true]]);
    const parts = splitStand(100, 15);
    expect(parts.map(([, , c]) => c)).toEqual([false, true, false]);
    for (let i = 1; i < parts.length; i++) expect(parts[i][0]).toBe(parts[i - 1][1]);
    // Un morceau tombe exactement sur la tribune entière : mêmes points, mêmes escaliers, même texture.
    const whole = straightPath(100);
    expect(spanPath(-15, 15)(0.5, 4)).toEqual(whole(0.5, 4));
    spanPath(-15, 15)(1, 7).forEach((v, i) => expect(v).toBeCloseTo(whole(0.65, 7)[i], 9));
  });

  it('garde aux escaliers des virages la même largeur, du bord au fond', () => {
    const c = bowlOf(stadiumPlan(MEDIUM_UNDER)).corners[0];
    const path = cornerPath(c);
    for (const d of [0, 10, 25]) {
      const [x0, z0, , a0, k] = path(0.5, d);
      const [x1, z1, , a1] = path(0.5 + 1e-4, d);
      // Un pas d'abscisse d'escalier, converti en mètres, vaut la distance parcourue sur la marche.
      expect((a1 - a0) * k).toBeCloseTo(Math.hypot(x1 - x0, z1 - z0), 6);
    }
    // Sur une tribune droite, une unité vaut un mètre.
    expect(straightPath(40)(0.3, 5)[4]).toBe(1);
    // La foule reçoit les deux : l'abscisse d'escalier et les mètres par unité.
    const geo = sweepSteps(tierSteps(tierLayout([13])[0]), path, 4);
    expect(geo.getAttribute('crowdAisle').itemSize).toBe(2);
  });

  it('ferme le côté d’une tribune par son profil, et monte le toit vers l’arrière', () => {
    const shape = standShape({ tiers: [18, 16], roof: true });
    const pts = sideProfile(shape);
    expect(pts[0]).toEqual([0, 0]);
    expect(pts[pts.length - 1][1]).toBe(0);
    // Un polygone simple, parcouru dans un seul sens : son aire est celle du profil, sans repli.
    const area = pts.reduce((s, [x, y], i) => {
      const [nx, ny] = pts[(i + 1) % pts.length];
      return s + x * ny - nx * y;
    }, 0) / 2;
    expect(Math.abs(area)).toBeGreaterThan(200);
    // Aucun point en double (le découpage en triangles n'aime pas).
    for (let i = 1; i < pts.length; i++) expect(near(pts[i][0], pts[i - 1][0]) && near(pts[i][1], pts[i - 1][1])).toBe(false);
    expect(Math.max(...pts.map((p) => p[1]))).toBeCloseTo(shape.tall, 9);
    const roof = shape.roof!;
    expect(roofAt(roof, roof.d1)).toBeGreaterThan(roofAt(roof, roof.d0));
    expect(roofAt(roof, (roof.d0 + roof.d1) / 2)).toBeCloseTo(roof.y, 9);
    expect(standShape({ tiers: [13], roof: false }).roof).toBeNull();
  });

  it('relève un toit courbe vers le terrain, et le laisse à sa place à l’arrière', () => {
    const plan = { tiers: [18, 16], roof: true };
    const flat = standShape(plan).roof!;
    const wing = standShape(plan, 'courbe').roof!;
    expect(flat.lift).toBe(0);
    expect(wing.lift).toBeGreaterThan(2);
    expect(roofAt(wing, wing.d1)).toBeCloseTo(roofAt(flat, flat.d1), 9);
    expect(roofAt(wing, wing.d0)).toBeCloseTo(roofAt(flat, flat.d1) + wing.lift, 9);
    // De plus en plus haut vers l'avant, de plus en plus vite.
    const ys = [0, 0.25, 0.5, 0.75, 1].map((k) => roofAt(wing, wing.d1 - k * (wing.d1 - wing.d0)));
    for (let i = 1; i < ys.length; i++) expect(ys[i]).toBeGreaterThan(ys[i - 1]);
    expect(ys[4] - ys[3]).toBeGreaterThan(ys[1] - ys[0]);
    // Les autres formes gardent le toit plat ; un toit court se courbe à peine.
    for (const form of ['poutre', 'treillis', 'haubans'] as const) expect(standShape(plan, form).roof!.lift).toBe(0);
    expect(standShape({ tiers: [10], roof: true }, 'courbe').roof!.lift).toBeLessThan(wing.lift);
  });

  it('pose la tôle d’un toit courbe en bandes qui suivent sa courbe', () => {
    const roof = standShape({ tiers: [18, 16], roof: true }, 'courbe').roof!;
    const geo = slab(straightPath(40), 2, roof.d0, roof.d1, (d) => roofAt(roof, d), false, 1, 8);
    const pos = geo.getAttribute('position');
    expect(pos.count).toBe(3 * 9);
    expect(geo.getIndex()!.count).toBe(2 * 8 * 6);
    // Chaque sommet est sur la courbe.
    for (let i = 0; i < pos.count; i++) expect(pos.getY(i)).toBeCloseTo(roofAt(roof, -pos.getZ(i)), 5);
    // Le dessus regarde le ciel, le dessous le sol.
    const up = (g: typeof geo): number => g.getAttribute('normal').getY(0);
    expect(up(geo)).toBeGreaterThan(0.5);
    expect(up(slab(straightPath(40), 2, roof.d0, roof.d1, (d) => roofAt(roof, d), true, 1, 8))).toBeLessThan(-0.5);
    // Une seule bande : la dalle d'avant, sommet pour sommet.
    expect(slab(straightPath(40), 2, roof.d0, roof.d1, () => 0).getAttribute('position').count).toBe(6);
    // Les nervures courbes suivent le toit d'un bout à l'autre, sans trou.
    const ribs = alongRoof(straightPath(40), 0.5, roof, -0.75, 4, 0.3);
    expect(ribs).toHaveLength(4);
    for (let i = 1; i < ribs.length; i++) expect(ribs[i][0]).toEqual(ribs[i - 1][1]);
    expect(-ribs[0][0][2]).toBeCloseTo(roof.d0 + 0.3, 9);
    expect(-ribs[3][1][2]).toBeCloseTo(roof.d1 - 0.3, 9);
    for (const [a] of ribs) expect(a[1]).toBeCloseTo(roofAt(roof, -a[2]) - 0.75, 9);
  });

  it('dresse un treillis sur la poutre du bord : montants, diagonales en V et en Λ, membrure', () => {
    const roof = standShape({ tiers: [18, 16], roof: true }, 'treillis').roof!;
    const rise = latticeRise(roof);
    expect(rise).toBeGreaterThanOrEqual(1.8);
    expect(rise).toBeLessThanOrEqual(3.2);
    const { posts, braces, chord } = lattice(straightPath(90), roof.d0 + 0.25, 30, 30 + rise, 20);
    expect([posts.length, braces.length, chord.length]).toEqual([21, 20, 20]);
    // Les diagonales montent puis descendent, d'un montant au suivant.
    expect(braces[0][1][1]).toBeGreaterThan(braces[0][0][1]);
    expect(braces[1][1][1]).toBeLessThan(braces[1][0][1]);
    for (const [a, b] of [...posts, ...braces, ...chord]) {
      for (const p of [a, b]) {
        expect(p[1]).toBeGreaterThanOrEqual(30);
        expect(p[1]).toBeLessThanOrEqual(30 + rise);
        expect(p[2]).toBeCloseTo(-(roof.d0 + 0.25), 9);
      }
    }
    expect(chord[0][0][0]).toBeCloseTo(-45, 9);
    expect(chord[19][1][0]).toBeCloseTo(45, 9);
    // Dans un virage, le treillis suit l'arc.
    const c = bowlOf(stadiumPlan(MEDIUM_UNDER)).corners[0];
    const arc = lattice(cornerPath(c), 6, 30, 32, 5);
    for (const [[x, , z]] of arc.posts) expect(Math.hypot(x - c.ax, z - c.az)).toBeCloseTo(CORNER_R + 6, 9);
  });

  it('porte un toit à haubans par des mâts derrière lui, leurs câbles au bord du toit et ancrés au sol', () => {
    const roof = standShape({ tiers: [18, 16], roof: true }, 'haubans').roof!;
    const { masts, cables } = stays(107, roof);
    expect(masts).toHaveLength(3);
    expect(cables).toHaveLength(4 * 3);
    for (const [foot, head] of masts) {
      expect(foot[1]).toBe(0);
      // Debout derrière le toit, et bien plus haut que lui.
      expect(-foot[2]).toBeGreaterThan(roof.d1);
      expect(head[1]).toBeGreaterThan(roofAt(roof, roof.d1) + 5);
      expect(Math.abs(head[0])).toBeLessThan(107 / 2);
    }
    // Deux câbles tiennent le bord du toit, un son milieu ; le dernier part derrière, jusqu'au sol.
    const edge = roofAt(roof, roof.d0) + 0.35;
    const ends = cables.map(([, b]) => b);
    expect(ends.filter((p) => near(p[1], edge))).toHaveLength(6);
    expect(ends.filter((p) => p[1] === 0 && -p[2] > roof.d1)).toHaveLength(3);
    // Une tribune courte a deux mâts.
    expect(stays(40, roof).masts).toHaveLength(2);
  });

  it('fait une barre d’un point à un autre, debout dans son plan vertical', () => {
    const a: [number, number, number] = [1, 2, 3];
    const b: [number, number, number] = [4, 6, 3];
    const geo = rod(a, b, 0.2, 0.6);
    geo.computeBoundingBox();
    const box = geo.boundingBox!;
    // Ses deux bouts sont dans la boîte, et elle ne déborde que de sa section.
    for (const p of [a, b]) expect(box.containsPoint(new Vector3(...p))).toBe(true);
    expect(box.max.z - box.min.z).toBeCloseTo(0.2, 6);
    // Un mât, d'aplomb : rien ne le fait pencher.
    const mast = rod([0, 0, 0], [0, 10, 0], 1, 1);
    mast.computeBoundingBox();
    expect(mast.boundingBox!.max.y).toBeCloseTo(10, 4);
    expect(mast.boundingBox!.max.x - mast.boundingBox!.min.x).toBeCloseTo(1, 2);
  });

  it('éclaire le ciel de nuit à l’horizon, plus sombre au zénith', () => {
    const sky = nightSky(100, '#141d29');
    const pos = sky.getAttribute('position');
    const col = sky.getAttribute('color');
    let horizon = 0;
    let zenith = 0;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (near(y, 0)) horizon = col.getX(i) + col.getY(i) + col.getZ(i);
      if (near(y, 100)) zenith = col.getX(i) + col.getY(i) + col.getZ(i);
    }
    expect(horizon).toBeGreaterThan(zenith * 2);
  });
});
