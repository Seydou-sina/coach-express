// Les rôles des joueurs (voir core/roles.ts) : à chaque place de la formation, la façon de jouer qu'on demande au
// joueur qui l'occupe. Une ligne par place, rangées comme sur le terrain, de l'attaque vers la défense ; le gardien n'a
// pas de rôle.

import { spotOf } from '../core/attributes';
import { rowsOf } from '../core/formations';
import type { PlayerMap } from '../core/match';
import { spotsOf } from '../core/ratings';
import { postRole, roleAt, ROLES, ROLES_BY_SPOT, withRole, type PlayRole } from '../core/roles';
import type { Tactic } from '../core/types';
import { shortName } from './bits';
import { Fold, Info } from './ds';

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
      {/* Sur téléphone, onze menus empilés faisaient un écran : ils attendent dans un volet. */}
      <Fold label="Choisir les rôles">
        <div className="roles-list">
          {places.map((i) => {
            const p = pm.get(on[i]);
            const role = roleAt(tactic, i);
            // Un joueur aligné hors de son poste précis : on le signale, son rôle reste celui de la place.
            const astray = p && spotOf(p) !== spots[i];
            return (
              <label key={i} className="field roles-place" title={role ? ROLES[role].text : undefined}>
                <span>
                  <b className="roles-spot">{spots[i]}</b> {p ? shortName(p) : ''}
                  {astray && <span className="muted"> (plutôt {spotOf(p!)})</span>}
                </span>
                <select value={role ?? ''} onChange={(e) => onChange(withRole(tactic, i, (e.target.value || null) as PlayRole | null))}>
                  <option value="">{postRole(tactic.formation, i) ? 'Selon son poste : piston' : 'Selon son poste'}</option>
                  {ROLES_BY_SPOT[spots[i]].map((r) => (
                    <option key={r} value={r}>
                      {ROLES[r].label}
                    </option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
        <Info label="À quoi servent les rôles">
          {[...new Set(places.map((i) => roleAt(tactic, i)).filter((r): r is PlayRole => !!r))].map((r) => (
            <p key={r}>
              <strong>{ROLES[r].label}</strong> : {ROLES[r].text}
            </p>
          ))}
          {places.some((i) => !roleAt(tactic, i) && postRole(tactic.formation, i)) && (
            <p>
              <strong>Piston</strong> : dans une défense à cinq sans milieu de couloir, le latéral monte tout le couloir quand l’équipe attaque.
            </p>
          )}
          <p>
            À chaque place, tu peux demander une façon de jouer : un latéral offensif monte dédoubler, un ailier intérieur repique dans l'axe, un
            attaquant de profondeur prend le dos de la défense… Sans rôle, le joueur joue comme le veut son poste.
          </p>
          <p>
            Le rôle appartient à la place : le remplaçant qui entre le reprend. Chaque formation garde ses rôles. Les consignes de chaque joueur se donnent
            sur sa fiche.
          </p>
        </Info>
      </Fold>
    </section>
  );
}
