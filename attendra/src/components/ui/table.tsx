import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/format';
import { Button } from './button';

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse text-sm', className)}>{children}</table>
    </div>
  );
}
export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-surface-2/60 text-[12px] font-medium text-ink-muted">{children}</thead>;
}
export function Th({ children, className }: { children?: React.ReactNode; className?: string }) {
  return <th className={cn('whitespace-nowrap border-b border-line px-4 py-2.5 text-start font-medium', className)}>{children}</th>;
}
export function Td({ children, className, colSpan }: { children?: React.ReactNode; className?: string; colSpan?: number }) {
  return <td colSpan={colSpan} className={cn('border-b border-line px-4 py-3 align-middle text-ink', className)}>{children}</td>;
}
export function Tr({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return <tr onClick={onClick} className={cn('transition-colors duration-200 hover:bg-surface-2/50 [&:last-child>td]:border-b-0', onClick && 'cursor-pointer', className)}>{children}</tr>;
}

export function Pager({ page, pages, hasPrev, hasNext, onPrev, onNext, label }: {
  page: number; pages?: number; hasPrev: boolean; hasNext: boolean; onPrev: () => void; onNext: () => void; label: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[13px] text-ink-muted">
      <span className="num">{label}</span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!hasPrev} onClick={onPrev} aria-label="Previous page">
          <ChevronLeft className="flip-rtl h-4 w-4" />
        </Button>
        <span className="num min-w-[3rem] text-center">{pages ? `${page + 1} / ${pages}` : page + 1}</span>
        <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!hasNext} onClick={onNext} aria-label="Next page">
          <ChevronRight className="flip-rtl h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
