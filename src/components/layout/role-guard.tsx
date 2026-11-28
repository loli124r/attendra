'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, homeFor } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { FullPageLoader, ErrorState } from '@/components/ui/states';
import { Button } from '@/components/ui/button';
import { roleAllowed } from './nav';

export function RoleGuard({ children }: { children: React.ReactNode }) {
  const { user, role, loading, profile, signOut } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const { t } = useI18n();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (role && !roleAllowed(path, role)) router.replace(homeFor(role));
  }, [loading, user, role, path, router]);

  if (loading || !user) return <FullPageLoader />;
  if (!role || profile?.active === false) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <ErrorState
          title={t('auth.noRoleTitle')}
          body={t('auth.noRoleBody')}
          action={<Button variant="outline" onClick={() => signOut()}>{t('auth.signOut')}</Button>}
        />
      </div>
    );
  }
  if (!roleAllowed(path, role)) return <FullPageLoader />;
  return <>{children}</>;
}
