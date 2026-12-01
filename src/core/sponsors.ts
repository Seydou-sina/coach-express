// Les sponsors : trois emplacements (maillot, équipementier, nom du stade). Pour chacun, trois offres concurrentes :
// une somme fixe par journée, des primes à objectif versées en fin de saison, une durée de 1 à 3 saisons.
// Un gros fixe sûr ou un petit fixe avec de grosses primes : c'est le choix du joueur. Le montant est fixé à la
// signature (division, supporters) : un contrat long rassure, mais il ne grandit pas avec le club.

import { sponsorStandard } from './economy';
import { raiseWageBudget } from './finances';
import { standings } from './game';
import { cupReached } from './objectives';
import { CUP_ROUND_NAMES } from './cup';
import { hashSeed, makeRng, rint, rnd, shuffle, type Rng } from './rng';
import type { Game, SponsorClause, SponsorDeal, SponsorOffer, SponsorSlot, Sponsors } from './types';
import { MOVES, ROUNDS } from './world';

const round1 = (x: number): number => Math.round(x * 10) / 10;
const money = (k: number): string => `${k.toLocaleString('fr-FR', { maximumFractionDigits: k >= 100 ? 0 : 1 })} k€`;

export const SLOTS: SponsorSlot[] = ['maillot', 'equipementier', 'stade'];
export const SLOT_LABEL: Record<SponsorSlot, string> = { maillot: 'Sponsor maillot', equipementier: 'Équipementier', stade: 'Nom du stade' };
/** Ce que vaut chaque emplacement, par rapport au sponsor maillot. */
const SLOT_SHARE: Record<SponsorSlot, number> = { maillot: 1, equipementier: 0.1, stade: 0.1 };
/** Sans contrat de maillot, un sponsor local dépanne : 85 % du montant habituel. */
export const LOCAL_SHARE = 0.85;
/** Une négociation réussie améliore l'offre de 8 %. */
export const HAGGLE_GAIN = 1.08;

const BRANDS: Record<SponsorSlot, string[]> = {
  maillot: ['Assurances Vauban', 'Brasserie du Lion Noir', 'Meubles Castelroc', 'Transports Hermine', 'Banque du Littoral', 'Laiterie des Trois Vallées', 'Garages Morvan', 'Boulangeries Clément', 'Cidrerie du Bocage'],
  equipementier: ['Kervo', 'Altaïr Sport', 'Nordet', 'Zéphyr', 'Tramontane', 'Galerne'],
  stade: ['Énergies Solène', 'Groupe Ardoise', 'Téléphonie Orbe', 'Eaux de Brumeval', 'Mutuelle Horizon', 'Crédit des Halles'],
};

// ---------- Les emplacements ----------

/** Un emplacement est-il ouvert ? Le maillot toujours ; l'équipementier à partir de la Division 3 ; le nom du stade avec un stade de niveau 3. */
export function slotOpen(g: Game, slot: SponsorSlot): boolean {
  if (g.userClubId < 0) return false;
  if (slot === 'equipementier') return g.clubs[g.userClubId].division <= 2;
  if (slot === 'stade') return g.buildings.stade >= 3;
  return true;
}
/** Ce qu'il faut pour ouvrir un emplacement fermé, dit en clair. */
export const slotLock = (slot: SponsorSlot): string =>
  slot === 'equipementier' ? 'Les équipementiers s’intéressent aux clubs à partir de la Division 3.' : slot === 'stade' ? 'Il faut un stade de niveau 3 pour vendre son nom.' : '';

/** Les supporters font monter ou baisser ce que proposent les sponsors : de −8 % à +8 %. */
const fanFactor = (g: Game): number => 0.92 + (0.16 * g.fans) / 100;
/** Le montant habituel d'un emplacement, par journée, pour le club tel qu'il est aujourd'hui. */
export const slotStandard = (g: Game, slot: SponsorSlot): number => sponsorStandard(g) * SLOT_SHARE[slot] * fanFactor(g);

// ---------- L'état ----------

const empty = (): Sponsors => ({ deals: {}, offers: [], nextId: 1 });

/** Le contrat sans engagement du sponsor local : celui du début de carrière, que l'on remplace quand on veut. */
function localDeal(g: Game): SponsorDeal {
  return { slot: 'maillot', name: 'Sponsor local', perRound: Math.round(sponsorStandard(g)), clauses: [], seasons: 1, open: true };
}

/** Ce que rapportent les sponsors à chaque journée. Sans contrat de maillot, le sponsor local dépanne. */
export function sponsorPerRound(g: Game): number {
  if (g.userClubId < 0) return 0;
  const s = g.sponsors;
  // Une partie d'avant les contrats de sponsoring : le sponsor historique, au montant de toujours.
  if (!s) return Math.round(sponsorStandard(g));
  let total = 0;
  for (const slot of SLOTS) {
    const d = s.deals[slot];
    if (d) total += d.perRound;
    else if (slot === 'maillot') total += round1(sponsorStandard(g) * LOCAL_SHARE);
  }
  return round1(total);
}

export const dealOf = (g: Game, slot: SponsorSlot): SponsorDeal | undefined => g.sponsors?.deals[slot];
export const offersFor = (g: Game, slot: SponsorSlot): SponsorOffer[] => (g.sponsors?.offers ?? []).filter((o) => o.slot === slot);
/** Un emplacement attend-il un choix ? Ouvert, avec des offres, et sans contrat ferme. */
export const awaiting = (g: Game, slot: SponsorSlot): boolean => slotOpen(g, slot) && offersFor(g, slot).length > 0 && !(dealOf(g, slot) && !dealOf(g, slot)!.open);
export const sponsorsWaiting = (g: Game): boolean => SLOTS.some((slot) => awaiting(g, slot));

// ---------- Les clauses ----------

/** L'objectif d'une clause, dit en clair. */
export function clauseText(c: SponsorClause): string {
  switch (c.kind) {
    case 'place':
      return c.target === 1 ? 'Finir champion' : `Finir dans les ${c.target} premiers`;
    case 'montee':
      return 'Monter en division supérieure';
    case 'buts':
      return `Marquer ${c.target} buts en championnat`;
    case 'coupe':
      return `Atteindre les ${CUP_ROUND_NAMES[Math.min(c.target, CUP_ROUND_NAMES.length - 1)].toLowerCase()} de la Coupe`;
    case 'supporters':
      return `Finir la saison avec ${c.target} de supporters ou plus`;
  }
}

/** Où en est une clause : la valeur actuelle, la cible, et si elle est remplie à cet instant. */
export function clauseState(g: Game, c: SponsorClause): { now: number; met: boolean; progress: string } {
  const div = g.clubs[g.userClubId].division;
  const table = standings(g, div);
  const pos = table.findIndex((r) => r.clubId === g.userClubId) + 1;
  const place = pos === 1 ? '1er' : `${pos}e`;
  switch (c.kind) {
    case 'place':
      return { now: pos, met: pos <= c.target, progress: g.round === 0 ? 'saison pas encore commencée' : `actuellement ${place}` };
    case 'montee':
      return { now: pos, met: div > 0 && pos <= MOVES, progress: g.round === 0 ? 'saison pas encore commencée' : `actuellement ${place}` };
    case 'buts': {
      const gf = table[pos - 1]?.gf ?? 0;
      return { now: gf, met: gf >= c.target, progress: `${gf} sur ${c.target}` };
    }
    case 'coupe': {
      const r = cupReached(g);
      return { now: r, met: r >= c.target, progress: r >= c.target ? 'atteint' : r >= 0 ? `${CUP_ROUND_NAMES[r].toLowerCase()} atteints` : 'pas encore entré en lice' };
    }
    case 'supporters':
      return { now: g.fans, met: g.fans >= c.target, progress: `supporters à ${g.fans}` };
  }
}

/** Ce qu'un contrat peut rapporter en primes sur une saison. */
export const bonusTotal = (d: { clauses: SponsorClause[] }): number => d.clauses.reduce((s, c) => s + c.bonus, 0);
/** Ce qu'un contrat rapporte de façon certaine sur une saison (la somme fixe, sur 18 journées). */
export const fixedSeason = (d: { perRound: number }): number => Math.round(d.perRound * ROUNDS);

// ---------- Les offres ----------

type Profile = 'sur' | 'equilibre' | 'ambitieux';
export const PROFILE_LABEL: Record<Profile, string> = { sur: 'Sûre', equilibre: 'Équilibrée', ambitieux: 'Ambitieuse' };
/** La part fixe de chaque profil d'offre, et ce que pèse chacune de ses primes (en part d'une saison au montant habituel). */
// (L'offre sûre paie un peu plus que le sponsor local : s'engager vaut toujours mieux que rester sans contrat.)
const PROFILE: Record<Profile, { fixed: number; clauses: number; bonus: number }> = {
  sur: { fixed: 1.05, clauses: 0, bonus: 0 },
  equilibre: { fixed: 0.82, clauses: 1, bonus: 0.3 },
  ambitieux: { fixed: 0.6, clauses: 2, bonus: 0.42 },
};

/** La place que vise la direction cette saison (5e si elle n'a encore rien fixé). */
const leagueTarget = (g: Game): number => g.objectives.find((o) => o.id === 'league')?.target ?? 5;

/** Une clause du genre demandé, plus dure pour une offre ambitieuse. */
function makeClause(g: Game, kind: SponsorClause['kind'], hard: boolean, bonus: number): SponsorClause {
  const div = g.clubs[g.userClubId].division;
  switch (kind) {
    case 'place':
      // Un sponsor en demande plus que la direction : une place de mieux, deux pour une offre ambitieuse.
      return { kind, target: Math.max(1, leagueTarget(g) - (hard ? 2 : 1)), bonus };
    case 'montee':
      return { kind, target: MOVES, bonus };
    case 'buts':
      return { kind, target: hard ? 34 : 28, bonus };
    case 'coupe': {
      const base = g.objectives.find((o) => o.id === 'cup')?.target ?? [4, 3, 2, 1][div] ?? 1;
      return { kind, target: Math.min(CUP_ROUND_NAMES.length - 1, base + (hard ? 2 : 1)), bonus };
    }
    case 'supporters':
      return { kind, target: Math.min(95, Math.max(60, g.fans + (hard ? 20 : 12))), bonus };
  }
}

/** Les genres de clauses que préfère chaque emplacement, dans l'ordre. */
function clauseKinds(g: Game, slot: SponsorSlot, rng: Rng): SponsorClause['kind'][] {
  const div = g.clubs[g.userClubId].division;
  const first: SponsorClause['kind'] = slot === 'maillot' ? (div > 0 && leagueTarget(g) <= MOVES + 1 ? 'montee' : 'place') : slot === 'equipementier' ? 'buts' : 'supporters';
  const others = shuffle(rng, (['place', 'buts', 'coupe', 'supporters'] as SponsorClause['kind'][]).filter((k) => k !== first && !(first === 'montee' && k === 'place')));
  return [first, ...others];
}

function makeOffer(g: Game, rng: Rng, slot: SponsorSlot, profile: Profile, name: string): SponsorOffer {
  const standard = slotStandard(g, slot);
  const spec = PROFILE[profile];
  const seasons = rint(rng, 1, 3);
  // Un contrat long paie un peu mieux : +3 % par saison d'engagement en plus.
  const perRound = Math.max(0.1, round1(standard * spec.fixed * (0.97 + 0.08 * rnd(rng)) * (1 + 0.03 * (seasons - 1))));
  const bonus = Math.max(1, Math.round(standard * ROUNDS * spec.bonus));
  const kinds = clauseKinds(g, slot, rng);
  const clauses = kinds.slice(0, spec.clauses).map((k) => makeClause(g, k, profile === 'ambitieux', bonus));
  return { id: g.sponsors!.nextId++, slot, name, profile, perRound, clauses, seasons };
}

/**
 * Fait venir trois offres (sûre, équilibrée, ambitieuse) pour chaque emplacement ouvert qui n'a pas de contrat ferme
 * et pas encore d'offres. À appeler au début d'une carrière, d'une saison, et après chaque journée (un stade agrandi
 * ouvre un emplacement). Crée au besoin le contrat du sponsor local. Renvoie true si de nouvelles offres sont arrivées.
 */
export function refreshSponsors(g: Game): boolean {
  if (g.userClubId < 0) return false;
  if (!g.sponsors) g.sponsors = { ...empty(), deals: { maillot: localDeal(g) } };
  const s = g.sponsors;
  let fresh = false;
  for (const slot of SLOTS) {
    const deal = s.deals[slot];
    if (!slotOpen(g, slot) || (deal && !deal.open) || s.offers.some((o) => o.slot === slot)) continue;
    const rng = makeRng(hashSeed(g.seed, g.season, g.userClubId, SLOTS.indexOf(slot), s.nextId, 8800));
    const names = shuffle(rng, [...BRANDS[slot]].filter((n) => n !== deal?.name)).slice(0, 3);
    (['sur', 'equilibre', 'ambitieux'] as Profile[]).forEach((profile, i) => s.offers.push(makeOffer(g, rng, slot, profile, slot === 'stade' ? `Stade ${names[i]}` : names[i])));
    fresh = true;
  }
  return fresh;
}

/** Nouveau club : ses sponsors ne sont pas ceux de l'ancien. */
export function resetSponsors(g: Game): void {
  delete g.sponsors;
}

// ---------- Signer, négocier ----------

/** Signe une offre : elle devient le contrat de l'emplacement (à la place du sponsor local, s'il y en avait un). */
export function signSponsor(g: Game, offerId: number): boolean {
  const s = g.sponsors;
  const o = s?.offers.find((x) => x.id === offerId);
  if (!s || !o || !slotOpen(g, o.slot)) return false;
  const now = s.deals[o.slot];
  if (now && !now.open) return false;
  s.deals[o.slot] = { slot: o.slot, name: o.name, perRound: o.perRound, clauses: o.clauses.map((c) => ({ ...c })), seasons: o.seasons };
  s.offers = s.offers.filter((x) => x.slot !== o.slot);
  // Un meilleur contrat : la direction relève le budget de salaires d'autant (jamais elle ne le baisse en cours de saison).
  raiseWageBudget(g);
  return true;
}

export type SponsorHaggle = 'better' | 'same' | 'gone' | null;

/**
 * Demande mieux, une seule fois par offre : le plus souvent le sponsor monte de 8 % (fixe et primes), parfois il ne
 * bouge pas, et il lui arrive de retirer son offre (jamais la dernière de l'emplacement). Renvoie sa réponse.
 */
export function negotiateSponsor(g: Game, offerId: number): SponsorHaggle {
  const s = g.sponsors;
  const o = s?.offers.find((x) => x.id === offerId);
  if (!s || !o || o.asked) return null;
  o.asked = true;
  const roll = rnd(makeRng(hashSeed(g.seed, g.season, o.id, 8801)));
  if (roll < 0.55) {
    o.perRound = round1(o.perRound * HAGGLE_GAIN);
    for (const c of o.clauses) c.bonus = Math.round(c.bonus * HAGGLE_GAIN);
    return 'better';
  }
  if (roll < 0.85 || s.offers.filter((x) => x.slot === o.slot).length <= 1) return 'same';
  s.offers = s.offers.filter((x) => x.id !== o.id);
  return 'gone';
}

// ---------- La fin de saison ----------

/**
 * En fin de saison : les primes des clauses remplies sont versées, chaque contrat perd une saison, et ceux qui sont
 * arrivés à leur terme s'arrêtent. Renvoie les messages pour la boîte de réception.
 */
export function settleSponsors(g: Game): string[] {
  const s = g.sponsors;
  if (g.userClubId < 0 || !s) return [];
  const notes: string[] = [];
  for (const slot of SLOTS) {
    const d = s.deals[slot];
    if (!d) continue;
    const met = d.clauses.filter((c) => clauseState(g, c).met);
    const missed = d.clauses.filter((c) => !clauseState(g, c).met);
    const bonus = met.reduce((t, c) => t + c.bonus, 0);
    if (bonus > 0) {
      g.cash = round1(g.cash + bonus);
      notes.push(`Sponsors : ${d.name} verse ${money(bonus)} de prime (${met.map((c) => clauseText(c).toLowerCase()).join(' ; ')}).`);
    }
    if (missed.length > 0) notes.push(`Sponsors : pas de prime de ${d.name} pour « ${missed.map((c) => clauseText(c).toLowerCase()).join(' » ni « ')} ».`);
    d.seasons--;
    if (d.seasons <= 0) {
      delete s.deals[slot];
      if (!d.open) notes.push(`Sponsors : le contrat de ${d.name} (${SLOT_LABEL[slot].toLowerCase()}) est arrivé à son terme. De nouvelles offres t'attendent dans Gestion › Sponsors.`);
    }
  }
  // Les offres restées sans réponse ne valent plus : d'autres viendront pour la nouvelle saison.
  s.offers = [];
  return notes;
}

/** Le choix du pilote automatique et des clubs pressés : pour chaque emplacement en attente, l'offre équilibrée. */
export function autoSign(g: Game): void {
  for (const slot of SLOTS) {
    if (!awaiting(g, slot)) continue;
    const offers = offersFor(g, slot);
    const pickOne = offers.find((o) => o.profile === 'equilibre') ?? offers[0];
    if (pickOne) signSponsor(g, pickOne.id);
  }
}

/** La division où un contrat a été signé n'est pas gardée : seul le montant compte. (Pour l'affichage.) */
export const dealSummary = (d: SponsorDeal): string =>
  `${money(d.perRound)} par journée${d.clauses.length ? `, jusqu'à ${money(bonusTotal(d))} de primes par saison` : ''}, ${d.open ? 'sans engagement' : `encore ${d.seasons} saison${d.seasons > 1 ? 's' : ''}`}`;

