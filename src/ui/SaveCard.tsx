// Exporter la partie dans un fichier, ou reprendre une partie depuis un fichier.

import { useRef, useState, type ChangeEvent } from 'react';
import { SaveError } from '../core/saveFile';
import { useStore } from '../store';
import { download } from './download';
import { Head, Info, Note } from './ds';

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
      await importSave(await file.text());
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

/** Ouvre un fichier de match rejouable et le montre à l'écran. */
export function OpenMatchButton({ label, onError }: { label: string; onError?: (message: string) => void }) {
  const openReplay = useStore((s) => s.openReplay);
  const input = useRef<HTMLInputElement>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      // Le lecteur de fichiers de match n'est téléchargé que si on en ouvre un.
      const { parseMatchFile } = await import('./replay');
      openReplay(parseMatchFile(await file.text()));
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Ce fichier ne peut pas être lu.');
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
    <section className="card ds-section">
      <Head title="Sauvegarde" />
      <Note tone="good" icon="check">
        Enregistrée automatiquement dans ce navigateur.
      </Note>
      <div className="ds-pc-actions">
        <button type="button" className="btn btn-primary" onClick={onExport}>
          Exporter la sauvegarde
        </button>
        <ImportButton label="Reprendre une sauvegarde" onDone={(text, ok) => setMsg({ text, ok })} />
        <OpenMatchButton label="Revoir un match exporté" onError={(text) => setMsg({ text, ok: false })} />
      </div>
      {msg && (
        <div role={msg.ok ? 'status' : 'alert'}>
          <Note tone={msg.ok ? 'good' : 'bad'} icon={msg.ok ? 'check' : 'alert'}>
            {msg.text}
          </Note>
        </div>
      )}
      <Info label="Pourquoi exporter ?">
        <p>
          Pour garder ta partie à l'abri, la reprendre sur un autre appareil, ou la déposer dans le dossier <code>sauvegardes</code> du projet.
        </p>
      </Info>
    </section>
  );
}
