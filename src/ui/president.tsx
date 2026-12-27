// Le président à l'écran (voir core/president.ts) : son visage, qui change avec la confiance de la direction ; la
// réunion où il convoque l'entraîneur (écran du club, et Gestion › Direction) ; et ce qu'on lui a promis.

import type { CSSProperties } from 'react';
import { trustOf } from '../core/board';
import { form } from '../core/league';
import { meetingChips, meetingNote, pledgeText, presidentLook, presidentMood, presidentName, presidentTitle } from '../core/president';
import type { Game, Meeting } from '../core/types';
import { useStore } from '../store';
import { Head, Icon, Tag } from './ds';
import { Portrait } from './Portrait';
import { choiceArt, ChoiceBody } from './choiceArt';

const SKIN = ['#f3cfb1', '#dcaa83', '#a8714d', '#6e452b'];
const HAIR = ['#d9d9d9', '#9a9a9a', '#3b2a20', '#f2f2f2'];

/** Le visage du président : costume, cravate aux couleurs du club, et l'humeur de la direction sur ses traits. */
export function PresidentFace({ game, size = 64 }: { game: Game; size?: number }) {
  const look = presidentLook(game);
  const mood = presidentMood(game);
  const club = game.clubs[game.userClubId];
  const skin = SKIN[look.skin];
  const hair = HAIR[look.hair];
  const mouth = mood === 'content' ? 'M25 42q7 6 14 0' : mood === 'neutre' ? 'M26 42.5h12' : 'M25 45q7-5 14 0';
  return (
    <svg className={`president-face is-${mood}`} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="var(--c-well)" />
      <clipPath id={`pf-${size}`}>
        <circle cx="32" cy="32" r="32" />
      </clipPath>
      <g clipPath={`url(#pf-${size})`}>
        {/* Les cheveux longs passent derrière les épaules. */}
        {look.woman && <path d="M15 30q0-19 17-19t17 19v16h-34z" fill={hair} />}
        {/* Le costume, la chemise, la cravate. */}
        <path d="M6 64q2-15 26-15t26 15z" fill="#2b2f3a" />
        <path d="M25 50l7 9 7-9z" fill="#fff" />
        {!look.woman && <path d="M30.5 52h3l1.5 10h-6z" fill={club.colors[0]} stroke={club.colors[1]} strokeWidth="0.6" />}
        <rect x="27" y="40" width="10" height="11" rx="4" fill={skin} />
        {/* La tête. */}
        <ellipse cx="32" cy="31" rx="13" ry="15" fill={skin} />
        {look.woman ? (
          <path d="M19 30q-1-16 13-16t13 16q-4-9-13-10-9 1-13 10z" fill={hair} />
        ) : look.hair === 0 ? (
          <path d="M19 30q0-6 3-9v7zM45 30q0-6-3-9v7z" fill={hair} />
        ) : (
          <path d="M19 29q-1-14 13-14t13 14q-2-7-6-8-6 3-14 1-5 1-6 7z" fill={hair} />
        )}
        {look.beard && <path d="M20 36q2 12 12 12t12-12q-3 5-12 5t-12-5z" fill={hair} opacity="0.9" />}
        {/* Les sourcils : froncés quand la direction doute. */}
        <path d={mood === 'fache' ? 'M23 25l6 2M41 25l-6 2' : 'M23 26h6M35 26h6'} stroke="#3a2a22" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="27" cy="30" r="1.6" fill="#1d1d1d" />
        <circle cx="37" cy="30" r="1.6" fill="#1d1d1d" />
        {look.glasses && (
          <g fill="none" stroke="#1d1d1d" strokeWidth="1.2">
            <circle cx="27" cy="30" r="4.2" />
            <circle cx="37" cy="30" r="4.2" />
            <path d="M31.2 30h1.6" />
          </g>
        )}
        <path d={mouth} fill="none" stroke="#5b2b22" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

const KIND: Record<Meeting['kind'], string> = { crise: 'Réunion de crise', prolongation: 'Un contrat qui finit', budget: 'Le budget de la saison' };

/** Ce dont il parle, en image : la série de défaites, le joueur, le budget. */
function MeetingVisual({ game, m }: { game: Game; m: Meeting }) {
  if (m.kind === 'crise') {
    const f = form(game, game.userClubId, 5);
    return (
      <span className="meeting-form" aria-label={`Forme : ${f.join(' ')}`}>
        {f.map((x, i) => (
          <b key={i} className={x === 'V' ? 'is-win' : x === 'D' ? 'is-loss' : 'is-draw'}>
            {x}
          </b>
        ))}
      </span>
    );
  }
  if (m.kind === 'prolongation') {
    const p = game.players.find((x) => x.id === m.playerId);
    return p ? (
      <span className="meeting-player">
        <Portrait p={p} size={44} />
        <Tag tone="warn">1 an de contrat</Tag>
      </span>
    ) : null;
  }
  return (
    <span className="meeting-budget">
      <Icon name="euro" />
      <strong>{(game.wageBudget?.amount ?? 0).toLocaleString('fr-FR')} k€</strong>
      <span className="muted small">par journée</span>
    </span>
  );
}

/** La réunion en cours : le président, sa question, les réponses. Une fois répondu, en petit : ce que ça a donné. */
export function MeetingCard({ game }: { game: Game }) {
  const answer = useStore((s) => s.answerMeeting);
  const m = game.meeting;
  if (!m) return null;
  if (m.picked !== undefined) {
    return (
      <section className="card meeting-done" aria-label="Réunion avec le président">
        <PresidentFace game={game} size={44} />
        <p>
          <strong>« {m.answers[m.picked].label} »</strong>
          <span className="muted small">{m.outcome}</span>
        </p>
      </section>
    );
  }
  const trust = trustOf(game);
  const style = { '--club-1': game.clubs[game.userClubId].colors[0] } as CSSProperties;
  return (
    <section className="card moment meeting" aria-labelledby="meeting-title" style={style}>
      <div className="meeting-head">
        <PresidentFace game={game} size={64} />
        <div className="meeting-who">
          <p className="kicker">{KIND[m.kind]}</p>
          <h2 id="meeting-title">{presidentName(game).replace(/^./, (c) => c.toUpperCase())}</h2>
          <span className="muted small">{presidentTitle(game)}</span>
        </div>
        <MeetingVisual game={game} m={m} />
      </div>
      <p className="lead meeting-text">« {m.text} »</p>
      <div className="choices">
        {m.answers.map((a, j) => (
          <button key={a.label} type="button" className="choice has-art" onClick={() => answer(j)}>
            <ChoiceBody
              label={a.label}
              detail={a.detail}
              art={choiceArt(a.label)}
              given={meetingChips(a.effect)}
              note={meetingNote(a.effect)}
              extra={
                a.effect.ask && (
                  <Tag tone={trust >= a.effect.ask.need ? 'good' : 'bad'} title={`Confiance de la direction : ${trust}, il en faut ${a.effect.ask.need}`}>
                    {trust}/{a.effect.ask.need}
                  </Tag>
                )
              }
            />
          </button>
        ))}
      </div>
    </section>
  );
}

/** Gestion › Direction : le président, et ce qu'on lui a promis. */
export function PresidentCard({ game }: { game: Game }) {
  const pledges = (game.pledges ?? []).filter((p) => p.season === game.season);
  const m = game.meeting;
  return (
    <section className="card ds-section president">
      <Head title="Le président" />
      <div className="president-id">
        <PresidentFace game={game} size={72} />
        <div>
          <strong>{presidentName(game).replace(/^./, (c) => c.toUpperCase())}</strong>
          <span className="muted small">{presidentTitle(game)}</span>
        </div>
      </div>
      {m && m.picked !== undefined && (
        <p className="press-said">
          <Icon name="check" /> <strong>« {m.answers[m.picked].label} »</strong> <span className="muted">{m.outcome}</span>
        </p>
      )}
      {pledges.length > 0 ? (
        <ul className="president-pledges">
          {pledges.map((p, i) => (
            <li key={i}>
              <Icon name="target" /> {pledgeText(game, p)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ds-tags" title="Il te convoque après trois défaites de suite, pour un contrat qui finit, et pour le budget de chaque saison.">
          <span className="muted small">Il te convoque pour :</span>
          <Tag>3 défaites de suite</Tag>
          <Tag>un contrat qui finit</Tag>
          <Tag>le budget de la saison</Tag>
        </p>
      )}
    </section>
  );
}
