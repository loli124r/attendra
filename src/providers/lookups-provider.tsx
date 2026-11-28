'use client';

import { createContext, useContext, useMemo } from 'react';
import { collection, orderBy, query } from 'firebase/firestore';
import { fb } from '@/lib/firebase';
import { useLiveQuery } from '@/hooks/use-firestore';
import type { Department, Section, Stage, Subject } from '@/lib/types';
import { useAuth } from './auth-provider';
import { useI18n } from './i18n-provider';

interface Lookups {
  ready: boolean;
  departments: Department[];
  stages: Stage[];
  sections: Section[];
  subjects: Subject[];
  depName: (id?: string) => string;
  stageName: (id?: string) => string;
  sectionName: (id?: string) => string;
  subjectName: (id?: string) => string;
  byId: {
    departments: Map<string, Department>;
    stages: Map<string, Stage>;
    sections: Map<string, Section>;
    subjects: Map<string, Subject>;
  };
}

const Ctx = createContext<Lookups | null>(null);

/** Shared realtime reference data (small collections, readable by every signed-in user). */
export function LookupsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { pick } = useI18n();
  const on = !!user;
  const { db } = fb();
  const deps = useLiveQuery<Department>(on ? query(collection(db, 'departments'), orderBy('code')) : null, `deps:${on}`);
  const stages = useLiveQuery<Stage>(on ? query(collection(db, 'stages'), orderBy('level')) : null, `stages:${on}`);
  const sections = useLiveQuery<Section>(on ? query(collection(db, 'sections'), orderBy('name')) : null, `sections:${on}`);
  const subjects = useLiveQuery<Subject>(on ? query(collection(db, 'subjects'), orderBy('code')) : null, `subjects:${on}`);

  const value = useMemo<Lookups>(() => {
    const m = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
    const byId = { departments: m(deps.data), stages: m(stages.data), sections: m(sections.data), subjects: m(subjects.data) };
    return {
      ready: !deps.loading && !stages.loading && !sections.loading && !subjects.loading,
      departments: deps.data,
      stages: stages.data,
      sections: sections.data,
      subjects: subjects.data,
      byId,
      depName: (id) => { const d = id ? byId.departments.get(id) : undefined; return d ? pick(d.nameAr, d.nameEn) : '—'; },
      stageName: (id) => { const s = id ? byId.stages.get(id) : undefined; return s ? pick(s.nameAr, s.nameEn) : '—'; },
      sectionName: (id) => (id && byId.sections.get(id)?.name) || '—',
      subjectName: (id) => { const s = id ? byId.subjects.get(id) : undefined; return s ? pick(s.nameAr, s.nameEn) : '—'; },
    };
  }, [deps, stages, sections, subjects, pick]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLookups() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLookups outside provider');
  return c;
}
