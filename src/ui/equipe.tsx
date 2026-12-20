// L'écran Équipe : l'effectif et la composition, et les onglets qui s'y rattachent (consignes, vestiaire, contrats,
// progression).

import { useMemo } from 'react';
import { availableSquad, nextUserMatch, playerMap, squadOf, validBench, validLineup } from '../core/league';
import { RolesPanel } from './roles';
import { autoLineup, BENCH_SIZE, ovr, POS_LABEL, POS_ORDER } from '../core/ratings';
import { FRESH_LABEL, freshOf, freshState, tiredOnes, TIRED } from '../core/fresh';
import type { Player } from '../core/types';
import { useStore } from '../store';
import { SeasonRating, shortName, SubTabs, TacticControls } from './bits';
import { Fold, Icon, Info, Level, Meter, Note, PlayerRow, Tag } from './ds';
import { LineupBoard } from './LineupBoard';
import { ContractsPage } from './contracts';
import { moraleOf, moraleWord } from '../core/morale';
import { XI_GAMES } from '../core/promises';
import { DevelopmentPage } from './progression';
import { OrdersPage } from './orders';
import { DressingPage } from './dressing';
import { delegated } from '../core/assistant';
import { DelegateToggle } from './assistant';
import { expiring } from '../core/contracts';
import { WINTER_ROUND } from '../core/hooks';
import { Potential } from './ds';
import { subOpen } from '../core/unlocks';
import { SetPiecesPage } from './setPiecesPage';
import { AbilitiesPage } from './abilitiesPage';
import { StartingEleven } from './club';
import { Training } from './gestion';

/** Ce qu'il faut savoir d'un joueur de l'effectif d'un coup d'œil : la mention la plus importante, ou rien. */
function squadAlert(p: Player): { text: string; tone: 'bad' | 'warn' | 'info' | 'fire'; title?: string } | null {
  if ((p.out ?? 0) > 0) return { text: `blessé · ${p.out} m.`, tone: 'bad' };
  if ((p.banned ?? 0) > 0) return { text: 'suspendu', tone: 'bad' };
  if (p.wantsOut) return { text: 'veut partir', tone: 'bad', title: 'Il demande son transfert : fais-le jouer ou promets-lui du temps de jeu (fiche)' };
  if (p.promiseXi) {
    const x = p.promiseXi;
    const done = x.log.filter(Boolean).length;
    const danger = x.need - done >= x.games - x.log.length;
    return { text: `promis titulaire · ${done}/${x.need}`, tone: danger ? 'warn' : 'info', title: `Promesse : titulaire ${x.need} fois sur ${x.games ?? XI_GAMES} matchs de championnat` };
  }
  if (freshOf(p) < TIRED) return { text: `${FRESH_LABEL[freshState(freshOf(p))]} · ${Math.round(freshOf(p))} %`, tone: 'warn' };
  if (p.wantsTime) return { text: 'veut jouer', tone: 'warn', title: 'Il réclame du temps de jeu : fais-le jouer ou promets-lui du temps de jeu (fiche)' };
  if ((p.yellows ?? 0) === 2 && !p.banned) return { text: '2 jaunes', tone: 'warn', title: 'Au prochain carton jaune, un match de suspension' };
  if (p.contract === 1) return { text: 'fin de contrat', tone: 'warn', title: 'Dernière année de contrat : à prolonger dans Équipe › Contrats' };
  if (p.retrain) return { text: `→ ${POS_LABEL[p.retrain.to]}`, tone: 'info', title: `Reconversion : encore ${p.retrain.left} journée(s)` };
  if (p.fire) return { text: 'en feu', tone: 'fire' };
  return null;
}

/**
 * Un joueur de l'effectif : son visage, son nom et sa forme ; dessous, la mention qui compte (ou son âge), son
 * potentiel, sa note de la saison ; à droite, sa fraîcheur et son moral en jauges, et son niveau.
 */
function SquadRow({ p, dim, onOpen }: { p: Player; dim?: boolean; onOpen: () => void }) {
  const alert = squadAlert(p);
  const fresh = freshOf(p);
  const morale = moraleOf(p);
  return (
    <PlayerRow
      p={p}
      dim={dim}
      onOpen={onOpen}
      sub={
        <>
          {alert ? (
            <Tag tone={alert.tone} title={alert.title}>
              {alert.text}
            </Tag>
          ) : (
            <>
              <span>{p.age} ans</span>
              <Potential p={p} />
            </>
          )}
          <SeasonRating p={p} />
        </>
      }
      end={
        <>
          <span className="sq-vitals">
            <span title={`Fraîcheur ${Math.round(fresh)}/100 : ${FRESH_LABEL[freshState(fresh)]}`}>
              <Icon name="bolt" />
              <Meter value={fresh} size="thin" tone={freshState(fresh) === 'frais' ? undefined : freshState(fresh) === 'entame' ? 'warn' : 'bad'} label={`Fraîcheur ${Math.round(fresh)} sur 100`} />
            </span>
            <span title={`Moral ${morale}/100 : ${moraleWord(morale).word}`}>
              <Icon name="heart" />
              <Meter value={morale} size="thin" tone={morale >= 60 ? undefined : morale >= 40 ? 'warn' : 'bad'} label={`Moral ${morale} sur 100`} />
            </span>
          </span>
          <Level value={ovr(p)} small />
        </>
      }
    />
  );
}


export function SquadScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.squad) as 'compo' | 'consignes' | 'arretes' | 'vestiaire' | 'contrats' | 'progression' | 'entrainement' | 'capacites' | undefined) ?? 'compo';
  const goSub = useStore((s) => s.goSub);
  const ending = expiring(game).length;
  return (
    <div className="subpage">
      <SubTabs
        items={(
          [
            { id: 'compo', label: 'Composition' },
            { id: 'consignes', label: 'Consignes' },
            { id: 'arretes', label: 'Coups de pied arrêtés' },
            { id: 'vestiaire', label: 'Vestiaire' },
            { id: 'contrats', label: ending ? `Contrats (${ending} en fin)` : 'Contrats', dot: ending > 0 && game.round >= WINTER_ROUND },
            { id: 'progression', label: 'Progression' },
            { id: 'entrainement', label: 'Entraînement' },
            { id: 'capacites', label: 'Capacités' },
          ] as { id: typeof tab; label: string; dot?: boolean }[]
        ).filter((x) => subOpen(game, 'squad', x.id) || x.id === tab)}
        value={tab}
        onChange={(id) => goSub('squad', id)}
        label="Équipe"
      />
      {tab === 'compo' && <LineupPage />}
      {tab === 'consignes' && <OrdersPage game={game} />}
      {tab === 'arretes' && <SetPiecesPage game={game} />}
      {tab === 'vestiaire' && <DressingPage game={game} />}
      {tab === 'contrats' && <ContractsPage game={game} />}
      {tab === 'progression' && <DevelopmentPage game={game} />}
      {tab === 'entrainement' && <Training game={game} />}
      {tab === 'capacites' && <AbilitiesPage game={game} />}
    </div>
  );
}

function LineupPage() {
  const game = useStore((s) => s.game)!;
  const setTactic = useStore((s) => s.setTactic);
  const setMatchSquad = useStore((s) => s.setMatchSquad);
  const openSheet = useStore((s) => s.openSheet);
  const club = game.clubs[game.userClubId];
  const pm = useMemo(() => playerMap(game), [game]);
  const squad = squadOf(game, club.id);
  const on = validLineup(game, club);
  const bench = validBench(game, club, on);
  const role = (id: number): 'on' | 'bench' | 'reserve' => (on.includes(id) ? 'on' : bench.includes(id) ? 'bench' : 'reserve');
  const reserve = squad.filter((p) => role(p.id) === 'reserve').map((p) => p.id);
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;

  /** Échange deux joueurs entre titulaires, remplaçants et réserve. */
  const swap = (a: number, b: number): void => {
    const nextOn = [...on];
    const nextBench = [...bench];
    const ra = role(a);
    const rb = role(b);
    if (ra === 'on' && rb === 'on') {
      const ia = nextOn.indexOf(a);
      const ib = nextOn.indexOf(b);
      [nextOn[ia], nextOn[ib]] = [nextOn[ib], nextOn[ia]];
    } else if (ra === 'on' || rb === 'on') {
      const [starter, other] = ra === 'on' ? [a, b] : [b, a];
      nextOn[nextOn.indexOf(starter)] = other;
      // Le titulaire prend la place de son remplaçant sur le banc, ou part en réserve.
      if (role(other) === 'bench') nextBench[nextBench.indexOf(other)] = starter;
    } else {
      const [sub, res] = ra === 'bench' ? [a, b] : [b, a];
      nextBench[nextBench.indexOf(sub)] = res;
    }
    setMatchSquad(nextOn, nextBench);
  };

  // Les titulaires fatigués, et le onze qui les ferait souffler (un clic).
  const worn = tiredOnes(on.map((id) => pm.get(id)).filter((p): p is NonNullable<typeof p> => !!p));
  const rotate = (): void => setMatchSquad(autoLineup(availableSquad(game, club.id), club.tactic.formation, undefined, true), []);

  const ROLE_TITLE = { on: 'Titulaires', bench: 'Remplaçants', reserve: 'Réserve' } as const;
  // Les joueurs dont la mention est une alerte (blessé, fatigué, veut partir…), comptés sur le volet du téléphone.
  const watch = squad.filter((p) => ['bad', 'warn'].includes(squadAlert(p)?.tone ?? '')).length;

  return (
    <div className="screen screen-squad">
      <div className="col">
      <section className="card">
        <h2>Tactique</h2>
        <TacticControls value={club.tactic} onChange={setTactic} assistant={delegated(game, 'tactic')} />
        <DelegateToggle game={game} task="tactic" label="Laisser l'adjoint régler la tactique avant chaque match" />
        <Info label="Les styles">
          <p>La possession garde le ballon et attend l’ouverture ; la contre-attaque laisse venir et part vite à la récupération ; le pressing harcèle le porteur pour le reprendre haut. Aucun style n’en bat un autre : ce sont les joueurs qui font la différence.</p>
          <p>Face à plus fort que toi : l’état d’esprit défensif ferme le jeu (bloc bas), et la contre-attaque profite du peu de ballons que tu as. Plus l’écart est grand, plus ils te protègent ; à forces égales, ils n’apportent rien.</p>
          <p>Pressing, défense, largeur, jeu de passes et capitaine : onglet Consignes. Tireurs, corners et coups francs : onglet Coups de pied arrêtés.</p>
        </Info>
      </section>
      {opp && <StartingEleven game={game} clubId={opp.id} title="Leur onze probable" compact />}
      </div>

      <div className="col">
      <section className="card">
        <div className="card-head">
          <h2>Composition</h2>
          {!delegated(game, 'lineup') && (
            <button type="button" className="btn btn-small" onClick={() => setMatchSquad([], [])}>
              Meilleur onze et meilleur banc
            </button>
          )}
        </div>
        <DelegateToggle game={game} task="lineup" label="Laisser l'adjoint composer l'équipe avant chaque match" />
        {worn.length > 0 && !delegated(game, 'lineup') && (
          <div className="sq-alert" role="status">
            <Note tone="warn" icon="bolt">
              <strong>{worn.length > 1 ? `${worn.length} titulaires fatigués` : 'Un titulaire fatigué'}</strong> :{' '}
              {worn.map((p) => `${shortName(p)} (${Math.round(freshOf(p))} %)`).join(', ')}. Moins d'énergie, plus de risque de blessure.
            </Note>
            <button type="button" className="btn btn-small" onClick={rotate}>
              Faire tourner : le onze le plus en forme
            </button>
          </div>
        )}
        <Info label="La barre, la flèche">
          <p>
            La barre sous chaque joueur est sa <strong>fraîcheur</strong> : un match l'entame (environ 20 points pour 90 minutes), une semaine de repos en
            rend la moitié. Les joueurs de plus de 28 ans récupèrent moins vite.
          </p>
          <p>
            La flèche à côté du niveau est sa <strong>forme du moment</strong>, tirée de ses cinq derniers matchs : ▲ en confiance, ▼ en doute, jusqu'à 2
            points de niveau en plus ou en moins.
          </p>
        </Info>
        <LineupBoard
          formation={club.tactic.formation}
          on={on}
          bench={bench}
          reserve={reserve}
          pm={pm}
          onSwap={swap}
          benchTitle={`Remplaçants (${bench.length} sur ${BENCH_SIZE})`}
          readOnly={delegated(game, 'lineup')}
        />
      </section>
      <RolesPanel tactic={club.tactic} on={on} pm={pm} onChange={setTactic} />
      </div>

      <div className="col">
      <section className="card fill">
        <div className="card-head">
          <h2>Effectif ({squad.length} joueurs)</h2>
        </div>
        {/* Sur téléphone, le terrain et le banc montrent déjà chacun : la liste détaillée attend dans un volet. */}
        <Fold label="Fraîcheur, moral et mentions" extra={watch > 0 ? <Tag tone="warn">{watch} à surveiller</Tag> : undefined}>
          {(['on', 'bench', 'reserve'] as const).map((r) => {
            const list = squad.filter((p) => role(p.id) === r).sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
            if (list.length === 0) return null;
            return (
              <div key={r} className="sq-group">
                <h3>
                  {ROLE_TITLE[r]} <span>{list.length}</span>
                </h3>
                <ul className="ds-list">
                  {list.map((p) => (
                    <li key={p.id}>
                      <SquadRow p={p} dim={r === 'reserve'} onOpen={() => openSheet(p.id)} />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </Fold>
      </section>
      </div>
    </div>
  );
}
