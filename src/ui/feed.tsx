// Le fil des supporters à l'écran (voir core/feed.ts) : le dernier message sur l'écran du club, tout le fil dans
// Gestion › Supporters. Chaque supporter a son avatar, chaque image est dessinée en code (score, joueur, banderole,
// annonce « officiel »).

import { useState, type CSSProperties, type ReactNode } from 'react';
import { fanOf, feedOf, likesText } from '../core/feed';
import type { FanImage, FanKey, FanPost, Game } from '../core/types';
import { isOpen } from '../core/unlocks';
import { useStore } from '../store';
import { Crest } from './bits';
import { Head, Icon, Tag } from './ds';
import { Portrait } from './Portrait';

/** L'avatar d'un supporter : un dessin qui dit qui il est. */
export function FanAvatar({ game, who, size = 36 }: { game: Game; who: FanKey; size?: number }) {
  const [c1, c2] = game.clubs[game.userClubId].colors;
  const face = (skin: string): ReactNode => <circle cx="20" cy="19" r="8" fill={skin} />;
  let art: ReactNode;
  let bg: string;
  switch (who) {
    case 'ultras':
      bg = c1;
      art = (
        <>
          {/* La capuche, et l'écharpe rayée sur le bas du visage. */}
          <path d="M8 40q0-26 12-26t12 26z" fill="#1d2230" />
          {face('#e0b48f')}
          <rect x="11" y="21" width="18" height="7" rx="3" fill={c2} />
          <path d="M14 21v7M20 21v7M26 21v7" stroke={c1} strokeWidth="2" />
          <circle cx="17" cy="17" r="1.2" fill="#1d1d1d" />
          <circle cx="23" cy="17" r="1.2" fill="#1d1d1d" />
        </>
      );
      break;
    case 'josette':
      bg = '#b48ad9';
      art = (
        <>
          <path d="M8 40q2-12 12-12t12 12z" fill="#6d3f8f" />
          {face('#f1cdb0')}
          {[12, 16, 20, 24, 28].map((x) => (
            <circle key={x} cx={x} cy={12 + Math.abs(x - 20) / 2} r="3.4" fill="#eeeeee" />
          ))}
          <g fill="none" stroke="#3a2a40" strokeWidth="1">
            <circle cx="17" cy="19" r="2.6" />
            <circle cx="23" cy="19" r="2.6" />
          </g>
          <path d="M17 24q3 2 6 0" fill="none" stroke="#7a3b3b" strokeWidth="1" />
          <path d="M14 30q6 4 12 0" fill="none" stroke="#fff" strokeWidth="1.4" strokeDasharray="0.1 2.2" strokeLinecap="round" />
        </>
      );
      break;
    case 'tactique':
      bg = '#1f6b47';
      art = (
        <g fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round">
          <path d="M9 10l5 5M14 10l-5 5" />
          <circle cx="29" cy="28" r="3.5" />
          <path d="M12 28q6-14 14-8" />
          <path d="M24 17l2.4 3-3.4 1" />
        </g>
      );
      break;
    case 'gege':
      bg = '#8696aa';
      art = (
        <>
          <path d="M8 40q2-12 12-12t12 12z" fill="#4b5563" />
          {face('#e7b996')}
          {/* Le béret, la moustache, la mine renfrognée. */}
          <path d="M11 13q9-8 18 0z" fill="#1f2937" />
          <path d="M15 23q5-3 10 0q-5 1-10 0z" fill="#6b6b6b" />
          <path d="M16 17l3 1M24 17l-3 1" stroke="#1d1d1d" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M17 26q3-1.6 6 0" fill="none" stroke="#7a3b3b" strokeWidth="1" />
        </>
      );
      break;
    case 'lucas':
      bg = '#3fa9e0';
      art = (
        <>
          <path d="M8 40q2-11 12-11t12 11z" fill={c1} />
          {face('#f3cfae')}
          {/* La casquette à l'envers, aux couleurs du club. */}
          <path d="M12 16q1-8 8-8t8 8z" fill={c1} />
          <path d="M26 12h6v3h-5z" fill={c2} />
          <circle cx="17" cy="19" r="1.2" fill="#1d1d1d" />
          <circle cx="23" cy="19" r="1.2" fill="#1d1d1d" />
          <path d="M16.5 22.5q3.5 3 7 0" fill="none" stroke="#7a3b3b" strokeWidth="1.2" strokeLinecap="round" />
        </>
      );
      break;
    case 'mercato':
      bg = '#151b2b';
      art = (
        <>
          <rect x="11" y="8" width="18" height="24" rx="2" fill="#fff" />
          <path d="M14 13h12M14 17h12M14 21h8" stroke="#9aa3b5" strokeWidth="1.6" />
          <circle cx="25" cy="27" r="5" fill="none" stroke="#e0483e" strokeWidth="1.8" />
          <path d="M23 27l1.6 1.6 3-3" fill="none" stroke="#e0483e" strokeWidth="1.6" />
        </>
      );
      break;
  }
  return (
    <svg className="fan-avatar" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <clipPath id={`fa-${who}-${size}`}>
        <circle cx="20" cy="20" r="20" />
      </clipPath>
      <g clipPath={`url(#fa-${who}-${size})`}>
        <rect width="40" height="40" fill={bg} />
        {art}
      </g>
    </svg>
  );
}

/** Une banderole tendue : le texte en grand, aux couleurs du club. */
function Banner({ text, colors }: { text: string; colors: [string, string] }) {
  const width = Math.min(280, Math.max(120, text.length * 17));
  return (
    <svg className="fan-banner" viewBox="0 0 320 84" role="img" aria-label={`Banderole : ${text}`}>
      <path d="M8 14q38-8 76 0t76 0 76 0 76 0v52q-38 8-76 0t-76 0-76 0-76 0z" fill={colors[0]} stroke={colors[1]} strokeWidth="4" />
      <path d="M4 6v76M316 6v76" stroke="#5b4a3a" strokeWidth="4" strokeLinecap="round" />
      <text
        x="160"
        y="49"
        textAnchor="middle"
        dominantBaseline="middle"
        textLength={width}
        lengthAdjust="spacingAndGlyphs"
        fill={colors[1]}
        stroke="rgba(0,0,0,0.35)"
        strokeWidth="0.8"
        style={{ font: '900 28px var(--font-display, sans-serif)', letterSpacing: '0.04em' }}
      >
        {text}
      </text>
    </svg>
  );
}

/** L'image d'un message. */
export function FanImageView({ game, img }: { game: Game; img: FanImage }) {
  const me = game.clubs[game.userClubId];
  if (img.kind === 'score') {
    const [h, a] = [game.clubs[img.home], game.clubs[img.away]];
    const style = { '--fan-a': h.colors[0], '--fan-b': a.colors[0] } as CSSProperties;
    return (
      <div className="fan-img fan-score" style={style} role="img" aria-label={`${h.name} ${img.hg}, ${a.name} ${img.ag}`}>
        <span className="fan-team">
          <Crest club={h} size={40} />
          <small>{h.short}</small>
        </span>
        <span className="fan-result">
          {img.cup && <small>Coupe</small>}
          <b>
            {img.hg}–{img.ag}
          </b>
        </span>
        <span className="fan-team">
          <Crest club={a} size={40} />
          <small>{a.short}</small>
        </span>
      </div>
    );
  }
  if (img.kind === 'banner') return <Banner text={img.text} colors={me.colors} />;
  const p = game.players.find((x) => x.id === img.playerId);
  if (!p) return null;
  if (img.kind === 'player') {
    return (
      <div className="fan-img fan-player" style={{ '--fan-a': me.colors[0], '--fan-b': me.colors[1] } as CSSProperties}>
        <Portrait p={p} size={64} />
        <span className="fan-tag">{img.tag}</span>
        <strong>{p.last}</strong>
      </div>
    );
  }
  const club = img.club >= 0 ? game.clubs[img.club] : null;
  return (
    <div className={`fan-img fan-official${img.arrival ? ' is-in' : ' is-out'}`} style={{ '--fan-a': (club ?? me).colors[0] } as CSSProperties}>
      <span className="fan-stamp">Officiel</span>
      <Portrait p={p} size={56} />
      <span className="fan-move" aria-hidden="true">
        <Icon name={img.arrival ? 'home' : 'away'} />
      </span>
      {club ? <Crest club={club} size={40} /> : <span className="fan-free">libre</span>}
    </div>
  );
}

const when = (game: Game, p: FanPost): string => (p.season === game.season ? `J${p.round + 1}` : `saison ${p.season}`);

/** Un message du fil : l'avatar, le nom, le texte, l'image, les « j'aime ». */
export function FanPostView({ game, post }: { game: Game; post: FanPost }) {
  const fan = fanOf(game, post.who);
  return (
    <li className={`fan-post${post.mood ? ` is-${post.mood}` : ''}`}>
      <FanAvatar game={game} who={post.who} />
      <div className="fan-body">
        <p className="fan-head">
          <strong>{fan.name}</strong>
          <span>
            {fan.handle} · {when(game, post)}
          </span>
        </p>
        <p className="fan-text">{post.text}</p>
        {post.img && <FanImageView game={game} img={post.img} />}
        <span className="fan-likes">
          <Icon name="heart" /> {likesText(post.likes)}
        </span>
      </div>
    </li>
  );
}

/** Écran du club : le dernier message des supporters (celui qui a une image, s'il y en a un parmi les plus récents). */
export function FeedCard({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const recent = feedOf(game, 3);
  const post = recent.find((p) => p.img) ?? recent[0];
  if (!post) return null;
  return (
    <section className="card feed-card" aria-labelledby="feed-title">
      <Head title={<span id="feed-title">Les supporters</span>}>
        {isOpen(game, 'manage') && (
          <button type="button" className="btn btn-small" onClick={() => goSub('manage', 'supporters')}>
            Tout le fil
          </button>
        )}
      </Head>
      <ul className="fan-feed">
        <FanPostView game={game} post={post} />
      </ul>
    </section>
  );
}

/** Les messages montrés d'abord dans Gestion › Supporters ; les plus anciens sur demande. */
const FIRST = 12;

/** Gestion › Supporters : tout le fil, du plus récent au plus ancien, en colonnes. */
export function FansPage({ game }: { game: Game }) {
  const [all, setAll] = useState(false);
  const posts = feedOf(game);
  const shown = all ? posts : posts.slice(0, FIRST);
  return (
    <div className="screen screen-fans">
      <div className="col">
        <section className="card ds-section">
          <Head title="Le fil des supporters">
            <Tag tone={game.fans >= 60 ? 'good' : game.fans >= 40 ? undefined : 'bad'}>
              <Icon name="fans" /> humeur {game.fans}/100
            </Tag>
          </Head>
          {posts.length === 0 ? (
            <p className="muted small">Les supporters réagiront après le premier match.</p>
          ) : (
            <ul className="fan-feed fan-feed-full">
              {shown.map((p) => (
                <FanPostView key={p.id} game={game} post={p} />
              ))}
            </ul>
          )}
          {!all && posts.length > FIRST && (
            <button type="button" className="btn btn-small" onClick={() => setAll(true)}>
              Messages plus anciens ({posts.length - FIRST})
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
