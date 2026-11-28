'use client';

import { I18nProvider } from '@/providers/i18n-provider';
import { ThemeProvider } from '@/providers/theme-provider';
import { AuthProvider } from '@/providers/auth-provider';
import { ToastProvider } from '@/providers/toast-provider';
import { LookupsProvider } from '@/providers/lookups-provider';
import { ConfirmProvider } from '@/components/ui/dialog';
import { firebaseConfigured } from '@/lib/firebase';
import { SetupRequired } from '@/components/shared/setup-required';

export function Providers({ children }: { children: React.ReactNode }) {
  if (!firebaseConfigured) return <SetupRequired />;
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <AuthProvider>
            <LookupsProvider>
              <ConfirmProvider>{children}</ConfirmProvider>
            </LookupsProvider>
          </AuthProvider>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
