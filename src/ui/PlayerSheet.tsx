// La fiche joueur : toutes les informations d'un joueur, affichées seulement à la demande (clic sur son nom).
// Elle s'ouvre dans une boîte de dialogue native : Échap la ferme et le focus revient où il était.

import { openDialog } from './dialog';
import { useEffect, useRef } from 'react';
import { fmtMoney, REVEAL_APPS, valueOf, wageOf } from '../core/values';
import { validBench, validLineup } from '../core/league';
import { ovr, POS_LABEL } from '../core/ratings';
import { FRESH_LABEL, freshOf, freshState, PRIME_AGE } from '../core/fresh';
import type { Game, Player } from '../core/types';
import { useStore } from '../store';
import { Potential } from './ds';
import { countryOf } from '../core/scout';
import { BONUS_LABEL, contractEnd } from '../core/contracts';
import { freeBonus } from '../core/mercato';
import { STAT_LABEL } from '../core/development';
import { SeasonRating, Segmented } from './bits';
import { DetailNotes, Gauge, Icon, Info, Level, Note, PosBadge, Row, Spark, spotText, Stat, Tag } from './ds';
import { canTalk, moraleOf, moraleWord } from '../core/morale';
import { promiseView, starterRefusal } from '../core/promises';
import { PromiseTrack } from './promises';
import { ABILITIES, abilitiesOf, GRADE_LABEL, gradeOf } from '../core/abilities';
import { learnable, roundsTo, studyOf, studyShare } from '../core/study';
import { plural } from '../core/util';
import { ABILITY_SHORT, AbilityBadge, Medals } from './abilityArt';
import { ORDER_KEYS, ORDERS, withOrder } from '../core/roles';
import { HIDDEN_KEYS, HIDDEN_LABEL, HIDDEN_TEXT, HIDDEN_WORDS, hiddenOf, knows, matchesToKnow, traitOf, TRAITS } from '../core/character';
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
  const promiseXi = useStore((s) => s.promiseXi);
  const openSwap = useStore((s) => s.openSwap);
  const setTactic = useStore((s) => s.setTactic);
  const goSub = useStore((s) => s.goSub);
  const ref = useRef<HTMLDialogElement>(null);
  const found = game && id !== null ? findPlayer(game, id) : null;
  // Son travail en cours dans ton club (pas celui commencé dans son ancien club).
  const mine = game && found ? studyOf(game, found.p) : undefined;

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
  const status: { text: string; tone: 'bad' | 'warn' | 'fire' }[] = [];
  if (found) {
    const p = found.p;
    if (p.fire) status.push({ text: `en feu (${p.fire} match${p.fire > 1 ? 's' : ''})`, tone: 'fire' });
    if ((p.out ?? 0) > 0) status.push({ text: `blessé : ${p.out} match${(p.out ?? 0) > 1 ? 's' : ''} d'absence`, tone: 'bad' });
    if ((p.banned ?? 0) > 0) status.push({ text: `suspendu : ${p.banned} match${(p.banned ?? 0) > 1 ? 's' : ''}`, tone: 'bad' });
    if (p.wantsOut) status.push({ text: p.betrayed !== undefined ? 'promesse non tenue : demande son transfert' : 'demande son transfert', tone: 'bad' });
    else if (p.wantsTime) status.push({ text: 'réclame du temps de jeu', tone: 'warn' });
    if ((p.yellows ?? 0) > 0) status.push({ text: `${p.yellows} carton${(p.yellows ?? 0) > 1 ? 's' : ''} jaune${(p.yellows ?? 0) > 1 ? 's' : ''}`, tone: 'warn' });
  }
  const origin =
    found?.where === 'market' ? 'Sur le marché' : found?.where === 'youth' ? 'Jeune du centre de formation' : found?.where === 'scout' ? 'Repéré par ton scout' : found?.where === 'free' ? 'Joueur libre' : found?.where === 'other' && game ? game.clubs[found.p.clubId]?.name : role;

  return (
    <dialog ref={ref} className="sheet" onClose={close} aria-labelledby="sheet-title">
      {found && (
        <div className="sheet-body ds-section">
          <div className={`sheet-hero ds-pc pos-${found.p.pos}`}>
            <span className="ds-pc-face">
              <Portrait p={found.p} size={80} />
              <PosBadge pos={found.p.pos} />
            </span>
            <div className="sheet-hero-id">
              <h2 id="sheet-title">
                {found.p.first} {found.p.last}
              </h2>
              <p>
                {spotText(found.p)} · {found.p.age} ans · {heightText(appearanceOf(found.p).height)}
                {found.p.nation ? ` · ${countryOf(found.p.nation).name}` : ''}
              </p>
              <span className="sheet-pot">
                <Potential p={found.p} />
                {found.p.hidden !== undefined && <small> précis après {REVEAL_APPS} matchs</small>}
              </span>
            </div>
            <Level value={ovr(found.p)} />
          </div>
          {(origin || status.length > 0) && (
            <div className="ds-tags">
              {origin && <Tag tone="info">{origin}</Tag>}
              {status.map((x) => (
                <Tag key={x.text} tone={x.tone}>
                  {x.text}
                </Tag>
              ))}
            </div>
          )}
          <DetailNotes p={found.p} />
          {game && found.p.clubId === game.userClubId && <ProgressGauge game={game} p={found.p} />}
          <div className="ds-stats sheet-stats">
            {found.price !== undefined && <Stat label="Prix" icon="euro" value={fmtMoney(found.price)} tone="warn" />}
            <Stat label="Valeur" icon="chart" value={fmtMoney(valueOf(found.p))} note="estimée" />
            <Stat label="Salaire" icon="euro" value={fmtMoney(wageOf(found.p))} note="par journée" />
            {(found.where === 'mine' || found.where === 'other') && found.p.contract !== undefined && (
              <Stat
                label="Contrat"
                icon="doc"
                value={found.p.contract === 1 ? 'fin' : `S${contractEnd(game!, found.p)}`}
                tone={found.p.contract === 1 ? 'bad' : undefined}
                note={found.p.contract === 1 ? (found.where === 'other' ? 'peut partir libre' : 'cette saison') : 'fin du contrat'}
              />
            )}
          </div>
          {found.where === 'mine' && (
            <div className="sheet-gauges">
              <Gauge
                label={`Fraîcheur · ${FRESH_LABEL[freshState(freshOf(found.p))]}`}
                text={`${Math.round(freshOf(found.p))}/100`}
                value={freshOf(found.p)}
                tone={freshState(freshOf(found.p)) === 'frais' ? undefined : freshState(freshOf(found.p)) === 'entame' ? 'warn' : 'bad'}
              />
              <Gauge
                label={`Moral · ${moraleWord(moraleOf(found.p)).word}`}
                text={`${moraleOf(found.p)}/100`}
                value={moraleOf(found.p)}
                tone={moraleOf(found.p) >= 60 ? undefined : moraleOf(found.p) >= 40 ? 'warn' : 'bad'}
              />
              {found.p.age > PRIME_AGE && <p className="sheet-small">Récupère moins vite à {found.p.age} ans.</p>}
            </div>
          )}
          {/* Ses consignes individuelles (un joueur de champ du club) : elles comptent dans les matchs joués par le noyau. */}
          {found.where === 'mine' && game && found.p.pos !== 'G' && (
            <div className="sheet-orders">
              <h3>Consignes en match</h3>
              {ORDER_KEYS.map((k) => {
                const tactic = game.clubs[game.userClubId].tactic;
                const v = tactic.playerOrders?.[found.p.id]?.[k] ?? 0;
                return (
                  <Segmented<'-1' | '0' | '1'>
                    key={k}
                    legend={ORDERS[k].label}
                    options={['-1', '0', '1']}
                    label={(o) => (o === '-1' ? ORDERS[k].less : o === '1' ? ORDERS[k].more : 'Normal')}
                    value={String(v) as '-1' | '0' | '1'}
                    onChange={(o) => setTactic(withOrder(tactic, found.p.id, k, o === '0' ? null : (Number(o) as -1 | 1)))}
                  />
                );
              })}
              <Info label="Ce que changent les consignes">
                {ORDER_KEYS.map((k) => (
                  <p key={k}>
                    <strong>{ORDERS[k].label}</strong> : {ORDERS[k].text}
                  </p>
                ))}
                <p>Elles suivent le joueur, où qu'il joue, et s'ajoutent au rôle de sa place.</p>
              </Info>
            </div>
          )}
          {(found.where === 'mine' || found.p.rn || (found.p.recent?.length ?? 0) > 0) && (
            <div className="sheet-season sheet-stats">
              <h3>Cette saison</h3>
              <div className="ds-stats">
                <Stat label="Matchs" icon="calendar" value={found.p.apps} note={`${found.p.goals} but${found.p.goals > 1 ? 's' : ''}`} />
                {found.p.rn ? (
                  <Stat label="Note" icon="star" value={<SeasonRating p={found.p} />} note="moyenne" title={found.p.motm ? `${found.p.motm} fois homme du match` : undefined} />
                ) : null}
                {found.p.recent && found.p.recent.length > 0 && (
                  <Stat
                    label="Forme"
                    icon="bolt"
                    value={FORM_LABEL[formState(formBonus(found.p))]}
                    tone={formBonus(found.p) >= 0.6 ? 'good' : formBonus(found.p) <= -0.6 ? 'bad' : undefined}
                    title={formTitle(found.p)}
                  >
                    {found.p.recent.length > 1 && (
                      <Spark values={found.p.recent} tone={formBonus(found.p) <= -0.6 ? 'bad' : undefined} label={`Dernières notes : ${found.p.recent.map(fmtRating).join(', ')}`} />
                    )}
                  </Stat>
                )}
              </div>
              {(found.p.shots ?? 0) + (found.p.saves ?? 0) + (found.p.assists ?? 0) > 0 && (
                <p className="sheet-small">
                  {found.p.shots ?? 0} tir{(found.p.shots ?? 0) > 1 ? 's' : ''} · {(found.p.xg ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} buts attendus (xG)
                  {` · ${found.p.assists ?? 0} passe${(found.p.assists ?? 0) > 1 ? 's' : ''} décisive${(found.p.assists ?? 0) > 1 ? 's' : ''}`}
                  {found.p.pos === 'G' ? ` · ${found.p.saves ?? 0} arrêts` : ''}
                </p>
              )}
            </div>
          )}
          <ul className="ds-list">
            {/* Ses capacités spéciales : ce qu'il fait mieux que les autres, de naissance ou apprises, et leur niveau. */}
            {abilitiesOf(found.p).map(({ key, grade }) => (
              <li key={key}>
                <Row
                  className="owner-row"
                  lead={<AbilityBadge k={key} grade={grade} size={30} />}
                  title={ABILITIES[key].label}
                  sub={`Capacité spéciale (${GRADE_LABEL[grade]}). ${ABILITIES[key].text}`}
                  wrap
                />
              </li>
            ))}
            {/* Son travail en cours, ou ce qu'il pourrait apprendre (Équipe › Capacités). */}
            {game && found.where === 'mine' && (mine || learnable(found.p).length > 0) && (
              <li>
                <Row
                  className="owner-row"
                  lead={mine ? <AbilityBadge k={mine.key} grade={gradeOf(found.p, mine.key)} size={30} /> : <Icon name="star" />}
                  title={mine ? `Apprend : ${ABILITY_SHORT[mine.key]}` : 'Capacités à apprendre'}
                  sub={
                    mine ? (
                      <>
                        <Medals grade={gradeOf(found.p, mine.key)} share={studyShare(found.p)} /> or dans {plural(roundsTo(game, found.p, mine.key), 'journée')}
                      </>
                    ) : (
                      learnable(found.p).map((k) => ABILITY_SHORT[k]).join(', ')
                    )
                  }
                  end={
                    <button
                      type="button"
                      className="btn btn-small"
                      onClick={() => {
                        close();
                        goSub('squad', 'capacites');
                      }}
                    >
                      Capacités
                    </button>
                  }
                  wrap
                />
              </li>
            )}
            {traitOf(found.p) && (
              <li>
                <Row className="owner-row" lead={<Icon name="heart" />} title={TRAITS[traitOf(found.p)!].label} sub={TRAITS[traitOf(found.p)!].text} wrap />
              </li>
            )}
            {/* Ses notes cachées : ce que le club en sait (il le découvre en le faisant jouer, ou par un rapport). */}
            {HIDDEN_KEYS.map((k) => {
              const known = knows(found.p, k);
              // Un joueur d'un autre club dont on ne sait rien : la ligne ne dirait rien.
              if (!known && found.where !== 'mine') return null;
              const degree = hiddenOf(found.p)[k];
              const left = matchesToKnow(found.p, k);
              return (
                <li key={k}>
                  <Row
                    className="owner-row"
                    lead={<Icon name={known ? 'info' : 'clock'} />}
                    title={HIDDEN_LABEL[k]}
                    sub={
                      known
                        ? `${HIDDEN_WORDS[k][degree - 1]}. ${HIDDEN_TEXT[k]}`
                        : `À découvrir : encore ${left} ${k === 'big' ? (left > 1 ? 'grands matchs' : 'grand match') : left > 1 ? 'matchs' : 'match'} sous tes ordres.`
                    }
                    end={known ? <Tag tone={degree >= 4 ? 'good' : degree <= 2 ? 'bad' : undefined}>{`${degree}/5`}</Tag> : undefined}
                    wrap
                  />
                </li>
              );
            })}
            {found.where === 'mine' && (found.p.focus || found.p.retrain) && (
              <li>
                <Row
                  className="owner-row"
                  lead={<Icon name="up" />}
                  title="Plan de progression"
                  wrap
                  sub={[found.p.focus ? `travaille ${STAT_LABEL[found.p.focus].toLowerCase()}` : '', found.p.retrain ? `devient ${POS_LABEL[found.p.retrain.to].toLowerCase()} dans ${found.p.retrain.left} j.` : '']
                    .filter(Boolean)
                    .join(', ')}
                />
              </li>
            )}
            {found.where === 'mine' && (found.p.bonus || found.p.clause) && (
              <li>
                <Row
                  className="owner-row"
                  lead={<Icon name="doc" />}
                  title="Prime et clause"
                  wrap
                  sub={`${found.p.bonus ? `${fmtMoney(found.p.bonus.amount)} ${BONUS_LABEL[found.p.bonus.kind]}` : 'pas de prime'} · ${found.p.clause ? `clause libératoire de ${fmtMoney(found.p.clause)}` : 'pas de clause'}`}
                />
              </li>
            )}
            {found.where === 'mine' && game && promiseView(game, found.p) && (
              <li>
                <Row
                  className="owner-row"
                  lead={<Icon name="clock" />}
                  title={found.p.promiseXi ? 'Promis : titulaire' : 'Promis : temps de jeu'}
                  wrap
                  sub={
                    found.p.promiseXi
                      ? `${found.p.promiseXi.need} fois sur les ${found.p.promiseXi.games} matchs de championnat (${promiseView(game, found.p)!.done} pour l'instant)`
                      : `${found.p.promise!.apps} matchs joués d'ici la fin de la saison ${found.p.promise!.season} (il en a ${found.p.apps})`
                  }
                  end={<PromiseTrack v={promiseView(game, found.p)!} />}
                />
              </li>
            )}
          </ul>
          {game && found.p.sellOn?.clubId === game.userClubId && found.p.clubId !== game.userClubId && (
            <Note tone="good" icon="euro">
              Tu touches {Math.round(found.p.sellOn.pct * 100)} % du prix si {game.clubs[found.p.clubId]?.name ?? 'son club'} le revend.
            </Note>
          )}
          {found.where === 'mine' && found.p.betrayed !== undefined && found.p.wantsOut && (
            <Note tone="bad" icon="alert">
              Tu ne lui as pas tenu ta promesse : il ne croit plus aux suivantes, et son agent lui cherche un club.
            </Note>
          )}
          <div className="ds-pc-actions sheet-actions">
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
            {found.where === 'mine' && game && (found.p.wantsTime || found.p.wantsOut) && !found.p.promise && !found.p.promiseXi && found.p.betrayed === undefined && (
              <>
                <button type="button" className="btn btn-primary" onClick={() => promise(found.p.id)} title="Il devra jouer la moitié des matchs restants ; sinon il partira tout de suite, vendu à 80 % de sa valeur">
                  Lui promettre du temps de jeu
                </button>
                {!starterRefusal(game, found.p) && (
                  <button type="button" className="btn" onClick={() => promiseXi(found.p.id)} title="Titulaire 4 fois sur les 6 prochains matchs de championnat ; sinon il partira tout de suite, vendu à 80 % de sa valeur">
                    Lui promettre une place de titulaire
                  </button>
                )}
              </>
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
