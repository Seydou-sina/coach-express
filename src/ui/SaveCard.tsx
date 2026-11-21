// Exporter la partie dans un fichier, ou reprendre une partie depuis un fichier.

import { useRef, useState, type ChangeEvent } from 'react';
import { SaveError } from '../core/saveFile';
import { useStore } from '../store';

/** Fait télécharger un texte au navigateur, sous le nom donné. */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Bouton d'import : ouvre le sélecteur de fichier et reprend la partie choisie. */
export function ImportButton({ label, onDone }: { label: string; onDone?: (message: string, ok: boolean) => void }) {
  const importSave = useStore((s) => s.importSave);
  const hasCareer = useStore((s) => (s.game?.userClubId ?? -1) >= 0);
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (hasCareer && !window.confirm(`Reprendre la partie du fichier « ${file.name} » ? Ta partie actuelle sera remplacée.`)) return;
    try {
      importSave(await file.text());
      onDone?.(`Partie reprise depuis « ${file.name} ».`, true);
    } catch (err) {
      onDone?.(err instanceof SaveError ? err.message : 'Ce fichier ne peut pas être lu. Choisis le fichier .json créé par le jeu.', false);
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

export function SaveCard() {
  const exportSave = useStore((s) => s.exportSave);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const onExport = (): void => {
    const { name, text } = exportSave();
    download(name, text);
    setMsg({ text: `Fichier « ${name} » enregistré dans ton dossier de téléchargements.`, ok: true });
  };

  return (
    <section className="card span-2">
      <h2>Sauvegarde</h2>
      <p className="muted">
        Ta partie est enregistrée automatiquement dans ce navigateur. Exporte-la dans un fichier pour la garder à l'abri, la reprendre sur un autre
        navigateur, ou la déposer dans le dossier <code>sauvegardes</code> du projet.
      </p>
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={onExport}>
          Exporter la sauvegarde
        </button>
        <ImportButton label="Reprendre une sauvegarde" onDone={(text, ok) => setMsg({ text, ok })} />
      </div>
      {msg && (
        <p className={msg.ok ? 'save-msg money-good' : 'save-msg money-bad'} role={msg.ok ? 'status' : 'alert'}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
