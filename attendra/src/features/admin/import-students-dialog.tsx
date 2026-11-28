'use client';

import { useRef, useState } from 'react';
import { FileUp, Download, CheckCircle2, XCircle } from 'lucide-react';
import { api, errorReason, type ImportResult, type ImportRow } from '@/lib/api';
import { downloadImportTemplate, downloadWorkbook, readSheet } from '@/lib/excel';
import { useI18n } from '@/providers/i18n-provider';
import { useToast } from '@/providers/toast-provider';
import { useErrorText } from '@/hooks/use-error-text';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Table, THead, Th, Td, Tr } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const CHUNK = 25; // keeps each server request short (free hosting time limits)

export function ImportStudentsDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const errText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);

  function reset() {
    setRows([]);
    setFileName('');
    setResult(null);
    setProgress(0);
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    reset();
    try {
      const raw = await readSheet(f);
      const parsed: ImportRow[] = raw.map((r) => ({
        row: Number(r.__row),
        universityId: r.universityid || r['الرقمالجامعي'] || '',
        fullName: r.fullname || r.name || r['الاسم'] || '',
        email: r.email || undefined,
        phone: r.phone || undefined,
        departmentCode: r.departmentcode || r.department || r['القسم'] || '',
        stageLevel: Number(r.stagelevel || r.stage || r['المرحلة'] || 0),
        sectionName: r.sectionname || r.section || r['الشعبة'] || '',
      }));
      setRows(parsed);
      setFileName(f.name);
      if (!parsed.length) toast('error', t('import.noRows'));
    } catch {
      toast('error', t('import.readFailed'));
    }
  }

  async function run() {
    setBusy(true);
    const all: ImportResult = { created: 0, failed: 0, results: [] };
    try {
      for (let i = 0; i < rows.length; i += CHUNK) {
        const res = await api.importStudents({ rows: rows.slice(i, i + CHUNK) });
        all.created += res.created;
        all.failed += res.failed;
        all.results.push(...res.results);
        setProgress(Math.min(rows.length, i + CHUNK));
      }
      setResult(all);
      onDone();
      toast(all.failed ? 'info' : 'success', t('import.finished', { created: all.created, failed: all.failed }));
    } catch (err) {
      toast('error', errText(errorReason(err)));
      if (all.results.length) setResult(all);
    } finally {
      setBusy(false);
    }
  }

  async function downloadCredentials() {
    if (!result) return;
    await downloadWorkbook(`attendra-credentials-${Date.now()}`, [{
      name: 'Credentials',
      title: t('import.credentialsTitle'),
      rtl: locale === 'ar',
      meta: [[t('import.confidential'), t('import.confidentialBody')]],
      columns: [
        { header: t('common.universityId'), key: 'id', width: 16 },
        { header: t('common.fullName'), key: 'name', width: 32 },
        { header: t('login.password'), key: 'pw', width: 16 },
        { header: t('common.status'), key: 'status', width: 26 },
      ],
      rows: result.results.map((r) => ({ id: r.universityId, name: r.fullName, pw: r.password || '', status: r.ok ? t('import.ok') : errText(r.error || 'unknown_error') })),
    }]);
  }

  return (
    <Dialog open={open} onClose={() => { if (!busy) { reset(); onClose(); } }} title={t('import.title')} description={t('import.body')} size="xl"
      footer={result ? (
        <>
          <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={downloadCredentials}>{t('import.downloadCredentials')}</Button>
          <Button onClick={() => { reset(); onClose(); }}>{t('common.done')}</Button>
        </>
      ) : (
        <>
          <Button variant="ghost" onClick={() => { reset(); onClose(); }} disabled={busy}>{t('common.cancel')}</Button>
          <Button loading={busy} disabled={!rows.length} onClick={run}>{busy ? `${progress}/${rows.length}` : t('import.run', { n: rows.length })}</Button>
        </>
      )}>
      {!result && (
        <div className="space-y-4">
          <button onClick={() => input.current?.click()}
            className="flex w-full flex-col items-center justify-center rounded-lg border border-dashed border-line-strong bg-surface-2/40 px-6 py-10 text-center transition-colors duration-200 hover:border-primary hover:bg-primary/5">
            <FileUp className="mb-3 h-6 w-6 text-primary" />
            <p className="text-sm font-medium text-ink">{fileName || t('import.choose')}</p>
            <p className="mt-1 text-xs text-ink-subtle">{rows.length ? t('import.rowsFound', { n: rows.length }) : t('import.formats')}</p>
          </button>
          <input ref={input} type="file" accept=".xlsx" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
          <div className="flex items-center justify-between rounded-md border border-line px-4 py-3 text-[13px]">
            <span className="text-ink-muted">{t('import.columns')}</span>
            <Button variant="ghost" size="sm" icon={<Download className="h-4 w-4" />} onClick={downloadImportTemplate}>{t('import.template')}</Button>
          </div>
          {rows.length > 0 && (
            <div className="max-h-64 overflow-auto rounded-md border border-line">
              <Table>
                <THead><tr><Th>#</Th><Th>{t('common.universityId')}</Th><Th>{t('common.fullName')}</Th><Th>{t('common.department')}</Th><Th>{t('common.stage')}</Th><Th>{t('common.section')}</Th></tr></THead>
                <tbody>
                  {rows.slice(0, 50).map((r) => (
                    <Tr key={r.row}><Td className="num text-ink-subtle">{r.row}</Td><Td className="num">{r.universityId}</Td><Td>{r.fullName}</Td><Td>{r.departmentCode}</Td><Td className="num">{r.stageLevel}</Td><Td>{r.sectionName}</Td></Tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </div>
      )}
      {result && (
        <div className="space-y-4">
          <div className="flex gap-3">
            <Badge tone="success">{t('import.createdN', { n: result.created })}</Badge>
            {result.failed > 0 && <Badge tone="danger">{t('import.failedN', { n: result.failed })}</Badge>}
          </div>
          <p className="text-[13px] text-ink-muted">{t('import.credentialsNote')}</p>
          <div className="max-h-80 overflow-auto rounded-md border border-line">
            <Table>
              <THead><tr><Th>#</Th><Th>{t('common.universityId')}</Th><Th>{t('common.fullName')}</Th><Th>{t('common.status')}</Th></tr></THead>
              <tbody>
                {result.results.map((r) => (
                  <Tr key={r.row}>
                    <Td className="num text-ink-subtle">{r.row}</Td>
                    <Td className="num">{r.universityId}</Td>
                    <Td>{r.fullName}</Td>
                    <Td>
                      {r.ok ? <span className="inline-flex items-center gap-1.5 text-success"><CheckCircle2 className="h-4 w-4" />{t('import.ok')}</span>
                        : <span className="inline-flex items-center gap-1.5 text-danger"><XCircle className="h-4 w-4" />{errText(r.error || 'unknown_error')}</span>}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
        </div>
      )}
    </Dialog>
  );
}
