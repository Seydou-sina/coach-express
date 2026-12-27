// Trois cartes : « Prochaines étapes » sur l'écran du club (ce qui est à portée de main, et ce qui vient d'être franchi),
// et, sur l'écran de fin de saison, « Les trophées de la saison » (la cérémonie du club) et les prix de la division.

import { useEffect, useRef, useState } from 'react';
import { DIVISION_FORMATION, divisionAwards, seasonAwards } from '../core/awards';
import { latestFeats, nextSteps, STEP_GROUP_LABEL } from '../core/milestones';
import { formationName } from '../core/formations';
import type { Game } from '../core/types';
import { useStore } from '../store';
import { sfx } from './sfx';
import { Fold, Note, PosBadge, Tag } from './ds';
import { Portrait } from './Portrait';
import type { Player } from '../core/types';
import { leagueName } from '../core/countries';

/** Le visage d'un lauréat, s'il est encore dans le jeu ; sinon l'étoile. */
function Winner({ game, id, size = 44 }: { game: Game; id?: number; size?: number }) {
  const p: Player | undefined = id === undefined ? undefined : game.players.find((x) => x.id === id);
  if (!p) {
    return (
      <span aria-hidden="true" className="award-cup">
        ★
      </span>
    );
  }
  return (
    <span className={`award-face pos-${p.pos}`}>
      <Portrait p={p} size={size} />
      <span aria-hidden="true" className="award-star">
        ★
      </span>
    </span>
  );
}

/** Ce qui a déjà été fêté depuis l'ouverture du jeu : une fanfare par étape franchie, une cérémonie par saison. */
const celebrated = new Set<string>();

const calm = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Ce qui vient d'être franchi au dernier match, puis les étapes les plus proches. Rien à afficher : la carte disparaît. */
export function StepsCard({ game }: { game: Game }) {
  const openSheet = useStore((s) => s.openSheet);
  const sound = useStore((s) => s.sound);
  const feats = latestFeats(game);
  const steps = nextSteps(game);
  // La fanfare, une seule fois par étape franchie (pas à chaque retour sur l'écran du club).
  const key = feats.length > 0 ? `feat-${game.seed}-${game.userClubId}-${game.feats?.at}` : null;
  useEffect(() => {
    if (!key || celebrated.has(key)) return;
    celebrated.add(key);
    if (sound) {
      sfx.setEnabled(true);
      sfx.fanfare();
    }
  }, [key, sound]);
  if (feats.length === 0 && steps.length === 0) return null;
  return (
    <section className="card steps-card">
      <h2>Prochaines étapes</h2>
      {feats.length > 0 && (
        <ul className="feats" aria-label="Étapes franchies au dernier match">
          {feats.map((text) => (
            <li key={text}>
              <span aria-hidden="true" className="feat-star">★</span>
              <span>
                <strong>Franchi !</strong> {text}
              </span>
            </li>
          ))}
        </ul>
      )}
      {steps.length > 0 && (
        <Fold label={steps.length > 1 ? `Voir les ${steps.length} étapes` : 'Voir l’étape'}>
        <ul className="steps">
          {steps.map((s) => (
            <li key={s.id}>
              <span className={`step-tag step-${s.group}`}>{STEP_GROUP_LABEL[s.group]}</span>
              <span className="step-text">
                {s.playerId !== undefined ? (
                  <button type="button" className="linklike step-link" onClick={() => openSheet(s.playerId!)}>
                    {s.text}
                  </button>
                ) : (
                  s.text
                )}
                {s.progress !== undefined && (
                  <span className="step-bar" role="img" aria-label={`Avancement : ${Math.round(100 * s.progress)} %`}>
                    <span style={{ width: `${Math.round(100 * Math.min(1, Math.max(0.04, s.progress)))}%` }} />
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        </Fold>
      )}
    </section>
  );
}

const rating = (x: number | null): string => (x === null ? '–' : x.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
/** Temps entre deux prix de la cérémonie, et silence avant le dernier. */
const AWARD_MS = 750;
const LAST_AWARD_MS = 1300;

/**
 * La cérémonie de fin de saison : les prix arrivent un par un, chacun avec sa clochette, et le joueur de la saison en
 * dernier, avec la fanfare. Elle ne se joue qu'une fois par saison (ensuite, tout est affiché d'emblée), on peut la
 * passer, et elle s'affiche d'un coup pour qui préfère moins d'animations. Elle attend d'être à l'écran pour commencer :
 * sur téléphone, où elle est sous le bandeau de fin de saison, elle ne se joue pas dans le dos du joueur.
 */
export function AwardsCard({ game }: { game: Game }) {
  const sound = useStore((s) => s.sound);
  const { awards, eleven, formation, figures } = seasonAwards(game);
  // Le joueur de la saison ferme la marche.
  const order = [...awards.filter((a) => a.id !== 'best'), ...awards.filter((a) => a.id === 'best')];
  const key = `awards-${game.seed}-${game.userClubId}-${game.season}`;
  const [shown, setShown] = useState(() => (celebrated.has(key) || calm() ? order.length : 0));
  const total = order.length;
  const done = shown >= total;
  const endsWithBest = order[total - 1]?.id === 'best';
  // La carte est-elle à l'écran ? (Une carte cachée, ou plus bas dans la page, attend.)
  const card = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = card.current;
    if (!el || onScreen) return;
    if (typeof IntersectionObserver === 'undefined') {
      setOnScreen(true);
      return;
    }
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setOnScreen(true);
    }, { threshold: 0.15 });
    watch.observe(el);
    return () => watch.disconnect();
  }, [onScreen]);
  useEffect(() => {
    if (done) {
      celebrated.add(key);
      return;
    }
    if (!onScreen) return;
    const last = shown === total - 1;
    const timer = window.setTimeout(
      () => {
        if (sound) {
          sfx.setEnabled(true);
          if (last && endsWithBest) {
            sfx.fanfare();
            sfx.cheer();
          } else sfx.chime(shown);
        }
        setShown(shown + 1);
      },
      shown === 0 ? 500 : last ? LAST_AWARD_MS : AWARD_MS,
    );
    return () => window.clearTimeout(timer);
  }, [shown, done, key, sound, total, endsWithBest, onScreen]);
  // Pendant la remise, chaque nouveau prix est amené à l'écran s'il arrive sous le bas de la page (sur téléphone surtout).
  const latest = useRef<HTMLLIElement>(null);
  const playing = useRef(false);
  useEffect(() => {
    if (shown === 0) playing.current = true;
    if (playing.current && shown > 0) latest.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (done) playing.current = false;
  }, [shown, done]);
  if (awards.length === 0 && figures.length === 0) return null;
  return (
    <section className="card awards-card" ref={card}>
      <p className="kicker">Cérémonie de fin de saison</p>
      <h2>Les trophées de la saison {game.season}</h2>
      {order.length > 0 && (
        <ol className="awards" aria-live="polite">
          {order.slice(0, shown).map((a, i) => (
            <li key={a.id} ref={i === shown - 1 ? latest : undefined} className={`award award-${a.id}`}>
              <Winner game={game} id={a.playerId} size={a.id === 'best' ? 56 : 44} />
              <span className="award-body">
                <span className="award-title">{a.title}</span>
                <strong className="award-name">{a.name}</strong>
                <span className="muted small">{a.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {!done && (
        <p className="awards-wait">
          <span className="muted small">
            {shown === order.length - 1 ? 'Et le joueur de la saison est…' : `Prix ${shown + 1} sur ${order.length}…`}
          </span>
          <button type="button" className="btn btn-quiet btn-small" onClick={() => setShown(order.length)}>
            Tout afficher
          </button>
        </p>
      )}
      {done && eleven.length === 11 && (
        <Fold label={`Onze type de la saison · ${formationName(formation)}`}>
          <h3 className="sub">Onze type de la saison · {formationName(formation)}</h3>
          <ul className="eleven">
            {eleven.map((p) => (
              <li key={p.playerId}>
                <PosBadge pos={p.pos} small /> {p.name} <span className="eleven-rating">{rating(p.rating)}</span>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {done && figures.length > 0 && (
        <Fold label="Ta saison en chiffres">
          <h3 className="sub">Ta saison en chiffres</h3>
          <dl className="figures">
            {figures.map((f) => (
              <div key={f.label}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </Fold>
      )}
    </section>
  );
}

/** Les prix de toute la division : tes joueurs y sont en concurrence avec ceux des autres clubs, et ceux qui gagnent sont en vert. */
export function DivisionAwardsCard({ game }: { game: Game }) {
  const { division, awards, eleven } = divisionAwards(game);
  if (awards.length === 0) return null;
  const club = (id: number): string => (id === game.userClubId ? 'ton club' : game.clubs[id].name);
  const ours = eleven.filter((p) => p.mine).length;
  const won = awards.filter((a) => a.mine).length;
  return (
    <section className="card">
      <p className="kicker">Tes joueurs face aux autres clubs</p>
      <h2>Les prix de la {leagueName(game, division)}</h2>
      <Note tone={ours + won > 0 ? 'good' : undefined} icon={ours + won > 0 ? 'star' : 'info'}>
        {ours + won === 0
          ? 'Aucun de tes joueurs n’est récompensé cette saison.'
          : `${won > 0 ? `${won} prix pour ton club` : 'Pas de prix individuel'}, ${ours} de tes joueurs dans le onze type : le vestiaire et les supporters apprécient.`}
      </Note>
      <Fold label="Voir les prix et le onze type" extra={won + ours > 0 ? <Tag tone="good">{won + ours} pour toi</Tag> : undefined}>
      <ol className="awards">
        {awards.map((a) => (
          <li key={a.id} className={a.mine ? 'award is-mine' : 'award'}>
            <Winner game={game} id={a.playerId} />
            <span className="award-body">
              <span className="award-title">{a.title}</span>
              <strong className="award-name">{a.name}</strong>
              <span className={a.mine ? 'award-club money-good' : 'award-club muted'}>{club(a.clubId)}</span>
              <span className="muted small">{a.detail}</span>
            </span>
          </li>
        ))}
      </ol>
      {eleven.length === 11 && (
        <>
          <h3 className="sub">Onze type de la division · {DIVISION_FORMATION}</h3>
          <ul className="eleven">
            {eleven.map((p) => (
              <li key={p.playerId} className={p.mine ? 'is-mine' : undefined} title={club(p.clubId)}>
                <PosBadge pos={p.pos} small /> {p.name}{' '}
                <span className="eleven-rating">
                  {game.clubs[p.clubId].short} · {rating(p.rating)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      </Fold>
    </section>
  );
}
