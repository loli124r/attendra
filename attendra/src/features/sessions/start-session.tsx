'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Play } from 'lucide-react';
import { api, errorReason } from '@/lib/api';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useLookups } from '@/providers/lookups-provider';
import { useToast } from '@/providers/toast-provider';
import { useErrorText } from '@/hooks/use-error-text';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { cn } from '@/lib/format';

function Step({ n, label, done, children }: { n: number; label: string; done: boolean; children: React.ReactNode }) {
return (
  <div className="grid grid-cols-[28px_1fr] gap-3">
    <span className={cn('num mt-7 flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors duration-200',
      done ? 'border-primary bg-primary text-white' : 'border-line-strong text-ink-subtle')}>{n}</span>
    <Field label={label}>{() => children}</Field>
  </div>
);
}

/** Doctor workflow: department → stage → subject → section → start. Only assigned subjects appear. */
export function StartSessionForm({ disabled }: { disabled?: boolean }) {
  const { t, pick } = useI18n();
  const { user } = useAuth();
  const { subjects, departments, stages, sections } = useLookups();
  const toast = useToast();
  const errText = useErrorText();
  const router = useRouter();
  const [depId, setDepId] = useState('');
  const [stageId, setStageId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [duration, setDuration] = useState(15);
  const [rotation, setRotation] = useState(20);
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);

  const mine = useMemo(() => subjects.filter((s) => s.doctorIds.includes(user!.uid)), [subjects, user]);
  const depOpts = departments.filter((d) => mine.some((s) => s.departmentId === d.id));
  const stageOpts = stages.filter((s) => s.departmentId === depId && mine.some((x) => x.stageId === s.id));
  const subjectOpts = mine.filter((s) => s.stageId === stageId);
  const subject = mine.find((s) => s.id === subjectId);
  const sectionOpts = sections.filter((s) => subject?.sectionIds.includes(s.id));

  // Auto-select when there is exactly one option.
  const one = (xs: Array<{ id: string }>) => (xs.length === 1 ? xs[0].id : '');
  useEffect(() => { if (!depId && one(depOpts)) setDepId(one(depOpts)); }, [depId, depOpts]);
  useEffect(() => { if (depId && !stageId && one(stageOpts)) setStageId(one(stageOpts)); }, [depId, stageId, stageOpts]);
  useEffect(() => { if (stageId && !subjectId && one(subjectOpts)) setSubjectId(one(subjectOpts)); }, [stageId, subjectId, subjectOpts]);
  useEffect(() => { if (subjectId && !sectionId && one(sectionOpts)) setSectionId(one(sectionOpts)); }, [subjectId, sectionId, sectionOpts]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!subjectId || !sectionId) return;
    setBusy(true);
    try {
      const { sessionId } = await api.startSession({ subjectId, sectionId, durationMinutes: duration, rotationSeconds: rotation, topic: topic.trim() || undefined });
      toast('success', t('session.started'));
      window.open(`/present/${sessionId}`, '_blank', 'noopener');
      router.push(`/doctor/sessions/${sessionId}`);
    } catch (err) {
      toast('error', errText(errorReason(err)));
    } finally {
      setBusy(false);
    }
  }

  if (!mine.length) return <p className="py-6 text-center text-[13px] text-ink-subtle">{t('doctor.noSubjects')}</p>;

  return (
    <form onSubmit={start} className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Step n={1} label={t('common.department')} done={!!depId}>
          <Select value={depId} onChange={(e) => { setDepId(e.target.value); setStageId(''); setSubjectId(''); setSectionId(''); }}>
            <option value="">{t('common.select')}</option>
            {depOpts.map((d) => <option key={d.id} value={d.id}>{pick(d.nameAr, d.nameEn)}</option>)}
          </Select>
        </Step>
        <Step n={2} label={t('common.stage')} done={!!stageId}>
          <Select value={stageId} disabled={!depId} onChange={(e) => { setStageId(e.target.value); setSubjectId(''); setSectionId(''); }}>
            <option value="">{t('common.select')}</option>
            {stageOpts.map((s) => <option key={s.id} value={s.id}>{pick(s.nameAr, s.nameEn)}</option>)}
          </Select>
        </Step>
        <Step n={3} label={t('common.subject')} done={!!subjectId}>
          <Select value={subjectId} disabled={!stageId} onChange={(e) => { setSubjectId(e.target.value); setSectionId(''); }}>
            <option value="">{t('common.select')}</option>
            {subjectOpts.map((s) => <option key={s.id} value={s.id}>{s.code} — {pick(s.nameAr, s.nameEn)}</option>)}
          </Select>
        </Step>
        <Step n={4} label={t('common.section')} done={!!sectionId}>
          <Select value={sectionId} disabled={!subjectId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">{t('common.select')}</option>
            {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Step>
      </div>
      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-[1fr_140px_140px] sm:ps-10">
        <Field label={t('session.topic')} hint={t('common.optional')}>{(id) => <Input id={id} value={topic} maxLength={140} onChange={(e) => setTopic(e.target.value)} />}</Field>
        <Field label={t('session.duration')}>
          {(id) => (
            <Select id={id} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              {[5, 10, 15, 20, 30, 45, 60, 90].map((m) => <option key={m} value={m}>{t('common.minutesN', { n: m })}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t('session.rotation')}>
          {(id) => (
            <Select id={id} value={rotation} onChange={(e) => setRotation(Number(e.target.value))}>
              {[10, 15, 20, 30, 45, 60].map((s) => <option key={s} value={s}>{t('common.secondsN', { n: s })}</option>)}
            </Select>
          )}
        </Field>
      </div>
      <div className="flex items-center justify-end gap-3 sm:ps-10">
        {disabled && <p className="text-[13px] text-warning">{t('session.closeActiveFirst')}</p>}
        <Button type="submit" size="lg" loading={busy} disabled={disabled || !sectionId} icon={<Play className="h-4 w-4" />}>{t('session.start')}</Button>
      </div>
    </form>
  );
}
