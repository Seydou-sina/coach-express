// Fabrique les icônes de l'application installable (public/*.png), sans aucune bibliothèque :
// un écusson vert sur fond sombre, avec un ballon. Lancer avec `npm run icons`.

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGB = [number, number, number];
const BG: RGB = [12, 20, 17];
const SHIELD: RGB = [61, 220, 132];
const RIM: RGB = [6, 35, 18];
const BALL: RGB = [236, 244, 239];
const PATCH: RGB = [12, 20, 17];

// ---------- PNG ----------

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size: number, pixel: (x: number, y: number) => RGB): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = pixel(x, y);
      const i = y * (size * 3 + 1) + 1 + x * 3;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8 bits par canal
  ihdr[9] = 2; // couleurs RVB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Le dessin, dans un carré de 0 à 1 ----------

/** L'écusson : un rectangle arrondi en bas en pointe douce (le même que les écussons du jeu). */
const SHIELD_PATH: [number, number][] = (() => {
  const x0 = 0.24, x1 = 0.76, top = 0.18, mid = 0.5, tip = 0.86;
  // Courbe de Bézier quadratique du coin bas à la pointe, puis la même en miroir.
  const bez = (t: number, a: number, b: number, c: number): number => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
  const pts: [number, number][] = [[x0, top], [x1, top], [x1, mid]];
  for (let i = 1; i <= 32; i++) {
    const t = i / 32;
    pts.push([bez(t, x1, x1, 0.5), bez(t, mid, mid + 0.26, tip)]);
  }
  for (let i = 31; i >= 0; i--) {
    const t = i / 32;
    pts.push([bez(t, x0, x0, 0.5), bez(t, mid, mid + 0.26, tip)]);
  }
  return pts;
})();

function inPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Le pentagone noir au centre du ballon, et cinq taches autour. */
function ballPatch(x: number, y: number, cx: number, cy: number, r: number): boolean {
  const pent = (px: number, py: number, pr: number, rot: number): boolean => {
    const poly: [number, number][] = Array.from({ length: 5 }, (_, k) => {
      const a = rot + (k * 2 * Math.PI) / 5;
      return [px + pr * Math.cos(a), py + pr * Math.sin(a)];
    });
    return inPolygon(x, y, poly);
  };
  if (pent(cx, cy, r * 0.36, -Math.PI / 2)) return true;
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + Math.PI / 5 + (k * 2 * Math.PI) / 5;
    if (pent(cx + r * 0.95 * Math.cos(a), cy + r * 0.95 * Math.sin(a), r * 0.3, a + Math.PI)) return true;
  }
  return false;
}

function colorAt(x: number, y: number): RGB {
  const inShield = inPolygon(x, y, SHIELD_PATH);
  if (!inShield) return BG;
  // Un liseré sombre à l'intérieur du bord.
  const near = [[0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]].some(([dx, dy]) => !inPolygon(x + dx, y + dy, SHIELD_PATH));
  if (near) return RIM;
  const cx = 0.5, cy = 0.49, r = 0.17;
  const d = Math.hypot(x - cx, y - cy);
  if (d <= r) return ballPatch(x, y, cx, cy, r) ? PATCH : BALL;
  if (d <= r + 0.012) return RIM;
  return SHIELD;
}

/** Suréchantillonnage 4×4 pour des bords lisses. */
function draw(size: number): Buffer {
  const S = 4;
  return png(size, (px, py) => {
    const acc = [0, 0, 0];
    for (let i = 0; i < S; i++)
      for (let j = 0; j < S; j++) {
        const c = colorAt((px + (i + 0.5) / S) / size, (py + (j + 0.5) / S) / size);
        acc[0] += c[0];
        acc[1] += c[1];
        acc[2] += c[2];
      }
    return acc.map((v) => Math.round(v / (S * S))) as RGB;
  });
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), draw(size));
  console.log(`public/${name} (${size}×${size})`);
}
