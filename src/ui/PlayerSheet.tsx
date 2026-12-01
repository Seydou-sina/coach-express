// La fiche joueur : toutes les informations d'un joueur, affichées seulement à la demande (clic sur son nom).
// Elle s'ouvre dans une boîte de dialogue native : Échap la ferme et le focus revient où il était.

import { openDialog } from './dialog';
import { useEffect, useRef } from 'react';
import { fmtMoney, REVEAL_APPS, valueOf, wageOf } from '../core/economy';
import { validBench, validLineup } from '../core/game';
import { ovr, POS_LABEL } from '../core/ratings';
import { FRESH_LABEL, freshOf, freshState, PRIME_AGE } from '../core/fresh';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { Potential } from './manage';
import { countryOf } from '../core/scout';
import { BONUS_LABEL, contractEnd } from '../core/contracts';
import { freeBonus } from '../core/mercato';
import { STAT_LABEL } from '../core/development';
import { SeasonRating } from './bits';
import { canTalk, moraleOf, moraleWord } from '../core/morale';
import { traitOf, TRAITS } from '../core/character';
import { isWindowOpen } from '../core/transfers';
import { DIVISIONS } from '../core/world';
import { ProgressGauge } from './gauge';
import { FORM_LABEL, formBonus, formState } from '../core/form';
import { fmtRating } from './bits';
import { formTitle } from './formMark';
import { Portrait } from './Portrait';
import { appearanceOf, heightText } from '../core/looks';

type Found = { p: Player; where: 'mine' | 'market' | 'youth' | 'scout' | 'free' | 'other'; price?: number };

/** Cherche le joueur dans l'effectif, sur le marché ou parmi les jeunes du centre. */
function findPlayer(g: Game, id: number): Found | null {
  const listing = g.market.find((l) => l.player.id === id);
  if (listing) return { p: listing.player, where: 'market', price: listing.price };
  const young = g.youth.find((p) => p.id === id);
  if (young) return { p: young, where: 'youth' };
  const find = g.scouting.finds.find((f) => f.player.id === id);
  if (find) return { p: find.player, where: 'scout', price: find.price };
  const agent = g.free.find((a) => a.player.id === id);
  if (agent) return { p: agent.player, where: 'free', price: freeBonus(agent.player) };
  const p = g.players.find((x) => x.id === id);
  if (!p) return null;
  return { p, where: p.clubId === g.userClubId ? 'mine' : 'other' };
}

export function PlayerSheet() {
  const game = useStore((s) => s.game);
  const id = useStore((s) => s.sheet);
  const close = useStore((s) => s.closeSheet);
  const talk = useStore((s) => s.talk);
  const promise = useStore((s) => s.promise);
  const openSwap = useStore((s) => s.openSwap);
  const ref = useRef<HTMLDialogElement>(null);
  const found = game && id !== null ? findPlayer(game, id) : null;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (found && !d.open) openDialog(d);
    if (!found && d.open) d.close();
  }, [found]);

  let role = '';
  if (game && found?.where === 'mine') {
    const club = game.clubs[game.userClubId];
    const on = validLineup(game, club);
    role = on.includes(found.p.id) ? 'Titulaire' : validBench(game, club, on).includes(found.p.id) ? 'Remplaçant' : 'Réserve';
  }
  const status: string[] = [];
  if (found) {
    const p = found.p;
    if (p.fire) status.push(`En feu (${p.fire} match${p.fire > 1 ? 's' : ''})`);
    if ((p.out ?? 0) > 0) status.push(`Blessé : ${p.out} match${(p.out ?? 0) > 1 ? 's' : ''} d'absence`);
    if ((p.banned ?? 0) > 0) status.push(`Suspendu : ${p.banned} match${(p.banned ?? 0) > 1 ? 's' : ''}`);
    if (p.wantsOut) status.push('Demande son transfert');
    else if (p.wantsTime) status.push('Réclame du temps de jeu');
    if ((p.yellows ?? 0) > 0) status.push(`${p.yellows} carton${(p.yellows ?? 0) > 1 ? 's' : ''} jaune${(p.yellows ?? 0) > 1 ? 's' : ''}`);
  }
  const origin =
    found?.where === 'market' ? 'Sur le marché' : found?.where === 'youth' ? 'Jeune du centre de formation' : found?.where === 'scout' ? 'Repéré par ton scout' : found?.where === 'free' ? 'Joueur libre' : found?.where === 'other' && game ? game.clubs[found.p.clubId]?.name : role;

  return (
    <dialog ref={ref} className="sheet" onClose={close} aria-labelledby="sheet-title">
      {found && (
        <div className="sheet-body">
          <div className="sheet-id">
            <Portrait p={found.p} size={76} />
            <div>
              <div className="pcard-head">
                <span className={`pos-tag pos-${found.p.pos}`} title={POS_LABEL[found.p.pos]}>
                  {found.p.pos}
                </span>
                <h2 id="sheet-title">
                  {found.p.first} {found.p.last}
                </h2>
              </div>
              <p className="muted">
                {POS_LABEL[found.p.pos]} · {found.p.age} ans · {heightText(appearanceOf(found.p).height)}
                {found.p.nation ? ` · ${countryOf(found.p.nation).name}` : ''}
                {origin ? ` · ${origin}` : ''}
              </p>
            </div>
          </div>
          {status.length > 0 && <p className="sheet-status">{status.join(' · ')}</p>}
          <dl className="pstats">
            <div className="pstats-main">
              <dt>Niveau</dt>
              <dd>{ovr(found.p)}</dd>
            </div>
            <div>
              <dt>ATT</dt>
              <dd>{found.p.att}</dd>
            </div>
            <div>
              <dt>DÉF</dt>
              <dd>{found.p.def}</dd>
            </div>
            <div>
              <dt>PHY</dt>
              <dd>{found.p.phy}</dd>
            </div>
            <div>
              <dt>MEN</dt>
              <dd>{found.p.men}</dd>
            </div>
          </dl>
          {game && found.p.clubId === game.userClubId && <ProgressGauge game={game} p={found.p} />}
          <dl className="ledger">
            <div>
              <dt>Potentiel</dt>
              <dd>
                <Potential p={found.p} />
                {found.p.hidden !== undefined && <span className="muted small"> précis après {REVEAL_APPS} matchs</span>}
              </dd>
            </div>
            {found.price !== undefined && (
              <div>
                <dt>Prix</dt>
                <dd>{fmtMoney(found.price)}</dd>
              </div>
            )}
            <div>
              <dt>Valeur estimée</dt>
              <dd>{fmtMoney(valueOf(found.p))}</dd>
            </div>
            <div>
              <dt>Salaire par journée</dt>
              <dd>{fmtMoney(wageOf(found.p))}</dd>
            </div>
            {found.where === 'mine' && (found.p.focus || found.p.retrain) && (
              <div>
                <dt>Plan de progression</dt>
                <dd className="wrap">
                  {[found.p.focus ? `travaille ${STAT_LABEL[found.p.focus].toLowerCase()}` : '', found.p.retrain ? `devient ${POS_LABEL[found.p.retrain.to].toLowerCase()} dans ${found.p.retrain.left} j.` : '']
                    .filter(Boolean)
                    .join(', ')}
                </dd>
              </div>
            )}
            {found.where === 'mine' && (
              <div>
                <dt>Fraîcheur</dt>
                <dd className={`wrap fresh-${freshState(freshOf(found.p))}`}>
                  {Math.round(freshOf(found.p))}/100 · {FRESH_LABEL[freshState(freshOf(found.p))]}
                  {found.p.age > PRIME_AGE && <span className="muted small"> · récupère moins vite à {found.p.age} ans</span>}
                </dd>
              </div>
            )}
            {found.where === 'mine' && (
              <div>
                <dt>Moral</dt>
                <dd className={moraleWord(moraleOf(found.p)).cls}>
                  {moraleOf(found.p)}/100 · {moraleWord(moraleOf(found.p)).word}
                </dd>
              </div>
            )}
            {found.where === 'mine' && (found.p.bonus || found.p.clause) && (
              <div>
                <dt>Prime · clause</dt>
                <dd className="wrap">
                  {found.p.bonus ? `${fmtMoney(found.p.bonus.amount)} ${BONUS_LABEL[found.p.bonus.kind]}` : 'pas de prime'} ·{' '}
                  {found.p.clause ? `clause ${fmtMoney(found.p.clause)}` : 'pas de clause'}
                </dd>
              </div>
            )}
            {traitOf(found.p) && (
              <div>
                <dt>Caractère</dt>
                <dd className="wrap">
                  <strong>{TRAITS[traitOf(found.p)!].label}</strong>
                  <span className="muted small"> · {TRAITS[traitOf(found.p)!].text}</span>
                </dd>
              </div>
            )}
            {found.where === 'mine' && found.p.promise && (
              <div>
                <dt>Promesse</dt>
                <dd className="wrap">
                  {found.p.promise.apps} matchs joués d'ici la fin de la saison {found.p.promise.season} (il en a {found.p.apps})
                </dd>
              </div>
            )}
            {(found.where === 'mine' || found.where === 'other') && found.p.contract !== undefined && (
              <div>
                <dt>Contrat</dt>
                <dd className="wrap">
                  {found.p.contract === 1
                    ? found.where === 'other'
                      ? 'se termine cette saison : il peut partir libre'
                      : 'se termine cette saison'
                    : `jusqu'à la fin de la saison ${contractEnd(game!, found.p)}`}
                </dd>
              </div>
            )}
            {(found.p.shots ?? 0) + (found.p.assists ?? 0) + (found.p.saves ?? 0) > 0 && (
              <div>
                <dt>Tirs · xG · passes déc.{found.p.pos === 'G' ? ' · arrêts' : ''}</dt>
                <dd>
                  {found.p.shots ?? 0} · {(found.p.xg ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} · {found.p.assists ?? 0}
                  {found.p.pos === 'G' ? ` · ${found.p.saves ?? 0}` : ''}
                </dd>
              </div>
            )}
            {found.p.recent && found.p.recent.length > 0 && (
              <div>
                <dt>Forme du moment</dt>
                <dd className={`wrap form-${formState(formBonus(found.p))}`} title={formTitle(found.p)}>
                  {FORM_LABEL[formState(formBonus(found.p))]}
                  <span className="muted small"> · dernières notes {found.p.recent.map(fmtRating).join(' · ')}</span>
                </dd>
              </div>
            )}
            {found.p.rn ? (
              <div>
                <dt>Note moyenne</dt>
                <dd>
                  <SeasonRating p={found.p} />
                  {found.p.motm ? <span className="muted small"> · {found.p.motm} fois homme du match</span> : null}
                </dd>
              </div>
            ) : null}
            {found.where === 'mine' && (
              <div>
                <dt>Cette saison</dt>
                <dd>
                  {found.p.apps} match{found.p.apps > 1 ? 's' : ''}, {found.p.goals} but{found.p.goals > 1 ? 's' : ''}
                </dd>
              </div>
            )}
          </dl>
          {game && found.p.sellOn?.clubId === game.userClubId && found.p.clubId !== game.userClubId && (
            <p className="small money-good">Tu touches {Math.round(found.p.sellOn.pct * 100)} % du prix si {game.clubs[found.p.clubId]?.name ?? 'son club'} le revend.</p>
          )}
          <div className="actions">
            {found.where === 'other' && game && game.userClubId >= 0 && game.clubs[found.p.clubId]?.division < DIVISIONS && !found.p.loanOut && !found.p.loanIn && (
              <button type="button" className="btn" disabled={!isWindowOpen(game)} onClick={() => openSwap(found.p.id)} title={isWindowOpen(game) ? undefined : 'Les échanges se font pendant le mercato'}>
                Proposer un échange
              </button>
            )}
            {found.where === 'mine' && game && (
              <button type="button" className="btn" disabled={!canTalk(game, found.p)} onClick={() => talk(found.p.id)} title={canTalk(game, found.p) ? undefined : 'Un entretien toutes les 3 journées au plus'}>
                Parler avec lui
              </button>
            )}
            {found.where === 'mine' && game && (found.p.wantsTime || found.p.wantsOut) && !found.p.promise && (
              <button type="button" className="btn btn-primary" onClick={() => promise(found.p.id)} title="Il devra jouer la moitié des matchs restants, sinon son moral chutera">
                Lui promettre du temps de jeu
              </button>
            )}
            <button type="button" className="btn" onClick={close}>
              Fermer la fiche
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
