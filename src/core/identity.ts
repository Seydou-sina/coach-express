// L'identité du club du joueur : son nom, son abréviation, ses deux couleurs et le motif de son blason.
// Le joueur les choisit librement (Gestion › Identité), avec deux règles : être reconnaissable (nom et abréviation
// uniques) et lisible (deux couleurs assez contrastées pour que le sigle se lise sur le blason).

import { slotOf } from './countries';
import { tell } from './inbox';
import type { Club, CrestPattern, Game } from './types';

export const PATTERNS: { id: CrestPattern; label: string }[] = [
  { id: 'uni', label: 'Uni' },
  { id: 'rayures', label: 'Rayures' },
  { id: 'moities', label: 'Moitiés' },
  { id: 'echarpe', label: 'Écharpe' },
  { id: 'chevron', label: 'Chevron' },
];

/** Des couleurs de club classiques, pour choisir vite (on peut aussi prendre n'importe quelle couleur). */
export const SWATCHES = [
  '#ffffff', '#111111', '#c8102e', '#7a0019', '#f28c28', '#ffd100',
  '#2e8b57', '#0b6623', '#00a3e0', '#1d428a', '#5b2c83', '#8a8d8f',
];

export const NAME_MIN = 3;
export const NAME_MAX = 24;
export const SHORT_MIN = 2;
export const SHORT_MAX = 4;
/** Contraste minimal entre les deux couleurs (au sens des règles d'accessibilité du web). */
export const MIN_CONTRAST = 2.2;

export interface Identity {
  name: string;
  short: string;
  colors: [string, string];
  pattern: CrestPattern;
}

export const identityOf = (c: Club): Identity => ({ name: c.name, short: c.short, colors: [...c.colors], pattern: c.pattern ?? 'uni' });

/** Le nom et l'abréviation tels qu'ils seront gardés : espaces superflus retirés, abréviation en majuscules. */
export function cleanIdentity(id: Identity): Identity {
  return {
    name: id.name.replace(/\s+/g, ' ').trim(),
    short: id.short.replace(/\s+/g, '').toUpperCase(),
    colors: [id.colors[0].toLowerCase(), id.colors[1].toLowerCase()],
    pattern: id.pattern,
  };
}

const HEX = /^#[0-9a-f]{6}$/i;

/** La luminance relative d'une couleur (0 = noir, 1 = blanc). */
function luminance(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}

/** Le contraste entre deux couleurs : de 1 (identiques) à 21 (noir et blanc). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Une abréviation proposée à partir du nom : les initiales des mots importants, ou les premières lettres. */
export function suggestShort(name: string): string {
  const words = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[\s'-]+/)
    .filter((w) => w.length > 2 && !/^(fc|as|us|sc|ac|club|stade|racing|olympique|union|etoile|sporting|avenir|de|des|du|la|le|les)$/i.test(w));
  const base = words.length >= 2 ? words.map((w) => w[0]).join('') : (words[0] ?? name.replace(/[^A-Za-z]/g, ''));
  return base.slice(0, 3).toUpperCase();
}

/** Pourquoi cette identité n'est pas possible (null si elle l'est). */
export function identityRefusal(g: Game, clubId: number, raw: Identity): string | null {
  const id = cleanIdentity(raw);
  if (id.name.length < NAME_MIN || id.name.length > NAME_MAX) return `Le nom doit faire de ${NAME_MIN} à ${NAME_MAX} caractères.`;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '.-]*$/u.test(id.name)) return 'Le nom ne peut contenir que des lettres, des chiffres, des espaces, des tirets et des apostrophes.';
  if (id.short.length < SHORT_MIN || id.short.length > SHORT_MAX || !/^[\p{Lu}\p{N}]+$/u.test(id.short)) {
    return `L'abréviation doit faire de ${SHORT_MIN} à ${SHORT_MAX} lettres ou chiffres.`;
  }
  const others = g.clubs.filter((c) => c.id !== clubId);
  if (others.some((c) => c.name.toLowerCase() === id.name.toLowerCase())) return 'Un autre club porte déjà ce nom.';
  // L'abréviation ne se partage pas dans un même pays (celui du club : voir countries.ts).
  const slot = slotOf(g.clubs[clubId]?.division ?? 0);
  if (others.some((c) => c.short === id.short && slotOf(c.division) === slot)) return 'Un autre club du pays utilise déjà cette abréviation.';
  if (!HEX.test(id.colors[0]) || !HEX.test(id.colors[1])) return 'Choisis deux couleurs.';
  if (contrast(id.colors[0], id.colors[1]) < MIN_CONTRAST) return 'Les deux couleurs se ressemblent trop : le sigle serait illisible sur le blason.';
  return null;
}

/** Change l'identité du club. Renvoie false si elle n'est pas possible. */
export function setIdentity(g: Game, clubId: number, raw: Identity): boolean {
  const club = g.clubs[clubId];
  if (!club || identityRefusal(g, clubId, raw)) return false;
  const id = cleanIdentity(raw);
  const renamed = club.name !== id.name;
  const before = club.name;
  club.name = id.name;
  club.short = id.short;
  club.colors = id.colors;
  club.pattern = id.pattern;
  // Avant la carrière (l'éditeur du monde de départ), personne à prévenir.
  if (renamed && g.userClubId >= 0) tell(g, `${before} s'appelle désormais ${id.name} (${id.short}).`);
  return true;
}

/** Les couleurs de l'interface tirées de celles du club : une couleur vive lisible sur le fond sombre, et l'encre posée dessus. */
export interface ClubTheme {
  /** Les deux couleurs du club, telles quelles (liserés, maillots). */
  c1: string;
  c2: string;
  /** La couleur d'accent : la plus vive des deux, éclaircie si besoin pour se détacher du fond. */
  accent: string;
  /** Le texte posé sur l'accent : sombre ou blanc. */
  ink: string;
  /** L'accent en transparence, pour les halos. */
  glow: string;
}

const PANEL = '#10201a';
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hexOf = (rgb: number[]): string => `#${rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
const chroma = (hex: string): number => {
  const v = rgbOf(hex);
  return (Math.max(...v) - Math.min(...v)) / 255;
};

export function clubTheme(colors: [string, string]): ClubTheme {
  const [c1, c2] = colors.map((c) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : '#3ddc84'));
  // La plus vive des deux (à égalité, la première) ; un club noir et blanc prend le blanc.
  let accent = chroma(c2) > chroma(c1) + 0.15 ? c2 : chroma(c1) < 0.15 && chroma(c2) < 0.15 ? (contrast(c1, PANEL) >= contrast(c2, PANEL) ? c1 : c2) : c1;
  // Éclaircie pas à pas jusqu'à se détacher nettement du fond.
  for (let i = 0; i < 10 && contrast(accent, PANEL) < 3.6; i++) accent = hexOf(rgbOf(accent).map((v) => v + (255 - v) * 0.15));
  // Le texte des boutons doit se lire sur l'accent : sinon, l'accent s'éclaircit encore (l'encre sombre gagne en contraste).
  const best = (c: string): number => Math.max(contrast(c, '#06120c'), contrast(c, '#ffffff'));
  for (let i = 0; i < 10 && best(accent) < 4.5; i++) accent = hexOf(rgbOf(accent).map((v) => v + (255 - v) * 0.12));
  const ink = contrast(accent, '#06120c') >= contrast(accent, '#ffffff') ? '#06120c' : '#ffffff';
  const [r, g, b] = rgbOf(accent);
  return { c1, c2, accent, ink, glow: `rgba(${r}, ${g}, ${b}, 0.5)` };
}
