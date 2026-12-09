import { createContext, useContext } from 'react';
import type {
  HubData, Project, Recording, Task, Question, Person, NewTask, PersonEdit, NewCommitment, Commitment, UPDATE_KINDS, DirectoryUser,
  EditKind, NewProject, PinTarget,
} from './hub';
import type { Route } from './route';

export interface Hub {
  data?: HubData;
  error?: string;
  route: Route;
  go: (r: Route) => void;
  project: (id?: string) => Project | undefined;
  recording: (id?: string) => Recording | undefined;
  person: (id?: string) => Person | undefined;
  me?: Person;
  toast: string;
  busy: Set<string>;
  approveProject: (id: string) => Promise<boolean>;
  dismissProject: (id: string) => Promise<boolean>;
  reactivateProject: (id: string) => Promise<boolean>;
  toggleTask: (t: Task) => Promise<boolean>;
  answer: (q: Question, text: string) => Promise<boolean>;
  reopen: (q: Question) => Promise<boolean>;
  addUpdate: (t: Task, text: string, kind: (typeof UPDATE_KINDS)[number]) => Promise<boolean>;
  newTask: (t: NewTask) => Promise<boolean>;
  editPerson: (p: Person, e: PersonEdit) => Promise<boolean>;
  addCommitment: (c: NewCommitment) => Promise<boolean>;
  setCommitment: (c: Commitment, status: 'open' | 'done' | 'dropped') => Promise<boolean>;
  addMember: (p: Person, projectId: string, role: string) => Promise<boolean>;
  removeMember: (id: string) => Promise<boolean>;
  linkEntra: (p: Person, u: DirectoryUser | null) => Promise<boolean>;
  confirmEntra: (p: Person) => Promise<boolean>;
  edit: (kind: EditKind, id: string, change: Record<string, unknown>) => Promise<boolean>;
  newProject: (p: NewProject) => Promise<string | null>;
  pin: (f: { name: string; itemId: string; path: string; webUrl: string; modified?: string }, to: PinTarget, suggested?: boolean) => Promise<boolean>;
  unpin: (id: string) => Promise<boolean>;
  reload: () => void;
}

export const Ctx = createContext<Hub | null>(null);
export const useHub = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useHub outside provider');
  return v;
};
