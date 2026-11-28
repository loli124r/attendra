'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, homeFor } from '@/providers/auth-provider';
import { FullPageLoader } from '@/components/ui/states';

export default function Index() {
  const { loading, role, user } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading) router.replace(user ? homeFor(role) : '/login');
  }, [loading, role, user, router]);
  return <FullPageLoader />;
}
