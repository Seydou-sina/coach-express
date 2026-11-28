// Les panneaux LED au bord du terrain : une image redessinée pendant le match, répétée tout le long des tribunes.
// Ils font défiler les messages du stade (les couleurs du club qui reçoit, les sponsors, le nom du jeu, un bandeau qui
// défile) et, après un but, clignotent aux couleurs de l'équipe qui a marqué avec « BUT ! », le buteur et le score.
// Rien ici ne touche au match : seulement à l'image.

/** Largeur et hauteur de l'image d'un panneau, en pixels (elle couvre 40 mètres de bord de terrain). */
export const LED_W = 1024;
export const LED_H = 64;
/** Durée de chaque message, et de la fête d'un but (elle dure tout le ralenti), en secondes. */
const SLIDE_S = 7;
const GOAL_S = 12;
/** Images par seconde redessinées au plus : un panneau LED n'a pas besoin de plus. */
const FPS = 20;

/** Les sponsors du stade : des commerces inventés, comme ceux qui soutiennent un petit club. */
export const SPONSORS = [
  'BOULANGERIE DU STADE', 'GARAGE CENTRAL', 'TRANSPORTS RAPIDO', 'CAFÉ DES SPORTS', 'ASSURANCES DU VAL', 'MENUISERIE LEBLANC',
  'PHARMACIE DE LA GARE', 'IMPRIMERIE MODERNE',
];

export interface GoalShow {
  side: 0 | 1;
  /** Le nom du buteur, s'il est connu. */
  scorer: string;
  score: [number, number] | null;
}

export interface LedBoards {
  canvas: HTMLCanvasElement;
  /**
   * Redessine les panneaux pour l'instant `time` (secondes). `goal` : le but à fêter, s'il y en a un (le même objet tant
   * que la fête dure). Renvoie vrai si l'image a changé (la texture est alors à renvoyer à la carte graphique).
   */
  draw: (time: number, goal: GoalShow | null, calm: boolean) => boolean;
}

/** Une couleur assez claire pour écrire dessus en sombre ? */
function light(hex: string): boolean {
  const v = parseInt(hex.slice(1), 16);
  return ((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11 > 140;
}

export function createLedBoards(home: [string, string], kits: [[string, string], [string, string]]): LedBoards {
  const canvas = document.createElement('canvas');
  canvas.width = LED_W;
  canvas.height = LED_H;
  const g = canvas.getContext('2d');
  let last = -1;
  let goalAt = -1;
  let shown: GoalShow | null = null;
  const font = (px: number): string => `800 ${px}px "Barlow Condensed", system-ui, sans-serif`;

  /** Un texte centré dans une case, à l'encre qui se lit sur son fond. */
  const label = (text: string, x: number, w: number, bg: string, px = 34, ink?: string): void => {
    if (!g) return;
    g.fillStyle = bg;
    g.fillRect(x, 0, w, LED_H);
    g.fillStyle = ink ?? (light(bg) ? '#0b1712' : '#ffffff');
    g.font = font(px);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, LED_H / 2 + 2, w - 12);
  };

  /** Les points de l'écran LED : une fine grille sombre par-dessus, comme de vraies diodes. */
  const diodes = (): void => {
    if (!g) return;
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 0; x < LED_W; x += 4) g.fillRect(x, 0, 1, LED_H);
    for (let y = 0; y < LED_H; y += 4) g.fillRect(0, y, LED_W, 1);
  };

  const slides: ((t: number) => void)[] = [
    // Les couleurs du club qui reçoit, comme les panneaux d'avant.
    () => [home[0], '#0b1712', home[1], '#0b1712'].forEach((bg, i) => label(i % 2 === 0 ? 'COACH EXPRESS' : 'ALLEZ ! ALLEZ !', i * 256, 256, bg)),
    // Deux sponsors qui entrent en glissant par la droite.
    (t) => {
      const k = Math.floor(t / SLIDE_S);
      const slide = Math.min(1, (t % SLIDE_S) / 0.45);
      const off = (1 - slide * slide * (3 - 2 * slide)) * LED_W;
      for (let i = 0; i < 2; i++) {
        const name = SPONSORS[(k * 2 + i) % SPONSORS.length];
        label(name, off + i * 512, 512, i === 0 ? '#f4f1e8' : '#13294b', 32, i === 0 ? '#13294b' : '#ffc857');
      }
    },
    // Le nom du jeu, balayé par un reflet de lumière.
    (t) => {
      if (!g) return;
      label('COACH EXPRESS · COACH EXPRESS', 0, LED_W, '#0b1712', 40, '#ffc857');
      const x = ((t % 2.2) / 2.2) * (LED_W + 300) - 150;
      const sweep = g.createLinearGradient(x - 120, 0, x + 120, 0);
      sweep.addColorStop(0, 'rgba(255,255,255,0)');
      sweep.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      sweep.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sweep;
      g.fillRect(0, 0, LED_W, LED_H);
    },
    // Un bandeau qui défile, aux couleurs du club qui reçoit.
    (t) => {
      if (!g) return;
      g.fillStyle = home[0];
      g.fillRect(0, 0, LED_W, LED_H);
      g.fillStyle = light(home[0]) ? '#0b1712' : '#ffffff';
      g.font = font(30);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      const text = '★ BIENVENUE AU STADE ★ MERCI À NOS SUPPORTERS ★ RESPECT ET FAIR-PLAY ';
      // Le texte est étiré pour couvrir exactement la largeur de l'image : d'un panneau au suivant, il se raccorde sans
      // couper un mot.
      const stretch = LED_W / g.measureText(text).width;
      const x = -((t * 110) % LED_W);
      g.save();
      g.scale(stretch, 1);
      for (const p of [x, x + LED_W]) g.fillText(text, p / stretch, LED_H / 2 + 2);
      g.restore();
    },
  ];

  /** La fête d'un but : « BUT ! », le buteur, puis le score, sur un fond qui clignote aux couleurs de l'équipe. */
  const goalShow = (t: number, goal: GoalShow, calm: boolean): void => {
    const [c1, c2] = kits[goal.side];
    const flip = !calm && Math.floor(t * 4) % 2 === 1;
    const bg = flip ? c2 : c1;
    const phase = Math.floor(t / 1.2) % 3;
    const text = phase === 0 || !goal.scorer ? 'BUT !  BUT !  BUT !' : phase === 1 ? goal.scorer.toUpperCase() : goal.score ? `${goal.score[0]} – ${goal.score[1]}` : 'BUT !';
    for (let i = 0; i < 2; i++) label(text, i * 512, 512, bg, 44);
  };

  return {
    canvas,
    draw: (time, goal, calm) => {
      if (!g) return false;
      if (goal !== shown) {
        shown = goal;
        goalAt = goal ? time : -1;
        // Un but vient d'être marqué : on redessine tout de suite.
        last = -1;
      }
      const celebrating = shown && time - goalAt < GOAL_S;
      // Sans animation demandée, les panneaux changent seulement de message, sans défiler ni clignoter.
      const fps = calm ? 1 / SLIDE_S : FPS;
      const frame = Math.floor(time * fps);
      if (frame === last) return false;
      last = frame;
      if (celebrating && shown) goalShow(time - goalAt, shown, calm);
      else {
        const k = Math.floor(time / SLIDE_S) % slides.length;
        slides[k](calm ? 0.5 + Math.floor(time / SLIDE_S) * SLIDE_S : time);
      }
      diodes();
      return true;
    },
  };
}
