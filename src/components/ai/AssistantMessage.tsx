import { useState } from 'react';
import { Check, CircleAlert, Copy, Info, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import type { AiAssistantMessage, AiFileRef, AiImportJob, AiImportMapping, AiPart, AiRowPatch } from '@/types';
import { messagePlainText } from '@/utils/aiStream';
import { AiMark } from './AiMark';
import { DataTableCard } from './DataTableCard';
import { ImportProposalCard } from './ImportProposalCard';
import { MarkdownText } from './MarkdownText';
import { ToolChips, type ToolChipItem } from './ToolChips';

export interface ProposalActions {
  applyFix: (jobId: string, patches: AiRowPatch[]) => Promise<unknown>;
  commit: (job: AiImportJob) => Promise<AiImportJob>;
  download: (file: AiFileRef) => Promise<void>;
  saveTemplate: (job: AiImportJob, name: string) => Promise<AiImportMapping>;
  refreshJob: (job: AiImportJob) => Promise<AiImportJob>;
  deleteTemplate: (job: AiImportJob) => Promise<void>;
}

interface AssistantMessageProps {
  message: AiAssistantMessage;
  /** Only the last answer offers "Coba lagi", and only while nothing is streaming. */
  canRetry: boolean;
  onRetry: () => void;
  /** Proposal parts that a later part of the same job replaces. */
  isSuperseded: (partIndex: number) => boolean;
  actions: ProposalActions;
}

type Block = { kind: 'tools'; tools: ToolChipItem[]; key: string } | { kind: 'part'; part: AiPart; index: number };

/** Consecutive tool calls render as one row of chips. */
const toBlocks = (parts: AiPart[]): Block[] =>
  parts.reduce<Block[]>((blocks, part, index) => {
    const last = blocks[blocks.length - 1];
    if (part.type === 'tool') {
      const tool = { id: part.id, label: part.label, status: part.status };
      if (last?.kind === 'tools') last.tools.push(tool);
      else blocks.push({ kind: 'tools', tools: [tool], key: `tools-${index}` });
      return blocks;
    }
    blocks.push({ kind: 'part', part, index });
    return blocks;
  }, []);

const Thinking = () => (
  <div className="flex h-8 items-center gap-1" aria-label="Sedang menyiapkan jawaban">
    {[0, 150, 300].map((delay) => (
      <span
        key={delay}
        className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 motion-reduce:animate-none"
        style={{ animationDelay: `${delay}ms` }}
      />
    ))}
  </div>
);

const Notice = ({ part, canRetry, onRetry }: { part: Extract<AiPart, { type: 'notice' }>; canRetry: boolean; onRetry: () => void }) => {
  const error = part.tone === 'error';
  return (
    <div className={error ? 'flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4' : 'flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4'}>
      {error ? <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" /> : <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />}
      <div className="min-w-0 flex-1">
        <p className={error ? 'text-sm font-semibold text-red-800' : 'text-sm font-semibold text-blue-900'}>{part.title}</p>
        <p className={error ? 'mt-0.5 text-sm text-red-700' : 'mt-0.5 text-sm text-blue-800'}>{part.message}</p>
      </div>
      {part.retryable && canRetry && (
        <Button variant="outline" size="sm" className="h-8 shrink-0 border-red-200 bg-white text-red-700 hover:bg-red-100" onClick={onRetry}>
          <RotateCw className="mr-1.5 h-3.5 w-3.5" />
          Coba lagi
        </Button>
      )}
    </div>
  );
};

const CopyButton = ({ message }: { message: AiAssistantMessage }) => {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(messagePlainText(message));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      toast({ title: 'Tidak bisa menyalin', description: 'Browser menolak akses ke clipboard.', variant: 'destructive' });
    }
  };
  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label="Salin jawaban"
      title="Salin jawaban"
      className="grid h-7 w-7 place-items-center rounded-md text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
    </button>
  );
};

/** One answer: tool chips, markdown, tables and import proposals, in the order they streamed. */
export const AssistantMessage = ({ message, canRetry, onRetry, isSuperseded, actions }: AssistantMessageProps) => {
  const streaming = message.status === 'streaming';
  const blocks = toBlocks(message.parts);
  const lastPart = message.parts[message.parts.length - 1];
  const waiting = streaming && (lastPart === undefined || (lastPart.type === 'tool' && lastPart.status !== 'running'));

  return (
    <div className="flex gap-3">
      <AiMark className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-3">
        {blocks.map((block) => {
          if (block.kind === 'tools') return <ToolChips key={block.key} tools={block.tools} />;
          const { part, index } = block;
          switch (part.type) {
            case 'text':
              return <MarkdownText key={index} text={part.text} />;
            case 'table':
              return <DataTableCard key={index} table={part.table} />;
            case 'import_proposal':
              return (
                <ImportProposalCard
                  key={index}
                  job={part.job}
                  showMapping={part.show_mapping}
                  superseded={isSuperseded(index)}
                  onApplyFix={(patches) => actions.applyFix(part.job.id, patches)}
                  onCommit={() => actions.commit(part.job)}
                  onSaveTemplate={(name) => actions.saveTemplate(part.job, name)}
                  onTemplateRenamed={() => actions.refreshJob(part.job)}
                  onDeleteTemplate={() => actions.deleteTemplate(part.job)}
                  onDownload={() => (part.job.output_file ? actions.download(part.job.output_file) : Promise.resolve())}
                />
              );
            case 'notice':
              return <Notice key={index} part={part} canRetry={canRetry} onRetry={onRetry} />;
            case 'tool':
              return null;
          }
        })}
        {waiting && <Thinking />}
        {message.status === 'stopped' && <p className="text-xs italic text-slate-400">Jawaban dihentikan.</p>}
        {message.status === 'complete' && (
          <div className="-ml-1.5 flex">
            <CopyButton message={message} />
          </div>
        )}
      </div>
    </div>
  );
};
