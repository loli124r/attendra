'use client';

import { useParams } from 'next/navigation';
import { RoleGuard } from '@/components/layout/role-guard';
import { QrPresentation } from '@/features/sessions/qr-presentation';

export default function PresentPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGuard>
      <QrPresentation sessionId={id} />
    </RoleGuard>
  );
}
