// Sons du match, fabriqués à la volée avec l'API Web Audio : aucun fichier audio à charger.

let ctx: AudioContext | null = null;
let enabled = true;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (!enabled) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return noise;
}

/** Bruit de foule : du souffle filtré dont le volume monte puis retombe. */
function crowd(freq: number, peak: number, attack: number, hold: number, release: number, sweep = 1): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(freq, t);
  filter.frequency.linearRampToValueAtTime(freq * sweep, t + attack + hold);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.setValueAtTime(peak, t + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  src.connect(filter).connect(gain).connect(c.destination);
  src.start(t);
  src.stop(t + attack + hold + release + 0.05);
}

function blast(start: number, duration: number): void {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = 2350;
  // Le roulement du sifflet : une petite vibration rapide de la hauteur.
  const lfo = c.createOscillator();
  lfo.frequency.value = 38;
  const depth = c.createGain();
  depth.gain.value = 90;
  lfo.connect(depth).connect(osc.frequency);
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
  gain.gain.setValueAtTime(0.12, t + duration - 0.04);
  gain.gain.linearRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  lfo.start(t);
  osc.stop(t + duration + 0.02);
  lfo.stop(t + duration + 0.02);
}

/** Un fond sonore qui tourne en boucle : du souffle filtré dont on règle le volume en douceur. */
interface Bed {
  gain: GainNode;
  level: number;
}
const beds: { crowd: Bed | null; rain: Bed | null } = { crowd: null, rain: null };

function bed(name: 'crowd' | 'rain', level: number): void {
  let b = beds[name];
  // Pour se taire, pas besoin de réveiller le son : on ne règle que ce qui tourne déjà.
  const c = level > 0 ? audio() : ctx;
  if (!c) return;
  if (!b) {
    if (level <= 0) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(c);
    src.loop = true;
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    gain.gain.value = 0.0001;
    if (name === 'crowd') {
      // La rumeur du stade : un grondement sourd, qui enfle et retombe lentement.
      filter.type = 'bandpass';
      filter.frequency.value = 430;
      filter.Q.value = 0.45;
      const swell = c.createOscillator();
      swell.frequency.value = 0.11;
      const depth = c.createGain();
      depth.gain.value = 110;
      swell.connect(depth).connect(filter.frequency);
      swell.start();
    } else {
      // La pluie : un chuintement aigu et régulier.
      filter.type = 'highpass';
      filter.frequency.value = 2600;
    }
    src.connect(filter).connect(gain).connect(c.destination);
    src.start();
    b = beds[name] = { gain, level: 0 };
  }
  if (b.level === level) return;
  b.level = level;
  b.gain.gain.setTargetAtTime(Math.max(0.0001, level), c.currentTime, 0.5);
}

export const sfx = {
  setEnabled(on: boolean): void {
    enabled = on;
    if (!on) {
      bed('crowd', 0);
      bed('rain', 0);
    }
  },
  /** La rumeur de la foule, en continu : de 0 (silence) à 1 (le stade pousse sur une occasion). */
  ambience(level: number): void {
    bed('crowd', enabled ? level * 0.085 : 0);
  },
  /** Le bruit de la pluie sur le stade. */
  rain(on: boolean): void {
    bed('rain', enabled && on ? 0.028 : 0);
  },
  /** À appeler sur un clic : les navigateurs n'autorisent le son qu'après un geste du joueur. */
  unlock(): void {
    audio();
  },
  whistle(): void {
    blast(0, 0.35);
  },
  whistleEnd(): void {
    blast(0, 0.22);
    blast(0.32, 0.22);
    blast(0.64, 0.7);
  },
  kick(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.frequency.setValueAtTime(170, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  },
  /** But pour le joueur : la foule explose. */
  cheer(): void {
    crowd(700, 0.4, 0.12, 0.9, 1.6, 1.8);
  },
  /** But encaissé : le stade se tait d'un coup. */
  groan(): void {
    crowd(320, 0.22, 0.05, 0.25, 0.9, 0.6);
  },
  /** Occasion manquée ou arrêt du gardien. */
  ooh(): void {
    crowd(520, 0.16, 0.06, 0.15, 0.6, 0.8);
  },
  /** Une décision à prendre. */
  ping(): void {
    const c = audio();
    if (!c) return;
    const t = c.currentTime;
    for (const [i, f] of [660, 880].entries()) {
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, t + i * 0.11);
      gain.gain.linearRampToValueAtTime(0.14, t + i * 0.11 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.3);
      osc.connect(gain).connect(c.destination);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.32);
    }
  },
};
