import { useState } from 'react';
import { SessionsPage } from './pages/Sessions';
import { SessionEditor } from './pages/SessionEditor';
import { LibraryPage } from './pages/Library';
import { ProgressPage } from './pages/Progress';
import { RunPage } from './pages/Run';
import { DataPage } from './pages/Data';

type Tab = 'log' | 'library' | 'progress' | 'run' | 'data';
const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'log', label: 'Log', icon: '✎' },
  { id: 'progress', label: 'Progress', icon: '↗' },
  { id: 'library', label: 'Library', icon: '☰' },
  { id: 'run', label: 'Run', icon: '⏱' },
  { id: 'data', label: 'Data', icon: '⇅' },
];

// Plain state instead of a router: five screens and no deep links needed.
export default function App() {
  const [tab, setTab] = useState<Tab>('log');
  const [sessionId, setSessionId] = useState<number>();
  const [exerciseId, setExerciseId] = useState<number>();

  const openSession = (id: number) => {
    setSessionId(id);
    setTab('log');
  };

  return (
    <div className="app">
      <header className="top">
        <h1>Hip log</h1>
      </header>
      <main>
        {tab === 'log' && (sessionId ? <SessionEditor sessionId={sessionId} onBack={() => setSessionId(undefined)} /> : <SessionsPage onOpen={openSession} />)}
        {tab === 'library' && (
          <LibraryPage
            onProgress={(id) => {
              setExerciseId(id);
              setTab('progress');
            }}
          />
        )}
        {tab === 'progress' && <ProgressPage exerciseId={exerciseId} onSelect={setExerciseId} />}
        {tab === 'run' && <RunPage onOpenSession={openSession} />}
        {tab === 'data' && <DataPage />}
      </main>
      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? 'on' : ''}
            onClick={() => {
              if (t.id === 'log' && tab === 'log') setSessionId(undefined);
              setTab(t.id);
            }}
          >
            <span aria-hidden>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
