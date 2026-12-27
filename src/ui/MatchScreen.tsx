import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createNationsMatch, NATION_ROUND_NAME, NATION_ROUNDS, nationKit, nationOf } from '../core/coach';
import { CUP_ROUND_NAMES } from '../core/cup';
import { EURO_ROUND_NAMES } from '../core/euro';
import { createUserMatch } from '../core/game';
import { playerMap } from '../core/league';
import {
  controlShare, FULL_TIME, maxSubs, moveOnPitch, rateMatch, resultOf, setTactic, stepMinute, substitute, swapBeforeKickoff, swapSlots, undoableSub, undoSubstitute,
  type MatchEvent, type MatchResult, type MatchState, type PlayerMap,
} from '../core/match';
import { applyChoice, nextMoment } from '../core/moments';
import { aggregate, createFriendly, LEVEL_RULE_LABEL, outcomeText } from '../core/challenge';
import { levelIn, STYLE_LABEL, slotsOf, POS_ORDER } from '../core/ratings';
import { crowdOf, matchStadium, type MatchStadium } from '../core/stadium';
import { MatchHype } from './hooksUi';
import { isDerby } from '../core/derby';
import type { Club, Player, Pos, Tactic } from '../core/types';
import { useStore, type PitchView } from '../store';
import { Crest, EventIcon, fmtRating, TacticControls, TeamTag } from './bits';
import { Duel, Head, Icon, Note, PlayerRow, Ring, Tag } from './ds';
import { Portrait } from './Portrait';
import { teamColors } from './kit';
import { LineupBoard } from './LineupBoard';
import { FormMark } from './formMark';
import { TIRED } from '../core/fresh';
import { Pitch } from './Pitch';
import { OrdersControls } from './orders';
import { xgOf } from '../core/stats';
import { ordersOf } from '../core/orders';
import { drawWeather, hasCross, isShot, isStaged, RESULT_AT, sceneMs, SHOT_AT, WEATHER_LABEL, type Driver, type Rewind, type Scene } from './pitchSim';
import { applyChoiceSpatial, attachSpatial, minuteDone, stepMinuteSpatial, type SpatialLive } from '../core/spatialMatch';
import { shotAtU, SPATIAL_SCENE_MS, spatialDriver } from './spatialLive';
import { download } from './download';
import { matchFileName, recordMatch, recordSpatialMatch, type LineupStep, type MatchFile } from './replay';
import { ReplayScreen } from './ReplayScreen';
import { AnalysisScreen } from './AnalysisScreen';
import { PlayerCredits } from './playerCredits';
import { haptics } from './haptics';
import { sfx } from './sfx';
import { formationName } from '../core/formations';
import { choiceArt, ChoiceBody } from './choiceArt';
import type { Spot } from '../core/attributes';


/** Les vues du terrain, dans l'ordre des boutons. */
const PITCH_VIEWS: { id: PitchView; label: string; hint: string }[] = [
  { id: '2d', label: '2D', hint: 'Terrain vu du dessus' },
  { id: '3d', label: '3D', hint: 'Caméra de télévision : elle suit le ballon' },
  { id: '3d-wide', label: '3D large', hint: 'Tout le terrain, du haut de la tribune' },
];

/**
 * Avant le coup d'envoi, la sortie du tunnel : les deux onze face à face (numéro, poste, niveau, forme du moment et
 * fraîcheur quand il y a lieu), l'affluence et l'enjeu.
 * « Entrer sur le terrain » laisse place au terrain et au coup d'envoi.
 */
function Tunnel({ m, pm, clubs, me, info, onEnter }: { m: MatchState; pm: PlayerMap; clubs: readonly [Club, Club]; me: 0 | 1; info: ReactNode; onEnter: () => void }) {
  const lineOf = (s: 0 | 1): { p: Player; slot: Pos; level: number }[] => {
    const team = m.teams[s];
    const slots = slotsOf(team.tactic.formation);
    return team.on
      .map((id, i) => ({ p: pm.get(id)!, slot: slots[i], level: pm.get(id) ? levelIn(pm.get(id)!, team.tactic.formation, i) : 0 }))
      .filter((x) => x.p)
      .sort((a, b) => POS_ORDER.indexOf(a.slot) - POS_ORDER.indexOf(b.slot));
  };
  return (
    <div className="tunnel">
      <div className="tunnel-teams">
        {([0, 1] as const).map((s) => {
          const list = lineOf(s);
          const avg = Math.round(list.reduce((t, x) => t + x.level, 0) / Math.max(1, list.length));
          const team = m.teams[s];
          return (
            <section
              key={s}
              className={`tunnel-team${s === me ? ' is-mine' : ''}`}
              style={{ '--club-1': clubs[s].colors[0], '--club-2': clubs[s].colors[1] } as CSSProperties}
              aria-label={`Le onze de ${clubs[s].name}`}
            >
              <header className="tunnel-head">
                <Crest club={clubs[s]} size={32} />
                <div>
                  <strong>{clubs[s].name}</strong>
                  <span className="muted small">
                    {formationName(team.tactic.formation)} · {STYLE_LABEL[team.tactic.style]} · niveau {avg}
                  </span>
                </div>
              </header>
              <ol className="tunnel-list">
                {list.map(({ p, slot, level }, i) => (
                  <li key={p.id} title={`${i + 1}. ${p.first} ${p.last}`}>
                    <Portrait p={p} size={26} className={`tunnel-face pos-${slot}`} />
                    <span className={`pos-tag pos-${slot}`}>{slot}</span>
                    <span className="tunnel-name">
                      {p.first[0]}. {p.last}
                    </span>
                    <span className="tunnel-lvl">
                      {(team.energy[p.id] ?? 100) < TIRED && (
                        <span className="tunnel-tired" title="Fraîcheur au coup d'envoi : il est fatigué">
                          {Math.round(team.energy[p.id])} %
                        </span>
                      )}
                      <FormMark p={p} />
                      {Math.round(level)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </div>
      <div className="tunnel-info">{info}</div>
      <button type="button" className="btn btn-primary btn-big tunnel-go" onClick={onEnter}>
        Entrer sur le terrain
      </button>
    </div>
  );
}

/** Le temps de calcul d'une tranche de minute du noyau (millisecondes) : l'écran se redessine entre deux tranches. */
const SLICE_MS = 5;

/** Tout ce que l'écran de match doit savoir du match à jouer : un match du club, ou un match de la sélection. */
interface MatchSetup {
  match: MatchState;
  pm: PlayerMap;
  /** Le camp du joueur : 0 s'il reçoit, 1 sinon. */
  me: 0 | 1;
  clubs: readonly [Club, Club];
  /** La compétition et le tour, au-dessus du score. */
  title: string;
  derby: boolean;
  /** Le stade du match, tel que la vue 3D le montre. */
  stadium: MatchStadium;
  /** Élimination directe : on parle de qualification, pas de victoire. */
  knockout: boolean;
  /** Une finale : le vainqueur soulève le trophée. */
  final: boolean;
  /** Le match se joue en plein hiver : neige et brouillard y sont plus fréquents. */
  winter: boolean;
  /** Avant le coup d'envoi, sous les deux onze : l'affluence, l'enjeu. */
  tunnelInfo: ReactNode;
  /** Avant le coup d'envoi, échanger un titulaire et un remplaçant ne coûte pas de changement (la sélection se compose ici). */
  freeLineup: boolean;
  doneLabel: string;
  onDone: (result: MatchResult) => void;
  backLabel: string;
  onBack: () => void;
}

function NoMatch({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <main className="page">
      <section className="card">
        <p>Aucun match à jouer pour le moment.</p>
        <button type="button" className="btn btn-primary" onClick={onBack}>
          {label}
        </button>
      </section>
    </main>
  );
}

export function MatchScreen() {
  const game = useStore((s) => s.game)!;
  const go = useStore((s) => s.go);
  const commitRound = useStore((s) => s.commitRound);
  // Le match est créé une seule fois : il vit ensuite en dehors de la sauvegarde jusqu'au coup de sifflet final.
  const [init] = useState(() => createUserMatch(game));
  if (!init) return <NoMatch label="Revenir au club" onBack={() => go('club')} />;
  const { match, pm, uf } = init;
  const me = uf.side;
  const clubs = [game.clubs[match.teams[0].clubId], game.clubs[match.teams[1].clubId]] as const;
  const opp = clubs[me === 0 ? 1 : 0];
  const derby = isDerby(game, opp.id);
  const crowd = crowdOf(game, me === 0, derby);
  const venue = matchStadium(game, clubs[0].id, derby);
  return (
    <LiveMatch
      setup={{
        match,
        pm,
        me,
        clubs,
        title:
          uf.kind === 'euro'
            ? `Coupe d'Europe · ${EURO_ROUND_NAMES[game.euro.round]}`
            : uf.kind === 'cup'
              ? `Coupe · ${CUP_ROUND_NAMES[game.cup.round]}`
              : `Journée ${game.round + 1}`,
        derby,
        stadium: venue,
        knockout: uf.kind !== 'league',
        final: false,
        // Les journées autour de la trêve hivernale.
        winter: game.round >= 6 && game.round <= 11,
        tunnelInfo: (
          <>
            {venue.look && <p className="tunnel-venue">{venue.look.name}</p>}
            <p className="tunnel-crowd">
              <strong>{crowd.toLocaleString('fr-FR')}</strong>{' '}
              {me === 0 ? `spectateurs dans ton stade${derby ? ', à guichets fermés pour le derby' : ''}` : `de tes supporters ont fait le déplacement`}
            </p>
            <MatchHype game={game} oppId={opp.id} kind={uf.kind} />
          </>
        ),
        // Avant le coup d'envoi, échanger avec le banc ne coûte pas de changement (le titulaire reste sur le banc).
        freeLineup: true,
        doneLabel: 'Voir les autres résultats',
        onDone: (result) => commitRound(uf, result),
        backLabel: 'Revenir au club',
        onBack: () => go('club'),
      }}
    />
  );
}

/** Un match de la Coupe des nations, dirigé par le sélectionneur : la sélection joue comme un club le temps du match. */
export function NationsMatchScreen() {
  const game = useStore((s) => s.game)!;
  const go = useStore((s) => s.go);
  const commitNations = useStore((s) => s.commitNations);
  const [init] = useState(() => createNationsMatch(game, playerMap(game)));
  if (!init) return <NoMatch label="Revenir au bilan de la saison" onBack={() => go('season')} />;
  const { match, pm, side, round, opp } = init;
  const names = side === 0 ? [nationOf(game).name, opp] : [opp, nationOf(game).name];
  const asClub = (name: string, i: number): Club => ({ id: -10 - i, name, division: -1, tactic: match.teams[i].tactic, lineup: [], ...nationKit(name) });
  const clubs = [asClub(names[0], 0), asClub(names[1], 1)] as const;
  return (
    <LiveMatch
      setup={{
        match,
        pm,
        me: side,
        clubs,
        title: `Coupe des nations · ${NATION_ROUND_NAME[round]}`,
        derby: false,
        // Une phase finale entre nations : un grand stade plein, des supporters des deux pays.
        stadium: { capacity: 45000, fill: 0.92, away: 0.8 },
        knockout: true,
        final: round === NATION_ROUNDS.length - 1,
        // La Coupe des nations se joue en fin de saison.
        winter: false,
        tunnelInfo: (
          <>
            <p className="tunnel-crowd">
              <strong>{NATION_ROUND_NAME[round]}</strong> de la Coupe des nations
            </p>
            <div className="hype">
              <p className="hype-tags">
                <span className="tag tag-mid">Élimination directe : prolongation, puis tirs au but</span>
              </p>
              <p className="muted small">
                Avant le coup d'envoi, compose ton onze dans « Tactique et changements » : les échanges avec le banc sont libres.
              </p>
            </div>
          </>
        ),
        freeLineup: true,
        doneLabel: 'Revenir au bilan de la saison',
        onDone: commitNations,
        backLabel: 'Revenir au bilan de la saison',
        onBack: () => go('season'),
      }}
    />
  );
}

/**
 * Le match d'un défi entre amis (voir challenge.ts) : chez moi, contre l'équipe de mon ami, menée par l'ordinateur avec
 * sa tactique. Un match amical : rien n'en reste dans la carrière, seul son score part dans le défi.
 */
export function FriendlyMatchScreen() {
  const game = useStore((s) => s.game)!;
  const id = useStore((s) => s.friendlyId);
  const goSub = useStore((s) => s.goSub);
  const commitFriendly = useStore((s) => s.commitFriendly);
  const rec = game.challenges?.find((r) => r.id === id) ?? null;
  const [init] = useState(() => (rec ? createFriendly(game, rec) : null));
  const back = (): void => goSub('trophy', 'defis');
  if (!init || !rec) return <NoMatch label="Revenir aux défis" onBack={back} />;
  const mine = game.clubs[game.userClubId];
  const legName = init.leg === 1 ? 'aller' : 'retour';
  const first = rec.leg1 && init.leg === 2 ? aggregate({ ...rec, leg2: undefined }) : null;
  return (
    <LiveMatch
      setup={{
        match: init.match,
        pm: init.pm,
        me: 0,
        clubs: [mine, init.guest],
        title: `Défi entre amis · match ${legName}`,
        derby: false,
        stadium: matchStadium(game, mine.id, false),
        knockout: false,
        final: false,
        winter: false,
        tunnelInfo: (
          <>
            <p className="tunnel-crowd">
              Un match amical : il ne compte pas pour ta saison (ni fatigue, ni blessure, ni carton).
            </p>
            <div className="hype">
              <p className="hype-tags">
                <span className="tag tag-mid">{LEVEL_RULE_LABEL[rec.rule].label}</span>
                {first && (
                  <span className="tag tag-mid">
                    Aller : {outcomeText(first)}, chez lui
                  </span>
                )}
              </p>
              <p className="muted small">
                {init.leg === 1
                  ? `Le match aller, chez toi. Le retour se jouera chez ${init.guest.name}, et les deux scores s'additionneront.`
                  : `Le match retour, chez toi : il s'ajoute au score de l'aller.`}{' '}
                {rec.rule === 'egal' && init.shift !== 0
                  ? `À niveau égal : l'équipe de ${init.guest.name} est ${init.shift > 0 ? 'relevée' : 'abaissée'} de ${Math.abs(init.shift)} point${Math.abs(init.shift) > 1 ? 's' : ''}, au niveau de ton onze.`
                  : ''}
              </p>
              <p className="muted small">L'équipe de ton ami est menée par l'ordinateur, avec sa tactique. Avant le coup d'envoi, les échanges avec le banc sont libres.</p>
            </div>
          </>
        ),
        freeLineup: true,
        doneLabel: 'Voir le défi',
        onDone: (result) => void commitFriendly(rec.id, result, init.pm),
        backLabel: 'Revenir aux défis',
        onBack: back,
      }}
    />
  );
}

function LiveMatch({ setup }: { setup: MatchSetup }) {
  const { match: m, pm, me, clubs } = setup;
  const sound = useStore((s) => s.sound);
  const toggleSound = useStore((s) => s.toggleSound);
  const pitchView = useStore((s) => s.pitchView);
  const setPitchView = useStore((s) => s.setPitchView);
  const fx = useStore((s) => s.fx);
  const toggleFx = useStore((s) => s.toggleFx);
  const engine = useStore((s) => s.engine);
  const setEngine = useStore((s) => s.setEngine);
  // Le temps qu'il fait est tiré une fois, à l'entrée des joueurs : il ne change que l'image et le son.
  const [weather] = useState(() => drawWeather(setup.winter));
  const them: 0 | 1 = me === 0 ? 1 : 0;

  const [, setTick] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [panel, setPanel] = useState(false);
  /** Dans le panneau tactique : les joueurs (changements) ou les consignes d'équipe. */
  const [ordersView, setOrdersView] = useState(false);
  /** Nombre d'événements déjà montrés au joueur : le score ne change qu'une fois l'action jouée. */
  const [revealed, setRevealed] = useState(0);
  const [scene, setScene] = useState<Scene | null>(null);
  /** Avant le coup d'envoi : la sortie du tunnel, avant de montrer le terrain. */
  const [tunnelOpen, setTunnel] = useState(m.minute === 0);
  const tunnel = tunnelOpen && m.minute === 0 && !m.finished;
  /** Le plan d'ouverture (la vue 3D survole le stade avant le coup d'envoi) a été vu ou passé : une fois par match. */
  const [opened, setOpened] = useState(false);
  const sceneCount = useRef(0);
  const momentRef = useRef<HTMLElement>(null);
  const bump = (): void => setTick((t) => t + 1);

  /** Minute après minute, qui est sur le terrain et qui tient le jeu : de quoi rejouer le match dans un fichier. */
  const steps = useRef<LineupStep[]>([]);
  const note = (): void => {
    steps.current.push({
      minute: m.minute,
      on: [[...m.teams[0].on], [...m.teams[1].on]],
      formation: [m.teams[0].tactic.formation, m.teams[1].tactic.formation],
      share: m.minute > 0 ? controlShare(m, pm) : 0.5,
    });
  };
  /**
   * Le noyau spatial, si le match se joue avec lui (le moteur par défaut) : il est mis en place au coup d'envoi, et le
   * choix du moteur ne change plus ensuite. Une minute se calcule par tranches de 5 ms au plus : l'écran reste fluide,
   * même sur un appareil lent.
   */
  const spatial = useRef<{ live: SpatialLive; drive: Driver } | null>(null);
  const onSpatial = spatial.current !== null || (m.minute === 0 && engine === 'spatial');
  const advance = (): void => {
    if (steps.current.length === 0) note();
    if (spatial.current === null && m.minute === 0 && engine === 'spatial') {
      const live = attachSpatial(m, pm);
      spatial.current = { live, drive: spatialDriver(live) };
    }
    if (spatial.current) stepMinuteSpatial(m, pm, spatial.current.live, SLICE_MS);
    else stepMinute(m, pm);
    // Les compositions se notent une fois par minute, quand elle est finie.
    if (!spatial.current || minuteDone(spatial.current.live)) note();
  };
  /** Une minute du noyau commencée et pas encore finie (le temps de calcul d'une tranche était écoulé). */
  const midMinute = (): boolean => !!spatial.current && !minuteDone(spatial.current.live) && m.pendingPenalty === null;
  /** « Aller au coup de sifflet final » en cours : la fin du match se calcule par tranches, sans figer l'écran. */
  const [skipping, setSkipping] = useState(false);

  useEffect(() => sfx.setEnabled(sound), [sound]);
  useEffect(() => haptics.setEnabled(fx), [fx]);

  const next: MatchEvent | undefined = m.events[revealed];
  const caughtUp = !next && !scene;
  // La décision à prendre, s'il y en a une : elle attend que l'action en cours soit terminée.
  const moment = caughtUp && !skipping ? nextMoment(m, me, pm) : null;
  const momentKey = moment ? `${moment.id}-${m.minute}` : '';

  useEffect(() => {
    if (!momentKey) return;
    sfx.ping();
    momentRef.current?.focus();
  }, [momentKey]);

  // Le coup de pied du tireur, aux deux tiers de la scène ; avant lui, celui du centre (corner, coup franc, débordement).
  useEffect(() => {
    if (!scene) return;
    // Une action jouée par le noyau : la frappe s'entend au moment où le tir est vraiment parti.
    const played = scene.ev.t !== undefined;
    const shot = setTimeout(() => sfx.kick(), scene.ms * (played ? shotAtU(scene.ev) : SHOT_AT));
    const cross = hasCross(scene.ev) && !played ? setTimeout(() => sfx.kick(), scene.ms * 0.41) : undefined;
    return () => {
      clearTimeout(shot);
      clearTimeout(cross);
    };
  }, [scene]);

  /**
   * Le plein écran : le terrain 3D occupe toute la fenêtre, filmé de près, avec le score incrusté comme à la télévision.
   * On en sort pour une décision, pour la tactique, et à la fin du match.
   */
  const [cinema, setCinema] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const openCinema = (): void => {
    setCinema(true);
    // Le vrai plein écran du navigateur, quand il le permet ; sinon le terrain couvre simplement la page.
    stageRef.current?.requestFullscreen?.().catch(() => undefined);
  };
  const closeCinema = (): void => {
    setCinema(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  };
  useEffect(() => {
    // Sorti du plein écran par la touche Échap : on revient à l'écran de match.
    const sync = (): void => {
      if (!document.fullscreenElement) setCinema(false);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  /** Le ralenti du but qui vient d'être marqué (effets 4D) : l'action est rejouée lentement, de derrière le but. */
  const [rewind, setRewind] = useState<Rewind | null>(null);
  const endRewind = (): void => {
    setRewind(null);
    setScene(null);
  };

  // La boucle du match : jouer la scène en cours, montrer l'événement suivant, ou avancer d'une minute.
  useEffect(() => {
    if (skipping) {
      // La fin du match, par tranches : environ 40 ms de calcul, puis l'écran se redessine.
      const id = setTimeout(() => {
        const t0 = performance.now();
        while (!m.finished && performance.now() - t0 < 40) advance();
        if (m.finished) {
          setScene(null);
          setRevealed(m.events.length);
          setSkipping(false);
        }
        bump();
      }, 0);
      return () => clearTimeout(id);
    }
    if (panel || moment) return;

    if (rewind) {
      // Le ralenti va jusqu'au bout de ce qu'il rejoue. Le but se revoit alors d'un second angle (la frappe seulement,
      // au ras de la pelouse ou en plongée, un but sur deux), puis le match reprend par l'engagement.
      const left = (rewind.to - rewind.from) / rewind.speed - (performance.now() - rewind.at);
      const id = setTimeout(() => {
        if (!rewind.angle && scene) {
          setRewind({ at: performance.now(), from: scene.ms * (RESULT_AT - 0.25), to: scene.ms * 0.97, speed: 0.4, angle: scene.id % 2 ? 1 : 2 });
        } else endRewind();
      }, Math.max(0, left));
      return () => clearTimeout(id);
    }

    if (scene) {
      if (next === scene.ev) {
        // L'issue du tir tombe aux 85 % de la scène : c'est là que le score change.
        const id = setTimeout(() => {
          if (next.type === 'goal') {
            (next.side === me ? sfx.cheer : sfx.groan)();
            (next.side === me ? haptics.goal : haptics.conceded)();
          } else {
            sfx.ooh();
            (next.type === 'post' ? haptics.post : haptics.close)();
          }
          setRevealed((r) => r + 1);
        }, scene.ms * RESULT_AT);
        return () => clearTimeout(id);
      }
      // Après un but, le temps de fêter le buteur.
      // En 3D, ce temps laisse la caméra passer des filets au buteur.
      const celebrate = scene.ev.type === 'goal' ? (pitchView !== '2d' ? 2600 : 1500) / Math.sqrt(speed) : 0;
      const id = setTimeout(() => {
        // Un but se revoit au ralenti : de la préparation du tir jusqu'au ballon au fond des filets.
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (scene.ev.type === 'goal' && fx && !calm && pitchView !== '2d') {
          setRewind({ at: performance.now(), from: scene.ms * 0.5, to: scene.ms + 200, speed: 0.5, angle: 0 });
        } else setScene(null);
      }, scene.ms * (1 - RESULT_AT) + celebrate);
      return () => clearTimeout(id);
    }

    if (next) {
      const id = setTimeout(() => {
        if (isStaged(next)) {
          // Chaque façon de jouer a sa durée : un corner se prépare plus longtemps qu'une frappe de loin.
          const ms = next.t !== undefined ? SPATIAL_SCENE_MS : sceneMs(next);
          setScene({ id: ++sceneCount.current, ev: next, ms: ms / Math.sqrt(speed) });
          return;
        }
        if (next.type === 'half') sfx.whistle();
        if (next.type === 'full') sfx.whistleEnd();
        if (next.type === 'red') haptics.red();
        setRevealed((r) => r + 1);
      }, 0);
      return () => clearTimeout(id);
    }

    if (!running || m.finished) return;
    // Une minute commencée se termine aussitôt, tranche après tranche ; la suivante attend son tour. Entre deux tranches,
    // seul le terrain se redessine : l'écran du match ne se met à jour qu'une fois la minute finie (ou arrêtée par un
    // penalty, qui attend le choix du tireur).
    let id = 0;
    const slice = (): void => {
      advance();
      if (midMinute()) {
        id = window.setTimeout(slice, 0);
        return;
      }
      // Pauses : la mi-temps, et l'avant-prolongation en coupe (une fois la minute finie).
      if (m.minute === 45 || (m.aet && m.minute === FULL_TIME) || m.finished) setRunning(false);
      bump();
    };
    id = window.setTimeout(slice, midMinute() ? 0 : 520 / speed);
    return () => clearTimeout(id);
  });

  const [home, away] = m.teams;
  const mine = m.teams[me];
  const theirs = m.teams[them];
  const seen = m.events.slice(0, revealed);
  const goals = seen.filter((e) => e.type === 'goal');
  const score: [number, number] = [goals.filter((e) => e.side === 0).length, goals.filter((e) => e.side === 1).length];
  const shots = (side: 0 | 1, onTarget = false): number =>
    seen.filter((e) => e.side === side && (onTarget ? e.type === 'goal' || e.type === 'save' : isShot(e))).length;
  const shown = seen.filter((e) => e.weight >= 1).reverse();
  // Les expulsés quittent le terrain dès que leur carton rouge est annoncé.
  const sentOffSeen = ([0, 1] as const).map((s) => seen.filter((e) => e.type === 'red' && e.side === s && e.playerId !== undefined).map((e) => e.playerId!)) as [number[], number[]];
  /** Avant le coup d'envoi d'un match de la sélection, on compose encore l'équipe : pas de changement compté. */
  const composing = setup.freeLineup && m.minute === 0;
  const over = m.finished && caughtUp;
  const halftime = m.minute === 45 && !running && caughtUp;
  const beforeExtra = m.aet && m.minute === FULL_TIME && !running && caughtUp;
  const poss = m.minute > 0 ? Math.round((100 * m.poss) / m.minute) : 50;
  const goalFlash = scene && scene.ev.type === 'goal' && next !== scene.ev && !rewind ? scene.ev : null;
  // Une décision à prendre, la tactique ou la fin du match se lisent sur l'écran de match : on quitte le plein écran.
  const cinemaOn = cinema && pitchView !== '2d' && !moment && !panel && !over && !tunnel;
  useEffect(() => {
    if (cinema && !cinemaOn) closeCinema();
  });

  // La rumeur du stade : elle enfle sur une occasion, retombe pendant les pauses et se tait au coup de sifflet final.
  const playing = running && !panel && !moment;
  const staging = !!scene;
  useEffect(() => {
    sfx.ambience(tunnel || over ? 0 : staging ? 1 : playing ? 0.5 : 0.22);
    sfx.rain(fx && weather === 'rain' && !tunnel && !over);
  }, [sound, fx, weather, tunnel, over, playing, staging]);
  useEffect(
    () => () => {
      sfx.ambience(0);
      sfx.rain(false);
    },
    [],
  );

  const status = over
    ? m.aet
      ? 'Terminé après prolongation'
      : 'Terminé'
    : m.minute === 0
      ? 'Avant-match'
      : halftime
        ? 'Mi-temps'
        : beforeExtra
          ? 'Avant la prolongation'
          : m.minute > FULL_TIME
            ? `Prolongation · ${m.minute}'`
            : `${m.minute}'`;
  const mainLabel = running
    ? 'Mettre en pause'
    : m.minute === 0
      ? "Donner le coup d'envoi"
      : halftime
        ? 'Lancer la seconde période'
        : beforeExtra
          ? 'Lancer la prolongation'
          : 'Reprendre le match';

  const enter = (): void => {
    sfx.unlock();
    sfx.cheer();
    setTunnel(false);
  };

  const toggleRun = (): void => {
    if (skipping) return;
    sfx.unlock();
    setTunnel(false);
    if (!running && (m.minute === 0 || halftime || beforeExtra)) sfx.whistle();
    setPanel(false);
    setRunning(!running);
  };

  const skipToEnd = (): void => {
    setTunnel(false);
    setRunning(false);
    setPanel(false);
    setScene(null);
    setRewind(null);
    // Avec le noyau, la fin du match se calcule par tranches (voir la boucle du match) ; sinon, d'un coup.
    if (spatial.current || (m.minute === 0 && engine === 'spatial')) {
      setSkipping(true);
      return;
    }
    while (!m.finished) advance();
    setRevealed(m.events.length);
  };

  /** Le match rejouable : positions des joueurs et du ballon dix fois par seconde, événements et compositions. */
  const [replay, setReplay] = useState<{ file: MatchFile; reel: boolean } | null>(null);
  const [analysis, setAnalysis] = useState<MatchFile | null>(null);
  /** Le fichier du match : les vraies positions s'il a été joué par le noyau spatial, sinon le terrain rejoué hors de l'écran. */
  const matchFile = (): MatchFile =>
    spatial.current
      ? recordSpatialMatch({ m, pm, clubs, title: setup.title, weather, stadium: setup.stadium, live: spatial.current.live })
      : recordMatch({ m, pm, clubs, title: setup.title, weather, stadium: setup.stadium, steps: steps.current });
  const exportMatch = (): void => {
    const file = matchFile();
    download(matchFileName(file), JSON.stringify(file));
  };

  const choose = (choiceId: string): void => {
    if (!moment) return;
    sfx.unlock();
    // Avec le noyau spatial, une décision qui donne une occasion la fait jouer sur le terrain.
    if (spatial.current) applyChoiceSpatial(m, me, moment.id, choiceId, pm, spatial.current.live);
    else applyChoice(m, me, moment.id, choiceId, pm);
    bump();
  };

  const changeTactic = (t: Tactic): void => {
    setTactic(m, me, t, pm);
    bump();
  };

  const swap = (a: number, b: number): void => {
    const ia = mine.on.indexOf(a);
    const ib = mine.on.indexOf(b);
    const change = composing ? swapBeforeKickoff : substitute;
    if (ia >= 0 && ib >= 0) swapSlots(m, me, ia, ib);
    else if (ia >= 0) change(m, me, a, b, pm);
    else if (ib >= 0) change(m, me, b, a, pm);
    bump();
  };

  /** Un titulaire posé sur une place libre du terrain : la formation change de forme (le noyau suit au prochain pas). */
  const move = (i: number, spot: Spot, rank: number): void => {
    moveOnPitch(m, me, i, spot, rank);
    bump();
  };

  const scorersOf = (side: 0 | 1): string =>
    goals
      .filter((e) => e.side === side)
      .map((e) => `${pm.get(e.playerId!)?.last ?? ''} ${e.minute}'`)
      .join(', ');

  // En coupe, un match nul se règle aux tirs au but.
  const pens = over ? m.pens : null;
  // Les notes ne se calculent qu'une fois le match fini.
  const rated = over ? rateMatch(m, pm) : null;
  const outcome = score[me] !== score[them] ? score[me] - score[them] : pens ? pens[me] - pens[them] : 0;
  const how = pens ? ' aux tirs au but' : m.aet ? ' en prolongation' : '';
  const verdict = setup.final
    ? outcome > 0
      ? `Vainqueur${how} !`
      : `Battu en finale${how}`
    : setup.knockout
      ? outcome > 0
        ? `Qualifié${how} !`
        : `Éliminé${how}`
      : outcome > 0
        ? 'Victoire !'
        : outcome < 0
          ? 'Défaite'
          : 'Match nul';

  const tacticOpen = panel && !over && !moment;

  if (replay) return <ReplayScreen file={replay.file} reelFirst={replay.reel} me={me} onClose={() => setReplay(null)} closeLabel="Revenir au résultat" />;
  if (analysis) return <AnalysisScreen file={analysis} me={me} onClose={() => setAnalysis(null)} closeLabel="Revenir au résultat" />;

  return (
    <div className="shell shell-match">
    <main className="main">
    <div className="screen screen-match">
      <div className="col">
      <section className="card score fill" aria-label="Score">
        <p className="kicker center">
          {setup.derby ? 'Derby · ' : ''}
          {setup.title} · <span aria-live="polite">{status}</span>
        </p>
        <div className="score-row">
          <div className="score-team">
            <Crest club={clubs[0]} size={44} />
            <strong>{clubs[0].name}</strong>
            <span className="muted small">{scorersOf(0)}</span>
          </div>
          <div className="score-num" aria-label={`${score[0]} à ${score[1]}`}>
            <span key={`h${score[0]}`} className={score[0] > 0 ? 'score-pop' : ''}>{score[0]}</span>
            <span className="score-sep">–</span>
            <span key={`a${score[1]}`} className={score[1] > 0 ? 'score-pop' : ''}>{score[1]}</span>
          </div>
          <div className="score-team">
            <Crest club={clubs[1]} size={44} />
            <strong>{clubs[1].name}</strong>
            <span className="muted small">{scorersOf(1)}</span>
          </div>
        </div>
        <div className="timeline" aria-hidden="true">
          <span className="timeline-fill" style={{ width: `${(m.minute / m.end) * 100}%` }} />
          <span className="timeline-half" style={{ left: `${(45 / m.end) * 100}%` }} />
          {m.aet && <span className="timeline-half timeline-extra" style={{ left: `${(FULL_TIME / m.end) * 100}%` }} />}
          {goals.map((e, i) => (
            <span key={i} className={`timeline-goal side-${e.side}`} style={{ left: `${(e.minute / m.end) * 100}%` }} />
          ))}
        </div>

        {/* Le terrain reste monté pendant la pause tactique : il reprend là où il en était. */}
        {tunnel && !tacticOpen && (
          <Tunnel
            m={m}
            pm={pm}
            clubs={clubs}
            me={me}
            info={
              <>
                {setup.tunnelInfo}
                {fx && <p className="muted small">Météo : {WEATHER_LABEL[weather].toLowerCase()}.</p>}
              </>
            }
            onEnter={enter}
          />
        )}
        <div ref={stageRef} className={`stage${goalFlash ? (goalFlash.side === me ? ' stage-good' : ' stage-bad') : ''}${cinemaOn ? ' stage-cinema' : ''}`} hidden={tacticOpen || tunnel}>
          <Pitch
            view={pitchView}
            cinema={cinemaOn}
            drive={spatial.current?.drive}
            m={m}
            pm={pm}
            colors={[clubs[0].colors, clubs[1].colors]}
            scene={scene}
            active={running && !panel && !moment}
            speed={speed}
            share={m.minute > 0 ? controlShare(m, pm) : 0.5}
            weather={weather}
            stadium={setup.stadium}
            fx={fx}
            rewind={rewind}
            me={me}
            off={sentOffSeen}
            events={seen}
            opening={!opened && !tunnel && !tacticOpen && m.minute === 0 && !running && !m.finished}
            onOpened={() => setOpened(true)}
          />
          {rewind && (
            <div className="rewind-bar">
              <span className="rewind-tag">Ralenti · {rewind.angle === 1 ? 'au ras de la pelouse' : rewind.angle === 2 ? 'vue plongeante' : 'derrière le but'}</span>
              <button type="button" className="btn btn-quiet" onClick={endRewind}>
                Passer
              </button>
            </div>
          )}
          {goalFlash && (
            <p key={scene!.id} className={`goal-banner ${goalFlash.side === me ? 'goal-good' : 'goal-bad'}`}>
              {goalFlash.side === me ? 'BUT !' : 'But encaissé'}
            </p>
          )}
          {cinemaOn && (
            <>
              {/* Le bandeau de score, en haut à gauche comme à la télévision. */}
              <div className="tv-score" aria-label={`${clubs[0].name} ${score[0]}, ${clubs[1].name} ${score[1]}, ${status}`}>
                <span className="tv-kit" style={{ background: clubs[0].colors[0], borderColor: clubs[0].colors[1] }} aria-hidden="true" />
                <strong>{clubs[0].short}</strong>
                <span className="tv-num">
                  {score[0]} – {score[1]}
                </span>
                <strong>{clubs[1].short}</strong>
                <span className="tv-kit" style={{ background: clubs[1].colors[0], borderColor: clubs[1].colors[1] }} aria-hidden="true" />
                <span className="tv-clock">{status}</span>
              </div>
              <div className="tv-actions">
                <button type="button" className="btn" onClick={toggleRun}>
                  {mainLabel}
                </button>
                <div className="seg-row" role="group" aria-label="Vitesse du match">
                  {[1, 2, 4].map((s) => (
                    <button key={s} type="button" className={s === speed ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={s === speed} onClick={() => setSpeed(s)}>
                      ×{s}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-quiet" onClick={closeCinema}>
                  Quitter le plein écran
                </button>
              </div>
              {shown[0] && (
                <p className="tv-line" aria-live="polite">
                  {shown[0].minute}' — <EventIcon type={shown[0].type} />
                  {shown[0].text}
                </p>
              )}
            </>
          )}
        </div>
        {!tacticOpen && !tunnel && (
          <p className="live-line" aria-live="polite">
            {shown[0] ? (
              <>
                {shown[0].minute}' —{' '}
                {shown[0].side !== -1 && <TeamTag club={clubs[shown[0].side]} mine={shown[0].side === me} />} <EventIcon type={shown[0].type} />
                {shown[0].text}
              </>
            ) : (
              "Les deux équipes sont prêtes. Donne le coup d'envoi."
            )}
          </p>
        )}
        {tacticOpen && (
          <div className="match-tactic">
            <div className="card-head">
              <h2>Tactique et changements</h2>
              <div className="tabs" role="group" aria-label="Panneau tactique">
                <button type="button" className={ordersView ? 'seg-btn' : 'seg-btn is-on'} aria-pressed={!ordersView} onClick={() => setOrdersView(false)}>
                  Joueurs
                </button>
                <button type="button" className={ordersView ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={ordersView} onClick={() => setOrdersView(true)}>
                  Consignes
                </button>
              </div>
            </div>
            <p className="muted small">
              {composing ? 'Compose ton onze : avant le coup d’envoi, les échanges avec le banc sont libres.' : 'Le match est en pause.'} En face :{' '}
              {formationName(theirs.tactic.formation)} · {STYLE_LABEL[theirs.tactic.style]}.
            </p>
            <TacticControls value={mine.tactic} onChange={changeTactic} row />
            {ordersView ? (
              <OrdersControls value={ordersOf(mine.tactic)} onChange={(o) => changeTactic({ ...mine.tactic, orders: o })} compact />
            ) : (
            <LineupBoard
              formation={mine.tactic.formation}
              onMove={move}
              on={mine.on}
              bench={mine.bench}
              pm={pm}
              onSwap={swap}
              energy={mine.energy}
              benchTitle={composing ? 'Remplaçants · échanges libres avant le coup d’envoi' : `Remplaçants · ${mine.subs} changement${mine.subs > 1 ? 's' : ''} sur ${maxSubs(m)}`}
              benchLocked={mine.subs >= maxSubs(m)}
              sentOff={mine.sentOff}
              hurt={mine.hurt}
              gone={mine.off}
            />
            )}
            {!ordersView && undoableSub(m, me) && (
              <p className="undo-sub">
                <span>
                  {pm.get(undoableSub(m, me)!.inId)?.last} remplace {pm.get(undoableSub(m, me)!.outId)?.last}
                </span>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    undoSubstitute(m, me);
                    bump();
                  }}
                >
                  Annuler ce changement
                </button>
              </p>
            )}
          </div>
        )}
      </section>
      </div>

      <div className="col">
      {over ? (
        <section className={`card ds-hero report${outcome > 0 ? ' is-win' : outcome < 0 ? ' is-loss' : ''}`} aria-label="Rapport d'après-match">
          <h2 className="verdict">{verdict}</h2>
          <p className="report-line">
            {clubs[0].name} {score[0]} – {score[1]} {clubs[1].name}
            {m.aet ? ' après prolongation' : ''}
            {pens ? ` · tirs au but ${pens[0]} à ${pens[1]}` : ''}
          </p>
          {rated?.motm != null && pm.get(rated.motm) && (() => {
            const star = pm.get(rated.motm)!;
            const r = rated.ratings.find((x) => x.playerId === rated.motm)!.rating;
            const club = m.teams[0].on.includes(rated.motm) || m.teams[0].off.includes(rated.motm) ? clubs[0] : clubs[1];
            return (
              <div className="report-motm">
                <PlayerRow
                  p={star}
                  full
                  size={52}
                  sub={
                    <span>
                      <Icon name="star" /> Homme du match · {club.short}
                    </span>
                  }
                  end={
                    <Ring value={r} max={10} size={52} tone="accent" label={`Note ${fmtRating(r)} sur 10`}>
                      {fmtRating(r)}
                    </Ring>
                  }
                />
              </div>
            );
          })()}
          <div className="ds-cta">
            <button type="button" className="btn btn-primary btn-big" onClick={() => setup.onDone(resultOf(m, pm))}>
              {setup.doneLabel}
            </button>
            <div className="report-more">
              <button type="button" className="btn" onClick={() => setAnalysis(matchFile())}>
                Analyse du match
              </button>
              <button type="button" className="btn" onClick={() => setReplay({ file: matchFile(), reel: true })}>
                Voir le résumé
              </button>
              <button type="button" className="btn" onClick={() => setReplay({ file: matchFile(), reel: false })}>
                Revoir le match
              </button>
            </div>
            <button type="button" className="btn btn-quiet" title="Positions des joueurs et du ballon, événements et compositions, dans un fichier .json" onClick={exportMatch}>
              Exporter le match rejouable
            </button>
          </div>
          {rated && (
            <div className="report-ratings">
              <h3>Les notes de ton équipe</h3>
              <ul className="ds-list" aria-label="Notes de ton équipe">
                {[...mine.on, ...mine.off]
                  .map((id) => ({ p: pm.get(id), r: rated.ratings.find((x) => x.playerId === id)?.rating }))
                  .filter((x): x is { p: NonNullable<typeof x.p>; r: number } => !!x.p && x.r !== undefined)
                  .sort((a, b) => b.r - a.r)
                  .map(({ p, r }) => (
                    <li key={p.id}>
                      <PlayerRow
                        p={p}
                        size={30}
                        sub={<span>{goals.filter((g) => g.playerId === p.id).length > 0 ? `${goals.filter((g) => g.playerId === p.id).length} but${goals.filter((g) => g.playerId === p.id).length > 1 ? 's' : ''}` : POS_NAME[p.pos]}</span>}
                        end={<span className={`report-rating${r >= 7 ? ' is-good' : r < 5.5 ? ' is-bad' : ''}`}>{fmtRating(r)}</span>}
                      />
                    </li>
                  ))}
              </ul>
            </div>
          )}
        </section>
      ) : moment ? (
        <section className="card ds-hero moment" ref={momentRef} tabIndex={-1} aria-labelledby="moment-title">
          <p className="ds-hero-kicker">
            <span>À toi de décider</span>
            <span>{m.minute}'</span>
          </p>
          <h2 id="moment-title">{moment.title}</h2>
          <p className="moment-text">{moment.text}</p>
          <div className="choices">
            {moment.choices.map((c) => (
              <button key={c.id} type="button" className="choice has-art" onClick={() => choose(c.id)}>
                <ChoiceBody label={c.label} detail={c.detail} art={choiceArt(c.label)} given={c.effects} note={c.note} />
              </button>
            ))}
          </div>
          {moment.skip && (
            <button type="button" className="btn btn-quiet moment-skip" onClick={() => choose(moment.skip!.id)}>
              {moment.skip.label}
            </button>
          )}
        </section>
      ) : (
        <section className="card controls">
          <div className="match-main">
            <button type="button" className="btn btn-primary btn-big" onClick={toggleRun}>
              {mainLabel}
            </button>
            <button type="button" className="btn" aria-expanded={panel} disabled={!caughtUp} onClick={() => setPanel(!panel)}>
              {panel ? 'Fermer la tactique' : 'Tactique et changements'}
            </button>
          </div>
          <div className="match-tools">
            <div className="sort-picker" role="group" aria-label="Vitesse du match">
              {[1, 2, 4].map((s) => (
                <button key={s} type="button" className={s === speed ? 'is-on' : undefined} aria-pressed={s === speed} onClick={() => setSpeed(s)}>
                  ×{s}
                </button>
              ))}
            </div>
            <div className="sort-picker" role="group" aria-label="Vue du terrain">
              {PITCH_VIEWS.map((v) => (
                <button key={v.id} type="button" className={v.id === pitchView ? 'is-on' : undefined} aria-pressed={v.id === pitchView} title={v.hint} onClick={() => setPitchView(v.id)}>
                  {v.label}
                </button>
              ))}
            </div>
            {pitchView !== '2d' && (
              <button type="button" className="btn" title="Le terrain en 3D sur tout l'écran, filmé de près, avec le score incrusté" onClick={openCinema}>
                Plein écran
              </button>
            )}
          </div>
          <div className="match-toggles">
            <button type="button" className="btn btn-quiet" aria-pressed={sound} onClick={() => { sfx.unlock(); toggleSound(); }}>
              <Icon name="fans" /> Son
            </button>
            <button type="button" className="btn btn-quiet" aria-pressed={fx} title="Météo à l'écran, ralenti des buts en 3D, caméra qui tremble, vibrations du téléphone" onClick={toggleFx}>
              <Icon name="bolt" /> Effets 4D
            </button>
            <button type="button" className="btn btn-quiet" onClick={skipToEnd} disabled={skipping || m.finished} aria-live="polite">
              <Icon name="whistle" /> {skipping ? `Fin du match en cours de calcul… ${m.minute}'` : 'Aller au coup de sifflet final'}
            </button>
          </div>
          <details className="match-more">
            <summary>Plus d'options</summary>
            <div className="match-toggles">
            {m.minute === 0 ? (
              <div className="seg-row" role="group" aria-label="Moteur du match">
                <button type="button" className={engine === 'classic' ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={engine === 'classic'} title="Le moteur du jeu : le match se joue par temps forts, mis en scène sur le terrain" onClick={() => setEngine('classic')}>
                  Temps forts
                </button>
                <button type="button" className={engine === 'spatial' ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={engine === 'spatial'} title="Expérimental : chaque joueur et le ballon sont simulés, et le terrain montre le vrai match. Le match se revoit en entier, tel qu'il s'est joué." onClick={() => setEngine('spatial')}>
                  Noyau spatial
                </button>
              </div>
            ) : (
              onSpatial && <p className="muted small">Match joué par le noyau spatial : chaque joueur est simulé.</p>
            )}
            {pitchView !== '2d' && (
              <p className="muted small">
                <PlayerCredits short />
              </p>
            )}
            {m.minute === 0 && (
              <button type="button" className="btn btn-quiet" onClick={setup.onBack}>
                {setup.backLabel}
              </button>
            )}
            </div>
          </details>
        </section>
      )}

        <section className="card">
          <Head title="Statistiques" />
          <div className="match-stats">
            <Duel label="Possession" left={poss} right={100 - poss} format={(n) => `${n} %`} colors={sideColors(clubs)} />
            <Duel label="Tirs" left={shots(0)} right={shots(1)} colors={sideColors(clubs)} />
            <Duel label="Tirs cadrés" left={shots(0, true)} right={shots(1, true)} colors={sideColors(clubs)} />
            <Duel label="Buts attendus (xG)" left={xgOf(seen, 0)} right={xgOf(seen, 1)} format={(n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} colors={sideColors(clubs)} />
          </div>
          <p className="match-shapes">
            <span>
              {clubs[0].short} · {formationName(home.tactic.formation)} · {STYLE_LABEL[home.tactic.style]}
            </span>
            <span>
              {clubs[1].short} · {formationName(away.tactic.formation)} · {STYLE_LABEL[away.tactic.style]}
            </span>
          </p>
        </section>

        <section className="card fill">
          <Head title="Le fil du match">{shown.length > 0 && <Tag>{shown.length}</Tag>}</Head>
          {shown.length === 0 ? (
            <Note icon="whistle">Les temps forts s'afficheront ici dès le coup d'envoi.</Note>
          ) : (
            <ol className="feed" reversed>
              {shown.map((e, i) => (
                <li key={shown.length - i} className={`feed-item type-${e.type}${e.side === me ? ' is-mine' : ''}${e.weight === 2 ? ' is-big' : ''}`}>
                  <span className="feed-min">{e.minute}'</span>
                  {/* Le sigle du club dit à qui revient l'action : la couleur seule ne suffit pas. */}
                  {e.side === -1 ? <span aria-hidden="true" /> : <TeamTag club={clubs[e.side]} mine={e.side === me} />}
                  <span>
                    <EventIcon type={e.type} />
                    {e.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
    </main>
    </div>
  );
}

/** Le poste d'un joueur, en toutes lettres, sous son nom dans les notes du match. */
const POS_NAME: Record<Pos, string> = { G: 'Gardien', D: 'Défenseur', M: 'Milieu', A: 'Attaquant' };

/** Les couleurs des deux camps pour les duels de statistiques (voir `teamColors`, kit.ts). */
const sideColors = (clubs: readonly [Club, Club]): [string, string] => teamColors(clubs[0].colors, clubs[1].colors);
