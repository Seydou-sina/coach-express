// Installer le jeu sur l'écran d'accueil (téléphone) ou comme une application (ordinateur).

import { useState } from 'react';
import { install, isInstalled, isIos, useCanInstall } from './install';
import { Head, Note, Tag } from './ds';

/** Petit bouton, visible seulement quand le navigateur propose l'installation. */
export function InstallButton({ className = 'btn btn-small' }: { className?: string }) {
  const can = useCanInstall();
  if (!can || isInstalled()) return null;
  return (
    <button type="button" className={className} onClick={() => void install()}>
      Installer le jeu
    </button>
  );
}

/** Explique comment installer le jeu, selon l'appareil. */
export function InstallCard() {
  const can = useCanInstall();
  const [done, setDone] = useState(false);
  const installed = isInstalled();
  return (
    <section className="card ds-section">
      <Head title="Installer le jeu" />
      {installed || done ? (
        <Note tone="good" icon="check">
          Le jeu est installé : lance-le depuis son icône, même sans connexion.
        </Note>
      ) : (
        <>
          <p className="ds-tags">
            <Tag>une icône sur l’écran d’accueil</Tag>
            <Tag>en plein écran</Tag>
            <Tag tone="good">même sans connexion</Tag>
          </p>
          {can ? (
            <div className="actions">
              <button type="button" className="btn btn-primary" onClick={() => void install().then(setDone)}>
                Installer le jeu
              </button>
            </div>
          ) : isIos() ? (
            <ol className="steps">
              <li>Ouvre le jeu dans Safari.</li>
              <li>Touche le bouton Partager (le carré avec une flèche vers le haut).</li>
              <li>Choisis « Sur l'écran d'accueil », puis « Ajouter ».</li>
            </ol>
          ) : (
            <ol className="steps">
              <li>Ouvre le menu du navigateur (⋮ ou …).</li>
              <li>Choisis « Installer l'application » ou « Ajouter à l'écran d'accueil ».</li>
            </ol>
          )}
          {isIos() && (
            <p className="install-text">
              Sur iPhone et iPad, l'application installée a sa propre sauvegarde : exporte d'abord ta partie ci-dessus, puis reprends-la dans
              l'application.
            </p>
          )}
        </>
      )}
    </section>
  );
}
