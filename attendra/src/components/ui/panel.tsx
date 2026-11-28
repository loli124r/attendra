import { cn } from '@/lib/format';

export function Panel({ title, eyebrow, actions, children, className, bodyClassName, flush }: {
  title?: React.ReactNode;
  eyebrow?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  flush?: boolean;
}) {
  return (
    <section className={cn('panel overflow-hidden', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-0.5">{eyebrow}</p>}
            {title && <h2 className="truncate text-[14px] font-semibold text-ink">{title}</h2>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(!flush && 'p-4 sm:p-5', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.01em] text-ink sm:text-[26px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** A single bordered strip of KPIs separated by hairlines (editorial, not a card grid). */
export function StatStrip({ items, className }: { items: Array<{ label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: 'default' | 'success' | 'danger' | 'primary' }>; className?: string }) {
  return (
    <div className={cn('panel grid grid-cols-2 divide-line lg:grid-cols-4', 'divide-y lg:divide-y-0 [&>*:nth-child(odd)]:border-e [&>*]:border-line lg:[&>*:not(:last-child)]:border-e', className)}>
      {items.map((it, i) => (
        <div key={i} className="px-4 py-4 sm:px-5 sm:py-5">
          <p className="text-[12.5px] font-medium text-ink-muted">{it.label}</p>
          <p className={cn('num mt-2 text-[26px] font-semibold leading-none sm:text-[30px]',
            it.tone === 'success' && 'text-success', it.tone === 'danger' && 'text-danger', it.tone === 'primary' && 'text-primary')}>
            {it.value}
          </p>
          {it.hint && <p className="mt-2 text-xs text-ink-subtle">{it.hint}</p>}
        </div>
      ))}
    </div>
  );
}
