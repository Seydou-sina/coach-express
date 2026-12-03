// Les rôles des joueurs (voir core/roles.ts) : à chaque place de la formation, la façon de jouer qu'on demande au
// joueur qui l'occupe. Rangées comme sur le terrain, de l'attaque vers la défense ; le gardien n'a pas de rôle.

import { spotOf, SPOT_LABEL } from '../core/attributes';
import { rowsOf } from '../core/formations';
import type { PlayerMap } from '../core/match';
import { spotsOf } from '../core/ratings';
import { roleAt, ROLES, ROLES_BY_SPOT, withRole, type PlayRole } from '../core/roles';
import type { Tactic } from '../core/types';
import { shortName, Segmented } from './bits';
import { Info } from './ds';

/** Le choix « sans rôle » : le joueur joue comme le veut son poste. */
const FREE = 'libre';
type Choice = PlayRole | typeof FREE;

export function RolesPanel({ tactic, on, pm, onChange }: { tactic: Tactic; on: number[]; pm: PlayerMap; onChange: (t: Tactic) => void }) {
  const spots = spotsOf(tactic.formation);
  const places = rowsOf(tactic.formation).flat().filter((i) => ROLES_BY_SPOT[spots[i]].length > 0);
  const chosen = places.filter((i) => roleAt(tactic, i)).length;
  return (
    <section className="card roles-card">
      <div className="card-head">
        <h2>Rôles</h2>
        <span className="muted small">{chosen === 0 ? 'chacun selon son poste' : `${chosen} rôle${chosen > 1 ? 's' : ''} choisi${chosen > 1 ? 's' : ''}`}</span>
      </div>
      <Info label="À quoi servent les rôles">
        <p>
          À chaque place, tu peux demander une façon de jouer : un latéral offensif monte dédoubler, un ailier intérieur repique dans l'axe, un attaquant
          de profondeur prend le dos de la défense… Sans rôle, le joueur joue comme le veut son poste.
        </p>
        <p>Le rôle appartient à la place : le remplaçant qui entre le reprend. Chaque formation garde ses rôles.</p>
      </Info>
      <div className="roles-list">
        {places.map((i) => {
          const p = pm.get(on[i]);
          const role = roleAt(tactic, i);
          const options: Choice[] = [FREE, ...ROLES_BY_SPOT[spots[i]]];
          // Un joueur aligné hors de son poste précis : on le signale, son rôle reste celui de la place.
          const astray = p && spotOf(p) !== spots[i];
          return (
            <div key={i} className="roles-place">
              <Segmented<Choice>
                legend={`${spots[i]} · ${p ? shortName(p) : SPOT_LABEL[spots[i]]}${astray ? ` (${spotOf(p!)})` : ''}`}
                options={options}
                label={(o) => (o === FREE ? 'Selon son poste' : ROLES[o].label)}
                value={role ?? FREE}
                onChange={(o) => onChange(withRole(tactic, i, o === FREE ? null : o))}
              />
              {role && <p className="roles-text">{ROLES[role].text}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
