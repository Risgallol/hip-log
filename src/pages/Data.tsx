import { useEffect, useState } from 'react';
import { db } from '../db/db';
import { download, exportEntriesCSV, exportJSON, importJSON, todayISO } from '../lib/data';

export function DataPage() {
  const [msg, setMsg] = useState('');
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null));
  }, []);

  async function onImport(file: File) {
    if (!confirm('Replace ALL data in this app with the contents of this file?')) return;
    try {
      await importJSON(db, await file.text());
      setMsg('Imported.');
    } catch (e) {
      setMsg(`Import failed: ${(e as Error).message}`);
    }
  }

  return (
    <div className="page">
      <section className="card stack">
        <h3>Backup</h3>
        <p className="small muted">
          Your data lives only on this device. Export a backup now and then. It's also how you'd move to another device.
        </p>
        <button className="primary" onClick={async () => download(`hip-log-${todayISO()}.json`, await exportJSON(db), 'application/json')}>
          Export backup (JSON)
        </button>
        <label className="button">
          Import backup…
          <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </label>
        {msg && <div className="small">{msg}</div>}
      </section>
      <section className="card stack">
        <h3>Analysis</h3>
        <p className="small muted">One row per logged exercise, with parsed numbers and the raw text. Ready for pandas.</p>
        <button onClick={async () => download(`hip-log-entries-${todayISO()}.csv`, await exportEntriesCSV(db), 'text/csv')}>Export entries (CSV)</button>
      </section>
      <section className="card stack">
        <h3>App version</h3>
        <p className="small muted">Built {__BUILD_ID__}. The app checks for updates each time you open it and reloads itself when one is ready.</p>
        <button
          onClick={async () => {
            const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
            await Promise.all(regs.map((r) => r.update().catch(() => {})));
            location.reload();
          }}
        >
          Check for update now
        </button>
      </section>
      <section className="card stack">
        <h3>Storage</h3>
        <p className="small muted">
          {persisted === true
            ? 'The browser has marked this storage as persistent, so it won’t be cleared automatically.'
            : 'Storage is not marked persistent yet. Installing the app to your home screen helps (Safari can otherwise clear site data after 7 days without a visit).'}
        </p>
        {persisted === false && (
          <button onClick={async () => setPersisted((await navigator.storage.persist?.()) ?? false)}>Request persistent storage</button>
        )}
      </section>
    </div>
  );
}
