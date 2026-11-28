import { cn } from '@/lib/format';

type Tone = 'neutral' | 'primary' | 'success' | 'danger' | 'warning' | 'violet';
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-muted border-line',
  primary: 'bg-primary/10 text-primary border-primary/20',
  success: 'bg-success/10 text-success border-success/20',
  danger: 'bg-danger/10 text-danger border-danger/20',
  warning: 'bg-warning/10 text-warning border-warning/25',
  violet: 'bg-violet/10 text-violet border-violet/20',
};

export function Badge({ tone = 'neutral', dot, className, children }: { tone?: Tone; dot?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] border px-1.5 py-0.5 text-[11.5px] font-medium leading-4', tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}
