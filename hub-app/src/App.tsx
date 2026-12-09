import { useState } from 'react';
import { HubProvider } from './lib/store';
import { useHub } from './lib/context';
import { type View } from './lib/route';
import { Home } from './views/Home';
import { Projects } from './views/Projects';
import { ProjectDetail } from './views/ProjectDetail';
import { Tasks } from './views/Tasks';
import { Questions } from './views/Questions';
import { Insights } from './views/Insights';
import { Recordings, RecordingDetail } from './views/Recordings';
import { People, PersonDetail } from './views/People';
import { Agent } from './views/Agent';
import { EditText } from './components/Edit';

const NAV: { v: View; l: string }[] = [
  { v: 'home', l: 'Home' },
  { v: 'projects', l: 'Projects' },
  { v: 'tasks', l: 'Tasks' },
  { v: 'questions', l: 'Questions' },
  { v: 'insights', l: 'Insights' },
  { v: 'people', l: 'People' },
  { v: 'recordings', l: 'Recordings' },
  { v: 'agent', l: 'Agent' },
];
const TITLES: Record<View, string> = {
  home: 'Brain', projects: 'Projects', project: '', tasks: 'Tasks', questions: 'Questions',
  insights: 'Insights', recordings: 'Recordings', recording: '', people: 'People', person: '', agent: 'Agent',
};
const SEARCHABLE: View[] = ['projects', 'tasks', 'questions', 'insights', 'recordings', 'people'];

function Shell() {
  const { data, error, route, toast, project, recording, person, reload, go, edit } = useHub();
  const [queries, setQueries] = useState<Partial<Record<View, string>>>({});
  const section: View = route.view === 'project' ? 'projects' : route.view === 'recording' ? 'recordings' : route.view === 'person' ? 'people' : route.view;
  const q = queries[section] ?? '';
  const setQ = (v: string) => setQueries((s) => ({ ...s, [section]: v }));

  const counts: Partial<Record<View, number>> = data ? {
    projects: data.projects.filter((p) => p.status !== 'archived').length,
    tasks: data.tasks.filter((t) => t.status === 'open').length,
    questions: data.questions.filter((x) => x.status === 'open').length,
    insights: data.insights.length,
    recordings: data.recordings.length,
    people: data.people.filter((p) => !p.isMe).length,
  } : {};
  const title = route.view === 'project' ? project(route.id)?.name ?? 'Project'
    : route.view === 'recording' ? recording(route.id)?.title ?? 'Recording'
    : route.view === 'person' ? person(route.id)?.name ?? 'Person' : TITLES[route.view];

  let body = null;
  if (data) {
    switch (route.view) {
      case 'home': body = <Home />; break;
      case 'projects': body = <Projects q={q} />; break;
      case 'project': body = <ProjectDetail />; break;
      case 'tasks': body = <Tasks q={q} />; break;
      case 'questions': body = <Questions q={q} />; break;
      case 'insights': body = <Insights q={q} />; break;
      case 'recordings': body = <Recordings q={q} />; break;
      case 'recording': body = <RecordingDetail />; break;
      case 'people': body = <People q={q} />; break;
      case 'person': body = <PersonDetail />; break;
      case 'agent': body = <Agent />; break;
    }
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <aside className="rail">
        <div className="brand">
          <h1>GHD Enablement Hub</h1>
          <div className="sub">Projects, tasks and learning from recordings</div>
        </div>
        <nav className="nav" aria-label="Sections">
          {NAV.map((n) => (
            <button key={n.v} onClick={() => go({ view: n.v })} aria-current={section === n.v ? 'page' : undefined}>
              {n.l}{counts[n.v] !== undefined ? <span className="count">{counts[n.v]}</span> : null}
            </button>
          ))}
        </nav>
        <div className="foot">
          <div><span className={`status-dot ${data ? 'live' : ''}`} />{data ? <strong>Connected to Dataverse</strong> : 'Loading…'}</div>
          <div style={{ marginTop: 8 }}>Approve projects, answer questions, update and add tasks, and keep notes on people here.</div>
          {data ? <div style={{ marginTop: 8 }}><button className="expander" onClick={reload}>Refresh data</button></div> : null}
        </div>
      </aside>
      <main className="main" id="main" tabIndex={-1}>
        {error ? <div className="err">Could not load the hub: {error}{'\n'}<button className="btn" onClick={reload}>Try again</button></div> : null}
        <div className="topbar">
          <h2>
            {route.view === 'project' && project(route.id)
              ? <EditText label="Project name" value={project(route.id)!.name} required className="title-edit" onSave={(v) => edit('project', route.id!, { name: v })} />
              : route.view === 'person' && person(route.id)
                ? <EditText label="Name" value={person(route.id)!.name} required className="title-edit" onSave={(v) => edit('person', route.id!, { name: v })} />
                : title}
          </h2>
          {SEARCHABLE.includes(route.view) ? (
            <label className="search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${TITLES[route.view].toLowerCase()}…`} aria-label="Search"
                autoComplete="off" spellCheck={false} onKeyDown={(e) => { if (e.key === 'Escape') setQ(''); }} />
            </label>
          ) : null}
        </div>
        {!data && !error ? <Skeleton view={route.view} /> : body}
      </main>
      <div className={`toast ${toast ? 'show' : ''} ${/^could not|^couldn't|failed/i.test(toast) ? 'bad' : 'good'}`} role="status" aria-live="polite">
        <i aria-hidden="true" />{toast}
      </div>
    </div>
  );
}

// Placeholder blocks shaped like the screen that's loading, so nothing jumps when the data lands.
function Skeleton({ view }: { view: View }) {
  const cards = view === 'people' || view === 'projects';
  return (
    <div className="skeleton" aria-busy="true" aria-label="Loading the hub…">
      {view === 'home' ? <div className="stats six">{Array.from({ length: 6 }, (_, i) => <div key={i} className="stat sk" />)}</div> : null}
      <div className="sk-bar" style={{ width: '46%' }} />
      {cards
        ? <div className={view === 'people' ? 'people-grid' : 'proj-grid'}>{Array.from({ length: 9 }, (_, i) => <div key={i} className="sk-card" />)}</div>
        : Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="sk-row"><div className="sk-bar" style={{ width: `${72 - i * 7}%` }} /><div className="sk-bar sm" style={{ width: '38%' }} /></div>
        ))}
    </div>
  );
}

export default function App() {
  return <HubProvider><Shell /></HubProvider>;
}



