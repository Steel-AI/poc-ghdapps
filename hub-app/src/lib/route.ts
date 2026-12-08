export type View = 'home' | 'projects' | 'project' | 'tasks' | 'questions' | 'insights' | 'recordings' | 'recording' | 'people' | 'person' | 'agent';
export interface Route { view: View; id?: string; tab?: string }

const VIEWS: View[] = ['home', 'projects', 'project', 'tasks', 'questions', 'insights', 'recordings', 'recording', 'people', 'person', 'agent'];

export function parseHash(): Route {
  const [view, id, tab] = window.location.hash.replace(/^#\/?/, '').split('/');
  return VIEWS.includes(view as View) ? { view: view as View, id: id || undefined, tab: tab || undefined } : { view: 'home' };
}
export function href(r: Route) {
  return '#/' + [r.view, r.id, r.tab].filter(Boolean).join('/');
}
