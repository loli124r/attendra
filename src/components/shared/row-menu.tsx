'use client';

import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/format';

export interface MenuAction { label: string; onClick: () => void; danger?: boolean; icon?: React.ReactNode; hidden?: boolean }

export function RowMenu({ actions, label = 'Actions' }: { actions: MenuAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative inline-block">
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={label}
        className="rounded-md p-1.5 text-ink-subtle transition-colors duration-200 hover:bg-surface-2 hover:text-ink">
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="absolute end-0 z-20 mt-1 min-w-[190px] animate-pop rounded-lg border border-line bg-surface p-1 shadow-pop">
          {actions.filter((a) => !a.hidden).map((a, i) => (
            <button key={i} role="menuitem" onClick={() => { setOpen(false); a.onClick(); }}
              className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-[13px] transition-colors duration-200',
                a.danger ? 'text-danger hover:bg-danger/10' : 'text-ink hover:bg-surface-2')}>
              {a.icon}{a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
