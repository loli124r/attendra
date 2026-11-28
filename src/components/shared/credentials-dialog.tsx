'use client';

import { useState } from 'react';
import { Copy, Check, KeyRound } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/providers/i18n-provider';

export function CredentialsDialog({ data, onClose }: { data: { name: string; login: string; password: string } | null; onClose: () => void }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  if (!data) return null;
  const text = `${data.name}\n${t('login.identifier')}: ${data.login}\n${t('login.password')}: ${data.password}`;
  return (
    <Dialog open onClose={onClose} title={t('creds.title')} description={t('creds.body')} size="sm"
      footer={<Button onClick={onClose}>{t('common.done')}</Button>}>
      <div className="rounded-lg border border-line bg-surface-2/60">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[13px] font-medium text-ink">
          <KeyRound className="h-4 w-4 text-primary" /> {data.name}
        </div>
        <dl className="space-y-2 px-4 py-3 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-ink-muted">{t('login.identifier')}</dt><dd className="num text-ink" dir="ltr">{data.login}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-ink-muted">{t('login.password')}</dt><dd className="num font-semibold text-ink" dir="ltr">{data.password}</dd></div>
        </dl>
      </div>
      <Button variant="outline" size="sm" className="mt-3" icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? t('common.copied') : t('common.copy')}
      </Button>
    </Dialog>
  );
}
