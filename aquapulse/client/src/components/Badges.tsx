import { CATEGORY_META, type ComplaintCategory, type ComplaintPriority, type ComplaintStatus } from '../types';

export function CategoryBadge({ category }: { category: ComplaintCategory }) {
  const meta = CATEGORY_META[category] || { label: category, bg: 'bg-slate-500/15 text-slate-500' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.bg}`}>
      {meta.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: ComplaintPriority }) {
  const styles: Record<ComplaintPriority, string> = {
    low: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    medium: 'bg-sky-500/15 text-sky-600 dark:text-sky-300',
    high: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
    critical: 'bg-red-500/20 text-red-600 dark:text-red-300 ring-1 ring-red-500/30',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${styles[priority]}`}>
      {priority}
    </span>
  );
}

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  const styles: Record<ComplaintStatus, string> = {
    submitted: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
    under_review: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300',
    assigned: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    in_progress: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    resolved: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${styles[status]}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function DemoBadge() {
  return (
    <span
      title="Sample demonstration record"
      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
    >
      Sample Demo
    </span>
  );
}
