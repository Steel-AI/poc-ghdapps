import { createContext, useContext } from 'react';
import type { HubData, Project, Recording, Task, Question } from './hub';
import type { Route } from './route';

export interface Hub {
  data?: HubData;
  error?: string;
  route: Route;
  go: (r: Route) => void;
  project: (id?: string) => Project | undefined;
  recording: (id?: string) => Recording | undefined;
  toast: string;
  busy: Set<string>;
  approveProject: (id: string) => Promise<void>;
  dismissProject: (id: string) => Promise<void>;
  reactivateProject: (id: string) => Promise<void>;
  toggleTask: (t: Task) => Promise<void>;
  answer: (q: Question, text: string) => Promise<void>;
  reopen: (q: Question) => Promise<void>;
  reload: () => void;
}

export const Ctx = createContext<Hub | null>(null);
export const useHub = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useHub outside provider');
  return v;
};
