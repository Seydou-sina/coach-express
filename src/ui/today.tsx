// L'accueil « Aujourd'hui » : ce qu'il y a à faire maintenant. Le prochain match en grand avec un seul gros bouton
// pour le jouer ; les décisions qui attendent l'entraîneur, chacune avec sa porte vers le bon écran ; les chiffres qui
// comptent (classement, caisse, vestiaire, supporters), en visuels plutôt qu'en phrases.

import { CUP_ROUND_NAMES } from '../core/cup';
import { expiring } from '../core/contracts';
import { fmtMoney } from '../core/values';
import { EURO_ROUND_NAMES } from '../core/euro';
import { reportNet } from '../core/finances';
import { tiredOnes } from '../core/fresh';
import { form, nextUserMatch, squadOf, standings, validLineup } from '../core/league';
import { WINTER_ROUND } from '../core/hooks';
import { moraleOf, moraleWord } from '../core/morale';
import { STYLE_LABEL } from '../core/ratings';
import type { Game } from '../core/types';
import { DIVISIONS, MOVES, ROUNDS } from '../core/world';
import { delegated } from '../core/assistant';
import { useStore } from '../store';
import { assistantBrief } from './assistant';
import { FormDots, ordinal, shortName } from './bits';
import { Icon, Spark, Stat, Versus, type IconName } from './ds';
import { momentTask } from './moment';
import { MatchHype } from './hooksUi';
import { challengeAgainst } from './period';
import { PrepLine } from './training';
import { leagueName } from '../core/countries';
import { formationName } from '../core/formations';

/** Les points du club, journée après journée, en championnat (cumulés). */
export function pointsSeries(game: Game, clubId: number): number[] {
  const div = game.clubs[clubId].division;
  const out: number[] = [0];
  for (let r = 0; r < game.round; r++) {
    const f = game.fixtures[div].find((x) => x.round === r && (x.home === clubId || x.away === clubId));
    let pts = 0;
    if (f && f.hg !== null && f.ag !== null && f.hg !== undefined && f.ag !== undefined) {
      const mine = f.home === clubId ? f.hg : f.ag;
      const theirs = f.home === clubId ? f.ag : f.hg;
      pts = mine > theirs ? 3 : mine === theirs ? 1 : 0;
    }
    out.push(out[out.length - 1] + pts);
  }
  return out;
}

/** Ce que vaut la place du club : l'écart avec l'objectif le plus proche (le titre, la montée, ou le maintien). */
function placeNote(game: Game): string {
  const club = game.clubs[game.userClubId];
  const div = club.division;
  const t = standings(game, div);
  const i = t.findIndex((r) => r.clubId === club.id);
  const pts = t[i].pts;
  const gap = (rank: number): number => t[rank - 1].pts - pts;
  const pt = (n: number): string => `${n} point${n > 1 ? 's' : ''}`;
  if (i === 0) return t.length > 1 ? `${t[0].pts - t[1].pts > 0 ? `${pt(t[0].pts - t[1].pts)} d'avance` : 'en tête, à égalité'}` : 'en tête';
  if (div > 0 && i >= MOVES) return `à ${pt(gap(MOVES))} de la montée`;
  if (div < DIVISIONS - 1 && i >= t.length - MOVES) return `à ${pt(t[t.length - MOVES - 1].pts - pts)} du maintien`;
  return `à ${pt(gap(1))} du 1er`;
}

/** La carte du moment : le prochain match, l'enjeu, et un seul gros bouton pour le jouer. */
/**
 * L'action de l'écran du club : jouer le prochain match. Un moment qui engage le club (une récompense à choisir, une
 * histoire, le président) passe avant : le bouton le rouvre. Sur téléphone, il reste en bas de l'écran, toujours sous le
 * pouce (voir `.club-action`) ; sur un grand écran, il est dans la carte du prochain match.
 */
export function MatchAction({ game }: { game: Game }) {
  const go = useStore((s) => s.go);
  const openMoment = useStore((s) => s.openMoment);
  const waiting = momentTask(game);
  if (!nextUserMatch(game)) return null;
  return waiting?.blocks ? (
    <button type="button" className="btn btn-primary btn-big" onClick={openMoment}>
      <Icon name={waiting.icon} /> D’abord : {waiting.title.charAt(0).toLowerCase() + waiting.title.slice(1)}
    </button>
  ) : (
    <button type="button" className="btn btn-primary btn-big" onClick={() => go('match')}>
      <Icon name="play" /> Jouer le match
    </button>
  );
}

export function NextMatchHero({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const uf = nextUserMatch(game);
  if (!uf) return null;
  const me = game.clubs[game.userClubId];
  const cup = uf.kind === 'cup';
  const euro = uf.kind === 'euro';
  const div = me.division;
  const table = standings(game, div);
  const rank = (id: number): number => table.findIndex((r) => r.clubId === id) + 1;
  const oppId = uf.side === 0 ? uf.fixture.away : uf.fixture.home;
  const opp = game.clubs[oppId];
  // Sous chaque club : sa place (ou son pays, sa division en coupe) et sa forme.
  const note = (id: number) => {
    const c = game.clubs[id];
    const where = c.country ?? (cup || euro ? leagueName(game, c.division) : ordinal(rank(id)));
    return (
      <>
        {where}
        {!c.country && <FormDots letters={form(game, id).slice(-5)} />}
      </>
    );
  };
  const brief = assistantBrief(game);
  // Un défi de la période qui se joue ce soir (le derby, un club mieux classé, le choc de Noël).
  const stake = uf.kind === 'league' ? challengeAgainst(game, oppId) : null;
  return (
    <section className="card ds-hero next" aria-label="Prochain match">
      <p className="ds-hero-kicker">
        <span>{euro ? `Coupe d'Europe · ${EURO_ROUND_NAMES[game.euro.round]}` : cup ? `Coupe · ${CUP_ROUND_NAMES[game.cup.round]}` : `Journée ${game.round + 1} sur ${ROUNDS}`}</span>
        <span>{uf.side === 0 ? 'À domicile' : "À l'extérieur"}</span>
      </p>
      <Versus home={game.clubs[uf.fixture.home]} away={game.clubs[uf.fixture.away]} homeNote={note(uf.fixture.home)} awayNote={note(uf.fixture.away)} />
      <MatchHype game={game} oppId={opp.id} kind={uf.kind} />
      <div className="today-plan">
        <p>
          <Icon name="target" /> {opp.name} joue en {formationName(opp.tactic.formation)}, {STYLE_LABEL[opp.tactic.style].toLowerCase()}.
        </p>
        <PrepLine game={game} oppId={opp.id} />
        {stake && (
          <p className="today-stake">
            {/* La phrase dans un seul bloc : la ligne est en flex, et le montant en gras partait sinon dans sa propre colonne. */}
            <Icon name="star" />
            <span>
              Défi de la période : {stake.text.charAt(0).toLowerCase() + stake.text.slice(1)}, prime de <strong>{fmtMoney(stake.reward)}</strong>.
            </span>
          </p>
        )}
        {brief && (
          <p>
            <Icon name="users" /> Ton adjoint a préparé ce match : {brief}
            {delegated(game, 'lineup') ? ', et il a composé l’équipe' : ''}.
          </p>
        )}
      </div>
      <div className="ds-cta">
        <MatchAction game={game} />
        <button type="button" className="btn btn-quiet" onClick={() => goSub('squad', 'compo')}>
          Préparer l'équipe
        </button>
      </div>
    </section>
  );
}

interface Task {
  key: string;
  icon: IconName;
  title: string;
  sub?: string;
  count?: number;
  tone?: 'urgent' | 'warn' | 'good';
  go: () => void;
}

/** Les décisions qui attendent l'entraîneur, de la plus pressante à la moins pressante. */
export function tasksOf(game: Game, act: { goSub: (screen: 'squad' | 'market' | 'manage' | 'staff', sub: string) => void; openSheet: (id: number) => void }): Task[] {
  const out: Task[] = [];
  const mine = squadOf(game, game.userClubId);
  const o = game.offer;
  const sold = o ? game.players.find((x) => x.id === o.playerId) : undefined;
  if (o && sold) {
    out.push({
      key: 'offre', icon: 'euro', tone: 'urgent', title: `${fmtMoney(o.amount)} pour ${shortName(sold)}`, sub: `Offre de ${game.clubs[o.clubId].name}, à accepter ou refuser`,
      go: () => act.goSub('market', 'offre'),
    });
  }
  const leaving = mine.filter((p) => p.wantsOut);
  if (leaving.length > 0) {
    out.push({
      key: 'depart', icon: 'alert', tone: 'urgent', title: leaving.length > 1 ? `${leaving.length} joueurs veulent partir` : `${shortName(leaving[0])} veut partir`,
      sub: leaving.every((p) => p.betrayed !== undefined) ? 'Promesse non tenue : vends-le, ou garde-le contre son gré' : 'Fais-le jouer, ou promets-lui du temps de jeu',
      go: () => act.openSheet((leaving.find((p) => p.betrayed === undefined) ?? leaving[0]).id),
    });
  }
  const ending = expiring(game).length;
  if (ending > 0) {
    out.push({
      key: 'contrats', icon: 'doc', tone: game.round >= WINTER_ROUND ? 'urgent' : undefined, count: ending,
      title: ending > 1 ? `${ending} contrats arrivent à leur fin` : 'Un contrat arrive à sa fin', sub: game.round >= WINTER_ROUND ? "À prolonger avant l'été, ou ils partiront libres" : 'À prolonger cette saison',
      go: () => act.goSub('squad', 'contrats'),
    });
  }
  const club = game.clubs[game.userClubId];
  const on = validLineup(game, club);
  // Pendant un stage, la fatigue n'est pas encore celle du match : la semaine de repos d'après en rendra une partie.
  const worn = game.camp ? [] : tiredOnes(mine.filter((p) => on.includes(p.id)));
  if (worn.length > 0 && !delegated(game, 'lineup')) {
    out.push({
      key: 'fatigue', icon: 'bolt', tone: 'warn', count: worn.length,
      title: worn.length > 1 ? `${worn.length} titulaires fatigués` : `${shortName(worn[0])} est fatigué`, sub: 'Fais tourner avant le match',
      go: () => act.goSub('squad', 'compo'),
    });
  }
  const absent = mine.filter((p) => (p.out ?? 0) > 0 || (p.banned ?? 0) > 0);
  if (absent.length > 0) {
    out.push({
      key: 'absents', icon: 'medic', count: absent.length,
      title: absent.length > 1 ? `${absent.length} absents` : `${shortName(absent[0])} est absent`, sub: absent.slice(0, 3).map((p) => `${shortName(p)} (${(p.out ?? 0) > 0 ? `${p.out} m.` : 'suspendu'})`).join(', '),
      go: () => act.goSub('staff', 'medical'),
    });
  }
  const finds = game.scouting.finds.length;
  if (finds > 0) {
    out.push({
      key: 'scout', icon: 'eye', tone: 'good', count: finds, title: finds > 1 ? `Le scout a trouvé ${finds} joueurs` : 'Le scout a trouvé un joueur', sub: 'Ils attendent ta réponse quelques journées',
      go: () => act.goSub('market', 'scout'),
    });
  }
  if (game.youth.length > 0) {
    out.push({
      key: 'jeunes', icon: 'cap', count: game.youth.length, title: game.youth.length > 1 ? `${game.youth.length} jeunes à signer` : 'Un jeune à signer', sub: 'Centre de formation',
      go: () => act.goSub('staff', 'formation'),
    });
  }
  return out;
}

/** Les chiffres du club : sa place (et la courbe de ses points), sa caisse, son vestiaire, ses supporters. Chacun mène à son écran. */
export function ClubNumbers({ game }: { game: Game }) {
  const go = useStore((s) => s.go);
  const goSub = useStore((s) => s.goSub);
  const club = game.clubs[game.userClubId];
  const t = standings(game, club.division);
  const place = t.findIndex((r) => r.clubId === club.id) + 1;
  const mine = squadOf(game, game.userClubId);
  const morale = Math.round(mine.reduce((s, p) => s + moraleOf(p), 0) / Math.max(1, mine.length));
  const r = game.report && game.report.season === game.season ? game.report : null;
  const net = r ? reportNet(r) : null;
  const mood = game.fans >= 70 ? 'en feu' : game.fans >= 45 ? 'confiants' : game.fans >= 25 ? 'inquiets' : 'en colère';
  const points = pointsSeries(game, club.id);
  return (
    <div className="ds-stats today-numbers">
      <Stat label="Classement" icon="chart" value={ordinal(place)} note={game.round > 0 ? placeNote(game) : leagueName(game, club.division)} onClick={() => go('table')}>
        {points.length > 2 && <Spark values={points} label={`Les points du club, journée après journée : ${points[points.length - 1]} aujourd'hui`} />}
      </Stat>
      <Stat
        label="Caisse"
        icon="euro"
        value={fmtMoney(game.cash)}
        tone={game.cash < 0 ? 'bad' : undefined}
        note={net !== null ? `${net >= 0 ? '+' : ''}${fmtMoney(net)} la dernière journée` : 'Finances'}
        onClick={() => goSub('manage', 'finances')}
      />
      <Stat label="Vestiaire" icon="heart" value={`${morale}`} tone={morale >= 60 ? 'good' : morale < 40 ? 'bad' : 'warn'} note={`moral ${moraleWord(morale).word}`} onClick={() => goSub('squad', 'compo')} />
      <Stat label="Supporters" icon="fans" value={`${game.fans}`} tone={game.fans >= 45 ? 'good' : game.fans < 25 ? 'bad' : 'warn'} note={mood} onClick={() => goSub('manage', 'stade')} />
    </div>
  );
}
