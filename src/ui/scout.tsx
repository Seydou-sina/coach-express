// Marché › Scout : la cellule de recrutement, les pays que connaît chaque scout, la mission à lancer, et les rapports.

import { useState } from 'react';
import { fmtMoney, marketWage, SQUAD_MAX } from '../core/values';
import { budgetRefusal } from '../core/finances';
import { squadOf } from '../core/league';
import { POS_LABEL } from '../core/ratings';
import {
  BAND_LABEL, bestCountryFor, cleanCriteria, COUNTRIES, countryOf, expectedLevel, FIND_DAYS, knowledgeOf, knowledgeWord, missionCost,
  missionRefusal, scoutFor, scoutReady, standingOf, TARGETED_FEE, tripOf,
} from '../core/scout';
import { fullName, memberById, scoutsOf } from '../core/staff';
import type { Game, Pos, ScoutBand, ScoutCriteria, StatKey } from '../core/types';
import { useStore } from '../store';
import { isWindowOpen } from '../core/transfers';
import { BudgetRoom } from './marcheCommun';
import { Head, Icon, Info, Meter, Note, PlayerFull, Row, Tag } from './ds';
import { Flag } from './flags';

const POS_CHOICES: (Pos | null)[] = [null, 'G', 'D', 'M', 'A'];
const BANDS: ScoutBand[] = ['pepites', 'espoirs', 'confirmes'];
const days = (n: number): string => `${n} journée${n > 1 ? 's' : ''}`;
const STAT_CHOICES: (StatKey | null)[] = [null, 'att', 'def', 'phy', 'men'];
const STAT_NAME: Record<StatKey, string> = { att: 'Attaque', def: 'Défense', phy: 'Physique', men: 'Mental' };

/** Les critères d'une recherche, dits en clair : « attaque d'abord · niveau 62 ou plus · 80 k€ au plus ». */
export function criteriaText(c: ScoutCriteria): string {
  const parts: string[] = [];
  if (c.stat) parts.push(`${STAT_NAME[c.stat].toLowerCase()} d'abord`);
  if (c.minLevel !== undefined) parts.push(`niveau ${c.minLevel} ou plus`);
  if (c.minStars !== undefined) parts.push(`potentiel ${'★'.repeat(c.minStars)} ou plus`);
  if (c.maxPrice !== undefined) parts.push(`${fmtMoney(c.maxPrice)} au plus`);
  return parts.join(' · ');
}

/**
 * Une carte schématique : chaque pays à peu près à sa place (l'Europe au centre, l'Afrique dessous, l'Amérique du Sud à
 * gauche, le Japon à droite), mais assez espacé pour que tous les noms se lisent.
 */
const PLACES: Record<string, [number, number]> = {
  en: [140, 40], nl: [215, 30], be: [205, 72], de: [290, 55], fr: [150, 108], pt: [55, 132], es: [100, 165], it: [262, 125],
  tr: [372, 118], sn: [160, 205], ml: [232, 212], br: [40, 196], ar: [95, 238], jp: [425, 88],
};
const MAP = { w: 460, h: 262 };

/**
 * La carte des voyages du scout : un point par pays (plus il est gros, mieux le scout le connaît), le trajet des missions
 * en cours depuis la France, et le pays choisi entouré. Un clic sur un point choisit le pays de la prochaine mission.
 */
function ScoutMap({ game, country, scoutId, onPick }: { game: Game; country: string; scoutId?: number; onPick: (id: string) => void }) {
  const [hx, hy] = PLACES.fr;
  const away = new Set(game.scouting.missions.map((m) => m.country));
  return (
    <section className="card scout-map-card">
      <Head title="Carte des voyages">{away.size > 0 && <Tag tone="info">{away.size} en mission</Tag>}</Head>
      <svg className="scout-map" viewBox={`0 0 ${MAP.w} ${MAP.h}`} role="group" aria-label="Carte des pays du scout">
        {/* Le quadrillage des méridiens et des parallèles. */}
        {Array.from({ length: 10 }, (_, k) => (
          <line key={`v${k}`} x1={(k * MAP.w) / 9} y1="0" x2={(k * MAP.w) / 9} y2={MAP.h} className="map-grid" />
        ))}
        {Array.from({ length: 6 }, (_, k) => (
          <line key={`h${k}`} x1="0" y1={(k * MAP.h) / 5} x2={MAP.w} y2={(k * MAP.h) / 5} className="map-grid" />
        ))}
        {/* Les missions en cours : un trajet en pointillé depuis la France. */}
        {[...away].map((id) => {
          const [x, y] = PLACES[id] ?? PLACES.fr;
          const mx = (hx + x) / 2;
          const my = Math.min(hy, y) - Math.abs(x - hx) * 0.25 - 10;
          return <path key={id} d={`M${hx},${hy} Q${mx},${my} ${x},${y}`} className="map-trip" />;
        })}
        <g className="map-home">
          <circle cx={hx} cy={hy} r="5" />
          <text x={hx} y={hy - 9} textAnchor="middle" className="map-home-label">
            Ton club
          </text>
        </g>
        {COUNTRIES.map((c) => {
          const [x, y] = PLACES[c.id] ?? PLACES.fr;
          const k = knowledgeOf(game, c.id, scoutId);
          const on = c.id === country;
          return (
            <g
              key={c.id}
              className={`map-pt${on ? ' is-on' : ''}${away.has(c.id) ? ' is-away' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${c.name}, connu à ${k} %`}
              onClick={() => onPick(c.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(c.id);
                }
              }}
            >
              <title>{`${c.name} · connu à ${k} %`}</title>
              {/* La zone qui répond au doigt, nom du pays compris : 21 de rayon, juste moins que la moitié de l'écart entre
                  les deux pays les plus proches (Pays-Bas et Belgique, 43), pour qu'aucune ne morde sur sa voisine. */}
              <circle cx={x} cy={y} r="21" className="map-zone" />
              <circle cx={x} cy={y} r="11" className="map-hit" />
              <circle cx={x} cy={y} r={3 + (k / 100) * 5} className="map-dot" />
              <text x={x} y={y + 18} textAnchor="middle">
                {c.name}
              </text>
            </g>
          );
        })}
      </svg>
      <Info label="Comment lire la carte">
        <p>Plus le point est gros, mieux le scout choisi connaît le pays. Le pointillé suit un scout en mission. Touche un pays pour le choisir.</p>
      </Info>
    </section>
  );
}

/** La boucle d'une mission : allumée, le scout repart tout seul pour la même mission à chaque retour. */
function LoopSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      className={on ? 'loop-btn is-on' : 'loop-btn'}
      aria-pressed={on}
      aria-label={on ? 'Mission permanente : il repart tout seul. Toucher pour arrêter.' : 'Rendre cette mission permanente : il repartira tout seul.'}
      title={on ? 'Mission permanente : il repart tout seul' : 'Rendre cette mission permanente'}
      onClick={() => onChange(!on)}
    >
      <Icon name="loop" />
    </button>
  );
}

export function ScoutPage({ game }: { game: Game }) {
  const send = useStore((s) => s.sendScout);
  const sign = useStore((s) => s.signFind);
  const openBuyHaggle = useStore((s) => s.openBuyHaggle);
  const drop = useStore((s) => s.dropFind);
  const openSheet = useStore((s) => s.openSheet);
  const setStanding = useStore((s) => s.setStanding);
  // La mission permanente : le scout la refait de lui-même à chaque retour.
  const [standing, setRepeat] = useState(false);
  const sc = game.scouting;
  // Le scout qui partira : celui qu'on a choisi, sinon le premier prêt à partir.
  const scouts = scoutsOf(game);
  const [picked, setPicked] = useState<number | undefined>(undefined);
  const scout = scouts.find((m) => m.id === picked) ?? scoutFor(game);
  const sid = scout?.id;
  const waiting = scouts.filter((m) => standingOf(game, m.id) && !sc.missions.some((x) => x.scoutId === m.id));
  // Par défaut, le pays que le scout connaît le mieux ; quand on change de scout, le sien.
  const bestKnown = (id?: number): string => [...COUNTRIES].sort((a, b) => knowledgeOf(game, b.id, id) - knowledgeOf(game, a.id, id))[0].id;
  const [country, setCountry] = useState(() => bestKnown(sid));
  const [shownFor, setShownFor] = useState(sid);
  if (shownFor !== sid) {
    setShownFor(sid);
    setCountry(bestKnown(sid));
  }
  const [pos, setPos] = useState<Pos | null>(null);
  const [band, setBand] = useState<ScoutBand>('pepites');
  // Les critères de la recherche ciblée ; tous vides : une mission ordinaire.
  const [stat, setStat] = useState<StatKey | null>(null);
  const [minLevel, setMinLevel] = useState(0);
  const [minStars, setMinStars] = useState(0);
  const [budget, setBudget] = useState('');
  const maxPrice = Number(budget.replace(',', '.'));
  // Les niveaux proposés entourent ce que le scout trouve d'habitude dans ce pays, à cet âge : un seuil qu'il peut atteindre.
  const usual = expectedLevel(game, country, band, sid);
  const levels = [usual - 4, usual - 2, usual, usual + 2, usual + 4].filter((x) => x > 10);
  const level = levels.includes(minLevel) ? minLevel : 0;
  const criteria = cleanCriteria({
    stat: stat ?? undefined,
    minLevel: level || undefined,
    // Le potentiel ne se discute que pour les jeunes : un joueur confirmé a fini de progresser.
    minStars: band === 'confirmes' ? undefined : minStars || undefined,
    maxPrice: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice : undefined,
  });
  const advised = bestCountryFor(game, pos, band, criteria, sid);
  const c = countryOf(country);
  const know = knowledgeOf(game, country, sid);
  const cost = missionCost(game, country, criteria);
  const refusal = missionRefusal(game, country, criteria, sid);
  const full = squadOf(game, game.userClubId).length >= SQUAD_MAX;
  const why =
    refusal === 'no-scout'
      ? "Engage d'abord un chef scout parmi les candidats."
      : refusal === 'busy'
        ? `${scout ? fullName(scout) : 'Ton scout'} est ${scout?.course ? 'en stage' : 'déjà en mission'}${scouts.some((m) => scoutReady(game, m)) ? ' : choisis un autre scout' : ''}.`
        : refusal === 'cash'
          ? `Il te manque ${fmtMoney(Math.round((cost - game.cash) * 10) / 10)}.`
          : null;

  return (
    <div className="screen screen-scout">
      <div className="col">
        <section className="card ds-section">
          <Head title="Missions en cours">{sc.missions.length > 0 && <Tag tone="info">{sc.missions.length}</Tag>}</Head>
          {sc.missions.length === 0 ? (
            <Note icon="home">
              {scouts.length === 0 ? 'Pas encore de scout.' : scouts.length === 1 ? 'Ton scout est au club, prêt à partir.' : 'Tes scouts sont au club, prêts à partir.'}
            </Note>
          ) : (
            <ul className="ds-list">
              {sc.missions.map((m) => (
                <li key={m.id}>
                  <Row
                    className="board-ask"
                    lead={<Icon name="away" />}
                    title={countryOf(m.country).name}
                    wrap
                    sub={
                      <>
                        {m.scoutId !== undefined && memberById(game, m.scoutId) ? `${memberById(game, m.scoutId)!.last} · ` : ''}
                        {m.pos ? POS_LABEL[m.pos].toLowerCase() : 'tous postes'} · {BAND_LABEL[m.band].toLowerCase()}
                        {m.criteria ? ` · ${criteriaText(m.criteria)}` : ''}
                      </>
                    }
                    end={
                      <>
                        {m.scoutId !== undefined && <LoopSwitch on={!!standingOf(game, m.scoutId)} onChange={(on) => setStanding(m.scoutId!, on)} />}
                        <Tag tone="info">retour dans {days(m.left)}</Tag>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          {/* Un scout en mission permanente resté au club : il attend la caisse (ou la fin de son stage) pour repartir. */}
          {waiting.length > 0 && (
            <ul className="ds-list">
              {waiting.map((m) => (
                <li key={m.id}>
                  <Row
                    lead={<Icon name="loop" />}
                    title={countryOf(standingOf(game, m.id)!.country).name}
                    sub={`${m.last} · ${m.course ? 'en stage' : 'attend la caisse'} pour repartir`}
                    end={<LoopSwitch on onChange={(on) => setStanding(m.id, on)} />}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="col">
        <section className="card ds-section scout-new">
          <Head title="Nouvelle mission" />
          {scouts.length > 1 && (
            <fieldset className="seg">
              <legend>Scout</legend>
              <div className="seg-row">
                {scouts.map((m) => (
                  <button key={m.id} type="button" className={m.id === sid ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={m.id === sid} onClick={() => setPicked(m.id)}>
                    {fullName(m)}
                    <span className="muted small"> · {m.course ? 'en stage' : scoutReady(game, m) ? 'prêt' : 'en mission'}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <fieldset className="seg">
            <legend>Pays</legend>
            <div className="countries">
              {COUNTRIES.map((x) => {
                const k = knowledgeOf(game, x.id, sid);
                return (
                  <button
                    key={x.id}
                    type="button"
                    className={x.id === country ? 'country is-on' : 'country'}
                    aria-pressed={x.id === country}
                    onClick={() => setCountry(x.id)}
                    title={x.profile}
                  >
                    {/* Le pays par son drapeau ; ce que le scout en sait, par la jauge ; le voyage, en journées. */}
                    <span className="country-name">
                      <Flag nation={x.id} size={22} /> {x.name}
                    </span>
                    <Meter value={k} size="thin" tone={k >= 50 ? undefined : k >= 20 ? 'warn' : 'muted'} />
                    <span className="country-sub" title={`Connu à ${k} %, ${days(tripOf(game, x.id, sid))} de voyage`}>
                      {k} % · {tripOf(game, x.id, sid)} j.
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Row
            className="scout-country"
            lead={<Flag nation={c.id} size={34} />}
            title={c.name}
            sub={c.profile}
            wrap
            end={<strong title={`${scout ? scout.last : 'Ton scout'} : ${knowledgeWord(know)}.`}>{know} %</strong>}
          />
          {advised.id !== country && (
            <div className="scout-advice">
              <Note icon="eye">
                Pour cette recherche, ton scout irait plutôt en <strong>{advised.name}</strong>.
              </Note>
              <button type="button" className="btn btn-small" onClick={() => setCountry(advised.id)}>
                Suivre son conseil
              </button>
            </div>
          )}
          <fieldset className="seg">
            <legend>Poste</legend>
            <div className="seg-row">
              {POS_CHOICES.map((p) => (
                <button key={p ?? 'tous'} type="button" className={p === pos ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={p === pos} onClick={() => setPos(p)}>
                  {p ? POS_LABEL[p] : 'Peu importe'}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="seg">
            <legend>Âge</legend>
            <div className="seg-row">
              {BANDS.map((b) => (
                <button key={b} type="button" className={b === band ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={b === band} onClick={() => setBand(b)}>
                  {BAND_LABEL[b]}
                </button>
              ))}
            </div>
          </fieldset>
          <h3 className="sub">Tes critères</h3>
          <Note icon="chart">
            En {c.name}, à cet âge, il trouve d'habitude des joueurs de niveau <strong>{usual - 3}</strong> à <strong>{usual + 3}</strong>.
          </Note>
          <Info label="À quoi servent les critères">
            <p>
              Donne des critères à ton scout : il observe plus de joueurs et ne te propose que ceux qui les remplissent tous (frais de mission +
              {Math.round((TARGETED_FEE - 1) * 100)} %). Trop exigeant, il peut revenir avec un seul nom, le plus proche de ta demande.
            </p>
          </Info>
          <fieldset className="seg">
            <legend>Qualité recherchée</legend>
            <div className="seg-row">
              {STAT_CHOICES.map((s) => (
                <button key={s ?? 'toutes'} type="button" className={s === stat ? 'seg-btn is-on' : 'seg-btn'} aria-pressed={s === stat} onClick={() => setStat(s)}>
                  {s ? STAT_NAME[s] : 'Peu importe'}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="criteria">
            <label className="field">
              <span>Niveau minimum</span>
              <select value={level} onChange={(e) => setMinLevel(Number(e.target.value))}>
                <option value={0}>Peu importe</option>
                {levels.map((x) => (
                  <option key={x} value={x}>
                    {x} ou plus{x === usual ? ' (habituel)' : x > usual ? ' (rare)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Potentiel minimum</span>
              <select value={band === 'confirmes' ? 0 : minStars} disabled={band === 'confirmes'} onChange={(e) => setMinStars(Number(e.target.value))}>
                <option value={0}>{band === 'confirmes' ? 'Sans objet (joueurs confirmés)' : 'Peu importe'}</option>
                {[2, 3, 4, 5].map((x) => (
                  <option key={x} value={x}>
                    {'★'.repeat(x)} ou plus
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Budget maximum (k€)</span>
              <input type="text" inputMode="decimal" value={budget} placeholder="Sans limite" onChange={(e) => setBudget(e.target.value.replace(/[^0-9.,]/g, ''))} />
            </label>
          </div>
          <label className={standing ? 'deleg-switch is-on' : 'deleg-switch'} title="À chaque retour, il repart pour la même mission, tant que la caisse garde de quoi payer une journée de salaires.">
            <input type="checkbox" role="switch" checked={standing} onChange={(e) => setRepeat(e.target.checked)} />
            <span className="deleg-knob" aria-hidden="true" />
            <span>
              <Icon name="loop" /> Il repart tout seul
            </span>
          </label>
          <div className="ds-cta">
            <button type="button" className="btn btn-primary btn-big" disabled={refusal !== null} onClick={() => send(country, pos, band, criteria, sid, standing)}>
              {criteria ? 'Lancer la recherche ciblée' : 'Envoyer le scout'} · {fmtMoney(cost)}
            </button>
            <p className={why ? 'ds-cta-note money-bad' : 'ds-cta-note'}>
              {why ?? (criteria ? `${criteriaText(criteria)}. Retour dans ${days(tripOf(game, country, sid))}.` : `Retour dans ${days(tripOf(game, country, sid))}.`)}
            </p>
          </div>
        </section>
      </div>

      <div className="col">
        <ScoutMap game={game} country={country} scoutId={sid} onPick={setCountry} />
        <section className="card fill">
          <Head title="Rapports des scouts">{sc.finds.length > 0 && <Tag tone="good">{sc.finds.length}</Tag>}</Head>
          <p className="scout-facts">
            <Tag>
              effectif {squadOf(game, game.userClubId).length}/{SQUAD_MAX}
            </Tag>
            <BudgetRoom game={game} />
          </p>
          {sc.finds.length === 0 ? (
            <Note icon="eye">Aucun joueur en vue : envoie un scout, il reviendra avec 1 à 3 noms.</Note>
          ) : (
            <ul className="ds-pcs">
              {sc.finds.map((f, i) => (
                <li key={f.player.id}>
                  <PlayerFull
                    p={f.player}
                    onOpen={() => openSheet(f.player.id)}
                    tags={
                      <>
                        <Tag tone={f.kind === 'pepite' ? 'good' : 'warn'}>{f.kind === 'pepite' ? 'pépite à signer' : 'joueur à recruter'}</Tag>
                        {f.fit === 'match' && <Tag tone="good">remplit tes critères</Tag>}
                        {f.fit === 'close' && <Tag tone="warn" title="Personne ne remplissait tous tes critères">le plus proche de ta demande</Tag>}
                        <Tag>
                          {countryOf(f.country).name} · encore {f.left} j.
                        </Tag>
                      </>
                    }
                  >
                    <button
                      type="button"
                      className="btn btn-primary btn-small"
                      disabled={full || game.cash < f.price || !isWindowOpen(game) || !!budgetRefusal(game, marketWage(f.player))}
                      title={!isWindowOpen(game) ? 'Mercato fermé : le joueur attend sa réouverture' : (budgetRefusal(game, marketWage(f.player)) ?? undefined)}
                      onClick={() => sign(i)}
                      aria-label={`${f.kind === 'pepite' ? 'Signer' : 'Acheter'} ${f.player.first} ${f.player.last} pour ${fmtMoney(f.price)}`}
                    >
                      {f.kind === 'pepite' ? 'Signer' : 'Acheter'} · {fmtMoney(f.price)}
                    </button>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={full || !isWindowOpen(game)}
                      onClick={() => openBuyHaggle('scout', i)}
                      aria-label={`Négocier le prix de ${f.player.first} ${f.player.last}`}
                    >
                      {f.noDeal ? 'Prix fixé' : 'Négocier'}
                    </button>
                    <button type="button" className="btn btn-quiet btn-small" onClick={() => drop(i)} aria-label={`Laisser filer ${f.player.first} ${f.player.last}`}>
                      Laisser filer
                    </button>
                  </PlayerFull>
                </li>
              ))}
            </ul>
          )}
          <Info label="Comment lire un rapport">
            <p>
              Une pépite se signe contre une prime ; un joueur confirmé s'achète. Chaque joueur attend ta réponse {days(FIND_DAYS)}, puis signe
              ailleurs. Quand un scout connaît mal un pays, son avis sur le potentiel est flou, et il lui arrive de s'emballer pour une fausse
              pépite : le vrai potentiel se révèle après quelques matchs. Un analyste rend les rapports plus fiables, un négociateur fait baisser
              les prix. Chaque mission apprend au scout à mieux connaître le pays, et ce savoir part avec lui s'il quitte le club.
            </p>
          </Info>
        </section>
      </div>
    </div>
  );
}
