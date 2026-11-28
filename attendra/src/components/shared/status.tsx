'use client';

import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/providers/i18n-provider';
import type { AttendanceStatus, SessionStatus } from '@/lib/types';

export function AttendanceBadge({ status }: { status: AttendanceStatus }) {
  const { t } = useI18n();
  const tone = status === 'present' ? 'success' : status === 'absent' ? 'danger' : 'warning';
  return <Badge tone={tone} dot>{t(`status.${status}`)}</Badge>;
}

export function SessionBadge({ status }: { status: SessionStatus }) {
  const { t } = useI18n();
  return status === 'active' ? (
    <Badge tone="primary"><span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-current" />{t('session.live')}</Badge>
  ) : (
    <Badge tone="neutral">{t('session.closed')}</Badge>
  );
}

export function MethodLabel({ method }: { method: 'qr' | 'manual' | 'auto' }) {
  const { t } = useI18n();
  return <span className="text-xs text-ink-subtle">{t(`method.${method}`)}</span>;
}
