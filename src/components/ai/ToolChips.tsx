import { CircleCheck, CircleX, Loader2, Lock } from 'lucide-react';
import type { AiToolStatus } from '@/types';
import { cn } from '@/lib/utils';

export interface ToolChipItem {
  id: string;
  label: string;
  status: AiToolStatus;
}

const STYLE: Record<AiToolStatus, string> = {
  running: 'border-blue-200 bg-blue-50 text-blue-800',
  done: 'border-slate-200 bg-white text-slate-600',
  forbidden: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'border-red-200 bg-red-50 text-red-700',
};

const StatusIcon = ({ status }: { status: AiToolStatus }) => {
  switch (status) {
    case 'running':
      return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
    case 'done':
      return <CircleCheck className="h-3.5 w-3.5 text-green-600" />;
    case 'forbidden':
      return <Lock className="h-3.5 w-3.5" />;
    case 'error':
      return <CircleX className="h-3.5 w-3.5" />;
  }
};

/** What the assistant looked up for this answer, one pill per tool call. */
export const ToolChips = ({ tools }: { tools: ToolChipItem[] }) => (
  <div className="flex flex-wrap gap-1.5">
    {tools.map((tool) => (
      <span
        key={tool.id}
        className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium', STYLE[tool.status])}
      >
        <StatusIcon status={tool.status} />
        {tool.label}
      </span>
    ))}
  </div>
);
