// Les panneaux LED : les messages du stade tournent, et après un but ils affichent « BUT ! », le buteur et le score.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLedBoards, SPONSORS } from './ledBoards';

/** Un faux canevas qui note les textes écrits dessus. */
let written: string[] = [];
const fakeContext = new Proxy(
  {
    fillText: (text: string) => written.push(text),
    measureText: (text: string) => ({ width: text.length * 14 }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
  } as Record<string, unknown>,
  { get: (t, k: string) => (k in t ? t[k] : () => undefined), set: () => true },
);

beforeEach(() => {
  written = [];
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 0, height: 0, getContext: () => fakeContext }),
  };
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
});

const KITS: [[string, string], [string, string]] = [['#d62828', '#ffffff'], ['#1d4ed8', '#facc15']];

describe('les panneaux LED', () => {
  it('font tourner les messages du stade : couleurs du club, sponsors, nom du jeu, bandeau', () => {
    const led = createLedBoards(['#d62828', '#ffffff'], KITS);
    const seen = new Set<string>();
    for (let t = 0; t < 30; t += 0.5) {
      written = [];
      led.draw(t, null, false);
      for (const w of written) seen.add(w);
    }
    expect(seen.has('ALLEZ ! ALLEZ !')).toBe(true);
    expect([...seen].some((w) => SPONSORS.includes(w))).toBe(true);
    expect([...seen].some((w) => w.startsWith('COACH EXPRESS'))).toBe(true);
    expect([...seen].some((w) => w.includes('BIENVENUE AU STADE'))).toBe(true);
  });

  it('après un but : « BUT ! », le nom du buteur, puis le score, pendant tout le ralenti', () => {
    const led = createLedBoards(['#d62828', '#ffffff'], KITS);
    const goal = { side: 1 as const, scorer: 'Fontaine', score: [0, 1] as [number, number] };
    const seen = new Set<string>();
    for (let t = 100; t < 110; t += 0.25) {
      written = [];
      led.draw(t, goal, false);
      for (const w of written) seen.add(w);
    }
    expect(seen.has('BUT !  BUT !  BUT !')).toBe(true);
    expect(seen.has('FONTAINE')).toBe(true);
    expect(seen.has('0 – 1')).toBe(true);
    // Une fois la fête finie, les messages du stade reprennent.
    written = [];
    led.draw(130, goal, false);
    expect(written.some((w) => w.includes('BUT'))).toBe(false);
  });

  it('sans animation demandée, ne redessine qu’au changement de message', () => {
    const led = createLedBoards(['#d62828', '#ffffff'], KITS);
    expect(led.draw(0, null, true)).toBe(true);
    expect(led.draw(1, null, true)).toBe(false);
    expect(led.draw(7.5, null, true)).toBe(true);
  });
});
