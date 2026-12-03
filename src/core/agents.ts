// Les agents : chaque joueur a le sien, tiré de son identifiant d'origine (le même joueur garde le même agent, d'une
// partie à l'autre et chez un ami) ; jusqu'à 19 ans, c'est sa famille qui le conseille. Un agent a un nom et un
// caractère, qui pèsent sur les prolongations : le salaire demandé, la marge de négociation, ce qu'il exige, et sa
// commission, payée à la signature. Les agents proposent aussi leurs clients (voir hooks.ts, histoire « client »).

import { originOf } from './origin';
import { hashSeed, makeRng, pick, weighted } from './rng';
import type { Player } from './types';

export type AgentStyle = 'requin' | 'classique' | 'conciliant' | 'carrieriste' | 'famille';

export const AGENT_STYLE: Record<AgentStyle, {
  label: string;
  text: string;
  /** Sa commission à la signature d'une prolongation, en journées du nouveau salaire. */
  fee: number;
  /** Ce qu'il ajoute à la demande de salaire (0,08 : +8 %), et à la chance qu'une offre plus basse soit acceptée. */
  wage: number;
  haggle: number;
}> = {
  // Des textes sans pronom ni accord : un agent peut être un homme ou une femme.
  requin: { label: 'profil requin', text: 'Pousse les exigences de son client (+8 % sur la demande), discute peu, et prend une grosse commission.', fee: 4, wage: 0.08, haggle: -0.15 },
  classique: { label: 'profil classique', text: 'Défend son client, sans excès.', fee: 2, wage: 0, haggle: 0 },
  conciliant: { label: 'profil conciliant', text: 'Veut surtout le bien de son client : discute volontiers, et prend peu.', fee: 1, wage: 0, haggle: 0.15 },
  carrieriste: { label: 'profil carriériste', text: 'Prépare déjà le prochain transfert : sans clause libératoire, la demande monte de 10 %.', fee: 2, wage: 0, haggle: 0 },
  famille: { label: 'sa famille', text: 'Pas encore d’agent : ses parents le conseillent, sans commission.', fee: 0, wage: 0, haggle: 0.1 },
};

const STYLES: AgentStyle[] = ['requin', 'classique', 'conciliant', 'carrieriste'];
const WEIGHTS = [25, 40, 20, 15];
const FIRST = ['Marc', 'Sonia', 'Karim', 'Hélène', 'Bruno', 'Nadia', 'Fabrice', 'Inès', 'Olivier', 'Leïla', 'Thierry', 'Sabine', 'Mehdi', 'Agnès', 'Yann', 'Corinne'];
const LAST = ['Lefort', 'Mercier', 'Benali', 'Garnier', 'Rousseau', 'Haddad', 'Vasseur', 'Collin', 'Dumas', 'Perrin', 'Ferrand', 'Lacroix', 'Moulin', 'Brunet', 'Sauvage', 'Tessier'];

export interface Agent {
  name: string;
  style: AgentStyle;
}

/** L'agent d'un joueur : tiré de son identifiant d'origine ; sa famille jusqu'à 19 ans. */
export function agentOf(p: Pick<Player, 'id' | 'age'>): Agent {
  if (p.age <= 19) return { name: 'sa famille', style: 'famille' };
  const rng = makeRng(hashSeed(originOf(p.id), 31415));
  const style = STYLES[weighted(rng, WEIGHTS)];
  return { name: `${pick(rng, FIRST)} ${pick(rng, LAST)}`, style };
}

/** La commission de l'agent à la signature d'une prolongation, pour ce salaire par journée. */
export const agentFee = (p: Pick<Player, 'id' | 'age'>, wage: number): number => Math.round(wage * AGENT_STYLE[agentOf(p).style].fee * 10) / 10;

/** L'agent dit en une phrase : « Marc Lefort, profil requin » ; « sa famille ». */
export const agentText = (a: Agent): string => (a.style === 'famille' ? 'sa famille' : `${a.name}, ${AGENT_STYLE[a.style].label}`);
