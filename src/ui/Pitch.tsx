// Le terrain du match, dans la vue choisie par le joueur : 2D vue du dessus, ou 3D (caméra de télévision ou vue large).
// La vue 3D (et three.js) n'est téléchargée que si on la demande ; en attendant, ou si elle ne peut pas s'afficher,
// le terrain 2D la remplace. Les deux vues partagent le même terrain : changer de vue ne fait pas repartir le jeu.

import { Component, lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import type { PitchView } from '../store';
import { Pitch2D } from './Pitch2D';
import type { PitchProps, Sim } from './pitchSim';

const Pitch3D = lazy(() => import('./Pitch3D'));

/** Si la vue 3D n'a pas pu être chargée (hors connexion avant de l'avoir vue une fois), on prévient et on montre autre chose. */
class Guard extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onError();
  }
  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function Pitch({ view, ...props }: PitchProps & { view: PitchView }) {
  const simRef = useRef<Sim | null>(null);
  const [broken, setBroken] = useState(false);
  const flat = <Pitch2D {...props} simRef={simRef} />;
  if (view === '2d') return flat;
  if (broken) {
    return (
      <>
        {flat}
        <p className="pitch-note" role="status">
          La vue 3D ne peut pas s'afficher sur cet appareil : le match continue en 2D.
        </p>
      </>
    );
  }
  return (
    <Guard onError={() => setBroken(true)}>
      <Suspense fallback={flat}>
        <Pitch3D {...props} simRef={simRef} wide={view === '3d-wide'} onFail={() => setBroken(true)} />
      </Suspense>
    </Guard>
  );
}
