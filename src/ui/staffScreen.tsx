// L'écran Staff : tout le staff au même endroit, et ce qu'on lui confie.
// Le staff (les quatre services en tuiles, le service choisi en détail), Délégations (l'adjoint, le négociateur, le chef
// scout), Centre médical et Centre de formation (leurs pages viennent de gestion.tsx).

import { useState, type ReactNode } from 'react';
import { ADJOINT_TASKS, canDelegate, DELEGATE_HELP, DELEGATE_LABEL, DELEGATE_ROLE, delegated } from '../core/assistant';
import { askingPrice, forSaleOf, NEGO_MARGIN, saleStatus, squadNeeds, usefulPepite, YOUNG_AGE } from '../core/cellule';
import { careCost, careLeft } from '../core/economy';
import { nextUserMatch, userSquad } from '../core/league';
import { countryOf, standingOf } from '../core/scout';
import {
  chiefRole, DEPT_BUILDING, DEPT_LABEL, deptCapacity, fullName, holders, membersOf, ROLE_LABEL, scoutsOf, seasonTally, staffLevel,
} from '../core/staff';
import { isWindowOpen, windowText } from '../core/transfers';
import type { DelegateKey, DeptKey, Game, RoleKey } from '../core/types';
import { fmtMoney, valueOf } from '../core/values';
import { useStore } from '../store';
import { assistantBrief } from './assistant';
import { SubTabs } from './bits';
import { SECTION_LABEL, sectionItems, type SectionItem } from './sections';
import { Icon, Info, Meter, PosBadge, Tag, type IconName } from './ds';
import { Academy, BuildingLink, Medical } from './gestion';
import { StaffFace } from './staffFace';
import { Portrait } from './Portrait';
import { DeptCard } from './staff';

export type StaffTab = 'staff' | 'delegations' | 'medical' | 'formation';

export function StaffScreen() {
  const game = useStore((s) => s.game)!;
  const tab = (useStore((s) => s.sub.staff) as StaffTab | undefined) ?? 'staff';
  const goSub = useStore((s) => s.goSub);
  const go = useStore((s) => s.go);
  return (
    <div className="subpage">
      <SubTabs
        items={sectionItems(game, 'staff', tab) as (SectionItem & { id: StaffTab })[]}
        value={tab}
        onChange={(id) => goSub('staff', id)}
        label="Staff"
        back={{ label: SECTION_LABEL.staff, onBack: () => go('staff') }}
      />
      {tab === 'staff' && <StaffPage game={game} />}
      {tab === 'delegations' && <DelegationsPage game={game} />}
      {tab === 'medical' && <Medical game={game} />}
      {tab === 'formation' && <Academy game={game} />}
    </div>
  );
}

// ---------- Le staff : quatre tuiles, un service en détail ----------

const DEPT_ICON: Record<DeptKey, IconName> = { entrainement: 'whistle', medical: 'medic', formation: 'cap', recrutement: 'eye' };
const DEPT_ORDER: DeptKey[] = ['entrainement', 'medical', 'formation', 'recrutement'];

/** Une note de 1 à 5, en points. */
function SkillDots({ n, label }: { n: number; label: string }) {
  return (
    <span className="skill-dots" role="img" aria-label={`${label} ${n} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= n ? 'is-on' : undefined} />
      ))}
    </span>
  );
}

function StaffPage({ game }: { game: Game }) {
  const [dept, setDept] = useState<DeptKey>('entrainement');
  return (
    <div className="screen screen-staff">
      <div className="col staff-tiles" role="group" aria-label="Les services du staff">
        {DEPT_ORDER.map((d) => {
          const members = membersOf(game, d);
          const capacity = deptCapacity(game, d);
          const free = Math.max(0, capacity - members.length);
          return (
            <button key={d} type="button" className={d === dept ? 'card staff-tile is-on' : 'card staff-tile'} aria-pressed={d === dept} onClick={() => setDept(d)}>
              <span className="staff-tile-head">
                <span className="staff-tile-icon">
                  <Icon name={DEPT_ICON[d]} />
                </span>
                <strong>{DEPT_LABEL[d]}</strong>
                <Tag tone={members.length === 0 ? 'bad' : free > 0 ? 'warn' : 'good'}>
                  {members.length}/{capacity}
                </Tag>
              </span>
              {/* Le service en visages : chacun avec son nom et sa spécialité en points ; un siège vide par poste libre. */}
              <span className="staff-tile-faces">
                {members.length === 0 && <span className="staff-tile-empty">Personne : engage un {ROLE_LABEL[chiefRole(d)].toLowerCase()}</span>}
                {members.map((m) => (
                  <span key={m.id} className="staff-tile-face" title={`${ROLE_LABEL[m.role]} : ${fullName(m)}`}>
                    <StaffFace m={m} size={44} />
                    <span className="staff-tile-name">{m.last}</span>
                    <SkillDots n={m.skill} label={ROLE_LABEL[m.role]} />
                  </span>
                ))}
                {members.length > 0 &&
                  Array.from({ length: free }, (_, k) => (
                    <span key={`libre-${k}`} className="staff-tile-face is-free" title="Un poste libre">
                      <span className="staff-tile-seat">+</span>
                      <span className="staff-tile-name">libre</span>
                    </span>
                  ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="col">
        <DeptCard key={dept} game={game} dept={dept} />
        {/* Le bâtiment du service s'améliore sur sa propre page : ici, son niveau et la porte qui y mène. */}
        <BuildingLink game={game} kind={DEPT_BUILDING[dept]} />
      </div>
    </div>
  );
}

// ---------- Délégations : l'adjoint, le négociateur, le médecin chef, le chef scout et ses scouts ----------

/** Le pictogramme de chaque tâche : on la reconnaît avant de la lire. */
const DELEGATE_ICON: Record<DelegateKey, IconName> = {
  tactic: 'board', lineup: 'pitch', subs: 'swap', press: 'fans', solo: 'dumbbell', sales: 'euro', youth: 'cap', care: 'medic',
};
const ROLE_WHO: Partial<Record<RoleKey, string>> = { chefscout: 'le chef scout', negociateur: 'le négociateur', medecin: 'le médecin chef' };

function DelegationsPage({ game }: { game: Game }) {
  return (
    <div className="screen screen-deleg">
      <div className="col">
        <PersonCard game={game} role="adjoint" icon="whistle" tasks={ADJOINT_TASKS}>
          <AdjointStatus game={game} />
        </PersonCard>
      </div>
      <div className="col">
        <PersonCard game={game} role="negociateur" icon="swap" tasks={['sales']}>
          <SalesStatus game={game} />
        </PersonCard>
        <PersonCard game={game} role="medecin" icon="medic" tasks={['care']}>
          <CareStatus game={game} />
        </PersonCard>
      </div>
      <div className="col">
        <PersonCard game={game} role="chefscout" icon="eye" tasks={['youth']}>
          <NeedsStatus game={game} />
        </PersonCard>
        <ScoutsLoopCard game={game} />
      </div>
    </div>
  );
}

/** Une personne du staff et les tâches qu'on peut lui confier (des interrupteurs). Sans personne au poste : de quoi l'engager. */
function PersonCard({ game, role, icon, tasks, children }: { game: Game; role: RoleKey; icon: IconName; tasks: DelegateKey[]; children: ReactNode }) {
  const setDelegate = useStore((s) => s.setDelegate);
  const goSub = useStore((s) => s.goSub);
  const m = holders(game, role)[0];
  const can = canDelegate(game, tasks[0]);
  return (
    <section className={m ? 'card deleg-card' : 'card deleg-card is-empty'}>
      <header className="deleg-head">
        <span className="deleg-icon">
          <Icon name={icon} />
        </span>
        <span className="deleg-who">
          <span className="deleg-role">{ROLE_LABEL[role]}</span>
          <strong>{m ? fullName(m) : 'Poste vide'}</strong>
        </span>
        {m && <SkillDots n={m.skill} label={ROLE_LABEL[role]} />}
      </header>
      {!can ? (
        <div className="deleg-hire">
          <Icon name="alert" />
          <span>Personne à ce poste.</span>
          <button type="button" className="btn btn-small" onClick={() => goSub('staff', 'staff')}>
            Engager
          </button>
        </div>
      ) : (
        <ul className="deleg-tasks">
          {tasks.map((k) => (
            <li key={k}>
              <label className={delegated(game, k) ? 'deleg-switch is-on' : 'deleg-switch'}>
                <input type="checkbox" role="switch" checked={delegated(game, k)} onChange={(e) => setDelegate(k, e.target.checked)} />
                <span className="deleg-knob" aria-hidden="true" />
                <Icon name={DELEGATE_ICON[k]} />
                <span>{DELEGATE_LABEL[k]}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {can && children}
      <Info label={`Ce que fait ${ROLE_WHO[role] ?? 'l’adjoint'}`}>
        {tasks.map((k) => (
          <p key={k}>
            <strong>{DELEGATE_LABEL[k]}</strong> : {DELEGATE_HELP[k]}
          </p>
        ))}
        <p>Il faut un {ROLE_LABEL[DELEGATE_ROLE[tasks[0]]].toLowerCase()} au club. Tu reprends la main quand tu veux.</p>
      </Info>
    </section>
  );
}

/** Ce que le médecin a sous la main : les soins qui restent cette semaine, leur prix, les blessés. */
function CareStatus({ game }: { game: Game }) {
  const hurt = userSquad(game).filter((p) => (p.out ?? 0) > 0);
  return (
    <div className="deleg-status">
      <div className="deleg-tags">
        <Tag tone={careLeft(game) > 0 ? 'good' : undefined}>{careLeft(game)} soin{careLeft(game) > 1 ? 's' : ''} cette semaine</Tag>
        <Tag>{fmtMoney(careCost(game))} le soin</Tag>
        <Tag tone={hurt.length > 0 ? 'bad' : 'good'}>{hurt.length} blessé{hurt.length > 1 ? 's' : ''}</Tag>
      </div>
    </div>
  );
}

/** Les scouts en mission permanente : ils repartent tout seuls. Le réglage se fait là où on les envoie (Marché › Scout). */
function ScoutsLoopCard({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const setStanding = useStore((s) => s.setStanding);
  const scouts = scoutsOf(game);
  if (scouts.length === 0) return null;
  const looping = scouts.filter((m) => standingOf(game, m.id));
  return (
    <section className="card deleg-card">
      <header className="deleg-head">
        <span className="deleg-icon">
          <Icon name="loop" />
        </span>
        <span className="deleg-who">
          <span className="deleg-role">Missions permanentes</span>
          <strong>
            {looping.length} scout{looping.length > 1 ? 's' : ''} sur {scouts.length}
          </strong>
        </span>
      </header>
      <ul className="deleg-tasks">
        {scouts.map((m) => {
          const o = standingOf(game, m.id);
          return (
            <li key={m.id}>
              {o ? (
                <label className="deleg-switch is-on">
                  <input type="checkbox" role="switch" checked onChange={() => setStanding(m.id, false)} />
                  <span className="deleg-knob" aria-hidden="true" />
                  <Icon name="away" />
                  <span>
                    {m.last} · {countryOf(o.country).name}
                  </span>
                </label>
              ) : (
                <button type="button" className="deleg-switch deleg-go" onClick={() => goSub('market', 'scout')}>
                  <span className="deleg-knob" aria-hidden="true" />
                  <Icon name="home" />
                  <span>{m.last} · attend tes ordres</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Info label="Comment ça marche">
        <p>
          Dans Marché › Scout, allume « Il repart tout seul » en envoyant un scout (ou la boucle d’une mission en cours) : à chaque retour, il repart pour
          la même mission, tant que la caisse garde de quoi payer une journée de salaires.
        </p>
      </Info>
    </section>
  );
}

/** Le plan de l'adjoint pour le prochain match, s'il règle la tactique. */
function AdjointStatus({ game }: { game: Game }) {
  const brief = assistantBrief(game);
  const uf = nextUserMatch(game);
  const opp = uf ? game.clubs[uf.side === 0 ? uf.fixture.away : uf.fixture.home] : null;
  if (!brief || !opp) return null;
  return (
    <p className="deleg-line">
      <Icon name="target" /> Contre <strong>{opp.name}</strong> : {brief}
    </p>
  );
}

/** Les joueurs à vendre, leur valeur et le prix que demande le négociateur ; le mercato ouvert ou non. */
function SalesStatus({ game }: { game: Game }) {
  const setForSale = useStore((s) => s.setForSale);
  const goSub = useStore((s) => s.goSub);
  const openSheet = useStore((s) => s.openSheet);
  const list = forSaleOf(game);
  const margin = Math.round(NEGO_MARGIN * 100 * staffLevel(game, 'negociateur'));
  const earned = seasonTally(game)?.earned ?? 0;
  const open = isWindowOpen(game);
  return (
    <div className="deleg-status">
      <div className="deleg-tags">
        <Tag tone="good">valeur +{margin} %</Tag>
        <Tag tone={open ? 'good' : undefined} title={windowText(game)}>
          {open ? 'mercato ouvert' : 'mercato fermé'}
        </Tag>
        {earned >= 0.5 && <Tag tone="info">+{fmtMoney(earned)} cette saison</Tag>}
      </div>
      <p className="deleg-sub">
        <Icon name="euro" /> À vendre <span className="ds-count">{list.length}</span>
      </p>
      {list.length === 0 ? (
        <p className="muted small">Aucun joueur marqué.</p>
      ) : (
        <ul className="deleg-sales">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" className="linklike deleg-player" onClick={() => openSheet(p.id)}>
                <Portrait p={p} size={28} />
                <span>
                  {p.first[0]}. {p.last}
                </span>
              </button>
              <span className="deleg-price" title="sa valeur → le prix que demande le négociateur">
                {fmtMoney(valueOf(p))} → <strong>{fmtMoney(askingPrice(game, p))}</strong>
              </span>
              <SaleChip status={saleStatus(game, p)} />
              <button type="button" className="btn btn-small btn-quiet" onClick={() => setForSale(p.id, false)} aria-label={`Retirer ${p.first} ${p.last} de la vente`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-small" onClick={() => goSub('market', 'vendre')}>
        Choisir dans Marché › Vendre
      </button>
    </div>
  );
}

/** Où en est la vente : le négociateur vend après la prochaine journée, ou attend. */
function SaleChip({ status }: { status: ReturnType<typeof saleStatus> }) {
  if (status === 'acheteur') return <Tag tone="good" title="Il le vend après la prochaine journée">acheteur trouvé</Tag>;
  if (status === 'attente') return <Tag tone="warn" title="Aucun club ne paie encore sa valeur : il attend, sans jamais vendre en dessous">attend</Tag>;
  // Mercato fermé : l'étiquette du haut le dit déjà.
  return null;
}

/** Les besoins de l'effectif, ligne par ligne, et les pépites des rapports qui y répondent. */
function NeedsStatus({ game }: { game: Game }) {
  const goSub = useStore((s) => s.goSub);
  const needs = squadNeeds(game);
  const pepites = game.scouting.finds.filter((f) => f.kind === 'pepite');
  const useful = pepites.filter((f) => usefulPepite(game, f.player)).length;
  return (
    <div className="deleg-status">
      <p className="deleg-sub">
        <Icon name="users" /> Besoins de l’effectif
      </p>
      <ul className="need-grid">
        {needs.map((n) => (
          <li key={n.pos} className={n.short ? 'need is-short' : 'need'}>
            <PosBadge pos={n.pos} small />
            <strong className="need-count">
              {n.have}/{n.want}
            </strong>
            <Meter value={Math.min(n.have, n.want)} max={n.want} tone={n.have < n.want ? 'warn' : 'good'} size="thin" label={`${n.have} joueurs pour ${n.want}`} />
            <span className={n.young === 0 ? 'need-young is-none' : 'need-young'} title={`joueurs de ${YOUNG_AGE} ans ou moins`}>
              {n.young === 0 ? 'sans relève' : `${n.young} jeune${n.young > 1 ? 's' : ''}`}
            </span>
          </li>
        ))}
      </ul>
      <div className="deleg-tags">
        <Tag>{pepites.length} pépite{pepites.length > 1 ? 's' : ''} en rapport</Tag>
        {useful > 0 && <Tag tone="good">{useful} utile{useful > 1 ? 's' : ''}</Tag>}
      </div>
      <button type="button" className="btn btn-small" onClick={() => goSub('market', 'scout')}>
        Envoyer un scout (Marché › Scout)
      </button>
    </div>
  );
}
