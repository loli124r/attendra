'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogOut, Menu, Moon, Sun, X, Languages } from 'lucide-react';
import { useAuth } from '@/providers/auth-provider';
import { useI18n } from '@/providers/i18n-provider';
import { useTheme } from '@/providers/theme-provider';
import { cn, initials } from '@/lib/format';
import { env } from '@/lib/env';
import { Wordmark } from '@/components/shared/logo';
import { ACCOUNT_NAV, NAV, type NavItem } from './nav';

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const path = usePathname();
  const { t } = useI18n();
  const active = item.exact ? path === item.href : path === item.href || path.startsWith(item.href + '/');
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors duration-200',
        active ? 'bg-white/[0.08] text-white' : 'text-white/60 hover:bg-white/[0.04] hover:text-white/90',
      )}
    >
      {active && <span className="absolute inset-y-1.5 start-0 w-[3px] rounded-full bg-primary" />}
      <Icon className={cn('h-[17px] w-[17px] shrink-0', active ? 'text-primary' : 'text-white/45 group-hover:text-white/70')} strokeWidth={1.8} />
      {t(item.label)}
    </Link>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { role, profile, user, signOut } = useAuth();
  const { t, locale } = useI18n();
  const router = useRouter();
  if (!role) return null;
  const name = profile?.displayName || user?.displayName || user?.email || '';
  return (
    <div className="grid-paper flex h-full flex-col bg-navy text-white">
      <div className="flex h-16 items-center px-5">
        <Wordmark light />
      </div>
      <div className="mx-5 mb-4 border-b border-white/[0.07] pb-4">
        <p className="text-[11px] font-medium text-white/40">{env.universityName[locale]}</p>
        <p className="mt-0.5 text-[12px] text-white/60">{t('brand.tagline')}</p>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4" aria-label="Main">
        {NAV[role].map((g, i) => (
          <div key={i}>
            {g.label && <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/30">{t(g.label)}</p>}
            <div className="space-y-0.5">
              {g.items.map((it) => <NavLink key={it.href} item={it} onNavigate={onNavigate} />)}
            </div>
          </div>
        ))}
        <div>
          <p className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/30">{t('nav.group.account')}</p>
          <div className="space-y-0.5">{ACCOUNT_NAV.map((it) => <NavLink key={it.href} item={it} onNavigate={onNavigate} />)}</div>
        </div>
      </nav>
      <div className="border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-md px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-white/10 text-[12px] font-semibold">{initials(name || '?')}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{name}</p>
            <p className="text-[11.5px] text-white/45">{t(`role.${role}`)}</p>
          </div>
          <button
            onClick={async () => { await signOut(); router.replace('/login'); }}
            className="rounded-md p-1.5 text-white/50 transition-colors duration-200 hover:bg-white/10 hover:text-white"
            aria-label={t('auth.signOut')}
            title={t('auth.signOut')}
          >
            <LogOut className="flip-rtl h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function TopbarControls() {
  const { t, locale, setLocale } = useI18n();
  const { resolved, setTheme } = useTheme();
  return (
    <div className="flex items-center gap-1">
      <button
        onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-ink-muted transition-colors duration-200 hover:bg-surface-2 hover:text-ink"
        aria-label={t('settings.language')}
      >
        <Languages className="h-4 w-4" />
        {locale === 'ar' ? 'English' : 'العربية'}
      </button>
      <button
        onClick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition-colors duration-200 hover:bg-surface-2 hover:text-ink"
        aria-label={t('settings.theme')}
      >
        {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const { t } = useI18n();
  useEffect(() => setOpen(false), [path]);

  return (
    <div className="min-h-screen lg:ps-[260px]">
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-[260px] lg:block">
        <SidebarContent />
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-navy/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 start-0 w-[280px] max-w-[85vw] animate-slide-in shadow-pop">
            <SidebarContent onNavigate={() => setOpen(false)} />
            <button onClick={() => setOpen(false)} className="absolute end-3 top-4 rounded-md p-1.5 text-white/70 hover:bg-white/10" aria-label={t('common.close')}>
              <X className="h-5 w-5" />
            </button>
          </aside>
        </div>
      )}

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:px-10">
        <div className="flex items-center gap-2">
          <button onClick={() => setOpen(true)} className="-ms-1.5 rounded-md p-1.5 text-ink-muted hover:bg-surface-2 lg:hidden" aria-label={t('common.menu')}>
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-[13px] font-bold tracking-[0.18em] text-ink lg:hidden">ATTENDRA</span>
        </div>
        <TopbarControls />
      </header>

      <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">{children}</main>
    </div>
  );
}
