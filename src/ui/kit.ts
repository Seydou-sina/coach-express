// Les tenues : le motif du maillot d'un club et le maillot de son gardien, tirés de ses couleurs. Un petit module à part,
// sans rien du terrain ni de la 3D : les écrans du club (les portraits) le lisent sans charger le match.

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/**
 * Les couleurs des deux camps dans les statistiques et l'analyse d'un match : la couleur principale de chaque club, ou la
 * seconde de l'équipe qui se déplace si les deux se confondent (deux maillots blancs), et l'orange s'ils se confondent
 * encore.
 */
export function teamColors(home: readonly [string, string], away: readonly [string, string]): [string, string] {
  const far = (a: string, b: string): number => {
    const x = hexToRgb(a);
    const y = hexToRgb(b);
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  };
  let other = away[0];
  if (far(home[0], other) < 90) other = away[1];
  if (far(home[0], other) < 90) other = '#ff9b4a';
  return [home[0], other];
}

/** Le brassard de capitaine : jaune, ou noir sur un maillot clair (il doit se voir). */
export function armbandOf(shirt: string): string {
  const [r, g, b] = hexToRgb(shirt);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.62 ? '#14181c' : '#facc15';
}

/**
 * Le motif du maillot d'un club, tiré de ses deux couleurs : le même club porte toujours le même. Un maillot sur trois
 * est uni ; les autres ont des rayures, des cerceaux, deux moitiés, une écharpe, des manches de l'autre couleur ou de
 * fines rayures.
 */
export function patternOf(kit: [string, string]): number {
  let h = 7;
  for (const ch of kit[0] + kit[1]) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [0, 0, 0, 1, 1, 2, 3, 4, 5, 6][h % 10];
}

/** Deux maillots de gardien qu'on ne confond ni avec les deux équipes, ni avec la pelouse, ni entre eux. */
export function keeperKits(kit: [[string, string], [string, string]]): [string, string] {
  const taken = [hexToRgb(kit[0][0]), hexToRgb(kit[1][0]), hexToRgb('#1f7a45')];
  const options = ['#facc15', '#f97316', '#22d3ee', '#e879f9', '#f8fafc', '#111827'];
  const pick = (): string => {
    let best = options[0];
    let bd = -1;
    for (const o of options) {
      const c = hexToRgb(o);
      const d = Math.min(...taken.map((t) => Math.hypot(t[0] - c[0], t[1] - c[1], t[2] - c[2])));
      if (d > bd) {
        bd = d;
        best = o;
      }
    }
    taken.push(hexToRgb(best));
    return best;
  };
  return [pick(), pick()];
}
