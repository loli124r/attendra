'use client';
import { PageHeader } from '@/components/ui/panel';
import { SessionsTable } from '@/features/sessions/sessions-table';
import { useI18n } from '@/providers/i18n-provider';
export default function Page() {
  const { t } = useI18n();
  return (<><PageHeader eyebrow={t('nav.group.attendance')} title={t('session.title')} description={t('session.adminDescription')} /><SessionsTable scope="admin" title={t('session.all')} /></>);
}
