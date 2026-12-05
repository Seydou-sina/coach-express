// L'éditeur du monde (voir core/editor.ts et core/worldFile.ts) : Partie › Éditeur pendant une carrière, et « Modifier
// ce monde » sur l'écran « Choisis ton club » avant. Trois parties : les clubs et leurs joueurs (du club au joueur, avec
// un bouton pour revenir), les noms des divisions, et le fichier monde (l'exporter, en reprendre un).

import { useId, useRef, useState, type ChangeEvent } from 'react';
import { SPOT_LABEL, SPOTS, spotOf, type Spot } from '../core/attributes';
import { COUNTRY, countriesOf, defaultLeagueName, type CountryId } from '../core/countries';
import {
  AGE_MAX, AGE_MIN, budgetEditRefusal, budgetsOf, changesPlay, editedPlayer, FIRST_MAX, LAST_MAX, LEAGUE_MAX, leagueNamesOf, leagueNamesRefusal, NOTE_MAX, NOTE_MIN,
  playerEditOf, playerEditRefusal, type PlayerEdit,
} from '../core/editor';
import { squadOf } from '../core/league';
import { ovr, POS_ORDER, STYLE_LABEL } from '../core/ratings';
import type { Game, Player } from '../core/types';
import { DIVISIONS } from '../core/world';
import { WorldError } from '../core/worldFile';
import { useStore } from '../store';
import { Crest, Segmented } from './bits';
import { download } from './download';
import { Head, Icon, Info, Level, Meter, Note, PlayerRow, Row, Tag } from './ds';
import { wageBill } from '../core/values';
import { ClubIdentityForm } from './identity';
import { CountryPicker, DivPicker } from './classements';

type Part = 'clubs' | 'divisions' | 'fichier';
const PARTS: Part[] = ['clubs', 'divisions', 'fichier'];
const PART_LABEL: Record<Part, string> = { clubs: 'Clubs et joueurs', divisions: 'Noms des divisions', fichier: 'Fichier monde' };

/** L'éditeur du monde, pendant une carrière ou avant (sur l'écran « Choisis ton club »). */
export function WorldEditor({ game }: { game: Game }) {
  const inCareer = game.userClubId >= 0;
  const [part, setPart] = useState<Part>('clubs');
  const [div, setDiv] = useState(() => (inCareer ? game.clubs[game.userClubId].division : DIVISIONS - 1));
  const [clubId, setClubId] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<number | null>(null);
  const player = playerId === null ? undefined : game.players.find((p) => p.id === playerId);
  const club = clubId === null ? undefined : game.clubs[clubId];

  if (club && player) {
    return <PlayerEditor key={player.id} game={game} p={player} onBack={() => setPlayerId(null)} back={club.name} />;
  }
  if (club) {
    return <ClubEditor key={club.id} game={game} clubId={club.id} onBack={() => setClubId(null)} onPlayer={setPlayerId} />;
  }

  const clubs = game.clubs.filter((c) => c.division === div);
  return (
    <div className="editor-page">
      <section className="card ds-section">
        <Head title="Éditeur du monde">{game.edited && <Tag tone="warn">monde modifié</Tag>}</Head>
        {inCareer ? (
          <Note icon="info">
            Renommer un club, un joueur ou une division ne change rien au jeu. Retoucher l’âge, le poste, les notes ou le potentiel d’un joueur, si : ta
            carrière porte alors la mention « monde modifié », dans Mes carrières, au Palmarès et sur tes défis entre amis.
            {game.edited && ` C’est le cas depuis la saison ${game.edited.season}, journée ${game.edited.round + 1}.`}
          </Note>
        ) : (
          <Note icon="info">
            Le monde de départ, avant de choisir ton club : retouche ce que tu veux (noms, couleurs, joueurs, divisions), rien n’est marqué. Tu peux
            aussi l’exporter, pour le reprendre plus tard ou le partager.
          </Note>
        )}
        <Segmented legend="Partie de l’éditeur" options={PARTS} label={(p) => PART_LABEL[p]} value={part} onChange={setPart} />
      </section>
      {part === 'clubs' && (
        <section className="card ds-section">
          <Head title="Les clubs" />
          <CountryPicker game={game} div={div} onChange={setDiv} />
          <DivPicker div={div} onChange={setDiv} />
          <ul className="ds-list editor-clubs">
            {clubs.map((c) => (
              <li key={c.id}>
                <Row
                  lead={<Crest club={c} size={32} />}
                  title={c.name}
                  sub={`${c.short} · ${c.tactic.formation} · ${STYLE_LABEL[c.tactic.style]}${c.id === game.userClubId ? ' · ton club' : ''}`}
                  onClick={() => setClubId(c.id)}
                  label={`Modifier ${c.name} et ses joueurs`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {part === 'divisions' && <LeagueNames game={game} />}
      {part === 'fichier' && <WorldFileCard game={game} />}
    </div>
  );
}

/** Un club : son identité, puis ses joueurs, chacun à retoucher. */
function ClubEditor({ game, clubId, onBack, onPlayer }: { game: Game; clubId: number; onBack: () => void; onPlayer: (id: number) => void }) {
  const editClub = useStore((s) => s.editClub);
  const club = game.clubs[clubId];
  const squad = [...squadOf(game, clubId)].sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos) || ovr(b) - ovr(a));
  return (
    <div className="editor-page">
      <p className="editor-back">
        <button type="button" className="btn btn-small btn-quiet" onClick={onBack}>
          ← Tous les clubs
        </button>
      </p>
      <div className="screen screen-two">
        <div className="col">
          <ClubIdentityForm game={game} club={club} onSave={(id) => editClub(clubId, id)} />
        </div>
        <div className="col">
          {budgetsOf(game, clubId) && <BudgetCard key={`${clubId}-${game.cash}-${game.season}`} game={game} clubId={clubId} />}
          <section className="card ds-section fill">
            <Head title="Ses joueurs">
              <Tag>{squad.length}</Tag>
            </Head>
            <ul className="ds-list">
              {squad.map((p) => (
                <li key={p.id}>
                  <PlayerRow p={p} full sub={<span>{SPOT_LABEL[spotOf(p)]} · {p.age} ans</span>} onOpen={() => onPlayer(p.id)} label={`Modifier ${p.first} ${p.last}`} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

/** Un montant tapé dans un champ (virgule ou point ; NaN s'il n'en est pas un : la retouche est alors refusée, avec la raison). */
const amountOf = (s: string): number => (/^\s*\d+([.,]\d*)?\s*$/.test(s) ? Number(s.replace(',', '.')) : Number.NaN);

/**
 * Les budgets d'un club, pendant une carrière : sa caisse (pour le sien, aussi son budget de transferts) et, pour le sien,
 * le budget de salaires de la saison, avec la masse salariale en jauge. Retoucher marque la carrière « monde modifié ».
 */
function BudgetCard({ game, clubId }: { game: Game; clubId: number }) {
  const save = useStore((s) => s.editBudgets);
  const now = budgetsOf(game, clubId)!;
  const mine = clubId === game.userClubId;
  const [cash, setCash] = useState(String(now.cash));
  const [wages, setWages] = useState(String(now.wages ?? ''));
  const draft = { cash: amountOf(cash), ...(mine ? { wages: amountOf(wages) } : {}) };
  const refusal = budgetEditRefusal(game, clubId, draft);
  const changed = draft.cash !== now.cash || (mine && draft.wages !== now.wages);
  const bill = mine ? wageBill(game) : 0;
  const shown = mine && Number.isFinite(draft.wages) ? draft.wages! : (now.wages ?? 0);
  return (
    <section className="card ds-section budget-card">
      <Head title="Budgets">{game.edited ? <Tag tone="warn">monde modifié</Tag> : null}</Head>
      <div className="budget-fields">
        <label className="budget-field">
          <span className="budget-label">
            <Icon name="euro" /> {mine ? 'Caisse et transferts' : 'Caisse'}
          </span>
          <span className="budget-input">
            <input type="text" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} aria-label="Caisse en k€" />
            <span>k€</span>
          </span>
        </label>
        {mine && (
          <label className="budget-field">
            <span className="budget-label">
              <Icon name="users" /> Salaires par journée
            </span>
            <span className="budget-input">
              <input type="text" inputMode="decimal" value={wages} onChange={(e) => setWages(e.target.value)} aria-label="Budget de salaires en k€ par journée" />
              <span>k€</span>
            </span>
          </label>
        )}
      </div>
      {mine && (
        <Meter
          value={Math.min(bill, shown)}
          max={Math.max(shown, 0.1)}
          tone={bill > shown ? 'bad' : bill > shown * 0.9 ? 'warn' : 'good'}
          label={`Masse salariale ${bill.toLocaleString('fr-FR')} k€ pour un budget de ${shown.toLocaleString('fr-FR')} k€`}
        />
      )}
      {mine && (
        <p className="budget-bill">
          masse salariale <strong>{bill.toLocaleString('fr-FR')} k€</strong> · valable jusqu’à la fin de la saison
        </p>
      )}
      {refusal && changed ? <Note tone="warn">{refusal}</Note> : null}
      <div className="budget-actions">
        <button type="button" className="btn btn-primary btn-small" disabled={!changed || !!refusal} onClick={() => save(clubId, draft)}>
          Enregistrer
        </button>
        {!game.edited && <span className="muted small">marque la carrière « monde modifié »</span>}
      </div>
    </section>
  );
}

/** Un nombre entier tapé dans un champ (NaN s'il n'en est pas un : la modification est alors refusée, avec la raison). */
const intOf = (s: string): number => (/^\s*-?\d+\s*$/.test(s) ? Number(s) : Number.NaN);

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} value={Number.isNaN(value) ? '' : value} onChange={(e) => onChange(intOf(e.target.value))} />
    </label>
  );
}

/** Un joueur : son nom, et dans le bac à sable, son âge, son poste, ses notes et son potentiel. */
function PlayerEditor({ game, p, back, onBack }: { game: Game; p: Player; back: string; onBack: () => void }) {
  const save = useStore((s) => s.editPlayer);
  const firstId = useId();
  const lastId = useId();
  const spotId = useId();
  const [draft, setDraft] = useState<PlayerEdit>(() => playerEditOf(p));
  const set = (patch: Partial<PlayerEdit>): void => setDraft((d) => ({ ...d, ...patch }));
  const refusal = playerEditRefusal(game, p.id, draft);
  const original = playerEditOf(p);
  const changed = JSON.stringify(draft) !== JSON.stringify(original);
  const sandbox = changesPlay(p, draft);
  const preview = editedPlayer(p, draft);
  // Son niveau à ce poste, dès que ses notes sont des nombres (même si la modification est refusée pour une autre raison).
  const level = [draft.att, draft.def, draft.phy, draft.men].every((n) => Number.isInteger(n)) ? ovr(preview) : null;
  const marks = game.userClubId >= 0 && sandbox && !game.edited;

  return (
    <div className="editor-page">
      <p className="editor-back">
        <button type="button" className="btn btn-small btn-quiet" onClick={onBack}>
          ← {back}
        </button>
      </p>
      <section className="card ds-section editor-player">
        <Head title="Le joueur">{changed && <Tag tone="warn">modifié</Tag>}</Head>
        <PlayerRow p={p} full level={level ?? ovr(p)} sub={<span>{SPOT_LABEL[spotOf(p)]} · {p.age} ans{level !== null && level !== ovr(p) ? ` · niveau ${ovr(p)} → ${level}` : ''}</span>} />
        <div className="editor-grid">
          <label className="field" htmlFor={firstId}>
            <span>Prénom</span>
            <input id={firstId} type="text" autoComplete="off" maxLength={FIRST_MAX} value={draft.first} onChange={(e) => set({ first: e.target.value })} />
          </label>
          <label className="field" htmlFor={lastId}>
            <span>Nom</span>
            <input id={lastId} type="text" autoComplete="off" maxLength={LAST_MAX} value={draft.last} onChange={(e) => set({ last: e.target.value })} />
          </label>
        </div>
        <h3 className="sub">Le bac à sable</h3>
        <div className="editor-grid">
          <NumberField label="Âge" value={draft.age} min={AGE_MIN} max={AGE_MAX} onChange={(age) => set({ age })} />
          <label className="field" htmlFor={spotId}>
            <span>Poste</span>
            <select id={spotId} value={draft.spot} onChange={(e) => set({ spot: e.target.value as Spot })}>
              {SPOTS.map((s) => (
                <option key={s} value={s}>
                  {SPOT_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="editor-grid editor-notes">
          <NumberField label="Attaque" value={draft.att} min={NOTE_MIN} max={NOTE_MAX} onChange={(att) => set({ att })} />
          <NumberField label="Défense" value={draft.def} min={NOTE_MIN} max={NOTE_MAX} onChange={(def) => set({ def })} />
          <NumberField label="Physique" value={draft.phy} min={NOTE_MIN} max={NOTE_MAX} onChange={(phy) => set({ phy })} />
          <NumberField label="Mental" value={draft.men} min={NOTE_MIN} max={NOTE_MAX} onChange={(men) => set({ men })} />
          <NumberField label="Potentiel" value={draft.pot} min={NOTE_MIN} max={NOTE_MAX} onChange={(pot) => set({ pot })} />
          <div className="field editor-level">
            <span>Niveau à ce poste</span>
            {level !== null ? <Level value={level} /> : <span className="muted">–</span>}
          </div>
        </div>
        {marks && (
          <Note tone="warn" icon="alert">
            Enregistrer ces changements marquera ta carrière « monde modifié », pour de bon.
          </Note>
        )}
        <div role="status">
          <Note tone={refusal ? 'bad' : changed ? 'good' : undefined} icon={refusal ? 'alert' : changed ? 'check' : 'info'}>
            {refusal ?? (changed ? 'Prêt à enregistrer.' : 'Aucun changement pour l’instant.')}
          </Note>
        </div>
        <div className="ds-pc-actions">
          <button type="button" className="btn btn-primary" disabled={!changed || !!refusal} onClick={() => save(p.id, draft)}>
            Enregistrer
          </button>
          <button type="button" className="btn btn-quiet" disabled={!changed} onClick={() => setDraft(original)}>
            Annuler les changements
          </button>
        </div>
        <Info label="Ce que changent les notes">
          <p>
            Les quatre notes sont celles des familles : ses quinze notes détaillées (finition, passe, tacle, vitesse…) suivent, chacune avec son écart à
            lui. Le niveau à son poste en découle. Le potentiel est le niveau qu’il peut atteindre en progressant ; il ne peut pas être sous son niveau.
            Son visage et son caractère ne changent pas.
          </p>
        </Info>
      </section>
    </div>
  );
}

/** Les noms des divisions de chaque pays. */
function LeagueNames({ game }: { game: Game }) {
  const rename = useStore((s) => s.renameLeagues);
  const countries = countriesOf(game);
  const [country, setCountry] = useState<CountryId>(countries[0]);
  const [draft, setDraft] = useState<string[]>(() => leagueNamesOf(game, country));
  const saved = leagueNamesOf(game, country);
  const refusal = leagueNamesRefusal(draft);
  const changed = JSON.stringify(draft.map((n) => n.replace(/\s+/g, ' ').trim())) !== JSON.stringify(saved);
  const ids = [useId(), useId(), useId(), useId()];
  const pick = (c: CountryId): void => {
    setCountry(c);
    setDraft(leagueNamesOf(game, c));
  };
  return (
    <section className="card ds-section editor-leagues">
      <Head title="Les noms des divisions" />
      {countries.length > 1 && <Segmented legend="Pays" options={countries} label={(c) => COUNTRY[c].name} value={country} onChange={pick} />}
      {draft.map((name, tier) => (
        <label key={tier} className="field" htmlFor={ids[tier]}>
          <span>{defaultLeagueName(tier)}</span>
          <input
            id={ids[tier]}
            type="text"
            autoComplete="off"
            maxLength={LEAGUE_MAX}
            placeholder={defaultLeagueName(tier)}
            value={name}
            onChange={(e) => setDraft((d) => d.map((x, k) => (k === tier ? e.target.value : x)))}
          />
        </label>
      ))}
      <div role="status">
        <Note tone={refusal ? 'bad' : changed ? 'good' : undefined} icon={refusal ? 'alert' : changed ? 'check' : 'info'}>
          {refusal ?? (changed ? 'Prêt à enregistrer.' : 'Un champ vide garde le nom d’origine.')}
        </Note>
      </div>
      <div className="ds-pc-actions">
        <button type="button" className="btn btn-primary" disabled={!changed || !!refusal} onClick={() => rename(country, draft)}>
          Enregistrer
        </button>
        <button type="button" className="btn btn-quiet" disabled={draft.every((n) => n === '')} onClick={() => setDraft(Array(DIVISIONS).fill(''))}>
          Revenir aux noms d’origine
        </button>
      </div>
    </section>
  );
}

/** Reprendre un monde depuis un fichier : la carrière en cours, s'il y en a une, part dans Mes carrières. */
export function WorldImportButton({ label, onDone }: { label: string; onDone?: (message: string, ok: boolean) => void }) {
  const importWorld = useStore((s) => s.importWorld);
  const game = useStore((s) => s.game);
  const input = useRef<HTMLInputElement>(null);
  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const question = game && game.userClubId >= 0
      ? `Repartir du monde du fichier « ${file.name} » ? Ta carrière actuelle sera rangée dans Mes carrières.`
      : game?.custom
        ? `Remplacer le monde affiché par celui du fichier « ${file.name} » ? Tes retouches seront perdues (exporte-le d’abord pour les garder).`
        : null;
    if (question && !window.confirm(question)) return;
    try {
      await importWorld(await file.text());
      onDone?.(`Monde repris depuis « ${file.name} » : choisis ton club.`, true);
    } catch (err) {
      onDone?.(err instanceof WorldError ? err.message : 'Ce fichier ne peut pas être lu. Choisis le fichier .json exporté depuis l’éditeur.', false);
    }
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => input.current?.click()}>
        {label}
      </button>
      <input ref={input} type="file" accept=".json,application/json" hidden onChange={onFile} />
    </>
  );
}

/** Le fichier monde : l'exporter, ou en reprendre un. */
function WorldFileCard({ game }: { game: Game }) {
  const exportWorld = useStore((s) => s.exportWorld);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const inCareer = game.userClubId >= 0;
  return (
    <section className="card ds-section">
      <Head title="Le fichier monde" />
      <p>
        Un monde tient dans un fichier : les clubs (noms, couleurs, blasons, divisions, tactiques), les noms des divisions, et tous les joueurs avec
        leurs notes. On le reprend pour lancer une carrière, ou on le partage, comme une base de données.
      </p>
      {inCareer && (
        <Note icon="info">
          Le monde tel qu’il est aujourd’hui (chaque club dans sa division du moment, chaque joueur à son âge et à son niveau), sans ta carrière : ni caisse,
          ni contrats, ni palmarès. Repris, il repart de la saison 1.
        </Note>
      )}
      <div className="ds-pc-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            const { name, text } = exportWorld();
            download(name, text);
            setMsg({ text: `Monde exporté dans « ${name} ».`, ok: true });
          }}
        >
          Exporter ce monde
        </button>
        <WorldImportButton label={inCareer ? 'Lancer une carrière avec un monde' : 'Reprendre un monde'} onDone={(text, ok) => setMsg({ text, ok })} />
      </div>
      {msg && (
        <div role={msg.ok ? 'status' : 'alert'}>
          <Note tone={msg.ok ? 'good' : 'bad'} icon={msg.ok ? 'check' : 'alert'}>
            {msg.text}
          </Note>
        </div>
      )}
      <Info label="Retoucher le fichier à la main">
        <p>
          Le fichier est du texte (JSON) : on peut le modifier dans un éditeur de texte. Chaque division compte dix clubs, chaque club de 14 à 40 joueurs dont
          un gardien ; les notes vont de 5 à 99. Un fichier mal retouché est refusé, avec la raison.
        </p>
      </Info>
    </section>
  );
}
